'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useVoiceRecognition } from '@atlas/shared/hooks/useVoiceRecognition';
import { insertVoiceTranscript } from '@/utils/voiceInput';

interface UseVoiceDictationOptions {
  value: string;
  onChange: (nextValue: string) => void;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  onError?: (message: string, errorCode: string) => void;
  onAfterUpdate?: (nextValue: string) => void;
}

export function useVoiceDictation({
  value,
  onChange,
  textareaRef,
  onError,
  onAfterUpdate,
}: UseVoiceDictationOptions) {
  const [interimTranscript, setInterimTranscript] = useState('');

  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const onAfterUpdateRef = useRef(onAfterUpdate);
  const anchorRef = useRef<{ before: string; after: string } | null>(null);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    onAfterUpdateRef.current = onAfterUpdate;
  }, [onAfterUpdate]);

  const { isSupported, isListening, startListening, stopListening } =
    useVoiceRecognition({
      onTranscriptChange: (update) => {
        setInterimTranscript(update.interimTranscript);

        const anchor = anchorRef.current ?? {
          before: valueRef.current,
          after: '',
        };
        const { value: nextValue, caret } = insertVoiceTranscript(
          anchor.before,
          anchor.after,
          update.transcript,
        );

        valueRef.current = nextValue;
        onChangeRef.current(nextValue);

        requestAnimationFrame(() => {
          const el = textareaRef.current;
          if (el && document.activeElement === el) {
            el.setSelectionRange(caret, caret);
          }
          onAfterUpdateRef.current?.(nextValue);
        });
      },
      onError: (message, code) => {
        anchorRef.current = null;
        setInterimTranscript('');
        onError?.(message, code);
      },
    });

  useEffect(() => {
    if (!isListening) {
      anchorRef.current = null;
      setInterimTranscript('');
    }
  }, [isListening]);

  const start = useCallback((): boolean => {
    const currentValue = valueRef.current;
    const el = textareaRef.current;
    const isFocused =
      typeof document !== 'undefined' &&
      el !== null &&
      document.activeElement === el;

    if (isFocused && el) {
      const startPos = el.selectionStart ?? currentValue.length;
      const endPos = el.selectionEnd ?? startPos;
      anchorRef.current = {
        before: currentValue.slice(0, startPos),
        after: currentValue.slice(endPos),
      };
    } else {
      anchorRef.current = {
        before: currentValue,
        after: '',
      };
    }

    setInterimTranscript('');
    const started = startListening();
    if (!started) {
      anchorRef.current = null;
    }
    return started;
  }, [startListening, textareaRef]);

  const stop = useCallback(() => {
    anchorRef.current = null;
    setInterimTranscript('');
    stopListening();
  }, [stopListening]);

  const toggle = useCallback(() => {
    if (isListening) {
      stop();
    } else {
      start();
    }
  }, [isListening, start, stop]);

  return {
    isSupported,
    isListening,
    interimTranscript,
    start,
    stop,
    toggle,
  };
}
