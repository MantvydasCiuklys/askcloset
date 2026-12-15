import React, { useState } from 'react'
import { View, Linking, TextInput, useWindowDimensions } from 'react-native'
import {
  Bookmark,
  Check,
  ChevronRight,
  Columns2,
  ExternalLink,
  History,
  ShoppingBag,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from 'lucide-react-native'
import {
  Action,
  Field,
  Photo,
  Round,
  Sheet,
  T,
  Tags,
  Tap,
  accent,
  center,
  font,
  ink,
  lilac,
  line,
  muted,
  row,
  spread,
  tile,
} from './ui'
import { Empty } from './Collection'
import type { Data, Piece } from './stylist'
import { euro, euroCents, productLink, savings, upsertEntry, type ShoppingEntry } from './journal'
import { WishlistComparison } from './WishlistComparison'
import { upload } from './service'

type Outcome = 'wish' | 'skipped'

function Preview({ piece, caption }: { piece: Piece; caption?: string }) {
  return (
    <View style={[row, { gap: 14, width: '100%', flexShrink: 1, minHeight: 82 }]}>
      <View
        style={[center, { width: 74, height: 82, padding: 8, borderRadius: 14, backgroundColor: tile }]}
      >
        <Photo item={piece} />
      </View>
      <View style={{ flex: 1, gap: 5 }}>
        <T f="s" size={16} lines={2}>
          {piece.name}
        </T>
        {!!caption && (
          <T color={muted} size={14}>
            {caption}
          </T>
        )}
      </View>
    </View>
  )
}

export function RecordSheet({
  piece,
  status,
  verdict,
  focus,
  outfit,
  initialUrl,
  initialPrice,
  existing,
  close,
  save,
}: {
  piece: Piece
  status: Outcome
  verdict?: string
  focus?: ShoppingEntry['focus']
  outfit?: string
  initialUrl?: string
  initialPrice?: number
  existing?: ShoppingEntry
  close: () => void
  save: (entry: ShoppingEntry) => void
}) {
  const amount = existing ? existing.priceCents : initialPrice
  const [price, setPrice] = useState(amount === undefined ? '' : (amount / 100).toFixed(2))
  const [link, setLink] = useState(initialUrl ?? existing?.url ?? '')
  const [busy, working] = useState(false)
  const [error, warn] = useState('')
  const wish = status === 'wish'
  const editing = existing?.status === status
  const label = editing ? 'Save changes' : wish ? 'Save to wishlist' : 'Log skip'
  async function submit() {
    const priceCents = euroCents(price),
      url = productLink(link)
    if (price.trim() && priceCents === undefined)
      return warn('Enter a price like 79 or 79.95, or leave it blank.')
    if (link.trim() && !url) return warn('Enter a full product link beginning with https:// or http://.')
    working(true)
    warn('')
    try {
      const photo = piece.photo?.startsWith('data:') ? await upload(piece.photo) : piece.photo
      save({
        piece: { ...piece, photo },
        status,
        priceCents,
        url,
        verdict,
        focus: focus ?? existing?.focus,
        look: existing?.look,
        helpful: existing?.verdict === verdict ? existing?.helpful : undefined,
        date: editing ? existing.date : Date.now(),
      })
    } catch {
      warn('Couldn’t save your photo. Check the connection and try again.')
      working(false)
    }
  }
  return (
    <Sheet
      title={editing ? 'Edit details' : wish ? 'Save to wishlist' : 'Skipped this item?'}
      close={() => {
        if (!busy) close()
      }}
    >
      <Preview piece={piece} caption={verdict} />
      <T color={muted} size={14} style={{ lineHeight: 21 }}>
        {outfit
          ? 'Save this find and its ' +
            outfit +
            ' outfit to your wishlist. Price and store link are optional.'
          : wish
            ? 'Save this item and photo for later. You can add a price and store link if you like.'
            : 'Save this item and photo to your history. Add a price to count it toward your savings. Both fields are optional.'}
      </T>
      <View>
        <Field label="Price (€)" value={price} numeric on={setPrice} text="79.00" />
      </View>
      <View style={{ gap: 7 }}>
        <T size={14} f="s">
          Product link
        </T>
        <TextInput
          accessibilityLabel="Product link"
          value={link}
          onChangeText={setLink}
          keyboardType="url"
          autoCorrect={false}
          autoCapitalize="none"
          placeholder="https://…"
          placeholderTextColor="#97949b"
          style={{
            fontFamily: font.r,
            fontSize: 16,
            color: ink,
            borderRadius: 12,
            borderColor: '#dedde0',
            borderWidth: 1,
            height: 47,
            paddingHorizontal: 14,
          }}
        />
      </View>
      {!!error && (
        <T color="#904530" size={14}>
          {error}
        </T>
      )}
      <Action
        on={submit}
        disabled={busy}
        icon={wish ? Bookmark : Check}
        label={busy ? 'Saving…' : label}
      />
    </Sheet>
  )
}

type JournalProps = {
  data: Data
  entries: ShoppingEntry[]
  onChange: (entries: ShoppingEntry[]) => void
  onCheck: (entry: ShoppingEntry) => void
  onScan: () => void
}

function caption(entry: ShoppingEntry) {
  const { status, priceCents, date } = entry
  return [
    status === 'wish' ? '' : status === 'skipped' ? 'Skipped' : 'Bought',
    priceCents === undefined ? '' : euro(priceCents),
    new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
  ]
    .filter(Boolean)
    .join(' · ')
}

export function Journal({ data, entries, onChange, onCheck, onScan }: JournalProps) {
  const { width } = useWindowDimensions()
  const [tab, setTab] = useState(
    !entries.length || entries[0].status === 'wish' ? 'Wishlist' : 'History',
  )
  const [id, select] = useState<string>()
  const [comparing, compare] = useState(false)
  const [mode, panel] = useState<'view' | 'remove' | Outcome>('view')
  const [failed, setFailed] = useState(false)
  const wish = tab === 'Wishlist'
  const shown = entries.filter((e) => (e.status === 'wish') === wish)
  const total = savings(entries)
  const entry = entries.find((e) => e.piece.id === id)
  const url = entry?.url && productLink(entry.url)
  const close = () => select(undefined)

  function update(next: ShoppingEntry) {
    onChange(upsertEntry(entries, next))
    setTab(next.status === 'wish' ? 'Wishlist' : 'History')
    close()
  }
  return (
    <View style={{ gap: 18 }}>
      <View style={[spread, { gap: 14, flexWrap: 'wrap' }]}>
        <View style={[row, { gap: 12, flexWrap: 'wrap' }]}>
          <Tags list={['Wishlist', 'History']} active={tab} on={setTab} />
          {wish && shown.length >= 2 && (
            <Tap label="Compare finds" on={() => compare(true)} style={[row, { gap: 6, minHeight: 40 }]}>
              <Columns2 size={17} color={accent} />
              <T f="s" size={14} color={accent}>
                Compare{width >= 380 ? ' finds' : ''}
              </T>
            </Tap>
          )}
        </View>
        {total.count > 0 && (
          <View
            style={[
              row,
              {
                gap: 7,
                flexWrap: 'wrap',
                maxWidth: '100%',
                borderRadius: 14,
                paddingHorizontal: 14,
                paddingVertical: 10,
                backgroundColor: lilac,
              },
            ]}
          >
            <T f="s" color={accent}>
              {euro(total.cents)} saved
            </T>
            <T size={13} color={muted}>
              from {total.count} skipped {total.count === 1 ? 'item' : 'items'}
            </T>
          </View>
        )}
      </View>
      {!shown.length ? (
        <Empty
          title={wish ? 'Your wishlist is empty' : 'No decisions yet'}
          body={
            wish
              ? 'Save a find after a wardrobe check to revisit it here.'
              : 'Log an item you skipped or add a find to your wardrobe to see it here.'
          }
          label="Check an item"
          icon={wish ? Bookmark : History}
          on={onScan}
        />
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
          {shown.map((e) => (
            <Tap
              key={e.piece.id}
              label={'View ' + e.piece.name}
              on={() => {
                select(e.piece.id)
                panel('view')
                setFailed(false)
              }}
              style={[
                spread,
                {
                  gap: 8,
                  width: width < 830 ? '100%' : '48.8%',
                  padding: 14,
                  borderWidth: 1,
                  borderColor: line,
                  borderRadius: 18,
                },
              ]}
              hover={{ borderColor: '#b9aacb', backgroundColor: '#fcfaff' }}
            >
              <Preview piece={e.piece} caption={caption(e)} />
              <ChevronRight color={muted} size={18} />
            </Tap>
          ))}
        </View>
      )}
      {comparing && (
        <WishlistComparison
          data={data}
          entries={shown}
          close={() => compare(false)}
          onCheck={(e) => {
            compare(false)
            onCheck(e)
          }}
        />
      )}
      {entry && (mode === 'wish' || mode === 'skipped') && (
        <RecordSheet
          piece={entry.piece}
          existing={entry}
          status={mode}
          verdict={entry.verdict}
          close={close}
          save={update}
        />
      )}
      {entry && mode === 'remove' && (
        <Sheet title="Remove this entry?" close={close}>
          <Preview piece={entry.piece} caption={caption(entry)} />
          <T color={muted}>
            {entry.status === 'bought'
              ? 'Your wardrobe will stay unchanged.'
              : entry.status === 'skipped'
                ? 'This entry will no longer count toward your savings.'
                : 'This item will leave your wishlist.'}
          </T>
          <Action
            icon={Trash2}
            label="Remove entry"
            on={() => {
              onChange(entries.filter((e) => e.piece.id !== id))
              close()
            }}
          />
          <Action label="Cancel" secondary on={() => panel('view')} />
        </Sheet>
      )}
      {entry && mode === 'view' && (
        <Sheet title={wish ? 'Wishlist item' : 'Shopping history'} close={close}>
          <Preview piece={entry.piece} caption={caption(entry)} />
          {!!entry.verdict && (
            <View style={{ backgroundColor: lilac, padding: 14, borderRadius: 16, gap: 6 }}>
              <T f="s" color={accent}>
                {entry.verdict}
              </T>
              <View style={[spread, { gap: 8 }]}>
                <T style={{ flex: 1 }} size={14}>
                  Was this advice helpful?
                </T>
                {([true, false] as const).map((value) => (
                  <Round
                    key={String(value)}
                    icon={value ? ThumbsUp : ThumbsDown}
                    label={value ? 'Helpful advice' : 'Unhelpful advice'}
                    active={entry.helpful === value}
                    fill
                    on={() =>
                      onChange(
                        upsertEntry(entries, {
                          ...entry,
                          helpful: entry.helpful === value ? undefined : value,
                        }),
                      )
                    }
                  />
                ))}
              </View>
            </View>
          )}
          {entry.status !== 'bought' && (
            <>
              {!!url && (
                <Tap
                  label="Open product link"
                  on={() => Linking.openURL(url).catch(() => setFailed(true))}
                  style={[row, { gap: 8, paddingVertical: 6 }]}
                >
                  <ExternalLink size={17} color={accent} />
                  <T color={accent} f="m" lines={1} style={{ flexShrink: 1 }}>
                    {new URL(url).hostname}
                  </T>
                </Tap>
              )}
              {failed && <T color="#904530">Couldn’t open the store link. Check the saved address.</T>}
              <Action
                label="Check again"
                icon={Sparkles}
                on={() => {
                  close()
                  onCheck(entry)
                }}
              />
              {wish ? (
                <Action label="Log skip" icon={ShoppingBag} secondary on={() => panel('skipped')} />
              ) : (
                <Action
                  label="Move to wishlist"
                  icon={Bookmark}
                  secondary
                  on={() => update({ ...entry, status: 'wish', date: Date.now() })}
                />
              )}
            </>
          )}
          <View style={[row, { gap: 10 }]}>
            {entry.status !== 'bought' && (
              <Action
                label="Edit details"
                secondary
                on={() => panel(wish ? 'wish' : 'skipped')}
                style={{ flex: 1 }}
              />
            )}
            <Action
              label="Remove"
              secondary
              icon={Trash2}
              danger
              on={() => panel('remove')}
              style={{ flex: 1, paddingHorizontal: 4 }}
            />
          </View>
        </Sheet>
      )}
    </View>
  )
}
