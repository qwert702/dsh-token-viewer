/**
 * Row-configuration plugin: registers the token bundle's settings page under
 * the `ui-token-viewer` row, so Plugins → Installed → the component's gear
 * opens user-facing switches (currently the whale pet) plus a read-only
 * budget summary. The page is keyed the way the plugin manager addresses
 * bundle rows: `<package name>#<row id>`.
 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import { TokenSettingsView } from './TokenSettingsView.tsx'
import { TOKEN_VIEWER_NS } from '../../namespace.ts'

/** Bundle package name; also the first half of the row-config key. */
const BUNDLE = 'dsh-token-viewer'
/** Row id declared by `dsh-token-viewer.yml`. */
const ROW = 'ui-token-viewer'

/** The row-configuration plugin. */
export const settingsPlugin = {
  name: 'dsh-token-viewer-settings',
  inject: ['slots', 'locale'],
  /**
   * Register the row's configuration page.
   * @param ctx - client plugin context.
   */
  apply(ctx: Context): void {
    ctx.slots.inject('plugins.row.config', () => ctx.slots.register({
      name: 'plugins.row.config',
      key: `${BUNDLE}#${ROW}`,
      locale: TOKEN_VIEWER_NS,
    }, TokenSettingsView))
  },
}
