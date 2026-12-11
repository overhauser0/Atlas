import { describe, expect, it } from 'vitest';
import {
  extractTranscriptFromResults,
  getSpeechRecognitionErrorMessage,
} from '../src/hooks/useVoiceRecognition';

describe('useVoiceRecognition helpers', () => {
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
