import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { messages, type Language, type TranslationKey } from './translations';

type I18nValue = {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
};

const I18nContext = createContext<I18nValue | null>(null);

function initialLanguage(): Language {
  const saved = localStorage.getItem('cryptolio-language');
  return saved === 'en' ? 'en' : 'es';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(initialLanguage);
  useEffect(() => {
    localStorage.setItem('cryptolio-language', language);
    document.documentElement.lang = language;
  }, [language]);

  const value = useMemo<I18nValue>(
    () => ({
      language,
      setLanguage,
      t: (key, params) => {
        let output: string = messages[language][key] ?? messages.es[key] ?? key;
        for (const [name, replacement] of Object.entries(params ?? {})) {
          output = output.split(`{${name}}`).join(String(replacement));
        }
        return output;
      },
    }),
    [language],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const context = useContext(I18nContext);
  if (!context) throw new Error('useI18n must be used within I18nProvider');
  return context;
}
