/**
 * Whale-pet visibility preference. The pet is a self-contained surface plugin,
 * but hiding it must survive a reload and be reversible from the Token panel,
 * so the flag lives in a module store backed by localStorage and is shared by
 * the pet (render gate + close button) and the panel (re-enable toggle).
 */
import { useSyncExternalStore } from 'react'

/** localStorage key; the value is `'true'` or `'false'`. */
const STORAGE_KEY = 'dsh-token-viewer:pet-enabled'

/** Subscribers notified when the flag changes. */
const listeners = new Set<() => void>()

/**
 * Read the persisted preference. Storage failures (private mode, SSR) fall
 * back to enabled so the pet is opt-out rather than silently disappearing.
 * @returns whether the pet should render.
 */
function read(): boolean {
  try {
    const value = globalThis.localStorage?.getItem(STORAGE_KEY)
    return value === null || value === undefined ? true : value !== 'false'
  } catch {
    return true
  }
}

/** The current preference; a stable snapshot for `useSyncExternalStore`. */
let enabled = read()

/**
 * Current pet visibility.
 * @returns whether the pet should render.
 */
export function getPetEnabled(): boolean {
  return enabled
}

/**
 * Persist and publish a new pet visibility preference.
 * @param next - true shows the pet, false hides it.
 * @returns nothing.
 */
export function setPetEnabled(next: boolean): void {
  if (enabled === next) return
  enabled = next
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, String(next))
  } catch {
    // Storage unavailable: keep the in-memory preference for this page.
  }
  for (const listener of [...listeners]) listener()
}

/**
 * Subscribe to the preference store.
 * @param listener - called on every change.
 * @returns the unsubscribe function.
 */
function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/**
 * Subscribe the calling component to the pet preference.
 * @returns whether the pet should render.
 */
export function usePetEnabled(): boolean {
  return useSyncExternalStore(subscribe, getPetEnabled, getPetEnabled)
}
