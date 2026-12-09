import { afterEach, describe, expect, it, vi } from 'vitest'
import { probeReleaseBoards } from './fileUtils'

const urlOf = (board: string) => `https://release.meshtastic.org/firmware-${board}.uf2`

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('probeReleaseBoards', () => {
  it('lists only the boards whose file the release serves', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: !url.includes('-tft') })))
    expect(await probeReleaseBoards(['rak4631', 'rak4631-tft'], urlOf)).toEqual(new Set(['rak4631']))
  })

  // fetch rejects with TypeError("Failed to fetch") when offline or when the host's CORS refuses the origin.
  it('knows nothing when a request fails rather than reporting the board as not built', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('-tft')) throw new TypeError('Failed to fetch')
      return { ok: false }
    }))
    expect(await probeReleaseBoards(['rak4631', 'rak4631-tft'], urlOf)).toBeUndefined()
  })

  it('keeps a confirmed board flashable when another board\'s request fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('-tft')) throw new TypeError('Failed to fetch')
      return { ok: true }
    }))
    expect(await probeReleaseBoards(['t-deck', 't-deck-tft'], urlOf)).toEqual(new Set(['t-deck']))
  })
})
