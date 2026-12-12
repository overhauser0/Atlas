import { describe, expect, it } from 'vitest';
import {
  computeTooltipPosition,
  getTooltipArrowClass,
  getTooltipTransformClass,
} from '../tooltip';

describe('tooltip positioning helpers', () => {
  const rect = {
    top: 100,
    left: 200,
    right: 240,
    bottom: 132,
    width: 40,
    height: 32,
  };

  it('computes centered coordinates for all four placements', () => {
    expect(computeTooltipPosition(rect, 'top', 8)).toEqual({
      top: 92,
      left: 220,
    });
    expect(computeTooltipPosition(rect, 'bottom', 8)).toEqual({
      top: 140,
      left: 220,
    });
    expect(computeTooltipPosition(rect, 'left', 8)).toEqual({
      top: 116,
      left: 192,
    });
    expect(computeTooltipPosition(rect, 'right', 8)).toEqual({
      top: 116,
      left: 248,
    });
  });

  it('returns matching transform and arrow classes per placement', () => {
    expect(getTooltipTransformClass('top')).toContain('-translate-y-full');
    expect(getTooltipTransformClass('right')).toContain('-translate-y-1/2');
    expect(getTooltipArrowClass('right')).toContain('right-full');
    expect(getTooltipArrowClass('bottom')).toContain('bottom-full');
  });
});
