import React from 'react'
import { Platform, View, useWindowDimensions, type ViewStyle } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ShoppingBag, Sun, Shirt, Heart, CalendarDays, Plus, UserRound } from 'lucide-react-native'
import { Brand } from './Brand'
import { enterPage } from './JumpLinks'
import type { Account } from './account'
import { headerLayout, tabGap, tabLayout } from './navigationLayout'
import { Action, Tap, T, accent, center, line, lilac, muted, row, spread } from './ui'

const routes = {
  Shopping: ShoppingBag,
  Today: Sun,
  Wardrobe: Shirt,
  Saved: Heart,
  Planner: CalendarDays,
}
export type Tab = keyof typeof routes
const tabs = Object.keys(routes) as Tab[]

type Navigation = { tab: Tab; go: (tab: Tab) => void; mobile: boolean }
export function TabBar({ tab, go, mobile, room }: Navigation & { room?: number }) {
  const { width, height, fontScale } = useWindowDimensions()
  const safe = useSafeAreaInsets()
  const inline = !mobile && room === undefined
  const layout = tabLayout(room ?? width - safe.left - safe.right, height, fontScale, !mobile)
  const groups =
    inline || layout.rows === 1
      ? [tabs]
      : layout.rows === 2
        ? [tabs.slice(0, 2), tabs.slice(2)]
        : [tabs.slice(0, 2), tabs.slice(2, 4), tabs.slice(4)]
  const stacked = !inline && !layout.horizontal
  return (
    <View
      nativeID="page-navigation"
      role={Platform.OS === 'web' ? 'navigation' : undefined}
      accessibilityLabel={Platform.OS === 'web' ? 'Main navigation' : undefined}
      style={[
        { height: inline ? '100%' : layout.height },
        mobile && { borderTopWidth: 1, borderTopColor: line },
      ]}
    >
      {groups.map((group) => (
        <View key={group[0]} style={[row, { flex: 1, gap: inline ? tabGap(width) : 0 }]}>
          {group.map((t) => {
            const I = routes[t],
              active = t === tab,
              c = active ? accent : muted
            return (
              <Tap
                key={t}
                selected={active}
                on={() => enterPage(() => go(t))}
                label={t}
                style={[
                  center,
                  {
                    flexDirection: stacked ? 'column' : 'row',
                    gap: inline ? 8 : stacked ? 4 : 6,
                    flexGrow: inline ? 0 : 1,
                    flexBasis: inline || !layout.equal ? 'auto' : 0,
                    height: '100%',
                    paddingHorizontal: 2,
                  },
                ]}
              >
                {(inline || layout.icons) && (
                  <I
                    size={stacked ? 21 : 19}
                    color={c}
                    strokeWidth={active ? 2 : 1.75}
                    fill={active && t === 'Saved' ? accent : 'none'}
                  />
                )}
                <T color={c} size={layout.size} f={active ? 's' : 'm'}>
                  {t}
                </T>
                {active && (
                  <View
                    style={{
                      position: 'absolute',
                      height: 2.5,
                      borderRadius: 2,
                      backgroundColor: accent,
                      ...(mobile ? { top: -1 } : { bottom: 0 }),
                      ...(inline ? { left: 0, right: 0 } : { width: 32, alignSelf: 'center' }),
                    }}
                  />
                )}
              </Tap>
            )
          })}
        </View>
      ))}
    </View>
  )
}

type HeaderProps = Navigation & {
  frame: ViewStyle & { maxWidth: number; paddingHorizontal: number }
  name?: string
  account: Account
  home: () => void
  profile: () => void
  add: () => void
}

export function Header({ mobile, frame, tab, go, name, account, home, profile, add }: HeaderProps) {
  const { width, height, fontScale } = useWindowDimensions()
  const safe = useSafeAreaInsets()
  const guest = account.kind === 'demo'
  const room = Math.min(width - safe.left - safe.right, frame.maxWidth) - 2 * frame.paddingHorizontal
  const layout = headerLayout(width, room, fontScale, mobile, guest)
  const inline = !mobile && !layout.separate
  const minHeight = height < 510 ? 54 : inline ? 76 : 64
  return (
    <View style={{ borderBottomWidth: 1, borderColor: line }}>
      <View style={[frame, spread, inline ? { height: minHeight } : { minHeight, paddingVertical: 5 }]}>
        <View
          style={
            inline && {
              flexGrow: 1,
              flexBasis: 'auto',
              minWidth: layout.wordmarkWidth,
              alignItems: 'flex-start',
            }
          }
        >
          <Tap label="AskCloset home" on={() => enterPage(home)} style={[center, { minHeight: 44 }]}>
            <Brand width={layout.wordmarkWidth} />
          </Tap>
        </View>
        {inline && <TabBar tab={tab} go={go} mobile={false} />}
        <View
          style={[
            row,
            {
              flexGrow: 1,
              flexBasis: inline ? 'auto' : 0,
              justifyContent: 'flex-end',
              gap: layout.gap,
            },
          ]}
        >
          {guest && layout.showSignIn && (
            <Tap label="Sign in" on={account.signIn} style={[row, { minHeight: 44, padding: 3 }]}>
              <T f="s" color={accent} size={layout.compact ? 14 : 15}>
                {Platform.OS !== 'web' ? 'Guest' : 'Sign in'}
              </T>
            </Tap>
          )}
          {guest && layout.compact && tab === 'Shopping' ? null : layout.iconOnly ? (
            <Tap
              label="Add item"
              hitSlop={2}
              on={add}
              style={[center, { backgroundColor: '#292134', width: 40, height: 40, borderRadius: 20 }]}
            >
              <Plus size={19} color="white" />
            </Tap>
          ) : (
            <Action
              icon={Plus}
              label="Add item"
              on={add}
              style={{
                height: mobile && Platform.OS === 'web' ? 40 : 44,
                paddingHorizontal: layout.padding,
                borderRadius: 30,
                gap: 6,
              }}
            />
          )}
          <Tap
            label="Profile and preferences"
            hitSlop={mobile ? 2 : 0}
            on={profile}
            style={[
              center,
              {
                width: layout.profile,
                height: layout.profile,
                borderRadius: 50,
                overflow: 'hidden',
                backgroundColor: lilac,
              },
            ]}
          >
            {name?.trim() ? (
              <T
                color={accent}
                f="s"
                size={Math.min(mobile ? 16 : 18, (layout.profile - 4) / (1.4 * fontScale))}
              >
                {Array.from(name.trim().toLocaleUpperCase())[0]}
              </T>
            ) : (
              <UserRound color={accent} strokeWidth={1.8} size={mobile ? 18 : 21} />
            )}
          </Tap>
        </View>
      </View>
      {layout.separate && (
        <View style={frame}>
          <TabBar tab={tab} go={go} mobile={false} room={room} />
        </View>
      )}
    </View>
  )
}
