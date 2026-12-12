'use client';

import React from 'react';
import {
  Activity,
  RefreshCw,
  ServerCrash,
  Laptop,
  Smartphone,
} from 'lucide-react';

import type { AtlasDevice } from '@atlas/shared/device';

interface Props {
  wsStatus?: 'connected' | 'connecting' | 'disconnected';
  connectedDevices?: AtlasDevice[];
  ownDeviceId?: string;
}

export default function NetworkSettings({
  wsStatus = 'connecting',
  connectedDevices = [],
  ownDeviceId = '',
}: Props) {
  return (
    <section className="flex flex-col gap-4 max-w-2xl">
      <h2 className="flex items-center gap-2 px-1 noir-label">
        <Activity className="w-3.5 h-3.5" />
        Remote Sync
      </h2>

      <div className="noir-glass rounded-2xl border border-line-subtle border-t-line divide-y divide-line-subtle overflow-hidden">
        <div className="flex items-center justify-between p-5 bg-surface-subtle">
          <div className="flex items-center gap-3">
            <div className="relative flex items-center justify-center w-8 h-8 rounded-full bg-inset border border-line">
              {wsStatus === 'connected' && (
                <Activity className="w-4 h-4 text-status-success" />
              )}
              {wsStatus === 'connecting' && (
                <RefreshCw className="w-4 h-4 text-status-warning animate-spin" />
              )}
              {wsStatus === 'disconnected' && (
                <ServerCrash className="w-4 h-4 text-status-danger" />
              )}
            </div>
            <div className="text-sm font-bold text-fg">Connection Status</div>
          </div>
          <div
            className={`text-[10px] font-bold tracking-wide px-2 py-1 rounded-md border ${
              wsStatus === 'connected'
                ? 'text-status-success bg-green-400/10 border-green-400/20'
                : wsStatus === 'connecting'
                  ? 'text-status-warning bg-yellow-400/10 border-yellow-400/20'
                  : 'text-status-danger bg-red-400/10 border-red-400/20'
            }`}
          >
            {wsStatus === 'connected'
              ? 'CONNECTED'
              : wsStatus === 'connecting'
                ? 'CONNECTING...'
                : 'DISCONNECTED'}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-fg-subtle mb-4 uppercase tracking-wider">
            Active Devices ({connectedDevices.length})
          </div>
          {connectedDevices.length === 0 ? (
            <div className="text-sm text-fg-faint text-center py-4">
              No other devices found.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {connectedDevices.map((device) => {
                const isMe = device.deviceId === ownDeviceId;
                const isExtension = device.clientType === 'extension';
                return (
                  <div
                    key={device.deviceId}
                    className={`flex items-center justify-between p-3 rounded-xl border ${
                      isMe
                        ? 'bg-surface-hover border-line-strong'
                        : 'bg-inset border-line-subtle'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {isExtension ? (
                        <Laptop className="w-4 h-4 text-status-success" />
                      ) : (
                        <Smartphone className="w-4 h-4 text-status-info" />
                      )}
                      <div className="flex flex-col">
                        <span
                          className={`text-sm font-medium ${isMe ? 'text-fg' : 'text-fg-secondary'}`}
                        >
                          {device.deviceName} {isMe && '(This Device)'}
                        </span>
                        <span className="text-[10px] text-fg-subtle uppercase tracking-wide">
                          {device.clientType}
                        </span>
                      </div>
                    </div>
                    {isExtension && !isMe && (
                      <div className="text-[10px] font-bold text-status-success bg-green-400/10 px-2 py-1 rounded-md border border-green-400/20">
                        READY
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
