/**
 * Panel surface plugin: the Token row in the sidebar's global panel list and
 * the keyed `main` page it opens. These two registrations are one unit — the
 * row id and the page key must stay equal or clicking the row selects nothing.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
// Type-only: pulls ui-layout's SlotMap merge (main) and the locale merge.
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type { SessionId } from '../types.ts'
import { SidebarTokenPanel, type SidebarTokenPanelInjected } from '../SidebarTokenPanel.tsx'
import { TokenPanelIcon } from '../TokenPanelIcon.tsx'
import { openSession } from '../navigation.ts'
import { TOKEN_VIEWER_NS } from '../namespace.ts'

/** Panel identity shared by the sidebar row and the `main` page. */
const PANEL_ID = 'token' as MainPanelId

/** The panel surface plugin. */
export const panelPlugin = {
  name: 'dsh-token-viewer-panel',
  inject: ['slots', 'locale'],
  /**
   * Register the sidebar panel row and the `main` page it addresses.
   * @param ctx - client plugin context.
   */
  apply(ctx: Context): void {
    const t = ctx.locale.bind(TOKEN_VIEWER_NS)
    const injected = (): SidebarTokenPanelInjected => ({
      openSession: (sessionId: SessionId) => { openSession(ctx, sessionId) },
    })
    ctx.slots.inject('main', () => ctx.slots.register({
      name: 'main',
      key: PANEL_ID,
      locale: TOKEN_VIEWER_NS,
      inject: injected,
    }, SidebarTokenPanel))
    ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
      name: 'sidebar.panellist',
      id: PANEL_ID,
      order: 30,
      label: () => t('panel'),
      locale: TOKEN_VIEWER_NS,
    }, TokenPanelIcon))
  },
}
