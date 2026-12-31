// Glue between the flash flows (which pass images around as binary strings, the form esptool-js
// takes) and the byte-level patchers.

import { convertToBinaryString } from '../fileUtils'
import { patchEsp32AppImage, patchUf2 } from './slot'

export const DEFAULT_APP_OFFSET = 0x10000

export function binaryStringToBytes(s: string): Uint8Array {
  const out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xFF
  return out
}

/** Patch an app image that is flashed on its own at the app partition. */
export async function applyProfileToEspApp(content: string, payload: Uint8Array): Promise<string> {
  return convertToBinaryString(await patchEsp32AppImage(binaryStringToBytes(content), payload))
}

/**
 * Patch a merged factory image (bootloader, partition table and app in one file flashed at 0).
 * Only the app inside it, at `appOffset`, carries the slot and is re-checksummed.
 */
export async function applyProfileToEspFactory(content: string, payload: Uint8Array, appOffset = DEFAULT_APP_OFFSET): Promise<string> {
  const bytes = binaryStringToBytes(content)
  if (appOffset <= 0 || appOffset >= bytes.length) throw new Error(`App offset 0x${appOffset.toString(16)} is outside the factory image.`)
  const app = await patchEsp32AppImage(bytes.subarray(appOffset), payload)
  bytes.set(app, appOffset)
  return convertToBinaryString(bytes)
}

export function applyProfileToUf2(data: Uint8Array, payload: Uint8Array): Uint8Array {
  return patchUf2(data, payload)
}

/** File name for a patched download: firmware-x-2.8.0.uf2 -> firmware-x-2.8.0-<profile>.uf2 */
export function profiledFileName(fileName: string, profileName: string): string {
  const slug = profileName.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'profile'
  const dot = fileName.lastIndexOf('.')
  return dot > 0 ? `${fileName.slice(0, dot)}-${slug}${fileName.slice(dot)}` : `${fileName}-${slug}`
}
