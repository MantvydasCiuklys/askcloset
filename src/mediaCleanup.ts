import type { Data, Piece } from './stylist.ts'

export const MEDIA_REMOVALS = 'forma-media-removals'

type Storage = {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<void>
  removeItem(key: string): Promise<void>
}

function mediaId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)
}

function references(snapshot: string) {
  const data = JSON.parse(snapshot) as Data
  const ids = new Set<string>()
  function remember(piece: Piece) {
    for (const id of [piece.photo, piece.modelId]) if (mediaId(id)) ids.add(id.toLowerCase())
  }
  data.items.forEach(remember)
  data.shopping?.forEach((entry) => remember(entry.piece))
  return ids
}

// Storage is already scoped by account. Bind the small list of file IDs to
// the installation as well, so replacing a device key cannot replay it.
export function createMediaCleanup(storage: Storage, remove: (id: string) => Promise<void>) {
  const files = new Set<string>()
  let device = ''
  let recorded: string | null = null

  async function restore(token: string) {
    files.clear()
    recorded = null
    device = token
    const raw = await storage.getItem(MEDIA_REMOVALS)
    if (!raw) return
    try {
      const entry = JSON.parse(raw)
      if (entry?.device !== token || !Array.isArray(entry.ids) || !entry.ids.every(mediaId)) return
      recorded = raw
      for (const id of entry.ids) files.add(id.toLowerCase())
    } catch {
      // An unreadable list is never permission to delete or block a wardrobe.
    }
  }

  function enqueue(removed: string[], previous: string) {
    if (!removed.length) return
    const known = references(previous)
    for (const id of removed) if (mediaId(id) && known.has(id.toLowerCase())) files.add(id.toLowerCase())
  }

  // Record intent before committing the edit. If interrupted between writes,
  // the old snapshot still references the files and drain leaves them intact.
  async function checkpoint() {
    const next = files.size ? JSON.stringify({ device, ids: [...files] }) : null
    if (next === recorded) return
    if (next) await storage.setItem(MEDIA_REMOVALS, next)
    else await storage.removeItem(MEDIA_REMOVALS)
    recorded = next
  }

  async function drain(snapshot: string, current: () => boolean, save: () => Promise<void>) {
    if (!current() || !files.size) return
    const keep = references(snapshot)
    let failed = false
    for (const id of [...files]) {
      if (!current()) return
      if (!keep.has(id)) {
        try {
          await remove(id)
        } catch {
          failed = true
          continue
        }
      }
      files.delete(id)
      await save()
    }
    if (failed) throw new Error('Pending wardrobe files.')
  }

  return { restore, enqueue, checkpoint, drain, pending: () => files.size > 0 || recorded !== null }
}
