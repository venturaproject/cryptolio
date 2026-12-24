import { useEffect, useState } from 'react';
import {
  Bot,
  Info,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  Sparkles,
  UserRound,
  WandSparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { useI18n } from '@/i18n/context';
import { AssistantMessageText } from './AssistantMessageText';

type Turn = { id: string; role: 'user' | 'assistant'; content: string };

function boundedHistory(turns: Turn[], language: 'es' | 'en') {
  const selected: Turn[] = [];
  const recentTurns = turns.slice(-12);
  for (let index = recentTurns.length - 1; index >= 0; index -= 1) {
    const turn = recentTurns[index];
    if (!turn) continue;
    selected.unshift(turn);
    if (
      new TextEncoder().encode(
        JSON.stringify({
          messages: selected.map(({ role, content }) => ({ role, content })),
          language,
        }),
      ).length >
      24 * 1024
    ) {
      selected.shift();
      break;
    }
  }
  return selected;
}

export function AssistantPage() {
  const { t, language } = useI18n();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    void fetch('/api/assistant/status')
      .then(async (response) => {
        if (!response.ok) throw new Error('ASSISTANT_STATUS_FAILED');
        const status = (await response.json()) as { available: boolean };
        if (active) setAvailable(status.available);
      })
      .catch(() => {
        if (active) setAvailable(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const send = async (value = message) => {
    const content = value.trim();
    if (!content || sending || !available) return;
    const nextTurns = boundedHistory(
      [...turns, { id: crypto.randomUUID(), role: 'user' as const, content }],
      language,
    );
    setTurns(nextTurns);
    setMessage('');
    setError(false);
    setSending(true);
    try {
      const response = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextTurns.map(({ role, content: turnContent }) => ({
            role,
            content: turnContent,
          })),
          language,
        }),
      });
      if (!response.ok) throw new Error('ASSISTANT_REQUEST_FAILED');
      const result = (await response.json()) as { answer: string };
      setTurns((current): Turn[] =>
        [
          ...current,
          { id: crypto.randomUUID(), role: 'assistant', content: result.answer } as const,
        ].slice(-12),
      );
    } catch {
      setError(true);
    } finally {
      setSending(false);
    }
  };

  const suggestions = [
    t('assistant.suggestionPortfolio'),
    t('assistant.suggestionQuotes'),
    t('assistant.suggestionOperations'),
  ];

  return (
    <section className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-5">
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                <Sparkles className="size-5" />
              </span>
              <div className="space-y-1">
                <CardTitle>{t('assistant.title')}</CardTitle>
                <CardDescription>{t('assistant.description')}</CardDescription>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="gap-2"
                disabled={turns.length === 0 || sending}
                aria-label={t('assistant.newConversation')}
                title={t('assistant.newConversation')}
                onClick={() => {
                  setTurns([]);
                  setMessage('');
                  setError(false);
                }}
              >
                <MessageSquarePlus className="size-4" />
                <span className="hidden sm:inline">{t('assistant.newConversation')}</span>
              </Button>
              <Dialog>
                <DialogTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="shrink-0"
                    aria-label={t('assistant.info')}
                    title={t('assistant.info')}
                  >
                    <Info className="size-5" />
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-h-[85vh] gap-0 overflow-y-auto p-0 sm:max-w-xl">
                  <DialogHeader className="border-b px-6 pb-5 pt-6 pr-12 text-left">
                    <div className="flex items-start gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                        <Info className="size-5" />
                      </span>
                      <div className="space-y-1.5">
                        <DialogTitle className="text-xl">{t('assistant.infoTitle')}</DialogTitle>
                        <DialogDescription>{t('assistant.infoIntro')}</DialogDescription>
                      </div>
                    </div>
                  </DialogHeader>
                  <div className="space-y-4 p-6">
                    <section className="rounded-xl border bg-muted/30 p-4 sm:p-5">
                      <div className="mb-3 flex items-center gap-2.5">
                        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-background text-primary shadow-sm">
                          <ShieldCheck className="size-4" />
                        </span>
                        <h3 className="text-sm font-semibold">{t('assistant.privacyHeading')}</h3>
                      </div>
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        {t('assistant.providerDisclosure')}
                      </p>
                    </section>
                    <section className="rounded-xl border bg-muted/30 p-4 sm:p-5">
                      <div className="mb-3 flex items-center gap-2.5">
                        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-background text-primary shadow-sm">
                          <WandSparkles className="size-4" />
                        </span>
                        <h3 className="text-sm font-semibold">{t('assistant.answersHeading')}</h3>
                      </div>
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        {t('assistant.disclaimer')}
                      </p>
                    </section>
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {available === false && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
              {t('assistant.unavailable')}
            </div>
          )}
          <div
            className="max-h-[min(58vh,640px)] min-h-56 space-y-4 overflow-y-auto rounded-xl border bg-muted/20 p-4"
            aria-live="polite"
          >
            {turns.length === 0 && (
              <div className="space-y-4 py-2">
                <p className="text-sm text-muted-foreground">{t('assistant.welcome')}</p>
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((suggestion) => (
                    <Button
                      key={suggestion}
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!available || sending}
                      onClick={() => void send(suggestion)}
                    >
                      {suggestion}
                    </Button>
                  ))}
                </div>
              </div>
            )}
            {turns.map((turn) => (
              <div
                key={turn.id}
                className={`flex gap-3 ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {turn.role === 'assistant' && (
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                    <Bot className="size-4" />
                  </span>
                )}
                <div
                  className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    turn.role === 'user'
                      ? 'bg-primary text-primary-foreground'
                      : 'border bg-background'
                  }`}
                >
                  {turn.role === 'assistant' ? (
                    <AssistantMessageText content={turn.content} />
                  ) : (
                    turn.content
                  )}
                </div>
                {turn.role === 'user' && (
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted">
                    <UserRound className="size-4" />
                  </span>
                )}
              </div>
            ))}
            {sending && (
              <p className="text-sm text-muted-foreground" role="status">
                {t('assistant.thinking')}
              </p>
            )}
          </div>
          {error && <p className="text-sm text-destructive">{t('assistant.requestFailed')}</p>}
          <form
            className="flex items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
          >
            <textarea
              value={message}
              onChange={(event) => setMessage(event.target.value.slice(0, 2000))}
              placeholder={t('assistant.placeholder')}
              maxLength={2000}
              rows={2}
              className="min-h-20 flex-1 resize-y rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!available || sending}
              aria-label={t('assistant.placeholder')}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  void send();
                }
              }}
            />
            <Button
              type="submit"
              size="icon"
              disabled={!available || sending || !message.trim()}
              aria-label={t('assistant.send')}
            >
              <Send className="size-4" />
            </Button>
          </form>
        </CardContent>
      </Card>
    </section>
  );
}
