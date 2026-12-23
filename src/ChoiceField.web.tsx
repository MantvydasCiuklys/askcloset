import React, { useRef } from 'react'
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
  paired,
  form,
}: ChoiceFieldProps<V>) {
  // RN Web dismisses a sheet on document keyup. Escape in a picker can
  // start on an option (or inside the OS popup) and finish on the select.
  const escapeOnClosedField = useRef(false)
  return (
    <label className={paired ? 'choice paired' : 'choice'} style={{ fontFamily: font.m }}>
      <span style={form ? { fontFamily: font.s, color: ink } : undefined}>{name}</span>
      <span className="choice-field">
        <Icon size={17} color={ink} strokeWidth={1.7} aria-hidden />
        <select
          aria-label={name}
          value={value}
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || event.repeat) return
            escapeOnClosedField.current =
              event.target === event.currentTarget &&
              !(CSS.supports('selector(:open)') && event.currentTarget.matches(':open'))
          }}
          onKeyUp={(event) => {
            if (event.key !== 'Escape') return
            if (!escapeOnClosedField.current) event.stopPropagation()
            escapeOnClosedField.current = false
          }}
          onBlur={() => {
            escapeOnClosedField.current = false
          }}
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
