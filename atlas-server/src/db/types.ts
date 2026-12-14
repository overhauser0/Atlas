// atlas-server/src/db/types.ts
import {
  LocalPiecesTable,
  NotionPiecesCacheTable,
} from '../models/piece.model';
import { AiAgentsTable } from '../models/agent.model';
import { DiaryTable } from '../models/diary.model';
import { NotificationsTable } from '../models/push.model';
import { DbGoogleEvent } from '../models/calendar.model';
import { LocalNotesTable } from '../models/note.model';
import { RoutineTaskTable } from '../models/routine.model';
import {
  ImmichCacheTable,
  PieceImmichAlbumsTable,
} from '../models/immich.model';
import { AppMetadataTable } from '../models/metadata.model';
import { PaperlessDocumentsTable } from '../models/paperless.model';
import {
  TaskPresetChildTable,
  TaskPresetTable,
} from '../models/task-preset.model';
import { PeopleTable, PersonPiecesTable } from '../models/person.model';
import { SparksTable } from '../models/spark.model';
import {
  MonthlyReviewsTable,
  WeeklyReviewsTable,
} from '../models/review.model';
import { MediaAssetsTable } from '../models/media.model';

// ==========================================
// Database インターフェース (Kysely全体スキーマ)
// ==========================================
export interface Database {
  local_pieces: LocalPiecesTable;
  notion_pieces_cache: NotionPiecesCacheTable;
  ai_agents: AiAgentsTable;
  diaries: DiaryTable;
  monthly_reviews: MonthlyReviewsTable;
  weekly_reviews: WeeklyReviewsTable;
  notifications: NotificationsTable;
  google_events: DbGoogleEvent;
  local_notes: LocalNotesTable;
  routine_tasks: RoutineTaskTable;
  immich_cache: ImmichCacheTable;
  piece_immich_albums: PieceImmichAlbumsTable;
  paperless_documents: PaperlessDocumentsTable;
  app_metadata: AppMetadataTable;
  task_presets: TaskPresetTable;
  task_preset_children: TaskPresetChildTable;
  people: PeopleTable;
  person_pieces: PersonPiecesTable;
  sparks: SparksTable;
  media_assets: MediaAssetsTable;
}
