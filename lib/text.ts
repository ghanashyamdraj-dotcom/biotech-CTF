/** `story` and `data` may be written as one string or as a list of lines. */
export function asText(v: string | string[]): string {
  return Array.isArray(v) ? v.join('\n') : v
}
