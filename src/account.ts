type Session = { id: string; getToken(): Promise<string | null> }
type Clerk = {
  user?: { id: string; primaryEmailAddress?: { emailAddress: string }; fullName?: string }
  session?: Session
  load(options: { ui: { ClerkUI: unknown } }): Promise<void>
  addListener(listener: () => void): () => void
  openSignIn(): void
  openUserProfile(): void
  signOut(options: { redirectUrl: string }): Promise<void>
}

export type Account =
  | { kind: 'legacy' }
  | { kind: 'demo'; signIn: () => void }
  | {
      kind: 'member'
      scope: string
      label: string
      headers: () => Promise<Record<string, string>>
      signOut: () => Promise<void>
      manage: () => void
    }

function script(src: string, key?: string) {
  return new Promise<void>((resolve, reject) => {
    const tag = document.createElement('script')
    tag.crossOrigin = 'anonymous'
    tag.src = src
    if (key) tag.dataset.clerkPublishableKey = key
    tag.onload = () => resolve()
    tag.onerror = () => reject(new Error('Could not load Clerk.'))
    document.head.appendChild(tag)
  })
}

// The same Expo bundle works for both modes. Only load Clerk after the server
// confirms the instance, and never send a legacy device key to a different host.
export async function initializeAccount(root: string, nativeNotice?: () => void): Promise<Account> {
  if (!nativeNotice && new URL(root || '/', location.href).origin !== location.origin)
    throw new Error('Use a same-origin API.')
  const response = await fetch(root + '/api/auth/config', { cache: 'no-store', redirect: 'error' })
  if (!response.ok) throw new Error('Account settings unavailable.')
  const config = await response.json()
  if (config.enabled === false) return { kind: 'legacy' }
  if (config.enabled !== true) throw new Error('Invalid account settings.')
  if (nativeNotice) return { kind: 'demo', signIn: nativeNotice }
  const development =
    config.publishableKey?.startsWith('pk_test_') &&
    /^https:\/\/[a-z0-9-]+\.clerk\.accounts\.dev$/.test(config.issuer)
  const production =
    config.publishableKey?.startsWith('pk_live_') &&
    location.protocol === 'https:' &&
    config.issuer === 'https://clerk.' + location.hostname
  if (
    !Array.isArray(config.origins) ||
    config.origins.length !== 1 ||
    config.origins[0] !== location.origin ||
    (!development && !production)
  )
    throw new Error('Account settings do not match this site.')

  const client = window as Window & { Clerk?: Clerk; __internal_ClerkUICtor?: unknown }
  if (!client.__internal_ClerkUICtor) await script(config.issuer + '/npm/@clerk/ui@1/dist/ui.browser.js')
  if (!client.Clerk)
    await script(config.issuer + '/npm/@clerk/clerk-js@6/dist/clerk.browser.js', config.publishableKey)
  const clerk = client.Clerk
  if (!clerk || !client.__internal_ClerkUICtor) throw new Error('Could not start Clerk.')
  await clerk.load({ ui: { ClerkUI: client.__internal_ClerkUICtor } })

  const user = clerk.user
  const session = clerk.session
  if (!!user !== !!session) throw new Error('Incomplete sign-in.')
  // A new document isolates in-memory photos, editors, pending requests and sync
  // queues. Old callbacks can only use the credentials captured for this session.
  const userId = user?.id
  const sessionId = session?.id
  let ended = false
  let signingOut = false
  const current = () =>
    !ended && !signingOut && clerk.user?.id === userId && clerk.session?.id === sessionId
  function leave() {
    if (ended) return
    ended = true
    // React Native Web renders sheets outside the app root.
    document.body.style.visibility = 'hidden'
    location.reload()
  }
  clerk.addListener(() => {
    // Clerk may clear the active session before the sign-out request has settled.
    // Reloading here cancels that request. A different user or session still exits.
    if (
      signingOut &&
      (!clerk.user || clerk.user.id === userId) &&
      (!clerk.session || clerk.session.id === sessionId)
    )
      return
    if (!current()) leave()
  })
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) leave()
  })
  if (!session || !user) return { kind: 'demo', signIn: () => clerk.openSignIn() }

  async function authorization() {
    if (!current()) throw new Error('Account changed.')
    const token = await session?.getToken()
    if (!token || !current()) throw new Error('Sign in again.')
    return { Authorization: 'Bearer ' + token }
  }
  const identity = await fetch(root + '/api/auth/session', {
    headers: await authorization(),
    cache: 'no-store',
    redirect: 'error',
  })
  if (!identity.ok) throw new Error('Could not verify session.')
  const { scope } = await identity.json()
  if (typeof scope !== 'string' || !/^clerk:[A-F0-9]{64}$/.test(scope) || !current())
    throw new Error('Invalid account scope.')
  return {
    kind: 'member',
    scope,
    label: user.primaryEmailAddress?.emailAddress || user.fullName || user.id,
    headers: async () => ({ ...(await authorization()), 'X-Account-Scope': scope }),
    signOut: async () => {
      if (!current()) throw new Error('Account changed.')
      signingOut = true
      const previous = document.body.style.visibility
      document.body.style.visibility = 'hidden'
      try {
        await clerk.signOut({ redirectUrl: location.origin })
      } catch (error) {
        signingOut = false
        if (current()) document.body.style.visibility = previous
        else if (!ended) {
          window.alert('Could not confirm sign-out. Check your account after reloading.')
          leave()
        }
        throw error
      }
      leave()
    },
    manage: () => clerk.openUserProfile(),
  }
}
