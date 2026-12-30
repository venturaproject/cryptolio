import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

type Theme = 'light' | 'dark' | 'system';
type Appearance = {
  darkMode: boolean;
  selectedTheme: Theme;
  setTheme: (theme: Theme) => void;
  accentColor: string;
  updateAccentColor: (color: string) => void;
  primaryHsl: string;
  primaryForeground: string;
};

const AppearanceContext = createContext<Appearance | null>(null);

function isDark(theme: Theme) {
  return (
    theme === 'dark' ||
    (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  );
}

function toHsl(hexColor: string) {
  const hex = hexColor.replace('#', '');
  const values = [0, 2, 4].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255);
  const max = Math.max(...values);
  const min = Math.min(...values);
  const lightness = (max + min) / 2;
  let hue = 0;
  let saturation = 0;
  if (max !== min) {
    const delta = max - min;
    saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    if (max === values[0]) hue = (values[1] - values[2]) / delta + (values[1] < values[2] ? 6 : 0);
    else if (max === values[1]) hue = (values[2] - values[0]) / delta + 2;
    else hue = (values[0] - values[1]) / delta + 4;
    hue /= 6;
  }
  return `${Math.round(hue * 360)} ${Math.round(saturation * 100)}% ${Math.round(lightness * 100)}%`;
}

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [selectedTheme, setSelectedTheme] = useState<Theme>(
    () => (localStorage.getItem('crypto-theme') as Theme | null) ?? 'light',
  );
  const [darkMode, setDarkMode] = useState(() => isDark(selectedTheme));
  const [accentColor, setAccentColor] = useState(
    () => localStorage.getItem('crypto-accent-color') ?? '#000000',
  );
  const setTheme = useCallback((theme: Theme) => {
    localStorage.setItem('crypto-theme', theme);
    setSelectedTheme(theme);
    setDarkMode(isDark(theme));
  }, []);
  const updateAccentColor = useCallback((color: string) => {
    setAccentColor(color);
    localStorage.setItem('crypto-accent-color', color);
  }, []);
  const primaryHsl = toHsl(accentColor);
  const primaryForeground =
    Number(primaryHsl.split(' ')[2].replace('%', '')) > 58 ? '222 84% 5%' : '0 0% 100%';
  const value = useMemo(
    () => ({
      darkMode,
      selectedTheme,
      setTheme,
      accentColor,
      updateAccentColor,
      primaryHsl,
      primaryForeground,
    }),
    [
      darkMode,
      selectedTheme,
      setTheme,
      accentColor,
      updateAccentColor,
      primaryHsl,
      primaryForeground,
    ],
  );

  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

export function useAppearance() {
  const context = useContext(AppearanceContext);
  if (!context) throw new Error('useAppearance must be used within AppearanceProvider');
  return context;
}
