import React from 'react'
import { Platform, View } from 'react-native'
import { ArrowRight, Check, Shirt, Trash2 } from 'lucide-react-native'
import type { WardrobeCheck } from './useWardrobeCheck'
import { Action, Sheet, T, Tap, accent, center, font, lilac, muted, row, spread, tile } from './ui'

type GuideProps = {
  close: () => void
  tryExample?: () => void
  pickBasics: () => void
}
export function ShoppingGuide({ close, tryExample, pickBasics }: GuideProps) {
  return (
    <Sheet title="Check before you buy" close={close}>
      {[
        [
          'Choose a find',
          'Snap a photo, upload a screenshot or describe the item. If several pieces show up, tap the one you want.',
        ],
        [
          'Compare with your clothes',
          'Start with a few basics you own. A top, bottoms and shoes are enough for your first look.',
        ],
        [
          'See what it adds',
          'Check for similar pieces, browse pairings and compare outfits. Save a find to revisit it with your wardrobe.',
        ],
      ].map(([title, body], i) => (
        <View key={title} style={[row, { gap: 14, alignItems: 'flex-start' }]}>
          <View style={[center, { width: 34, height: 34, borderRadius: 20, backgroundColor: lilac }]}>
            <T f="s" color={accent}>
              {i + 1}
            </T>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <T f="s" size={16}>
              {title}
            </T>
            <T color={muted} style={{ lineHeight: 21 }}>
              {body}
            </T>
          </View>
        </View>
      ))}
      <T size={14} color={muted} style={{ lineHeight: 20 }}>
        Photos go to the AskCloset server for analysis. Only save images you want to keep. Descriptions
        use reference images.
      </T>
      {Platform.OS === 'web' && (
        <a
          href="/about/"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Interactive shopping guide, opens in a new tab"
          style={{
            color: accent,
            fontFamily: font.s,
            fontSize: 15,
            display: 'flex',
            alignItems: 'center',
            gap: 7,
            minHeight: 44,
            alignSelf: 'flex-start',
            textDecoration: 'none',
          }}
        >
          Interactive shopping guide
          <ArrowRight size={17} color={accent} style={{ transform: [{ rotate: '-45deg' }] }} />
        </a>
      )}
      {tryExample && <Action label="Try the cardigan" on={tryExample} />}
      <Action
        secondary
        label="Pick basics"
        icon={Shirt}
        on={() => {
          close()
          pickBasics()
        }}
      />
    </Sheet>
  )
}

type ScopeProps = {
  find: WardrobeCheck
  choose: (samples: boolean) => void
  addClothes: () => void
  close: () => void
}
export function ComparisonScope({
  find: { own, samples, demo },
  choose,
  addClothes,
  close,
}: ScopeProps) {
  return (
    <Sheet title="Compare with" close={close}>
      {[
        [false, own.length],
        [true, samples.length],
      ].map(([isSample, n]) => (
        <Tap
          key={String(isSample)}
          label={isSample ? 'Sample wardrobe' : 'My wardrobe'}
          disabled={!!isSample && !n}
          on={() => {
            choose(!!isSample)
            close()
          }}
          style={[
            spread,
            { backgroundColor: isSample === demo ? lilac : tile, borderRadius: 14, padding: 17 },
          ]}
        >
          <View style={{ gap: 4 }}>
            <T f="s">{isSample ? 'Sample wardrobe' : 'My wardrobe'}</T>
            <T color={muted} size={14}>
              {n} {isSample ? 'example' : 'personal'} {n === 1 ? 'piece' : 'pieces'}
            </T>
          </View>
          {isSample === demo && <Check size={19} color={accent} />}
        </Tap>
      ))}
      <T f="h" size={20}>
        Before you buy it, ask your closet.
      </T>
      <T color={muted} style={{ lineHeight: 22 }}>
        Checks use your wardrobe as soon as you add a piece. Items in the laundry still count as similar,
        but stay out of outfit ideas.
      </T>
      <Action
        icon={Shirt}
        label="Add an owned item"
        on={() => {
          close()
          addClothes()
        }}
      />
    </Sheet>
  )
}

export function ClearChecks({ clear, close }: { clear: () => void; close: () => void }) {
  return (
    <Sheet title="Clear recent checks?" close={close}>
      <T color={muted} style={{ lineHeight: 22 }}>
        Unsaved checks and edits will be lost. Your wishlist, history and wardrobe will stay as they are.
      </T>
      <Action label="Clear photos" caption="Clear checks" danger icon={Trash2} on={clear} />
      <Action label="Cancel" secondary on={close} />
    </Sheet>
  )
}
