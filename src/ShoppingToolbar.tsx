import React, { type ReactNode } from 'react'
import { View } from 'react-native'
import { ArrowLeft, Camera, CircleHelp, Link2, Plus, Upload } from 'lucide-react-native'
import type { ShoppingLayout } from './shoppingLayout'
import { Round, T, Tap, center, ink, line, row, spread, tile } from './ui'

type Props = {
  layout: ShoppingLayout
  guest: boolean
  checked: boolean
  selector: ReactNode
  source: ReactNode
  header: ReactNode
  quickSave: ReactNode
  back: () => void
  pick: (camera: boolean) => void
  describe: () => void
  openLink: () => void
  help: () => void
}

// Back, the wardrobe switch and the quickest ways to start another check.
export function ShoppingToolbar({
  layout,
  guest,
  checked,
  selector,
  source,
  header,
  quickSave,
  back,
  pick,
  describe,
  openLink,
  help,
}: Props) {
  const { w, small, stack, focusedExample, sideBar, smallPhone, resultView, shortResult } = layout
  return (
    <View
      style={[
        spread,
        {
          marginBottom:
            shortResult || (resultView && small) || focusedExample
              ? 8
              : sideBar || smallPhone
                ? 6
                : small
                  ? 13
                  : 17,
          gap: 10,
        },
      ]}
    >
      <Tap
        label="Back to shopping"
        on={back}
        style={[row, { minHeight: 44, minWidth: 38, gap: 6, paddingRight: resultView && small ? 0 : 6 }]}
      >
        <ArrowLeft size={18} color={ink} />
        {(!resultView || w >= 390 || shortResult) && (
          <T size={small ? 14 : 15} f="s">
            {sideBar || shortResult || (small && resultView)
              ? 'Back'
              : checked
                ? 'Shopping'
                : 'Examples'}
          </T>
        )}
      </Tap>
      {(sideBar || shortResult) && <View style={{ flex: 1 }}>{selector}</View>}
      {resultView && !shortResult && (
        <View
          style={{
            flexShrink: 1,
            marginLeft: stack ? 0 : 12,
            borderLeftWidth: w >= 390 ? 1 : 0,
            borderColor: line,
            paddingLeft: w >= 390 ? 10 : 0,
          }}
        >
          {source}
        </View>
      )}
      <View style={{ flex: sideBar || shortResult ? undefined : 1, alignItems: 'flex-end' }}>
        {shortResult ? (
          source
        ) : resultView && stack ? (
          <View style={[row, { borderRadius: 15, backgroundColor: tile }]}>
            {guest ? (
              <Tap
                label="Describe an item"
                on={describe}
                style={[
                  row,
                  center,
                  { gap: 5, paddingHorizontal: w >= 390 ? 12 : 0, minWidth: 44, minHeight: 44 },
                ]}
              >
                <Plus size={18} color={ink} />
                {w >= 390 && (
                  <T size={14} f="s">
                    Describe
                  </T>
                )}
              </Tap>
            ) : (
              <>
                <Round
                  plain
                  icon={Camera}
                  style={{ backgroundColor: 'transparent' }}
                  size={44}
                  label="Take a photo"
                  on={() => pick(true)}
                />
                <Round
                  plain
                  icon={Upload}
                  style={{ backgroundColor: 'transparent' }}
                  size={44}
                  label="Upload photo"
                  on={() => pick(false)}
                />
              </>
            )}
            {(guest || w >= 365) && (
              <>
                <View style={{ height: 18, width: 1, backgroundColor: line }} />
                <Round
                  plain
                  icon={Link2}
                  style={{ backgroundColor: 'transparent' }}
                  size={44}
                  label="Check a product link"
                  on={openLink}
                />
              </>
            )}
          </View>
        ) : sideBar ? (
          quickSave
        ) : focusedExample ? (
          source
        ) : !small || guest ? (
          header
        ) : (
          <View style={[row, { gap: 6 }]}>
            <Tap
              label="Take a photo"
              on={() => pick(true)}
              style={[
                row,
                center,
                {
                  gap: 6,
                  paddingHorizontal: w < 360 ? 10 : 14,
                  minHeight: 42,
                  backgroundColor: ink,
                  borderRadius: 24,
                },
              ]}
            >
              <Camera size={17} color="white" />
              <T f="s" size={14} color="white">
                New photo
              </T>
            </Tap>
            <Round icon={Upload} size={42} label="Upload photo" on={() => pick(false)} />
            {w >= 380 && (
              <Round icon={CircleHelp} size={42} label="How shopping checks work" on={help} />
            )}
          </View>
        )}
      </View>
    </View>
  )
}
