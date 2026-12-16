import { basicCatalog, basicName } from './basics.ts'
import { examples } from './purchase.ts'
import { categories, conditions, freshData, occasions, styles } from './stylist.ts'

function requireValid(value: unknown): asserts value {
  if (!value) throw new Error('Could not read the guest wardrobe.')
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

const text = (value: unknown) => typeof value === 'string'
const oneOf = (value: unknown, choices: readonly string[]) => text(value) && choices.includes(value)
const ids = (value: unknown) => Array.isArray(value) && value.every(text)

function restoreLook(value: unknown, saved = false) {
  requireValid(record(value) && ids(value.ids))
  value.occasion ??= 'Everyday'
  requireValid(oneOf(value.occasion, occasions))
  if (saved) {
    value.title ??= 'Saved outfit'
    value.story ??= ''
    requireValid(text(value.title) && text(value.story))
  }
}

// Only the demo storage adapter calls this. Fill gaps in the parsed copy so
// opening the app never rewrites an old list. Reject unusable records before
// the normal save queue can start, keeping the original data available to retry.
export function restoreGuestState(snapshot: string): string {
  const data: unknown = JSON.parse(snapshot)
  requireValid(record(data) && Array.isArray(data.items) && !('snapshot' in data))
  const defaults = freshData()
  // An empty items array means the guest intentionally cleared the samples.
  for (const [key, fallback] of Object.entries(defaults)) data[key] ??= fallback
  requireValid(text(data.name) && text(data.firstDay))
  requireValid(oneOf(data.preference, styles) && oneOf(data.occasion, occasions))
  requireValid(record(data.ratings) && Object.values(data.ratings).every(Number.isFinite))
  const weather = data.weather
  requireValid(record(weather))
  weather.temp ??= defaults.weather.temp
  weather.condition ??= defaults.weather.condition
  requireValid(Number.isFinite(weather.temp) && oneOf(weather.condition, conditions))
  requireValid(weather.city == null || text(weather.city))

  const samples = new Map([...defaults.items, ...examples].map((piece) => [piece.id, piece]))
  function restorePiece(piece: unknown) {
    requireValid(record(piece) && text(piece.id) && piece.id)
    // Guest wardrobes can contain local basics and built-in samples only.
    requireValid(
      piece.photo == null &&
        piece.modelId == null &&
        piece.visual == null &&
        piece.appearance == null &&
        piece.scanAppearance == null,
    )
    requireValid(piece.template == null || text(piece.template))
    const basic = basicCatalog.find((b) => b.template === piece.template)
    const source = samples.get(basic?.template ?? piece.id)
    piece.category ??= source?.category
    piece.color ??= source?.color
    requireValid(oneOf(piece.category, categories) && text(piece.color))
    piece.name ??= basic ? basicName(basic, piece.color) : source?.name
    piece.material ??= basic ? '' : (source?.material ?? '')
    piece.style ??= source?.style ?? defaults.preference
    requireValid(text(piece.name) && text(piece.material) && oneOf(piece.style, styles))
  }

  data.items.forEach(restorePiece)
  requireValid(Array.isArray(data.saved) && record(data.plan))
  for (const look of data.saved) restoreLook(look, true)
  for (const look of Object.values(data.plan)) restoreLook(look, true)
  if (data.worn != null) {
    requireValid(Array.isArray(data.worn))
    for (const wear of data.worn) {
      requireValid(record(wear) && text(wear.date) && Number.isFinite(Date.parse(wear.date)))
      restoreLook(wear)
    }
  }
  if (data.shopping != null) {
    requireValid(Array.isArray(data.shopping))
    for (const entry of data.shopping) {
      requireValid(record(entry) && oneOf(entry.status, ['wish', 'skipped', 'bought']))
      requireValid(Number.isFinite(entry.date) && (entry.url == null || text(entry.url)))
      requireValid(entry.priceCents == null || Number.isFinite(entry.priceCents))
      requireValid(entry.verdict == null || text(entry.verdict))
      restorePiece(entry.piece)
      if (entry.look != null) restoreLook(entry.look)
    }
  }
  if (data.packing != null) {
    requireValid(Array.isArray(data.packing))
    for (const trip of data.packing) {
      requireValid(record(trip) && text(trip.start) && Number.isInteger(trip.count))
      requireValid(ids(trip.checked) && record(trip.days) && Object.values(trip.days).every(ids))
    }
  }
  return JSON.stringify(data)
}
