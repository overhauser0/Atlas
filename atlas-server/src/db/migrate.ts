// atlas-server/src/db/migrate.ts

import { sql } from 'kysely';
import { db } from './client';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * コンテナ起動時に冪等な DDL を実行し、SSH 手動操作なしで新テーブルを用意する。
 */
export async function runStartupMigrations(options?: {
  maxAttempts?: number;
  retryDelayMs?: number;
}): Promise<void> {
  const maxAttempts = options?.maxAttempts ?? 5;
  const retryDelayMs = options?.retryDelayMs ?? 2000;

  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await sql`
        CREATE TABLE IF NOT EXISTS piece_immich_albums (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          notion_piece_id VARCHAR(255) REFERENCES notion_pieces_cache(id) ON DELETE CASCADE,
          local_piece_id UUID REFERENCES local_pieces(id) ON DELETE CASCADE,
          immich_album_id VARCHAR(255) NOT NULL,
          album_name TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT chk_piece_immich_album_only_one_piece CHECK (
            (notion_piece_id IS NOT NULL AND local_piece_id IS NULL) OR
            (notion_piece_id IS NULL AND local_piece_id IS NOT NULL)
          ),
          UNIQUE (notion_piece_id),
          UNIQUE (local_piece_id)
        )
      `.execute(db);

      await sql`
        CREATE INDEX IF NOT EXISTS idx_piece_immich_albums_notion_piece_id
          ON piece_immich_albums(notion_piece_id)
      `.execute(db);

      await sql`
        CREATE INDEX IF NOT EXISTS idx_piece_immich_albums_local_piece_id
          ON piece_immich_albums(local_piece_id)
      `.execute(db);

      console.log('✅ Startup DB migrations verified');
      return;
    } catch (error) {
      lastError = error;
      console.warn(
        `⚠️ Startup DB migration attempt ${attempt}/${maxAttempts} failed:`,
        error instanceof Error ? error.message : String(error),
      );
      if (attempt < maxAttempts) {
        await sleep(retryDelayMs);
      }
    }
  }

  console.error('❌ Startup DB migrations failed after retries:', lastError);
}
