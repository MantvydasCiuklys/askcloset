import React, { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Platform, ScrollView, View, useWindowDimensions } from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { useFonts } from 'expo-font'
import { fonts } from './typefaces'
import { Brand } from './Brand'
import { CrashScreen } from './CrashScreen'
import type { Account } from './account'
import { Action, Sheet, T, accent, center, muted, paper } from './ui'
import { isPersonal, localDate, type Data } from './stylist'
import { forecastAt, hasVolatileEdits, load, prepareAccount, previousDevice } from './service'
import { LaundrySheet } from './WardrobeGrid'
import { WeekPlanner } from './WeekPlanner'
import { ItemDetails } from './ItemDetails'
import { NoticeBar, useNotice } from './Notice'
import { StillCamera } from './stillCamera'
import { usePickerRecovery } from './usePickerRecovery'
import { Basics } from './BasicsPicker'
import { Profile } from './Profile'
import { GarmentScan } from './GarmentScan'
import { GuestChecks } from './GuestChecks'
import { ModelPreview } from './ModelPreview'
import { WeatherForm } from './WeatherForm'
import { listenForShares } from './sharedPhoto'
import { Shopping } from './Shopping'
import { shoppingHome } from './checks'
import { RecordSheet } from './ShoppingLog'
import { returnable, upsertEntry } from './journal'
import { Header, TabBar } from './Navigation'
import { JumpLinks } from './JumpLinks'
import { TabReviewSheet } from './TabReviewSheet'
import { AccountCopy } from './SaveRecovery'
import { useFieldVisibility } from './useFieldVisibility'
import { Transfer } from './Transfer'
import { seasonalWeather } from './weatherStatus'
import { usePageState } from './usePageState'
import { useSaving } from './useSaving'
import { useStyling } from './useStyling'
import { noteDay } from './wardrobeEdits'
import { useLaunch } from './useLaunch'
import { usePageHistory } from './usePageHistory'
import { useTodayUpdate } from './useTodayUpdate'
import { useAccountUpdate } from './useAccountUpdate'
import { pageActions } from './pageActions'
import { saveActions, type HomeState } from './saveActions'
import { outfitActions } from './outfitActions'
import { itemActions } from './itemActions'
import { PaidPriceSheet } from './PaidPrice'
import { lossesWith } from './itemOutfits'
import { neededFor } from './planDates'
import { SaveIssueBanner } from './SaveIssueBanner'
import { TodayPage } from './TodayPage'
import { WardrobePage } from './WardrobePage'
import { SavedPage } from './SavedPage'
import { BuildOutfit } from './BuildOutfit'
import { LookSheet, PlanSheet, SwapSheet } from './OutfitSheets'
import { EditorSheet, RemoveItemSheet, isEditorMode } from './ItemSheets'

export default function App() {
  useFieldVisibility()
  useEffect(listenForShares, [])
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
        if (active) setInitial({ ...data, weather: seasonalWeather(data.weather) })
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
        <CrashScreen
          restart={() => {
            setInitial(undefined)
            retry((n) => n + 1)
          }}
        >
          <Home initial={initial} account={account} />
        </CrashScreen>
      ) : (
        <View
          style={[center, { flex: 1, gap: 24, backgroundColor: paper }]}
          accessibilityLabel="Loading AskCloset"
        >
          <Brand width={202} />
          {unavailable && (fontsReady || err) ? (
            <View style={[center, { gap: 16, maxWidth: 370, padding: 22 }]}>
              <T f="h" size={24} style={{ textAlign: 'center' }}>
                Couldn’t load your wardrobe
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

function Home({ initial, account }: { initial: Data; account: Account }) {
  const [data, setData] = useState(initial)
  const page = usePageState()
  const { tab, session, setSession, modal, open, close, add, pickBasics, item, detail } = page
  const notices = useNotice(
    tab === 'Shopping'
      ? (session.check?.piece.id ?? (session.example ? 'example-' + session.index : 'shopping'))
      : tab,
  )
  const { notice, notify, clearNotice } = notices
  const scroller = useRef<ScrollView>(null)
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
  const guest = account.kind === 'demo'
  const entries = data.shopping ?? []
  const purchase = item && entries.find((e) => e.status === 'bought' && e.piece.id === item.id)
  const personal = data.items.filter(isPersonal)
  const samples = data.items.filter((p) => !isPersonal(p))
  const saving = useSaving({ initial, data, clearNotice, scroller })
  const { issue, store } = saving
  const styling = useStyling({ data, page, mobile, scroller, notify })
  const { style, todayItems, refresh } = styling
  const current = detail ?? styling.look
  const home: HomeState = { data, page, styling, saving, notices }
  const navigate = pageActions(page, styling.cancelStyling, scroller)
  const { go, inspect } = navigate
  const saves = saveActions(home, setData)
  useAccountUpdate({ guest, saving, busy: !!modal || !!notice, adopt: saves.adoptAccountChanges })
  const outfits = outfitActions(home, saves, go)
  const items = itemActions({ home, saves, navigate, scroller, screenHeight })
  const recovery = usePickerRecovery(!!modal || !!session.shared, (mode) => {
    if (mode === 'shopping') go('Shopping')
    else
      open(
        mode === 'flat'
          ? 'scan'
          : mode === 'outfit'
            ? 'outfitScan'
            : mode === 'single'
              ? 'single'
              : 'add',
      )
  })
  useLaunch(initial, page, go)
  usePageHistory(page, go)
  const { now, day, latestWeather } = useTodayUpdate({
    ...styling,
    data,
    guest,
    tab,
    modal,
    notice,
    issue,
    change: saves.change,
  })
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: paper }}>
      <JumpLinks tab={tab} />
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
        nativeID="page-content"
        {...(Platform.OS === 'web' && {
          role: 'main' as const,
          tabIndex: -1 as const,
          accessibilityLabel: tab,
        })}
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
            <SaveIssueBanner
              issue={issue}
              small={small}
              reviewTabs={() => open('tabReview')}
              loadAccount={() => open('accountCopy')}
              retry={() => void store(data, true)}
            />
          )}
          {tab === 'Shopping' && (
            <Shopping
              recovered={recovery.shopping}
              guest={guest}
              wardrobe={() => {
                page.setBrowseSamples(false)
                go('Wardrobe')
              }}
              openWish={items.reopen}
              inspect={inspect}
              data={data}
              session={session}
              setSession={setSession}
              obscured={!!modal}
              backToTop={() => scroller.current?.scrollTo({ y: 0, animated: false })}
              onBuy={items.editItem}
              addBasics={items.addBatch}
              saveLook={outfits.toggle}
              notify={notify}
              planLook={(look) => {
                page.setDetail(look)
                page.editDay(undefined)
                open('plan')
              }}
              add={add}
              basics={pickBasics}
              record={items.record}
              openJournal={() => {
                page.setSavedPage('Shopping')
                go('Saved')
              }}
            />
          )}
          {tab === 'Today' && (
            <TodayPage
              data={data}
              small={small}
              now={now}
              day={day}
              weatherUpdate={latestWeather}
              page={page}
              styling={styling}
              navigate={navigate}
              outfits={outfits}
            />
          )}
          {tab === 'Wardrobe' && (
            <WardrobePage
              data={data}
              today={day}
              personal={personal}
              samples={samples}
              guest={guest}
              member={account.kind === 'member'}
              small={small}
              page={page}
              inspect={inspect}
              showOutfits={() => {
                refresh(data, style, undefined, [])
                go('Today')
              }}
              items={items}
            />
          )}
          {tab === 'Saved' && (
            <SavedPage
              data={data}
              entries={entries}
              width={w}
              page={page}
              navigate={navigate}
              items={items}
              outfits={outfits}
            />
          )}
          {tab === 'Planner' && (
            <WeekPlanner
              today={day}
              initialDate={page.plannerDate}
              onPacking={(packing) => saves.change({ ...data, packing })}
              markClean={(id) => items.changeLaundry([id], false)}
              wardrobe={() => go('Wardrobe')}
              data={data}
              forecast={guest ? undefined : forecastAt}
              add={add}
              basics={pickBasics}
              save={outfits.savePlans}
              open={navigate.inspectPlan}
              backToTop={() => scroller.current?.scrollTo({ y: 0, animated: false })}
              view={navigate.inspectLook}
              generate={(d) => go('Today', d)}
              remove={outfits.removePlan}
              clear={outfits.removePlans}
              move={outfits.moveOutfit}
              wear={outfits.wear}
              annotate={(date, note) => saves.change(noteDay(data, date, note))}
            />
          )}
        </View>
      </ScrollView>
      {mobile && <TabBar tab={tab} go={go} mobile />}
      {!modal && <NoticeBar notice={notice} mobile={mobile} />}
      {modal === 'weather' && (
        <Sheet title="Weather" close={close}>
          <WeatherForm
            weatherUpdate={latestWeather}
            guest={guest}
            weather={data.weather}
            on={saves.changeWeather}
          />
        </Sheet>
      )}
      {modal === 'tabReview' && <TabReviewSheet close={close} apply={saves.adoptTabChanges} />}
      {modal === 'accountCopy' && <AccountCopy close={close} />}
      {modal === 'profile' && (
        <Sheet title="Profile & preferences" close={close} width={504}>
          <Profile
            account={account}
            canLeave={() => issue !== 'local' && !hasVolatileEdits()}
            retry={async () => (await store(data, true)) || !hasVolatileEdits()}
            safeExit={saving.safeExit}
            data={data}
            close={close}
            save={saves.savePreferences}
            clear={(stay) => {
              items.remove(samples.map((p) => p.id))
              if (stay) open('profile')
            }}
            bring={items.bringGuest}
          />
        </Sheet>
      )}
      {modal === 'laundry' && (
        <LaundrySheet
          items={page.washing ? personal : todayItems}
          filtered={page.washing ? personal.filter((p) => page.washing!.includes(p.id)) : todayItems}
          restore={!page.washing}
          outfit={!!page.washing}
          needed={neededFor(data, day)}
          onApply={items.changeLaundry}
          close={close}
        />
      )}
      {modal === 'plan' && current && (
        <PlanSheet
          data={data}
          look={current}
          day={day}
          page={page}
          outfits={outfits}
          style={style}
          refresh={refresh}
          go={go}
        />
      )}
      {modal === 'look' && current && (
        <LookSheet
          data={data}
          look={current}
          day={day}
          page={page}
          outfits={outfits}
          inspect={inspect}
        />
      )}
      {modal === 'build' && (
        <BuildOutfit
          data={data}
          original={page.rebuilding}
          start={page.buildingWith}
          planned={!!page.rebuilding && !!page.planned}
          save={(next) => outfits.saveBuilt(next, page.rebuilding)}
          close={() => (page.rebuilding ? open('look') : page.buildingWith ? open('item') : close())}
        />
      )}
      {modal === 'swap' && current && item && (
        <SwapSheet data={data} look={current} day={day} page={page} outfits={outfits} item={item} />
      )}
      {(modal === 'video' || modal === 'attach3d') && (
        <GarmentScan
          target={modal === 'attach3d' ? item : undefined}
          owned={personal}
          signIn={account.kind === 'demo' ? account.signIn : undefined}
          close={modal === 'attach3d' ? () => open('item') : close}
          back={() => open(modal === 'attach3d' ? 'item' : 'add')}
          save={(p) => {
            items.editItem(p)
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
            items.editItem(p)
            inspect(p)
          }}
        />
      )}
      {purchase && modal === 'purchase' && (
        <RecordSheet
          status="bought"
          existing={purchase}
          piece={purchase.piece}
          close={() => open('item')}
          save={(entry) => {
            items.updateShopping(upsertEntry(entries, entry))
            open('item')
          }}
        />
      )}
      {item && modal === 'item' && (
        <ItemDetails
          item={item}
          data={data}
          guest={guest}
          purchase={purchase}
          open={open}
          close={page.itemFromLook && current ? () => open('look') : close}
          styleItem={() => {
            go('Today')
            refresh(data, style, item.id, [])
          }}
          toggleLaundry={() => items.changeLaundry([item.id], !item.laundry)}
          toggleStored={() => items.putAway([item.id], !item.stored)}
          history={() => {
            page.filterHistory(item.id)
            page.setSavedPage('Worn')
            go('Saved')
          }}
          buildOutfit={() => page.buildOutfit(undefined, item)}
          openOutfit={({ look, day: planned }) =>
            planned ? navigate.inspectPlan(look, planned) : navigate.inspectLook(look)
          }
        />
      )}
      {item && modal === 'price' && (
        <PaidPriceSheet
          item={item}
          close={() => open('item')}
          save={(cents) => items.setPrice(item, cents)}
        />
      )}
      {item && modal === 'delete' && (
        <RemoveItemSheet
          item={item}
          losses={lossesWith(data, [item.id], localDate())}
          recorded={entries.some((e) => e.piece.id === item.id)}
          remove={() => items.remove([item.id])}
          giveBack={
            entries.some((e) => e.piece.id === item.id && returnable(e, Date.now()))
              ? () => items.giveBack(item.id)
              : undefined
          }
          cancel={() => open('item')}
        />
      )}
      {modal === 'basics' && (
        <Sheet title="Pick basics" width={650} close={close}>
          <Basics
            initialCategory={page.basicsCategory}
            initialChoices={page.basicChoices}
            candidate={tab === 'Shopping' ? session.check?.piece : undefined}
            owned={personal}
            onBatch={items.addBatch}
            back={page.basicsFromAdd ? add : undefined}
          />
        </Sheet>
      )}
      {isEditorMode(modal) && (
        <EditorSheet
          mode={modal}
          recovered={recovery.wardrobe}
          guest={guest}
          item={item}
          personal={personal}
          page={page}
          items={items}
        />
      )}
      <StillCamera />
      {recovery.prompt}
      {Platform.OS === 'web' && account.kind !== 'legacy' && (
        <GuestChecks
          guest={guest}
          session={session}
          setSession={setSession}
          reviewBeforeSignIn={issue === 'tab' ? () => open('tabReview') : undefined}
        />
      )}
    </SafeAreaView>
  )
}
