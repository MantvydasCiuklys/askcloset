import React from 'react'
import { View } from 'react-native'
import { ChevronRight, Wallet } from 'lucide-react-native'
import { euro, type budgetLeft } from './journal'
import { T, Tap, accent, line, muted, row, tile } from './ui'

type Props = NonNullable<ReturnType<typeof budgetLeft>> & { on: () => void }

const over = '#904530'

// The best moment to see the budget is before looking at anything new.
export function Budget({ budget, spent, left, on }: Props) {
  const title = left < 0 ? euro(-left) + ' over your budget' : euro(left) + ' left this month'
  const detail = euro(spent) + ' of ' + euro(budget) + ' spent'
  return (
    <Tap
      label={title + ', ' + detail}
      hint="Shopping history"
      on={on}
      style={[row, { gap: 13, padding: 15, borderWidth: 1, borderColor: line, borderRadius: 20 }]}
      hover={{ backgroundColor: '#fcfaff' }}
    >
      <Wallet size={20} color={left < 0 ? over : accent} />
      <View style={{ flex: 1, gap: 8 }}>
        <View style={[row, { flexWrap: 'wrap', columnGap: 10, rowGap: 2 }]}>
          <T f="s" size={15} color={left < 0 ? over : undefined} style={{ flexGrow: 1 }}>
            {title}
          </T>
          <T size={14} color={muted}>
            {detail}
          </T>
        </View>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: tile, overflow: 'hidden' }}>
          <View
            style={{
              height: 6,
              borderRadius: 3,
              width: `${Math.min(100, (spent / budget) * 100)}%`,
              backgroundColor: left < 0 ? over : accent,
            }}
          />
        </View>
      </View>
      <ChevronRight size={17} color={muted} />
    </Tap>
  )
}
