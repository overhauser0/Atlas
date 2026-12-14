'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ExternalLink, ImageOff, X, ZoomIn } from 'lucide-react';
import {
  parseMarkdownBlocks,
  parseMarkdownInline,
} from '@atlas/shared/markdown';
import { triggerHaptics } from '@/lib/haptics';

interface MarkdownPreviewProps {
  content: string;
  onToggleChecklist?: (lineIndex: number) => void;
}

interface LightboxImage {
  src: string;
  alt: string;
}

const HEADING_CLASSES: Record<number, string> = {
  1: 'mt-6 mb-2.5 text-2xl font-bold text-fg border-b border-line pb-2 tracking-tight',
  2: 'mt-5 mb-2 text-xl font-bold text-fg tracking-tight',
  3: 'mt-4 mb-1.5 text-lg font-bold text-fg',
  4: 'mt-3 mb-1 text-base font-bold text-fg-secondary',
  5: 'mt-2.5 mb-1 text-sm font-bold text-fg-secondary uppercase tracking-wide',
  6: 'mt-2 mb-1 text-xs font-bold text-fg-muted uppercase tracking-wider',
};

function MarkdownImageBlock({
  src,
  alt,
  onOpen,
}: {
  src: string;
  alt: string;
  onOpen: (image: LightboxImage) => void;
}) {
  const [hasError, setHasError] = useState(false);

  if (hasError) {
    return (
      <div className="my-3 flex items-center gap-2 rounded-xl border border-line bg-surface-subtle px-3.5 py-3 text-xs text-fg-muted">
        <ImageOff className="h-4 w-4 shrink-0 text-fg-subtle" />
        <span className="truncate">
          画像を読み込めませんでした{alt ? ` (${alt})` : ''}
        </span>
      </div>
    );
  }

  return (
    <figure className="my-3">
      <button
        type="button"
        onClick={() => onOpen({ src, alt })}
        className="group relative block max-w-full overflow-hidden rounded-xl border border-line bg-surface-subtle text-left transition-all hover:border-neon/50 focus:outline-none focus:ring-2 focus:ring-neon/50"
        title="クリックで拡大表示"
      >
        <img
          src={src}
          alt={alt}
          loading="lazy"
          onError={() => setHasError(true)}
          className="block max-h-[420px] max-w-full object-contain"
        />
        <span className="pointer-events-none absolute right-2 top-2 flex items-center gap-1 rounded-lg bg-black/65 px-2 py-1 text-[10px] font-semibold text-white opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100">
          <ZoomIn className="h-3 w-3" />
          拡大
        </span>
      </button>
      {alt && (
        <figcaption className="mt-1.5 text-xs text-fg-subtle">{alt}</figcaption>
      )}
    </figure>
  );
}

function ImageLightboxModal({
  image,
  onClose,
}: {
  image: LightboxImage;
  onClose: () => void;
}) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={image.alt || '画像プレビュー'}
      onClick={onClose}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[92vh] max-w-[94vw] flex-col items-center gap-3"
      >
        <div className="flex w-full items-center justify-between gap-3">
          <p className="truncate text-xs font-medium text-white/80">
            {image.alt || '画像プレビュー'}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={image.src}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/20 transition-colors"
              title="新しいタブで開く"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">原寸で開く</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="閉じる"
              title="閉じる (Esc)"
              className="rounded-lg border border-white/15 bg-white/10 p-1.5 text-white hover:bg-white/20 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <img
          src={image.src}
          alt={image.alt}
          className="max-h-[82vh] max-w-[92vw] rounded-xl border border-white/15 bg-black/40 object-contain shadow-2xl"
        />
      </div>
    </div>,
    document.body,
  );
}

function renderInline(
  text: string,
  onOpenImage: (image: LightboxImage) => void,
): React.ReactNode[] {
  return parseMarkdownInline(text).map((token, idx) => {
    switch (token.type) {
      case 'code':
        return (
          <code
            key={idx}
            className="rounded bg-surface-hover px-1.5 py-0.5 font-mono text-[0.85em] text-status-warning"
          >
            {token.value}
          </code>
        );
      case 'strong':
        return (
          <strong key={idx} className="font-bold text-fg">
            {token.value}
          </strong>
        );
      case 'strike':
        return (
          <del key={idx} className="text-fg-subtle">
            {token.value}
          </del>
        );
      case 'em':
        return (
          <em key={idx} className="italic text-fg-secondary">
            {token.value}
          </em>
        );
      case 'image':
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onOpenImage({ src: token.src, alt: token.alt })}
            className="my-1 inline-block overflow-hidden rounded-lg border border-line bg-surface-subtle align-middle transition-colors hover:border-neon/50"
            title="クリックで拡大表示"
          >
            <img
              src={token.src}
              alt={token.alt}
              loading="lazy"
              className="block max-h-48 max-w-full object-contain"
            />
          </button>
        );
      case 'link':
        return (
          <a
            key={idx}
            href={token.href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-neon underline decoration-neon/40 underline-offset-2 hover:decoration-neon"
          >
            {token.label}
          </a>
        );
      case 'autolink':
        return (
          <a
            key={idx}
            href={token.href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-neon underline decoration-neon/40 underline-offset-2 hover:decoration-neon break-all"
          >
            {token.href}
          </a>
        );
      case 'text':
      default:
        return token.value;
    }
  });
}

export default function MarkdownPreview({
  content,
  onToggleChecklist,
}: MarkdownPreviewProps) {
  const [lightboxImage, setLightboxImage] = useState<LightboxImage | null>(
    null,
  );

  if (!content.trim()) {
    return (
      <div className="py-12 text-center text-sm text-fg-faint">
        プレビューする内容がありません
      </div>
    );
  }

  const blocks = parseMarkdownBlocks(content);
  const inline = (text: string) => renderInline(text, setLightboxImage);

  return (
    <>
      <div className="space-y-0.5 pb-6">
        {blocks.map((block) => {
          switch (block.type) {
            case 'image':
              return (
                <MarkdownImageBlock
                  key={`img-${block.lineIndex}`}
                  src={block.src}
                  alt={block.alt}
                  onOpen={setLightboxImage}
                />
              );
          case 'code':
            return (
              <div
                key={`code-${block.lineIndex}`}
                className="my-3 overflow-hidden rounded-xl border border-line bg-surface-subtle"
              >
                {block.lang && (
                  <div className="border-b border-line-subtle px-3.5 py-1 text-[10px] font-mono uppercase tracking-wider text-fg-subtle">
                    {block.lang}
                  </div>
                )}
                <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-fg-secondary noir-scrollbar">
                  <code>{block.code}</code>
                </pre>
              </div>
            );

          case 'table':
            return (
              <div
                key={`table-${block.lineIndex}`}
                className="my-3 overflow-x-auto rounded-xl border border-line noir-scrollbar"
              >
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-surface-subtle text-fg-secondary">
                    <tr>
                      {block.headers.map((header, idx) => (
                        <th
                          key={idx}
                          className="border-b border-line px-3 py-2 font-bold"
                        >
                          {inline(header)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle text-fg-secondary">
                    {block.rows.map((row, rowIdx) => (
                      <tr key={rowIdx} className="hover:bg-surface-faint">
                        {block.headers.map((_, colIdx) => (
                          <td key={colIdx} className="px-3 py-2">
                            {inline(row[colIdx] ?? '')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );

          case 'empty':
            return <div key={`empty-${block.lineIndex}`} className="h-3" />;

          case 'hr':
            return (
              <hr
                key={`hr-${block.lineIndex}`}
                className="my-4 border-t border-line"
              />
            );

          case 'heading':
            return (
              <div
                key={`h-${block.lineIndex}`}
                className={HEADING_CLASSES[block.level] ?? HEADING_CLASSES[3]}
              >
                {inline(block.text)}
              </div>
            );

          case 'checklist':
            return (
              <button
                key={`check-${block.lineIndex}`}
                type="button"
                onClick={() => {
                  triggerHaptics(8);
                  onToggleChecklist?.(block.lineIndex);
                }}
                style={{ paddingLeft: `${block.indentLevel * 20}px` }}
                className="group flex w-full items-start gap-3 rounded-lg py-1.5 px-1 text-left transition-colors hover:bg-surface-subtle"
              >
                <span
                  className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md border transition-all ${
                    block.checked
                      ? 'border-neon bg-neon text-on-accent shadow-accent-sm'
                      : 'border-line-strong bg-inset group-hover:border-neon/70'
                  }`}
                >
                  {block.checked && <Check className="h-3 w-3 stroke-[3]" />}
                </span>
                <span
                  className={`flex-1 text-sm leading-relaxed transition-colors ${
                    block.checked
                      ? 'text-fg-subtle line-through'
                      : 'text-fg-secondary'
                  }`}
                >
                  {inline(block.label)}
                </span>
              </button>
            );

          case 'blockquote':
            return (
              <blockquote
                key={`quote-${block.lineIndex}`}
                className="my-2 space-y-1 rounded-r-lg border-l-2 border-neon/60 bg-surface-faint py-2 pl-3.5 pr-3 text-sm leading-relaxed text-fg-muted"
              >
                {block.lines.map((qLine, qIdx) => (
                  <p key={qIdx}>{inline(qLine)}</p>
                ))}
              </blockquote>
            );

          case 'ul': {
            const bulletStyle =
              block.indentLevel === 0
                ? 'h-1.5 w-1.5 rounded-full bg-neon/80'
                : block.indentLevel === 1
                  ? 'h-1.5 w-1.5 rounded-full border border-fg-muted bg-transparent'
                  : 'h-1.5 w-1.5 rounded-[2px] bg-fg-subtle';
            return (
              <div
                key={`ul-${block.lineIndex}`}
                style={{ paddingLeft: `${block.indentLevel * 20}px` }}
                className="flex items-start gap-2.5 py-0.5 text-sm leading-relaxed text-fg-secondary"
              >
                <span className={`mt-2 shrink-0 ${bulletStyle}`} />
                <span className="flex-1">{inline(block.text)}</span>
              </div>
            );
          }

          case 'ol':
            return (
              <div
                key={`ol-${block.lineIndex}`}
                style={{ paddingLeft: `${block.indentLevel * 20}px` }}
                className="flex items-start gap-2 py-0.5 text-sm leading-relaxed text-fg-secondary"
              >
                <span className="min-w-5 shrink-0 pt-0.5 font-mono text-xs text-neon/80">
                  {block.marker}.
                </span>
                <span className="flex-1">{inline(block.text)}</span>
              </div>
            );

          case 'paragraph':
          default:
            return (
              <p
                key={`p-${block.lineIndex}`}
                className="py-0.5 text-sm leading-relaxed text-fg-secondary"
              >
                {inline(block.text)}
              </p>
            );
          }
        })}
      </div>
      {lightboxImage && (
        <ImageLightboxModal
          image={lightboxImage}
          onClose={() => setLightboxImage(null)}
        />
      )}
    </>
  );
}
