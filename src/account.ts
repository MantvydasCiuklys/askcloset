type Session = { id: string; getToken(): Promise<string | null> }
type Clerk = {
  user?: {
    id: string
    primaryEmailAddress?: { emailAddress: string }
    fullName?: string
    deleteSelfEnabled?: boolean
    delete?(): Promise<unknown>
  }
  session?: Session
  load(options: { ui: { ClerkUI: unknown } }): Promise<void>
  addListener(listener: () => void): () => void
  openSignIn(): void
  openUserProfile(options?: { appearance: { elements: Record<string, { display: 'none' }> } }): void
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
      // Only present when this Clerk instance lets people remove their own sign-in.
      deleteSignIn?: () => Promise<void>
      manage: () => void
      // Reloads into Clerk's own screen, which can verify who someone is first.
      closeSignIn: () => void
    }

// Remembers across one reload that this person still wants to delete their
// sign-in. Browsers can block storage, in which case there is no reload.
const closingKey = 'askcloset-close-sign-in'
function markClosing(id: string) {
  try {
    sessionStorage.setItem(closingKey, id)
    return true
  } catch {
    return false
  }
}
function takeClosing(id: string) {
  try {
    const found = sessionStorage.getItem(closingKey) === id
    sessionStorage.removeItem(closingKey)
    return found
  } catch {
    return false
  }
}

type Wait = <T>(work: Promise<T>) => Promise<T>

async function script(wait: Wait, src: string, key?: string) {
  const tag = document.createElement('script')
  tag.crossOrigin = 'anonymous'
  tag.src = src
  if (key) tag.dataset.clerkPublishableKey = key
  try {
    await wait(
      new Promise<void>((resolve, reject) => {
        tag.onload = () => resolve()
        tag.onerror = () => reject(new Error('Could not load Clerk.'))
        document.head.appendChild(tag)
      }),
    )
  } catch (error) {
    tag.remove()
    throw error
  } finally {
    tag.onload = tag.onerror = null
  }
}

// This screen lives outside the app and its private sheets. A modal dialog
// also makes those sheets inert while Clerk settles the sign-out request.
function showSignOut(reload: () => void, heading: string) {
  const dialog = document.createElement('dialog')
  dialog.setAttribute('aria-labelledby', 'signout-title')
  dialog.setAttribute('aria-describedby', 'signout-note')
  dialog.style.cssText = `
    visibility:visible; position:fixed; inset:0; z-index:2147483647;
    box-sizing:border-box; width:100%; height:100%; max-width:none; max-height:none;
    margin:0; padding:24px; border:0; background:white; color:#281f31;
    display:flex; text-align:center; overflow:auto;
  `
  const content = document.createElement('div')
  content.style.cssText = 'margin:auto; max-width:330px'
  const mark = document.createElement('img')
  mark.src = '/favicon.svg'
  mark.alt = 'AskCloset'
  mark.width = mark.height = 52
  const title = document.createElement('h1')
  title.id = 'signout-title'
  title.textContent = heading
  title.style.cssText = 'font:28px/1.2 Editorial,Georgia,serif; margin:16px 0 8px'
  const note = document.createElement('p')
  note.id = 'signout-note'
  note.setAttribute('role', 'status')
  note.style.cssText = 'font:15px/1.5 Regular,system-ui,sans-serif; margin:0; color:#6c6770'
  note.textContent = 'Please keep this tab open.'
  const progress = document.createElement('progress')
  progress.setAttribute('aria-label', heading.replace('…', ''))
  progress.style.cssText =
    'display:block; width:124px; height:8px; margin:18px auto 0; accent-color:#7244b3'
  content.append(mark, title, note, progress)
  dialog.append(content)
  document.body.append(dialog)
  dialog.oncancel = (e) => e.preventDefault()
  // After Tab moves focus to the browser, Escape can target the document
  // instead of the dialog and dismiss the obscured React Native Web sheet.
  function keepOpen(e: KeyboardEvent) {
    if (e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
  }
  window.addEventListener('keydown', keepOpen, true)
  window.addEventListener('keyup', keepOpen, true)
  try {
    dialog.showModal()
  } catch {
    // Keep the provider request working in older embedded browsers.
    dialog.setAttribute('role', 'dialog')
    dialog.setAttribute('aria-modal', 'true')
    dialog.open = true
    title.tabIndex = -1
    title.focus()
  }
  const timer = window.setTimeout(() => {
    note.textContent = 'This is taking longer than usual. Check your connection and keep this tab open.'
  }, 8000)
  return {
    close() {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', keepOpen, true)
      window.removeEventListener('keyup', keepOpen, true)
      dialog.remove()
    },
    uncertain() {
      window.clearTimeout(timer)
      title.textContent = 'Couldn’t confirm sign-out'
      note.textContent = 'Your closet is hidden for privacy. Reload to check your sign-in status.'
      const button = document.createElement('button')
      button.textContent = 'Reload safely'
      button.style.cssText = `
        margin-top:18px; padding:0 20px; min-height:48px; border:0; border-radius:14px;
        background:#281f31; color:white; font:15px Semi,system-ui,sans-serif; cursor:pointer
      `
      button.onclick = reload
      progress.replaceWith(button)
      button.focus()
    },
  }
}

// A detached script can still execute, and Clerk.load() has no cancellation API.
// Only an explicit retry after one of these stalls needs a fresh document.
let restartOnRetry = false

export async function initializeAccount(root: string, nativeNotice?: () => void): Promise<Account> {
  if (!nativeNotice && new URL(root || '/', location.href).origin !== location.origin)
    throw new Error('Use a same-origin API.')
  if (!nativeNotice && restartOnRetry) {
    location.reload()
    throw new Error('Restarting sign-in.')
  }

  // One budget for the entire handshake. Race each step, including JSON reads
  // and non-cancellable SDK calls, so late results cannot start the next step.
  const controller = new AbortController()
  let timer!: ReturnType<typeof setTimeout>
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort()
      reject(new Error('Account check timed out.'))
    }, 20_000)
  })
  const wait: Wait = (work) => Promise.race([expired, work])
  try {
    return await checkAccount(root, wait, controller.signal, nativeNotice)
  } catch (error) {
    controller.abort()
    throw error
  } finally {
    clearTimeout(timer)
  }
}

// The same Expo bundle works for both modes. Only load Clerk after the server
// confirms the instance, and never send a legacy device key to a different host.
async function checkAccount(
  root: string,
  wait: Wait,
  signal: AbortSignal,
  nativeNotice?: () => void,
): Promise<Account> {
  const options = { cache: 'no-store', redirect: 'error', signal } as const
  const response = await wait(fetch(root + '/api/auth/config', options))
  if (!response.ok) throw new Error('Account settings unavailable.')
  const config = await wait(response.json())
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
  let clerk: Clerk
  try {
    if (!client.__internal_ClerkUICtor)
      await script(wait, config.issuer + '/npm/@clerk/ui@1/dist/ui.browser.js')
    if (!client.Clerk)
      await script(
        wait,
        config.issuer + '/npm/@clerk/clerk-js@6/dist/clerk.browser.js',
        config.publishableKey,
      )
    if (!client.Clerk || !client.__internal_ClerkUICtor) throw new Error('Could not start Clerk.')
    clerk = client.Clerk
    await wait(clerk.load({ ui: { ClerkUI: client.__internal_ClerkUICtor } }))
  } catch (error) {
    if (signal.aborted) restartOnRetry = true
    throw error
  }

  const user = clerk.user
  const session = clerk.session
  if (!!user !== !!session) throw new Error('Incomplete sign-in.')
  // A new document isolates in-memory photos, editors, pending requests and sync
  // queues. Old callbacks can only use the credentials captured for this session.
  const userId = user?.id
  const sessionId = session?.id
  let ended = false
  let signingOut = false
  let signOutScreen: ReturnType<typeof showSignOut> | undefined
  const current = () =>
    !ended && !signingOut && clerk.user?.id === userId && clerk.session?.id === sessionId
  function leave() {
    if (ended) return
    ended = true
    // React Native Web renders sheets outside the app root.
    document.body.style.visibility = 'hidden'
    signOutScreen?.close()
    location.reload()
  }
  const unsubscribe = clerk.addListener(() => {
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
  function onPageShow(event: PageTransitionEvent) {
    if (event.persisted) leave()
  }
  window.addEventListener('pageshow', onPageShow)
  if (!session || !user) return { kind: 'demo', signIn: () => clerk.openSignIn() }

  async function authorization() {
    if (!current()) throw new Error('Account changed.')
    const token = await session?.getToken()
    if (!token || !current()) throw new Error('Sign in again.')
    return { Authorization: 'Bearer ' + token }
  }
  // Hide the private app until the provider confirms that this session is over.
  async function end(request: () => Promise<void>, heading: string) {
    if (!current()) throw new Error('Account changed.')
    signingOut = true
    const previous = document.body.style.visibility
    document.body.style.visibility = 'hidden'
    signOutScreen = showSignOut(leave, heading)
    try {
      await request()
    } catch (error) {
      signingOut = false
      if (current()) {
        signOutScreen.close()
        signOutScreen = undefined
        document.body.style.visibility = previous
      } else if (!ended) signOutScreen.uncertain()
      throw error
    }
    leave()
  }
  let scope: string
  try {
    const headers = await wait(authorization())
    const identity = await wait(fetch(root + '/api/auth/session', { ...options, headers }))
    if (!identity.ok) throw new Error('Could not verify session.')
    scope = (await wait(identity.json())).scope
    if (typeof scope !== 'string' || !/^clerk:[A-F0-9]{64}$/.test(scope) || !current())
      throw new Error('Invalid account scope.')
  } catch (error) {
    // Keep account-switch protection during verification, but never let a
    // failed attempt reload the page after the user has successfully retried.
    ended = true
    window.removeEventListener('pageshow', onPageShow)
    unsubscribe?.()
    throw error
  }
  // Opened on a fresh page, where no sheet of the deleted wardrobe is in the way.
  if (takeClosing(user.id)) clerk.openUserProfile()
  return {
    kind: 'member',
    scope,
    label: user.primaryEmailAddress?.emailAddress || user.fullName || user.id,
    headers: async () => ({ ...(await authorization()), 'X-Account-Scope': scope }),
    signOut: () => end(() => clerk.signOut({ redirectUrl: location.origin }), 'Signing out…'),
    deleteSignIn:
      user.deleteSelfEnabled && user.delete
        ? () => end(async () => void (await user.delete?.()), 'Deleting your sign-in…')
        : undefined,
    // Clerk's own delete button would leave the wardrobe and photos behind.
    // Profile offers a deletion that removes both.
    manage: () =>
      clerk.openUserProfile({
        appearance: { elements: { profileSection__danger: { display: 'none' } } },
      }),
    closeSignIn: () => {
      if (markClosing(user.id)) leave()
      else clerk.openUserProfile()
    },
  }
}
