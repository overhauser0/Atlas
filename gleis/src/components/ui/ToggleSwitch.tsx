'use client';
import React from 'react';

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export default function ToggleSwitch({ checked, onChange }: ToggleSwitchProps) {
  return (
    <button
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-all duration-300 ${
        checked
          ? 'bg-neon shadow-accent-sm'
          : 'bg-toggle-off'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full shadow-sm transition-all duration-300 ${
          checked ? 'translate-x-6 bg-on-accent' : 'translate-x-1 bg-white'
        }`}
      />
    </button>
  );
}
