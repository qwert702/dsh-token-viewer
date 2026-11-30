/**
 * Token consumption bundle, browser half. The root plugin is only a composer:
 * it registers the shared `tokenViewer` dictionary and mounts the five surface
 * plugins, each of which owns its slot registrations and can be mounted on its
 * own (they are exported below):
 *
 *  - `panelPlugin`       — the sidebar Token row + the keyed `main` dashboard.
 *  - `balanceChipPlugin` — the compact balance action in the sidebar foot.
 *  - `dockPlugin`        — the live usage strip above the composer.
 *  - `drawerPlugin`      — the CC Switch-style statistics drawer.
 *  - `petPlugin`         — the bottom-right pricing-tier whale-maid.
 *
 * `settingsPlugin` registers the same bundle row's configuration page in the
 * Plugins manager (the component's gear), where the pet can be switched off.
 *
 * Every surface reads host-computed values: the Session surfaces read the
 * `tokenUsage` / `contextPressure` / `contextBreakdown` projections, the panel
 * and drawer read the per-Session `usageLog` / `modelUsage` projections, and
 * the balance is the only wire this bundle owns (through the host route).
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis'
// Type-only: pulls the locale plugin's Context merge (ctx.locale).
import type {} from '@deepseek-ai/dsh-client-locale/client'
import { en, zh, type TokenKey } from './locales.ts'
import { TOKEN_VIEWER_NS } from './namespace.ts'
import { panelPlugin } from './plugins/panel.tsx'
import { balanceChipPlugin } from './plugins/balance-chip.tsx'
import { dockPlugin } from './plugins/dock.tsx'
import { drawerPlugin } from './plugins/drawer.tsx'
import { petPlugin } from './plugins/pet/index.tsx'
import { settingsPlugin } from './plugins/settings/index.tsx'

export type { SidebarTokenPanelProps, SidebarTokenPanelInjected } from './SidebarTokenPanel.tsx'
export type { TokenPanelIconProps } from './TokenPanelIcon.tsx'
export type { BalanceChipProps, BalanceChipOwnerProps } from './BalanceChip.tsx'
export type { TokenDetailPanelProps, TokenDetailPanelInjected } from './TokenDetailPanel.tsx'
export type { TokenDockProps } from './TokenDock.tsx'
export type { TokenPetProps } from './plugins/pet/TokenPet.tsx'
export type { TokenKey } from './locales.ts'
export { panelPlugin, balanceChipPlugin, dockPlugin, drawerPlugin, petPlugin, settingsPlugin }
export { TOKEN_VIEWER_NS }

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** The token-usage surfaces' copy. */
    tokenViewer: TokenKey
  }
}

/** Required services for the composer: the child plugins declare their own. */
export const inject = ['slots', 'locale']

/**
 * Every surface plugin mounted by the bundle, in registration order. Remove
 * an entry to drop that surface; the remaining plugins keep working because
 * each owns its own slot registrations and dictionary binding.
 */
export const SURFACE_PLUGINS = [panelPlugin, balanceChipPlugin, dockPlugin, drawerPlugin, petPlugin] as const

/**
 * Client plugin body: register the shared dictionary, then mount each surface
 * plugin. Each child owns its slots and is disposed with this context, so a
 * removed surface never leaves a stale registration behind.
 * @param ctx - client root context.
 */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register(TOKEN_VIEWER_NS, { zh, en }), 'dsh-token-viewer: dictionaries')
  for (const plugin of SURFACE_PLUGINS) ctx.plugin(plugin)
  ctx.plugin(settingsPlugin)
}
