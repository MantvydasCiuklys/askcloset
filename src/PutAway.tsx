import React, { useMemo, useState } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { Archive, ArchiveRestore } from 'lucide-react-native'
import type { Piece } from './stylist'
import { Action, Sheet, SheetFooter, T, Tap, accent, center, ink, muted, row, spread, tile } from './ui'
import { searchWardrobe } from './wardrobeFilters'
import { WardrobeGrid, WardrobeSearch } from './WardrobeGrid'

type Props = {
  items: Piece[]
  apply: (ids: string[], stored: boolean) => void
  close: () => void
}

// Winter coats in July. The pieces stay in the wardrobe but not in new outfits.
export function PutAwaySheet({ items, apply, close }: Props) {
  const { width } = useWindowDimensions()
  const [returning, setReturning] = useState(false)
  const [query, setQuery] = useState('')
  const [selection, setSelection] = useState(() => new Set<string>())
  const away = items.filter((p) => p.stored).length
  const pool = useMemo(() => items.filter((p) => !!p.stored === returning), [items, returning])
  const { visible, closeMatches } = useMemo(() => searchWardrobe(pool, 'All', query, {}), [pool, query])
  const ids = pool.filter((p) => selection.has(p.id)).map((p) => p.id)
  const count = ids.length
  function toggle({ id }: Piece) {
    const next = new Set(selection)
    if (!next.delete(id)) next.add(id)
    setSelection(next)
  }
  return (
    <Sheet title="Put clothes away" close={close} width={565}>
      <View style={[row, { backgroundColor: tile, borderRadius: 25, padding: 4 }]}>
        {[false, true].map((stored) => {
          const active = stored === returning
          const label = stored ? 'Put away' : 'In use'
          return (
            <Tap
              key={label}
              label={label}
              selected={active}
              on={() => {
                if (active) return
                setReturning(stored)
                setQuery('')
                setSelection(new Set())
              }}
              style={[
                center,
                { flex: 1, minHeight: 40, borderRadius: 22, backgroundColor: active ? ink : tile },
              ]}
            >
              <T f="s" size={14} color={active ? 'white' : muted}>
                {label} · {stored ? away : items.length - away}
              </T>
            </Tap>
          )
        })}
      </View>
      <T size={14} color={muted} style={{ lineHeight: 20 }}>
        {returning
          ? 'Select pieces to use in new outfits again.'
          : 'Select what is out of season. New outfits leave it out, and your saved outfits and plans stay.'}
      </T>
      {pool.length > 9 && (
        <View style={row}>
          <WardrobeSearch label="Find a piece" query={query} change={setQuery} />
        </View>
      )}
      {!!pool.length && (
        <View style={[spread, { gap: 8, minHeight: 38 }]}>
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
      )}
      {visible.length ? (
        <WardrobeGrid
          items={visible}
          pageKey={query + returning}
          columns={width < 370 ? 2 : width < 530 ? 3 : 4}
          selection={selection}
          onItem={toggle}
        />
      ) : (
        <T style={{ textAlign: 'center', paddingVertical: 22 }}>
          {query ? 'No matches' : returning ? 'Nothing is put away' : 'Everything is put away'}
        </T>
      )}
      <SheetFooter>
        <Action
          label={(returning ? 'Take out' : 'Put away') + (count ? ' ' + count : '')}
          icon={returning ? ArchiveRestore : Archive}
          disabled={!count}
          on={() => {
            close()
            apply(ids, !returning)
          }}
        />
      </SheetFooter>
    </Sheet>
  )
}
