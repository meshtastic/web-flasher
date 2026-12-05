/**
 * Mirror `<style>` class rules onto each element as presentation attributes.
 *
 * Browsers apply the CSS, but Skia's SVG renderer (Coil on desktop and web in
 * the Meshtastic apps) ignores `<style>` entirely, so a shape painted only by a
 * class renders with the default black fill. A class rule outranks a
 * presentation attribute in browsers, so the mirrored attributes change nothing
 * there. Running it again on its own output is a no-op.
 */

type Decls = Map<string, string>

interface Rule {
  className: string
  decls: Decls
}

const SIMPLE_CLASS = /^\.([A-Za-z_][\w-]*)$/

// SVG presentation attributes: a CSS property outside this set (transform, say) has no
// attribute of the same meaning, so mirroring it could change what a browser draws.
const PRESENTATION = new Set([
  'alignment-baseline', 'baseline-shift', 'clip', 'clip-path', 'clip-rule', 'color',
  'color-interpolation', 'color-interpolation-filters', 'color-rendering', 'cursor', 'direction',
  'display', 'dominant-baseline', 'fill', 'fill-opacity', 'fill-rule', 'filter', 'flood-color',
  'flood-opacity', 'font-family', 'font-size', 'font-size-adjust', 'font-stretch', 'font-style',
  'font-variant', 'font-weight', 'image-rendering', 'letter-spacing', 'lighting-color',
  'marker-end', 'marker-mid', 'marker-start', 'mask', 'opacity', 'overflow', 'pointer-events',
  'shape-rendering', 'stop-color', 'stop-opacity', 'stroke', 'stroke-dasharray',
  'stroke-dashoffset', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-opacity',
  'stroke-width', 'text-anchor', 'text-decoration', 'text-rendering', 'unicode-bidi', 'visibility',
  'word-spacing', 'writing-mode',
])

export function parseClassRules(css: string): Rule[] {
  const rules: Rule[] = []
  const cleaned = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!\[CDATA\[|\]\]>/g, '')
  for (const match of cleaned.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const decls: Decls = new Map()
    for (const decl of match[2].split(';')) {
      const colon = decl.indexOf(':')
      if (colon < 0) continue
      const prop = decl.slice(0, colon).trim().toLowerCase()
      const value = decl.slice(colon + 1).trim()
      if (!prop || !value) continue
      if (/!\s*important/i.test(value)) throw new Error(`unsupported !important in rule for ${match[1].trim()}`)
      if (!PRESENTATION.has(prop)) throw new Error(`unsupported property "${prop}": not an SVG presentation attribute`)
      decls.set(prop, value)
    }
    for (const selector of match[1].split(',')) {
      const simple = SIMPLE_CLASS.exec(selector.trim())
      if (!simple) throw new Error(`unsupported selector "${selector.trim()}": only .class selectors are mirrored`)
      rules.push({ className: simple[1], decls })
    }
  }
  return rules
}

/** The declarations a class list resolves to: rules apply in source order, the later one winning. */
function cascade(rules: Rule[], classes: Set<string>): Decls {
  const resolved: Decls = new Map()
  for (const rule of rules) {
    if (!classes.has(rule.className)) continue
    for (const [prop, value] of rule.decls) resolved.set(prop, value)
  }
  return resolved
}

const ATTR = /(\s+)([^\s=/>]+)(\s*=\s*)("([^"]*)"|'([^']*)')/g

function styleProps(style: string | undefined): Set<string> {
  const props = new Set<string>()
  for (const decl of (style ?? '').split(';')) {
    const colon = decl.indexOf(':')
    if (colon > 0) props.add(decl.slice(0, colon).trim())
  }
  return props
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
}

function rewriteStartTag(tag: string, rules: Rule[]): string {
  const close = tag.endsWith('/>') ? '/>' : '>'
  const body = tag.slice(0, tag.length - close.length)
  const attrs = new Map<string, string>()
  for (const m of body.matchAll(ATTR)) attrs.set(m[2], m[5] ?? m[6])
  const classAttr = attrs.get('class')
  if (!classAttr) return tag

  const wanted = cascade(rules, new Set(classAttr.split(/\s+/).filter(Boolean)))
  if (wanted.size === 0) return tag
  const inStyle = styleProps(attrs.get('style'))

  // An inline style= outranks the class in every renderer, so those properties need no mirror.
  const updated = body.replace(ATTR, (whole, ws, name, eq, _quoted, dq, sq) => {
    const value = wanted.get(name)
    if (value === undefined || inStyle.has(name) || (dq ?? sq) === value) return whole
    return `${ws}${name}${eq}"${escapeAttr(value)}"`
  })
  const added = [...wanted]
    .filter(([prop]) => !attrs.has(prop) && !inStyle.has(prop))
    .map(([prop, value]) => ` ${prop}="${escapeAttr(value)}"`)
    .join('')
  return updated + added + close
}

/** Returns the document with every class-derived declaration mirrored as an attribute. */
export function inlineClassStyles(svg: string): string {
  const live = svg.replace(/<!--[\s\S]*?-->/g, '')
  const blocks = [...live.matchAll(/<style\b([^>]*)>([\s\S]*?)<\/style>/g)]
  if (blocks.some((m) => /\bmedia\s*=/.test(m[1]))) throw new Error('unsupported <style media=...>: it applies only conditionally')
  const css = blocks.map((m) => m[2]).join('\n')
  if (!css.trim()) return svg
  const rules = parseClassRules(css)

  let out = ''
  let i = 0
  while (i < svg.length) {
    const lt = svg.indexOf('<', i)
    if (lt < 0) {
      out += svg.slice(i)
      break
    }
    out += svg.slice(i, lt)
    const skipTo = (terminator: string) => {
      const end = svg.indexOf(terminator, lt)
      if (end < 0) throw new Error(`unterminated markup at offset ${lt}`)
      return end + terminator.length
    }
    let end: number
    if (svg.startsWith('<!--', lt)) end = skipTo('-->')
    else if (svg.startsWith('<![CDATA[', lt)) end = skipTo(']]>')
    else if (svg.startsWith('<?', lt)) end = skipTo('?>')
    else if (svg.startsWith('<!', lt) || svg.startsWith('</', lt)) end = skipTo('>')
    else {
      // A start tag ends at the first '>' outside a quoted attribute value.
      let j = lt + 1
      let quote = ''
      for (; j < svg.length; j++) {
        const c = svg[j]
        if (quote) {
          if (c === quote) quote = ''
        } else if (c === '"' || c === "'") quote = c
        else if (c === '>') break
      }
      if (j >= svg.length) throw new Error(`unterminated tag at offset ${lt}`)
      out += rewriteStartTag(svg.slice(lt, j + 1), rules)
      i = j + 1
      continue
    }
    out += svg.slice(lt, end)
    i = end
  }
  return out
}
