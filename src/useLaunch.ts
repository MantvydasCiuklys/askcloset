import { useEffect } from 'react'
import { Linking, Platform } from 'react-native'
import { sharedProductLink, sharedWords } from './journal'
import type { PageActions } from './pageActions'
import { startPage } from './startPage'
import type { Data } from './stylist'
import type { PageState } from './usePageState'

// Open the page named by a public link, or a product shared from another app.
export function useLaunch(
  initial: Data,
  { setSession, pickBasics }: Pick<PageState, 'setSession' | 'pickBasics'>,
  go: PageActions['go'],
) {
  useEffect(() => {
    function receive(query: string) {
      const shared = sharedProductLink(query)
      if (!shared) return
      setSession((prev) => ({ ...prev, shared, sharedWords: sharedWords(query) }))
      go('Shopping')
    }
    if (Platform.OS === 'web') {
      const launch = startPage(window.location.search, initial)
      if (launch) {
        if ('basics' in launch) pickBasics()
        else setSession(launch.session)
        window.history.replaceState(window.history.state, '', window.location.pathname)
      }
      return
    }
    const handle = ({ url }: { url: string }) => {
      if (url.startsWith('askcloset://check?')) receive(url.slice(url.indexOf('?')))
    }
    Linking.getInitialURL()
      .then((url) => {
        if (url) handle({ url })
      })
      .catch(() => {})
    const sub = Linking.addEventListener('url', handle)
    return () => sub.remove()
  }, [])
}
