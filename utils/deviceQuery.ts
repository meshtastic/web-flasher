import type { DeviceHardware } from '~/types/api'

/**
 * Which board a link into the flasher names, from its `?device=` or
 * `?hwModel=` query param.
 *
 * `device` is a CI board name (a PlatformIO env), which may carry a `-tft` or
 * `-inkhud` suffix that maps to the MUI / InkHUD toggle. `hwModel` is the
 * HardwareModel number a connected radio reports, which is what the web client
 * knows about the radio it is talking to. Several boards share one hwModel
 * (the Tracksenger variants, Pico and Pico W, ...), so a shared one is left for
 * the user to pick rather than guessed. Sharing is judged across every board
 * the registry lists (`known`), not just `targets`: a model shared with a board
 * held back from the picker is still ambiguous, even though only one of its
 * boards can be picked.
 */
export type DeviceQueryMatch
  = | { kind: 'target', target: DeviceHardware, installMui?: boolean, installInkHud?: boolean }
    | { kind: 'ambiguous', candidates: DeviceHardware[] }
    | { kind: 'unknown' }

export function resolveDeviceQuery(
  params: { device?: string | null, hwModel?: string | null },
  targets: DeviceHardware[],
  known: DeviceHardware[] = [],
): DeviceQueryMatch | undefined {
  const device = params.device?.trim()
  if (device) return resolveDeviceName(device, targets)

  const hwModelParam = params.hwModel?.trim()
  if (!hwModelParam) return undefined
  const hwModel = Number(hwModelParam)
  // 0 is UNSET; anything that is not a plain positive integer is not a model.
  if (!/^\d+$/.test(hwModelParam) || !Number.isSafeInteger(hwModel) || hwModel <= 0) {
    return { kind: 'unknown' }
  }
  // Keyed by CI name, since a board in `targets` is usually in `known` too.
  const seen = new Set<string>()
  const candidates = [...targets, ...known].filter((target) => {
    if (target.hwModel !== hwModel || seen.has(target.platformioTarget)) return false
    seen.add(target.platformioTarget)
    return true
  })
  if (candidates.length > 1) return { kind: 'ambiguous', candidates }
  const target = targets.find(target => target.hwModel === hwModel)
  return target ? { kind: 'target', target } : { kind: 'unknown' }
}

function resolveDeviceName(device: string, targets: DeviceHardware[]): DeviceQueryMatch {
  const exact = targets.find(item => item.platformioTarget === device)
  if (exact) return { kind: 'target', target: exact }
  if (device.endsWith('-tft')) {
    const target = targets.find(item => item.platformioTarget === device.slice(0, -'-tft'.length))
    if (target) return { kind: 'target', target, installMui: true }
  }
  else if (device.endsWith('-inkhud')) {
    const target = targets.find(item => item.platformioTarget === device.slice(0, -'-inkhud'.length))
    if (target) return { kind: 'target', target, installInkHud: true }
  }
  return { kind: 'unknown' }
}
