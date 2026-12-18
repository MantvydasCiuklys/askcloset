import { euro, euroCents } from './journal.ts'

export function wearEstimate(price: string, count: string) {
  const cents = euroCents(price)
  const days = count.trim()
  const wears = /^\d{1,5}$/.test(days) && Number(days) > 0 ? Number(days) : undefined
  const error =
    price.trim() && cents === undefined
      ? 'Enter a price like 49 or 49,95.'
      : days && !wears
        ? 'Enter a whole number of wears, from 1 to 99,999.'
        : undefined
  return {
    cents,
    wears,
    error,
    amount: cents !== undefined && wears ? perWear(cents, wears) : undefined,
  }
}

// A tiny positive amount isn't free. Price math uses whole cents, rounding
// the displayed result only after division.
export function perWear(cents: number, wears: number) {
  const share = Math.round(cents / wears)
  return cents > 0 && share === 0 ? '< €0.01' : euro(share)
}
