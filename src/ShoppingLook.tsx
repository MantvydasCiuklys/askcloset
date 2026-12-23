import { OutfitCardButton } from './OutfitCardButton'
import React, { useMemo, useState } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { Bookmark, CalendarPlus, Check, Heart, Repeat2, RotateCcw, Pin } from 'lucide-react-native'
import { keyFor, makeLook, type Look, type Piece } from './stylist'
import type { Idea, checkPurchase } from './purchase'
import { describeSwap } from './findAdvice'
import { Collage } from './Outfit'
import {
  T,
  Tap,
  Round,
  Photo,
  Sheet,
  SheetFooter,
  Action,
  accent,
  tile,
  muted,
  row,
  center,
  line,
  lilac,
  ink,
  spread,
} from './ui'

type Props = {
  idea: Idea
  check: Pick<ReturnType<typeof checkPurchase>, 'alternativesFor' | 'variants'>
  initial?: Piece
  useOwned: boolean
  sample: boolean
  saved: Look[]
  wishlisted: boolean
  canWish: boolean
  onWish: (chosen: Idea) => void
  onPersonal?: () => void
  onSave: (look: Look) => void
  onPlan: (look: Look) => void
  close: () => void
}

function preview(idea: Idea, wearing?: Piece) {
  return wearing ? [wearing, ...idea.items.slice(1)] : idea.items
}

type Slot = { index: number; options: Idea[] }

function swapSlots(check: Props['check'], idea: Idea, wearing?: Piece): Slot[] {
  return idea.items.flatMap((_, index) => {
    const options = check.variants(idea, index, wearing)
    return options.length ? [{ index, options }] : []
  })
}

// Keep the draft in this view. Closing the swap screen never changes a
// wishlist, planned outfit, or even the outfit the shopper started with.
function SwapPieces({
  idea,
  check,
  wearing,
  start,
  finish,
  cancel,
}: {
  idea: Idea
  check: Props['check']
  wearing?: Piece
  start: number
  finish: (choice: Idea) => void
  cancel: () => void
}) {
  const [draft, choose] = useState(idea)
  const [slot, focus] = useState(start)
  const { width, height } = useWindowDimensions()
  const columns = width < 430 ? 3 : 4
  const slots = useMemo(() => swapSlots(check, draft, wearing), [check, draft, wearing])
  const active = slots.find((s) => s.index === slot) ?? slots[0]
  const target = active?.index ?? slot
  const shown = preview(draft, wearing)
  // Use a stable tile order as the shopper tries the same pieces back and forth.
  const choices = [draft, ...(active?.options ?? [])].sort((a, b) => {
    const before = idea.items[target].id
    const left = a.items[target],
      right = b.items[target]
    return (
      Number(right.id === before) - Number(left.id === before) || left.name.localeCompare(right.name)
    )
  })
  return (
    <Sheet title="Swap pieces" close={cancel} width={532}>
      <View style={{ gap: 10 }}>
        <Collage
          items={shown}
          tint={wearing ? 1 : 0}
          style={{
            width: '100%',
            borderRadius: 17,
            ...(height < 500 ? { height: 92 } : { aspectRatio: height < 680 ? 2.2 : 1.75 }),
          }}
        />
        <View style={[row, { gap: 7 }]}>
          <Pin size={15} color={accent} />
          <T f="m" size={14} color={muted} lines={1} style={{ flex: 1 }}>
            Keeping {shown[0].name}
          </T>
        </View>
      </View>
      <View style={[row, { gap: 6, flexWrap: 'wrap' }]}>
        {slots.map(({ index }) => {
          const selected = index === target
          const label = shown[index].category
          return (
            <Tap
              key={label}
              on={() => focus(index)}
              selected={selected}
              label={'Swap ' + label.toLowerCase()}
              style={[
                center,
                {
                  paddingHorizontal: width < 410 ? 10 : 13,
                  minHeight: 36,
                  borderWidth: 1,
                  borderRadius: 22,
                  backgroundColor: selected ? ink : 'white',
                  borderColor: selected ? ink : line,
                },
              ]}
            >
              <T size={13} f="m" color={selected ? 'white' : ink}>
                {label}
              </T>
            </Tap>
          )
        })}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14, marginHorizontal: -5 }}>
        {choices.map((option) => {
          const p = option.items[target]
          const selected = shown[target].id === p.id
          return (
            <Tap
              key={p.id}
              selected={selected}
              label={'Try ' + p.name}
              on={() => choose(option)}
              style={{ width: columns === 3 ? '33.333%' : '25%', gap: 6, paddingHorizontal: 5 }}
            >
              <View
                style={[
                  center,
                  {
                    aspectRatio: 1.15,
                    width: '100%',
                    padding: 7,
                    borderRadius: 13,
                    backgroundColor: selected ? lilac : tile,
                    borderWidth: 1.5,
                    borderColor: selected ? accent : 'transparent',
                  },
                ]}
              >
                <Photo item={p} shadow />
                {selected && (
                  <View
                    style={[
                      center,
                      {
                        position: 'absolute',
                        top: 5,
                        right: 5,
                        borderRadius: 12,
                        width: 21,
                        height: 21,
                        backgroundColor: accent,
                      },
                    ]}
                  >
                    <Check size={14} color="white" strokeWidth={2.5} />
                  </View>
                )}
              </View>
              <T
                size={13}
                f="m"
                color={selected ? accent : ink}
                lines={2}
                style={{ textAlign: 'center' }}
              >
                {p.name}
              </T>
            </Tap>
          )
        })}
      </View>
      <SheetFooter>
        <View style={[row, { gap: 10 }]}>
          <Action label="Cancel" secondary on={cancel} style={{ flex: 1, paddingHorizontal: 7 }} />
          <Action
            label="Done"
            icon={Check}
            on={() => finish(draft)}
            style={{ flex: 1.25, paddingHorizontal: 7 }}
          />
        </View>
      </SheetFooter>
    </Sheet>
  )
}

export function ShoppingLook({
  idea: original,
  check,
  initial,
  useOwned,
  sample,
  saved,
  wishlisted,
  canWish,
  onWish,
  onPersonal,
  onSave,
  onPlan,
  close,
}: Props) {
  const [idea, setIdea] = useState(original)
  const [slot, edit] = useState<number>()
  const [picked, setPicked] = useState(initial?.id)
  const [owned, setOwned] = useState(useOwned)
  const { width, height } = useWindowDimensions()
  const tiny = width < 380
  const alternatives = check.alternativesFor(idea)
  const swap = alternatives.find((p) => p.id === picked) ?? alternatives[0]
  const wearing = owned ? swap : undefined
  // A real find with sample clothes is a preview, even after swapping
  // the find for a sample alternative. The example-only flow stays editable.
  const samplePreview = sample && !canWish
  const slots = useMemo(() => swapSlots(check, idea, wearing), [check, idea, wearing])
  const shown = preview(idea, wearing)
  const look = { ...makeLook(shown, idea.occasion), title: shown[0].name }
  const hasSaved = saved.some((l) => keyFor(l) === keyFor(look))
  const changed = idea.items.some((p, i) => original.items[i].id !== p.id)
  if (slot !== undefined)
    return (
      <SwapPieces
        idea={idea}
        check={check}
        wearing={wearing}
        start={slot}
        cancel={() => edit(undefined)}
        finish={(choice) => {
          setIdea(choice)
          edit(undefined)
        }}
      />
    )
  return (
    <Sheet title={idea.occasion + ' outfit'} close={close} width={532}>
      {!!alternatives.length && (
        <View style={[row, { backgroundColor: tile, padding: 4, borderRadius: 14 }]}>
          {['New piece', sample ? 'Sample alternative' : 'Owned alternative'].map((s, i) => (
            <Tap
              key={i}
              label={s}
              on={() => setOwned(!!i)}
              selected={owned === !!i}
              style={[
                center,
                {
                  backgroundColor: owned === !!i ? 'white' : tile,
                  borderRadius: 11,
                  flex: 1,
                  minHeight: 40,
                },
              ]}
            >
              <T size={tiny ? 12.5 : 14} f="m">
                {s}
              </T>
            </Tap>
          ))}
        </View>
      )}
      <Collage
        items={shown}
        tint={wearing ? 1 : 0}
        style={{
          width: '100%',
          borderRadius: 17,
          ...(height < 500 ? { height: 130 } : { aspectRatio: 1.55 }),
        }}
      >
        <OutfitCardButton
          source={{ items: shown, occasion: idea.occasion, sample, find: idea.items[0], owned: swap }}
        />
      </Collage>
      {wearing && alternatives.length > 1 && (
        <View style={{ gap: 9 }}>
          <T f="s" size={14}>
            Swap the {idea.items[0].category === 'Shoes' ? 'shoes' : 'store item'} for
          </T>
          <View style={[row, { gap: 9, flexWrap: 'wrap' }]}>
            {alternatives.map((p) => (
              <Tap
                key={p.id}
                selected={p.id === wearing.id}
                label={'Use ' + p.name}
                style={{
                  height: 57,
                  width: 57,
                  padding: 6,
                  borderRadius: 13,
                  backgroundColor: p.id === wearing.id ? lilac : tile,
                  borderWidth: 1.5,
                  borderColor: p.id === wearing.id ? accent : 'transparent',
                }}
                on={() => setPicked(p.id)}
              >
                <Photo item={p} />
              </Tap>
            ))}
          </View>
        </View>
      )}
      <T color={muted} style={{ lineHeight: 22 }}>
        {wearing
          ? describeSwap(idea.items[0], wearing, sample)
          : sample
            ? idea.tip.replace(/\byour /gi, 'the sample ')
            : idea.tip}
      </T>
      <View style={{ borderTopWidth: 1, borderColor: line, gap: 10, paddingTop: 12 }}>
        {changed && (
          <View style={spread}>
            <T size={14} f="s">
              Your changes
            </T>
            <Tap
              label="Reset outfit"
              on={() => {
                setIdea(original)
                setPicked(initial?.id)
              }}
              style={[row, { gap: 5, minHeight: 34 }]}
            >
              <RotateCcw size={14} color={accent} />
              <T size={14} color={accent} f="s">
                Reset
              </T>
            </Tap>
          </View>
        )}
        {shown.map((garment, i) => {
          const canEdit = slots.some((s) => s.index === i)
          const content = (
            <>
              <View
                style={{ width: 45, height: 45, padding: 5, borderRadius: 10, backgroundColor: tile }}
              >
                <Photo item={garment} />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <T f="m" lines={2}>
                  {garment.name}
                </T>
                <T color={i || wearing ? muted : accent} size={13}>
                  {!i && !wearing ? 'New piece' : sample ? 'Sample' : 'Owned'}
                </T>
              </View>
            </>
          )
          return canEdit ? (
            <Tap
              key={garment.id}
              label={'Swap ' + garment.name}
              on={() => edit(i)}
              style={[row, { gap: 12 }]}
            >
              {content}
              <View
                style={[
                  row,
                  {
                    gap: 5,
                    backgroundColor: lilac,
                    paddingHorizontal: 11,
                    minHeight: 34,
                    borderRadius: 18,
                  },
                ]}
              >
                <Repeat2 size={16} color={accent} />
                <T size={13} f="s" color={accent}>
                  Swap
                </T>
              </View>
            </Tap>
          ) : (
            <View key={garment.id} style={[row, { gap: 12 }]}>
              {content}
            </View>
          )
        })}
      </View>
      {samplePreview ? (
        onPersonal && (
          <SheetFooter>
            <Action label="Check my wardrobe" on={onPersonal} />
          </SheetFooter>
        )
      ) : wearing ? (
        <SheetFooter>
          <View style={[row, { gap: 10 }]}>
            <Action
              icon={hasSaved ? Check : Heart}
              label={hasSaved ? 'Remove from saved' : 'Save outfit'}
              secondary={hasSaved}
              on={() => onSave(look)}
              style={{ flex: 1, paddingHorizontal: 8 }}
            />
            <Round icon={CalendarPlus} label="Plan this outfit" size={48} on={() => onPlan(look)} />
          </View>
        </SheetFooter>
      ) : canWish ? (
        <SheetFooter>
          <Action
            icon={Bookmark}
            label={wishlisted ? 'Update wishlist outfit' : 'Save find and outfit'}
            on={() => onWish(idea)}
            secondary
          />
        </SheetFooter>
      ) : null}
    </Sheet>
  )
}
