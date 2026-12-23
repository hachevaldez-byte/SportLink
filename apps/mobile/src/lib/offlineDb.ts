import * as SQLite from 'expo-sqlite';
import { mobileApi } from './api';

let dbInstance: SQLite.SQLiteDatabase | null = null;

async function getDb() {
  if (!dbInstance) {
    dbInstance = await SQLite.openDatabaseAsync('rostersport_offline.db');
    await dbInstance.execAsync(`
      CREATE TABLE IF NOT EXISTS cached_matches (
        partido_id TEXT PRIMARY KEY NOT NULL,
        payload_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sync_queue (
        client_event_id TEXT PRIMARY KEY NOT NULL,
        partido_id TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'PENDING',
        last_error TEXT,
        created_at TEXT NOT NULL
      );
    `);
  }
  return dbInstance;
}

export async function saveCachedMatches(matches: Array<{ id: string } & Record<string, unknown>>) {
  const db = await getDb();
  const now = new Date().toISOString();
  for (const m of matches) {
    await db.runAsync(
      `INSERT OR REPLACE INTO cached_matches (partido_id, payload_json, updated_at) VALUES (?, ?, ?)`,
      [m.id, JSON.stringify(m), now]
    );
  }
}

export async function loadCachedMatches<T = Record<string, unknown>>(): Promise<T[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ payload_json: string }>(
    `SELECT payload_json FROM cached_matches ORDER BY updated_at DESC`
  );
  return rows.map((r) => JSON.parse(r.payload_json) as T);
}

/**
 * Enqueues an official match submission locally in SQLite with a unique idempotent `clientEventId`.
 * Guarantees zero data loss when capturing scores/stats without cellular signal.
 */
export async function enqueueOfflineMatchReport(
  partidoId: string,
  payload: Record<string, unknown>
): Promise<string> {
  const db = await getDb();
  const clientEventId = `mob-${partidoId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const body = { ...payload, clientEventId };
  await db.runAsync(
    `INSERT INTO sync_queue (client_event_id, partido_id, payload_json, status, created_at) VALUES (?, ?, ?, 'PENDING', ?)`,
    [clientEventId, partidoId, JSON.stringify(body), new Date().toISOString()]
  );
  return clientEventId;
}

export async function getPendingSyncCount(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM sync_queue WHERE status IN ('PENDING', 'FAILED')`
  );
  return row?.cnt ?? 0;
}

/**
 * Flushes all pending offline match reports to the backend API using idempotent `clientEventId`.
 */
export async function flushOfflineSyncQueue(): Promise<{
  synced: number;
  failed: number;
  conflicts: string[];
}> {
  const db = await getDb();
  const items = await db.getAllAsync<{
    client_event_id: string;
    partido_id: string;
    payload_json: string;
  }>(`SELECT client_event_id, partido_id, payload_json FROM sync_queue WHERE status IN ('PENDING', 'FAILED') ORDER BY created_at ASC`);

  let synced = 0;
  let failed = 0;
  const conflicts: string[] = [];

  for (const item of items) {
    try {
      await mobileApi(`/api/officials/matches/${item.partido_id}/submit`, {
        method: 'POST',
        body: item.payload_json,
      });
      await db.runAsync(`DELETE FROM sync_queue WHERE client_event_id = ?`, [item.client_event_id]);
      synced += 1;
    } catch (err) {
      const errMsg = (err as Error).message;
      failed += 1;
      conflicts.push(`${item.partido_id}: ${errMsg}`);
      await db.runAsync(
        `UPDATE sync_queue SET status = 'FAILED', last_error = ? WHERE client_event_id = ?`,
        [errMsg, item.client_event_id]
      );
    }
  }

  return { synced, failed, conflicts };
}
