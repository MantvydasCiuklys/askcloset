import test from 'node:test'
import assert from 'node:assert/strict'
import { productHint } from '../src/productHint.ts'
import { describeFind } from '../src/describeFind.ts'

test('product hints are editable catalog labels from the closest descriptive path segment', () => {
  const hint = productHint(
    'https://shop.example/uk/dresses/NAVY_blue-merino%20wool-cardigan.html/p/3599?color=red',
  )
  assert.equal(hint?.text, 'Navy merino wool cardigan')
  assert.equal(hint?.basic.template, 'cherry')
  assert.equal(hint?.material, 'Merino wool')
  assert.equal(hint?.approximate, false)
  assert.equal(
    productHint('https://shop.example/en-us/grey-grey-cotton-t-shirt/p/12')?.text,
    'Gray cotton T-shirt',
  )
  assert.equal(
    productHint('https://shop.example/navy-trousers/silk-dress-green.1234')?.text,
    'Green silk dress',
  )
  assert.equal(productHint('https://shop.example/off-white%20sneakers')?.text, 'Cream sneakers')
  assert.equal(productHint('https://shop.example/en-us/black-handbag')?.text, 'Black handbag')
})

test('links cannot silently choose between colors or confirm an approximate silhouette', () => {
  const striped = productHint('https://shop.example/p/blue-white-shirt')
  assert.equal(striped?.color, undefined)
  assert.equal(striped?.text, 'Shirt')
  const near = productHint('https://shop.example/products/brown-jumpsuit')
  assert.equal(near?.approximate, true)
  assert.equal(near?.basic.label, 'Dress')
  assert.equal(productHint('https://shop.example/tops/pure-cotton-blazer')?.color, undefined)
})

test('no URL credentials, trackers, markup or broken escape sequences become shopper text', () => {
  for (const url of [
    'javascript:alert(1)',
    'https://me:secret@example.com/red-tee',
    'https://red-tee.example/1?slug=red-tee#blue-jeans',
    'https://shop.example/%XX-red-tee',
    'http://shop.example/' + 'a'.repeat(4096) + '-red-tee',
  ])
    assert.equal(productHint(url), undefined)
  const safe = productHint('https://shop.example/name-10%3Cscript%3E-navy-blazer?email=private')
  assert.equal(safe?.text, 'Navy blazer')
  assert.equal(describeFind(safe!.text).basic, safe?.basic)
})
