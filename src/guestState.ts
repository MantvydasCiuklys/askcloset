import { restoreWardrobe } from './wardrobeState.ts'

// Preserve the guest storage format and its stricter limits on private media.
export function restoreGuestState(snapshot: string): string {
  return JSON.stringify(restoreWardrobe(JSON.parse(snapshot), true))
}
