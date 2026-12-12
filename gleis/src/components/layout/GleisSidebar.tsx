'use client';

import { useEffect, type ComponentType } from 'react';
import {
  LayoutGrid,
  ListChecks,
  Columns2,
  Settings,
  Lock,
  Kanban,
  CalendarDays,
  ClipboardPenLine,
  BriefcaseBusiness,
  FileText,
  ChartNoAxesCombined,
  FileStack,
  Menu,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import Tooltip from '@/components/ui/Tooltip';
import type { SidebarMode, ViewType } from '@/types';

interface SidebarNavItem {
  id: ViewType;
  icon: ComponentType<{ className?: string }>;
  label: string;
  shortcut?: string;
}

const NAV_GROUPS: {
  label: string;
  items: SidebarNavItem[];
}[] = [
  {
    label: 'Tasks',
    items: [
      { id: 'dashboard', icon: LayoutGrid, label: 'Dashboard', shortcut: '0' },
      { id: 'daily', icon: ListChecks, label: 'Daily', shortcut: '9' },
      { id: 'weekly', icon: Columns2, label: 'Weekly', shortcut: '2' },
      { id: 'kanban', icon: Kanban, label: 'Kanban', shortcut: '1' },
      { id: 'calendar', icon: CalendarDays, label: 'Calendar', shortcut: '3' },
    ],
  },
  {
    label: 'Workspace',
    items: [
      {
        id: 'meeting',
        icon: BriefcaseBusiness,
        label: 'Meeting',
        shortcut: '4',
      },
      {
        id: 'review',
        icon: ClipboardPenLine,
        label: 'Review',
        shortcut: '5',
      },
      { id: 'note', icon: FileText, label: 'Note', shortcut: '6' },
      { id: 'documents', icon: FileStack, label: 'Document' },
    ],
  },
  {
    label: 'System',
    items: [
      {
        id: 'stats',
        icon: ChartNoAxesCombined,
        label: 'Stats',
        shortcut: '8',
      },
      { id: 'settings', icon: Settings, label: 'Settings' },
    ],
  },
];

interface GleisSidebarProps {
  currentView: ViewType;
  sidebarMode: SidebarMode;
  isDrawerOpen: boolean;
  onCloseDrawer: () => void;
  onSidebarModeChange: (mode: SidebarMode) => void;
  onViewChange: (view: ViewType) => void;
  onLogout: () => void;
}

export default function GleisSidebar({
  currentView,
  sidebarMode,
  isDrawerOpen,
  onCloseDrawer,
  onSidebarModeChange,
  onViewChange,
  onLogout,
}: GleisSidebarProps) {
  const isDrawer = sidebarMode === 'drawer';
  const isCompact = sidebarMode === 'compact';
  const isFull = sidebarMode === 'full';

  useEffect(() => {
    if (!isDrawerOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseDrawer();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isDrawerOpen, onCloseDrawer]);

  const asideLayoutClass = isDrawer
    ? 'w-64 p-3 md:p-4'
    : isCompact
      ? 'w-64 sm:w-[72px] p-3 sm:relative sm:translate-x-0'
      : 'w-64 p-3 md:p-4 sm:relative sm:translate-x-0';

  const labelVisibilityClass = isCompact ? 'sm:hidden' : '';

  return (
    <>
      {isDrawerOpen && (
        <div
          className={`fixed inset-0 bg-black/60 z-30 backdrop-blur-sm ${
            isDrawer ? '' : 'sm:hidden'
          }`}
          onClick={onCloseDrawer}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 transition-[transform,width] duration-300 ease-in-out ${
          isDrawerOpen
            ? 'translate-x-0'
            : isDrawer
              ? 'translate-x-[-120%] pointer-events-none'
              : 'translate-x-[-120%] pointer-events-none sm:pointer-events-auto'
        } ${asideLayoutClass} noir-glass flex flex-col m-2 md:m-4 rounded-2xl shrink-0 overflow-x-hidden`}
      >
        {/* Brand Header & Mode Controls */}
        <div
          className={`flex shrink-0 mt-2 ${
            isCompact
              ? 'items-center justify-between px-2 mb-6 sm:flex-col sm:justify-center sm:gap-3 sm:px-0 sm:mb-5'
              : 'items-center justify-between gap-2 px-2 mb-8'
          }`}
        >
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-8 h-8 bg-neon rounded-xl flex items-center justify-center text-white font-bold text-lg shrink-0">
              G
            </div>
            <div
              className={`text-xl font-bold text-white whitespace-nowrap ${labelVisibilityClass}`}
            >
              Gleis
            </div>
          </div>

          {/* Desktop/Tablet mode controls (hidden on mobile where drawer is forced) */}
          {isFull && (
            <div className="hidden sm:flex items-center gap-1 shrink-0">
              <Tooltip
                content="Icons only (Cmd/Ctrl + B)"
                placement="bottom"
                className="w-auto h-auto"
              >
                <button
                  type="button"
                  onClick={() => onSidebarModeChange('compact')}
                  aria-label="Switch to icon rail"
                  className="p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <PanelLeftClose className="w-4 h-4" />
                </button>
              </Tooltip>
              <Tooltip
                content="Hide to drawer"
                placement="bottom"
                className="w-auto h-auto"
              >
                <button
                  type="button"
                  onClick={() => onSidebarModeChange('drawer')}
                  aria-label="Hide sidebar to drawer"
                  className="p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <Menu className="w-4 h-4" />
                </button>
              </Tooltip>
            </div>
          )}

          {isCompact && (
            <div className="hidden sm:flex items-center justify-center w-full">
              <Tooltip
                content="Expand sidebar (Cmd/Ctrl + B)"
                placement="right"
                offset={12}
                className="w-full"
                contentClassName="hidden sm:block"
              >
                <button
                  type="button"
                  onClick={() => onSidebarModeChange('full')}
                  aria-label="Expand sidebar"
                  className="w-full flex items-center justify-center py-2 rounded-xl text-gray-500 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <PanelLeftOpen className="w-4 h-4" />
                </button>
              </Tooltip>
            </div>
          )}

          {isDrawer && (
            <div className="hidden sm:flex items-center gap-1 shrink-0">
              <Tooltip
                content="Pin icon rail"
                placement="bottom"
                className="w-auto h-auto"
              >
                <button
                  type="button"
                  onClick={() => onSidebarModeChange('compact')}
                  aria-label="Pin icon rail"
                  className="p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <PanelLeftClose className="w-4 h-4" />
                </button>
              </Tooltip>
              <Tooltip
                content="Pin full sidebar"
                placement="bottom"
                className="w-auto h-auto"
              >
                <button
                  type="button"
                  onClick={() => onSidebarModeChange('full')}
                  aria-label="Pin full sidebar"
                  className="p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <PanelLeft className="w-4 h-4" />
                </button>
              </Tooltip>
              <Tooltip
                content="Close (Esc)"
                placement="bottom"
                className="w-auto h-auto"
              >
                <button
                  type="button"
                  onClick={onCloseDrawer}
                  aria-label="Close sidebar"
                  className="p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </Tooltip>
            </div>
          )}
        </div>

        {/* Navigation Groups */}
        <nav className="flex flex-col gap-3 flex-1 overflow-y-auto overflow-x-hidden noir-scrollbar-hidden">
          {NAV_GROUPS.map((group, groupIndex) => (
            <div
              key={group.label}
              className={
                groupIndex > 0
                  ? 'pt-3 border-t border-white/5 space-y-1'
                  : 'space-y-1'
              }
            >
              <div
                className={`px-3 mb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-gray-600 whitespace-nowrap ${labelVisibilityClass}`}
              >
                {group.label}
              </div>
              {group.items.map((item) => {
                const isActive = currentView === item.id;
                const tooltipContent = item.shortcut ? (
                  <span className="flex items-center gap-2">
                    <span>{item.label}</span>
                    <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-gray-400">
                      {item.shortcut}
                    </kbd>
                  </span>
                ) : (
                  item.label
                );

                return (
                  <Tooltip
                    key={item.id}
                    content={tooltipContent}
                    placement="right"
                    offset={12}
                    disabled={!isCompact}
                    className="w-full"
                    contentClassName="hidden sm:block"
                  >
                    <button
                      type="button"
                      onClick={() => onViewChange(item.id)}
                      aria-label={item.label}
                      aria-current={isActive ? 'page' : undefined}
                      className={`w-full flex items-center gap-4 px-3 py-2.5 rounded-xl transition-colors ${
                        isCompact ? 'sm:justify-center sm:px-0 sm:gap-0' : ''
                      } ${
                        isActive
                          ? 'bg-white/10 text-white'
                          : 'text-gray-400 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <item.icon
                        className={`w-5 h-5 shrink-0 ${
                          isActive ? 'text-neon' : ''
                        }`}
                      />
                      <span
                        className={`text-sm font-medium whitespace-nowrap ${labelVisibilityClass}`}
                      >
                        {item.label}
                      </span>
                    </button>
                  </Tooltip>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Footer Actions */}
        <div className="mt-auto pt-4 border-t border-white/5 shrink-0">
          <Tooltip
            content="Lock"
            placement="right"
            offset={12}
            disabled={!isCompact}
            className="w-full"
            contentClassName="hidden sm:block"
          >
            <button
              type="button"
              onClick={onLogout}
              aria-label="Lock"
              className={`w-full flex items-center gap-4 px-3 py-2.5 rounded-xl text-gray-400 hover:text-red-400 hover:bg-white/5 transition-colors ${
                isCompact ? 'sm:justify-center sm:px-0 sm:gap-0' : ''
              }`}
            >
              <Lock className="w-5 h-5 shrink-0" />
              <span
                className={`text-sm font-medium whitespace-nowrap ${labelVisibilityClass}`}
              >
                Lock
              </span>
            </button>
          </Tooltip>
        </div>
      </aside>
    </>
  );
}
