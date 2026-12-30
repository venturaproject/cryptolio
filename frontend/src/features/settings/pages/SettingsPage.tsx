import { useState } from 'react';
import {
  Bell,
  Check,
  CircleUserRound,
  KeyRound,
  Monitor,
  Palette,
  Shield,
  SlidersHorizontal,
} from 'lucide-react';
import { useI18n } from '@/i18n/context';
import { Separator } from '@/shared/ui/separator';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { toast } from 'sonner';
import type { SettingsPageProps, SettingsSection } from '../model/types';
import { useSettingsAssets } from '../hooks/use-settings-assets';
import { useSettingsNotifications } from '../hooks/use-settings-notifications';
import { useSettingsAccount } from '../hooks/use-settings-account';
import { ProfileSettingsPanel } from '../components/ProfileSettingsPanel';
import { AppearanceSettingsPanel } from '../components/AppearanceSettingsPanel';
import { NotificationsSettingsPanel } from '../components/NotificationsSettingsPanel';
import { DisplaySettingsPanel } from '../components/DisplaySettingsPanel';
import { AccountSettingsPanel } from '../components/AccountSettingsPanel';
import { ApplicationSettingsPanel } from '../components/ApplicationSettingsPanel';
import { PermissionsSettingsPanel } from '../components/PermissionsSettingsPanel';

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
  onTrackedSymbolsChange,
  onAssetPrecisionUpdated,
  onAvatarChange,
}: SettingsPageProps) {
  const { t, language } = useI18n();
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const [dateFormat, setDateFormat] = useState(localStorage.getItem('crypto-date-format') ?? 'dmy');
  const [font, setFont] = useState(localStorage.getItem('crypto-font') ?? 'inter');
  const [savingAppearance, setSavingAppearance] = useState(false);
  const title = sections.find((item) => item.id === section)!;
  const isAdmin = user?.roles.includes('admin') ?? false;
  const account = useSettingsAccount({ user, onAvatarChange });
  const assets = useSettingsAssets({
    user,
    isAdmin,
    onTrackedSymbolsChange,
    onAssetPrecisionUpdated,
  });
  const { portfolioAlert, setPortfolioAlert, savePortfolioAlert } = useSettingsNotifications(user);
  const {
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
  } = account;
  const {
    tracked,
    assetToAdd,
    setAssetToAdd,
    assetPrecision,
    precisionSymbol,
    setPrecisionSymbol,
    precisionDecimals,
    setPrecisionDecimals,
    newsRefreshHours,
    saveAssetPrecision,
    updateAssets,
    addTrackedAsset,
    updateNewsFrequency,
  } = assets;
  function saveAppearance() {
    setSavingAppearance(true);
    localStorage.setItem('crypto-font', font);
    document.documentElement.style.fontFamily =
      font === 'system' ? 'system-ui, sans-serif' : `${font}, sans-serif`;
    setSavingAppearance(false);
    toast.success(t('settings.preferencesUpdated'));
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
            <ProfileSettingsPanel user={user} avatar={avatar} uploadAvatar={uploadAvatar} />
          )}
          {section === 'appearance' && (
            <AppearanceSettingsPanel
              theme={theme}
              setTheme={setTheme}
              accentColor={accentColor}
              setAccentColor={setAccentColor}
              font={font}
              setFont={setFont}
              saving={savingAppearance}
              onSave={saveAppearance}
            />
          )}
          {section === 'notifications' && (
            <NotificationsSettingsPanel
              settings={portfolioAlert}
              onChange={setPortfolioAlert}
              onSave={savePortfolioAlert}
            />
          )}
          {section === 'display' && (
            <DisplaySettingsPanel
              assetPrecision={assetPrecision}
              saveAssetPrecision={saveAssetPrecision}
              coinCatalog={coinCatalog}
              precisionSymbol={precisionSymbol}
              setPrecisionSymbol={setPrecisionSymbol}
              precisionDecimals={precisionDecimals}
              setPrecisionDecimals={setPrecisionDecimals}
              language={language}
              setLanguage={setLanguage}
              currency={currency}
              setCurrency={setCurrency}
              eurUsdRate={eurUsdRate}
              eurUsdRateDate={eurUsdRateDate}
              dateFormat={dateFormat}
              setDateFormat={setDateFormat}
            />
          )}
          {section === 'account' && (
            <AccountSettingsPanel
              email={user?.email ?? ''}
              signOut={signOut}
              mfaEnabled={mfaEnabled}
              mfaSecret={mfaSecret}
              setMfaSecret={setMfaSecret}
              mfaUri={mfaUri}
              mfaCode={mfaCode}
              setMfaCode={setMfaCode}
              beginMfaSetup={beginMfaSetup}
              saveMfaSetting={saveMfaSetting}
            />
          )}
          {section === 'application' && (
            <ApplicationSettingsPanel
              currency={currency}
              coinCatalog={coinCatalog}
              tracked={tracked}
              assetToAdd={assetToAdd}
              setAssetToAdd={setAssetToAdd}
              addTrackedAsset={addTrackedAsset}
              updateAssets={updateAssets}
              isAdmin={isAdmin}
              newsRefreshHours={newsRefreshHours}
              updateNewsFrequency={updateNewsFrequency}
            />
          )}
          {section === 'permissions' && <PermissionsSettingsPanel user={user} />}
        </article>
      </div>
    </section>
  );
}
