'use client';

import { useEffect } from 'react';
import { Mic } from 'lucide-react';
import { useVoiceRecognition } from '@atlas/shared/hooks/useVoiceRecognition';
import { Task } from '@/types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (task: Partial<Task>) => void;
}

export default function VoiceCaptureModal({
  isOpen,
  onClose,
  onCapture,
}: Props) {
  const { isListening, transcript, startListening, stopListening } =
    useVoiceRecognition({
      onError: (message, code) => {
        if (code === 'unsupported' && typeof window !== 'undefined') {
          window.alert(message);
        }
      },
    });

  // モーダルの開閉に合わせてマイクを自動制御
  useEffect(() => {
    if (isOpen) {
      startListening();
    } else {
      stopListening();
    }
  }, [isOpen, startListening, stopListening]);

  if (!isOpen) return null;

  const handleCapture = () => {
    stopListening();
    if (transcript.trim()) {
      onCapture({ title: transcript });
    }
    onClose();
  };

  const handleCancel = () => {
    stopListening();
    onClose();
  };

  return (
    // z-[60] で ActionPanel(z-50) よりもさらに前面に出す
    <div className="fixed inset-0 z-60 flex flex-col items-center justify-center p-8 bg-canvas/95 backdrop-blur-3xl animate-in fade-in duration-300">
      {/* パルスアニメーションするマイク */}
      <div className="w-24 h-24 bg-red-500/20 rounded-full flex items-center justify-center animate-pulse mb-8 border border-red-500/30 shadow-[0_0_30px_rgba(239,68,68,0.2)]">
        <Mic className="w-10 h-10 text-red-500" />
      </div>

      <p className="text-status-danger text-xs font-bold tracking-widest uppercase mb-6">
        Listening...
      </p>

      {/* リアルタイムで文字が表示されるエリア */}
      <div className="text-fg text-xl font-bold text-center min-h-25 max-h-48 overflow-y-auto w-full leading-relaxed noir-scrollbar">
        {transcript || (
          <span className="text-fg-faint">話しかけてください...</span>
        )}
      </div>

      <div className="w-full mt-auto mb-10 flex flex-col gap-3 max-w-sm">
        <button
          onClick={handleCapture}
          className={`w-full py-4 rounded-2xl font-bold transition-all active:scale-95 flex justify-center items-center ${
            transcript.trim()
              ? 'bg-primary-500 text-fg hover:bg-primary-600 shadow-lg'
              : 'bg-surface-hover text-fg-subtle cursor-not-allowed'
          }`}
          disabled={!transcript.trim()}
        >
          Create Task
        </button>

        <button
          onClick={handleCancel}
          className="py-3 text-fg-subtle hover:text-fg-secondary text-sm font-bold transition-colors"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
