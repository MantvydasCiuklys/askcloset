import React from 'react'
import { View, useWindowDimensions, Text, PanResponder, Platform } from 'react-native'
import {
  Camera,
  ShoppingBag,
  Check,
  ChevronLeft,
  ChevronRight,
  Shirt,
  ArrowUpRight,
  CircleDot,
  Columns2,
  LayoutGrid,
  WashingMachine,
} from 'lucide-react-native'
import { T, Tap, Round, Photo, accent, lilac, line, ink, row, spread, center, muted, font } from './ui'
import type { Idea, Focus, Decision } from './purchase'
import type { Piece } from './stylist'
import { basicColors } from './basicColors'
import { photoShade } from './appearance'
import { sameIllustration } from './basicColors'
import { ReferenceLook } from './ReferenceLook'
import { Collage } from './Outfit'

type ComparisonProps = {
  candidate: Piece
  decision: Decision
  focus: Focus
  choose: (value: Focus) => void
  ideas: Idea[]
  page: number
  setPage: (value: number) => void
  alternative?: Piece
  sample: boolean
  source?: React.ReactNode
  actions?: React.ReactNode
  stats?: React.ReactNode
  inspectSimilar: (piece: Piece) => void
  pair?: Piece
  inspectPair: (pair: Piece) => void
  complete: boolean
  show: (idea: Idea, replace?: Piece, usingOwned?: boolean) => void
  inspect: () => void
  add: () => void
  pick?: { label: string; on: () => void }
  similar?: Piece
  closest?: Piece
  breakdown: () => void
}

export const verdictColors = {
  'Great addition': ['#16614b', '#e5f6ef'],
  'Think twice': ['#805316', '#fcf2dc'],
  'Probably skip': ['#9b364b', '#fcecef'],
  'Need more information': ['#5b5369', '#efedf3'],
}
const swatches = new Map(Object.entries(basicColors).map(([name, value]) => [name.toLowerCase(), value]))
swatches.set('grey', basicColors.Gray)
swatches.set('navy blue', basicColors.Navy)

function photoSwatch(piece: Piece) {
  const shade = photoShade(piece)
  return shade && 'rgb(' + shade.join(',') + ')'
}

function Swatch({ color, active }: { color: string; active?: boolean }) {
  return (
    <View
      style={{
        width: 14,
        height: 14,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: active ? '#ffffff70' : '#281f312b',
        backgroundColor: color,
      }}
    />
  )
}

function Badge({ verdict, on }: { verdict: Decision['verdict']; on: () => void }) {
  const [color, backgroundColor] = verdictColors[verdict]
  return (
    <Tap
      on={on}
      label={verdict}
      hint="Explain the recommendation"
      style={[
        row,
        {
          gap: 4,
          paddingHorizontal: 10,
          paddingVertical: 8,
          backgroundColor,
          borderRadius: 24,
          alignSelf: 'center',
        },
      ]}
    >
      <View style={{ width: 7, height: 7, borderRadius: 5, backgroundColor: color }} />
      <T size={13} f="s" color={color}>
        {verdict}
      </T>
      <ChevronRight color={color} size={14} />
    </Tap>
  )
}
function Headline({ value, size }: { value: string; size: number }) {
  const [main, last] = value.split(
    /((?:all )?\d+(?: of \d+)? (?:looks|outfits)\.|both looks\.|(?:very )?close visual match\.|buttons up, too\.|would be new\.|in (?:light |other )?\w+\.|(?:one|a pair) like this\.)$/,
  )
  return (
    <Text
      accessibilityRole="header"
      {...(Platform.OS === 'web' ? { dataSet: { headline: 'recommendation' } } : {})}
      style={{
        fontFamily: font.h,
        color: ink,
        fontSize: size,
        letterSpacing: -0.048 * size,
        lineHeight: Math.round(size * 1.22),
        flexShrink: 1,
      }}
    >
      {main}
      {!!last && <Text style={{ fontFamily: font.i, color: accent }}>{last}</Text>}
    </Text>
  )
}
type CardProps = {
  narrow?: boolean
  leading?: boolean
  label: string
  items: Piece[]
  title: string
  shade?: string
  kind: 'store' | 'own' | 'look' | 'sample' | 'pair' | 'partial' | 'example'
  on: () => void
}
function landscapePhone(width: number, height: number) {
  return width >= 545 && height < 520
}

function Card({ label, items, title, kind, on, shade, narrow, leading }: CardProps) {
  const { width: w, height: h } = useWindowDimensions()
  const landscape = landscapePhone(w, h)
  const portrait = w >= 1000 && !landscape && narrow
  const small = w < 640 || landscape || portrait
  const labels = {
    store: items[0].photo
      ? ([Camera, 'Your photo'] as const)
      : items[0].template
        ? ([Shirt, 'Reference'] as const)
        : ([ShoppingBag, 'Sample find'] as const),
    sample: [Check, 'Sample wardrobe'],
    pair: [Shirt, 'Pairs with'],
    partial: [Shirt, 'Pairing'],
    example: [Shirt, 'Sample outfit'],
    look: [Shirt, 'Outfit idea'],
    own: items[0].laundry
      ? ([WashingMachine, 'In laundry'] as const)
      : ([Check, 'In your wardrobe'] as const),
  } as const
  const [Icon, status] = labels[kind]
  const fill = leading || kind === 'store' ? '#f0ebfb' : '#f7f0e9'
  const inset = small ? 10 : w < 940 ? 14 : 19
  return (
    <Tap
      label={label}
      on={on}
      hover={{ opacity: 0.9 }}
      style={{
        flex: 1,
        borderRadius: small ? 16 : 22,
        overflow: 'hidden',
        backgroundColor: fill,
        paddingTop: inset,
        paddingBottom: small ? 4 : 10,
      }}
    >
      <View
        style={[
          spread,
          {
            flexDirection: small ? 'column-reverse' : 'row',
            gap: small ? 7 : 10,
            paddingHorizontal: inset,
          },
        ]}
      >
        <T
          size={small ? (w < 365 ? 13 : 14) : w < 860 ? 15 : 17}
          f="s"
          style={{
            flexShrink: 1,
            textAlign: small ? 'center' : 'left',
          }}
          lines={2}
        >
          {title}
        </T>
        <View
          style={[
            row,
            {
              borderRadius: 24,
              backgroundColor: '#fffffff5',
              gap: small ? 4 : 6,
              paddingHorizontal: small ? 9 : 12,
              paddingVertical: small ? 6 : 8,
            },
          ]}
        >
          {shade ? (
            <Swatch color={shade} />
          ) : (
            <Icon size={small ? 14 : 16} color={accent} strokeWidth={2} />
          )}
          <T size={small ? 11.5 : 13} f="m">
            {status}
          </T>
        </View>
      </View>
      <View
        style={[
          center,
          {
            height: landscape
              ? Math.max(98, Math.min(185, h - 281))
              : portrait
                ? Math.min(350, w * 0.26, Math.max(252, h * 0.385))
                : small
                  ? Math.min(265, (w - 42) * 0.495, Math.max(116, h * 0.5 - 238))
                  : Math.min(348, w * 0.29, Math.max(260, h * 0.365)),
            marginTop: 'auto',
            paddingTop: small ? 1 : 4,
          },
        ]}
      >
        {items.length > 1 ? (
          <Collage
            items={items}
            portrait={small}
            style={{ width: '100%', height: '100%', backgroundColor: fill }}
          />
        ) : (
          <View style={{ width: '85%', height: '90%', transform: [{ rotate: '-6deg' }] }}>
            <Photo item={items[0]} shadow />
          </View>
        )}
        {!small && (
          <View
            style={[
              center,
              {
                position: 'absolute',
                right: 14,
                bottom: 4,
                width: 30,
                height: 30,
                borderRadius: 20,
                backgroundColor: '#ffffffdb',
              },
            ]}
          >
            <ArrowUpRight size={16} color={ink} />
          </View>
        )}
      </View>
    </Tap>
  )
}
export function Comparison({
  candidate,
  decision,
  focus,
  choose,
  ideas,
  page,
  setPage,
  alternative,
  sample,
  source,
  actions,
  stats,
  inspectSimilar,
  pair,
  inspectPair,
  complete,
  show,
  inspect,
  add,
  pick,
  similar,
  closest,
  breakdown,
}: ComparisonProps) {
  const { width: w, height: h } = useWindowDimensions()
  const landscape = landscapePhone(w, h)
  const small = w < 640 || landscape
  // Beside the advice, the outfit switcher only has half the window.
  const tight = w < 1250
  const wide = !!actions && w >= 1000 && !landscape
  const divided = wide || landscape
  const quickDecision = !!actions && landscape
  const paired = pair && !alternative && !similar && !complete && ideas.length <= 1 ? pair : undefined
  const look = paired || similar ? undefined : ideas[page]
  const preview = complete ? ideas[page] : undefined
  // The find is already pictured above its answer and again in the outfit. Next to
  // them, the piece it resembles says more than a third picture of the find.
  const beside = actions && !alternative && complete ? closest : undefined
  const showChoices = !!decision.options.length && !!decision.alternative && !!look
  const nav = (delta: number) => setPage((page + delta + ideas.length) % ideas.length)
  const swipe = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) =>
      !!look && ideas.length > 1 && Math.abs(g.dx) > 25 && Math.abs(g.dy) < 20,
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) > 35) nav(g.dx < 0 ? 1 : -1)
    },
  })
  const headSize = wide
    ? w >= 1200
      ? 37
      : 33
    : landscape
      ? w < 780
        ? 22
        : 25
      : small
        ? w < 365
          ? 23
          : w < 420
            ? 27
            : 30
        : w < 940
          ? 34
          : 42
  const title = decision.headline
  const explain = sample || small ? 'Why?' : 'How it compares'
  const alt = look && alternative
  // Show photo tones in pairs, never a measured color against a generic tag.
  const compared = alt ?? similar
  const storeShade = photoSwatch(candidate)
  const closetShade = storeShade && compared ? photoSwatch(compared) : undefined
  const swatch = storeShade ?? swatches.get(candidate.color.trim().toLowerCase())
  const sharedDrawing = !!alt && sameIllustration(candidate, alt)
  const question = (
    <View
      style={
        landscape
          ? { width: Math.min(424, Math.max(253, w * (actions ? 0.48 : 0.4))) }
          : wide
            ? { width: '38%' }
            : undefined
      }
    >
      <View
        style={[
          row,
          {
            flexWrap: small ? 'nowrap' : 'wrap',
            gap: actions ? 8 : small ? 8 : 16,
            marginBottom: actions ? 8 : small ? 13 : 16,
          },
        ]}
      >
        <Headline size={headSize} value={title} />
        {!sample && decision.verdict !== 'Need more information' && (
          <Badge verdict={decision.verdict} on={breakdown} />
        )}
        {(sample || decision.verdict === 'Need more information') && (
          <Tap
            label={explain}
            hint="How this compares with the wardrobe"
            on={breakdown}
            style={[
              row,
              { gap: 3, minHeight: 40, paddingHorizontal: 12, borderRadius: 20, backgroundColor: lilac },
            ]}
          >
            <T size={13} f="s" color={accent}>
              {explain}
            </T>
            <ChevronRight size={14} color={accent} />
          </Tap>
        )}
      </View>
      {quickDecision && <View style={{ marginBottom: 9 }}>{actions}</View>}
      {!!actions && (
        <View
          accessibilityLiveRegion="polite"
          style={{ marginBottom: landscape ? 10 : small ? 12 : 18 }}
        >
          <T
            color={muted}
            size={landscape ? 14 : small ? 15 : 17}
            style={{ lineHeight: landscape ? 19 : small ? 21 : 25 }}
          >
            {decision.explanation}
          </T>
        </View>
      )}
      {(source || showChoices) && (
        <View style={[spread, { marginBottom: small ? 14 : 18, gap: 12, flexWrap: 'wrap' }]}>
          {showChoices ? (
            <View
              style={[
                row,
                {
                  gap: small || wide ? 9 : 18,
                  flexWrap: 'wrap',
                  maxWidth: '100%',
                  width: small ? '100%' : undefined,
                },
              ]}
            >
              <T size={small ? 14 : 16} f="s">
                What caught your eye?
              </T>
              <View
                style={[
                  row,
                  { gap: 7, flexWrap: 'wrap', maxWidth: '100%', width: small ? '100%' : undefined },
                ]}
              >
                {decision.options.map(({ id, label }) => {
                  const active = focus === id,
                    color = active ? 'white' : ink
                  return (
                    <Tap
                      key={id}
                      on={() => choose(id)}
                      selected={active}
                      label={label}
                      style={[
                        row,
                        {
                          gap: 6,
                          paddingHorizontal: small ? (w < 370 || landscape ? 7 : 12) : 17,
                          maxWidth: '100%',
                          flexGrow: small ? 1 : 0,
                          justifyContent: 'center',
                          minHeight: small ? 37 : 40,
                          borderRadius: 30,
                          borderWidth: 1,
                          borderColor: active ? ink : line,
                          backgroundColor: active ? ink : 'white',
                        },
                      ]}
                    >
                      {id === 'color' && swatch && <Swatch color={swatch} active={active} />}
                      {id === 'feature' && <CircleDot size={15} strokeWidth={1.7} color={color} />}
                      <T
                        size={small ? (w < 370 || landscape ? 12.5 : 13.5) : 14}
                        color={color}
                        f="s"
                        lines={2}
                        style={{ flexShrink: 1 }}
                      >
                        {label}
                      </T>
                    </Tap>
                  )
                })}
              </View>
            </View>
          ) : (
            <T color={muted} size={15}>
              {look
                ? 'Choose an outfit to inspect the pieces.'
                : 'Check your wardrobe for something similar.'}
            </T>
          )}
          {source}
        </View>
      )}
      {!quickDecision && actions}
    </View>
  )
  const outfits =
    sharedDrawing && alt && look ? (
      <ReferenceLook
        idea={look}
        piece={candidate}
        owned={alt}
        show={(mine) => show(look, alt, mine)}
        inspect={() => inspectSimilar(alt)}
        handlers={swipe.panHandlers}
      />
    ) : (
      <View
        style={[row, { gap: small ? 8 : wide ? 14 : 18, alignItems: 'stretch' }]}
        {...swipe.panHandlers}
      >
        {beside && look ? (
          <Card
            narrow={wide}
            leading
            kind={sample ? 'sample' : 'own'}
            title={beside.name}
            items={[beside]}
            label={'View similar item, ' + beside.name + (beside.laundry ? ', in laundry' : '')}
            on={() => inspectSimilar(beside)}
          />
        ) : (
          <Card
            narrow={wide}
            kind="store"
            shade={closetShade && storeShade}
            title={candidate.name}
            items={alt ? look.items : [candidate]}
            on={() => (alt ? show(look, alt) : inspect())}
            label={alt ? 'See ' + look.occasion + ' outfit' : 'View store item'}
          />
        )}
        {alt ? (
          <Card
            narrow={wide}
            kind={sample ? 'sample' : 'own'}
            shade={closetShade}
            title={alt.name}
            items={[alt, ...look.items.slice(1)]}
            label={(sample ? 'See sample ' : 'See owned ') + look.occasion + ' outfit'}
            on={() => show(look, alt, true)}
          />
        ) : paired ? (
          <Card
            narrow={wide}
            kind={sample ? 'sample' : 'pair'}
            title={paired.name}
            items={[paired]}
            on={() => inspectPair(paired)}
            label={'See pairing with ' + paired.name}
          />
        ) : look ? (
          <Card
            narrow={wide}
            kind={sample ? 'example' : complete ? 'look' : 'partial'}
            title={look.occasion}
            items={look.items}
            on={() => show(look)}
            label={'See ' + look.occasion + ' outfit'}
          />
        ) : similar ? (
          <Card
            narrow={wide}
            kind={sample ? 'sample' : 'own'}
            shade={closetShade}
            title={similar.name}
            items={[similar]}
            label={'View similar item, ' + similar.name + (similar.laundry ? ', in laundry' : '')}
            on={() => inspectSimilar(similar)}
          />
        ) : (
          <Tap
            on={pick?.on ?? add}
            label={pick?.label ?? 'Add clothes to compare'}
            style={[
              center,
              {
                flex: 1,
                gap: w < 365 ? 8 : 12,
                padding: small ? 12 : 25,
                borderWidth: 1,
                borderStyle: 'dashed',
                borderColor: '#d6c6ec',
                borderRadius: small ? 16 : 22,
                backgroundColor: '#fbf9ff',
              },
            ]}
          >
            <View style={[center, { backgroundColor: lilac, width: 44, height: 44, borderRadius: 24 }]}>
              <Shirt size={22} color={accent} />
            </View>
            <T f="h" size={small ? 19 : 26} style={{ textAlign: 'center' }}>
              {pick ? 'Check your wardrobe' : 'Build an outfit'}
            </T>
            <T color={muted} size={small ? 13 : 15} style={{ textAlign: 'center', maxWidth: 280 }}>
              {pick
                ? 'Tap what you own. No photos needed.'
                : 'Add something you’d wear with this piece.'}
            </T>
            <T color={accent} size={small ? 13 : 15} f="s" style={{ textAlign: 'center' }}>
              {pick?.label ?? 'Add clothes'} →
            </T>
          </Tap>
        )}
      </View>
    )
  return (
    <View style={wide && { borderTopWidth: 1, borderColor: line, paddingTop: 24 }}>
      <View
        style={
          divided ? { flexDirection: 'row', gap: wide ? 36 : 14, alignItems: 'flex-start' } : undefined
        }
      >
        {question}
        <View style={divided ? { flex: 1 } : !!actions && { marginTop: 14 }}>
          {outfits}
          {!!similar && (
            <View style={[row, center, { marginTop: 8, flexWrap: 'wrap' }]}>
              <Tap
                label="Compare details"
                on={() => inspectSimilar(similar)}
                style={[row, center, { gap: 6, minHeight: 44, paddingHorizontal: 10 }]}
              >
                <Columns2 size={16} color={accent} />
                <T color={accent} f="s" size={small ? 14 : 15}>
                  Compare details
                </T>
              </Tap>
              {(preview || pair) && (
                <>
                  <View style={{ backgroundColor: line, width: 1, height: 19 }} />
                  <Tap
                    label={preview ? 'See outfit' : 'See pairing'}
                    on={() => (preview ? show(preview) : pair && inspectPair(pair))}
                    style={[row, center, { gap: 5, minHeight: 44, paddingHorizontal: 10 }]}
                  >
                    <T color={accent} f="s" size={small ? 14 : 15}>
                      {preview ? 'See outfit' : 'See pairing'}
                    </T>
                    <ChevronRight size={16} color={accent} />
                  </Tap>
                </>
              )}
            </View>
          )}
          {!!look && ideas.length > 1 && (
            <View
              style={[
                row,
                center,
                {
                  gap: small ? (w < 370 ? 7 : 13) : tight ? 6 : 14,
                  marginTop: small ? 12 : 15,
                  flexWrap: 'wrap',
                },
              ]}
            >
              {ideas.length > 1 && (
                <Round
                  label="Previous outfit ideas"
                  icon={ChevronLeft}
                  size={small ? 38 : 35}
                  on={() => nav(-1)}
                />
              )}
              {small ? (
                <View style={[row, center, { gap: 10, minWidth: w < 370 ? 119 : 136 }]}>
                  <T f="s" size={15}>
                    {look.occasion}
                  </T>
                  <T color={muted} size={14}>
                    {page + 1} / {ideas.length}
                  </T>
                </View>
              ) : (
                <View
                  style={[row, { gap: 4, flexWrap: 'wrap', justifyContent: 'center', flexShrink: 1 }]}
                >
                  {ideas.map((idea, i) => (
                    <Tap
                      key={idea.occasion}
                      label={'Show ' + idea.occasion + ' outfit'}
                      selected={i === page}
                      on={() => setPage(i)}
                      style={{
                        borderRadius: 12,
                        paddingVertical: 10,
                        paddingHorizontal: tight ? 9 : 15,
                        backgroundColor: i === page ? lilac : 'white',
                      }}
                    >
                      <T
                        size={tight ? 14 : 15}
                        color={i === page ? accent : muted}
                        f={i === page ? 's' : 'm'}
                      >
                        {idea.occasion}
                      </T>
                    </Tap>
                  ))}
                </View>
              )}
              {ideas.length > 1 && (
                <Round
                  label="Next outfit ideas"
                  icon={ChevronRight}
                  size={small ? 38 : 35}
                  on={() => nav(1)}
                />
              )}
              {ideas.length > 1 && (
                <Tap
                  label="All looks"
                  on={breakdown}
                  style={[
                    row,
                    {
                      gap: 6,
                      minHeight: 38,
                      paddingHorizontal: small ? 6 : 12,
                      borderLeftWidth: 1,
                      borderColor: line,
                    },
                  ]}
                >
                  <LayoutGrid color={accent} size={17} />
                  {!tight && (
                    <T f="s" size={14} color={accent}>
                      All looks
                    </T>
                  )}
                </Tap>
              )}
            </View>
          )}
        </View>
      </View>
      {/* The answer comes first. The counts behind it follow the outfits. */}
      {!!stats && <View style={{ marginTop: 14 }}>{stats}</View>}
    </View>
  )
}
