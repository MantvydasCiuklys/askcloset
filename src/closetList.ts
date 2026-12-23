import { basicCatalog, pieceKey, ownedBasicKeys, type Basic } from './basics.ts'
import { basicColors } from './basicColors.ts'
import {
  describeFind,
  describeTyped,
  describedPiece,
  describedPrice,
  findShades,
  setFindColor,
  wholeSuit,
  withoutPrice,
  withoutPicture,
} from './describeFind.ts'
import { fixTypos } from './typos.ts'
import { euroCents } from './journal.ts'
import { looksDifferent } from './kinds.ts'
import { inEnglish } from './foreignWords.ts'
import { productHint } from './productHint.ts'
import { isPersonal, type Piece } from './stylist.ts'

export const closetListLimit = 30
export const closetTextLimit = 4000

const messages = {
  owned: 'You already have one like this. Select it if you own two.',
  repeat: 'Already listed above. Select it if you own two.',
  unknown: 'Choose an item type.',
  approximate: 'Closest shape. Check the type.',
  color: 'Choose a color.',
  ambiguous: 'Check the details for one item.',
  quantity: 'Only one piece can be added from this entry.',
  link: 'Check the details suggested by the link.',
  spelling: 'Check that this is the right piece.',
  extra: 'Check the suggested details.',
}
export type ClosetReason = keyof typeof messages
export type ClosetEdit = { basic?: Basic; color?: string; material?: string }
export type ClosetRow = ClosetEdit & {
  key: string
  number: number
  piece?: Piece
  status: 'ready' | 'review' | 'owned' | 'repeat'
  reasons: ClosetReason[]
  message: string
}
type Suggestion = ClosetEdit & {
  reasons: ClosetReason[]
  mixedFabric?: boolean
  kind?: string
  paidCents?: number
  assumed?: boolean
}

// Keep URLs intact through list splitting. Commas and ampersands in tracking
// data must never produce wardrobe entries. Only productHint sees the URL.
function entries(text: string) {
  const links: string[] = []
  const masked = text.replace(/\0/g, ' ').replace(/\S+/g, (token) => {
    if (!/:\/\/|^www\.|[?@=]|^[\w.-]+\.[a-z]+\/|^(?:javascript|data|file):/i.test(token)) return token
    const start = token.search(/https?:\/\//i)
    const prefix = start > 0 && /[,;•]/.test(token[start - 1]) ? token.slice(0, start) : ''
    token = token.slice(prefix.length)
    const end = token.match(/[,;]$/)?.[0] ?? ''
    links.push(/^https?:\/\//i.test(token) ? (end ? token.slice(0, -1) : token) : '\0')
    return prefix + '\0' + links.length + '\0' + end
  })
  const rows: string[] = []
  // "Blazer (Zara, size M)" and "trousers - H&M" are one piece each.
  const whole = masked
    // A decimal comma belongs to its price.
    .replace(/\b((?:sizes?|eu|uk|us) \d*)?(\d+),(\d{2})(?!\d)/gi, (all, size, whole, part) =>
      size ? all : whole + '.' + part,
    )
    .replace(/\([^()\n]{1,80}\)/g, (note) => note.replace(/[,;&+]|\band\b/gi, ' '))
    .replace(/\b(?:[a-z] ?& ?[a-z]|pull ?& ?bear|marks ?& ?spencer)\b/gi, ' ')
  for (const block of whole.split(/[\r\n\u2028\u2029,;•●▪◦‣]+/)) {
    const line = block.trim().replace(/^(?:[-*–—]+\s*|\d+[.)]\s+)(?:\[[ xX]\]\s*)?/, '')
    const parts = line
      .split(/\b(?:and|ir|und)\b|[&+]/i)
      .map((s) => s.trim())
      .filter(Boolean)
    // Bare color words belong with the next garment in “black and white tee”
    // or the previous one in “tee in black and white”.
    const pending: string[] = []
    const before = rows.length
    for (const part of parts) {
      pending.push(part)
      const rest = part.toLowerCase().replace(quantity, '').replace(article, '')
      if (setFindColor(rest, '').trim()) {
        rows.push(pending.join(' and '))
        pending.length = 0
      }
    }
    if (pending.length) {
      if (rows.length > before) pending.unshift(rows.pop()!)
      rows.push(pending.join(' and '))
    }
  }
  return rows.map((row) => {
    const token = row.match(/^\0(\d+)\0$/)
    return token ? links[Number(token[1]) - 1] : row
  })
}

// Compound terms whose individual words could describe different pieces.
const compound =
  /^(?:t shirts?|dress (?:shirts?|trousers?|pants|shoes?)|suit jackets?|sport coats?|trench coats?|bomber jackets?|ankle boots?|shoulder bags?|tote bags?|cross body(?: bags?)?|hand bags?|midi skirts?|running shoes?|oxford (?:shirts?|shoes?)|button (?:ups?|downs?)(?: shirts?)?|hoop earrings?)$/
const article = /^(?:(?:a )?pair of |an? )/
const quantity =
  /^(?:(?:x|×)\s*)?(\d+|one|two|three|four|five|six|seven|eight|nine|ten)(?:\s*[x×])?\s+(?:pairs? of )?|\s+[x×]\s*(\d+)$|\s+\((\d+)\)$/

function suggest(source: string): Suggestion {
  const reasons: ClosetReason[] = []
  if (/^https?:\/\//i.test(source)) {
    const hint = productHint(source)
    if (!hint || /\b(?:accounts?|orders?|tracking|invoices?|checkout)\b/i.test(new URL(source).pathname))
      return { reasons }
    const { basic, color, material, approximate, kind } = hint
    return { basic, color, material, kind, reasons: approximate ? ['approximate', 'link'] : ['link'] }
  }
  if (
    /[\0@?#=<>]|:\/\/|\b(?:order|invoice|tracking|shipping|delivery|address|email|sku)\b/i.test(source)
  )
    return { reasons }

  const paidCents = euroCents(describedPrice(source) ?? '')
  let text = withoutPrice(source)
    .toLowerCase()
    .replace(/[-‐‑–—\s]+/g, ' ')
    .trim()
    .replace(/[.!]+$/, '')
    .replace(/\bjean (?=(jacket|shirt|skirt|dress|vest)s?\b)/g, 'denim ')
  const count = text.match(quantity)
  if (count) {
    if (!['1', 'one'].includes(count[1] ?? count[2] ?? count[3])) reasons.push('quantity')
    text = text.replace(quantity, '').trim()
  }
  text = inEnglish(text) ?? text
  // Read a misspelled entry as the piece it probably means, and leave it for the person to check.
  if (describeTyped(text).corrected) {
    text = fixTypos(text)
    reasons.push('spelling')
  }
  const hint = describeFind(text)
  const shades = findShades(text)
  let color = shades.length === 1 ? hint.color : undefined
  let { basic, material } = hint
  // People write "jeans" or "denim jacket" for blue ones, and name the color of any other.
  const assumed = !shades.length && !!basic && (basic.template === 'jeans' || material === 'Denim')
  if (assumed) color = 'Blue'
  if (hint.approximate && !hint.kind) reasons.push('approximate')
  if (shades.length > 1) reasons.push('ambiguous')
  let shape = setFindColor(text, '').trim()
  let mixedFabric = false
  if (material) {
    shape = shape.replace(material.toLowerCase(), '').trim()
    if (describeFind(shape).material) {
      mixedFabric = true
      material = undefined
      reasons.push('ambiguous')
    }
  }
  shape = shape.replace(/\s+/g, ' ').replace(article, '')
  if (basic && !/^[a-z]+$/.test(shape) && !compound.test(shape) && shape !== hint.kind?.toLowerCase()) {
    // describeFind intentionally picks one shape from a longer description.
    // A list entry with two plausible garments needs an explicit choice.
    // Two words for one shape, such as “turtleneck sweater”, still name one garment.
    const shapes = shape.split(/[^a-z]+/).flatMap((word) => describeFind(word).basic?.template ?? [])
    if (new Set(shapes).size > 1) {
      basic = undefined
      reasons.push('ambiguous')
    } else if (!reasons.length) reasons.push('extra')
  }
  return { basic, color, material, reasons, mixedFabric, kind: basic && hint.kind, paidCents, assumed }
}

// Links and text that looks private are not repeated on screen.
const shown = (source: string) =>
  /[\0@?#=<>]|:\/\/|\b(?:order|invoice|tracking|shipping|delivery|address|email|sku)\b/i.test(source)
    ? undefined
    : source

function edited(row: Suggestion, edit: ClosetEdit = {}): Suggestion {
  const basic = edit.basic ? basicCatalog.find((b) => b.template === edit.basic?.template) : row.basic
  const color =
    edit.color === undefined
      ? row.color
      : Object.keys(basicColors).find((c) => c.toLowerCase() === edit.color?.trim().toLowerCase())
  const material =
    edit.material === undefined ? row.material : (describeFind(edit.material).material ?? '')
  const reasons = row.reasons.filter(
    (r) =>
      !(r === 'approximate' && edit.basic) &&
      !(r === 'spelling' && (edit.basic || edit.color)) &&
      !(r === 'ambiguous' && basic && color && (!row.mixedFabric || edit.material !== undefined)),
  )
  if (!color) reasons.unshift('color')
  if (!basic) reasons.unshift('unknown')
  // Another type picked by hand replaces the word from the list.
  const kind = basic === row.basic ? row.kind : undefined
  const assumed = row.assumed && edit.color === undefined
  return {
    basic,
    color,
    material,
    kind,
    assumed,
    paidCents: row.paidCents,
    reasons: [...new Set(reasons)],
  }
}

export function closetList(
  input: string,
  owned: Piece[] = [],
  edits: Record<string, ClosetEdit> = {},
): {
  rows: ClosetRow[]
  // What was typed for each row, for display beside the match. It stays apart from the
  // rows because typed text must never reach a saved piece.
  typed?: (string | undefined)[]
  error?: string
} {
  if (input.length > closetTextLimit)
    return { rows: [], error: 'Paste up to 4,000 characters at a time.' }
  const items = entries(input)
  if (items.length > closetListLimit)
    return { rows: [], error: 'Paste up to ' + closetListLimit + ' items at a time.' }
  const existing = ownedBasicKeys(owned)
  for (const piece of owned) {
    if (!isPersonal(piece) || piece.template) continue
    const { basic, approximate, kind } = describeFind(piece.name, piece.category)
    if (basic && (!approximate || kind))
      existing.add(pieceKey({ template: basic.template, color: piece.color, name: piece.name }))
  }
  const seen = new Set<string>()
  const occurrences = new Map<string, number>()
  const rows = items.map((source, index): ClosetRow => {
    const original = suggest(source)
    // Only safe catalog values go into keys. Corrections never change the key.
    const group = [
      original.basic?.template,
      original.color,
      original.material,
      original.kind,
      ...original.reasons,
    ].join('-')
    const n = (occurrences.get(group) ?? 0) + 1
    occurrences.set(group, n)
    const key = 'list-' + group + '-' + n
    const { basic, color, material, kind, paidCents, assumed, reasons } = edited(original, edits[key])
    const described = basic && color && describedPiece(basic, color, key, material ?? '', kind)
    const piece = described ? { ...described, paidCents } : undefined
    const missing = basic ? undefined : withoutPicture(source)
    let status: ClosetRow['status'] = reasons.length ? 'review' : 'ready'
    if (basic && color && piece) {
      const identity = pieceKey({ template: basic.template, color, name: piece.name })
      if (existing.has(identity)) status = 'owned'
      else if (seen.has(identity)) status = 'repeat'
      if (status === 'owned' || status === 'repeat') reasons.unshift(status)
      seen.add(identity)
    }
    return {
      key,
      number: index + 1,
      basic,
      color,
      material,
      piece,
      status,
      reasons,
      message:
        reasons[0] === 'unknown' && missing
          ? missing === wholeSuit
            ? 'List the jacket and trousers as separate pieces.'
            : `No illustration of ${missing} yet. Add a photo ${missing.startsWith('a ') || missing.startsWith('an ') ? 'of it ' : ''}later.`
          : reasons.length
            ? messages[reasons[0]]
            : assumed
              ? 'Assumed blue. Tap the pencil to change it.'
              : looksDifferent(kind)
                ? 'Shown as the closest shape.'
                : '',
    }
  })
  return { rows, typed: items.map(shown) }
}
