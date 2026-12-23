import test from 'node:test'
import assert from 'node:assert/strict'
import { basicPiece } from '../src/basics.ts'
import { describeFind } from '../src/describeFind.ts'
import { withEnglishName } from '../src/foreignWords.ts'
import { productHint } from '../src/productHint.ts'
import { sameType } from '../src/purchase.ts'
import { styleNotes } from '../src/styleNotes.ts'

const hint = (path: string) => productHint('https://shop.example/' + path)

test('links from stores in other languages name the garment and its color', () => {
  for (const [path, text] of [
    ['only-onlmay-marskineliai-tamsiai-melyna-on321d2ab-k11.html', 'Navy T-shirt'],
    ['lt/lt/languoti-marskiniai-p02010745.html', 'Shirt'],
    ['susegamas-megztinis-smelio-x12.html', 'Beige cardigan'],
    ['vila-strickjacke-schwarz-v1021.html', 'Black cardigan'],
    ['wide-leg-stoffhose-hellblau-x.html', 'Light blue trousers'],
    ['sukienka-letnia-czerwona-x.html', 'Red dress'],
    ['es/es/pantalón-ancho-negro-p1.html', 'Black trousers'],
    ['stivaletti-neri-x.html', 'Black ankle boots'],
    ['chemise-en-lin-blanche-x.html', 'White linen shirt'],
    ['vyriska-odine-striuke-juoda-x.html', 'Black leather jacket'],
    ['kurze-lederjacke-p1.html', 'Leather jacket'],
    // Two colors may be a print or two variants. Ask, as for English links.
    ['juoda-balta-suknele-x.html', 'Dress'],
  ] as const) {
    const found = hint(path)
    assert.deepEqual([found?.text, found?.approximate], [text, false], path)
  }
  // Same spelling as an English word for something else, or only a rough shape.
  for (const path of ['robe-longue-noire', 'rock-schwarz', 'paltas-juodas', 'dzemperis-juoda'])
    assert.equal(hint(path)?.approximate, true, path)
  for (const path of ['handschuhe-schwarz', 'strumpfhose-schwarz', 'liemenele-juoda'])
    assert.equal(hint(path), undefined, path)
})

test('a brand named after a garment does not decide what the piece is', () => {
  for (const [path, label] of [
    ['calvin-klein-jeans-marskineliai-balta', 'T-shirt'],
    ['tommy-jeans-cotton-t-shirt-white', 'T-shirt'],
    ['pull-bear-marskineliai-juoda', 'T-shirt'],
    ['polo-ralph-lauren-marskiniai-balta', 'Shirt'],
    ['jordan-marskineliai-juoda', 'T-shirt'],
    ['calvin-klein-jeans-blue', 'Jeans'],
    ['converse-white', 'Sneakers'],
  ] as const)
    assert.equal(hint(path)?.basic.label, label, path)
})

test('descriptions work in the same languages, while English keeps its meaning', () => {
  const find = (text: string) => {
    const { basic, color } = describeFind(text)
    return [basic?.label, color]
  }
  assert.deepEqual(find('raudonas megztinis €40'), ['Sweater', 'Red'])
  assert.deepEqual(find('mėlyni džinsai'), ['Jeans', 'Blue'])
  assert.deepEqual(find('weißes Hemd'), ['Shirt', 'White'])
  assert.deepEqual(find('rock star tee'), ['T-shirt', undefined])
  assert.deepEqual(find('pull on black trousers'), ['Trousers', 'Black'])
})

test('a piece named in the owner’s language gets the same advice and comparisons', () => {
  const named = (template: string, name: string) => ({
    ...basicPiece(template, 'Black', template),
    template: undefined,
    photo: template,
    name,
  })
  const outfit = [
    named('utility', 'Žieminė striukė'),
    named('knit', 'Mylimas megztinis'),
    named('jeans', 'Džinsai'),
    named('boots', 'Žieminiai batai'),
  ]
  const { title, story } = styleNotes(outfit, 'Everyday', { temp: 1, condition: 'Cloudy' })
  assert.equal(title, 'Black sweater & jeans')
  assert.match(story, /^Layer your black jacket over the black sweater/)
  assert.ok(sameType(outfit[1], basicPiece('knit', 'Black', 'find')))
  // An English name, or a word that is only a guess, stays as it is.
  for (const name of ['Navy blazer', 'Pull', 'Lana']) assert.equal(withEnglishName({ name }).name, name)
})
