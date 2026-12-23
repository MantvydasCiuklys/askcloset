import { isPersonal, type Data } from './stylist.ts'
import { checkPurchase, examples } from './purchase.ts'
import { sharedProductLink, sharedWords } from './journal.ts'
import type { Session } from './checks.ts'

type Launch = { session: Session } | { basics: true }

// Only explicit, public entry points. Visiting a URL never requests camera
// access, creates data, re-enables cleared samples or initiates an upload.
export function startPage(query: string, data: Data): Launch | undefined {
  const options = new URLSearchParams(query)
  // The photo itself waits on the device. See public/sw.js.
  if (options.has('share')) return { session: { index: 0 } }
  if (options.has('url') || options.has('text')) {
    const shared = sharedProductLink(query)
    const words = shared && sharedWords(query)
    return { session: { index: 0, shared, ...(words && { sharedWords: words }) } }
  }
  if (options.get('start') === 'basics') return { basics: true }
  const index = examples.findIndex((piece) => piece.id === options.get('example'))
  if (index < 0) return
  const session: Session = { index, example: true }
  const occasion = options.get('occasion')
  if (occasion) {
    const personal = data.items.filter(isPersonal)
    const { ideas } = checkPurchase(examples[index], data, personal.length ? personal : data.items)
    const page = ideas.findIndex((look) => look.occasion === occasion)
    if (page >= 0) session.page = page
  }
  return { session }
}
