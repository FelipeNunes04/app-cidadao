import * as SQLite from 'expo-sqlite';

/**
 * Versioned migrations, tracked with PRAGMA user_version.
 * Append new entries; never edit one that has shipped.
 */
const MIGRATIONS: string[] = [
  `CREATE TABLE reports (
     id TEXT PRIMARY KEY NOT NULL,
     user_id TEXT NOT NULL,
     category TEXT NOT NULL,
     description TEXT NOT NULL,
     latitude REAL NOT NULL,
     longitude REAL NOT NULL,
     address_text TEXT,
     photo_path TEXT,
     status TEXT NOT NULL,
     protocol_number TEXT,
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL,
     deleted_at TEXT,
     local_photo_uri TEXT,
     sync_state TEXT NOT NULL DEFAULT 'pending',
     ever_synced INTEGER NOT NULL DEFAULT 0,
     sync_attempts INTEGER NOT NULL DEFAULT 0,
     next_attempt_at TEXT,
     last_error TEXT
   );
   CREATE INDEX reports_user_created_idx ON reports (user_id, deleted_at, created_at);
   CREATE INDEX reports_sync_idx ON reports (user_id, sync_state);
   CREATE TABLE meta (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);`,
];

async function migrate(db: SQLite.SQLiteDatabase) {
  await db.execAsync('PRAGMA journal_mode = WAL;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  for (let version = current; version < MIGRATIONS.length; version++) {
    const sql = MIGRATIONS[version];
    const next = version + 1;
    await db.withTransactionAsync(async () => {
      await db.execAsync(sql);
      await db.execAsync(`PRAGMA user_version = ${next}`);
    });
  }
}

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('cidadao.db');
      await migrate(db);
      return db;
    })();
    dbPromise.catch(() => {
      dbPromise = null; // allow a retry after a failed open
    });
  }
  return dbPromise;
}
