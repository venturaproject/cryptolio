import { Camera, Shield } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar';
import { useI18n } from '@/i18n/context';
import type { SettingsUser } from '../model/types';

export function ProfileSettingsPanel({
  user,
  avatar,
  uploadAvatar,
}: {
  user: SettingsUser | null;
  avatar: string | null;
  uploadAvatar: (file?: File) => Promise<void>;
}) {
  const { t } = useI18n();

  return (
    <div className="settings-profile">
      <div className="relative h-20 w-20">
        <Avatar className="h-20 w-20">
          <AvatarImage src={avatar ?? undefined} alt={user?.name ?? 'User'} />
          <AvatarFallback className="border border-border bg-muted text-lg text-muted-foreground">
            {(user?.name ?? 'A').slice(0, 1).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <label
          className="absolute -bottom-1 -right-1 grid h-7 w-7 cursor-pointer place-items-center rounded-full bg-primary text-primary-foreground shadow hover:opacity-90"
          title={t('settings.changeAvatar')}
        >
          <Camera size={14} />
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(event) => void uploadAvatar(event.target.files?.[0])}
          />
        </label>
      </div>
      <div className="settings-profile-fields">
        <label>
          {t('settings.profileName')}
          <input readOnly value={user?.name ?? ''} />
        </label>
        <label>
          {t('settings.profileEmail')}
          <input readOnly value={user?.email ?? ''} />
        </label>
        <label>
          {t('settings.profileRole')}
          <input
            readOnly
            value={
              user?.roles
                .map((role) => (role === 'admin' ? t('settings.roleAdmin') : role))
                .join(', ') ?? ''
            }
          />
        </label>
      </div>
      <p className="settings-note">
        <Shield size={15} />
        {t('settings.profileManaged')}
      </p>
    </div>
  );
}
