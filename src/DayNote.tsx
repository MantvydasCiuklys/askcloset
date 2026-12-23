import React, { useState } from 'react'
import { View } from 'react-native'
import { Pencil, StickyNote } from 'lucide-react-native'
import { longDate } from './planDates'
import { useUnsavedSheet } from './sheetDismiss'
import { Action, Field, Sheet, SheetFooter, T, Tap, accent, center, muted, row } from './ui'

type Props = { date: string; note?: string; save: (note: string) => void }

function ProtectNote({ dirty }: { dirty: boolean }) {
  useUnsavedSheet(dirty, 'the note you edited')
  return null
}

function NoteSheet({ date, note = '', save, close }: Props & { close: () => void }) {
  const [text, write] = useState(note)
  const typed = text.trim()
  const submit = () => {
    close()
    if (typed !== note) save(typed)
  }
  return (
    <Sheet title={longDate(date)} close={close}>
      <ProtectNote dirty={typed !== note} />
      <Field
        label="Note for the day"
        value={text}
        on={write}
        submit={submit}
        text="Dinner at 7, bring an umbrella"
        maxLength={140}
      />
      <SheetFooter>
        <View style={{ gap: 6 }}>
          <Action label="Save note" disabled={!typed} on={submit} />
          {!!note && (
            <Tap
              label="Remove note"
              on={() => {
                close()
                save('')
              }}
              style={[center, { minHeight: 44 }]}
            >
              <T f="s" size={14} color={muted}>
                Remove note
              </T>
            </Tap>
          )}
        </View>
      </SheetFooter>
    </Sheet>
  )
}

// What a day is for. It belongs to the date, so it stays when the outfit changes.
export function DayNote({ date, note, save }: Props) {
  const [open, edit] = useState(false)
  return (
    <>
      <Tap
        label={note ? 'Edit note, ' + note : 'Add a note'}
        on={() => edit(true)}
        style={[
          row,
          { gap: 8, minHeight: 44, marginVertical: -7, alignSelf: 'flex-start', maxWidth: '100%' },
        ]}
      >
        <StickyNote size={16} color={accent} />
        <T f="m" size={14} color={note ? undefined : accent} style={{ flexShrink: 1, lineHeight: 20 }}>
          {note || 'Add a note'}
        </T>
        {!!note && <Pencil size={14} color={muted} />}
      </Tap>
      {open && <NoteSheet date={date} note={note} save={save} close={() => edit(false)} />}
    </>
  )
}
