import { Check } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import type { Language } from '../../i18n/translations';
import { Button } from '../ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';

const languageOptions: { value: Language; label: string }[] = [
  { value: 'es', label: 'Español' },
  { value: 'en', label: 'English' },
];

export function LanguageSwitcher() {
  const { language, setLanguage, t } = useI18n();
  const current = languageOptions.find((option) => option.value === language) ?? languageOptions[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 shrink-0 px-2.5"
          aria-label={t('header.language')}
        >
          <span>{current.value.toUpperCase()}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-36">
        {languageOptions.map((option) => (
          <DropdownMenuItem
            key={option.value}
            onSelect={() => setLanguage(option.value)}
            className="gap-2"
          >
            <span className="flex-1">{option.label}</span>
            {option.value === language && <Check className="size-4 text-primary" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
