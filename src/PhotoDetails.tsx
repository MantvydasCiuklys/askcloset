import React, { useRef, useState } from 'react'
import { View } from 'react-native'
import * as Crypto from 'expo-crypto'
import { ArrowLeft, Check } from 'lucide-react-native'
import { basicCatalog } from './basics'
import { basicColors, knownColor } from './basicColors'
import { ColorSwatches, shownColors } from './ColorSwatches'
import { withoutPicture } from './describeFind'
import { describeItem } from './describeItem'
import { sameTypeAndColor } from './purchase'
import { type Piece, canButton, categories, hasButtons, styles } from './stylist'
import {
  Action,
  Field,
  Photo,
  SheetFooter,
  useUnsavedSheet,
  T,
  Tags,
  Tap,
  accent,
  center,
  ink,
  line,
  lilac,
  muted,
  row,
  tile,
} from './ui'

type DetailsProps = { draft: Piece; update: (next: Partial<Piece>) => void }
export function CategoryChoice({
  active,
  on,
}: {
  active?: Piece['category']
  on: (next: Piece['category']) => void
}) {
  return (
    <View style={{ gap: 8 }}>
      <T size={14} f="s">
        Category
      </T>
      <View style={[row, { flexWrap: 'wrap', gap: 6 }]}>
        {categories.map((category) => (
          <Tap
            key={category}
            label={category}
            on={() => on(category)}
            selected={category === active}
            style={[
              center,
              {
                paddingHorizontal: 10,
                minHeight: 38,
                borderRadius: 22,
                borderWidth: 1,
                borderColor: category === active ? ink : line,
                backgroundColor: category === active ? ink : 'white',
              },
            ]}
          >
            <T size={14} f="m" color={category === active ? 'white' : ink}>
              {category}
            </T>
          </Tap>
        ))}
      </View>
    </View>
  )
}
export function LabelChoices({ draft, update, choices }: DetailsProps & { choices: string[] }) {
  // Only update the garment type. Retain user-supplied colors or other
  // details, and stop suggesting labels after a custom name is entered.
  const buttons = useRef(new Map<string, boolean | undefined>())
  const current = [...choices]
    .sort((a, b) => b.length - a.length)
    .find((kind) => draft.name === kind || draft.name.endsWith(' ' + kind))
  if (!current || choices.length < 2) return null
  const prefix = draft.name.slice(0, -current.length)
  return (
    <View style={[row, { gap: 6, flexWrap: 'wrap', marginTop: -8 }]}>
      {choices.map((kind) => {
        const selected = kind === current
        return (
          <Tap
            key={kind}
            selected={selected}
            label={'Use ' + kind}
            on={() => {
              if (selected) return
              buttons.current.set(current, draft.buttonFront)
              update({
                name: prefix + kind,
                tagSuggestion: undefined,
                buttonFront: buttons.current.get(kind),
              })
            }}
            style={[
              row,
              {
                minHeight: 36,
                paddingHorizontal: 11,
                gap: 4,
                borderRadius: 19,
                backgroundColor: selected ? lilac : tile,
              },
            ]}
          >
            {selected && <Check size={14} color={accent} />}
            <T f={selected ? 's' : 'm'} color={selected ? accent : muted} size={14}>
              {kind[0].toUpperCase() + kind.slice(1)}
            </T>
          </Tap>
        )
      })}
    </View>
  )
}

export function PhotoDetails({ draft, update }: DetailsProps) {
  const suffix = useRef<string | undefined>(undefined)
  const shade = knownColor(draft.color)
  function changeColor(color: string) {
    const old = draft.color.trim()
    if (old)
      suffix.current = draft.name.toLowerCase().startsWith(old.toLowerCase() + ' ')
        ? draft.name.slice(old.length + 1)
        : undefined
    const synced = suffix.current && (old || suffix.current === draft.name)
    update(
      synced ? { color, name: [color.trim(), suffix.current].filter(Boolean).join(' ') } : { color },
    )
  }
  return (
    <>
      <View style={[row, { gap: 12 }]}>
        <View style={{ flex: 1 }}>
          <Field label="Color" value={draft.color} text="Optional" on={changeColor} />
        </View>
        <View style={{ flex: 1 }}>
          <Field
            label="Material"
            value={draft.material}
            text="Optional"
            on={(material) => update({ material, materialEstimated: undefined })}
          />
        </View>
      </View>
      <View style={{ marginTop: -8 }}>
        <ColorSwatches colors={shownColors(shade)} active={shade} on={changeColor} />
      </View>
      {draft.materialEstimated && !!draft.material && (
        <View style={[row, { gap: 10, marginTop: -11, flexWrap: 'wrap' }]}>
          <T size={13} style={{ flex: 1, lineHeight: 18 }} color={muted}>
            Estimated fabric. Confirm it with the care label.
          </T>
          <Tap
            label={'Confirm ' + draft.material}
            on={() => update({ materialEstimated: undefined })}
            style={[row, { gap: 4, minHeight: 42, paddingHorizontal: 7 }]}
          >
            <Check size={15} color={accent} />
            <T size={14} f="s" color={accent}>
              Confirm
            </T>
          </Tap>
        </View>
      )}
      <View style={{ gap: 9 }}>
        <T size={14} f="s">
          Style
        </T>
        <Tags list={styles.slice(1)} active={draft.style} on={(style) => update({ style })} />
      </View>
      {canButton(draft) && (
        <Tap
          label="Button front"
          selected={hasButtons(draft)}
          on={() => update({ buttonFront: !hasButtons(draft) })}
          style={[row, { gap: 9, minHeight: 40 }]}
        >
          <View
            style={[
              center,
              {
                width: 21,
                height: 21,
                borderRadius: 6,
                borderWidth: 1,
                borderColor: hasButtons(draft) ? accent : line,
                backgroundColor: hasButtons(draft) ? accent : 'white',
              },
            ]}
          >
            {hasButtons(draft) && <Check size={15} strokeWidth={2.5} color="white" />}
          </View>
          <T f="m" size={15}>
            Button front
          </T>
        </Tap>
      )}
    </>
  )
}

export function References({ draft, update }: DetailsProps) {
  const missing = draft.template ? undefined : withoutPicture(draft.name)
  return (
    <View style={{ gap: 8 }}>
      <T size={14} f="s">
        Reference image
      </T>
      {!!missing && (
        <T size={13} color={muted} style={{ lineHeight: 18 }}>
          There’s no picture of {missing} yet. Pick any image for now, or go back and add your own photo.
        </T>
      )}
      <View style={[row, { gap: 7, flexWrap: 'wrap' }]}>
        {basicCatalog
          .filter((b) => b.category === draft.category)
          .map((b) => {
            const selected = b.template === draft.template
            return (
              <Tap
                key={b.template}
                label={'Use ' + b.label + ' reference'}
                selected={selected}
                on={() => update({ category: b.category, template: b.template })}
                style={[
                  center,
                  {
                    flexGrow: 1,
                    minWidth: 61,
                    maxWidth: 96,
                    padding: 6,
                    gap: 4,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: selected ? accent : tile,
                    backgroundColor: selected ? lilac : tile,
                  },
                ]}
              >
                <View style={{ width: 53, height: 59 }}>
                  <Photo item={{ ...draft, template: b.template }} />
                </View>
                <T f={selected ? 's' : 'm'} size={12} color={selected ? accent : muted}>
                  {b.label}
                </T>
              </Tap>
            )
          })}
      </View>
      {!missing && (
        <T size={13} color={muted} style={{ lineHeight: 18 }}>
          Pick the closest shape. The image is a guide and may differ in color. You can add your own
          photo later.
        </T>
      )}
    </View>
  )
}

export function DescribeItem({
  initial,
  back,
  save,
  owned,
}: {
  initial?: Piece
  back: () => void
  save: (piece: Piece) => void
  owned: Piece[]
}) {
  const [id] = useState(() => Crypto.randomUUID())
  const [name, setName] = useState(initial?.name ?? '')
  const [edits, setEdits] = useState<Partial<Piece>>({
    ...(initial?.color && { color: initial.color }),
    ...(initial?.material && { material: initial.material }),
    ...(initial && initial.category !== 'Tops' && { category: initial.category }),
    ...(initial && initial.style !== 'Casual' && { style: initial.style }),
  })
  const [initialDetails] = useState(edits)
  const confirmDiscard = useUnsavedSheet(
    name !== (initial?.name ?? '') || initialDetails !== edits,
    'your new item details',
  )
  const draft = describeItem(id, name, edits)
  const duplicate = owned.find(
    (item) =>
      (item.category === draft.category && item.name.toLowerCase() === name.trim().toLowerCase()) ||
      sameTypeAndColor(draft, item),
  )
  // Until the name or a tap says what it is, no category is a better guess than another.
  const recognized = !!(edits.category || draft.template || draft.category !== 'Tops')
  function update({ name: renamed, ...patch }: Partial<Piece>) {
    if (renamed !== undefined) setName(renamed)
    setEdits((prev) => ({ ...prev, ...patch }))
  }
  return (
    <>
      <View style={{ gap: 5 }}>
        <View style={[row, { justifyContent: 'space-between', gap: 8 }]}>
          <T size={18} f="s">
            Describe an item
          </T>
          <Tap
            label="Back to add item"
            on={() => confirmDiscard(back)}
            style={[row, { gap: 5, minHeight: 38 }]}
          >
            <ArrowLeft size={16} color={accent} />
            <T size={14} f="m" color={accent}>
              Back
            </T>
          </Tap>
        </View>
        <T color={muted} size={14} style={{ lineHeight: 19 }}>
          Include the color, fabric and type. We’ll suggest details as you type.
        </T>
      </View>
      <Field label="Name" value={name} on={setName} text="Navy wool blazer" />
      <CategoryChoice
        active={recognized ? draft.category : undefined}
        on={(category) => {
          if (!recognized || category !== draft.category)
            setEdits(({ template, ...details }) => ({ ...details, category }))
        }}
      />
      {recognized && <References draft={draft} update={update} />}
      <PhotoDetails draft={draft} update={update} />
      <SheetFooter>
        <View style={{ gap: 9 }}>
          {!!duplicate && (
            <View style={[row, { gap: 10 }]}>
              <View style={{ height: 42, width: 39 }}>
                <Photo item={duplicate} />
              </View>
              <T size={13} style={{ flex: 1 }}>
                You already have a similar one · {duplicate.name}
              </T>
            </View>
          )}
          <Action
            icon={Check}
            label={duplicate ? 'Add anyway' : 'Add to wardrobe'}
            caption={
              !name.trim() || draft.template
                ? undefined
                : recognized
                  ? 'Pick a reference image'
                  : 'Choose a category'
            }
            disabled={!name.trim() || !draft.template}
            on={() =>
              save({
                ...draft,
                name: name.trim(),
                color: draft.color.trim(),
                material: draft.material.trim(),
              })
            }
          />
        </View>
      </SheetFooter>
    </>
  )
}
