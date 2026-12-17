import React from 'react'
import { Platform, View, useWindowDimensions, type ViewStyle } from 'react-native'
import { ShoppingBag, Sun, Shirt, Heart, CalendarDays, Plus, UserRound } from 'lucide-react-native'
import { Brand } from './Brand'
import type { Account } from './account'
import { Action, Tap, T, accent, center, line, lilac, muted, row, spread } from './ui'

const routes = {
  Shopping: ShoppingBag,
  Today: Sun,
  Wardrobe: Shirt,
  Saved: Heart,
  Planner: CalendarDays,
}
export type Tab = keyof typeof routes

type Navigation = { tab: Tab; go: (tab: Tab) => void; mobile: boolean }
export function TabBar({ tab, go, mobile }: Navigation) {
  const { width: w, height: h } = useWindowDimensions()
  const across = mobile && w >= 550 && h < 510
  return (
    <View
      role={Platform.OS === 'web' ? 'navigation' : undefined}
      accessibilityLabel={Platform.OS === 'web' ? 'Main navigation' : undefined}
      style={[
        row,
        mobile
          ? {
              justifyContent: 'space-evenly',
              height: across ? 50 : w < 365 ? 60 : 65,
              borderTopWidth: 1,
              borderTopColor: line,
            }
          : { gap: w < 980 ? 13 : w < 1100 ? 16 : w < 1190 ? 20 : 29, height: '100%' },
      ]}
    >
      {(Object.keys(routes) as Tab[]).map((t) => {
        const I = routes[t],
          active = t === tab,
          c = active ? accent : muted
        return (
          <Tap
            key={t}
            selected={active}
            on={() => go(t)}
            label={t}
            style={[
              center,
              {
                flexDirection: mobile && !across ? 'column' : 'row',
                gap: across ? 6 : mobile ? 4 : 8,
                flex: mobile ? 1 : undefined,
                height: '100%',
                paddingHorizontal: 2,
              },
            ]}
          >
            <I
              size={mobile && !across ? 21 : 19}
              color={c}
              strokeWidth={active ? 2 : 1.75}
              fill={active && t === 'Saved' ? accent : 'none'}
            />
            <T color={c} size={across ? 13 : mobile ? (w < 365 ? 11.5 : 12) : 15} f={active ? 's' : 'm'}>
              {t}
            </T>
            {active && (
              <View
                style={{
                  position: 'absolute',
                  height: 2.5,
                  borderRadius: 2,
                  backgroundColor: accent,
                  ...(mobile
                    ? { top: -1, width: 32, alignSelf: 'center' }
                    : { bottom: 0, left: 0, right: 0 }),
                }}
              />
            )}
          </Tap>
        )
      })}
    </View>
  )
}

type HeaderProps = Navigation & {
  frame: ViewStyle
  name?: string
  account: Account
  home: () => void
  profile: () => void
  add: () => void
}

export function Header({ mobile, frame, tab, go, name, account, home, profile, add }: HeaderProps) {
  const { width: w, height: h } = useWindowDimensions()
  const guest = account.kind === 'demo'
  const compact = w < 555
  const addIconOnly = guest && compact
  const wordmarkWidth = w < 600 ? Math.max(108, Math.min(156, w - 204)) : w < 1100 ? 160 : 184
  return (
    <View style={{ borderBottomWidth: 1, borderColor: line }}>
      <View style={[frame, spread, { height: h < 510 ? 54 : mobile ? 64 : 76 }]}>
        <View
          style={
            mobile
              ? {}
              : { flexGrow: 1, flexBasis: 'auto', minWidth: wordmarkWidth, alignItems: 'flex-start' }
          }
        >
          <Tap label="AskCloset home" on={home} style={[center, { minHeight: 44 }]}>
            <Brand width={wordmarkWidth} />
          </Tap>
        </View>
        {!mobile && <TabBar tab={tab} go={go} mobile={false} />}
        <View
          style={[
            row,
            {
              flexGrow: 1,
              flexBasis: mobile ? 0 : 'auto',
              justifyContent: 'flex-end',
              gap: w < 380 ? 7 : w < 1100 ? 11 : 18,
            },
          ]}
        >
          {guest && (
            <Tap
              label="Sign in"
              on={account.signIn}
              style={[row, { minHeight: 44, paddingHorizontal: 3 }]}
            >
              <T f="s" color={accent} size={compact ? 14 : 15}>
                {Platform.OS !== 'web' ? 'Guest' : 'Sign in'}
              </T>
            </Tap>
          )}
          {addIconOnly && tab === 'Shopping' ? null : addIconOnly || (!mobile && w < 1190 && guest) ? (
            <Tap
              label="Add item"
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
                height: mobile ? 40 : 44,
                paddingHorizontal: w < 380 ? 9 : mobile ? 14 : 19,
                borderRadius: 30,
                gap: 6,
              }}
            />
          )}
          <Tap
            label="Profile and preferences"
            on={profile}
            style={[
              center,
              {
                width: mobile ? 40 : 44,
                height: mobile ? 40 : 44,
                borderRadius: 50,
                overflow: 'hidden',
                backgroundColor: lilac,
              },
            ]}
          >
            {name?.trim() ? (
              <T color={accent} f="s" size={mobile ? 16 : 18}>
                {Array.from(name.trim())[0]?.toLocaleUpperCase()}
              </T>
            ) : (
              <UserRound color={accent} strokeWidth={1.8} size={mobile ? 18 : 21} />
            )}
          </Tap>
        </View>
      </View>
    </View>
  )
}
