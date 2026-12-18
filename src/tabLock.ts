type Store = {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<void>
  removeItem(key: string): Promise<void>
}

// Keep disk writes independent of a slow device PUT. The caller also compares
// the saved snapshot inside each lock and after every network response.
export function createTabLock(
  storage: Store,
  scope: 'demo' | 'legacy',
  locks: LockManager | null | undefined,
  nonce: () => string,
) {
  return async function run<T>(lane: 'disk' | 'push', task: () => Promise<T>, busy: () => never) {
    const key = 'forma-tab-' + scope + '-' + lane
    if (locks) return locks.request(key, { mode: 'exclusive' }, task)

    // Insecure origins and older browsers lack Web Locks. Take a short,
    // verifiable claim and fail closed on contention. Expiry recovers from a
    // crashed tab. The device state PUT has a 14 second network deadline.
    const prior = await storage.getItem(key)
    if (prior && Number(prior.split(':', 1)[0]) > Date.now()) return busy()
    const claim = Date.now() + (lane === 'disk' ? 5000 : 30000) + ':' + nonce()
    await storage.setItem(key, claim)
    if ((await storage.getItem(key)) !== claim) return busy()
    try {
      return await task()
    } finally {
      if ((await storage.getItem(key)) === claim) await storage.removeItem(key)
    }
  }
}
