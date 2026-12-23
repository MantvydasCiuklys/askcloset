import React, { useMemo, useState } from 'react'
import { View, Linking, TextInput, useWindowDimensions } from 'react-native'
import {
  Bookmark,
  Check,
  ChevronRight,
  Columns2,
  ExternalLink,
  History,
  Share2,
  Shirt,
  CircleMinus,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Undo2,
} from 'lucide-react-native'
import {
  Action,
  Field,
  Photo,
  Round,
  Sheet,
  SheetFooter,
  useUnsavedSheet,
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
import { verdictColors } from './Comparison'
import { garment } from './purchase'
import { purchaseMatch } from './purchaseMatch'
import { isPersonal, localDate, type Data, type Piece } from './stylist'
import {
  euro,
  euroCents,
  productLink,
  purchasesWorn,
  returnable,
  reviewWish,
  savings,
  spending,
  upsertEntry,
  waited,
  sortWishes,
  wishOrders,
  wishVerdicts,
  type WishOrder,
  wishlistText,
  type ShoppingEntry,
} from './journal'
import { WishlistComparison } from './WishlistComparison'
import { shareText } from './shareText'
import { saveScan } from './scanService'
import { saveProblem } from './service'
import { wearStats } from './wear'

type Outcome = ShoppingEntry['status']

function Total({ cents, label }: { cents: number; label: string }) {
  return (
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
        {euro(cents)}
      </T>
      <T size={13} color={muted}>
        {label}
      </T>
    </View>
  )
}

function Preview({
  piece,
  caption,
  verdict,
}: {
  piece: Piece
  caption?: string
  verdict?: keyof typeof verdictColors
}) {
  return (
    <View style={[row, { gap: 14, width: '100%', flexShrink: 1, minHeight: 82 }]}>
      <View
        style={[center, { width: 74, height: 82, padding: 8, borderRadius: 14, backgroundColor: tile }]}
      >
        <Photo thumbnail item={piece} />
      </View>
      <View style={{ flex: 1, gap: 5 }}>
        <T f="s" size={16}>
          {piece.name}
        </T>
        {!!caption && (
          <T color={muted} size={14}>
            {caption}
          </T>
        )}
        {verdict && (
          <View style={[row, { gap: 6 }]}>
            <View
              style={{
                width: 7,
                height: 7,
                borderRadius: 4,
                backgroundColor: verdictColors[verdict][0],
              }}
            />
            <T f="s" size={13} color={verdictColors[verdict][0]}>
              {verdict}
            </T>
          </View>
        )}
      </View>
    </View>
  )
}

function ProtectDetails({ dirty }: { dirty: boolean }) {
  useUnsavedSheet(dirty, 'the price or product link you edited')
  return null
}

export function RecordSheet({
  piece,
  pendingModel,
  status,
  verdict,
  focus,
  outfit,
  initialUrl,
  initialPrice,
  changed,
  existing,
  owned,
  close,
  save,
}: {
  piece: Piece
  pendingModel?: string
  status: Outcome
  verdict?: string
  focus?: ShoppingEntry['focus']
  outfit?: string
  initialUrl?: string
  initialPrice?: number | null
  changed?: boolean
  existing?: ShoppingEntry
  owned?: Piece
  close: () => void
  save: (entry: ShoppingEntry) => void
}) {
  const amount = initialPrice === null ? undefined : (initialPrice ?? existing?.priceCents)
  const startPrice = amount === undefined ? '' : (amount / 100).toFixed(2)
  const startLink = initialUrl ?? existing?.url ?? ''
  const [price, setPrice] = useState(startPrice)
  const [link, setLink] = useState(startLink)
  const [busy, working] = useState(false)
  const [error, warn] = useState('')
  const wish = status === 'wish'
  const bought = status === 'bought'
  const editing = existing?.status === status
  const label = editing
    ? 'Save changes'
    : bought
      ? 'Add to wardrobe'
      : wish
        ? 'Save to wishlist'
        : 'Log skip'
  async function submit() {
    if (busy) return
    const priceCents = euroCents(price),
      url = productLink(link)
    if (price.trim() && priceCents === undefined)
      return warn('Enter a price like 79 or 79.95, or leave it blank.')
    if (link.trim() && !url) return warn('Enter a full product link beginning with https:// or http://.')
    // The purchase already owns its photo and history. Editing the receipt
    // must never upload it again, change the purchase date or replace feedback.
    if (bought && existing?.status === 'bought') return save({ ...existing, priceCents, url })
    working(true)
    warn('')
    try {
      const saved = await saveScan(piece, pendingModel)
      save({
        piece: saved,
        status,
        priceCents,
        url,
        verdict,
        focus: focus ?? existing?.focus,
        look: existing?.look,
        helpful: existing?.verdict === verdict ? existing?.helpful : undefined,
        date: editing ? existing.date : Date.now(),
        returned: editing ? existing.returned : undefined,
      })
    } catch (error) {
      warn(saveProblem(error, 'Couldn’t save this item. Check the connection and try again.'))
      working(false)
    }
  }
  return (
    <Sheet
      title={
        bought
          ? editing
            ? 'Purchase details'
            : 'You bought it'
          : editing && changed
            ? wish
              ? 'Update wishlist'
              : 'Update skipped item'
            : editing
              ? 'Edit details'
              : wish
                ? 'Save to wishlist'
                : 'Skipped this item?'
      }
      close={() => {
        if (!busy) close()
      }}
    >
      <ProtectDetails dirty={!busy && (price.trim() !== startPrice || link.trim() !== startLink)} />
      <Preview
        piece={piece}
        caption={editing || verdict === 'Need more information' ? undefined : verdict}
      />
      <T color={muted} size={14} style={{ lineHeight: 21 }}>
        {!!owned && !editing && 'Your wardrobe has a similar ' + garment(owned) + '. '}
        {bought
          ? 'Enter what you paid to track cost per wear. The price and store link are optional.'
          : changed && editing
            ? 'Save to replace the details for ' +
              existing.piece.name +
              (existing.priceCents !== undefined ? ' (' + euro(existing.priceCents) + ')' : '') +
              (outfit ? ' and keep this ' + outfit + ' outfit.' : '.')
            : outfit
              ? 'Save this find and its ' +
                outfit +
                ' outfit to your wishlist. Price and store link are optional.'
              : wish
                ? editing
                  ? 'Update the price or store link.'
                  : 'Save the find for later. Add a price or a link if you like.'
                : 'Save this find to your history. Add a price to include it in the skipped total.'}
        {!!pendingModel && ' This saves the front photo and 3D model.'}
      </T>
      <View>
        <Field
          label={bought ? 'Price paid (€)' : 'Price (€)'}
          value={price}
          numeric
          on={(next) => {
            setPrice(next)
            warn('')
          }}
          text="79.00"
        />
      </View>
      <View style={{ gap: 7 }}>
        <T size={14} f="s">
          Product link
        </T>
        <TextInput
          accessibilityLabel="Product link"
          value={link}
          onChangeText={(next) => {
            setLink(next)
            warn('')
          }}
          keyboardType="url"
          autoCorrect={false}
          autoCapitalize="none"
          placeholder="https://…"
          placeholderTextColor={muted}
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
      <SheetFooter>
        <View style={{ gap: 9 }}>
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
        </View>
      </SheetFooter>
    </Sheet>
  )
}

function ShareWishlist({ entries }: { entries: ShoppingEntry[] }) {
  const [result, tell] = useState('')
  async function share() {
    const outcome = await shareText(wishlistText(entries))
    tell(outcome === 'copied' ? 'Copied' : outcome === 'failed' ? 'Couldn’t share' : '')
    setTimeout(() => tell(''), 4000)
  }
  return (
    <Tap label="Share wishlist" on={share} style={[row, { gap: 6, minHeight: 40 }]}>
      <Share2 size={16} color={accent} />
      <View accessibilityLiveRegion="polite">
        <T f="s" size={14} color={accent}>
          {result || 'Share'}
        </T>
      </View>
    </Tap>
  )
}

type JournalProps = {
  data: Data
  entries: ShoppingEntry[]
  onChange: (entries: ShoppingEntry[]) => void
  onCheck: (entry: ShoppingEntry) => void
  onScan: () => void
  onItem: (item: Piece) => void
  onBuy: (item: Piece, purchase: ShoppingEntry) => void
  onReturn: (id: string) => void
}

// Whether a purchase earned its place, once the shopper logs what they wear.
function usage(entry: ShoppingEntry, data: Data, wears: ReturnType<typeof wearStats>) {
  const { status, piece } = entry
  if (status !== 'bought' || !wears.size || !data.items.some((p) => p.id === piece.id)) return ''
  const days = wears.get(piece.id)?.days ?? 0
  return !days ? 'Not worn yet' : days === 1 ? 'Worn once' : `Worn ${days} times`
}

function caption(entry: ShoppingEntry, worn = '') {
  const { status, priceCents, date } = entry
  return [
    !isPersonal(entry.piece) && 'Example',
    status === 'wish' ? '' : entry.returned ? 'Returned' : status === 'skipped' ? 'Skipped' : 'Bought',
    priceCents === undefined ? '' : euro(priceCents),
    new Date(date).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: new Date(date).getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
    }),
    worn,
  ]
    .filter((part) => !!part)
    .map((part) => String(part).replaceAll(' ', '\u00a0'))
    .join(' · ')
}

export function Journal({
  data,
  entries,
  onChange,
  onCheck,
  onScan,
  onItem,
  onBuy,
  onReturn,
}: JournalProps) {
  const { width } = useWindowDimensions()
  const [tab, setTab] = useState(
    !entries.length || entries[0].status === 'wish' ? 'Wishlist' : 'History',
  )
  const [kind, setKind] = useState('All')
  const [order, setOrder] = useState<WishOrder>('Newest')
  const [id, select] = useState<string>()
  const [comparing, compare] = useState(false)
  const [mode, panel] = useState<'view' | 'remove' | Outcome>('view')
  const [failed, setFailed] = useState(false)
  const wish = tab === 'Wishlist'
  const listed = entries.filter((e) => (e.status === 'wish') === wish)
  // A short history reads at a glance. A long one can be narrowed to one kind.
  const kinds = wish || listed.length < 8 ? 1 : new Set(listed.map((e) => e.status)).size
  const verdicts = useMemo(
    () =>
      wishVerdicts(
        data,
        entries.filter((e) => e.status === 'wish'),
      ),
    [data, entries],
  )
  // Offer an order only where it would tell the finds apart.
  const orders = wishOrders.filter((o) =>
    !wish || listed.length < 4
      ? false
      : o === 'Best match'
        ? new Set(listed.map((e) => verdicts.get(e.piece.id)?.verdict)).size > 1
        : o !== 'Price' || new Set(listed.map((e) => e.priceCents)).size > 1,
  )
  const shown = wish
    ? sortWishes(listed, orders.includes(order) ? order : 'Newest', verdicts)
    : kinds < 2 || kind === 'All'
      ? listed
      : listed.filter((e) => e.status === kind.toLowerCase())
  const total = savings(entries)
  const spent = spending(entries, new Date())
  // One price is already on its card. Several are worth adding up.
  const priced = shown.filter((e) => e.priceCents)
  const wanted =
    wish && priced.length > 1 ? priced.reduce((sum, e) => sum + e.priceCents!, 0) : undefined
  const kept = wish ? undefined : purchasesWorn(data)
  const wears = useMemo(() => wearStats(data.worn, localDate()), [data.worn])
  const describe = (e: ShoppingEntry) => caption(e, usage(e, data, wears))
  // Too few clothes to compare says nothing about the find itself.
  function advice(e: ShoppingEntry) {
    const verdict = verdicts.get(e.piece.id)?.verdict
    return verdict === 'Need more information' ? undefined : verdict
  }
  const entry = entries.find((e) => e.piece.id === id)
  const review = useMemo(
    () => (entry?.status === 'wish' ? reviewWish(data, entry) : undefined),
    [entry, data],
  )
  const verdict = review ? review.verdict : entry?.verdict
  const tone = verdictColors[verdict as keyof typeof verdictColors] ?? [accent, lilac]
  const changed = review && entry?.verdict && review.verdict !== entry.verdict
  const url = entry?.url && productLink(entry.url)
  const owned = data.items.find((p) => p.id === id)
  const close = () => select(undefined)

  function update(next: ShoppingEntry) {
    if (next.status === 'bought' && entry?.status !== 'bought') {
      close()
      return onBuy(next.piece, next)
    }
    onChange(upsertEntry(entries, next))
    if (next.status === 'bought') {
      setFailed(false)
      panel('view')
      return
    }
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
        {(wish ? shown.length > 0 : total.count > 0 || spent > 0) && (
          <View style={[row, { gap: 8, flexWrap: 'wrap', flexShrink: 1 }]}>
            {!!wanted && (
              <Total
                cents={wanted}
                label={
                  priced.length < shown.length ? `for ${priced.length} with a price` : 'on your wishlist'
                }
              />
            )}
            {wish && <ShareWishlist entries={shown} />}
            {!wish && spent > 0 && (
              <Total
                cents={spent}
                label={(data.budgetCents ? 'of ' + euro(data.budgetCents) : 'spent') + ' this month'}
              />
            )}
            {!wish && total.count > 0 && (
              <Total
                cents={total.cents}
                label={`in ${total.count} skipped ${total.count === 1 ? 'item' : 'items'}`}
              />
            )}
          </View>
        )}
      </View>
      {orders.length > 1 && <Tags list={orders} active={order} on={setOrder} />}
      {kept && (
        <T size={14} color={muted} style={{ lineHeight: 20 }}>
          {kept.worn === kept.bought
            ? `You’ve worn all ${kept.bought} pieces you bought.`
            : `You’ve worn ${kept.worn} of the ${kept.bought} pieces you bought.`}
        </T>
      )}
      {kinds > 1 && <Tags list={['All', 'Bought', 'Skipped']} active={kind} on={setKind} />}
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
              hint={[describe(e), wish && advice(e)].filter(Boolean).join('. ')}
              on={() => {
                select(e.piece.id)
                panel('view')
                setFailed(false)
              }}
              style={[
                spread,
                {
                  gap: 8,
                  width: width < 830 ? '100%' : width < 1100 ? '48.8%' : '49.3%',
                  padding: 14,
                  borderWidth: 1,
                  borderColor: line,
                  borderRadius: 18,
                },
              ]}
              hover={{ borderColor: '#b9aacb', backgroundColor: '#fcfaff' }}
            >
              <Preview piece={e.piece} caption={describe(e)} verdict={wish ? advice(e) : undefined} />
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
      {entry && (mode === 'wish' || mode === 'skipped' || mode === 'bought') && (
        <RecordSheet
          piece={entry.piece}
          existing={entry}
          status={mode}
          verdict={mode === 'skipped' && review ? review.verdict : entry.verdict}
          owned={
            mode === 'bought' ? purchaseMatch(entry.piece, data.items.filter(isPersonal)) : undefined
          }
          close={mode === 'bought' ? () => panel('view') : close}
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
                ? entry.returned
                  ? 'This item will leave your shopping history.'
                  : 'The price will leave your skipped total.'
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
          <Preview piece={entry.piece} caption={describe(entry)} />
          {wish && !!waited(entry.date, Date.now()) && (
            <T size={14} color={muted}>
              On your wishlist for {waited(entry.date, Date.now())}. Would you still wear it?
            </T>
          )}
          {(review || entry.verdict) && (
            <View style={{ backgroundColor: tone[1], padding: 14, borderRadius: 16, gap: 6 }}>
              <T f="s" color={tone[0]}>
                {verdict ?? 'Add your clothes first'}
              </T>
              {review && (
                <T size={14} style={{ lineHeight: 20 }}>
                  {review.reason}
                </T>
              )}
              {!!entry.verdict && (
                <View style={[spread, { gap: 8 }]}>
                  <View style={{ flex: 1, gap: 3 }}>
                    {changed && (
                      <T color={muted} size={13}>
                        When saved · {entry.verdict}
                      </T>
                    )}
                    <T size={14}>{changed ? 'Was that helpful?' : 'Was this advice helpful?'}</T>
                  </View>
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
              )}
            </View>
          )}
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
          {entry.status === 'bought' && owned && (
            <Action
              label="View in wardrobe"
              icon={Shirt}
              on={() => {
                close()
                onItem(owned)
              }}
            />
          )}
          {returnable(entry, Date.now()) && (
            <Action
              label="I returned it"
              icon={Undo2}
              secondary
              on={() => {
                close()
                onReturn(entry.piece.id)
              }}
            />
          )}
          {failed && <T color="#904530">Couldn’t open the store link. Check the saved address.</T>}
          {entry.status !== 'bought' && (
            <>
              <Action
                label="Check again"
                icon={Sparkles}
                on={() => {
                  close()
                  onCheck(entry)
                }}
              />
              <View style={[row, { gap: 10, flexWrap: 'wrap' }]}>
                {isPersonal(entry.piece) && !owned && (
                  <Action
                    label="I bought it"
                    icon={Shirt}
                    secondary
                    on={() => panel('bought')}
                    style={{ flexGrow: 1, paddingHorizontal: 10 }}
                  />
                )}
                <Action
                  label={wish ? 'Skip it' : 'Move to wishlist'}
                  icon={wish ? CircleMinus : Bookmark}
                  secondary
                  on={() =>
                    wish ? panel('skipped') : update({ ...entry, status: 'wish', date: Date.now() })
                  }
                  style={{ flexGrow: 1, paddingHorizontal: 10 }}
                />
              </View>
            </>
          )}
          <View style={row}>
            <Tap
              label={entry.status === 'bought' ? 'Edit purchase' : 'Edit details'}
              on={() => panel(entry.status)}
              style={[center, { flex: 1, minHeight: 44 }]}
            >
              <T f="s" size={14} color={accent}>
                {entry.status === 'bought' ? 'Edit purchase' : 'Edit details'}
              </T>
            </Tap>
            <Tap label="Remove" on={() => panel('remove')} style={[center, { flex: 1, minHeight: 44 }]}>
              <T f="s" size={14} color="#a13737">
                Remove
              </T>
            </Tap>
          </View>
        </Sheet>
      )}
    </View>
  )
}
