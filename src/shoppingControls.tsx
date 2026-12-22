import React from 'react'
import { View } from 'react-native'
import { Bookmark, Camera, ChevronDown, Link2, Pencil, Plus, Shirt, Upload } from 'lucide-react-native'
import type { ShoppingLayout } from './shoppingLayout'
import type { WardrobeCheck } from './useWardrobeCheck'
import { Action, Round, T, Tap, accent, line, muted, row } from './ui'

// These controls trade places with other rows as the screen resizes. Call them
// for their elements instead of mounting them as components, so React keeps
// matching the same Views and buttons (and their focus) by position.

type SaveFind = {
  layout: ShoppingLayout
  find: WardrobeCheck
  save: () => void
}
export function saveFindButton({ layout: { small }, find: { existing, savedFind }, save }: SaveFind) {
  const onWishlist = existing?.status === 'wish'
  const saveLabel = onWishlist
    ? savedFind
      ? 'Saved · Edit'
      : 'Update wishlist'
    : existing
      ? 'Move to wishlist'
      : 'Save find'
  return (
    <Tap
      label={saveLabel}
      hint={onWishlist ? 'Edit wishlist details' : 'Save to wishlist'}
      on={save}
      style={[row, { gap: 5, minHeight: 44, paddingRight: 3 }]}
    >
      <Bookmark size={16} color={accent} fill={savedFind ? accent : 'none'} />
      <T f="s" color={accent} size={small ? 13 : 15}>
        {saveLabel}
      </T>
    </Tap>
  )
}

type WardrobeScope = {
  layout: ShoppingLayout
  find: WardrobeCheck
  choose: () => void
  add: () => void
}
export function wardrobeScope({ layout, find, choose, add }: WardrobeScope) {
  const { small, stack, resultView, shortResult } = layout
  const { demo, count, own } = find
  const scope =
    (demo ? 'Sample wardrobe' : 'My wardrobe') + ' · ' + count + (count === 1 ? ' item' : ' items')
  const scopeLabel = small || shortResult ? scope.split(' · ')[0] + ' (' + count + ')' : scope
  return (
    <View style={[row, { gap: 12 }]}>
      <Tap
        label={scopeLabel}
        hint="Choose comparison wardrobe"
        on={choose}
        style={[row, { gap: small ? 4 : 7, minHeight: 36 }]}
      >
        {!small && !shortResult && <Shirt size={17} color={accent} />}
        <T f="m" size={small ? 12 : 14} color={muted}>
          {scopeLabel}
        </T>
        <ChevronDown size={15} color={muted} />
      </Tap>
      {!stack && demo && !own.length && !resultView && (
        <Tap
          label="Add your favorites"
          on={add}
          style={[
            row,
            { gap: 4, minHeight: 44, paddingLeft: 14, borderLeftWidth: 1, borderColor: line },
          ]}
        >
          <Plus color={accent} size={16} />
          <T f="s" color={accent} size={14}>
            Add your favorites
          </T>
        </Tap>
      )}
    </View>
  )
}

type NewCheck = {
  layout: ShoppingLayout
  guest: boolean
  checked: boolean
  loading: boolean
  pick: (camera: boolean) => void
  describe: () => void
  openLink: () => void
}
export function newCheckTools({
  layout: { w, small, resultView },
  guest,
  checked,
  loading,
  pick,
  describe,
  openLink,
}: NewCheck) {
  return guest ? (
    <View style={[row, { gap: 8 }]}>
      <Action
        icon={Pencil}
        label={small ? 'New item' : 'Describe an item'}
        secondary={resultView}
        on={describe}
        style={{ height: small ? 43 : 48, gap: 6, paddingHorizontal: small ? 12 : 18 }}
      />
      <Round
        icon={Link2}
        label="Check a product link"
        glyph={19}
        size={small ? 43 : 48}
        style={{ borderRadius: 14 }}
        on={openLink}
      />
    </View>
  ) : (
    <View style={[row, { gap: small ? 7 : 10 }]}>
      <Action
        label="Take a photo"
        secondary={resultView}
        caption={w < (checked ? 375 : 410) ? 'Camera' : undefined}
        icon={Camera}
        on={() => pick(true)}
        disabled={loading}
        style={{
          height: small ? 43 : 48,
          flex: small ? 1 : undefined,
          paddingHorizontal: small ? 3 : 18,
          gap: small ? 6 : 9,
        }}
      />
      <Action
        label="Upload photo"
        caption={w < (checked ? 375 : 410) ? 'Upload' : undefined}
        icon={Upload}
        secondary
        on={() => pick(false)}
        disabled={loading}
        style={{
          height: small ? 43 : 48,
          flex: small ? 1 : undefined,
          paddingHorizontal: small ? 3 : 18,
          gap: small ? 6 : 9,
        }}
      />
      <Round
        icon={Link2}
        label="Check a product link"
        glyph={19}
        size={small ? 43 : 48}
        style={{ borderRadius: 14 }}
        on={openLink}
      />
    </View>
  )
}
