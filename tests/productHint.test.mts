import test from 'node:test'
import assert from 'node:assert/strict'
import { productHint } from '../src/productHint.ts'
import { describeFind } from '../src/describeFind.ts'
import { pastedLink, sharedWords } from '../src/journal.ts'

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

test('the words shared with a short link say what its address leaves out', () => {
  const short = 'https://sho.example/x7Kq'
  assert.equal(productHint(short), undefined)
  assert.equal(
    productHint(short, 'Look at this: linen shirt, light blue!')?.text,
    'Light blue linen shirt',
  )
  // The address decides when it names the piece. The words then only add a missing color.
  const link = 'https://shop.example/p/leather-bag-123'
  assert.equal(productHint(link, 'Brown boots and bags')?.text, 'Brown leather handbag')
  assert.equal(productHint(link + '-black', 'Brown boots')?.text, 'Black leather handbag')
  assert.equal(productHint(link, 'Black or brown')?.color, undefined)

  const query = new URLSearchParams({ title: 'Megztinis', text: 'Raudonas ' + short })
  assert.equal(productHint(short, sharedWords('?' + query))?.text, 'Red sweater')
  assert.equal(sharedWords('?url=' + short), undefined)
})

test('a pasted message with one link counts as that link', () => {
  const short = 'https://sho.example/x7Kq'
  assert.deepEqual(pastedLink('Blue shirt\n' + short), { url: short, words: 'Blue shirt' })
  assert.deepEqual(pastedLink(short), { url: short, words: undefined })
  assert.equal(pastedLink('Blue shirt'), undefined)
  assert.equal(pastedLink(short + ' or ' + short), undefined)
  assert.equal(pastedLink('see https://me:secret@shop.example/a'), undefined)
})
