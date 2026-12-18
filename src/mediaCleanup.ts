import type { Data, Piece } from './stylist.ts'

export const MEDIA_REMOVALS = 'forma-media-removals'

type Storage = {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<void>
  removeItem(key: string): Promise<void>
}

export function mediaId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)
}

export function references(snapshot: string) {
  const data = JSON.parse(snapshot) as Data
  const ids = new Set<string>()
  function remember(piece: Piece) {
    for (const id of [piece.photo, piece.modelId]) if (mediaId(id)) ids.add(id.toLowerCase())
  }
  data.items.forEach(remember)
  data.shopping?.forEach((entry) => remember(entry.piece))
  return ids
}

export function removalIds(raw: string | null, token: string): string[] {
  if (!raw) return []
  try {
    const entry = JSON.parse(raw)
    if (entry?.device === token && Array.isArray(entry.ids) && entry.ids.every(mediaId))
      return entry.ids.map((id: string) => id.toLowerCase())
  } catch {
    // An unreadable list is never permission to delete or block a wardrobe.
  }
  return []
}

// Storage is already scoped by account. Bind the small list of file IDs to
// the installation as well, so replacing a device key cannot replay it.
export function createMediaCleanup(
  storage: Storage,
  remove: (id: string) => Promise<void>,
  locks?: LockManager | null,
) {
  const files = new Set<string>()
  let device = ''
  let recorded: string | null = null

  async function restore(token: string) {
    files.clear()
    recorded = null
    device = token
    const raw = await storage.getItem(MEDIA_REMOVALS)
    for (const id of removalIds(raw, token)) files.add(id)
    if (files.size) recorded = raw
  }

  function enqueue(removed: string[], previous: string) {
    if (!removed.length) return
    const known = references(previous)
    for (const id of removed) if (mediaId(id) && known.has(id.toLowerCase())) files.add(id.toLowerCase())
  }

  // Record intent before committing the edit. If interrupted between writes,
  // the old snapshot still references the files and drain leaves them intact.
  async function checkpoint() {
    const write = async () => {
      const next = files.size ? JSON.stringify({ device, ids: [...files] }) : null
      if (next === recorded) return
      // Keep new deletion requests from other tabs without taking ownership
      // of them. A failed or conflicting save here must not clear their work.
      const previous = new Set(removalIds(recorded, device))
      const merged = new Set(files)
      for (const id of removalIds(await storage.getItem(MEDIA_REMOVALS), device))
        if (!previous.has(id)) merged.add(id)
      if (merged.size)
        await storage.setItem(MEDIA_REMOVALS, JSON.stringify({ device, ids: [...merged] }))
      else await storage.removeItem(MEDIA_REMOVALS)
      recorded = next
    }
    if (locks) await locks.request(MEDIA_REMOVALS, { mode: 'exclusive' }, write)
    else await write()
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
