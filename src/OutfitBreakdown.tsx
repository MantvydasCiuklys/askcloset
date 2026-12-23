import React from 'react'
import { View, useWindowDimensions } from 'react-native'
import { Check, ChevronRight, Shirt } from 'lucide-react-native'
import { Action, Photo, Sheet, T, Tap, accent, muted, tile, lilac, row, line, spread } from './ui'
import { Collage } from './Outfit'
import { garment, type Coverage, type Decision, type Idea } from './purchase'
import type { Piece } from './stylist'

type Props = {
  coverage: Coverage
  decision: Decision
  comparisonCount: number
  similarCount: number
  // The most similar piece already owned, which is often what the verdict is about.
  closest?: Piece
  compare: (piece: Piece) => void
  pick?: { label: string; on: () => void }
  demo: boolean
  show: (look: Idea, replace?: Piece, usingOwned?: boolean) => void
  close: () => void
}

export function OutfitBreakdown({
  coverage,
  decision,
  comparisonCount,
  similarCount,
  closest,
  compare,
  pick,
  demo,
  show,
  close,
}: Props) {
  const { width } = useWindowDimensions()
  const tiny = width < 375
  const { complete, covered, rows } = coverage
  const canCompare = !!comparisonCount || !!similarCount
  const own = demo ? 'the sample wardrobe' : 'what you own'
  const summary =
    covered === complete
      ? complete === 1
        ? `A similar piece from ${own} works in this outfit, too.`
        : `A similar piece from ${own} works in all ${complete} outfits, too.`
      : covered
        ? `A similar piece from ${own} works in ${covered} of ${complete} outfits.`
        : similarCount
          ? `You’d need the new piece for ${complete === 1 ? 'this outfit' : `all ${complete} outfits`}.`
          : `Nothing similar in ${own}, so ${complete === 1 ? 'this outfit is' : `all ${complete} outfits are`} new.`
  return (
    <Sheet title="How it compares" close={close} width={564}>
      <View style={{ gap: 8 }}>
        <View style={[row, { gap: 6 }]}>
          <Shirt size={16} color={accent} />
          <T size={14} f="m" color={accent}>
            {demo ? 'Sample wardrobe' : 'My wardrobe'}
            {comparisonCount ? ' · ' + comparisonCount + ' in this category' : ''}
          </T>
        </View>
        <T size={18} f="s">
          {demo
            ? 'Example comparison'
            : decision.verdict === 'Need more information'
              ? decision.headline
              : decision.verdict}
        </T>
        <T size={15} style={{ lineHeight: 22 }}>
          {decision.explanation}
        </T>
      </View>
      {closest && (
        <Tap
          label={'Compare with ' + closest.name}
          on={() => compare(closest)}
          style={[
            row,
            {
              gap: 12,
              padding: 10,
              paddingRight: 14,
              borderWidth: 1,
              borderColor: line,
              borderRadius: 17,
            },
          ]}
        >
          <View style={{ width: 52, height: 52, padding: 5, borderRadius: 11, backgroundColor: tile }}>
            <Photo item={closest} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <T size={13} color={muted}>
              {demo ? 'Most similar in the sample wardrobe' : 'Most similar piece you own'}
            </T>
            <T f="s" size={15}>
              {closest.name}
            </T>
          </View>
          <ChevronRight size={17} color={muted} />
        </Tap>
      )}
      {pick && <Action {...pick} />}
      {!!complete && canCompare && (
        <View style={{ gap: 12, padding: 16, backgroundColor: lilac, borderRadius: 17 }}>
          <T f="s" size={15} style={{ lineHeight: 21 }}>
            {summary}
          </T>
          {/* One part per outfit, filled when something owned can take the find's place. */}
          {covered > 0 && (
            <View style={[row, { gap: 5 }]} aria-hidden>
              {Array.from({ length: complete }, (_, index) => (
                <View
                  key={index}
                  style={{
                    flex: 1,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: index < covered ? accent : '#dcd2ee',
                  }}
                />
              ))}
            </View>
          )}
        </View>
      )}
      {rows.length ? (
        <View>
          {rows.map(({ idea, alternatives, complete: ready }, i) => {
            const replacement =
              alternatives.find((p) => p.id === decision.alternative?.id) ?? alternatives[0]
            const text = replacement
              ? 'Try ' + (demo ? 'the ' : 'your ') + garment(replacement)
              : 'With ' +
                idea.items
                  .slice(1, 3)
                  .map((p) => garment(p))
                  .join(' and ')
            return (
              <Tap
                key={idea.occasion}
                label={'Review ' + idea.occasion + ' look'}
                on={() => show(idea, replacement, !!replacement)}
                style={[
                  spread,
                  { gap: tiny ? 9 : 14, paddingVertical: 12, borderTopWidth: 1, borderColor: line },
                ]}
              >
                <Collage
                  items={idea.items}
                  tint={i}
                  style={{ width: tiny ? 74 : 99, aspectRatio: 1.28, borderRadius: 12 }}
                />
                <View style={{ flex: 1, gap: 5 }}>
                  <T size={16} f="s">
                    {idea.occasion}
                  </T>
                  <View style={[row, { gap: 5, alignItems: 'flex-start' }]}>
                    {ready && !!replacement && <Check color="#24634d" size={15} />}
                    <T
                      color={ready && replacement ? '#24634d' : muted}
                      style={{ flex: 1, lineHeight: 18 }}
                      size={13.5}
                    >
                      {ready ? text : 'Partial look · missing shoes'}
                    </T>
                  </View>
                </View>
                <ChevronRight size={17} color={muted} />
              </Tap>
            )
          })}
        </View>
      ) : similarCount ? (
        <View style={{ backgroundColor: tile, padding: 15, borderRadius: 14, gap: 8 }}>
          <T f="s">
            {similarCount} similar {similarCount === 1 ? 'piece' : 'pieces'}
          </T>
          <T color={muted} style={{ lineHeight: 21 }}>
            We compare the photo, garment type and color, including items in the laundry. You need clean
            pieces that work together to see an outfit.
          </T>
        </View>
      ) : null}
    </Sheet>
  )
}
