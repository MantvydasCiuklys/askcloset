// Only the current session's authenticated responses live here. Data URLs are
// ASCII, but budget two bytes per character for engines using UTF-16 strings.
const maxChars = (24 * 1024 * 1024) / 2
const maxPhotos = 64
const maxActive = 4

// Prefix both kinds so even an ID containing a size suffix can't alias a
// different photo. Both sizes share the same LRU and download queue.
const key = (id: string, size?: 'thumb') => (size === 'thumb' ? 't:' : 'f:') + id

function pendingPhoto(id: string, size?: 'thumb') {
  let resolve!: (src: string) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<string>((ok, fail) => {
    resolve = ok
    reject = fail
  })
  return { id, size, promise, resolve, reject, readers: 0, controller: new AbortController() }
}

export function createPhotoCache(
  fetchPhoto: (id: string, signal: AbortSignal, size?: 'thumb') => Promise<string>,
) {
  type Request = ReturnType<typeof pendingPhoto>
  const cache = new Map<string, string>()
  const pending = new Map<string, Request>()
  const waiting = new Set<Request>()
  let chars = 0
  let active = 0

  function lookup(id: string, size?: 'thumb') {
    if (id.startsWith('data:')) return id
    const exact = key(id, size)
    const hit = size === 'thumb' && !cache.has(exact) ? key(id) : exact
    const src = cache.get(hit)
    if (src) {
      cache.delete(hit)
      cache.set(hit, src)
    }
    return src
  }

  function remove(k: string) {
    chars -= cache.get(k)?.length ?? 0
    cache.delete(k)
  }

  function put(id: string, src: string, size?: 'thumb') {
    const k = key(id, size)
    remove(k)
    if (src.length > maxChars) return
    cache.set(k, src)
    chars += src.length
    while (chars > maxChars || cache.size > maxPhotos) remove(cache.keys().next().value!)
  }

  // A delayed image error may refer to a full-size fallback or to a
  // thumbnail that has since been replaced. Only evict the failed source.
  function discard(id: string, src: string, size?: 'thumb') {
    const exact = key(id, size)
    if (cache.get(exact) === src) remove(exact)
    else if (size === 'thumb' && cache.get(key(id)) === src) remove(key(id))
  }

  function cancel(job: Request) {
    pending.delete(key(job.id, job.size))
    waiting.delete(job)
    job.controller.abort()
    job.reject(new Error('Photo no longer requested.'))
  }

  function forget(id: string) {
    for (const k of [key(id), key(id, 'thumb')]) {
      remove(k)
      const job = pending.get(k)
      if (job) cancel(job)
    }
  }

  async function load(job: Request) {
    active++
    const k = key(job.id, job.size)
    try {
      const src = await fetchPhoto(job.id, job.controller.signal, job.size)
      // A late response must never put a deleted photo back in the cache.
      if (pending.get(k) !== job) return
      put(job.id, src, job.size)
      job.resolve(src)
    } catch (error) {
      job.reject(error)
    } finally {
      if (pending.get(k) === job) pending.delete(k)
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

  function request(id: string, size?: 'thumb') {
    const src = lookup(id, size)
    if (src) return { promise: Promise.resolve(src), release() {} }
    const full = pending.get(key(id))
    const thumb = pending.get(key(id, 'thumb'))
    let job = size === 'thumb' ? (thumb ?? full) : full
    // A queued thumbnail can still be upgraded to serve both readers in one
    // request. Once dispatched, a thumbnail can never serve a full reader.
    if (!job && thumb && waiting.has(thumb)) {
      pending.delete(key(id, 'thumb'))
      thumb.size = undefined
      pending.set(key(id), thumb)
      job = thumb
    }
    if (!job) {
      job = pendingPhoto(id, size === 'thumb' ? size : undefined)
      pending.set(key(id, job.size), job)
      waiting.add(job)
      drain()
    }
    job.readers++
    let released = false
    return {
      promise: job.promise,
      release() {
        if (released) return
        released = true
        const k = key(id, job.size)
        if (--job.readers || pending.get(k) !== job) return
        if (waiting.has(job)) return cancel(job)
        // Let the next view claim the same download in this render. Abort
        // scrolled-away images so visible pieces don't wait for their slots.
        queueMicrotask(() => {
          if (!job.readers && pending.get(k) === job) cancel(job)
        })
      },
    }
  }

  return {
    lookup,
    put,
    request,
    forget,
    discard,
    evict: (id: string, size?: 'thumb') => remove(key(id, size)),
  }
}
