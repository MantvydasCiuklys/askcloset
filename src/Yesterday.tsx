import React, { useState } from 'react'
import { View } from 'react-native'
import { Check, Shirt, X } from 'lucide-react-native'
import { BuildOutfit } from './BuildOutfit'
import { Collage } from './Outfit'
import { unloggedYesterday } from './missedWear'
import { PickSaved } from './PickSaved'
import { keyFor, partOf, type Data, type Look } from './stylist'
import { Action, Round, T, accent, center, lilac, muted, row, tile } from './ui'

type Props = {
  data: Data
  today: string
  small: boolean
  wear: (look: Look, date: string) => void
}

// The day it was hidden, also after visiting another page.
let hiddenOn = ''

// The wear history stays useful only if it is easy to keep up.
export function Yesterday({ data, today, small, wear }: Props) {
  const [logging, log] = useState(false)
  const [hidden, setHidden] = useState(hiddenOn)
  const missed = unloggedYesterday(data, today)
  if (!missed || hidden === today) return null
  const hide = () => {
    hiddenOn = today
    setHidden(today)
  }
  const { date, look } = missed
  const pickSaved = (
    <PickSaved
      data={data}
      day={date}
      today={today}
      without={look && [keyFor(look)]}
      pick={(saved) => wear(saved, date)}
    />
  )
  return (
    <View
      style={[
        !small && row,
        { gap: 12, backgroundColor: tile, padding: 12, borderRadius: 18, marginTop: 18 },
      ]}
    >
      <View style={[row, { gap: 12 }, !small && { flex: 1 }]}>
        {look ? (
          <Collage
            items={partOf(data.items, look)}
            style={{ width: 72, height: 60, borderRadius: 12 }}
          />
        ) : (
          <View style={[center, { width: 44, height: 44, borderRadius: 22, backgroundColor: lilac }]}>
            <Shirt size={20} strokeWidth={1.7} color={accent} />
          </View>
        )}
        <View style={{ flex: 1, gap: 3 }}>
          <T f="s" size={15} heading={2}>
            {look ? 'Did you wear this yesterday?' : 'What did you wear yesterday?'}
          </T>
          <T size={13} color={muted} lines={2} style={{ lineHeight: 18 }}>
            {look ? look.title : 'Log it to keep your wear history complete.'}
          </T>
        </View>
        {small && <Round icon={X} label="Hide until tomorrow" plain glyph={16} size={44} on={hide} />}
      </View>
      <View style={[row, { gap: 8, flexWrap: small ? 'wrap' : 'nowrap' }]}>
        {!small && <View style={{ marginRight: 10 }}>{pickSaved}</View>}
        {look && (
          <Action
            label="Yes"
            icon={Check}
            secondary
            on={() => wear(look, date)}
            style={{ height: 44, paddingHorizontal: 18, flexGrow: small ? 1 : 0 }}
          />
        )}
        {/* Wearing today's look is the main thing to do on this page. */}
        <Action
          label={look ? 'Something else' : 'Log an outfit'}
          secondary
          on={() => log(true)}
          style={{ height: 44, paddingHorizontal: 16, flexGrow: small ? 1 : 0 }}
        />
        {small && !look && pickSaved}
        {!small && <Round icon={X} label="Hide until tomorrow" plain glyph={16} size={44} on={hide} />}
      </View>
      {small && !!look && <View style={{ marginVertical: -6, paddingLeft: 4 }}>{pickSaved}</View>}
      {logging && (
        <BuildOutfit data={data} day={date} save={(l) => wear(l, date)} close={() => log(false)} />
      )}
    </View>
  )
}
