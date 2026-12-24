import type { LocalReport, Report } from '@/domain/report';

import {
  nextAttemptAt,
  runSync,
  shouldApplyRemote,
  toReport,
  type RemoteChange,
  type SyncLocalStore,
  type SyncRemote,
} from '../syncEngine';

const USER = 'user-1';
const NOW = new Date('2026-12-24T12:00:00.000Z');

function makeLocal(overrides: Partial<LocalReport> = {}): LocalReport {
  return {
    id: 'r1',
    userId: USER,
    category: 'buraco',
    description: 'Buraco grande',
    latitude: -23.5,
    longitude: -46.6,
    addressText: 'Rua A, 10',
    photoPath: null,
    status: 'aberto',
    protocolNumber: null,
    createdAt: '2026-12-24T10:00:00.000Z',
    updatedAt: '2026-12-24T10:00:00.000Z',
    deletedAt: null,
    localPhotoUri: null,
    syncState: 'pending',
    everSynced: false,
    syncAttempts: 0,
    nextAttemptAt: null,
    lastError: null,
    ...overrides,
  };
}

/** In-memory version of the SQLite store, with the same semantics. */
class MemoryStore implements SyncLocalStore {
  rows = new Map<string, LocalReport>();
  cursor: string | null = null;

  constructor(rows: LocalReport[] = []) {
    rows.forEach((r) => this.rows.set(r.id, r));
  }
  // Return copies, like rows read from SQLite.
  async getPending(userId: string, now: string) {
    return [...this.rows.values()]
      .filter((r) => r.userId === userId && r.syncState === 'pending' && (!r.nextAttemptAt || r.nextAttemptAt <= now))
      .map((r) => ({ ...r }));
  }
  async getLocal(id: string) {
    const r = this.rows.get(id);
    return r ? { ...r } : null;
  }
  async markPushed(id: string, pushedUpdatedAt: string, photoPath: string | null) {
    const r = this.rows.get(id)!;
    r.photoPath = photoPath;
    r.everSynced = true;
    if (r.updatedAt === pushedUpdatedAt) {
      r.syncState = 'synced';
      r.syncAttempts = 0;
      r.nextAttemptAt = null;
    }
  }
  async purge(id: string) {
    this.rows.delete(id);
  }
  async recordFailure(id: string, error: string, next: string) {
    const r = this.rows.get(id)!;
    r.syncAttempts += 1;
    r.lastError = error;
    r.nextAttemptAt = next;
  }
  async applyRemote(report: Report) {
    const prev = this.rows.get(report.id);
    this.rows.set(report.id, makeLocal({ ...report, localPhotoUri: prev?.localPhotoUri ?? null, syncState: 'synced', everSynced: true }));
  }
  async getCursor() {
    return this.cursor;
  }
  async setCursor(_userId: string, cursor: string) {
    this.cursor = cursor;
  }
}

function makeRemote(overrides: Partial<SyncRemote> = {}): jest.Mocked<SyncRemote> {
  return {
    uploadPhoto: jest.fn(async (userId, _id, uri) => `${userId}/${uri.split('/').pop()}`),
    deletePhoto: jest.fn(async () => undefined),
    upsert: jest.fn(async () => undefined),
    fetchChangesSince: jest.fn(async (): Promise<RemoteChange[]> => []),
    ...overrides,
  } as jest.Mocked<SyncRemote>;
}

const run = (local: SyncLocalStore, remote: SyncRemote) => runSync({ userId: USER, local, remote, now: () => NOW });

describe('runSync: push', () => {
  it('uploads the photo before the row and marks the row synced', async () => {
    const local = new MemoryStore([makeLocal({ localPhotoUri: 'file:///docs/r1-1.jpg' })]);
    const calls: string[] = [];
    const remote = makeRemote({
      uploadPhoto: jest.fn(async () => {
        calls.push('upload');
        return 'user-1/r1-1.jpg';
      }),
      upsert: jest.fn(async () => {
        calls.push('upsert');
      }),
    });

    const result = await run(local, remote);

    expect(calls).toEqual(['upload', 'upsert']);
    expect(remote.upsert).toHaveBeenCalledWith(expect.objectContaining({ id: 'r1', photoPath: 'user-1/r1-1.jpg' }));
    expect(local.rows.get('r1')).toMatchObject({ syncState: 'synced', everSynced: true, photoPath: 'user-1/r1-1.jpg' });
    expect(result).toEqual({ pushed: 1, failed: 0, pulled: 0 });
  });

  it('does not upload a photo again once it has a remote path', async () => {
    const local = new MemoryStore([makeLocal({ localPhotoUri: 'file:///x.jpg', photoPath: 'user-1/x.jpg' })]);
    const remote = makeRemote();
    await run(local, remote);
    expect(remote.uploadPhoto).not.toHaveBeenCalled();
  });

  it('keeps the row pending with backoff when the network fails, and continues with the next rows', async () => {
    const local = new MemoryStore([makeLocal({ id: 'a' }), makeLocal({ id: 'b' })]);
    const remote = makeRemote({
      upsert: jest.fn(async (r: Report) => {
        if (r.id === 'a') throw new Error('Network request failed');
      }),
    });

    const result = await run(local, remote);

    expect(result).toMatchObject({ pushed: 1, failed: 1 });
    expect(local.rows.get('a')).toMatchObject({
      syncState: 'pending',
      syncAttempts: 1,
      lastError: 'Network request failed',
      nextAttemptAt: nextAttemptAt(1, NOW),
    });
    expect(local.rows.get('b')!.syncState).toBe('synced');
  });

  it('skips rows whose retry time has not come yet', async () => {
    const local = new MemoryStore([makeLocal({ nextAttemptAt: '2026-12-24T12:05:00.000Z' })]);
    const remote = makeRemote();
    await run(local, remote);
    expect(remote.upsert).not.toHaveBeenCalled();
  });

  it('pushes an offline deletion as a soft delete, removes the photo and purges the row', async () => {
    const local = new MemoryStore([
      makeLocal({ everSynced: true, photoPath: 'user-1/r1.jpg', deletedAt: '2026-12-24T11:00:00.000Z' }),
    ]);
    const remote = makeRemote();

    await run(local, remote);

    expect(remote.upsert).toHaveBeenCalledWith(expect.objectContaining({ deletedAt: '2026-12-24T11:00:00.000Z' }));
    expect(remote.deletePhoto).toHaveBeenCalledWith('user-1/r1.jpg');
    expect(local.rows.has('r1')).toBe(false);
  });

  it('leaves a row pending when it was edited while the push was in flight', async () => {
    const local = new MemoryStore([makeLocal()]);
    const remote = makeRemote({
      upsert: jest.fn(async () => {
        local.rows.get('r1')!.updatedAt = '2026-12-24T11:59:00.000Z'; // user saved again mid-push
      }),
    });

    await run(local, remote);

    expect(local.rows.get('r1')).toMatchObject({ syncState: 'pending', everSynced: true });
  });
});

describe('runSync: pull', () => {
  const remoteReport = (overrides: Partial<Report> = {}): Report =>
    toReport(makeLocal({ id: 'srv', description: 'Do servidor', updatedAt: '2026-12-24T11:00:00.000Z', ...overrides }));

  it('applies server changes and advances the cursor to the newest server time', async () => {
    const local = new MemoryStore();
    const remote = makeRemote({
      fetchChangesSince: jest.fn(async () => [
        { report: remoteReport({ id: 's1' }), serverUpdatedAt: '2026-12-24T11:00:01.000Z' },
        { report: remoteReport({ id: 's2' }), serverUpdatedAt: '2026-12-24T11:00:02.000Z' },
      ]),
    });

    const result = await run(local, remote);

    expect(result.pulled).toBe(2);
    expect(local.rows.get('s1')!.syncState).toBe('synced');
    expect(local.cursor).toBe('2026-12-24T11:00:02.000Z');
  });

  it('passes the stored cursor to the server', async () => {
    const local = new MemoryStore();
    local.cursor = '2026-12-01T00:00:00.000Z';
    const remote = makeRemote();
    await run(local, remote);
    expect(remote.fetchChangesSince).toHaveBeenCalledWith('2026-12-01T00:00:00.000Z');
  });

  it('removes a report that was deleted on another device', async () => {
    const local = new MemoryStore([makeLocal({ id: 'srv', syncState: 'synced', everSynced: true })]);
    const remote = makeRemote({
      fetchChangesSince: jest.fn(async () => [
        { report: remoteReport({ deletedAt: '2026-12-24T11:30:00.000Z', updatedAt: '2026-12-24T11:30:00.000Z' }), serverUpdatedAt: '2026-12-24T11:30:00.000Z' },
      ]),
    });

    await run(local, remote);

    expect(local.rows.has('srv')).toBe(false);
  });
});

describe('shouldApplyRemote (last-write-wins)', () => {
  const remote = toReport(makeLocal({ updatedAt: '2026-12-24T11:00:00.000Z' }));

  it('applies when the report is not on the device', () => {
    expect(shouldApplyRemote(null, remote)).toBe(true);
  });
  it('keeps a newer local edit that is not pushed yet', () => {
    expect(shouldApplyRemote(makeLocal({ syncState: 'pending', updatedAt: '2026-12-24T11:30:00.000Z' }), remote)).toBe(false);
  });
  it('lets a newer server version win over an older pending edit', () => {
    expect(shouldApplyRemote(makeLocal({ syncState: 'pending', updatedAt: '2026-12-24T10:30:00.000Z' }), remote)).toBe(true);
  });
  it('always applies over a synced row', () => {
    expect(shouldApplyRemote(makeLocal({ syncState: 'synced', updatedAt: '2026-12-24T11:30:00.000Z' }), remote)).toBe(true);
  });
});

describe('nextAttemptAt', () => {
  it('grows exponentially and is capped at 10 minutes', () => {
    const delay = (n: number) => new Date(nextAttemptAt(n, NOW)).getTime() - NOW.getTime();
    expect(delay(1)).toBe(10_000);
    expect(delay(2)).toBe(20_000);
    expect(delay(20)).toBe(10 * 60_000);
  });
});
