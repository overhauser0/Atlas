'use client';

import React from 'react';
import { formatClockParts } from '@/utils/alarm';

interface ClockWidgetProps {
  now: Date;
}

export default function ClockWidget({ now }: ClockWidgetProps) {
  const { hm, seconds } = formatClockParts(now);

  return (
    <div
      className="flex-1 flex items-center justify-center select-none py-2"
      aria-label={`現在時刻 ${hm}:${seconds}`}
    >
      <div className="flex items-baseline justify-center font-mono tabular-nums leading-none tracking-tight text-fg">
        <span className="text-[clamp(3.25rem,7.2vw,5.25rem)] font-bold">
          {hm}
        </span>
        <span className="ml-1 text-[clamp(1.35rem,2.6vw,2rem)] font-semibold text-fg-muted">
          :{seconds}
        </span>
      </div>
    </div>
  );
}
