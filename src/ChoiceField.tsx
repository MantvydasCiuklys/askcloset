import React from 'react'
import { ActionSheetIOS, Platform, View, useWindowDimensions } from 'react-native'
import { Picker } from '@react-native-picker/picker'
import { ChevronDown, type LucideIcon } from 'lucide-react-native'
import { T, Tap, accent, ink, muted, row } from './ui'

export type ChoiceFieldProps<V extends string> = {
  name: string
  value: V
  list: readonly V[]
  onChange: (value: V) => void
  icon: LucideIcon
  paired?: boolean
  // Between text fields, the name looks like theirs.
  form?: boolean
}

// Let each operating system handle selection, dismissal and announcements.
export function ChoiceField<V extends string>({
  name,
  value,
  list,
  icon: Icon,
  onChange,
  paired,
  form,
}: ChoiceFieldProps<V>) {
  const { width, fontScale } = useWindowDimensions()
  const showIcon = Platform.OS === 'ios' && (!paired || width >= 400)
  function open() {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: name,
        options: [...list.map((v) => (v === value ? '✓ ' : '') + v), 'Cancel'],
        cancelButtonIndex: list.length,
        tintColor: accent,
        userInterfaceStyle: 'light',
      },
      (index) => {
        if (list[index] && list[index] !== value) onChange(list[index])
      },
    )
  }
  return (
    <View
      style={[
        { flex: 1, gap: 7 },
        // Allow room for Streetwear at the user's text size, plus the
        // spinner insets and arrow. A pair wraps when the card gets narrow.
        paired && { flexBasis: (showIcon ? 72 : 62) + 85 * fontScale, flexShrink: 1 },
      ]}
    >
      <T size={14} f={form ? 's' : 'm'} color={form ? ink : muted}>
        {name}
      </T>
      <View style={{ borderColor: '#dbd8df', borderWidth: 1, borderRadius: 13, minHeight: 48 }}>
        {Platform.OS === 'ios' ? (
          <Tap
            label={name + ', ' + value}
            on={open}
            style={[row, { minHeight: 46, gap: 7, paddingHorizontal: 11, paddingVertical: 9 }]}
          >
            {showIcon && <Icon size={17} color={ink} />}
            <T size={15} f="m" style={{ flex: 1 }}>
              {value}
            </T>
            <ChevronDown size={16} color={muted} />
          </Tap>
        ) : (
          <Picker<V>
            mode="dropdown"
            numberOfLines={2}
            accessibilityLabel={name}
            style={{ color: ink, minHeight: 48 }}
            dropdownIconColor={ink}
            selectedValue={value}
            onValueChange={(v) => {
              if (value !== v && list.includes(v)) onChange(v)
            }}
          >
            {list.map((v) => (
              <Picker.Item key={v} label={v} value={v} style={{ fontSize: 15 }} />
            ))}
          </Picker>
        )}
      </View>
    </View>
  )
}
