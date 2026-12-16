import { useRef, useState, type ClipboardEvent, type FormEvent } from 'react';
import { Check, Coins, Copy, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Currency } from '@/domain/currency';
import { useI18n } from '@/i18n/context';

export type UserInfo = {
  id: string;
  name: string;
  email: string;
  roles: string[];
  avatar?: string | null;
  mfaEnabled?: boolean;
  currency?: Currency;
};

export function LoginPage({ onLogin }: { onLogin: (user: UserInfo) => void }) {
  const { t, language, setLanguage } = useI18n();
  const [copyrightYear] = useState(() => new Date().getFullYear());
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [mfaMode, setMfaMode] = useState<'password' | 'setup' | 'verify'>('password');
  const [mfaDigits, setMfaDigits] = useState<string[]>(Array(6).fill(''));
  const mfaCode = mfaDigits.join('');
  const mfaCodeComplete = mfaDigits.every(Boolean);
  const mfaInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [mfaSecret, setMfaSecret] = useState('');
  const [mfaUri, setMfaUri] = useState('');
  const [mfaCopied, setMfaCopied] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, remember }),
      });
      if (!response.ok)
        throw new Error(
          response.status >= 500 ? t('login.serviceUnavailable') : t('login.invalidCredentials'),
        );
      const payload = (await response.json()) as {
        user?: UserInfo;
        mfaRequired?: boolean;
        mfaSetupRequired?: boolean;
      };
      if (payload.mfaSetupRequired) {
        const setup = await fetch('/api/v1/auth/mfa/setup', { method: 'POST' });
        if (!setup.ok) throw new Error(t('login.failed'));
        const data = (await setup.json()) as { secret: string; otpauthUri: string };
        setMfaSecret(data.secret);
        setMfaUri(data.otpauthUri);
        setMfaMode('setup');
      } else if (payload.mfaRequired) {
        setMfaMode('verify');
      } else if (payload.user) onLogin(payload.user);
      else throw new Error(t('login.failed'));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('login.failed'));
    } finally {
      setBusy(false);
    }
  }

  async function submitMfa(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const endpoint = mfaMode === 'setup' ? 'mfa/verify' : 'mfa/verify';
      const response = await fetch(`/api/v1/auth/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: mfaCode }),
      });
      if (!response.ok) {
        if (response.status === 401) {
          let message = '';
          try {
            message = String(((await response.json()) as { message?: string }).message ?? '');
          } catch {
            // Use the generic MFA error when the API response has no JSON body.
          }
          throw new Error(
            message === 'AUTH_MFA_CHALLENGE_EXPIRED'
              ? t('login.mfaChallengeExpired')
              : t('login.mfaInvalidCode'),
          );
        }
        if (response.status === 403) throw new Error(t('login.mfaRequestRejected'));
        if (response.status === 429) throw new Error(t('login.mfaRateLimited'));
        if (response.status >= 500) throw new Error(t('login.serviceUnavailable'));
        throw new Error(t('login.failed'));
      }
      const payload = (await response.json()) as { user: UserInfo };
      onLogin(payload.user);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('login.failed'));
      setMfaDigits(Array(6).fill(''));
    } finally {
      setBusy(false);
    }
  }

  async function copyMfaSecret() {
    try {
      await navigator.clipboard.writeText(mfaSecret);
      setMfaCopied(true);
      window.setTimeout(() => setMfaCopied(false), 1800);
    } catch {
      setError(t('login.mfaCopyFailed'));
    }
  }

  function setMfaDigit(index: number, value: string) {
    const digit = value.replace(/\D/g, '').slice(-1);
    const next = [...mfaDigits];
    next[index] = digit;
    setMfaDigits(next);
    if (digit && index < 5) mfaInputRefs.current[index + 1]?.focus();
  }

  function pasteMfaCode(event: ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    event.preventDefault();
    setMfaDigits(
      pasted
        .padEnd(6, ' ')
        .slice(0, 6)
        .split('')
        .map((digit) => digit.trim()),
    );
    mfaInputRefs.current[Math.min(pasted.length, 5)]?.focus();
  }

  return (
    <main className="auth-shell">
      <section className="auth-brand-panel">
        <a href="/" className="auth-brand-lockup" aria-label={t('brand.name')}>
          <span className="auth-brand-icon">
            <Coins size={23} />
          </span>
        </a>
        <div className="auth-brand-center">
          <div className="auth-symbol">
            <Coins size={35} />
          </div>
          <p className="auth-eyebrow">{t('login.eyebrow')}</p>
          <h1>{t('login.headline')}</h1>
          <p className="auth-brand-description">{t('login.description')}</p>
          <ul className="auth-points">
            <li>
              <Check size={15} />
              {t('login.featureOperations')}
            </li>
            <li>
              <Check size={15} />
              {t('login.featurePortfolio')}
            </li>
            <li>
              <Check size={15} />
              {t('login.featurePrices')}
            </li>
          </ul>
          <div className="auth-secure-note">
            <ShieldCheck size={14} />
            {t('login.secureAccess')}
          </div>
        </div>
        <small className="auth-copyright">© {copyrightYear} Cryptolio</small>
        <div className="auth-orbit orbit-one" />
        <div className="auth-orbit orbit-two" />
      </section>
      <section className="auth-form-side">
        <div className="auth-language">
          <span className="auth-welcome">{t('login.welcome')}</span>
          <button
            type="button"
            className="auth-locale"
            onClick={() => setLanguage(language === 'es' ? 'en' : 'es')}
          >
            {t('header.languageSwitch')}
          </button>
        </div>
        <div className="auth-card">
          <div className={`auth-title${mfaMode !== 'password' ? ' auth-title-mfa' : ''}`}>
            <span className="auth-mobile-mark">
              <Coins size={20} />
            </span>
            <h2>
              {mfaMode === 'setup'
                ? t('login.mfaSetupTitle')
                : mfaMode === 'verify'
                  ? t('login.mfaVerifyTitle')
                  : t('login.title')}
            </h2>
            <p>
              {mfaMode === 'setup'
                ? t('login.mfaSetupDescription')
                : mfaMode === 'verify'
                  ? t('login.mfaVerifyDescription')
                  : t('login.subtitle')}
            </p>
          </div>
          {mfaMode !== 'password' &&
            (mfaMode === 'setup' ? (
              <section className="mfa-enrollment" aria-label={t('login.mfaSetupTitle')}>
                <div className="mfa-step">
                  <span className="mfa-step-number">1</span>
                  <div className="mfa-step-content">
                    <b>{t('login.mfaScanStep')}</b>
                    <p>{t('login.mfaScanDescription')}</p>
                  </div>
                </div>
                <div className="mfa-qr-stage">
                  <div className="mfa-qr-frame">
                    <QRCodeSVG value={mfaUri} size={176} level="M" />
                  </div>
                  <span>{t('login.mfaQrCaption')}</span>
                </div>
                <details className="mfa-manual-key">
                  <summary>{t('login.mfaManualEntry')}</summary>
                  <div>
                    <code>{mfaSecret}</code>
                    <button type="button" onClick={() => void copyMfaSecret()}>
                      <Copy size={14} />
                      {mfaCopied ? t('login.mfaCopied') : t('login.mfaCopy')}
                    </button>
                  </div>
                </details>
                <div className="mfa-step mfa-step-verify">
                  <span className="mfa-step-number">2</span>
                  <div className="mfa-step-content">
                    <b>{t('login.mfaVerifyStep')}</b>
                    <p>{t('login.mfaVerifyDescription')}</p>
                  </div>
                </div>
              </section>
            ) : (
              <div className="mfa-verify-note">
                <ShieldCheck size={18} />
                <span>{t('login.mfaVerifyDescription')}</span>
              </div>
            ))}
          <form
            className="auth-form"
            onSubmit={(event) => void (mfaMode === 'password' ? submit(event) : submitMfa(event))}
          >
            {mfaMode === 'password' && (
              <>
                <label>
                  {t('login.email')}
                  <input
                    type="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder={t('login.emailPlaceholder')}
                  />
                </label>
                <label className="password-label">
                  {t('login.password')}
                  <div className="password-field">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder={t('login.passwordPlaceholder')}
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? t('login.hidePassword') : t('login.showPassword')}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </label>
                <label className="remember-option">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(event) => setRemember(event.target.checked)}
                  />
                  <span>{t('login.remember')}</span>
                </label>
              </>
            )}
            {mfaMode !== 'password' && (
              <label>
                {t('login.mfaCodeLabel')}
                <div className="mfa-code-inputs" role="group" aria-label={t('login.mfaCodeLabel')}>
                  {Array.from({ length: 6 }, (_, index) => (
                    <input
                      key={index}
                      ref={(element) => {
                        mfaInputRefs.current[index] = element;
                      }}
                      type="text"
                      inputMode="numeric"
                      autoComplete={index === 0 ? 'one-time-code' : 'off'}
                      aria-label={t('login.mfaDigitLabel', { count: index + 1 })}
                      maxLength={1}
                      value={mfaDigits[index]}
                      onChange={(event) => {
                        const entered = event.target.value.replace(/\D/g, '').slice(0, 6);
                        if (entered.length > 1) {
                          setMfaDigits(
                            entered
                              .padEnd(6, ' ')
                              .slice(0, 6)
                              .split('')
                              .map((digit) => digit.trim()),
                          );
                          mfaInputRefs.current[Math.min(entered.length - 1, 5)]?.focus();
                        } else {
                          setMfaDigit(index, entered);
                        }
                      }}
                      onPaste={pasteMfaCode}
                      onKeyDown={(event) => {
                        if (event.key === 'Backspace' && !mfaCode[index] && index > 0) {
                          setMfaDigit(index - 1, '');
                          mfaInputRefs.current[index - 1]?.focus();
                        }
                        if (event.key === 'ArrowLeft' && index > 0)
                          mfaInputRefs.current[index - 1]?.focus();
                        if (event.key === 'ArrowRight' && index < 5)
                          mfaInputRefs.current[index + 1]?.focus();
                      }}
                    />
                  ))}
                </div>
              </label>
            )}
            {error && (
              <div className="auth-error" role="alert">
                {error}
              </div>
            )}
            <button type="submit" disabled={busy || (mfaMode !== 'password' && !mfaCodeComplete)}>
              {busy
                ? t('login.submitting')
                : mfaMode === 'password'
                  ? t('login.submit')
                  : mfaMode === 'setup'
                    ? t('login.mfaConfirm')
                    : t('login.mfaContinue')}
            </button>
          </form>
          <p className="auth-card-footer">{t('login.privateNotice')}</p>
        </div>
      </section>
    </main>
  );
}
