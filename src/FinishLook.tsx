import React from 'react'
import { View } from 'react-native'
import { Plus, Sparkles, WashingMachine } from 'lucide-react-native'
import { Collage } from './Outfit'
import { partOf, stylingItems, wardrobeGap, type Category, type Data, type Look } from './stylist'
import { Action, Sheet, SheetFooter, T, muted } from './ui'

// Partial looks may be useful for styling and wear history. Guide the shopper
// to the missing piece instead of overwriting a full calendar day with them.
export function FinishLook({
  data,
  look,
  close,
  basics,
  laundry,
  restyle,
}: {
  data: Data
  look: Look
  close: () => void
  basics: (category?: Category) => void
  laundry: () => void
  restyle: () => void
}) {
  const parts = partOf(data.items, look)
  const scope = stylingItems(data.items, look.ids[0])
  const gap = wardrobeGap(scope, look.ids)
  const dirty = parts.some((p) => p.laundry) || scope.every((p) => p.laundry) || gap?.laundry
  return (
    <Sheet title="Finish this look" close={close}>
      {!!parts.length && (
        <Collage items={parts} style={{ aspectRatio: 2, width: '100%', borderRadius: 18 }} />
      )}
      <View style={{ gap: 7 }}>
        <T f="s">A full outfit needs shoes and a dress, or shoes with a top and bottoms.</T>
        <T size={15} color={muted} style={{ lineHeight: 21 }}>
          {dirty
            ? 'Check which of your clothes are clean and ready to wear.'
            : (gap?.hint ?? 'Try a new combination with the clothes in your wardrobe.')}
        </T>
      </View>
      <SheetFooter>
        {dirty ? (
          <Action label="Review laundry" icon={WashingMachine} on={laundry} />
        ) : gap ? (
          <Action
            label={gap.category && gap.action ? gap.action : 'Pick basics'}
            icon={Plus}
            on={() => basics(gap.category)}
          />
        ) : (
          <Action label="Complete with my clothes" icon={Sparkles} on={restyle} />
        )}
      </SheetFooter>
    </Sheet>
  )
}
