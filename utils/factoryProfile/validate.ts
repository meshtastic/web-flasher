// Flasher-side checks that mirror the firmware's factoryProfileValidate() (src/mesh/FactoryProfile.cpp),
// so a bad profile is caught in the form instead of being silently ignored on the device.
// The firmware checks everything again; a profile it rejects is dropped whole, so catch what we can here.

import { Protobuf } from '@meshtastic/core'
import type { FactoryProfileInput } from './encode'
import { frequencySlotCount, presetAllowed, presetOffered, regionLicensedOnly, regionNeedsWideRadio, regionSupported } from './regions'

const ROUTER = 2
const ROUTER_CLIENT = 3
const REPEATER = 4
const LOST_AND_FOUND = 9
const ROUTER_LATE = 11
/** Roles the firmware refuses in a profile: router roles, and the deprecated ones AdminModule turns into CLIENT. */
export const REFUSED_ROLES: readonly number[] = [ROUTER, ROUTER_CLIENT, REPEATER, LOST_AND_FOUND, ROUTER_LATE]
const KNOWN_ONLY = 3
/** Rebroadcast modes the firmware refuses in a profile. */
export const REFUSED_REBROADCAST_MODES: readonly number[] = [KNOWN_ONLY]
// Channels::adminChannel, compared the way the firmware's strcasecmp does (ASCII letters only)
const ADMIN_CHANNEL = /^admin$/i
const HOP_MAX = 7
const UINT32_MAX = 2 ** 32 - 1
const MIN_NODE_INFO_SECS = 3600
const DEFAULT_PRESET = 0 // LONG_FAST, which the device runs when the profile sets no preset
const MAX_BLUETOOTH_PIN = 999999 // the nRF52 stack only takes six digits
const DEFAULT_MQTT_SERVER = 'mqtt.meshtastic.org' // default_mqtt_address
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

/**
 * The firmware's MQTT::isValidConfig() takes the default server only on port 1883 or 8883, and so does its profile
 * check. The port is read as its parseHostAndPort() reads it: after the first colon, and one outside 1 to 65535 is
 * ignored, which leaves the default port.
 */
export function mqttDefaultServerPortAllowed(address: string): boolean {
  const colon = address.indexOf(':')
  if (colon < 0 || address.slice(0, colon) !== DEFAULT_MQTT_SERVER) return true
  const port = Number.parseInt(address.slice(colon + 1), 10) // strtol: leading digits only, none reads as 0
  return Number.isNaN(port) || port < 1 || port > 65535 || port === 1883 || port === 8883
}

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

const Cfg = Protobuf.Config

export function validateFactoryProfile(p: FactoryProfileInput): string[] {
  const errors: string[] = []
  const text = (label: string, v: unknown, max: number) => {
    if (typeof v !== 'string') return
    // The firmware's strings end at the first NUL, so it would read less than the form shows
    if (v.includes('\0')) errors.push(`${label} cannot contain a NUL character.`)
    else if (utf8Bytes(v) > max) errors.push(`${label} is ${utf8Bytes(v)} bytes; the limit is ${max}.`)
  }
  // Bounds the firmware's field sizes set, which can be narrower than the wire type the encoder checks
  const whole = (label: string, v: unknown, min: number, max: number) => {
    if (v !== undefined && !(Number.isInteger(v) && (v as number) >= min && (v as number) <= max))
      errors.push(`${label} must be a whole number from ${min} to ${max}.`)
  }
  // The firmware refuses a value past the last one it knows; the bundled schema is what the form offers
  const known = (label: string, v: unknown, values: Record<number, string>) => {
    if (v !== undefined && !(Number.isInteger(v) && typeof values[v as number] === 'string'))
      errors.push(`${label} ${String(v)} is not one this flasher knows.`)
  }
  text('Profile name', p.name, LIMITS.name)
  if (!p.name?.trim()) errors.push('Profile name is required.')
  text('Long name', p.longName, LIMITS.longName)
  text('Short name', p.shortName, LIMITS.shortName)
  text('Canned messages', p.cannedMessages, LIMITS.cannedMessages)
  text('Ringtone', p.ringtone, LIMITS.ringtone)

  const cfg = (p.config ?? {}) as Obj
  const mod = (p.moduleConfig ?? {}) as Obj
  const device = cfg.device as Obj | undefined
  known('Role', device?.role, Cfg.Config_DeviceConfig_Role)
  if (device?.role !== undefined && REFUSED_ROLES.includes(device.role))
    errors.push('Router, Router Late, Lost and Found and the retired Router Client and Repeater roles cannot be set by a profile.')
  known('Rebroadcast mode', device?.rebroadcastMode, Cfg.Config_DeviceConfig_RebroadcastMode)
  // Known Only drops messages from nodes the device hasn't met, its own app's included, and a new device has met nobody
  if (REFUSED_REBROADCAST_MODES.includes(device?.rebroadcastMode))
    errors.push('Known Only rebroadcast cannot be set by a profile: a new device has met no nodes, so it would ignore every message, even from its own app.')
  whole('NodeInfo broadcast interval', device?.nodeInfoBroadcastSecs, 0, UINT32_MAX)
  if (device?.nodeInfoBroadcastSecs && device.nodeInfoBroadcastSecs < MIN_NODE_INFO_SECS)
    errors.push(`NodeInfo broadcast interval must be at least ${MIN_NODE_INFO_SECS} seconds.`)
  text('Time zone', device?.tzdef, LIMITS.tzdef)
  const position = cfg.position as Obj | undefined
  whole('Position broadcast interval', position?.positionBroadcastSecs, 0, UINT32_MAX)
  known('GPS mode', position?.gpsMode, Cfg.Config_PositionConfig_GpsMode)
  const network = cfg.network as Obj | undefined
  text('Wi-Fi network name', network?.wifiSsid, LIMITS.wifiSsid)
  text('Wi-Fi password', network?.wifiPsk, LIMITS.wifiPsk)
  const mqtt = mod.mqtt as Obj | undefined
  text('MQTT server', mqtt?.address, LIMITS.mqttAddress)
  text('MQTT username', mqtt?.username, LIMITS.mqttUsername)
  text('MQTT password', mqtt?.password, LIMITS.mqttPassword)
  text('MQTT root topic', mqtt?.root, LIMITS.mqttRoot)
  // With no server the device would send the login to the default public broker
  if ((mqtt?.username || mqtt?.password) && !mqtt?.address)
    errors.push('An MQTT username or password needs an MQTT server, or the device would send it to the public broker.')
  if (typeof mqtt?.address === 'string' && !mqttDefaultServerPortAllowed(mqtt.address))
    errors.push(`The default MQTT server (${DEFAULT_MQTT_SERVER}) only takes port 1883 or 8883.`)
  const bluetooth = cfg.bluetooth as Obj | undefined
  known('Bluetooth pairing mode', bluetooth?.mode, Cfg.Config_BluetoothConfig_PairingMode)
  const pin = bluetooth?.fixedPin
  if (pin !== undefined && !(Number.isInteger(pin) && pin >= 0 && pin <= MAX_BLUETOOTH_PIN))
    errors.push('Bluetooth PIN must be a whole number of up to six digits.')

  const lora = cfg.lora as Obj | undefined
  known('Modem preset', lora?.modemPreset, Cfg.Config_LoRaConfig_ModemPreset)
  whole('Hop limit', lora?.hopLimit, 0, HOP_MAX)
  // The firmware stores TX power in a signed byte and the frequency slot in 16 bits; more fails its decode
  whole('TX power', lora?.txPower, -128, 127)
  whole('Frequency slot', lora?.channelNum, 0, 65535)
  if (lora?.channelNum && !lora.region) errors.push('A frequency slot needs a region.')
  if (lora?.region && regionLicensedOnly(lora.region)) {
    errors.push('This region is for licensed amateur operators only, which a profile cannot set.')
  }
  else if (lora?.region && regionNeedsWideRadio(lora.region)) {
    errors.push('A profile cannot set the 2.4 GHz region, because the flasher can\'t tell which boards have a 2.4 GHz radio. Set it from the app after flashing.')
  }
  else if (lora?.region && !regionSupported(lora.region)) {
    errors.push('This region is not supported by the firmware.')
  }
  else if (lora?.region) {
    const preset = lora.modemPreset ?? DEFAULT_PRESET
    if (!presetAllowed(lora.region, preset)) {
      errors.push(lora.modemPreset === undefined
        ? 'This region needs a modem preset: the device would otherwise use Long Fast, which the region does not allow.'
        : 'This modem preset is not allowed in the chosen region.')
    }
    else if (lora.channelNum) {
      const slots = frequencySlotCount(lora.region, preset)
      if (slots !== undefined && lora.channelNum > slots)
        errors.push(`Frequency slot must be between 1 and ${slots} for this region and preset.`)
    }
  }
  else {
    // Without a region the picker offers only presets some region allows, so an imported file must keep to them too
    const preset = lora?.modemPreset
    if (typeof Cfg.Config_LoRaConfig_ModemPreset[preset] === 'string' && !presetOffered(preset))
      errors.push('This modem preset is retired or for amateur regions only, so a profile cannot set it.')
  }
  const sec = cfg.security as Obj | undefined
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
  // Remote admin arrives on the primary channel, and the firmware refuses admin on a channel with this name
  if (typeof channels[0]?.name === 'string' && ADMIN_CHANNEL.test(channels[0].name))
    errors.push('The primary channel cannot be named "admin": the firmware would refuse every remote admin message on it.')
  channels.forEach((ch, i) => {
    const label = `Channel ${i}`
    text(`${label} name`, ch.name, LIMITS.channelName)
    const psk: Uint8Array | undefined = ch.psk
    if (!psk || ![1, 16, 32].includes(psk.length)) errors.push(`${label} key must be 1, 16 or 32 bytes.`)
    else if (psk.length === 1 && psk[0] === 0) errors.push(`${label} key turns encryption off, which a profile cannot do.`)
    whole(`${label} position precision`, ch.moduleSettings?.positionPrecision, 0, 32)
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
    // A configured device's first event boot swaps its own radio settings for these and keeps the rest, managed mode included
    if (!lora?.region) errors.push('Event mode needs a region: a device already set up would drop its own and go silent.')
    if (lora?.txEnabled === false) errors.push('Event mode needs transmit on, or a managed device could not be administered.')
  }
  return errors
}
