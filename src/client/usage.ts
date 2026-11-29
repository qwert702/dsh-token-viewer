/**
 * Shared usage-data hooks for the Token panel and the statistics drawer.
 *
 * Both surfaces fold the same host `usageLog` projection: the panel shows a
 * cumulative overview plus the last seven days, the drawer shows a selectable
 * range. Keeping the record fold here means they cannot drift apart, and the
 * pricing route is installed once per fold (`usePricingTable`) so every cost
 * is calculated under the same table.
 */
import { useEffect, useMemo, useState } from 'react'
import type { SessionId, SessionSummary } from './types.ts'
import { usePricingTable } from './balance.ts'
import { collectRequestRecords, type RequestRecord, type ResolvedUsageRange, type UsageRange } from './derive.ts'

/** Re-render cadence for the wall-clock-sensitive range boundaries. */
const CLOCK_TICK_MS = 60_000

/**
 * A clock that re-samples on an interval and whenever the page becomes
 * visible again. Range presets resolve against it, so "today" and the trend's
 * bucket count cannot stay frozen at the time the surface first mounted.
 * @param intervalMs - re-sample interval; defaults to one minute.
 * @returns the latest sampled epoch-ms clock.
 */
export function useNow(intervalMs: number = CLOCK_TICK_MS): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const tick = (): void => { setNow(Date.now()) }
    const timer = setInterval(tick, intervalMs)
    const onVisibility = (): void => { if (document.visibilityState === 'visible') tick() }
    document.addEventListener('visibilitychange', onVisibility)
    tick()
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [intervalMs])
  return now
}

/**
 * Fold the session list's per-request records for one range. The pricing
 * route's rows are a dependency: when they land the records re-fold, so every
 * cost switches from the built-in estimate to the live table in place.
 * @param byId - SessionListState.byId snapshot.
 * @param range - selected preset.
 * @param nowMs - clock the range resolves against.
 * @param custom - explicit bounds for the `custom` preset.
 * @returns records with session identity and per-record cost attached.
 */
export function useUsageRecords(
  byId: Readonly<Record<SessionId, SessionSummary | undefined>>,
  range: UsageRange,
  nowMs: number,
  custom?: ResolvedUsageRange,
): RequestRecord[] {
  const pricingRows = usePricingTable()
  return useMemo(
    () => collectRequestRecords(byId, range, nowMs, custom),
    // The pricing rows are not read directly: they are the signal that
    // `setPricingTable` ran, and every record cost must reprice.
    [byId, range, nowMs, custom?.startDate, custom?.endDate, pricingRows],
  )
}
