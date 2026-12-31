import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { eventMode, setActiveEventMode, type EventModeConfig } from '~/types/resources'
import { useFactoryProfileStore } from './factoryProfileStore'

/** Snapshot of the module-level eventMode singleton, restored after each test. */
const defaultEventMode: EventModeConfig = { ...eventMode, firmware: { ...eventMode.firmware } }

beforeEach(() => {
  setActivePinia(createPinia())
})

afterEach(() => {
  setActiveEventMode(defaultEventMode)
})

describe('factoryProfileStore.snapshotForFlash', () => {
  const profile = { name: 'Mesh', config: { lora: { region: 1 } } }

  it('hands a valid profile to a flash', () => {
    const store = useFactoryProfileStore()
    store.setProfile(profile)
    expect(store.snapshotForFlash()?.name).toBe('Mesh')
  })

  // Event editions compile their own region and preset, which the firmware forces back at every boot, so it ignores
  // any profile written into them; the flasher writes none rather than flash settings that won't run.
  it('writes no profile into an event edition', () => {
    setActiveEventMode({ ...defaultEventMode, enabled: true, eventName: 'DEF CON 34', eventTag: 'DEFCON' })
    const store = useFactoryProfileStore()
    store.setProfile(profile)
    expect(store.snapshotForFlash()).toBeNull()
  })
})
