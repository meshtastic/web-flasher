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
const MAX_BLUETOOTH_PIN = 999999 // the nRF52 stack only takes six digits
// FirmwareEdition 16 to 126 are events and 127 is the DIY catch-all; below 16 are stock and project editions
const FIRST_EVENT_EDITION = 16
const LAST_EDITION = 127

// Curve25519 low-order points, as Curve25519::isWeakPoint() lists them (top bit of the last byte ignored).
// CryptoEngine refuses these as peer keys, so an admin holding one could never authenticate.
const WEAK_POINTS = [
  '0000000000000000000000000000000000000000000000000000000000000000',
  '0100000000000000000000000000000000000000000000000000000000000000',
  'e0eb7a7c3b41b8ae1656e3faf19fc46ada098deb9c32b1fd866205165f49b800',
  '5f9c95bca3508c24b1d0b1559c83ef5b04445cc4581c8e86d8224eddd09f1157',
  'ecffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff7f',
].map(h => Uint8Array.from(h.match(/../g)!, b => Number.parseInt(b, 16)))

export function isWeakAdminKey(k: Uint8Array): boolean {
  return k.length === 32 && WEAK_POINTS.some(p => p.every((b, i) => ((b ^ k[i]!) & (i === 31 ? 0x7F : 0xFF)) === 0))
}

// Capacities match the nanopb max_size options, minus the terminating NUL.
export const LIMITS = {
  name: 40,
  longName: 24,
  shortName: 4,
  cannedMessages: 200,
  ringtone: 230,
  splashText: 40,
  channelName: 11,
  tzdef: 64,
  wifiSsid: 32,
  wifiPsk: 64,
  mqttAddress: 63,
  mqttUsername: 63,
  mqttPassword: 31,
  mqttRoot: 31,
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
  const text = (label: string, v: unknown, max: number) => {
    if (typeof v === 'string' && utf8Bytes(v) > max) errors.push(`${label} is ${utf8Bytes(v)} bytes; the limit is ${max}.`)
  }
  text('Profile name', p.name, LIMITS.name)
  if (!p.name?.trim()) errors.push('Profile name is required.')
  text('Long name', p.longName, LIMITS.longName)
  text('Short name', p.shortName, LIMITS.shortName)
  text('Canned messages', p.cannedMessages, LIMITS.cannedMessages)
  text('Ringtone', p.ringtone, LIMITS.ringtone)

  const cfg = (p.config ?? {}) as Obj
  const mod = (p.moduleConfig ?? {}) as Obj
  // The firmware stamps these itself when it saves; a profile's value would confuse its upgrade checks
  if (cfg.version) errors.push('config.version belongs to the firmware; leave it out.')
  if (mod.version) errors.push('moduleConfig.version belongs to the firmware; leave it out.')
  const device = cfg.device as Obj | undefined
  if (device?.role !== undefined && [ROUTER, ROUTER_LATE, LOST_AND_FOUND].includes(device.role))
    errors.push('Router, Router Late and Lost and Found roles cannot be set by a profile.')
  if (device?.nodeInfoBroadcastSecs && device.nodeInfoBroadcastSecs < MIN_NODE_INFO_SECS)
    errors.push(`NodeInfo broadcast interval must be at least ${MIN_NODE_INFO_SECS} seconds.`)
  text('Time zone', device?.tzdef, LIMITS.tzdef)
  const network = cfg.network as Obj | undefined
  text('Wi-Fi network name', network?.wifiSsid, LIMITS.wifiSsid)
  text('Wi-Fi password', network?.wifiPsk, LIMITS.wifiPsk)
  const mqtt = mod.mqtt as Obj | undefined
  text('MQTT server', mqtt?.address, LIMITS.mqttAddress)
  text('MQTT username', mqtt?.username, LIMITS.mqttUsername)
  text('MQTT password', mqtt?.password, LIMITS.mqttPassword)
  text('MQTT root topic', mqtt?.root, LIMITS.mqttRoot)
  const pin = (cfg.bluetooth as Obj | undefined)?.fixedPin
  if (pin !== undefined && !(Number.isInteger(pin) && pin >= 0 && pin <= MAX_BLUETOOTH_PIN))
    errors.push('Bluetooth PIN must be a whole number of up to six digits.')

  const lora = cfg.lora as Obj | undefined
  if (lora?.hopLimit !== undefined && lora.hopLimit > HOP_MAX) errors.push(`Hop limit must be ${HOP_MAX} or less.`)
  // Every device flashed from the image would leave the region's band plan or airtime limit
  if (lora?.overrideDutyCycle) errors.push('A profile cannot override the duty cycle limit.')
  if (lora?.overrideFrequency || lora?.frequencyOffset) errors.push('A profile cannot override the radio frequency.')
  if (lora?.usePreset === false) errors.push('Custom modem settings are not supported in a profile; choose a modem preset.')
  if (lora?.channelNum && !lora.region) errors.push('A frequency slot needs a region.')
  if (lora?.region && !regionSupported(lora.region)) {
    errors.push('This region is not supported by the firmware.')
  }
  else if (lora?.region && lora.usePreset !== false) {
    // An absent use_preset is the firmware's default, true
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
    else if (isWeakAdminKey(k)) errors.push(`Admin key ${i + 1} is not a usable public key.`)
  })
  // Managed mode turns off local admin, so remote admin has to work from the first boot
  if (sec?.isManaged) {
    if (adminKeys.length === 0) errors.push('Managed mode needs at least one admin key.')
    if (!lora?.region) errors.push('Managed mode needs a region: without one the device never makes its keys or transmits.')
    if (lora?.txEnabled === false) errors.push('Managed mode needs transmit on, or the admin never gets a reply.')
  }

  const channels = (p.channels ?? []) as Obj[]
  if (channels.length > LIMITS.channels) errors.push(`At most ${LIMITS.channels} channels.`)
  channels.forEach((ch, i) => {
    const label = `Channel ${i}`
    text(`${label} name`, ch.name, LIMITS.channelName)
    const psk: Uint8Array | undefined = ch.psk
    if (!psk || ![1, 16, 32].includes(psk.length)) errors.push(`${label} key must be 1, 16 or 32 bytes.`)
    else if (psk.length === 1 && psk[0] === 0) errors.push(`${label} key turns encryption off, which a profile cannot do.`)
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

  const ev = p.eventMode
  if (ev) {
    if (ev.hopLimit !== undefined && !(Number.isInteger(ev.hopLimit) && ev.hopLimit >= 0 && ev.hopLimit <= HOP_MAX))
      errors.push(`Event hop limit must be between 0 and ${HOP_MAX}.`)
    // An event image reporting a stock or project edition would hide the event from clients
    if (!(Number.isInteger(ev.edition) && ev.edition >= FIRST_EVENT_EDITION && ev.edition <= LAST_EDITION))
      errors.push('Event mode needs an event edition.')
  }
  return errors
}
