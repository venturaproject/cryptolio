export type SettingsSection = 'profile' | 'account' | 'application';
export type AppNavItem =
  | 'overview'
  | 'operations'
  | 'assets'
  | 'assistant'
  | 'settings'
  | 'users'
  | 'roles'
  | 'permissions';

export type AppRoute = {
  nav: AppNavItem;
  create?: boolean;
  operationId?: string;
  section?: SettingsSection;
};

export function routeFromPath(pathname: string): AppRoute {
  if (pathname === '/operations/new') return { nav: 'operations', create: true };
  const editMatch = pathname.match(/^\/operations\/([^/]+)\/edit$/);
  if (editMatch) return { nav: 'operations', operationId: decodeURIComponent(editMatch[1]) };
  if (pathname === '/operations') return { nav: 'operations' };
  if (pathname === '/assets') return { nav: 'assets' };
  if (pathname === '/assistant') return { nav: 'assistant' };
  if (pathname === '/settings/account') return { nav: 'settings', section: 'account' };
  if (pathname === '/settings/application') return { nav: 'settings', section: 'application' };
  if (pathname.startsWith('/settings')) return { nav: 'settings', section: 'profile' };
  if (pathname === '/admin/roles') return { nav: 'roles' };
  if (pathname === '/admin/permissions') return { nav: 'permissions' };
  if (pathname.startsWith('/admin')) return { nav: 'users' };
  return { nav: 'overview' };
}

export function isOperationEditorPath(pathname: string) {
  return pathname === '/operations/new' || /^\/operations\/[^/]+\/edit$/.test(pathname);
}
