import React, { useState } from 'react'
import { View } from 'react-native'
import { euroCents } from './journal'
import type { Piece } from './stylist'
import { Action, Field, Sheet, SheetFooter, T, muted, useUnsavedSheet } from './ui'

type Props = { item: Piece; close: () => void; save: (cents?: number) => void }

function ProtectPrice({ dirty }: { dirty: boolean }) {
  useUnsavedSheet(dirty, 'the price you edited')
  return null
}

// For clothes that did not come from a shopping check. Those keep their price,
// store link and date on the purchase itself.
export function PaidPriceSheet({ item, close, save }: Props) {
  const start = item.paidCents === undefined ? '' : (item.paidCents / 100).toFixed(2)
  const [price, set] = useState(start)
  const [error, warn] = useState('')
  function submit() {
    const cents = euroCents(price)
    if (price.trim() && cents === undefined)
      return warn('Enter a price like 79 or 79.95, or leave it blank.')
    save(cents)
  }
  return (
    <Sheet title="What did you pay?" close={close}>
      <ProtectPrice dirty={price.trim() !== start} />
      <T color={muted} size={14} style={{ lineHeight: 21 }}>
        Add the price of {item.name} to see what each wear costs. An estimate is fine.
      </T>
      <Field
        label="Price paid (€)"
        value={price}
        numeric
        on={(next) => {
          set(next)
          warn('')
        }}
        submit={submit}
        text="79.00"
        maxLength={12}
      />
      <SheetFooter>
        <View style={{ gap: 9 }}>
          {!!error && (
            <View accessibilityLiveRegion="polite">
              <T color="#904530" size={14}>
                {error}
              </T>
            </View>
          )}
          <Action label="Save price" on={submit} />
        </View>
      </SheetFooter>
    </Sheet>
  )
}
