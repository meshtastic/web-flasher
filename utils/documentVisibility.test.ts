import { describe, expect, it } from 'vitest'
import { bindDocumentVisibility } from './documentVisibility'

describe('bindDocumentVisibility', () => {
  it('pauses animations while hidden and resumes them when visible', () => {
    const events = new EventTarget()
    const classes = new Set<string>()
    const target = Object.assign(events, {
      hidden: true,
      documentElement: {
        classList: {
          toggle: (className: string, enabled: boolean) => enabled ? classes.add(className) : classes.delete(className),
          remove: (className: string) => classes.delete(className),
        },
      },
    }) as unknown as Document

    const unbind = bindDocumentVisibility(target)
    expect(classes.has('page-hidden')).toBe(true)

    target.hidden = false
    target.dispatchEvent(new Event('visibilitychange'))
    expect(classes.has('page-hidden')).toBe(false)

    target.hidden = true
    target.dispatchEvent(new Event('visibilitychange'))
    expect(classes.has('page-hidden')).toBe(true)

    unbind()
    expect(classes.has('page-hidden')).toBe(false)

    target.hidden = true
    target.dispatchEvent(new Event('visibilitychange'))
    expect(classes.has('page-hidden')).toBe(false)
  })
})
