import React, { useState } from 'react'
import { View } from 'react-native'
import { Check, Plus, X } from 'lucide-react-native'
import { addExtras, extraIdeas, type Extra } from './packing'
import type { Piece, Weather } from './stylist'
import { Field, Round, T, Tap, accent, center, ink, line, muted, paper, row, tile } from './ui'

// What a suitcase needs besides the clothes in the wardrobe.
export function PackingExtras({
  extras,
  pieces,
  weather,
  change,
}: {
  extras: Extra[]
  pieces: Piece[]
  weather: Weather[]
  change: (next: Extra[]) => void
}) {
  const [text, write] = useState('')
  const missing = extraIdeas(pieces, weather).filter(
    (idea) => !extras.some((e) => e.name.toLowerCase() === idea.toLowerCase()),
  )
  function add(names: string) {
    const next = addExtras(extras, names)
    if (next.length > extras.length) change(next)
    write('')
  }
  return (
    <View style={{ gap: 8 }}>
      <T f="s" size={16}>
        Other things
      </T>
      {extras.map(({ name, packed }) => (
        <View key={name} style={[row, { gap: 4 }]}>
          <Round
            icon={X}
            label={'Remove ' + name + ' from the list'}
            plain
            glyph={16}
            size={44}
            on={() => change(extras.filter((e) => e.name !== name))}
          />
          <Tap
            label={(packed ? 'Unpack ' : 'Pack ') + name}
            selected={packed}
            on={() => change(extras.map((e) => (e.name === name ? { name, packed: !packed } : e)))}
            style={[row, { flex: 1, gap: 12, minHeight: 44, borderRadius: 12 }]}
            hover={{ backgroundColor: tile }}
          >
            <T f="m" color={packed ? muted : ink} style={{ flex: 1 }}>
              {name}
            </T>
            <View
              style={[
                center,
                {
                  height: 25,
                  width: 25,
                  borderRadius: 9,
                  borderWidth: 1,
                  borderColor: packed ? accent : '#c7c1ce',
                  backgroundColor: packed ? accent : paper,
                },
              ]}
            >
              {packed && <Check size={17} color={paper} />}
            </View>
          </Tap>
        </View>
      ))}
      {missing.length > 0 && (
        <View style={[row, { gap: 8, flexWrap: 'wrap' }]}>
          {missing.map((idea) => (
            <Tap
              key={idea}
              label={'Add ' + idea.toLowerCase()}
              on={() => add(idea)}
              style={[
                row,
                {
                  gap: 5,
                  minHeight: 40,
                  paddingHorizontal: 12,
                  borderRadius: 20,
                  borderWidth: 1,
                  borderColor: line,
                },
              ]}
              hover={{ backgroundColor: tile }}
            >
              <Plus size={14} color={accent} />
              <T f="m" size={14}>
                {idea}
              </T>
            </Tap>
          ))}
        </View>
      )}
      <Field
        label="Add something else"
        value={text}
        on={write}
        submit={() => add(text)}
        text="Book, swimwear"
        maxLength={200}
      />
      {!!text.trim() && (
        <Tap label="Add to the list" on={() => add(text)} style={[row, { gap: 7, minHeight: 44 }]}>
          <Plus size={16} color={accent} />
          <T f="s" size={14} color={accent}>
            Add to the list
          </T>
        </Tap>
      )}
    </View>
  )
}
