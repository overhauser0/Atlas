export interface VoiceInsertResult {
  value: string;
  caret: number;
}

/**
 * テキストエリアのカーソル前後 (before / after) の間に
 * 音声認識結果 (dictatedText) を自然なスペース補完付きで挿入する。
 */
export function insertVoiceTranscript(
  before: string,
  after: string,
  dictatedText: string,
): VoiceInsertResult {
  const spoken = dictatedText.trimStart();
  if (!spoken) {
    return {
      value: `${before}${after}`,
      caret: before.length,
    };
  }

  const needsLeadingSpace =
    before.length > 0 && !/[\s、。！？（「『【]$/.test(before);
  const prefix = needsLeadingSpace ? `${before} ` : before;

  const needsTrailingSpace =
    after.length > 0 &&
    /[A-Za-z0-9]$/.test(spoken) &&
    /^[A-Za-z0-9]/.test(after);
  const suffix = needsTrailingSpace ? ` ${after}` : after;

  return {
    value: `${prefix}${spoken}${suffix}`,
    caret: prefix.length + spoken.length,
  };
}
