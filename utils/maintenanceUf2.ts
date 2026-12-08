import { saveAs } from 'file-saver'
import type { DeviceHardware } from '~/types/api'
import type { MaintenanceUf2Manifest } from '~/types/maintenanceUf2'
import { createUrl } from '~/stores/store'

const API_TIMEOUT_MS = 2500
const ASSET_TIMEOUT_MS = 15000

export const NRF52_BOOTLOADER_UPDATE_DOCS_URL
  = 'https://meshtastic.org/docs/getting-started/flashing-firmware/nrf52/update-nrf52-bootloader/'

/**
 * Live manifest from the API. Null on any failure; the erase modal then offers
 * only the bundled SoftDevice-specific images, so the API is never a blocker.
 */
export async function fetchMaintenanceUf2Manifest(): Promise<MaintenanceUf2Manifest | null> {
  const controller = new AbortController()
  // Cleared only once the body is read, so a response that stalls partway is cut off too.
  const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS)
  try {
    const res = await fetch(createUrl('api/resource/maintenanceUf2'), { signal: controller.signal })
    if (res.ok) {
      const manifest = await res.json() as MaintenanceUf2Manifest
      return manifest.erase ? manifest : null
    }
  }
  catch {
    // offline, slow, timed out, or non-JSON body
  }
  finally {
    clearTimeout(timer)
  }
  return null
}

/** The board-agnostic factory-erase image, served next to the manifest. */
export function bootloaderEraseAssetUrl(manifest: MaintenanceUf2Manifest | null): string | null {
  const fileName = manifest?.erase?.nrf52Bootloader?.fileName
  return fileName ? createUrl(`api/resource/maintenanceUf2/asset/${fileName}`) : null
}

/** GitHub release page for the pinned bootloader tag, derived from its download base. */
export function otafixReleasePageUrl(manifest: MaintenanceUf2Manifest | null): string | null {
  const base = manifest?.otafixBase
  if (!base || !base.includes('/releases/download/')) return null
  return base.replace('/releases/download/', '/releases/tag/')
}

/** Whether the pinned bootloader release ships a build for this target. */
export function supportsOtafix(manifest: MaintenanceUf2Manifest | null, target?: DeviceHardware | null): boolean {
  // Without a tag the notice has no version to name.
  if (!manifest?.otafixSupportedTargets || !manifest.otafixReleaseTag || !target) return false
  if (!target.architecture.startsWith('nrf52')) return false
  return manifest.otafixSupportedTargets.includes(target.platformioTarget)
}

export interface InfoUf2 {
  boardId: string | null
  // First token after "UF2 Bootloader", e.g. "2.6.2" or "0.9.2-OTAFIX2.5"
  bootloaderVersion: string | null
}

/**
 * Reads the fields the upgrade needs from a UF2 drive's INFO_UF2.TXT. ghostfat.c
 * writes `UF2 Bootloader <ver> ...`, `Model:`, `Board-ID:` lines, CRLF-separated.
 */
export function parseInfoUf2(text: string): InfoUf2 {
  const lines = text.split(/\r?\n/).map(line => line.trim())
  const valueAfter = (prefix: string) => {
    const line = lines.find(l => l.toLowerCase().startsWith(prefix.toLowerCase()))
    const value = line?.slice(prefix.length).trim()
    return value || null
  }
  // The 0.4.x line carries its version on a `Ver:` line instead.
  const version = valueAfter('UF2 Bootloader') ?? valueAfter('Ver:')
  return {
    boardId: valueAfter('Board-ID:'),
    bootloaderVersion: version?.split(/\s+/)[0] ?? null,
  }
}

export interface OtafixImage {
  fileName: string
  sha256: string
  url: string
  // Set when a targetOverrides build was chosen from the selected target, not the Board-ID alone
  overrideTarget: string | null
}

/** Release asset name, the same convention the api and the apps derive. */
export function otafixAssetFileName(otafixBoardSlug: string, releaseTag: string): string {
  return `update-${otafixBoardSlug}_bootloader-${releaseTag}_nosd.uf2`
}

/**
 * The bootloader image for the Board-ID the drive reported, or null, which
 * refuses the upgrade: a bootloader built for other hardware is unrecoverable
 * without SWD. A targetOverrides entry for the selected target wins, since some
 * boards report a sibling's Board-ID but take their own build.
 */
export function otafixImageForBoardId(
  manifest: MaintenanceUf2Manifest | null,
  boardId: string,
  platformioTarget?: string | null,
): OtafixImage | null {
  const tag = manifest?.otafixReleaseTag
  const rows = manifest?.otafixByBoardId
  const id = boardId.trim()
  // The Board-ID is read off a drive, so it must not resolve inherited keys like `constructor`.
  if (!tag || !rows || !Object.hasOwn(rows, id)) return null
  const row = rows[id]!
  const overrideKey = platformioTarget
    ? Object.keys(row.targetOverrides ?? {}).find(k => k.toLowerCase() === platformioTarget.toLowerCase())
    : undefined
  const entry = overrideKey ? row.targetOverrides![overrideKey]! : row
  const fileName = otafixAssetFileName(entry.otafixBoardSlug, tag)
  return {
    fileName,
    sha256: entry.sha256,
    url: createUrl(`api/resource/maintenanceUf2/otafix/${fileName}`),
    overrideTarget: overrideKey ?? null,
  }
}

export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Fetch a UF2, check it against the manifest's digest, then hand it to the
 * browser as a download. A cross-origin anchor ignores `download`, and a
 * corrupted erase image is not something to find out about on the device.
 */
export async function fetchVerifiedUf2(url: string, expectedSha256: string): Promise<Blob> {
  // A stalled download would otherwise leave the button disabled for good.
  const res = await fetch(url, { signal: AbortSignal.timeout(ASSET_TIMEOUT_MS) })
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`)
  const bytes = await res.arrayBuffer()
  const actual = await sha256Hex(bytes)
  if (actual !== expectedSha256.toLowerCase()) {
    throw new Error(`SHA-256 mismatch for ${url}: expected ${expectedSha256}, got ${actual}`)
  }
  return new Blob([bytes], { type: 'application/octet-stream' })
}

export async function downloadVerifiedUf2(url: string, expectedSha256: string, fileName: string): Promise<void> {
  const blob = await fetchVerifiedUf2(url, expectedSha256)
  saveAs(blob, fileName)
}
