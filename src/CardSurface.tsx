import React, { useCallback, useEffect, useId, useRef, useState } from 'react'
import {
  Image as AndroidImage,
  PixelRatio,
  Platform,
  Text,
  TurboModuleRegistry,
  View,
} from 'react-native'
import { requireOptionalNativeModule } from 'expo'
import { randomUUID } from 'expo-crypto'
import { Directory, File, Paths } from 'expo-file-system'
import { Image } from 'expo-image'
import {
  ImageManipulator,
  SaveFormat,
  type ImageManipulatorContext,
  type ImageRef,
} from 'expo-image-manipulator'
import { Defs, FeColorMatrix, Filter, Image as SvgImage, Svg } from 'react-native-svg'
import { Brand } from './Brand'
import { tintFor } from './basicColors'
import type { CardActions, CardImage, CardSurfaceProps } from './cardScene'
import { assets } from './garmentAssets'
import { releasePhoto } from './photoFiles'
import { discardInvalidPhoto, requestPhoto } from './service'
import { font } from './ui'

// Android's SVG renderer skips onLoad on a bitmap cache hit. Give each
// tinted illustration a unique, local PNG. Only bundled artwork goes here.
async function illustration(asset: number) {
  const source = await Image.loadAsync(asset, { maxWidth: 720, maxHeight: 720 })
  let context: ImageManipulatorContext | undefined
  let image: ImageRef | undefined
  try {
    context = ImageManipulator.manipulate(source)
    image = await context.renderAsync()
    return (await image.saveAsync({ format: SaveFormat.PNG })).uri
  } finally {
    image?.release()
    context?.release()
    source.release()
  }
}

type PictureProps = { piece: CardImage['piece']; displayed: () => void; fail: () => void }
function Picture({ piece, displayed, fail }: PictureProps) {
  const filter = 'card' + useId().replace(/[^a-z0-9]/gi, '')
  const photo = piece.photo
  const asset = assets[piece.template ?? piece.id]
  const tint = !photo && piece.template && tintFor(piece.template, piece.color)
  const tinted = !!tint
  const [uri, load] = useState<string>()
  useEffect(() => {
    let active = true
    if (photo) {
      const request = requestPhoto(photo)
      request.promise.then(
        (src) => {
          if (!active) return
          if (/^data:image\/(?:png|jpeg|webp);base64,./i.test(src)) load(src)
          else fail()
        },
        () => active && fail(),
      )
      return () => {
        active = false
        request.release()
      }
    }
    if (typeof asset !== 'number') return fail()
    if (!tinted) return
    let temporary: string | undefined
    illustration(asset).then(
      (src) => {
        if (!active) return releasePhoto(src, 'ImageManipulator')
        temporary = src
        load(src)
      },
      () => active && fail(),
    )
    return () => {
      active = false
      if (temporary) releasePhoto(temporary, 'ImageManipulator')
    }
  }, [asset, photo, tinted, fail])

  if ((photo || tinted) && !uri) return null
  if (tint)
    return (
      <Svg width="100%" height="100%">
        <Defs>
          <Filter id={filter}>
            <FeColorMatrix type="matrix" values={tint.join(' ')} />
          </Filter>
        </Defs>
        <SvgImage
          href={uri}
          width="100%"
          height="100%"
          preserveAspectRatio="xMidYMid meet"
          filter={'url(#' + filter + ')'}
          onLoad={displayed}
        />
      </Svg>
    )
  if (!uri && typeof asset !== 'number') return null
  const source = uri ? { uri } : asset
  const onError = () => {
    if (photo && uri) discardInvalidPhoto(photo, uri)
    fail()
  }
  // View-shot draws into a software Canvas on Android, which can't draw
  // Glide hardware bitmaps. Use Fresco for bundled assets and inline data.
  if (Platform.OS === 'android')
    return (
      <AndroidImage
        source={source}
        resizeMode="contain"
        fadeDuration={0}
        style={{ width: '100%', height: '100%' }}
        onLoad={displayed}
        onError={onError}
      />
    )
  return (
    <Image
      source={source}
      contentFit="contain"
      cachePolicy={photo ? 'memory' : 'memory-disk'}
      style={{ width: '100%', height: '100%' }}
      onDisplay={displayed}
      onError={onError}
    />
  )
}

function remove(file: Pick<File, 'exists' | 'delete'>) {
  try {
    if (file.exists) file.delete()
  } catch {
    // The OS can evict a cache file at any time.
  }
}

function expireCards() {
  // Recover after an interrupted share. Only inspect this feature's cache.
  try {
    const folder = new Directory(Paths.cache, 'AskClosetCards')
    if (!folder.exists) return
    for (const file of folder.list()) {
      if (
        file instanceof File &&
        /^AskCloset-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.png$/i.test(file.name) &&
        (file.modificationTime ?? Infinity) < Date.now() - 15 * 60_000
      )
        remove(file)
    }
  } catch {
    // A cleanup failure should not prevent a new export.
  }
}

async function cardActions(current: () => View | null): Promise<CardActions> {
  if (!TurboModuleRegistry.get('RNViewShot')) throw new Error('Capture unavailable')
  const { captureRef } = await import('react-native-view-shot')
  const sharing = requireOptionalNativeModule('ExpoSharing') && (await import('expo-sharing'))
  const share =
    sharing && (await sharing.isAvailableAsync().catch(() => false)) ? sharing.shareAsync : undefined
  if (!share && !Directory.pickDirectoryAsync) throw new Error('No export service')

  async function save() {
    const view = current()
    if (!view) throw new Error('Card closed')
    // iOS draws in points at the screen scale. Android resizes in pixels.
    // Base64 avoids view-shot choosing the external Android cache.
    const scale = Platform.OS === 'ios' ? PixelRatio.get() : 1
    const png = await captureRef(view, {
      result: 'base64',
      format: 'png',
      width: 1080 / scale,
      height: 1350 / scale,
    })
    if (!png.startsWith('iVBORw0KGgo') || current() !== view) throw new Error('Capture failed')
    const name = 'AskCloset-' + randomUUID() + '.png'
    if (!share) {
      const folder = await Directory.pickDirectoryAsync().catch((error) => {
        if (error instanceof Error && /cancell?ed/i.test(error.message)) return
        throw error
      })
      if (!folder || current() !== view) return
      const target = folder.createFile(name, 'image/png')
      try {
        target.write(png, { encoding: 'base64' })
      } catch (error) {
        remove(target)
        throw error
      }
      return
    }
    const folder = new Directory(Paths.cache, 'AskClosetCards')
    folder.create({ idempotent: true })
    // SDK 54's Android Directory.createFile can use the parent of a local
    // directory. Address this private cache file by its exact path instead.
    const file = new File(folder, name)
    file.create()
    let handedOff = false
    try {
      file.write(png, { encoding: 'base64' })
      await share(file.uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: 'Share outfit' })
      handedOff = true
    } finally {
      // Android can dismiss its chooser before the recipient reads the URI.
      if (handedOff && Platform.OS === 'android') setTimeout(() => remove(file), 120_000)
      else remove(file)
    }
  }
  return share ? { share: save } : { download: save }
}

export function CardSurface({ scene, width, ready, fail }: CardSurfaceProps) {
  const surface = useRef<View>(null)
  const seen = useRef(new Set<number>())
  const failed = useRef(false)
  const [layout, laidOut] = useState(false)
  const [count, setCount] = useState(0)
  const total = scene.nodes.filter((n) => n.kind === 'image').length
  const scale = width / scene.width
  const missing = useCallback(() => {
    if (failed.current) return
    failed.current = true
    fail()
  }, [fail])
  useEffect(expireCards, [])
  useEffect(() => {
    if (!total || !(scale > 0)) return missing()
    if (!layout || count !== total) {
      const timer = setTimeout(missing, 20_000)
      return () => clearTimeout(timer)
    }
    // SVG load precedes invalidation. Wait for both layout and paint.
    let active = true
    const current = () => (active && !failed.current ? surface.current : null)
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (current())
          cardActions(current).then(
            (actions) => {
              if (current()) ready(actions)
            },
            () => current() && missing(),
          )
      })
    })
    return () => {
      active = false
      cancelAnimationFrame(frame)
    }
  }, [count, layout, missing, ready, scale, total])

  return (
    <View
      ref={surface}
      collapsable={false}
      onLayout={({ nativeEvent: { layout } }) => laidOut(layout.width > 0 && layout.height > 0)}
      style={{
        width,
        height: scene.height * scale,
        backgroundColor: scene.background,
        overflow: 'hidden',
      }}
    >
      {scene.nodes.map((n, i) => {
        const box = {
          position: 'absolute' as const,
          left: n.x * scale,
          top: n.y * scale,
          width: n.width * scale,
          height: n.kind === 'brand' ? undefined : n.height * scale,
        }
        if (n.kind === 'brand')
          return (
            <View key={i} style={box}>
              <Brand width={box.width} />
            </View>
          )
        if (n.kind === 'tile')
          return (
            <View key={i} style={{ ...box, backgroundColor: n.fill, borderRadius: n.radius * scale }} />
          )
        if (n.kind === 'text')
          return (
            <View key={i} style={{ ...box, justifyContent: 'center' }}>
              <Text
                numberOfLines={1}
                allowFontScaling={false}
                style={{
                  color: n.color,
                  fontFamily: font[n.font],
                  fontSize: n.size * scale,
                  letterSpacing: (n.spacing ?? 0) * scale,
                  textAlign: n.align,
                  includeFontPadding: false,
                }}
              >
                {n.text}
              </Text>
            </View>
          )
        return (
          <View
            key={i}
            style={{
              ...box,
              transform: [{ rotate: n.angle + 'deg' }],
              ...(n.shadow &&
                Platform.OS === 'ios' && {
                  shadowColor: '#281618',
                  shadowOpacity: 0.14,
                  shadowRadius: 2.5 * scale,
                  shadowOffset: { width: 0.5 * scale, height: 2.5 * scale },
                }),
            }}
          >
            <Picture
              piece={n.piece}
              fail={missing}
              displayed={() => setCount(seen.current.add(i).size)}
            />
          </View>
        )
      })}
    </View>
  )
}
