/**
 * Cross-surface navigation verbs. Each surface plugin owns its slot entry but
 * they must open sessions through the same workspace service, so the lookup
 * lives here instead of being duplicated per plugin.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { SessionId } from './types.ts'

/**
 * Open one session in the workspace column.
 * @param ctx - the surface plugin's client context.
 * @param sessionId - session to open.
 * @returns nothing.
 */
export function openSession(ctx: Context, sessionId: SessionId): void {
  const navigation = ctx.get('uiWorkspace') as { openSession?: (id: SessionId) => void } | undefined
  navigation?.openSession?.(sessionId)
}
