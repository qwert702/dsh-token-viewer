/**
 * BalanceRow: the account-balance seat in the sidebar card's title row — the
 * currency figure with a refresh control, or an error-retry control when the
 * host proxy reported a failure. Loading renders nothing (the card still
 * shows usage while it resolves).
 */
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import type { BalanceState } from './balance.ts'
import { currencySymbol, formatMoney } from './derive.ts'
import type { TokenKey } from './locales.ts'
import css from './BalanceRow.module.css'

/** Full props of the balance row: fetch state, refresh verb, and locale seat. */
export type BalanceRowProps = {
  balance: BalanceState
  onRefresh: () => void
  /** Warn colour when the balance falls below this figure; 0/undefined disables. */
  warnBelow?: number
} & PropsLocale<'tokenViewer'>

/**
 * Render the balance row.
 * @param props - balance fetch state, refresh verb, and locale seat.
 * @returns the balance row element, or null while loading.
 */
export function BalanceRow({ balance, onRefresh, warnBelow, t }: BalanceRowProps) {
  if (balance.status === 'ok' && balance.balance !== null) {
    const total = Number(balance.balance.totalBalance)
    const low = warnBelow !== undefined
      && warnBelow > 0
      && Number.isFinite(total)
      && total < warnBelow
    return (
      <span
        className={`${css.balance}${low ? ` ${css.low}` : ''}`}
        title={`${low ? `${t('balanceLow')} · ` : ''}${t('balance')}: ${currencySymbol(balance.balance.currency)}${formatMoney(balance.balance.totalBalance)}`}
        data-low={low ? '' : undefined}
      >
        {currencySymbol(balance.balance.currency)}{formatMoney(balance.balance.totalBalance)}
        <button type="button" className={css.refresh} onClick={onRefresh} aria-label={t('refresh')}>⟳</button>
      </span>
    )
  }
  if (balance.status === 'error') {
    return (
      <button type="button" className={css.balanceError} onClick={onRefresh} title={balance.error}>
        {t('balanceUnavailable')} ⟳
      </button>
    )
  }
  return null
}

export type { TokenKey }
