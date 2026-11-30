/**
 * SidebarTokenPanel: the Token panel page (the `main` keyed slot, entry key
 * `token`) reached from the sidebar's Token row.
 *
 * The page is a full-height dashboard (the `main` slot hands its entry the
 * whole centre column): a fixed head with the account balance, a hero row of
 * cumulative and last-seven-days figures, a compact seven-day trend beside the
 * four-bucket composition, and the per-conversation table. The body scrolls on
 * its own so the head stays in place.
 *
 * Numbers come from the sessions the runtime already publishes: cumulative
 * buckets from each row's `tokenUsage` projection, the recent window and the
 * trend from the host `usageLog` projection (the same records the statistics
 * drawer folds), and the balance through the host proxy.
 */
import { useMemo } from 'react'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
// Type-only: pulls ui-layout's SlotMap merge (the `main` entry).
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
// Type-only: pulls ui-session's GlobalStandardProps merge (useSessions).
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
// Type-only: pulls ui-workspace's GlobalStandardProps merge (useWorkspaces).
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
// Type-only: pulls the token-meter SessionProjectionMap merge.
import type {} from '@deepseek-ai/dsh-token-meter/client'
import type { SessionId } from './types.ts'
import { useBalance } from './balance.ts'
import { requireKit } from './kit.ts'
import { BalanceRow } from './BalanceRow.tsx'
import {
  budgetProgress, collectRecordsBetween, derivePerSession, deriveSidebarTotals, formatCostExact,
  formatTokens, periodDelta, startOfLocalDay, startOfLocalMonth, usageSummary, usageTrend,
  type TrendBucket,
} from './derive.ts'
import { useBudget } from './budget.ts'
import { useNow, useUsageRecords } from './usage.ts'
import { setPetEnabled, usePetEnabled } from './plugins/pet/visibility.ts'
import { tokenDetailStore } from './token-detail-store.ts'
import css from './SidebarTokenPanel.module.css'

/** Business face injected by the client plugin body: open a session by id. */
export interface SidebarTokenPanelInjected {
  openSession: (sessionId: SessionId) => void
}

/** Full props of the Token panel: global kit + injected open verb + locale. */
export type SidebarTokenPanelProps = PropsRuntime<'main'> & SidebarTokenPanelInjected & PropsLocale<'tokenViewer'>

/** Two-digit zero pad. */
const pad = (n: number): string => String(n).padStart(2, '0')

/** Milliseconds in one day. */
const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Format a period-over-period ratio for a stat hint.
 * @param delta - ratio from `periodDelta`, or null when uncomparable.
 * @returns `+12.4%` / `-3.1%` / `—`.
 */
function formatDelta(delta: number | null): string {
  if (delta === null) return '—'
  const percent = delta * 100
  return `${percent >= 0 ? '+' : ''}${percent.toFixed(1)}%`
}

/** Date label for a session's last activity (`M/D`, plus the year when not this year). */
function activityLabel(t: number, now: number): string {
  const d = new Date(t)
  const sameYear = d.getFullYear() === new Date(now).getFullYear()
  return sameYear
    ? `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
    : `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`
}

/**
 * Slot adapter for the Token panel page: renders the body only when the
 * runtime kit carries every hook it reads.
 * @param props - global kit, session-open verb, locale.
 * @returns the panel, or nothing.
 */
export function SidebarTokenPanel(props: SidebarTokenPanelProps) {
  if (!requireKit('SidebarTokenPanel', props, ['useSessions'])) return null
  return <SidebarTokenBody {...props} />
}

/** One hero card: label, headline figure, and an optional supporting line. */
function StatCard({ label, value, hint, accent, progress }: {
  label: string
  value: string
  hint?: string
  accent?: string
  progress?: number
}) {
  return (
    <div className={css.statCard}>
      <div className={css.statLabel}>{label}</div>
      <div className={css.statValue} style={accent === undefined ? undefined : { color: accent }}>{value}</div>
      {progress === undefined
        ? (hint === undefined ? null : <div className={css.statHint}>{hint}</div>)
        : (
          <div className={css.statProgress}>
            <div className={css.statProgressTrack}>
              <div className={css.statProgressFill} style={{ width: `${progress}%` }} />
            </div>
            {hint === undefined ? null : <div className={css.statHint}>{hint}</div>}
          </div>
        )}
    </div>
  )
}

/** The compact seven-day bar chart: one bar per day, zero-filled. */
function TrendBars({ buckets, t }: { buckets: TrendBucket[]; t: SidebarTokenPanelProps['t'] }) {
  const max = Math.max(1, ...buckets.map((bucket) => bucket.input + bucket.output + bucket.cacheRead + bucket.cacheWrite))
  return (
    <div className={css.trend}>
      <div className={css.trendPlot}>
        {buckets.map((bucket) => {
          const total = bucket.input + bucket.output + bucket.cacheRead + bucket.cacheWrite
          const height = Math.max(2, Math.round((total / max) * 100))
          return (
            <div
              key={bucket.t}
              className={css.trendSlot}
              title={`${bucket.label}: ${formatTokens(total)} ${t('tokens')} · ${bucket.requests} ${t('requests')} · ${formatCostExact(bucket.cost, 4)}`}
            >
              <div className={css.trendBar} style={{ height: `${height}%` }} data-empty={total === 0 ? '' : undefined} />
            </div>
          )
        })}
      </div>
      <div className={css.trendLabels}>
        {buckets.map((bucket) => <span key={bucket.t} className={css.trendLabel}>{bucket.label}</span>)}
      </div>
    </div>
  )
}

/** One budget card: spent against the configured limit, red past the limit. */
function BudgetCard({ label, spent, limit, t }: {
  label: string
  spent: number
  limit: number
  t: SidebarTokenPanelProps['t']
}) {
  const progress = budgetProgress(spent, limit)
  if (progress === null) return null
  const percent = Math.min(100, Math.round(progress.ratio * 100))
  return (
    <div className={progress.over ? css.budgetCardOver : css.budgetCard}>
      <div className={css.budgetHead}>
        <span>{label}</span>
        <span className={css.budgetFigures}>{formatCostExact(spent, 4)} / {formatCostExact(limit, 2)}</span>
      </div>
      <div className={css.budgetTrack}>
        <div className={progress.over ? css.budgetFillOver : css.budgetFill} style={{ width: `${percent}%` }} />
      </div>
      <div className={progress.over ? css.budgetHintOver : css.budgetHint}>
        {progress.over ? t('overBudget') : `${t('remaining')} ${formatCostExact(progress.remaining, 4)}`}
      </div>
    </div>
  )
}

/** One composition row: bucket name, value, and its share of the four buckets. */
function BucketBar({ label, value, share, color }: { label: string; value: number; share: number; color: string }) {
  return (
    <div className={css.bucketRow}>
      <span className={css.bucketLabel}>{label}</span>
      <span className={css.bucketValue}>{formatTokens(value)}</span>
      <span className={css.bucketTrack}>
        <span className={css.bucketFill} style={{ width: `${Math.min(100, Math.round(share * 100))}%`, background: color }} />
      </span>
      <span className={css.bucketShare}>{Math.round(share * 100)}%</span>
    </div>
  )
}

/**
 * Panel body: aggregates the per-session projections, folds the last seven
 * days of per-request records, and renders the dashboard.
 * @param props - global kit, session-open verb, locale.
 * @returns the Token panel page.
 */
function SidebarTokenBody({ useSessions, t, openSession }: SidebarTokenPanelProps) {
  const byId = useSessions((state) => state.byId)
  const totals = useMemo(() => deriveSidebarTotals(byId), [byId])
  const rows = useMemo(() => derivePerSession(byId), [byId])
  const balance = useBalance()
  const budget = useBudget()
  const petEnabled = usePetEnabled()
  const now = useNow()
  const weekRecords = useUsageRecords(byId, '7d', now)
  const todayStart = startOfLocalDay(now)
  const monthStart = startOfLocalMonth(now)
  const weekStart = startOfLocalDay(now - 6 * DAY_MS)
  const today = useMemo(() => usageSummary(weekRecords.filter((record) => record.t >= todayStart)), [weekRecords, todayStart])
  const week = useMemo(() => usageSummary(weekRecords), [weekRecords])
  const trend = useMemo(() => usageTrend(weekRecords, '7d', now), [weekRecords, now])
  // Previous-period baselines for the hero hints: yesterday's same elapsed span
  // and the seven days before the current window. Token counts only, so the
  // comparison does not depend on which pricing table is installed.
  const previousToday = useMemo(
    () => usageSummary(collectRecordsBetween(byId, todayStart - (now - todayStart), todayStart - 1)),
    [byId, todayStart, now],
  )
  const previousWeek = useMemo(
    () => usageSummary(collectRecordsBetween(byId, weekStart - 7 * DAY_MS, weekStart - 1)),
    [byId, weekStart],
  )
  const monthRecords = useMemo(
    () => collectRecordsBetween(byId, monthStart, now),
    [byId, monthStart, now],
  )
  const month = useMemo(() => usageSummary(monthRecords), [monthRecords])

  const input = totals.uncached + totals.cacheRead + totals.cacheWrite
  const realTotal = input + totals.output
  const hasUsage = realTotal > 0
  const cacheHit = input > 0 ? Math.round((totals.cacheRead / input) * 100) : null
  const maxSessionTotal = Math.max(1, ...rows.map((row) => row.total))
  const count = rows.length

  return (
    <div className={css.page} data-token-viewer-panel>
      <header className={css.head}>
        <div className={css.headMain}>
          <div className={css.title}>{t('title')}</div>
          <div className={css.subtitle}>
            {t('cumulative')} {formatTokens(realTotal)} {t('tokens')} · {count} {t('sessions')}
          </div>
        </div>
        <div className={css.headActions}>
          <button
            type="button"
            className={css.petToggle}
            aria-pressed={petEnabled}
            data-pet-toggle
            title={petEnabled ? t('hidePet') : t('showPet')}
            onClick={() => { setPetEnabled(!petEnabled) }}
          >
            {t('pet')}
          </button>
          <BalanceRow balance={balance.state} onRefresh={balance.refresh} warnBelow={budget?.balanceWarnBelow} t={t} />
          {hasUsage && (
            <button type="button" className={css.detailButton} onClick={() => { tokenDetailStore.setOpen(true) }}>
              {t('detail')} →
            </button>
          )}
        </div>
      </header>

      <div className={css.body}>
        <div className={css.content}>
          {hasUsage ? (
            <>
              <section className={css.heroGrid} aria-label={t('overview')}>
                <StatCard
                  label={t('cumulativeUsage')}
                  value={formatTokens(realTotal)}
                  hint={`${totals.sessions} ${t('sessions')}`}
                />
                <StatCard
                  label={t('todayTokens')}
                  value={formatTokens(today.realTotal)}
                  hint={`${t('totalCost')} ${formatCostExact(today.cost, 4)} · ${t('vsPrev')} ${formatDelta(periodDelta(today.realTotal, previousToday.realTotal))}`}
                />
                <StatCard
                  label={t('weekRequests')}
                  value={week.requests.toLocaleString()}
                  hint={`${t('totalCost')} ${formatCostExact(week.cost, 4)} · ${t('vsPrev')} ${formatDelta(periodDelta(week.requests, previousWeek.requests))}`}
                />
                <StatCard
                  label={t('cacheHitRate')}
                  value={`${cacheHit ?? 0}%`}
                  hint={`${t('cacheRead')} ${formatTokens(totals.cacheRead)}`}
                  progress={cacheHit ?? 0}
                />
              </section>

              {budget !== null && (budget.daily > 0 || budget.monthly > 0) && (
                <section className={css.budgetGrid} aria-label={t('budget')}>
                  <BudgetCard label={t('todayBudget')} spent={today.cost} limit={budget.daily} t={t} />
                  <BudgetCard label={t('monthBudget')} spent={month.cost} limit={budget.monthly} t={t} />
                </section>
              )}

              <section className={css.splitGrid}>
                <div className={css.card}>
                  <div className={css.cardHead}>
                    <span>{t('trend7d')}</span>
                    <span className={css.cardHint}>{t('trendExact')}</span>
                  </div>
                  <TrendBars buckets={trend} t={t} />
                </div>
                <div className={css.card}>
                  <div className={css.cardHead}>
                    <span>{t('breakdown')}</span>
                    <span className={css.cardHint}>{t('cumulative')}</span>
                  </div>
                  <div className={css.buckets}>
                    <BucketBar label={t('freshInput')} value={totals.uncached} share={realTotal === 0 ? 0 : totals.uncached / realTotal} color="#3b82f6" />
                    <BucketBar label={t('output')} value={totals.output} share={realTotal === 0 ? 0 : totals.output / realTotal} color="#22c55e" />
                    <BucketBar label={t('cacheWrite')} value={totals.cacheWrite} share={realTotal === 0 ? 0 : totals.cacheWrite / realTotal} color="#f97316" />
                    <BucketBar label={t('cacheRead')} value={totals.cacheRead} share={realTotal === 0 ? 0 : totals.cacheRead / realTotal} color="#a855f7" />
                  </div>
                </div>
              </section>

              <section className={css.card}>
                <div className={css.cardHead}>
                  <span>{t('recentSessions')}</span>
                  <span className={css.cardHint}>{count} {t('sessions')}</span>
                </div>
                <div className={css.table}>
                  <div className={css.tableHead}>
                    <span className={css.colTitle}>{t('byConversation')}</span>
                    <span className={css.colTime}>{t('time')}</span>
                    <span className={css.colNum}>{t('input')}</span>
                    <span className={css.colNum}>{t('output')}</span>
                    <span className={css.colNum}>{t('cost')}</span>
                    <span className={css.colShare}>{t('share')}</span>
                  </div>
                  {rows.map((row) => (
                    <button
                      key={row.id}
                      type="button"
                      className={css.tableRow}
                      title={row.title}
                      onClick={() => { openSession(row.id) }}
                    >
                      <span className={css.colTitle}>{row.title}</span>
                      <span className={css.colTime}>{activityLabel(row.updatedAt, now)}</span>
                      <span className={css.colNum}>{formatTokens(row.input)}</span>
                      <span className={css.colNum}>{formatTokens(row.output)}</span>
                      <span className={css.colNum}>{formatCostExact(row.cost, 4)}</span>
                      <span className={css.colShare}>
                        <span className={css.shareTrack}>
                          <span className={css.shareFill} style={{ width: `${Math.max(2, Math.round((row.total / maxSessionTotal) * 100))}%` }} />
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            </>
          ) : (
            <div className={css.empty}>
              <svg className={css.emptyIcon} viewBox="0 0 48 48" aria-hidden="true">
                <path d="M10 38V27M24 38V14M38 38V21" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                <path d="M7 43h34" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" opacity="0.4" />
              </svg>
              <div className={css.emptyTitle}>{t('noData')}</div>
              <div className={css.emptyHint}>{t('emptyHint')}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export type { TokenKey } from './locales.ts'
