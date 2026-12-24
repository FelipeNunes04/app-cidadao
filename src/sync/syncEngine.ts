import type { LocalReport, Report } from '@/domain/report';

/**
 * Offline-first sync, independent of SQLite and Supabase so it can be unit tested.
 *
 * The device is the source of truth for the UI. Every local write marks the row
 * `pending`; this engine pushes pending rows, then pulls what changed on the server.
 * Conflicts are resolved by last-write-wins on `updatedAt` (also enforced by a
 * trigger on the server).
 */

export type RemoteChange = { report: Report; serverUpdatedAt: string };

export interface SyncLocalStore {
  /** Pending rows of this user whose retry time has come. */
  getPending(userId: string, now: string): Promise<LocalReport[]>;
  getLocal(id: string): Promise<LocalReport | null>;
  /**
   * The backend accepted the row as it was at `pushedUpdatedAt`. Only mark it synced
   * if it was not edited again while the push was in flight.
   */
  markPushed(id: string, pushedUpdatedAt: string, photoPath: string | null): Promise<void>;
  /** Remove the row (and its local photo) from the device. */
  purge(id: string): Promise<void>;
  recordFailure(id: string, error: string, nextAttemptAt: string): Promise<void>;
  /** Overwrite the local row with the server version, marked synced. */
  applyRemote(report: Report): Promise<void>;
  getCursor(userId: string): Promise<string | null>;
  setCursor(userId: string, cursor: string): Promise<void>;
}

export interface SyncRemote {
  /** Uploads the local photo and returns its Storage path. */
  uploadPhoto(userId: string, reportId: string, localUri: string): Promise<string>;
  deletePhoto(path: string): Promise<void>;
  upsert(report: Report): Promise<void>;
  fetchChangesSince(cursor: string | null): Promise<RemoteChange[]>;
}

export type SyncResult = { pushed: number; failed: number; pulled: number };

const BASE_DELAY_MS = 5_000;
const MAX_DELAY_MS = 10 * 60_000;

/** Exponential backoff: 10s, 20s, 40s... capped at 10 minutes. */
export function nextAttemptAt(attempts: number, now: Date): string {
  const delay = Math.min(BASE_DELAY_MS * 2 ** attempts, MAX_DELAY_MS);
  return new Date(now.getTime() + delay).toISOString();
}

/**
 * Whether a server version should overwrite the local row.
 * A local edit that has not been pushed yet wins if it is at least as recent.
 */
export function shouldApplyRemote(local: LocalReport | null, remote: Report): boolean {
  if (!local) return true;
  if (local.syncState === 'pending' && local.updatedAt >= remote.updatedAt) return false;
  return true;
}

export function toReport(local: LocalReport): Report {
  return {
    id: local.id,
    userId: local.userId,
    category: local.category,
    description: local.description,
    latitude: local.latitude,
    longitude: local.longitude,
    addressText: local.addressText,
    photoPath: local.photoPath,
    status: local.status,
    protocolNumber: local.protocolNumber,
    createdAt: local.createdAt,
    updatedAt: local.updatedAt,
    deletedAt: local.deletedAt,
  };
}

type RunSyncArgs = {
  userId: string;
  local: SyncLocalStore;
  remote: SyncRemote;
  now?: () => Date;
};

export async function runSync({ userId, local, remote, now = () => new Date() }: RunSyncArgs): Promise<SyncResult> {
  const result: SyncResult = { pushed: 0, failed: 0, pulled: 0 };

  // 1. Push. Each row is independent: one failure does not block the others.
  const pending = await local.getPending(userId, now().toISOString());
  for (const row of pending) {
    try {
      let photoPath = row.photoPath;
      if (!row.deletedAt && row.localPhotoUri && !row.photoPath) {
        photoPath = await remote.uploadPhoto(userId, row.id, row.localPhotoUri);
      }
      await remote.upsert({ ...toReport(row), photoPath });

      if (row.deletedAt) {
        if (row.photoPath) await remote.deletePhoto(row.photoPath).catch(() => undefined);
        await local.purge(row.id);
      } else {
        await local.markPushed(row.id, row.updatedAt, photoPath);
      }
      result.pushed++;
    } catch (error) {
      result.failed++;
      const message = error instanceof Error ? error.message : String(error);
      await local.recordFailure(row.id, message, nextAttemptAt(row.syncAttempts + 1, now()));
    }
  }

  // 2. Pull what changed on the server since the last cursor (server clock).
  const cursor = await local.getCursor(userId);
  const changes = await remote.fetchChangesSince(cursor);
  let newest = cursor;
  for (const { report, serverUpdatedAt } of changes) {
    if (!newest || serverUpdatedAt > newest) newest = serverUpdatedAt;
    const current = await local.getLocal(report.id);
    if (!shouldApplyRemote(current, report)) continue;
    if (report.deletedAt) {
      if (current) await local.purge(report.id);
    } else {
      await local.applyRemote(report);
    }
    result.pulled++;
  }
  if (newest && newest !== cursor) await local.setCursor(userId, newest);

  return result;
}
