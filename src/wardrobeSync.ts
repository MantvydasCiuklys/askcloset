import { freshData, type Data } from './stylist.ts'

const DEVICE = 'forma-device'
const STATE = 'forma-state'
const PENDING = 'forma-sync-pending'

type Storage = {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<void>
  removeItem(key: string): Promise<void>
}

export class SaveError extends Error {
  readonly kind: 'local' | 'sync' | 'conflict'
  constructor(kind: 'local' | 'sync' | 'conflict', cause?: unknown) {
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

function checked(value: unknown): Data {
  if (!value || typeof value !== 'object' || !('items' in value) || !Array.isArray(value.items)) {
    throw new Error('Invalid wardrobe data.')
  }
  return value as Data
}

export function createWardrobeSync(
  storage: Storage,
  newToken: () => string,
  readRemote: () => Promise<unknown>,
  writeRemote: (snapshot: string) => Promise<void>,
  account = false,
) {
  const disk = queue()
  const network = queue()
  let token = ''
  let loading: Promise<Data> | undefined
  let active: Promise<void> | undefined
  let latest: string | undefined
  let durable: string | undefined
  let pending = false

  async function restore() {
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
    const data = raw === null && (remote || local === null) ? freshData() : checked(raw)
    const snapshot = JSON.stringify(data)
    if (!existing) await storage.setItem(DEVICE, token)
    if (local === null || remote) {
      if (marker) await storage.removeItem(PENDING)
      if (account) {
        if (local !== null) await storage.removeItem(STATE)
      } else await storage.setItem(STATE, snapshot)
    }
    latest = durable = snapshot
    pending = !!marker && local !== null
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
    return pending || latest !== durable
  }

  async function save(snapshot: string) {
    await disk(async () => {
      if (snapshot === durable || snapshot !== latest) return
      const clean = !pending
      try {
        // Write the marker first so a crash after saving cannot hide an edit.
        if (clean) {
          await storage.setItem(PENDING, token)
          pending = true
        }
        await storage.setItem(STATE, snapshot)
        durable = snapshot
      } catch (error) {
        // Retain a previous unsent snapshot if this device is out of space.
        if (clean && pending) {
          try {
            await storage.removeItem(PENDING)
            pending = false
          } catch {
            /* The last durable state remains available. */
          }
        }
        throw new SaveError('local', error)
      }
    })
    await network(async () => {
      if (!pending || snapshot !== durable || snapshot !== latest) return
      try {
        await writeRemote(snapshot)
        await disk(async () => {
          // A response for an older edit must never mark newer changes clean.
          if (snapshot !== latest || snapshot !== durable) return
          await storage.removeItem(PENDING)
          pending = false
          if (account) await storage.removeItem(STATE)
        })
      } catch (error) {
        if (error instanceof SaveError) throw error
        throw new SaveError('sync', error)
      }
    })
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

  function persist(data: Data): Promise<void> {
    if (latest === undefined) return Promise.reject(new SaveError('local'))
    try {
      const snapshot = JSON.stringify(data)
      if (snapshot === latest) return retrySync(data)
      latest = snapshot
      return start(snapshot)
    } catch (error) {
      return Promise.reject(new SaveError('local', error))
    }
  }

  return { load, persist, retrySync, hasPendingSync, device: () => token }
}
