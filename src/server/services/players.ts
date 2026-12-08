import crypto from 'node:crypto';
import type { Db } from '../db/client';
import { generateRingName } from '../../game/names';

export interface PlayerRow {
  id: string;
  ring_name: string;
  account_id: string | null;
  session_version: number;
  settings: Record<string, unknown>;
  created_at: string;
}

export async function getPlayer(db: Db, id: string): Promise<PlayerRow | null> {
  return (await db.query<PlayerRow>('select * from players where id = $1', [id])).rows[0] ?? null;
}

export async function createPlayer(db: Db): Promise<PlayerRow> {
  const id = crypto.randomUUID();
  const ring = generateRingName();
  return (await db.query<PlayerRow>(`insert into players (id, ring_name) values ($1, $2) returning *`, [id, ring])).rows[0];
}

export async function touchPlayer(db: Db, id: string) {
  await db.query(`update players set last_seen_at = now() where id = $1 and last_seen_at < now() - interval '10 minutes'`, [id]);
}

export async function setRingName(db: Db, id: string, name: string) {
  await db.query(`update players set ring_name = $2 where id = $1`, [id, name]);
}

export async function updateSettings(db: Db, id: string, patch: Record<string, unknown>) {
  await db.query(`update players set settings = settings || $2::jsonb where id = $1`, [id, JSON.stringify(patch)]);
}

export async function logEvent(db: Db, kind: string, playerId: string | null, meta?: Record<string, unknown>) {
  await db.query(`insert into events (kind, player_id, meta) values ($1, $2, $3)`, [kind, playerId, meta ? JSON.stringify(meta) : null]);
}
