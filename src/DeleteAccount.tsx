import React, { useState } from 'react'
import { UserRoundX } from 'lucide-react-native'
import type { Account } from './account'
import { eraseAccount } from './service'
import { Action, Sheet, T, Tap, muted, row } from './ui'

type Props = {
  account: Extract<Account, { kind: 'member' }>
  personal: number
  safeExit: (leave: () => Promise<void>) => Promise<void>
}
type Step = 'confirm' | 'busy' | 'failed' | 'signIn'

const danger = '#9a303e'
const copy = { lineHeight: 23 }

export function DeleteAccount({ account, personal, safeExit }: Props) {
  const [step, setStep] = useState<Step>()
  const pieces = personal ? ` of ${personal} ${personal === 1 ? 'piece' : 'pieces'}` : ''

  // The wardrobe is gone from here on. Its unsaved edits no longer matter, and
  // the page must not return to it even if the sign-in needs another attempt.
  const leave = (exit: () => Promise<void>) => safeExit(exit).catch(() => setStep('signIn'))
  async function erase() {
    setStep('busy')
    try {
      await eraseAccount()
    } catch {
      return setStep('failed')
    }
    await leave(account.deleteSignIn ?? account.signOut)
  }
  function close() {
    if (step === 'confirm') setStep(undefined)
    // Some of it may be gone already. Start again from what the server still has.
    if (step === 'failed') location.reload()
    if (step === 'signIn') void leave(async () => location.reload())
  }

  return (
    <>
      <Tap
        label="Delete account"
        on={() => setStep('confirm')}
        style={[row, { minHeight: 44, gap: 8, alignSelf: 'flex-start', paddingHorizontal: 2 }]}
      >
        <UserRoundX size={17} color={danger} />
        <T f="m" size={14} color={danger}>
          Delete account
        </T>
      </Tap>
      {(step === 'confirm' || step === 'busy') && (
        <Sheet title="Delete your account?" close={close} width={430}>
          <T color={muted} style={copy}>
            This permanently deletes your wardrobe{pieces}, saved outfits, plans and shopping history,
            along with every photo and 3D model. You can’t undo this.
          </T>
          {!account.deleteSignIn && (
            <T color={muted} style={copy}>
              You’ll be signed out. Signing in again starts an empty wardrobe.
            </T>
          )}
          <Action label="Keep my account" disabled={step === 'busy'} on={close} />
          <Action
            label={step === 'busy' ? 'Deleting…' : 'Delete everything'}
            danger
            secondary
            disabled={step === 'busy'}
            on={() => void erase()}
          />
        </Sheet>
      )}
      {step === 'failed' && (
        <Sheet title="Deletion not confirmed" close={close} width={430}>
          <T color={muted} style={copy}>
            We couldn’t confirm that everything was deleted. Some of it may already be gone. Check your
            connection and try again.
          </T>
          <Action label="Try again" danger on={() => void erase()} />
          <Action label="Reload my wardrobe" secondary on={close} />
        </Sheet>
      )}
      {step === 'signIn' && (
        <Sheet title="Your wardrobe is deleted" close={close} width={430}>
          <T color={muted} style={copy}>
            Your photos, outfits and history are gone too. Your sign-in is still open. You can sign out,
            or delete the sign-in under Security in your account settings.
          </T>
          <Action label="Sign out" on={() => void leave(account.signOut)} />
          {account.deleteSignIn && (
            <Action
              label="Open account settings"
              secondary
              on={() => void leave(async () => account.closeSignIn())}
            />
          )}
        </Sheet>
      )}
    </>
  )
}
