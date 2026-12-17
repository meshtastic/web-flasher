import { describe, expect, it } from 'vitest'
import { convertToBinaryString } from '../fileUtils'
import { applyProfileToEspApp, applyProfileToEspFactory, binaryStringToBytes, profiledFileName } from './apply'
import { encodeFactoryProfile } from './encode'
import { HEADER_SIZE, MAGIC, SLOT_SIZE, verifyEsp32Image } from './slot'

async function appImage(): Promise<Uint8Array> {
  const seg = new Uint8Array(SLOT_SIZE + 64)
  seg.set(MAGIC, 32)
  seg[48] = 1
  seg[50] = HEADER_SIZE
  const parts: number[] = [0xE9, 1, 2, 0x20, 0, 0, 0x08, 0x40, 0xEE, 0, 0, 0, 0x09, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]
  parts.push(0x20, 0, 0x40, 0x3F, seg.length & 0xFF, (seg.length >>> 8) & 0xFF, 0, 0)
  let c = 0xEF
  for (const b of seg) {
    parts.push(b)
    c ^= b
  }
  while ((parts.length + 1) % 16) parts.push(0)
  parts.push(c)
  const body = Uint8Array.from(parts)
  const out = new Uint8Array(body.length + 32)
  out.set(body)
  out.set(new Uint8Array(await crypto.subtle.digest('SHA-256', body)), body.length)
  return out
}

const payload = encodeFactoryProfile({ name: 'Club' })

describe('binary string round trip', () => {
  it('keeps every byte value', () => {
    const all = Uint8Array.from({ length: 256 }, (_, i) => i)
    expect(Array.from(binaryStringToBytes(convertToBinaryString(all)))).toEqual(Array.from(all))
  })
})

describe('applyProfileToEspApp', () => {
  it('returns a valid patched app image', async () => {
    const out = binaryStringToBytes(await applyProfileToEspApp(convertToBinaryString(await appImage()), payload))
    expect(await verifyEsp32Image(out)).toBe(true)
  })
})

describe('applyProfileToEspFactory', () => {
  it('patches only the app at its partition offset and keeps the bootloader bytes', async () => {
    const app = await appImage()
    const factory = new Uint8Array(0x10000 + app.length)
    factory[0] = 0xE9 // a bootloader image also starts with the ESP magic; it must not be touched
    for (let i = 1; i < 0x8000; i++) factory[i] = i & 0xFF
    factory.set(app, 0x10000)

    const out = binaryStringToBytes(await applyProfileToEspFactory(convertToBinaryString(factory), payload, 0x10000))
    expect(Buffer.from(out.subarray(0, 0x10000)).equals(Buffer.from(factory.subarray(0, 0x10000)))).toBe(true)
    expect(await verifyEsp32Image(out.subarray(0x10000))).toBe(true)
    expect(Buffer.from(out.subarray(0x10000)).equals(Buffer.from(app))).toBe(false)
  })

  it('refuses an app offset outside the image', async () => {
    await expect(applyProfileToEspFactory(convertToBinaryString(new Uint8Array(100)), payload, 0x10000)).rejects.toThrow(/outside/)
  })
})

describe('profiledFileName', () => {
  it('appends a filesystem-safe slug of the profile name', () => {
    expect(profiledFileName('firmware-t-echo-2.8.0.abc.uf2', 'Hamvention 2027!')).toBe('firmware-t-echo-2.8.0.abc-hamvention-2027.uf2')
    expect(profiledFileName('firmware.uf2', '***')).toBe('firmware-profile.uf2')
  })
})
