/**
 * Fails loudly if any answer, hint or story text ended up somewhere a browser can read it.
 *
 *   npm run check:leaks        (also runs automatically at the end of `npm run build`)
 *
 * What it scans, after `next build`:
 *   - .next/static/**              every JavaScript/CSS file the browser downloads
 *   - .next/server/app/**          pre-rendered pages (HTML and RSC payloads) - "view source" material
 *   - public/**                    static files (puzzle files in public/files are only checked for hint text,
 *                                  because they legitimately contain their own puzzle data)
 *
 * For every challenge it looks for: each hint, every line of the story and data block, and every answer
 * of 5+ characters. If the content module were ever bundled into the client, the stories and hints would show up here.
 * (Answers shorter than 5 characters, like "20" or "Mg", cannot be searched reliably in minified code; they live in the
 * same module as the hints and stories, which ARE searched.)
 */
import fs from 'node:fs'
import path from 'node:path'
import { challenges } from '../content/challenges'
import { asText } from '../lib/text'
import { allVariants } from '../lib/variants'

const root = process.cwd()
const MIN_ANSWER_LENGTH = 5
const MIN_LINE_LENGTH = 24
const MAX_FILE_BYTES = 8 * 1024 * 1024

interface Needle {
  challenge: string
  kind: 'answer' | 'hint' | 'story'
  text: string
  /** every spelling the text could have inside a JS/JSON/HTML file */
  variants: string[]
  /** answers must not be part of a longer word/number */
  wholeWord: boolean
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** raw, JSON-escaped (\n, \"), and \uXXXX-escaped (what some minifiers emit for non-ASCII). */
function variantsOf(text: string): string[] {
  const json = JSON.stringify(text).slice(1, -1)
  const ascii = (s: string, upper: boolean) =>
    s.replace(/[^\x20-\x7e]/g, (ch) => {
      const hex = ch.charCodeAt(0).toString(16).padStart(4, '0')
      return `\\u${upper ? hex.toUpperCase() : hex}`
    })
  return [...new Set([text, json, ascii(json, false), ascii(json, true)])]
}

function buildNeedles(): { needles: Needle[]; skippedAnswers: string[] } {
  const needles: Needle[] = []
  const skippedAnswers: string[] = []
  const seen = new Set<string>() // versions of a challenge share most of their text: search for each piece once
  const add = (needle: Needle) => {
    const key = `${needle.kind}|${needle.text}`
    if (!seen.has(key)) {
      seen.add(key)
      needles.push(needle)
    }
  }
  for (const challenge of challenges) {
    // every version a team can be given has its own story, data, hints and answers - all of them are secrets until earned
    allVariants(challenge).forEach((c, i) => {
      const name = i === 0 ? c.id : `${c.id} (version ${i + 1})`
      for (const hint of c.hints) add({ challenge: name, kind: 'hint', text: hint, variants: variantsOf(hint), wholeWord: false })
      for (const block of [asText(c.story), asText(c.data ?? ''), c.stageTwoData ?? '']) {
        for (const line of block.split('\n').map((l) => l.trim())) {
          if (line.length >= MIN_LINE_LENGTH) add({ challenge: name, kind: 'story', text: line, variants: variantsOf(line), wholeWord: false })
        }
      }
      for (const answer of [...c.answers, ...(c.stageOneAnswers ?? [])]) {
        if (answer.trim().length >= MIN_ANSWER_LENGTH) {
          add({ challenge: name, kind: 'answer', text: answer.trim(), variants: variantsOf(answer.trim()), wholeWord: true })
        } else {
          skippedAnswers.push(`${name}: "${answer}"`)
        }
      }
    })
  }
  return { needles, skippedAnswers }
}

function findNeedle(haystack: string, needle: Needle): number {
  for (const variant of needle.variants) {
    if (!needle.wholeWord) {
      const i = haystack.indexOf(variant)
      if (i >= 0) return i
    } else {
      const m = new RegExp(`(?<![A-Za-z0-9])${escapeRegex(variant)}(?![A-Za-z0-9])`, 'i').exec(haystack)
      if (m) return m.index
    }
  }
  return -1
}

function walk(dir: string, accept: (file: string) => boolean, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, accept, out)
    else if (accept(full)) out.push(full)
  }
  return out
}

function fail(message: string): never {
  console.error(`\n\x1b[31m${message}\x1b[0m\n`)
  process.exit(1)
}

function main() {
  // --- prove the detector works before trusting its silence ---
  const allNeedles = buildNeedles().needles
  const probe = allNeedles.find((n) => n.kind === 'hint' && n.variants.length > 1) ?? allNeedles.find((n) => n.kind === 'hint')
  if (!probe || findNeedle(`var x="${probe.variants[1] ?? probe.variants[0]}";`, probe) < 0) fail('check:leaks self-test failed: the scanner cannot even find a planted hint.')

  if (!fs.existsSync(path.join(root, '.next', 'BUILD_ID'))) fail('No production build found. Run `npm run build` first (the build runs this check by itself).')

  const { needles, skippedAnswers } = buildNeedles()
  const staticFiles = walk(path.join(root, '.next', 'static'), () => true)
  const clientJs = staticFiles.filter((f) => f.endsWith('.js'))
  if (clientJs.length === 0) fail('No client JavaScript found in .next/static - the build output looks different than expected, so nothing could be verified.')

  const prerendered = [
    ...walk(path.join(root, '.next', 'server', 'app'), (f) => /\.(html|rsc|body)$/.test(f)),
    ...walk(path.join(root, '.next', 'server', 'pages'), (f) => f.endsWith('.html')),
  ]
  const publicFiles = walk(path.join(root, 'public'), () => true)

  const leaks: string[] = []
  let scanned = 0
  let bytes = 0

  const scan = (file: string, only?: Needle['kind'][]) => {
    const size = fs.statSync(file).size
    if (size > MAX_FILE_BYTES) return
    const text = fs.readFileSync(file, 'utf8')
    scanned++
    bytes += size
    for (const needle of needles) {
      if (only && !only.includes(needle.kind)) continue
      const at = findNeedle(text, needle)
      if (at >= 0) {
        const context = text.slice(Math.max(0, at - 30), at + 70).replace(/\s+/g, ' ')
        leaks.push(`  ${path.relative(root, file)}\n    challenge "${needle.challenge}" ${needle.kind}: ${JSON.stringify(needle.text.slice(0, 60))}\n    ...${context}...`)
      }
    }
  }

  for (const f of staticFiles) scan(f)
  for (const f of prerendered) scan(f)
  for (const f of publicFiles) {
    const inFiles = path.relative(path.join(root, 'public'), f).split(path.sep)[0] === 'files'
    scan(f, inFiles ? ['hint'] : undefined)
  }

  console.log(`check:leaks - scanned ${scanned} files (${(bytes / 1024).toFixed(0)} KB: ${clientJs.length} client scripts, ${prerendered.length} pre-rendered pages, ${publicFiles.length} public files)`)
  console.log(`              looked for ${needles.length} secrets: hints, story lines and answers from ${challenges.length} challenges (${challenges.reduce((n, c) => n + 1 + (c.variants?.length ?? 0), 0)} versions)`)
  if (skippedAnswers.length) console.log(`              too short to search reliably (covered by the story/hint search): ${skippedAnswers.join(', ')}`)

  if (leaks.length) {
    fail(
      `LEAK DETECTED - challenge content is visible to browsers!\n\n${leaks.slice(0, 12).join('\n\n')}${leaks.length > 12 ? `\n\n  ...and ${leaks.length - 12} more` : ''}\n\n` +
        'Do NOT deploy this build. Typical causes: a component marked "use client" imports content/challenges.ts or lib/server/*,\n' +
        'or an answer/hint text was copied into page copy (rules page, landing page) or into public/.',
    )
  }
  console.log('              \x1b[32mOK - no answers, hints or stories found in anything a browser can read.\x1b[0m')
}

main()
