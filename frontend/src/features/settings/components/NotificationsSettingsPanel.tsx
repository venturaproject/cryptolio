import { useI18n } from '@/i18n/context';
import type { PortfolioAlertSettings } from '../hooks/use-settings-notifications';

export function NotificationsSettingsPanel({
  settings,
  onChange,
  onSave,
}: {
  settings: PortfolioAlertSettings;
  onChange: (settings: PortfolioAlertSettings) => void;
  onSave: (settings: PortfolioAlertSettings) => Promise<void>;
}) {
  const { t } = useI18n();

  return (
    <div className="settings-preferences">
      <div className="settings-preference-row">
        <span>
          <b>{t('settings.portfolioUpdates')}</b>
          <small>{t('settings.portfolioAlertDescription')}</small>
        </span>
        <button
          type="button"
          className={`settings-switch${settings.enabled ? ' checked' : ''}`}
          role="switch"
          aria-checked={settings.enabled}
          onClick={() => void onSave({ ...settings, enabled: !settings.enabled })}
        >
          <i />
        </button>
      </div>
      <div className="settings-preference-row">
        <span>
          <b>{t('settings.emailNotifications')}</b>
          <small>
            {settings.emailConfigured
              ? t('settings.portfolioEmailDescription')
              : t('settings.portfolioEmailUnavailable')}
          </small>
        </span>
        <button
          type="button"
          className={`settings-switch${settings.emailEnabled ? ' checked' : ''}`}
          role="switch"
          aria-checked={settings.emailEnabled}
          disabled={!settings.emailConfigured || !settings.enabled}
          onClick={() => void onSave({ ...settings, emailEnabled: !settings.emailEnabled })}
        >
          <i />
        </button>
      </div>
      <label className="settings-select-row">
        <span>
          <b>{t('settings.portfolioThreshold')}</b>
          <small>{t('settings.portfolioThresholdDescription')}</small>
        </span>
        <input
          type="number"
          min="0.1"
          max="1000"
          step="0.1"
          value={settings.thresholdPercent}
          disabled={!settings.enabled}
          onChange={(event) =>
            onChange({ ...settings, thresholdPercent: Number(event.target.value) })
          }
          onBlur={() => {
            if (settings.thresholdPercent >= 0.1 && settings.thresholdPercent <= 1000)
              void onSave(settings);
          }}
          className="h-9 w-24 rounded-md border border-input bg-background px-2 text-sm"
          aria-label={t('settings.portfolioThreshold')}
        />
      </label>
      <p className="settings-note">{t('settings.portfolioAlertStorage')}</p>
    </div>
  );
}
