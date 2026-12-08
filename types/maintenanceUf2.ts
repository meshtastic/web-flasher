// Shape of the api.meshtastic.org `GET resource/maintenanceUf2` manifest.
// Mirrors meshtastic/api src/lib/maintenanceUf2.ts; only the fields the flasher
// reads are typed here.

export interface MaintenanceUf2Image {
  fileName: string
  sha256: string
}

export interface MaintenanceUf2Manifest {
  manifestVersion: number
  otafixReleaseTag: string
  otafixBase: string
  erase: {
    nrf52Bootloader?: MaintenanceUf2Image
  }
  // platformioTarget values the Meshtastic nRF52 bootloader ships a build for
  otafixSupportedTargets?: string[]
  // Keyed by the Board-ID the bootloader reports in INFO_UF2.TXT
  otafixByBoardId?: Record<string, OtafixAssetEntry>
}

export interface OtafixTargetOverride {
  otafixBoardSlug: string
  sha256: string
}

export interface OtafixAssetEntry extends OtafixTargetOverride {
  // A board that reports this row's Board-ID but has its own build, keyed by platformioTarget
  targetOverrides?: Record<string, OtafixTargetOverride>
}
