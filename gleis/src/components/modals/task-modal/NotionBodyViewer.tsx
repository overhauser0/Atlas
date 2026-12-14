'use client';

import React, { useState } from 'react';
import { CheckSquare, FileText, Loader2, RefreshCw, Square } from 'lucide-react';
import {
  getNotionBlockContent,
  type NotionBlock,
  type NotionRichTextItem,
} from '@atlas/shared/notion';

interface NotionBodyViewerProps {
  blocks: NotionBlock[] | null;
  isLoading: boolean;
  error: string;
  onRefresh: () => void;
  onFetchChildren: (blockId: string) => Promise<NotionBlock[]>;
}

const isSafeExternalHref = (href: string): boolean =>
  /^https?:\/\//i.test(href);

function RichTextRuns({ items }: { items: NotionRichTextItem[] }) {
  return (
    <>
      {items.map((item, idx) => {
        const annotations = item.annotations ?? {};
        let node: React.ReactNode = item.plain_text;

        if (annotations.code) {
          node = (
            <code className="rounded bg-surface-hover px-1 py-0.5 font-mono text-[0.85em] text-status-info">
              {node}
            </code>
          );
        }
        if (annotations.bold) {
          node = <strong className="font-bold text-fg">{node}</strong>;
        }
        if (annotations.italic) {
          node = <em className="italic">{node}</em>;
        }
        if (annotations.strikethrough) {
          node = <del className="line-through text-fg-subtle">{node}</del>;
        }
        if (annotations.underline) {
          node = <span className="underline">{node}</span>;
        }
        if (item.href && isSafeExternalHref(item.href)) {
          node = (
            <a
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-status-info underline decoration-sky-400/40 underline-offset-2 hover:text-status-info"
            >
              {node}
            </a>
          );
        }

        return <React.Fragment key={idx}>{node}</React.Fragment>;
      })}
    </>
  );
}

function NotionBlockNode({
  block,
  depth,
  onFetchChildren,
}: {
  block: NotionBlock;
  depth: number;
  onFetchChildren: (blockId: string) => Promise<NotionBlock[]>;
}) {
  const hasPreloadedChildren = Array.isArray(block.children_blocks);
  const [isExpanded, setIsExpanded] = useState(hasPreloadedChildren);
  const [hasLoadedChildren, setHasLoadedChildren] =
    useState(hasPreloadedChildren);
  const [childBlocks, setChildBlocks] = useState<NotionBlock[]>(
    block.children_blocks ?? [],
  );
  const [isLoadingChildren, setIsLoadingChildren] = useState(false);
  const [childError, setChildError] = useState('');

  const type = block.type;
  const hasChildren = Boolean(block.has_children);

  const handleToggle = async () => {
    if (isExpanded) {
      setIsExpanded(false);
      return;
    }
    if (hasLoadedChildren) {
      setIsExpanded(true);
      return;
    }
    setIsLoadingChildren(true);
    setChildError('');
    try {
      const fetched = await onFetchChildren(block.id);
      setChildBlocks(fetched || []);
      setHasLoadedChildren(true);
      setIsExpanded(true);
    } catch (e) {
      console.error(`Failed to fetch child blocks for ${block.id}:`, e);
      setChildError('子ブロックの取得に失敗しました');
    } finally {
      setIsLoadingChildren(false);
    }
  };

  const toggleButton = hasChildren ? (
    <button
      type="button"
      onClick={() => void handleToggle()}
      disabled={isLoadingChildren}
      className={`ml-2 inline-flex items-center rounded border px-1.5 py-0.5 align-middle text-[10px] font-bold tracking-wider transition-colors select-none ${
        isLoadingChildren
          ? 'border-line-strong bg-surface-subtle text-fg-muted animate-pulse'
          : isExpanded
            ? 'border-line-strong bg-surface-subtle text-fg-muted hover:bg-surface-hover hover:text-fg-secondary'
            : 'border-neon/40 bg-neon/10 text-status-info hover:bg-neon/20 cursor-pointer'
      }`}
    >
      {isLoadingChildren ? 'LOADING...' : isExpanded ? '- CLOSE' : '+ NESTED'}
    </button>
  ) : null;

  const blockContent = getNotionBlockContent(block);
  let rendered: React.ReactNode = null;

  if (type === 'divider') {
    rendered = <hr className="my-2 border-line" />;
  } else if (!type || !blockContent || !Array.isArray(blockContent.rich_text)) {
    const fallbackText =
      type === 'image' ? '[画像]' : `[${type || 'ブロック'}]`;
    rendered = (
      <span className="my-1 block rounded-lg border border-line bg-surface-subtle px-2.5 py-1.5 text-xs italic text-fg-muted">
        {fallbackText} {toggleButton}
      </span>
    );
  } else {
    const richText = blockContent.rich_text;
    const plainText = richText.map((item) => item.plain_text).join('');

    switch (type) {
      case 'heading_1':
        rendered = (
          <h4 className="mt-3 mb-1 border-b border-line pb-1 text-base font-bold text-fg">
            <RichTextRuns items={richText} /> {toggleButton}
          </h4>
        );
        break;
      case 'heading_2':
        rendered = (
          <h5 className="mt-2.5 mb-1 text-sm font-bold text-fg">
            <RichTextRuns items={richText} /> {toggleButton}
          </h5>
        );
        break;
      case 'heading_3':
        rendered = (
          <h6 className="mt-2 mb-0.5 text-sm font-semibold text-fg-secondary">
            <RichTextRuns items={richText} /> {toggleButton}
          </h6>
        );
        break;
      case 'bulleted_list_item':
        rendered = (
          <div className="relative my-0.5 ml-4 whitespace-pre-wrap break-words text-fg-secondary before:absolute before:-left-3 before:text-fg-subtle before:content-['•']">
            <RichTextRuns items={richText} /> {toggleButton}
          </div>
        );
        break;
      case 'numbered_list_item':
        rendered = (
          <div className="my-0.5 ml-4 whitespace-pre-wrap break-words text-fg-secondary">
            <RichTextRuns items={richText} /> {toggleButton}
          </div>
        );
        break;
      case 'to_do': {
        const isChecked = Boolean(block.to_do?.checked);
        rendered = (
          <div
            className={`my-0.5 ml-1 flex items-start gap-2 ${
              isChecked ? 'text-fg-subtle line-through' : 'text-fg-secondary'
            }`}
          >
            {isChecked ? (
              <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-status-success" />
            ) : (
              <Square className="mt-0.5 h-4 w-4 shrink-0 text-fg-subtle" />
            )}
            <span className="whitespace-pre-wrap break-words">
              <RichTextRuns items={richText} /> {toggleButton}
            </span>
          </div>
        );
        break;
      }
      case 'quote':
        rendered = (
          <blockquote className="my-1 border-l-2 border-neon/60 bg-neon/5 pl-3 py-1 text-fg-secondary whitespace-pre-wrap break-words">
            <RichTextRuns items={richText} /> {toggleButton}
          </blockquote>
        );
        break;
      case 'callout':
        rendered = (
          <div className="my-1 rounded-xl border border-line bg-surface-subtle px-3 py-2 text-fg-secondary whitespace-pre-wrap break-words">
            <RichTextRuns items={richText} /> {toggleButton}
          </div>
        );
        break;
      case 'paragraph':
      default:
        if (plainText === '' && !hasChildren) {
          rendered = <div className="h-3" />;
        } else {
          rendered = (
            <p className="my-0.5 whitespace-pre-wrap break-words text-fg-secondary">
              <RichTextRuns items={richText} /> {toggleButton}
            </p>
          );
        }
        break;
    }
  }

  return (
    <div className="flex flex-col">
      {rendered}
      {childError && (
        <p role="alert" className="ml-4 mt-1 text-xs text-status-danger">
          {childError}
        </p>
      )}
      {isExpanded && childBlocks.length > 0 && (
        <div className="mt-1 mb-1 ml-2 space-y-1 border-l border-line pl-3.5">
          {childBlocks.map((childBlock) => (
            <NotionBlockNode
              key={childBlock.id}
              block={childBlock}
              depth={depth + 1}
              onFetchChildren={onFetchChildren}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function NotionBodyViewer({
  blocks,
  isLoading,
  error,
  onRefresh,
  onFetchChildren,
}: NotionBodyViewerProps) {
  return (
    <section className="rounded-2xl border border-line bg-surface-faint p-5 md:p-6 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <FileText className="w-3.5 h-3.5 text-neon" />
          <span className="noir-label">
            Notion Body{blocks ? ` (${blocks.length})` : ''}
          </span>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          aria-label="Notion本文を再読込"
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-fg-muted hover:bg-surface-hover hover:text-fg disabled:opacity-40 transition-colors"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
          />
          <span>更新</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-status-danger"
        >
          {error}
        </div>
      )}

      {isLoading && !blocks ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-fg-muted">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Notion 本文を読み込み中...</span>
        </div>
      ) : !blocks || blocks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-inset-subtle py-8 text-center text-xs text-fg-subtle">
          Notion ページ本文はまだありません
        </div>
      ) : (
        <div className="space-y-1.5 text-sm leading-relaxed text-fg-secondary select-text">
          {blocks.map((block) => (
            <NotionBlockNode
              key={block.id}
              block={block}
              depth={1}
              onFetchChildren={onFetchChildren}
            />
          ))}
        </div>
      )}
    </section>
  );
}
