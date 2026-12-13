'use client';

import React from 'react';
import { Keyboard } from 'lucide-react';

export default function ShortcutSettings() {
  return (
    <section className="flex flex-col gap-4 max-w-2xl">
      <h2 className="flex items-center gap-2 px-1 noir-label">
        <Keyboard className="w-3.5 h-3.5" />
        Keyboard Shortcuts
      </h2>

      <div className="noir-glass rounded-2xl border border-line-subtle p-5 space-y-3">
        <div className="grid grid-cols-[1fr,auto] gap-4 text-sm">
          <div className="text-fg-muted">Command Palette</div>
          <code className="bg-surface-subtle px-2 py-0.5 rounded text-fg font-mono text-xs">
            Cmd/Ctrl + K
          </code>

          <div className="text-fg-muted">Toggle Sidebar</div>
          <code className="bg-surface-subtle px-2 py-0.5 rounded text-fg font-mono text-xs">
            Cmd/Ctrl + B
          </code>

          <div className="text-fg-muted">Sync Notion</div>
          <code className="bg-surface-subtle px-2 py-0.5 rounded text-fg font-mono text-xs">
            Cmd/Ctrl + S
          </code>

          <div className="text-fg-muted">Lock Screen</div>
          <code className="bg-surface-subtle px-2 py-0.5 rounded text-fg font-mono text-xs">
            Cmd/Ctrl + L
          </code>

          <div className="text-fg-muted">Create New Task</div>
          <code className="bg-surface-subtle px-2 py-0.5 rounded text-fg font-mono text-xs">
            Cmd/Ctrl + N
          </code>

          <div className="text-fg-muted">Open Action Panel</div>
          <code className="bg-surface-subtle px-2 py-0.5 rounded text-fg font-mono text-xs">
            Cmd/Ctrl + A
          </code>

          <div className="text-fg-muted">Toggle AI Agent</div>
          <code className="bg-surface-subtle px-2 py-0.5 rounded text-fg font-mono text-xs">
            Cmd/Ctrl + J
          </code>

          <div className="text-fg-muted">Undo Last Action</div>
          <code className="bg-surface-subtle px-2 py-0.5 rounded text-fg font-mono text-xs">
            Cmd/Ctrl + Z
          </code>

          <div className="text-fg-muted">Go To View</div>
          <code className="bg-surface-subtle px-2 py-0.5 rounded text-fg font-mono text-xs">
            0 ~ 9 <span className="text-fg-subtle ml-1">// Menu Order</span>
          </code>
        </div>
      </div>

      <h3 className="flex items-center gap-2 px-1 pt-2 noir-label">
        Task Modal
      </h3>

      <div className="noir-glass rounded-2xl border border-line-subtle p-5 space-y-3">
        <div className="grid grid-cols-[1fr,auto] gap-4 text-sm">
          <div className="text-fg-muted">Toggle Detail View</div>
          <code className="bg-surface-subtle px-2 py-0.5 rounded text-fg font-mono text-xs">
            Cmd/Ctrl + I
          </code>

          <div className="text-fg-muted">Save Task</div>
          <code className="bg-surface-subtle px-2 py-0.5 rounded text-fg font-mono text-xs">
            Cmd/Ctrl + Enter
          </code>

          <div className="text-fg-muted">Mark as Done</div>
          <code className="bg-surface-subtle px-2 py-0.5 rounded text-fg font-mono text-xs">
            Cmd/Ctrl + D
          </code>

          <div className="text-fg-muted">Promote to Notion</div>
          <code className="bg-surface-subtle px-2 py-0.5 rounded text-fg font-mono text-xs">
            Cmd/Ctrl + P
          </code>

          <div className="text-fg-muted">Open in Notion</div>
          <code className="bg-surface-subtle px-2 py-0.5 rounded text-fg font-mono text-xs">
            Cmd/Ctrl + O
          </code>

          <div className="text-fg-muted">Send Notion Link to PC</div>
          <code className="bg-surface-subtle px-2 py-0.5 rounded text-fg font-mono text-xs">
            Cmd/Ctrl + E
          </code>

          <div className="text-fg-muted">Delete Task</div>
          <code className="bg-surface-subtle px-2 py-0.5 rounded text-fg font-mono text-xs">
            Delete
          </code>

          <div className="text-fg-muted">Close Modal</div>
          <code className="bg-surface-subtle px-2 py-0.5 rounded text-fg font-mono text-xs">
            Esc
          </code>
        </div>
      </div>
    </section>
  );
}
