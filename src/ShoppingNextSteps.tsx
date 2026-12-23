import React, { type ReactNode } from 'react'
import { View } from 'react-native'
import { Bookmark, ChevronRight, Columns2 } from 'lucide-react-native'
import type { Idea } from './purchase'
import type { ShoppingLayout } from './shoppingLayout'
import type { Piece } from './stylist'
import type { WardrobeCheck } from './useWardrobeCheck'
import { Stars, T, Tap, accent, line, muted, row, spread } from './ui'

export type SuggestedPick = { label: string; on: () => void }

type Props = {
  layout: ShoppingLayout
  find: WardrobeCheck
  guest: boolean
  suggestedPick?: SuggestedPick
  moreActions: ReactNode
  compare: (piece: Piece) => void
  compareWishlist: () => void
  showLook: (look: Idea, replace?: Piece) => void
  compareWith: (samples: boolean) => void
  addClothes: () => void
}

// Everything left to try once the verdict is in: other comparisons, the saved
// outfit, another wardrobe and the actions for this find.
export function ShoppingNextSteps({
  layout: { small, stack, resultView, wideResult },
  find,
  guest,
  suggestedPick,
  moreActions,
  compare,
  compareWishlist,
  showLook,
  compareWith,
  addClothes,
}: Props) {
  const { closeMatch, reference, comparePieces, otherWishes, recordedLook, canKeepLook, savedIdea } =
    find
  const { waitingOnLaundry, decision, demo, own, samples, count, current, firstCheck, result } = find
  const { pairs } = result
  const prompt = firstCheck ? 'Tap a piece you own to see if they go together.' : decision.explanation
  return (
    <View
      style={{
        marginTop: small ? 16 : 20,
        borderTopWidth: 1,
        borderColor: line,
        paddingTop: small ? 16 : 19,
        gap: 16,
      }}
    >
      <View
        style={[
          spread,
          {
            gap: resultView && stack ? 6 : small ? 14 : 22,
            alignItems: stack ? 'stretch' : 'center',
            flexDirection: stack ? 'column' : 'row',
          },
        ]}
      >
        <View style={[row, { alignItems: 'flex-start', gap: small ? 9 : 12, flexShrink: 1 }]}>
          {!resultView && <Stars size={small ? 22 : 26} color={accent} />}
          <View style={{ flex: 1, gap: 4 }}>
            {!resultView && (
              <T f="m" size={small ? 15 : 17} style={{ lineHeight: small ? 22 : 25 }}>
                {prompt}
              </T>
            )}
            {!!closeMatch && !!reference && !comparePieces && (
              <Tap
                label={'Compare pieces with ' + reference.name}
                on={() => compare(reference)}
                style={[row, { gap: 6, minHeight: 40, alignSelf: 'flex-start' }]}
              >
                <Columns2 size={16} color={accent} />
                <T f="s" size={14} color={accent} lines={1} style={{ flexShrink: 1 }}>
                  Compare with {reference.name}
                </T>
                <ChevronRight size={14} color={accent} />
              </Tap>
            )}
            {!!otherWishes.length && (
              <Tap
                label="Compare with wishlist"
                on={compareWishlist}
                style={[row, { gap: 6, paddingVertical: 6, alignSelf: 'flex-start' }]}
              >
                <Columns2 size={16} color={accent} />
                <T f="s" size={14} color={accent}>
                  Compare with wishlist
                </T>
                <ChevronRight size={14} color={accent} />
              </Tap>
            )}
            {recordedLook &&
              canKeepLook &&
              (savedIdea ? (
                <Tap
                  label="View saved shopping outfit"
                  on={() => showLook(savedIdea, decision.alternative)}
                  style={[row, { gap: 6, paddingVertical: 6, alignSelf: 'flex-start' }]}
                >
                  <Bookmark size={15} color={accent} />
                  <T color={accent} f="s" size={14}>
                    View saved {savedIdea.occasion.toLowerCase()} outfit
                  </T>
                </Tap>
              ) : (
                <T size={14} color={muted} style={{ lineHeight: 20 }}>
                  {waitingOnLaundry
                    ? 'Your saved outfit is waiting on laundry. You can still keep it if you buy this.'
                    : 'This outfit no longer works with your wardrobe. Choose another combination.'}
                </T>
              ))}
            {demo && !!own.length && (
              <Tap
                label="Use my wardrobe"
                on={() => compareWith(false)}
                style={{ alignSelf: 'flex-start', paddingVertical: 6 }}
              >
                <T color={accent} size={14} f="s">
                  Check my wardrobe →
                </T>
              </Tap>
            )}
            {demo && !own.length && (stack || resultView) && (
              <Tap
                label="Add clothes to compare"
                on={addClothes}
                style={{ alignSelf: 'flex-start', paddingVertical: 4 }}
              >
                <T color={accent} size={14} f="s">
                  Try it with your own clothes →
                </T>
              </Tap>
            )}
            {!demo && !count && !guest && (
              <Tap
                label="Add clothes to compare"
                on={addClothes}
                style={{ alignSelf: 'flex-start', paddingVertical: 6 }}
              >
                <T color={accent} size={15} f="s">
                  Add clothes from photos →
                </T>
              </Tap>
            )}
            {!demo && !count && !!samples.length && (
              <Tap
                label="Try a sample wardrobe"
                on={() => compareWith(true)}
                style={{ alignSelf: 'flex-start', paddingVertical: 4 }}
              >
                <T color={accent} size={14} f="s">
                  Try a sample wardrobe →
                </T>
              </Tap>
            )}
            {suggestedPick && (!!current || !!comparePieces || !!pairs.length) && (
              <Tap
                label={suggestedPick.label}
                on={suggestedPick.on}
                style={{ alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center' }}
              >
                <T color={accent} size={14} f="s">
                  {suggestedPick.label} →
                </T>
              </Tap>
            )}
          </View>
        </View>
        {!wideResult && moreActions}
      </View>
    </View>
  )
}
