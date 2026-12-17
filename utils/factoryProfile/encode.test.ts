import { describe, expect, it } from 'vitest'
import { encodeFactoryProfile, type FactoryProfileInput } from './encode'
import { validateFactoryProfile } from './validate'

const hex = (b: Uint8Array) => Buffer.from(b).toString('hex')

describe('encodeFactoryProfile', () => {
  it('writes the format version first and only the fields given', () => {
    // version=1 (08 01), name="Club" (12 04 ...)
    expect(hex(encodeFactoryProfile({ name: 'Club' }))).toBe('0801' + '1204' + Buffer.from('Club').toString('hex'))
  })

  it('writes an explicit false so it overrides a true firmware default', () => {
    // config (2a) { lora (32) { tx_enabled = 9 (48) 00 } } - proto3 encoders would drop this field entirely
    const b = encodeFactoryProfile({ name: 'X', config: { lora: { txEnabled: false } } })
    expect(hex(b).endsWith('2a04' + '3202' + '4800')).toBe(true)
  })

  it('leaves out fields that are not present, so the firmware keeps its defaults', () => {
    const b = encodeFactoryProfile({ name: 'X', config: { lora: { region: 1 } } })
    expect(hex(b).endsWith('2a04' + '3202' + '3801')).toBe(true) // region = 7 (38)
  })

  it('encodes channels as repeated messages in order', () => {
    const b = encodeFactoryProfile({
      name: 'X',
      channels: [{ name: 'A', psk: Uint8Array.of(1) }, { name: 'B', psk: Uint8Array.of(1) }],
    })
    // channels = 7 (3a); ChannelSettings: name = 3 (1a), psk = 2 (12), in the order given
    expect(hex(b)).toContain('3a06' + '1a0141' + '120101')
    expect(hex(b)).toContain('3a06' + '1a0142' + '120101')
    expect(hex(b).indexOf('1a0141')).toBeLessThan(hex(b).indexOf('1a0142'))
  })

  it('encodes a negative altitude as a sign-extended varint and coordinates as sfixed32', () => {
    const b = encodeFactoryProfile({ name: 'X', fixedPosition: { latitudeI: -1, longitudeI: 2, altitude: -1 } })
    // fixed_position = 10 (52), len 21: 0d ffffffff, 15 02000000, 18 ffffffffffffffffff01
    expect(hex(b).endsWith('5215' + '0dffffffff' + '1502000000' + '18ffffffffffffffffff01')).toBe(true)
  })

  it('produces the exact bytes the firmware contract test decodes', () => {
    // Mirrors kFlasherPayload in meshtastic/firmware test/test_factory_profile/test_main.cpp; change both together.
    const b = encodeFactoryProfile({
      name: 'Hamvention 2027',
      longName: 'Ham Node',
      shortName: 'HAM',
      config: {
        lora: { region: 1, usePreset: true, modemPreset: 4, channelNum: 20, hopLimit: 4, txEnabled: false },
        device: { role: 1 },
        security: { isManaged: true, adminKey: [new Uint8Array(32).fill(7)] },
      },
      moduleConfig: { mqtt: { enabled: true, address: 'mqtt.example.org' } },
      channels: [{ name: 'Hamvention', psk: new Uint8Array(16).fill(9) }, { name: 'Ops', psk: Uint8Array.of(1) }],
      cannedMessages: 'Hi|Bye',
      ringtone: 'x:d=4,o=5,b=100:c',
      splash: { text: 'HV', fontSize: 1, imageWidth: 16, imageHeight: 2, imageXbm: Uint8Array.of(1, 2, 3, 4) },
      fixedPosition: { latitudeI: 397000000, longitudeI: -841900000, altitude: -5 },
    })
    expect(hex(b)).toBe(''
      + '0801120f48616d76656e74696f6e20323032371a0848616d204e6f6465220348414d2a38320c38010801100458144004'
      + '48000a0208014a2420011a20070707070707070707070707070707070707070707070707070707070707070732160a14'
      + '080112106d7174742e6578616d706c652e6f72673a1e1a0a48616d76656e74696f6e1210090909090909090909090909'
      + '090909093a081a034f7073120101420648697c4279655a11783a643d342c6f3d352c623d3130303a634a100a02485610'
      + '01181020022a040102030452150d40bda9171520a0d1cd18fbffffffffffffffff01')
  })

  it('rejects a key that is not in the schema instead of dropping it', () => {
    expect(() => encodeFactoryProfile({ name: 'X', config: { lora: { txEnabeld: false } } })).toThrow(/txEnabeld: is not a field/)
  })

  it('rejects out-of-range and wrongly typed values', () => {
    expect(() => encodeFactoryProfile({ name: 'X', config: { lora: { hopLimit: -1 } } })).toThrow(/between 0 and/)
    expect(() => encodeFactoryProfile({ name: 'X', config: { lora: { hopLimit: 1.5 } } })).toThrow(/whole number/)
    expect(() => encodeFactoryProfile({ name: 'X', config: { lora: { txEnabled: 'no' } } })).toThrow(/true or false/)
    expect(() => encodeFactoryProfile({ name: 'X', fixedPosition: { latitudeI: 2 ** 31, longitudeI: 0 } })).toThrow(/between/)
  })
})

describe('validateFactoryProfile', () => {
  const ok: FactoryProfileInput = {
    name: 'Hamvention',
    config: { lora: { region: 1, hopLimit: 3 }, security: { isManaged: true, adminKey: [new Uint8Array(32)] } },
    channels: [{ name: 'Event', psk: new Uint8Array(32) }],
    splash: { text: 'Hamvention', imageWidth: 50, imageHeight: 28, imageXbm: new Uint8Array(7 * 28) },
    fixedPosition: { latitudeI: 900000000, longitudeI: -1800000000 },
  }

  it('accepts a sound profile', () => {
    expect(validateFactoryProfile(ok)).toEqual([])
  })

  const cases: Array<[string, FactoryProfileInput, RegExp]> = [
    ['missing name', { name: ' ' }, /name is required/],
    ['long name over 24 bytes', { name: 'X', longName: 'é'.repeat(13) }, /Long name is 26 bytes/],
    ['short name over 4 bytes', { name: 'X', shortName: 'ABCDE' }, /Short name/],
    ['router role', { name: 'X', config: { device: { role: 2 } } }, /Router/],
    ['router late role', { name: 'X', config: { device: { role: 11 } } }, /Router/],
    ['lost and found role', { name: 'X', config: { device: { role: 9 } } }, /Router/],
    ['NodeInfo under an hour', { name: 'X', config: { device: { nodeInfoBroadcastSecs: 3599 } } }, /at least 3600/],
    ['hop limit 8', { name: 'X', config: { lora: { hopLimit: 8 } } }, /Hop limit/],
    ['slot without region', { name: 'X', config: { lora: { channelNum: 20 } } }, /needs a region/],
    // US is 26 MHz wide: 104 slots of 250 kHz (LONG_FAST), 52 of 500 kHz (SHORT_TURBO)
    ['US slot 105 on LONG_FAST', { name: 'X', config: { lora: { region: 1, usePreset: true, channelNum: 105 } } }, /between 1 and 104/],
    ['US slot 53 on SHORT_TURBO', { name: 'X', config: { lora: { region: 1, usePreset: true, modemPreset: 8, channelNum: 53 } } }, /between 1 and 52/],
    ['EU_868 slot 2', { name: 'X', config: { lora: { region: 3, usePreset: true, channelNum: 2 } } }, /between 1 and 1/],
    ['SHORT_TURBO in EU_868', { name: 'X', config: { lora: { region: 3, usePreset: true, modemPreset: 8 } } }, /not allowed/],
    ['retired VERY_LONG_SLOW', { name: 'X', config: { lora: { region: 1, usePreset: true, modemPreset: 2 } } }, /not allowed/],
    ['UA_868, unknown to the firmware', { name: 'X', config: { lora: { region: 15 } } }, /not supported/],
    ['private key', { name: 'X', config: { security: { privateKey: new Uint8Array(32) } } }, /key pair/],
    ['short admin key', { name: 'X', config: { security: { adminKey: [new Uint8Array(31)] } } }, /31 bytes/],
    ['four admin keys', { name: 'X', config: { security: { adminKey: Array.from({ length: 4 }, () => new Uint8Array(32)) } } }, /At most 3/],
    ['managed without key', { name: 'X', config: { security: { isManaged: true } } }, /Managed mode/],
    ['nine channels', { name: 'X', channels: Array.from({ length: 9 }, () => ({ psk: Uint8Array.of(1) })) }, /At most 8 channels/],
    ['empty psk', { name: 'X', channels: [{ psk: new Uint8Array(0) }] }, /1, 16 or 32/],
    ['channel name 12 bytes', { name: 'X', channels: [{ name: 'ABCDEFGHIJKL', psk: Uint8Array.of(1) }] }, /Channel 0 name/],
    ['precision 33', { name: 'X', channels: [{ psk: Uint8Array.of(1), moduleSettings: { positionPrecision: 33 } }] }, /precision/],
    ['logo too wide', { name: 'X', splash: { imageWidth: 129, imageHeight: 8, imageXbm: new Uint8Array(17 * 8) } }, /between 1x1 and 128x64/],
    ['logo bytes short', { name: 'X', splash: { imageWidth: 50, imageHeight: 28, imageXbm: new Uint8Array(195) } }, /needs 196/],
    ['latitude past pole', { name: 'X', fixedPosition: { latitudeI: 900000001, longitudeI: 0 } }, /Latitude/],
    ['longitude past dateline', { name: 'X', fixedPosition: { latitudeI: 0, longitudeI: -1800000001 } }, /Longitude/],
  ]
  it.each([
    ['US slot 104 on LONG_FAST', { region: 1, usePreset: true, channelNum: 104 }],
    ['US slot 52 on SHORT_TURBO', { region: 1, usePreset: true, modemPreset: 8, channelNum: 52 }],
    ['EU_868 slot 1', { region: 3, usePreset: true, channelNum: 1 }],
    ['LORA_24 slot 103 on LONG_FAST (812.5 kHz channels)', { region: 13, usePreset: true, channelNum: 103 }],
  ])('accepts %s', (_label, lora) => {
    expect(validateFactoryProfile({ name: 'X', config: { lora } })).toEqual([])
  })

  it.each(cases)('rejects %s', (_label, profile, message) => {
    expect(validateFactoryProfile(profile).join('\n')).toMatch(message)
  })
})
