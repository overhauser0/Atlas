// atlas-server/src/db/migrate.ts

import { sql } from 'kysely';
import { db } from './client';

/**
 * 既存データベースに対して必要なスキーマ更新を冪等に適用する。
 * `postgres/init/01_init.sql` は初回構築時しか実行されないため、起動時に差分カラムを保証する。
 */
export const ensureDatabaseSchema = async (): Promise<void> => {
  await sql`
    ALTER TABLE local_pieces
    ADD COLUMN IF NOT EXISTS body TEXT NOT NULL DEFAULT ''
  `.execute(db);
};
