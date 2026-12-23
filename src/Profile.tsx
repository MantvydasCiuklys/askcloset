import React, { useLayoutEffect, useRef, useState } from 'react'
import { Platform, View, useWindowDimensions } from 'react-native'
import { Check, Download, LogOut, Shirt, Trash2, UserRound } from 'lucide-react-native'
import { type Account } from './account'
import { downloadFile } from './scanService'
import { isPersonal, localDate, styles, type Data } from './stylist'
import { UnsavedWardrobe } from './SaveRecovery'
import { GuestImport } from './GuestImport'
import { ChoiceField } from './ChoiceField'
import { DeleteAccount } from './DeleteAccount'
import { InstallApp } from './InstallApp'
import { euroCents } from './journal'
import { cleanSizes, sizeKinds } from './sizes'
import { wardrobeTable } from './wardrobeExport'
import { Action, Field, Sheet, SheetFooter, T, Tap, accent, line, muted, row, spread } from './ui'
import { useUnsavedSheet } from './sheetDismiss'

const hints = { Tops: 'M', Bottoms: '28', Shoes: '38' }

type Props = {
  account: Account
  canLeave: () => boolean
  retry: () => Promise<boolean>
  safeExit: (leave: () => Promise<void>) => Promise<void>
  data: Data
  close: () => void
  save: (next: Data) => void
  clear: (stay: boolean) => void
  bring: (next: Data, summary: string, stay: boolean) => void
}

// Nested confirmation and import sheets leave the editor mounted. Only an
// action that really leaves this session needs the discard confirmation.
export function Profile({ data, account, close, save, clear, bring, canLeave, retry, safeExit }: Props) {
  const { width, height, fontScale } = useWindowDimensions()
  const tiny = width < 365
  const sideBySide = width >= 400 && fontScale <= 1.12
  const [name, set] = useState(data.name)
  const [preference, choose] = useState(data.preference)
  const [leaving, leave] = useState<'busy' | 'failed'>()
  const [protectedExit, checkExit] = useState<'signOut' | 'manage'>()
  const signOut = () => {
    if (account.kind !== 'member' || leaving === 'busy') return
    checkExit(undefined)
    leave('busy')
    void safeExit(account.signOut).catch(() => leave('failed'))
  }
  const signOutButton = useRef<View>(null)
  useLayoutEffect(() => {
    // The button is enabled again only after React renders the failure.
    if (leaving === 'failed' && Platform.OS === 'web' && document.body.style.visibility !== 'hidden')
      signOutButton.current?.focus()
  }, [leaving])
  const [confirm, show] = useState(false)
  const [note, setNote] = useState('')
  const [sizes, setSizes] = useState(data.sizes ?? {})
  const [budget, setBudget] = useState(
    data.budgetCents === undefined ? '' : (data.budgetCents / 100).toFixed(2),
  )
  const budgetCents = euroCents(budget)
  const unclear = !!budget.trim() && budgetCents === undefined
  const dirty =
    name !== data.name ||
    preference !== data.preference ||
    unclear ||
    (budgetCents || undefined) !== data.budgetCents ||
    sizeKinds.some((kind) => (sizes[kind] ?? '') !== (data.sizes?.[kind] ?? ''))
  const guard = useUnsavedSheet(dirty, 'your profile edits')
  const personal = data.items.filter(isPersonal).length
  const samples = data.items.length - personal
  const submit = () => {
    if (unclear) return
    save({
      ...data,
      name: name.trim(),
      preference,
      sizes: cleanSizes(sizes),
      budgetCents: budgetCents || undefined,
    })
  }
  return (
    <>
      {account.kind === 'member' && (
        <View style={{ gap: 10 }}>
          <T size={15} f="s" style={{ lineHeight: 21 }}>
            Signed in as {account.label}
          </T>
          <View style={[row, { gap: 10 }]}>
            <Action
              label="Account"
              icon={UserRound}
              style={{ flex: 1, height: 44, paddingHorizontal: 7 }}
              secondary
              on={() =>
                guard(() => {
                  if (!canLeave()) return checkExit('manage')
                  close()
                  account.manage()
                })
              }
            />
            <Action
              label="Sign out"
              ref={signOutButton}
              icon={LogOut}
              style={{ flex: 1, height: 44, paddingHorizontal: 7 }}
              secondary
              disabled={leaving === 'busy'}
              on={() =>
                guard(() => {
                  if (!canLeave()) return checkExit('signOut')
                  signOut()
                })
              }
            />
          </View>
          {protectedExit && (
            <UnsavedWardrobe
              close={() => checkExit(undefined)}
              retry={retry}
              signOut={protectedExit === 'signOut' ? signOut : undefined}
            />
          )}
          {leaving === 'failed' && (
            <View accessibilityLiveRegion="polite">
              <T color="#923050" size={14}>
                Could not sign out. Try again.
              </T>
            </View>
          )}
          <GuestImport
            data={data}
            onAdd={(next, summary) => {
              if (dirty) setNote(summary)
              bring(next, summary, dirty)
            }}
          />
        </View>
      )}
      {account.kind === 'demo' && (
        <View style={{ gap: 10 }}>
          <T color={muted} size={tiny ? 14 : 15} style={{ lineHeight: 21 }}>
            {Platform.OS === 'web'
              ? 'Guest items stay in this browser. Sign in to add photos, check forecasts and bring over the items you choose.'
              : 'Your guest wardrobe stays on this device. Open AskCloset in a browser to sign in and add photos.'}
          </T>
          <Action
            label={Platform.OS === 'web' ? 'Sign in' : 'Learn more'}
            icon={UserRound}
            secondary
            on={() =>
              guard(() => {
                close()
                account.signIn()
              })
            }
            style={{ height: 44 }}
          />
        </View>
      )}
      <View style={{ flexDirection: sideBySide ? 'row' : 'column', gap: 14 }}>
        <View style={sideBySide ? { flex: 1 } : undefined}>
          <Field
            label="First name"
            text="Optional"
            value={name}
            on={set}
            maxLength={20}
            submit={submit}
          />
        </View>
        <View style={sideBySide ? { flex: 1.04 } : row}>
          <ChoiceField
            form
            name="Preferred style"
            icon={Shirt}
            list={styles}
            value={preference}
            onChange={choose}
          />
        </View>
      </View>
      <View style={{ gap: 9 }}>
        <View style={{ gap: 3 }}>
          <T f="s" size={15}>
            Your sizes
          </T>
          <T size={14} color={muted} style={{ lineHeight: 20 }}>
            Shown when you check an item in a store.
          </T>
        </View>
        <View style={[row, { gap: 10 }]}>
          {sizeKinds.map((kind) => (
            <View key={kind} style={{ flex: 1, minWidth: 0 }}>
              <Field
                label={kind}
                value={sizes[kind] ?? ''}
                on={(size) => setSizes({ ...sizes, [kind]: size })}
                text={hints[kind]}
                maxLength={12}
                submit={submit}
              />
            </View>
          ))}
        </View>
      </View>
      <View style={{ gap: 6 }}>
        <Field
          label="Monthly clothes budget (€)"
          value={budget}
          on={setBudget}
          numeric
          text="Optional"
          maxLength={12}
          submit={submit}
        />
        <T size={14} color={unclear ? '#904530' : muted} style={{ lineHeight: 20 }}>
          {unclear
            ? 'Enter an amount like 150 or 150.50, or leave it blank.'
            : 'See what is left of it while you shop.'}
        </T>
      </View>
      <View
        style={{ borderTopColor: line, borderTopWidth: 1, paddingTop: height < 510 ? 10 : 15, gap: 8 }}
      >
        <View style={[spread, { gap: 6, flexWrap: 'wrap' }]}>
          <T f="s" size={15}>
            Your wardrobe
          </T>
          <T size={14} color={muted} style={{ lineHeight: 20 }}>
            {personal} personal {personal === 1 ? 'item' : 'items'}
            {samples > 0 && ' · ' + samples + (samples === 1 ? ' sample' : ' samples')}
          </T>
        </View>
        {Platform.OS === 'web' && personal > 0 && (
          <Tap
            label="Download as a spreadsheet"
            hint="Saves a CSV file with your clothes, prices and wear"
            on={() =>
              // The mark tells spreadsheets that names may hold accented letters.
              downloadFile(
                new Blob(['\ufeff' + wardrobeTable(data)], { type: 'text/csv;charset=utf-8' }),
                'AskCloset wardrobe ' + localDate(),
                'csv',
              )
            }
            style={[row, { minHeight: 44, gap: 8, alignSelf: 'flex-start', paddingHorizontal: 2 }]}
          >
            <Download size={17} color={accent} />
            <T f="m" size={14} color={accent}>
              Download as a spreadsheet
            </T>
          </Tap>
        )}
        <InstallApp member={account.kind === 'member'} />
        {!!samples && (
          <Tap
            label="Clear sample wardrobe"
            on={() => show(true)}
            style={[row, { minHeight: 44, gap: 8, alignSelf: 'flex-start', paddingHorizontal: 2 }]}
          >
            <Trash2 size={17} color="#9a303e" />
            <T f="m" size={14} color="#9a303e">
              Clear sample wardrobe
            </T>
          </Tap>
        )}
        {!!note && (
          <View accessibilityLiveRegion="polite">
            <T size={14} color={accent} f="m">
              {note}
            </T>
          </View>
        )}
        {account.kind === 'member' && (
          <DeleteAccount account={account} personal={personal} safeExit={safeExit} />
        )}
      </View>
      <SheetFooter>
        <Action label="Save preferences" icon={Check} on={submit} disabled={unclear} />
      </SheetFooter>
      {confirm && (
        <Sheet title="Clear sample wardrobe?" close={() => show(false)} width={425}>
          <T color={muted} style={{ lineHeight: 23 }}>
            Remove {samples} sample {samples === 1 ? 'garment' : 'garments'} and any outfits that use
            them? Your own items will stay in your wardrobe.
          </T>
          <Action
            label="Clear samples"
            danger
            icon={Trash2}
            on={() => {
              show(false)
              if (dirty) setNote('Sample wardrobe cleared')
              clear(dirty)
            }}
          />
          <Action label="Cancel" secondary on={() => show(false)} />
        </Sheet>
      )}
    </>
  )
}
