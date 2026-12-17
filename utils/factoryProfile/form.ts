// The profile builder's form model, and its conversion to a FactoryProfileInput.
// Every field is optional: null (or an empty string) means "keep the firmware default", so only
// what the organiser actually sets is written into the profile.

import type { FactoryProfileInput } from './encode'

export interface ChannelForm {
  name: string
  psk: string // base64; "AQ==" is the default key
  positionPrecision: number | null
  uplinkEnabled: boolean
  downlinkEnabled: boolean
}

export interface LogoForm {
  width: number
  height: number
  xbm: string // base64
}

export interface ProfileForm {
  name: string
  longName: string
  shortName: string
  // LoRa
  region: number | null
  modemPreset: number | null
  channelNum: number | null
  hopLimit: number | null
  txEnabled: boolean | null
  txPower: number | null
  ignoreMqtt: boolean | null
  okToMqtt: boolean | null
  // Device
  role: number | null
  rebroadcastMode: number | null
  nodeInfoBroadcastSecs: number | null
  tzdef: string
  // Position
  gpsMode: number | null
  positionBroadcastSecs: number | null
  smartPosition: boolean | null
  fixedLatitude: number | null
  fixedLongitude: number | null
  fixedAltitude: number | null
  // Security and Bluetooth
  isManaged: boolean
  adminKeys: string[] // base64
  bluetoothFixedPin: number | null
  // Network
  wifiEnabled: boolean | null
  wifiSsid: string
  wifiPsk: string
  // MQTT
  mqttEnabled: boolean | null
  mqttAddress: string
  mqttUsername: string
  mqttPassword: string
  mqttRoot: string
  mqttEncryption: boolean | null
  mqttTls: boolean | null
  // Channels, messages, boot screen
  channels: ChannelForm[]
  cannedMessages: string
  ringtone: string
  splashText: string
  splashFontSize: 0 | 1 | 2
  logo: LogoForm | null
  // Event mode
  eventMode: boolean
  eventEdition: number | null
  eventHopLimit: number | null
}

/** FirmwareEdition values for events, as meshtastic/mesh.proto lists them. */
export const EVENT_EDITIONS = [
  { value: 16, label: 'OPEN SAUCE' },
  { value: 17, label: 'DEFCON' },
  { value: 18, label: 'BURNING MAN' },
  { value: 19, label: 'HAMVENTION' },
  { value: 20, label: 'FAB' },
  { value: 21, label: 'DRAGON CON' },
  { value: 22, label: 'CCC' },
  { value: 127, label: 'DIY EDITION' },
] as const

export function emptyProfileForm(): ProfileForm {
  return {
    name: '', longName: '', shortName: '',
    region: null, modemPreset: null, channelNum: null, hopLimit: null, txEnabled: null, txPower: null, ignoreMqtt: null, okToMqtt: null,
    role: null, rebroadcastMode: null, nodeInfoBroadcastSecs: null, tzdef: '',
    gpsMode: null, positionBroadcastSecs: null, smartPosition: null, fixedLatitude: null, fixedLongitude: null, fixedAltitude: null,
    isManaged: false, adminKeys: ['', '', ''], bluetoothFixedPin: null,
    wifiEnabled: null, wifiSsid: '', wifiPsk: '',
    mqttEnabled: null, mqttAddress: '', mqttUsername: '', mqttPassword: '', mqttRoot: '', mqttEncryption: null, mqttTls: null,
    channels: [], cannedMessages: '', ringtone: '', splashText: '', splashFontSize: 1, logo: null,
    eventMode: false, eventEdition: null, eventHopLimit: null,
  }
}

export class FormError extends Error {}

export function base64ToBytes(s: string, label: string): Uint8Array {
  const clean = s.trim().replace(/-/g, '+').replace(/_/g, '/')
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 === 1) throw new FormError(`${label} is not valid base64.`)
  const bin = atob(clean.padEnd(Math.ceil(clean.length / 4) * 4, '='))
  return Uint8Array.from(bin, c => c.charCodeAt(0))
}

export function bytesToBase64(b: Uint8Array): string {
  return btoa(String.fromCharCode(...b))
}

/** A random 256-bit channel key, as base64. */
export function randomPsk(): string {
  return bytesToBase64(crypto.getRandomValues(new Uint8Array(32)))
}

type Obj = Record<string, unknown>

/** Drop undefined values and empty objects, so unset sections are not written at all. */
function compact(o: Obj): Obj | undefined {
  const out: Obj = {}
  for (const [k, v] of Object.entries(o)) {
    if (v === undefined) continue
    if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Uint8Array)) {
      const c = compact(v as Obj)
      if (c) out[k] = c
    }
    else out[k] = v
  }
  return Object.keys(out).length ? out : undefined
}

const opt = <T>(v: T | null | ''): T | undefined => (v === null || v === '' ? undefined : v as T)
const PAIRING_FIXED_PIN = 1

export function formToProfile(f: ProfileForm): FactoryProfileInput {
  const lora = {
    region: opt(f.region),
    // Without it the device would read the slot against a custom bandwidth of 0 instead of the preset
    usePreset: f.modemPreset !== null || f.region !== null ? true : undefined,
    modemPreset: opt(f.modemPreset),
    channelNum: opt(f.channelNum),
    hopLimit: opt(f.hopLimit),
    txEnabled: opt(f.txEnabled),
    txPower: opt(f.txPower),
    ignoreMqtt: opt(f.ignoreMqtt),
    configOkToMqtt: opt(f.okToMqtt),
  }
  const adminKey = f.adminKeys.filter(k => k.trim()).map((k, i) => base64ToBytes(k, `Admin key ${i + 1}`))
  const config = compact({
    lora,
    device: {
      role: opt(f.role),
      rebroadcastMode: opt(f.rebroadcastMode),
      nodeInfoBroadcastSecs: opt(f.nodeInfoBroadcastSecs),
      tzdef: opt(f.tzdef.trim()),
    },
    position: {
      gpsMode: opt(f.gpsMode),
      positionBroadcastSecs: opt(f.positionBroadcastSecs),
      positionBroadcastSmartEnabled: opt(f.smartPosition),
    },
    security: {
      isManaged: f.isManaged ? true : undefined,
      adminKey: adminKey.length ? adminKey : undefined,
    },
    bluetooth: f.bluetoothFixedPin !== null ? { mode: PAIRING_FIXED_PIN, fixedPin: f.bluetoothFixedPin } : {},
    network: {
      wifiEnabled: opt(f.wifiEnabled),
      wifiSsid: opt(f.wifiSsid),
      wifiPsk: opt(f.wifiPsk),
    },
  })
  const moduleConfig = compact({
    mqtt: {
      enabled: opt(f.mqttEnabled),
      address: opt(f.mqttAddress.trim()),
      username: opt(f.mqttUsername),
      password: opt(f.mqttPassword),
      root: opt(f.mqttRoot.trim()),
      encryptionEnabled: opt(f.mqttEncryption),
      tlsEnabled: opt(f.mqttTls),
    },
  })
  const channels = f.channels.map((c, i) => compact({
    name: opt(c.name),
    psk: base64ToBytes(c.psk || 'AQ==', `Channel ${i} key`),
    uplinkEnabled: c.uplinkEnabled || undefined,
    downlinkEnabled: c.downlinkEnabled || undefined,
    moduleSettings: { positionPrecision: opt(c.positionPrecision) },
  })!)

  const hasFixed = f.fixedLatitude !== null && f.fixedLongitude !== null
  const splash = compact({
    text: opt(f.splashText),
    fontSize: f.splashText || f.logo ? f.splashFontSize : undefined,
    imageWidth: f.logo?.width,
    imageHeight: f.logo?.height,
    imageXbm: f.logo ? base64ToBytes(f.logo.xbm, 'Boot logo') : undefined,
  })

  const profile: FactoryProfileInput = { name: f.name.trim() }
  if (f.longName) profile.longName = f.longName
  if (f.shortName) profile.shortName = f.shortName
  if (config) profile.config = config
  if (moduleConfig) profile.moduleConfig = moduleConfig
  if (channels.length) profile.channels = channels
  if (f.cannedMessages) profile.cannedMessages = f.cannedMessages
  if (f.ringtone) profile.ringtone = f.ringtone
  if (splash) profile.splash = splash
  if (hasFixed) {
    profile.fixedPosition = {
      latitudeI: Math.round(f.fixedLatitude! * 1e7),
      longitudeI: Math.round(f.fixedLongitude! * 1e7),
      ...(f.fixedAltitude !== null ? { altitude: Math.round(f.fixedAltitude) } : {}),
    }
  }
  if (f.eventMode) {
    // No edition encodes as VANILLA, which the validator and the firmware both refuse
    profile.eventMode = {
      edition: f.eventEdition ?? 0,
      ...(f.eventHopLimit !== null ? { hopLimit: f.eventHopLimit } : {}),
    }
  }
  return profile
}

/** Saved/shared profile file. Secrets stay in it, so it is only ever saved locally by the user. */
export const PROFILE_FILE_FORMAT = 'meshtastic-factory-profile'

export function serializeForm(f: ProfileForm): string {
  return JSON.stringify({ format: PROFILE_FILE_FORMAT, version: 1, form: f }, null, 2)
}

// What each form field may hold, so a hand-edited or foreign file can't put a string where the form expects a number.
type FieldKind = 'text' | 'flag' | 'number?' | 'flag?' | 'fontSize' | 'adminKeys' | 'channels' | 'logo'
const FIELD_KINDS: { [K in keyof ProfileForm]: FieldKind } = {
  name: 'text', longName: 'text', shortName: 'text',
  region: 'number?', modemPreset: 'number?', channelNum: 'number?', hopLimit: 'number?', txEnabled: 'flag?', txPower: 'number?',
  ignoreMqtt: 'flag?', okToMqtt: 'flag?',
  role: 'number?', rebroadcastMode: 'number?', nodeInfoBroadcastSecs: 'number?', tzdef: 'text',
  gpsMode: 'number?', positionBroadcastSecs: 'number?', smartPosition: 'flag?',
  fixedLatitude: 'number?', fixedLongitude: 'number?', fixedAltitude: 'number?',
  isManaged: 'flag', adminKeys: 'adminKeys', bluetoothFixedPin: 'number?',
  wifiEnabled: 'flag?', wifiSsid: 'text', wifiPsk: 'text',
  mqttEnabled: 'flag?', mqttAddress: 'text', mqttUsername: 'text', mqttPassword: 'text', mqttRoot: 'text', mqttEncryption: 'flag?', mqttTls: 'flag?',
  channels: 'channels', cannedMessages: 'text', ringtone: 'text', splashText: 'text', splashFontSize: 'fontSize', logo: 'logo',
  eventMode: 'flag', eventEdition: 'number?', eventHopLimit: 'number?',
}
export const ADMIN_KEY_SLOTS = 3
const MAX_CHANNELS = 8

const isText = (v: unknown): v is string => typeof v === 'string'
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

function readChannel(v: unknown): ChannelForm | undefined {
  const c = v as Partial<ChannelForm> | null
  if (typeof c !== 'object' || c === null || !isText(c.name) || !isText(c.psk)) return undefined
  if (!(c.positionPrecision === null || isNumber(c.positionPrecision))) return undefined
  if (typeof c.uplinkEnabled !== 'boolean' || typeof c.downlinkEnabled !== 'boolean') return undefined
  return { name: c.name, psk: c.psk, positionPrecision: c.positionPrecision, uplinkEnabled: c.uplinkEnabled, downlinkEnabled: c.downlinkEnabled }
}

function readField(kind: FieldKind, v: unknown): { ok: boolean, value?: unknown } {
  switch (kind) {
    case 'text': return { ok: isText(v), value: v }
    case 'flag': return { ok: typeof v === 'boolean', value: v }
    case 'number?': return { ok: v === null || isNumber(v), value: v }
    case 'flag?': return { ok: v === null || typeof v === 'boolean', value: v }
    case 'fontSize': return { ok: v === 0 || v === 1 || v === 2, value: v }
    case 'adminKeys': {
      const ok = Array.isArray(v) && v.length <= ADMIN_KEY_SLOTS && v.every(isText)
      return { ok, value: ok ? [...v, '', '', ''].slice(0, ADMIN_KEY_SLOTS) : undefined }
    }
    case 'channels': {
      const channels = Array.isArray(v) && v.length <= MAX_CHANNELS ? v.map(readChannel) : undefined
      return { ok: !!channels && channels.every(Boolean), value: channels }
    }
    case 'logo': {
      if (v === null) return { ok: true, value: null }
      const l = v as Partial<LogoForm> | null
      const ok = typeof l === 'object' && l !== null && Number.isInteger(l.width) && Number.isInteger(l.height) && isText(l.xbm)
      return { ok, value: ok ? { width: l.width, height: l.height, xbm: l.xbm } : undefined }
    }
  }
}

export function parseFormFile(text: string): ProfileForm {
  let data: unknown
  try {
    data = JSON.parse(text)
  }
  catch {
    throw new FormError('Not a profile file.')
  }
  const d = data as { format?: string, version?: number, form?: Record<string, unknown> }
  if (d?.format !== PROFILE_FILE_FORMAT || d.version !== 1 || typeof d.form !== 'object' || d.form === null)
    throw new FormError('Not a profile file, or from a newer version of the flasher.')
  const base = emptyProfileForm()
  const merged = { ...base } as Record<string, unknown>
  for (const key of Object.keys(base) as Array<keyof ProfileForm>) {
    if (!(key in d.form)) continue
    const { ok, value } = readField(FIELD_KINDS[key], d.form[key])
    if (!ok) throw new FormError(`The profile file has an invalid value for ${key}.`)
    merged[key] = value
  }
  return merged as unknown as ProfileForm
}

// ---- boot logo ----

/**
 * Convert RGBA pixels to XBM (rows top to bottom, each padded to whole bytes, least significant
 * bit first). A pixel is "on" when it is darker than `threshold` and not mostly transparent,
 * matching a dark logo on a light background; `invert` flips that.
 */
export function rgbaToXbm(rgba: Uint8ClampedArray | Uint8Array, width: number, height: number, threshold = 128, invert = false): Uint8Array {
  if (rgba.length !== width * height * 4) throw new FormError('Image data does not match its size.')
  const rowBytes = Math.ceil(width / 8)
  const out = new Uint8Array(rowBytes * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      const luma = 0.299 * rgba[i]! + 0.587 * rgba[i + 1]! + 0.114 * rgba[i + 2]!
      let on = rgba[i + 3]! >= 128 && luma < threshold
      if (invert) on = !on
      if (on) out[y * rowBytes + (x >> 3)]! |= 1 << (x & 7)
    }
  }
  return out
}

/** Flip every pixel of an XBM image. The spare bits that pad each row to whole bytes stay clear. */
export function invertXbm(xbm: Uint8Array, width: number, height: number): Uint8Array {
  const rowBytes = Math.ceil(width / 8)
  if (xbm.length !== rowBytes * height) throw new FormError('Image data does not match its size.')
  const out = xbm.map(b => ~b & 0xFF)
  const lastByteMask = 0xFF >> (rowBytes * 8 - width)
  for (let y = 0; y < height; y++) out[y * rowBytes + rowBytes - 1]! &= lastByteMask
  return out
}

/** Largest size that fits 128x64 and keeps the aspect ratio. */
export function fitLogo(width: number, height: number, maxW = 128, maxH = 64): { width: number, height: number } {
  const scale = Math.min(1, maxW / width, maxH / height)
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}
