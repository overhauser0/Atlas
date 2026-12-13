import {
  Calculator,
  Clock,
  Flame,
  Hourglass,
  type LucideIcon,
} from 'lucide-react';

export type DashboardWidgetId = 'momentum' | 'clock' | 'timer' | 'calculator';

export const DEFAULT_DASHBOARD_WIDGET_ID: DashboardWidgetId = 'momentum';

export interface DashboardWidgetDefinition {
  id: DashboardWidgetId;
  label: string;
  description: string;
  icon: LucideIcon;
}

export const DASHBOARD_WIDGETS: readonly DashboardWidgetDefinition[] = [
  {
    id: 'momentum',
    label: 'Daily Momentum',
    description: '今日の進捗と7日間の達成リズム',
    icon: Flame,
  },
  {
    id: 'clock',
    label: 'Live Clock',
    description: '秒単位のシンプルな現在時刻',
    icon: Clock,
  },
  {
    id: 'timer',
    label: 'Countdown Timer',
    description: 'QuickAlarm連動のカウントダウン',
    icon: Hourglass,
  },
  {
    id: 'calculator',
    label: 'Calculator',
    description: '式入力・テンキー対応のミニ電卓',
    icon: Calculator,
  },
] as const;

export const getDashboardWidgetDefinition = (
  id: DashboardWidgetId,
): DashboardWidgetDefinition => {
  return (
    DASHBOARD_WIDGETS.find((widget) => widget.id === id) ?? DASHBOARD_WIDGETS[0]
  );
};
