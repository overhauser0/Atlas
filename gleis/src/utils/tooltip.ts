export type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right';

export interface TooltipRect {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface TooltipCoords {
  top: number;
  left: number;
}

export const DEFAULT_TOOLTIP_OFFSET = 8;

export function computeTooltipPosition(
  rect: TooltipRect,
  placement: TooltipPlacement,
  offset = DEFAULT_TOOLTIP_OFFSET,
): TooltipCoords {
  switch (placement) {
    case 'top':
      return {
        top: rect.top - offset,
        left: rect.left + rect.width / 2,
      };
    case 'bottom':
      return {
        top: rect.bottom + offset,
        left: rect.left + rect.width / 2,
      };
    case 'left':
      return {
        top: rect.top + rect.height / 2,
        left: rect.left - offset,
      };
    case 'right':
      return {
        top: rect.top + rect.height / 2,
        left: rect.right + offset,
      };
  }
}

export function getTooltipTransformClass(placement: TooltipPlacement): string {
  switch (placement) {
    case 'top':
      return '-translate-x-1/2 -translate-y-full';
    case 'bottom':
      return '-translate-x-1/2';
    case 'left':
      return '-translate-x-full -translate-y-1/2';
    case 'right':
      return '-translate-y-1/2';
  }
}

export function getTooltipArrowClass(placement: TooltipPlacement): string {
  switch (placement) {
    case 'top':
      return 'top-full left-1/2 -translate-x-1/2 border-t-[#1a1a1a]';
    case 'bottom':
      return 'bottom-full left-1/2 -translate-x-1/2 border-b-[#1a1a1a]';
    case 'left':
      return 'left-full top-1/2 -translate-y-1/2 border-l-[#1a1a1a]';
    case 'right':
      return 'right-full top-1/2 -translate-y-1/2 border-r-[#1a1a1a]';
  }
}
