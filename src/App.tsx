import { fabricLabel } from './fabric'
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
  Box,
  Camera,
  ChevronRight,
  Plus,
  Shirt,
  Sparkles,
  Trash2,
  Pencil,
  WashingMachine,
} from 'lucide-react-native'
import {
  Tap,
  T,
  Photo,
  Action,
  Round,
  Sheet,
  row,
  spread,
  center,
  ink,
  muted,
  accent,
  tile,
  paper,
  lilac,
} from './ui'
import {
  Data,
  type Category,
  isPersonal,
  Piece,
  Style,
  Look,
  keyFor,
  localDate,
  makeLook,
  recommend,
  partOf,
  removePieces,
  stylingItems,
  wardrobeGap,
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
  forecastAt,
  refine,
} from './service'
import { DailyCard } from './Outfit'
import { LookDetails } from './LookDetails'
import { FinishLook } from './FinishLook'
import { LaundrySheet } from './WardrobeGrid'
import { outfitSignature } from './dailyRanking'
import { Clothes, Saved, Empty } from './Collection'
import { acceptSuggestions } from './planChanges'
import { completeOutfit } from './outfitBase'
import { PlanOutfit } from './PlanOutfit'
import { dayLabel as labelForDay, swapLocks } from './planDates'
import { WeekPlanner } from './WeekPlanner'
import { prunePacking, rememberTrip } from './packing'
import { WearHistory, WearSummary } from './WearHistory'
import { wearOf, wasWorn, updateWears } from './wear'
import { NoticeBar, useNotice } from './Notice'
import { StillCamera } from './stillCamera'
import { WardrobeStart } from './WardrobeStart'
import type { BasicChoice } from './basics'
import { Basics } from './BasicsPicker'
import { applyImport } from './basicPhotos'
import { Editor, Profile } from './Forms'
import { GarmentScan } from './GarmentScan'
import { GuestChecks } from './GuestChecks'
import { GuestImport } from './GuestImport'
import { ModelPreview } from './ModelPreview'

import { TodayHeader, useClock, useWeatherUpdate } from './TodayHeader'
import { WeatherForm } from './WeatherForm'
import { Shopping } from './Shopping'
import { shoppingHome, forgetChecks, personalChecks, resumeSaved, type Session } from './checks'
import { Journal } from './ShoppingLog'
import { sharedProductLink, upsertEntry, type ShoppingEntry } from './journal'
import { examples } from './purchase'

import { Header, TabBar, type Tab } from './Navigation'
import { useFieldVisibility } from './useFieldVisibility'

type ModalName =
  | 'look'
  | 'plan'
  | 'laundry'
  | 'profile'
  | 'item'
  | 'weather'
  | 'edit'
  | 'delete'
  | 'reset'
  | 'swap'
  | 'add'
  | 'single'
  | 'scan'
  | 'outfitScan'
  | 'basics'
  | 'replace'
  | 'video'
  | 'attach3d'
  | 'view3d'
const fonts = {
  Regular: DMSans_400Regular,
  Medium: DMSans_500Medium,
  Semi: DMSans_600SemiBold,
  Bold: DMSans_700Bold,
  Editorial: Lora_400Regular,
  Italic: Lora_400Regular_Italic,
}

export default function App() {
  useFieldVisibility()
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
  const [savedPage, setSavedPage] = useState<'Outfits' | 'Shopping' | 'Worn'>('Outfits')
  const [historyFilter, filterHistory] = useState<string>()
  const entries = data.shopping ?? []
  const [modal, open] = useState<ModalName>()
  const [item, select] = useState<Piece>()
  const [detail, setDetail] = useState<Look>()
  const [editingDay, editDay] = useState<{ day: string; original: Look }>()
  const [picking, pickFor] = useState<string>()
  const [plannerDate, focusDate] = useState<string>()
  const { notice, notify, clearNotice } = useNotice(
    tab === 'Shopping'
      ? (session.check?.piece.id ?? (session.example ? 'example-' + session.index : 'shopping'))
      : tab,
  )
  const [signOutFailed, setSignOutFailed] = useState(false)
  const [issue, setIssue] = useState<SaveError['kind'] | 'retrying'>()
  const saveAttempt = useRef(0)
  const [generating, setGenerating] = useState(false)
  const scroller = useRef<ScrollView>(null)
  const round = useRef(0)
  const { width: w, height: screenHeight } = useWindowDimensions()
  const mobile = w < 940,
    small = w < 600
  const side = small ? (w < 365 ? 14 : 18) : w < 1020 ? 30 : w < 1300 ? 50 : 68
  const frame = {
    maxWidth: 1216 + side * 2,
    width: '100%' as const,
    paddingHorizontal: side,
    alignSelf: 'center' as const,
  }
  const look = looks[index]
  const current = detail ?? look
  const planned = detail ? editingDay : undefined
  const personal = data.items.filter(isPersonal)
  const samples = data.items.filter((p) => !isPersonal(p))
  const viewingSamples = !!samples.length && (browseSamples || !personal.length)
  const collection = viewingSamples ? samples : personal
  const todayItems = stylingItems(data.items, pin ?? look?.ids[0])
  const todaySamples = !!todayItems.length && !isPersonal(todayItems[0])
  const gap = todaySamples ? undefined : wardrobeGap(todayItems, pin ? [pin, ...kept] : kept)
  const hint = gap?.hint
  const washed = todayItems.some((p) => p.laundry)
  const reviewLaundry = () => open('laundry')
  const swapPool = item
    ? stylingItems(data.items, item.id).filter(
        (p) => !p.laundry && p.category === item.category && p.id !== item.id,
      )
    : []
  const close = () => open(undefined)
  async function store(next: Data, retry = false, removedPhotos: string[] = []) {
    const current = ++saveAttempt.current
    try {
      if (retry) {
        setIssue('retrying')
        await retrySync(next)
      } else {
        await persist(next, removedPhotos)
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
    if (issue !== 'sync' && issue !== 'cleanup') return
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
    next = prunePacking(next, data)
    // A later edit invalidates the previous undo action.
    clearNotice()
    setData(next)
    void store(next, false, removedPhotos)
  }
  function reversible(next: Data, text: string, restyle = false) {
    change(next)
    if (restyle) {
      const currentPin = next.items.find((p) => p.id === pin && !p.laundry)
      refresh(next, style, currentPin?.id)
    }
    const version = saveAttempt.current
    notify(text, () => {
      if (version !== saveAttempt.current) return clearNotice()
      change(data)
      if (restyle) refresh(data, style, pin)
      notify('Change undone')
    })
  }
  function changeLaundry(ids: string[], laundry: boolean) {
    const changed = new Set(ids)
    const update = (p: Piece) => (changed.has(p.id) ? { ...p, laundry } : p)
    const next = {
      ...data,
      items: data.items.map(update),
      shopping: data.shopping?.map((e) =>
        changed.has(e.piece.id) ? { ...e, piece: update(e.piece) } : e,
      ),
    }
    const noun = changed.size === 1 ? '1 item' : changed.size + ' items'
    reversible(next, noun + (laundry ? ' in the laundry' : ' ready to wear'), true)
  }
  function go(t: Tab, target?: string) {
    cancelStyling()
    pickFor(t === 'Today' ? target : undefined)
    focusDate(t === 'Planner' ? target : undefined)
    editDay(undefined)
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
  const now = useClock()
  const day = localDate(now)
  const displayedDay = useRef(day)
  const latestWeather = useWeatherUpdate(data.weather, now, account.kind !== 'demo' && tab === 'Today')
  useEffect(() => {
    // Never dismiss an editor or invalidate an Undo just because time passed.
    if (modal || notice || generating || issue || tab !== 'Today') return
    const weather = latestWeather?.updated
    const newDay = displayedDay.current !== day
    if (newDay) displayedDay.current = day
    if (!weather && !newDay) return
    const next = weather ? { ...data, weather } : data
    if (weather) change(next)
    if (
      newDay ||
      (weather && (weather.temp !== data.weather.temp || weather.condition !== data.weather.condition))
    )
      refresh(next, style, pin)
  }, [tab, data, style, pin, day, kept, latestWeather, modal, notice, generating, issue])
  function toggle(l: Look) {
    const saved = data.saved.filter((s) => keyFor(s) !== keyFor(l))
    const add = saved.length === data.saved.length
    reversible(
      { ...data, saved: add ? [l, ...saved] : saved },
      add ? 'Outfit saved' : 'Removed from saved',
    )
    if (add) setSavedPage('Outfits')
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
  function wearToday(look: Look) {
    cancelStyling()
    const row = wearOf(look, localDate())
    const removing = wasWorn(data, row)
    const pieces = partOf(data.items, look)
    if (
      !removing &&
      (pieces.length !== look.ids.length || pieces.some((p) => !isPersonal(p) || p.laundry))
    )
      return
    close()
    reversible(
      updateWears(data, row, removing),
      removing ? 'Removed from wear history' : 'Logged in Saved · Worn',
    )
  }
  function inspect(p: Piece) {
    select(p)
    open('item')
  }
  function inspectPlan(look: Look, day: string) {
    editDay({ day, original: look })
    setDetail(look)
    open('look')
  }
  function confirmPlan(target: string, outfit: Look) {
    reversible(
      { ...data, plan: { ...data.plan, [target]: outfit } },
      'Planned for ' + labelForDay(target),
    )
    if (picking) go('Planner', target)
    else close()
  }
  function inspectLook(l: Look) {
    editDay(undefined)
    setDetail(l)
    open('look')
  }
  function updateShopping(shopping: ShoppingEntry[]) {
    const currentEntries = new Map(shopping.map((entry) => [entry.piece.id, entry.piece]))
    const removed = entries.filter((e) => !currentEntries.has(e.piece.id))
    if (removed.length)
      setSession((s) =>
        forgetChecks(
          s,
          removed.map((e) => e.piece.id),
        ),
      )
    const removedPhotos = entries.flatMap(({ piece }) => {
      const current = currentEntries.get(piece.id)
      return [piece.photo, piece.modelId].filter(
        (id): id is string => !!id && id !== current?.photo && id !== current?.modelId,
      )
    })
    change({ ...data, shopping }, removedPhotos)
  }
  function reopen(entry: ShoppingEntry) {
    const index = examples.findIndex((p) => p.id === entry.piece.id)
    if (index < 0 && !isPersonal(entry.piece)) return notify('Photo unavailable')
    setSession((s) => resumeSaved(s, entry, index))
    go('Shopping')
  }
  function addBatch(pieces: Piece[]) {
    const { items, added } = applyImport(data.items, pieces)
    // A basic may also be a purchase. Replacing its illustration must update
    // shopping history with the same photo and preserve the original price.
    const replacements = new Map(pieces.map((p) => [p.id, p]))
    const next = {
      ...data,
      items,
      shopping: data.shopping?.map((e) => {
        const piece = replacements.get(e.piece.id)
        return piece && e.status === 'bought' ? { ...e, piece } : e
      }),
    }
    change(next)
    setBrowseSamples(false)
    refresh(next, style, personal.some((p) => p.id === pin) ? pin : undefined, todaySamples ? [] : kept)
    setSession(personalChecks)
    if ((tab === 'Shopping' && session.check) || (tab === 'Planner' && screenHeight < 640)) {
      // Show the updated outfit or next missing piece immediately. A toast
      // can cover the next action on compact screens.
      scroller.current?.scrollTo({ y: 0, animated: false })
      return
    }
    if (added && tab === 'Wardrobe') scroller.current?.scrollTo({ y: 0, animated: false })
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
    const prior = data.items.find((x) => x.id === p.id)
    change(
      next,
      [prior?.photo, prior?.modelId].filter(
        (id): id is string => !!id && id !== p.photo && id !== p.modelId,
      ),
    )
    if (!exists) setBrowseSamples(false)
    refresh(
      next,
      style,
      (p.laundry && pin === p.id) || (!exists && !personal.some((x) => x.id === pin)) ? undefined : pin,
      !exists && todaySamples ? [] : kept,
    )
    if (boughtLook) setSavedPage('Outfits')
    if (!exists && !purchase) {
      setSession(personalChecks)
      if (tab === 'Shopping' && session.check) {
        scroller.current?.scrollTo({ y: 0, animated: false })
        return
      }
    }
    notify(exists ? 'Item updated' : boughtLook ? 'Item added and outfit saved' : 'Added to wardrobe')
    if (!exists && (purchase || !session.check || tab !== 'Shopping')) inspect(p)
  }
  function remove(ids: string[]) {
    setSession((s) => forgetChecks(s, ids))
    const next = removePieces(data, ids)
    next.shopping = entries.filter((e) => !ids.includes(e.piece.id))
    const removedPhotos = data.items
      .filter((p) => ids.includes(p.id))
      .flatMap((p) => [p.photo, p.modelId].filter((id): id is string => !!id))
    change(next, removedPhotos)
    refresh(next, style, pin && !ids.includes(pin) ? pin : undefined)
    notify(ids.length === 1 ? 'Item removed' : 'Sample wardrobe cleared')
  }
  const add = () => open('add')
  const [basicsCategory, suggestCategory] = useState<Category>()
  const [basicChoices, seedBasics] = useState<BasicChoice[]>([])
  function pickBasics(category?: Category, choices: BasicChoice[] = []) {
    seedBasics(choices)
    suggestCategory(typeof category === 'string' ? category : undefined)
    open('basics')
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: paper }}>
      <Header
        tab={tab}
        go={go}
        frame={frame}
        mobile={mobile}
        account={account}
        name={data.name}
        home={() => {
          setSession(shoppingHome)
          go('Shopping')
        }}
        add={add}
        profile={() => open('profile')}
      />
      <ScrollView
        ref={scroller}
        contentContainerStyle={{ paddingBottom: mobile ? 32 : 56 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View
          style={[
            frame,
            {
              paddingTop:
                screenHeight < 355
                  ? 6
                  : screenHeight < 500
                    ? 12
                    : tab === 'Shopping'
                      ? small
                        ? 16
                        : 22
                      : small
                        ? 18
                        : 28,
            },
          ]}
        >
          {issue && (
            <View
              accessibilityLiveRegion="polite"
              style={[
                !(issue === 'conflict' && small) && row,
                { gap: 12, backgroundColor: '#fff5e4', borderRadius: 13, marginBottom: 15, padding: 14 },
              ]}
            >
              <T size={14} color="#714712" style={{ flexGrow: 1, flexShrink: 1, lineHeight: 20 }}>
                {issue === 'local'
                  ? 'Couldn’t save changes on this device. Check available storage before closing the app.'
                  : issue === 'conflict'
                    ? 'Your account wardrobe changed elsewhere. These edits are saved only on this device.'
                    : issue === 'cleanup'
                      ? 'Changes saved. We’ll retry removing the old files when you reconnect.'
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
                <Tap
                  label="Retry sync"
                  style={[center, { minHeight: 44, padding: 7 }]}
                  on={() => void store(data, true)}
                >
                  <T f="s" color={accent}>
                    Retry
                  </T>
                </Tap>
              )}
            </View>
          )}
          {tab === 'Shopping' && (
            <Shopping
              guest={account.kind === 'demo'}
              wardrobe={() => {
                setBrowseSamples(false)
                go('Wardrobe')
              }}
              openWish={reopen}
              data={data}
              session={session}
              setSession={setSession}
              obscured={!!modal}
              backToTop={() => scroller.current?.scrollTo({ y: 0, animated: false })}
              onBuy={editItem}
              addBasics={addBatch}
              saveLook={toggle}
              planLook={(look) => {
                setDetail(look)
                editDay(undefined)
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
              {picking ? (
                <View style={[spread, { marginBottom: small ? 12 : 18, gap: 10 }]}>
                  <View style={{ flex: 1, gap: 5 }}>
                    <T f="h" heading size={small ? 24 : 34}>
                      Pick for {labelForDay(picking)}
                    </T>
                    <T color={muted} size={14}>
                      Using your current weather setting
                    </T>
                  </View>
                  <Tap
                    on={() => go('Planner', picking)}
                    label="Cancel picking outfit"
                    style={[center, { minHeight: 44, paddingHorizontal: 8 }]}
                  >
                    <T size={15} f="s" color={accent}>
                      Cancel
                    </T>
                  </Tap>
                </View>
              ) : (
                <TodayHeader
                  shown={look}
                  data={data}
                  now={now}
                  weatherUpdate={latestWeather}
                  samples={todaySamples}
                  view={(look) => inspectPlan(look, day)}
                  wear={wearToday}
                  changeWeather={() => open('weather')}
                />
              )}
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
                  {gap?.laundry ? (
                    <WashingMachine size={18} color={accent} />
                  ) : (
                    <Shirt size={18} color={accent} />
                  )}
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
                    <Tap
                      label={gap?.laundry ? 'Review laundry' : 'Add clothes for Today'}
                      on={
                        gap?.laundry
                          ? reviewLaundry
                          : gap?.category
                            ? () => pickBasics(gap.category)
                            : add
                      }
                      style={{ padding: 5, minHeight: 44, justifyContent: 'center' }}
                    >
                      <T color={accent} size={14} f="s">
                        {todaySamples
                          ? 'Add yours'
                          : gap?.laundry
                            ? 'Laundry'
                            : gap?.category
                              ? gap.action
                              : 'Add clothes'}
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
                  chooseOccasion={(occasion) => {
                    const next = { ...data, occasion }
                    change(next)
                    refresh(next, style, pin)
                  }}
                  chooseStyle={(s) => refresh(data, s, pin)}
                  onItem={(p) => {
                    cancelStyling()
                    inspect(p)
                  }}
                  rate={rate}
                  wear={todaySamples || picking ? undefined : () => wearToday(look)}
                  target={picking}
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
                    editDay(undefined)
                    if (
                      v === 'plan' &&
                      picking &&
                      !data.plan[picking] &&
                      completeOutfit(partOf(data.items, look))
                    )
                      confirmPlan(picking, look)
                    else open(v)
                  }}
                />
              ) : (
                <Empty
                  icon={washed ? WashingMachine : Shirt}
                  title={washed ? 'Everything’s in the laundry' : 'Ready for a new look?'}
                  body={
                    washed
                      ? 'Mark the pieces you’ve washed as clean to get a new look.'
                      : 'Add a top, bottoms and shoes or try a dress with shoes.'
                  }
                  label={washed ? 'Review laundry' : 'Add item'}
                  on={washed ? reviewLaundry : add}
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
                    guest={account.kind === 'demo'}
                    photo={() => open('single')}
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
              {!!collection.length && (
                <Clothes
                  key={String(viewingSamples)}
                  items={collection}
                  sample={viewingSamples}
                  onLaundry={changeLaundry}
                  onOutfits={() => {
                    refresh(data, style, undefined, [])
                    go('Today')
                  }}
                  onItem={inspect}
                  onAdd={add}
                />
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
                  {(['Outfits', 'Shopping', 'Worn'] as const).map((section) => (
                    <Tap
                      key={section}
                      label={'Saved ' + section.toLowerCase()}
                      selected={section === savedPage}
                      style={[
                        center,
                        {
                          paddingHorizontal: small ? (w < 375 ? 10 : 12) : 20,
                          height: 38,
                          borderRadius: 22,
                          backgroundColor: section === savedPage ? ink : tile,
                        },
                      ]}
                      on={() => {
                        filterHistory(undefined)
                        setSavedPage(section)
                      }}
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
              ) : savedPage === 'Worn' ? (
                <WearHistory
                  data={data}
                  view={inspectLook}
                  select={inspect}
                  filter={historyFilter}
                  clear={() => filterHistory(undefined)}
                  today={() => go('Today')}
                  remove={(entry) =>
                    reversible(updateWears(data, entry, true), 'Removed from wear history')
                  }
                />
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
            <WeekPlanner
              today={day}
              initialDate={plannerDate}
              onPacking={(packing) => change({ ...data, packing })}
              markClean={(id) => changeLaundry([id], false)}
              wardrobe={() => go('Wardrobe')}
              data={data}
              forecast={account.kind === 'demo' ? undefined : forecastAt}
              add={add}
              basics={pickBasics}
              save={(suggestions) => {
                const { plan, changed } = acceptSuggestions(data, suggestions)
                if (!changed.length)
                  return notify('These plans have changed. Check the dates and try again.')
                const next = { ...data, plan }
                const range = suggestions.trip
                reversible(
                  range ? rememberTrip(next, range, range.sample) : next,
                  changed.length === 1
                    ? 'Planned for ' + labelForDay(changed[0])
                    : changed.length + ' days planned',
                )
              }}
              open={inspectPlan}
              generate={(d) => go('Today', d)}
              remove={(d) => {
                const plan = { ...data.plan }
                delete plan[d]
                reversible({ ...data, plan }, 'Removed from planner')
              }}
            />
          )}
        </View>
      </ScrollView>
      {mobile && <TabBar tab={tab} go={go} mobile />}
      {notice && !modal && <NoticeBar notice={notice} mobile={mobile} />}
      {modal === 'weather' && (
        <Sheet title="Weather" close={close}>
          <WeatherForm
            weatherUpdate={latestWeather}
            guest={account.kind === 'demo'}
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
              <GuestImport
                data={data}
                onAdd={(next, summary) => {
                  reversible(next, summary, true)
                  if (next.items.length > data.items.length) {
                    setBrowseSamples(false)
                    setSession(personalChecks)
                    go('Wardrobe')
                  } else {
                    setSavedPage(next.saved.length > data.saved.length ? 'Outfits' : 'Shopping')
                    go('Saved')
                  }
                }}
              />
            </View>
          )}
          {account.kind === 'demo' && (
            <View style={{ gap: 12 }}>
              <T color={muted} style={{ lineHeight: 22 }}>
                {Platform.OS === 'web'
                  ? 'Guest items stay in this browser. Sign in for photos and forecasts. You can pick these basics again from your account profile.'
                  : 'Your guest wardrobe is saved on this device. Open AskCloset in a browser to sign in and use photos.'}
              </T>
              <Action
                label={Platform.OS === 'web' ? 'Sign in' : 'Learn more'}
                on={() => {
                  close()
                  account.signIn()
                }}
              />
            </View>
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
      {modal === 'laundry' && (
        <LaundrySheet
          items={todayItems}
          filtered={todayItems}
          restore
          onApply={changeLaundry}
          close={close}
        />
      )}
      {modal === 'plan' &&
        current &&
        (completeOutfit(partOf(data.items, current)) ? (
          <PlanOutfit
            data={data}
            look={current}
            today={day}
            target={picking}
            another={planned?.day}
            close={close}
            save={(d) => confirmPlan(d, current)}
          />
        ) : (
          <FinishLook
            data={data}
            look={current}
            close={close}
            basics={pickBasics}
            laundry={reviewLaundry}
            restyle={() => {
              go('Today', picking)
              refresh(data, style, current.ids[0], current.ids.slice(1))
            }}
          />
        ))}
      {modal === 'look' && current && (
        <Sheet title={current.title} close={close} width={516}>
          <LookDetails
            data={data}
            look={current}
            today={day}
            picking={picking}
            planned={planned}
            inspect={inspect}
            swap={(p) => {
              select(p)
              open('swap')
            }}
            undo={setDetail}
            wear={wearToday}
            save={toggle}
            plan={() => open('plan')}
            confirm={confirmPlan}
          />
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
                  planned && planned.day !== day ? undefined : data.weather,
                )
                if (planned) {
                  // A swap is a local preview until the shopper confirms the
                  // date. Several swaps still undo as one change to this day.
                  setDetail(next)
                  open('look')
                  return
                }
                const locks = swapLocks(current, item.id, p.id, pin, kept)
                const deck = recommend(data, style, locks.fixed, 0, picking ?? day, locks.kept)
                const required = new Set(locks.fixed ? [locks.fixed, ...locks.kept] : locks.kept)
                const signature = (look: Look) => outfitSignature(partOf(data.items, look), required)
                const first = signature(next)
                const others = deck.filter(
                  (l) =>
                    signature(l) !== first &&
                    partOf(data.items, l).every((x) => isPersonal(x) === isPersonal(p)),
                )
                setLooks([next, ...others.slice(0, 4)])
                setIndex(0)
                setPin(locks.fixed)
                setKept(locks.kept)
                round.current = 0
                go('Today', picking)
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
      {(modal === 'video' || modal === 'attach3d') && (
        <GarmentScan
          target={modal === 'attach3d' ? item : undefined}
          owned={personal}
          signIn={account.kind === 'demo' ? account.signIn : undefined}
          close={close}
          back={() => open(modal === 'attach3d' ? 'item' : 'add')}
          save={(p) => {
            editItem(p)
            inspect(p)
          }}
        />
      )}
      {modal === 'view3d' && item?.modelId && (
        <ModelPreview
          item={item}
          close={() => open('item')}
          replace={() => open('attach3d')}
          remove={() => {
            const p = { ...item, modelId: undefined, scanAppearance: undefined }
            editItem(p)
            inspect(p)
          }}
        />
      )}
      {item && modal === 'item' && (
        <Sheet title={item.name} close={close}>
          <View
            style={{
              height: Math.min(288, w * 0.62),
              padding: 16,
              paddingBottom: Platform.OS === 'web' && isPersonal(item) ? 54 : 16,
              backgroundColor: tile,
              borderRadius: 20,
            }}
          >
            <Photo item={item} shadow />
            {Platform.OS === 'web' && isPersonal(item) && (
              <Tap
                label={item.modelId ? 'View in 3D' : 'Add 3D view'}
                on={() => open(item.modelId ? 'view3d' : 'attach3d')}
                style={[
                  row,
                  {
                    position: 'absolute',
                    bottom: 10,
                    right: 10,
                    gap: 6,
                    backgroundColor: item.modelId ? accent : 'white',
                    paddingHorizontal: 13,
                    minHeight: 40,
                    borderRadius: 20,
                  },
                ]}
              >
                <Box size={17} color={item.modelId ? 'white' : accent} />
                <T f="s" size={14} color={item.modelId ? 'white' : accent}>
                  {item.modelId ? 'View in 3D' : 'Add 3D view'}
                </T>
              </Tap>
            )}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
            {[item.category, item.color, fabricLabel(item), item.style].filter(Boolean).map((tag, i) => (
              <View
                key={i}
                style={{
                  maxWidth: '100%',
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
          {isPersonal(item) && (
            <WearSummary
              data={data}
              item={item}
              open={() => {
                filterHistory(item.id)
                setSavedPage('Worn')
                go('Saved')
              }}
            />
          )}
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
              on={() => changeLaundry([item.id], !item.laundry)}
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
            Remove {item.name}
            {item.modelId ? ', its 3D view' : ''}, any saved or planned looks containing it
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
            initialCategory={basicsCategory}
            initialChoices={basicChoices}
            candidate={tab === 'Shopping' ? session.check?.piece : undefined}
            owned={personal}
            onBatch={addBatch}
            back={add}
          />
        </Sheet>
      )}
      {(modal === 'add' ||
        modal === 'single' ||
        modal === 'scan' ||
        modal === 'outfitScan' ||
        modal === 'edit' ||
        modal === 'replace') && (
        <Sheet
          title={modal === 'edit' ? 'Edit item' : modal === 'replace' ? 'Add my photo' : 'Add item'}
          close={close}
        >
          <Editor
            guest={account.kind === 'demo'}
            item={modal === 'edit' ? item : undefined}
            on={editItem}
            onBatch={modal === 'replace' || modal === 'edit' ? undefined : addBatch}
            basics={pickBasics}
            video={Platform.OS === 'web' ? () => open('video') : undefined}
            startWith={
              modal === 'scan'
                ? 'flat'
                : modal === 'outfitScan'
                  ? 'outfit'
                  : modal === 'single'
                    ? 'single'
                    : undefined
            }
            replace={modal === 'replace' ? item : undefined}
            owned={personal}
          />
        </Sheet>
      )}
      <StillCamera />
      {Platform.OS === 'web' && account.kind !== 'legacy' && (
        <GuestChecks guest={account.kind === 'demo'} session={session} setSession={setSession} />
      )}
    </SafeAreaView>
  )
}
