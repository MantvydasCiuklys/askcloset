import React, { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, View, useWindowDimensions } from 'react-native'
import { ChevronRight, Merge, RefreshCw } from 'lucide-react-native'
import { SaveError, reviewTabChanges, resolveTabChanges, type TabReview, type TabField } from './service'
import type { Data } from './stylist'
import {
  Action,
  Sheet,
  SheetStep,
  T,
  Tap,
  accent,
  muted,
  row,
  tile,
  center,
  line,
  lilac,
  paper,
} from './ui'

const label: Record<TabField, string> = {
  name: 'First name',
  preference: 'Style preference',
  sizes: 'Sizes',
  budgetCents: 'Monthly budget',
  occasion: 'Occasion',
  weather: 'Weather',
  wardrobe: 'Wardrobe and outfits',
}

function Summary({
  title,
  values,
  fields,
  count,
  added,
}: {
  title: string
  values: TabReview['mineValues']
  fields: TabField[]
  count: number
  added: number
}) {
  const changes = fields.map((field) =>
    field === 'wardrobe' && added > 0
      ? 'Added ' + added + (added === 1 ? ' item' : ' items')
      : values[field] === undefined
        ? label[field]
        : label[field] + ' · ' + (values[field] || 'Not set'),
  )
  return (
    <View
      style={{
        gap: 4,
        flexGrow: 1,
        flexShrink: 1,
        padding: 12,
        backgroundColor: tile,
        borderRadius: 12,
      }}
    >
      <T f="s" size={13}>
        {title}
      </T>
      <T size={14} color={muted} style={{ lineHeight: 20 }}>
        {changes.join(' · ') || 'No changes'}
      </T>
      {fields.includes('wardrobe') && (
        <T f="m" size={13}>
          {count === 1 ? '1 item in total' : count + ' items in total'}
        </T>
      )}
    </View>
  )
}

type Props = { close: () => void; apply: (data: Data, combined: boolean) => void }

export function TabReviewSheet({ close, apply }: Props) {
  const { height: h, width: w } = useWindowDimensions()
  const short = h < 500 && w >= 520
  const [picked, choose] = useState<'mine' | 'theirs'>()
  const [review, setReview] = useState<TabReview>()
  const [discard, confirmDiscard] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, warn] = useState('')
  const generation = useRef(0)
  const compare = useCallback(async (changed = false) => {
    const version = ++generation.current
    setReview(undefined)
    choose(undefined)
    confirmDiscard(false)
    warn('')
    try {
      const next = await reviewTabChanges()
      if (version !== generation.current) return
      setReview(next)
      if (changed) warn('The other tab changed again. Review the latest changes below.')
    } catch {
      if (version === generation.current)
        warn('Couldn’t read the other tab. Keep this tab open and try again.')
    }
  }, [])
  useEffect(() => {
    void compare()
    return () => {
      generation.current++
    }
  }, [compare])

  async function finish(choice: 'combine' | 'discard' | 'mine' | 'theirs') {
    if (!review || saving) return
    setSaving(true)
    warn('')
    try {
      const next = await resolveTabChanges(review, choice)
      apply(next, choice !== 'discard')
    } catch (error) {
      if (error instanceof SaveError && error.kind === 'tab') await compare(true)
      else warn('Couldn’t save on this device. Keep this tab open and try again.')
    } finally {
      setSaving(false)
    }
  }

  function back() {
    if (saving) return
    if (discard) confirmDiscard(false)
    else close()
  }
  const confirm = review && discard
  return (
    <Sheet
      title={confirm ? 'Discard this tab’s changes?' : 'Changes in two tabs'}
      width={short ? 654 : 480}
      close={back}
    >
      <SheetStep page={confirm ? 'confirm' : 'changes'} />
      {!!message && (
        <View accessibilityLiveRegion="polite">
          <T color="#923050" size={14} style={{ lineHeight: 20 }}>
            {message}
          </T>
        </View>
      )}
      {!review ? (
        message ? (
          <Action label="Try again" icon={RefreshCw} on={() => void compare()} />
        ) : (
          <ActivityIndicator color={accent} />
        )
      ) : (
        <View style={{ flexDirection: short ? 'row' : 'column', gap: short ? 16 : 14 }}>
          <View style={{ ...(short ? { flex: 1.2 } : {}), gap: 12 }}>
            <T color={muted} size={15} style={{ lineHeight: 21 }}>
              {discard
                ? 'This will replace your unsaved edits with the version saved in the other tab. You can’t undo it.'
                : review.canCombine
                  ? review.mineAdded && review.theirsAdded && review.combinedCount
                    ? 'Save both sets of changes to keep all ' + review.combinedCount + ' items.'
                    : 'You can save both sets of changes together.'
                  : review.canKeepMine
                    ? 'Choose which ' +
                      label[review.conflicts[0]].toLowerCase() +
                      ' to use. All other changes will be kept.'
                    : !review.conflicts.length
                      ? 'These changes won’t fit in one wardrobe. This tab’s changes are still open here.'
                      : 'Both tabs changed the same part of your wardrobe. This tab’s edits are still here, but they haven’t been saved.'}
            </T>
            {review.canKeepMine ? (
              <View style={{ gap: 9 }}>
                {(['mine', 'theirs'] as const).map((key) => {
                  const name = key === 'mine' ? 'This tab' : 'Other tab'
                  const value =
                    (key === 'mine' ? review.mineValues : review.theirsValues)[review.conflicts[0]] ||
                    'Not set'
                  const active = picked === key
                  return (
                    <Tap
                      key={key}
                      label={name + ', ' + value}
                      on={() => choose(key)}
                      disabled={saving}
                      selected={active}
                      style={[
                        row,
                        {
                          gap: 10,
                          padding: 11,
                          minHeight: 50,
                          borderWidth: 1.5,
                          borderColor: active ? accent : line,
                          borderRadius: 14,
                          backgroundColor: active ? lilac : paper,
                        },
                      ]}
                    >
                      <View
                        style={[
                          center,
                          {
                            width: 19,
                            height: 19,
                            borderRadius: 10,
                            borderWidth: 1.5,
                            borderColor: active ? accent : muted,
                          },
                        ]}
                      >
                        {active && (
                          <View
                            style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: accent }}
                          />
                        )}
                      </View>
                      <View style={{ flex: 1, gap: 3 }}>
                        <T f="m" color={muted} size={13}>
                          {name}
                        </T>
                        <T f="s" size={15}>
                          {value}
                        </T>
                      </View>
                    </Tap>
                  )
                })}
              </View>
            ) : (
              <View style={{ flexDirection: w >= 320 ? 'row' : 'column', gap: 8 }}>
                <Summary
                  title="This tab"
                  fields={review.mine}
                  values={review.mineValues}
                  count={review.mineCount}
                  added={review.mineAdded}
                />
                <Summary
                  title="Other tab"
                  fields={review.theirs}
                  values={review.theirsValues}
                  count={review.theirsCount}
                  added={review.theirsAdded}
                />
              </View>
            )}
          </View>
          <View style={{ ...(short ? { flex: 1 } : {}), gap: 9 }}>
            {review.canKeepMine && (
              <Action
                label={saving ? 'Saving…' : 'Save choice'}
                disabled={!picked || saving}
                on={() => {
                  if (picked) void finish(picked)
                }}
              />
            )}
            {review.canCombine && !discard && (
              <Action
                label={saving ? 'Saving…' : 'Save both changes'}
                disabled={saving}
                icon={Merge}
                on={() => void finish('combine')}
              />
            )}
            <Action
              label={discard ? 'Go back' : 'Keep editing'}
              secondary={!discard && (review.canCombine || review.canKeepMine)}
              disabled={saving}
              on={back}
            />
            {!review.canKeepMine &&
              (discard ? (
                <Action
                  label={saving ? 'Restoring…' : 'Discard this tab’s changes'}
                  secondary
                  danger
                  disabled={saving}
                  on={() => void finish('discard')}
                />
              ) : (
                <Tap
                  label="Use the other tab’s version"
                  disabled={saving}
                  on={() => confirmDiscard(true)}
                  style={[row, { minHeight: 44, gap: 6, justifyContent: 'center' }]}
                >
                  <T f="m" color={accent} size={14} style={{ flexShrink: 1 }}>
                    Use the other tab’s version
                  </T>
                  <ChevronRight color={accent} size={16} />
                </Tap>
              ))}
          </View>
        </View>
      )}
    </Sheet>
  )
}
