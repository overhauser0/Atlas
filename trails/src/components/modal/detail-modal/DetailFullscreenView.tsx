'use client';

import React, { useRef, useState } from 'react';
import {
  AlignLeft,
  ArrowDownToLine,
  Calendar,
  CheckSquare,
  Eye,
  FileText,
  ImagePlus,
  Info,
  ListTodo,
  Loader2,
  Minimize2,
  PenLine,
  RefreshCw,
  Save,
  Tag,
} from 'lucide-react';
import type { LifeItem, Person } from '@/types';
import type { PieceBodyParagraphInput } from '@atlas/shared/domain';
import { toggleChecklistLine } from '@atlas/shared/markdown';
import { ALLOWED_MEDIA_ACCEPT } from '@atlas/shared/media';
import { useLocalPieceImageUpload } from '@atlas/shared/hooks/useLocalPieceImageUpload';
import { useMarkdownAssist } from '@atlas/shared/hooks/useMarkdownAssist';
import {
  PIECE_NOTE_MAX_LENGTH,
  fetchPieceBlocks,
  type NotionBlock,
} from '@atlas/shared/notion';
import type { PieceShareAction } from '@atlas/shared/share';
import MarkdownPreview from '@/components/ui/MarkdownPreview';
import PageHeader from '@/components/ui/PageHeader';
import ShareMenuButton from '@/components/ui/ShareMenuButton';
import SlashCommandMenu from '@/components/ui/SlashCommandMenu';
import { useToast } from '@/components/ui/Toast';
import DetailDateTimeSection from './DetailDateTimeSection';
import DetailTagsSection from './DetailTagsSection';
import DetailImmichSection from './DetailImmichSection';
import DetailSparksSection from './DetailSparksSection';
import NotionBodyViewer from './NotionBodyViewer';

type LinkedPerson = Pick<Person, 'id' | 'family_name' | 'given_name'>;

interface DetailFullscreenViewProps {
  isVisible: boolean;
  item: Partial<LifeItem> | null;
  formData: LifeItem;
  setFormData: React.Dispatch<React.SetStateAction<LifeItem>>;
  isPiece: boolean;
  isSaveBtnNeeds: boolean;
  isSaving: boolean;
  isDeleting: boolean;
  isExistingNotionPiece: boolean;
  isExistingLocalPiece: boolean;
  isLoadingLocalBody: boolean;
  localBodyError: string;
  onRefreshLocalBody: () => void;
  onAppendLocalSparks: (paragraphs: PieceBodyParagraphInput[]) => Promise<void>;
  isMovingNoteToBody: boolean;
  hasInvalidSchedule: boolean;
  noteLength: number;
  isNoteTooLong: boolean;
  shareActions: PieceShareAction[];
  isShareMenuOpen: boolean;
  setIsShareMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  shareMenuRef: React.RefObject<HTMLDivElement>;
  setIsMoreMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsStatusMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  onExitFullscreen: () => void;
  onClose: () => void;
  onSave: () => Promise<void>;
  onSendToPC?: (url: string) => void;
  onSendToDevice?: (
    deviceId: string,
    deviceName: string,
    pieceId: string,
    source: 'NOTION' | 'LOCAL',
  ) => void;
  onMoveNoteToBody: () => Promise<void>;
  linkedPeople: LinkedPerson[];
  onLinkPerson: (person: LinkedPerson) => Promise<boolean>;
  onAddSuggestedPrefs: (prefsToAdd: string[]) => void;
  notionBlocks: NotionBlock[] | null;
  isLoadingBlocks: boolean;
  blocksError: string;
  onRefreshBlocks: () => void;
  onBlocksAppended: (appended: NotionBlock[]) => void;
  renderMoreMenu: (buttonClassName: string) => React.ReactNode;
  renderSourceToggle: () => React.ReactNode;
  renderStatusSelect: () => React.ReactNode;
  renderUrlField: () => React.ReactNode;
  renderPeopleSection: () => React.ReactNode;
}

export default function DetailFullscreenView({
  isVisible,
  item,
  formData,
  setFormData,
  isPiece,
  isSaveBtnNeeds,
  isSaving,
  isDeleting,
  isExistingNotionPiece,
  isExistingLocalPiece,
  isLoadingLocalBody,
  localBodyError,
  onRefreshLocalBody,
  onAppendLocalSparks,
  isMovingNoteToBody,
  hasInvalidSchedule,
  noteLength,
  isNoteTooLong,
  shareActions,
  isShareMenuOpen,
  setIsShareMenuOpen,
  shareMenuRef,
  setIsMoreMenuOpen,
  setIsStatusMenuOpen,
  onExitFullscreen,
  onClose,
  onSave,
  onSendToPC,
  onSendToDevice,
  onMoveNoteToBody,
  linkedPeople,
  onLinkPerson,
  onAddSuggestedPrefs,
  notionBlocks,
  isLoadingBlocks,
  blocksError,
  onRefreshBlocks,
  onBlocksAppended,
  renderMoreMenu,
  renderSourceToggle,
  renderStatusSelect,
  renderUrlField,
  renderPeopleSection,
}: DetailFullscreenViewProps) {
  const { addToast } = useToast();
  const [bodyMode, setBodyMode] = useState<'edit' | 'preview'>('edit');
  const bodyTextareaRef = useRef<HTMLTextAreaElement>(null);

  const bodyText = formData.body ?? '';

  const {
    isUploading: isUploadingBodyImage,
    isDragOver: isBodyImageDragOver,
    fileInputRef: bodyImageFileInputRef,
    handlePaste: handleBodyPaste,
    handleDragOver: handleBodyDragOver,
    handleDragLeave: handleBodyDragLeave,
    handleDrop: handleBodyDrop,
    handleFileInputChange: handleBodyImageFileChange,
    openFilePicker: openBodyImagePicker,
  } = useLocalPieceImageUpload({
    pieceId: isExistingLocalPiece ? formData.id : null,
    value: bodyText,
    onChange: (nextBody) =>
      setFormData((prev) => ({ ...prev, body: nextBody })),
    textareaRef: bodyTextareaRef,
    disabled: isLoadingLocalBody || formData.source !== 'LOCAL',
    onUploaded: () => addToast('画像をアップロードしました', 'info'),
    onError: (message) => addToast(message, 'alert'),
  });

  const bodyAssist = useMarkdownAssist({
    value: bodyText,
    onChange: (nextBody) =>
      setFormData((prev) => ({ ...prev, body: nextBody })),
    textareaRef: bodyTextareaRef,
    disabled:
      isLoadingLocalBody || bodyMode !== 'edit' || formData.source !== 'LOCAL',
    onInsertImage: openBodyImagePicker,
  });

  const handleToggleBodyChecklist = (lineIndex: number) => {
    const next = toggleChecklistLine(bodyText, lineIndex);
    if (next === bodyText) return;
    setFormData((prev) => ({ ...prev, body: next }));
  };

  const handleInsertBodyChecklist = () => {
    const el = bodyTextareaRef.current;
    if (!el) {
      const next = bodyText ? `${bodyText.trimEnd()}\n- [ ] ` : '- [ ] ';
      setFormData((prev) => ({ ...prev, body: next }));
      return;
    }
    const start = el.selectionStart ?? bodyText.length;
    const end = el.selectionEnd ?? bodyText.length;
    const prefix =
      start > 0 && bodyText[start - 1] !== '\n' ? '\n- [ ] ' : '- [ ] ';
    const next = `${bodyText.slice(0, start)}${prefix}${bodyText.slice(end)}`;
    setFormData((prev) => ({ ...prev, body: next }));
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + prefix.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const fullscreenIcon =
    formData.type === 'Task' ? (
      <CheckSquare />
    ) : formData.type === 'Note' ? (
      <FileText />
    ) : (
      <Calendar />
    );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-modal-title"
      className={`fixed inset-0 z-[60] bg-gray-100 transition-opacity duration-200 ${
        isVisible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div className="mx-auto flex h-full w-full max-w-7xl flex-col overflow-hidden px-4 pt-3.5 md:px-8 md:pt-8 md:pb-6">
        <PageHeader
          icon={fullscreenIcon}
          title={formData.title || (item ? '詳細編集' : '新規作成')}
          titleId="detail-modal-title"
          subtitle={
            formData.source === 'NOTION'
              ? 'Notion Piece'
              : formData.source === 'LOCAL'
                ? 'Local Piece'
                : undefined
          }
          onBack={onClose}
          backLabel="閉じる"
          nowrap
          className="mb-3 md:mb-5"
          actions={
            <>
              <button
                type="button"
                onClick={onExitFullscreen}
                aria-label="コンパクト表示に戻す"
                title="コンパクト表示に戻す"
                className="trails-nav-icon-btn"
              >
                <Minimize2 className="h-4 w-4" />
              </button>

              <ShareMenuButton
                actions={shareActions}
                isOpen={isShareMenuOpen}
                menuRef={shareMenuRef}
                buttonClassName="trails-nav-icon-btn hover:text-primary-600"
                onToggle={() => {
                  setIsMoreMenuOpen(false);
                  setIsStatusMenuOpen(false);
                  setIsShareMenuOpen((open) => !open);
                }}
                onCloseMenu={() => setIsShareMenuOpen(false)}
                onSendToPC={onSendToPC}
                onSendToDevice={onSendToDevice}
                onAfterSendToPC={onClose}
                iconClassName="h-4 w-4"
              />

              {renderMoreMenu('trails-nav-icon-btn')}

              {isSaveBtnNeeds && (
                <button
                  type="button"
                  onClick={() => void onSave()}
                  disabled={
                    isSaving ||
                    isDeleting ||
                    isMovingNoteToBody ||
                    hasInvalidSchedule ||
                    isNoteTooLong
                  }
                  className="trails-btn-primary px-3.5 py-2 text-xs md:text-sm"
                >
                  {isSaving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <Save className="h-4 w-4" />
                      <span className="hidden sm:inline">Save</span>
                    </>
                  )}
                </button>
              )}
            </>
          }
        />

        <main className="flex min-h-0 flex-1 flex-col overflow-y-auto md:overflow-hidden">
          <div className="grid w-full flex-1 grid-cols-1 gap-4 pb-10 md:h-full md:grid-cols-12 md:gap-5 md:overflow-hidden md:pb-0">
            {/* 左ペイン：基本情報・日時・タグ・URL・人物 */}
            <div className="md:col-span-5 lg:col-span-4 space-y-4 md:overflow-y-auto no-scrollbar md:pr-1">
              {formData.imageUrl && (
                <div className="h-44 overflow-hidden rounded-3xl border border-gray-100 bg-gray-200 shadow-sm">
                  <img
                    src={formData.imageUrl}
                    alt="Cover"
                    className="h-full w-full object-cover"
                  />
                </div>
              )}

              {/* 基本情報 Card */}
              <section className="bg-white rounded-3xl border border-gray-100 p-5 shadow-sm space-y-3.5">
                <span className="trails-section-label block">Basic Info</span>

                <input
                  value={formData.title}
                  onChange={(e) =>
                    setFormData({ ...formData, title: e.target.value })
                  }
                  placeholder="Title"
                  className="w-full font-bold text-xl text-gray-900 placeholder-gray-400 focus:outline-none border-b border-gray-100 pb-2"
                />

                {renderSourceToggle()}

                {isPiece && (
                  <div className="grid grid-cols-2 gap-2.5">
                    {renderStatusSelect()}
                    <div className="relative flex-1 min-w-0">
                      <Tag className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                      <select
                        aria-label="Type"
                        value={formData.type || 'Event'}
                        onChange={(e) =>
                          setFormData({ ...formData, type: e.target.value })
                        }
                        className="w-full bg-gray-50 py-3 pl-9 pr-3 rounded-xl text-sm text-gray-700 font-medium focus:outline-none border border-gray-100 appearance-none"
                      >
                        <option value="Task">Task</option>
                        <option value="Event">Event</option>
                        <option value="Note">Note</option>
                      </select>
                    </div>
                  </div>
                )}
              </section>

              {/* 日時 Card */}
              <DetailDateTimeSection
                startDate={formData.start_date}
                startTime={formData.start_time ?? null}
                endDate={formData.end_date ?? null}
                endTime={formData.end_time ?? null}
                onChange={(updates) =>
                  setFormData((prev) => ({ ...prev, ...updates }))
                }
              />

              {/* タグ・分類 Card */}
              {isPiece && (
                <DetailTagsSection
                  topics={formData.topics || []}
                  flags={formData.flags || []}
                  fkw={formData.fkw || []}
                  prefs={formData.prefs || []}
                  onChange={(updates) =>
                    setFormData((prev) => ({ ...prev, ...updates }))
                  }
                />
              )}

              {/* URL & People Card */}
              <section className="bg-white rounded-3xl border border-gray-100 p-5 shadow-sm space-y-3.5">
                <span className="trails-section-label block">
                  Links &amp; People
                </span>
                <div className="flex flex-col gap-3">
                  {renderUrlField()}
                  {renderPeopleSection()}
                </div>
              </section>
            </div>

            {/* 右ペイン：Note・Immich 写真・未消化 Spark・本文 */}
            <div className="md:col-span-7 lg:col-span-8 flex flex-col gap-4 md:overflow-y-auto trails-scrollbar md:pr-1">
              <section className="bg-white rounded-3xl border border-gray-100 p-4 md:p-5 shadow-sm flex flex-col gap-2.5 shrink-0">
                <div className="flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-1.5">
                    <AlignLeft className="w-3.5 h-3.5 text-primary-500" />
                    <label
                      htmlFor="detail-note-textarea"
                      className="trails-section-label"
                    >
                      Note
                    </label>
                  </div>
                  <div className="flex items-center gap-2.5">
                    {isPiece && (
                      <span
                        className={`font-mono text-[11px] ${
                          isNoteTooLong
                            ? 'text-red-500 font-bold'
                            : noteLength >= 800
                              ? 'text-amber-600'
                              : 'text-gray-400'
                        }`}
                      >
                        {noteLength} / {PIECE_NOTE_MAX_LENGTH}
                      </span>
                    )}
                    {(isExistingNotionPiece || formData.source === 'LOCAL') &&
                      (formData.note || '').trim() && (
                        <button
                          type="button"
                          onClick={() => void onMoveNoteToBody()}
                          disabled={isMovingNoteToBody || isLoadingLocalBody}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-primary-200 bg-primary-50 px-2.5 py-1 text-xs font-semibold text-primary-700 hover:bg-primary-100 disabled:opacity-50 transition-colors"
                          title={
                            isExistingNotionPiece
                              ? 'Note を Markdown ブロックに変換して Notion 本文へ移動し、Note 欄を空にします'
                              : 'Note を本文（Body）の末尾へ追記し、Note 欄を空にします'
                          }
                        >
                          {isMovingNoteToBody ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <ArrowDownToLine className="w-3.5 h-3.5" />
                          )}
                          <span>Bodyへ移動</span>
                        </button>
                      )}
                  </div>
                </div>
                <textarea
                  id="detail-note-textarea"
                  rows={2}
                  value={formData.note || ''}
                  onChange={(e) =>
                    setFormData({ ...formData, note: e.target.value })
                  }
                  placeholder="Add a note..."
                  className={`w-full resize-y rounded-2xl border bg-gray-50/60 px-3.5 py-2.5 text-sm leading-relaxed text-gray-800 placeholder:text-gray-400 focus:bg-white focus:outline-none trails-scrollbar ${
                    isNoteTooLong
                      ? 'border-red-300 focus:border-red-400'
                      : 'border-gray-100 focus:border-primary-300'
                  }`}
                />
                {isNoteTooLong && (
                  <p role="alert" className="text-xs text-red-500">
                    メモは{PIECE_NOTE_MAX_LENGTH}文字以内で入力してください。
                    {isExistingNotionPiece || formData.source === 'LOCAL'
                      ? '「Bodyへ移動」で本文へ退避できます。'
                      : ''}
                  </p>
                )}
              </section>

              {/* Immich 期間写真・アルバム・人物/都道府県提案（詳細ビュー限定） */}
              <DetailImmichSection
                pieceId={item?.id ?? null}
                pieceSource={formData.source}
                pieceTitle={formData.title}
                startDate={formData.start_date}
                startTime={formData.start_time ?? null}
                endDate={formData.end_date ?? null}
                endTime={formData.end_time ?? null}
                hasInvalidSchedule={hasInvalidSchedule}
                isPiece={isPiece}
                currentPrefs={formData.prefs || []}
                linkedPeople={linkedPeople}
                onLinkPerson={onLinkPerson}
                onAddPrefs={onAddSuggestedPrefs}
              />

              {/* LOCAL Piece：未消化 Spark（保存済み）＋ Markdown 本文エディタ */}
              {formData.source === 'LOCAL' && (
                <>
                  {isExistingLocalPiece && (
                    <DetailSparksSection
                      pieceId={formData.id}
                      pieceSource="LOCAL"
                      startDate={formData.start_date}
                      endDate={formData.end_date ?? null}
                      onAppendLocalParagraphs={onAppendLocalSparks}
                    />
                  )}
                  <section className="bg-white rounded-3xl border border-gray-100 p-5 md:p-6 shadow-sm flex flex-col gap-3 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <FileText className="w-3.5 h-3.5 text-primary-500" />
                        <label
                          htmlFor="detail-body-textarea"
                          className="trails-section-label"
                        >
                          Body (Markdown)
                        </label>
                        <span className="font-mono text-[11px] text-gray-400">
                          {bodyText.length.toLocaleString()} chars
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        <div className="inline-flex items-center rounded-xl bg-gray-100 p-0.5">
                          <button
                            type="button"
                            onClick={() => setBodyMode('edit')}
                            disabled={isLoadingLocalBody}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all disabled:opacity-50 ${
                              bodyMode === 'edit'
                                ? 'bg-white text-gray-900 shadow-xs'
                                : 'text-gray-500 hover:text-gray-700'
                            }`}
                          >
                            <PenLine className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setBodyMode('preview')}
                            disabled={isLoadingLocalBody}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all disabled:opacity-50 ${
                              bodyMode === 'preview'
                                ? 'bg-white text-primary-700 shadow-xs'
                                : 'text-gray-500 hover:text-gray-700'
                            }`}
                          >
                            <Eye className="w-3 h-3" />
                            <span>Preview</span>
                          </button>
                        </div>

                        {bodyMode === 'edit' && (
                          <>
                            <input
                              ref={bodyImageFileInputRef}
                              type="file"
                              accept={ALLOWED_MEDIA_ACCEPT}
                              multiple
                              onChange={handleBodyImageFileChange}
                              className="hidden"
                              aria-hidden="true"
                            />
                            <button
                              type="button"
                              onClick={openBodyImagePicker}
                              disabled={
                                isLoadingLocalBody || isUploadingBodyImage
                              }
                              className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-primary-600 transition-colors disabled:opacity-40"
                              title="画像を挿入（貼り付け・D&D対応 / 最大10MB）"
                              aria-label="本文に画像を挿入"
                            >
                              {isUploadingBodyImage ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-primary-500" />
                              ) : (
                                <ImagePlus className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={handleInsertBodyChecklist}
                              disabled={isLoadingLocalBody}
                              className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-primary-600 transition-colors disabled:opacity-40"
                              title="チェックリスト行を挿入 (- [ ])"
                              aria-label="本文にチェックリスト行を挿入"
                            >
                              <ListTodo className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}

                        {isExistingLocalPiece && (
                          <button
                            type="button"
                            onClick={onRefreshLocalBody}
                            disabled={isLoadingLocalBody}
                            className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-primary-600 transition-colors disabled:opacity-40"
                            title="本文を再読み込み"
                            aria-label="本文を再読み込み"
                          >
                            <RefreshCw
                              className={`w-3.5 h-3.5 ${
                                isLoadingLocalBody ? 'animate-spin text-primary-500' : ''
                              }`}
                            />
                          </button>
                        )}
                      </div>
                    </div>

                    {isLoadingLocalBody ? (
                      <div className="flex items-center justify-center gap-2 rounded-2xl border border-gray-100 bg-gray-50/60 px-4 py-8 text-xs text-gray-500">
                        <Loader2 className="w-4 h-4 animate-spin text-primary-500" />
                        <span>本文を読み込み中...</span>
                      </div>
                    ) : localBodyError ? (
                      <div className="flex items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-600">
                        <span>{localBodyError}</span>
                        <button
                          type="button"
                          onClick={onRefreshLocalBody}
                          className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                        >
                          再試行
                        </button>
                      </div>
                    ) : bodyMode === 'edit' ? (
                      <div className="relative flex flex-1 flex-col">
                        <textarea
                          ref={bodyTextareaRef}
                          id="detail-body-textarea"
                          value={bodyText}
                          onChange={bodyAssist.handleChange}
                          onKeyDown={bodyAssist.handleKeyDown}
                          onSelect={bodyAssist.handleSelect}
                          onBlur={bodyAssist.handleBlur}
                          onCompositionStart={bodyAssist.handleCompositionStart}
                          onCompositionEnd={bodyAssist.handleCompositionEnd}
                          onPaste={(e) => {
                            handleBodyPaste(e);
                            bodyAssist.handlePaste(e);
                          }}
                          onDragOver={handleBodyDragOver}
                          onDragLeave={handleBodyDragLeave}
                          onDrop={handleBodyDrop}
                          placeholder="Markdown で本文を記入...（行頭 / コマンド・Tab インデント・Ctrl+B/K・画像貼付対応）"
                          className={`w-full flex-1 min-h-[260px] resize-y rounded-2xl border p-3.5 text-sm md:text-base leading-relaxed text-gray-800 placeholder:text-gray-400 focus:border-primary-300 focus:bg-white focus:outline-none trails-scrollbar transition-colors ${
                            isBodyImageDragOver
                              ? 'border-primary-400 bg-primary-50/40'
                              : 'border-gray-100 bg-gray-50/60'
                          }`}
                        />
                        <SlashCommandMenu
                          menu={bodyAssist.slashMenu}
                          onSelect={bodyAssist.selectSlashItem}
                          onHover={bodyAssist.setActiveSlashIndex}
                        />
                        {isUploadingBodyImage && (
                          <div className="pointer-events-none absolute bottom-3 right-3 flex items-center gap-1.5 rounded-xl border border-primary-200 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-primary-600 shadow-xs backdrop-blur-sm">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            <span>画像をアップロード中...</span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="w-full min-h-[260px] rounded-2xl border border-gray-100 bg-gray-50/60 p-4 overflow-y-auto trails-scrollbar">
                        {bodyText.trim() ? (
                          <MarkdownPreview
                            content={bodyText}
                            onToggleChecklist={handleToggleBodyChecklist}
                          />
                        ) : (
                          <p className="text-sm text-gray-400 italic">
                            本文はまだありません
                          </p>
                        )}
                      </div>
                    )}
                  </section>
                </>
              )}

              {/* Notion由来かつ保存済み：未消化 Spark ＋ Notion 本文 */}
              {isExistingNotionPiece && (
                <>
                  <DetailSparksSection
                    pieceId={formData.id}
                    pieceSource="NOTION"
                    startDate={formData.start_date}
                    endDate={formData.end_date ?? null}
                    onBlocksAppended={onBlocksAppended}
                  />
                  <NotionBodyViewer
                    blocks={notionBlocks}
                    isLoading={isLoadingBlocks}
                    error={blocksError}
                    onRefresh={onRefreshBlocks}
                    onFetchChildren={(blockId) =>
                      fetchPieceBlocks(blockId, { depth: 1 })
                    }
                  />
                </>
              )}

              {/* 新規作成かつ Notion 選択時の案内 */}
              {!item && formData.source === 'NOTION' && (
                <div className="flex items-center gap-2.5 rounded-2xl border border-gray-200/80 bg-white/80 px-4 py-3 text-xs text-gray-500">
                  <Info className="w-4 h-4 shrink-0 text-primary-500" />
                  <span>
                    保存後に Notion 本文の閲覧と未消化 Spark の追記が利用できるようになります。
                  </span>
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
