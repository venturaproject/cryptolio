import { useEffect } from 'react';
import { useLocation, type NavigateFunction } from 'react-router-dom';
import type { OperationRecord } from '@/features/operations/model/types';
import { routeFromPath } from '@/app/model/navigation';
import type { AppNavItem, SettingsSection } from '@/app/model/navigation';

export { isOperationEditorPath } from '@/app/model/navigation';

export function useAppNavigation({
  navigate,
  operations,
  creatingOperation,
  initializeNewOperation,
  resetEditingOperation,
  setCreatingOperation,
  setEditingOperation,
}: {
  navigate: NavigateFunction;
  operations: OperationRecord[];
  creatingOperation: boolean;
  initializeNewOperation: () => void;
  resetEditingOperation: (operation: OperationRecord) => void;
  setCreatingOperation: (creating: boolean) => void;
  setEditingOperation: (operation: OperationRecord | null) => void;
}) {
  const location = useLocation();
  const route = routeFromPath(location.pathname);
  const activeNav = route.nav;
  const settingsSection = ('section' in route ? route.section : undefined) ?? 'profile';

  useEffect(() => {
    const currentRoute = routeFromPath(location.pathname);
    if ('create' in currentRoute && currentRoute.create) {
      if (!creatingOperation) initializeNewOperation();
      return;
    }
    if ('operationId' in currentRoute) {
      const operation = operations.find((item) => item.id === currentRoute.operationId);
      if (operation) {
        resetEditingOperation(operation);
      } else if (operations.length) {
        navigate('/operations', { replace: true });
      }
      return;
    }
    setCreatingOperation(false);
    setEditingOperation(null);
  }, [
    location.pathname,
    navigate,
    operations,
    creatingOperation,
    initializeNewOperation,
    resetEditingOperation,
    setCreatingOperation,
    setEditingOperation,
  ]);
  useEffect(() => {
    if (['overview', 'operations', 'assets'].includes(activeNav)) {
      document.getElementById(activeNav)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [activeNav]);

  const navTo = (id: string, setting?: SettingsSection) => {
    const section = setting ?? 'profile';
    const paths: Record<AppNavItem, string> = {
      overview: '/',
      operations: '/operations',
      assets: '/assets',
      assistant: '/assistant',
      settings: `/settings/${section}`,
      users: '/admin/users',
      roles: '/admin/roles',
      permissions: '/admin/permissions',
    };
    navigate(paths[id as AppNavItem] ?? '/');
  };

  return { activeNav, settingsSection, navTo };
}
