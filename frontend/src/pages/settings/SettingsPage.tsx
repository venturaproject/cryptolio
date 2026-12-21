import { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  Bell,
  Camera,
  Check,
  CircleUserRound,
  KeyRound,
  Languages,
  Monitor,
  Palette,
  Plus,
  Shield,
  SlidersHorizontal,
} from 'lucide-react';
import type { Language } from '@/i18n/translations';
import { useI18n } from '@/i18n/context';
import { Separator } from '@/components/ui/separator';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { QRCodeSVG } from 'qrcode.react';
import { Currency } from '@/domain/currency';
import { AssetSelector, type CryptoAssetOption } from '@/components/operations/asset-selector';

type SettingsSection =
  | 'profile'
  | 'appearance'
  | 'notifications'
  | 'display'
  | 'account'
  | 'application'
  | 'permissions';
type UserInfo = {
  id: string;
  name: string;
  email: string;
  roles: string[];
  avatar?: string | null;
};
type SettingsPageProps = {
  user: UserInfo | null;
  theme: string;
  setTheme: (value: 'light' | 'dark' | 'system') => void;
  setLanguage: (language: Language) => void;
  signOut: () => void;
  accentColor: string;
  setAccentColor: (color: string) => void;
  currency: Currency;
  setCurrency: (currency: Currency) => void;
  eurUsdRate: number | null;
  eurUsdRateDate: string | null;
  coinCatalog: CryptoAssetOption[];
  initialSection?: SettingsSection;
};

const sections: { id: SettingsSection; icon: typeof CircleUserRound; key: string }[] = [
  { id: 'profile', icon: CircleUserRound, key: 'settings.profile' },
  { id: 'appearance', icon: Palette, key: 'settings.appearance' },
  { id: 'notifications', icon: Bell, key: 'settings.notifications' },
  { id: 'display', icon: Monitor, key: 'settings.display' },
  { id: 'account', icon: KeyRound, key: 'settings.account' },
  { id: 'application', icon: SlidersHorizontal, key: 'settings.application' },
  { id: 'permissions', icon: Shield, key: 'settings.permissions' },
];

export default function SettingsPage({
  user,
  theme,
  setTheme,
  setLanguage,
  signOut,
  initialSection = 'profile',
  accentColor,
  setAccentColor,
  currency,
  setCurrency,
  eurUsdRate,
  eurUsdRateDate,
  coinCatalog,
}: SettingsPageProps) {
  const { t, language } = useI18n();
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const [dateFormat, setDateFormat] = useState(localStorage.getItem('crypto-date-format') ?? 'dmy');
  const [font, setFont] = useState(localStorage.getItem('crypto-font') ?? 'inter');
  const [savingAppearance, setSavingAppearance] = useState(false);
  const [mfaEnabled, setMfaEnabled] = useState(true);
  const [mfaSecret, setMfaSecret] = useState('');
  const [mfaUri, setMfaUri] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [newsRefreshHours, setNewsRefreshHours] = useState('8');
  const [portfolioAlert, setPortfolioAlert] = useState({
    enabled: true,
    emailEnabled: false,
    emailConfigured: false,
    thresholdPercent: 5,
  });
  const [avatar, setAvatar] = useState(
    () => user?.avatar ?? (user ? localStorage.getItem(`crypto-avatar:${user.id}`) : null),
  );
  const [tracked, setTracked] = useState(() => {
    try {
      return JSON.parse(
        localStorage.getItem('crypto-tracked-assets') ?? '["BTC","ETH","DOGE","SOL"]',
      ) as string[];
    } catch {
      return ['BTC', 'ETH', 'DOGE', 'SOL'];
    }
  });
  const [assetToAdd, setAssetToAdd] = useState('');
  const title = sections.find((item) => item.id === section)!;
  const isAdmin = user?.roles.includes('admin') ?? false;

  useEffect(() => {
    if (!user) return;
    fetch('/api/v1/auth/mfa/status')
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((data: { enabled: boolean }) => setMfaEnabled(data.enabled))
      .catch(() => undefined);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    fetch('/api/notifications/portfolio-alert')
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then(
        (settings: {
          enabled: boolean;
          emailEnabled: boolean;
          emailConfigured: boolean;
          thresholdPercent: number;
        }) => setPortfolioAlert(settings),
      )
      .catch(() => undefined);
  }, [user]);

  async function savePortfolioAlert(next: typeof portfolioAlert) {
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

  useEffect(() => {
    if (!isAdmin) return;
    fetch('/api/v1/admin/settings/news')
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((settings: { refreshHours: number }) =>
        setNewsRefreshHours(String(settings.refreshHours)),
      )
      .catch(() => undefined);
  }, [isAdmin]);

  async function updateNewsFrequency(value: string) {
    try {
      const response = await fetch('/api/v1/admin/settings/news', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshHours: Number(value) }),
      });
      if (!response.ok) throw new Error();
      setNewsRefreshHours(value);
      toast.success(t('settings.newsFrequencySaved'));
    } catch {
      toast.error(t('settings.newsFrequencyError'));
    }
  }

  function updateAssets(symbol: string, enabled: boolean) {
    const updated = enabled
      ? [...new Set([...tracked, symbol])]
      : tracked.filter((item) => item !== symbol);
    setTracked(updated);
    localStorage.setItem('crypto-tracked-assets', JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('crypto-assets-updated', { detail: updated }));
    toast.success(t(enabled ? 'settings.assetTracked' : 'settings.assetUntracked', { symbol }));
  }
  function addTrackedAsset() {
    if (!assetToAdd || tracked.includes(assetToAdd)) return;
    updateAssets(assetToAdd, true);
    setAssetToAdd('');
  }
  function changeTheme(value: string) {
    setTheme(value as 'light' | 'dark' | 'system');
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
      window.dispatchEvent(new CustomEvent('crypto-avatar-updated', { detail: payload.avatar }));
      toast.success(t('settings.avatarUpdated'));
    } catch {
      toast.error(t('settings.avatarUploadError'));
    }
  }

  return (
    <section className="settings-page mx-auto w-full max-w-[1400px] py-6" id="settings">
      <header className="settings-page-heading space-y-0.5">
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">{t('settings.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('settings.description')}</p>
      </header>
      <Separator className="my-4 lg:my-6" />
      <div className="settings-layout flex flex-1 flex-col gap-2 lg:flex-row lg:gap-12">
        <aside className="top-0 lg:sticky lg:w-1/5">
          <div className="p-1 md:hidden">
            <Select value={section} onValueChange={(value) => setSection(value as SettingsSection)}>
              <SelectTrigger className="h-12">
                <SelectValue placeholder={t('settings.selectSection')} />
              </SelectTrigger>
              <SelectContent>
                {sections.map(({ id, icon: Icon, key }) => (
                  <SelectItem key={id} value={id}>
                    <span className="flex items-center gap-3">
                      <Icon size={16} />
                      {t(key as never)}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <nav
            className="hidden w-full min-w-40 flex-col gap-1 px-1 py-2 md:flex"
            aria-label={t('settings.tabsLabel')}
          >
            {sections.map(({ id, icon: Icon, key }) => (
              <button
                key={id}
                className={`inline-flex h-9 cursor-pointer items-center justify-start rounded-md px-3 text-sm font-medium transition-colors ${section === id ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'}`}
                onClick={() => setSection(id)}
              >
                <Icon size={18} className="mr-2" />
                {t(key as never)}
              </button>
            ))}
          </nav>
        </aside>
        <article className="settings-content min-w-0 flex-1 p-1">
          <div className="settings-content-heading">
            <div>
              <h2>{t(title.key as never)}</h2>
              <p>{t(`${title.key}Description` as never)}</p>
            </div>
            {section !== 'profile' && <Check size={17} className="settings-check" />}
          </div>
          {section === 'profile' && (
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
                    onChange={(event) => uploadAvatar(event.target.files?.[0])}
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
          )}
          {section === 'appearance' && (
            <form
              className="max-w-xl space-y-8"
              onSubmit={(event) => {
                event.preventDefault();
                setSavingAppearance(true);
                localStorage.setItem('crypto-font', font);
                document.documentElement.style.fontFamily =
                  font === 'system' ? 'system-ui, sans-serif' : `${font}, sans-serif`;
                setSavingAppearance(false);
                toast.success(t('settings.preferencesUpdated'));
              }}
            >
              <div className="space-y-2">
                <Label htmlFor="settings-font">{t('settings.font')}</Label>
                <Select value={font} onValueChange={setFont}>
                  <SelectTrigger id="settings-font" className="w-[200px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="inter">Inter</SelectItem>
                    <SelectItem value="manrope">Manrope</SelectItem>
                    <SelectItem value="system">{t('settings.themeSystem')}</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-sm text-muted-foreground">{t('settings.fontDescription')}</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="settings-accent-color">{t('settings.accentColor')}</Label>
                <div className="flex items-center gap-3">
                  <input
                    id="settings-accent-color"
                    type="color"
                    value={accentColor}
                    onChange={(event) => setAccentColor(event.target.value)}
                    className="h-10 w-14 cursor-pointer rounded-md border border-input bg-background p-1"
                  />
                  <span className="font-mono text-sm text-muted-foreground">
                    {accentColor.toUpperCase()}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">
                  {t('settings.accentColorDescription')}
                </p>
              </div>
              <div className="space-y-2">
                <Label>{t('settings.theme')}</Label>
                <p className="text-sm text-muted-foreground">{t('settings.themeDescription')}</p>
                <RadioGroup
                  value={theme}
                  onValueChange={changeTheme}
                  className="grid max-w-lg grid-cols-3 gap-4 pt-2"
                >
                  {(['light', 'dark', 'system'] as const).map((value) => (
                    <Label
                      key={value}
                      className="cursor-pointer [&:has([data-state=checked])>div]:border-primary"
                    >
                      <RadioGroupItem value={value} className="sr-only" />
                      <div className="rounded-md border-2 border-muted p-1 hover:border-accent">
                        <div
                          className={`space-y-2 rounded-sm p-2 ${value === 'dark' ? 'bg-slate-950' : 'bg-[#ecedef]'}`}
                        >
                          <div
                            className={`space-y-2 rounded-md p-2 shadow-sm ${value === 'dark' ? 'bg-slate-800' : value === 'system' ? 'bg-gradient-to-r from-white to-slate-800' : 'bg-white'}`}
                          >
                            <div
                              className={`h-2 w-20 rounded-lg ${value === 'dark' ? 'bg-slate-400' : 'bg-[#ecedef]'}`}
                            />
                            <div
                              className={`h-2 w-24 rounded-lg ${value === 'dark' ? 'bg-slate-400' : 'bg-[#ecedef]'}`}
                            />
                          </div>
                          <div
                            className={`flex items-center gap-2 rounded-md p-2 shadow-sm ${value === 'dark' ? 'bg-slate-800' : value === 'system' ? 'bg-gradient-to-r from-white to-slate-800' : 'bg-white'}`}
                          >
                            <div className="h-4 w-4 rounded-full bg-slate-400" />
                            <div className="h-2 w-24 rounded-lg bg-slate-400" />
                          </div>
                        </div>
                      </div>
                      <span className="block w-full p-2 text-center text-sm font-normal">
                        {t(
                          value === 'light'
                            ? 'settings.themeLight'
                            : value === 'dark'
                              ? 'settings.themeDark'
                              : 'settings.themeSystem',
                        )}
                      </span>
                    </Label>
                  ))}
                </RadioGroup>
              </div>
              <Button type="submit" disabled={savingAppearance}>
                {t('settings.savePreferences')}
              </Button>
            </form>
          )}
          {section === 'notifications' && (
            <div className="settings-preferences">
              <div className="settings-preference-row">
                <span>
                  <b>{t('settings.portfolioUpdates')}</b>
                  <small>{t('settings.portfolioAlertDescription')}</small>
                </span>
                <button
                  type="button"
                  className={`settings-switch${portfolioAlert.enabled ? ' checked' : ''}`}
                  role="switch"
                  aria-checked={portfolioAlert.enabled}
                  onClick={() =>
                    void savePortfolioAlert({
                      ...portfolioAlert,
                      enabled: !portfolioAlert.enabled,
                    })
                  }
                >
                  <i />
                </button>
              </div>
              <div className="settings-preference-row">
                <span>
                  <b>{t('settings.emailNotifications')}</b>
                  <small>
                    {portfolioAlert.emailConfigured
                      ? t('settings.portfolioEmailDescription')
                      : t('settings.portfolioEmailUnavailable')}
                  </small>
                </span>
                <button
                  type="button"
                  className={`settings-switch${portfolioAlert.emailEnabled ? ' checked' : ''}`}
                  role="switch"
                  aria-checked={portfolioAlert.emailEnabled}
                  disabled={!portfolioAlert.emailConfigured || !portfolioAlert.enabled}
                  onClick={() =>
                    void savePortfolioAlert({
                      ...portfolioAlert,
                      emailEnabled: !portfolioAlert.emailEnabled,
                    })
                  }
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
                  value={portfolioAlert.thresholdPercent}
                  disabled={!portfolioAlert.enabled}
                  onChange={(event) =>
                    setPortfolioAlert({
                      ...portfolioAlert,
                      thresholdPercent: Number(event.target.value),
                    })
                  }
                  onBlur={() => {
                    if (
                      portfolioAlert.thresholdPercent >= 0.1 &&
                      portfolioAlert.thresholdPercent <= 1000
                    )
                      void savePortfolioAlert(portfolioAlert);
                  }}
                  className="h-9 w-24 rounded-md border border-input bg-background px-2 text-sm"
                  aria-label={t('settings.portfolioThreshold')}
                />
              </label>
              <p className="settings-note">{t('settings.portfolioAlertStorage')}</p>
            </div>
          )}
          {section === 'display' && (
            <div className="settings-form-list">
              <label className="settings-select-row">
                <span>
                  <b>{t('settings.displayLanguage')}</b>
                  <small>{t('settings.languageDescription')}</small>
                </span>
                <Select value={language} onValueChange={(value) => setLanguage(value as Language)}>
                  <SelectTrigger className="w-full" aria-label={t('settings.displayLanguage')}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="es">Español</SelectItem>
                    <SelectItem value="en">English</SelectItem>
                  </SelectContent>
                </Select>
                <Languages size={15} />
              </label>
              <div className="settings-currency-setting">
                <label className="settings-select-row">
                  <span>
                    <b>{t('settings.currency')}</b>
                    <small>{t('settings.currencyDescription')}</small>
                  </span>
                  <Select
                    value={currency}
                    onValueChange={(value) => setCurrency(value as Currency)}
                  >
                    <SelectTrigger className="w-[140px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={Currency.EUR}>EUR (€)</SelectItem>
                      <SelectItem value={Currency.USD} disabled={!eurUsdRate}>
                        USD ($)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <SlidersHorizontal size={15} />
                </label>
                {currency === Currency.USD && (
                  <small className="settings-currency-rate">
                    <ArrowRightLeft size={12} aria-hidden="true" />
                    {eurUsdRate && eurUsdRateDate
                      ? t('settings.currencyRateNote', {
                          rate: eurUsdRate.toFixed(4),
                          date: eurUsdRateDate,
                        })
                      : t('settings.currencyRateUnavailable')}
                  </small>
                )}
              </div>
              <label className="settings-select-row">
                <span>
                  <b>{t('settings.dateFormat')}</b>
                  <small>{t('settings.dateFormatDescription')}</small>
                </span>
                <Select
                  value={dateFormat}
                  onValueChange={(value) => {
                    setDateFormat(value);
                    localStorage.setItem('crypto-date-format', value);
                  }}
                >
                  <SelectTrigger className="w-full" aria-label={t('settings.dateFormat')}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="dmy">{t('settings.dateSpanish')}</SelectItem>
                    <SelectItem value="ymd">{t('settings.dateInternational')}</SelectItem>
                  </SelectContent>
                </Select>
                <SlidersHorizontal size={15} />
              </label>
            </div>
          )}
          {section === 'account' && (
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
                <b>{user?.email}</b>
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
                        {mfaSecret === 'disable'
                          ? t('settings.mfaDisable')
                          : t('settings.mfaEnable')}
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
          )}
          {section === 'application' && (
            <div className="settings-application">
              <div className="settings-provider">
                <span className="provider-mark">CC</span>
                <span>
                  <b>{t('settings.quoteProviderName')}</b>
                  <small>{t('settings.quoteProviderDescription')}</small>
                </span>
                <span className="provider-badge">
                  {t('settings.quoteCurrency')}: {currency}
                </span>
              </div>
              <div className="settings-assets-select">
                <div>
                  <b>{t('settings.quoteAssets')}</b>
                  <p>{t('settings.quoteAssetsDescription')}</p>
                </div>
                <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                  <AssetSelector
                    value={assetToAdd}
                    coins={coinCatalog}
                    personalSymbols={tracked}
                    onChange={setAssetToAdd}
                  />
                  <Button
                    type="button"
                    className="min-h-9"
                    disabled={!assetToAdd || tracked.includes(assetToAdd)}
                    onClick={addTrackedAsset}
                  >
                    <Plus className="size-4" />
                    {t('settings.addAsset')}
                  </Button>
                </div>
                {tracked.map((symbol) => (
                  <label key={symbol}>
                    <span>
                      {symbol}
                      <small>
                        {coinCatalog.find((coin) => coin.symbol === symbol)?.name ??
                          t(`asset.${symbol}` as never)}
                      </small>
                    </span>
                    <input type="checkbox" checked onChange={() => updateAssets(symbol, false)} />
                  </label>
                ))}
                {!tracked.length && (
                  <p className="settings-note">{t('settings.noTrackedAssets')}</p>
                )}
              </div>
              {isAdmin && (
                <div className="settings-assets-select">
                  <div>
                    <b>{t('settings.newsFrequency')}</b>
                    <p>{t('settings.newsFrequencyDescription')}</p>
                  </div>
                  <label className="settings-select-row">
                    <span className="whitespace-nowrap">{t('settings.newsUpdateEvery')}</span>
                    <Select
                      value={newsRefreshHours}
                      onValueChange={(value) => void updateNewsFrequency(value)}
                    >
                      <SelectTrigger className="w-full" aria-label={t('settings.newsFrequency')}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[4, 8, 12, 24].map((hours) => (
                          <SelectItem key={hours} value={`${hours}`}>
                            {t('settings.hours', { count: hours })}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </label>
                </div>
              )}
              <p className="settings-note">
                <Shield size={15} />
                {t('settings.quoteSource')}
              </p>
            </div>
          )}
          {section === 'permissions' && (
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
          )}
        </article>
      </div>
    </section>
  );
}
