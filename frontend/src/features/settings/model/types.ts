import type { Currency } from '@/domain/currency';
import type { AssetCatalogItem } from '@/shared/assets/catalog-types';
import type { Language } from '@/i18n/translations';

export type SettingsSection =
  | 'profile'
  | 'appearance'
  | 'notifications'
  | 'display'
  | 'account'
  | 'application'
  | 'permissions';

export type SettingsUser = {
  id: string;
  name: string;
  email: string;
  roles: string[];
  avatar?: string | null;
};

export type SettingsPageProps = {
  user: SettingsUser | null;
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
  coinCatalog: AssetCatalogItem[];
  onTrackedSymbolsChange: (symbols: string[]) => void;
  onAssetPrecisionUpdated: () => void;
  onAvatarChange: (avatar: string | null) => void;
  initialSection?: SettingsSection;
};
