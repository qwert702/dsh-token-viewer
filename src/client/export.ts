/**
 * CSV export for the statistics drawer. The request log is the only surface
 * with per-request rows, so the export is a straight dump of the records the
 * drawer already folded — no extra host route and no second data source.
 */
import type { RequestRecord, UsageRange } from './derive.ts'
import type { TokenKey } from './locales.ts'

/** Locale-aware translation seat used by the header row. */
type Translate = (key: TokenKey) => string

/** Two-digit zero pad. */
const pad = (n: number): string => String(n).padStart(2, '0')

/**
 * Local wall-clock timestamp for a CSV cell (`YYYY-MM-DD HH:mm:ss`). Local
 * time is what the request log shows; an ISO UTC stamp would make the export
 * disagree with the table beside it.
 * @param t - epoch-ms commit time.
 * @returns the formatted local timestamp.
 */
export function csvTime(t: number): string {
  const d = new Date(t)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

/**
 * Quote one CSV cell when it contains a comma, quote, or line break.
 * @param value - cell value.
 * @returns the escaped cell.
 */
function cell(value: string | number): string {
  const text = String(value)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/**
 * Render the request log as a UTF-8 CSV document. The BOM makes Excel open
 * Chinese session titles correctly; CRLF keeps every spreadsheet happy.
 * @param records - request records in the drawer's current range.
 * @param t - locale seat for the header row and cost column.
 * @returns the CSV text, BOM included.
 */
export function recordsToCsv(records: readonly RequestRecord[], t: Translate): string {
  const header = [
    t('time'), t('byConversation'), t('model'),
    t('freshInput'), t('output'), t('cacheWrite'), t('cacheRead'), t('totalCost'),
  ]
  const rows = records.map((record) => [
    csvTime(record.t),
    record.sessionTitle,
    record.model === '' ? '—' : record.model,
    record.i,
    record.o,
    record.w,
    record.r,
    record.cost.toFixed(6),
  ])
  return `\uFEFF${[header, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`
}

/**
 * Trigger a browser download for one CSV document.
 * @param filename - suggested file name.
 * @param csv - CSV text from {@link recordsToCsv}.
 * @returns nothing; a no-op outside a browser.
 */
export function downloadCsv(filename: string, csv: string): void {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') return
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => { URL.revokeObjectURL(url) }, 0)
}

/** File stamp (`YYYYMMDD-HHmm`) for an export. */
function fileStamp(now: Date): string {
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`
}

/**
 * Export the drawer's current request log.
 * @param records - request records in the selected range.
 * @param range - selected preset, used in the file name.
 * @param t - locale seat.
 * @param now - clock for the file stamp (tests pass a fixed one).
 * @returns nothing.
 */
export function downloadRequestLog(records: readonly RequestRecord[], range: UsageRange, t: Translate, now: Date = new Date()): void {
  downloadCsv(`token-usage-${range}-${fileStamp(now)}.csv`, recordsToCsv(records, t))
}
