// @vitest-environment jsdom
/**
 * The row configuration page inside Plugins → Installed: it renders the
 * component's surface switches and writes the whale-pet preference through
 * the same store the surface reads, so toggling here takes effect immediately.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { makeTranslate } from '@deepseek-ai/dsh-client-test-runtime'
import { TokenSettingsView } from '../src/client/plugins/settings/TokenSettingsView.tsx'
import { getPetEnabled, setPetEnabled } from '../src/client/plugins/pet/visibility.ts'
import { zh } from '../src/client/locales.ts'

const t = makeTranslate(zh)

afterEach(() => {
  cleanup()
  setPetEnabled(true)
})

describe('TokenSettingsView', () => {
  it('renders a switch that toggles the whale pet', () => {
    setPetEnabled(true)
    render(<TokenSettingsView view="page" t={t} />)
    const toggle = screen.getByRole('switch', { name: '鲸鱼娘' })
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    fireEvent.click(toggle)
    expect(getPetEnabled()).toBe(false)
    expect(toggle.getAttribute('aria-checked')).toBe('false')
  })

  it('summarizes the pet state for the row description', () => {
    setPetEnabled(false)
    render(<TokenSettingsView view="summary" t={t} />)
    expect(screen.getByText('鲸鱼娘: 关')).toBeTruthy()
  })
})
