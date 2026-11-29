/**
 * Balance-chip surface plugin: the compact account balance in the sidebar
 * footer, beside Settings. It fetches through the host balance proxy and
 * refreshes on click; the full figures live in the panel and drawer.
 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import { BalanceChip } from '../BalanceChip.tsx'
import { TOKEN_VIEWER_NS } from '../namespace.ts'

/** The balance-chip surface plugin. */
export const balanceChipPlugin = {
  name: 'dsh-token-viewer-balance-chip',
  inject: ['slots', 'locale'],
  /**
   * Register the sidebar-foot balance action.
   * @param ctx - client plugin context.
   */
  apply(ctx: Context): void {
    const t = ctx.locale.bind(TOKEN_VIEWER_NS)
    ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
      name: 'sidebar.footer.action',
      id: 'token-viewer-balance',
      order: 10,
      label: () => t('balance'),
      locale: TOKEN_VIEWER_NS,
    }, BalanceChip))
  },
}
