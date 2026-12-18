import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  canCompareCard,
  cardColors,
  outfitCard,
  type CardColor,
  type OutfitCardSource,
} from '../src/outfitCard.ts'
import { freshData, occasions, type Piece } from '../src/stylist.ts'
import type { CardScene } from '../src/cardScene.ts'

const closet = freshData().items
const pick = (id: string) => closet.find((p) => p.id === id)!
const red = {
  ...pick('knit'),
  id: 'private-id',
  name: 'An entirely private name',
  photo: 'private-photo',
  color: 'Red',
  material: 'private-note',
}
const blue = { ...red, id: 'second', photo: 'second-photo', color: 'Blue' }
const items = [red, pick('jeans'), pick('sneakers'), pick('blackbag')]
const source: OutfitCardSource = { items, occasion: 'Work', find: red, owned: blue }

function pictures(scene: CardScene) {
  return scene.nodes.flatMap((n) => (n.kind === 'image' ? [n.piece.id] : []))
}
function labels(scene: CardScene) {
  return scene.nodes.flatMap((n) => (n.kind === 'text' ? [n.text] : []))
}

test('both looks keep the exact chosen pieces in the right order without printing the personal notes', () => {
  assert.ok(canCompareCard(source))
  const selected = { ...source, items: [blue, ...items.slice(1)] }
  const pair = outfitCard(selected, 'Lilac', true)
  const one = outfitCard(selected, 'Lilac', false)
  const photos = pictures(pair)
  assert.equal(photos.length, 8)
  assert.ok(photos.indexOf(red.id) < photos.indexOf(blue.id))
  for (const piece of items.slice(1)) assert.equal(photos.filter((id) => id === piece.id).length, 2)
  assert.ok(pictures(one).includes(blue.id))
  assert.ok(!pictures(one).includes(red.id))
  assert.ok(labels(pair).includes('Which look?'))
  assert.doesNotMatch(labels(pair).join(' '), /private|second|https:/i)
  assert.deepEqual(
    pictures(outfitCard({ ...source, owned: red }, 'Lilac', true)).sort(),
    items.map((p) => p.id).sort(),
  )
})

test('unusual outfits, partial looks, the sample closet and dresses retain every selected piece', () => {
  const looks: Piece[][] = [
    [red],
    [red, blue],
    items,
    [blue, ...items],
    [pick('dress'), pick('heels')],
    [pick('dress'), pick('heels'), pick('hoops'), pick('blackbag')],
  ]
  for (const occasion of occasions)
    for (const color of Object.keys(cardColors) as CardColor[])
      for (const pieces of looks) {
        const card = outfitCard({ items: pieces, occasion, sample: true }, color, false)
        assert.deepEqual(pictures(card).sort(), pieces.map((p) => p.id).sort())
        assert.ok(labels(card).includes('Sample wardrobe'))
        assert.ok(labels(card).includes(occasion.toUpperCase()))
        for (const node of card.nodes) {
          if (node.kind !== 'image') continue
          const a = Math.abs((node.angle * Math.PI) / 180),
            halfW = (Math.cos(a) * node.width + Math.sin(a) * node.height) / 2,
            halfH = (Math.sin(a) * node.width + Math.cos(a) * node.height) / 2
          const cx = node.x + node.width / 2,
            cy = node.y + node.height / 2
          assert.ok(cx >= halfW && cy >= halfH && cx + halfW <= card.width && cy + halfH <= card.height)
        }
      }
})

test('a reference or uploaded photo repeated on both sides offers one look only', () => {
  const store = { ...pick('boots'), id: 'find', template: 'boots', color: 'Black' }
  const mine = { ...store, id: 'mine', color: 'black' }
  const check = { ...source, items: [store, ...items.slice(1)], find: store, owned: mine }
  assert.ok(!canCompareCard(check))
  assert.ok(canCompareCard({ ...check, owned: { ...mine, color: 'Burgundy' } }))
  assert.ok(!canCompareCard({ ...source, owned: { ...blue, photo: red.photo } }))
  assert.ok(canCompareCard({ ...check, owned: { ...mine, photo: 'my-photo' } }))
})
