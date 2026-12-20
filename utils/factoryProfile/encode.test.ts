import { describe, expect, it } from 'vitest'
import { encodeFactoryProfile, type FactoryProfileInput, PROFILE_SETTINGS } from './encode'
import { mqttDefaultServerPortAllowed, validateFactoryProfile } from './validate'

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

  it('writes the altitude only when given, so 0 m is a real altitude', () => {
    // altitude = 3 (18) is optional: absent leaves the node's altitude unset, an explicit 0 is sea level
    const without = encodeFactoryProfile({ name: 'X', fixedPosition: { latitudeI: 1, longitudeI: 2 } })
    expect(hex(without).endsWith('520a' + '0d01000000' + '1502000000')).toBe(true)
    const seaLevel = encodeFactoryProfile({ name: 'X', fixedPosition: { latitudeI: 1, longitudeI: 2, altitude: 0 } })
    expect(hex(seaLevel).endsWith('520c' + '0d01000000' + '1502000000' + '1800')).toBe(true)
  })

  it('produces the exact bytes the firmware contract test decodes', () => {
    // Mirrors kFlasherPayload in meshtastic/firmware test/test_factory_profile/test_main.cpp; change both together.
    const b = encodeFactoryProfile({
      name: 'Hamvention 2027',
      longName: 'Ham Node',
      shortName: 'HAM',
      config: {
        lora: { region: 1, modemPreset: 4, channelNum: 20, hopLimit: 4 },
        device: { role: 1 },
        security: { isManaged: true, adminKey: [new Uint8Array(32).fill(7)] },
      },
      moduleConfig: { mqtt: { enabled: true, address: 'mqtt.example.org', encryptionEnabled: false } },
      channels: [{ name: 'Hamvention', psk: new Uint8Array(16).fill(9) }, { name: 'Ops', psk: Uint8Array.of(1) }],
      cannedMessages: 'Hi|Bye',
      ringtone: 'x:d=4,o=5,b=100:c',
      splash: { text: 'HV', fontSize: 1, imageWidth: 16, imageHeight: 2, imageXbm: Uint8Array.of(1, 2, 3, 4) },
      fixedPosition: { latitudeI: 397000000, longitudeI: -841900000, altitude: -5 },
    })
    expect(hex(b)).toBe(''
      + '0801120f48616d76656e74696f6e20323032371a0848616d204e6f6465220348414d2a34320838011004581440040a02'
      + '08014a2420011a20070707070707070707070707070707070707070707070707070707070707070732180a1608011210'
      + '6d7174742e6578616d706c652e6f726728003a1e1a0a48616d76656e74696f6e12100909090909090909090909090909'
      + '09093a081a034f7073120101420648697c4279655a11783a643d342c6f3d352c623d3130303a634a100a024856100118'
      + '1020022a040102030452150d40bda9171520a0d1cd18fbffffffffffffffff01')
  })

  it('encodes event mode as its own message and keeps an explicit zero hop limit', () => {
    // version (0801), name "E" (120145), event_mode = 12 (62) { hop_limit = 1 (08), edition = 2 (10) }
    expect(hex(encodeFactoryProfile({ name: 'E', eventMode: { hopLimit: 4, edition: 19 } }))).toBe('0801' + '120145' + '6204' + '0804' + '1013')
    // hop_limit has explicit presence: 0 is a hop limit, so it has to reach the firmware
    expect(hex(encodeFactoryProfile({ name: 'E', eventMode: { hopLimit: 0, edition: 17 } }))).toBe('0801' + '120145' + '6204' + '0800' + '1011')
    // Left out, the firmware uses its event default of 3
    expect(hex(encodeFactoryProfile({ name: 'E', eventMode: { edition: 127 } }))).toBe('0801' + '120145' + '6202' + '107f')
  })

  it('rejects a key that is not in the schema instead of dropping it', () => {
    expect(() => encodeFactoryProfile({ name: 'X', config: { lora: { txEnabeld: false } } })).toThrow(/txEnabeld: is not a field/)
  })

  it('refuses LocalConfig fields a profile does not carry, which the firmware would ignore', () => {
    const outside: Array<Record<string, unknown>> = [
      { lora: { usePreset: true } },
      { lora: { overrideFrequency: 915 } },
      { lora: { overrideDutyCycle: true } },
      { lora: { bandwidth: 125 } },
      { version: 24 },
      { security: { privateKey: new Uint8Array(32) } },
      { security: { packetSignaturePolicy: 2 } },
      { display: { screenOnSecs: 5 } },
    ]
    for (const config of outside) expect(() => encodeFactoryProfile({ name: 'X', config })).toThrow(/is not a field/)
    expect(() => encodeFactoryProfile({ name: 'X', moduleConfig: { version: 24 } })).toThrow(/is not a field/)
    expect(() => encodeFactoryProfile({ name: 'X', moduleConfig: { mqtt: { proxyToClientEnabled: true } } })).toThrow(/is not a field/)
    expect(() => encodeFactoryProfile({ name: 'X', moduleConfig: { telemetry: { deviceUpdateInterval: 5 } } })).toThrow(/is not a field/)
  })

  it('writes every setting with its LocalConfig field number', () => {
    // factory_profile.proto's ConfigDefaults and ModuleConfigDefaults keep LocalConfig's and LocalModuleConfig's
    // numbers; the firmware's test_local_config_bytes_apply_every_profile_setting reads them from LocalConfig bytes.
    const varint = (n: number): number[] => (n < 0x80 ? [n] : [(n & 0x7F) | 0x80, ...varint(n >>> 7)])
    const value = (num: number, v: unknown): number[] => {
      if (typeof v === 'string') return [...varint((num << 3) | 2), ...varint(Buffer.byteLength(v)), ...Buffer.from(v)]
      if (v instanceof Uint8Array) return [...varint((num << 3) | 2), ...varint(v.length), ...v]
      return [...varint(num << 3), v === true ? 1 : Number(v)]
    }
    const message = (num: number, body: number[]) => [...varint((num << 3) | 2), ...varint(body.length), ...body]
    const settings: Array<['config' | 'moduleConfig', number, string, number, string, number, unknown]> = [
      ['config', 5, 'device', 1, 'role', 1, 1],
      ['config', 5, 'device', 1, 'rebroadcastMode', 6, 1],
      ['config', 5, 'device', 1, 'nodeInfoBroadcastSecs', 7, 1],
      ['config', 5, 'device', 1, 'tzdef', 11, 'UTC0'],
      ['config', 5, 'position', 2, 'positionBroadcastSecs', 1, 1],
      ['config', 5, 'position', 2, 'positionBroadcastSmartEnabled', 2, true],
      ['config', 5, 'position', 2, 'gpsMode', 13, 1],
      ['config', 5, 'network', 4, 'wifiEnabled', 1, true],
      ['config', 5, 'network', 4, 'wifiSsid', 3, 'Event'],
      ['config', 5, 'network', 4, 'wifiPsk', 4, 'secret'],
      ['config', 5, 'lora', 6, 'modemPreset', 2, 1],
      ['config', 5, 'lora', 6, 'region', 7, 1],
      ['config', 5, 'lora', 6, 'hopLimit', 8, 1],
      ['config', 5, 'lora', 6, 'txEnabled', 9, true],
      ['config', 5, 'lora', 6, 'txPower', 10, 1],
      ['config', 5, 'lora', 6, 'channelNum', 11, 1],
      ['config', 5, 'lora', 6, 'ignoreMqtt', 104, true],
      ['config', 5, 'lora', 6, 'configOkToMqtt', 105, true],
      ['config', 5, 'bluetooth', 7, 'mode', 2, 1],
      ['config', 5, 'bluetooth', 7, 'fixedPin', 3, 1],
      ['config', 5, 'security', 9, 'isManaged', 4, true],
      ['moduleConfig', 6, 'mqtt', 1, 'enabled', 1, true],
      ['moduleConfig', 6, 'mqtt', 1, 'address', 2, 'mqtt.example.org'],
      ['moduleConfig', 6, 'mqtt', 1, 'username', 3, 'event'],
      ['moduleConfig', 6, 'mqtt', 1, 'password', 4, 'secret'],
      ['moduleConfig', 6, 'mqtt', 1, 'encryptionEnabled', 5, true],
      ['moduleConfig', 6, 'mqtt', 1, 'tlsEnabled', 7, true],
      ['moduleConfig', 6, 'mqtt', 1, 'root', 8, 'msh/US'],
    ]
    const head = [0x08, 0x01, 0x12, 0x01, 0x58] // version 1, name "X"
    for (const [part, partNum, section, sectionNum, key, num, v] of settings) {
      const b = encodeFactoryProfile({ name: 'X', [part]: { [section]: { [key]: v } } })
      expect(hex(b), `${part}.${section}.${key}`).toBe(hex(Uint8Array.from([...head, ...message(partNum, message(sectionNum, value(num, v)))])))
    }
    const key = new Uint8Array(32).fill(7)
    const b = encodeFactoryProfile({ name: 'X', config: { security: { adminKey: [key] } } })
    expect(hex(b)).toBe(hex(Uint8Array.from([...head, ...message(5, message(9, value(3, key)))])))
    // Every setting the profile schema lists is covered above
    const covered = new Set(settings.map(([part, , section, , key]) => `${part}.${section}.${key}`))
    covered.add('config.security.adminKey')
    const listed = Object.entries(PROFILE_SETTINGS).flatMap(([part, sections]) =>
      Object.entries(sections as Record<string, readonly string[]>).flatMap(([section, keys]) => keys.map(k => `${part}.${section}.${k}`)))
    expect([...covered].sort()).toEqual(listed.sort())
  })

  it('rejects out-of-range and wrongly typed values', () => {
    expect(() => encodeFactoryProfile({ name: 'X', config: { lora: { hopLimit: -1 } } })).toThrow(/between 0 and/)
    expect(() => encodeFactoryProfile({ name: 'X', config: { lora: { hopLimit: 1.5 } } })).toThrow(/whole number/)
    expect(() => encodeFactoryProfile({ name: 'X', config: { lora: { txEnabled: 'no' } } })).toThrow(/true or false/)
    expect(() => encodeFactoryProfile({ name: 'X', fixedPosition: { latitudeI: 2 ** 31, longitudeI: 0 } })).toThrow(/between/)
  })
})

describe('validateFactoryProfile', () => {
  const key7 = new Uint8Array(32).fill(7)
  // The low-order point p-1 with the top bit of its last byte flipped, which Curve25519 ignores
  const weakWithTopBit = Uint8Array.from(Buffer.from('ecffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff', 'hex'))
  const ok: FactoryProfileInput = {
    name: 'Hamvention',
    config: { lora: { region: 1, hopLimit: 3 }, security: { isManaged: true, adminKey: [new Uint8Array(32).fill(7)] } },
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
    // Deprecated: the firmware's AdminModule turns these into CLIENT, and its profile check refuses them
    ['retired Router Client role', { name: 'X', config: { device: { role: 3 } } }, /Router Client/],
    ['retired Repeater role', { name: 'X', config: { device: { role: 4 } } }, /Repeater/],
    // The firmware refuses an enum value it doesn't know, with or without a region
    ['unknown role', { name: 'X', config: { device: { role: 99 } } }, /Role 99 is not one/],
    ['unknown rebroadcast mode', { name: 'X', config: { device: { rebroadcastMode: 6 } } }, /Rebroadcast mode 6/],
    ['unknown GPS mode', { name: 'X', config: { position: { gpsMode: 3 } } }, /GPS mode 3/],
    ['unknown Bluetooth pairing mode', { name: 'X', config: { bluetooth: { mode: 3 } } }, /pairing mode 3/],
    ['unknown preset without a region', { name: 'X', config: { lora: { modemPreset: 99 } } }, /Modem preset 99/],
    ['an MQTT username without a server', { name: 'X', moduleConfig: { mqtt: { username: 'event' } } }, /needs an MQTT server/],
    ['an MQTT password without a server', { name: 'X', moduleConfig: { mqtt: { address: '', password: 'secret' } } }, /needs an MQTT server/],
    ['the default MQTT server on port 1884', { name: 'X', moduleConfig: { mqtt: { address: 'mqtt.meshtastic.org:1884' } } }, /only takes port 1883 or 8883/],
    // One past the firmware's last role and preset (CLIENT_BASE and MEDIUM_TURBO)
    ['role 13', { name: 'X', config: { device: { role: 13 } } }, /Role 13 is not one/],
    ['preset 17', { name: 'X', config: { lora: { modemPreset: 17 } } }, /Modem preset 17 is not one/],
    ['fractional preset', { name: 'X', config: { lora: { modemPreset: 0.5 } } }, /Modem preset 0.5/],
    // Firmware field sizes: TX power is a signed byte and the frequency slot 16 bits, so more fails its decode
    ['TX power 128', { name: 'X', config: { lora: { txPower: 128 } } }, /TX power must be a whole number from -128 to 127/],
    ['TX power -129', { name: 'X', config: { lora: { txPower: -129 } } }, /TX power/],
    ['negative hop limit', { name: 'X', config: { lora: { hopLimit: -1 } } }, /Hop limit/],
    ['negative frequency slot', { name: 'X', config: { lora: { region: 1, channelNum: -1 } } }, /Frequency slot must be a whole number/],
    ['fractional frequency slot', { name: 'X', config: { lora: { region: 1, channelNum: 1.5 } } }, /Frequency slot must be a whole number/],
    ['position interval past 32 bits', { name: 'X', config: { position: { positionBroadcastSecs: 2 ** 32 } } }, /Position broadcast interval/],
    ['negative NodeInfo interval', { name: 'X', config: { device: { nodeInfoBroadcastSecs: -1 } } }, /NodeInfo broadcast interval must be a whole/],
    ['NodeInfo under an hour', { name: 'X', config: { device: { nodeInfoBroadcastSecs: 3599 } } }, /at least 3600/],
    ['hop limit 8', { name: 'X', config: { lora: { hopLimit: 8 } } }, /Hop limit/],
    ['slot without region', { name: 'X', config: { lora: { channelNum: 20 } } }, /needs a region/],
    // US is 26 MHz wide: 104 slots of 250 kHz (LONG_FAST), 52 of 500 kHz (SHORT_TURBO)
    ['US slot 105 on LONG_FAST', { name: 'X', config: { lora: { region: 1, modemPreset: 0, channelNum: 105 } } }, /between 1 and 104/],
    ['US slot 53 on SHORT_TURBO', { name: 'X', config: { lora: { region: 1, modemPreset: 8, channelNum: 53 } } }, /between 1 and 52/],
    ['EU_868 slot 2', { name: 'X', config: { lora: { region: 3, channelNum: 2 } } }, /between 1 and 1/],
    ['SHORT_TURBO in EU_868', { name: 'X', config: { lora: { region: 3, modemPreset: 8 } } }, /not allowed/],
    ['retired VERY_LONG_SLOW', { name: 'X', config: { lora: { region: 1, modemPreset: 2 } } }, /not allowed/],
    ['UA_868, unknown to the firmware', { name: 'X', config: { lora: { region: 15 } } }, /not supported/],
    ['ITU2_2M, an amateur band', { name: 'X', config: { lora: { region: 28 } } }, /licensed amateur operators only/],
    // The flasher can't tell which boards have a 2.4 GHz radio, and one without it throws the whole profile out
    ['LORA_24', { name: 'X', config: { lora: { region: 13 } } }, /cannot set the 2.4 GHz region/],
    ['LORA_24 with MEDIUM_TURBO', { name: 'X', config: { lora: { region: 13, modemPreset: 16 } } }, /cannot set the 2.4 GHz region/],
    // Without a region the picker offers only presets some region a profile may set allows
    ['retired VERY_LONG_SLOW without a region', { name: 'X', config: { lora: { modemPreset: 2 } } }, /retired or for amateur regions only/],
    ['amateur TINY_FAST without a region', { name: 'X', config: { lora: { modemPreset: 14 } } }, /retired or for amateur regions only/],
    ['amateur TINY_SLOW without a region', { name: 'X', config: { lora: { modemPreset: 15 } } }, /retired or for amateur regions only/],
    ['VERY_LONG_SLOW with the region UNSET', { name: 'X', config: { lora: { region: 0, modemPreset: 2 } } }, /retired or for amateur regions only/],
    // EU_866 only offers the LITE presets, so the stock LONG_FAST the device falls back to is refused there
    ['EU_866 without a preset', { name: 'X', config: { lora: { region: 29 } } }, /needs a modem preset/],
    ['LITE_FAST in EU_868', { name: 'X', config: { lora: { region: 3, modemPreset: 10 } } }, /preset is not allowed/],
    ['EU_866 slot 5 on LITE_FAST (0.4 MHz spacing)', { name: 'X', config: { lora: { region: 29, modemPreset: 10, channelNum: 5 } } }, /between 1 and 4/],
    ['short admin key', { name: 'X', config: { security: { adminKey: [new Uint8Array(31)] } } }, /31 bytes/],
    ['four admin keys', { name: 'X', config: { security: { adminKey: Array.from({ length: 4 }, () => new Uint8Array(32)) } } }, /At most 3/],
    ['managed without key', { name: 'X', config: { security: { isManaged: true } } }, /Managed mode needs at least one admin key/],
    ['managed without region', { name: 'X', config: { security: { isManaged: true, adminKey: [key7] } } }, /Managed mode needs a region/],
    ['managed with TX off', { name: 'X', config: { lora: { region: 1, txEnabled: false }, security: { isManaged: true, adminKey: [key7] } } }, /transmit on/],
    // Known Only drops messages from nodes the device hasn't met, its own app's included, and a new device has met nobody
    ['Known Only rebroadcast', { name: 'X', config: { device: { rebroadcastMode: 3 } } }, /Known Only rebroadcast cannot be set/],
    ['managed with Known Only rebroadcast', { name: 'X', config: { lora: { region: 1 }, device: { rebroadcastMode: 3 }, security: { isManaged: true, adminKey: [key7] } } }, /Known Only rebroadcast cannot be set/],
    ['all-zero admin key', { name: 'X', config: { security: { adminKey: [new Uint8Array(32)] } } }, /Admin key 1 is not a usable/],
    ['weak admin key with the ignored top bit set', { name: 'X', config: { security: { adminKey: [weakWithTopBit] } } }, /not a usable/],
    ['US slot 105 with the default preset', { name: 'X', config: { lora: { region: 1, channelNum: 105 } } }, /between 1 and 104/],
    ['seven-digit Bluetooth PIN', { name: 'X', config: { bluetooth: { fixedPin: 1000000 } } }, /six digits/],
    ['fractional Bluetooth PIN', { name: 'X', config: { bluetooth: { fixedPin: 1.5 } } }, /six digits/],
    ['time zone over 64 bytes', { name: 'X', config: { device: { tzdef: 'x'.repeat(65) } } }, /Time zone is 65 bytes/],
    ['Wi-Fi name over 32 bytes', { name: 'X', config: { network: { wifiSsid: 'x'.repeat(33) } } }, /Wi-Fi network name is 33/],
    ['Wi-Fi password over 64 bytes', { name: 'X', config: { network: { wifiPsk: 'x'.repeat(65) } } }, /Wi-Fi password is 65/],
    ['MQTT server over 63 bytes', { name: 'X', moduleConfig: { mqtt: { address: 'x'.repeat(64) } } }, /MQTT server is 64/],
    ['MQTT username over 63 bytes', { name: 'X', moduleConfig: { mqtt: { username: 'x'.repeat(64) } } }, /MQTT username is 64/],
    ['MQTT password over 31 bytes', { name: 'X', moduleConfig: { mqtt: { password: 'é'.repeat(16) } } }, /MQTT password is 32 bytes/],
    ['MQTT root over 31 bytes', { name: 'X', moduleConfig: { mqtt: { root: 'x'.repeat(32) } } }, /MQTT root topic is 32/],
    ['nine channels', { name: 'X', channels: Array.from({ length: 9 }, () => ({ psk: Uint8Array.of(1) })) }, /At most 8 channels/],
    ['empty psk', { name: 'X', channels: [{ psk: new Uint8Array(0) }] }, /1, 16 or 32/],
    ['psk index 0 (no encryption)', { name: 'X', channels: [{ psk: Uint8Array.of(0) }] }, /turns encryption off/],
    ['channel name 12 bytes', { name: 'X', channels: [{ name: 'ABCDEFGHIJKL', psk: Uint8Array.of(1) }] }, /Channel 0 name/],
    ['precision 33', { name: 'X', channels: [{ psk: Uint8Array.of(1), moduleSettings: { positionPrecision: 33 } }] }, /precision/],
    ['negative precision', { name: 'X', channels: [{ psk: Uint8Array.of(1), moduleSettings: { positionPrecision: -1 } }] }, /precision/],
    // Remote admin decodes on the primary channel, and the firmware refuses admin on a channel named "admin" in any case
    ['primary channel named admin', { name: 'X', channels: [{ name: 'admin', psk: Uint8Array.of(1) }] }, /primary channel cannot be named/],
    ['primary channel named ADMIN', { name: 'X', channels: [{ name: 'ADMIN', psk: Uint8Array.of(1) }] }, /primary channel cannot be named/],
    ['primary channel named Admin', { name: 'X', channels: [{ name: 'Admin', psk: Uint8Array.of(1) }] }, /primary channel cannot be named/],
    // The firmware's strings end at the first NUL, so it would read this one as "AdmIn" and refuse the profile
    ['primary channel named AdmIn, a NUL and more', { name: 'X', channels: [{ name: 'AdmIn\0X', psk: Uint8Array.of(1) }] }, /Channel 0 name cannot contain a NUL/],
    ['long name with a NUL', { name: 'X', longName: 'Bob\0' }, /Long name cannot contain a NUL/],
    ['MQTT password with a NUL', { name: 'X', moduleConfig: { mqtt: { password: 'pa\0ss' } } }, /MQTT password cannot contain a NUL/],
    ['logo too wide', { name: 'X', splash: { imageWidth: 129, imageHeight: 8, imageXbm: new Uint8Array(17 * 8) } }, /between 1x1 and 128x64/],
    ['logo bytes short', { name: 'X', splash: { imageWidth: 50, imageHeight: 28, imageXbm: new Uint8Array(195) } }, /needs 196/],
    ['latitude past pole', { name: 'X', fixedPosition: { latitudeI: 900000001, longitudeI: 0 } }, /Latitude/],
    ['longitude past dateline', { name: 'X', fixedPosition: { latitudeI: 0, longitudeI: -1800000001 } }, /Longitude/],
    // Mirrors test_event_mode_bounds in meshtastic/firmware test/test_factory_profile/test_main.cpp
    ['event mode without an edition', { name: 'X', eventMode: { edition: 0 } }, /needs an event edition/],
    ['event mode with a project edition', { name: 'X', eventMode: { edition: 1 } }, /needs an event edition/],
    ['event mode with edition 15', { name: 'X', eventMode: { edition: 15 } }, /needs an event edition/],
    ['event mode past the last edition', { name: 'X', eventMode: { edition: 128 } }, /needs an event edition/],
    ['event hop limit 8', { name: 'X', eventMode: { hopLimit: 8, edition: 19 } }, /Event hop limit/],
    ['fractional event hop limit', { name: 'X', eventMode: { hopLimit: 2.5, edition: 19 } }, /Event hop limit/],
    ['event mode without a region', { name: 'X', config: { lora: { hopLimit: 3 } }, eventMode: { edition: 19 } }, /Event mode needs a region/],
    ['event mode without any settings', { name: 'X', eventMode: { edition: 19 } }, /Event mode needs a region/],
    ['event mode with transmit off', { name: 'X', config: { lora: { region: 1, txEnabled: false } }, eventMode: { edition: 19 } }, /Event mode needs transmit on/],
  ]
  it.each([
    ['US slot 104 on LONG_FAST', { region: 1, modemPreset: 0, channelNum: 104 }],
    ['US slot 52 on SHORT_TURBO', { region: 1, modemPreset: 8, channelNum: 52 }],
    ['EU_868 slot 1', { region: 3, channelNum: 1 }],
    ['BR_902 slot 22 on LONG_FAST', { region: 26, modemPreset: 0, channelNum: 22 }],
    ['EU_866 slot 4 on LITE_FAST', { region: 29, modemPreset: 10, channelNum: 4 }],
    ['EU_N_868 slot 3 on NARROW_SLOW', { region: 32, modemPreset: 13, channelNum: 3 }],
    ['US slot 104 with the default preset', { region: 1, channelNum: 104 }],
    ['MEDIUM_TURBO without a region', { modemPreset: 16 }],
    ['LITE_FAST without a region, which only EU_866 offers', { modemPreset: 10 }],
    ['NARROW_SLOW without a region, which only EU_N_868 offers', { modemPreset: 13 }],
    ['LONG_FAST with the region UNSET', { region: 0, modemPreset: 0 }],
  ])('accepts %s', (_label, lora) => {
    expect(validateFactoryProfile({ name: 'X', config: { lora } })).toEqual([])
  })

  it.each<[string, FactoryProfileInput]>([
    ['managed mode with a key, a region and TX left at its default', { name: 'X', config: { lora: { region: 1 }, security: { isManaged: true, adminKey: [key7] } } }],
    ['a six-digit Bluetooth PIN', { name: 'X', config: { bluetooth: { fixedPin: 999999 } } }],
    ['strings at their limits', {
      name: 'X',
      config: { device: { tzdef: 'x'.repeat(64) }, network: { wifiSsid: 'x'.repeat(32), wifiPsk: 'x'.repeat(64) } },
      moduleConfig: { mqtt: { address: 'x'.repeat(63), username: 'x'.repeat(63), password: 'x'.repeat(31), root: 'x'.repeat(31) } },
    }],
    ['explicit zeros and falses', { name: 'X', config: { lora: { txPower: 0, hopLimit: 0, ignoreMqtt: false }, device: { nodeInfoBroadcastSecs: 0 } } }],
    ['the first event edition with hop limit 0', { name: 'X', config: { lora: { region: 1 } }, eventMode: { hopLimit: 0, edition: 16 } }],
    ['the DIY edition with hop limit 7', { name: 'X', config: { lora: { region: 1 } }, eventMode: { hopLimit: 7, edition: 127 } }],
    ['TX power at the limits of a signed byte', { name: 'X', config: { lora: { txPower: -128 } } }],
    ['TX power 127', { name: 'X', config: { lora: { txPower: 127 } } }],
    ['the last value of each enum the firmware knows', {
      name: 'X',
      config: { device: { role: 12, rebroadcastMode: 5 }, position: { gpsMode: 2 }, bluetooth: { mode: 2 }, lora: { modemPreset: 16 } },
    }],
    ['managed mode with Local Only rebroadcast', { name: 'X', config: { lora: { region: 1 }, device: { rebroadcastMode: 2 }, security: { isManaged: true, adminKey: [key7] } } }],
    ['None rebroadcast, the mode after Known Only', { name: 'X', config: { device: { rebroadcastMode: 4 } } }],
    ['a secondary channel named admin', { name: 'X', channels: [{ name: 'Event', psk: Uint8Array.of(1) }, { name: 'admin', psk: Uint8Array.of(1) }] }],
    ['a primary channel whose name only starts with admin', { name: 'X', channels: [{ name: 'admins', psk: Uint8Array.of(1) }] }],
    ['event mode without a hop limit', { name: 'X', config: { lora: { region: 1 } }, eventMode: { edition: 19 } }],
    ['event mode with transmit set on', { name: 'X', config: { lora: { region: 1, txEnabled: true } }, eventMode: { edition: 19 } }],
    ['an MQTT server without a login', { name: 'X', moduleConfig: { mqtt: { address: 'mqtt.example.org' } } }],
    ['the default MQTT server on its TLS port', { name: 'X', moduleConfig: { mqtt: { address: 'mqtt.meshtastic.org:8883' } } }],
  ])('accepts %s', (_label, profile) => {
    expect(validateFactoryProfile(profile)).toEqual([])
  })

  it.each(cases)('rejects %s', (_label, profile, message) => {
    expect(validateFactoryProfile(profile).join('\n')).toMatch(message)
  })

  // The same addresses the firmware's test_mqtt_default_server_only_on_its_own_ports uses
  it('takes the default MQTT server only on its own ports, reading the port as the firmware does', () => {
    for (const address of ['mqtt.meshtastic.org:1884', 'mqtt.meshtastic.org:1', 'mqtt.meshtastic.org:65535'])
      expect(mqttDefaultServerPortAllowed(address), address).toBe(false)
    for (const address of [
      'mqtt.meshtastic.org:1883',
      'mqtt.meshtastic.org:8883',
      'mqtt.meshtastic.org',
      'mqtt.meshtastic.org:0',
      'mqtt.meshtastic.org:65536',
      'mqtt.meshtastic.org:x',
      'mqtt.meshtastic.or:1884',
      'mqtt.meshtastic.net:1884',
      'mqtt.meshtastic.org.example:1884',
      ':1884',
    ])
      expect(mqttDefaultServerPortAllowed(address), address).toBe(true)
  })
})
