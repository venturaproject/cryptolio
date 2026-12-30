import {
  Bell,
  Check,
  CircleDollarSign,
  LogOut,
  Monitor,
  Moon,
  Search,
  Settings,
  Sun,
} from 'lucide-react';
import { useI18n } from '@/i18n/context';
import type { UserIdentity } from '@/domain/user';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar';
import { Button } from '@/shared/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu';
import { LanguageSwitcher } from '@/shared/layout/language-switcher';
import { SidebarTrigger, useSidebar } from '@/shared/ui/sidebar';

type SettingsSection = 'profile' | 'account' | 'application';

function HeaderSidebarToggle({ label }: { label: string }) {
  const { state, isMobile } = useSidebar();
  if (!isMobile && state === 'collapsed') return null;
  return <SidebarTrigger aria-label={label} className="mr-3 shrink-0" />;
}

export function AppHeader({
  activeNav,
  user,
  darkMode,
  selectedTheme,
  notificationUnread,
  onThemeChange,
  onCommandOpen,
  onNotificationsOpen,
  onNavigate,
  onSignOut,
}: {
  activeNav: string;
  user: UserIdentity | null;
  darkMode: boolean;
  selectedTheme: string;
  notificationUnread: boolean;
  onThemeChange: (theme: 'light' | 'dark' | 'system') => void;
  onCommandOpen: () => void;
  onNotificationsOpen: () => void;
  onNavigate: (id: string, setting?: SettingsSection) => void;
  onSignOut: () => void;
}) {
  const { t } = useI18n();
  const activeLabel =
    activeNav === 'settings'
      ? t('settings.title')
      : activeNav === 'users'
        ? t('nav.users')
        : activeNav === 'roles'
          ? t('nav.roles')
          : activeNav === 'permissions'
            ? t('nav.permissions')
            : activeNav === 'operations'
              ? t('nav.operations')
              : activeNav === 'assets'
                ? t('nav.assets')
                : activeNav === 'assistant'
                  ? t('nav.assistant')
                  : t('nav.summary');

  return (
    <header className="admin-header">
      <HeaderSidebarToggle label={t('header.openNavigation')} />
      <div className="breadcrumbs">
        <span>{t('header.workspace')}</span>
        <b>/</b>
        <strong>{activeLabel}</strong>
      </div>
      <div className="header-actions min-w-0">
        <Button
          type="button"
          variant="outline"
          className="relative h-8 w-[min(36vw,220px)] min-w-[110px] shrink justify-start whitespace-nowrap rounded-md bg-muted/25 text-sm font-normal text-muted-foreground shadow-none hover:bg-muted/50 sm:pr-12 md:w-40 lg:w-56 xl:w-64"
          onClick={onCommandOpen}
          aria-label={t('header.searchLabel')}
        >
          <Search
            aria-hidden="true"
            className="absolute left-1.5 top-1/2 size-4 -translate-y-1/2"
          />
          <span className="ml-3 min-w-0 truncate whitespace-nowrap">{t('header.search')}</span>
          <kbd className="pointer-events-none absolute right-[0.3rem] top-[0.3rem] hidden h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium opacity-100 sm:flex">
            <span className="text-xs">⌘</span>K
          </kbd>
        </Button>
        <button
          className="header-icon shrink-0"
          aria-label={t('header.notifications')}
          onClick={onNotificationsOpen}
        >
          <Bell size={17} />
          {notificationUnread && <i />}
        </button>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-8 shrink-0 rounded-full"
              aria-label={t('header.toggleTheme')}
            >
              {darkMode ? <Moon /> : <Sun />}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-36">
            {(['light', 'dark', 'system'] as const).map((theme) => (
              <DropdownMenuItem key={theme} onSelect={() => onThemeChange(theme)}>
                {theme === 'light' ? <Sun /> : theme === 'dark' ? <Moon /> : <Monitor />}
                <span className="flex-1">
                  {t(
                    theme === 'light'
                      ? 'settings.themeLight'
                      : theme === 'dark'
                        ? 'settings.themeDark'
                        : 'settings.themeSystem',
                  )}
                </span>
                {selectedTheme === theme && <Check className="size-4 text-primary" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <LanguageSwitcher />
        <span className="header-divider" />
        <details className="profile-menu">
          <summary aria-label={t('header.profileMenu')}>
            <Avatar className="size-8">
              <AvatarImage src={user?.avatar ?? undefined} alt={user?.name} />
              <AvatarFallback>{(user?.name ?? 'A').slice(0, 1).toUpperCase()}</AvatarFallback>
            </Avatar>
          </summary>
          <div className="profile-popover">
            <b>{user?.name}</b>
            <small>{user?.email}</small>
            <button onClick={() => onNavigate('settings', 'profile')}>
              <CircleDollarSign size={14} />
              {t('header.profile')}
            </button>
            <button onClick={() => onNavigate('settings', 'account')}>
              <Settings size={14} />
              {t('header.account')}
            </button>
            <button onClick={onSignOut}>
              <LogOut size={14} />
              {t('header.signOut')}
            </button>
          </div>
        </details>
      </div>
    </header>
  );
}
