import { fabricLabel } from './fabric'
import React, { useEffect, useMemo, useState } from 'react'
import { View, Platform, Modal, ActivityIndicator, useWindowDimensions } from 'react-native'
import {
  ArrowRight,
  ArrowLeft,
  CircleHelp,
  Box,
  Sparkles,
  Camera,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Upload,
  Pencil,
  Plus,
  Bookmark,
  Check,
  Shirt,
  Link2,
  Columns2,
  Trash2,
} from 'lucide-react-native'
import { isPersonal, type Category, type Piece, type Data, type Look } from './stylist'
import { checkPurchase, examples, type Idea } from './purchase'
import type { Capture } from './capture'
import { useFindPhoto } from './useFindPhoto'
import { PhotoProgress } from './PhotoProgress'
import { requirePhotoAccount } from './service'
import { saveScan } from './scanService'
import { GarmentScan } from './GarmentScan'
import { ModelPreview, ScanPair } from './ModelPreview'
import { Editor } from './Forms'
import { ShoppingLook } from './ShoppingLook'
import { WishlistComparison } from './WishlistComparison'
import { OutfitBreakdown } from './OutfitBreakdown'
import { FindActions } from './FindActions'
import { FindValue } from './FindValue'
import { FirstCheck } from './FirstCheck'
import type { BasicChoice } from './basics'
import { Comparison } from './Comparison'
import { RecordSheet } from './ShoppingLog'
import type { ShoppingEntry } from './journal'
import { LinkFind } from './LinkFind'
import {
  T,
  Tap,
  Round,
  Photo,
  Stars,
  Sheet,
  Action,
  ink,
  muted,
  accent,
  tile,
  line,
  lilac,
  center,
  row,
  spread,
  dialogOrientation,
  font,
} from './ui'

import {
  openCheck,
  shoppingHome,
  orderedChecks,
  switchCheck,
  forgetChecks,
  changePrice,
  checkPrice,
  hasFindChanges,
  asEntry,
  type Session,
} from './checks'
import * as Crypto from 'expo-crypto'
import { ChooseGarment, CheckedPhoto, QuickMatches, PhotoDetail, RotationHint } from './ShopPhoto'
import { PhotoDrop } from './PhotoDrop'
import { RecentChecks } from './ShoppingHeader'
import { ShoppingStart } from './ShoppingStart'
import { IdentifyFind } from './IdentifyFind'
import { describeSwap, findAdvice } from './findAdvice'
import { DescribeFind } from './DescribeFind.tsx'
type Props = {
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
}
type Panel =
  | 'edit'
  | 'describe'
  | 'describeEdit'
  | 'help'
  | 'crop'
  | 'scope'
  | 'pairs'
  | 'similar'
  | 'idea'
  | 'compare'
  | 'match'
  | 'wish'
  | 'value'
  | 'skipped'
  | 'link'
  | 'store'
  | 'breakdown'
  | 'wishlistCompare'
  | 'recentCompare'
  | 'selectGarment'
  | 'clear'
  | 'scanFind'
  | 'find3d'
  | 'direct3d'
  | 'compare3d'
  | 'match3d'
function Counter({ n }: { n: number }) {
  return (
    <View
      style={[
        center,
        { backgroundColor: lilac, minWidth: 24, height: 23, paddingHorizontal: 7, borderRadius: 18 },
      ]}
    >
      <T f="s" size={13} color={accent}>
        {n}
      </T>
    </View>
  )
}
function Thumb({ p, size = 68 }: { p: Piece; size?: number }) {
  return (
    <View
      style={[
        center,
        { height: size, width: size, borderRadius: 13, backgroundColor: tile, padding: size * 0.105 },
      ]}
    >
      <Photo item={p} />
    </View>
  )
}
function PhotoPair({ a, b, sample }: { a: Piece; b: Piece; sample: boolean }) {
  const source = a.template ? 'Reference image' : 'In store'
  const owned = sample ? 'Sample wardrobe' : b.template ? 'Your basic' : 'In your wardrobe'
  return (
    <View style={[row, { gap: 12, alignItems: 'flex-start' }]}>
      {[a, b].map((p, i) => (
        <View key={p.id} style={{ flex: 1, gap: 5 }}>
          <View
            style={[
              center,
              {
                aspectRatio: 1,
                width: '100%',
                backgroundColor: i ? tile : lilac,
                padding: 13,
                borderRadius: 17,
                marginBottom: 6,
              },
            ]}
          >
            <Photo item={p} shadow />
          </View>
          <T color={muted} f="m" size={13}>
            {i ? owned : source}
          </T>
          <T f="s" size={16}>
            {p.name}
          </T>
          <T color={muted} size={14}>
            {[a.category !== b.category && p.category, p.color, fabricLabel(p), p.style]
              .filter(Boolean)
              .join(' · ')}
          </T>
        </View>
      ))}
    </View>
  )
}

export function Shopping({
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
}: Props) {
  const { width: w, height: h } = useWindowDimensions()
  const small = w < 640,
    stack = w < 920,
    compact = w < 1110
  const { check, index, focus = 'color' } = session
  const start = !check && !session.example
  // Once a sample is chosen, keep the outfits in view on short phones.
  // The wardrobe switch stays next to Back. New checks follow the result.
  const focusedExample = !check && !start && (small || h < 760)
  const candidate = check?.piece ?? examples[index]
  const scannedFind = !!(check?.pendingModel || candidate.modelId)
  const recent = orderedChecks(session)
  const otherChecks = session.others ?? []
  const existing = data.shopping?.find((e) => e.piece.id === candidate.id)
  const otherWishes =
    data.shopping?.filter((e) => e.status === 'wish' && e.piece.id !== candidate.id) ?? []
  const [panel, setPanel] = useState<Panel>()
  const [draft, setDraft] = useState<Capture>()
  const [rotation, setRotation] = useState<{ before: Capture; after: Capture; refreshed: boolean }>()
  // Keep at most one reversible step. A switch, crop or save releases its
  // source image immediately and must not let Undo replace a different check.
  useEffect(() => {
    if (rotation && check !== rotation.after) setRotation(undefined)
  }, [rotation, check])
  const [buying, setBuying] = useState(false)
  const [bookmarking, setBookmarking] = useState(false)
  const [error, warn] = useState('')
  const [active, select] = useState<Piece>()
  const [idea, view] = useState<Idea>()
  const [alternative, swap] = useState<Piece>()
  const [usingOwned, setOwned] = useState(false)
  const [draftUrl, setDraftUrl] = useState<string>()
  const own = data.items.filter(isPersonal)
  const samples = data.items.filter((p) => !isPersonal(p))
  // Never silently compare a real find with the demo user's clothes.
  const demo = !!samples.length && (session.samples ?? (!check && !own.length))
  const wardrobe = demo ? samples : own
  const result = useMemo(
    () => checkPurchase(candidate, data, start ? [] : data.items.filter((p) => isPersonal(p) !== demo)),
    [candidate, data, demo, start],
  )
  const { similar, pairs, ideas, coverage } = result
  const recordedLook = existing?.look
  const savedIdea = recordedLook && result.restore(recordedLook)
  const waitingOnLaundry = !savedIdea && !!recordedLook && !!result.restore(recordedLook, 'save')
  const suggested = check?.piece.tagSuggestion
  // A real purchase may only create a saved outfit with personal clothes.
  const canKeepLook = check ? !demo : demo
  const wishIdea = canKeepLook ? idea : undefined
  const visualMatch = similar.find((s) => s.visual >= 0.98)
  const closeMatch = visualMatch?.piece
  // Only ask about color or details when it can change the advice or swap.
  const advice = useMemo(() => {
    const answer = result.decision(focus)
    if (!answer.alternative || demo) return answer
    const varies = answer.options.some(({ id }) => {
      if (focus === id) return false
      const next = result.decision(id)
      return (
        answer.alternative?.id !== next.alternative?.id ||
        answer.verdict !== next.verdict ||
        answer.headline !== next.headline ||
        answer.explanation !== next.explanation
      )
    })
    return varies ? answer : { ...answer, options: [] }
  }, [result, focus, demo])
  const decision = findAdvice(
    candidate,
    wardrobe,
    demo,
    coverage,
    advice,
    focus,
    pairs[0]?.piece,
    visualMatch ?? similar[0],
  )
  // Keep the photo, the verdict and the outfit tied to one garment. A visual
  // match can still be useful to compare when it can't replace the new piece.
  const reference = decision.alternative ?? closeMatch
  const swaps = coverage.rows.map((row) => row.alternatives.find((p) => p.id === reference?.id))
  const firstSwap = swaps.findIndex((piece, i) => !!piece && coverage.rows[i].complete)
  const preferred = savedIdea && ideas.findIndex((i) => i.occasion === savedIdea.occasion)
  const initial = preferred !== undefined && preferred >= 0 ? preferred : Math.max(0, firstSwap)
  const page = (session.page ?? initial) % Math.max(1, ideas.length)
  const current = ideas[page]
  const replacement = swaps[page]
  const comparePieces = !current
    ? (reference ?? similar[0]?.piece)
    : closeMatch && firstSwap < 0
      ? reference
      : undefined
  const thumbCount = small ? (w < 370 ? 4 : 5) : compact ? 6 : 7
  const lastThumb = pairs.length > thumbCount ? thumbCount - 1 : thumbCount
  const count = wardrobe.length
  const comparisonCount = wardrobe.filter((p) => p.category === candidate.category).length
  const canCompare = !!similar.length || !!comparisonCount
  const scope =
    (demo ? 'Sample wardrobe' : 'My wardrobe') + ' · ' + count + (count === 1 ? ' item' : ' items')
  const single = similar.length === 1
  const list = panel === 'similar' ? similar : pairs
  const close = () => {
    setPanel(undefined)
    setDraft(undefined)
    setDraftUrl(undefined)
    select(undefined)
    view(undefined)
    swap(undefined)
    if (session.shared !== undefined) setSession({ ...session, shared: undefined })
  }
  function change(next: Session) {
    close()
    setSession(next)
    warn('')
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
    preview,
    busy: checking,
    turn,
    rotating,
    cancel: cancelPhoto,
  } = useFindPhoto({
    onStart: () => {
      close()
      warn('')
      backToTop()
    },
    onResult: showPhoto,
    onError: photoError,
  })
  const loading = checking || buying || bookmarking
  function photoError(message: string) {
    close()
    warn(message)
    backToTop()
  }
  function showPhoto(shot: Capture, url?: string) {
    if (shot.outfit?.length) {
      setDraft(shot)
      setDraftUrl(url)
      setPanel('selectGarment')
    } else if (!shot.cutout) {
      setDraft(shot)
      setDraftUrl(url)
      setPanel('edit')
    } else setSession((s) => openCheck(s, { check: shot, url }))
  }
  function discard() {
    change(forgetChecks(session, [candidate.id]))
    backToTop()
  }
  const verdict = demo || !count ? undefined : decision.verdict
  function recorded(entry: ShoppingEntry) {
    record(entry)
    change({
      ...session,
      check: check ? { piece: entry.piece, original: entry.piece.photo ?? '' } : undefined,
      url: entry.url,
      priceCents: undefined,
    })
  }
  async function bookmark() {
    if (!check || loading) return
    if (existing) return setPanel('wish')
    try {
      setBookmarking(true)
      const piece = await saveScan(check.piece, check.pendingModel)
      recorded({
        piece,
        priceCents: checkPrice(session),
        status: 'wish',
        date: Date.now(),
        url: session.url,
        verdict,
        focus,
      })
    } catch {
      warn('Couldn’t save your find. Your check is still here.')
      backToTop()
    } finally {
      setBookmarking(false)
    }
  }
  const changedFind = hasFindChanges(session, existing)
  const onWishlist = existing?.status === 'wish'
  const savedFind = onWishlist && !changedFind
  const quickSave = check && (
    <Tap
      label={
        changedFind && onWishlist
          ? 'Update wishlist'
          : savedFind
            ? 'Edit wishlist details'
            : 'Quick save to wishlist'
      }
      on={bookmark}
      style={[row, { gap: 5, minHeight: 44, paddingRight: 3 }]}
    >
      <Bookmark size={16} color={accent} fill={savedFind ? accent : 'none'} />
      <T f="s" color={accent} size={small ? 13 : 15}>
        {savedFind
          ? 'Saved · Edit'
          : onWishlist
            ? w < 430
              ? 'Update'
              : 'Update wishlist'
            : existing
              ? 'Move to wishlist'
              : 'Save find'}
      </T>
    </Tap>
  )
  async function buy() {
    const photo = check?.piece.photo
    if (!check || (!photo && !check.piece.template)) return
    try {
      setBuying(true)
      const piece = await saveScan(check.piece, check.pendingModel)
      // Browsing sample looks must never erase the shopper's saved outfit or
      // turn a sample recommendation into their purchase history.
      const personal = demo ? checkPurchase(candidate, data, own) : result
      const purchaseVerdict = own.length ? personal.decision(focus).verdict : undefined
      discard()
      onBuy(piece, {
        ...existing,
        priceCents: checkPrice(session, existing),
        piece,
        status: 'bought',
        date: Date.now(),
        url: existing ? existing.url : session.url,
        verdict: purchaseVerdict,
        helpful: existing?.verdict === purchaseVerdict ? existing?.helpful : undefined,
        focus,
        look: recordedLook && personal.restore(recordedLook, 'save') ? recordedLook : undefined,
      })
    } catch {
      warn('Couldn’t save this item. Your check is still here. Please try again.')
    } finally {
      setBuying(false)
    }
  }
  function detail(p: Piece, type: 'match' | 'compare') {
    select(p)
    setPanel(type)
  }
  function showLook(look: Idea, replace?: Piece, owned = false) {
    view(look)
    const valid = replace && result.canSwap(look, replace)
    swap(valid ? replace : undefined)
    setOwned(!!valid && owned)
    setPanel('idea')
  }
  const selected =
    (panel === 'match' || panel === 'match3d') && active ? result.withMatch(active) : undefined
  const comparison = active && similar.find((s) => s.piece.id === active.id)
  const pairing = active && pairs.find((s) => s.piece.id === active.id)
  const closest = similar.find(({ piece }) => piece.id === reference?.id) ?? similar[0]
  const companion = closest?.piece ?? pairs[0]?.piece
  const compatibleRows =
    active && (panel === 'compare' || panel === 'compare3d')
      ? coverage.rows.filter((row) => result.canSwap(row.idea, active))
      : []
  const swappable =
    compatibleRows.find((row) => row.complete && row.idea === current) ??
    compatibleRows.find((row) => row.complete) ??
    compatibleRows[0]
  const useMyClothes = () => {
    if (guest) pickBasics()
    else add()
  }
  const basics = () => pickBasics()
  const suggestedPick = decision.pick && {
    label: decision.pick.label,
    on: () => {
      close()
      pickBasics(decision.pick?.category)
    },
  }
  const edit = (startCrop = false) => {
    if (check?.piece.template) return setPanel('describeEdit')
    setDraft(check)
    setDraftUrl(session.url)
    setPanel(startCrop === true ? 'crop' : 'edit')
  }
  const firstCheck = !count && !demo
  const prompt = firstCheck ? 'Start with one piece' : decision.explanation
  const openLink = () => {
    setDraftUrl(undefined)
    setPanel('link')
  }
  const otherPieces = check?.outfit?.length
    ? () => {
        setDraft(check)
        setDraftUrl(session.url)
        setPanel('selectGarment')
      }
    : undefined
  const quickStart = firstCheck && !!check && !otherPieces && !suggested
  const sideBar = quickStart && h < 500 && w >= 545
  const smallPhone = h < 635 && w < 500
  const selector = check ? (
    <CheckedPhoto
      shot={check}
      saved={savedFind}
      inspect={() => setPanel('store')}
      spin={
        Platform.OS === 'web' && (check.pendingModel || check.piece.modelId)
          ? () => setPanel('direct3d')
          : undefined
      }
      edit={edit}
      discard={discard}
    />
  ) : (
    <View style={[row, { gap: small ? 4 : 9 }]}>
      {(w >= 375 || focusedExample) && (
        <T f="m" color={muted} size={small ? 12 : 14} style={{ marginRight: 3 }}>
          {small ? (w >= 410 || focusedExample ? 'Examples' : 'Try') : 'Try an example'}
        </T>
      )}
      {!small && (
        <Round
          icon={ChevronLeft}
          plain
          size={28}
          glyph={16}
          label="Previous example"
          on={() => example(index - 1)}
        />
      )}
      {examples.map((p, i) => (
        <Tap
          key={p.id}
          on={() => example(i)}
          selected={index === i}
          label={'Check example ' + p.name}
          style={[
            center,
            {
              width: small ? (focusedExample ? 42 : w < 390 ? 29 : 35) : 46,
              height: small ? (focusedExample ? 42 : w < 365 ? 33 : 39) : 46,
              padding: 4,
              borderRadius: small ? 10 : 12,
              backgroundColor: index === i ? lilac : tile,
              borderWidth: 1.5,
              borderColor: index === i ? accent : 'transparent',
            },
          ]}
        >
          <Photo item={p} />
        </Tap>
      ))}
      {!small && (
        <Round
          icon={ChevronRight}
          plain
          size={28}
          glyph={16}
          label="Next example"
          on={() => example(index + 1)}
        />
      )}
    </View>
  )
  const source = (
    <View style={[row, { gap: 12 }]}>
      <Tap
        label="Choose comparison wardrobe"
        on={() => setPanel('scope')}
        style={[row, { gap: small ? 4 : 7, minHeight: 36 }]}
      >
        {!small && <Shirt size={17} color={accent} />}
        <T f="m" size={small ? 12 : 14} color={muted}>
          {small ? scope.split(' · ')[0] + ' (' + count + ')' : scope}
        </T>
        <ChevronDown size={15} color={muted} />
      </Tap>
      {!stack && demo && !own.length && (
        <Tap
          label="Get started"
          on={useMyClothes}
          style={[row, { gap: 4, paddingLeft: 14, borderLeftWidth: 1, borderColor: line }]}
        >
          <Plus color={accent} size={16} />
          <T f="s" color={accent} size={14}>
            Add your favorites
          </T>
        </Tap>
      )}
    </View>
  )
  const guestTools = (
    <View style={[row, { gap: 8 }]}>
      <Action
        icon={Pencil}
        label="Describe an item"
        caption={small ? 'New item' : 'Describe an item'}
        on={() => setPanel('describe')}
        style={{ height: small ? 43 : 48, gap: 6, paddingHorizontal: small ? 12 : 18 }}
      />
      <Round
        icon={Link2}
        label="Check a product link"
        glyph={19}
        size={small ? 43 : 48}
        style={{ borderRadius: 14 }}
        on={openLink}
      />
    </View>
  )
  const header = guest ? (
    guestTools
  ) : (
    <View style={[row, { gap: small ? 7 : 10 }]}>
      <Action
        label="Take a photo"
        caption={w < (check ? 375 : 410) ? 'Camera' : undefined}
        icon={Camera}
        on={() => pick(true)}
        disabled={!!loading}
        style={{
          height: small ? 43 : 48,
          flex: small ? 1 : undefined,
          paddingHorizontal: small ? 3 : 18,
          gap: small ? 6 : 9,
        }}
      />
      <Action
        label="Upload photo"
        caption={w < (check ? 375 : 410) ? 'Upload' : undefined}
        icon={Upload}
        secondary
        on={() => pick(false)}
        disabled={!!loading}
        style={{
          height: small ? 43 : 48,
          flex: small ? 1 : undefined,
          paddingHorizontal: small ? 3 : 18,
          gap: small ? 6 : 9,
        }}
      />
      <Round
        icon={Link2}
        label="Check a product link"
        glyph={19}
        size={small ? 43 : 48}
        style={{ borderRadius: 14 }}
        on={openLink}
      />
    </View>
  )
  const recentChecks = !!otherChecks.length && (
    <RecentChecks
      checks={recent}
      active={candidate.id}
      select={(id) => change(switchCheck(session, id))}
      clear={() => setPanel('clear')}
      compare={() => setPanel('recentCompare')}
    />
  )
  return (
    <View>
      <PhotoDrop
        enabled={!obscured && !loading && !panel && session.shared === undefined}
        onFile={pick}
        onError={photoError}
      />
      {!loading && !start && (
        <View
          style={[
            spread,
            {
              marginBottom: sideBar ? 6 : smallPhone ? 6 : focusedExample ? 8 : small ? 13 : 17,
              gap: 10,
            },
          ]}
        >
          <Tap
            label="Back to shopping"
            on={() => {
              change(shoppingHome(session))
              backToTop()
            }}
            style={[row, { minHeight: 42, gap: 6, paddingRight: 6 }]}
          >
            <ArrowLeft size={18} color={ink} />
            <T size={small ? 14 : 15} f="s">
              {sideBar ? 'Back' : check ? 'Shopping' : 'Examples'}
            </T>
          </Tap>
          {sideBar && <View style={{ flex: 1 }}>{selector}</View>}
          <View style={{ flex: sideBar ? undefined : 1, alignItems: 'flex-end' }}>
            {sideBar ? (
              quickSave
            ) : focusedExample ? (
              source
            ) : !small || guest ? (
              header
            ) : (
              <View style={[row, { gap: 6 }]}>
                <Tap
                  label="Take a photo"
                  on={() => pick(true)}
                  style={[
                    row,
                    center,
                    {
                      gap: 6,
                      paddingHorizontal: w < 360 ? 10 : 14,
                      minHeight: 42,
                      backgroundColor: ink,
                      borderRadius: 24,
                    },
                  ]}
                >
                  <Camera size={17} color="white" />
                  <T f="s" size={14} color="white">
                    New photo
                  </T>
                </Tap>
                <Round icon={Upload} size={42} label="Upload photo" on={() => pick(false)} />
                {w >= 380 && (
                  <Round
                    icon={CircleHelp}
                    size={42}
                    label="How shopping checks work"
                    on={() => setPanel('help')}
                  />
                )}
              </View>
            )}
          </View>
        </View>
      )}
      {!!error && (
        <T color="#904530" style={{ marginBottom: 14 }}>
          {error}
        </T>
      )}
      {buying || bookmarking ? (
        <Modal
          {...dialogOrientation}
          transparent
          accessibilityLabel={bookmarking ? 'Saving to wishlist' : 'Adding to wardrobe'}
          onRequestClose={() => {}}
        >
          <View style={[center, { flex: 1, backgroundColor: 'rgba(30,26,38,.36)' }]}>
            <View
              style={[row, { padding: 20, borderRadius: 18, gap: 12, backgroundColor: 'white' }]}
              accessibilityLiveRegion="polite"
            >
              <ActivityIndicator color={accent} />
              <T f="m">{bookmarking ? 'Saving to wishlist…' : 'Adding to wardrobe…'}</T>
            </View>
          </View>
        </Modal>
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
          describe={() => setPanel('describe')}
          help={() => setPanel('help')}
          add={add}
          basics={basics}
          wardrobe={openCloset}
          wishlist={data.shopping?.filter((e) => e.status === 'wish') ?? []}
          journal={openJournal}
          openWish={openWish}
          recent={
            !!recent.length && (
              <RecentChecks
                checks={recent}
                active=""
                select={(id) => {
                  change(switchCheck(session, id))
                  backToTop()
                }}
                compare={() => setPanel('recentCompare')}
                clear={() => setPanel('clear')}
              />
            )
          }
        />
      ) : (
        <>
          {!focusedExample && recentChecks}
          {!focusedExample && !sideBar && (
            <View
              style={[
                spread,
                {
                  gap: small ? 6 : 14,
                  flexWrap: 'wrap',
                  marginBottom: quickStart && w < 660 ? (smallPhone ? 1 : 6) : small ? 14 : 18,
                },
              ]}
            >
              {selector}
              {quickStart && w >= 660 ? (
                <View style={[row, { gap: 18 }]}>
                  {quickSave}
                  {source}
                </View>
              ) : (
                (!check || !stack) && source
              )}
            </View>
          )}
          {check && (check.upright || rotation?.after === check) && (
            <RotationHint
              direction={check.upright}
              rechecked={rotation?.refreshed ?? false}
              turn={() =>
                turn(check, (after, refreshed) => {
                  setRotation({ before: check, after, refreshed })
                  setSession((s) => (s.check === check ? { ...s, check: after, page: undefined } : s))
                })
              }
              undo={
                rotation?.after === check
                  ? () => {
                      setSession({
                        ...session,
                        check: { ...rotation.before, upright: undefined, orientationSet: true },
                        page: undefined,
                      })
                      setRotation(undefined)
                    }
                  : undefined
              }
              dismiss={() => {
                if (rotation) setRotation(undefined)
                else
                  setSession({
                    ...session,
                    check: { ...check, upright: undefined, orientationSet: true },
                  })
              }}
            />
          )}
          {check && suggested ? (
            <IdentifyFind
              shot={check}
              edit={edit}
              choice={suggested}
              confirm={({ name, category }) => {
                const piece = { ...candidate, name, category, tagSuggestion: undefined }
                change({ ...session, check: { ...check, piece }, focus: 'color', page: undefined })
              }}
            />
          ) : (
            <>
              {check &&
                !quickStart &&
                (!!count ? (
                  <QuickMatches
                    scope={stack ? source : null}
                    choose={otherPieces}
                    save={quickSave}
                    hasCategory={canCompare}
                    addCategory={demo || canCompare ? undefined : candidate.category}
                    similar={similar.length}
                    pairs={pairs.length}
                    looks={coverage.complete}
                    show={(part) => {
                      if (part === 'compare') pickBasics(candidate.category)
                      else if (part === 'similar' && single) detail(similar[0].piece, 'compare')
                      else setPanel(part)
                    }}
                  />
                ) : (
                  <View style={[spread, { marginBottom: 10, gap: 6, flexWrap: 'wrap' }]}>
                    {otherPieces && (
                      <Tap
                        label="Pick another piece from this photo"
                        on={otherPieces}
                        style={{ paddingVertical: 6 }}
                      >
                        <T color={accent} f="s" size={14}>
                          Other pieces
                        </T>
                      </Tap>
                    )}
                    {!otherPieces && quickSave}
                    {stack && source}
                  </View>
                ))}
              {firstCheck ? (
                <FirstCheck
                  key={candidate.id + '-' + candidate.category}
                  candidate={candidate}
                  saveFind={quickStart && !sideBar && w < 660 ? quickSave : undefined}
                  style={data.preference}
                  more={(choices) => pickBasics(undefined, choices)}
                  save={addBasics}
                />
              ) : (
                <Comparison
                  breakdown={() => setPanel('breakdown')}
                  candidate={candidate}
                  decision={decision}
                  focus={focus}
                  choose={(value) => {
                    const { alternative } = result.decision(value)
                    const nextPage =
                      alternative && current && !result.canSwap(current, alternative)
                        ? ideas.findIndex((idea) => result.canSwap(idea, alternative))
                        : page
                    setSession({ ...session, focus: value, page: Math.max(0, nextPage) })
                  }}
                  ideas={ideas}
                  page={page}
                  setPage={(page) => setSession({ ...session, page })}
                  alternative={replacement}
                  sample={demo}
                  inspectSimilar={(p) => detail(p, 'compare')}
                  show={showLook}
                  inspect={() => setPanel('store')}
                  add={useMyClothes}
                  pick={suggestedPick}
                  similar={comparePieces}
                  pair={pairs[0]?.piece}
                  inspectPair={(p) => detail(p, 'match')}
                  complete={!!coverage.rows[page]?.complete}
                />
              )}
              <View
                style={{
                  marginTop: small ? 16 : 20,
                  borderTopWidth: 1,
                  borderColor: line,
                  paddingTop: small ? 16 : 19,
                  gap: 16,
                }}
              >
                <View
                  style={[
                    spread,
                    {
                      gap: small ? 14 : 22,
                      alignItems: stack ? 'stretch' : 'center',
                      flexDirection: stack ? 'column' : 'row',
                    },
                  ]}
                >
                  <View style={[row, { alignItems: 'flex-start', gap: small ? 9 : 12, flexShrink: 1 }]}>
                    <Stars size={small ? 22 : 26} color={accent} />
                    <View style={{ flex: 1, gap: 4 }}>
                      <T f="m" size={small ? 15 : 17} style={{ lineHeight: small ? 22 : 25 }}>
                        {prompt}
                      </T>
                      {!!closeMatch && !!reference && !comparePieces && (
                        <Tap
                          label={'Compare pieces with ' + reference.name}
                          on={() => detail(reference, 'compare')}
                          style={[row, { gap: 6, minHeight: 40, alignSelf: 'flex-start' }]}
                        >
                          <Columns2 size={16} color={accent} />
                          <T f="s" size={14} color={accent} lines={1} style={{ flexShrink: 1 }}>
                            Compare with {reference.name}
                          </T>
                          <ChevronRight size={14} color={accent} />
                        </Tap>
                      )}
                      {!!otherWishes.length && (
                        <Tap
                          label="Compare with wishlist"
                          on={() => setPanel('wishlistCompare')}
                          style={[row, { gap: 6, paddingVertical: 6, alignSelf: 'flex-start' }]}
                        >
                          <Columns2 size={16} color={accent} />
                          <T f="s" size={14} color={accent}>
                            Compare with wishlist
                          </T>
                          <ChevronRight size={14} color={accent} />
                        </Tap>
                      )}
                      {recordedLook &&
                        canKeepLook &&
                        (savedIdea ? (
                          <Tap
                            label="View saved shopping outfit"
                            on={() => showLook(savedIdea, decision.alternative)}
                            style={[row, { gap: 6, paddingVertical: 6, alignSelf: 'flex-start' }]}
                          >
                            <Bookmark size={15} color={accent} />
                            <T color={accent} f="s" size={14}>
                              View saved {savedIdea.occasion.toLowerCase()} outfit
                            </T>
                          </Tap>
                        ) : (
                          <T size={14} color={muted} style={{ lineHeight: 20 }}>
                            {waitingOnLaundry
                              ? 'Your saved outfit is waiting on laundry. You can still keep it if you buy this.'
                              : 'This outfit no longer works with your wardrobe. Choose another combination.'}
                          </T>
                        ))}
                      {demo && !!own.length && (
                        <Tap
                          label="Use my wardrobe"
                          on={() => change({ ...session, samples: false, page: undefined })}
                          style={{ alignSelf: 'flex-start', paddingVertical: 6 }}
                        >
                          <T color={accent} size={14} f="s">
                            Check my wardrobe →
                          </T>
                        </Tap>
                      )}
                      {demo && !own.length && stack && (
                        <Tap
                          label="Add clothes to compare"
                          on={useMyClothes}
                          style={{ alignSelf: 'flex-start', paddingVertical: 4 }}
                        >
                          <T color={accent} size={14} f="s">
                            Try it with your own clothes →
                          </T>
                        </Tap>
                      )}
                      {!demo && !count && !guest && (
                        <Tap
                          label="Add clothes to compare"
                          on={useMyClothes}
                          style={{ alignSelf: 'flex-start', paddingVertical: 6 }}
                        >
                          <T color={accent} size={15} f="s">
                            Add clothes from photos →
                          </T>
                        </Tap>
                      )}
                      {!demo && !count && !!samples.length && (
                        <Tap
                          label="Try a sample closet"
                          on={() => change({ ...session, samples: true, page: undefined })}
                          style={{ alignSelf: 'flex-start', paddingVertical: 4 }}
                        >
                          <T color={accent} size={14} f="s">
                            Try a sample closet →
                          </T>
                        </Tap>
                      )}
                      {suggestedPick && (!!current || !!comparePieces || !!pairs.length) && (
                        <Tap
                          label={suggestedPick.label}
                          on={suggestedPick.on}
                          style={{ alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center' }}
                        >
                          <T color={accent} size={14} f="s">
                            {suggestedPick.label} →
                          </T>
                        </Tap>
                      )}
                    </View>
                  </View>
                  <FindActions
                    status={existing?.status}
                    changed={changedFind}
                    wish={() => setPanel('wish')}
                    skip={() => setPanel('skipped')}
                    journal={openJournal}
                    paid={
                      check && {
                        price: checkPrice(session, existing),
                        wears: session.estimatedWears,
                        estimate: () => setPanel('value'),
                        buy,
                      }
                    }
                  />
                </View>
              </View>
              {!!count && (
                <View
                  style={{
                    marginTop: small ? 22 : 26,
                    borderTopWidth: 1,
                    borderColor: line,
                    paddingTop: small ? 18 : 22,
                    flexDirection: stack ? 'column' : 'row',
                    gap: stack ? 24 : 48,
                  }}
                >
                  <View style={{ flex: stack ? undefined : 1, gap: 12 }}>
                    <View style={spread}>
                      <View style={[row, { gap: 9 }]}>
                        <T f="s" size={17}>
                          Similar pieces
                        </T>
                        {canCompare && <Counter n={similar.length} />}
                      </View>
                      {similar.length > 2 && (
                        <More label="View similar pieces" on={() => setPanel('similar')} />
                      )}
                    </View>
                    {similar.length ? (
                      <View style={{ flexDirection: small ? 'column' : 'row', gap: small ? 11 : 16 }}>
                        {similar.slice(0, 2).map(({ piece: p, reason }) => (
                          <Tap
                            key={p.id}
                            label={'Compare with ' + p.name}
                            on={() => detail(p, 'compare')}
                            style={[row, { gap: 12, flex: small ? undefined : 1 }]}
                          >
                            <Thumb p={p} size={small ? 50 : 60} />
                            <View style={{ flex: 1, gap: 4 }}>
                              <T f="m" size={15} lines={2}>
                                {p.name}
                              </T>
                              <T color={muted} size={13}>
                                {reason}
                                {p.laundry ? ' · In laundry' : ''}
                              </T>
                            </View>
                            {(single || small) && <ChevronRight size={17} color={muted} />}
                          </Tap>
                        ))}
                      </View>
                    ) : (
                      <T color={muted} size={14} style={{ lineHeight: 21 }}>
                        {canCompare
                          ? 'No close match found in ' +
                            (demo ? 'the sample wardrobe.' : 'your wardrobe.')
                          : 'No ' + candidate.category.toLowerCase() + ' to compare yet.'}
                      </T>
                    )}
                  </View>
                  <View style={{ flex: stack ? undefined : 1, gap: 12 }}>
                    <View style={spread}>
                      <View style={[row, { gap: 9 }]}>
                        <T f="s" size={17}>
                          Pairs well with
                        </T>
                        <Counter n={pairs.length} />
                      </View>
                      {!!pairs.length && <More label="View all pairings" on={() => setPanel('pairs')} />}
                    </View>
                    {pairs.length ? (
                      <View style={[row, { gap: small ? 8 : 11 }]}>
                        {pairs.slice(0, lastThumb).map(({ piece: p }) => (
                          <Tap
                            key={p.id}
                            label={'Pair with ' + p.name}
                            on={() => detail(p, 'match')}
                            style={{
                              flex: 1,
                              aspectRatio: 1,
                              borderRadius: 12,
                              padding: '1.4%',
                              backgroundColor: tile,
                              maxWidth: 78,
                            }}
                          >
                            <Photo item={p} />
                          </Tap>
                        ))}
                        {pairs.length > thumbCount && (
                          <Tap
                            label="More matching items"
                            on={() => setPanel('pairs')}
                            style={[
                              center,
                              {
                                flex: 1,
                                aspectRatio: 1,
                                borderRadius: 12,
                                backgroundColor: tile,
                                maxWidth: 78,
                              },
                            ]}
                          >
                            <T f="s" size={15}>
                              +{pairs.length - lastThumb}
                            </T>
                          </Tap>
                        )}
                      </View>
                    ) : (
                      <T color={muted} size={14} style={{ lineHeight: 21 }}>
                        No pairings yet. Add a piece you’d wear with this item or check the laundry.
                      </T>
                    )}
                  </View>
                </View>
              )}
            </>
          )}
          {focusedExample && (
            <View
              style={{ gap: 16, marginTop: 24, borderTopWidth: 1, borderColor: line, paddingTop: 20 }}
            >
              <T f="s" size={17}>
                Check another item
              </T>
              {header}
              {selector}
              {recentChecks}
            </View>
          )}
        </>
      )}
      {panel === 'scanFind' && (
        <GarmentScan
          shopping
          usePhoto={() => pick(false)}
          owned={own}
          signIn={guest ? requirePhotoAccount : undefined}
          close={close}
          back={close}
          save={(piece, pendingModel) => {
            change(openCheck(session, { check: { piece, pendingModel, original: piece.photo ?? '' } }))
            backToTop()
          }}
        />
      )}
      {(panel === 'find3d' || panel === 'direct3d') && (
        <ModelPreview
          item={candidate}
          pending={check?.pendingModel}
          companion={
            companion && !demo
              ? {
                  piece: companion,
                  label: closest ? 'Compare with yours' : 'View together',
                  open: () => {
                    select(companion)
                    setPanel(closest ? 'compare3d' : 'match3d')
                  },
                }
              : undefined
          }
          close={panel === 'direct3d' ? close : () => setPanel('store')}
        />
      )}
      {(panel === 'match3d' || panel === 'compare3d') && active && (
        <ScanPair
          find={candidate}
          pending={check?.pendingModel}
          owned={active}
          sample={demo}
          close={() => setPanel(panel === 'match3d' ? 'match' : 'compare')}
        >
          {swappable ? (
            <Action
              label={swappable.complete ? 'Compare in an outfit' : 'Compare pairings'}
              icon={Sparkles}
              on={() => showLook(swappable.idea, active)}
            />
          ) : selected ? (
            <Action
              label="See outfit"
              icon={Sparkles}
              on={() => showLook(selected, decision.alternative)}
            />
          ) : null}
        </ScanPair>
      )}
      {panel === 'help' && (
        <Sheet title="Check before you buy" close={close}>
          {[
            [
              'Choose a find',
              'Snap a photo, upload a screenshot or describe the item. If several pieces show up, tap the one you want.',
            ],
            [
              'Compare with your clothes',
              'Start with a few basics you own. A top, bottoms and shoes are enough for your first look.',
            ],
            [
              'See what it adds',
              'Check for similar pieces, browse pairings and compare outfits. Save a find to revisit it with your wardrobe.',
            ],
          ].map(([title, body], i) => (
            <View key={title} style={[row, { gap: 14, alignItems: 'flex-start' }]}>
              <View
                style={[center, { width: 34, height: 34, borderRadius: 20, backgroundColor: lilac }]}
              >
                <T f="s" color={accent}>
                  {i + 1}
                </T>
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <T f="s" size={16}>
                  {title}
                </T>
                <T color={muted} style={{ lineHeight: 21 }}>
                  {body}
                </T>
              </View>
            </View>
          ))}
          <T size={14} color={muted} style={{ lineHeight: 20 }}>
            Photos go to the AskCloset server for analysis. Only save images you want to keep.
            Descriptions use reference images.
          </T>
          {Platform.OS === 'web' && (
            <a
              href="/about/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Interactive shopping guide, opens in a new tab"
              style={{
                color: accent,
                fontFamily: font.s,
                fontSize: 15,
                display: 'flex',
                alignItems: 'center',
                gap: 7,
                minHeight: 44,
                alignSelf: 'flex-start',
                textDecoration: 'none',
              }}
            >
              Interactive shopping guide
              <ArrowRight size={17} color={accent} style={{ transform: [{ rotate: '-45deg' }] }} />
            </a>
          )}
          {start && <Action label="Try the cardigan" on={() => example(0)} />}
          <Action
            secondary
            label="Pick basics"
            icon={Shirt}
            on={() => {
              close()
              basics()
            }}
          />
        </Sheet>
      )}
      {(panel === 'describe' || panel === 'describeEdit') && (
        <DescribeFind
          close={draftUrl && panel === 'describe' ? () => setPanel('link') : close}
          productUrl={panel === 'describe' ? draftUrl : undefined}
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
            change(openCheck(session, draftCheck))
            backToTop()
          }}
        />
      )}
      {(panel === 'link' || session.shared !== undefined) && (
        <LinkFind
          guest={guest}
          close={close}
          initial={session.shared ?? draftUrl}
          recent={recent}
          entries={data.shopping ?? []}
          onResume={(id) => {
            change(switchCheck(session, id))
            backToTop()
          }}
          onSaved={(entry) => {
            close()
            if (entry.status === 'bought') {
              const owned = data.items.find((p) => p.id === entry.piece.id)
              if (owned) inspect(owned)
              else openJournal()
            } else openWish(entry)
          }}
          onPhoto={(url) => pick(false, url)}
          onCheck={(piece, url) => {
            change(openCheck(session, { check: { piece, original: '' }, url }))
            backToTop()
          }}
          onDescribe={(url) => {
            close()
            setDraftUrl(url)
            setPanel('describe')
          }}
        />
      )}
      {panel === 'value' && check && (
        <FindValue
          piece={candidate}
          price={checkPrice(session, existing)}
          wears={session.estimatedWears}
          similar={demo ? undefined : closest?.piece}
          history={data.worn}
          close={close}
          apply={(price, estimatedWears) =>
            change({ ...changePrice(session, candidate.id, price), estimatedWears })
          }
        />
      )}
      {(panel === 'wish' || panel === 'skipped') && (
        <RecordSheet
          pendingModel={check?.pendingModel}
          piece={candidate}
          status={panel}
          verdict={demo && existing?.status === panel ? existing.verdict : verdict}
          focus={focus}
          outfit={panel === 'wish' ? wishIdea?.occasion : undefined}
          existing={existing}
          initialUrl={existing ? existing.url : session.url}
          initialPrice={session.priceCents}
          changed={changedFind}
          close={close}
          save={(entry) => {
            recorded({
              ...entry,
              look:
                panel === 'wish' && wishIdea
                  ? { ids: wishIdea.items.map((p) => p.id), occasion: wishIdea.occasion }
                  : existing?.look,
            })
          }}
        />
      )}
      {panel === 'clear' && (
        <Sheet title="Clear recent checks?" close={close}>
          <T color={muted} style={{ lineHeight: 22 }}>
            Unsaved checks and edits will be lost. Your wishlist, history and wardrobe will stay as they
            are.
          </T>
          <Action
            label="Clear photos"
            caption="Clear checks"
            danger
            icon={Trash2}
            on={() => {
              change({ index })
              backToTop()
            }}
          />
          <Action label="Cancel" secondary on={close} />
        </Sheet>
      )}
      {panel === 'selectGarment' && draft?.outfit && (
        <ChooseGarment
          source={draft}
          choices={draft.outfit.filter((shot) => !data.items.some((p) => p.id === shot.piece.id))}
          select={(shot) => {
            const id = shot.piece.id
            if (recent.some((row) => row.check.piece.id === id)) change(switchCheck(session, id))
            else {
              const stored = data.shopping?.find((entry) => entry.piece.id === id)
              const check = stored
                ? { piece: stored.piece, original: stored.piece.photo ?? '' }
                : { ...shot, outfit: draft.outfit }
              change(openCheck(session, { check, url: stored?.url ?? draftUrl, focus: stored?.focus }))
            }
          }}
          crop={() => {
            setDraft({
              original: draft.original,
              size: draft.size,
              cutoutOnly: true,
              outfit: draft.outfit,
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
      )}
      {panel === 'store' && (
        <Sheet title={candidate.name} close={close}>
          <PhotoDetail shot={check} candidate={candidate} />
          {Platform.OS === 'web' && !!(check?.pendingModel || candidate.modelId) && (
            <Action icon={Box} label="View in 3D" on={() => setPanel('find3d')} />
          )}
          {check && <Action label="Edit item details" on={edit} icon={Pencil} secondary />}
        </Sheet>
      )}
      {panel === 'scope' && (
        <Sheet title="Compare with" close={close}>
          {[
            [false, own.length],
            [true, samples.length],
          ].map(([isSample, n]) => (
            <Tap
              key={String(isSample)}
              label={isSample ? 'Sample wardrobe' : 'My wardrobe'}
              disabled={!!isSample && !n}
              on={() => {
                setSession({ ...session, samples: !!isSample, page: undefined })
                close()
              }}
              style={[
                spread,
                { backgroundColor: isSample === demo ? lilac : tile, borderRadius: 14, padding: 17 },
              ]}
            >
              <View style={{ gap: 4 }}>
                <T f="s">{isSample ? 'Sample wardrobe' : 'My wardrobe'}</T>
                <T color={muted} size={14}>
                  {n} {isSample ? 'example' : 'personal'} {n === 1 ? 'piece' : 'pieces'}
                </T>
              </View>
              {isSample === demo && <Check size={19} color={accent} />}
            </Tap>
          ))}
          <T f="h" size={20}>
            Before you buy it, ask your closet.
          </T>
          <T color={muted} style={{ lineHeight: 22 }}>
            Checks use your wardrobe as soon as you add a piece. Items in the laundry still count as
            similar, but stay out of outfit ideas.
          </T>
          <Action
            icon={Shirt}
            label="Add an owned item"
            on={() => {
              close()
              useMyClothes()
            }}
          />
        </Sheet>
      )}
      {(panel === 'edit' || panel === 'crop') && draft && (
        <Sheet title="Check item details" close={close}>
          <Editor
            startCrop={panel === 'crop'}
            check={draft}
            on={(piece, revised) => {
              const same = check?.piece.id === piece.id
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
      )}
      {(panel === 'pairs' || panel === 'similar') && (
        <Sheet title={panel === 'pairs' ? 'Pairs well with' : 'Similar pieces'} close={close}>
          {list.map(({ piece: p, reason }) => (
            <Tap
              key={p.id}
              label={p.name}
              on={() => detail(p, panel === 'pairs' ? 'match' : 'compare')}
              style={[row, { gap: 14 }]}
            >
              <Thumb p={p} size={58} />
              <View style={{ gap: 4, flex: 1 }}>
                <T f="s">{p.name}</T>
                <T color={muted} style={{ lineHeight: 18 }} size={13}>
                  {reason}
                </T>
              </View>
              <ChevronRight size={17} color={ink} />
            </Tap>
          ))}
        </Sheet>
      )}
      {panel === 'compare' && active && comparison && (
        <Sheet title="Side by side" close={close}>
          <PhotoPair a={candidate} b={active} sample={demo} />
          <T color={muted} style={{ lineHeight: 22 }}>
            {active.laundry
              ? comparison.reason + '. This piece is currently in the laundry.'
              : swappable
                ? swappable.complete
                  ? describeSwap(candidate, active, demo)
                  : 'Try both with the same pieces. Add shoes to complete the look.'
                : comparison.reason +
                  (coverage.complete
                    ? '. We couldn’t verify a swap in these outfits.'
                    : '. Compare the cut and fabric before deciding.')}
          </T>
          {Platform.OS === 'web' && (active.modelId || scannedFind) && (
            <Action
              label={
                scannedFind ? (active.modelId ? 'Compare in 3D' : 'See find in 3D') : 'See yours in 3D'
              }
              icon={Box}
              secondary
              on={() => setPanel('compare3d')}
            />
          )}
          {swappable && (
            <Action
              label={swappable.complete ? 'Compare in an outfit' : 'Compare pairings'}
              icon={Sparkles}
              on={() => showLook(swappable.idea, active)}
            />
          )}
        </Sheet>
      )}
      {panel === 'match' && active && pairing && (
        <Sheet title="Wear them together" close={close}>
          <PhotoPair a={candidate} b={active} sample={demo} />
          <T color={muted}>{pairing.reason}</T>
          {Platform.OS === 'web' && (scannedFind || !!active.modelId) && (
            <Action
              label={
                scannedFind ? (active.modelId ? 'Compare in 3D' : 'See find in 3D') : 'See yours in 3D'
              }
              icon={Box}
              secondary
              on={() => setPanel('match3d')}
            />
          )}
          {selected && (
            <Action
              label="See outfit"
              icon={Sparkles}
              on={() => showLook(selected, decision.alternative)}
            />
          )}
        </Sheet>
      )}
      {panel === 'recentCompare' && recent.length > 1 && (
        <WishlistComparison
          data={data}
          {...(check
            ? { current: asEntry({ ...session, check }, data.shopping ?? []) }
            : {
                onCheck: (entry: ShoppingEntry) => {
                  change(switchCheck(session, entry.piece.id))
                  backToTop()
                },
              })}
          entries={otherChecks.map((o) => asEntry(o, data.shopping ?? []))}
          hidden={obscured}
          basics={basics}
          onPrice={(id, cents) => setSession(changePrice(session, id, cents))}
          close={close}
        />
      )}
      {panel === 'wishlistCompare' && !!otherWishes.length && (
        <WishlistComparison
          data={data}
          current={{
            status: 'wish',
            date: 0,
            ...existing,
            priceCents: checkPrice(session, existing),
            piece: candidate,
            focus,
          }}
          entries={otherWishes}
          hidden={obscured}
          basics={basics}
          close={close}
        />
      )}
      {panel === 'breakdown' && (
        <OutfitBreakdown
          coverage={coverage}
          decision={decision}
          demo={demo}
          comparisonCount={comparisonCount}
          similarCount={similar.length}
          pick={suggestedPick}
          show={showLook}
          close={close}
        />
      )}
      {panel === 'idea' && idea && (
        <ShoppingLook
          idea={idea}
          initial={alternative}
          check={result}
          useOwned={usingOwned}
          sample={demo}
          saved={data.saved}
          wishlisted={existing?.status === 'wish'}
          canWish={canKeepLook}
          onPersonal={() => {
            if (own.length) change({ ...session, samples: false, page: undefined })
            else {
              close()
              pickBasics()
            }
          }}
          onWish={(chosen) => {
            view(chosen)
            setPanel('wish')
          }}
          onSave={saveLook}
          onPlan={(look) => {
            close()
            planLook(look)
          }}
          close={close}
        />
      )}
    </View>
  )
}
function More({ on, label }: { on: () => void; label: string }) {
  return (
    <Tap label={label} on={on} style={[row, { gap: 6, paddingVertical: 3 }]}>
      <T f="m" size={14}>
        View all
      </T>
      <ArrowRight size={16} color={ink} strokeWidth={1.7} />
    </Tap>
  )
}
