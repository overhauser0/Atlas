'use client';

import type React from 'react';
import TaskModal, {
  type TaskSavePayload,
} from '@/components/modals/TaskModal';
import ProjectModal from '@/components/modals/ProjectModal';
import StatsModal from '@/components/modals/StatsModal';
import QuickAlarmModal from '@/components/modals/QuickAlarmModal';
import ConfirmModal, {
  type ConfirmModalProps,
} from '@/components/modals/ConfirmModal';
import FocusModal from '@/components/modals/FocusModal';
import WysiwygPipPortal from '@/components/modals/WysiwygPipPortal';
import CommandPalette from '@/components/modals/CommandPalette';
import ActionPanel from '@/components/panels/ActionPanel';
import AiAgentPanel from '@/components/panels/AiAgentPanel';
import type { useFocusSession } from '@/hooks/useFocusSession';
import type { useWysiwygPipSession } from '@/hooks/useWysiwygPipSession';
import type { AtlasDevice } from '@atlas/shared/hooks/useAtlasWebSocket';
import type {
  AppNotification,
  AppSettings,
  LocalNote,
  PaperlessDocument,
  SettingsTab,
  SubTaskProgressMap,
  Task,
  ViewType,
} from '@/types';
import type { UndoActionLogEntry } from '@/utils/undoActionLog';

export interface GleisGlobalOverlaysProps {
  appSettings: AppSettings;
  setAppSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
  isAgentOpen: boolean;
  onCloseAgent: () => void;
  onOpenAgent: () => void;
  onAgentSendingChange: (isSending: boolean) => void;
  onSyncStart: () => void;
  onSyncEnd: () => void;
  onNoteSaved: () => Promise<void> | void;
  isCommandPaletteOpen: boolean;
  onCloseCommandPalette: () => void;
  onNavigate: (view: ViewType) => void;
  allTasks: Task[];
  openTaskModal: (task?: Partial<Task>) => void;
  onNotionSync: () => void;
  documents: PaperlessDocument[];
  openDocument: (paperlessId: number) => void;
  onOpenDocumentOnPC?: (paperlessId: number) => Promise<boolean> | void;
  onDocumentSync: () => void;
  onQuickAlarmOpen: () => void;
  onLogout: () => void;
  notes: LocalNote[];
  onSelectNote: (note: LocalNote) => void;
}

export function GleisGlobalOverlays({
  appSettings,
  setAppSettings,
  isAgentOpen,
  onCloseAgent,
  onOpenAgent,
  onAgentSendingChange,
  onSyncStart,
  onSyncEnd,
  onNoteSaved,
  isCommandPaletteOpen,
  onCloseCommandPalette,
  onNavigate,
  allTasks,
  openTaskModal,
  onNotionSync,
  documents,
  openDocument,
  onOpenDocumentOnPC,
  onDocumentSync,
  onQuickAlarmOpen,
  onLogout,
  notes,
  onSelectNote,
}: GleisGlobalOverlaysProps) {
  return (
    <>
      <AiAgentPanel
        isOpen={isAgentOpen}
        onClose={onCloseAgent}
        appSettings={appSettings}
        setAppSettings={setAppSettings}
        onSyncStart={onSyncStart}
        onSyncEnd={onSyncEnd}
        onSendingChange={onAgentSendingChange}
        onNoteSaved={onNoteSaved}
        onOpenNote={onSelectNote}
      />
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={onCloseCommandPalette}
        onNavigate={onNavigate}
        onOpenAgent={onOpenAgent}
        tasks={allTasks}
        onTaskClick={(task) => openTaskModal(task)}
        onNewTask={(task) => openTaskModal(task)}
        onNotionSync={onNotionSync}
        documents={documents}
        onDocumentClick={openDocument}
        onDocumentOpenOnPC={onOpenDocumentOnPC}
        onDocumentSync={onDocumentSync}
        onQuickAlarmOpen={onQuickAlarmOpen}
        onLock={onLogout}
        notes={notes}
        onNoteClick={onSelectNote}
      />
    </>
  );
}

export interface GleisModalsProps {
  appSettings: AppSettings;
  setAppSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
  isQuickAlarmOpen: boolean;
  onCloseQuickAlarm: () => void;
  isStatsOpen: boolean;
  onCloseStats: () => void;
  statsTargetDate: Date;
  completedTasks: Task[];
  projectModalConfig: {
    isOpen: boolean;
    parentTask: Partial<Task> | null;
  };
  onCloseProjectModal: () => void;
  currentSubTasks: Task[];
  taskModalConfig: {
    isOpen: boolean;
    mode: 'create' | 'edit';
    task: Partial<Task> | null;
    initialDetailMode?: boolean;
  };
  pipBodySync: {
    pieceId: string;
    body: string;
    saved: boolean;
    version: number;
  } | null;
  onCloseTaskModal: () => void;
  subTaskMap: SubTaskProgressMap;
  allTasks: Task[];
  onSaveTask: (
    taskId: string | null,
    payload: TaskSavePayload,
  ) => Promise<Partial<Task> | null | void>;
  onRefreshTasks: () => void;
  onSyncStart: () => void;
  onSyncEnd: () => void;
  hasExtension?: boolean;
  otherDevices?: AtlasDevice[];
  onSendToPC?: (url: string) => void;
  onOpenDocumentOnPC?: (paperlessId: number) => Promise<boolean> | void;
  onSendToDevice?: (
    deviceId: string,
    deviceName: string,
    pieceId: string,
    source: 'NOTION' | 'LOCAL',
  ) => void;
  onOpenProjectModal: (task: Partial<Task>) => void;
  onOpenFocusModal: (task: Partial<Task>) => void;
  openTaskModal: (task?: Partial<Task>) => void;
  handleGleisLink: (url: string, callback?: () => void) => void;
  isActionPanelOpen: boolean;
  onCloseActionPanel: () => void;
  notifications: AppNotification[];
  lastSyncTime: number | null | undefined;
  overdueTasks: Task[];
  onOpenSetting: (tab: SettingsTab) => void;
  onRescheduleOverdue: () => Promise<void>;
  onNotionSync: () => void;
  onMarkAsRead: (id: string) => void;
  onPaperlessSync: () => Promise<void>;
  actionLogs: UndoActionLogEntry[];
  undoingActionIds: Record<string, boolean>;
  onUndoAction: (entryId: string) => Promise<boolean>;
  onClearActionLogs: () => void;
  confirmProps: ConfirmModalProps;
  focusSession: ReturnType<typeof useFocusSession>;
  wysiwygPipSession: ReturnType<typeof useWysiwygPipSession>;
  addToast: (msg: string, type?: 'info' | 'alert') => void;
}

export default function GleisModals({
  appSettings,
  setAppSettings,
  isQuickAlarmOpen,
  onCloseQuickAlarm,
  isStatsOpen,
  onCloseStats,
  statsTargetDate,
  completedTasks,
  projectModalConfig,
  onCloseProjectModal,
  currentSubTasks,
  taskModalConfig,
  pipBodySync,
  onCloseTaskModal,
  subTaskMap,
  allTasks,
  onSaveTask,
  onRefreshTasks,
  onSyncStart,
  onSyncEnd,
  hasExtension = false,
  otherDevices = [],
  onSendToPC,
  onOpenDocumentOnPC,
  onSendToDevice,
  onOpenProjectModal,
  onOpenFocusModal,
  openTaskModal,
  handleGleisLink,
  isActionPanelOpen,
  onCloseActionPanel,
  notifications,
  lastSyncTime,
  overdueTasks,
  onOpenSetting,
  onRescheduleOverdue,
  onNotionSync,
  onMarkAsRead,
  onPaperlessSync,
  actionLogs,
  undoingActionIds,
  onUndoAction,
  onClearActionLogs,
  confirmProps,
  focusSession,
  wysiwygPipSession,
  addToast,
}: GleisModalsProps) {
  return (
    <>
      <QuickAlarmModal
        isOpen={isQuickAlarmOpen}
        onClose={onCloseQuickAlarm}
        appSettings={appSettings}
        setAppSettings={setAppSettings}
      />
      <StatsModal
        isOpen={isStatsOpen}
        completedTasks={completedTasks}
        targetDate={statsTargetDate}
        openTaskModal={(task) => openTaskModal(task)}
        onClose={onCloseStats}
      />
      <ProjectModal
        isOpen={projectModalConfig.isOpen}
        onClose={onCloseProjectModal}
        onSuccess={onRefreshTasks}
        parentTask={projectModalConfig.parentTask as Task}
        subTasks={currentSubTasks}
        openTaskModal={(task) => openTaskModal(task)}
        allTasks={allTasks}
        handleGleisLink={handleGleisLink}
      />
      <TaskModal
        isOpen={taskModalConfig.isOpen}
        mode={taskModalConfig.mode}
        task={taskModalConfig.task}
        initialDetailMode={taskModalConfig.initialDetailMode}
        pipBodySync={pipBodySync}
        subTaskMap={subTaskMap}
        onClose={onCloseTaskModal}
        onSave={onSaveTask}
        onSuccess={onRefreshTasks}
        onSyncStart={onSyncStart}
        onSyncEnd={onSyncEnd}
        hasExtension={hasExtension}
        otherDevices={otherDevices}
        onSendToPC={onSendToPC}
        onOpenDocumentOnPC={onOpenDocumentOnPC}
        onSendToDevice={onSendToDevice}
        onOpenProjectModal={onOpenProjectModal}
        onOpenFocusModal={onOpenFocusModal}
        openTaskModal={(task) => openTaskModal(task)}
        handleGleisLink={handleGleisLink}
        allTasks={allTasks}
        isPipSupported={wysiwygPipSession.isSupported}
        activePipPieceId={
          wysiwygPipSession.targetType === 'piece'
            ? wysiwygPipSession.pieceId
            : null
        }
        onOpenWysiwygPip={wysiwygPipSession.openPip}
        onFocusWysiwygPip={wysiwygPipSession.focusPip}
        onCloseWysiwygPip={wysiwygPipSession.closePip}
        onReturnFromWysiwygPip={wysiwygPipSession.returnToDetail}
        onSyncPipTitle={(targetPieceId, nextTitle) =>
          wysiwygPipSession.syncTitle(targetPieceId, nextTitle, 'piece')
        }
      />
      <WysiwygPipPortal
        pipWindow={wysiwygPipSession.pipWindow}
        portalContainer={wysiwygPipSession.portalContainer}
        pieceId={wysiwygPipSession.pieceId}
        targetType={wysiwygPipSession.targetType}
        title={wysiwygPipSession.title}
        body={wysiwygPipSession.body}
        contentKey={wysiwygPipSession.contentKey}
        saveStatus={wysiwygPipSession.saveStatus}
        saveError={wysiwygPipSession.saveError}
        onChangeBody={wysiwygPipSession.updateBody}
        onSaveNow={wysiwygPipSession.saveNow}
        onReturnToDetail={wysiwygPipSession.returnToDetail}
        onNotifyParent={addToast}
      />
      <ActionPanel
        isOpen={isActionPanelOpen}
        notifications={notifications}
        lastSyncTime={lastSyncTime}
        overdueTasks={overdueTasks}
        onClose={onCloseActionPanel}
        onOpenSetting={onOpenSetting}
        onRescheduleOverdue={onRescheduleOverdue}
        onSyncStart={onSyncStart}
        onSyncEnd={onSyncEnd}
        onNotionSync={onNotionSync}
        onMarkAsRead={onMarkAsRead}
        onPaperlessSync={onPaperlessSync}
        actionLogs={actionLogs}
        undoingActionIds={undoingActionIds}
        onUndoAction={onUndoAction}
        onClearActionLogs={onClearActionLogs}
      />
      <ConfirmModal {...confirmProps} />
      <FocusModal
        isOpen={focusSession.isOpen}
        task={focusSession.task}
        mode={focusSession.mode}
        seconds={focusSession.seconds}
        unsavedMinutes={focusSession.unsavedMinutes}
        isActive={focusSession.isActive}
        onChangeMode={focusSession.changeMode}
        onToggleRunning={focusSession.toggleRunning}
        onReset={focusSession.resetTimer}
        onMinimize={focusSession.minimizeFocus}
        onEnd={focusSession.endFocus}
        onCompleteTask={focusSession.completeTask}
        addToast={addToast}
      />
    </>
  );
}
