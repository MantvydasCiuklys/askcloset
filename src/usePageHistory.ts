import { useEffect } from 'react'
import { BackHandler, Platform } from 'react-native'
import { shoppingHome } from './checks'
import type { Tab } from './Navigation'
import type { PageActions } from './pageActions'
import type { PageState } from './usePageState'

export const firstPage = (): Tab => 'Shopping'

// Android Back closes an open sheet by itself. Outside a sheet, step back to
// the shopping start page before leaving the app.
export function usePageHistory({ tab, session, setSession }: PageState, go: PageActions['go']) {
  const inCheck = tab === 'Shopping' && !!(session.check || session.example)
  useEffect(() => {
    if (Platform.OS !== 'android' || (tab === 'Shopping' && !inCheck)) return
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (inCheck) setSession(shoppingHome)
      go('Shopping')
      return true
    })
    return () => listener.remove()
  })
}
