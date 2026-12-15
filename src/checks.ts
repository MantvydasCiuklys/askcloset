import type { Capture } from './capture'
import type { Focus } from './purchase'
import type { ShoppingEntry } from './journal'

// Camera frames, crops and edits stay within the in-memory shopping session.
// Keep a single copy of each capture, even when moving between checks.
export type Check = {
  check: Capture
  focus?: Focus
  url?: string
  page?: number
  samples?: boolean
  priceCents?: number
}
export type Session = Partial<Check> & {
  index: number
  shared?: string
  others?: Check[]
  position?: number
}
export const checkLimit = 4
export const checkId = (photo: Check) => photo.check.piece.id

export function orderedChecks(s: Session) {
  const { check, focus, url, page, samples, priceCents, others, position } = s
  const rows = [...(others ?? [])]
  if (check) rows.splice(position ?? rows.length, 0, { check, focus, url, page, samples, priceCents })
  return rows
}

function show(index: number, rows: Check[], id?: string): Session {
  const position = rows.findIndex((entry) => checkId(entry) === id)
  if (position < 0) return { index, others: rows }
  return { index, position, ...rows[position], others: rows.filter((_, i) => i !== position) }
}
export function switchCheck(session: Session, id: string): Session {
  const rows = orderedChecks(session)
  return rows.some((r) => checkId(r) === id) ? show(session.index, rows, id) : session
}
export function openCheck(session: Session, shot: Check): Session {
  const rows = orderedChecks(session)
  const id = checkId(shot)
  const n = rows.findIndex((row) => checkId(row) === id)
  if (n < 0) rows.push(shot)
  else rows[n] = shot
  // At capacity keep the item the shopper was just viewing for comparison.
  if (rows.length > checkLimit) rows.splice(checkId(rows[0]) === session.check?.piece.id ? 1 : 0, 1)
  return show(session.index, rows, id)
}
export function forgetChecks(session: Session, ids: string[]): Session {
  if (!ids.length) return session
  const rows = orderedChecks(session).filter((row) => !ids.includes(checkId(row)))
  const current = session.check?.piece.id
  if (!current) return { ...session, others: rows }
  if (!ids.includes(current)) return show(session.index, rows, current)
  const previous = rows.at(-1)
  return show(session.index, rows, previous && checkId(previous))
}
export function resumeSaved(session: Session, entry: ShoppingEntry, exampleIndex: number) {
  const { focus, url, piece } = entry
  if (exampleIndex >= 0) return { index: exampleIndex, focus, url, others: orderedChecks(session) }
  if (!piece.photo) return session
  return openCheck(session, { focus, url, check: { piece, original: piece.photo } })
}

export function personalChecks(session: Session): Session {
  return {
    ...session,
    samples: false,
    page: 0,
    others: session.others?.map((o) => ({ ...o, samples: false, page: 0 })),
  }
}
export function changePrice(session: Session, id: string, priceCents?: number): Session {
  if (session.check?.piece.id === id) return { ...session, priceCents }
  return {
    ...session,
    others: session.others?.map((o) => (checkId(o) === id ? { ...o, priceCents } : o)),
  }
}
export function asEntry(row: Check, saved: ShoppingEntry[]): ShoppingEntry {
  const original = saved.find((e) => e.piece.id === checkId(row))
  return {
    status: 'wish',
    date: 0,
    priceCents: row.priceCents,
    url: row.url,
    ...original,
    piece: row.check.piece,
    focus: row.focus,
  }
}
