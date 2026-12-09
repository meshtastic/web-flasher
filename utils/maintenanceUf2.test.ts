import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DeviceHardware } from '~/types/api'
import type { MaintenanceUf2Manifest } from '~/types/maintenanceUf2'
import {
  bootloaderEraseAssetUrl,
  fetchMaintenanceUf2Manifest,
  fetchVerifiedUf2,
  otafixImageForBoardId,
  otafixReleasePageUrl,
  parseInfoUf2,
  sha256Hex,
  supportsOtafix,
} from './maintenanceUf2'

// createUrl reads window.location at import time.
vi.hoisted(() => {
  (globalThis as any).window = { location: { host: 'localhost:3000', protocol: 'https:' } }
})

const MANIFEST: MaintenanceUf2Manifest = {
  manifestVersion: 1,
  otafixReleaseTag: '0.9.2-OTAFIX2.5',
  otafixBase: 'https://github.com/meshtastic/nRF52_Bootloader/releases/download/0.9.2-OTAFIX2.5',
  erase: {
    nrf52Bootloader: {
      fileName: 'meshtastic_factory_erase.uf2',
      sha256: '6ef3146505c40079ee9e7e692448e40a793dad636f55d1545063299d28908f0d',
    },
  },
  otafixSupportedTargets: ['rak4631', 't-echo'],
}

function makeTarget(overrides: Partial<DeviceHardware>): DeviceHardware {
  return {
    hwModel: 1,
    hwModelSlug: 'TEST',
    platformioTarget: 'test',
    architecture: 'nrf52840',
    activelySupported: true,
    displayName: 'Test',
    ...overrides,
  }
}

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('maintenanceUf2 url helpers', () => {
  it('serves the board-agnostic erase image from the API asset route', () => {
    expect(bootloaderEraseAssetUrl(MANIFEST))
      .toBe('https://api.meshtastic.org/resource/maintenanceUf2/asset/meshtastic_factory_erase.uf2')
  })

  it('has no erase image without a manifest or without the bootloader entry', () => {
    expect(bootloaderEraseAssetUrl(null)).toBeNull()
    expect(bootloaderEraseAssetUrl({ ...MANIFEST, erase: {} })).toBeNull()
  })

  it('derives the release page from the download base', () => {
    expect(otafixReleasePageUrl(MANIFEST))
      .toBe('https://github.com/meshtastic/nRF52_Bootloader/releases/tag/0.9.2-OTAFIX2.5')
    expect(otafixReleasePageUrl({ ...MANIFEST, otafixBase: 'https://example.invalid/x' })).toBeNull()
    expect(otafixReleasePageUrl(null)).toBeNull()
  })
})

describe('supportsOtafix', () => {
  it('matches on platformioTarget for nRF52 boards', () => {
    expect(supportsOtafix(MANIFEST, makeTarget({ platformioTarget: 'rak4631' }))).toBe(true)
    expect(supportsOtafix(MANIFEST, makeTarget({ platformioTarget: 'rak_wismesh_pocket' }))).toBe(false)
  })

  it('never matches a non-nRF52 board or an empty manifest', () => {
    expect(supportsOtafix(MANIFEST, makeTarget({ platformioTarget: 'rak4631', architecture: 'esp32' }))).toBe(false)
    expect(supportsOtafix(null, makeTarget({ platformioTarget: 'rak4631' }))).toBe(false)
    expect(supportsOtafix(MANIFEST, undefined)).toBe(false)
  })

  it('does not match when the manifest names no release tag', () => {
    expect(supportsOtafix({ ...MANIFEST, otafixReleaseTag: '' }, makeTarget({ platformioTarget: 'rak4631' }))).toBe(false)
  })
})

describe('fetchMaintenanceUf2Manifest', () => {
  it('returns the manifest from the API resource', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(MANIFEST), { status: 200 }))
    await expect(fetchMaintenanceUf2Manifest()).resolves.toEqual(MANIFEST)
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.meshtastic.org/resource/maintenanceUf2')
  })

  it('returns null on a non-ok response, a non-manifest body, or a network error', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 404 }))
    await expect(fetchMaintenanceUf2Manifest()).resolves.toBeNull()
    fetchMock.mockResolvedValueOnce(new Response('<html></html>', { status: 200 }))
    await expect(fetchMaintenanceUf2Manifest()).resolves.toBeNull()
    fetchMock.mockResolvedValueOnce(new Response('{"editions":[]}', { status: 200 }))
    await expect(fetchMaintenanceUf2Manifest()).resolves.toBeNull()
    fetchMock.mockRejectedValueOnce(new TypeError('offline'))
    await expect(fetchMaintenanceUf2Manifest()).resolves.toBeNull()
  })
})

describe('fetchVerifiedUf2', () => {
  const bytes = new TextEncoder().encode('UF2 test payload')

  it('returns the blob when the digest matches', async () => {
    const expected = await sha256Hex(bytes.buffer as ArrayBuffer)
    fetchMock.mockResolvedValueOnce(new Response(bytes, { status: 200 }))
    const blob = await fetchVerifiedUf2('https://example.invalid/erase.uf2', expected.toUpperCase())
    expect(blob.size).toBe(bytes.length)
  })

  it('rejects on a digest mismatch', async () => {
    fetchMock.mockResolvedValueOnce(new Response(bytes, { status: 200 }))
    await expect(fetchVerifiedUf2('https://example.invalid/erase.uf2', '00'.repeat(32)))
      .rejects.toThrow(/SHA-256 mismatch/)
  })

  it('rejects on a non-ok response', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 404 }))
    await expect(fetchVerifiedUf2('https://example.invalid/erase.uf2', '00'.repeat(32)))
      .rejects.toThrow(/HTTP 404/)
  })
})

// Layout from nRF52_Bootloader src/usb/uf2/ghostfat.c: INFO_UF2_TEXT, then the SoftDevice line uf2_init() appends.
const INFO_UF2 = 'UF2 Bootloader 2.6.2 lib/nrfx (v2.0.0) lib/tinyusb (0.18.0) s140 6.1.1\r\n'
  + 'Model: Seeed Wio Tracker L1\r\n'
  + 'Board-ID: TRACKER L1\r\n'
  + 'Date: Dec  1 2026\r\n'
  + 'Factory-Erase: UF2 family 0x4D455348\r\n'
  + 'SoftDevice: S140 6.1.1\r\n'

describe('parseInfoUf2', () => {
  it('reads the Board-ID, spaces included, and the version token alone', () => {
    expect(parseInfoUf2(INFO_UF2)).toEqual({ boardId: 'TRACKER L1', bootloaderVersion: '2.6.2' })
  })

  it('falls back to the Ver: line the 0.4.x bootloaders write', () => {
    expect(parseInfoUf2('Ver: 0.4.1\r\nBoard-ID: nRF52840-Feather\r\n').bootloaderVersion).toBe('0.4.1')
  })

  it('has no Board-ID when the drive is not a UF2 bootloader', () => {
    expect(parseInfoUf2('hello\r\n').boardId).toBeNull()
  })
})

describe('otafixImageForBoardId', () => {
  // Rows as in api data/maintenanceUf2.json at 2.6.2.
  const manifest: MaintenanceUf2Manifest = {
    ...MANIFEST,
    otafixReleaseTag: '2.6.2',
    otafixByBoardId: {
      'TRACKER L1': {
        otafixBoardSlug: 'wio_tracker_l1',
        sha256: 'd29c5f7028fca6b76f6df05036ad472cc21ff2a8b1c42ff097c28ff5d0e2c8c0',
        targetOverrides: {
          seeed_wio_tracker_L1_Pro_1W: {
            otafixBoardSlug: 'wio_tracker_l1_pro_1w',
            sha256: 'e33e4c8e27ebd0bd0430cb8ec1a139b936e7c6f9b20b4f11a9d527cec4c2e6fe',
          },
        },
      },
    },
  }

  it('names the release asset the api serves for the reported Board-ID', () => {
    expect(otafixImageForBoardId(manifest, 'TRACKER L1', 'seeed_wio_tracker_L1')).toEqual({
      fileName: 'update-wio_tracker_l1_bootloader-2.6.2_nosd.uf2',
      sha256: 'd29c5f7028fca6b76f6df05036ad472cc21ff2a8b1c42ff097c28ff5d0e2c8c0',
      url: 'https://api.meshtastic.org/resource/maintenanceUf2/otafix/update-wio_tracker_l1_bootloader-2.6.2_nosd.uf2',
      overrideTarget: null,
    })
  })

  it('takes the target override when the selected board has its own build', () => {
    expect(otafixImageForBoardId(manifest, 'TRACKER L1', 'seeed_wio_tracker_l1_pro_1w')?.fileName)
      .toBe('update-wio_tracker_l1_pro_1w_bootloader-2.6.2_nosd.uf2')
    expect(otafixImageForBoardId(manifest, 'TRACKER L1', 'seeed_wio_tracker_l1_pro_1w')?.overrideTarget)
      .toBe('seeed_wio_tracker_L1_Pro_1W')
  })

  it('refuses a Board-ID the manifest does not list', () => {
    expect(otafixImageForBoardId(manifest, 'TRACKER L2', 'seeed_wio_tracker_L1')).toBeNull()
    expect(otafixImageForBoardId(null, 'TRACKER L1')).toBeNull()
  })

  it('refuses a Board-ID that only matches an inherited object key', () => {
    expect(otafixImageForBoardId(manifest, 'constructor')).toBeNull()
    expect(otafixImageForBoardId(manifest, '__proto__')).toBeNull()
  })
})
