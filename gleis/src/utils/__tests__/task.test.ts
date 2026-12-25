import { describe, expect, it } from 'vitest';
import {
  calculateElapsedMinutes,
  canAssignTaskParent,
  extractTransferredPiece,
  formatDurationMinutes,
  mergeTransferredPieceIntoForm,
  parseDurationMinutesInput,
  type TransferrableTaskForm,
} from '../task';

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

describe('duration helpers', () => {
  it('floors elapsed seconds to whole minutes', () => {
    expect(calculateElapsedMinutes(0)).toBe(0);
    expect(calculateElapsedMinutes(59)).toBe(0);
    expect(calculateElapsedMinutes(60)).toBe(1);
    expect(calculateElapsedMinutes(119)).toBe(1);
    expect(calculateElapsedMinutes(1500)).toBe(25);
    expect(calculateElapsedMinutes(-10)).toBe(0);
  });

  it('formats duration minutes into compact human-readable labels', () => {
    expect(formatDurationMinutes(null)).toBe('');
    expect(formatDurationMinutes(undefined)).toBe('');
    expect(formatDurationMinutes(0)).toBe('0m');
    expect(formatDurationMinutes(45)).toBe('45m');
    expect(formatDurationMinutes(60)).toBe('1h');
    expect(formatDurationMinutes(90)).toBe('1h 30m');
    expect(formatDurationMinutes(125)).toBe('2h 5m');
  });

  it('parses manual duration input strings safely', () => {
    expect(parseDurationMinutesInput('')).toBeNull();
    expect(parseDurationMinutesInput('   ')).toBeNull();
    expect(parseDurationMinutesInput('0')).toBe(0);
    expect(parseDurationMinutesInput('45')).toBe(45);
    expect(parseDurationMinutesInput('-5')).toBeNull();
    expect(parseDurationMinutesInput('12.5')).toBeNull();
    expect(parseDurationMinutesInput('abc')).toBeNull();
  });
});

describe('piece transfer helpers', () => {
  const baseForm: TransferrableTaskForm = {
    id: 'local-1',
    title: 'Original Task',
    area: 'Work',
    status: 'Going',
    start_date: '2026-05-01',
    start_time: '09:00',
    end_date: '2026-05-02',
    end_time: '18:00',
    type: 'Task',
    topics: ['Meeting'],
    fkw: ['ProjectA'],
    note: 'Short note',
    body: '## Local body',
    url: 'https://example.com',
    source: 'LOCAL',
    parent_id: 'parent-1',
    duration_minutes: 30,
  };

  it('extracts piece from unified { piece } response and legacy { pieces } object', () => {
    expect(
      extractTransferredPiece({
        piece: { id: 'notion-1', source: 'NOTION', title: 'Promoted' },
      }),
    ).toEqual({ id: 'notion-1', source: 'NOTION', title: 'Promoted' });

    expect(
      extractTransferredPiece({
        pieces: { id: 'notion-legacy', source: 'NOTION' },
      }),
    ).toEqual({ id: 'notion-legacy', source: 'NOTION' });

    expect(extractTransferredPiece({ pieces: [] })).toBeNull();
    expect(extractTransferredPiece({ piece: { id: '   ' } })).toBeNull();
    expect(extractTransferredPiece(null)).toBeNull();
  });

  it('merges promoted NOTION piece and clears local markdown body', () => {
    const next = mergeTransferredPieceIntoForm(
      baseForm,
      {
        id: 'notion-99',
        source: 'NOTION',
        title: 'Original Task',
        start_date: '2026-05-01T00:00:00.000Z',
        end_date: null,
        url: null as unknown as string,
      },
      'NOTION',
    );

    expect(next.id).toBe('notion-99');
    expect(next.source).toBe('NOTION');
    expect(next.body).toBe('');
    expect(next.start_date).toBe('2026-05-01');
    expect(next.end_date).toBeNull();
    expect(next.url).toBe('');
    expect(next.parent_id).toBe('parent-1');
  });

  it('merges demoted LOCAL piece including converted markdown body', () => {
    const notionForm: TransferrableTaskForm = {
      ...baseForm,
      id: 'notion-99',
      source: 'NOTION',
      body: '',
    };

    const next = mergeTransferredPieceIntoForm(
      notionForm,
      {
        id: 'local-42',
        source: 'LOCAL',
        body: '## Imported from Notion\n\n- [x] Done',
        duration_minutes: 45,
      },
      'LOCAL',
    );

    expect(next.id).toBe('local-42');
    expect(next.source).toBe('LOCAL');
    expect(next.body).toBe('## Imported from Notion\n\n- [x] Done');
    expect(next.duration_minutes).toBe(45);
    expect(next.title).toBe('Original Task');
  });
});
