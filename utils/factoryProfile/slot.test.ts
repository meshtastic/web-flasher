import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  crc32, fillSlot, findEmptySlot, FactoryProfileError, HEADER_SIZE, MAGIC, PAYLOAD_MAX, patchEsp32AppImage, patchUf2, SLOT_SIZE,
  verifyEsp32Image,
} from './slot'

function emptySlot(): Uint8Array {
  const s = new Uint8Array(SLOT_SIZE)
  s.set(MAGIC, 0)
  s[16] = 1 // header version
  s[18] = HEADER_SIZE
  return s
}

function u32(b: Uint8Array, o: number): number {
  return (b[o]! | (b[o + 1]! << 8) | (b[o + 2]! << 16) | (b[o + 3]! << 24)) >>> 0
}

// Builds an ESP32 app image the way esptool's elf2image lays it out, with the checksum and SHA-256
// computed here independently of the code under test.
function buildEspImage(segments: Uint8Array[], hashAppended = true): Uint8Array {
  const parts: number[] = [0xE9, segments.length, 2, 0x20, 0x00, 0x00, 0x08, 0x40]
  parts.push(0xEE, 0, 0, 0, 0x09, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, hashAppended ? 1 : 0)
  let checksum = 0xEF
  for (const [i, seg] of segments.entries()) {
    const addr = 0x3F400020 + i * 0x10000
    const len = seg.length
    parts.push(addr & 0xFF, (addr >>> 8) & 0xFF, (addr >>> 16) & 0xFF, addr >>> 24)
    parts.push(len & 0xFF, (len >>> 8) & 0xFF, (len >>> 16) & 0xFF, len >>> 24)
    for (const b of seg) {
      parts.push(b)
      checksum ^= b
    }
  }
  while ((parts.length + 1) % 16 !== 0) parts.push(0)
  parts.push(checksum)
  const body = Uint8Array.from(parts)
  if (!hashAppended) return body
  const hash = createHash('sha256').update(body).digest()
  const out = new Uint8Array(body.length + 32)
  out.set(body)
  out.set(hash, body.length)
  return out
}

function rodataWithSlot(before = 100, after = 37): Uint8Array {
  const seg = new Uint8Array(before + SLOT_SIZE + after)
  for (let i = 0; i < before; i++) seg[i] = (i * 7) & 0xFF
  seg.set(emptySlot(), before)
  for (let i = 0; i < after; i++) seg[before + SLOT_SIZE + i] = (i * 13) & 0xFF
  return seg
}

const payload = Uint8Array.from([0x08, 0x01, 0x12, 0x04, 0x54, 0x65, 0x73, 0x74]) // version=1, name="Test"

describe('crc32', () => {
  it('matches the standard CRC-32/IEEE check value', () => {
    // The firmware uses ErriezCRC32, which is CRC-32/IEEE; "123456789" -> 0xCBF43926 is that algorithm's check value.
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xCBF43926)
  })
})

describe('findEmptySlot', () => {
  it('finds the one unfilled slot', () => {
    const img = new Uint8Array(20000)
    img.set(emptySlot(), 4096)
    expect(findEmptySlot(img)).toBe(4096)
  })

  it('ignores a stray copy of the magic without a valid header', () => {
    const img = new Uint8Array(20000)
    img.set(MAGIC, 10) // a string literal elsewhere in rodata
    img.set(emptySlot(), 8192)
    expect(findEmptySlot(img)).toBe(8192)
  })

  it('refuses an image with no slot (older firmware)', () => {
    expect(() => findEmptySlot(new Uint8Array(10000))).toThrow(/no empty factory profile slot/)
  })

  it('refuses an already-filled slot rather than overwriting it', () => {
    const img = new Uint8Array(10000)
    img.set(emptySlot(), 0)
    fillSlot(img, 0, payload)
    expect(() => findEmptySlot(img)).toThrow(/no empty factory profile slot/)
  })

  it('refuses a slot whose header claims a length even if the payload is blank', () => {
    const img = emptySlot()
    img[20] = 5
    expect(() => findEmptySlot(img)).toThrow(/no empty factory profile slot/)
  })

  it('refuses two slots', () => {
    const img = new Uint8Array(SLOT_SIZE * 3)
    img.set(emptySlot(), 0)
    img.set(emptySlot(), SLOT_SIZE * 2)
    expect(() => findEmptySlot(img)).toThrow(/expected exactly one/)
  })

  it('refuses a slot cut off by the end of the image', () => {
    const img = new Uint8Array(SLOT_SIZE - 1)
    img.set(emptySlot().subarray(0, SLOT_SIZE - 1))
    expect(() => findEmptySlot(img)).toThrow(FactoryProfileError)
  })
})

describe('fillSlot', () => {
  it('writes length, CRC and payload', () => {
    const img = emptySlot()
    fillSlot(img, 0, payload)
    expect(u32(img, 20)).toBe(payload.length)
    expect(u32(img, 24)).toBe(crc32(payload))
    expect(Array.from(img.subarray(HEADER_SIZE, HEADER_SIZE + payload.length))).toEqual(Array.from(payload))
  })

  it('accepts a payload that exactly fills the slot and refuses one byte more', () => {
    expect(() => fillSlot(emptySlot(), 0, new Uint8Array(PAYLOAD_MAX).fill(1))).not.toThrow()
    expect(() => fillSlot(emptySlot(), 0, new Uint8Array(PAYLOAD_MAX + 1).fill(1))).toThrow(/slot holds/)
  })

  it('refuses an empty payload', () => {
    expect(() => fillSlot(emptySlot(), 0, new Uint8Array(0))).toThrow(/empty/)
  })
})

describe('patchEsp32AppImage', () => {
  it('fills the slot and leaves an image that passes checksum and SHA-256', async () => {
    const original = buildEspImage([new Uint8Array(64).fill(3), rodataWithSlot(), new Uint8Array(33).fill(9)])
    expect(await verifyEsp32Image(original)).toBe(true)

    const patched = await patchEsp32AppImage(original, payload)
    expect(patched.length).toBe(original.length)
    expect(await verifyEsp32Image(patched)).toBe(true)
    // Independent check: rebuild the same image with the slot already filled; bytes must match exactly.
    const seg = rodataWithSlot()
    fillSlot(seg, 100, payload)
    expect(Buffer.from(patched).equals(Buffer.from(buildEspImage([new Uint8Array(64).fill(3), seg, new Uint8Array(33).fill(9)])))).toBe(true)
  })

  it('does not modify the input', async () => {
    const original = buildEspImage([rodataWithSlot()])
    const copy = original.slice()
    await patchEsp32AppImage(original, payload)
    expect(Buffer.from(original).equals(Buffer.from(copy))).toBe(true)
  })

  it('handles an image without an appended hash', async () => {
    const patched = await patchEsp32AppImage(buildEspImage([rodataWithSlot()], false), payload)
    expect(await verifyEsp32Image(patched)).toBe(true)
  })

  it('refuses an image that is already corrupt', async () => {
    const img = buildEspImage([rodataWithSlot()])
    img[40] = img[40]! ^ 0xFF
    await expect(patchEsp32AppImage(img, payload)).rejects.toThrow(/failed its own checksum/)
  })

  it('refuses a non-ESP32 file', async () => {
    await expect(patchEsp32AppImage(new Uint8Array(100), payload)).rejects.toThrow(/Not an ESP32 app image/)
  })

  it('refuses a slot split by a segment header', async () => {
    const whole = rodataWithSlot(0, 0)
    const img = buildEspImage([whole.subarray(0, 3000), whole.subarray(3000)])
    await expect(patchEsp32AppImage(img, payload)).rejects.toThrow()
  })

  it('refuses firmware without a slot', async () => {
    await expect(patchEsp32AppImage(buildEspImage([new Uint8Array(500)]), payload)).rejects.toThrow(/no empty factory profile slot/)
  })

  it('refuses a hash flag other than 0 or 1', async () => {
    const img = buildEspImage([rodataWithSlot()], false)
    img[23] = 2 // would otherwise be read as "no hash" and the image patched anyway
    await expect(patchEsp32AppImage(img, payload)).rejects.toThrow(/unknown hash flag 2/)
  })
})

// A UF2 file with 256-byte payload blocks, the layout uf2conv.py writes for nRF52 and RP2040.
function buildUf2(flash: Uint8Array, base: number, familyId = 0xADA52840): Uint8Array {
  const blocks = Math.ceil(flash.length / 256)
  const out = new Uint8Array(blocks * 512)
  const dv = new DataView(out.buffer)
  for (let i = 0; i < blocks; i++) {
    const o = i * 512
    dv.setUint32(o, 0x0A324655, true)
    dv.setUint32(o + 4, 0x9E5D5157, true)
    dv.setUint32(o + 8, 0x2000, true) // familyID present
    dv.setUint32(o + 12, base + i * 256, true)
    dv.setUint32(o + 16, 256, true)
    dv.setUint32(o + 20, i, true)
    dv.setUint32(o + 24, blocks, true)
    dv.setUint32(o + 28, familyId, true)
    out.set(flash.subarray(i * 256, i * 256 + 256), o + 32)
    dv.setUint32(o + 508, 0x0AB16F30, true)
  }
  return out
}

describe('patchUf2', () => {
  it('patches a slot that spans many blocks and touches nothing else', () => {
    const flash = new Uint8Array(256 * 40)
    for (let i = 0; i < flash.length; i++) flash[i] = (i * 31) & 0xFF
    flash.set(emptySlot(), 1000) // deliberately not block-aligned
    const uf2 = buildUf2(flash, 0x26000)

    const patched = patchUf2(uf2, payload)
    const expectedFlash = flash.slice()
    fillSlot(expectedFlash, 1000, payload)
    expect(Buffer.from(patched).equals(Buffer.from(buildUf2(expectedFlash, 0x26000)))).toBe(true)
  })

  it('finds the slot when blocks are out of order in the file', () => {
    const flash = new Uint8Array(256 * 30)
    flash.set(emptySlot(), 512)
    const uf2 = buildUf2(flash, 0x1000)
    const reversed = new Uint8Array(uf2.length)
    const n = uf2.length / 512
    for (let i = 0; i < n; i++) reversed.set(uf2.subarray(i * 512, i * 512 + 512), (n - 1 - i) * 512)
    const patched = patchUf2(reversed, payload)
    expect(() => patchUf2(patched, payload)).toThrow(/no empty factory profile slot/)
  })

  it('refuses a file that is not UF2', () => {
    expect(() => patchUf2(new Uint8Array(1000), payload)).toThrow(/Not a UF2 file/)
    expect(() => patchUf2(new Uint8Array(512), payload)).toThrow(/bad magic/)
  })

  it('refuses firmware without a slot', () => {
    expect(() => patchUf2(buildUf2(new Uint8Array(256 * 4), 0), payload)).toThrow(/no empty factory profile slot/)
  })

  // A damaged or spliced file must not be patched and handed out as if it were whole
  describe('refuses a file that is not whole', () => {
    const flash = new Uint8Array(256 * 30)
    flash.set(emptySlot(), 512)
    const setBlockU32 = (uf2: Uint8Array, block: number, field: number, v: number) =>
      new DataView(uf2.buffer).setUint32(block * 512 + field, v, true)

    it('a missing block', () => {
      expect(() => patchUf2(buildUf2(flash, 0x1000).slice(0, 29 * 512), payload)).toThrow(/missing 1 blocks/)
    })
    it('a repeated block number', () => {
      const uf2 = buildUf2(flash, 0x1000)
      setBlockU32(uf2, 5, 20, 4)
      expect(() => patchUf2(uf2, payload)).toThrow(/block number 4 is out of range or repeated/)
    })
    it('a block number past the count', () => {
      const uf2 = buildUf2(flash, 0x1000)
      setBlockU32(uf2, 29, 20, 30)
      expect(() => patchUf2(uf2, payload)).toThrow(/block number 30 is out of range/)
    })
    it('blocks that disagree on the count', () => {
      const uf2 = buildUf2(flash, 0x1000)
      setBlockU32(uf2, 7, 24, 31)
      expect(() => patchUf2(uf2, payload)).toThrow(/disagrees on the number of blocks/)
    })
    it('blocks that write the same flash', () => {
      const uf2 = buildUf2(flash, 0x1000)
      setBlockU32(uf2, 20, 12, 0x1000 + 19 * 256 + 128)
      expect(() => patchUf2(uf2, payload)).toThrow(/overlap/)
    })
  })

  it('keeps each family to itself', () => {
    // RP2350 files carry an extra absolute-address block in its own family, numbered on its own
    const flash = new Uint8Array(256 * 30)
    flash.set(emptySlot(), 512)
    const main = buildUf2(flash, 0x10000000, 0xE48BFF59)
    const absolute = buildUf2(new Uint8Array(256).fill(0xEF), 0x10000000, 0xE48BFF57)
    const uf2 = new Uint8Array(absolute.length + main.length)
    uf2.set(absolute)
    uf2.set(main, absolute.length)

    const patched = patchUf2(uf2, payload)
    const expectedFlash = flash.slice()
    fillSlot(expectedFlash, 512, payload)
    expect(Buffer.from(patched.subarray(0, 512)).equals(Buffer.from(absolute))).toBe(true)
    expect(Buffer.from(patched.subarray(512)).equals(Buffer.from(buildUf2(expectedFlash, 0x10000000, 0xE48BFF59)))).toBe(true)
  })
})
