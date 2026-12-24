import type { SQLiteDatabase } from 'expo-sqlite';

import type { Category, LocalReport, Report, Status } from '@/domain/report';
import { deleteLocalPhoto } from '@/lib/photos';
import type { SyncLocalStore } from '@/sync/syncEngine';

type Row = {
  id: string;
  user_id: string;
  category: string;
  description: string;
  latitude: number;
  longitude: number;
  address_text: string | null;
  photo_path: string | null;
  status: string;
  protocol_number: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  local_photo_uri: string | null;
  sync_state: string;
  ever_synced: number;
  sync_attempts: number;
  next_attempt_at: string | null;
  last_error: string | null;
};

function fromRow(r: Row): LocalReport {
  return {
    id: r.id,
    userId: r.user_id,
    category: r.category as Category,
    description: r.description,
    latitude: r.latitude,
    longitude: r.longitude,
    addressText: r.address_text,
    photoPath: r.photo_path,
    status: r.status as Status,
    protocolNumber: r.protocol_number,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    deletedAt: r.deleted_at,
    localPhotoUri: r.local_photo_uri,
    syncState: r.sync_state === 'synced' ? 'synced' : 'pending',
    everSynced: r.ever_synced === 1,
    syncAttempts: r.sync_attempts,
    nextAttemptAt: r.next_attempt_at,
    lastError: r.last_error,
  };
}

/** Fields a user can edit. Everything else is set by the app. */
export type EditableFields = Pick<
  Report,
  'category' | 'description' | 'latitude' | 'longitude' | 'addressText' | 'status' | 'protocolNumber'
>;

export function createLocalReports(db: SQLiteDatabase) {
  async function getLocal(id: string): Promise<LocalReport | null> {
    const row = await db.getFirstAsync<Row>('SELECT * FROM reports WHERE id = ?', id);
    return row ? fromRow(row) : null;
  }

  async function purge(id: string): Promise<void> {
    const row = await getLocal(id);
    await db.runAsync('DELETE FROM reports WHERE id = ?', id);
    if (row?.localPhotoUri) deleteLocalPhoto(row.localPhotoUri);
  }

  const store = {
    getLocal,
    purge,

    async list(userId: string): Promise<LocalReport[]> {
      const rows = await db.getAllAsync<Row>(
        'SELECT * FROM reports WHERE user_id = ? AND deleted_at IS NULL ORDER BY created_at DESC',
        userId,
      );
      return rows.map(fromRow);
    },

    async insert(r: LocalReport): Promise<void> {
      await db.runAsync(
        `INSERT INTO reports (id, user_id, category, description, latitude, longitude, address_text,
           photo_path, status, protocol_number, created_at, updated_at, deleted_at, local_photo_uri,
           sync_state, ever_synced, sync_attempts)
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, NULL, ?, 'pending', 0, 0)`,
        [r.id, r.userId, r.category, r.description, r.latitude, r.longitude, r.addressText, r.status,
          r.protocolNumber, r.createdAt, r.updatedAt, r.localPhotoUri],
      );
    },

    /**
     * Local edit. A new photo replaces the old one and clears photo_path so the
     * sync uploads it.
     */
    async update(id: string, fields: EditableFields, updatedAt: string, newLocalPhotoUri?: string): Promise<void> {
      const previous = await getLocal(id);
      if (!previous) throw new Error('Registro não encontrado');
      const photoChanged = newLocalPhotoUri !== undefined && newLocalPhotoUri !== previous.localPhotoUri;
      await db.runAsync(
        `UPDATE reports SET category = ?, description = ?, latitude = ?, longitude = ?, address_text = ?,
           status = ?, protocol_number = ?, updated_at = ?,
           local_photo_uri = ?, photo_path = ?,
           sync_state = 'pending', sync_attempts = 0, next_attempt_at = NULL, last_error = NULL
         WHERE id = ?`,
        [fields.category, fields.description, fields.latitude, fields.longitude, fields.addressText,
          fields.status, fields.protocolNumber, updatedAt,
          photoChanged ? newLocalPhotoUri : previous.localPhotoUri,
          photoChanged ? null : previous.photoPath,
          id],
      );
      if (photoChanged && previous.localPhotoUri) deleteLocalPhoto(previous.localPhotoUri);
    },

    /**
     * Delete. A report the server never saw is simply dropped; otherwise it is
     * soft-deleted and the sync propagates it.
     */
    async remove(id: string, deletedAt: string): Promise<void> {
      const row = await getLocal(id);
      if (!row) return;
      if (!row.everSynced) {
        await purge(id);
        return;
      }
      await db.runAsync(
        `UPDATE reports SET deleted_at = ?, updated_at = ?, sync_state = 'pending',
           sync_attempts = 0, next_attempt_at = NULL, last_error = NULL WHERE id = ?`,
        [deletedAt, deletedAt, id],
      );
    },

    async getPending(userId: string, now: string): Promise<LocalReport[]> {
      const rows = await db.getAllAsync<Row>(
        `SELECT * FROM reports WHERE user_id = ? AND sync_state = 'pending'
           AND (next_attempt_at IS NULL OR next_attempt_at <= ?) ORDER BY updated_at`,
        [userId, now],
      );
      return rows.map(fromRow);
    },

    async markPushed(id: string, pushedUpdatedAt: string, photoPath: string | null): Promise<void> {
      await db.runAsync('UPDATE reports SET photo_path = ?, ever_synced = 1 WHERE id = ?', [photoPath, id]);
      // If the row was edited while the push was in flight, it stays pending.
      await db.runAsync(
        `UPDATE reports SET sync_state = 'synced', sync_attempts = 0, next_attempt_at = NULL, last_error = NULL
         WHERE id = ? AND updated_at = ?`,
        [id, pushedUpdatedAt],
      );
    },

    async recordFailure(id: string, error: string, nextAttemptAt: string): Promise<void> {
      await db.runAsync(
        'UPDATE reports SET sync_attempts = sync_attempts + 1, next_attempt_at = ?, last_error = ? WHERE id = ?',
        [nextAttemptAt, error.slice(0, 300), id],
      );
    },

    async applyRemote(r: Report): Promise<void> {
      // Keep local_photo_uri: the file on the device is still a valid copy of the photo.
      await db.runAsync(
        `INSERT INTO reports (id, user_id, category, description, latitude, longitude, address_text,
           photo_path, status, protocol_number, created_at, updated_at, deleted_at,
           sync_state, ever_synced, sync_attempts)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced', 1, 0)
         ON CONFLICT(id) DO UPDATE SET
           category = excluded.category, description = excluded.description,
           latitude = excluded.latitude, longitude = excluded.longitude,
           address_text = excluded.address_text, photo_path = excluded.photo_path,
           status = excluded.status, protocol_number = excluded.protocol_number,
           updated_at = excluded.updated_at, deleted_at = excluded.deleted_at,
           sync_state = 'synced', ever_synced = 1, sync_attempts = 0,
           next_attempt_at = NULL, last_error = NULL`,
        [r.id, r.userId, r.category, r.description, r.latitude, r.longitude, r.addressText, r.photoPath,
          r.status, r.protocolNumber, r.createdAt, r.updatedAt, r.deletedAt],
      );
    },

    /** Connectivity came back or the user asked: retry now instead of waiting for the backoff. */
    async resetBackoff(userId: string): Promise<void> {
      await db.runAsync(
        "UPDATE reports SET next_attempt_at = NULL WHERE user_id = ? AND sync_state = 'pending'",
        userId,
      );
    },

    async getCursor(userId: string): Promise<string | null> {
      const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?', `cursor:${userId}`);
      return row?.value ?? null;
    },

    async setCursor(userId: string, cursor: string): Promise<void> {
      await db.runAsync(
        'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
        [`cursor:${userId}`, cursor],
      );
    },

    /** Logout: nothing of the previous user stays on the device. */
    async wipe(): Promise<void> {
      await db.execAsync('DELETE FROM reports; DELETE FROM meta;');
    },
  } satisfies SyncLocalStore & Record<string, unknown>;

  return store;
}

export type LocalReports = ReturnType<typeof createLocalReports>;
