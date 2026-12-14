'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ExternalLink, ImageOff, X, ZoomIn } from 'lucide-react';
import {
  parseMarkdownBlocks,
  parseMarkdownInline,
} from '@atlas/shared/markdown';

interface MarkdownPreviewProps {
  content: string;
  onToggleChecklist?: (lineIndex: number) => void;
}

interface LightboxImage {
  src: string;
  alt: string;
}

const HEADING_CLASSES: Record<number, string> = {
  1: 'mt-5 mb-2.5 text-2xl font-bold text-gray-900 border-b border-gray-200 pb-2 tracking-tight',
  2: 'mt-4 mb-2 text-xl font-bold text-gray-900 tracking-tight',
  3: 'mt-3.5 mb-1.5 text-lg font-bold text-gray-800',
  4: 'mt-3 mb-1 text-base font-bold text-gray-800',
  5: 'mt-2.5 mb-1 text-sm font-bold text-gray-700 uppercase tracking-wide',
  6: 'mt-2 mb-1 text-xs font-bold text-gray-500 uppercase tracking-wider',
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
      <div className="my-3 flex items-center gap-2 rounded-2xl border border-gray-200 bg-gray-50 px-3.5 py-3 text-xs text-gray-500">
        <ImageOff className="h-4 w-4 shrink-0 text-gray-400" />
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
        className="group relative block max-w-full overflow-hidden rounded-2xl border border-gray-200 bg-white text-left shadow-xs transition-all hover:border-primary-300 focus:outline-none focus:ring-2 focus:ring-primary-400/50"
        title="クリックで拡大表示"
      >
        <img
          src={src}
          alt={alt}
          loading="lazy"
          onError={() => setHasError(true)}
          className="block max-h-[420px] max-w-full object-contain"
        />
        <span className="pointer-events-none absolute right-2 top-2 flex items-center gap-1 rounded-lg bg-gray-900/70 px-2 py-1 text-[10px] font-semibold text-white opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100">
          <ZoomIn className="h-3 w-3" />
          拡大
        </span>
      </button>
      {alt && (
        <figcaption className="mt-1.5 text-xs text-gray-500">{alt}</figcaption>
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
      className="fixed inset-0 z-[120] flex items-center justify-center bg-gray-950/85 p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[92vh] max-w-[94vw] flex-col items-center gap-3"
      >
        <div className="flex w-full items-center justify-between gap-3">
          <p className="truncate text-xs font-medium text-white/85">
            {image.alt || '画像プレビュー'}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={image.src}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/20 transition-colors"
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
              className="rounded-xl border border-white/15 bg-white/10 p-1.5 text-white hover:bg-white/20 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <img
          src={image.src}
          alt={image.alt}
          className="max-h-[82vh] max-w-[92vw] rounded-2xl border border-white/15 bg-black/30 object-contain shadow-2xl"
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
            className="rounded bg-primary-50 px-1.5 py-0.5 font-mono text-[0.85em] text-primary-800"
          >
            {token.value}
          </code>
        );
      case 'strong':
        return (
          <strong key={idx} className="font-bold text-gray-950">
            {token.value}
          </strong>
        );
      case 'strike':
        return (
          <del key={idx} className="text-gray-400">
            {token.value}
          </del>
        );
      case 'em':
        return (
          <em key={idx} className="italic text-gray-700">
            {token.value}
          </em>
        );
      case 'image':
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onOpenImage({ src: token.src, alt: token.alt })}
            className="my-1 inline-block overflow-hidden rounded-xl border border-gray-200 bg-white align-middle transition-colors hover:border-primary-300"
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
            className="text-primary-600 underline decoration-primary-300 underline-offset-2 hover:decoration-primary-600"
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
            className="break-all text-primary-600 underline decoration-primary-300 underline-offset-2 hover:decoration-primary-600"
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
      <div className="py-12 text-center text-sm text-gray-400">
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
                className="my-3 overflow-hidden rounded-2xl border border-gray-200 bg-gray-50"
              >
                {block.lang && (
                  <div className="border-b border-gray-200/80 px-3.5 py-1 font-mono text-[10px] uppercase tracking-wider text-gray-400">
                    {block.lang}
                  </div>
                )}
                <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-gray-800 trails-scrollbar">
                  <code>{block.code}</code>
                </pre>
              </div>
            );

          case 'table':
            return (
              <div
                key={`table-${block.lineIndex}`}
                className="my-3 overflow-x-auto rounded-2xl border border-gray-200 trails-scrollbar"
              >
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-gray-50 text-gray-700">
                    <tr>
                      {block.headers.map((header, idx) => (
                        <th
                          key={idx}
                          className="border-b border-gray-200 px-3 py-2 font-bold"
                        >
                          {inline(header)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-gray-700">
                    {block.rows.map((row, rowIdx) => (
                      <tr key={rowIdx} className="hover:bg-gray-50/70">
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
                className="my-4 border-t border-gray-200"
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
                onClick={() => onToggleChecklist?.(block.lineIndex)}
                style={{ paddingLeft: `${block.indentLevel * 20}px` }}
                className="group flex w-full items-start gap-3 rounded-xl px-1.5 py-1.5 text-left transition-colors hover:bg-gray-50"
              >
                <span
                  className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md border transition-all ${
                    block.checked
                      ? 'border-primary-500 bg-primary-500 text-white shadow-xs'
                      : 'border-gray-300 bg-white group-hover:border-primary-400'
                  }`}
                >
                  {block.checked && <Check className="h-3 w-3 stroke-[3]" />}
                </span>
                <span
                  className={`flex-1 text-sm leading-relaxed transition-colors md:text-base ${
                    block.checked
                      ? 'text-gray-400 line-through'
                      : 'text-gray-800'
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
                className="my-2 space-y-1 rounded-r-xl border-l-3 border-primary-400 bg-primary-50/50 py-2 pl-3.5 pr-3 text-sm leading-relaxed text-gray-600"
              >
                {block.lines.map((qLine, qIdx) => (
                  <p key={qIdx}>{inline(qLine)}</p>
                ))}
              </blockquote>
            );

          case 'ul': {
            const bulletStyle =
              block.indentLevel === 0
                ? 'h-1.5 w-1.5 rounded-full bg-primary-500'
                : block.indentLevel === 1
                  ? 'h-1.5 w-1.5 rounded-full border border-gray-400 bg-transparent'
                  : 'h-1.5 w-1.5 rounded-[2px] bg-gray-400';
            return (
              <div
                key={`ul-${block.lineIndex}`}
                style={{ paddingLeft: `${block.indentLevel * 20}px` }}
                className="flex items-start gap-2.5 py-0.5 text-sm leading-relaxed text-gray-800 md:text-base"
              >
                <span className={`mt-2.5 shrink-0 ${bulletStyle}`} />
                <span className="flex-1">{inline(block.text)}</span>
              </div>
            );
          }

          case 'ol':
            return (
              <div
                key={`ol-${block.lineIndex}`}
                style={{ paddingLeft: `${block.indentLevel * 20}px` }}
                className="flex items-start gap-2 py-0.5 text-sm leading-relaxed text-gray-800 md:text-base"
              >
                <span className="min-w-5 shrink-0 pt-0.5 font-mono text-xs font-semibold text-primary-600">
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
                className="py-0.5 text-sm leading-relaxed text-gray-800 md:text-base"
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
