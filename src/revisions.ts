// The server keeps one revision per saved wardrobe and refuses a save based on
// an older one, so two devices can't overwrite each other. The browser picks the
// revision of each edit before sending it. If the reply to a save gets lost, the
// next save can then name that revision as its own instead of looking like a
// conflict with another device.
type Stored = { revision: string | null; tried?: string[]; snapshot: string }

// Enough for a long stretch offline. The base revision is always kept as well.
const limit = 40

export function createRevisions(newId: () => string) {
  let base: string | null = null
  let tried: string[] = []
  // The wardrobe at the base revision, to tell what changed on each device.
  let copy: string | undefined

  return {
    // An account copy that was just read replaces everything known before it.
    adopt(revision: string | null, snapshot?: string) {
      base = revision
      tried = []
      copy = snapshot
    },
    base: () => base,
    // Stored beside a pending edit. A copy of any other revision is of no use.
    packCopy: () =>
      base && copy ? JSON.stringify({ revision: base, snapshot: copy } satisfies Stored) : undefined,
    unpackCopy(saved: string | null) {
      try {
        const stored = JSON.parse(saved ?? 'null')
        if (base && stored?.revision === base && typeof stored.snapshot === 'string')
          copy = stored.snapshot
      } catch {
        // Without it, a conflict asks the owner as before.
      }
    },
    copy: () => copy,
    // Every edit gets its revision when it is stored, so it survives a restart.
    pack(snapshot: string) {
      tried = [...tried, newId()].slice(-limit)
      return JSON.stringify({ revision: base, tried, snapshot } satisfies Stored)
    },
    unpack(saved: string, resume: boolean): string {
      const edit = JSON.parse(saved)
      if (
        typeof edit?.snapshot !== 'string' ||
        (edit.revision !== null && (typeof edit.revision !== 'string' || !edit.revision)) ||
        // Edits stored by an earlier version have no list.
        (edit.tried !== undefined &&
          !(Array.isArray(edit.tried) && edit.tried.every((id: unknown) => typeof id === 'string')))
      )
        throw new Error('Invalid pending wardrobe data.')
      if (resume) {
        base = edit.revision
        tried = edit.tried ?? []
        copy = undefined
      }
      return edit.snapshot
    },
    request() {
      const sent = tried.at(-1)
      const headers: Record<string, string> = base ? { 'If-Match': base } : { 'If-None-Match': '*' }
      if (sent) {
        headers['X-Revision'] = sent
        headers['X-Own-Revisions'] = tried.join(',')
      }
      return {
        headers,
        // Edits stored while this one was on its way keep their own revisions.
        saved(revision: string, snapshot?: string) {
          base = revision
          copy = snapshot
          tried = sent ? tried.slice(tried.indexOf(sent) + 1) : tried
        },
      }
    },
  }
}
