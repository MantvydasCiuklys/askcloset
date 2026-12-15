import React, { useEffect, useMemo, useState, useRef } from 'react'
import { View, Image, Modal, ActivityIndicator, useWindowDimensions, TextInput } from 'react-native'
import {
  ArrowRight,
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
  History,
  CircleMinus,
  Columns2,
  Trash2,
} from 'lucide-react-native'
import { isPersonal, type Piece, type Data, type Look } from './stylist'
import { checkPurchase, examples, type Idea } from './purchase'
import { capture, type Capture } from './capture'
import { upload } from './service'
import { Editor } from './Forms'
import { ShoppingLook } from './ShoppingLook'
import { WishlistComparison } from './WishlistComparison'
import { OutfitBreakdown } from './OutfitBreakdown'
import { Comparison } from './Comparison'
import { RecordSheet } from './ShoppingLog'
import { productLink, type ShoppingEntry } from './journal'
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
  font,
} from './ui'

import {
  openCheck,
  orderedChecks,
  switchCheck,
  forgetChecks,
  changePrice,
  asEntry,
  type Session,
} from './checks'
import * as Crypto from 'expo-crypto'
import { ChooseGarment, CheckedPhoto, QuickMatches, PhotoDetail } from './ShopPhoto'
import { PhotoDrop } from './PhotoDrop'
import { RecentChecks, CheckPrompt } from './ShoppingHeader'
type Props = {
  data: Data
  session: Session
  obscured: boolean
  backToTop: () => void
  setSession: React.Dispatch<React.SetStateAction<Session>>
  onBuy: (p: Piece, purchase: ShoppingEntry) => void
  record: (entry: ShoppingEntry) => void
  saveLook: (look: Look) => void
  planLook: (look: Look) => void
  openJournal: () => void
  add: () => void
  basics: () => void
}
type Panel =
  | 'edit'
  | 'crop'
  | 'scope'
  | 'pairs'
  | 'similar'
  | 'idea'
  | 'compare'
  | 'match'
  | 'wish'
  | 'skipped'
  | 'link'
  | 'store'
  | 'breakdown'
  | 'wishlistCompare'
  | 'recentCompare'
  | 'selectGarment'
  | 'clear'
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
function PhotoPair({ a, b }: { a: Piece; b: Piece }) {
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
            {i ? (p.template ? 'Basic · Reference image' : 'In wardrobe') : 'Under consideration'}
          </T>
          <T f="s" size={16}>
            {p.name}
          </T>
          <T color={muted} size={14}>
            {[p.color, p.material, p.style].filter(Boolean).join(' · ')}
          </T>
        </View>
      ))}
    </View>
  )
}

export function Shopping({
  data,
  session,
  obscured,
  backToTop,
  setSession,
  onBuy,
  add,
  basics,
  record,
  openJournal,
  saveLook,
  planLook,
}: Props) {
  const { width: w } = useWindowDimensions()
  const small = w < 640,
    stack = w < 920,
    compact = w < 1110
  const { check, index, focus = 'color' } = session
  const candidate = check?.piece ?? examples[index]
  const recent = orderedChecks(session)
  const otherChecks = session.others ?? []
  const existing = data.shopping?.find((e) => e.piece.id === candidate.id)
  const otherWishes =
    data.shopping?.filter((e) => e.status === 'wish' && e.piece.id !== candidate.id) ?? []
  const [panel, setPanel] = useState<Panel>()
  const [draft, setDraft] = useState<Capture>()
  const [loading, setLoading] = useState<'photo' | 'buy'>()
  const [preview, setPreview] = useState<string>()
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const [error, warn] = useState('')
  const [active, select] = useState<Piece>()
  const [idea, view] = useState<Idea>()
  const [alternative, swap] = useState<Piece>()
  const [usingOwned, setOwned] = useState(false)
  const [link, setLink] = useState('')
  const [draftUrl, setDraftUrl] = useState<string>()
  const own = data.items.filter(isPersonal)
  const samples = data.items.filter((p) => !isPersonal(p))
  // Never silently compare a real find with the demo user's clothes.
  const demo = !!samples.length && (session.samples ?? (!check && !own.length))
  const wardrobe = demo ? samples : own
  const result = useMemo(
    () =>
      checkPurchase(
        candidate,
        data,
        data.items.filter((p) => isPersonal(p) !== demo),
      ),
    [candidate, data, demo],
  )
  const { similar, pairs, ideas, coverage } = result
  const recordedLook = existing?.look
  const savedIdea = recordedLook && result.restore(recordedLook)
  const suggested = check?.piece.tagSuggestion
  // A real purchase may only create a saved outfit with personal clothes.
  const canKeepLook = check ? !demo : demo
  const wishIdea = canKeepLook ? idea : undefined
  const decision = useMemo(() => result.decision(focus), [result, focus])
  const preferredPage = savedIdea && ideas.findIndex((i) => i.occasion === savedIdea.occasion)
  const page = (session.page ?? Math.max(0, preferredPage ?? 0)) % Math.max(1, ideas.length)
  const current = ideas[page]
  const replacement =
    current && decision.alternative && result.canSwap(current, decision.alternative)
      ? decision.alternative
      : coverage.rows[page]?.alternatives[0]
  const thumbCount = small ? (w < 370 ? 4 : 5) : compact ? 6 : 7
  const lastThumb = pairs.length > thumbCount ? thumbCount - 1 : thumbCount
  const count = wardrobe.length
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
    change({
      index: (n + examples.length) % examples.length,
      samples: session.samples,
      others: session.others,
    })
  }
  function startPhoto() {
    if (!mounted.current) return
    close()
    warn('')
    backToTop()
    setLoading('photo')
  }
  function showPhoto(shot: Capture, url?: string) {
    setPreview(undefined)
    setLoading(undefined)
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
  async function pick(camera: boolean, url?: string) {
    warn('')
    try {
      const shot = await capture(camera, startPhoto, setPreview, true)
      if (shot && mounted.current) showPhoto(shot, url)
    } catch (e) {
      if (!mounted.current) return
      setLoading(undefined)
      setPreview(undefined)
      close()
      warn(
        e instanceof Error && e.message.startsWith('Allow camera')
          ? e.message
          : 'Couldn’t open that photo. Try a JPEG or PNG.',
      )
    }
  }
  const verdict = demo || !count ? undefined : decision.verdict
  async function buy() {
    const photo = check?.piece.photo
    if (!photo) return
    try {
      setLoading('buy')
      const piece = { ...check.piece, photo: photo.startsWith('data:') ? await upload(photo) : photo }
      discard()
      onBuy(piece, {
        priceCents: existing ? existing.priceCents : session.priceCents,
        ...existing,
        piece,
        status: 'bought',
        date: Date.now(),
        url: existing ? existing.url : session.url,
        verdict,
        focus,
        look: savedIdea && !demo ? recordedLook : undefined,
      })
    } catch {
      warn('Couldn’t save this item. Your check is still here. Please try again.')
    } finally {
      setLoading(undefined)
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
  const selected = panel === 'match' && active ? result.withMatch(active) : undefined
  const comparison = active && similar.find((s) => s.piece.id === active.id)
  const pairing = active && pairs.find((s) => s.piece.id === active.id)
  const swappable = active && panel === 'compare' && ideas.find((i) => result.canSwap(i, active))
  const useMyClothes = () => {
    add()
  }
  const edit = (startCrop = false) => {
    setDraft(check)
    setDraftUrl(session.url)
    setPanel(startCrop === true ? 'crop' : 'edit')
  }
  const prompt = !count
    ? check
      ? 'Your store photo stays here while you add clothes.'
      : 'Add your own pieces to try this look.'
    : decision.explanation
  const sharedLink = session.shared ?? link
  const url = productLink(sharedLink)
  const otherPieces = check?.outfit?.length
    ? () => {
        setDraft(check)
        setDraftUrl(session.url)
        setPanel('selectGarment')
      }
    : undefined
  const selector = check ? (
    <CheckedPhoto
      shot={check}
      saved={existing?.status === 'wish'}
      inspect={() => setPanel('store')}
      edit={edit}
      discard={discard}
    />
  ) : (
    <View style={[row, { gap: small ? 4 : 9 }]}>
      {w >= 375 && (
        <T f="m" color={muted} size={small ? 12 : 14} style={{ marginRight: 3 }}>
          {small ? (w >= 410 ? 'Examples' : 'Try') : 'Try an example'}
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
              width: small ? (w < 390 ? 29 : 35) : 46,
              height: small ? (w < 365 ? 33 : 39) : 46,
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
  const header = (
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
        on={() => {
          setLink('')
          setPanel('link')
        }}
      />
    </View>
  )
  return (
    <View>
      <PhotoDrop
        enabled={!obscured && !loading && !panel && session.shared === undefined}
        onStart={startPhoto}
        preview={setPreview}
        onPhoto={showPhoto}
        onError={(message) => {
          warn(message)
          setLoading(undefined)
          setPreview(undefined)
          backToTop()
        }}
      />
      {!loading && (
        <View style={{ marginBottom: small ? 13 : 19 }}>
          {!check ? (
            <CheckPrompt actions={header} />
          ) : (
            <View
              style={[
                spread,
                {
                  flexDirection: stack ? 'column' : 'row',
                  alignItems: stack ? 'stretch' : 'center',
                  gap: small ? 13 : 18,
                },
              ]}
            >
              {!stack && selector}
              <View style={{ gap: 8 }}>
                {header}
                {!otherChecks.length && !!count && (
                  <View style={[row, { gap: 7, alignSelf: small ? 'center' : 'flex-start' }]}>
                    <Columns2 size={15} color={accent} />
                    <T color={muted} size={13}>
                      Check a second photo to compare.
                    </T>
                  </View>
                )}
              </View>
            </View>
          )}
        </View>
      )}
      {!!error && (
        <T color="#904530" style={{ marginBottom: 14 }}>
          {error}
        </T>
      )}
      {loading === 'buy' ? (
        <Modal transparent onRequestClose={() => {}}>
          <View style={[center, { flex: 1, backgroundColor: 'rgba(30,26,38,.36)' }]}>
            <View
              style={[row, { padding: 20, borderRadius: 18, gap: 12, backgroundColor: 'white' }]}
              accessibilityLiveRegion="polite"
            >
              <ActivityIndicator color={accent} />
              <T f="m">Adding to wardrobe…</T>
            </View>
          </View>
        </Modal>
      ) : loading === 'photo' ? (
        <View
          style={[
            center,
            { gap: 18, borderRadius: 24, backgroundColor: lilac, height: small ? 340 : 422 },
          ]}
          accessibilityLiveRegion="polite"
        >
          {preview && (
            <Image
              source={{ uri: preview }}
              resizeMode="contain"
              style={{ width: '70%', height: small ? 164 : 216, borderRadius: 14 }}
            />
          )}
          <View style={[row, { gap: 11 }]}>
            <ActivityIndicator color={accent} />
            <T f="h" size={small ? 21 : 25}>
              {own.length ? 'Checking your wardrobe…' : 'Identifying this piece…'}
            </T>
          </View>
        </View>
      ) : (
        <>
          {!!otherChecks.length && (
            <RecentChecks
              checks={recent}
              active={candidate.id}
              select={(id) => change(switchCheck(session, id))}
              clear={() => setPanel('clear')}
              compare={() => setPanel('recentCompare')}
            />
          )}
          {(!check || stack) && (
            <View
              style={[
                spread,
                {
                  gap: small ? 6 : 14,
                  flexWrap: 'wrap',
                  marginBottom: small ? 14 : 18,
                },
              ]}
            >
              {selector}
              {!check && source}
            </View>
          )}
          {check &&
            (!!count ? (
              <QuickMatches
                scope={source}
                choose={otherPieces}
                hasCategory={wardrobe.some((p) => p.category === candidate.category)}
                similar={similar.length}
                pairs={pairs.length}
                looks={coverage.complete}
                show={(part) => setPanel(part)}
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
                {source}
              </View>
            ))}
          {check && suggested && (
            <View
              style={[
                row,
                {
                  gap: 10,
                  backgroundColor: '#fff5e4',
                  borderRadius: 14,
                  padding: 13,
                  marginBottom: 14,
                  flexWrap: 'wrap',
                },
              ]}
            >
              <T f="m" size={14} color="#714712">
                Which piece did you photograph?
              </T>
              <View style={[row, { gap: 8, flexWrap: 'wrap' }]}>
                {[candidate, suggested].map((tag) => (
                  <Tap
                    key={tag.category}
                    label={'Confirm ' + tag.name}
                    on={() => {
                      const piece = {
                        ...candidate,
                        name: tag.name,
                        category: tag.category,
                        tagSuggestion: undefined,
                      }
                      change({ ...session, check: { ...check, piece }, focus: 'color', page: 0 })
                    }}
                    style={{
                      backgroundColor: 'white',
                      paddingVertical: 8,
                      paddingHorizontal: 13,
                      borderRadius: 17,
                    }}
                  >
                    <T f="s" size={14}>
                      {tag.name}
                    </T>
                  </Tap>
                ))}
                <Tap label="Correct details" on={edit} style={{ padding: 7 }}>
                  <T f="m" size={14} color={accent}>
                    Edit details
                  </T>
                </Tap>
              </View>
            </View>
          )}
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
            inspectSimilar={() => {
              if (similar[0]) detail(similar[0].piece, 'compare')
            }}
            show={showLook}
            inspect={() => setPanel('store')}
            add={useMyClothes}
            basics={basics}
            empty={!count}
            similar={!current ? similar[0]?.piece : undefined}
          />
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
                        Your saved outfit is unavailable. Check the laundry or choose another
                        combination.
                      </T>
                    ))}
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
                  {!demo && !count && (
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
                      on={() => change({ ...session, samples: true, page: 0 })}
                      style={{ alignSelf: 'flex-start', paddingVertical: 4 }}
                    >
                      <T color={accent} size={14} f="s">
                        Try a sample closet →
                      </T>
                    </Tap>
                  )}
                  {!demo && !!count && decision.verdict === 'Need more information' && (
                    <Tap
                      label="Add clothes to compare"
                      on={useMyClothes}
                      style={{ alignSelf: 'flex-start', paddingVertical: 4 }}
                    >
                      <T color={accent} size={14} f="s">
                        Add clothes to compare →
                      </T>
                    </Tap>
                  )}
                </View>
              </View>
              <View style={[row, { gap: 8, flexWrap: 'wrap' }]}>
                <Action
                  secondary
                  icon={Bookmark}
                  label={existing?.status === 'wish' ? 'Wishlisted' : 'Wishlist'}
                  on={() => setPanel('wish')}
                  style={{ height: 44, paddingHorizontal: 14, flex: small ? 1 : undefined }}
                />
                <Action
                  secondary
                  icon={CircleMinus}
                  label={existing?.status === 'skipped' ? 'Skipped' : 'Skip'}
                  on={() => setPanel('skipped')}
                  style={{ height: 44, paddingHorizontal: 14, flex: small ? 1 : undefined }}
                />
                <Round
                  icon={History}
                  label="Shopping history and wishlist"
                  size={44}
                  style={{ borderRadius: 14 }}
                  on={openJournal}
                />
                {check && !small && (
                  <Action
                    icon={Plus}
                    label="Add to wardrobe"
                    on={buy}
                    style={{ height: 44, paddingHorizontal: 15 }}
                  />
                )}
              </View>
            </View>
            {check && small && (
              <View style={[row, { gap: 10 }]}>
                {small && (
                  <Action label="Add to wardrobe" icon={Plus} on={buy} style={{ flex: 1, height: 43 }} />
                )}
                <Tap label="Discard" on={discard} style={{ padding: 7 }}>
                  <T size={14} color={muted}>
                    Discard
                  </T>
                </Tap>
              </View>
            )}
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
                    <Counter n={similar.length} />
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
                    {wardrobe.some((p) => p.category === candidate.category)
                      ? 'No close match found in ' + (demo ? 'the sample wardrobe.' : 'your wardrobe.')
                      : 'Add one of your own pieces in this category to check for duplicates.'}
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
      {(panel === 'link' || session.shared !== undefined) && (
        <Sheet title="Check a product link" close={close}>
          <T color={muted} style={{ lineHeight: 22 }}>
            Paste the store link and choose a screenshot of the exact item and color. The link stays with
            the item if you save it.
          </T>
          <TextInput
            value={sharedLink}
            onChangeText={(value) => {
              if (session.shared !== undefined) setSession({ ...session, shared: value })
              else setLink(value)
            }}
            keyboardType="url"
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Product link"
            placeholder="https://…"
            placeholderTextColor={muted}
            style={{
              borderRadius: 13,
              borderColor: line,
              borderWidth: 1,
              height: 49,
              paddingHorizontal: 14,
              fontFamily: font.r,
              fontSize: 16,
              color: ink,
            }}
          />
          {!!sharedLink && !url && (
            <T color="#904530" size={14}>
              Enter a full link starting with https:// or http://.
            </T>
          )}
          <Action
            label="Choose product screenshot"
            icon={Upload}
            disabled={!url}
            on={() => pick(false, url)}
          />
        </Sheet>
      )}
      {(panel === 'wish' || panel === 'skipped') && (
        <RecordSheet
          piece={candidate}
          status={panel}
          verdict={verdict}
          focus={focus}
          outfit={panel === 'wish' ? wishIdea?.occasion : undefined}
          existing={existing}
          initialUrl={existing ? existing.url : session.url}
          initialPrice={session.priceCents}
          close={close}
          save={(entry) => {
            record({
              ...entry,
              look:
                panel === 'wish' && wishIdea
                  ? { ids: wishIdea.items.map((p) => p.id), occasion: wishIdea.occasion }
                  : existing?.look,
            })
            change({
              ...session,
              check: check ? { piece: entry.piece, original: entry.piece.photo ?? '' } : undefined,
              url: entry.url,
              priceCents: undefined,
            })
          }}
        />
      )}
      {panel === 'clear' && (
        <Sheet title="Clear recent photos?" close={close}>
          <T color={muted} style={{ lineHeight: 22 }}>
            Unsaved checks and edits will be lost. Your wishlist, history and wardrobe will stay as they
            are.
          </T>
          <Action
            label="Clear photos"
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
                setSession({ ...session, samples: !!isSample, page: 0 })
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
          <PhotoPair a={candidate} b={active} />
          <T color={muted} style={{ lineHeight: 22 }}>
            {comparison.reason}.{' '}
            {active.laundry
              ? 'Your piece is currently in the laundry.'
              : swappable
                ? 'See how each looks with the same outfit.'
                : 'Compare the cut and fabric before deciding.'}
          </T>
          {swappable && (
            <Action
              label="Compare in an outfit"
              icon={Sparkles}
              on={() => showLook(swappable, active)}
            />
          )}
        </Sheet>
      )}
      {panel === 'match' && active && pairing && (
        <Sheet title="Wear them together" close={close}>
          <PhotoPair a={candidate} b={active} />
          <T color={muted}>{pairing.reason}</T>
          {selected && (
            <Action
              label="See outfit"
              icon={Sparkles}
              on={() => showLook(selected, decision.alternative)}
            />
          )}
        </Sheet>
      )}
      {panel === 'recentCompare' && check && !!otherChecks.length && (
        <WishlistComparison
          data={data}
          current={asEntry({ ...session, check }, data.shopping ?? [])}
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
            priceCents: session.priceCents,
            ...existing,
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
          comparisonCount={wardrobe.filter((p) => p.category === candidate.category).length}
          similarCount={similar.length}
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
