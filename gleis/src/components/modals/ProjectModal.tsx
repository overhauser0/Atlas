// gleis/src/components/modals/ProjectModal.tsx
'use client';
import { useState, KeyboardEvent } from 'react';
import {
  X,
  FolderKanban,
  Plus,
  Trash2,
  Send,
  Calendar,
  ListChecks,
  Search,
  LinkIcon,
  ExternalLink,
  Maximize2,
  MessageSquare,
} from 'lucide-react';
import { Task } from '@/types';
import SimpleList from '@/components/ui/SimpleList';
import Card from '@/components/ui/Card';
import { useToast } from '@/components/ui/Toast';
import { atlasFetch } from '@atlas/shared/api';
import { getStatusColor, sortByStartDate } from '@/utils/task';
import { getDateShortString } from '@atlas/shared/date';
import ProgressBar from '@/components/ui/ProgressBar';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  parentTask: Task | null;
  subTasks: Task[];
  allTasks: Task[];
  handleGleisLink: (url: string, callback?: () => void) => void;
  openTaskModal: (task?: Partial<Task>) => void;
}

interface DraftTask {
  title: string;
  start_date: string;
}

export default function ProjectModal({
  isOpen,
  onClose,
  onSuccess,
  parentTask,
  subTasks,
  allTasks,
  handleGleisLink,
  openTaskModal,
}: Props) {
  const { addToast } = useToast();

  const [drafts, setDrafts] = useState<DraftTask[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [isLinkSelectorOpen, setIsLinkSelectorOpen] = useState(false);
  const [linkSearchQuery, setLinkSearchQuery] = useState('');
  const [isLinking, setIsLinking] = useState(false);

  if (!isOpen || !parentTask) return null;

  const completedCount = subTasks.filter((t) => t.status === 'Done').length;
  const totalCount = subTasks.length;
  const progressPercent =
    totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);
  const sortedSubTasks = sortByStartDate(subTasks);

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && inputValue.trim() !== '') {
      e.preventDefault();
      const today = new Date().toLocaleDateString('sv-SE');
      setDrafts([...drafts, { title: inputValue.trim(), start_date: today }]);
      setInputValue('');
    }
  };

  const removeDraft = (index: number) => {
    setDrafts(drafts.filter((_, i) => i !== index));
  };

  const updateDraftDate = (index: number, newDate: string) => {
    const newDrafts = [...drafts];
    newDrafts[index].start_date = newDate;
    setDrafts(newDrafts);
  };

  const handleBulkSubmit = async () => {
    if (drafts.length === 0) return;
    setIsSubmitting(true);
    try {
      const payload = {
        pieces: drafts.map((draft) => ({
          title: draft.title,
          parent_id: parentTask.id,
          start_date: draft.start_date,
        })),
      };

      const response = await atlasFetch('/pieces/bulk', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        setDrafts([]);
        onSuccess();
        onClose();
      }
    } catch (error) {
      console.error('Failed to create sub tasks:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLinkExistingTask = async (taskId: string) => {
    setIsLinking(true);
    try {
      const response = await atlasFetch(`/pieces/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ parent_id: parentTask.id }),
      });
      if (response.ok) {
        setIsLinkSelectorOpen(false);
        setLinkSearchQuery('');
        onSuccess();
        addToast('既存タスクをプロジェクトに追加しました', 'info');
      }
    } catch (error) {
      console.error('Failed to link task:', error);
      addToast('タスクの追加に失敗しました', 'alert');
    } finally {
      setIsLinking(false);
    }
  };

  const filteredLinkableTasks = allTasks.filter((t) => {
    if (t.id === parentTask.id || t.parent_id === parentTask.id) return false;
    if (!linkSearchQuery) return true;
    return t.title.toLowerCase().includes(linkSearchQuery.toLowerCase());
  });

  return (
    <>
      <div className="absolute inset-0 z-20 flex min-h-0 min-w-0 flex-col overflow-hidden bg-canvas/95 backdrop-blur-md animate-in fade-in duration-200">
        {/* Header */}
        <header className="sticky top-0 z-10 flex flex-wrap items-center gap-x-3 gap-y-3 border-b border-line-subtle bg-surface-elevated/90 px-5 py-4 shadow-sm">
          <div className="order-1 flex min-w-0 flex-1 items-center gap-4">
            <div className="p-2.5 rounded-xl bg-linear-to-br from-violet-500/20 to-violet-600/10 border border-violet-500/20 text-status-violet shrink-0">
              <FolderKanban className="w-5 h-5" />
            </div>
            <div className="min-w-0 pr-4">
              <div className="text-[10px] font-bold tracking-widest text-fg-subtle uppercase mb-0.5">
                Project Workspace
              </div>
              <h2 className="text-sm md:text-base font-bold text-fg truncate">
                {parentTask.title}
              </h2>
            </div>
          </div>

          <div className="order-3 flex w-full flex-wrap items-center gap-2 md:order-2 md:w-auto">
            <div className="flex items-center gap-2 bg-inset border border-line px-2.5 py-1.5 rounded-lg">
              <div
                className={`w-2 h-2 rounded-full ${getStatusColor(parentTask.status)}`}
              />
              <span className="text-xs font-medium text-fg-secondary">
                {parentTask.status}
              </span>
            </div>

            {parentTask.start_date && (
              <div className="flex items-center gap-1.5 text-xs text-fg-muted bg-inset border border-line px-2.5 py-1.5 rounded-lg">
                <Calendar className="w-3.5 h-3.5" />
                <span className="font-mono mt-0.5">
                  {getDateShortString(parentTask.start_date)}
                </span>
              </div>
            )}

            {parentTask.url && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  handleGleisLink(parentTask.url, onClose);
                }}
                className="flex items-center gap-1.5 rounded-lg border border-violet-500/20 bg-violet-500/10 px-2.5 py-1.5 text-xs font-bold text-status-violet transition-colors hover:bg-violet-500/20 hover:text-status-violet"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Link
              </button>
            )}

            <button
              onClick={() => openTaskModal(parentTask)}
              className="px-3 py-1.5 text-fg-muted hover:text-status-violet hover:bg-violet-500/10 border border-transparent hover:border-violet-500/20 rounded-lg transition-all flex items-center gap-1.5 text-xs font-bold"
              title="タスク詳細を開く"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Open Task</span>
            </button>
          </div>

          <button
            onClick={onClose}
            className="order-2 shrink-0 rounded-full border border-transparent bg-inset p-2.5 text-fg-muted transition-all hover:border-line hover:bg-surface-hover hover:text-fg md:order-3"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-6 overflow-hidden px-4 py-6 lg:grid-cols-2 lg:grid-rows-1">
          {/* 1. 既存タスク一覧 */}
          <section className="flex min-h-0 flex-col gap-2">
            {parentTask.note && (
              <article className="shrink-0 overflow-hidden rounded-2xl border border-line bg-linear-to-br from-white/5 to-transparent shadow-lg mb-2">
                <div className="flex items-center gap-2 border-b border-line-subtle px-4 py-3">
                  <MessageSquare className="h-4 w-4 text-status-violet" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-fg-secondary">
                    Note
                  </h3>
                </div>
                <p className="whitespace-pre-wrap wrap-break-word px-4 py-4 text-sm leading-relaxed text-fg-secondary">
                  {parentTask.note}
                </p>
              </article>
            )}
            <div className="flex items-end justify-between px-1">
              <h3 className="text-sm font-bold text-fg-secondary flex items-center gap-2">
                <ListChecks className="w-4 h-4 text-fg-subtle" />
                Progress
              </h3>
              {totalCount > 0 && (
                <span className="text-xs font-mono text-fg-muted">
                  {completedCount} / {totalCount} Done
                </span>
              )}
            </div>

            {/* Progress Bar */}
            {totalCount > 0 && (
              <ProgressBar
                percent={progressPercent}
                fromColor="#8b5cf6"
                toColor="#34d399"
                fillClassName="duration-1000 ease-out"
              />
            )}

            {/* SimpleListコンポーネント */}
            <div className="min-h-0 flex-1 overflow-y-auto bg-inset rounded-xl border border-line-subtle p-1 noir-scrollbar">
              <SimpleList
                tasks={sortedSubTasks}
                onTaskClick={(task) => {
                  if (openTaskModal) openTaskModal(task);
                }}
              />
            </div>
          </section>

          {/* 2. 新規追加 UI (Staging Area) */}
          <Card
            size="lg"
            className="min-h-0 overflow-y-auto relative noir-scrollbar"
          >
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 h-px bg-linear-to-r from-transparent via-violet-500/50 to-transparent" />

            <h3 className="text-xs font-bold text-status-violet uppercase tracking-widest mb-5 flex items-center gap-2">
              <Plus className="w-4 h-4" />
              Add Sub Tasks
            </h3>

            <button
              onClick={() => setIsLinkSelectorOpen(true)}
              className="text-xs font-medium text-fg-muted hover:text-status-violet flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-violet-500/10 transition-colors border border-transparent hover:border-violet-500/20 mb-2"
            >
              <Search className="w-3.5 h-3.5" />
              既存タスクを検索
            </button>

            {/* ドラフト（未保存）タスクのリスト */}
            {drafts.length > 0 && (
              <div className="mb-6 space-y-2.5">
                {drafts.map((draft, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between group py-2.5 px-3 border border-line rounded-lg hover:border-line-strong transition-colors animate-in fade-in slide-in-from-left-2 duration-200"
                  >
                    <div className="flex items-center gap-3 text-sm text-blue-100 flex-1 min-w-0 pr-4">
                      <div className="w-1 h-4 rounded-full bg-violet-500/50 shrink-0" />
                      <span className="truncate">{draft.title}</span>
                    </div>

                    <div className="flex items-center gap-2 md:gap-3 shrink-0">
                      <div className="relative flex items-center">
                        <Calendar className="hidden md:inline w-3.5 h-3.5 text-fg-subtle absolute left-2.5 pointer-events-none" />
                        <input
                          type="date"
                          value={draft.start_date}
                          onChange={(e) => updateDraftDate(idx, e.target.value)}
                          className="border border-line-subtle rounded-md py-1.5 pl-2 md:pl-8 pr-2 text-xs md:text-sm text-fg-secondary focus:outline-none focus:border-blue-500/50 transition-colors cursor-pointer"
                        />
                      </div>
                      <button
                        onClick={() => removeDraft(idx)}
                        className="p-1.5 text-fg-subtle hover:text-status-danger hover:bg-red-400/10 rounded-md transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* 高速入力フィールド */}
            <div className="relative group">
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="新しいタスクを入力して Enter..."
                className="w-full bg-inset border border-line rounded-xl py-4 pl-4 pr-16 text-sm text-fg placeholder:text-fg-muted focus:outline-none focus:border-neon focus:ring-1 focus:ring-neon/30 transition-all"
              />
              {inputValue.trim() !== '' && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2 text-status-info pointer-events-none animate-in fade-in">
                  <span className="text-[10px] font-bold border border-blue-500/30 rounded px-2 py-1 bg-blue-500/10">
                    ENTER
                  </span>
                </div>
              )}
            </div>

            {/* バルク送信ボタン */}
            {drafts.length > 0 && (
              <div className="flex justify-end mt-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                <button
                  onClick={handleBulkSubmit}
                  disabled={isSubmitting}
                  className="px-6 py-3 text-sm font-bold rounded-xl flex items-center gap-2.5 transition-all bg-linear-to-r from-violet-600 to-violet-500 hover:from-violet-500 hover:to-violet-400 text-white shadow-[0_0_20px_rgba(139,92,246,0.4)] hover:shadow-[0_0_25px_rgba(139,92,246,0.6)] disabled:opacity-50 disabled:shadow-none"
                >
                  {isSubmitting ? (
                    'Saving...'
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      Save {drafts.length}{' '}
                      {drafts.length === 1 ? 'Task' : 'Tasks'}
                    </>
                  )}
                </button>
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* 既存タスクリンク用モーダル (Command Palette) */}
      {isLinkSelectorOpen && (
        <div
          className="fixed inset-0 z-70 flex items-center justify-center p-4 bg-backdrop backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setIsLinkSelectorOpen(false)}
        >
          <div
            className="noir-glass w-full max-w-md rounded-2xl flex flex-col overflow-hidden border border-line shadow-2xl animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()} // 中身のクリックで閉じないように
          >
            {/* 検索ヘッダー */}
            <div className="p-4 border-b border-line flex items-center gap-3 bg-inset">
              <Search className="w-5 h-5 text-fg-muted shrink-0" />
              <input
                autoFocus
                type="text"
                value={linkSearchQuery}
                onChange={(e) => setLinkSearchQuery(e.target.value)}
                placeholder="既存のタスクを検索して追加..."
                className="flex-1 bg-transparent text-fg text-sm focus:outline-none placeholder:text-fg-faint"
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setIsLinkSelectorOpen(false);
                }}
              />
              <button
                onClick={() => setIsLinkSelectorOpen(false)}
                className="text-fg-subtle hover:text-fg transition-colors shrink-0 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 検索結果リスト */}
            <div className="max-h-75 overflow-y-auto p-2 noir-scrollbar bg-inset-subtle">
              {filteredLinkableTasks.length === 0 ? (
                <div className="p-6 text-center text-sm text-fg-subtle">
                  タスクが見つかりません
                </div>
              ) : (
                <div className="space-y-1">
                  {filteredLinkableTasks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      disabled={isLinking}
                      onClick={() => handleLinkExistingTask(t.id)}
                      className="w-full text-left p-3 text-sm text-fg-secondary hover:text-fg hover:bg-surface-hover rounded-lg flex items-center gap-3 transition-colors group disabled:opacity-50"
                    >
                      <LinkIcon className="w-4 h-4 shrink-0 text-violet-500/50 group-hover:text-status-violet" />
                      <span className="truncate flex-1">{t.title}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
