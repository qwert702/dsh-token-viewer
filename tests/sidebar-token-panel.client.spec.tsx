// @vitest-environment jsdom
/**
 * SidebarTokenPanel + BalanceRow: the full-height Token dashboard reached
 * from the sidebar's panel row — the balance row (fetched through the host
 * proxy), the cumulative hero cards, the seven-day trend and composition
 * cards, the per-conversation table with open-on-click, and the empty state.
 * Derive helpers are covered directly for the sort/filter and currency
 * branches.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { makeTranslate } from '@deepseek-ai/dsh-client-test-runtime'
import type { SessionId } from '../src/client/types.ts'
import type { SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import { BalanceChip } from '../src/client/BalanceChip.tsx'
import { BalanceRow } from '../src/client/BalanceRow.tsx'
import { SidebarTokenPanel } from '../src/client/SidebarTokenPanel.tsx'
import { resetBudgetCache } from '../src/client/budget.ts'
import { getPetEnabled, setPetEnabled } from '../src/client/plugins/pet/visibility.ts'
import { currencySymbol, derivePerSession, formatMoney } from '../src/client/derive.ts'
import { tokenDetailStore } from '../src/client/token-detail-store.ts'
import { zh } from '../src/client/locales.ts'

const t: Parameters<typeof SidebarTokenPanel>[0]['t'] = makeTranslate(zh)

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  resetBudgetCache()
  setPetEnabled(true)
})

const sid = (k: string): SessionId => k as SessionId

function makeSummary(id: string, usage: { uncached: number; output: number; cacheRead: number; cacheWrite: number } | undefined): SessionSummary {
  return {
    id: sid(id),
    displayTitle: `会话${id.toUpperCase()}`,
    updatedAt: 1,
    projectionValues: usage === undefined ? {} : {
      tokenUsage: {
        uncachedInputTokens: usage.uncached,
        outputTokens: usage.output,
        cacheReadTokens: usage.cacheRead,
        cacheWriteTokens: usage.cacheWrite,
      },
    },
  } as SessionSummary
}

function panelProps(byId: Record<string, SessionSummary | undefined>) {
  const openSession = vi.fn()
  return {
    t,
    openSession,
    useSessions: (sel: (state: { byId: Record<string, SessionSummary | undefined> }) => unknown) => sel({ byId }),
  } as unknown as Parameters<typeof SidebarTokenPanel>[0] & { openSession: ReturnType<typeof vi.fn> }
}

function stubBalanceOk() {
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ ok: true, isAvailable: true, currency: 'CNY', totalBalance: '170.37', grantedBalance: '0.00', toppedUpBalance: '170.37' }),
  })))
}

describe('derive helpers', () => {
  it('derivePerSession filters zero-usage sessions and sorts by total descending', () => {
    const byId: Record<string, SessionSummary | undefined> = {
      a: makeSummary('a', { uncached: 1200, output: 3450, cacheRead: 11000, cacheWrite: 300 }),
      b: makeSummary('b', { uncached: 800, output: 500, cacheRead: 2000, cacheWrite: 100 }),
      c: makeSummary('c', undefined),
      d: makeSummary('d', { uncached: 0, output: 0, cacheRead: 0, cacheWrite: 0 }),
    }
    const rows = derivePerSession(byId)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ id: sid('a'), title: '会话A', input: 12500, output: 3450, total: 15950 })
    expect(rows[1]).toMatchObject({ id: sid('b'), title: '会话B', total: 3400 })
  })

  it('currencySymbol and formatMoney cover their branches', () => {
    expect(currencySymbol('CNY')).toBe('¥')
    expect(currencySymbol('USD')).toBe('$')
    expect(currencySymbol('EUR')).toBe('€')
    expect(currencySymbol('JPY')).toBe('JPY ')
    expect(currencySymbol(null)).toBe('')
    expect(currencySymbol(undefined)).toBe('')
    expect(formatMoney('170.37')).toBe('170.37')
    expect(formatMoney(5)).toBe('5.00')
    expect(formatMoney(Number.NaN)).toBe('—')
    expect(formatMoney(null)).toBe('—')
    expect(formatMoney(undefined)).toBe('—')
  })
})

describe('BalanceRow', () => {
  it('renders the currency figure with a refresh control when ok', () => {
    render(<BalanceRow balance={{ status: 'ok', balance: { ok: true, isAvailable: true, currency: 'CNY', totalBalance: 12.34, grantedBalance: 0, toppedUpBalance: 12.34 } }} onRefresh={() => {}} t={t} />)
    expect(screen.getByText('¥12.34')).toBeTruthy()
    expect(screen.getByRole('button', { name: '刷新余额' })).toBeTruthy()
  })

  it('renders the error-retry control and nothing while loading', () => {
    const onRefresh = vi.fn()
    render(<BalanceRow balance={{ status: 'error', error: 'no-api-key' }} onRefresh={onRefresh} t={t} />)
    const retry = screen.getByRole('button', { name: /余额不可用/ })
    fireEvent.click(retry)
    expect(onRefresh).toHaveBeenCalledOnce()
    cleanup()
    const loading = render(<BalanceRow balance={{ status: 'loading' }} onRefresh={() => {}} t={t} />)
    expect(loading.container.firstChild).toBeNull()
  })
})

describe('BalanceChip', () => {
  it('marks the chip low when the balance is below the configured warning line', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: unknown) => {
      if (String(url).includes('/budget')) {
        return { ok: true, status: 200, json: async () => ({ ok: true, daily: 0, monthly: 0, balanceWarnBelow: 100 }) }
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, isAvailable: true, currency: 'CNY', totalBalance: '10.00', grantedBalance: '0', toppedUpBalance: '10.00' }),
      }
    }))
    const view = render(<BalanceChip wide t={t} />)
    await waitFor(() => expect(view.container.querySelector('[data-low]')).toBeTruthy())
    expect(view.getByText('10.00')).toBeTruthy()
  })
})

describe('SidebarTokenPanel', () => {
  it('renders the full dashboard: hero figures, trend, composition, and sessions', () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Promise(() => {}))) // balance stays loading
    const props = panelProps({
      a: makeSummary('a', { uncached: 1200, output: 3450, cacheRead: 11000, cacheWrite: 300 }),
      b: makeSummary('b', { uncached: 800, output: 500, cacheRead: 2000, cacheWrite: 100 }),
      c: makeSummary('c', undefined),
    })
    const view = render(<SidebarTokenPanel {...props} />)
    const page = view.container.querySelector('[data-token-viewer-panel]')
    expect(page).toBeTruthy()
    // Cumulative real total is 15.4K input + 3.95K output = 19.35K.
    expect(view.getByText('19.4K')).toBeTruthy()
    expect(view.getAllByText('13K').length).toBeGreaterThan(0) // cache read bucket
    expect(view.getAllByText('4K').length).toBeGreaterThan(0) // output bucket
    expect(view.getByText('今日消耗')).toBeTruthy()
    expect(view.getByText('近 7 天趋势')).toBeTruthy()
    expect(view.getByText('用量构成')).toBeTruthy()
    expect(view.getByText('会话明细')).toBeTruthy()
    expect(view.getByText('会话A')).toBeTruthy()
  })

  it('renders the resolved balance once the host proxy answers', async () => {
    stubBalanceOk()
    const props = panelProps({
      a: makeSummary('a', { uncached: 1200, output: 3450, cacheRead: 11000, cacheWrite: 300 }),
    })
    render(<SidebarTokenPanel {...props} />)
    await waitFor(() => expect(screen.getByText('¥170.37')).toBeTruthy())
  })

  it('renders budget cards when the host reports limits', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: unknown) => {
      if (String(url).includes('/budget')) {
        return { ok: true, status: 200, json: async () => ({ ok: true, daily: 1, monthly: 10 }) }
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, isAvailable: true, currency: 'CNY', totalBalance: '10.00', grantedBalance: '0', toppedUpBalance: '10.00' }),
      }
    }))
    const props = panelProps({
      a: makeSummary('a', { uncached: 1200, output: 3450, cacheRead: 11000, cacheWrite: 300 }),
    })
    render(<SidebarTokenPanel {...props} />)
    await waitFor(() => expect(screen.getByText('今日预算')).toBeTruthy())
    expect(screen.getByText('本月预算')).toBeTruthy()
  })

  it('opens a session from the conversation table', async () => {
    stubBalanceOk()
    const props = panelProps({
      a: makeSummary('a', { uncached: 1200, output: 3450, cacheRead: 11000, cacheWrite: 300 }),
    })
    render(<SidebarTokenPanel {...props} />)
    await waitFor(() => expect(screen.getByText('¥170.37')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: /会话A/ }))
    expect(props.openSession).toHaveBeenCalledWith(sid('a'))
  })

  it('toggles the whale pet from the panel header', () => {
    setPetEnabled(true)
    const props = panelProps({
      a: makeSummary('a', { uncached: 1200, output: 3450, cacheRead: 11000, cacheWrite: 300 }),
    })
    render(<SidebarTokenPanel {...props} />)
    const toggle = screen.getByRole('button', { name: '鲸鱼娘' })
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(toggle)
    expect(getPetEnabled()).toBe(false)
    fireEvent.click(toggle)
    expect(getPetEnabled()).toBe(true)
  })

  it('opens the shared detail store from the detail button', () => {
    const props = panelProps({
      a: makeSummary('a', { uncached: 1200, output: 3450, cacheRead: 11000, cacheWrite: 300 }),
    })
    render(<SidebarTokenPanel {...props} />)
    tokenDetailStore.setOpen(false)
    fireEvent.click(screen.getByRole('button', { name: /用量详情/ }))
    expect(tokenDetailStore.getSnapshot().open).toBe(true)
    tokenDetailStore.setOpen(false)
  })

  it('shows the empty state without usage when balance fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network') }))
    const noUsage = panelProps({ a: makeSummary('a', undefined) })
    render(<SidebarTokenPanel {...noUsage} />)
    await waitFor(() => expect(screen.getByText('暂无数据')).toBeTruthy())
    expect(screen.getByText('开始对话后，这里会显示 token 用量与成本')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /用量详情/ })).toBeNull()
  })
})
