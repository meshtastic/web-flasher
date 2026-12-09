// File System Access helpers for the UF2 bootloader drive (Chromium only, like Web Serial).

declare global {
  interface Window {
    showDirectoryPicker?: (options?: { id?: string, mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>
  }
}

const INFO_FILE_NAME = 'INFO_UF2.TXT'
// The bootloader writes a few hundred bytes; anything bigger is not its info file.
const MAX_INFO_BYTES = 16 * 1024

export function isDrivePickerSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function'
}

export async function pickUf2Drive(): Promise<FileSystemDirectoryHandle> {
  return window.showDirectoryPicker!({ id: 'uf2-drive', mode: 'readwrite' })
}

/** INFO_UF2.TXT from the drive root, matched case-insensitively as FAT names may be; null when absent. */
export async function readInfoUf2(drive: FileSystemDirectoryHandle): Promise<string | null> {
  for await (const entry of drive.values()) {
    if (entry.kind !== 'file' || entry.name.toUpperCase() !== INFO_FILE_NAME) continue
    const file = await (entry as FileSystemFileHandle).getFile()
    if (file.size > MAX_INFO_BYTES) return null
    return await file.text()
  }
  return null
}

/**
 * Writes the image to the drive root, as a drag-and-drop copy would. Chrome writes
 * a `.crswap` file and renames it on close; the bootloader takes UF2 blocks from any
 * file, and may reset before the rename, so close() failing is `sent`, not `failed`.
 */
export async function writeUf2(drive: FileSystemDirectoryHandle, fileName: string, data: Blob): Promise<'sent' | 'failed'> {
  let writable: FileSystemWritableFileStream
  try {
    const handle = await drive.getFileHandle(fileName, { create: true })
    writable = await handle.createWritable()
    await writable.write(data)
  }
  catch (error) {
    console.error('Writing the UF2 failed:', error)
    return 'failed'
  }
  try {
    await writable.close()
  }
  catch (error) {
    console.warn('Closing the UF2 failed, as it does when the device resets first:', error)
  }
  return 'sent'
}
