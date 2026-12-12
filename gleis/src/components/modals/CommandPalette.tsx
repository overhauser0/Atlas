'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Search,
  Plus,
  RefreshCw,
  Settings,
  LayoutGrid,
  ListChecks,
  Columns2,
  Kanban,
  CalendarDays,
  Bell,
  CheckSquare,
  Calendar,
  ClipboardPenLine,
  AlarmClock,
  Lock,
  Sparkles,
  MessageSquare,
  Wand2,
  ArrowRight,
  FileText,
  FileStack,
  Bot,
  ChartNoAxesCombined,
  Repeat,
  Cpu,
  Activity,
  BriefcaseBusiness,
  ClipboardList,
  Keyboard,
  MonitorUp,
} from 'lucide-react';
import type { LocalNote, ViewType, Task } from '@/types';
import { atlasFetch } from '@atlas/shared/api';
import { PaperlessDocument, SettingsTab } from '@/types';
import { getDateShortString } from '@atlas/shared/date';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (view: ViewType) => void;
  onOpenSetting: (tab: SettingsTab) => void;
  onOpenAgent: () => void;
  onNotionSync: () => void;
  onDocumentSync: () => void;
  onNewTask: (task?: Partial<Task>) => void;
  tasks: Task[];
  onTaskClick: (task: Task) => void;
  documents: PaperlessDocument[];
  onDocumentClick: (paperlessId: number) => void;
  onDocumentOpenOnPC?: (paperlessId: number) => Promise<boolean> | void;
  notes: LocalNote[];
  onNoteClick: (note: LocalNote) => void;
  onQuickAlarmOpen: () => void;
  onLock: () => void;
}

export default function CommandPalette({
  isOpen,
  onClose,
  onNavigate,
  onOpenSetting,
  onOpenAgent,
  onNotionSync,
  onDocumentSync,
  onNewTask,
  tasks,
  onTaskClick,
  documents,
  onDocumentClick,
  onDocumentOpenOnPC,
  notes,
  onNoteClick,
  onQuickAlarmOpen,
  onLock,
}: CommandPaletteProps) {
  const [search, setSearch] = useState('');
  const [viewState, setViewState] = useState<'list' | 'ai-result'>('list');
  const [aiResult, setAiResult] = useState<string | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // キーボード選択用のインデックス
  const [activeIndex, setActiveIndex] = useState(0);

  // コマンドの定義
  const commands = useMemo(
    () => [
      {
        id: 'new-task',
        label: 'New Task',
        icon: Plus,
        action: () => onNewTask(),
      },
      {
        id: 'syncNotion',
        label: 'Sync with Notion',
        icon: RefreshCw,
        action: onNotionSync,
      },
      {
        id: 'syncDocument',
        label: 'Sync with Paperless',
        icon: RefreshCw,
        action: onDocumentSync,
      },
      {
        id: 'timer',
        label: 'Set Timer',
        icon: AlarmClock,
        action: onQuickAlarmOpen,
      },
      {
        id: 'nav-dashboard',
        label: 'Go to Dashboard',
        icon: LayoutGrid,
        action: () => onNavigate('dashboard'),
      },
      {
        id: 'nav-daily',
        label: 'Go to Daily',
        icon: ListChecks,
        action: () => onNavigate('daily'),
      },
      {
        id: 'nav-weekly',
        label: 'Go to Weekly',
        icon: Columns2,
        action: () => onNavigate('weekly'),
      },
      {
        id: 'nav-kanban',
        label: 'Go to Kanban',
        icon: Kanban,
        action: () => onNavigate('kanban'),
      },
      {
        id: 'nav-calendar',
        label: 'Go to Calendar',
        icon: CalendarDays,
        action: () => onNavigate('calendar'),
      },
      {
        id: 'nav-meeting',
        label: 'Go to Meeting',
        icon: BriefcaseBusiness,
        action: () => onNavigate('meeting'),
      },
      {
        id: 'nav-review',
        label: 'Go to Review',
        icon: ClipboardPenLine,
        action: () => onNavigate('review'),
      },
      {
        id: 'nav-note',
        label: 'Go to Note',
        icon: FileText,
        action: () => onNavigate('note'),
      },
      {
        id: 'nav-documents',
        label: 'Go to Documents',
        icon: FileStack,
        action: () => onNavigate('documents'),
      },
      {
        id: 'open-agent',
        label: 'Open AI Agent',
        icon: Bot,
        action: onOpenAgent,
      },
      {
        id: 'nav-stats',
        label: 'Go to Stats',
        icon: ChartNoAxesCombined,
        action: () => onNavigate('stats'),
      },
      {
        id: 'nav-notifications',
        label: 'Go to Notifications',
        icon: Bell,
        action: () => onOpenSetting('notifications'),
      },
      {
        id: 'nav-setting-routine',
        label: 'Go to Routine Settings',
        icon: Repeat,
        action: () => onOpenSetting('routine'),
      },
      {
        id: 'nav-setting-presets',
        label: 'Go to Presets Settings',
        icon: ClipboardList,
        action: () => onOpenSetting('presets'),
      },
      {
        id: 'nav-setting-agent',
        label: 'Go to Agent Settings',
        icon: Cpu,
        action: () => onOpenSetting('ai'),
      },
      {
        id: 'nav-setting-network',
        label: 'Go to Network Settings',
        icon: Activity,
        action: () => onOpenSetting('network'),
      },
      {
        id: 'nav-setting-shortcuts',
        label: 'Go to Shortcuts Settings',
        icon: Keyboard,
        action: () => onOpenSetting('shortcuts'),
      },
      {
        id: 'nav-settings',
        label: 'Go to Settings',
        icon: Settings,
        action: () => onNavigate('settings'),
      },
      { id: 'lock-app', label: 'Lock App', icon: Lock, action: onLock },
    ],
    [
      onNewTask,
      onNotionSync,
      onDocumentSync,
      onQuickAlarmOpen,
      onNavigate,
      onOpenSetting,
      onOpenAgent,
      onLock,
    ],
  );

  // 1. コマンドのフィルタリング
  const filteredCommands = useMemo(() => {
    if (!search.trim()) return commands;
    return commands.filter((cmd) =>
      cmd.label.toLowerCase().includes(search.toLowerCase()),
    );
  }, [search, commands]);

  // 2. タスクのフィルタリング
  const filteredTasks = useMemo(() => {
    if (!search.trim()) return [];
    return tasks.filter((task) =>
      task.title?.toLowerCase().includes(search.toLowerCase()),
    );
  }, [search, tasks]);

  // 3. Paperlessドキュメントのフィルタリング
  const filteredDocuments = useMemo(() => {
    if (!search.trim()) return [];
    return documents.filter((document) =>
      document.title?.toLowerCase().includes(search.toLowerCase()),
    );
  }, [search, documents]);

  // 4. ノートのフィルタリング
  const filteredNotes = useMemo(() => {
    if (!search.trim()) return [];
    const query = search.toLowerCase();
    return notes.filter(
      (note) =>
        note.title?.toLowerCase().includes(query) ||
        note.content?.toLowerCase().includes(query),
    );
  }, [search, notes]);

  // AI連携のハンドラー関数
  const handleBrainstorm = async () => {
    if (!search.trim()) return;
    setViewState('ai-result');
    setIsAiLoading(true);
    setAiResult(null);
    try {
      const response = await atlasFetch('/ai', {
        method: 'POST',
        body: JSON.stringify({ prompt: search }),
      });
      const data = await response.json();
      setAiResult(data.reply);
    } catch (e) {
      setAiResult('Error: Failed to get AI response.');
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleMagicCreate = async () => {
    if (!search.trim()) return;
    setViewState('ai-result');
    setIsAiLoading(true);
    setAiResult('Parsing task details...');
    try {
      const response = await atlasFetch('/ai', {
        method: 'POST',
        body: JSON.stringify({
          prompt: search,
          agentId: 'task-parser',
          is_charged_model: false,
        }),
      });
      const parsedTaskData = await response.json();
      onNewTask(parsedTaskData);
      onClose();
    } catch (e) {
      onNewTask({ title: search });
      onClose();
    } finally {
      setIsAiLoading(false);
    }
  };

  // 3. 動的に変化するすべての選択肢（リスト上の全アイテム）を1つの配列にフラットに結合する
  const totalItems = useMemo(() => {
    if (viewState === 'ai-result') return [];

    const items = [];

    // コマンド部分
    filteredCommands.forEach((cmd) => {
      items.push({
        type: 'command',
        id: cmd.id,
        label: cmd.label,
        action: () => {
          cmd.action();
          onClose();
        },
      });
    });

    // タスク部分
    filteredTasks.forEach((task) => {
      items.push({
        type: 'task',
        id: task.id,
        label: task.title,
        action: () => {
          onTaskClick(task);
          onClose();
        },
      });
    });

    // Paperlessドキュメント部分
    filteredDocuments.forEach((document) => {
      items.push({
        type: 'document',
        id: String(document.id),
        label: document.title,
        action: () => {
          onDocumentClick(document.paperless_id);
          onClose();
        },
      });
    });

    // ノート部分
    filteredNotes.forEach((note) => {
      items.push({
        type: 'note',
        id: String(note.id),
        label: note.title || 'Untitled',
        action: () => {
          onNoteClick(note);
          onClose();
        },
      });
    });

    // スマートアクション部分（文字入力時のみ）
    if (search.trim().length > 0) {
      items.push({
        type: 'smart-create',
        id: 'sm-create',
        label: 'Create task',
        action: () => {
          onNewTask({ title: search });
          onClose();
        },
      });
      items.push({
        type: 'smart-magic',
        id: 'sm-magic',
        label: 'Magic Create',
        action: handleMagicCreate,
      });
      items.push({
        type: 'smart-ai',
        id: 'sm-ai',
        label: 'Ask AI',
        action: handleBrainstorm,
      });
    }

    return items;
  }, [
    viewState,
    filteredCommands,
    filteredTasks,
    filteredDocuments,
    filteredNotes,
    search,
    onClose,
    onNewTask,
    onTaskClick,
    onDocumentClick,
    onNoteClick,
    handleMagicCreate,
    handleBrainstorm,
  ]);

  // 文字入力やビュー変更があったら、選択インデックスを一番上（0）にリセット
  useEffect(() => {
    setActiveIndex(0);
  }, [search, viewState]);

  // 開いたときの初期化
  useEffect(() => {
    if (isOpen) {
      setSearch('');
      setViewState('list');
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [isOpen]);

  // Escキーで閉じる処理
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh] sm:pt-[20vh] px-4">
      <div
        className="absolute inset-0 bg-backdrop backdrop-blur-sm"
        onClick={onClose}
      />

      <div className="relative w-full max-w-2xl noir-glass rounded-2xl border border-line overflow-hidden shadow-2xl animate-fade-in flex flex-col max-h-[70vh]">
        {/* === 検索入力エリア === */}
        <div className="flex items-center px-4 py-4 border-b border-line-subtle shrink-0 bg-inset-subtle">
          <Search className="w-5 h-5 text-fg-subtle mr-3 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setViewState('list');
            }}
            placeholder="Type a command, search tasks, or ask AI..."
            className="flex-1 bg-transparent border-none text-fg focus:outline-none placeholder:text-fg-faint text-lg"
            onKeyDown={(e) => {
              // 上下キーおよびEnterキーのハンドリング
              if (viewState === 'list' && totalItems.length > 0) {
                if (e.key === 'ArrowDown') {
                  e.preventDefault(); // インプット内のカーソル移動（末尾へ行く挙動など）を防ぐ
                  setActiveIndex((prev) => (prev + 1) % totalItems.length); // 下限を超えたら一番上へループ
                  return;
                }
                if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setActiveIndex(
                    (prev) =>
                      (prev - 1 + totalItems.length) % totalItems.length,
                  ); // 上限を超えたら一番下へループ
                  return;
                }
                if (e.key === 'Enter') {
                  e.preventDefault();
                  // 現在選択されているアクションを実行
                  totalItems[activeIndex]?.action();
                  return;
                }
              }

              // 空白時のEnterやAI結果表示中のEnter用フォールバック
              if (e.key === 'Enter' && search.trim() === '') {
                e.preventDefault();
              }
            }}
          />
          {search && (
            <button
              onClick={() => {
                setSearch('');
                setViewState('list');
                inputRef.current?.focus();
              }}
              className="text-fg-subtle hover:text-fg px-2 text-xs"
            >
              Clear
            </button>
          )}
        </div>

        {/* === 結果表示エリア === */}
        <div className="flex-1 overflow-y-auto noir-scrollbar py-2">
          {viewState === 'ai-result' ? (
            <div className="px-6 py-8 text-fg-secondary text-sm whitespace-pre-wrap leading-relaxed">
              {isAiLoading ? (
                <div className="flex flex-col items-center justify-center text-neon space-y-4 py-8">
                  <Sparkles className="w-8 h-8 animate-pulse" />
                  <span className="tracking-widest uppercase text-xs font-bold opacity-80">
                    Atlas AI is thinking...
                  </span>
                </div>
              ) : (
                <div>{aiResult}</div>
              )}
            </div>
          ) : (
            <>
              {/* 1. コマンド一覧 */}
              {filteredCommands.length > 0 && (
                <div className="mb-2">
                  <div className="px-4 py-1.5 text-[10px] font-bold text-fg-subtle uppercase tracking-wider bg-surface-faint mb-1">
                    Commands
                  </div>
                  {filteredCommands.map((cmd) => {
                    const Icon = cmd.icon;
                    // インデックスが一致しているか判定
                    const globalIdx = totalItems.findIndex(
                      (item) => item.type === 'command' && item.id === cmd.id,
                    );
                    const isSelected = globalIdx === activeIndex;

                    return (
                      <button
                        key={cmd.id}
                        onClick={() => {
                          cmd.action();
                          onClose();
                        }}
                        // 選択状態のスタイル（bg-surface-hover）を動的に付与
                        className={`w-full flex items-center px-4 py-2.5 text-left transition-colors group ${isSelected ? 'bg-surface-hover text-fg' : 'hover:bg-surface-subtle'}`}
                      >
                        <Icon
                          className={`w-4 h-4 mr-3 transition-colors ${isSelected ? 'text-neon' : 'text-fg-subtle group-hover:text-neon'}`}
                        />
                        <span
                          className={`text-sm font-medium transition-colors ${isSelected ? 'text-fg' : 'text-fg-secondary group-hover:text-fg'}`}
                        >
                          {cmd.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* 2. タスク一覧 */}
              {filteredTasks.length > 0 && (
                <div className="mb-2">
                  <div className="px-4 py-1.5 text-[10px] font-bold text-fg-subtle uppercase tracking-wider bg-surface-faint border-y border-line-subtle mb-1">
                    Matching Tasks
                  </div>
                  {filteredTasks.map((task) => {
                    const globalIdx = totalItems.findIndex(
                      (item) => item.type === 'task' && item.id === task.id,
                    );
                    const isSelected = globalIdx === activeIndex;

                    return (
                      <button
                        key={task.id}
                        onClick={() => {
                          onTaskClick(task);
                          onClose();
                        }}
                        className={`w-full flex items-center justify-between px-4 py-2.5 text-left transition-colors group ${isSelected ? 'bg-surface-hover text-fg' : 'hover:bg-surface-subtle'}`}
                      >
                        <div className="flex items-center min-w-0 flex-1 pr-4">
                          <CheckSquare
                            className={`w-4 h-4 mr-3 shrink-0 ${isSelected ? 'text-fg' : 'text-fg-subtle'}`}
                          />
                          <span
                            className={`text-sm font-medium truncate ${isSelected ? 'text-fg' : 'text-fg-secondary'}`}
                          >
                            {task.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          {task.start_date && (
                            <span className="text-xs text-fg-subtle flex items-center gap-1 font-mono">
                              <Calendar className="w-3 h-3 text-fg-faint" />
                              {getDateShortString(task.start_date, 'hyphen')}
                            </span>
                          )}
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded border border-line-subtle text-fg-muted bg-surface-faint uppercase tracking-wider">
                            {task.status}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* 3. Paperlessドキュメント一覧 */}
              {filteredDocuments.length > 0 && (
                <div className="mb-2">
                  <div className="px-4 py-1.5 text-[10px] font-bold text-fg-subtle uppercase tracking-wider bg-surface-faint border-y border-line-subtle mb-1">
                    Matching Documents
                  </div>
                  {filteredDocuments.map((document) => {
                    const globalIdx = totalItems.findIndex(
                      (item) =>
                        item.type === 'document' &&
                        item.id === String(document.id),
                    );
                    const isSelected = globalIdx === activeIndex;

                    return (
                      <div
                        key={document.id}
                        className={`w-full flex items-center transition-colors group ${isSelected ? 'bg-surface-hover text-fg' : 'hover:bg-surface-subtle'}`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onDocumentClick(document.paperless_id);
                            onClose();
                          }}
                          className="flex-1 min-w-0 flex items-center px-4 py-2.5 text-left"
                        >
                          <FileStack
                            className={`w-4 h-4 mr-3 shrink-0 ${isSelected ? 'text-neon' : 'text-fg-subtle'}`}
                          />
                          <span
                            className={`text-sm font-medium truncate ${isSelected ? 'text-fg' : 'text-fg-secondary'}`}
                          >
                            {document.title}
                          </span>
                        </button>
                        {onDocumentOpenOnPC && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void onDocumentOpenOnPC(document.paperless_id);
                              onClose();
                            }}
                            title="PCで開く"
                            aria-label="PCで開く"
                            className="mr-2 p-2 rounded-lg text-status-info hover:bg-surface-hover hover:text-status-info transition-colors shrink-0"
                          >
                            <MonitorUp className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 4. ノート一覧 */}
              {filteredNotes.length > 0 && (
                <div className="mb-2">
                  <div className="px-4 py-1.5 text-[10px] font-bold text-fg-subtle uppercase tracking-wider bg-surface-faint border-y border-line-subtle mb-1">
                    Matching Notes
                  </div>
                  {filteredNotes.map((note) => {
                    const globalIdx = totalItems.findIndex(
                      (item) =>
                        item.type === 'note' && item.id === String(note.id),
                    );
                    const isSelected = globalIdx === activeIndex;

                    return (
                      <button
                        key={note.id}
                        onClick={() => {
                          onNoteClick(note);
                          onClose();
                        }}
                        className={`w-full flex items-center px-4 py-2.5 text-left transition-colors group ${isSelected ? 'bg-surface-hover text-fg' : 'hover:bg-surface-subtle'}`}
                      >
                        <FileText
                          className={`w-4 h-4 mr-3 shrink-0 ${isSelected ? 'text-neon' : 'text-fg-subtle'}`}
                        />
                        <div className="min-w-0">
                          <span
                            className={`text-sm font-medium truncate block ${isSelected ? 'text-fg' : 'text-fg-secondary'}`}
                          >
                            {note.title || 'Untitled'}
                          </span>
                          {note.content && (
                            <span className="text-xs text-fg-subtle truncate block">
                              {note.content}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* 5. スマートアクション */}
              {search.trim().length > 0 && (
                <div className="mt-2 border-t border-line pt-2 bg-inset-subtle">
                  <div className="px-4 py-1.5 text-[10px] font-bold text-neon uppercase tracking-wider mb-1">
                    Smart Actions
                  </div>

                  {/* 各アクションにインデックス判定を追加 */}
                  {(() => {
                    const createIdx = totalItems.findIndex(
                      (i) => i.type === 'smart-create',
                    );
                    const magicIdx = totalItems.findIndex(
                      (i) => i.type === 'smart-magic',
                    );
                    const aiIdx = totalItems.findIndex(
                      (i) => i.type === 'smart-ai',
                    );

                    return (
                      <>
                        <button
                          onClick={() => {
                            onNewTask({ title: search });
                            onClose();
                          }}
                          className={`w-full flex items-center px-4 py-3 text-left transition-colors ${activeIndex === createIdx ? 'bg-surface-hover text-fg' : 'hover:bg-surface-hover'}`}
                        >
                          <Plus className="w-4 h-4 mr-3 text-status-info" />
                          <span className="text-sm font-medium text-fg-secondary">
                            Create task:{' '}
                            <span className="text-fg">"{search}"</span>
                          </span>
                        </button>

                        <button
                          onClick={handleMagicCreate}
                          className={`w-full flex items-center px-4 py-3 text-left transition-colors ${activeIndex === magicIdx ? 'bg-surface-hover text-fg' : 'hover:bg-surface-hover'}`}
                        >
                          <Wand2 className="w-4 h-4 mr-3 text-purple-400" />
                          <div className="flex-1">
                            <span className="text-sm font-medium text-fg-secondary block">
                              Magic Create task:{' '}
                              <span className="text-fg">"{search}"</span>
                            </span>
                          </div>
                          <ArrowRight
                            className={`w-4 h-4 text-fg-muted transition-opacity ${activeIndex === magicIdx ? 'opacity-100' : 'opacity-0'}`}
                          />
                        </button>

                        <button
                          onClick={handleBrainstorm}
                          className={`w-full flex items-center px-4 py-3 text-left transition-colors ${activeIndex === aiIdx ? 'bg-surface-hover text-fg' : 'hover:bg-surface-hover'}`}
                        >
                          <MessageSquare className="w-4 h-4 mr-3 text-status-success" />
                          <span className="text-sm font-medium text-fg-secondary">
                            Ask Atlas AI about{' '}
                            <span className="text-fg">"{search}"</span>
                          </span>
                        </button>
                      </>
                    );
                  })()}
                </div>
              )}

              {!search.trim() && filteredCommands.length === 0 && (
                <div className="px-4 py-8 text-center text-sm text-fg-subtle">
                  Start typing to explore...
                </div>
              )}
            </>
          )}
        </div>

        {/* フッター */}
        <div className="px-4 py-2 bg-inset border-t border-line-subtle text-[10px] text-fg-subtle uppercase tracking-wider flex justify-between shrink-0">
          <span>↑↓ to navigate • Enter to select</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
}
