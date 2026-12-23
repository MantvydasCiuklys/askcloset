import React, { useMemo, useState } from 'react'
import { Platform, useWindowDimensions, View } from 'react-native'
import {
  Archive,
  ArchiveRestore,
  Box,
  Camera,
  ChevronRight,
  Pencil,
  Plus,
  ShoppingBag,
  Sparkles,
  StickyNote,
  Tag,
  Trash2,
  WashingMachine,
} from 'lucide-react-native'
import { basicColors, knownColor } from './basicColors'
import { fabricLabel } from './fabric'
import { euro, type ShoppingEntry } from './journal'
import { itemOutfits, type ItemOutfit } from './itemOutfits'
import { Collage } from './Outfit'
import { dayLabel } from './planDates'
import { completeOutfit } from './outfitBase'
import { isPersonal, localDate, partOf, recommend, type Piece, type Data } from './stylist'
import { WearSummary } from './WearHistory'
import {
  Action,
  Photo,
  Sheet,
  SheetFooter,
  T,
  Tap,
  accent,
  ink,
  center,
  muted,
  row,
  spread,
  tile,
} from './ui'

type ActionName = 'edit' | 'purchase' | 'price' | 'delete' | 'replace' | 'view3d' | 'attach3d'

type Props = {
  item: Piece
  data: Data
  guest: boolean
  purchase?: ShoppingEntry
  open: (action: ActionName) => void
  close: () => void
  styleItem: () => void
  toggleLaundry: () => void
  toggleStored: () => void
  history: () => void
  buildOutfit: () => void
  openOutfit: (outfit: ItemOutfit) => void
}

const shown = 4

function OutfitStrip({ data, item, open }: { data: Data; item: Piece; open: Props['openOutfit'] }) {
  const { width } = useWindowDimensions()
  const outfits = useMemo(() => itemOutfits(data, item.id, localDate()), [data, item.id])
  // Before a piece is in any outfit, show two different ways to wear it.
  const ideas = useMemo<ItemOutfit[]>(() => {
    if (outfits.length || !isPersonal(item) || item.laundry || item.stored) return []
    const looks = recommend(data, 'Any style', item.id, 0).filter((look) =>
      completeOutfit(partOf(data.items, look)),
    )
    const other = looks.find((look) => look.title !== looks[0].title)
    return [...looks.slice(0, 1), ...(other ? [other] : [])].map((look) => ({ look }))
  }, [outfits, data, item])
  const [all, showAll] = useState(false)
  const suggested = !outfits.length
  if (suggested && !ideas.length) return null
  const rest = outfits.length - shown
  return (
    <View style={{ gap: 9, paddingTop: 4 }}>
      <View style={[spread, { gap: 8 }]}>
        <T f="s" size={15} heading={2}>
          {suggested ? 'Outfit ideas' : 'In your outfits'}
        </T>
        {rest > 0 && (
          <Tap
            label={all ? 'Show fewer outfits' : 'Show all ' + outfits.length + ' outfits'}
            on={() => showAll(!all)}
            style={[center, { minHeight: 36, marginVertical: -8 }]}
          >
            <T f="s" size={14} color={accent}>
              {all ? 'Show less' : '+' + rest + ' more'}
            </T>
          </Tap>
        )}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>
        {(suggested ? ideas : all ? outfits : outfits.slice(0, shown)).map((outfit, i) => {
          const { look, day } = outfit
          const caption = day ? dayLabel(day) : look.occasion
          return (
            <Tap
              key={(day ?? 'saved') + look.ids.join()}
              label={
                'Open ' +
                look.title +
                ', ' +
                (day ? 'planned for ' : suggested ? 'idea for ' : 'saved for ') +
                caption
              }
              on={() => open(outfit)}
              style={{ width: width < 600 ? '48%' : '23.5%', gap: 5 }}
            >
              <Collage
                items={partOf(data.items, look)}
                tint={i}
                style={{ width: '100%', aspectRatio: 1.5, borderRadius: 13 }}
              />
              <T f="m" size={13} lines={1}>
                {look.title}
              </T>
              <T size={13} color={day ? accent : muted} lines={1}>
                {caption}
              </T>
            </Tap>
          )
        })}
      </View>
    </View>
  )
}

export function ItemDetails({
  item,
  data,
  guest,
  purchase,
  open,
  close,
  styleItem,
  toggleLaundry,
  toggleStored,
  history,
  buildOutfit,
  openOutfit,
}: Props) {
  const { width, height } = useWindowDimensions()
  const compact = height < 680
  const split = width >= 660 || (width >= 500 && height < 500)
  const personal = isPersonal(item)
  const paid = purchase ? purchase.priceCents : item.paidCents
  const Heading = purchase ? ShoppingBag : Tag
  const model = Platform.OS === 'web' && personal
  const tone = basicColors[knownColor(item.color) ?? item.color]
  const description = [item.color, item.category, item.style, fabricLabel(item)]
    .filter(Boolean)
    .join(' · ')
  const info = item.template
    ? guest
      ? model
        ? 'Reference image. Sign in to add your photo or a 3D view.'
        : 'Reference image. Sign in on the web to add your photo.'
      : 'This is a reference image. Add your photo for a closer comparison.'
    : !personal
      ? 'Sample wardrobe'
      : undefined
  // How a piece is worn matters more than its price or picture source. On a
  // phone, where everything is in one column, its outfits come before those.
  const outfits = (
    <>
      <OutfitStrip key={item.id} data={data} item={item} open={openOutfit} />
      {personal && !item.stored && (
        <Tap
          label="Create an outfit with this"
          on={buildOutfit}
          style={[row, { minHeight: 44, gap: 8, alignSelf: 'flex-start' }]}
        >
          <Plus size={17} color={accent} />
          <T f="s" size={14} color={accent}>
            Create an outfit with this
          </T>
        </Tap>
      )}
    </>
  )
  return (
    <Sheet title={item.name} close={close} width={split ? 694 : 478}>
      <View style={{ flexDirection: split ? 'row' : 'column', gap: split ? 18 : 8 }}>
        <View
          style={{
            ...(split ? { width: width < 560 ? ('34%' as const) : ('40%' as const) } : {}),
            height: split
              ? Math.max(120, Math.min(296, height - 168))
              : Math.min(266, width * 0.64, height * 0.3),
            padding: compact ? 12 : 18,
            backgroundColor: tile,
            borderRadius: 19,
          }}
        >
          <Photo item={item} shadow />
        </View>
        <View style={{ ...(split ? { flex: 1 } : {}), gap: height < 360 ? 4 : compact ? 7 : 10 }}>
          <View style={[row, { gap: 8 }]}>
            {!!tone && (
              <View
                style={{
                  width: 13,
                  height: 13,
                  borderRadius: 7,
                  backgroundColor: tone,
                  borderColor: '#24172c26',
                  borderWidth: 1,
                }}
              />
            )}
            <T f="m" size={14} style={{ flex: 1, lineHeight: 20 }}>
              {description}
            </T>
            <Tap
              label="Delete item"
              on={() => open('delete')}
              style={[center, { width: 44, height: 44, borderRadius: 22 }]}
            >
              <Trash2 size={18} color={muted} />
            </Tap>
          </View>
          {!!item.note && (
            <View style={[row, { gap: 10, alignItems: 'flex-start' }]}>
              <StickyNote size={18} color={accent} style={{ marginTop: 1 }} />
              <T size={14} style={{ flex: 1, lineHeight: 20 }}>
                {item.note}
              </T>
            </View>
          )}
          {item.laundry && (
            <View style={[row, { gap: 7 }]}>
              <WashingMachine size={17} color={accent} />
              <T f="s" size={14} color={accent} style={{ flex: 1 }}>
                In laundry · Paused for outfits
              </T>
            </View>
          )}
          {item.stored && (
            <View style={[row, { gap: 7 }]}>
              <Archive size={17} color={accent} />
              <T f="s" size={14} color={accent} style={{ flex: 1 }}>
                Put away · Left out of new outfits
              </T>
            </View>
          )}
          {personal && <WearSummary data={data} item={item} open={history} />}
          {!split && outfits}
          {(purchase || personal) && (
            <Tap
              label={purchase ? 'Edit purchase details' : 'Price paid'}
              hint={paid === undefined ? 'Add what you paid' : 'Paid ' + euro(paid)}
              on={() => open(purchase ? 'purchase' : 'price')}
              style={[row, { gap: 10, minHeight: 44 }]}
            >
              <Heading size={19} color={accent} />
              <T f="s" size={15} style={{ flex: 1 }}>
                {purchase ? 'Purchase details' : 'Price paid'}
              </T>
              <T f="m" color={paid === undefined ? accent : ink} size={14}>
                {paid === undefined ? 'Add price' : euro(paid)}
              </T>
              <ChevronRight size={17} color={muted} />
            </Tap>
          )}
          {personal && !item.stored && !item.laundry && (
            <Tap
              label="Put away"
              hint="Leave this out of new outfits until you take it out"
              on={toggleStored}
              style={[row, { gap: 10, minHeight: 44 }]}
            >
              <Archive size={19} color={accent} />
              <T f="s" size={15} style={{ flex: 1 }}>
                Put away
              </T>
              <T size={14} color={muted}>
                For another season
              </T>
            </Tap>
          )}
          {!!info && (
            <T color={muted} size={14} style={{ lineHeight: 20 }}>
              {info}
            </T>
          )}
          {(item.template || model) && (
            <View style={[row, { gap: 8, flexWrap: 'wrap' }]}>
              {!!item.template && (
                <Action
                  label="Add my photo"
                  secondary
                  icon={Camera}
                  on={() => open('replace')}
                  style={{ flexGrow: 1, paddingHorizontal: 8, height: 46 }}
                />
              )}
              {model && (
                <Action
                  label={item.modelId ? 'View in 3D' : 'Add 3D view'}
                  secondary
                  icon={Box}
                  on={() => open(item.modelId ? 'view3d' : 'attach3d')}
                  style={{ flexGrow: 1, paddingHorizontal: 8, height: 46 }}
                />
              )}
            </View>
          )}
        </View>
      </View>
      {split && outfits}
      <SheetFooter>
        <View style={[row, { gap: 8 }]}>
          <Action
            label={item.laundry ? 'Mark clean' : item.stored ? 'Take out' : 'Style this item'}
            icon={item.laundry ? WashingMachine : item.stored ? ArchiveRestore : Sparkles}
            on={item.laundry ? toggleLaundry : item.stored ? toggleStored : styleItem}
            style={{ flex: 1, paddingHorizontal: 7, height: 48 }}
          />
          {!item.laundry &&
            !item.stored &&
            (split ? (
              <Action
                secondary
                label="To laundry"
                icon={WashingMachine}
                on={toggleLaundry}
                style={{ height: 48 }}
              />
            ) : (
              <Tap
                label="To laundry"
                on={toggleLaundry}
                style={[center, { minWidth: 60, minHeight: 48, gap: 3, borderRadius: 12 }]}
              >
                <WashingMachine size={19} color={ink} />
                <T f="m" size={12}>
                  Laundry
                </T>
              </Tap>
            ))}
          {split ? (
            <Action
              secondary
              label="Edit item"
              icon={Pencil}
              on={() => open('edit')}
              style={{ height: 48 }}
            />
          ) : (
            <Tap
              label="Edit item"
              on={() => open('edit')}
              style={[center, { minWidth: 46, minHeight: 48, gap: 3, borderRadius: 12 }]}
            >
              <Pencil size={19} color={ink} />
              <T f="m" size={12}>
                Edit
              </T>
            </Tap>
          )}
        </View>
      </SheetFooter>
    </Sheet>
  )
}
