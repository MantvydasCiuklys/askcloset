// Photos of one review that are already on the server but not yet in the
// wardrobe. On a weak connection a retry carries on where the last try stopped.
export function createKeptUploads(
  upload: (image: string) => Promise<string>,
  remove: (id: string) => Promise<unknown>,
  // Whether trying again right away could help, for example not when storage is full.
  passing: (error: unknown) => boolean,
  pause = () => new Promise<void>((done) => setTimeout(done, 1500)),
) {
  const kept = new Map<string, string>()
  let closed = false

  async function clear() {
    const ids = [...kept.values()]
    kept.clear()
    await Promise.allSettled(ids.map(remove))
  }
  return {
    // The slot keeps two pieces with the same picture on separate files.
    async send(image: string, slot = 0) {
      const key = slot + ':' + image
      const before = kept.get(key)
      if (before) return before
      const id = await upload(image).catch(async (error) => {
        if (closed || !passing(error)) throw error
        await pause()
        if (closed) throw error
        return upload(image)
      })
      kept.set(key, id)
      // The review was dismissed while this one was on its way.
      if (closed) await clear()
      return id
    },
    // These now belong to the wardrobe. Anything else was excluded after a failed try.
    commit(ids: string[]) {
      for (const [key, id] of kept) if (ids.includes(id)) kept.delete(key)
      return clear()
    },
    open() {
      closed = false
    },
    close() {
      closed = true
      return clear()
    },
  }
}
