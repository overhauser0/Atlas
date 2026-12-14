'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Check, Copy, Delete } from 'lucide-react';
import {
  appendSmartParenthesis,
  evaluateCalculatorExpression,
} from '@/utils/calculator';

interface CalculatorWidgetProps {
  expression: string;
  onChangeExpression: (next: string) => void;
}

type KeypadButton = {
  label: string;
  value: string;
  kind?: 'number' | 'operator' | 'action' | 'equals';
  ariaLabel?: string;
};

const KEYPAD_ROWS: readonly (readonly KeypadButton[])[] = [
  [
    { label: '7', value: '7', kind: 'number' },
    { label: '8', value: '8', kind: 'number' },
    { label: '9', value: '9', kind: 'number' },
    { label: '÷', value: '/', kind: 'operator', ariaLabel: '割る' },
    { label: 'C', value: 'CLEAR', kind: 'action', ariaLabel: 'クリア' },
  ],
  [
    { label: '4', value: '4', kind: 'number' },
    { label: '5', value: '5', kind: 'number' },
    { label: '6', value: '6', kind: 'number' },
    { label: '×', value: '*', kind: 'operator', ariaLabel: '掛ける' },
    { label: 'Backspace', value: 'BACKSPACE', kind: 'action', ariaLabel: '1文字削除' },
  ],
  [
    { label: '1', value: '1', kind: 'number' },
    { label: '2', value: '2', kind: 'number' },
    { label: '3', value: '3', kind: 'number' },
    { label: '−', value: '-', kind: 'operator', ariaLabel: '引く' },
    { label: '()', value: 'PAREN', kind: 'action', ariaLabel: '括弧' },
  ],
  [
    { label: '0', value: '0', kind: 'number' },
    { label: '.', value: '.', kind: 'number', ariaLabel: '小数点' },
    { label: '%', value: '%', kind: 'action', ariaLabel: 'パーセント' },
    { label: '+', value: '+', kind: 'operator', ariaLabel: '足す' },
    { label: '=', value: 'EVAL', kind: 'equals', ariaLabel: '計算実行' },
  ],
] as const;

export default function CalculatorWidget({
  expression,
  onChangeExpression,
}: CalculatorWidgetProps) {
  const [explicitError, setExplicitError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const evalResult = useMemo(
    () => (expression.trim() ? evaluateCalculatorExpression(expression) : null),
    [expression],
  );

  const updateExpression = (next: string) => {
    setExplicitError(null);
    onChangeExpression(next);
  };

  const commitEvaluation = () => {
    if (!expression.trim()) return;
    const result = evaluateCalculatorExpression(expression);
    if (result.ok) {
      setExplicitError(null);
      onChangeExpression(result.rawString);
    } else {
      setExplicitError(result.error);
    }
  };

  const handleCopyResult = async () => {
    if (!evalResult?.ok) return;
    try {
      await navigator.clipboard.writeText(evalResult.rawString);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
      }, 1500);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleButtonClick = (btn: KeypadButton) => {
    switch (btn.value) {
      case 'CLEAR':
        updateExpression('');
        break;
      case 'BACKSPACE':
        updateExpression(expression.slice(0, -1));
        break;
      case 'PAREN':
        updateExpression(appendSmartParenthesis(expression));
        break;
      case 'EVAL':
        commitEvaluation();
        break;
      default:
        updateExpression(expression + btn.value);
        break;
    }
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter' || e.key === '=') {
      e.preventDefault();
      commitEvaluation();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      updateExpression('');
    }
  };

  const handleContainerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target === inputRef.current) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (
      (e.key >= '0' && e.key <= '9') ||
      e.key === '.' ||
      e.key === '+' ||
      e.key === '-' ||
      e.key === '*' ||
      e.key === '/' ||
      e.key === '(' ||
      e.key === ')' ||
      e.key === '%'
    ) {
      e.preventDefault();
      updateExpression(expression + e.key);
      inputRef.current?.focus();
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      updateExpression(expression.slice(0, -1));
    } else if (e.key === 'Enter' || e.key === '=') {
      e.preventDefault();
      commitEvaluation();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      updateExpression('');
    }
  };

  const displayError =
    explicitError ??
    (evalResult && !evalResult.ok && evalResult.error === '0で割れません'
      ? evalResult.error
      : null);

  return (
    <div
      data-disable-view-shortcuts="true"
      tabIndex={-1}
      onKeyDown={handleContainerKeyDown}
      className="flex-1 flex flex-col justify-between gap-2 focus:outline-none"
    >
      {/* Expression Input + Live Copyable Result */}
      <div className="rounded-xl border border-line-subtle bg-inset-subtle px-2.5 py-1.5 focus-within:border-neon/40 transition-colors">
        <input
          ref={inputRef}
          type="text"
          inputMode="text"
          value={expression}
          onChange={(e) => updateExpression(e.target.value)}
          onKeyDown={handleInputKeyDown}
          placeholder="(1200 + 800) * 1.1"
          aria-label="計算式を入力"
          className="w-full bg-transparent font-mono text-xs text-fg-secondary placeholder:text-fg-faint focus:outline-none"
        />
        <div className="mt-0.5 flex items-center justify-between gap-2 min-h-[24px]">
          <span className="text-[10px] font-mono text-status-danger truncate">
            {displayError ?? ''}
          </span>
          {evalResult?.ok ? (
            <button
              type="button"
              onClick={() => void handleCopyResult()}
              title="クリックで結果をコピー"
              className="group inline-flex items-center gap-1.5 rounded-md px-1 -mr-1 font-mono text-base font-bold text-fg tabular-nums transition-colors hover:text-neon"
            >
              <span>= {evalResult.formatted}</span>
              {copied ? (
                <Check className="h-3.5 w-3.5 text-status-success shrink-0" />
              ) : (
                <Copy className="h-3 w-3 text-fg-faint group-hover:text-neon shrink-0" />
              )}
            </button>
          ) : (
            <span className="font-mono text-sm font-semibold text-fg-faint tabular-nums">
              = 0
            </span>
          )}
        </div>
      </div>

      {/* Compact 5x4 Keypad */}
      <div className="grid grid-cols-5 gap-1">
        {KEYPAD_ROWS.flat().map((btn) => {
          const buttonClass =
            btn.kind === 'equals'
              ? 'bg-neon text-on-accent font-bold hover:brightness-110'
              : btn.kind === 'operator'
                ? 'border border-neon/25 bg-neon/10 text-neon font-semibold hover:bg-neon/20'
                : btn.kind === 'action'
                  ? 'border border-line-subtle bg-surface-subtle text-fg-muted hover:bg-surface-hover hover:text-fg'
                  : 'border border-line-subtle bg-inset-subtle text-fg font-semibold hover:border-line hover:bg-surface-hover';

          return (
            <button
              key={btn.value}
              type="button"
              onClick={() => handleButtonClick(btn)}
              aria-label={btn.ariaLabel ?? btn.label}
              className={`h-7 rounded-lg font-mono text-xs flex items-center justify-center transition-all active:scale-95 ${buttonClass}`}
            >
              {btn.value === 'BACKSPACE' ? (
                <Delete className="h-3.5 w-3.5" />
              ) : (
                btn.label
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
