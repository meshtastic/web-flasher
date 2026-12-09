import { describe, expect, it, vi } from 'vitest'
import { readInfoUf2, writeUf2 } from './uf2Drive'

function fakeDrive(files: Record<string, string>): FileSystemDirectoryHandle {
  const entries = Object.entries(files).map(([name, text]) => ({
    kind: 'file' as const,
    name,
    getFile: async () => new File([text], name),
  }))
  return {
    values: async function* () {
      yield* entries
    },
  } as unknown as FileSystemDirectoryHandle
}

function writableDrive(writable: Partial<FileSystemWritableFileStream>): FileSystemDirectoryHandle {
  const handle = { createWritable: async () => writable }
  return { getFileHandle: async () => handle } as unknown as FileSystemDirectoryHandle
}

describe('readInfoUf2', () => {
  it('finds INFO_UF2.TXT whatever case the OS reports its FAT name in', async () => {
    const drive = fakeDrive({ 'CURRENT.UF2': '', 'info_uf2.txt': 'Board-ID: TRACKER L1\r\n' })
    expect(await readInfoUf2(drive)).toBe('Board-ID: TRACKER L1\r\n')
  })

  it('returns null for a folder that is not a UF2 drive', async () => {
    expect(await readInfoUf2(fakeDrive({ 'notes.txt': 'x' }))).toBeNull()
  })
})

describe('writeUf2', () => {
  it('counts the file as sent when only the rename on close fails, as it does when the device resets first', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const drive = writableDrive({
      write: async () => {},
      close: async () => { throw new DOMException('gone', 'NotFoundError') },
    })
    expect(await writeUf2(drive, 'update.uf2', new Blob(['x']))).toBe('sent')
  })

  it('fails when the data itself could not be written', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const drive = writableDrive({
      write: async () => { throw new DOMException('io', 'InvalidStateError') },
      close: async () => {},
    })
    expect(await writeUf2(drive, 'update.uf2', new Blob(['x']))).toBe('failed')
  })
})
