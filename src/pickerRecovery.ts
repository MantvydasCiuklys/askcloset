import type { ImagePickerResult } from 'expo-image-picker'
import type { ReactNode } from 'react'

export const pickerModes = ['shopping', 'single', 'batch', 'flat', 'outfit'] as const
export type PickerMode = (typeof pickerModes)[number]
export type RecoveredSelection = {
  mode: PickerMode
  count: number
  expires: number
  take(mode: PickerMode | undefined): Promise<ImagePickerResult>
  current(): Promise<boolean>
  discard(): void
}

export type PhotoPicker = {
  launch(
    mode: PickerMode | undefined,
    open: () => Promise<ImagePickerResult>,
  ): Promise<ImagePickerResult>
  recover(): Promise<RecoveredSelection | undefined>
}

export type UsePickerRecovery = (
  blocked: boolean,
  resume: (mode: PickerMode) => void,
) => {
  shopping?: RecoveredSelection
  wardrobe?: RecoveredSelection
  prompt: ReactNode
}
export type UseApprovedSelection = (
  selection: RecoveredSelection | undefined,
  accept: (selection: RecoveredSelection) => void,
) => void

// Nested Shopping panels also use Sheet. Wait until the last one closes
// before offering a recovered selection, without inspecting anyone's edits.
let sheets = 0
const listeners = new Set<() => void>()
export function trackPickerSheet() {
  sheets++
  return () => {
    if (--sheets === 0) listeners.forEach((notify) => notify())
  }
}

export const hasPickerSheets = () => sheets > 0
export function whenSheetsClose(notify: () => void) {
  listeners.add(notify)
  return () => listeners.delete(notify)
}
