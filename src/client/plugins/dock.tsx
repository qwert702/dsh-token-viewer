/**
 * Composer-dock surface plugin: the live usage strip above the input box for
 * the current session (input, output, cache hit rate, context occupancy).
 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import { TokenDock } from '../TokenDock.tsx'
import { TOKEN_VIEWER_NS } from '../namespace.ts'

/** The composer-dock surface plugin. */
export const dockPlugin = {
  name: 'dsh-token-viewer-dock',
  inject: ['slots', 'locale'],
  /**
   * Register the composer input dock entry.
   * @param ctx - client plugin context.
   */
  apply(ctx: Context): void {
    ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
      name: 'conversation.input.dock',
      id: 'token-viewer',
      order: 20,
      locale: TOKEN_VIEWER_NS,
    }, TokenDock))
  },
}
