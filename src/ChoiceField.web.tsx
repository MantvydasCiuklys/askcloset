import React from 'react'
import { ChevronDown } from 'lucide-react-native'
import { font, ink, muted } from './ui'
import type { ChoiceFieldProps } from './ChoiceField'

// One real form control. The phone's picker, arrow keys, type-ahead,
// zoom and screen reader behavior all stay native.
export function ChoiceField<V extends string>({
  name,
  value,
  list,
  icon: Icon,
  onChange,
}: ChoiceFieldProps<V>) {
  return (
    <label className="choice" style={{ fontFamily: font.m }}>
      <span>{name}</span>
      <span className="choice-field">
        <Icon size={17} color={ink} strokeWidth={1.7} aria-hidden />
        <select
          aria-label={name}
          value={value}
          onChange={(event) => {
            const selected = list.find((v) => v === event.currentTarget.value)
            if (selected !== undefined && selected !== value) onChange(selected)
          }}
        >
          {list.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
        <ChevronDown size={16} color={muted} strokeWidth={1.8} aria-hidden />
      </span>
    </label>
  )
}
