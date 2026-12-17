// Mirror of the firmware's region table (src/mesh/RadioInterface.cpp RDEF rows and RegionProfile)
// so the builder can reject a preset or frequency slot the device would refuse. Keyed by enum name.
import { Protobuf } from '@meshtastic/core'

const STD = ['LONG_FAST', 'LONG_SLOW', 'MEDIUM_SLOW', 'MEDIUM_FAST', 'SHORT_SLOW', 'SHORT_FAST', 'LONG_MODERATE', 'SHORT_TURBO', 'LONG_TURBO', 'MEDIUM_TURBO']
const EU868 = ['LONG_FAST', 'LONG_SLOW', 'MEDIUM_SLOW', 'MEDIUM_FAST', 'SHORT_SLOW', 'SHORT_FAST', 'LONG_MODERATE']

interface Region { start: number, end: number, wide?: boolean, presets: string[] }
const r = (start: number, end: number, presets = STD, wide = false): Region => ({ start, end, presets, wide })

// Every region in the bundled protobufs that the firmware also knows; all use a profile with no spacing or padding.
export const REGIONS: Record<string, Region> = {
  US: r(902, 928),
  EU_433: r(433, 434),
  EU_868: r(869.4, 869.65, EU868),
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
  LORA_24: r(2400, 2483.5, STD, true),
}

const BW: Record<string, [number, number]> = {
  SHORT_TURBO: [500, 1625], MEDIUM_TURBO: [500, 1625], LONG_TURBO: [500, 1625],
  SHORT_FAST: [250, 812.5], SHORT_SLOW: [250, 812.5], MEDIUM_FAST: [250, 812.5], MEDIUM_SLOW: [250, 812.5],
  LONG_FAST: [250, 812.5], LONG_MODERATE: [125, 406.25], LONG_SLOW: [125, 406.25],
}

const regionName = (code: number) => (Protobuf.Config.Config_LoRaConfig_RegionCode[code] as string | undefined) ?? ''
const presetName = (code: number) => Protobuf.Config.Config_LoRaConfig_ModemPreset[code] as string | undefined

export function regionSupported(region: number): boolean {
  return regionName(region) in REGIONS
}

/** Whether the firmware's profile for this region offers the preset. */
export function presetAllowed(region: number, preset: number): boolean {
  return REGIONS[regionName(region)]?.presets.includes(presetName(preset) ?? '') ?? false
}

/** Number of frequency slots, as RadioInterface::frequencySlotCount computes it; undefined when unknown. */
export function frequencySlotCount(region: number, preset = 0): number | undefined {
  const reg = REGIONS[regionName(region)]
  const bw = BW[presetName(preset) ?? '']
  if (!reg || !bw) return undefined
  return Math.round((reg.end - reg.start) / ((reg.wide ? bw[1] : bw[0]) / 1000))
}
