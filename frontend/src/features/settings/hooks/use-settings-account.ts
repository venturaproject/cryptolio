import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useI18n } from '@/i18n/context';
import type { SettingsUser } from '../model/types';

export function useSettingsAccount({
  user,
  onAvatarChange,
}: {
  user: SettingsUser | null;
  onAvatarChange: (avatar: string | null) => void;
}) {
  const { t } = useI18n();
  const [mfaEnabled, setMfaEnabled] = useState(true);
  const [mfaSecret, setMfaSecret] = useState('');
  const [mfaUri, setMfaUri] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [avatar, setAvatar] = useState(
    () => user?.avatar ?? (user ? localStorage.getItem(`crypto-avatar:${user.id}`) : null),
  );

  useEffect(() => {
    if (!user) return;
    fetch('/api/v1/auth/mfa/status')
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((data: { enabled: boolean }) => setMfaEnabled(data.enabled))
      .catch(() => undefined);
  }, [user]);

  async function beginMfaSetup() {
    const response = await fetch('/api/v1/auth/mfa/session-setup', { method: 'POST' });
    if (!response.ok) throw new Error();
    const data = (await response.json()) as { secret: string; otpauthUri: string };
    setMfaSecret(data.secret);
    setMfaUri(data.otpauthUri);
    setMfaCode('');
  }

  async function saveMfaSetting(enabled: boolean) {
    const response = await fetch('/api/v1/auth/mfa/setting', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled, code: mfaCode }),
    });
    if (!response.ok) {
      toast.error(t('settings.mfaInvalid'));
      return;
    }
    setMfaEnabled(enabled);
    setMfaSecret('');
    setMfaCode('');
    toast.success(t('settings.mfaSaved'));
  }

  async function uploadAvatar(file?: File) {
    if (!file || !user) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error(t('settings.avatarUploadError'));
      return;
    }
    try {
      const image = await createImageBitmap(file);
      const scale = Math.min(1, 512 / image.width, 512 / image.height);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
      image.close();
      const resized = canvas.toDataURL('image/jpeg', 0.78);
      if (resized.length > 350_000) throw new Error('Avatar is too large');
      const response = await fetch('/api/v1/auth/me/avatar', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ avatar: resized }),
      });
      if (!response.ok) throw new Error('Avatar could not be saved');
      const payload = (await response.json()) as { avatar: string | null };
      setAvatar(payload.avatar);
      localStorage.removeItem(`crypto-avatar:${user.id}`);
      onAvatarChange(payload.avatar);
      toast.success(t('settings.avatarUpdated'));
    } catch {
      toast.error(t('settings.avatarUploadError'));
    }
  }

  return {
    mfaEnabled,
    mfaSecret,
    setMfaSecret,
    mfaUri,
    mfaCode,
    setMfaCode,
    avatar,
    beginMfaSetup,
    saveMfaSetting,
    uploadAvatar,
  };
}
