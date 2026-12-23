import React, { useMemo, useState } from 'react'
import { View, useWindowDimensions, TextInput } from 'react-native'
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react-native'
import type { Data } from './stylist'
import { compareWishes, euro, euroCents, type ShoppingEntry } from './journal'
import { verdictColors } from './Comparison'
import { Collage } from './Outfit'
import {
  Action,
  font,
  Photo,
  Round,
  Sheet,
  T,
  Tap,
  accent,
  center,
  ink,
  lilac,
  line,
  muted,
  row,
  spread,
  tile,
} from './ui'

type Props = {
  data: Data
  entries: ShoppingEntry[]
  onPrice?: (id: string, cents?: number) => void
  basics?: () => void
  hidden?: boolean
  close: () => void
} & (
  | { current: ShoppingEntry; onCheck?: never }
  | { current?: undefined; onCheck: (entry: ShoppingEntry) => void }
)

type Detail = { index: number; kind: 'similar' | 'outfit'; page: number }

// Unsaved checks can have a temporary price. The saved journal is read-only here.
function Price({
  entry,
  position,
  update,
}: {
  entry: ShoppingEntry
  position: number
  update: (id: string, cents?: number) => void
}) {
  const [text, set] = useState(entry.priceCents === undefined ? '' : (entry.priceCents / 100).toFixed(2))
  const invalid = !!text.trim() && euroCents(text) === undefined
  return (
    <View style={{ gap: 3 }}>
      <View
        style={[
          row,
          {
            gap: 5,
            paddingHorizontal: 9,
            borderRadius: 11,
            borderWidth: 1,
            borderColor: invalid ? '#a13737' : line,
            height: 39,
          },
        ]}
      >
        <T color={muted} size={15}>
          €
        </T>
        <TextInput
          value={text}
          accessibilityLabel={'Price for item ' + position}
          placeholder="Add price"
          placeholderTextColor={muted}
          style={{ flex: 1, minWidth: 0, color: ink, fontFamily: font.m, fontSize: 15 }}
          keyboardType="decimal-pad"
          maxLength={12}
          onChangeText={(value) => {
            set(value)
            update(entry.piece.id, euroCents(value))
          }}
          onBlur={() => {
            const cents = euroCents(text)
            if (cents !== undefined) set((cents / 100).toFixed(2))
          }}
        />
      </View>
      {invalid && (
        <T size={12} color="#a13737">
          Use 79 or 79.95
        </T>
      )}
    </View>
  )
}

export function WishlistComparison({
  entries,
  data,
  close,
  onCheck,
  current,
  onPrice,
  basics,
  hidden,
}: Props) {
  const { width, height } = useWindowDimensions()
  const small = width < 640
  const compact = small || height < 955
  const chooseCount = current ? 1 : 2
  const [chosenIds, pick] = useState<string[]>(() =>
    entries.length === chooseCount ? entries.map((e) => e.piece.id) : [],
  )
  const chosenEntries = useMemo(
    () => chosenIds.flatMap((id) => entries.filter((e) => e.piece.id === id)),
    [entries, chosenIds],
  )
  const [detail, show] = useState<Detail>()
  const comparison = useMemo(() => {
    if (chosenEntries.length !== chooseCount) return
    return current
      ? compareWishes(data, current, chosenEntries[0])
      : compareWishes(data, chosenEntries[0], chosenEntries[1])
  }, [data, current, chosenEntries, chooseCount])
  // Keep the selected pair while the basics picker replaces this sheet.
  if (hidden) return null
  if (!comparison)
    return (
      <Sheet
        title={
          current ? (onPrice ? 'Choose a recent find' : 'Choose a wishlist item') : 'Choose two finds'
        }
        close={close}
      >
        {current && <T color={muted}>Compare with {current.piece.name.toLowerCase()}</T>}
        {entries.map((e) => {
          const chosen = chosenEntries.includes(e)
          return (
            <Tap
              key={e.piece.id}
              selected={chosen}
              label={'Choose ' + e.piece.name}
              on={() => pick(chosen ? [] : [...chosenIds, e.piece.id])}
              style={[
                row,
                { gap: 12, padding: 10, borderRadius: 15, backgroundColor: chosen ? lilac : tile },
              ]}
            >
              <View style={{ width: 56, height: 62 }}>
                <Photo item={e.piece} />
              </View>
              <View style={{ flex: 1, gap: 5 }}>
                <T f="s" lines={3}>
                  {e.piece.name}
                </T>
                <T color={muted} size={14}>
                  {e.priceCents === undefined ? 'Price not set' : euro(e.priceCents)}
                </T>
              </View>
              <View
                style={[
                  center,
                  {
                    width: 27,
                    height: 27,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: chosen ? accent : line,
                    backgroundColor: chosen ? accent : 'white',
                  },
                ]}
              >
                {chosen && <Check size={18} color="white" />}
              </View>
            </Tap>
          )
        })}
      </Sheet>
    )

  const { finds, demo, count, title, reason } = comparison
  const source =
    (demo ? 'Sample wardrobe' : 'My wardrobe') + ' · ' + count + (count === 1 ? ' item' : ' items')
  if (detail) {
    const { index, kind, page } = detail
    const { entry, outfits, similar } = finds[index]
    const example = outfits[page]
    const move = (by: number) => show({ ...detail, page: (page + by + outfits.length) % outfits.length })
    return (
      <Sheet title={kind === 'similar' ? 'Similar pieces' : 'Outfit ideas'} close={close} width={532}>
        <Tap
          label="Back to comparison"
          on={() => show(undefined)}
          style={[row, { gap: 4, minHeight: 32 }]}
        >
          <ChevronLeft size={17} color={accent} />
          <T f="s" color={accent}>
            Back to comparison
          </T>
        </Tap>
        <T f="s" size={17}>
          {entry.piece.name}
        </T>
        {kind === 'similar' ? (
          similar.map(({ piece, reason }) => (
            <View style={[row, { gap: 13 }]} key={piece.id}>
              <View
                style={{ width: 64, height: 70, backgroundColor: tile, borderRadius: 13, padding: 6 }}
              >
                <Photo item={piece} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <T f="s">{piece.name}</T>
                <T size={14} color={muted}>
                  {reason}
                  {piece.laundry ? ' · In laundry' : ''}
                </T>
              </View>
            </View>
          ))
        ) : (
          <>
            <Collage
              items={example.idea.items}
              tint={index}
              style={{ width: '100%', aspectRatio: 1.55, borderRadius: 17 }}
            />
            <View style={[row, center, { gap: 12 }]}>
              {outfits.length > 1 && (
                <Round label="Previous look" icon={ChevronLeft} on={() => move(-1)} />
              )}
              <T f="s" size={14}>
                {example.idea.occasion} · {page + 1} / {outfits.length}
              </T>
              {outfits.length > 1 && <Round label="Next look" icon={ChevronRight} on={() => move(1)} />}
            </View>
            <T style={{ lineHeight: 22 }}>
              {demo ? example.idea.tip.replace(/\byour /gi, 'the sample ') : example.idea.tip}
            </T>
            <T color={muted} style={{ lineHeight: 21 }}>
              {example.alternatives.length
                ? 'A similar piece that works here is the ' +
                  example.alternatives[0].name.toLowerCase() +
                  '.'
                : finds[index].hasCategory
                  ? 'No similar, available piece fit this combination.'
                  : 'Add a piece in this category to see if something similar works.'}
            </T>
          </>
        )}
        {onCheck ? (
          <Action label="Check again" icon={Sparkles} on={() => onCheck(entry)} />
        ) : (
          <Action label="Back to my check" on={close} secondary />
        )}
      </Sheet>
    )
  }
  const gap = small ? 10 : 18
  return (
    <Sheet title="Compare finds" close={close} width={728}>
      <View style={{ gap: compact ? 12 : 18 }}>
        <View style={[spread, { gap: 8, flexWrap: 'wrap' }]}>
          <T size={14} color={muted}>
            {source}
          </T>
          {entries.length > chooseCount && (
            <Tap label="Choose again" on={() => pick([])} style={{ paddingVertical: 6 }}>
              <T f="s" size={14} color={accent}>
                Choose again
              </T>
            </Tap>
          )}
        </View>
        <View style={{ gap: 5 }}>
          <T f="h" size={small ? 22 : 27}>
            {demo ? 'Example comparison' : title}
          </T>
          <T color={muted} size={14} style={{ lineHeight: 20 }}>
            {demo
              ? 'These outfits use sample clothes. Add your own pieces for a personal recommendation.'
              : reason}
          </T>
        </View>
        <View style={[row, { gap, alignItems: 'flex-start' }]}>
          {finds.map(({ entry, decision }, i) => (
            <View key={entry.piece.id} style={{ flex: 1, gap: 6 }}>
              {onCheck ? (
                <Tap
                  label={'Check again with ' + entry.piece.name}
                  on={() => onCheck(entry)}
                  style={{ gap: 6 }}
                >
                  <CompareItem piece={entry.piece} compact={compact} small={small} index={i} openable />
                </Tap>
              ) : (
                <CompareItem piece={entry.piece} compact={compact} small={small} index={i} />
              )}
              {onPrice && !entry.date ? (
                <Price entry={entry} position={i + 1} update={onPrice} />
              ) : (
                <T size={14} color={muted}>
                  {entry.priceCents === undefined ? 'Price not set' : euro(entry.priceCents)}
                </T>
              )}
              {!!count && !demo && (
                <View style={[row, { gap: 6 }]}>
                  <View
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: 4,
                      backgroundColor: verdictColors[decision.verdict][0],
                    }}
                  />
                  <T
                    f="s"
                    size={small ? 13 : 14}
                    color={verdictColors[decision.verdict][0]}
                    style={{ flexShrink: 1 }}
                  >
                    {decision.verdict}
                  </T>
                </View>
              )}
            </View>
          ))}
        </View>
        {onPrice && (
          <T size={13} color={muted} style={{ lineHeight: 18 }}>
            Recent checks and prices are temporary. Save a find to your wishlist to keep it.
          </T>
        )}
        {count > 0 && (
          <View
            style={{ borderTopWidth: 1, borderBottomWidth: 1, borderColor: line, paddingVertical: 4 }}
          >
            {['Similar pieces', 'Outfits', 'New outfits'].map((metric, j) => (
              <View style={[row, center, { minHeight: j === 0 ? 38 : 29 }]} key={metric}>
                {finds.map(({ entry, hasCategory, coverage, similar }, i) => {
                  const value =
                    j === 0
                      ? similar.length || (hasCategory ? 0 : '—')
                      : j === 1
                        ? coverage.complete
                        : hasCategory && coverage.complete
                          ? coverage.uncovered
                          : '—'
                  return (
                    <React.Fragment key={entry.piece.id}>
                      {i === 1 && (
                        <T
                          color={muted}
                          size={small ? 13 : 14}
                          style={{ textAlign: 'center', width: '44%' }}
                        >
                          {metric}
                        </T>
                      )}
                      <View style={[center, { flex: 1 }]}>
                        {j === 0 && similar.length > 0 ? (
                          <Tap
                            label={'View similar pieces for ' + entry.piece.name}
                            on={() => show({ kind: 'similar', index: i, page: 0 })}
                            style={[
                              row,
                              center,
                              {
                                gap: 2,
                                paddingHorizontal: 12,
                                minHeight: 34,
                                borderRadius: 18,
                                backgroundColor: lilac,
                              },
                            ]}
                          >
                            <T f="s" color={accent}>
                              {value}
                            </T>
                            <ChevronRight size={14} color={accent} />
                          </Tap>
                        ) : (
                          <T f="s">{value}</T>
                        )}
                      </View>
                    </React.Fragment>
                  )
                })}
              </View>
            ))}
          </View>
        )}
        {finds.some((f) => f.best) && (
          <View style={[row, { gap, alignItems: 'stretch' }]}>
            {finds.map(({ entry, best, outfits }, i) =>
              best ? (
                <Tap
                  key={entry.piece.id}
                  label={'View outfits for ' + entry.piece.name}
                  on={() => show({ kind: 'outfit', index: i, page: outfits.indexOf(best) })}
                  style={{ flex: 1, gap: 6 }}
                >
                  <Collage
                    items={best.idea.items}
                    portrait={small}
                    tint={i}
                    style={{ width: '100%', height: compact ? 112 : 145, borderRadius: 15 }}
                  />
                  <View style={[row, center, { gap: 5 }]}>
                    <T f="m" size={14}>
                      {best.idea.occasion}
                    </T>
                    <ArrowUpRight color={ink} size={15} />
                  </View>
                </Tap>
              ) : (
                <View
                  key={entry.piece.id}
                  style={[center, { flex: 1, padding: 12, backgroundColor: tile, borderRadius: 15 }]}
                >
                  <T color={muted} size={14} style={{ textAlign: 'center' }}>
                    No complete look yet
                  </T>
                </View>
              ),
            )}
          </View>
        )}
        {basics && !demo && finds.some((f) => !f.hasCategory || f.coverage.complete < 2) && (
          <Action label="Pick basics to compare" on={basics} />
        )}
        {current && <Action label="Back to my check" on={close} secondary />}
        {!!count && (
          <T color={muted} size={13} style={{ lineHeight: 18 }}>
            New outfits are the ones no similar piece you have could complete.
          </T>
        )}
      </View>
    </Sheet>
  )
}

function CompareItem({
  piece,
  compact,
  small,
  index: i,
  openable,
}: {
  piece: ShoppingEntry['piece']
  compact: boolean
  small: boolean
  index: number
  openable?: boolean
}) {
  return (
    <>
      {' '}
      <View
        style={[
          center,
          {
            height: compact ? 116 : 157,
            padding: small ? 10 : 13,
            borderRadius: 17,
            backgroundColor: i ? '#f7f0e9' : lilac,
          },
        ]}
      >
        <Photo item={piece} shadow />
        {openable && (
          <View
            style={[
              center,
              {
                position: 'absolute',
                right: 7,
                top: 7,
                width: 25,
                height: 25,
                backgroundColor: 'white',
                borderRadius: 13,
              },
            ]}
          >
            <ArrowUpRight size={15} color={ink} />
          </View>
        )}
      </View>
      <T f="s" size={small ? 14 : 16} lines={3}>
        {piece.name}
      </T>
    </>
  )
}
