import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useI18n } from '@/i18n/context';
import type { SettingsUser } from '../model/types';

export type PortfolioAlertSettings = {
  enabled: boolean;
  emailEnabled: boolean;
  emailConfigured: boolean;
  thresholdPercent: number;
};

const defaultPortfolioAlert: PortfolioAlertSettings = {
  enabled: true,
  emailEnabled: false,
  emailConfigured: false,
  thresholdPercent: 5,
};

export function useSettingsNotifications(user: SettingsUser | null) {
  const { t } = useI18n();
  const [portfolioAlert, setPortfolioAlert] =
    useState<PortfolioAlertSettings>(defaultPortfolioAlert);

  useEffect(() => {
    if (!user) return;
    fetch('/api/notifications/portfolio-alert')
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((settings: PortfolioAlertSettings) => setPortfolioAlert(settings))
      .catch(() => undefined);
  }, [user]);

  async function savePortfolioAlert(next: PortfolioAlertSettings) {
    setPortfolioAlert(next);
    try {
      const { emailConfigured: _emailConfigured, ...payload } = next;
      const response = await fetch('/api/notifications/portfolio-alert', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error();
      toast.success(t('settings.portfolioAlertSaved'));
    } catch {
      toast.error(t('settings.portfolioAlertError'));
    }
  }

  return { portfolioAlert, setPortfolioAlert, savePortfolioAlert };
}
