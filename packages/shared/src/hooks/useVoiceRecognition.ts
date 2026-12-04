'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export interface SpeechRecognitionResultAlternative {
  transcript: string;
}

export interface SpeechRecognitionResultItem {
  isFinal?: boolean;
  0: SpeechRecognitionResultAlternative;
}

export interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultItem>;
}

export interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

interface WindowWithSpeechRecognition extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

export interface VoiceTranscriptUpdate {
  transcript: string;
  finalTranscript: string;
  interimTranscript: string;
}

export interface UseVoiceRecognitionOptions {
  lang?: string;
  continuous?: boolean;
  interimResults?: boolean;
  onTranscriptChange?: (update: VoiceTranscriptUpdate) => void;
  onError?: (message: string, errorCode: string) => void;
  onEnd?: () => void;
  alertOnUnsupported?: boolean;
}

export const extractTranscriptFromResults = (
  results: ArrayLike<SpeechRecognitionResultItem>,
): VoiceTranscriptUpdate => {
  let finalTranscript = '';
  let interimTranscript = '';

  for (let i = 0; i < results.length; i++) {
    const item = results[i];
    const text = item?.[0]?.transcript ?? '';
    if (!text) continue;
    if (item.isFinal) {
      finalTranscript += text;
    } else {
      interimTranscript += text;
    }
  }

  return {
    finalTranscript,
    interimTranscript,
    transcript: `${finalTranscript}${interimTranscript}`,
  };
};

export const mergeVoiceTranscript = (
  baseText: string,
  dictatedText: string,
): string => {
  const spoken = dictatedText.trimStart();
  if (!spoken) return baseText;
  if (!baseText) return spoken;
  if (/[\s、。！？（「『【]$/.test(baseText)) {
    return `${baseText}${spoken}`;
  }
  return `${baseText} ${spoken}`;
};

export const getSpeechRecognitionErrorMessage = (
  errorCode: string,
): string | null => {
  switch (errorCode) {
    case 'aborted':
      return null;
    case 'not-allowed':
    case 'service-not-allowed':
      return 'マイクの使用が許可されていません。ブラウザの設定を確認してください';
    case 'no-speech':
      return '音声が検出されませんでした。もう一度お試しください';
    case 'network':
      return '音声認識の通信に失敗しました。電波状況を確認するか、キーボード入力をご利用ください';
    case 'audio-capture':
      return 'マイクが見つかりませんでした';
    default:
      return '音声認識に失敗しました';
  }
};

const UNSUPPORTED_MESSAGE =
  'お使いのブラウザは音声認識をサポートしていません。(Chrome, Safari, Edge推奨)';

export const useVoiceRecognition = (
  options: UseVoiceRecognitionOptions = {},
) => {
  const {
    lang = 'ja-JP',
    continuous = true,
    interimResults = true,
    onTranscriptChange,
    onError,
    onEnd,
    alertOnUnsupported = false,
  } = options;

  const [isSupported, setIsSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const isListeningRef = useRef(false);
  const onTranscriptChangeRef = useRef(onTranscriptChange);
  const onErrorRef = useRef(onError);
  const onEndRef = useRef(onEnd);
  const alertOnUnsupportedRef = useRef(alertOnUnsupported);

  useEffect(() => {
    onTranscriptChangeRef.current = onTranscriptChange;
  }, [onTranscriptChange]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    onEndRef.current = onEnd;
  }, [onEnd]);

  useEffect(() => {
    alertOnUnsupportedRef.current = alertOnUnsupported;
  }, [alertOnUnsupported]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const speechWindow = window as WindowWithSpeechRecognition;
    const SpeechRecognition =
      speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setIsSupported(false);
      recognitionRef.current = null;
      return;
    }

    const rec = new SpeechRecognition();
    rec.continuous = continuous;
    rec.interimResults = interimResults;
    rec.lang = lang;

    rec.onresult = (event) => {
      const update = extractTranscriptFromResults(event.results);
      setTranscript(update.transcript);
      setInterimTranscript(update.interimTranscript);
      setError(null);
      onTranscriptChangeRef.current?.(update);
    };

    rec.onerror = (event) => {
      isListeningRef.current = false;
      setIsListening(false);
      setInterimTranscript('');
      const message = getSpeechRecognitionErrorMessage(event.error);
      if (message) {
        setError(message);
        onErrorRef.current?.(message, event.error);
      }
    };

    rec.onend = () => {
      isListeningRef.current = false;
      setIsListening(false);
      setInterimTranscript('');
      onEndRef.current?.();
    };

    recognitionRef.current = rec;
    setIsSupported(true);

    return () => {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        if (rec.abort) {
          rec.abort();
        } else {
          rec.stop();
        }
      } catch {
        // Ignore cleanup errors when recognition was never started
      }
      isListeningRef.current = false;
      recognitionRef.current = null;
    };
  }, [lang, continuous, interimResults]);

  const startListening = useCallback((): boolean => {
    const rec = recognitionRef.current;
    if (!rec) {
      setError(UNSUPPORTED_MESSAGE);
      if (onErrorRef.current) {
        onErrorRef.current(UNSUPPORTED_MESSAGE, 'unsupported');
      } else if (alertOnUnsupportedRef.current && typeof window !== 'undefined') {
        window.alert(UNSUPPORTED_MESSAGE);
      }
      return false;
    }

    if (isListeningRef.current) {
      return true;
    }

    try {
      setTranscript('');
      setInterimTranscript('');
      setError(null);
      rec.start();
      isListeningRef.current = true;
      setIsListening(true);
      return true;
    } catch (startError) {
      console.error('Failed to start speech recognition:', startError);
      isListeningRef.current = false;
      setIsListening(false);
      const message = '音声認識を開始できませんでした';
      setError(message);
      onErrorRef.current?.(message, 'start-failed');
      return false;
    }
  }, []);

  const stopListening = useCallback(() => {
    const rec = recognitionRef.current;
    if (!rec || !isListeningRef.current) {
      isListeningRef.current = false;
      setIsListening(false);
      return;
    }
    try {
      rec.stop();
    } catch {
      // Ignore stop errors if recognition already stopped
    }
    isListeningRef.current = false;
    setIsListening(false);
    setInterimTranscript('');
  }, []);

  const toggleListening = useCallback((): boolean => {
    if (isListeningRef.current) {
      stopListening();
      return false;
    }
    return startListening();
  }, [startListening, stopListening]);

  const resetTranscript = useCallback(() => {
    setTranscript('');
    setInterimTranscript('');
    setError(null);
  }, []);

  return {
    isSupported,
    isListening,
    transcript,
    interimTranscript,
    error,
    startListening,
    stopListening,
    toggleListening,
    resetTranscript,
  };
};
