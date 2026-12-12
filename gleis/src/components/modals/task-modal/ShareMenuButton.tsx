'use client';

import type { RefObject } from 'react';
import {
  ExternalLink,
  Laptop,
  MonitorUp,
  Share2,
  Smartphone,
} from 'lucide-react';
import type { PieceShareAction } from '@atlas/shared/share';

interface ShareMenuButtonProps {
  actions: PieceShareAction[];
  isOpen: boolean;
  menuRef: RefObject<HTMLDivElement>;
  onToggle: () => void;
  onCloseMenu: () => void;
  onSendToPC?: (url: string) => void;
  onSendToDevice?: (
    deviceId: string,
    deviceName: string,
    pieceId: string,
    source: 'NOTION' | 'LOCAL',
  ) => void;
  onAfterSendToPC?: () => void;
  iconClassName?: string;
}

const isDesktopDeviceName = (name: string) => /windows|mac|pc/i.test(name);

export default function ShareMenuButton({
  actions,
  isOpen,
  menuRef,
  onToggle,
  onCloseMenu,
  onSendToPC,
  onSendToDevice,
  onAfterSendToPC,
  iconClassName = 'w-5 h-5',
}: ShareMenuButtonProps) {
  if (actions.length === 0) return null;

  const hasNotionSection = actions.some(
    (action) => action.kind === 'notion' || action.kind === 'pc-browser',
  );
  let renderedRemoteDivider = false;

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={onToggle}
        className={`noir-icon-btn ${isOpen ? 'bg-surface-hover text-fg' : ''}`}
        title="共有"
        aria-label="共有"
        aria-haspopup="menu"
        aria-expanded={isOpen}
      >
        <Share2 className={iconClassName} />
      </button>

      {isOpen && (
        <div
          role="menu"
          className="noir-subglass absolute right-0 min-w-56 w-max max-w-72 z-60 mt-2 py-1.5 rounded-xl"
        >
          {actions.map((action) => {
            if (action.kind === 'notion') {
              return (
                <a
                  key={action.id}
                  href={action.url}
                  target="_self"
                  rel="noopener noreferrer"
                  role="menuitem"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseMenu();
                  }}
                  title="Notionで開く (Ctrl+O)"
                  className="w-full text-left px-4 py-3 text-sm text-fg-secondary hover:bg-surface-hover flex items-center gap-3 transition-colors"
                >
                  <ExternalLink className="w-4 h-4 shrink-0 text-fg-muted" />
                  <span className="truncate">{action.label}</span>
                </a>
              );
            }

            if (action.kind === 'pc-browser') {
              return (
                <button
                  key={action.id}
                  type="button"
                  role="menuitem"
                  onClick={(e) => {
                    e.preventDefault();
                    onCloseMenu();
                    onSendToPC?.(action.url);
                    onAfterSendToPC?.();
                  }}
                  title="PCのブラウザでNotionを開く (Ctrl+E)"
                  className="w-full text-left px-4 py-3 text-sm text-status-info hover:bg-surface-hover flex items-center gap-3 transition-colors"
                >
                  <MonitorUp className="w-4 h-4 shrink-0" />
                  <span className="truncate">{action.label}</span>
                </button>
              );
            }

            const needsDivider = hasNotionSection && !renderedRemoteDivider;
            if (needsDivider) renderedRemoteDivider = true;
            const DeviceIcon = isDesktopDeviceName(action.deviceName)
              ? Laptop
              : Smartphone;

            return (
              <button
                key={action.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  onCloseMenu();
                  onSendToDevice?.(
                    action.deviceId,
                    action.deviceName,
                    action.pieceId,
                    action.source,
                  );
                }}
                className={`w-full text-left px-4 py-3 text-sm text-status-success hover:bg-surface-hover flex items-center gap-3 transition-colors ${
                  needsDivider ? 'border-t border-line-subtle' : ''
                }`}
              >
                <DeviceIcon className="w-4 h-4 shrink-0" />
                <span className="truncate">{action.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
