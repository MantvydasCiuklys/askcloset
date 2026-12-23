import { offset } from './planDates.ts'
import { isPersonal, partOf, type Data, type Look } from './stylist.ts'

// A wear is easiest to log the day after, while it is still remembered. Ask about
// a plan, or in general if this person usually keeps a log. Otherwise stay quiet.
export function unloggedYesterday(data: Data, today: string): { date: string; look?: Look } | undefined {
  const date = offset(today, -1)
  const worn = data.worn ?? []
  if (worn.some((entry) => entry.date === date)) return
  const look = data.plan[date]
  const pieces = look ? partOf(data.items, look) : []
  if (look && pieces.length === look.ids.length && pieces.every(isPersonal)) return { date, look }
  const since = offset(today, -10)
  const days = new Set(worn.flatMap((e) => (e.date >= since && e.date < today ? [e.date] : [])))
  if (days.size >= 3) return { date }
}
