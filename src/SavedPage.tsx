import React from 'react'
import { View } from 'react-native'
import { Plus } from 'lucide-react-native'
import { Saved } from './Collection'
import type { ItemActions } from './itemActions'
import type { ShoppingEntry } from './journal'
import type { OutfitActions } from './outfitActions'
import type { PageActions } from './pageActions'
import { Journal } from './ShoppingLog'
import type { Data } from './stylist'
import { Action, T, Tap, center, ink, muted, paper, row, spread, tile } from './ui'
import type { PageState } from './usePageState'
import { WearHistory } from './WearHistory'

type Props = {
  data: Data
  entries: ShoppingEntry[]
  width: number
  page: Pick<
    PageState,
    | 'savedPage'
    | 'setSavedPage'
    | 'historyFilter'
    | 'filterHistory'
    | 'setBrowseSamples'
    | 'setShowResting'
    | 'buildOutfit'
    | 'pickBasics'
  >
  navigate: PageActions
  items: Pick<ItemActions, 'changeShopping' | 'reopen' | 'buy' | 'giveBack'>
  outfits: Pick<OutfitActions, 'toggle' | 'removeWear'>
}

export function SavedPage({ data, entries, width, page, navigate, items, outfits }: Props) {
  const { savedPage, setSavedPage, historyFilter, filterHistory } = page
  const { go, inspect, inspectLook } = navigate
  const small = width < 600
  const create = (
    <Action
      label="Create an outfit"
      icon={Plus}
      secondary
      on={() => page.buildOutfit()}
      style={{ alignSelf: data.saved.length ? 'flex-start' : 'center', height: 44 }}
    />
  )
  return (
    <View style={{ gap: 22 }}>
      <View style={[spread, { gap: 12, flexWrap: 'wrap' }]}>
        <T f="h" heading size={small ? 31 : 43}>
          Saved
        </T>
        <View style={[row, { padding: 4, borderRadius: 24, backgroundColor: tile }]}>
          {(['Outfits', 'Shopping', 'Worn'] as const).map((section) => (
            <Tap
              key={section}
              label={'Saved ' + section.toLowerCase()}
              selected={section === savedPage}
              style={[
                center,
                {
                  paddingHorizontal: small ? (width < 375 ? 10 : 12) : 20,
                  height: 38,
                  borderRadius: 22,
                  backgroundColor: section === savedPage ? ink : tile,
                },
              ]}
              on={() => {
                filterHistory(undefined)
                setSavedPage(section)
              }}
            >
              <T f="s" size={14} color={section === savedPage ? paper : muted}>
                {section}
              </T>
            </Tap>
          ))}
        </View>
      </View>
      {savedPage === 'Outfits' ? (
        <>
          {data.saved.length > 0 && create}
          <Saved
            data={data}
            view={inspectLook}
            unsave={outfits.toggle}
            go={() => go('Today')}
            basics={() => page.pickBasics()}
            create={create}
          />
        </>
      ) : savedPage === 'Worn' ? (
        <WearHistory
          data={data}
          view={inspectLook}
          select={inspect}
          filter={historyFilter}
          clear={() => filterHistory(undefined)}
          today={() => go('Today')}
          basics={() => page.pickBasics()}
          day={(date) => go('Planner', date)}
          rest={() => {
            go('Wardrobe')
            page.setBrowseSamples(false)
            page.setShowResting(true)
          }}
          remove={outfits.removeWear}
        />
      ) : (
        <Journal
          data={data}
          entries={entries}
          onChange={items.changeShopping}
          onCheck={items.reopen}
          onScan={() => go('Shopping')}
          onItem={inspect}
          onBuy={items.buy}
          onReturn={items.giveBack}
        />
      )}
    </View>
  )
}
