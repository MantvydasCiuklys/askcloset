import React, { useMemo, useState } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { Trash2 } from 'lucide-react-native'
import { lossesWith } from './itemOutfits'
import { localDate, type Data, type Piece } from './stylist'
import { Action, Sheet, SheetFooter, T, Tap, accent, center, muted, row, spread } from './ui'
import { removalNote } from './wardrobeEdits'
import { searchWardrobe } from './wardrobeFilters'
import { WardrobeGrid, WardrobeSearch } from './WardrobeGrid'

type Props = {
  data: Data
  items: Piece[]
  remove: (ids: string[]) => void
  close: () => void
}

// Clearing out several pieces, for example after giving clothes away.
export function RemovePiecesSheet({ data, items, remove, close }: Props) {
  const { width } = useWindowDimensions()
  const [query, setQuery] = useState('')
  const [selection, setSelection] = useState(() => new Set<string>())
  const [confirming, confirm] = useState(false)
  const { visible, closeMatches } = useMemo(
    () => searchWardrobe(items, 'All', query, {}),
    [items, query],
  )
  const selected = items.filter((p) => selection.has(p.id))
  const ids = selected.map((p) => p.id)
  const count = selected.length
  function toggle({ id }: Piece) {
    const next = new Set(selection)
    if (!next.delete(id)) next.add(id)
    setSelection(next)
  }
  const label = count === 1 ? 'Remove 1 piece' : `Remove ${count} pieces`
  return (
    <Sheet title="Remove pieces" close={close} width={565}>
      <T size={14} color={muted} style={{ lineHeight: 20 }}>
        Select the clothes you no longer own.
      </T>
      {items.length > 9 && (
        <View style={row}>
          <WardrobeSearch label="Find a piece" query={query} change={setQuery} />
        </View>
      )}
      <View style={[spread, { gap: 8, minHeight: 38, marginVertical: -8 }]}>
        <View accessibilityLiveRegion="polite">
          <T size={14} color={muted}>
            {closeMatches ? 'Close matches' : count + ' selected'}
          </T>
        </View>
        {count > 0 && (
          <Tap
            label="Clear selection"
            on={() => setSelection(new Set())}
            style={[center, { minHeight: 38 }]}
          >
            <T f="s" size={14} color={accent}>
              Clear
            </T>
          </Tap>
        )}
      </View>
      {visible.length ? (
        <WardrobeGrid
          items={visible}
          pageKey={query}
          columns={width < 370 ? 2 : width < 530 ? 3 : 4}
          selection={selection}
          onItem={toggle}
        />
      ) : (
        <T style={{ textAlign: 'center', paddingVertical: 22 }}>No matches</T>
      )}
      <SheetFooter>
        <Action
          label={count ? label : 'Remove pieces'}
          icon={Trash2}
          disabled={!count}
          on={() => confirm(true)}
        />
      </SheetFooter>
      {confirming && (
        <Sheet title={label + '?'} close={() => confirm(false)} width={425}>
          <T color={muted} style={{ lineHeight: 22 }}>
            {removalNote(
              selected,
              lossesWith(data, ids, localDate()),
              !!data.shopping?.some((e) => selection.has(e.piece.id)),
            )}
          </T>
          <Action
            label={label}
            icon={Trash2}
            danger
            on={() => {
              close()
              remove(ids)
            }}
          />
          <Action label="Cancel" secondary on={() => confirm(false)} />
        </Sheet>
      )}
    </Sheet>
  )
}
