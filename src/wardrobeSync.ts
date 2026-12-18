import { freshData, type Data } from './stylist.ts'
import { createMediaCleanup, references } from './mediaCleanup.ts'
import { createUploadCleanup } from './uploadCleanup.ts'
import { restoreWardrobe } from './wardrobeState.ts'

const DEVICE = 'forma-device'
const STATE = 'forma-state'
const PENDING = 'forma-sync-pending'

type Storage = {
  getItem(key: string, compareOnly?: boolean): Promise<string | null>
  setItem(key: string, value: string): Promise<void>
  removeItem(key: string): Promise<void>
}

export class SaveError extends Error {
  readonly kind: 'local' | 'sync' | 'conflict' | 'cleanup'
  constructor(kind: SaveError['kind'], cause?: unknown) {
    super(kind === 'local' ? 'Could not save on this device.' : 'Could not confirm sync.', { cause })
    this.kind = kind
  }
}

// Keep storage ordered without making a local save wait for a slow upload.
function queue() {
  let tail = Promise.resolve()
  return (operation: () => Promise<void>) => {
    const result = tail.then(operation)
    tail = result.catch(() => {})
    return result
  }
}

export function createWardrobeSync(
  storage: Storage,
  newToken: () => string,
  readRemote: () => Promise<unknown>,
  writeRemote: (snapshot: string) => Promise<void>,
  account = false,
  options: {
    guest?: boolean
    deleteFile?: (id: string) => Promise<void>
    getAllKeys?: () => Promise<readonly string[]>
    locks?: LockManager | null
  } = {},
) {
  const disk = queue()
  const network = queue()
  const fileNetwork = queue()
  const remove = options.guest ? undefined : options.deleteFile
  const uploads =
    remove && options.getAllKeys
      ? createUploadCleanup({ ...storage, getAllKeys: options.getAllKeys }, options.locks, removeChecked)
      : undefined
  const cleanup = remove
    ? createMediaCleanup(storage, uploads?.removeFormer ?? removeChecked, options.locks)
    : undefined
  let token = ''
  let loading: Promise<Data> | undefined
  let active: Promise<void> | undefined
  let latest: string | undefined
  let durable: string | undefined
  let stored: string | null = null
  let pending = false

  async function removeChecked(id: string, unpublished = false) {
    // A second tab may have written its own pending edit since our last PUT.
    // The API also checks ownership and all server references under a row lock.
    const [device, marker, state] = await Promise.all([
      storage.getItem(DEVICE),
      storage.getItem(PENDING),
      storage.getItem(STATE, true),
    ])
    if (
      !remove ||
      !latest ||
      (!unpublished && (pending || latest !== durable || marker !== null)) ||
      device !== token ||
      references(latest).has(id) ||
      (state !== null && references(state).has(id))
    ) {
      throw new Error('File may still be in use.')
    }
    await remove(id)
  }

  async function restore(): Promise<Data> {
    const [existing, local, marker] = await Promise.all(
      [DEVICE, STATE, PENDING].map((key) => storage.getItem(key)),
    )
    if (existing === '' || (marker !== null && marker !== existing)) {
      throw new Error('Wardrobe device key unavailable.')
    }
    token = existing ?? newToken()
    // Only a successful null response establishes that a returning device
    // has no server wardrobe. Transport and parse errors must reach the UI.
    // A signed-in browser must fetch the account on first use and refresh a
    // clean cache after other devices edit it. Never drop a pending local edit.
    const remote = account && (!marker || local === null)
    const raw = remote
      ? await readRemote()
      : local !== null
        ? JSON.parse(local)
        : existing
          ? await readRemote()
          : null
    const data =
      raw === null && (remote || local === null) ? freshData() : restoreWardrobe(raw, options.guest)
    const snapshot = JSON.stringify(data)
    // Another tab may have initialized the installation or made a pending
    // edit during the first network read. Never replace its recovery key.
    if (!existing) {
      const claim = async () => {
        if ((await storage.getItem(DEVICE)) !== null) return false
        await storage.setItem(DEVICE, token)
        return (await storage.getItem(DEVICE)) === token
      }
      const first = options.locks
        ? await options.locks.request(DEVICE, { mode: 'exclusive' }, claim)
        : await claim()
      if (!first) return restore()
    }
    if (remote && (await storage.getItem(PENDING)) !== marker) return restore()
    await cleanup?.restore(token)
    if (local === null || remote) {
      if (marker) await storage.removeItem(PENDING)
      if (account) {
        if (local !== null) await storage.removeItem(STATE)
      } else await storage.setItem(STATE, snapshot)
    }
    pending = !!marker && local !== null
    // Older pending snapshots may omit fields restored in memory.
    stored = pending ? local : null
    await uploads?.restore(token, snapshot, pending)
    // Waiting for a file lock can overlap another tab's confirmed discard.
    if (
      pending &&
      uploads &&
      ((await storage.getItem(PENDING)) !== token || (await storage.getItem(STATE, true)) !== stored)
    )
      return restore()
    latest = durable = snapshot
    return data
  }

  function load(): Promise<Data> {
    if (latest !== undefined) return Promise.resolve(JSON.parse(latest) as Data)
    // Multiple mounts must share the same device identity and recovery request.
    return (loading ??= restore().finally(() => {
      loading = undefined
    }))
  }

  function hasPendingSync() {
    return pending || hasVolatileEdits() || !!cleanup?.pending() || !!uploads?.pending()
  }

  const hasVolatileEdits = () => latest !== durable

  function retryUploads(id?: string) {
    if (!uploads?.pending() || !latest) return Promise.resolve()
    const snapshot = latest
    return fileNetwork(() =>
      uploads.drain(snapshot, () => !pending && snapshot === latest && snapshot === durable, id),
    )
  }

  async function abandonUpload(id: string) {
    await uploads?.abandon(id)
    await retryUploads(id)
  }

  async function discardPending() {
    await disk(async () => {
      // The choice applies to the exact edit the shopper reviewed. A newer
      // edit in a second tab must survive a stale conflict dialog.
      if (
        !account ||
        active ||
        !pending ||
        hasVolatileEdits() ||
        !stored ||
        (await storage.getItem(DEVICE)) !== token ||
        (await storage.getItem(PENDING)) !== token ||
        (await storage.getItem(STATE, true)) !== stored
      )
        throw new SaveError('conflict')
      await storage.removeItem(STATE)
      await storage.removeItem(PENDING)
      // On the next load, recheck any queued removals against the account copy.
    })
  }

  async function save(snapshot: string) {
    await disk(async () => {
      if (snapshot !== latest) return
      const clean = !pending
      let markedHere = false
      try {
        if (cleanup?.pending()) await cleanup.checkpoint()
        if (snapshot === durable) return
        // Write the marker first so a crash after saving cannot hide an edit.
        const marker = await storage.getItem(PENDING)
        if (marker !== null && marker !== token) throw new Error('Wardrobe device changed.')
        if (marker === null) {
          await storage.setItem(PENDING, token)
          markedHere = true
        }
        pending = true
        await storage.setItem(STATE, snapshot)
        stored = durable = snapshot
      } catch (error) {
        if (clean && snapshot === durable) throw new SaveError('cleanup', error)
        // Retain a previous unsent snapshot if this device is out of space.
        if (clean && pending) {
          try {
            if (markedHere) await storage.removeItem(PENDING)
            pending = false
          } catch {
            /* The last durable state remains available. */
          }
        }
        throw new SaveError('local', error)
      }
    })
    let replaced = false
    await network(async () => {
      if (!pending || snapshot !== durable || snapshot !== latest) return
      try {
        await writeRemote(snapshot)
        await disk(async () => {
          // Other tabs share our storage. Neither clear their pending copy
          // nor give it our new revision when this response arrives late.
          if (account && (await storage.getItem(STATE, true)) !== stored) {
            replaced = true
            if (snapshot === durable) pending = false
            return
          }
          // A response for an older edit must never mark newer changes clean.
          if (snapshot !== latest || snapshot !== durable) {
            // A newer edit may have reached disk during this PUT. The member
            // adapter now knows the acknowledged ETag. Store it with that edit
            // before the next PUT, so a failed save can resume after a restart.
            if (account && durable !== undefined && durable !== snapshot)
              await storage.setItem(STATE, durable)
            return
          }
          await storage.removeItem(PENDING)
          pending = false
          stored = null
          if (account) await storage.removeItem(STATE)
        })
      } catch (error) {
        if (error instanceof SaveError) throw error
        throw new SaveError('sync', error)
      }
    })
    if (!replaced && (cleanup?.pending() || uploads)) {
      // A slow file deletion must not block a newer metadata save. Recheck
      // the current committed snapshot before each individual deletion.
      const current = () => !pending && snapshot === latest && snapshot === durable
      try {
        await fileNetwork(async () => {
          await uploads?.drain(snapshot, current)
          if (cleanup?.pending()) await cleanup.drain(snapshot, current, () => disk(cleanup.checkpoint))
        })
      } catch (error) {
        throw new SaveError('cleanup', error)
      }
    }
  }

  function start(snapshot: string) {
    const result = save(snapshot).finally(() => {
      if (active === result) active = undefined
    })
    active = result
    return result
  }

  function retrySync(_data: Data): Promise<void> {
    // A reconnect handler can hold an earlier render. Always use the newest edit.
    if (latest === undefined) return Promise.reject(new SaveError('local'))
    return active ?? (hasPendingSync() ? start(latest) : Promise.resolve())
  }

  function persist(data: Data, removedPhotos: string[] = []): Promise<void> {
    if (latest === undefined) return Promise.reject(new SaveError('local'))
    try {
      const snapshot = JSON.stringify(data)
      if (snapshot === latest) return retrySync(data)
      // Guest closets may store only local catalog choices. Reject any
      // unexpected private media before it reaches persistent storage.
      if (options.guest) restoreWardrobe(JSON.parse(snapshot), true)
      cleanup?.enqueue(removedPhotos, latest)
      latest = snapshot
      return start(snapshot)
    } catch (error) {
      return Promise.reject(new SaveError('local', error))
    }
  }

  return {
    load,
    persist,
    retrySync,
    hasPendingSync,
    hasVolatileEdits,
    discardPending,
    device: () => token,
    createdUpload: uploads?.created,
    abandonUpload,
    retryUploads,
  }
}
