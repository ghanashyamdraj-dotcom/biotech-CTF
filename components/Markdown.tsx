import type { ReactNode } from 'react'

/**
 * A deliberately tiny, safe Markdown subset for challenge stories and hints:
 * blank-line paragraphs, "- " lists, **bold**, *italic* and `code`. It builds React elements
 * (never raw HTML), so nothing typed into content/challenges.ts can inject markup.
 */
function inline(text: string): ReactNode[] {
  const out: ReactNode[] = []
  const re = /`([^`]+)`|\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*/g
  let last = 0
  let key = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index))
    if (m[1] !== undefined) out.push(<code key={key++}>{m[1]}</code>)
    else if (m[2] !== undefined) out.push(<strong key={key++}>{m[2]}</strong>)
    else out.push(<em key={key++}>{m[3]}</em>)
    last = m.index + m[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

const BULLET = /^\s*[-*]\s+/

export function Markdown({ text, className = '' }: { text: string; className?: string }) {
  const blocks: ReactNode[] = []
  let paragraph: string[] = []
  let list: string[] = []

  const flushParagraph = () => {
    if (!paragraph.length) return
    const lines = paragraph
    blocks.push(
      <p key={blocks.length}>
        {lines.map((line, i) => (
          <span key={i}>
            {i > 0 && <br />}
            {inline(line)}
          </span>
        ))}
      </p>,
    )
    paragraph = []
  }
  const flushList = () => {
    if (!list.length) return
    const items = list
    blocks.push(
      <ul key={blocks.length}>
        {items.map((item, i) => (
          <li key={i}>{inline(item)}</li>
        ))}
      </ul>,
    )
    list = []
  }

  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
    if (!line.trim()) {
      flushParagraph()
      flushList()
    } else if (BULLET.test(line)) {
      flushParagraph()
      list.push(line.replace(BULLET, ''))
    } else {
      flushList()
      paragraph.push(line.trim())
    }
  }
  flushParagraph()
  flushList()

  return <div className={className ? `md ${className}` : 'md'}>{blocks}</div>
}
