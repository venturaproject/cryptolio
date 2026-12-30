import { QRCodeSVG } from 'qrcode.react';
import { KeyRound, Shield } from 'lucide-react';
import { toast } from 'sonner';
import { useI18n } from '@/i18n/context';
import { Button } from '@/shared/ui/button';
import { Label } from '@/shared/ui/label';

export function AccountSettingsPanel({
  email,
  signOut,
  mfaEnabled,
  mfaSecret,
  setMfaSecret,
  mfaUri,
  mfaCode,
  setMfaCode,
  beginMfaSetup,
  saveMfaSetting,
}: {
  email: string;
  signOut: () => void;
  mfaEnabled: boolean;
  mfaSecret: string;
  setMfaSecret: (secret: string) => void;
  mfaUri: string;
  mfaCode: string;
  setMfaCode: (code: string) => void;
  beginMfaSetup: () => Promise<void>;
  saveMfaSetting: (enabled: boolean) => Promise<void>;
}) {
  const { t } = useI18n();

  return (
    <div className="settings-account">
      <div className="settings-account-status">
        <span>
          <KeyRound size={17} />
        </span>
        <div>
          <b>{t('settings.accountSession')}</b>
          <small>{t('settings.accountSessionDescription')}</small>
        </div>
        <strong>{t('settings.sessionActive')}</strong>
      </div>
      <div className="settings-account-detail">
        <span>{t('settings.profileEmail')}</span>
        <b>{email}</b>
      </div>
      <div className="settings-account-detail">
        <span>{t('settings.sessionStatus')}</span>
        <b>{t('settings.sessionActive')}</b>
      </div>
      <p className="settings-note">{t('settings.rememberDescription')}</p>
      <div className="settings-account-status">
        <span>
          <Shield size={17} />
        </span>
        <div>
          <b>{t('settings.mfaTitle')}</b>
          <small>{t('settings.mfaDescription')}</small>
        </div>
        <strong>{mfaEnabled ? t('settings.mfaOn') : t('settings.mfaOff')}</strong>
      </div>
      <div className="mt-4 flex flex-wrap items-start gap-3">
        {!mfaSecret ? (
          <Button
            className="h-[42px] min-w-[180px]"
            variant={mfaEnabled ? 'destructive' : 'default'}
            onClick={() => {
              if (mfaEnabled) setMfaSecret('disable');
              else void beginMfaSetup().catch(() => toast.error(t('settings.mfaInvalid')));
            }}
          >
            {mfaEnabled ? t('settings.mfaDisable') : t('settings.mfaEnable')}
          </Button>
        ) : (
          <div className="grid gap-3">
            {mfaSecret !== 'disable' && (
              <>
                <p className="text-sm">{t('settings.mfaScanQr')}</p>
                <div className="flex justify-center">
                  <div className="w-fit rounded-lg bg-white p-3">
                    <QRCodeSVG value={mfaUri} size={180} level="M" />
                  </div>
                </div>
                <p className="break-all font-mono text-sm">
                  {t('settings.mfaSecret')}: {mfaSecret}
                </p>
              </>
            )}
            <Label htmlFor="settings-mfa-code">{t('settings.mfaCode')}</Label>
            <input
              id="settings-mfa-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={mfaCode}
              onChange={(event) => setMfaCode(event.target.value.replace(/\D/g, ''))}
            />
            <div className="settings-mfa-actions">
              <Button
                disabled={mfaCode.length !== 6}
                variant={mfaSecret === 'disable' ? 'destructive' : 'default'}
                onClick={() => void saveMfaSetting(mfaSecret !== 'disable')}
              >
                {mfaSecret === 'disable' ? t('settings.mfaDisable') : t('settings.mfaEnable')}
              </Button>
              <Button variant="outline" onClick={() => setMfaSecret('')}>
                {t('settings.mfaCancel')}
              </Button>
            </div>
          </div>
        )}
        <button
          className="mt-0 inline-flex h-[42px] min-w-[180px] items-center justify-center rounded-md border border-[#e5c7c4] bg-white px-4 font-semibold text-[#a94c45]"
          onClick={signOut}
        >
          {t('settings.signOut')}
        </button>
      </div>
      <small className="settings-help">{t('settings.signOutDescription')}</small>
    </div>
  );
}
