type QuotePoint = { capturedAt: string; priceEur: number };

export function QuoteTrend({
  points,
  locale,
  collectingLabel,
  trendLabel,
  directionLabels,
}: {
  points: QuotePoint[];
  locale: string;
  collectingLabel: string;
  trendLabel: string;
  directionLabels: { up: string; down: string; flat: string };
}) {
  const samples = points.slice(-25);
  if (samples.length < 2) {
    return (
      <span className="whitespace-nowrap text-[10px] text-muted-foreground" title={collectingLabel}>
        {collectingLabel}
      </span>
    );
  }

  const firstSampleAt = new Date(samples[0].capturedAt).getTime();
  const latestSampleAt = new Date(samples[samples.length - 1].capturedAt).getTime();
  const first = samples[0].priceEur;
  const last = samples[samples.length - 1].priceEur;
  if (!(first > 0) || !Number.isFinite(last) || latestSampleAt <= firstSampleAt) return null;

  const change = (last - first) / first;
  const elapsedHours = Math.max(1, Math.round((latestSampleAt - firstSampleAt) / 3_600_000));
  const periodLabel = locale === 'es-ES' ? `${elapsedHours} h` : `${elapsedHours}h`;
  const direction = change > 0.001 ? 'up' : change < -0.001 ? 'down' : 'flat';
  const directionLabel = directionLabels[direction];
  const color =
    direction === 'up'
      ? 'text-emerald-600 dark:text-emerald-400'
      : direction === 'down'
        ? 'text-rose-600 dark:text-rose-400'
        : 'text-muted-foreground';
  const values = samples.map(({ priceEur }) => priceEur);
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const range = maximum - minimum;
  const coordinates =
    values.length >= 4
      ? values
          .map((value, index) => {
            const x = (index / (values.length - 1)) * 64;
            const y = range === 0 ? 12 : 22 - ((value - minimum) / range) * 20;
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ')
      : null;
  const [lastX = '64', lastY = '12'] = coordinates?.split(' ').pop()?.split(',') ?? [];
  const formattedChange = new Intl.NumberFormat(locale, {
    style: 'percent',
    signDisplay: 'always',
    maximumFractionDigits: 2,
  }).format(change);

  return (
    <span
      role="img"
      aria-label={`${trendLabel}: ${directionLabel}, ${formattedChange}, ${periodLabel}`}
      title={`${trendLabel}: ${directionLabel}, ${formattedChange}, ${periodLabel}`}
      className={`flex w-full flex-col items-start gap-0.5 text-left ${color}`}
      style={{ alignItems: 'flex-start', textAlign: 'left' }}
    >
      {coordinates && (
        <svg aria-hidden="true" viewBox="0 0 64 24" className="h-6 w-16 shrink-0">
          <polyline
            points={coordinates}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx={lastX} cy={lastY} r="2" fill="currentColor" />
        </svg>
      )}
      <span
        className="w-full whitespace-nowrap text-left text-[10px] font-medium tabular-nums"
        style={{ textAlign: 'left' }}
      >
        {direction === 'up' ? '↗' : direction === 'down' ? '↘' : '→'} {formattedChange} ·{' '}
        {directionLabel} · {periodLabel}
      </span>
    </span>
  );
}
