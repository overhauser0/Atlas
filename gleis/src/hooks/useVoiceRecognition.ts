'use client';

import {
  useVoiceRecognition as useSharedVoiceRecognition,
  type UseVoiceRecognitionOptions,
} from '@atlas/shared/hooks/useVoiceRecognition';

export const useVoiceRecognition = (options?: UseVoiceRecognitionOptions) =>
  useSharedVoiceRecognition({
    alertOnUnsupported: true,
    ...options,
  });
