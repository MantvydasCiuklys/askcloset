import React, { useState } from 'react'
import { View } from 'react-native'
import { useUnsavedSheet } from './sheetDismiss'
import type { Look } from './stylist'
import { Action, Field, Sheet, SheetFooter, T, Tap, accent, center } from './ui'

type Props = { look: Look; close: () => void; save: (name: string) => void }

function ProtectName({ dirty }: { dirty: boolean }) {
  useUnsavedSheet(dirty, 'the name you edited')
  return null
}

export function NameOutfitSheet({ look, close, save }: Props) {
  const [name, set] = useState(look.title)
  const typed = name.trim()
  const submit = () => (typed && typed !== look.title ? save(typed) : close())
  return (
    <Sheet title="Name this outfit" close={close}>
      <ProtectName dirty={typed !== look.title} />
      <Field
        label="Outfit name"
        value={name}
        on={set}
        submit={submit}
        text="Friday dinner"
        maxLength={60}
      />
      <SheetFooter>
        <View style={{ gap: 6 }}>
          <Action label="Save name" disabled={!typed} on={submit} />
          {look.named && (
            <Tap label="Use the suggested name" on={() => save('')} style={[center, { minHeight: 44 }]}>
              <T f="s" size={14} color={accent}>
                Use the suggested name
              </T>
            </Tap>
          )}
        </View>
      </SheetFooter>
    </Sheet>
  )
}
