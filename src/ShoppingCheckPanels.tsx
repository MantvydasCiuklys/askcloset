import React from 'react'
import * as Crypto from 'expo-crypto'
import type { Capture } from './capture'
import { checkPrice, openCheck, switchCheck, type Check, type Session } from './checks'
import { DescribeFind } from './DescribeFind.tsx'
import { Editor } from './Forms'
import type { ShoppingEntry } from './journal'
import { LinkFind } from './LinkFind'
import { ChooseGarment } from './ShopPhoto'
import type { Data, Piece } from './stylist'
import type { ShoppingPanel } from './useShoppingPanel'
import { Sheet } from './ui'

// Panels that start a new check or replace the current one.

type DescribeProps = {
  panels: ShoppingPanel
  session: Session
  existing?: ShoppingEntry
  openAtTop: (next: Session) => void
  guest: boolean
  usePhoto: () => void
}
export function DescribePanel(props: DescribeProps) {
  const { panels, session, existing, openAtTop, guest, usePhoto } = props
  const { check } = session
  const { panel, setPanel, draftUrl, draftWords, close } = panels
  return (
    <DescribeFind
      close={draftUrl && panel === 'describe' ? () => setPanel('link') : close}
      productUrl={panel === 'describe' ? draftUrl : undefined}
      productWords={draftWords}
      guest={guest}
      onPhoto={usePhoto}
      initial={panel === 'describeEdit' ? check?.piece : undefined}
      initialPrice={panel === 'describeEdit' ? checkPrice(session, existing) : undefined}
      onCheck={(piece, priceCents) => {
        const same = check?.piece.id === piece.id
        const draftCheck = {
          check: { piece, original: '' },
          priceCents: priceCents ?? (same ? null : undefined),
          estimatedWears: same ? session.estimatedWears : undefined,
          url: same ? session.url : draftUrl,
          samples: same ? session.samples : undefined,
        }
        openAtTop(openCheck(session, draftCheck))
      }}
    />
  )
}

type LinkProps = {
  data: Data
  panels: ShoppingPanel
  session: Session
  guest: boolean
  recent: Check[]
  openAtTop: (next: Session) => void
  pick: (camera: boolean, url?: string) => void
  inspect: (piece: Piece) => void
  openWish: (entry: ShoppingEntry) => void
  openJournal: () => void
}
export function LinkPanel({
  data,
  panels,
  session,
  guest,
  recent,
  openAtTop,
  pick,
  inspect,
  openWish,
  openJournal,
}: LinkProps) {
  const { setPanel, draftUrl, setDraftUrl, draftWords, setDraftWords, close } = panels
  return (
    <LinkFind
      guest={guest}
      close={close}
      initial={session.shared ?? draftUrl}
      words={session.sharedWords ?? draftWords}
      recent={recent}
      entries={data.shopping ?? []}
      onResume={(id) => openAtTop(switchCheck(session, id))}
      onSaved={(entry) => {
        close()
        if (entry.status === 'bought') {
          const owned = data.items.find((p) => p.id === entry.piece.id)
          if (owned) inspect(owned)
          else openJournal()
        } else openWish(entry)
      }}
      onPhoto={(url) => pick(false, url)}
      onCheck={(piece, url) => openAtTop(openCheck(session, { check: { piece, original: '' }, url }))}
      onDescribe={(url, words) => {
        close()
        setDraftUrl(url)
        setDraftWords(words)
        setPanel('describe')
      }}
    />
  )
}

type GarmentProps = {
  data: Data
  panels: ShoppingPanel
  session: Session
  recent: Check[]
  draft: Capture
  outfit: Capture[]
  change: (next: Session) => void
}
export function GarmentPanel({ data, panels, session, recent, draft, outfit, change }: GarmentProps) {
  const { setPanel, setDraft, draftUrl, close } = panels
  return (
    <ChooseGarment
      source={draft}
      choices={outfit.filter((shot) => !data.items.some((p) => p.id === shot.piece.id))}
      select={(shot) => {
        const id = shot.piece.id
        if (recent.some((row) => row.check.piece.id === id)) change(switchCheck(session, id))
        else {
          const stored = data.shopping?.find((entry) => entry.piece.id === id)
          const check = stored
            ? { piece: stored.piece, original: stored.piece.photo ?? '' }
            : { ...shot, outfit }
          change(openCheck(session, { check, url: stored?.url ?? draftUrl, focus: stored?.focus }))
        }
      }}
      crop={() => {
        setDraft({
          original: draft.original,
          size: draft.size,
          cutoutOnly: true,
          outfit,
          piece: {
            id: Crypto.randomUUID(),
            photo: draft.original,
            name: '',
            color: '',
            category: 'Tops',
            material: '',
            style: 'Casual',
          },
        })
        setPanel('crop')
      }}
      close={close}
    />
  )
}

type DetailsProps = {
  panels: ShoppingPanel
  session: Session
  draft: Capture
  change: (next: Session) => void
  retry: () => void
}
export function DetailsPanel({ panels, session, draft, change, retry }: DetailsProps) {
  const { panel, setDraft, draftUrl, close } = panels
  return (
    <Sheet title="Check item details" close={close}>
      <Editor
        startCrop={panel === 'crop'}
        check={draft}
        recheck={retry}
        on={(piece, revised) => {
          const same = session.check?.piece.id === piece.id
          change(
            openCheck(session, {
              check: revised ?? { ...draft, piece },
              url: draftUrl,
              samples: same ? session.samples : undefined,
              priceCents: same ? session.priceCents : undefined,
              estimatedWears: same ? session.estimatedWears : undefined,
            }),
          )
          setDraft(undefined)
        }}
      />
    </Sheet>
  )
}
