import { getDb } from '@/data/db';
import { createLocalReports } from '@/data/localReports';
import { supabaseRemote } from '@/data/remoteReports';

import { runSync, type SyncResult } from './syncEngine';

let running: Promise<SyncResult> | null = null;
let requestedAgain = false;
let forceNext = false;

type SyncOptions = {
  /** Skip the retry backoff (connectivity just came back, or the user pulled to refresh). */
  force?: boolean;
};

/**
 * Runs one sync at a time. A request made while a sync is running schedules one
 * more pass, so a change saved mid-sync is not left waiting for the next trigger.
 */
export function requestSync(userId: string, { force = false }: SyncOptions = {}): Promise<SyncResult> {
  if (force) forceNext = true;
  if (running) {
    requestedAgain = true;
    return running;
  }
  running = (async () => {
    const local = createLocalReports(await getDb());
    let result: SyncResult;
    do {
      requestedAgain = false;
      if (forceNext) {
        forceNext = false;
        await local.resetBackoff(userId);
      }
      result = await runSync({ userId, local, remote: supabaseRemote });
    } while (requestedAgain);
    return result;
  })().finally(() => {
    running = null;
  });
  return running;
}
