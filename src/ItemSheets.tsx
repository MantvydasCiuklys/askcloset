import React from 'react'
import { Platform } from 'react-native'
import { Trash2, Undo2 } from 'lucide-react-native'
import { Editor } from './Forms'
import type { ItemActions } from './itemActions'
import type { RecoveredSelection } from './pickerRecovery'
import type { Piece } from './stylist'
import { Action, Sheet, T, muted } from './ui'
import type { ModalName, PageState } from './usePageState'
import type { Losses } from './itemOutfits'
import { removalNote } from './wardrobeEdits'

// These share one sheet, so moving between them keeps the editor mounted.
const editorModes = ['add', 'single', 'list', 'scan', 'outfitScan', 'edit', 'replace'] as const
type EditorMode = (typeof editorModes)[number]

export function isEditorMode(modal: ModalName | undefined): modal is EditorMode {
  return editorModes.some((mode) => mode === modal)
}

type EditorProps = {
  mode: EditorMode
  recovered?: RecoveredSelection
  guest: boolean
  item?: Piece
  personal: Piece[]
  page: Pick<PageState, 'open' | 'close' | 'pickBasics'>
  items: Pick<ItemActions, 'editItem' | 'addBatch'>
}

export function EditorSheet({ mode, recovered, guest, item, personal, page, items }: EditorProps) {
  const { open } = page
  return (
    <Sheet
      title={mode === 'edit' ? 'Edit item' : mode === 'replace' ? 'Add my photo' : 'Add item'}
      close={mode === 'edit' || mode === 'replace' ? () => open('item') : page.close}
    >
      <Editor
        recovered={recovered}
        guest={guest}
        item={mode === 'edit' ? item : undefined}
        on={items.editItem}
        onBatch={mode === 'replace' || mode === 'edit' ? undefined : items.addBatch}
        basics={() => page.pickBasics(undefined, [], true)}
        video={Platform.OS === 'web' ? () => open('video') : undefined}
        startWith={
          mode === 'scan'
            ? 'flat'
            : mode === 'outfitScan'
              ? 'outfit'
              : mode === 'single' || mode === 'list'
                ? mode
                : undefined
        }
        replace={mode === 'replace' ? item : undefined}
        owned={personal}
      />
    </Sheet>
  )
}

type RemoveProps = {
  item: Piece
  losses: Losses
  recorded: boolean
  remove: () => void
  // Only for something bought through a check.
  giveBack?: () => void
  cancel: () => void
}

export function RemoveItemSheet({ item, losses, recorded, remove, giveBack, cancel }: RemoveProps) {
  return (
    <Sheet title="Remove item?" close={cancel}>
      <T color={muted} style={{ lineHeight: 22 }}>
        {removalNote([item], losses, recorded)}
      </T>
      <Action label="Remove item" on={remove} icon={Trash2} />
      {giveBack && (
        <>
          <Action label="I returned it" secondary on={giveBack} icon={Undo2} />
          <T size={14} color={muted} style={{ lineHeight: 20 }}>
            A return stays in your shopping history, and its price no longer counts as spent.
          </T>
        </>
      )}
      <Action label="Cancel" secondary on={cancel} />
    </Sheet>
  )
}
