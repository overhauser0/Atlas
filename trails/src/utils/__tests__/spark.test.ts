import { describe, it, expect, vi, beforeEach } from 'vitest';

const { atlasFetchMock } = vi.hoisted(() => ({
  atlasFetchMock: vi.fn(),
}));

vi.mock('@atlas/shared/api', () => ({
  atlasFetch: atlasFetchMock,
}));

import { appendPieceBlocks, mergeVoiceTranscript } from '../spark';

describe('trails/utils/spark', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('mergeVoiceTranscript', () => {
    it('returns spoken text when base is empty', () => {
      expect(mergeVoiceTranscript('', '牛乳を買う')).toBe('牛乳を買う');
      expect(mergeVoiceTranscript('', '  牛乳を買う')).toBe('牛乳を買う');
    });

    it('keeps base text when dictated text is empty', () => {
      expect(mergeVoiceTranscript('メモ', '')).toBe('メモ');
      expect(mergeVoiceTranscript('メモ', '   ')).toBe('メモ');
    });

    it('separates existing text and dictated text with a space when needed', () => {
      expect(mergeVoiceTranscript('駅前のカフェ', 'すごく良かった')).toBe(
        '駅前のカフェ すごく良かった',
      );
    });

    it('appends directly after whitespace or Japanese punctuation', () => {
      expect(mergeVoiceTranscript('買い物\n', '牛乳')).toBe('買い物\n牛乳');
      expect(mergeVoiceTranscript('駅前のカフェ、', 'すごく良かった')).toBe(
        '駅前のカフェ、すごく良かった',
      );
      expect(mergeVoiceTranscript('メモ。', '次回の宿題')).toBe(
        'メモ。次回の宿題',
      );
    });
  });

  describe('appendPieceBlocks', () => {
    it('posts paragraphs and returns created blocks', async () => {
      const created = [{ id: 'new-1', type: 'paragraph' }];
      atlasFetchMock.mockResolvedValue(
        new Response(JSON.stringify({ blocks: created }), { status: 201 }),
      );

      const result = await appendPieceBlocks('page-1', [
        { timestamp: '2026-11-24 14:30', content: 'Spark memo' },
      ]);

      expect(result).toEqual(created);
      expect(atlasFetchMock).toHaveBeenCalledWith('/pieces/page-1/blocks', {
        method: 'POST',
        body: JSON.stringify({
          paragraphs: [
            { timestamp: '2026-11-24 14:30', content: 'Spark memo' },
          ],
        }),
      });
    });

    it('surfaces server error message on failure', async () => {
      atlasFetchMock.mockResolvedValue(
        new Response(
          JSON.stringify({ message: 'Only Notion pieces support body blocks' }),
          { status: 400 },
        ),
      );

      await expect(
        appendPieceBlocks('local-1', [{ content: 'Spark' }]),
      ).rejects.toThrow('Only Notion pieces support body blocks');
    });
  });
});
