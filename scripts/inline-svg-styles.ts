/**
 * Mirror each device SVG's `<style>` class rules onto its elements as
 * presentation attributes, so renderers that ignore CSS (Skia, used by the
 * Meshtastic desktop and web apps) paint the same colors a browser does.
 * Safe to rerun; `--check` lists files that still need it and exits 1.
 *
 * Usage:  node scripts/inline-svg-styles.ts [--check] [dir]   (default public/img/devices)
 */

import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { inlineClassStyles } from '../utils/svgInlineStyles.ts'

const args = process.argv.slice(2)
const check = args.includes('--check')
const dir = args.find((a) => !a.startsWith('--')) ?? 'public/img/devices'

const stale: string[] = []
for (const name of readdirSync(dir).filter((f) => f.endsWith('.svg')).sort()) {
  const path = join(dir, name)
  const before = readFileSync(path, 'utf8')
  const after = inlineClassStyles(before)
  if (after === before) continue
  stale.push(name)
  if (!check) writeFileSync(path, after)
}

console.log(`${check ? 'needs inlining' : 'updated'}: ${stale.length}${stale.length ? `\n  ${stale.join('\n  ')}` : ''}`)
if (check && stale.length) process.exit(1)
