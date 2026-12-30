import { useEffect, useState } from 'react';
import type { OperationFilterValues } from '@/features/operations/model/types';

export function useAppShellState(authenticated: boolean) {
  const [operationSearch, setOperationSearch] = useState('');
  const [operationFilters, setOperationFilters] = useState<OperationFilterValues>({
    types: [],
    symbols: [],
    dateFrom: '',
    dateTo: '',
  });
  const [commandOpen, setCommandOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationUnread, setNotificationUnread] = useState(false);
  const [importPurchasesOpen, setImportPurchasesOpen] = useState(false);
  const [pendingSignOut, setPendingSignOut] = useState(false);
  const [error, setError] = useState('');
  const [activityMonths, setActivityMonths] = useState<6 | 12 | 24 | 'all'>('all');

  useEffect(() => {
    if (!authenticated) return;
    const refreshUnread = () => {
      void fetch('/api/notifications')
        .then((response) =>
          response.ok ? (response.json() as Promise<{ unreadCount: number }>) : Promise.reject(),
        )
        .then((result) => setNotificationUnread(result.unreadCount > 0))
        .catch(() => undefined);
    };
    refreshUnread();
    const interval = window.setInterval(refreshUnread, 60_000);
    return () => window.clearInterval(interval);
  }, [authenticated]);

  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen((isOpen) => !isOpen);
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, []);

  return {
    operationSearch,
    setOperationSearch,
    operationFilters,
    setOperationFilters,
    commandOpen,
    setCommandOpen,
    notificationsOpen,
    setNotificationsOpen,
    notificationUnread,
    setNotificationUnread,
    importPurchasesOpen,
    setImportPurchasesOpen,
    pendingSignOut,
    setPendingSignOut,
    error,
    setError,
    activityMonths,
    setActivityMonths,
  };
}
