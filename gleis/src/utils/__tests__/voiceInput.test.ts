import { describe, expect, it } from 'vitest';
import { insertVoiceTranscript } from '../voiceInput';

describe('insertVoiceTranscript', () => {
  it('inserts dictated text into an empty field', () => {
    expect(insertVoiceTranscript('', '', '明日の予定を整理する')).toEqual({
      value: '明日の予定を整理する',
      caret: 10,
    });
  });

  it('appends without adding space after Japanese punctuation or whitespace', () => {
    expect(insertVoiceTranscript('メモ。', '', '次の項目')).toEqual({
      value: 'メモ。次の項目',
      caret: 7,
    });
    expect(insertVoiceTranscript('- 項目1\n', '', '- 項目2')).toEqual({
      value: '- 項目1\n- 項目2',
      caret: 11,
    });
  });

  it('separates sequential dictated phrases with a single space', () => {
    expect(insertVoiceTranscript('牛乳を買う', '', 'パンも買う')).toEqual({
      value: '牛乳を買う パンも買う',
      caret: 11,
    });
  });

  it('inserts at cursor in Japanese text without awkward trailing space', () => {
    expect(insertVoiceTranscript('まず、', 'を確認する', '資料')).toEqual({
      value: 'まず、資料を確認する',
      caret: 5,
    });
  });

  it('adds trailing space when inserting English words between English words', () => {
    expect(insertVoiceTranscript('Hello', 'world', 'brave')).toEqual({
      value: 'Hello brave world',
      caret: 11,
    });
  });

  it('returns original text when dictated transcript is empty or whitespace', () => {
    expect(insertVoiceTranscript('abc', 'def', '   ')).toEqual({
      value: 'abcdef',
      caret: 3,
    });
  });
});
