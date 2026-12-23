import React, { type ReactNode } from 'react'
import { View } from 'react-native'
import { Layers } from 'lucide-react-native'
import { CheckRotation, type Rotation } from './CheckRotation'
import type { Capture } from './capture'
import { switchCheck, type Check, type Session } from './checks'
import { IdentifyFind } from './IdentifyFind'
import { QuickMatches } from './ShopPhoto'
import { RecentChecks } from './ShoppingHeader'
import { ShoppingVerdict, type VerdictProps } from './ShoppingVerdict'
import { T, Tap, accent, line, row, spread } from './ui'

type Props = VerdictProps & {
  selector: ReactNode
  recent: Check[]
  rotation?: Rotation
  setRotation: (next?: Rotation) => void
  turn: (source: Capture, done: (photo: Capture, refreshed: boolean) => void) => void
  change: (next: Session) => void
  openAtTop: (next: Session) => void
}

// The body of the screen once there is a find or an example to compare.
export function ShoppingResult({
  selector,
  recent,
  rotation,
  setRotation,
  turn,
  change,
  openAtTop,
  ...verdict
}: Props) {
  const { layout, find, panels, session, setSession, source, header, quickSave, pickBasics } = verdict
  const { w, small, stack, focusedExample, quickStart, sideBar, smallPhone } = layout
  const { resultView, wideResult, shortResult } = layout
  const { check } = session
  const { candidate, canCompare, demo, suggested, result } = find
  const { similar, pairs, coverage } = result
  const { setPanel, detail, edit, otherPieces } = panels
  const single = similar.length === 1
  const metrics = resultView && (
    <QuickMatches
      hasCategory={canCompare}
      addCategory={demo || canCompare ? undefined : candidate.category}
      similar={similar.length}
      pairs={pairs.length}
      looks={coverage.complete}
      show={(part) => {
        if (part === 'compare') pickBasics(candidate.category)
        else if (part === 'similar' && single) detail(similar[0].piece, 'compare')
        else setPanel(part)
      }}
    />
  )
  const recentChecks = !!session.others?.length && (
    <RecentChecks
      checks={recent}
      active={candidate.id}
      select={(id) => openAtTop(switchCheck(session, id))}
      clear={() => setPanel('clear')}
      compare={() => setPanel('recentCompare')}
    />
  )
  return (
    <>
      {!focusedExample && !resultView && recentChecks}
      {resultView && !shortResult && (
        <View style={[spread, { gap: 16, marginBottom: small ? 14 : 18 }]}>
          {selector}
          {wideResult && <View style={{ width: '49%' }}>{metrics}</View>}
        </View>
      )}
      {resultView && otherPieces && (
        <Tap
          label="Other pieces"
          hint="Pick another piece from this photo"
          on={otherPieces}
          style={[row, { gap: 5, minHeight: 40, alignSelf: 'flex-start', marginBottom: 6 }]}
        >
          <Layers color={accent} size={16} />
          <T f="s" size={14} color={accent}>
            Other pieces
          </T>
        </Tap>
      )}
      {!focusedExample && !sideBar && !resultView && (
        <View
          style={[
            spread,
            {
              gap: small ? 6 : 14,
              flexWrap: 'wrap',
              marginBottom: quickStart && w < 660 ? (smallPhone ? 1 : 6) : small ? 14 : 18,
            },
          ]}
        >
          {selector}
          {quickStart && w >= 660 ? (
            <View style={[row, { gap: 18 }]}>
              {quickSave}
              {source}
            </View>
          ) : (
            (!check || !stack) && source
          )}
        </View>
      )}
      {check && (check.upright || rotation?.after === check) && (
        <CheckRotation
          check={check}
          rotation={rotation}
          setRotation={setRotation}
          session={session}
          setSession={setSession}
          turn={turn}
        />
      )}
      {check && suggested ? (
        <IdentifyFind
          shot={check}
          edit={edit}
          choice={suggested}
          confirm={({ name, category }) => {
            const piece = { ...candidate, name, category, tagSuggestion: undefined }
            change({ ...session, check: { ...check, piece }, focus: 'color', page: undefined })
          }}
        />
      ) : (
        <ShoppingVerdict {...verdict} metrics={metrics} recentChecks={recentChecks} />
      )}
      {focusedExample && (
        <View style={{ gap: 16, marginTop: 24, borderTopWidth: 1, borderColor: line, paddingTop: 20 }}>
          <T f="s" size={17}>
            Check another item
          </T>
          {header}
          {selector}
          {recentChecks}
        </View>
      )}
    </>
  )
}
