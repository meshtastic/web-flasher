// Mirror of the firmware's region table (src/mesh/RadioInterface.cpp RDEF rows and RegionProfile)
// so the builder can reject a preset or frequency slot the device would refuse. Keyed by enum name.
import { Protobuf } from '@meshtastic/core'

const STD = ['LONG_FAST', 'LONG_SLOW', 'MEDIUM_SLOW', 'MEDIUM_FAST', 'SHORT_SLOW', 'SHORT_FAST', 'LONG_MODERATE', 'SHORT_TURBO', 'LONG_TURBO', 'MEDIUM_TURBO']
const EU868 = ['LONG_FAST', 'LONG_SLOW', 'MEDIUM_SLOW', 'MEDIUM_FAST', 'SHORT_SLOW', 'SHORT_FAST', 'LONG_MODERATE']

// A RegionProfile's preset list, and the spacing between slots and padding at each side of one, in MHz
interface Profile { presets: string[], spacing: number, padding: number }
const PROFILE_STD: Profile = { presets: STD, spacing: 0, padding: 0 }
const PROFILE_EU868: Profile = { presets: EU868, spacing: 0, padding: 0 }
const PROFILE_LITE: Profile = { presets: ['LITE_FAST', 'LITE_SLOW'], spacing: 0.4, padding: 0.0375 }
const PROFILE_NARROW: Profile = { presets: ['NARROW_FAST', 'NARROW_SLOW'], spacing: 0, padding: 0.0104 }

interface Region { start: number, end: number, profile: Profile }
const r = (start: number, end: number, profile = PROFILE_STD): Region => ({ start, end, profile })

// Every region the firmware knows that a profile may set
export const REGIONS: Record<string, Region> = {
  US: r(902, 928),
  EU_433: r(433, 434),
  EU_868: r(869.4, 869.65, PROFILE_EU868),
  EU_866: r(865.6, 867.6, PROFILE_LITE),
  EU_N_868: r(869.4, 869.65, PROFILE_NARROW),
  CN: r(470, 510),
  JP: r(920.5, 923.5),
  ANZ: r(915, 928),
  ANZ_433: r(433.05, 434.79),
  RU: r(868.7, 869.2),
  KR: r(920, 923),
  TW: r(920, 925),
  IN: r(865, 867),
  NZ_865: r(864, 868),
  TH: r(920, 925),
  UA_433: r(433, 434.7),
  MY_433: r(433, 435),
  MY_919: r(919, 924),
  SG_923: r(917, 925),
  PH_433: r(433, 434.7),
  PH_868: r(868, 869.4),
  PH_915: r(915, 918),
  KZ_433: r(433.075, 434.775),
  KZ_863: r(863, 868),
  NP_865: r(865, 868),
  BR_902: r(902, 907.5),
}

// The firmware's amateur radio regions: they need a licensed owner, which a profile can't set
const LICENSED_REGIONS = ['ITU1_2M', 'ITU2_2M', 'ITU3_2M', 'ITU2_125CM', 'ITU1_70CM', 'ITU2_70CM', 'ITU3_70CM']
// The firmware's 2.4 GHz regions. Only a board with a 2.4 GHz radio can use one, and the flasher can't tell which
// boards have one: several builds carry both kinds of radio driver, and the chip on the board decides
const WIDE_REGIONS = ['LORA_24']

// Channel width in kHz on a sub-GHz radio, as modemPresetToParams() sets it
const BW: Record<string, number> = {
  SHORT_TURBO: 500, MEDIUM_TURBO: 500, LONG_TURBO: 500,
  SHORT_FAST: 250, SHORT_SLOW: 250, MEDIUM_FAST: 250, MEDIUM_SLOW: 250,
  LONG_FAST: 250, LONG_MODERATE: 125, LONG_SLOW: 125,
  LITE_FAST: 125, LITE_SLOW: 125, NARROW_FAST: 62.5, NARROW_SLOW: 62.5,
}

const regionName = (code: number) => (Protobuf.Config.Config_LoRaConfig_RegionCode[code] as string | undefined) ?? ''
const presetName = (code: number) => Protobuf.Config.Config_LoRaConfig_ModemPreset[code] as string | undefined

export function regionSupported(region: number): boolean {
  return regionName(region) in REGIONS
}

export function regionLicensedOnly(region: number): boolean {
  return LICENSED_REGIONS.includes(regionName(region))
}

export function regionNeedsWideRadio(region: number): boolean {
  return WIDE_REGIONS.includes(regionName(region))
}

/** Whether any region a profile may set offers the preset; the others are retired or amateur-only. */
export function presetOffered(preset: number): boolean {
  return Object.values(REGIONS).some(reg => reg.profile.presets.includes(presetName(preset) ?? ''))
}

/** Whether the firmware's profile for this region offers the preset. */
export function presetAllowed(region: number, preset: number): boolean {
  return REGIONS[regionName(region)]?.profile.presets.includes(presetName(preset) ?? '') ?? false
}

/** Number of frequency slots, as RadioInterface::frequencySlotCount computes it; undefined when unknown. */
export function frequencySlotCount(region: number, preset = 0): number | undefined {
  const reg = REGIONS[regionName(region)]
  const bw = BW[presetName(preset) ?? '']
  if (!reg || !bw) return undefined
  const { spacing, padding } = reg.profile
  return Math.round((reg.end - reg.start + spacing) / (spacing + padding * 2 + bw / 1000))
}
