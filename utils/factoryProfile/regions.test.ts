import { Protobuf } from '@meshtastic/core'
import { describe, expect, it } from 'vitest'
import { frequencySlotCount, presetAllowed, presetOffered, REGIONS, regionLicensedOnly, regionNeedsWideRadio, regionSupported } from './regions'

// Printed from the firmware's own table (RDEF rows, RegionProfile, modemPresetToParams() and
// RadioInterface::frequencySlotCount() in meshtastic/firmware src/mesh/RadioInterface.cpp) for every region a
// profile may set and every preset it offers. The firmware refuses a profile whose preset its region doesn't offer, or whose slot is
// past the region's count, so a builder that drifts from this either refuses good profiles or writes profiles the
// device drops. Reprint it when the firmware's table changes.
const FIRMWARE_SLOTS: Record<string, Record<string, number>> = {
  US: { LONG_FAST: 104, LONG_SLOW: 208, MEDIUM_SLOW: 104, MEDIUM_FAST: 104, SHORT_SLOW: 104, SHORT_FAST: 104, LONG_MODERATE: 208, SHORT_TURBO: 52, LONG_TURBO: 52, MEDIUM_TURBO: 52 },
  EU_433: { LONG_FAST: 4, LONG_SLOW: 8, MEDIUM_SLOW: 4, MEDIUM_FAST: 4, SHORT_SLOW: 4, SHORT_FAST: 4, LONG_MODERATE: 8, SHORT_TURBO: 2, LONG_TURBO: 2, MEDIUM_TURBO: 2 },
  EU_868: { LONG_FAST: 1, LONG_SLOW: 2, MEDIUM_SLOW: 1, MEDIUM_FAST: 1, SHORT_SLOW: 1, SHORT_FAST: 1, LONG_MODERATE: 2 },
  EU_866: { LITE_FAST: 4, LITE_SLOW: 4 },
  EU_N_868: { NARROW_FAST: 3, NARROW_SLOW: 3 },
  CN: { LONG_FAST: 160, LONG_SLOW: 320, MEDIUM_SLOW: 160, MEDIUM_FAST: 160, SHORT_SLOW: 160, SHORT_FAST: 160, LONG_MODERATE: 320, SHORT_TURBO: 80, LONG_TURBO: 80, MEDIUM_TURBO: 80 },
  JP: { LONG_FAST: 12, LONG_SLOW: 24, MEDIUM_SLOW: 12, MEDIUM_FAST: 12, SHORT_SLOW: 12, SHORT_FAST: 12, LONG_MODERATE: 24, SHORT_TURBO: 6, LONG_TURBO: 6, MEDIUM_TURBO: 6 },
  ANZ: { LONG_FAST: 52, LONG_SLOW: 104, MEDIUM_SLOW: 52, MEDIUM_FAST: 52, SHORT_SLOW: 52, SHORT_FAST: 52, LONG_MODERATE: 104, SHORT_TURBO: 26, LONG_TURBO: 26, MEDIUM_TURBO: 26 },
  ANZ_433: { LONG_FAST: 7, LONG_SLOW: 14, MEDIUM_SLOW: 7, MEDIUM_FAST: 7, SHORT_SLOW: 7, SHORT_FAST: 7, LONG_MODERATE: 14, SHORT_TURBO: 3, LONG_TURBO: 3, MEDIUM_TURBO: 3 },
  RU: { LONG_FAST: 2, LONG_SLOW: 4, MEDIUM_SLOW: 2, MEDIUM_FAST: 2, SHORT_SLOW: 2, SHORT_FAST: 2, LONG_MODERATE: 4, SHORT_TURBO: 1, LONG_TURBO: 1, MEDIUM_TURBO: 1 },
  KR: { LONG_FAST: 12, LONG_SLOW: 24, MEDIUM_SLOW: 12, MEDIUM_FAST: 12, SHORT_SLOW: 12, SHORT_FAST: 12, LONG_MODERATE: 24, SHORT_TURBO: 6, LONG_TURBO: 6, MEDIUM_TURBO: 6 },
  TW: { LONG_FAST: 20, LONG_SLOW: 40, MEDIUM_SLOW: 20, MEDIUM_FAST: 20, SHORT_SLOW: 20, SHORT_FAST: 20, LONG_MODERATE: 40, SHORT_TURBO: 10, LONG_TURBO: 10, MEDIUM_TURBO: 10 },
  IN: { LONG_FAST: 8, LONG_SLOW: 16, MEDIUM_SLOW: 8, MEDIUM_FAST: 8, SHORT_SLOW: 8, SHORT_FAST: 8, LONG_MODERATE: 16, SHORT_TURBO: 4, LONG_TURBO: 4, MEDIUM_TURBO: 4 },
  NZ_865: { LONG_FAST: 16, LONG_SLOW: 32, MEDIUM_SLOW: 16, MEDIUM_FAST: 16, SHORT_SLOW: 16, SHORT_FAST: 16, LONG_MODERATE: 32, SHORT_TURBO: 8, LONG_TURBO: 8, MEDIUM_TURBO: 8 },
  TH: { LONG_FAST: 20, LONG_SLOW: 40, MEDIUM_SLOW: 20, MEDIUM_FAST: 20, SHORT_SLOW: 20, SHORT_FAST: 20, LONG_MODERATE: 40, SHORT_TURBO: 10, LONG_TURBO: 10, MEDIUM_TURBO: 10 },
  UA_433: { LONG_FAST: 7, LONG_SLOW: 14, MEDIUM_SLOW: 7, MEDIUM_FAST: 7, SHORT_SLOW: 7, SHORT_FAST: 7, LONG_MODERATE: 14, SHORT_TURBO: 3, LONG_TURBO: 3, MEDIUM_TURBO: 3 },
  MY_433: { LONG_FAST: 8, LONG_SLOW: 16, MEDIUM_SLOW: 8, MEDIUM_FAST: 8, SHORT_SLOW: 8, SHORT_FAST: 8, LONG_MODERATE: 16, SHORT_TURBO: 4, LONG_TURBO: 4, MEDIUM_TURBO: 4 },
  MY_919: { LONG_FAST: 20, LONG_SLOW: 40, MEDIUM_SLOW: 20, MEDIUM_FAST: 20, SHORT_SLOW: 20, SHORT_FAST: 20, LONG_MODERATE: 40, SHORT_TURBO: 10, LONG_TURBO: 10, MEDIUM_TURBO: 10 },
  SG_923: { LONG_FAST: 32, LONG_SLOW: 64, MEDIUM_SLOW: 32, MEDIUM_FAST: 32, SHORT_SLOW: 32, SHORT_FAST: 32, LONG_MODERATE: 64, SHORT_TURBO: 16, LONG_TURBO: 16, MEDIUM_TURBO: 16 },
  PH_433: { LONG_FAST: 7, LONG_SLOW: 14, MEDIUM_SLOW: 7, MEDIUM_FAST: 7, SHORT_SLOW: 7, SHORT_FAST: 7, LONG_MODERATE: 14, SHORT_TURBO: 3, LONG_TURBO: 3, MEDIUM_TURBO: 3 },
  PH_868: { LONG_FAST: 6, LONG_SLOW: 11, MEDIUM_SLOW: 6, MEDIUM_FAST: 6, SHORT_SLOW: 6, SHORT_FAST: 6, LONG_MODERATE: 11, SHORT_TURBO: 3, LONG_TURBO: 3, MEDIUM_TURBO: 3 },
  PH_915: { LONG_FAST: 12, LONG_SLOW: 24, MEDIUM_SLOW: 12, MEDIUM_FAST: 12, SHORT_SLOW: 12, SHORT_FAST: 12, LONG_MODERATE: 24, SHORT_TURBO: 6, LONG_TURBO: 6, MEDIUM_TURBO: 6 },
  KZ_433: { LONG_FAST: 7, LONG_SLOW: 14, MEDIUM_SLOW: 7, MEDIUM_FAST: 7, SHORT_SLOW: 7, SHORT_FAST: 7, LONG_MODERATE: 14, SHORT_TURBO: 3, LONG_TURBO: 3, MEDIUM_TURBO: 3 },
  KZ_863: { LONG_FAST: 20, LONG_SLOW: 40, MEDIUM_SLOW: 20, MEDIUM_FAST: 20, SHORT_SLOW: 20, SHORT_FAST: 20, LONG_MODERATE: 40, SHORT_TURBO: 10, LONG_TURBO: 10, MEDIUM_TURBO: 10 },
  NP_865: { LONG_FAST: 12, LONG_SLOW: 24, MEDIUM_SLOW: 12, MEDIUM_FAST: 12, SHORT_SLOW: 12, SHORT_FAST: 12, LONG_MODERATE: 24, SHORT_TURBO: 6, LONG_TURBO: 6, MEDIUM_TURBO: 6 },
  BR_902: { LONG_FAST: 22, LONG_SLOW: 44, MEDIUM_SLOW: 22, MEDIUM_FAST: 22, SHORT_SLOW: 22, SHORT_FAST: 22, LONG_MODERATE: 44, SHORT_TURBO: 11, LONG_TURBO: 11, MEDIUM_TURBO: 11 },
}
const FIRMWARE_LICENSED = ['ITU1_2M', 'ITU2_2M', 'ITU3_2M', 'ITU2_125CM', 'ITU1_70CM', 'ITU2_70CM', 'ITU3_70CM']
// The firmware's wideLora regions. A board without a 2.4 GHz radio refuses them, and the flasher can't tell which
// boards have one, so a profile from the flasher never sets one.
const FIRMWARE_WIDE = ['LORA_24']

const regionCode = (name: string) => Protobuf.Config.Config_LoRaConfig_RegionCode[name as keyof typeof Protobuf.Config.Config_LoRaConfig_RegionCode] as number
const presetCode = (name: string) => Protobuf.Config.Config_LoRaConfig_ModemPreset[name as keyof typeof Protobuf.Config.Config_LoRaConfig_ModemPreset] as number
const allPresets = Object.values(Protobuf.Config.Config_LoRaConfig_ModemPreset).filter((v): v is number => typeof v === 'number')

describe('region table', () => {
  it('knows exactly the regions the firmware lets a profile set', () => {
    expect(Object.keys(REGIONS).sort()).toEqual(Object.keys(FIRMWARE_SLOTS).sort())
  })

  it.each(Object.entries(FIRMWARE_SLOTS))('offers %s\'s presets with the firmware\'s slot counts', (region, slots) => {
    const code = regionCode(region)
    expect(regionSupported(code)).toBe(true)
    expect(regionLicensedOnly(code)).toBe(false)
    expect(regionNeedsWideRadio(code)).toBe(false)
    for (const preset of allPresets) {
      const name = Protobuf.Config.Config_LoRaConfig_ModemPreset[preset]!
      expect(presetAllowed(code, preset), `${region} ${name}`).toBe(name in slots)
      if (name in slots) expect(frequencySlotCount(code, preset), `${region} ${name}`).toBe(slots[name])
    }
  })

  it.each(FIRMWARE_LICENSED)('treats %s as licensed only', (region) => {
    expect(regionSupported(regionCode(region))).toBe(false)
    expect(regionLicensedOnly(regionCode(region))).toBe(true)
  })

  it.each(FIRMWARE_WIDE)('refuses %s, which needs a 2.4 GHz radio', (region) => {
    expect(regionSupported(regionCode(region))).toBe(false)
    expect(regionNeedsWideRadio(regionCode(region))).toBe(true)
  })

  it('offers, without a region, only the presets some region a profile may set offers', () => {
    const offered = new Set(Object.values(FIRMWARE_SLOTS).flatMap(slots => Object.keys(slots)))
    for (const preset of allPresets)
      expect(presetOffered(preset), Protobuf.Config.Config_LoRaConfig_ModemPreset[preset]).toBe(offered.has(Protobuf.Config.Config_LoRaConfig_ModemPreset[preset]!))
    expect(presetOffered(presetCode('VERY_LONG_SLOW'))).toBe(false)
    expect(presetOffered(presetCode('TINY_FAST'))).toBe(false)
  })

  it('knows no slots for an unset or unknown region', () => {
    expect(regionSupported(0)).toBe(false)
    expect(frequencySlotCount(0, presetCode('LONG_FAST'))).toBeUndefined()
    expect(regionSupported(999)).toBe(false)
  })
})
