/**
 * Whale-pet surface plugin: a self-contained mini-plugin inside the token
 * bundle. It owns the artwork, the pricing-tier animation, its own persisted
 * visibility preference, and the `shell.overlay` registration; the root
 * composer only mounts it. Removing this directory (or its `ctx.plugin` line)
 * removes the pet without touching the dashboard, drawer, dock, or chip.
 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import { TokenPet } from './TokenPet.tsx'
import { TOKEN_VIEWER_NS } from '../../namespace.ts'

/** The pet surface plugin. */
export const petPlugin = {
  name: 'dsh-token-viewer-pet',
  inject: ['slots', 'locale'],
  /**
   * Register the shell-overlay pet entry.
   * @param ctx - client plugin context.
   */
  apply(ctx: Context): void {
    ctx.slots.inject('shell.overlay', () => ctx.slots.register({
      name: 'shell.overlay',
      id: 'token-viewer-pet',
      order: 20,
      locale: TOKEN_VIEWER_NS,
    }, TokenPet))
  },
}
