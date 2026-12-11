'use client';

import { useEffect, useRef, type RefObject } from 'react';

export interface ClickOutsideEntry {
  ref: RefObject<HTMLElement | null>;
  onOutside: () => void;
}

export function useClickOutside(entries: ClickOutsideEntry[]) {
  const entriesRef = useRef(entries);
  entriesRef.current = entries;

  useEffect(() => {
    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target as Node;
      for (const entry of entriesRef.current) {
        if (entry.ref.current && !entry.ref.current.contains(target)) {
          entry.onOutside();
        }
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, []);
}
