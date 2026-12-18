import type { Piece } from './stylist.ts'

type Box = { x: number; y: number; width: number; height: number }
export type CardImage = Box & { kind: 'image'; piece: Piece; angle: number; shadow: boolean }
export type CardText = Box & {
  kind: 'text'
  text: string
  color: string
  font: 'r' | 'm' | 's' | 'b' | 'h' | 'i'
  size: number
  spacing?: number
  align?: 'left' | 'center' | 'right'
}
export type CardNode =
  | CardImage
  | CardText
  | (Box & { kind: 'tile'; radius: number; fill: string })
  | { kind: 'brand'; x: number; y: number; width: number }
export type CardScene = { width: 360; height: 450; background: string; nodes: CardNode[] }
export type CardActions = { share?: () => Promise<void>; download?: () => Promise<void> }
export type CardSurfaceProps = {
  scene: CardScene
  width: number
  ready: (actions: CardActions) => void
  fail: () => void
}
