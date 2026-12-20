import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { challenges } from '@/content/challenges'
import { Markdown } from '@/components/Markdown'
import { asText } from '@/lib/text'
import { allVariants } from '@/lib/variants'

const html = (text: string) => renderToStaticMarkup(createElement(Markdown, { text }))

describe('Markdown (stories and hints)', () => {
  it('turns the supported syntax into elements', () => {
    expect(html('**bold** and *italic* and `code`')).toContain('<strong>bold</strong> and <em>italic</em> and <code>code</code>')
    expect(html('one\n\ntwo')).toBe('<div class="md"><p><span>one</span></p><p><span>two</span></p></div>')
    expect(html('line one\nline two')).toContain('<span>line one</span><span><br/>line two</span>')
    expect(html('- a\n- b')).toBe('<div class="md"><ul><li>a</li><li>b</li></ul></div>')
    expect(html('intro\n- a\n- b\nafter')).toContain('<p><span>intro</span></p><ul><li>a</li><li>b</li></ul><p><span>after</span></p>')
  })

  it('can never inject HTML or scripts', () => {
    for (const evil of ['<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '**<b>x</b>**', '`<i>`', '- <a href="javascript:alert(1)">x</a>']) {
      const out = html(evil)
      expect(out, evil).not.toMatch(/<script|<img|<b>|<i>|<a /i)
      expect(out, evil).toContain('&lt;')
    }
  })

  it('leaves stray symbols alone instead of breaking', () => {
    expect(() => html('2 * 3 * 4 and ** unclosed and ` tick')).not.toThrow()
    expect(html('5 * 3')).toContain('5 * 3')
    expect(html('')).toBe('<div class="md"></div>')
  })

  it('renders every shipped story and hint, keeping the italic species name', () => {
    for (const base of challenges) {
      for (const c of allVariants(base)) {
        expect(html(asText(c.story)), c.id).toContain('<p>')
        for (const h of c.hints) expect(html(h), c.id).toContain('<p>')
      }
    }
    const operon = html(asText(challenges.find((c) => c.id === 'lac-operon')!.story))
    expect(operon).toContain('<em>E. coli</em>')
    expect(operon).toContain('<strong>beta-galactosidase</strong>')
    expect(operon).toContain('<strong>only when lactose is present and glucose is absent</strong>')
  })
})
