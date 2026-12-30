import { ConfirmActionDialog } from '@/shared/ui/confirm-action-dialog';
import { GlobalCommandMenu } from '@/shared/layout/global-command-menu';
import { NotificationSlideout } from '@/shared/layout/notification-slideout';
import type { ComponentProps } from 'react';
import { useI18n } from '@/i18n/context';
import type { OperationRecord } from '@/features/operations/model/types';

export function AppOverlays({
  commandOpen,
  setCommandOpen,
  operations,
  isAdmin,
  onNavigate,
  onThemeChange,
  onOperationSearch,
  notificationsOpen,
  notificationUnread,
  setNotificationUnread,
  setNotificationsOpen,
  onSettings,
  formatCurrency,
  formatSelectedCurrency,
  deleteOperationTarget,
  setDeleteOperationTarget,
  deletePending,
  onDeleteOperation,
  deleteSelectedOpen,
  setDeleteSelectedOpen,
  selectedCount,
  onDeleteSelected,
  blockerOpen,
  onCancelBlockedNavigation,
  onConfirmBlockedNavigation,
  t,
}: {
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  operations: OperationRecord[];
  isAdmin: boolean;
  onNavigate: ComponentProps<typeof GlobalCommandMenu>['onNavigate'];
  onThemeChange: ComponentProps<typeof GlobalCommandMenu>['onThemeChange'];
  onOperationSearch: ComponentProps<typeof GlobalCommandMenu>['onOperationSearch'];
  notificationsOpen: boolean;
  notificationUnread: boolean;
  setNotificationUnread: (unread: boolean) => void;
  setNotificationsOpen: (open: boolean) => void;
  onSettings: () => void;
  formatCurrency: (amount: number) => string;
  formatSelectedCurrency: (amount: number) => string;
  deleteOperationTarget: string | null;
  setDeleteOperationTarget: (target: string | null) => void;
  deletePending: boolean;
  onDeleteOperation: () => void;
  deleteSelectedOpen: boolean;
  setDeleteSelectedOpen: (open: boolean) => void;
  selectedCount: number;
  onDeleteSelected: () => void;
  blockerOpen: boolean;
  onCancelBlockedNavigation: () => void;
  onConfirmBlockedNavigation: () => void;
  t: ReturnType<typeof useI18n>['t'];
}) {
  return (
    <>
      <GlobalCommandMenu
        open={commandOpen}
        onOpenChange={setCommandOpen}
        operations={operations}
        isAdmin={isAdmin}
        onNavigate={onNavigate}
        onThemeChange={onThemeChange}
        onOperationSearch={onOperationSearch}
      />
      <NotificationSlideout
        isOpen={notificationsOpen}
        unread={notificationUnread}
        onUnreadChange={setNotificationUnread}
        onClose={() => setNotificationsOpen(false)}
        onSettings={onSettings}
        formatCurrency={formatCurrency}
        formatSelectedCurrency={formatSelectedCurrency}
      />
      <ConfirmActionDialog
        open={deleteOperationTarget !== null}
        title={t('dashboard.deleteOperation')}
        description={t('dashboard.confirmDelete')}
        cancelLabel={t('admin.cancel')}
        confirmLabel={t('admin.delete')}
        busy={deletePending}
        onOpenChange={(open) => {
          if (!open && !deletePending) setDeleteOperationTarget(null);
        }}
        onConfirm={onDeleteOperation}
      />
      <ConfirmActionDialog
        open={deleteSelectedOpen}
        title={t('dashboard.deleteSelected')}
        description={t('dashboard.confirmDeleteSelected', { count: selectedCount })}
        cancelLabel={t('admin.cancel')}
        confirmLabel={t('admin.delete')}
        busy={deletePending}
        onOpenChange={(open) => {
          if (!open && !deletePending) setDeleteSelectedOpen(false);
        }}
        onConfirm={onDeleteSelected}
      />
      <ConfirmActionDialog
        open={blockerOpen}
        title={t('operation.unsavedChangesTitle')}
        description={t('operation.unsavedChangesDescription')}
        cancelLabel={t('operation.keepEditing')}
        confirmLabel={t('operation.discardChanges')}
        onOpenChange={(open) => {
          if (!open) onCancelBlockedNavigation();
        }}
        onConfirm={onConfirmBlockedNavigation}
      />
    </>
  );
}
