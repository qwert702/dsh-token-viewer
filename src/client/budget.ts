/**
 * Spend budgets for the dashboard. The host reads them from the plugin
 * entry's `Config` (`budget.daily` / `budget.monthly`, CNY) and serves them on
 * `/api/billing/budget`; zero means "no budget", so a card is hidden rather
 * than showing a division by zero.
 */
import { useEffect, useState } from 'react'

/** One profile's configured budgets, in CNY. */
export interface BudgetConfig {
  daily: number
  monthly: number
  /** Warn when the account balance falls below this CNY figure; 0 disables. */
  balanceWarnBelow: number
}

/** Host route serving the configured budgets. */
const BUDGET_URL = '/api/billing/budget'

/** Module-level cache, shared by every surface that renders a budget card. */
let cache: BudgetConfig | null = null

/**
 * Validate the host route's body into a budget config.
 * @param body - parsed JSON body.
 * @returns the config, or null when the route is absent or malformed.
 */
function readBudget(body: unknown): BudgetConfig | null {
  if (body === null || typeof body !== 'object') return null
  const record = body as Record<string, unknown>
  if (record.ok !== true || typeof record.daily !== 'number' || typeof record.monthly !== 'number') return null
  if (!Number.isFinite(record.daily) || !Number.isFinite(record.monthly)) return null
  const warn = typeof record.balanceWarnBelow === 'number' && Number.isFinite(record.balanceWarnBelow)
    ? Math.max(0, record.balanceWarnBelow)
    : 0
  return { daily: Math.max(0, record.daily), monthly: Math.max(0, record.monthly), balanceWarnBelow: warn }
}

/**
 * Clear the module-level cache; used by tests and after a profile config change.
 * @returns nothing.
 */
export function resetBudgetCache(): void {
  cache = null
}

/**
 * Fetch and cache the configured budgets.
 * @returns the config, or null until one lands.
 */
export function fetchBudget(): Promise<BudgetConfig | null> {
  if (cache !== null) return Promise.resolve(cache)
  return fetch(BUDGET_URL)
    .then(async (response) => (response.ok ? readBudget(await response.json().catch(() => null)) : null))
    .catch(() => null)
    .then((value) => {
      if (value !== null) cache = value
      return value
    })
}

/**
 * Subscribe the calling surface to the budget configuration.
 * @returns the budgets, or null while unavailable.
 */
export function useBudget(): BudgetConfig | null {
  const [budget, setBudget] = useState<BudgetConfig | null>(cache)
  useEffect(() => {
    let alive = true
    void fetchBudget().then((value) => {
      if (alive && value !== null) setBudget(value)
    })
    return () => { alive = false }
  }, [])
  return budget
}
