// Only the current session's authenticated responses live here. Data URLs are
// ASCII, but budget two bytes per character for engines using UTF-16 strings.
const maxChars = (24 * 1024 * 1024) / 2
const maxPhotos = 64
const maxActive = 4

function pendingPhoto(id: string) {
  let resolve!: (src: string) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<string>((ok, fail) => {
    resolve = ok
    reject = fail
  })
  return { id, promise, resolve, reject, readers: 0 }
}

export function createPhotoCache(fetchPhoto: (id: string) => Promise<string>) {
  type Request = ReturnType<typeof pendingPhoto>
  const cache = new Map<string, string>()
  const pending = new Map<string, Request>()
  const waiting = new Set<Request>()
  let chars = 0
  let active = 0

  function lookup(id: string) {
    if (id.startsWith('data:')) return id
    const src = cache.get(id)
    if (src) {
      cache.delete(id)
      cache.set(id, src)
    }
    return src
  }

  function evict(id: string) {
    chars -= cache.get(id)?.length ?? 0
    cache.delete(id)
  }

  function put(id: string, src: string) {
    evict(id)
    if (src.length > maxChars) return
    cache.set(id, src)
    chars += src.length
    while (chars > maxChars || cache.size > maxPhotos) evict(cache.keys().next().value!)
  }

  function forget(id: string) {
    evict(id)
    const job = pending.get(id)
    if (!job) return
    pending.delete(id)
    waiting.delete(job)
    job.reject(new Error('Photo no longer requested.'))
  }

  async function load(job: Request) {
    active++
    try {
      const src = await fetchPhoto(job.id)
      // A late response must never put a deleted photo back in the cache.
      if (pending.get(job.id) !== job) return
      put(job.id, src)
      job.resolve(src)
    } catch (error) {
      job.reject(error)
    } finally {
      if (pending.get(job.id) === job) pending.delete(job.id)
      active--
      drain()
    }
  }

  function drain() {
    while (active < maxActive && waiting.size) {
      const next = waiting.values().next().value!
      waiting.delete(next)
      void load(next)
    }
  }

  function request(id: string) {
    const src = lookup(id)
    if (src) return { promise: Promise.resolve(src), release() {} }
    let job = pending.get(id)
    if (!job) {
      job = pendingPhoto(id)
      pending.set(id, job)
      waiting.add(job)
      drain()
    }
    job.readers++
    let released = false
    return {
      promise: job.promise,
      release() {
        // Skip scrolled-away work. Let an in-flight download finish so a
        // second view (e.g. the garment details sheet) can share its result.
        if (!released && --job.readers === 0 && waiting.has(job)) forget(id)
        released = true
      },
    }
  }

  return { lookup, put, request, forget, evict }
}
