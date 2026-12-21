import { useState } from 'react';
import { isRouteErrorResponse, useNavigate, useRouteError } from 'react-router-dom';
import { AlertTriangle, ChevronDown, Home, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useI18n } from '@/i18n/context';

function describeError(error: unknown) {
  if (isRouteErrorResponse(error)) {
    const message =
      typeof error.data === 'string'
        ? error.data
        : error.data && typeof error.data === 'object' && 'message' in error.data
          ? String(error.data.message)
          : error.statusText;
    return {
      status: `${error.status}${error.statusText ? ` · ${error.statusText}` : ''}`,
      message: message || 'Unknown route error',
      stack: '',
    };
  }
  if (error instanceof Error) {
    return { status: '', message: error.message || error.name, stack: error.stack ?? '' };
  }
  return { status: '', message: String(error ?? 'Unknown error'), stack: '' };
}

export function AppErrorPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const error = useRouteError();
  const [copied, setCopied] = useState(false);
  const details = describeError(error);
  const debugInfo = [details.status, details.message, details.stack].filter(Boolean).join('\n\n');

  const copyDetails = async () => {
    try {
      await navigator.clipboard.writeText(debugInfo);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-xl">
        <CardHeader>
          <div className="mb-2 flex size-11 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <AlertTriangle className="size-5" />
          </div>
          <CardTitle>{t('error.title')}</CardTitle>
          <CardDescription>{t('error.description')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => window.location.reload()}>
              <RefreshCw className="size-4" />
              {t('error.retry')}
            </Button>
            <Button variant="outline" onClick={() => navigate('/')}>
              <Home className="size-4" />
              {t('error.goHome')}
            </Button>
          </div>
          {import.meta.env.DEV && (
            <details className="rounded-md border bg-muted/30 p-3">
              <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium">
                <ChevronDown className="size-4" />
                {t('error.technicalDetails')}
                {details.status && (
                  <span className="ml-auto text-xs text-muted-foreground">{details.status}</span>
                )}
              </summary>
              <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded bg-background p-3 text-xs">
                {debugInfo}
              </pre>
              <Button className="mt-3" size="sm" variant="outline" onClick={copyDetails}>
                {copied ? t('error.copied') : t('error.copyDetails')}
              </Button>
            </details>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
