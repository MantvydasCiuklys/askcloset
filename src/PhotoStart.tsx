import React from 'react'
import { cameraOptions } from './cameraOptions'
import { Image, Platform, View, useWindowDimensions } from 'react-native'
import {
  ArrowLeft,
  Crop,
  RotateCcw,
  Box,
  Film,
  Camera,
  ChevronRight,
  Images,
  LayoutGrid,
  ListPlus,
  Pencil,
  ShieldCheck,
  Shirt,
  LayoutDashboard,
} from 'lucide-react-native'
import { Action, Photo, T, Tap, accent, center, lilac, line, muted, row, tile } from './ui'
import type { Capture } from './capture'
import { PhotoQualityHint } from './PhotoQualityHint'
import { freshData } from './stylist'

const pieces = freshData().items

function Example() {
  const { width } = useWindowDimensions()
  const scale = Math.min(1, (width - 72) / 300)
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="One photo becomes individual wardrobe pieces"
      style={[
        center,
        row,
        { height: scale * 120, gap: 7 * scale, backgroundColor: lilac, borderRadius: 18 },
      ]}
    >
      <Image
        source={require('../assets/scan-example.jpg')}
        style={{ width: 126 * scale, height: 85 * scale, borderRadius: 11 }}
        resizeMode="cover"
      />
      <ChevronRight color={accent} size={19} />
      <View style={{ width: scale * 135, height: scale * 98 }}>
        {[
          { id: 'jeans', x: 45, y: 1, w: 51, h: 95 },
          { id: 'knit', x: 0, y: 6, w: 59, h: 56 },
          { id: 'blackbag', x: 93, y: 0, w: 33, h: 49 },
          { id: 'sneakers', x: 9, y: 58, w: 40, h: 34 },
          { id: 'shirt', x: 82, y: 41, w: 53, h: 53 },
        ].map(({ id, x, y, w, h }) => (
          <View
            key={id}
            style={{
              position: 'absolute',
              top: scale * y,
              left: scale * x,
              height: scale * h,
              width: scale * w,
            }}
          >
            <Photo item={pieces.find((item) => item.id === id)!} shadow />
          </View>
        ))}
      </View>
    </View>
  )
}

type Props = {
  guest?: boolean
  replacement?: string
  video?: () => void
  importVideo?: () => void
  camera: () => void
  library: () => void
  multiple: boolean
  scan: (mode: 'flat' | 'outfit') => void
  basics?: () => void
  list: () => void
  describe: () => void
}

export function PhotoStart({
  guest,
  replacement,
  video,
  importVideo,
  camera,
  library,
  multiple,
  scan,
  basics,
  list,
  describe,
}: Props) {
  const { width, height } = useWindowDimensions()
  const split = height < 480 && width >= 490 && !replacement
  const narrow = width < 380 || split
  const compact = height < 690
  if (guest) {
    return (
      <View style={{ gap: 18, flexDirection: split ? 'row' : 'column' }}>
        {!replacement && basics && (
          <View style={[{ gap: 11 }, split && { flex: 1 }]}>
            <T size={18} f="s">
              {split ? 'Start as a guest' : 'Build your wardrobe as a guest'}
            </T>
            <T color={muted} size={15} style={{ lineHeight: 21 }}>
              Pick similar shapes and colors. Add your photos later.
            </T>
            <Action label="Pick basics" icon={LayoutGrid} on={basics} />
            <View style={[row, { gap: 9 }]}>
              <Action
                label="Describe an item"
                caption={split ? 'Describe' : narrow ? 'Describe item' : undefined}
                icon={narrow ? undefined : Pencil}
                style={{ flex: 1, paddingHorizontal: 4 }}
                secondary
                on={describe}
              />
              <Action
                label="Add a list"
                icon={split ? undefined : ListPlus}
                style={{ flex: 1, paddingHorizontal: 4 }}
                secondary
                on={list}
              />
            </View>
          </View>
        )}
        <View
          style={[
            {
              gap: 12,
              borderTopWidth: replacement || split ? 0 : 1,
              borderColor: line,
              paddingTop: replacement || split ? 0 : 18,
            },
            split && { flex: 1 },
          ]}
        >
          {!replacement && !compact && <Example />}
          <T size={18} f="s">
            {replacement || 'Use your own photos'}
          </T>
          <T color={muted} size={15} style={{ lineHeight: 21 }}>
            {Platform.OS !== 'web'
              ? 'Open AskCloset in a browser to sign in and add photos.'
              : replacement
                ? 'Sign in to add a photo. Choose your guest pieces in your profile to bring them into your account.'
                : 'Sign in to add a photo, import a video or scan one item in 3D.'}
          </T>
          {Platform.OS === 'web' && (
            <Action label="Sign in for photos" icon={Camera} secondary on={camera} />
          )}
          {video && !replacement && (
            <Tap on={video} label="Explore 3D scanning" style={[row, center, { gap: 7, minHeight: 42 }]}>
              <Box size={18} color={accent} />
              <T size={15} f="s" color={accent}>
                Explore 3D scanning
              </T>
            </Tap>
          )}
        </View>
      </View>
    )
  }
  const live = Platform.OS === 'web' && cameraOptions(width).live
  const ways = [
    {
      label: '3D scan',
      detail: 'Film one full turn',
      featured: true,
      icon: Box,
      open: video,
    },
    {
      label: live ? 'Live scan or video' : 'Video import',
      caption: live && !split && width < 430 ? 'Live or video' : undefined,
      detail: 'Scan item by item',
      icon: Film,
      open: importVideo,
    },
    {
      label: 'Outfit photo',
      detail: width < 350 ? 'On a person' : 'What you’re wearing',
      icon: Shirt,
      open: () => scan('outfit'),
    },
    {
      label: 'Lay out items',
      detail: '2–6 in one photo',
      icon: LayoutDashboard,
      open: () => scan('flat'),
    },
  ]
  const button = { flex: 1, paddingHorizontal: 5, height: compact ? 44 : 50 }
  const gap = split ? 6 : 9
  const section = split ? 12 : compact ? 16 : 22
  const photos = (
    <View style={{ gap }}>
      {replacement ? (
        <>
          <T size={18} f="s">
            {replacement}
          </T>
          <T size={15} color={muted} style={{ lineHeight: 20 }}>
            Add your photo to this item. Your saved outfits and plans will stay together.
          </T>
        </>
      ) : (
        <T size={18} f="s">
          {multiple ? 'One or more photos' : 'One photo'}
        </T>
      )}
      <View style={[row, { gap }]}>
        <Action
          icon={Camera}
          label="Take a photo"
          caption={narrow ? 'Camera' : undefined}
          on={camera}
          style={button}
        />
        <Action
          icon={Images}
          secondary
          label="Choose photo"
          caption={narrow ? 'Library' : multiple ? 'Choose photos' : undefined}
          on={library}
          style={button}
        />
      </View>
      <View style={[row, { gap: 7, alignItems: 'flex-start' }]}>
        <ShieldCheck color={muted} size={17} />
        <T color={muted} size={split ? 12 : 13} style={{ flex: 1, lineHeight: split ? 16 : 18 }}>
          Crop out faces first. Photos go to our server for analysis.
        </T>
      </View>
    </View>
  )
  const manual = multiple && basics && (
    <View style={{ gap }}>
      <View style={[row, { justifyContent: 'space-between', gap: 8, marginVertical: -6 }]}>
        <T f="s" size={split ? 15 : 17} style={{ flexShrink: 1 }}>
          Without a photo
        </T>
        <Tap label="Add a list" on={list} style={[row, { gap: 6, minHeight: 44 }]}>
          {!split && <ListPlus size={17} color={accent} />}
          <T f="s" size={14} color={accent}>
            Add a list
          </T>
        </Tap>
      </View>
      <View style={[row, { gap }]}>
        <Action
          label="Pick basics"
          secondary
          icon={split ? undefined : LayoutGrid}
          on={basics}
          style={button}
        />
        <Action
          label="Describe an item"
          caption={split ? 'Describe' : width < 415 ? 'Describe item' : undefined}
          secondary
          icon={narrow ? undefined : Pencil}
          on={describe}
          style={button}
        />
      </View>
    </View>
  )
  const scans = multiple && (
    <View style={{ gap, flex: split ? 1 : undefined }}>
      <T f="s" size={17}>
        Guided scans
      </T>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          marginHorizontal: -4,
          rowGap: split ? 3 : 8,
        }}
      >
        {ways.map(
          ({ label, caption, detail, icon: Icon, open, featured }) =>
            open && (
              <View
                key={label}
                style={{ width: split ? '100%' : '50%', flexGrow: 1, paddingHorizontal: 4 }}
              >
                <Tap
                  label={label}
                  on={open}
                  hover={{ backgroundColor: '#eae1f8' }}
                  style={{
                    flexGrow: 1,
                    justifyContent: 'center',
                    minHeight: split ? (height < 350 ? 41 : 44) : compact ? 56 : 68,
                    borderRadius: 13,
                    backgroundColor: featured ? lilac : tile,
                    paddingHorizontal: narrow ? 8 : 12,
                    paddingVertical: split ? 4 : compact ? 7 : 11,
                    gap: 4,
                  }}
                >
                  <View style={[row, { gap: 6 }]}>
                    <Icon size={narrow ? 15 : 17} color={accent} />
                    <T size={narrow ? 13 : 15} f="s" style={{ flexShrink: 1 }}>
                      {caption ?? label}
                    </T>
                  </View>
                  {(!split || featured) && (
                    <T color={muted} size={narrow ? 12 : 13} style={{ lineHeight: 17 }}>
                      {detail}
                    </T>
                  )}
                </Tap>
              </View>
            ),
        )}
      </View>
    </View>
  )
  return split ? (
    <View style={[row, { gap: section, alignItems: 'flex-start' }]}>
      <View style={{ gap: section, flex: 1.15 }}>
        {photos}
        {manual}
      </View>
      {scans}
    </View>
  ) : (
    <View style={{ gap: section }}>
      {photos}
      {scans}
      {manual}
    </View>
  )
}

export function PhotoRecovery({
  photo,
  back,
  crop,
  retry,
  describe,
}: {
  photo: Capture
  back: () => void
  crop: () => void
  retry: () => void
  describe: () => void
}) {
  const offline = photo.issue === 'service'
  const frame = <Action icon={Crop} label="Crop one piece" on={crop} secondary={offline} />
  const again = <Action icon={RotateCcw} label="Retry analysis" on={retry} secondary={!offline} />
  return (
    <>
      <Tap label="Back to add item" on={back} style={[row, { gap: 7, minHeight: 40 }]}>
        <ArrowLeft color={accent} size={16} />
        <T f="m" color={accent}>
          All ways to add
        </T>
      </Tap>
      <View style={{ backgroundColor: tile, height: 164, borderRadius: 17, padding: 8 }}>
        <Photo item={photo.piece} />
      </View>
      <PhotoQualityHint shot={photo} />
      <View style={{ gap: 5 }}>
        <T f="s" size={18}>
          {offline ? 'Photo analysis is unavailable' : 'Try a closer crop'}
        </T>
        <T color={muted} style={{ lineHeight: 21 }}>
          {offline
            ? 'Try this photo again or describe a piece without saving the photo.'
            : 'We couldn’t separate the clothes. Frame one garment, leaving faces outside the crop.'}
        </T>
      </View>
      <View style={{ gap: 8 }}>
        {offline ? again : frame}
        {offline ? frame : again}
        <Tap label="Describe an item" on={describe} style={[center, { minHeight: 42 }]}>
          <T f="s" color={accent}>
            Describe an item
          </T>
        </Tap>
      </View>
    </>
  )
}
