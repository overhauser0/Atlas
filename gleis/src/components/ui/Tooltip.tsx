'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  DEFAULT_TOOLTIP_OFFSET,
  computeTooltipPosition,
  getTooltipArrowClass,
  getTooltipTransformClass,
  type TooltipCoords,
  type TooltipPlacement,
} from '@/utils/tooltip';

export type { TooltipPlacement };

export interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactNode;
  placement?: TooltipPlacement;
  offset?: number;
  delayMs?: number;
  disabled?: boolean;
  className?: string;
  contentClassName?: string;
}

export default function Tooltip({
  content,
  children,
  placement = 'top',
  offset = DEFAULT_TOOLTIP_OFFSET,
  delayMs = 0,
  disabled = false,
  className = 'w-full h-full',
  contentClassName = '',
}: TooltipProps) {
  const triggerRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [coords, setCoords] = useState<TooltipCoords | null>(null);

  const hasContent =
    content !== null && content !== undefined && content !== '';
  const isDisabled = disabled || !hasContent;

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const hide = useCallback(() => {
    clearTimer();
    setIsVisible(false);
  }, [clearTimer]);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    setCoords(computeTooltipPosition(rect, placement, offset));
    return true;
  }, [placement, offset]);

  const show = useCallback(() => {
    if (isDisabled) return;
    clearTimer();

    const open = () => {
      if (updatePosition()) {
        setIsVisible(true);
      }
    };

    if (delayMs > 0) {
      timerRef.current = window.setTimeout(open, delayMs);
    } else {
      open();
    }
  }, [isDisabled, clearTimer, updatePosition, delayMs]);

  useEffect(() => {
    if (isDisabled) {
      hide();
    }
  }, [isDisabled, hide]);

  useEffect(() => {
    return () => {
      clearTimer();
    };
  }, [clearTimer]);

  useEffect(() => {
    if (!isVisible) return;

    const handleViewportChange = () => {
      hide();
    };

    window.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);

    return () => {
      window.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [isVisible, hide]);

  const handlePointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    show();
  };

  const handleFocus = (e: React.FocusEvent<HTMLDivElement>) => {
    if (
      e.target instanceof HTMLElement &&
      typeof e.target.matches === 'function' &&
      e.target.matches(':focus-visible')
    ) {
      show();
    }
  };

  const canPortal = typeof document !== 'undefined';

  return (
    <div
      ref={triggerRef}
      className={`relative flex items-center justify-center ${className}`}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={hide}
      onPointerDown={hide}
      onFocus={handleFocus}
      onBlur={hide}
    >
      {children}

      {isVisible &&
        !isDisabled &&
        coords &&
        canPortal &&
        createPortal(
          <div
            role="tooltip"
            style={{ top: coords.top, left: coords.left }}
            className={`fixed z-[100] pointer-events-none px-2.5 py-1.5 bg-[#1a1a1a]/95 border border-white/15 text-gray-200 text-[11px] font-medium rounded-lg shadow-[0_6px_24px_rgba(0,0,0,0.85)] backdrop-blur-md whitespace-nowrap ${getTooltipTransformClass(
              placement,
            )} ${contentClassName}`}
          >
            {content}
            <div
              className={`absolute border-4 border-transparent ${getTooltipArrowClass(
                placement,
              )}`}
            />
          </div>,
          document.body,
        )}
    </div>
  );
}
