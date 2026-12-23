import { Dialog } from './Dialog'
import React, { useState } from 'react'
import { View, Platform, ActivityIndicator, useWindowDimensions } from 'react-native'
import type { Category, Piece, Data, Look } from './stylist'
import { examples } from './purchase'
import type { RecoveredSelection } from './pickerRecovery'
import { useFindPhoto } from './useFindPhoto'
import { PhotoProgress } from './PhotoProgress'
import type { BasicChoice } from './basics'
import { budgetLeft, budgetNote, type ShoppingEntry } from './journal'
import { T, accent, lilac, center, row, dialogOrientation } from './ui'

import {
  checkPrice,
  shoppingHome,
  orderedChecks,
  switchCheck,
  forgetChecks,
  restoreCheck,
  type Session,
} from './checks'
import { CheckedPhoto } from './ShopPhoto'
import { PhotoDrop } from './PhotoDrop'
import { RecentChecks } from './ShoppingHeader'
import { ShoppingStart } from './ShoppingStart'
import { useRotationUndo } from './CheckRotation'
import { ExamplePicker } from './ExamplePicker'
import { newCheckTools, saveFindButton, wardrobeScope } from './shoppingControls'
import { shoppingLayout } from './shoppingLayout'
import { ShoppingPanels } from './ShoppingPanels'
import { ShoppingResult } from './ShoppingResult'
import { ShoppingToolbar } from './ShoppingToolbar'
import { sizeFor } from './sizes'
import { useFindSaving } from './useFindSaving'
import { useShoppingPanel } from './useShoppingPanel'
import { useSharedPhoto } from './useSharedPhoto'
import { useWardrobeCheck } from './useWardrobeCheck'
type Props = {
  recovered?: RecoveredSelection
  data: Data
  session: Session
  guest: boolean
  wardrobe: () => void
  openWish: (entry: ShoppingEntry) => void
  inspect: (piece: Piece) => void
  obscured: boolean
  backToTop: () => void
  setSession: React.Dispatch<React.SetStateAction<Session>>
  onBuy: (p: Piece, purchase: ShoppingEntry) => void
  record: (entry: ShoppingEntry) => void
  saveLook: (look: Look) => void
  planLook: (look: Look) => void
  openJournal: () => void
  add: () => void
  basics: (category?: Category, choices?: BasicChoice[]) => void
  addBasics: (items: Piece[]) => void
  notify: (text: string, undo?: () => void) => void
}
export function Shopping({
  recovered,
  data,
  session,
  guest,
  wardrobe: openCloset,
  openWish,
  inspect,
  obscured,
  backToTop,
  setSession,
  onBuy,
  add,
  basics: pickBasics,
  addBasics,
  record,
  openJournal,
  saveLook,
  planLook,
  notify,
}: Props) {
  const size = useWindowDimensions()
  const { check, index } = session
  const recent = orderedChecks(session)
  const find = useWardrobeCheck(data, session)
  const { start, candidate, own, decision } = find
  const layout = shoppingLayout(size, check, find)
  const { small } = layout
  const panels = useShoppingPanel({ session, setSession, canSwap: find.result.canSwap })
  const { panel, setPanel, close, openLink } = panels
  const [rotation, setRotation] = useRotationUndo(check)
  const [error, warn] = useState('')
  function change(next: Session) {
    close()
    setSession(next)
    warn('')
  }
  function openAtTop(next: Session) {
    change(next)
    backToTop()
    // A closing sheet returns focus to its button, which can scroll back down to it.
    setTimeout(backToTop, 60)
  }
  function example(n: number) {
    backToTop()
    change({
      example: true,
      index: (n + examples.length) % examples.length,
      samples: session.samples,
      others: recent,
    })
  }
  const {
    pick,
    again,
    preview,
    busy: checking,
    turn,
    rotating,
    cancel: cancelPhoto,
  } = useFindPhoto({
    recovered,
    onStart: () => {
      close()
      warn('')
      backToTop()
    },
    onResult: panels.showPhoto,
    onError: photoError,
  })
  useSharedPhoto({ guest, check: pick, warn })
  function photoError(message: string) {
    close()
    warn(message)
    backToTop()
  }
  const discard = () => openAtTop(forgetChecks(session, [candidate.id]))
  const saving = useFindSaving({
    data,
    session,
    find,
    panels,
    checking,
    change,
    discard,
    warn,
    backToTop,
    record,
    onBuy,
  })
  const { bookmarking, loading } = saving
  const compareWith = (samples: boolean) => change({ ...session, samples, page: undefined })
  const addClothes = () => {
    if (guest) pickBasics()
    else add()
  }
  const describe = () => setPanel('describe')
  const help = () => setPanel('help')
  const suggestedPick = decision.pick && {
    label: decision.pick.label,
    on: () => {
      close()
      pickBasics(decision.pick?.category)
    },
  }
  const quickSave = check && saveFindButton({ layout, find, save: saving.bookmark })
  const source = wardrobeScope({ layout, find, choose: () => setPanel('scope'), add: addClothes })
  const header = newCheckTools({ layout, guest, checked: !!check, loading, pick, describe, openLink })
  const selector = check ? (
    <CheckedPhoto
      shot={check}
      size={sizeFor(data, check.piece.category)}
      saved={find.savedFind}
      inspect={() => setPanel('store')}
      spin={
        Platform.OS === 'web' && (check.pendingModel || check.piece.modelId)
          ? () => setPanel('direct3d')
          : undefined
      }
      edit={panels.edit}
      discard={() => {
        discard()
        notify('Check discarded', () => {
          close()
          setSession((now) => restoreCheck(now, session, candidate.id))
          backToTop()
          notify('Check restored')
        })
      }}
    />
  ) : (
    <ExamplePicker layout={layout} index={index} choose={example} />
  )
  return (
    <View>
      <PhotoDrop
        enabled={!obscured && !loading && !panel && session.shared === undefined}
        onFile={pick}
        onError={photoError}
      />
      {!loading && !start && (
        <ShoppingToolbar
          layout={layout}
          guest={guest}
          checked={!!check}
          selector={selector}
          source={source}
          header={header}
          quickSave={quickSave}
          back={() => openAtTop(shoppingHome(session))}
          pick={pick}
          describe={describe}
          openLink={openLink}
          help={help}
        />
      )}
      {!!error && (
        <T color="#904530" style={{ marginBottom: 14 }}>
          {error}
        </T>
      )}
      {bookmarking ? (
        <Dialog
          {...dialogOrientation}
          transparent
          accessibilityLabel="Saving to wishlist"
          onRequestClose={() => {}}
        >
          <View style={[center, { flex: 1, backgroundColor: 'rgba(30,26,38,.36)' }]}>
            <View
              style={[row, { padding: 20, borderRadius: 18, gap: 12, backgroundColor: 'white' }]}
              accessibilityLiveRegion="polite"
            >
              <ActivityIndicator color={accent} />
              <T f="m">Saving to wishlist…</T>
            </View>
          </View>
        </Dialog>
      ) : checking ? (
        <View style={{ backgroundColor: lilac, paddingHorizontal: small ? 16 : 32, borderRadius: 24 }}>
          <PhotoProgress
            status={
              rotating
                ? 'Turning and rechecking the cutout…'
                : own.length
                  ? 'Checking your wardrobe…'
                  : 'Identifying this piece…'
            }
            preview={preview}
            cancel={cancelPhoto}
          />
        </View>
      ) : start ? (
        <ShoppingStart
          own={own}
          guest={guest}
          photo={pick}
          video={Platform.OS === 'web' ? () => setPanel('scanFind') : undefined}
          example={example}
          link={openLink}
          describe={describe}
          help={help}
          add={add}
          basics={() => pickBasics()}
          wardrobe={openCloset}
          wishlist={data.shopping?.filter((e) => e.status === 'wish') ?? []}
          budget={budgetLeft(data, new Date())}
          journal={openJournal}
          openWish={openWish}
          recent={
            !!recent.length && (
              <RecentChecks
                checks={recent}
                active=""
                select={(id) => openAtTop(switchCheck(session, id))}
                compare={() => setPanel('recentCompare')}
                clear={() => setPanel('clear')}
              />
            )
          }
        />
      ) : (
        <ShoppingResult
          openAtTop={openAtTop}
          layout={layout}
          find={find}
          panels={panels}
          saving={saving}
          session={session}
          setSession={setSession}
          guest={guest}
          preference={data.preference}
          budget={
            check && budgetNote(data, check.piece.id, checkPrice(session, find.existing), new Date())
          }
          selector={selector}
          source={source}
          header={header}
          quickSave={quickSave}
          recent={recent}
          rotation={rotation}
          setRotation={setRotation}
          turn={turn}
          change={change}
          compareWith={compareWith}
          suggestedPick={suggestedPick}
          addClothes={addClothes}
          pickBasics={pickBasics}
          addBasics={addBasics}
          openJournal={openJournal}
        />
      )}
      <ShoppingPanels
        data={data}
        session={session}
        setSession={setSession}
        guest={guest}
        obscured={obscured}
        find={find}
        panels={panels}
        saving={saving}
        recent={recent}
        suggestedPick={suggestedPick}
        pick={pick}
        again={again}
        change={change}
        openAtTop={openAtTop}
        compareWith={compareWith}
        example={example}
        addClothes={addClothes}
        pickBasics={pickBasics}
        inspect={inspect}
        openWish={openWish}
        openJournal={openJournal}
        saveLook={saveLook}
        planLook={planLook}
      />
    </View>
  )
}
