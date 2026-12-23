import React, { useMemo, useState } from 'react'
import { ScrollView, View, useWindowDimensions } from 'react-native'
import { CalendarDays, Check, Heart, Shirt } from 'lucide-react-native'
import { ChoiceField } from './ChoiceField'
import { Collage } from './Outfit'
import { byFit } from './dailyRanking'
import { nextStep, togglePiece, withoutRivals } from './outfitBuilder'
import { dayLabel } from './planDates'
import {
  categories,
  closetItems,
  keyFor,
  makeLook,
  occasions,
  partOf,
  type Category,
  type Data,
  type Look,
  type Piece,
} from './stylist'
import { Action, Sheet, SheetFooter, T, Tags, center, lilac, accent, muted, row } from './ui'
import { useUnsavedSheet } from './sheetDismiss'
import { searchWardrobe } from './wardrobeFilters'
import { WardrobeGrid, WardrobeSearch } from './WardrobeGrid'
import { wasWorn, wearOf } from './wear'

type Props = {
  data: Data
  original?: Look
  // A new outfit can begin with a piece that was open.
  start?: Piece
  // Changes to a planned outfit are confirmed on its own sheet.
  planned?: boolean
  // A day that has passed. The outfit is logged as worn instead of saved.
  day?: string
  save: (look: Look) => void
  close: () => void
}

function ProtectOutfit({ started }: { started: boolean }) {
  useUnsavedSheet(started, 'the outfit you started')
  return null
}

// An outfit someone already has in mind, instead of one the stylist suggests.
export function BuildOutfit({ data, original, start, planned, day, save, close }: Props) {
  const { width, height } = useWindowDimensions()
  const [outfit, change] = useState<Piece[]>(() =>
    original ? partOf(data.items, original) : start ? [start] : [],
  )
  const [occasion, setOccasion] = useState(original?.occasion ?? data.occasion)
  const [category, setCategory] = useState<Category | 'All'>('All')
  const [query, search] = useState('')
  // The pieces of the outfit come first, so that one can be taken out without a search.
  const items = useMemo(() => {
    const pool = closetItems(data.items, original?.ids[0] ?? start?.id)
    const inside = (p: Piece) => p.id === start?.id || !!original?.ids.includes(p.id)
    return [...pool.filter(inside), ...pool.filter((p) => !inside(p))]
  }, [data.items, original, start])
  // Within one category, the pieces that suit what is already chosen come first.
  // The choice in this category itself doesn't count, so tapping never reorders the list.
  const { visible, closeMatches, ranked } = useMemo(() => {
    const found = searchWardrobe(items, category, query, {})
    const rest = category === 'All' ? [] : withoutRivals(outfit, category)
    if (!rest.length || query.trim()) return { ...found, ranked: false }
    return { ...found, visible: byFit(found.visible, rest, occasion), ranked: true }
  }, [items, category, query, outfit, occasion])
  const selection = new Set(outfit.map((p) => p.id))
  const tabs = ['All', ...categories.filter((c) => items.some((p) => p.category === c))]
  const step = nextStep(outfit)
  const look: Look = {
    ...makeLook(outfit, occasion),
    ...(original?.named && { title: original.title, named: true }),
  }
  const isSaved = (l: Look) => data.saved.some((s) => keyFor(s) === keyFor(l))
  const same = !!original && keyFor(look) === keyFor(original)
  const unchanged = same && occasion === original.occasion
  const known = !step && !same && !planned && (day ? wasWorn(data, wearOf(look, day)) : isSaved(look))
  const washing = day ? [] : outfit.filter((p) => p.laundry)
  const note = known
    ? day
      ? 'Already logged for this day.'
      : 'You already saved this outfit.'
    : washing.length
      ? 'In the laundry: ' + (washing.length === 1 ? washing[0].name : washing.length + ' pieces')
      : step
        ? 'A top, bottoms and shoes, or a dress and shoes.'
        : occasion
  const small = width < 530
  // On a short screen the clothes to pick from need the room more than the preview.
  const short = height < 600
  const beside = height < 500 && width >= 530
  const preview = short
    ? { width: 68, height: 48, borderRadius: 10 }
    : { width: small ? 96 : 124, height: small ? 68 : 88, borderRadius: 13 }
  return (
    <Sheet
      title={day ? dayLabel(day) : original ? 'Change outfit' : 'Create an outfit'}
      close={close}
      width={620}
    >
      <ProtectOutfit
        started={original ? !unchanged : outfit.some((p) => p.id !== start?.id) && !known}
      />
      <View style={[row, { gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }]}>
        <View style={{ flexGrow: 1, flexBasis: 190 }}>
          <ChoiceField
            name="Occasion"
            value={occasion}
            list={occasions}
            icon={CalendarDays}
            onChange={setOccasion}
          />
        </View>
        {items.length > 9 && (
          <View style={[row, { flexGrow: 1, flexBasis: 230 }]}>
            <WardrobeSearch label="Find a piece" query={query} change={search} />
          </View>
        )}
      </View>
      {short ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>
          <Tags list={tabs} active={category} on={setCategory} />
        </ScrollView>
      ) : (
        <Tags list={tabs} active={category} on={setCategory} />
      )}
      {closeMatches && (
        <T size={14} color={muted}>
          Close matches
        </T>
      )}
      {ranked && visible.length > 2 && (
        <T size={14} color={muted}>
          Best matches first
        </T>
      )}
      {/* A short category must not make the whole sheet jump. */}
      <View style={{ minHeight: Math.min(270, height * 0.3) }}>
        {visible.length ? (
          <WardrobeGrid
            items={visible}
            pageKey={category + query}
            columns={width < 370 ? 2 : small ? 3 : 5}
            selection={selection}
            onItem={(piece) => change(togglePiece(outfit, piece))}
          />
        ) : (
          <T color={muted} style={{ textAlign: 'center', paddingVertical: 22, lineHeight: 22 }}>
            {category === 'All' || items.some((p) => p.category === category)
              ? 'No matches'
              : `You have no ${category.toLowerCase()} in your wardrobe yet. Add ${
                  category === 'Shoes' ? 'a pair' : 'some'
                } to complete an outfit.`}
          </T>
        )}
      </View>
      <SheetFooter>
        <View style={{ gap: short ? 8 : 11, flexDirection: beside ? 'row' : 'column' }}>
          {/* The button already names the first piece to choose, and the clothes need the room. */}
          {!(short && !beside && !outfit.length) && (
            <View style={[row, { gap: 13 }, beside && { flex: 1 }]}>
              {outfit.length ? (
                <Collage items={outfit} style={preview} />
              ) : (
                !short && (
                  <View style={[center, preview, { backgroundColor: lilac }]}>
                    <Shirt size={24} color={accent} strokeWidth={1.6} />
                  </View>
                )
              )}
              <View accessibilityLiveRegion="polite" style={{ flex: 1, gap: 3 }}>
                <T f="s" size={15} lines={2}>
                  {step
                    ? outfit.length
                      ? outfit.length + (outfit.length === 1 ? ' piece' : ' pieces')
                      : 'Pick your pieces'
                    : look.title}
                </T>
                <T size={14} color={muted} lines={2} style={{ lineHeight: 19 }}>
                  {note}
                </T>
              </View>
            </View>
          )}
          {step ? (
            <Action
              label={step.label}
              secondary
              // The list already shows them.
              disabled={category === step.category && !query}
              on={() => {
                setCategory(step.category)
                search('')
              }}
            />
          ) : (
            <Action
              label={
                day
                  ? 'Log outfit'
                  : planned
                    ? 'Use these pieces'
                    : original && isSaved(original)
                      ? 'Save changes'
                      : 'Save outfit'
              }
              icon={planned || day ? Check : Heart}
              disabled={known || unchanged}
              on={() => {
                close()
                save(look)
              }}
            />
          )}
        </View>
      </SheetFooter>
    </Sheet>
  )
}
