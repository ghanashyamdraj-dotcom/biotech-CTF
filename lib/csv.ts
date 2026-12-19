export type CsvValue = string | number | null | undefined

/**
 * One CSV cell. Text that starts with = + - @ (or a tab/CR) gets a leading apostrophe so that Excel and
 * Google Sheets never run it as a formula (CSV injection). Numbers are written as they are.
 */
export function csvCell(v: CsvValue): string {
  if (v === null || v === undefined) return ''
  if (typeof v === 'number') return String(v)
  const text = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function toCsv(rows: CsvValue[][]): string {
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'
}
