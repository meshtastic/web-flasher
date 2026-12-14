export function downloadBlob(url: string, filename: string) {
  console.log('Downloading blob', url, filename)
  const link = document.createElement('a')
  link.href = window.URL.createObjectURL(url)
  link.download = filename

  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

/**
 * Which of a release's boards have a published file. A request that failed outright (offline, or an origin
 * the host's CORS refuses) says nothing about its file, so that board is left out, and the result is
 * undefined only when no board was confirmed and some request failed.
 */
export async function probeReleaseBoards(
  boards: string[],
  urlOf: (board: string) => string | undefined,
): Promise<Set<string> | undefined> {
  const found = await Promise.all(boards.map(async (board) => {
    const url = urlOf(board)
    if (!url) return false
    try {
      return (await fetch(url, { method: 'HEAD' })).ok
    }
    catch {
      return undefined
    }
  }))
  const confirmed = new Set(boards.filter((_, index) => found[index]))
  if (confirmed.size === 0 && found.includes(undefined)) return undefined
  return confirmed
}

export function convertToBinaryString(bytes: Uint8Array) {
  let binaryString = ''
  for (let i = 0; i < bytes.length; i++) {
    binaryString += String.fromCharCode(bytes[i])
  }
  return binaryString
}

export async function checkIfRemoteFileExists(url: string): Promise<boolean> {
  console.log('Checking if remote file exists: ', url)
  try {
    const response = await fetch(url, { method: 'HEAD' })
    return response.ok
  }
  catch {
    return false
  }
}
