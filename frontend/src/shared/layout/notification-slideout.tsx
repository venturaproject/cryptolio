import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCircle, X, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useI18n } from '../../i18n/context';
import { Currency } from '../../domain/currency';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { ConfirmActionDialog } from '../ui/confirm-action-dialog';

type NotificationItem = {
  id: string;
  type: string;
  title: string;
  data: {
    thresholdPercent: number;
    gainPercent: number;
    gainEur: number;
    displayGain?: number;
    displayCurrency?: Currency;
  };
  readAt: string | null;
  createdAt: string;
};

export function NotificationSlideout({
  isOpen,
  unread,
  onUnreadChange,
  onClose,
  onSettings,
  formatCurrency,
  formatSelectedCurrency,
}: {
  isOpen: boolean;
  unread: boolean;
  onUnreadChange: (unread: boolean) => void;
  onClose: () => void;
  onSettings: () => void;
  formatCurrency: (amountEur: number) => string;
  formatSelectedCurrency: (amount: number, currency?: Currency) => string;
}) {
  const { t, language } = useI18n();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<string | 'all' | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const loadNotifications = useCallback(async () => {
    try {
      const response = await fetch('/api/notifications');
      if (!response.ok) throw new Error();
      const result = (await response.json()) as {
        notifications: NotificationItem[];
        unreadCount: number;
      };
      setItems(result.notifications);
      onUnreadChange(result.unreadCount > 0);
    } catch {
      setItems([]);
    }
  }, [onUnreadChange]);

  useEffect(() => {
    // Fetching on open synchronizes this panel with persisted server notifications.
    // oxlint-disable-next-line react/set-state-in-effect
    if (isOpen) void loadNotifications();
  }, [isOpen, loadNotifications]);

  async function markRead(id: string) {
    const response = await fetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    if (!response.ok) return;
    setItems((current) =>
      current.map((item) =>
        item.id === id ? { ...item, readAt: new Date().toISOString() } : item,
      ),
    );
    onUnreadChange(items.some((item) => item.id !== id && !item.readAt));
  }

  async function markAllRead() {
    const response = await fetch('/api/notifications/read-all', { method: 'PATCH' });
    if (!response.ok) return;
    setItems((current) => current.map((item) => ({ ...item, readAt: new Date().toISOString() })));
    onUnreadChange(false);
  }

  async function deleteItem(id: string) {
    const response = await fetch(`/api/notifications/${id}`, { method: 'DELETE' });
    if (!response.ok) throw new Error('NOTIFICATION_DELETE_FAILED');
    const next = items.filter((item) => item.id !== id);
    setItems(next);
    onUnreadChange(next.some((item) => !item.readAt));
  }

  async function deleteAll() {
    const response = await fetch('/api/notifications', { method: 'DELETE' });
    if (!response.ok) throw new Error('NOTIFICATION_DELETE_FAILED');
    setItems([]);
    onUnreadChange(false);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeletePending(true);
    try {
      if (deleteTarget === 'all') await deleteAll();
      else await deleteItem(deleteTarget);
      toast.success(t(deleteTarget === 'all' ? 'notification.deletedAll' : 'notification.deleted'));
      setDeleteTarget(null);
    } catch {
      toast.error(t('notification.deleteError'));
    } finally {
      setDeletePending(false);
    }
  }

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 z-50 overflow-hidden">
        <button
          type="button"
          aria-label={t('header.closeNavigation')}
          className="absolute inset-0 border-0 bg-black/50 backdrop-blur-sm"
          onClick={onClose}
        />
        <aside
          role="dialog"
          aria-modal="true"
          aria-labelledby="notification-panel-title"
          className="absolute right-0 top-0 flex h-full w-full max-w-sm flex-col bg-background shadow-xl"
        >
          <div className="flex items-center justify-between border-b p-4">
            <h2 id="notification-panel-title" className="text-lg font-semibold">
              {t('header.notifications')}
            </h2>
            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label={t('header.closeNavigation')}
            >
              <X className="size-5" />
            </Button>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {items.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!unread}
                  onClick={() => void markAllRead()}
                >
                  <CheckCircle className="mr-2 size-4" />
                  {t('notification.markAllRead')}
                </Button>
                <Button variant="outline" size="sm" onClick={() => setDeleteTarget('all')}>
                  <Trash2 className="mr-2 size-4" />
                  {t('notification.deleteAll')}
                </Button>
              </div>
            )}
            {items.length ? (
              items.map((item) => (
                <Card key={item.id} className={!item.readAt ? 'border-l-4 border-l-primary' : ''}>
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-sm leading-5">
                        {t('notification.portfolioGainTitle')}
                      </CardTitle>
                      <div className="flex shrink-0 items-center gap-1">
                        <Badge variant="outline" className="text-[10px]">
                          {t('notification.portfolioType')}
                        </Badge>
                        {!item.readAt && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-7"
                            aria-label={t('notification.markRead')}
                            onClick={() => void markRead(item.id)}
                          >
                            <CheckCircle className="size-4" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7 text-muted-foreground hover:text-destructive"
                          aria-label={t('notification.dismiss')}
                          onClick={() => setDeleteTarget(item.id)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </div>
                    <time className="text-xs text-muted-foreground">
                      {new Date(item.createdAt).toLocaleString(
                        language === 'es' ? 'es-ES' : 'en-US',
                        { dateStyle: 'medium', timeStyle: 'short' },
                      )}
                    </time>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <p className="text-sm leading-5">
                      {t('notification.portfolioGainMessage', {
                        threshold: item.data.thresholdPercent.toLocaleString(
                          language === 'es' ? 'es-ES' : 'en-US',
                        ),
                        percent: item.data.gainPercent.toLocaleString(
                          language === 'es' ? 'es-ES' : 'en-US',
                          { maximumFractionDigits: 2 },
                        ),
                        amount:
                          item.data.displayGain != null && item.data.displayCurrency
                            ? formatSelectedCurrency(
                                item.data.displayGain,
                                item.data.displayCurrency,
                              )
                            : formatCurrency(item.data.gainEur),
                      })}
                    </p>
                  </CardContent>
                </Card>
              ))
            ) : (
              <div className="flex flex-col items-center justify-center px-4 py-10 text-center text-muted-foreground">
                <Bell className="mb-2 size-6" />
                <p className="text-sm">{t('header.notificationsEmpty')}</p>
              </div>
            )}
          </div>
          <div className="border-t p-3">
            <Button
              variant="outline"
              className="w-full"
              onClick={() => {
                onClose();
                onSettings();
              }}
            >
              {t('notification.viewSettings')}
            </Button>
          </div>
        </aside>
      </div>
      <ConfirmActionDialog
        open={deleteTarget !== null}
        title={t(deleteTarget === 'all' ? 'notification.deleteAll' : 'notification.dismiss')}
        description={t(
          deleteTarget === 'all' ? 'notification.confirmDeleteAll' : 'notification.confirmDelete',
        )}
        cancelLabel={t('admin.cancel')}
        confirmLabel={t('admin.delete')}
        busy={deletePending}
        onOpenChange={(open) => {
          if (!open && !deletePending) setDeleteTarget(null);
        }}
        onConfirm={() => void confirmDelete()}
      />
    </>
  );
}
