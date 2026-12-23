import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Platform, useWindowDimensions, View } from 'react-native'
import * as Crypto from 'expo-crypto'
import { ArrowRight, Check, ChevronDown, ChevronRight, CopyPlus } from 'lucide-react-native'
import { useUnsavedSheet } from './sheetDismiss'
import { guestStateKey, readGuestCatalog } from './service'
import { WardrobeGrid, WardrobeSearch } from './WardrobeGrid'
import { browseWardrobe } from './wardrobeFilters'
import {
  addGuestSelections,
  coveredDays,
  dayChoice,
  dayKinds,
  guestOptions,
  guestPreview,
  selectedGuestOptions,
  type GuestCatalog,
  type GuestOptions,
} from './guestChoices'
import type { Data } from './stylist'
import {
  Action,
  Photo,
  Sheet,
  SheetFooter,
  T,
  Tap,
  accent,
  center,
  ink,
  lilac,
  line,
  muted,
  paper,
  row,
  tile,
} from './ui'

type Props = { data: Data; onAdd: (next: Data, summary: string) => void }
type Selection = { selected: Set<string>; toggle: (key: string) => void }

function CheckMark({ active }: { active: boolean }) {
  return (
    <View
      style={[
        center,
        {
          height: 23,
          width: 23,
          borderRadius: 7,
          borderWidth: 1,
          backgroundColor: active ? accent : paper,
          borderColor: active ? accent : '#bdb5c6',
        },
      ]}
    >
      {active && <Check color={paper} size={16} strokeWidth={2.5} />}
    </View>
  )
}

type PiecesProps = Selection & {
  choices: string[]
  // Left out for the few pieces an outfit is missing.
  choose?: (keys: string[], selected: boolean) => void
}

function GuestPieces({ choices, selected, toggle, choose }: PiecesProps) {
  const { width } = useWindowDimensions()
  const [query, change] = useState('')
  const previews = useMemo(() => choices.map((key) => guestPreview(key)), [choices])
  const items = query ? browseWardrobe(previews, 'All', query, {}) : previews
  const every = items.every((piece) => selected.has(piece.id))
  return (
    <>
      {choices.length > 24 && (
        <View style={row}>
          <WardrobeSearch label="Search guest items" query={query} change={change} />
        </View>
      )}
      {!items.length ? (
        <T color={muted} size={14}>
          No matches. Try another item or color.
        </T>
      ) : (
        <>
          {choose && items.length > 3 && (
            <Tap
              label={every ? 'Clear selection' : `Select all ${items.length}`}
              on={() =>
                choose(
                  items.map((piece) => piece.id),
                  !every,
                )
              }
              style={[row, { minHeight: 40, marginVertical: -6, alignSelf: 'flex-start' }]}
            >
              <T f="s" size={14} color={accent}>
                {every ? 'Clear selection' : `Select all ${items.length}`}
              </T>
            </Tap>
          )}
          <WardrobeGrid
            items={items}
            columns={width < 360 ? 2 : width < 510 ? 3 : 4}
            pageKey={query}
            selection={selected}
            onItem={(piece) => toggle(piece.id)}
          />
        </>
      )}
    </>
  )
}

function GuestOutfits({ outfits, selected, toggle }: Selection & { outfits: GuestOptions['outfits'] }) {
  const [limit, setLimit] = useState(8)
  const [expanded, expand] = useState<string>()
  return (
    <>
      {outfits.slice(0, limit).map(({ key, keys, needs }) => {
        const pieces = keys.map((id) => guestPreview(id))
        const names = pieces.map((piece) => piece.name).join(', ')
        const missing = needs.filter((id) => !selected.has(id)).length
        const open = expanded === key && !!missing
        const active = selected.has(key)
        const action = missing
          ? open
            ? 'Hide pieces for '
            : 'Choose pieces for '
          : active
            ? 'Deselect outfit with '
            : 'Save outfit with '
        const hint = open
          ? 'Choose the pieces below to complete this outfit'
          : missing
            ? `Choose ${missing} missing ${missing === 1 ? 'piece' : 'pieces'}`
            : 'Select this outfit'
        return (
          <View key={key} style={{ gap: 12 }}>
            <Tap
              selected={active}
              label={action + names}
              on={() => {
                expand(missing && !open ? key : undefined)
                if (!missing) toggle(key)
              }}
              style={{
                gap: 10,
                padding: 12,
                borderWidth: 1,
                borderRadius: 15,
                borderColor: active ? accent : line,
                backgroundColor: active ? lilac : paper,
              }}
            >
              <View style={[row, { gap: 9 }]}>
                <View style={[row, { gap: 5, flex: 1 }]}>
                  {pieces.map((piece) => (
                    <View
                      key={piece.id}
                      style={[
                        center,
                        {
                          flex: 1,
                          maxWidth: 55,
                          aspectRatio: 1,
                          backgroundColor: active ? paper : tile,
                          borderRadius: 9,
                          padding: 4,
                        },
                      ]}
                    >
                      <Photo item={piece} />
                    </View>
                  ))}
                </View>
                {open ? (
                  <ChevronDown size={18} color={accent} />
                ) : missing ? (
                  <ChevronRight size={18} color={accent} />
                ) : (
                  <CheckMark active={active} />
                )}
              </View>
              <T f="m" size={14} style={{ lineHeight: 20 }}>
                {names}
              </T>
              {!active && (
                <T color={accent} size={13} f="m">
                  {hint}
                </T>
              )}
            </Tap>
            {open && <GuestPieces choices={needs} selected={selected} toggle={toggle} />}
          </View>
        )
      })}
      {limit < outfits.length && (
        <Action secondary icon={ChevronDown} label="More outfits" on={() => setLimit(limit + 8)} />
      )}
    </>
  )
}

const dayNames = {
  plan: { title: 'Planned outfits', one: 'day', many: 'days' },
  worn: { title: 'Wear history', one: 'outfit', many: 'outfits' },
}

function GuestDays({ options, selected, toggle }: Selection & { options: GuestOptions }) {
  return (
    <>
      {dayKinds.map((kind) => {
        const all = options[kind].length
        if (!all) return null
        const ready = coveredDays(options, selected, kind).length
        const { title, one, many } = dayNames[kind]
        const active = selected.has(dayChoice(kind)) && ready > 0
        return (
          <Tap
            key={kind}
            label={(active ? 'Leave out ' : 'Bring ') + title.toLowerCase()}
            selected={active}
            disabled={!ready}
            on={() => toggle(dayChoice(kind))}
            style={[
              row,
              {
                gap: 12,
                padding: 14,
                borderWidth: 1,
                borderRadius: 15,
                borderColor: active ? accent : line,
                backgroundColor: active ? lilac : paper,
              },
            ]}
          >
            <View style={{ flex: 1, gap: 3 }}>
              <T f="s" size={15}>
                {title}
              </T>
              <T size={14} color={muted}>
                {!ready
                  ? 'Select the pieces in these outfits first.'
                  : (ready < all ? ready + ' of ' : '') + all + ' ' + (all === 1 ? one : many)}
              </T>
            </View>
            {ready > 0 && <CheckMark active={active} />}
          </Tap>
        )
      })}
    </>
  )
}

// Mount under the nested sheet's own dismissal context, so guarding a
// guest selection never replaces the profile editor's independent guard.
function ProtectSelection({ selected }: { selected: boolean }) {
  useUnsavedSheet(selected, 'your guest selection')
  return null
}

function Review({
  options,
  close,
  save,
}: {
  options: GuestOptions
  close: () => void
  save: (selected: Set<string>) => void
}) {
  const { width } = useWindowDimensions()
  const [owned, setOwned] = useState(false)
  const [review, setReview] = useState(false)
  const [selected, setSelected] = useState(() => new Set<string>())
  const sections = [
    { name: 'Wardrobe', count: options.pieces.length },
    { name: 'Outfits', count: options.outfits.length },
    { name: 'Wishlist', count: options.wishes.length },
    { name: 'Days', count: options.plan.length + options.worn.length },
  ].filter((s) => s.count)
  const [tab, setTab] = useState(sections[0].name)
  const { summary } = selectedGuestOptions(options, selected)
  const sent = useRef(false)
  function choose(keys: string[], add: boolean) {
    const next = new Set(selected)
    for (const key of keys)
      if (add) next.add(key)
      else next.delete(key)
    // An outfit can't come along without all of its pieces.
    for (const { key, needs } of options.outfits)
      if (!needs.every((piece) => next.has(piece))) next.delete(key)
    setSelected(next)
  }
  const toggle = (key: string) => choose([key], !selected.has(key))
  return (
    <Sheet title={review ? 'Choose guest items' : 'Guest items'} width={520} close={close}>
      <ProtectSelection selected={review && selected.size > 0} />
      {!review ? (
        <>
          <T color={muted} style={{ lineHeight: 22 }}>
            Recreate guest items with catalog images and colors. Your original list stays in this
            browser.
          </T>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              cursor: 'pointer',
              gap: 12,
              borderRadius: 15,
              padding: 14,
              backgroundColor: owned ? lilac : tile,
            }}
          >
            <input
              type="checkbox"
              checked={owned}
              onChange={(event) => setOwned(event.target.checked)}
              style={{ width: 21, height: 21, margin: 0, accentColor: accent, cursor: 'pointer' }}
            />
            <T f="m" size={14} style={{ flex: 1, lineHeight: 20 }}>
              These guest picks are mine. I want to add only the ones I select to this account.
            </T>
          </label>
          <SheetFooter>
            <Action
              label="Review my picks"
              icon={ArrowRight}
              disabled={!owned}
              on={() => setReview(true)}
            />
          </SheetFooter>
        </>
      ) : (
        <>
          {sections.length > 1 && (
            <View style={[row, { gap: 3, padding: 4, borderRadius: 23, backgroundColor: tile }]}>
              {sections.map(({ name }) => (
                <Tap
                  key={name}
                  label={'Guest ' + name.toLowerCase()}
                  selected={tab === name}
                  on={() => setTab(name)}
                  style={[
                    center,
                    {
                      flexGrow: 1,
                      paddingHorizontal: 7,
                      minHeight: 39,
                      borderRadius: 20,
                      backgroundColor: tab === name ? ink : tile,
                    },
                  ]}
                >
                  <T f="s" color={tab === name ? paper : muted} size={width < 365 ? 13 : 14}>
                    {name}
                  </T>
                </Tap>
              ))}
            </View>
          )}
          <T size={14} color={muted} style={{ lineHeight: 20 }}>
            {tab === 'Outfits'
              ? 'Use pieces you select or already own. We’ll save these as Everyday outfits.'
              : tab === 'Wishlist'
                ? 'Choose wishlist items to recreate. Prices and store links stay in your guest list.'
                : tab === 'Days'
                  ? 'Outfits come along on their dates if you select or own all of their pieces. Notes stay in your guest list.'
                  : 'Choose basics to add. We’ve hidden pieces you already own.'}
          </T>
          {tab === 'Outfits' ? (
            <GuestOutfits outfits={options.outfits} selected={selected} toggle={toggle} />
          ) : tab === 'Days' ? (
            <GuestDays options={options} selected={selected} toggle={toggle} />
          ) : (
            <GuestPieces
              key={tab}
              choices={tab === 'Wardrobe' ? options.pieces : options.wishes}
              selected={selected}
              toggle={toggle}
              choose={choose}
            />
          )}
          <SheetFooter>
            <View style={{ gap: 9 }}>
              {!!summary && (
                <View accessibilityLiveRegion="polite">
                  <T color={muted} size={14} style={{ textAlign: 'center' }}>
                    {summary}
                  </T>
                </View>
              )}
              <Action
                label="Add to my account"
                disabled={!summary || !owned}
                on={() => {
                  if (!summary || !owned || sent.current) return
                  sent.current = true
                  save(selected)
                }}
              />
            </View>
          </SheetFooter>
        </>
      )}
    </Sheet>
  )
}

export function GuestImport({ data, onAdd }: Props) {
  const [catalog, setCatalog] = useState<GuestCatalog>()
  const [open, show] = useState(false)
  const [changed, alertChange] = useState(false)
  useEffect(() => {
    if (Platform.OS !== 'web') return
    let revision = 0
    const load = () => {
      const reading = ++revision
      void readGuestCatalog().then((source) => {
        if (reading === revision) setCatalog(source)
      })
    }
    // A changed guest list is a new source. Revoke the prior selection and
    // require fresh ownership confirmation before displaying any of it.
    const invalidate = (event: StorageEvent) => {
      if (event.key !== null && event.key !== guestStateKey) return
      setCatalog(undefined)
      show(false)
      alertChange(true)
      load()
    }
    window.addEventListener('storage', invalidate)
    load()
    return () => {
      revision++
      window.removeEventListener('storage', invalidate)
    }
  }, [])
  const options = useMemo(() => catalog && guestOptions(catalog, data), [catalog, data])
  const notice = changed && (
    <View accessibilityLiveRegion="polite">
      <T size={14} color={muted} style={{ lineHeight: 20 }}>
        Guest items changed in another tab. Review them again before adding.
      </T>
    </View>
  )
  if (
    !catalog ||
    !options ||
    ![options.pieces, options.outfits, options.wishes, options.plan, options.worn].some((o) => o.length)
  )
    return notice
  return (
    <>
      {notice}
      <Tap
        label="Bring your guest items"
        on={() => {
          alertChange(false)
          show(true)
        }}
        style={[row, { padding: 14, gap: 10, backgroundColor: lilac, borderRadius: 14 }]}
      >
        <CopyPlus color={accent} size={18} />
        <T color={accent} f="s" size={14} style={{ flex: 1 }}>
          Bring your guest items
        </T>
        <ChevronRight color={accent} size={17} />
      </Tap>
      {open && (
        <Review
          options={options}
          close={() => show(false)}
          save={(selected) => {
            const result = addGuestSelections(data, catalog, selected, () => Crypto.randomUUID())
            show(false)
            if (result) onAdd(result.next, result.summary)
          }}
        />
      )}
    </>
  )
}
