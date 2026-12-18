import { mediaId, references } from './mediaCleanup.ts'

// One receipt per acknowledged upload. Concurrent tabs can add and retire
// independent files without replacing a shared list. No image or model bytes.
export const UPLOAD_PREFIX = 'forma-upload:'

type Storage = {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<void>
  removeItem(key: string): Promise<void>
  getAllKeys(): Promise<readonly string[]>
}

export async function uploadReceipts(storage: Storage, token: string) {
  const receipts = new Map<string, boolean>()
  for (const key of await storage.getAllKeys()) {
    if (!key.startsWith(UPLOAD_PREFIX)) continue
    const id = key.slice(UPLOAD_PREFIX.length)
    if (!mediaId(id)) continue
    const receipt = await storage.getItem(key)
    if (receipt === token || receipt === 'discard:' + token) receipts.set(id, receipt !== token)
  }
  return receipts
}

// Web Locks are released by the browser on reload or a crash. Keep a shared
// lock while a file belongs to a live editor or an uncommitted snapshot.
function hold(locks: LockManager, key: string) {
  return new Promise<() => void>((ready, reject) => {
    locks
      .request(key, { mode: 'shared' }, () => new Promise<void>((release) => ready(release)))
      .catch(reject)
  })
}

export function createUploadCleanup(
  storage: Storage,
  // Native has a single writer. A web browser without Web Locks can safely
  // retry explicit rollbacks only, since it cannot inspect other live tabs.
  locks: LockManager | null | undefined,
  remove: (id: string, unpublished?: boolean) => Promise<void>,
) {
  const live = new Map<string, () => void>()
  const queued = new Set<string>()
  let device = ''

  function release(id: string) {
    live.get(id)?.()
    live.delete(id)
  }

  async function protect(id: string) {
    if (!live.has(id)) live.set(id, locks ? await hold(locks, UPLOAD_PREFIX + id) : () => {})
  }

  async function restore(token: string, snapshot: string, pending: boolean) {
    for (const id of live.keys()) release(id)
    queued.clear()
    device = token
    const receipts = await uploadReceipts(storage, device)
    if (!receipts.size) return
    const retained = references(snapshot)
    for (const [id, discarded] of receipts) {
      if (pending && retained.has(id)) await protect(id)
      else if (locks !== null || discarded || retained.has(id)) queued.add(id)
    }
  }

  async function created(id: string) {
    if (!device || !mediaId(id)) throw new Error('Invalid upload.')
    try {
      await protect(id)
      await storage.setItem(UPLOAD_PREFIX + id, device)
    } catch (error) {
      release(id)
      // The caller has not received this new ID, so no edit can reference it.
      await remove(id, true)
      throw error
    }
  }

  async function abandon(id: string) {
    // Only explicit rollbacks of our own uploads can bypass prior membership.
    if (!live.has(id)) return
    if (locks === null) await storage.setItem(UPLOAD_PREFIX + id, 'discard:' + device)
    release(id)
    queued.add(id)
  }

  async function retire(id: string) {
    const key = UPLOAD_PREFIX + id
    const value = await storage.getItem(key)
    if (value === device || value === 'discard:' + device) await storage.removeItem(key)
    release(id)
    queued.delete(id)
  }

  async function discard(id: string, current: () => boolean, former = false) {
    const key = UPLOAD_PREFIX + id
    if (former) release(id)
    const rollback = async () => {
      const value = await storage.getItem(key)
      if (!current()) return
      if (former || (locks !== null && value === device) || value === 'discard:' + device) {
        await remove(id)
        await retire(id)
      } else queued.delete(id)
    }
    if (!locks) return rollback()
    await locks.request(key, { ifAvailable: true }, async (lock) => {
      if (lock) return rollback()
      if (former) throw new Error('File still in use.')
      // Another tab owns the receipt and will finish or leave it on disk.
      queued.delete(id)
    })
  }

  async function drain(snapshot: string, current: () => boolean, only?: string) {
    if (!current() || (!queued.size && !live.size)) return
    const keep = references(snapshot)
    let failed = false
    for (const id of only ? [only] : [...live.keys(), ...queued]) {
      if (!current()) return
      try {
        if (keep.has(id)) {
          // Metadata is now durable. Future removals use the normal queue.
          await retire(id)
          continue
        }
        if (queued.has(id) && !live.has(id)) await discard(id, current)
      } catch {
        queued.add(id)
        failed = true
      }
    }
    if (failed) throw new Error('Pending upload cleanup.')
  }

  return {
    restore,
    created,
    abandon,
    removeFormer: (id: string) => discard(id, () => true, true),
    drain,
    pending: () => queued.size > 0,
  }
}
