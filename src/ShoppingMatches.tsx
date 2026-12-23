import React, { useMemo } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { ArrowRight, ChevronRight, StickyNote } from 'lucide-react-native'
import type { Piece, Category } from './stylist'
import { matchLabels, type LabeledMatch, type Match } from './matchLabels'
import { Photo, T, Tap, ink, muted, accent, line, tile, lilac, center, row, spread } from './ui'

type Props = {
  similar: Match[]
  pairs: Match[]
  category: Category
  canCompare: boolean
  demo: boolean
  detail: (piece: Piece, type: 'match' | 'compare') => void
  open: (panel: 'similar' | 'pairs') => void
}

function MatchPhoto({ match }: { match: LabeledMatch }) {
  return (
    <>
      <Photo thumbnail item={match.piece} />
      {match.position && (
        <View
          style={[
            center,
            {
              position: 'absolute',
              bottom: 0,
              right: 0,
              minWidth: 19,
              paddingHorizontal: 4,
              height: 19,
              borderRadius: 10,
              backgroundColor: 'white',
              borderColor: line,
              borderWidth: 1,
            },
          ]}
        >
          <T f="s" size={12} color={accent}>
            {match.position}
          </T>
        </View>
      )}
    </>
  )
}

function MatchRow({
  match,
  onSelect,
  preview,
  noted,
  arrow = true,
}: {
  match: LabeledMatch
  onSelect: (piece: Piece) => void
  preview?: 'small' | 'wide'
  // The size or fit of a piece someone already owns helps them pick one in the shop.
  noted?: boolean
  arrow?: boolean
}) {
  const { piece, reason, details, label } = match
  const size = preview === 'small' ? 50 : preview ? 60 : 58
  return (
    <Tap
      label={preview ? 'Compare with ' + label : label}
      hint={reason}
      on={() => onSelect(piece)}
      style={[row, { gap: preview ? 12 : 14, flex: preview === 'wide' ? 1 : undefined }]}
    >
      <View
        style={[
          center,
          { height: size, width: size, borderRadius: 13, backgroundColor: tile, padding: size * 0.105 },
        ]}
      >
        <MatchPhoto match={match} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <T f={preview ? 'm' : 's'} size={15} lines={preview ? 2 : undefined}>
          {piece.name}
        </T>
        {details && (
          <T size={13} f="m">
            {details}
          </T>
        )}
        <T color={muted} size={13} style={!preview && { lineHeight: 18 }}>
          {reason}
          {!details && piece.laundry ? ' · In laundry' : ''}
        </T>
        {noted && !!piece.note && (
          <View style={[row, { gap: 5 }]}>
            <StickyNote size={13} color={accent} />
            <T size={13} lines={1} style={{ flexShrink: 1 }}>
              {piece.note}
            </T>
          </View>
        )}
      </View>
      {arrow && <ChevronRight size={17} color={preview ? muted : ink} />}
    </Tap>
  )
}

export function MatchList({
  list,
  noted,
  onSelect,
}: {
  list: Match[]
  noted?: boolean
  onSelect: (piece: Piece) => void
}) {
  const matches = useMemo(() => matchLabels(list), [list])
  return (
    <>
      {matches.map((match) => (
        <MatchRow key={match.piece.id} match={match} noted={noted} onSelect={onSelect} />
      ))}
    </>
  )
}

function Heading({
  title,
  count,
  more,
  open,
}: {
  title: string
  count?: number
  more?: string
  open: () => void
}) {
  return (
    <View style={spread}>
      <View style={[row, { gap: 9 }]}>
        <T f="s" size={17} heading={2}>
          {title}
        </T>
        {count !== undefined && (
          <View
            style={[
              center,
              {
                backgroundColor: lilac,
                minWidth: 24,
                height: 23,
                paddingHorizontal: 7,
                borderRadius: 18,
              },
            ]}
          >
            <T f="s" size={13} color={accent}>
              {count}
            </T>
          </View>
        )}
      </View>
      {more && (
        <Tap label={more} on={open} style={[row, { gap: 6, paddingVertical: 3 }]}>
          <T f="m" size={14}>
            View all
          </T>
          <ArrowRight size={16} color={ink} strokeWidth={1.7} />
        </Tap>
      )}
    </View>
  )
}

export function ShoppingMatches({ similar, pairs, category, canCompare, demo, detail, open }: Props) {
  const { width } = useWindowDimensions()
  const small = width < 640,
    stack = width < 920
  const thumbCount = width < 370 ? 4 : small ? 5 : width < 1110 ? 6 : 7
  const lastThumb = pairs.length > thumbCount ? thumbCount - 1 : thumbCount
  const comparisons = useMemo(() => matchLabels(similar).slice(0, 2), [similar])
  const pairings = useMemo(() => matchLabels(pairs).slice(0, lastThumb), [pairs, lastThumb])
  const tileStyle = { flex: 1, aspectRatio: 1, borderRadius: 12, backgroundColor: tile, maxWidth: 78 }
  return (
    <View
      style={{
        marginTop: small ? 22 : 26,
        borderTopWidth: 1,
        borderColor: line,
        paddingTop: small ? 18 : 22,
        flexDirection: stack ? 'column' : 'row',
        gap: stack ? 24 : 48,
      }}
    >
      <View style={{ flex: stack ? undefined : 1, gap: 12 }}>
        <Heading
          title="Similar pieces"
          count={canCompare ? similar.length : undefined}
          more={similar.length > 2 ? 'View similar pieces' : undefined}
          open={() => open('similar')}
        />
        {similar.length ? (
          <View style={{ flexDirection: small ? 'column' : 'row', gap: small ? 11 : 16 }}>
            {comparisons.map((match) => (
              <MatchRow
                key={match.piece.id}
                match={match}
                noted
                preview={small ? 'small' : 'wide'}
                arrow={small || similar.length === 1}
                onSelect={(p) => detail(p, 'compare')}
              />
            ))}
          </View>
        ) : (
          <T color={muted} size={14} style={{ lineHeight: 21 }}>
            {canCompare
              ? 'No close match found in ' + (demo ? 'the sample wardrobe.' : 'your wardrobe.')
              : 'No ' + category.toLowerCase() + ' to compare yet.'}
          </T>
        )}
      </View>
      <View style={{ flex: stack ? undefined : 1, gap: 12 }}>
        <Heading
          title="Pairs well with"
          count={pairs.length}
          more={pairs.length ? 'View all pairings' : undefined}
          open={() => open('pairs')}
        />
        {pairs.length ? (
          <View style={[row, { gap: small ? 8 : 11 }]}>
            {pairings.map((match) => (
              <Tap
                key={match.piece.id}
                label={'Pair with ' + match.label}
                on={() => detail(match.piece, 'match')}
                style={[tileStyle, { padding: '1.4%' }]}
              >
                <MatchPhoto match={match} />
              </Tap>
            ))}
            {pairs.length > thumbCount && (
              <Tap
                label="More matching items"
                on={() => open('pairs')}
                style={[center, tileStyle, { padding: '1.4%' }]}
              >
                <T f="s" size={15}>
                  +{pairs.length - lastThumb}
                </T>
              </Tap>
            )}
          </View>
        ) : (
          <T color={muted} size={14} style={{ lineHeight: 21 }}>
            No pairings yet. Add a piece you’d wear with this item or check the laundry.
          </T>
        )}
      </View>
    </View>
  )
}
