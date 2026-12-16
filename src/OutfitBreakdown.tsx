import React from 'react'
import { View, useWindowDimensions } from 'react-native'
import { Check, ChevronRight, Layers, Shirt } from 'lucide-react-native'
import { Action, Sheet, T, Tap, accent, ink, muted, tile, lilac, row, line, spread, center } from './ui'
import { Collage } from './Outfit'
import type { Coverage, Decision, Idea } from './purchase'
import type { Piece } from './stylist'

type Props = {
  coverage: Coverage
  decision: Decision
  comparisonCount: number
  similarCount: number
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
  pick,
  demo,
  show,
  close,
}: Props) {
  const { width } = useWindowDimensions()
  const tiny = width < 375
  const { complete, covered, uncovered, rows } = coverage
  const canCompare = !!comparisonCount || !!similarCount
  const counts = [
    { label: complete === 1 ? 'Outfit' : 'Outfits', value: complete },
    { label: 'Can swap', value: covered },
    { label: 'No swap', value: uncovered },
  ]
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
      {pick && <Action {...pick} />}
      {!!complete && canCompare && (
        <>
          <View style={[row, { paddingVertical: 16, backgroundColor: lilac, borderRadius: 17 }]}>
            {counts.map(({ label, value }, index) => (
              <View
                key={label}
                style={[
                  center,
                  { flex: 1, borderLeftWidth: index ? 1 : 0, borderColor: '#dcd2ee', gap: 4 },
                ]}
              >
                <T f="h" size={27} color={index === 1 ? accent : ink}>
                  {value}
                </T>
                <T f="m" size={tiny ? 12 : 14}>
                  {label}
                </T>
              </View>
            ))}
          </View>
          <T color={muted} size={14} style={{ lineHeight: 20 }}>
            A swap replaces the store item with a similar piece from {demo ? 'the sample' : 'your'}{' '}
            wardrobe. Each complete outfit counts once.
          </T>
        </>
      )}
      {rows.length ? (
        <View>
          {rows.map(({ idea, alternatives, complete: ready }, i) => {
            const replacement =
              alternatives.find((p) => p.id === decision.alternative?.id) ?? alternatives[0]
            const text = replacement
              ? 'Try ' + replacement.name.toLowerCase()
              : canCompare
                ? 'No compatible swap'
                : 'View outfit'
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
                    {ready &&
                      (replacement ? (
                        <Check color="#24634d" size={15} />
                      ) : (
                        <Layers color={muted} size={15} />
                      ))}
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
