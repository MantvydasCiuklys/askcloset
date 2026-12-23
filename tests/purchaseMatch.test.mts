import { test } from 'node:test'
import assert from 'node:assert/strict'
import { basicPiece } from '../src/basics.ts'
import { freshData } from '../src/stylist.ts'
import { examples } from '../src/purchase.ts'
import { matchDetails, purchaseMatch } from '../src/purchaseMatch.ts'

const boot = { ...examples[3], template: 'boots', id: 'new' }
const existing = { ...boot, id: 'existing', name: 'My winter pair', laundry: true }
const photo = { ...examples[3], id: 'photo', photo: 'saved-boot', visual: [1, 0, 0] }

test('a second basic with the same color and reference gets a review, even in the wash', () => {
  assert.equal(purchaseMatch(boot, [existing]), existing)
  assert.match(matchDetails(boot, existing), /reference image/)
  assert.equal(purchaseMatch(boot, [boot, { ...existing, color: 'Brown' }]), undefined)
  assert.equal(purchaseMatch(boot, freshData().items), undefined)
})

test('a repeated photo takes priority over an illustration or a similar photo', () => {
  const similar = { ...photo, id: 'different', photo: 'other', visual: [1, 0.75, 0] }
  const same = { ...photo, id: 'same', photo: 'another-upload' }
  assert.equal(purchaseMatch(photo, [similar]), undefined)
  assert.equal(purchaseMatch(photo, [boot, similar, same]), same)
  assert.equal(purchaseMatch(photo, [{ ...photo, id: 'copy' }])?.id, 'copy')
  assert.match(matchDetails(photo, same), /photos look very similar/)
  assert.equal(purchaseMatch({ ...photo, visual: [] }, [same]), undefined)
})

test('one illustration prompts a label comparison without claiming visual evidence', () => {
  assert.equal(purchaseMatch(boot, [photo]), photo)
  assert.equal(purchaseMatch(photo, [boot]), boot)
  assert.match(matchDetails(boot, photo), /illustration/)
  assert.equal(purchaseMatch({ ...boot, color: 'Navy' }, [photo]), undefined)
  assert.equal(purchaseMatch({ ...boot, name: 'Trainers', template: 'sneakers' }, [photo]), undefined)
})

test('a shared illustration is no match when the names say the pieces differ', () => {
  const hoodie = { ...basicPiece('knit', 'Black', 'new'), name: 'Black hoodie' }
  const sweater = basicPiece('knit', 'Black', 'mine')
  assert.equal(purchaseMatch(hoodie, [sweater]), undefined)
  assert.equal(purchaseMatch(hoodie, [{ ...sweater, name: 'Black hoodie' }])?.id, 'mine')
  // A nickname says nothing about the type.
  assert.equal(purchaseMatch({ ...sweater, id: 'new' }, [{ ...sweater, name: 'Cozy one' }])?.id, 'mine')
})
