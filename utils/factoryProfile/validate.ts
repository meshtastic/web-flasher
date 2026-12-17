// Flasher-side checks that mirror the firmware's factoryProfileValidate() (src/mesh/FactoryProfile.cpp),
// so a bad profile is caught in the form instead of being silently ignored on the device.
// The firmware checks everything again; a profile it rejects is dropped whole, so catch what we can here.

import type { FactoryProfileInput } from './encode'
import { frequencySlotCount, presetAllowed, regionSupported } from './regions'

const ROUTER = 2
const ROUTER_LATE = 11
const LOST_AND_FOUND = 9
const HOP_MAX = 7
const MIN_NODE_INFO_SECS = 3600
const DEFAULT_PRESET = 0 // LONG_FAST, what an absent modem_preset decodes to

// Capacities match the nanopb max_size options, minus the terminating NUL.
export const LIMITS = {
  name: 40,
  longName: 24,
  shortName: 4,
  cannedMessages: 200,
  ringtone: 230,
  splashText: 40,
  channelName: 11,
  channels: 8,
  adminKeys: 3,
  imageWidth: 128,
  imageHeight: 64,
} as const

const utf8Bytes = (s: string) => new TextEncoder().encode(s).length

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- walks untyped nested config objects
type Obj = Record<string, any>

export function validateFactoryProfile(p: FactoryProfileInput): string[] {
  const errors: string[] = []
  const text = (label: string, v: string | undefined, max: number) => {
    if (v !== undefined && utf8Bytes(v) > max) errors.push(`${label} is ${utf8Bytes(v)} bytes; the limit is ${max}.`)
  }
  text('Profile name', p.name, LIMITS.name)
  if (!p.name?.trim()) errors.push('Profile name is required.')
  text('Long name', p.longName, LIMITS.longName)
  text('Short name', p.shortName, LIMITS.shortName)
  text('Canned messages', p.cannedMessages, LIMITS.cannedMessages)
  text('Ringtone', p.ringtone, LIMITS.ringtone)

  const cfg = (p.config ?? {}) as Obj
  const device = cfg.device as Obj | undefined
  if (device?.role !== undefined && [ROUTER, ROUTER_LATE, LOST_AND_FOUND].includes(device.role))
    errors.push('Router, Router Late and Lost and Found roles cannot be set by a profile.')
  if (device?.nodeInfoBroadcastSecs && device.nodeInfoBroadcastSecs < MIN_NODE_INFO_SECS)
    errors.push(`NodeInfo broadcast interval must be at least ${MIN_NODE_INFO_SECS} seconds.`)
  const lora = cfg.lora as Obj | undefined
  if (lora?.hopLimit !== undefined && lora.hopLimit > HOP_MAX) errors.push(`Hop limit must be ${HOP_MAX} or less.`)
  if (lora?.channelNum && !lora.region) errors.push('A frequency slot needs a region.')
  if (lora?.region && !regionSupported(lora.region)) {
    errors.push('This region is not supported by the firmware.')
  }
  else if (lora?.region && lora.usePreset) {
    const preset = lora.modemPreset ?? DEFAULT_PRESET
    if (!presetAllowed(lora.region, preset)) {
      errors.push('This modem preset is not allowed in the chosen region.')
    }
    else if (lora.channelNum) {
      const slots = frequencySlotCount(lora.region, preset)
      if (slots !== undefined && lora.channelNum > slots)
        errors.push(`Frequency slot must be between 1 and ${slots} for this region and preset.`)
    }
  }
  const sec = cfg.security as Obj | undefined
  if (sec?.privateKey?.length || sec?.publicKey?.length)
    errors.push('A profile must not carry a device key pair: every flashed device would share it.')
  const adminKeys: Uint8Array[] = sec?.adminKey ?? []
  if (adminKeys.length > LIMITS.adminKeys) errors.push(`At most ${LIMITS.adminKeys} admin keys.`)
  adminKeys.forEach((k, i) => {
    if (k.length !== 32) errors.push(`Admin key ${i + 1} is ${k.length} bytes; it must be 32.`)
  })
  if (sec?.isManaged && adminKeys.length === 0) errors.push('Managed mode needs at least one admin key.')

  const channels = (p.channels ?? []) as Obj[]
  if (channels.length > LIMITS.channels) errors.push(`At most ${LIMITS.channels} channels.`)
  channels.forEach((ch, i) => {
    const label = `Channel ${i}`
    text(`${label} name`, ch.name, LIMITS.channelName)
    const psk: Uint8Array | undefined = ch.psk
    if (!psk || ![1, 16, 32].includes(psk.length)) errors.push(`${label} key must be 1, 16 or 32 bytes.`)
    const precision = ch.moduleSettings?.positionPrecision
    if (precision !== undefined && precision > 32) errors.push(`${label} position precision must be 32 or less.`)
  })

  const s = p.splash
  if (s) {
    text('Boot screen text', s.text, LIMITS.splashText)
    const w = s.imageWidth ?? 0
    const h = s.imageHeight ?? 0
    const n = s.imageXbm?.length ?? 0
    if (w || h || n) {
      if (w < 1 || w > LIMITS.imageWidth || h < 1 || h > LIMITS.imageHeight)
        errors.push(`Boot logo must be between 1x1 and ${LIMITS.imageWidth}x${LIMITS.imageHeight} pixels.`)
      else if (n !== Math.ceil(w / 8) * h) errors.push(`Boot logo data is ${n} bytes; ${w}x${h} needs ${Math.ceil(w / 8) * h}.`)
    }
  }

  const pos = p.fixedPosition
  if (pos) {
    if (Math.abs(pos.latitudeI) > 900000000) errors.push('Latitude must be between -90 and 90 degrees.')
    if (Math.abs(pos.longitudeI) > 1800000000) errors.push('Longitude must be between -180 and 180 degrees.')
  }
  return errors
}
