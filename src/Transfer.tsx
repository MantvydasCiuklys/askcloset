import React, { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { Brand } from './Brand'
import type { Account } from './account'
import { transferDevice } from './service'
import { Action, T, center, muted, paper } from './ui'

export function Transfer({
  account,
  device,
  proceed,
}: {
  account: Extract<Account, { kind: 'member' }>
  device: string
  proceed: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  async function move() {
    setBusy(true)
    try {
      await transferDevice(device)
      proceed()
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Could not move your wardrobe. Try again.')
      setBusy(false)
    }
  }
  return (
    <ScrollView contentContainerStyle={[center, { flexGrow: 1, backgroundColor: paper, padding: 24 }]}>
      <View style={{ maxWidth: 440, width: '100%', gap: 18 }}>
        <Brand width={174} />
        <T f="h" size={29}>
          Move your previous wardrobe?
        </T>
        <T style={{ lineHeight: 23 }}>
          You’re signed in as <T f="s">{account.label}</T>. This browser has a wardrobe key from before
          sign-in.
        </T>
        <T color={muted} style={{ lineHeight: 22 }}>
          Only move it if it belongs to you. This transfers the wardrobe, saved photos and pending edits
          to this account only. The old device key will stop working. An existing account wardrobe cannot
          be replaced.
        </T>
        {problem ? <T color="#923050">{problem}</T> : null}
        <Action
          label={busy ? 'Moving wardrobe…' : 'Move my wardrobe and photos'}
          disabled={busy}
          on={move}
        />
        <Action label="Skip for now" secondary disabled={busy} on={proceed} />
        <Action
          label="Sign out"
          secondary
          disabled={busy}
          on={() => void account.signOut().catch(() => setProblem('Could not sign out. Try again.'))}
        />
      </View>
    </ScrollView>
  )
}
