import React, { useEffect, useRef, useState } from 'react'
import {
  Platform,
  AppState,
  Linking,
  View,
  ScrollView,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { useFonts } from 'expo-font'
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular'
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium'
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold'
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold'
import { Lora_400Regular } from '@expo-google-fonts/lora/400Regular'
import { Lora_400Regular_Italic } from '@expo-google-fonts/lora/400Regular_Italic'
import { Brand } from './Brand'
import type { Account } from './account'
import {
  ShoppingBag,
  UserRound,
  Camera,
  CalendarDays,
  CalendarPlus,
  ChevronDown,
  ChevronRight,
  Heart,
  Plus,
  Shirt,
  Sparkles,
  Sun,
  Trash2,
  Pencil,
  WashingMachine,
  Repeat2,
} from 'lucide-react-native'
import {
  Tap,
  T,
  Photo,
  Action,
  Round,
  Sheet,
  Stars,
  Sky,
  Choice,
  row,
  spread,
  center,
  ink,
  muted,
  accent,
  tile,
  line,
  paper,
  lilac,
} from './ui'
import {
  Data,
  isPersonal,
  Piece,
  Style,
  Look,
  styles,
  occasions,
  keyFor,
  localDate,
  makeLook,
  recommend,
  partOf,
  removePieces,
  stylingItems,
  wardrobeHint,
} from './stylist'
import {
  load,
  prepareAccount,
  previousDevice,
  transferDevice,
  persist,
  retrySync,
  reloadCloud,
  hasPendingSync,
  SaveError,
  deletePhoto,
  weatherAt,
  refine,
} from './service'
import { DailyCard, Collage } from './Outfit'
import { outfitSignature } from './dailyRanking'
import { Clothes, Saved, Planner, Calendar, Empty } from './Collection'
import { WardrobeStart } from './WardrobeStart'
import { Basics } from './BasicsPicker'
import { applyImport } from './basicPhotos'
import { Editor, WeatherForm, Profile } from './Forms'

import { Shopping } from './Shopping'
import { forgetChecks, personalChecks, resumeSaved, type Session } from './checks'
import { Journal } from './ShoppingLog'
import { sharedProductLink, upsertEntry, type ShoppingEntry } from './journal'
import { examples } from './purchase'

const routes = {
  Shopping: ShoppingBag,
  Today: Sun,
  Wardrobe: Shirt,
  Saved: Heart,
  Planner: CalendarDays,
}
type Tab = keyof typeof routes
type ModalName =
  | 'look'
  | 'occasion'
  | 'style'
  | 'plan'
  | 'profile'
  | 'item'
  | 'weather'
  | 'edit'
  | 'delete'
  | 'reset'
  | 'swap'
  | 'add'
  | 'scan'
  | 'outfitScan'
  | 'basics'
  | 'replace'
const fonts = {
  Regular: DMSans_400Regular,
  Medium: DMSans_500Medium,
  Semi: DMSans_600SemiBold,
  Bold: DMSans_700Bold,
  Editorial: Lora_400Regular,
  Italic: Lora_400Regular_Italic,
}

export default function App() {
  const [fontsReady, err] = useFonts(fonts)
  const [initial, setInitial] = useState<Data>()
  const [account, setAccount] = useState<Account>()
  const [device, setDevice] = useState<string>()
  const [decided, setDecided] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let active = true
    prepareAccount()
      .then(async (access) => {
        const previous = !decided && access.kind === 'member' ? await previousDevice() : null
        if (!active) return
        setAccount(access)
        if (previous) {
          setDevice(previous)
          return
        }
        const data = await load()
        if (active) setInitial(data)
      })
      .catch(() => {
        if (active) setUnavailable(true)
      })
    return () => {
      active = false
    }
  }, [attempt, decided])
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {(fontsReady || err) && device && account?.kind === 'member' ? (
        <Transfer
          account={account}
          device={device}
          proceed={() => {
            setDevice(undefined)
            setDecided(true)
          }}
        />
      ) : (fontsReady || err) && initial && account ? (
        <Home initial={initial} account={account} />
      ) : (
        <View
          style={[center, { flex: 1, gap: 24, backgroundColor: paper }]}
          accessibilityLabel="Loading AskCloset"
        >
          <Brand width={202} />
          {unavailable && (fontsReady || err) ? (
            <View style={[center, { gap: 16, maxWidth: 370, padding: 22 }]}>
              <T f="h" size={24} style={{ textAlign: 'center' }}>
                Couldn’t load your closet
              </T>
              <T color={muted} style={{ textAlign: 'center', lineHeight: 22 }}>
                Check your connection and allow storage on this device. Your saved wardrobe will stay in
                place.
              </T>
              <Action
                label="Try again"
                on={() => {
                  setUnavailable(false)
                  retry((n) => n + 1)
                }}
              />
            </View>
          ) : (
            <ActivityIndicator color={accent} />
          )}
        </View>
      )}
    </SafeAreaProvider>
  )
}

function Transfer({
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
        <Action label="Continue without transferring" secondary disabled={busy} on={proceed} />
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

function Home({ initial, account }: { initial: Data; account: Account }) {
  const [data, setData] = useState(initial)
  const [style, setStyle] = useState<Style>(data.preference)
  const [pin, setPin] = useState<string>()
  const [kept, setKept] = useState<string[]>([])
  const stylingRequest = useRef(0)
  const [looks, setLooks] = useState<Look[]>(() => recommend(data, style, undefined, 0))
  const [index, setIndex] = useState(0)
  const [tab, setTab] = useState<Tab>('Shopping')
  const [browseSamples, setBrowseSamples] = useState(false)
  const [session, setSession] = useState<Session>({ index: 0 })
  const [savedPage, setSavedPage] = useState<'Outfits' | 'Shopping'>('Outfits')
  const entries = data.shopping ?? []
  const [modal, open] = useState<ModalName>()
  const [item, select] = useState<Piece>()
  const [detail, setDetail] = useState<Look>()
  const [date, setDate] = useState(localDate())
  const [banner, message] = useState('')
  const [signOutFailed, setSignOutFailed] = useState(false)
  const [issue, setIssue] = useState<'local' | 'sync' | 'retrying' | 'conflict'>()
  const saveAttempt = useRef(0)
  const [generating, setGenerating] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const scroller = useRef<ScrollView>(null)
  const round = useRef(0)
  const { width: w } = useWindowDimensions()
  const mobile = w < 940,
    small = w < 600
  const side = small ? 17 : w < 1020 ? 32 : w < 1300 ? 50 : 68
  const frame = {
    maxWidth: 1216 + side * 2,
    width: '100%' as const,
    paddingHorizontal: side,
    alignSelf: 'center' as const,
  }
  const look = looks[index]
  const current = detail ?? look
  const personal = data.items.filter(isPersonal)
  const samples = data.items.filter((p) => !isPersonal(p))
  const viewingSamples = !!samples.length && (browseSamples || !personal.length)
  const collection = viewingSamples ? samples : personal
  const todayItems = stylingItems(data.items, pin ?? look?.ids[0])
  const todaySamples = !!todayItems.length && !isPersonal(todayItems[0])
  const hint = !todaySamples && wardrobeHint(todayItems, pin ? [pin, ...kept] : kept)
  const swapPool = item
    ? stylingItems(data.items, item.id).filter(
        (p) => !p.laundry && p.category === item.category && p.id !== item.id,
      )
    : []
  const close = () => open(undefined)
  function notify(s: string) {
    clearTimeout(timer.current)
    message(s)
    timer.current = setTimeout(() => message(''), 2600)
  }
  async function store(next: Data, retry = false) {
    const current = ++saveAttempt.current
    try {
      if (retry) {
        setIssue('retrying')
        await retrySync(next)
      } else {
        await persist(next)
      }
      if (current === saveAttempt.current) setIssue(undefined)
      return current === saveAttempt.current && !hasPendingSync()
    } catch (error) {
      if (current === saveAttempt.current) setIssue(error instanceof SaveError ? error.kind : 'local')
      return false
    }
  }
  useEffect(() => {
    if (hasPendingSync()) void store(initial, true)
  }, [initial])
  useEffect(() => {
    if (issue !== 'sync') return
    const reconnect = () => {
      void store(data, true)
    }
    if (Platform.OS === 'web') {
      window.addEventListener('online', reconnect)
      return () => window.removeEventListener('online', reconnect)
    }
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') reconnect()
    })
    return () => sub.remove()
  }, [issue, data])
  function change(next: Data, removedPhotos: string[] = []) {
    setData(next)
    // A conflicting edit must not delete photos still used by the cloud copy.
    void store(next).then((committed) => {
      if (account.kind === 'member' && !committed) return
      for (const id of removedPhotos)
        deletePhoto(id).catch(() => notify('Could not delete the stored photo'))
    })
  }
  function go(t: Tab) {
    cancelStyling()
    close()
    setTab(t)
    setDetail(undefined)
    scroller.current?.scrollTo({ y: 0, animated: false })
  }
  useEffect(() => {
    function receive(query: string) {
      const shared = sharedProductLink(query)
      if (!shared) return
      setSession((prev) => ({ ...prev, shared }))
      go('Shopping')
    }
    if (Platform.OS === 'web') {
      if (
        new URLSearchParams(window.location.search).has('url') ||
        new URLSearchParams(window.location.search).has('text')
      ) {
        receive(window.location.search)
        window.history.replaceState(null, '', window.location.pathname)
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
  // A slow response may refer to a different outfit, a previous selection
  // or a wardrobe the shopper has since edited.
  function cancelStyling() {
    stylingRequest.current++
    setGenerating(false)
  }
  function refresh(d: Data, sty: Style, id: string | undefined, keep = kept) {
    cancelStyling()
    round.current = 0
    const available = stylingItems(d.items, id ?? keep[0])
    let valid = keep.filter((key) => available.some((p) => p.id === key && !p.laundry))
    let choices = recommend(d, sty, id, 0, undefined, valid)
    // An edit can change a garment's category, making a pair impossible.
    if (!choices.length && valid.length) {
      valid = []
      choices = recommend(d, sty, id, 0)
    }
    setKept(valid)
    setLooks(choices)
    setStyle(sty)
    setPin(id)
    setIndex(0)
    setDetail(undefined)
    close()
  }
  function alternatives(choices: Look[], fixed: string | undefined, keep: string[]) {
    const required = new Set(fixed ? [fixed, ...keep] : keep)
    const signature = (l: Look) => outfitSignature(partOf(data.items, l), required)
    const current = signature(look)
    return choices.filter((l) => signature(l) !== current)
  }
  function choosePieces(next: string[], fixed: string | undefined) {
    if (!look) return
    cancelStyling()
    const choices = recommend(data, style, fixed, 0, undefined, next)
    if (!choices.length) return notify('Try a different combination of pieces.')
    round.current = 0
    setKept(next)
    setPin(fixed)
    // Keep the current outfit on screen while the user picks more pieces.
    // Releasing the last sample pin restores their own wardrobe.
    if (todaySamples && personal.length && !fixed && !next.length) {
      setLooks(choices)
      setIndex(0)
    } else {
      const other = alternatives(choices, fixed, next).slice(0, 4)
      const currentIndex = Math.min(index, other.length)
      other.splice(currentIndex, 0, look)
      setLooks(other)
      setIndex(currentIndex)
    }
  }
  async function generate() {
    if (!look || generating) return
    const request = ++stylingRequest.current
    const options = recommend(data, style, pin, ++round.current, undefined, kept)
    const choices = alternatives(options, pin, kept)
    if (!choices.length)
      return notify(
        kept.length || pin
          ? 'Try unlocking a piece for more options.'
          : 'Add more pieces to unlock new combinations',
      )
    setGenerating(true)
    const picks = await refine(data, style, choices).catch(() => choices)
    if (stylingRequest.current !== request) return
    setGenerating(false)
    setLooks(data.ratings[keyFor(look)] < 0 ? picks : [...picks.slice(0, 4), look])
    setIndex(0)
    if (mobile) scroller.current?.scrollTo({ y: 0, animated: true })
  }
  useEffect(() => {
    let active = true
    const city = data.weather.city
    if (city && Date.now() - (data.weather.updated ?? 0) > 3600000) {
      weatherAt(city)
        .then((weather) => {
          if (!active) return
          const next = { ...data, weather }
          change(next)
          refresh(next, style, pin)
        })
        .catch(() => {
          if (active) notify('Showing the last weather update')
        })
    }
    return () => {
      active = false
    }
  }, [data, style, pin, kept])
  function toggle(l: Look) {
    const saved = data.saved.filter((s) => keyFor(s) !== keyFor(l))
    const add = saved.length === data.saved.length
    change({ ...data, saved: add ? [l, ...saved] : saved })
    if (add) setSavedPage('Outfits')
    notify(add ? 'Outfit saved' : 'Removed from saved')
  }
  function rate(n: number) {
    cancelStyling()
    const key = keyFor(look),
      ratings = { ...data.ratings }
    if (ratings[key] === n) delete ratings[key]
    else ratings[key] = n
    change({ ...data, ratings })
    notify(ratings[key] ? 'Your next picks will reflect this' : 'Feedback removed')
  }
  function inspect(p: Piece) {
    select(p)
    open('item')
  }
  function inspectLook(l: Look) {
    setDetail(l)
    open('look')
  }
  function updateShopping(shopping: ShoppingEntry[]) {
    const removed = entries.filter((e) => !shopping.some((next) => next.piece.id === e.piece.id))
    if (removed.length)
      setSession((s) =>
        forgetChecks(
          s,
          removed.map((e) => e.piece.id),
        ),
      )
    const removedPhotos: string[] = []
    for (const { piece } of removed) {
      if (
        piece.photo &&
        ![...data.items, ...shopping.map((e) => e.piece)].some((p) => p.photo === piece.photo)
      )
        removedPhotos.push(piece.photo)
    }
    change({ ...data, shopping }, removedPhotos)
  }
  function reopen(entry: ShoppingEntry) {
    const index = examples.findIndex((p) => p.id === entry.piece.id)
    if (index < 0 && !entry.piece.photo) return notify('Photo unavailable')
    setSession((s) => resumeSaved(s, entry, index))
    go('Shopping')
  }
  function addBatch(pieces: Piece[]) {
    const { items, added } = applyImport(data.items, pieces)
    const next = { ...data, items }
    change(next)
    setBrowseSamples(false)
    refresh(next, style, personal.some((p) => p.id === pin) ? pin : undefined, todaySamples ? [] : kept)
    setSession(personalChecks)
    notify(
      added < pieces.length
        ? (added ? added + ' added · ' : '') + (pieces.length - added) + ' updated'
        : pieces.length === 1
          ? 'Added to wardrobe'
          : pieces.length + ' pieces added to wardrobe',
    )
  }
  function editItem(p: Piece, purchase?: ShoppingEntry) {
    const exists = data.items.some((x) => x.id === p.id)
    const items = exists ? data.items.map((x) => (x.id === p.id ? p : x)) : [p, ...data.items]
    // The shopping check has already revalidated the chosen look against the
    // current closet. Keep the exact IDs when the saved find becomes owned.
    const picked = purchase?.look
    const pieces = picked && partOf(items, picked)
    const boughtLook =
      picked &&
      pieces &&
      pieces.length === picked.ids.length &&
      pieces.every((x) => isPersonal(x) && !x.laundry)
        ? { ...makeLook(pieces, picked.occasion), title: p.name }
        : undefined
    const next = {
      ...data,
      items,
      saved: boughtLook
        ? [boughtLook, ...data.saved.filter((s) => keyFor(s) !== keyFor(boughtLook))]
        : data.saved,
      shopping: purchase
        ? upsertEntry(entries, purchase)
        : entries.map((e) => (e.piece.id === p.id ? { ...e, piece: p } : e)),
    }
    change(next)
    if (!exists) setBrowseSamples(false)
    refresh(
      next,
      style,
      (p.laundry && pin === p.id) || (!exists && !personal.some((x) => x.id === pin)) ? undefined : pin,
      !exists && todaySamples ? [] : kept,
    )
    if (boughtLook) setSavedPage('Outfits')
    notify(exists ? 'Item updated' : boughtLook ? 'Item added and outfit saved' : 'Added to wardrobe')
    if (!exists && !purchase) setSession(personalChecks)
    if (!exists && (purchase || !session.check || tab !== 'Shopping')) inspect(p)
  }
  function remove(ids: string[]) {
    setSession((s) => forgetChecks(s, ids))
    const next = removePieces(data, ids)
    next.shopping = entries.filter((e) => !ids.includes(e.piece.id))
    const removedPhotos = data.items.flatMap((p) => (p.photo && ids.includes(p.id) ? [p.photo] : []))
    change(next, removedPhotos)
    refresh(next, style, pin && !ids.includes(pin) ? pin : undefined)
    notify(ids.length === 1 ? 'Item removed' : 'Sample wardrobe cleared')
  }
  const nav = (
    <View
      style={[
        row,
        mobile
          ? { justifyContent: 'space-evenly', height: 65, borderTopWidth: 1, borderTopColor: line }
          : { gap: w < 980 ? 13 : w < 1100 ? 16 : 29, height: '100%' },
      ]}
    >
      {(Object.keys(routes) as Tab[]).map((t) => {
        const I = routes[t],
          active = t === tab,
          c = active ? accent : muted
        return (
          <Tap
            key={t}
            selected={active}
            on={() => go(t)}
            label={t}
            style={[
              center,
              {
                flexDirection: mobile ? 'column' : 'row',
                gap: mobile ? 4 : 8,
                flex: mobile ? 1 : undefined,
                height: '100%',
                paddingHorizontal: 2,
              },
            ]}
          >
            <I
              size={mobile ? 21 : 19}
              color={c}
              strokeWidth={active ? 2 : 1.75}
              fill={active && t === 'Saved' ? accent : 'none'}
            />
            <T color={c} size={mobile ? 11.5 : 15} f={active ? 's' : 'm'}>
              {t}
            </T>
            {active && !mobile && (
              <View
                style={{
                  position: 'absolute',
                  height: 2.5,
                  borderRadius: 2,
                  backgroundColor: accent,
                  bottom: 0,
                  left: 0,
                  right: 0,
                }}
              />
            )}
          </Tap>
        )
      })}
    </View>
  )
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const weather = (
    <Tap label="Change weather" on={() => open('weather')} style={[row, { gap: small ? 6 : 11 }]}>
      <Sky weather={data.weather} size={small ? 29 : 38} />
      <T size={small ? 16 : 19} f="s">
        {data.weather.temp}°C
      </T>
      {!small && (
        <>
          <View style={{ height: 19, width: 1, backgroundColor: '#dbdade', marginHorizontal: 3 }} />
          <T color="#57575c" size={15}>
            {data.weather.condition}
          </T>
        </>
      )}
      <ChevronDown size={16} color={muted} />
    </Tap>
  )
  const add = () => open('add')
  const pickBasics = () => open('basics')
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: paper }}>
      <View style={{ borderBottomWidth: 1, borderColor: line }}>
        <View style={[frame, spread, { height: mobile ? 66 : 76 }]}>
          <View style={mobile ? {} : { flex: 1, alignItems: 'flex-start' }}>
            <Tap label="AskCloset home" on={() => go('Shopping')} style={[center, { minHeight: 44 }]}>
              <Brand width={small ? Math.max(108, Math.min(156, w - 204)) : w < 1050 ? 168 : 184} />
            </Tap>
          </View>
          {!mobile && nav}
          <View
            style={[row, { flex: 1, justifyContent: 'flex-end', gap: w < 380 ? 9 : w < 1050 ? 13 : 22 }]}
          >
            <Action
              icon={Plus}
              label="Add item"
              on={add}
              style={{
                height: mobile ? 37 : 42,
                paddingHorizontal: w < 380 ? 9 : mobile ? 14 : 19,
                borderRadius: 30,
                gap: 6,
              }}
            />
            <Tap
              label="Profile and preferences"
              on={() => open('profile')}
              style={{
                width: mobile ? 35 : 41,
                height: mobile ? 35 : 41,
                borderRadius: 50,
                ...center,
                overflow: 'hidden',
                backgroundColor: lilac,
              }}
            >
              {data.name ? (
                <T color={accent} f="s" size={mobile ? 16 : 18}>
                  {Array.from(data.name.trim())[0]?.toLocaleUpperCase()}
                </T>
              ) : (
                <UserRound color={accent} strokeWidth={1.8} size={mobile ? 18 : 21} />
              )}
            </Tap>
          </View>
        </View>
      </View>
      <ScrollView
        ref={scroller}
        contentContainerStyle={{ paddingBottom: 62 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[frame, { paddingTop: tab === 'Shopping' ? (small ? 16 : 22) : small ? 23 : 29 }]}>
          {account.kind === 'demo' && (
            <View
              style={[
                row,
                { gap: 12, marginBottom: 15, backgroundColor: lilac, borderRadius: 14, padding: 14 },
              ]}
            >
              <T color={ink} size={14} style={{ flex: 1, lineHeight: 20 }}>
                {Platform.OS === 'web'
                  ? 'Local demo · Sign in to upload photos, sync or recover a previous wardrobe.'
                  : 'Local demo · Sign in on the web to upload photos and sync.'}
              </T>
              <Action
                label={Platform.OS === 'web' ? 'Sign in' : 'Learn more'}
                on={account.signIn}
                style={{ height: 39, paddingHorizontal: 14 }}
              />
            </View>
          )}
          {issue && (
            <View
              style={[
                row,
                { gap: 12, backgroundColor: '#fff5e4', borderRadius: 13, marginBottom: 15, padding: 14 },
              ]}
            >
              <T size={14} color="#714712" style={{ flex: 1, lineHeight: 20 }}>
                {issue === 'local'
                  ? 'Couldn’t save changes on this device. Check available storage before closing the app.'
                  : issue === 'conflict'
                    ? 'Your account wardrobe changed elsewhere. These edits are saved only on this device.'
                    : issue === 'retrying'
                      ? 'Syncing changes…'
                      : 'Changes saved on this device. Waiting to sync.'}
              </T>
              {issue === 'conflict' ? (
                <Action
                  label="Load account copy"
                  secondary
                  on={() => void reloadCloud().catch(() => notify('Could not reload the account copy.'))}
                />
              ) : issue === 'retrying' ? (
                <ActivityIndicator color={accent} />
              ) : (
                <Tap label="Retry sync" style={{ padding: 6 }} on={() => void store(data, true)}>
                  <T f="s" color={accent}>
                    Retry
                  </T>
                </Tap>
              )}
            </View>
          )}
          {tab === 'Shopping' && (
            <Shopping
              data={data}
              session={session}
              setSession={setSession}
              obscured={!!modal}
              backToTop={() => scroller.current?.scrollTo({ y: 0, animated: false })}
              onBuy={editItem}
              saveLook={toggle}
              planLook={(look) => {
                setDetail(look)
                setDate(localDate())
                open('plan')
              }}
              add={add}
              basics={pickBasics}
              record={(entry) => {
                updateShopping(upsertEntry(entries, entry))
                notify(
                  entry.status === 'wish'
                    ? 'Saved to your wishlist'
                    : 'Skip recorded in shopping history',
                )
                setSavedPage('Shopping')
              }}
              openJournal={() => {
                setSavedPage('Shopping')
                go('Saved')
              }}
            />
          )}
          {tab === 'Today' && (
            <>
              <View style={[spread, { marginBottom: small ? 12 : 22, gap: 6 }]}>
                <View style={[row, { gap: small ? 5 : 12, flexShrink: 1 }]}>
                  <T
                    f="h"
                    size={small ? (w < 380 ? 22 : 25) : w < 960 ? 36 : 43}
                    lines={2}
                    style={{ flexShrink: 1 }}
                  >
                    {greeting}
                    {data.name ? ', ' + data.name : ''}
                  </T>
                  <Stars size={small ? 23 : 39} />
                </View>
                {weather}
              </View>
              {look && (todaySamples || hint) && (
                <View
                  style={[
                    row,
                    {
                      gap: 10,
                      marginBottom: small ? 12 : 15,
                      backgroundColor: lilac,
                      paddingVertical: small ? 6 : 12,
                      paddingHorizontal: 12,
                      borderRadius: 14,
                    },
                  ]}
                >
                  <Shirt size={18} color={accent} />
                  <T size={14} f="m" style={{ flex: 1, lineHeight: 20 }}>
                    {todaySamples ? (small ? 'Sample wardrobe' : 'Styling the sample wardrobe') : hint}
                  </T>
                  {todaySamples && personal.length ? (
                    <Tap
                      label="Use my wardrobe"
                      on={() => refresh(data, style, undefined, [])}
                      style={{ padding: 5 }}
                    >
                      <T color={accent} size={14} f="s">
                        Use mine
                      </T>
                    </Tap>
                  ) : (
                    <Tap label="Add clothes for Today" on={add} style={{ padding: 5 }}>
                      <T color={accent} size={14} f="s">
                        {todaySamples ? 'Add yours' : 'Add clothes'}
                      </T>
                    </Tap>
                  )}
                </View>
              )}
              {look ? (
                <DailyCard
                  data={data}
                  looks={looks}
                  index={index}
                  setIndex={(n) => {
                    cancelStyling()
                    setIndex(n)
                  }}
                  style={style}
                  pinned={data.items.find((p) => p.id === pin)}
                  onItem={(p) => {
                    cancelStyling()
                    inspect(p)
                  }}
                  rate={rate}
                  kept={kept}
                  toggleKeep={(id) => {
                    if (pin === id) choosePieces(kept, undefined)
                    else
                      choosePieces(
                        kept.includes(id) ? kept.filter((key) => key !== id) : [...kept, id],
                        pin,
                      )
                  }}
                  clearKept={() => choosePieces([], undefined)}
                  unpin={() => choosePieces(kept, undefined)}
                  save={() => toggle(look)}
                  generate={generate}
                  generating={generating}
                  open={(v) => {
                    cancelStyling()
                    setDetail(undefined)
                    open(v)
                  }}
                />
              ) : (
                <Empty
                  icon={Shirt}
                  title="Ready for a new look?"
                  body="Add your clothes or mark items as clean to get a recommendation."
                  label="Add item"
                  on={add}
                />
              )}
              {!!todayItems.length && (
                <Clothes
                  items={todayItems}
                  sample={todaySamples}
                  onItem={inspect}
                  onAdd={add}
                  onAll={() => {
                    setBrowseSamples(todaySamples)
                    go('Wardrobe')
                  }}
                />
              )}
            </>
          )}
          {tab === 'Wardrobe' && (
            <View style={{ gap: 17 }}>
              {!personal.length && (
                <View style={{ gap: 14, marginBottom: 8 }}>
                  <T f="h" size={small ? 31 : 43}>
                    Build your wardrobe
                  </T>
                  <WardrobeStart
                    wide
                    basics={pickBasics}
                    scan={() => open('scan')}
                    outfit={() => open('outfitScan')}
                  />
                </View>
              )}
              {!!personal.length && !!samples.length && (
                <View
                  style={[
                    row,
                    { backgroundColor: tile, padding: 4, borderRadius: 24, alignSelf: 'flex-start' },
                  ]}
                >
                  {['My items', 'Samples'].map((name, i) => (
                    <Tap
                      key={name}
                      on={() => setBrowseSamples(!!i)}
                      selected={viewingSamples === !!i}
                      label={name}
                      style={[
                        center,
                        {
                          paddingHorizontal: 17,
                          minHeight: 36,
                          borderRadius: 22,
                          backgroundColor: viewingSamples === !!i ? ink : tile,
                        },
                      ]}
                    >
                      <T color={viewingSamples === !!i ? paper : muted} f="s" size={14}>
                        {name}
                      </T>
                    </Tap>
                  ))}
                </View>
              )}
              {collection.length ? (
                <Clothes
                  key={String(viewingSamples)}
                  items={collection}
                  sample={viewingSamples}
                  onItem={inspect}
                  onAdd={add}
                />
              ) : (
                <Action icon={Camera} label="Add individual photos" on={add} secondary />
              )}
            </View>
          )}
          {tab === 'Saved' && (
            <View style={{ gap: 22 }}>
              <View style={[spread, { gap: 12, flexWrap: 'wrap' }]}>
                <T f="h" size={small ? 31 : 43}>
                  Saved
                </T>
                <View style={[row, { padding: 4, borderRadius: 24, backgroundColor: tile }]}>
                  {(['Outfits', 'Shopping'] as const).map((section) => (
                    <Tap
                      key={section}
                      label={'Saved ' + section.toLowerCase()}
                      selected={section === savedPage}
                      style={[
                        center,
                        {
                          paddingHorizontal: small ? 12 : 20,
                          height: 38,
                          borderRadius: 22,
                          backgroundColor: section === savedPage ? ink : tile,
                        },
                      ]}
                      on={() => setSavedPage(section)}
                    >
                      <T f="s" size={14} color={section === savedPage ? paper : muted}>
                        {section}
                      </T>
                    </Tap>
                  ))}
                </View>
              </View>
              {savedPage === 'Outfits' ? (
                <Saved data={data} view={inspectLook} unsave={toggle} go={() => go('Today')} />
              ) : (
                <Journal
                  data={data}
                  entries={entries}
                  onChange={updateShopping}
                  onCheck={reopen}
                  onScan={() => go('Shopping')}
                />
              )}
            </View>
          )}
          {tab === 'Planner' && (
            <Planner
              data={data}
              open={inspectLook}
              generate={(d) => {
                setDate(d)
                go('Today')
                notify('Use the calendar button to plan this look')
              }}
              remove={(d) => {
                const plan = { ...data.plan }
                delete plan[d]
                change({ ...data, plan })
                notify('Removed from planner')
              }}
            />
          )}
        </View>
      </ScrollView>
      {mobile && nav}
      {!!banner && !modal && (
        <View
          pointerEvents="none"
          style={[center, { position: 'absolute', bottom: mobile ? 77 : 25, left: 12, right: 12 }]}
        >
          <View
            style={[
              row,
              {
                backgroundColor: ink,
                paddingHorizontal: 20,
                paddingVertical: 13,
                borderRadius: 40,
                gap: 9,
              },
            ]}
          >
            <T f="m" size={14} color="white">
              {banner}
            </T>
          </View>
        </View>
      )}
      {modal === 'occasion' && (
        <Sheet title="Choose occasion" close={close}>
          <Choice
            list={occasions}
            value={data.occasion}
            on={(occasion) => {
              const next = { ...data, occasion }
              change(next)
              refresh(next, style, pin)
            }}
          />
        </Sheet>
      )}
      {modal === 'style' && (
        <Sheet title="Choose style" close={close}>
          <Choice list={styles} value={style} on={(s) => refresh(data, s, pin)} />
        </Sheet>
      )}
      {modal === 'weather' && (
        <Sheet title="Weather" close={close}>
          <WeatherForm
            weather={data.weather}
            on={(weather) => {
              const next = { ...data, weather }
              change(next)
              refresh(next, style, pin)
            }}
          />
        </Sheet>
      )}
      {modal === 'profile' && (
        <Sheet title="Profile & preferences" close={close}>
          {account.kind === 'member' && (
            <View style={{ gap: 10 }}>
              <T f="s">Signed in as {account.label}</T>
              <View style={[row, { gap: 10 }]}>
                <Action
                  label="Account"
                  secondary
                  on={() => {
                    close()
                    account.manage()
                  }}
                />
                <Action
                  label="Sign out"
                  secondary
                  on={() => {
                    setSignOutFailed(false)
                    void account.signOut().catch(() => setSignOutFailed(true))
                  }}
                />
              </View>
              {signOutFailed && <T color="#923050">Could not sign out. Try again.</T>}
            </View>
          )}
          {account.kind === 'demo' && Platform.OS === 'web' && (
            <Action
              label="Sign in"
              on={() => {
                close()
                account.signIn()
              }}
            />
          )}
          <Profile
            data={data}
            on={(next) => {
              change(next)
              refresh(next, next.preference, undefined)
              notify('Preferences saved')
            }}
            clear={() => open('reset')}
          />
        </Sheet>
      )}
      {modal === 'reset' && (
        <Sheet title="Clear sample wardrobe?" close={close}>
          <T color={muted} style={{ lineHeight: 23 }}>
            This removes all sample garments and any outfits that use them. Your own items will stay in
            your wardrobe.
          </T>
          <Action label="Clear samples" icon={Trash2} on={() => remove(samples.map((p) => p.id))} />
          <Action label="Cancel" secondary on={close} />
        </Sheet>
      )}
      {modal === 'plan' && current && (
        <Sheet title="Plan outfit" close={close}>
          <View style={[row, { gap: 15 }]}>
            <Collage
              items={partOf(data.items, current)}
              style={{ width: 103, height: 76, borderRadius: 12 }}
            />
            <T f="h" size={21} lines={2} style={{ flex: 1 }}>
              {current.title}
            </T>
          </View>
          <Calendar data={data} selected={date} on={setDate} />
          {data.plan[date] && <T color={muted}>This will replace “{data.plan[date].title}”.</T>}
          <Action
            icon={CalendarPlus}
            label={
              'Plan for ' +
              new Date(date + 'T12:00:00').toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
              })
            }
            on={() => {
              change({ ...data, plan: { ...data.plan, [date]: current } })
              close()
              notify('Outfit added to planner')
              setDate(localDate())
            }}
          />
        </Sheet>
      )}
      {modal === 'look' && current && (
        <Sheet title={current.title} close={close} width={516}>
          <Collage
            items={partOf(data.items, current)}
            style={{ aspectRatio: 1.75, width: '100%', borderRadius: 18 }}
          />
          {partOf(data.items, current).map((p) => (
            <View key={p.id} style={[row, { gap: 12 }]}>
              <Tap label={p.name} on={() => inspect(p)} style={[row, { flex: 1, gap: 12 }]}>
                <View
                  style={{ width: 53, height: 53, padding: 5, backgroundColor: tile, borderRadius: 10 }}
                >
                  <Photo item={p} />
                </View>
                <View style={{ flex: 1 }}>
                  <T f="s" lines={1}>
                    {p.name}
                  </T>
                  <T size={13} color={muted}>
                    {p.laundry ? 'In laundry' : p.material}
                  </T>
                </View>
              </Tap>
              <Round
                label={'Swap ' + p.name}
                on={() => {
                  select(p)
                  open('swap')
                }}
                icon={Repeat2}
                size={36}
              />
            </View>
          ))}
          <View style={[row, { gap: 10 }]}>
            <Action
              label="Plan outfit"
              icon={CalendarPlus}
              on={() => open('plan')}
              style={{ flex: 1 }}
            />
            <Round
              label="Toggle saved"
              icon={Heart}
              active={data.saved.some((s) => keyFor(s) === keyFor(current))}
              fill
              size={48}
              on={() => toggle(current)}
            />
          </View>
        </Sheet>
      )}
      {modal === 'swap' && current && item && (
        <Sheet title={'Swap ' + item.name} close={() => open('look')}>
          {swapPool.map((p) => (
            <Tap
              key={p.id}
              label={p.name}
              on={() => {
                const next = makeLook(
                  partOf(data.items, current).map((x) => (x.id === item.id ? p : x)),
                  current.occasion,
                )
                setLooks([
                  next,
                  ...looks
                    .filter(
                      (l) =>
                        keyFor(l) !== keyFor(next) &&
                        partOf(data.items, l).every((x) => isPersonal(x) === isPersonal(p)),
                    )
                    .slice(0, 4),
                ])
                setIndex(0)
                setPin(undefined)
                setKept([])
                round.current = 0
                go('Today')
                notify('Outfit updated')
              }}
              style={[row, { gap: 15 }]}
            >
              <View
                style={{ width: 60, height: 60, padding: 6, borderRadius: 12, backgroundColor: tile }}
              >
                <Photo item={p} />
              </View>
              <T f="m" style={{ flex: 1 }}>
                {p.name}
              </T>
              <ChevronRight size={18} color={ink} />
            </Tap>
          ))}
          {!swapPool.length && <T color={muted}>No other clean items in this category.</T>}
          <Action label="Add item" on={add} secondary icon={Plus} />
        </Sheet>
      )}
      {item && modal === 'item' && (
        <Sheet title={item.name} close={close}>
          <View
            style={{
              height: Math.min(280, w * 0.6),
              padding: 22,
              backgroundColor: tile,
              borderRadius: 20,
            }}
          >
            <Photo item={item} shadow />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
            {[item.category, item.color, item.material, item.style].filter(Boolean).map((tag, i) => (
              <View
                key={i}
                style={{
                  paddingVertical: 7,
                  paddingHorizontal: 13,
                  borderRadius: 24,
                  backgroundColor: lilac,
                }}
              >
                <T size={13} f="m">
                  {tag}
                </T>
              </View>
            ))}
          </View>
          {!!item.template && (
            <View style={{ gap: 10 }}>
              <T color={muted} size={14} style={{ lineHeight: 20 }}>
                This basic uses a reference image. Add a photo of yours to compare the actual details.
              </T>
              <Action label="Add my photo" secondary icon={Camera} on={() => open('replace')} />
            </View>
          )}
          {!item.laundry && (
            <Action
              label="Style this item"
              icon={Sparkles}
              on={() => {
                go('Today')
                refresh(data, style, item.id, [])
              }}
            />
          )}
          <View style={[row, { gap: 10 }]}>
            <Action
              icon={WashingMachine}
              secondary
              label={item.laundry ? 'Mark clean' : 'To laundry'}
              on={() => editItem({ ...item, laundry: !item.laundry })}
              style={{ flex: 1, paddingHorizontal: 7 }}
            />
            <Round label="Edit item" icon={Pencil} on={() => open('edit')} size={46} />
            <Round label="Delete item" icon={Trash2} on={() => open('delete')} size={46} />
          </View>
        </Sheet>
      )}
      {item && modal === 'delete' && (
        <Sheet title="Remove item?" close={close}>
          <T color={muted} style={{ lineHeight: 22 }}>
            Remove {item.name}, any saved or planned looks containing it
            {entries.some((e) => e.piece.id === item.id) ? ', and its shopping record' : ''}? This can’t
            be undone.
          </T>
          <Action label="Remove item" on={() => remove([item.id])} icon={Trash2} />
          <Action label="Cancel" secondary on={() => open('item')} />
        </Sheet>
      )}
      {modal === 'basics' && (
        <Sheet title="Pick basics" width={650} close={close}>
          <Basics
            candidate={tab === 'Shopping' ? session.check?.piece : undefined}
            owned={personal}
            onBatch={addBatch}
            back={add}
          />
        </Sheet>
      )}
      {(modal === 'add' ||
        modal === 'scan' ||
        modal === 'outfitScan' ||
        modal === 'edit' ||
        modal === 'replace') && (
        <Sheet
          title={modal === 'edit' ? 'Edit item' : modal === 'replace' ? 'Add my photo' : 'Add item'}
          close={close}
        >
          <Editor
            item={modal === 'edit' ? item : undefined}
            on={editItem}
            onBatch={
              modal === 'add' || modal === 'scan' || modal === 'outfitScan' ? addBatch : undefined
            }
            basics={pickBasics}
            startScan={modal === 'scan'}
            startOutfit={modal === 'outfitScan'}
            replace={modal === 'replace' ? item : undefined}
            owned={personal}
          />
        </Sheet>
      )}
    </SafeAreaView>
  )
}
