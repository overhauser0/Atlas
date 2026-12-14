-- 拡張機能の有効化（UUID生成用）
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Notionデータキャッシュ用テーブル
-- Notionからの同期データを高速に検索・表示するためのテーブル
CREATE TABLE IF NOT EXISTS notion_pieces_cache (
    id TEXT PRIMARY KEY, -- NotionのIDは文字列のためTEXT
    title TEXT NOT NULL,
    note TEXT,
    status TEXT NOT NULL DEFAULT 'INBOX',
    area TEXT NOT NULL DEFAULT 'Work',
    type TEXT NOT NULL DEFAULT 'Task',
    topics TEXT[] DEFAULT '{}',
    flags TEXT[] DEFAULT '{}',
    fkw TEXT[] DEFAULT '{}',
    prefs TEXT[] DEFAULT '{}',
    start_date DATE,
    start_time TIME WITHOUT TIME ZONE,
    end_date DATE,
    end_time TIME WITHOUT TIME ZONE,
    url TEXT,
    parent_id VARCHAR(255) DEFAULT NULL,
    duration_minutes INTEGER CHECK (duration_minutes IS NULL OR duration_minutes >= 0),
    last_edited_time TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    synced_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_notion_piece_date_range CHECK (
        (start_time IS NULL OR start_date IS NOT NULL)
        AND (end_date IS NULL OR start_date IS NOT NULL)
        AND (
            (start_time IS NULL AND end_time IS NULL)
            OR (start_time IS NOT NULL AND end_date IS NULL AND end_time IS NULL)
            OR (start_time IS NOT NULL AND end_date IS NOT NULL AND end_time IS NOT NULL)
        )
        AND (end_date IS NULL OR end_date >= start_date)
        AND (
            end_date IS NULL
            OR end_date > start_date
            OR start_time IS NULL
            OR end_time >= start_time
        )
    )
);

-- ローカルタスク用テーブル
-- ローカルに保存するデータ用のテーブル。Notionと同じ構造
CREATE TABLE IF NOT EXISTS local_pieces (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    note TEXT,
    body TEXT NOT NULL DEFAULT '',
    status TEXT DEFAULT 'INBOX',
    area TEXT DEFAULT 'Work',
    type TEXT DEFAULT 'Task',
    topics TEXT[] DEFAULT '{}',
    flags TEXT[] DEFAULT '{}',
    fkw TEXT[] DEFAULT '{}',
    prefs TEXT[] DEFAULT '{}',
    start_date DATE,
    start_time TIME WITHOUT TIME ZONE,
    end_date DATE,
    end_time TIME WITHOUT TIME ZONE,
    url TEXT,
    parent_id VARCHAR(255) DEFAULT NULL,
    duration_minutes INTEGER CHECK (duration_minutes IS NULL OR duration_minutes >= 0),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    metadata JSONB DEFAULT '{}',       -- 廃止予定
    CONSTRAINT chk_local_piece_date_range CHECK (
        (start_time IS NULL OR start_date IS NOT NULL)
        AND (end_date IS NULL OR start_date IS NOT NULL)
        AND (
            (start_time IS NULL AND end_time IS NULL)
            OR (start_time IS NOT NULL AND end_date IS NULL AND end_time IS NULL)
            OR (start_time IS NOT NULL AND end_date IS NOT NULL AND end_time IS NOT NULL)
        )
        AND (end_date IS NULL OR end_date >= start_date)
        AND (
            end_date IS NULL
            OR end_date > start_date
            OR start_time IS NULL
            OR end_time >= start_time
        )
    )
);

-- 通知履歴用テーブル
-- 外部からのプッシュ通知内容を履歴として保持
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    note TEXT,
    category TEXT DEFAULT 'GENERAL',
    url TEXT,
    metadata JSONB DEFAULT '{}',
    is_read BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 日記データ用テーブル
CREATE TABLE IF NOT EXISTS diaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  date DATE NOT NULL UNIQUE,
  rate INTEGER CHECK (rate >= 1 AND rate <= 5),
  content TEXT NOT NULL DEFAULT '',
  flag BOOLEAN DEFAULT false,
  piece_ids UUID[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 月次振り返りテーブル
CREATE TABLE IF NOT EXISTS monthly_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  year_month VARCHAR(7) NOT NULL UNIQUE,
  start_date DATE NOT NULL,
  business TEXT NOT NULL DEFAULT '',
  life TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_monthly_reviews_year_month CHECK (
    year_month ~ '^\d{4}-(0[1-9]|1[0-2])$'
  )
);

-- 週次振り返りテーブル
CREATE TABLE IF NOT EXISTS weekly_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  week_key VARCHAR(8) NOT NULL UNIQUE,
  start_date DATE NOT NULL UNIQUE,
  summary TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_weekly_reviews_week_key CHECK (
    week_key ~ '^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$'
  )
);

CREATE TABLE IF NOT EXISTS sparks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content TEXT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL,
  target_date DATE NOT NULL,
  discord_message_id TEXT UNIQUE,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Googl Calendarデータキャッシュ用テーブル
CREATE TABLE IF NOT EXISTS google_events (
    id VARCHAR(255) PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    note TEXT,
    url VARCHAR(1024),
    start_date DATE,
    start_time TIME WITHOUT TIME ZONE,
    end_date DATE,
    end_time TIME WITHOUT TIME ZONE,
    synced_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ノートテーブル
CREATE TABLE local_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    content TEXT DEFAULT '',
    url TEXT DEFAULT '',
    is_pinned BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 独自エージェントテーブル
CREATE TABLE ai_agents (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    system_prompt TEXT,
    temperature DOUBLE PRECISION NOT NULL DEFAULT 0.7,
    response_mime_type VARCHAR(100) DEFAULT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ルーチンタスクテーブル
CREATE TABLE IF NOT EXISTS routine_tasks (
  id SERIAL PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  frequency VARCHAR(20) NOT NULL, -- 'weekly' または 'monthly'
  day_of_week INT,       -- 曜日 (0:日, 1:月, 2:火, 3:水, 4:木, 5:金, 6:土)
 
  -- 月次用: 日付指定 ('date') または 第◯曜日指定 ('nthWeekday')
  type VARCHAR(20), 
  day INT,               -- type='date' の時の日付 (1~31)
  week INT,              -- type='nthWeekday' の時の週数 (1~5)
  
  -- オプション項目
  note TEXT DEFAULT '',
  url TEXT DEFAULT '',
  parent_id VARCHAR(255) DEFAULT NULL,
  source VARCHAR(20) NOT NULL DEFAULT 'LOCAL' CHECK (source IN ('LOCAL', 'NOTION')),
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- taskプリセットのテーブル
CREATE TABLE IF NOT EXISTS task_presets (
    id VARCHAR(50) PRIMARY KEY,
    label VARCHAR(100) NOT NULL,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS task_preset_children (
    id VARCHAR(50) PRIMARY KEY,
    preset_id VARCHAR(50) NOT NULL REFERENCES task_presets(id) ON DELETE CASCADE,
    title_suffix VARCHAR(200) NOT NULL,
    offset_days INTEGER NOT NULL,
    default_status VARCHAR(50),
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- immichのテーブル
CREATE TABLE IF NOT EXISTS immich_cache (
    id SERIAL PRIMARY KEY,
    key VARCHAR(50) UNIQUE NOT NULL, -- 'stats' など
    data JSONB NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- paperless-ngxのテーブル
CREATE TABLE paperless_documents (
  id SERIAL PRIMARY KEY,
  paperless_id INTEGER UNIQUE NOT NULL, -- Paperless側のID（必須）
  title TEXT NOT NULL,                  -- 書類タイトル（必須）
  asn INTEGER,                          -- 物理ファイリング番号（Nullable）
  document_type TEXT,                   -- 書類の種類（Nullable）
  correspondent TEXT,                   -- 対象者・送信元（Nullable）
  tags TEXT[],                          -- タグの配列（デフォルトは空配列）
  document_date TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- peopleテーブル
CREATE TABLE people (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_name VARCHAR(255) NOT NULL,
  given_name VARCHAR(255),
  ruby_family_name VARCHAR(255),
  ruby_given_name VARCHAR(255),
  tags TEXT[],
  immich_person_id VARCHAR(255),
  google_contact_id VARCHAR(255) UNIQUE,
  birthday DATE,
  blood_type TEXT[],
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- person - pieceの中間テーブル
CREATE TABLE person_pieces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id UUID NOT NULL REFERENCES people(id) ON DELETE CASCADE,

  notion_piece_id VARCHAR(255) REFERENCES notion_pieces_cache(id) ON DELETE CASCADE,
  local_piece_id UUID REFERENCES local_pieces(id) ON DELETE CASCADE,

  -- 必ずどちらか一方のIDだけが存在し、両方入ったり両方空になるのを防ぐ制約
  CONSTRAINT chk_only_one_piece CHECK (
    (notion_piece_id IS NOT NULL AND local_piece_id IS NULL) OR
    (notion_piece_id IS NULL AND local_piece_id IS NOT NULL)
  ),

  -- 同じ人とピースの重複紐付けを防ぐためのユニーク制約（NULLを考慮）
  UNIQUE NULLS NOT DISTINCT (person_id, notion_piece_id, local_piece_id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- piece - Immichアルバムの紐付けテーブル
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
);

-- ローカルPiece添付画像メタデータテーブル
CREATE TABLE IF NOT EXISTS media_assets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    storage_path TEXT NOT NULL UNIQUE,
    original_filename TEXT NOT NULL DEFAULT '',
    mime_type VARCHAR(100) NOT NULL,
    size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
    sha256 CHAR(64) NOT NULL,
    local_piece_id UUID DEFAULT NULL REFERENCES local_pieces(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- アプリのメタデータを保存するテーブル
CREATE TABLE IF NOT EXISTS app_metadata (
    key VARCHAR(255) PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 初期値として 1970年の時刻を入れておく
INSERT INTO app_metadata (key, value) 
VALUES ('last_notion_sync_time', '1970-01-01T00:00:00Z')
ON CONFLICT DO NOTHING;

-- インデックスの作成
CREATE INDEX IF NOT EXISTS idx_notion_pieces_area ON notion_pieces_cache(area);
CREATE INDEX IF NOT EXISTS idx_notion_pieces_status ON notion_pieces_cache(status);
CREATE INDEX IF NOT EXISTS idx_notion_pieces_start_date ON notion_pieces_cache(start_date);
CREATE INDEX IF NOT EXISTS idx_notion_pieces_parent_id ON notion_pieces_cache(parent_id);

CREATE INDEX IF NOT EXISTS idx_local_pieces_area ON local_pieces(area);
CREATE INDEX IF NOT EXISTS idx_local_pieces_status ON local_pieces(status);
CREATE INDEX IF NOT EXISTS idx_local_pieces_start_date ON local_pieces(start_date);
CREATE INDEX IF NOT EXISTS idx_local_pieces_parent_id ON local_pieces(parent_id);

CREATE INDEX IF NOT EXISTS idx_diaries_date ON diaries (date DESC);
CREATE INDEX IF NOT EXISTS idx_monthly_reviews_start_date ON monthly_reviews (start_date DESC);
CREATE INDEX IF NOT EXISTS idx_weekly_reviews_start_date ON weekly_reviews (start_date DESC);

CREATE INDEX IF NOT EXISTS idx_sparks_unconsumed_target_date 
  ON sparks (target_date, recorded_at ASC) 
  WHERE consumed_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_category ON notifications(category);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at);

CREATE INDEX IF NOT EXISTS idx_local_notes_sort ON local_notes(is_pinned DESC, updated_at DESC);

CREATE INDEX IF NOT EXISTS paperless_documents_title_idx ON paperless_documents (title);

CREATE INDEX IF NOT EXISTS idx_preset_children_preset_id ON task_preset_children(preset_id);

CREATE INDEX IF NOT EXISTS idx_person_pieces_person_id ON person_pieces(person_id);
CREATE INDEX IF NOT EXISTS idx_person_pieces_notion_piece_id ON person_pieces(notion_piece_id);
CREATE INDEX IF NOT EXISTS idx_person_pieces_local_piece_id ON person_pieces(local_piece_id);
CREATE INDEX IF NOT EXISTS idx_people_tags ON people USING GIN (tags);
CREATE INDEX IF NOT EXISTS idx_piece_immich_albums_notion_piece_id ON piece_immich_albums(notion_piece_id);
CREATE INDEX IF NOT EXISTS idx_piece_immich_albums_local_piece_id ON piece_immich_albums(local_piece_id);
CREATE INDEX IF NOT EXISTS idx_media_assets_local_piece_id ON media_assets(local_piece_id) WHERE local_piece_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_media_assets_created_at ON media_assets(created_at DESC);