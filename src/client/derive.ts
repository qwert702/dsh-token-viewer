/**
 * Pure display folds over the token-meter session projections
 * (`tokenUsage` / `contextPressure` / `contextBreakdown`). Nothing here
 * touches the wire or the meter service: the numbers are the host-computed
 * projection values as published to the browser.
 */
import type {
  ContextBreakdownProjection,
  ContextPressureProjection,
  TokenUsageProjection,
} from '@deepseek-ai/dsh-token-meter/client'
import type { SessionId, SessionSummary, WorkspaceId, WorkspaceView } from './types.ts'

/**
 * Compact token count: 517 / 12.2K / 517K / 1.2M (one decimal under three digits).
 * @param n - token count.
 * @returns display string.
 */
export function formatTokens(n: number): string {
  const scaled = (v: number): string => v >= 100 ? String(Math.round(v)) : String(Math.round(v * 10) / 10)
  if (n < 1e3) return String(n)
  if (n < 1e6) return `${scaled(n / 1e3)}K`
  return `${scaled(n / 1e6)}M`
}

/**
 * Sum the three disjoint prompt-side billing buckets.
 * @param usage - the session's token-usage projection value.
 * @returns billed input tokens.
 */
export function billedInputTokens(usage: TokenUsageProjection): number {
  return usage.uncachedInputTokens + usage.cacheReadTokens + usage.cacheWriteTokens
}

/**
 * Cache-hit share of prompt-side input over the whole durable log.
 * @param usage - the session's token-usage projection value.
 * @returns rounded integer percent, or null when no input was billed.
 */
export function cacheHitPercent(usage: TokenUsageProjection): number | null {
  const input = billedInputTokens(usage)
  return input === 0 ? null : Math.round((usage.cacheReadTokens / input) * 100)
}

/** Approximate context occupancy for the status display. */
export interface ContextOccupancy {
  /** Rounded percent, upper-clamped at 100. */
  percent: number
  /** Numerator: provider sample carried forward over surface movement. */
  usedTokens: number
  /** Denominator: newest known route capacity. */
  contextWindow: number
}

/**
 * Approximate context occupancy. The numerator is `projectedTokens` (the
 * provider sample carried forward over the surface's movement since, so
 * compaction shows immediately), falling back to the bare `pressureTokens`
 * sample; denominator is the newest known route capacity. This is a
 * user-facing reference figure, not a billing or gating input (see the
 * token-meter README).
 * @param pressure - the session's context-pressure projection value.
 * @returns occupancy with its numerator and denominator, or null until both are known.
 */
export function contextOccupancy(pressure: ContextPressureProjection | null | undefined): ContextOccupancy | null {
  if (pressure === undefined || pressure === null) return null
  const usedTokens = pressure.projectedTokens ?? pressure.pressureTokens
  if (usedTokens === undefined || pressure.contextWindow === undefined) return null
  return {
    percent: Math.min(100, Math.round((usedTokens / pressure.contextWindow) * 100)),
    usedTokens,
    contextWindow: pressure.contextWindow,
  }
}

/** One display snapshot for the composer-dock strip. */
export interface TokenDockView {
  /** Billed input: uncached + cache read + cache write. */
  input: number
  uncached: number
  cacheRead: number
  cacheWrite: number
  output: number
  /** Rounded cache-hit percent, or null when no input was billed. */
  cacheHit: number | null
  /** Context occupancy, or null until both numerator and capacity are known. */
  occupancy: ContextOccupancy | null
  /** Context-breakdown projection value, reserved for tooltip detail. */
  breakdown?: ContextBreakdownProjection | null
}

/**
 * Fold the three token-meter projections into one display snapshot.
 * @param usage - tokenUsage projection value (undefined before any usage).
 * @param pressure - contextPressure projection value.
 * @param breakdown - contextBreakdown projection value (reserved for tooltip detail).
 * @returns display snapshot, or null when there is nothing to show.
 */
export function deriveTokenView(
  usage: TokenUsageProjection | null | undefined,
  pressure: ContextPressureProjection | null | undefined,
  breakdown: ContextBreakdownProjection | null | undefined,
): TokenDockView | null {
  if (usage === undefined || usage === null) return null
  const input = billedInputTokens(usage)
  if (input <= 0 && usage.outputTokens <= 0) return null
  return {
    input,
    uncached: usage.uncachedInputTokens,
    cacheRead: usage.cacheReadTokens,
    cacheWrite: usage.cacheWriteTokens,
    output: usage.outputTokens,
    cacheHit: cacheHitPercent(usage),
    occupancy: contextOccupancy(pressure),
    breakdown,
  }
}

/** Aggregate token consumption across every session row. */
export interface SidebarTokenTotals {
  uncached: number
  cacheRead: number
  cacheWrite: number
  output: number
  /** Number of sessions that reported usage. */
  sessions: number
}

/**
 * Aggregate `tokenUsage` across every session row's projection values.
 * @param byId - SessionListState.byId snapshot.
 * @param sinceMs - optional lower bound on last activity (0 = all sessions).
 * @returns summed buckets and the number of sessions that reported usage.
 */
export function deriveSidebarTotals(byId: Readonly<Record<SessionId, SessionSummary | undefined>>, sinceMs = 0): SidebarTokenTotals {
  let uncached = 0
  let cacheRead = 0
  let cacheWrite = 0
  let output = 0
  let sessions = 0
  for (const key of Object.keys(byId)) {
    const summary = byId[key as SessionId]
    if (summary === undefined) continue
    if (sinceMs > 0 && summary.updatedAt < sinceMs) continue
    const usage = summary.projectionValues?.tokenUsage
    if (usage === undefined || usage === null) continue
    uncached += usage.uncachedInputTokens
    cacheRead += usage.cacheReadTokens
    cacheWrite += usage.cacheWriteTokens
    output += usage.outputTokens
    sessions += 1
  }
  return { uncached, cacheRead, cacheWrite, output, sessions }
}

/** One per-conversation row in the sidebar's expandable list. */
export interface PerSessionRow {
  id: SessionId
  /** Human-facing label: durable title, project basename, then session id. */
  title: string
  /** Billed input tokens (uncached + cache read + cache write). */
  input: number
  output: number
  /** Cache-read tokens (the log table's cache column). */
  cacheRead: number
  /** Billed input + output; the list sorts by this descending. */
  total: number
  /** Estimated cost (CNY) under the default DeepSeek prices. */
  cost: number
  /** Last activity timestamp, used by the detail panel's time-range filter. */
  updatedAt: number
}

/**
 * Per-session rows for the expandable list: one row per session that reported
 * usage, ordered by total consumption (highest first).
 * @param byId - SessionListState.byId snapshot.
 * @param sinceMs - optional lower bound on last activity (0 = all sessions).
 * @returns rows with display title and billed input/output totals.
 */
export function derivePerSession(byId: Readonly<Record<SessionId, SessionSummary | undefined>>, sinceMs = 0): PerSessionRow[] {
  const rows: PerSessionRow[] = []
  for (const key of Object.keys(byId)) {
    const summary = byId[key as SessionId]
    if (summary === undefined) continue
    if (sinceMs > 0 && summary.updatedAt < sinceMs) continue
    const usage = summary.projectionValues?.tokenUsage
    if (usage === undefined || usage === null) continue
    const input = usage.uncachedInputTokens + usage.cacheReadTokens + usage.cacheWriteTokens
    const output = usage.outputTokens
    if (input <= 0 && output <= 0) continue
    // Prefer the per-model buckets: each model bills under its own active
    // list price at the session's last activity, instead of every session
    // flattening to the Flash off-peak row. Sessions without modelUsage keep
    // the flat fallback.
    let cost = estimateCost(usage)
    const byModel = summary.projectionValues?.modelUsage?.byModel
    if (byModel !== undefined) {
      let summed = 0
      let priced = false
      for (const [model, buckets] of Object.entries(byModel)) {
        summed += estimateRequestCost(buckets, model, summary.updatedAt)
        priced = true
      }
      if (priced) cost = summed
    }
    rows.push({
      id: summary.id,
      title: summary.displayTitle,
      input,
      output,
      cacheRead: usage.cacheReadTokens,
      total: input + output,
      cost,
      updatedAt: summary.updatedAt,
    })
  }
  rows.sort((a, b) => b.total - a.total)
  return rows
}

/** DeepSeek per-million-token prices in CNY (provider list price for v4-flash). */
export interface TokenPrices {
  /** Uncached input price per 1M tokens. */
  inputPerM: number
  outputPerM: number
  /** Cache-hit (read) price per 1M tokens. */
  cacheReadPerM: number
  cacheWritePerM: number
}

/** One model's per-million-token prices for one tier. */
export type TierPrices = TokenPrices

/** One model's off-peak (standard) and peak price rows, CNY per 1M tokens. */
export interface ModelPricing {
  offPeak: TierPrices
  peak: TierPrices
}

/**
 * Built-in fallback pricing (provider v4 list prices, CNY per 1M tokens), the
 * client mirror of the host's PRICING_FALLBACK. The host pricing route is
 * preferred — setPricingTable() replaces this table when its response lands —
 * so an unreachable route degrades to these rows, never to invented prices.
 */
export const MODEL_PRICING_FALLBACK: Record<string, ModelPricing> = {
  'deepseek-v4-flash': {
    offPeak: { inputPerM: 1.5, outputPerM: 4.5, cacheReadPerM: 0.05, cacheWritePerM: 1.5 },
    peak: { inputPerM: 3, outputPerM: 9, cacheReadPerM: 0.1, cacheWritePerM: 3 },
  },
  'deepseek-v4-pro': {
    offPeak: { inputPerM: 4.5, outputPerM: 13.5, cacheReadPerM: 0.15, cacheWritePerM: 4.5 },
    peak: { inputPerM: 9, outputPerM: 27, cacheReadPerM: 0.3, cacheWritePerM: 9 },
  },
}

/** Flash off-peak, the conservative fallback tier for unknown models. */
const FLASH_OFF_PEAK: TokenPrices = MODEL_PRICING_FALLBACK['deepseek-v4-flash'].offPeak

/** Default prices: DeepSeek v4-flash, CNY per 1M tokens. */
export const DEFAULT_TOKEN_PRICES: TokenPrices = FLASH_OFF_PEAK

/** Active pricing table: the host route's rows once fetched, fallback before. */
let pricingTable: Record<string, ModelPricing> = MODEL_PRICING_FALLBACK

/**
 * Install the host pricing route's rows as the active table. Invalid or empty
 * responses leave the previous table in place, so a bad payload can never
 * zero out billing.
 * @param rows - pricing rows keyed by canonical model id.
 */
export function setPricingTable(rows: Record<string, ModelPricing> | null | undefined): void {
  if (rows === null || rows === undefined || typeof rows !== 'object') return
  const valid = Object.entries(rows).filter(([, row]) => {
    return row !== null && typeof row === 'object'
      && isFinitePrice(row.offPeak) && isFinitePrice(row.peak)
  })
  if (valid.length === 0) return
  pricingTable = Object.fromEntries(valid)
}

/** Whether every bucket of a price row is a finite non-negative number. */
function isFinitePrice(p: unknown): p is TokenPrices {
  return p !== null && typeof p === 'object'
    && [p.inputPerM, p.outputPerM, p.cacheReadPerM, p.cacheWritePerM]
      .every((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0)
}

/** The provider's Beijing peak windows: 09:00–12:00 and 14:00–18:00. */
const PEAK_WINDOWS_BJT: Array<[number, number]> = [
  [9 * 3600 * 1000, 12 * 3600 * 1000],
  [14 * 3600 * 1000, 18 * 3600 * 1000],
]

/**
 * Whether a request's commit time falls in a Beijing peak window. Peak tier
 * doubles the off-peak rates, so the window split is what makes the estimate
 * match the provider's invoice.
 * @param t - request commit time, epoch ms (any zone; converted to UTC+8).
 * @returns true inside a peak window.
 */
export function isPeakHour(t: number): boolean {
  const bjt = (((t + 8 * 3600 * 1000) % 86400000) + 86400000) % 86400000
  return PEAK_WINDOWS_BJT.some(([start, end]) => bjt >= start && bjt < end)
}

/**
 * Resolve one request's per-bucket prices: the longest pricing-table key the
 * model id starts with (versioned ids match their base row), tiered by the
 * commit time's Beijing peak window. Unknown models fall back to the
 * V4-Flash off-peak table regardless of time — a conservative estimate beats
 * inventing a peak surcharge for a model we cannot price.
 * @param model - the request's model id.
 * @param t - the request's commit time, epoch ms.
 * @returns per-million-token prices for the four buckets.
 */
export function pricesForModel(model: string, t: number): TokenPrices {
  const id = model.toLowerCase()
  let best: string | null = null
  for (const key of Object.keys(pricingTable)) {
    if (id.startsWith(key.toLowerCase()) && (best === null || key.length > best.length)) best = key
  }
  if (best === null) return FLASH_OFF_PEAK
  return isPeakHour(t) ? pricingTable[best].peak : pricingTable[best].offPeak
}

/**
 * Price one per-request record under its own model's list prices at its own
 * commit time — the CC Switch per-request calculator, DeepSeek edition.
 * @param usage - the request's four token buckets.
 * @param model - the request's model id.
 * @param t - the request's commit time, epoch ms.
 * @returns estimated cost in CNY.
 */
export function estimateRequestCost(
  usage: Pick<TokenUsageProjection, 'uncachedInputTokens' | 'outputTokens' | 'cacheReadTokens' | 'cacheWriteTokens'>,
  model: string,
  t: number,
): number {
  return estimateCost(usage, pricesForModel(model, t))
}

/**
 * Estimate cost (CNY) from one usage bucket under the given prices. Each
 * bucket bills exactly once: cache writes at their own price (defaults to the
 * input price, matching DeepSeek's list pricing for cache misses), not again
 * at the uncached input price.
 * @param usage - a token-usage projection value.
 * @param prices - per-million-token prices (defaults to DeepSeek v4-flash).
 * @returns estimated cost in CNY.
 */
export function estimateCost(usage: TokenUsageProjection, prices: TokenPrices = DEFAULT_TOKEN_PRICES): number {
  return usage.uncachedInputTokens / 1e6 * prices.inputPerM
    + usage.outputTokens / 1e6 * prices.outputPerM
    + usage.cacheReadTokens / 1e6 * prices.cacheReadPerM
    + usage.cacheWriteTokens / 1e6 * prices.cacheWritePerM
}

/**
 * Compact CNY cost: two decimals at and above ¥0.01, four below.
 * @param value - cost in CNY.
 * @returns display string with the ¥ symbol.
 */
export function formatCost(value: number): string {
  const n = Number(value)
  if (!Number.isFinite(n)) return '¥—'
  return n >= 0.01 ? `¥${n.toFixed(2)}` : `¥${n.toFixed(4)}`
}

// --------------------------------------------------------------------------------
// CC Switch statistics method: aggregates fold per-request usage records (the
// host `usageLog` projection), never cumulative session totals, so every
// figure below is exact — time bucketing uses each request's own commit time,
// ranges cut on true request time, and cost is the four per-bucket prices
// summed once per request (CC Switch's Claude-semantics calculator).
// --------------------------------------------------------------------------------

/** One per-request usage record, the client mirror of the host usageLog entry. */
export interface UsageLogEntry {
  /** Commit time (the assistant/message event's `time`, epoch ms). */
  t: number
  /** Model the request ran under. */
  m: string
  /** Fresh (uncached) input tokens. */
  i: number
  /** Output tokens. */
  o: number
  /** Cache-read tokens. */
  r: number
  /** Cache-write tokens. */
  w: number
}

/** The usageLog session projection value: one entry per reported assistant step. */
export interface UsageLogProjection {
  entries: UsageLogEntry[]
}

declare module '@deepseek-ai/dsh-session-projection/types' {
  interface SessionProjectionMap {
    /** Per-request usage log for the CC Switch-style statistics (host half). */
    usageLog: UsageLogProjection
  }
}

/** One billed request carrying its session identity and per-record cost. */
export interface RequestRecord {
  sessionId: SessionId
  sessionTitle: string
  model: string
  t: number
  /** Fresh (uncached) input tokens. */
  i: number
  o: number
  r: number
  w: number
  /** Four-bucket estimated cost (CNY) under the default prices. */
  cost: number
}

/** Milliseconds in one day. */
const DAY_MS = 24 * 60 * 60 * 1000

/** CC Switch range presets plus the drawer's custom start/end window. */
export type UsageRange = 'today' | '7d' | '14d' | '30d' | 'all' | 'custom'

/** Resolved range bounds in epoch ms. */
export interface ResolvedUsageRange {
  startDate: number
  endDate: number
}

/**
 * Local midnight of the day containing `ms`.
 * @param ms - any epoch-ms instant.
 * @returns the containing day's local 00:00 in epoch ms.
 */
export function startOfLocalDay(ms: number): number {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

/**
 * Local first-of-month midnight for a month-to-date budget.
 * @param ms - any epoch-ms instant.
 * @returns the containing month's local day-1 00:00 in epoch ms.
 */
export function startOfLocalMonth(ms: number): number {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime()
}

/**
 * Resolve a preset to concrete bounds, exactly as CC Switch does: `today`
 * spans local midnight to now, the N-day presets start at the local midnight
 * of (N − 1) days back (so `7d` is seven calendar days including today), and
 * `all` has no lower bound.
 * @param range - selected preset.
 * @param nowMs - clock the range resolves against.
 * @param custom - explicit bounds for the `custom` preset.
 * @returns inclusive start (0 for all) and exclusive end in epoch ms.
 */
export function resolveUsageRange(
  range: UsageRange,
  nowMs: number = Date.now(),
  custom?: ResolvedUsageRange,
): ResolvedUsageRange {
  if (range === 'custom') {
    return custom === undefined ? { startDate: startOfLocalDay(nowMs), endDate: nowMs } : { ...custom }
  }
  if (range === 'today') return { startDate: startOfLocalDay(nowMs), endDate: nowMs }
  if (range !== 'all') {
    const days = range === '7d' ? 7 : range === '14d' ? 14 : 30
    return { startDate: startOfLocalDay(nowMs - (days - 1) * DAY_MS), endDate: nowMs }
  }
  return { startDate: 0, endDate: nowMs }
}

/**
 * Collect every session's per-request records inside one concrete window. A
 * Session without usageLog entries falls back to one synthesized record at its
 * last activity, modeled from its cumulative tokenUsage and its modelUsage
 * model — the numbers stay approximate only for that legacy tail. The fallback
 * is judged per Session, so a logged Session never hides an unlogged one.
 * @param byId - SessionListState.byId snapshot.
 * @param startDate - inclusive lower bound, epoch ms.
 * @param endDate - inclusive upper bound, epoch ms.
 * @returns records with session identity, bucketed cost attached.
 */
export function collectRecordsBetween(
  byId: Readonly<Record<SessionId, SessionSummary | undefined>>,
  startDate: number,
  endDate: number,
): RequestRecord[] {
  const inRange = (t: number): boolean => t >= startDate && t <= endDate
  const summaries: SessionSummary[] = []
  for (const key of Object.keys(byId)) {
    const summary = byId[key as SessionId]
    if (summary !== undefined) summaries.push(summary)
  }
  const records: RequestRecord[] = []
  const push = (summary: SessionSummary, entry: UsageLogEntry): void => {
    records.push({
      sessionId: summary.id,
      sessionTitle: summary.displayTitle,
      model: entry.m,
      t: entry.t,
      i: entry.i,
      o: entry.o,
      r: entry.r,
      w: entry.w,
      cost: estimateRequestCost(
        { uncachedInputTokens: entry.i, outputTokens: entry.o, cacheReadTokens: entry.r, cacheWriteTokens: entry.w },
        entry.m, entry.t,
      ),
    })
  }
  for (const summary of summaries) {
    const entries = summary.projectionValues?.usageLog?.entries ?? []
    if (entries.length > 0) {
      // Entries append in commit order: when the newest one predates the
      // window, the whole log does, so skip the scan (the panel's previous-
      // period baselines run this fold every minute).
      if (entries[entries.length - 1].t < startDate) continue
      for (const entry of entries) {
        if (inRange(entry.t)) push(summary, entry)
      }
      continue
    }
    // Per-session legacy tail: a Session without a usageLog (opened before the
    // projection existed, or never materialized) falls back to one synthesized
    // record at its last activity, modeled from its cumulative tokenUsage and
    // its single modelUsage model. Judged per Session, so one logged Session
    // no longer hides every unlogged one.
    const usage = summary.projectionValues?.tokenUsage
    if (usage === undefined || usage === null) continue
    if (usage.uncachedInputTokens + usage.cacheReadTokens + usage.cacheWriteTokens + usage.outputTokens <= 0) continue
    const models = Object.keys(summary.projectionValues?.modelUsage?.byModel ?? {})
    const entry: UsageLogEntry = {
      t: summary.updatedAt,
      m: models.length === 1 ? models[0] : '',
      i: usage.uncachedInputTokens,
      o: usage.outputTokens,
      r: usage.cacheReadTokens,
      w: usage.cacheWriteTokens,
    }
    if (inRange(entry.t)) push(summary, entry)
  }
  return records
}

/**
 * Collect every session's per-request records within a preset. Resolves the
 * preset to concrete bounds and delegates to {@link collectRecordsBetween}.
 * @param byId - SessionListState.byId snapshot.
 * @param range - selected preset.
 * @param nowMs - clock the range resolves against.
 * @returns records with session identity, bucketed cost attached.
 */
export function collectRequestRecords(
  byId: Readonly<Record<SessionId, SessionSummary | undefined>>,
  range: UsageRange,
  nowMs: number = Date.now(),
  custom?: ResolvedUsageRange,
): RequestRecord[] {
  const { startDate, endDate } = resolveUsageRange(range, nowMs, custom)
  return collectRecordsBetween(byId, startDate, endDate)
}

/** CC Switch's UsageSummary: headline figures over a set of requests. */
export interface UsageSummary {
  requests: number
  cost: number
  /** Fresh (uncached) input tokens. */
  input: number
  output: number
  cacheWrite: number
  cacheRead: number
  /** input + output + cacheWrite + cacheRead — everything the model processed. */
  realTotal: number
  /** cacheRead / (input + cacheWrite + cacheRead), 0–1; 0 when nothing cacheable. */
  cacheHitRate: number
}

/**
 * Fold records into the CC Switch summary: realTotal counts all four buckets,
 * the hit rate denominates on the cacheable input side only.
 * @param records - per-request records in the range.
 * @returns the summary figures.
 */
export function usageSummary(records: readonly RequestRecord[]): UsageSummary {
  let requests = 0
  let cost = 0
  let input = 0
  let output = 0
  let cacheWrite = 0
  let cacheRead = 0
  for (const record of records) {
    requests += 1
    cost += record.cost
    input += record.i
    output += record.o
    cacheWrite += record.w
    cacheRead += record.r
  }
  const cacheable = input + cacheWrite + cacheRead
  return {
    requests,
    cost,
    input,
    output,
    cacheWrite,
    cacheRead,
    realTotal: input + output + cacheWrite + cacheRead,
    cacheHitRate: cacheable > 0 ? cacheRead / cacheable : 0,
  }
}

/**
 * Relative change between two period totals, as a ratio (0.124 = +12.4%).
 * Returns null when the previous period has no base to compare against, so a
 * first-ever day never renders a meaningless +∞%.
 * @param current - current period figure.
 * @param previous - previous period figure.
 * @returns the ratio, or null when uncomparable.
 */
export function periodDelta(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous <= 0) return null
  return (current - previous) / previous
}

/** One budget's progress against a limit. */
export interface BudgetProgress {
  /** spent / limit, uncapped so an overrun renders past the bar. */
  ratio: number
  /** Whether the spent figure exceeds the limit. */
  over: boolean
  /** max(0, limit − spent), in CNY. */
  remaining: number
}

/**
 * Compare a spent amount against a configured budget. A zero or non-finite
 * limit means "no budget", so callers hide the card instead of dividing by 0.
 * @param spent - cost accumulated in the budget period, CNY.
 * @param limit - configured limit, CNY (0 disables).
 * @returns the progress, or null when no budget is configured.
 */
export function budgetProgress(spent: number, limit: number): BudgetProgress | null {
  if (!Number.isFinite(limit) || limit <= 0 || !Number.isFinite(spent)) return null
  return {
    ratio: Math.max(0, spent / limit),
    over: spent > limit,
    remaining: Math.max(0, limit - spent),
  }
}

/** One trend bucket: hourly for the day preset, daily otherwise. */
export interface TrendBucket {
  /** Bucket start, epoch ms. */
  t: number
  /** `HH:00` for hourly buckets, `M/D` for daily ones. */
  label: string
  requests: number
  cost: number
  input: number
  output: number
  cacheWrite: number
  cacheRead: number
  /** input + output (CC Switch's total_tokens column). */
  total: number
}

/** One bucket plan: fixed-width buckets or calendar-month buckets. */
interface TrendPlan {
  /** Bucket width in ms; ignored when `monthly` is true. */
  ms: number
  /** Whether buckets step by calendar month instead of a fixed width. */
  monthly: boolean
  /** `HH:00`, `M/D`, or `YYYY/M` depending on the chosen granularity. */
  label: (d: Date) => string
}

/** Upper bound on materialized buckets, so an "all" range stays renderable. */
const MAX_TREND_BUCKETS = 400

/**
 * Pick the bucket granularity from the range's span: hours for a day or two,
 * days for short lookbacks, weeks for a few months, calendar months beyond.
 * This is what keeps the `all` preset from materializing one bucket per day
 * since 1970 (about 20k SVG nodes).
 * @param from - inclusive range start.
 * @param to - inclusive range end.
 * @returns the plan for this span.
 */
function trendPlanFor(from: number, to: number): TrendPlan {
  const span = Math.max(1, to - from)
  const pad = (n: number): string => String(n).padStart(2, '0')
  if (span <= 2 * DAY_MS) return { ms: 60 * 60 * 1000, monthly: false, label: (d) => `${pad(d.getHours())}:00` }
  if (span <= 45 * DAY_MS) return { ms: DAY_MS, monthly: false, label: (d) => `${d.getMonth() + 1}/${d.getDate()}` }
  if (span <= 400 * DAY_MS) return { ms: 7 * DAY_MS, monthly: false, label: (d) => `${d.getMonth() + 1}/${d.getDate()}` }
  return { ms: 0, monthly: true, label: (d) => `${d.getFullYear()}/${d.getMonth() + 1}` }
}

/**
 * Index of the bucket containing `t`, given ascending bucket starts. The last
 * bucket absorbs anything at or past the final start (the range's tail).
 * @param starts - ascending bucket start timestamps.
 * @param t - record commit time.
 * @returns the bucket index.
 */
function bucketIndexAt(starts: readonly number[], t: number): number {
  let lo = 0
  let hi = starts.length - 1
  while (lo < hi) {
    const mid = Math.floor((lo + hi + 1) / 2)
    if (starts[mid] <= t) lo = mid
    else hi = mid - 1
  }
  return lo
}

/**
 * CC Switch usage trend: requests bucketed by their own commit time, with
 * every bucket in the range materialized and empty ones zero-filled so gaps
 * show as real gaps. Granularity adapts to the span (hour/day/week/month), so
 * the `all` preset starts at the earliest record instead of 1970 and never
 * materializes more than {@link MAX_TREND_BUCKETS} buckets.
 * @param records - per-request records.
 * @param range - selected preset.
 * @param nowMs - clock the range resolves against.
 * @returns the range's buckets in ascending time order.
 */
export function usageTrend(
  records: readonly RequestRecord[],
  range: UsageRange,
  nowMs: number = Date.now(),
  custom?: ResolvedUsageRange,
): TrendBucket[] {
  const { startDate, endDate } = resolveUsageRange(range, nowMs, custom)
  // `all` has no meaningful lower bound: anchor it at the earliest record (or
  // at `endDate` when nothing billed), floored to local midnight.
  let from = startDate
  if (range === 'all') {
    let earliest = endDate
    for (const record of records) if (record.t < earliest) earliest = record.t
    from = startOfLocalDay(earliest)
  }
  const plan = trendPlanFor(from, endDate)
  const starts: number[] = []
  if (plan.monthly) {
    const cursor = new Date(from)
    cursor.setDate(1)
    cursor.setHours(0, 0, 0, 0)
    while (cursor.getTime() <= endDate && starts.length < MAX_TREND_BUCKETS) {
      starts.push(cursor.getTime())
      cursor.setMonth(cursor.getMonth() + 1)
    }
  } else {
    for (let t = from; t <= endDate && starts.length < MAX_TREND_BUCKETS; t += plan.ms) starts.push(t)
  }
  if (starts.length === 0) starts.push(from)
  const buckets: TrendBucket[] = starts.map((t) => ({
    t,
    label: plan.label(new Date(t)),
    requests: 0,
    cost: 0,
    input: 0,
    output: 0,
    cacheWrite: 0,
    cacheRead: 0,
    total: 0,
  }))
  for (const record of records) {
    if (record.t < from || record.t > endDate) continue
    const bucket = buckets[bucketIndexAt(starts, record.t)]
    bucket.requests += 1
    bucket.cost += record.cost
    bucket.input += record.i
    bucket.output += record.o
    bucket.cacheWrite += record.w
    bucket.cacheRead += record.r
    bucket.total = bucket.input + bucket.output
  }
  return buckets
}

/** One row of the model-statistics table. */
export interface ModelStatRow {
  model: string
  requests: number
  /** Fresh input + output (CC Switch's total_tokens column). */
  totalTokens: number
  cost: number
  /** cost / requests (CC Switch shows six decimals). */
  avgCost: number
}

/**
 * Per-model rows in CC Switch's shape: request count, fresh-input-plus-output
 * tokens, total and average cost, ordered by total cost descending.
 * @param records - per-request records in the range.
 * @returns one row per model that billed in the range.
 */
export function modelStats(records: readonly RequestRecord[]): ModelStatRow[] {
  const acc = new Map<string, ModelStatRow>()
  for (const record of records) {
    const model = record.model === '' ? '—' : record.model
    const prev = acc.get(model)
    const next = prev ?? { model, requests: 0, totalTokens: 0, cost: 0, avgCost: 0 }
    next.requests += 1
    next.totalTokens += record.i + record.o
    next.cost += record.cost
    acc.set(model, next)
  }
  const rows = [...acc.values()]
  for (const row of rows) row.avgCost = row.requests > 0 ? row.cost / row.requests : 0
  rows.sort((a, b) => b.cost - a.cost)
  return rows
}

/** One row of the project (workspace) statistics table. */
export interface ProjectStatRow {
  id: WorkspaceId
  title: string
  requests: number
  input: number
  output: number
  cacheWrite: number
  cacheRead: number
  cost: number
}

/** Stable pseudo-id for records outside every workspace. */
const UNGROUPED_RECORDS_ID = 'ungrouped' as WorkspaceId

/**
 * Per-workspace rows folded from per-request records, in workspace order with
 * an `ungrouped` row trailing for sessions that belong to no workspace.
 * @param workspaces - WorkspaceListState.items snapshot (host order).
 * @param records - per-request records in the range.
 * @returns rows with per-workspace requests, token buckets, and cost.
 */
export function projectStats(workspaces: readonly WorkspaceView[], records: readonly RequestRecord[]): ProjectStatRow[] {
  const rows: ProjectStatRow[] = []
  const bySession = new Map<SessionId, ProjectStatRow>()
  for (const workspace of workspaces) {
    const row: ProjectStatRow = { id: workspace.workspaceId, title: workspace.title || workspace.workspaceId, requests: 0, input: 0, output: 0, cacheWrite: 0, cacheRead: 0, cost: 0 }
    rows.push(row)
    for (const id of workspace.sessionIds) bySession.set(id, row)
  }
  const ungrouped: ProjectStatRow = { id: UNGROUPED_RECORDS_ID, title: 'ungrouped', requests: 0, input: 0, output: 0, cacheWrite: 0, cacheRead: 0, cost: 0 }
  for (const record of records) {
    const row = bySession.get(record.sessionId) ?? ungrouped
    row.requests += 1
    row.input += record.i
    row.output += record.o
    row.cacheWrite += record.w
    row.cacheRead += record.r
    row.cost += record.cost
  }
  if (ungrouped.requests > 0) rows.push(ungrouped)
  return rows.filter((row) => row.requests > 0)
}

/**
 * Request-log rows: every record in the range, newest first (CC Switch orders
 * by created_at descending).
 * @param records - per-request records in the range.
 * @returns records sorted by commit time descending.
 */
export function requestLogRows(records: readonly RequestRecord[]): RequestRecord[] {
  return [...records].sort((a, b) => b.t - a.t)
}

/**
 * CC Switch's compact token count. Chinese locale renders 万/亿 magnitudes;
 * the default renders K/M/B. `decimals` is 1 for card sub-figures and 2 for
 * the hero's precise chip.
 * @param value - token count.
 * @param zh - whether the active locale renders Chinese magnitudes.
 * @param decimals - fractional digits on the magnitude.
 * @returns the compact display string, `0` for non-positive values.
 */
export function formatTokensShort(value: number, zh: boolean, decimals: 1 | 2 = 1): string {
  if (!Number.isFinite(value) || value <= 0) return '0'
  if (zh) {
    if (value >= 1e8) return `${(value / 1e8).toFixed(2)} 亿`
    if (value >= 1e4) return `${(value / 1e4).toFixed(decimals)} 万`
    return String(value)
  }
  if (value >= 1e9) return `${(value / 1e9).toFixed(2)}B`
  if (value >= 1e6) return `${(value / 1e6).toFixed(2)}M`
  if (value >= 1e3) return `${(value / 1e3).toFixed(decimals)}K`
  return String(value)
}

/**
 * Fixed-decimal cost for the CC Switch tables: totals render four decimals,
 * per-request averages six.
 * @param value - cost in CNY.
 * @param digits - fractional digits.
 * @returns the ¥-prefixed string, `¥--` for non-finite values.
 */
export function formatCostExact(value: number, digits: number): string {
  const n = Number(value)
  return Number.isFinite(n) ? `¥${n.toFixed(digits)}` : '¥--'
}

/**
 * Currency symbol for the balance row; falls back to the ISO code.
 * @param currency - ISO 4217 code from the provider.
 * @returns display symbol.
 */
export function currencySymbol(currency: string | null | undefined): string {
  if (currency === 'CNY') return '¥'
  if (currency === 'USD') return '$'
  if (currency === 'EUR') return '€'
  return currency === null || currency === undefined ? '' : `${currency} `
}

/**
 * Two-decimal money formatting for balance figures.
 * @param value - balance amount (the provider returns strings).
 * @returns fixed two-decimal string, or an em dash for null/undefined/non-finite
 * values (Number(null) is 0, which would render a balance that does not exist).
 */
export function formatMoney(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return '—'
  const n = Number(value)
  return Number.isFinite(n) ? n.toFixed(2) : '—'
}

/** Per-model usage buckets folded host-side from the session log. */
export interface ModelUsageBuckets {
  uncachedInputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  /** Number of assistant steps reported under this model. */
  requests: number
}

/** The modelUsage session projection value: one bucket row per model id. */
export interface ModelUsageProjection {
  byModel: Record<string, ModelUsageBuckets>
}

declare module '@deepseek-ai/dsh-session-projection/types' {
  interface SessionProjectionMap {
    /** Per-model consumption folded from assistant usage (host half). */
    modelUsage: ModelUsageProjection
  }
}
