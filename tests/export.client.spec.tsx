// @vitest-environment jsdom
/**
 * CSV export: the drawer's request log must export as a UTF-8 (BOM) CSV with
 * the same columns the table shows, correctly escaping commas and quotes in
 * session titles.
 */
import { describe, expect, it } from 'vitest'
import { makeTranslate } from '@deepseek-ai/dsh-client-test-runtime'
import { csvTime, recordsToCsv } from '../src/client/export.ts'
import type { RequestRecord } from '../src/client/derive.ts'
import { zh } from '../src/client/locales.ts'
import type { SessionId } from '../src/client/types.ts'

const t = makeTranslate(zh)

const RECORD: RequestRecord = {
  sessionId: 'a' as SessionId,
  sessionTitle: '会话, "A"',
  model: 'deepseek-v4-flash',
  t: new Date(2026, 10, 29, 13, 5, 7).getTime(),
  i: 1200,
  o: 3450,
  r: 11000,
  w: 300,
  cost: 0.123456,
}

describe('CSV export', () => {
  it('emits a BOM, the table header, and one row per record', () => {
    const csv = recordsToCsv([RECORD], t)
    expect(csv.startsWith('\uFEFF')).toBe(true)
    const lines = csv.replace(/^\uFEFF/, '').trimEnd().split('\r\n')
    expect(lines).toHaveLength(2)
    expect(lines[0]).toBe('时间,按对话,模型,新增输入,输出,缓存写,缓存读,总成本')
    expect(lines[1]).toBe(`2026-11-29 13:05:07,"会话, ""A""",deepseek-v4-flash,1200,3450,300,11000,0.123456`)
  })

  it('renders an empty log as just the header', () => {
    const csv = recordsToCsv([], t)
    expect(csv.replace(/^\uFEFF/, '').trimEnd().split('\r\n')).toHaveLength(1)
  })

  it('pads the local timestamp', () => {
    expect(csvTime(new Date(2026, 0, 2, 3, 4, 5).getTime())).toBe('2026-01-02 03:04:05')
  })
})
