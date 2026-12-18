import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshData, type Data } from '../src/stylist.ts'
import { removedMedia } from '../src/removedMedia.ts'

const base = freshData()
const piece = { ...base.items[0], id: 'bought', photo: 'photo', modelId: 'model' }
const receipt = { status: 'bought' as const, date: 10, piece }
const closet: Data = { ...base, items: [piece], shopping: [receipt] }

test('deleting a receipt or removing one of two shared photos keeps the remaining reference', () => {
  assert.deepEqual(removedMedia(closet, { ...closet, shopping: [] }), [])
  assert.deepEqual(removedMedia(closet, { ...closet, items: [] }), [])
  assert.deepEqual(removedMedia(closet, { ...closet, items: [], shopping: [] }), ['photo', 'model'])
  const duplicate = { ...piece, id: 'other' }
  assert.deepEqual(removedMedia(closet, { ...base, items: [duplicate] }), [])
})

test('old receipts can have a previous photo on the same piece ID', () => {
  const old = { ...closet, shopping: [{ ...receipt, piece: { ...piece, photo: 'old' } }] }
  assert.deepEqual(removedMedia(old, closet), ['old'])
  assert.deepEqual(removedMedia(old, base), ['photo', 'model', 'old'])
})

test('replacement excludes data URLs, new IDs and the unchanged preview photo', () => {
  const updated = { ...piece, modelId: 'new' }
  assert.deepEqual(removedMedia(closet, { ...base, items: [updated] }), ['model'])
  assert.deepEqual(
    removedMedia({ ...base, items: [{ ...piece, photo: 'data:image/png;base64,body' }] }, base),
    ['model'],
  )
})
