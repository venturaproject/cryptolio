import { Check, Shield } from 'lucide-react';
import { useI18n } from '@/i18n/context';
import type { SettingsUser } from '../model/types';

export function PermissionsSettingsPanel({ user }: { user: SettingsUser | null }) {
  const { t } = useI18n();
  return (
    <div className="settings-permissions">
      <div className="settings-role-banner">
        <Shield size={18} />
        <span>
          <small>{t('settings.permissionsRole')}</small>
          <b>
            {user?.roles.includes('admin')
              ? t('settings.permissionsAdmin')
              : user?.roles.join(', ')}
          </b>
        </span>
      </div>
      <p>{t('settings.permissionsDescription')}</p>
      {[
        t('settings.permissionRead'),
        t('settings.permissionWrite'),
        t('settings.permissionDelete'),
        t('settings.permissionSettings'),
      ].map((permission) => (
        <div className="settings-permission-row" key={permission}>
          <Check size={15} />
          {permission}
        </div>
      ))}
    </div>
  );
}
