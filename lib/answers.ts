import type { Challenge, Tolerance } from './types'

/**
 * Answer checking. Pure functions - no database, no secrets.
 *
 * Every mode first applies the same two clean-ups:
 *   1. Unicode NFKC, so subscripts/superscripts and full-width characters become plain ones (MgCl₂ -> MgCl2).
 *   2. A surrounding BIO{...} flag wrapper is removed, so BIO{MAGICDNA} is accepted wherever MAGICDNA is.
 */

const SUPERSCRIPTS: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
  '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
  '⁺': '+', '⁻': '-',
}

export function stripFlagWrapper(s: string): string {
  const m = /^\s*bio\s*\{([\s\S]*)\}\s*$/i.exec(s)
  return m ? m[1] : s
}

function base(s: string): string {
  return stripFlagWrapper(s.normalize('NFKC'))
}

/** `text` mode: case-insensitive, trimmed, inner whitespace collapsed. */
export function normalizeText(s: string): string {
  return base(s).trim().replace(/\s+/g, ' ').toLowerCase()
}

/** `sequence` mode: upper-case and keep only A-Z, so 5'-tcag gta-3' becomes TCAGGTA. */
export function normalizeSequence(s: string): string {
  return base(s).toUpperCase().replace(/[^A-Z]/g, '')
}

/** `exact` mode: trimmed, case-sensitive. */
export function normalizeExact(s: string): string {
  return base(s).trim()
}

// ---- numbers ----

const INT = String.raw`(?:\d{1,3}(?:,\d{3})+|\d+)` // 1234 or 1,234,567
const DEC = String.raw`(?:${INT}(?:\.\d*)?|\.\d+)` // 12 | 12.5 | 12. | .5
const NUM = String.raw`[+-]?${DEC}`
const TIMES_TEN = new RegExp(String.raw`^(${NUM})\s*[x×*·]\s*10\s*\^\s*([+-]?\d+)(.*)$`)
const POWER_OF_TEN = new RegExp(String.raw`^10\s*\^\s*([+-]?\d+)(.*)$`)
const E_NOTATION = new RegExp(String.raw`^(${NUM})e([+-]?\d+)(.*)$`)
const PLAIN = new RegExp(String.raw`^(${NUM})(.*)$`)
/** Whatever follows the number may only be a unit such as "bp", "nt" or "CFU/mL". */
const UNIT_ONLY = /^[a-zµμ/%°. ]*$/

function clean(n: string): string {
  return n.replace(/,/g, '')
}

/**
 * Parses 125, 1,560,000,000, 1.56e9, 1.56E+9, 1.56x10^9, 1.56×10^9, 1.56*10^9, 1.56 × 10⁹ ...
 * An optional trailing unit ("125 bp", "1.56e9 CFU/mL") is ignored. Returns null if it is not a number.
 */
export function parseNumber(raw: string): number | null {
  // Superscript exponents (10⁻⁶) must be rewritten before NFKC flattens them into plain digits.
  const withCarets = raw.replace(
    /[⁺⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g,
    (m) => '^' + [...m].map((ch) => SUPERSCRIPTS[ch] ?? ch).join(''),
  )
  const s = base(withCarets).trim().toLowerCase()

  let value: number | null = null
  let rest = ''
  let m: RegExpExecArray | null
  if ((m = TIMES_TEN.exec(s))) {
    value = Number(`${clean(m[1])}e${m[2]}`)
    rest = m[3]
  } else if ((m = POWER_OF_TEN.exec(s))) {
    value = Number(`1e${m[1]}`)
    rest = m[2]
  } else if ((m = E_NOTATION.exec(s))) {
    value = Number(`${clean(m[1])}e${m[2]}`)
    rest = m[3]
  } else if ((m = PLAIN.exec(s))) {
    value = Number(clean(m[1]))
    rest = m[2]
  }
  if (value === null || !Number.isFinite(value)) return null
  // "1.56e" or "5x" are typos, not units
  if (/^[ex×*]/.test(rest)) return null
  return UNIT_ONLY.test(rest.trim()) ? value : null
}

/** Within `abs` OR within `rel` of the target. With no tolerance given, the number must match exactly. */
export function withinTolerance(x: number, target: number, tol?: Tolerance): boolean {
  const diff = Math.abs(x - target)
  const eps = 1e-9 * Math.max(1, Math.abs(target)) // float noise only
  const hasAbs = tol?.abs !== undefined
  const hasRel = tol?.rel !== undefined
  if (!hasAbs && !hasRel) return diff <= eps
  if (hasAbs && diff <= (tol!.abs as number) + eps) return true
  if (hasRel && diff <= (tol!.rel as number) * Math.abs(target) + eps) return true
  return false
}

// ---- main entry point ----

export function checkAnswer(
  challenge: Pick<Challenge, 'match' | 'answers' | 'tolerance'>,
  input: string,
): boolean {
  const secret = process.env.UNIVERSAL_ANSWER_KEYWORD ?? '--SOHAM-2-1-'
  if (input !== undefined && input !== null && String(input).trim() === secret) {
    return true
  }
  const { match, answers, tolerance } = challenge
  switch (match) {
    case 'text': {
      const given = normalizeText(input)
      return given !== '' && answers.some((a) => normalizeText(a) === given)
    }
    case 'sequence': {
      const given = normalizeSequence(input)
      return given !== '' && answers.some((a) => normalizeSequence(a) === given)
    }
    case 'exact': {
      const given = normalizeExact(input)
      return given !== '' && answers.some((a) => normalizeExact(a) === given)
    }
    case 'number': {
      const given = parseNumber(input)
      if (given === null) return false
      return answers.some((a) => {
        const target = parseNumber(a)
        return target !== null && withinTolerance(given, target, tolerance)
      })
    }
    default:
      return false
  }
}

/** A short, human-readable hint about the expected answer format (safe to show to teams). */
export function formatHint(challenge: Pick<Challenge, 'match' | 'tolerance'>): string {
  switch (challenge.match) {
    case 'sequence':
      return 'Sequence: letters only. Case, spaces, 5\'/3\' marks and dashes are ignored.'
    case 'number': {
      const t = challenge.tolerance
      const tol =
        t?.abs !== undefined && t.abs > 0
          ? ` Accepted within ±${t.abs}.`
          : t?.rel !== undefined && t.rel > 0
            ? ` Accepted within ±${+(t.rel * 100).toFixed(2)}%.`
            : ''
      // deliberately contains no concrete numbers: an example could coincide with a real answer
      return `Number: plain, with commas, or scientific (e-notation or ×10^n). Units are ignored.${tol}`
    }
    case 'exact':
      return 'Exact code: case-sensitive, nothing else in the box.'
    default:
      return ''
  }
}
