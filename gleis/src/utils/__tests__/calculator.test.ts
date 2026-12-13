import { describe, expect, it } from 'vitest';
import {
  appendSmartParenthesis,
  evaluateCalculatorExpression,
  normalizeCalculatorExpression,
} from '../calculator';

describe('calculator utilities', () => {
  it('evaluates basic arithmetic and operator precedence', () => {
    expect(evaluateCalculatorExpression('1 + 2 * 3')).toEqual({
      ok: true,
      value: 7,
      formatted: '7',
      rawString: '7',
    });

    expect(evaluateCalculatorExpression('(1200 + 800) * 1.1')).toEqual({
      ok: true,
      value: 2200,
      formatted: '2,200',
      rawString: '2200',
    });
  });

  it('handles floating point precision cleanly', () => {
    expect(evaluateCalculatorExpression('0.1 + 0.2')).toEqual({
      ok: true,
      value: 0.3,
      formatted: '0.3',
      rawString: '0.3',
    });
  });

  it('supports unary signs, percentages, implicit multiplication, and full-width symbols', () => {
    expect(evaluateCalculatorExpression('-5 + 12')).toMatchObject({
      ok: true,
      value: 7,
    });
    expect(evaluateCalculatorExpression('200 * 15%')).toMatchObject({
      ok: true,
      value: 30,
    });
    expect(evaluateCalculatorExpression('2(3+4)')).toMatchObject({
      ok: true,
      value: 14,
    });
    expect(normalizeCalculatorExpression('（１，２００＋８００）×１．１')).toBe(
      '(1200+800)*1.1',
    );
    expect(evaluateCalculatorExpression('（１，２００＋８００）×１．１')).toMatchObject({
      ok: true,
      value: 2200,
      formatted: '2,200',
    });
  });

  it('rejects division by zero and malformed syntax safely', () => {
    expect(evaluateCalculatorExpression('10 / 0')).toEqual({
      ok: false,
      error: '0で割れません',
    });
    expect(evaluateCalculatorExpression('12 +')).toMatchObject({
      ok: false,
    });
    expect(evaluateCalculatorExpression('alert(1)')).toMatchObject({
      ok: false,
    });
  });

  it('toggles smart parentheses based on expression state', () => {
    expect(appendSmartParenthesis('')).toBe('(');
    expect(appendSmartParenthesis('(12+3')).toBe('(12+3)');
    expect(appendSmartParenthesis('(12+')).toBe('(12+(');
    expect(appendSmartParenthesis('(12+3)')).toBe('(12+3)(');
  });
});
