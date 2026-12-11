import { describe, expect, it } from 'vitest';
import { canAssignTaskParent } from '../task';

describe('canAssignTaskParent', () => {
  const tasks = [
    { id: 'root', parent_id: null },
    { id: 'mid', parent_id: 'root' },
    { id: 'leaf', parent_id: 'mid' },
    { id: 'other', parent_id: null },
  ];

  it('allows valid parent assignment', () => {
    expect(canAssignTaskParent('other', 'root', tasks)).toEqual({ ok: true });
    expect(canAssignTaskParent('leaf', 'other', tasks)).toEqual({ ok: true });
  });

  it('rejects assigning a task to itself', () => {
    expect(canAssignTaskParent('root', 'root', tasks)).toEqual({
      ok: false,
      reason: 'self',
    });
  });

  it('rejects assigning a task to its existing parent', () => {
    expect(canAssignTaskParent('mid', 'root', tasks)).toEqual({
      ok: false,
      reason: 'same-parent',
    });
  });

  it('rejects circular parenting (ancestor into descendant)', () => {
    expect(canAssignTaskParent('root', 'mid', tasks)).toEqual({
      ok: false,
      reason: 'cycle',
    });
    expect(canAssignTaskParent('root', 'leaf', tasks)).toEqual({
      ok: false,
      reason: 'cycle',
    });
  });

  it('rejects when either task is missing', () => {
    expect(canAssignTaskParent('unknown', 'root', tasks)).toEqual({
      ok: false,
      reason: 'missing',
    });
    expect(canAssignTaskParent('root', 'unknown', tasks)).toEqual({
      ok: false,
      reason: 'missing',
    });
  });
});
