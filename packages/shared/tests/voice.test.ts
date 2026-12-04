import { describe, expect, it } from 'vitest';
import {
  extractTranscriptFromResults,
  getSpeechRecognitionErrorMessage,
  mergeVoiceTranscript,
} from '../src/hooks/useVoiceRecognition';

describe('useVoiceRecognition helpers', () => {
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

  describe('extractTranscriptFromResults', () => {
    it('combines final and interim speech results cleanly', () => {
      const result = extractTranscriptFromResults([
        { isFinal: true, 0: { transcript: '明日の会議で' } },
        { isFinal: false, 0: { transcript: '資料を共有する' } },
      ]);
      expect(result.finalTranscript).toBe('明日の会議で');
      expect(result.interimTranscript).toBe('資料を共有する');
      expect(result.transcript).toBe('明日の会議で資料を共有する');
    });
  });

  describe('getSpeechRecognitionErrorMessage', () => {
    it('returns null for aborted and localized messages for actionable errors', () => {
      expect(getSpeechRecognitionErrorMessage('aborted')).toBeNull();
      expect(getSpeechRecognitionErrorMessage('not-allowed')).toContain('マイク');
      expect(getSpeechRecognitionErrorMessage('network')).toContain('通信');
      expect(getSpeechRecognitionErrorMessage('no-speech')).toContain('音声');
      expect(getSpeechRecognitionErrorMessage('audio-capture')).toContain('マイク');
    });
  });
});
