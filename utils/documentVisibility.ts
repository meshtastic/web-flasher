const hiddenPageClass = 'page-hidden'

export function bindDocumentVisibility(target: Document): () => void {
  const syncVisibility = () => {
    target.documentElement.classList.toggle(hiddenPageClass, target.hidden)
  }

  syncVisibility()
  target.addEventListener('visibilitychange', syncVisibility)

  return () => {
    target.removeEventListener('visibilitychange', syncVisibility)
    target.documentElement.classList.remove(hiddenPageClass)
  }
}
