import { isPersonal, type Data } from './stylist.ts'
import { costPerWear, wearStats } from './wear.ts'

const columns = [
  'Name',
  'Category',
  'Color',
  'Material',
  'Style',
  'Note',
  'Price paid (EUR)',
  'Days worn',
  'Last worn',
  'Cost per wear (EUR)',
  'In laundry',
  'Put away',
]

const amount = (cents?: number) => (cents === undefined ? '' : (cents / 100).toFixed(2))

function cell(value: string | number) {
  const text = String(value)
  // A spreadsheet runs text that starts like a formula. Names can hold anything.
  const safe = typeof value === 'string' && /^[=+\-@\t\r]/.test(text) ? "'" + text : text
  return /[",\r\n]/.test(safe) ? '"' + safe.replaceAll('"', '""') + '"' : safe
}

// The owner's clothes as a table that any spreadsheet opens. Samples are left out.
export function wardrobeTable(data: Data) {
  const wears = wearStats(data.worn)
  const paid = new Map(
    data.shopping?.filter((e) => e.status === 'bought').map((e) => [e.piece.id, e.priceCents]),
  )
  const rows = data.items.filter(isPersonal).map((item) => {
    const worn = wears.get(item.id)
    const days = worn?.days ?? 0
    return [
      item.name,
      item.category,
      item.color,
      item.material,
      item.style,
      item.note ?? '',
      amount(paid.has(item.id) ? paid.get(item.id) : item.paidCents),
      days,
      worn?.latest ?? '',
      amount(costPerWear(data, item.id, days)),
      item.laundry ? 'Yes' : 'No',
      item.stored ? 'Yes' : 'No',
    ]
  })
  return [columns, ...rows].map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n'
}
