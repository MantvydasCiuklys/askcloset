import React, { Component, type ReactNode } from 'react'
import { Platform, View } from 'react-native'
import { Brand } from './Brand'
import { Action, T, center, muted, paper } from './ui'

type Props = { children: ReactNode; restart: () => void }

// Without this, one faulty screen leaves an empty white page behind. Every
// change is saved as it is made, so starting again only loses an open form.
export class CrashScreen extends Component<Props, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  restart = () => {
    if (Platform.OS === 'web') {
      // Reopening the same page could run into the same problem.
      window.history.replaceState(null, '', '/')
      window.location.reload()
      return
    }
    this.props.restart()
    this.setState({ failed: false })
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <View style={[center, { flex: 1, gap: 24, padding: 22, backgroundColor: paper }]}>
        <Brand width={202} />
        <View role="alert" style={[center, { gap: 10, maxWidth: 370 }]}>
          <T f="h" heading size={24} style={{ textAlign: 'center' }}>
            Something went wrong
          </T>
          <T color={muted} style={{ textAlign: 'center', lineHeight: 22 }}>
            Your wardrobe is safe. Start again to carry on.
          </T>
        </View>
        <Action label="Start again" on={this.restart} />
      </View>
    )
  }
}
