import { Coins, LayoutDashboard, ArrowLeftRight, Settings, Users, Sparkles } from 'lucide-react';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from '../ui/sidebar';
import { SidebarUserMenu } from './sidebar-user-menu';
import { useI18n } from '../../i18n/context';
import { useSidebar } from '../ui/sidebar';
import type { UserIdentity } from '@/domain/user';

type NavItem = { key: string; label: string; icon: typeof Coins; count?: number };

export function AppSidebar({
  user,
  activeNav,
  operationCount,
  onNavigate,
  onNotifications,
}: {
  user: Pick<UserIdentity, 'name' | 'email' | 'roles' | 'avatar'> | null;
  activeNav: string;
  operationCount: number;
  onNavigate: (id: string, setting?: 'profile' | 'account' | 'application') => void;
  onNotifications: () => void;
}) {
  const { t } = useI18n();
  const { state: sidebarState, toggleSidebar } = useSidebar();
  const generalItems: NavItem[] = [
    { key: 'overview', label: t('nav.summary'), icon: LayoutDashboard },
    { key: 'operations', label: t('nav.operations'), icon: ArrowLeftRight, count: operationCount },
    { key: 'assets', label: t('nav.assets'), icon: Coins },
    { key: 'assistant', label: t('nav.assistant'), icon: Sparkles },
  ];
  const isAdmin = user?.roles.includes('admin') ?? false;

  function group(title: string, items: NavItem[]) {
    return (
      <SidebarGroup>
        <SidebarGroupLabel className="text-xs font-semibold uppercase tracking-wider text-sidebar-foreground/60">
          {title}
        </SidebarGroupLabel>
        <SidebarMenu>
          {items.map(({ key, label, icon: Icon, count }) => (
            <SidebarMenuItem key={key}>
              <SidebarMenuButton
                isActive={activeNav === key}
                tooltip={label}
                onClick={() => onNavigate(key)}
                className={
                  activeNav === key
                    ? 'bg-muted text-foreground font-semibold hover:bg-muted active:bg-muted'
                    : ''
                }
              >
                <Icon />
                <span>{label}</span>
                {count !== undefined && (
                  <span className="ml-auto text-xs text-muted-foreground">{count}</span>
                )}
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroup>
    );
  }

  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              className="cursor-pointer hover:bg-transparent"
              onClick={() => {
                if (sidebarState === 'collapsed') toggleSidebar();
              }}
              aria-label={t('brand.name')}
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
                <Coins size={19} />
              </span>
              <span className="grid min-w-0 flex-1 text-left leading-tight">
                <span className="truncate text-base font-bold tracking-tight">
                  {t('brand.name')}
                  <span className="text-emerald-600">.</span>
                </span>
                <span className="truncate text-[10px] font-semibold uppercase tracking-[.12em] text-muted-foreground">
                  {t('brand.tagline')}
                </span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        {group(t('nav.general'), generalItems)}
        {isAdmin &&
          group(t('nav.administration'), [{ key: 'users', label: t('nav.users'), icon: Users }])}
        {group(t('nav.preferences'), [
          { key: 'settings', label: t('nav.settings'), icon: Settings },
        ])}
      </SidebarContent>
      <SidebarFooter>
        <SidebarUserMenu
          user={user}
          onProfile={() => onNavigate('settings', 'profile')}
          onAccount={() => onNavigate('settings', 'account')}
          onNotifications={onNotifications}
        />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
