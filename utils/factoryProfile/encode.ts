// Encodes a FactoryProfile (meshtastic/protobufs factory_profile.proto) for the firmware's profile slot.
//
// The firmware merges the profile onto its defaults: a setting the profile carries overrides the
// default, one it leaves out keeps it. Every setting has explicit presence (proto3 optional), so this
// encoder writes exactly the keys present in the input object, zero values included, as generated
// code does for optional fields. That is what lets a profile turn off something that is on by
// default, such as lora.txEnabled = false.
//
// The profile's config and moduleConfig are a subset of LocalConfig and LocalModuleConfig with the
// same field numbers, and channels are ChannelSettings, so those are encoded by walking the
// protobuf-es descriptors in @meshtastic/core and their numbers always come from the schema.

import { Protobuf } from '@meshtastic/core'
import { FactoryProfileError } from './slot'

// Minimal view of the protobuf-es v2 descriptors this encoder walks.
interface DescMessage { typeName: string, fields: readonly DescField[] }
interface DescField {
  number: number
  localName: string
  name: string
  fieldKind: 'scalar' | 'enum' | 'message' | 'list' | 'map'
  listKind?: 'scalar' | 'enum' | 'message'
  scalar?: number
  message?: DescMessage
  oneof?: unknown
}

// protobuf-es ScalarType
const S = { DOUBLE: 1, FLOAT: 2, INT64: 3, UINT64: 4, INT32: 5, FIXED64: 6, FIXED32: 7, BOOL: 8, STRING: 9, BYTES: 12, UINT32: 13, SFIXED32: 15, SFIXED64: 16, SINT32: 17, SINT64: 18 } as const
const ENUM = -1

class Writer {
  private bytes: number[] = []

  varint(v: bigint | number): void {
    let n = BigInt.asUintN(64, BigInt(v))
    while (n >= 0x80n) {
      this.bytes.push(Number(n & 0x7Fn) | 0x80)
      n >>= 7n
    }
    this.bytes.push(Number(n))
  }

  tag(field: number, wire: number): void {
    this.varint((field << 3) | wire)
  }

  fixed32(v: number): void {
    const b = new Uint8Array(4)
    new DataView(b.buffer).setUint32(0, v >>> 0, true)
    this.raw(b)
  }

  raw(b: Uint8Array): void {
    for (const x of b) this.bytes.push(x)
  }

  lengthDelimited(field: number, b: Uint8Array): void {
    this.tag(field, 2)
    this.varint(b.length)
    this.raw(b)
  }

  finish(): Uint8Array {
    return Uint8Array.from(this.bytes)
  }
}

function fail(path: string, why: string): never {
  throw new FactoryProfileError(`${path}: ${why}`)
}

function asInt(path: string, v: unknown, min: bigint, max: bigint): bigint {
  if (typeof v !== 'number' && typeof v !== 'bigint') fail(path, 'must be a number')
  if (typeof v === 'number' && !Number.isInteger(v)) fail(path, 'must be a whole number')
  const n = BigInt(v)
  if (n < min || n > max) fail(path, `must be between ${min} and ${max}`)
  return n
}

const I32 = [-(2n ** 31n), 2n ** 31n - 1n] as const
const U32 = [0n, 2n ** 32n - 1n] as const
const I64 = [-(2n ** 63n), 2n ** 63n - 1n] as const
const U64 = [0n, 2n ** 64n - 1n] as const

function writeScalar(w: Writer, field: number, type: number, v: unknown, path: string): void {
  switch (type) {
    case S.BOOL:
      if (typeof v !== 'boolean') fail(path, 'must be true or false')
      w.tag(field, 0)
      w.varint(v ? 1 : 0)
      return
    case S.STRING:
      if (typeof v !== 'string') fail(path, 'must be text')
      w.lengthDelimited(field, new TextEncoder().encode(v))
      return
    case S.BYTES:
      if (!(v instanceof Uint8Array)) fail(path, 'must be bytes')
      w.lengthDelimited(field, v)
      return
    case ENUM:
    case S.INT32:
      w.tag(field, 0)
      w.varint(asInt(path, v, ...I32)) // negative int32 is sign-extended to 10 bytes
      return
    case S.UINT32:
      w.tag(field, 0)
      w.varint(asInt(path, v, ...U32))
      return
    case S.INT64:
      w.tag(field, 0)
      w.varint(asInt(path, v, ...I64))
      return
    case S.UINT64:
      w.tag(field, 0)
      w.varint(asInt(path, v, ...U64))
      return
    case S.SINT32: {
      const n = asInt(path, v, ...I32)
      w.tag(field, 0)
      w.varint(n >= 0n ? n * 2n : -n * 2n - 1n)
      return
    }
    case S.FIXED32:
      w.tag(field, 5)
      w.fixed32(Number(asInt(path, v, ...U32)))
      return
    case S.SFIXED32:
      w.tag(field, 5)
      w.fixed32(Number(asInt(path, v, ...I32)))
      return
    case S.FLOAT: {
      if (typeof v !== 'number' || !Number.isFinite(v)) fail(path, 'must be a finite number')
      const b = new Uint8Array(4)
      new DataView(b.buffer).setFloat32(0, v, true)
      w.tag(field, 5)
      w.raw(b)
      return
    }
    default:
      fail(path, `unsupported field type ${type}`)
  }
}

/** Encode the keys present in `obj` against `desc`. Unknown keys are an error, not silently dropped. */
export function encodeMessage(desc: DescMessage, obj: Record<string, unknown>, path = desc.typeName): Uint8Array {
  const byName = new Map(desc.fields.map(f => [f.localName, f]))
  const w = new Writer()
  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined || key === '$typeName' || key === '$unknown') continue
    const f = byName.get(key)
    const p = `${path}.${key}`
    if (!f) fail(p, 'is not a field of this message')
    if (f.oneof) fail(p, 'oneof fields are not supported in a profile')
    switch (f.fieldKind) {
      case 'scalar':
        writeScalar(w, f.number, f.scalar!, value, p)
        break
      case 'enum':
        writeScalar(w, f.number, ENUM, value, p)
        break
      case 'message':
        if (typeof value !== 'object' || value === null || value instanceof Uint8Array) fail(p, 'must be an object')
        w.lengthDelimited(f.number, encodeMessage(f.message!, value as Record<string, unknown>, p))
        break
      case 'list': {
        if (!Array.isArray(value)) fail(p, 'must be a list')
        value.forEach((item, i) => {
          const ip = `${p}[${i}]`
          if (f.listKind === 'message') w.lengthDelimited(f.number, encodeMessage(f.message!, item, ip))
          else writeScalar(w, f.number, f.listKind === 'enum' ? ENUM : f.scalar!, item, ip)
        })
        break
      }
      default:
        fail(p, 'map fields are not supported in a profile')
    }
  }
  return w.finish()
}

// ---- FactoryProfile ----

export const FACTORY_PROFILE_FORMAT_VERSION = 1

export interface OemSplashInput {
  text?: string
  fontSize?: 0 | 1 | 2
  imageWidth?: number
  imageHeight?: number
  imageXbm?: Uint8Array
}

export interface FixedPositionInput {
  latitudeI: number
  longitudeI: number
  altitude?: number
}

/** Runs the image in event mode. The device can't turn it off; only flashing another image ends it. */
export interface EventModeInput {
  /** 0 to 7. Leave it out for the firmware's event default of 3. */
  hopLimit?: number
  /** The FirmwareEdition the node reports, 16 or above (an event edition). */
  edition: number
}

/** Plain-object profile. Leave a key out to keep the firmware default; include it (even as 0/false) to set it. */
export interface FactoryProfileInput {
  name: string
  longName?: string
  shortName?: string
  config?: Record<string, unknown>
  moduleConfig?: Record<string, unknown>
  channels?: Array<Record<string, unknown>>
  cannedMessages?: string
  splash?: OemSplashInput
  fixedPosition?: FixedPositionInput
  ringtone?: string
  eventMode?: EventModeInput
}

const field = (number: number, localName: string, fieldKind: DescField['fieldKind'], extra: Partial<DescField> = {}): DescField =>
  ({ number, localName, name: localName, fieldKind, ...extra })

/**
 * The settings a profile can carry: FactoryProfile.ConfigDefaults and ModuleConfigDefaults in
 * factory_profile.proto. They keep the names and numbers of LocalConfig and LocalModuleConfig, and the
 * firmware ignores any other field, so the encoder refuses one.
 */
export const PROFILE_SETTINGS = {
  config: {
    device: ['role', 'rebroadcastMode', 'nodeInfoBroadcastSecs', 'tzdef'],
    position: ['positionBroadcastSecs', 'positionBroadcastSmartEnabled', 'gpsMode'],
    network: ['wifiEnabled', 'wifiSsid', 'wifiPsk'],
    lora: ['modemPreset', 'region', 'hopLimit', 'txEnabled', 'txPower', 'channelNum', 'ignoreMqtt', 'configOkToMqtt'],
    bluetooth: ['mode', 'fixedPin'],
    security: ['adminKey', 'isManaged'],
  },
  moduleConfig: {
    mqtt: ['enabled', 'address', 'username', 'password', 'encryptionEnabled', 'tlsEnabled', 'root'],
  },
} as const

/** `desc` cut down to the listed sections and fields, keeping the schema's numbers and types. */
function settingsSubset(desc: DescMessage, typeName: string, sections: Readonly<Record<string, readonly string[]>>): DescMessage {
  const pick = (m: DescMessage, name: string): DescField => {
    const f = m.fields.find(x => x.localName === name)
    if (!f) throw new Error(`${m.typeName} has no field ${name}`)
    return f
  }
  return {
    typeName,
    fields: Object.entries(sections).map(([section, names]) => {
      const f = pick(desc, section)
      return { ...f, message: { typeName: `${typeName}.${section}`, fields: names.map(n => pick(f.message!, n)) } }
    }),
  }
}

const OemSplashDesc: DescMessage = {
  typeName: 'meshtastic.FactoryProfile.OemSplash',
  fields: [
    field(1, 'text', 'scalar', { scalar: S.STRING }),
    field(2, 'fontSize', 'enum'),
    field(3, 'imageWidth', 'scalar', { scalar: S.UINT32 }),
    field(4, 'imageHeight', 'scalar', { scalar: S.UINT32 }),
    field(5, 'imageXbm', 'scalar', { scalar: S.BYTES }),
  ],
}

const FixedPositionDesc: DescMessage = {
  typeName: 'meshtastic.FactoryProfile.FixedPosition',
  fields: [
    field(1, 'latitudeI', 'scalar', { scalar: S.SFIXED32 }),
    field(2, 'longitudeI', 'scalar', { scalar: S.SFIXED32 }),
    field(3, 'altitude', 'scalar', { scalar: S.INT32 }),
  ],
}

const EventModeDesc: DescMessage = {
  typeName: 'meshtastic.FactoryProfile.EventMode',
  fields: [
    field(1, 'hopLimit', 'scalar', { scalar: S.UINT32 }),
    field(2, 'edition', 'enum'),
  ],
}

function factoryProfileDesc(): DescMessage {
  return {
    typeName: 'meshtastic.FactoryProfile',
    fields: [
      field(1, 'version', 'scalar', { scalar: S.UINT32 }),
      field(2, 'name', 'scalar', { scalar: S.STRING }),
      field(3, 'longName', 'scalar', { scalar: S.STRING }),
      field(4, 'shortName', 'scalar', { scalar: S.STRING }),
      field(5, 'config', 'message', {
        message: settingsSubset(Protobuf.LocalOnly.LocalConfigSchema as unknown as DescMessage, 'meshtastic.FactoryProfile.ConfigDefaults', PROFILE_SETTINGS.config),
      }),
      field(6, 'moduleConfig', 'message', {
        message: settingsSubset(Protobuf.LocalOnly.LocalModuleConfigSchema as unknown as DescMessage, 'meshtastic.FactoryProfile.ModuleConfigDefaults', PROFILE_SETTINGS.moduleConfig),
      }),
      field(7, 'channels', 'list', { listKind: 'message', message: Protobuf.Channel.ChannelSettingsSchema as unknown as DescMessage }),
      field(8, 'cannedMessages', 'scalar', { scalar: S.STRING }),
      field(9, 'splash', 'message', { message: OemSplashDesc }),
      field(10, 'fixedPosition', 'message', { message: FixedPositionDesc }),
      field(11, 'ringtone', 'scalar', { scalar: S.STRING }),
      field(12, 'eventMode', 'message', { message: EventModeDesc }),
    ],
  }
}

export function encodeFactoryProfile(input: FactoryProfileInput): Uint8Array {
  return encodeMessage(factoryProfileDesc(), { version: FACTORY_PROFILE_FORMAT_VERSION, ...input } as Record<string, unknown>)
}
