// Locates and fills the factory profile slot that stock Meshtastic firmware reserves in flash
// (src/mesh/FactoryProfile.h in meshtastic/firmware). Layout, little-endian:
//   0  magic[16]       "MeshFactoryProf\0"
//   16 header_version  u16 = 1
//   18 header_size     u16 = 32
//   20 payload_length  u32 (0 in an unfilled slot)
//   24 payload_crc32   u32, CRC-32/IEEE of the payload
//   28 reserved        u32 = 0
// followed by SLOT_SIZE - 32 payload bytes, all zero in an unfilled slot.

export const SLOT_SIZE = 6144
export const HEADER_SIZE = 32
export const HEADER_VERSION = 1
export const PAYLOAD_MAX = SLOT_SIZE - HEADER_SIZE
export const MAGIC = new TextEncoder().encode('MeshFactoryProf\0')

export class FactoryProfileError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'FactoryProfileError'
  }
}

let crcTable: Uint32Array | undefined

export function crc32(data: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1
      crcTable[n] = c >>> 0
    }
  }
  let crc = 0xFFFFFFFF
  for (let i = 0; i < data.length; i++) crc = crcTable[(crc ^ data[i]!) & 0xFF]! ^ (crc >>> 8)
  return (crc ^ 0xFFFFFFFF) >>> 0
}

function readU16(b: Uint8Array, o: number): number {
  return b[o]! | (b[o + 1]! << 8)
}

function readU32(b: Uint8Array, o: number): number {
  return (b[o]! | (b[o + 1]! << 8) | (b[o + 2]! << 16) | (b[o + 3]! << 24)) >>> 0
}

function writeU32(b: Uint8Array, o: number, v: number): void {
  b[o] = v & 0xFF
  b[o + 1] = (v >>> 8) & 0xFF
  b[o + 2] = (v >>> 16) & 0xFF
  b[o + 3] = (v >>> 24) & 0xFF
}

function magicAt(b: Uint8Array, o: number): boolean {
  if (o + MAGIC.length > b.length) return false
  for (let i = 0; i < MAGIC.length; i++) if (b[o + i] !== MAGIC[i]) return false
  return true
}

/** True when `o` starts an unfilled slot: magic, expected header, zero length, zero payload. */
function isEmptySlotAt(b: Uint8Array, o: number): boolean {
  if (o + SLOT_SIZE > b.length || !magicAt(b, o)) return false
  if (readU16(b, o + 16) !== HEADER_VERSION || readU16(b, o + 18) !== HEADER_SIZE) return false
  if (readU32(b, o + 20) !== 0 || readU32(b, o + 24) !== 0 || readU32(b, o + 28) !== 0) return false
  for (let i = o + HEADER_SIZE; i < o + SLOT_SIZE; i++) if (b[i] !== 0) return false
  return true
}

/**
 * Offset of the one unfilled slot in `image`. Throws if there is none (firmware too old, built
 * without one, or already patched) or more than one (never expected; refusing beats patching the wrong one).
 */
export function findEmptySlot(image: Uint8Array): number {
  const found: number[] = []
  for (let o = image.indexOf(MAGIC[0]!); o !== -1; o = image.indexOf(MAGIC[0]!, o + 1)) {
    if (isEmptySlotAt(image, o)) found.push(o)
  }
  if (found.length === 0) throw new FactoryProfileError('This firmware has no empty factory profile slot. It may be too old to take a profile, or built for a board with no flash to spare for one.')
  if (found.length > 1) throw new FactoryProfileError(`Found ${found.length} factory profile slots; expected exactly one.`)
  return found[0]!
}

/** Write `payload` (an encoded FactoryProfile) into the slot at `offset`, in place. */
export function fillSlot(image: Uint8Array, offset: number, payload: Uint8Array): void {
  if (payload.length === 0) throw new FactoryProfileError('Profile is empty.')
  if (payload.length > PAYLOAD_MAX) throw new FactoryProfileError(`Profile is ${payload.length} bytes; the slot holds ${PAYLOAD_MAX}.`)
  if (!isEmptySlotAt(image, offset)) throw new FactoryProfileError('No empty factory profile slot at that offset.')
  writeU32(image, offset + 20, payload.length)
  writeU32(image, offset + 24, crc32(payload))
  image.set(payload, offset + HEADER_SIZE)
}

// ---- ESP32 app image ----

const ESP_IMAGE_MAGIC = 0xE9
const ESP_HEADER_SIZE = 24
const ESP_SEGMENT_HEADER_SIZE = 8
const ESP_CHECKSUM_SEED = 0xEF

interface EspLayout {
  segments: Array<{ dataStart: number, length: number }>
  checksumOffset: number
  hashAppended: boolean
}

function parseEspImage(image: Uint8Array): EspLayout {
  if (image.length < ESP_HEADER_SIZE || image[0] !== ESP_IMAGE_MAGIC) throw new FactoryProfileError('Not an ESP32 app image.')
  const segmentCount = image[1]!
  if (segmentCount === 0 || segmentCount > 16) throw new FactoryProfileError(`ESP32 image claims ${segmentCount} segments.`)
  // esptool writes 0 or 1; anything else means the header is not what we think it is
  const hashFlag = image[23]
  if (hashFlag !== 0 && hashFlag !== 1) throw new FactoryProfileError(`ESP32 image has an unknown hash flag ${hashFlag}.`)
  const hashAppended = hashFlag === 1
  const segments: EspLayout['segments'] = []
  let o = ESP_HEADER_SIZE
  for (let s = 0; s < segmentCount; s++) {
    if (o + ESP_SEGMENT_HEADER_SIZE > image.length) throw new FactoryProfileError('ESP32 image truncated in a segment header.')
    const length = readU32(image, o + 4)
    const dataStart = o + ESP_SEGMENT_HEADER_SIZE
    if (dataStart + length > image.length) throw new FactoryProfileError('ESP32 image truncated in segment data.')
    segments.push({ dataStart, length })
    o = dataStart + length
  }
  // Pad so the checksum byte is the last byte of a 16-byte block
  const checksumOffset = o + (15 - (o % 16))
  const needed = checksumOffset + 1 + (hashAppended ? 32 : 0)
  if (needed > image.length) throw new FactoryProfileError('ESP32 image truncated before its checksum.')
  return { segments, checksumOffset, hashAppended }
}

function espChecksum(image: Uint8Array, layout: EspLayout): number {
  let c = ESP_CHECKSUM_SEED
  for (const { dataStart, length } of layout.segments) {
    for (let i = dataStart; i < dataStart + length; i++) c ^= image[i]!
  }
  return c
}

async function sha256(data: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', data as BufferSource))
}

/** Checks the image's checksum byte and, if appended, its SHA-256. */
export async function verifyEsp32Image(image: Uint8Array): Promise<boolean> {
  const layout = parseEspImage(image)
  if (image[layout.checksumOffset] !== espChecksum(image, layout)) return false
  if (!layout.hashAppended) return true
  const digest = await sha256(image.subarray(0, layout.checksumOffset + 1))
  const stored = image.subarray(layout.checksumOffset + 1, layout.checksumOffset + 33)
  return digest.every((v, i) => v === stored[i])
}

/**
 * Copy of an ESP32 app image (the bytes flashed at the app partition) with the profile written
 * into its slot and the checksum and SHA-256 recomputed. Refuses an image that fails its own
 * integrity check first, so a corrupt download is never "fixed up" into a bootable one.
 */
export async function patchEsp32AppImage(original: Uint8Array, payload: Uint8Array): Promise<Uint8Array> {
  if (!(await verifyEsp32Image(original))) throw new FactoryProfileError('ESP32 image failed its own checksum before patching.')
  const image = original.slice()
  const layout = parseEspImage(image)
  const offset = findEmptySlot(image)
  const inOneSegment = layout.segments.some(s => offset >= s.dataStart && offset + SLOT_SIZE <= s.dataStart + s.length)
  if (!inOneSegment) throw new FactoryProfileError('Factory profile slot is not inside one image segment.')
  fillSlot(image, offset, payload)
  image[layout.checksumOffset] = espChecksum(image, layout)
  if (layout.hashAppended) image.set(await sha256(image.subarray(0, layout.checksumOffset + 1)), layout.checksumOffset + 1)
  return image
}

// ---- UF2 (nRF52, RP2040) ----

const UF2_BLOCK = 512
const UF2_MAGIC_START0 = 0x0A324655
const UF2_MAGIC_START1 = 0x9E5D5157
const UF2_MAGIC_END = 0x0AB16F30
const UF2_DATA_OFFSET = 32
const UF2_FLAG_NOT_MAIN_FLASH = 0x00000001
const UF2_FLAG_FAMILY_ID = 0x00002000
const UF2_MAX_PAYLOAD = 476

interface Uf2Block { fileOffset: number, address: number, size: number, family: number }

/**
 * Main-flash blocks of a UF2 file, after checking it is whole: every block numbered once, the
 * count agreed, and no two blocks writing the same flash. Checked per family ID, because one file
 * may carry several images (RP2350 files add an absolute-address block, for example).
 */
function parseUf2(image: Uint8Array): Uf2Block[] {
  if (image.length === 0 || image.length % UF2_BLOCK !== 0) throw new FactoryProfileError('Not a UF2 file.')
  const blocks: Uf2Block[] = []
  const streams = new Map<number, { numBlocks: number, seen: Set<number> }>()
  for (let o = 0; o < image.length; o += UF2_BLOCK) {
    if (readU32(image, o) !== UF2_MAGIC_START0 || readU32(image, o + 4) !== UF2_MAGIC_START1
      || readU32(image, o + UF2_BLOCK - 4) !== UF2_MAGIC_END)
      throw new FactoryProfileError(`UF2 block at ${o} has a bad magic.`)
    const flags = readU32(image, o + 8)
    const blockNo = readU32(image, o + 20)
    const numBlocks = readU32(image, o + 24)
    const family = flags & UF2_FLAG_FAMILY_ID ? readU32(image, o + 28) : 0
    let stream = streams.get(family)
    if (!stream) streams.set(family, stream = { numBlocks, seen: new Set() })
    if (numBlocks === 0 || numBlocks !== stream.numBlocks)
      throw new FactoryProfileError(`UF2 block at ${o} disagrees on the number of blocks in the file.`)
    if (blockNo >= numBlocks || stream.seen.has(blockNo))
      throw new FactoryProfileError(`UF2 block number ${blockNo} is out of range or repeated.`)
    stream.seen.add(blockNo)
    if (flags & UF2_FLAG_NOT_MAIN_FLASH) continue
    const size = readU32(image, o + 16)
    if (size > UF2_MAX_PAYLOAD) throw new FactoryProfileError(`UF2 block at ${o} claims ${size} payload bytes.`)
    blocks.push({ fileOffset: o, address: readU32(image, o + 12), size, family })
  }
  for (const [family, stream] of streams) {
    if (stream.seen.size !== stream.numBlocks)
      throw new FactoryProfileError(`UF2 file is missing ${stream.numBlocks - stream.seen.size} blocks of family 0x${family.toString(16)}.`)
  }
  blocks.sort((a, b) => a.family - b.family || a.address - b.address)
  for (let i = 1; i < blocks.length; i++) {
    const prev = blocks[i - 1]!
    const b = blocks[i]!
    if (prev.family === b.family && prev.address + prev.size > b.address)
      throw new FactoryProfileError(`UF2 blocks overlap at 0x${b.address.toString(16)}.`)
  }
  return blocks
}

/**
 * Copy of a UF2 file with the profile written into the slot. UF2 carries no image checksum, so
 * this maps the flash contents, finds the slot by address, and rewrites the bytes in each block
 * that covers it.
 */
export function patchUf2(original: Uint8Array, payload: Uint8Array): Uint8Array {
  const image = original.slice()
  const blocks = parseUf2(image) // sorted by family, then address
  if (blocks.length === 0) throw new FactoryProfileError('UF2 file has no flash blocks.')

  // Flatten each family's flash into contiguous runs so a slot that spans blocks is found and patched as one
  const runs: Array<{ address: number, blocks: Uf2Block[] }> = []
  for (const b of blocks) {
    const last = runs[runs.length - 1]
    const tail = last?.blocks[last.blocks.length - 1]
    if (last && tail && tail.family === b.family && tail.address + tail.size === b.address) last.blocks.push(b)
    else runs.push({ address: b.address, blocks: [b] })
  }

  let target: { run: typeof runs[number], flat: Uint8Array, offset: number } | undefined
  let matches = 0
  for (const run of runs) {
    const total = run.blocks.reduce((n, b) => n + b.size, 0)
    const flat = new Uint8Array(total)
    let at = 0
    for (const b of run.blocks) {
      flat.set(image.subarray(b.fileOffset + UF2_DATA_OFFSET, b.fileOffset + UF2_DATA_OFFSET + b.size), at)
      at += b.size
    }
    try {
      const offset = findEmptySlot(flat)
      matches++
      target = { run, flat, offset }
    }
    catch (e) {
      if (!(e instanceof FactoryProfileError) || !e.message.startsWith('This firmware has no')) throw e
    }
  }
  if (matches === 0 || !target) throw new FactoryProfileError('This firmware has no empty factory profile slot. It may be too old to take a profile, or built for a board with no flash to spare for one.')
  if (matches > 1) throw new FactoryProfileError(`Found ${matches} factory profile slots; expected exactly one.`)

  fillSlot(target.flat, target.offset, payload)
  let at = 0
  for (const b of target.run.blocks) {
    image.set(target.flat.subarray(at, at + b.size), b.fileOffset + UF2_DATA_OFFSET)
    at += b.size
  }
  return image
}
