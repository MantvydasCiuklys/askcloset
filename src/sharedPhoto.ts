export type SharedPhoto = { file: File; url?: string }

// Only the installed web app can receive a photo from another app.
export function listenForShares() {}
export const shareFailed = () => false
export async function sharedPhoto(_keep: boolean): Promise<SharedPhoto | undefined> {
  return undefined
}
