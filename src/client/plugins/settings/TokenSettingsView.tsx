/**
 * The component's settings page inside Plugins → Installed → the
 * `ui-token-viewer` row. It owns the user-facing surface switches (currently
 * the whale pet) and shows the configured budget/alert limits read-only;
 * budget and price values themselves stay in the profile's `cordis.patch.yml`.
 */
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import type { PluginConfigViewProps } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import { useBudget } from '../../budget.ts'
import { setPetEnabled, usePetEnabled } from '../pet/visibility.ts'
import css from './TokenSettingsView.module.css'

/** Full props of the row configuration page: owner view + locale seat. */
export type TokenSettingsViewProps = PluginConfigViewProps & PropsLocale<'tokenViewer'>

/** Format a budget limit for the read-only summary. */
function money(value: number): string {
  return `¥${value.toFixed(2)}`
}

/**
 * Render the row's configuration page (or its one-line summary).
 * @param props - the plugin-manager view discriminator and locale.
 * @returns the settings page, or the summary line.
 */
export function TokenSettingsView({ view, t }: TokenSettingsViewProps) {
  const petEnabled = usePetEnabled()
  const budget = useBudget()
  if (view === 'summary') {
    return <span>{`${t('pet')}: ${petEnabled ? t('on') : t('off')}`}</span>
  }
  const hasBudget = budget !== null && (budget.daily > 0 || budget.monthly > 0 || budget.balanceWarnBelow > 0)
  return (
    <div className={css.page}>
      <section className={css.section}>
        <div className={css.sectionHead}>{t('settingsSurfaces')}</div>
        <div className={css.row}>
          <div className={css.rowText}>
            <span className={css.rowTitle}>{t('pet')}</span>
            <span className={css.rowHint}>{t('petSettingsHint')}</span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={petEnabled}
            aria-label={t('pet')}
            className={petEnabled ? css.switchOn : css.switch}
            onClick={() => { setPetEnabled(!petEnabled) }}
          >
            <span className={css.knob} />
          </button>
        </div>
      </section>

      {hasBudget && budget !== null && (
        <section className={css.section}>
          <div className={css.sectionHead}>{t('settingsBudget')}</div>
          {budget.daily > 0 && <div className={css.line}>{t('todayBudget')}: {money(budget.daily)}</div>}
          {budget.monthly > 0 && <div className={css.line}>{t('monthBudget')}: {money(budget.monthly)}</div>}
          {budget.balanceWarnBelow > 0 && <div className={css.line}>{t('balanceLow')}: {money(budget.balanceWarnBelow)}</div>}
        </section>
      )}

      <p className={css.note}>{t('settingsNote')}</p>
    </div>
  )
}
