import { describe, expect, it } from 'vitest'
import { bindDocumentVisibility } from './documentVisibility'

describe('bindDocumentVisibility', () => {
  it('pauses animations while hidden and resumes them when visible', () => {
    const events = new EventTarget()
    const classes = new Set<string>()
    let isHidden = true
    const target = events as unknown as Document
    Object.defineProperties(target, {
      hidden: { get: () => isHidden },
      documentElement: {
        value: {
          classList: {
            toggle: (className: string, enabled: boolean) => enabled ? classes.add(className) : classes.delete(className),
            remove: (className: string) => classes.delete(className),
          },
        },
      },
    })

    const unbind = bindDocumentVisibility(target)
    expect(classes.has('page-hidden')).toBe(true)

    isHidden = false
    target.dispatchEvent(new Event('visibilitychange'))
    expect(classes.has('page-hidden')).toBe(false)

    isHidden = true
    target.dispatchEvent(new Event('visibilitychange'))
    expect(classes.has('page-hidden')).toBe(true)

    unbind()
    expect(classes.has('page-hidden')).toBe(false)

    isHidden = true
    target.dispatchEvent(new Event('visibilitychange'))
    expect(classes.has('page-hidden')).toBe(false)
  })
})
