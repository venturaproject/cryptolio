import { useI18n } from '@/i18n/context';
import { Button } from '@/shared/ui/button';
import { Label } from '@/shared/ui/label';
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';

export function AppearanceSettingsPanel({
  theme,
  setTheme,
  accentColor,
  setAccentColor,
  font,
  setFont,
  saving,
  onSave,
}: {
  theme: string;
  setTheme: (theme: 'light' | 'dark' | 'system') => void;
  accentColor: string;
  setAccentColor: (color: string) => void;
  font: string;
  setFont: (font: string) => void;
  saving: boolean;
  onSave: () => void;
}) {
  const { t } = useI18n();

  return (
    <form
      className="max-w-xl space-y-8"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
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
        <p className="text-sm text-muted-foreground">{t('settings.accentColorDescription')}</p>
      </div>
      <div className="space-y-2">
        <Label>{t('settings.theme')}</Label>
        <p className="text-sm text-muted-foreground">{t('settings.themeDescription')}</p>
        <RadioGroup
          value={theme}
          onValueChange={(value) => setTheme(value as 'light' | 'dark' | 'system')}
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
      <Button type="submit" disabled={saving}>
        {t('settings.savePreferences')}
      </Button>
    </form>
  );
}
