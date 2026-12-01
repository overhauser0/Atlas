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
  buttonClassName: string;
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
  buttonClassName,
  onToggle,
  onCloseMenu,
  onSendToPC,
  onSendToDevice,
  onAfterSendToPC,
  iconClassName = 'w-4 h-4',
}: ShareMenuButtonProps) {
  if (actions.length === 0) return null;

  const hasNotionSection = actions.some(
    (action) => action.kind === 'notion' || action.kind === 'pc-browser',
  );
  let renderedRemoteDivider = false;

  return (
    <div className="relative shrink-0" ref={menuRef}>
      <button
        type="button"
        onClick={onToggle}
        className={buttonClassName}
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
          className="absolute right-0 top-full mt-2 z-30 min-w-56 w-max max-w-72 rounded-xl border border-gray-100 bg-white py-1.5 shadow-xl"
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
                  className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
                >
                  <ExternalLink className="h-4 w-4 shrink-0 text-gray-500" />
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
                  onClick={() => {
                    onCloseMenu();
                    onSendToPC?.(action.url);
                    onAfterSendToPC?.();
                  }}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium text-primary-600 transition-colors hover:bg-primary-50"
                >
                  <MonitorUp className="h-4 w-4 shrink-0" />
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
                className={`flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium text-emerald-700 transition-colors hover:bg-emerald-50 ${
                  needsDivider ? 'border-t border-gray-100' : ''
                }`}
              >
                <DeviceIcon className="h-4 w-4 shrink-0 text-emerald-600" />
                <span className="truncate">{action.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
