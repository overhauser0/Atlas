import type { PieceSource, PieceStatus } from '@atlas/shared/domain';

export type TaskStatus = PieceStatus;

export interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  note: string;
  body?: string;
  has_body?: boolean;
  start_date: string | null;
  start_time?: string | null;
  end_date?: string | null;
  end_time?: string | null;
  source: PieceSource;
  area: string | null;
  type: string | null;
  topics: string[];
  url: string;
  fkw: string[];
  parent_id?: string | null;
  duration_minutes?: number | null;
}

export interface PaperlessDocument {
  id: number;
  paperless_id: number;
  title: string;
  asn: number | null;
  document_type: string | null;
  correspondent: string | null;
  tags: string[];
  document_date: string | null;
}

export interface LocalNote {
  id: string;
  title: string;
  content: string;
  url: string;
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
}

export const VALID_VIEWS = [
  'dashboard',
  'daily',
  'weekly',
  'kanban',
  'calendar',
  'meeting',
  'review',
  'note',
  'stats',
  'documents',
  'settings',
] as const;

export type ViewType = (typeof VALID_VIEWS)[number];

export const isViewType = (view: string): view is ViewType => {
  return (VALID_VIEWS as readonly string[]).includes(view);
};

import type { AtlasDevice } from '@atlas/shared/device';

export type DeviceInfo = AtlasDevice;

import { isThemeId, type ThemeId } from '@/lib/themes';

export { isThemeId };
export type { ThemeId };

export const SIDEBAR_MODES = ['drawer', 'compact', 'full'] as const;

export type SidebarMode = (typeof SIDEBAR_MODES)[number];

export const isSidebarMode = (mode: unknown): mode is SidebarMode => {
  return (
    typeof mode === 'string' &&
    (SIDEBAR_MODES as readonly string[]).includes(mode)
  );
};

export interface AppSettings {
  shrinkEmptyPastDays: boolean;
  syncInterval: number;
  notificationInterval: number;
  alarmTime: string;
  alarmTargetTimestamp: number | null;
  wakeLockEnabled: boolean;
  showCompletedInCalendar: boolean;
  isChargedModel: boolean;
  sidebarMode: SidebarMode;
  theme: ThemeId;
}

export type SubTaskProgressMap = Record<
  string,
  { total: number; done: number }
>;

export type SettingsTab =
  | 'general'
  | 'ai'
  | 'routine'
  | 'presets'
  | 'network'
  | 'shortcuts'
  | 'notifications';

export interface AppNotification {
  id: string;
  title: string;
  category: string;
  is_read: boolean;
  created_at: string;
  note?: string | null;
  content?: string | null;
  url?: string | null;
}

export interface PresetChild {
  id?: string;
  title_suffix: string;
  offset_days: number;
  default_status: TaskStatus | null;
  sort_order: number;
}

export interface TaskPreset {
  id: string;
  label: string;
  description: string | null;
  children: PresetChild[];
}
