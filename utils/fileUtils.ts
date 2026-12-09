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
 * Which of a release's boards have a published file. Undefined when any request failed outright (offline,
 * or an origin the host's CORS refuses): a failed request says nothing about whether the file is there.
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
  if (found.includes(undefined)) return undefined
  return new Set(boards.filter((_, index) => found[index]))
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
