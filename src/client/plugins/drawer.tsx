/**
 * Statistics-drawer surface plugin: the CC Switch-style usage drawer in
 * `shell.overlay`, opened from the panel, the balance chip, or the pet.
 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type { SessionId } from '../types.ts'
import { TokenDetailPanel, type TokenDetailPanelInjected } from '../TokenDetailPanel.tsx'
import { openSession } from '../navigation.ts'
import { TOKEN_VIEWER_NS } from '../namespace.ts'

/** The statistics-drawer surface plugin. */
export const drawerPlugin = {
  name: 'dsh-token-viewer-drawer',
  inject: ['slots', 'locale'],
  /**
   * Register the shell-overlay drawer entry.
   * @param ctx - client plugin context.
   */
  apply(ctx: Context): void {
    const injected = (): TokenDetailPanelInjected => ({
      openSession: (sessionId: SessionId) => { openSession(ctx, sessionId) },
    })
    ctx.slots.inject('shell.overlay', () => ctx.slots.register({
      name: 'shell.overlay',
      id: 'token-viewer-detail',
      order: 10,
      locale: TOKEN_VIEWER_NS,
      inject: injected,
    }, TokenDetailPanel))
  },
}
