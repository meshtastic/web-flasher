import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { inlineClassStyles } from './svgInlineStyles'

const svg = (style: string, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg"><defs><style>${style}</style></defs>${body}</svg>`

describe('inlineClassStyles', () => {
  it('mirrors every rule a class appears in, not just the last one', () => {
    const out = inlineClassStyles(svg('.a,.b{fill:none;}.a{stroke:#fff;}.a{stroke-width:1.44px;}', '<rect class="a"/>'))
    expect(out).toContain('<rect class="a" fill="none" stroke="#fff" stroke-width="1.44px"/>')
  })

  it('resolves a property set by two classes to the later rule, as CSS does', () => {
    const out = inlineClassStyles(svg('.a{fill:#111;}.b{fill:#222;}', '<path class="b a"/>'))
    expect(out).toContain('<path class="b a" fill="#222"/>')
  })

  it('replaces a presentation attribute that disagrees with its class, since the class wins in browsers', () => {
    const out = inlineClassStyles(svg('.a{fill:#3d3d3d;}', '<rect class="a" fill="#000"/>'))
    expect(out).toContain('<rect class="a" fill="#3d3d3d"/>')
  })

  it('ignores a commented-out style block', () => {
    const doc = '<svg xmlns="http://www.w3.org/2000/svg"><!-- <style>.a{fill:red}</style> --><path class="a"/></svg>'
    expect(inlineClassStyles(doc)).toBe(doc)
  })

  it('rejects selectors it cannot mirror instead of skipping them', () => {
    expect(() => inlineClassStyles(svg('rect{fill:red;}', '<rect/>'))).toThrow(/unsupported selector/)
  })

  it('rejects any spelling of !important, which an attribute cannot carry', () => {
    expect(() => inlineClassStyles(svg('.a{fill:none ! IMPORTANT;}', '<rect class="a"/>'))).toThrow(/!important/)
  })

  it('rejects a media-conditional style block', () => {
    const doc = '<svg xmlns="http://www.w3.org/2000/svg"><style media="print">.a{fill:red}</style><rect class="a" fill="blue"/></svg>'
    expect(() => inlineClassStyles(doc)).toThrow(/media/)
  })

  it('rejects CSS properties whose attribute means something else', () => {
    expect(() => inlineClassStyles(svg('.a{transform:rotate(45deg);}', '<rect class="a" transform="translate(1 2)"/>'))).toThrow(
      /unsupported property "transform"/,
    )
  })
})

describe('device images', () => {
  const dir = join(__dirname, '..', 'public', 'img', 'devices')
  const files = readdirSync(dir).filter((f) => f.endsWith('.svg'))

  it.each(files)('%s carries its class rules as attributes (run scripts/inline-svg-styles.ts)', (file) => {
    const content = readFileSync(join(dir, file), 'utf8')
    expect(inlineClassStyles(content) === content).toBe(true)
  })
})
