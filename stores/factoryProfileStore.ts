import { defineStore } from 'pinia'
import { encodeFactoryProfile, type FactoryProfileInput } from '~/utils/factoryProfile/encode'
import { PAYLOAD_MAX } from '~/utils/factoryProfile/slot'
import { validateFactoryProfile } from '~/utils/factoryProfile/validate'

// The profile to write into the firmware at flash time. Nothing here leaves the browser.
export const useFactoryProfileStore = defineStore('factoryProfile', {
  state: () => ({
    profile: null as FactoryProfileInput | null,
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
    /** Encoded payload for a flash. Throws rather than flashing a profile the firmware would reject. */
    payloadForFlash(): Uint8Array | null {
      if (!this.profile) return null
      if (this.errors.length) throw new Error(`Factory profile is not valid: ${this.errors.join(' ')}`)
      return encodeFactoryProfile(this.profile)
    },
  },
})
