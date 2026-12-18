import { describe, expect, it } from 'vitest'
import { encodeFactoryProfile, PROFILE_SETTINGS } from './encode'
import {
  base64ToBytes, emptyProfileForm, fitLogo, formToProfile, FormError, invertXbm, parseFormFile, rgbaToXbm, serializeForm,
  type ProfileForm,
} from './form'
import { validateFactoryProfile } from './validate'

describe('formToProfile', () => {
  it('writes nothing but the name for an untouched form', () => {
    const f = emptyProfileForm()
    f.name = ' Club '
    expect(formToProfile(f)).toEqual({ name: 'Club' })
  })

  it('writes the region and preset as chosen, and nothing for use_preset', () => {
    // A preset in a profile turns use_preset on in the firmware, which ignores a use_preset field
    const f = { ...emptyProfileForm(), name: 'X', region: 1, modemPreset: 4 }
    expect(formToProfile(f).config).toEqual({ lora: { region: 1, modemPreset: 4 } })
    const regionOnly = { ...emptyProfileForm(), name: 'X', region: 1, channelNum: 20 }
    expect(formToProfile(regionOnly).config).toEqual({ lora: { region: 1, channelNum: 20 } })
  })

  it('keeps an explicit false so it reaches the firmware', () => {
    const f = { ...emptyProfileForm(), name: 'X', txEnabled: false, mqttEnabled: false }
    const p = formToProfile(f)
    expect(p.config).toEqual({ lora: { txEnabled: false } })
    expect(p.moduleConfig).toEqual({ mqtt: { enabled: false } })
  })

  it('turns a Bluetooth PIN into fixed-PIN pairing', () => {
    const f = { ...emptyProfileForm(), name: 'X', bluetoothFixedPin: 123456 }
    expect(formToProfile(f).config).toEqual({ bluetooth: { mode: 1, fixedPin: 123456 } })
  })

  it('decodes channel and admin keys from base64, with the default key for a blank channel key', () => {
    const f = emptyProfileForm()
    f.name = 'X'
    f.channels = [{ name: 'Ev', psk: '', positionPrecision: null, uplinkEnabled: false, downlinkEnabled: false }]
    f.adminKeys = ['AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=']
    const p = formToProfile(f)
    expect(Array.from(p.channels![0]!.psk as Uint8Array)).toEqual([1])
    expect((p.config!.security as { adminKey: Uint8Array[] }).adminKey[0]!.length).toBe(32)
  })

  it('reports a bad key by name', () => {
    const f = { ...emptyProfileForm(), name: 'X', adminKeys: ['not base64!'] }
    expect(() => formToProfile(f)).toThrow(/Admin key 1 is not valid base64/)
  })

  it('needs both coordinates for a fixed position and scales them by 1e7', () => {
    const f: ProfileForm = { ...emptyProfileForm(), name: 'X', fixedLatitude: 39.7, fixedLongitude: null }
    expect(formToProfile(f).fixedPosition).toBeUndefined()
    f.fixedLongitude = -84.19
    expect(formToProfile(f).fixedPosition).toEqual({ latitudeI: 397000000, longitudeI: -841900000 })
  })

  it('keeps an altitude of 0 and leaves an empty one out', () => {
    const f: ProfileForm = { ...emptyProfileForm(), name: 'X', fixedLatitude: 1, fixedLongitude: 2, fixedAltitude: 0 }
    expect(formToProfile(f).fixedPosition).toEqual({ latitudeI: 10000000, longitudeI: 20000000, altitude: 0 })
    f.fixedAltitude = null
    expect(formToProfile(f).fixedPosition).not.toHaveProperty('altitude')
  })

  it('writes event mode only when it is switched on, with an explicit zero hop limit kept', () => {
    const f: ProfileForm = { ...emptyProfileForm(), name: 'X', eventEdition: 19, eventHopLimit: 4 }
    expect(formToProfile(f).eventMode).toBeUndefined()
    f.eventMode = true
    expect(formToProfile(f).eventMode).toEqual({ edition: 19, hopLimit: 4 })
    f.eventHopLimit = 0
    expect(formToProfile(f).eventMode).toEqual({ edition: 19, hopLimit: 0 })
    f.eventHopLimit = null
    expect(formToProfile(f).eventMode).toEqual({ edition: 19 })
  })

  it('reports event mode switched on without an edition instead of writing a stock edition', () => {
    const f = { ...emptyProfileForm(), name: 'X', eventMode: true }
    expect(validateFactoryProfile(formToProfile(f)).join('\n')).toMatch(/needs an event edition/)
  })

  it('maps a fully filled form onto every profile setting and nothing else', () => {
    // The encoder refuses a setting outside PROFILE_SETTINGS, so a form field missing from it would only fail when flashing
    const f: ProfileForm = {
      ...emptyProfileForm(),
      name: 'Full', region: 1, modemPreset: 4, channelNum: 20, hopLimit: 4, txEnabled: true, txPower: 0, ignoreMqtt: false,
      okToMqtt: false, role: 1, rebroadcastMode: 0, nodeInfoBroadcastSecs: 3600, tzdef: 'EST5EDT', gpsMode: 0,
      positionBroadcastSecs: 900, smartPosition: false, isManaged: true,
      adminKeys: [btoa(String.fromCharCode(...new Uint8Array(32).fill(7))), '', ''], bluetoothFixedPin: 123456,
      wifiEnabled: false, wifiSsid: 'net', wifiPsk: 'secret12', mqttEnabled: false, mqttAddress: 'mqtt.example.org',
      mqttUsername: 'u', mqttPassword: 'p', mqttRoot: 'msh', mqttEncryption: false, mqttTls: false,
    }
    const p = formToProfile(f)
    const names = (sections: object | undefined) =>
      Object.fromEntries(Object.entries(sections ?? {}).map(([k, v]) => [k, Object.keys(v as object).sort()]))
    const sorted = (sections: Record<string, readonly string[]>) =>
      Object.fromEntries(Object.entries(sections).map(([k, v]) => [k, [...v].sort()]))
    expect(names(p.config)).toEqual(sorted(PROFILE_SETTINGS.config))
    expect(names(p.moduleConfig)).toEqual(sorted(PROFILE_SETTINGS.moduleConfig))
    expect(validateFactoryProfile(p)).toEqual([])
    expect(() => encodeFactoryProfile(p)).not.toThrow()
  })

  it('produces a profile that validates and encodes', () => {
    const f = emptyProfileForm()
    Object.assign(f, {
      name: 'Hamvention', region: 1, modemPreset: 4, channelNum: 20, hopLimit: 4, role: 1, isManaged: true,
      adminKeys: [btoa(String.fromCharCode(...new Uint8Array(32).fill(7)))], mqttEnabled: true, mqttAddress: 'mqtt.example.org',
      splashText: 'HV', logo: { width: 16, height: 2, xbm: btoa('\x01\x02\x03\x04') },
    })
    f.channels = [{ name: 'Hamvention', psk: btoa('k'.repeat(16)), positionPrecision: 13, uplinkEnabled: true, downlinkEnabled: false }]
    const p = formToProfile(f)
    expect(validateFactoryProfile(p)).toEqual([])
    expect(encodeFactoryProfile(p).length).toBeGreaterThan(50)
  })
})

describe('profile files', () => {
  it('round-trips a form', () => {
    const f = { ...emptyProfileForm(), name: 'Club', region: 3, adminKeys: ['abc=', '', ''] }
    f.channels = [{ name: 'Ev', psk: 'AQ==', positionPrecision: 13, uplinkEnabled: true, downlinkEnabled: false }]
    f.logo = { width: 8, height: 1, xbm: 'AQ==' }
    expect(parseFormFile(serializeForm(f))).toEqual(f)
    Object.assign(f, { eventMode: true, eventEdition: 17, eventHopLimit: 0 })
    expect(parseFormFile(serializeForm(f))).toEqual(f)
  })

  const fileWith = (form: Record<string, unknown>) => JSON.stringify({ format: 'meshtastic-factory-profile', version: 1, form })

  // The picker shows region 0 (UNSET) as no region, and then offers only presets some region allows. A file holding
  // one of the others must be refused, not encoded unseen: the device would keep a retired or amateur-only preset.
  it.each([2, 14, 15])('refuses imported preset %i, which the picker hides when there is no region', (modemPreset) => {
    for (const region of [null, 0]) {
      const f = parseFormFile(fileWith({ name: 'X', region, modemPreset }))
      expect(f.region).toBeNull()
      expect(validateFactoryProfile(formToProfile(f)).join(' ')).toMatch(/retired or for amateur regions only/)
    }
  })

  it('reads region 0 as no region', () => {
    const f = parseFormFile(fileWith({ name: 'X', region: 0, modemPreset: 16 }))
    expect(f.region).toBeNull()
    expect(validateFactoryProfile(formToProfile(f))).toEqual([])
  })

  it('always gives three admin key slots, so each input has a place to write', () => {
    expect(parseFormFile(fileWith({ adminKeys: ['abc='] })).adminKeys).toEqual(['abc=', '', ''])
    expect(parseFormFile(fileWith({})).adminKeys).toEqual(['', '', ''])
  })

  // A hand-edited file must not put values the form can't show (or the encoder can't take) into the profile
  it.each<[string, Record<string, unknown>]>([
    ['a region given as text', { region: 'US' }],
    ['a number that is not finite', { hopLimit: 'Infinity' }],
    ['a switch given as text', { txEnabled: 'false' }],
    ['a missing managed flag', { isManaged: null }],
    ['four admin keys', { adminKeys: ['a', 'b', 'c', 'd'] }],
    ['an admin key that is not text', { adminKeys: [1] }],
    ['a channel key that is not text', { channels: [{ name: 'A', psk: 1, positionPrecision: null, uplinkEnabled: false, downlinkEnabled: false }] }],
    ['a channel missing its switches', { channels: [{ name: 'A', psk: 'AQ==', positionPrecision: null }] }],
    ['nine channels', { channels: Array.from({ length: 9 }, () => ({ name: '', psk: 'AQ==', positionPrecision: null, uplinkEnabled: false, downlinkEnabled: false })) }],
    ['a logo with a text width', { logo: { width: '8', height: 1, xbm: 'AQ==' } }],
    ['an unknown font size', { splashFontSize: 3 }],
    ['a name that is not text', { name: 42 }],
    ['event mode given as text', { eventMode: 'true' }],
    ['an event edition given as text', { eventEdition: 'HAMVENTION' }],
  ])('refuses %s', (_label, form) => {
    expect(() => parseFormFile(fileWith(form))).toThrow(/invalid value for/)
  })

  it('fills fields missing from an older file with defaults and ignores unknown ones', () => {
    const f = parseFormFile(JSON.stringify({ format: 'meshtastic-factory-profile', version: 1, form: { name: 'Old', bogus: 1 } }))
    expect(f.name).toBe('Old')
    expect(f.channels).toEqual([])
    expect(f.eventMode).toBe(false)
    expect('bogus' in f).toBe(false)
  })

  it('refuses other JSON and newer versions', () => {
    expect(() => parseFormFile('{"a":1}')).toThrow(FormError)
    expect(() => parseFormFile('not json')).toThrow(FormError)
    expect(() => parseFormFile(JSON.stringify({ format: 'meshtastic-factory-profile', version: 2, form: {} }))).toThrow(/newer/)
  })
})

describe('base64ToBytes', () => {
  it('accepts URL-safe and unpadded keys', () => {
    expect(Array.from(base64ToBytes('-_8', 'k'))).toEqual([0xFB, 0xFF])
  })
})

describe('rgbaToXbm', () => {
  it('packs pixels least significant bit first and pads rows to whole bytes', () => {
    // 9x2 image: row 0 has pixels 0 and 8 dark; row 1 has pixel 1 dark
    const w = 9
    const h = 2
    const rgba = new Uint8Array(w * h * 4).fill(255)
    const dark = (x: number, y: number) => rgba.set([0, 0, 0, 255], (y * w + x) * 4)
    dark(0, 0)
    dark(8, 0)
    dark(1, 1)
    expect(Array.from(rgbaToXbm(rgba, w, h))).toEqual([0x01, 0x01, 0x02, 0x00])
  })

  it('treats transparent pixels as off, and inverts on request', () => {
    const rgba = Uint8Array.from([0, 0, 0, 0, 255, 255, 255, 255]) // transparent black, opaque white
    expect(Array.from(rgbaToXbm(rgba, 2, 1))).toEqual([0x00])
    expect(Array.from(rgbaToXbm(rgba, 2, 1, 128, true))).toEqual([0x03])
  })
})

describe('invertXbm', () => {
  it('flips every pixel and keeps the row padding clear', () => {
    // 10x2: two bytes a row, the second holding pixels 8 and 9 in its low bits
    const blank = new Uint8Array(4)
    expect(Array.from(invertXbm(blank, 10, 2))).toEqual([0xFF, 0x03, 0xFF, 0x03])
    const logo = Uint8Array.of(0x81, 0x02, 0x7E, 0x01)
    expect(Array.from(invertXbm(invertXbm(logo, 10, 2), 10, 2))).toEqual(Array.from(logo))
  })

  it('refuses data that does not match the size', () => {
    expect(() => invertXbm(new Uint8Array(3), 10, 2)).toThrow(FormError)
  })
})

describe('fitLogo', () => {
  it('scales down to 128x64 keeping the aspect ratio, and never up', () => {
    expect(fitLogo(512, 128)).toEqual({ width: 128, height: 32 })
    expect(fitLogo(100, 400)).toEqual({ width: 16, height: 64 })
    expect(fitLogo(50, 28)).toEqual({ width: 50, height: 28 })
  })
})
