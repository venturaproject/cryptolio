import { useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { ArrowUpRight, Check, LoaderCircle, LockKeyhole, Coins } from 'lucide-react';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '../components/ui/card';
import { useI18n } from '../i18n/context';

type ConsentDetails = {
  clientName: string;
  scopes: string[];
  userEmail: string;
};

type ConsentDecision = 'approve' | 'deny';

export default function McpConsentPage() {
  const { t } = useI18n();
  const location = useLocation();
  const query = new URLSearchParams(location.search);
  const requestId = query.get('request_id') ?? '';
  const csrf = query.get('csrf') ?? '';
  const validParameters = /^[0-9a-f-]{36}$/i.test(requestId) && /^[A-Za-z0-9_-]{40,64}$/.test(csrf);
  const requestKey = `${requestId}:${csrf}`;
  const [requestState, setRequestState] = useState<{
    key: string;
    details?: ConsentDetails;
    error?: string;
  } | null>(null);
  const [busy, setBusy] = useState<ConsentDecision | null>(null);
  const [decisionError, setDecisionError] = useState('');
  const [darkMode] = useState(() => {
    const theme = localStorage.getItem('crypto-theme') ?? 'light';
    return (
      theme === 'dark' ||
      (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    );
  });

  useEffect(() => {
    let active = true;
    if (!validParameters) return;

    const params = new URLSearchParams({ request_id: requestId, csrf });
    void fetch(`/api/oauth/authorize/details?${params}`)
      .then(async (response) => {
        const payload = (await response.json()) as ConsentDetails | { error?: string };
        if (!response.ok) throw new Error('CONSENT_REQUEST_INVALID');
        if (
          !('clientName' in payload) ||
          typeof payload.clientName !== 'string' ||
          !Array.isArray(payload.scopes) ||
          typeof payload.userEmail !== 'string'
        )
          throw new Error('CONSENT_REQUEST_INVALID');
        if (active) setRequestState({ key: requestKey, details: payload });
      })
      .catch(() => {
        if (active) setRequestState({ key: requestKey, error: t('oauth.invalidRequest') });
      });

    return () => {
      active = false;
    };
  }, [csrf, requestId, requestKey, t, validParameters]);

  const loading = validParameters && requestState?.key !== requestKey;
  const details = requestState?.key === requestKey ? (requestState.details ?? null) : null;
  const error =
    decisionError ||
    (!validParameters
      ? t('oauth.invalidRequest')
      : requestState?.key === requestKey
        ? (requestState.error ?? '')
        : '');
  const decide = async (decision: ConsentDecision) => {
    if (!details || busy) return;
    setBusy(decision);
    setDecisionError('');
    try {
      const response = await fetch('/api/oauth/authorize/decision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ request_id: requestId, csrf, decision }),
      });
      const payload = (await response.json()) as { redirectUrl?: string };
      if (!response.ok || typeof payload.redirectUrl !== 'string')
        throw new Error('CONSENT_DECISION_FAILED');
      window.location.assign(payload.redirectUrl);
    } catch {
      setDecisionError(t('oauth.decisionError'));
      setBusy(null);
    }
  };

  const page = (content: ReactNode) => (
    <div className={darkMode ? 'dark' : ''}>
      <main className="flex min-h-svh items-center justify-center bg-muted/40 px-4 py-10 text-foreground">
        <div className="w-full max-w-xl">
          <div className="mb-6 flex items-center gap-3 px-1">
            <img className="size-9 rounded-lg" src="/favicon.svg" alt="" />
            <span className="text-xl font-bold tracking-tight lowercase">{t('brand.name')}</span>
          </div>
          {content}
        </div>
      </main>
    </div>
  );

  if (loading)
    return page(
      <Card>
        <CardContent className="flex min-h-56 items-center justify-center gap-3 text-sm text-muted-foreground">
          <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
          {t('oauth.loading')}
        </CardContent>
      </Card>,
    );

  if (error || !details)
    return page(
      <Card>
        <CardHeader>
          <CardTitle>{t('oauth.title')}</CardTitle>
          <CardDescription role="alert">{error || t('oauth.invalidRequest')}</CardDescription>
        </CardHeader>
      </Card>,
    );

  return page(
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <LockKeyhole className="size-4" aria-hidden="true" />
          {t('oauth.eyebrow')}
        </div>
        <CardTitle className="text-2xl">{t('oauth.title')}</CardTitle>
        <CardDescription className="leading-relaxed">
          {t('oauth.requestIntro')}{' '}
          <span className="font-semibold text-foreground">{details.clientName}</span>{' '}
          {t('oauth.requestOutro')}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-3">
          {details.scopes.map((scope) => {
            const operations = scope === 'operations:read';
            const assetRead = scope === 'assets:read';
            if (!operations && !assetRead) return null;
            return (
              <div key={scope} className="flex items-center gap-3 rounded-lg border p-4">
                <span className="grid size-9 shrink-0 place-items-center rounded-md bg-muted text-foreground">
                  {operations ? (
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  ) : (
                    <Coins className="size-4" aria-hidden="true" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">
                    {t(operations ? 'oauth.operations' : 'oauth.assets')}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {t(operations ? 'oauth.operationsDescription' : 'oauth.assetsDescription')}
                  </span>
                </span>
                <Badge variant="secondary" className="shrink-0">
                  {t('oauth.readOnly')}
                </Badge>
              </div>
            );
          })}
        </div>
        <div className="flex gap-3 rounded-lg bg-muted/60 p-4 text-sm text-muted-foreground">
          <Check className="mt-0.5 size-4 shrink-0 text-foreground" aria-hidden="true" />
          <p>{t('oauth.readOnlyNotice')}</p>
        </div>
        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
      </CardContent>
      <CardFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          variant="outline"
          className="w-full sm:w-auto"
          disabled={busy !== null}
          onClick={() => void decide('deny')}
        >
          {busy === 'deny' ? t('oauth.canceling') : t('oauth.cancel')}
        </Button>
        <Button
          className="w-full sm:w-auto"
          disabled={busy !== null}
          onClick={() => void decide('approve')}
        >
          {busy === 'approve' ? (
            <LoaderCircle className="animate-spin" aria-hidden="true" />
          ) : (
            <LockKeyhole aria-hidden="true" />
          )}
          {busy === 'approve' ? t('oauth.authorizing') : t('oauth.authorize')}
        </Button>
      </CardFooter>
      <p className="px-6 pb-5 text-center text-xs text-muted-foreground">
        {t('oauth.signedInAs')}{' '}
        <span className="font-medium text-foreground">{details.userEmail}</span>
      </p>
    </Card>,
  );
}
