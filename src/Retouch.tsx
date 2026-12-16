import React from 'react'
import { Action, T, muted } from './ui'

export type RetouchProps = {
  cutout: string
  restore?: string
  onCancel: () => void
  onApply: (png: string) => void
}

export function Retouch({ onCancel }: RetouchProps) {
  return (
    <>
      <T color={muted} style={{ lineHeight: 21 }}>
        Open AskCloset in your browser to refine the edges of a cutout.
      </T>
      <Action secondary label="Back" on={onCancel} />
    </>
  )
}
