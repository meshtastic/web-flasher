import { defineStore } from 'pinia'
import { eventMode } from '~/types/resources'
import { encodeFactoryProfile, type FactoryProfileInput } from '~/utils/factoryProfile/encode'
import { emptyProfileForm, type ProfileForm } from '~/utils/factoryProfile/form'
import { PAYLOAD_MAX } from '~/utils/factoryProfile/slot'
import { validateFactoryProfile } from '~/utils/factoryProfile/validate'

/** What one flash or download writes: read once at its start, so a later edit can't change it halfway. */
export interface FactoryProfileSnapshot {
  payload: Uint8Array
  name: string
}

// The profile to write into the firmware at flash time. Nothing here leaves the browser.
export const useFactoryProfileStore = defineStore('factoryProfile', {
  state: () => ({
    profile: null as FactoryProfileInput | null,
    // The builder's draft. Kept here rather than in the dialog, which unmounts while the serial monitor is open.
    form: emptyProfileForm() as ProfileForm,
  }),
  getters: {
    errors(state): string[] {
      if (!state.profile) return []
      const errors = validateFactoryProfile(state.profile)
      if (errors.length) return errors
      try {
        const size = encodeFactoryProfile(state.profile).length
        if (size > PAYLOAD_MAX) return [`Profile is ${size} bytes; the firmware holds ${PAYLOAD_MAX}.`]
      }
      catch (e) {
        return [(e as Error).message]
      }
      return []
    },
    isActive(state): boolean {
      return state.profile !== null
    },
  },
  actions: {
    setProfile(profile: FactoryProfileInput | null) {
      this.profile = profile
    },
    /** Drop the active profile and the draft. The draft object is kept, so views bound to it stay bound. */
    clear() {
      this.profile = null
      Object.assign(this.form, emptyProfileForm())
    },
    /** The encoded profile for one flash. Throws rather than flashing a profile the firmware would reject. */
    snapshotForFlash(): FactoryProfileSnapshot | null {
      // An event edition compiles its own LoRa settings, so its firmware ignores any profile written into it
      if (!this.profile || eventMode.enabled) return null
      if (this.errors.length) throw new Error(`Factory profile is not valid: ${this.errors.join(' ')}`)
      return { payload: encodeFactoryProfile(this.profile), name: this.profile.name }
    },
  },
})
