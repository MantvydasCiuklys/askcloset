import assert from 'node:assert/strict'
import test from 'node:test'
import { basicCatalog, basicName, basicPiece } from '../src/basics.ts'
import { closetList, closetListLimit, closetTextLimit } from '../src/closetList.ts'
import { freshData } from '../src/stylist.ts'

const basic = (template: string) => basicCatalog.find((b) => b.template === template)!

test('ordinary shopping basics produce three independent catalog previews', () => {
  const { rows, error } = closetList('white tee, blue jeans and white sneakers', freshData().items)
  assert.equal(error, undefined)
  assert.deepEqual(
    rows.map((r) => r.number),
    [1, 2, 3],
  )
  assert.deepEqual(
    rows.map((r) => r.piece?.name),
    ['White T-shirt', 'Blue jeans', 'White sneakers'],
  )
  assert.deepEqual(
    rows.map((r) => r.basic?.template),
    ['tee', 'jeans', 'sneakers'],
  )
  assert.ok(rows.every((r) => r.status === 'ready' && !r.reasons.length && !r.message))
  assert.equal(new Set(rows.map((r) => r.piece?.id)).size, 3)
  assert.ok(rows.every((r) => !r.piece?.photo && !r.piece?.visual))
})

test('pasted bullets, ordinary synonyms, compound names, aliases and fabrics', () => {
  const input =
    '• grey cotton t-shirt\r\n  - [x] navy blue merino wool jumper\n' +
    '1. black dress shirt\n2) A pair of off-white trainers; light blue jeans & olive green trench coat'
  const { rows } = closetList(input)
  assert.deepEqual(
    rows.map((r) => r.piece?.name),
    [
      'Gray T-shirt',
      'Navy sweater',
      'Black shirt',
      'Cream sneakers',
      'Light blue jeans',
      'Olive trench coat',
    ],
  )
  assert.equal(rows[0].piece?.material, 'Cotton')
  assert.equal(rows[1].piece?.material, 'Merino wool')
  assert.ok(rows.every((r) => r.status === 'ready'))
})

test('ambiguous, approximate, missing and unknown details stay out of automatic selection', () => {
  const { rows } = closetList(
    'black and white tee; red or green shirt; red jacket / blazer; navy shoes; trousers; khaki scarf; blue wool silk dress; my nice purple skirt',
  )
  assert.equal(rows.length, 8)
  assert.ok(rows.every((r) => r.status === 'review' && r.message))
  assert.equal(rows[0].color, undefined)
  assert.equal(rows[1].color, undefined)
  assert.equal(rows[2].basic, undefined)
  assert.equal(rows[3].basic?.template, 'sneakers')
  assert.ok(rows[3].reasons.includes('approximate'))
  assert.equal(rows[4].piece, undefined)
  assert.equal(rows[5].color, 'Khaki')
  assert.ok(rows[5].reasons.includes('unknown'))
  assert.ok(rows[6].reasons.includes('ambiguous'))
  assert.equal(rows[6].material, undefined)
  assert.equal(rows[7].piece?.name, 'Purple midi skirt')
  assert.ok(rows[7].reasons.includes('extra'))
})

test('quantities never expand into multiple pieces and repeat checks cover aliases', () => {
  const { rows } = closetList(
    '2x red tees; white shirts x 3; two pairs of brown loafers; 100000 black boots; 1× gray tee; grey t-shirt',
  )
  assert.equal(rows.length, 6)
  assert.ok(
    rows.slice(0, 4).every((r) => r.reasons.includes('quantity') && r.status === 'review' && r.piece),
  )
  assert.equal(rows[4].status, 'ready')
  assert.equal(rows[5].status, 'repeat')
  assert.equal(rows[4].piece?.name, rows[5].piece?.name)
})

test('repeated rows can be corrected separately and existing clothes stay untouched', () => {
  const owned = [
    { ...basicPiece('tee', 'White', 'sample1'), name: 'Old favorite', laundry: true },
    {
      ...basicPiece('jeans', 'Blue', 'sample2'),
      template: undefined,
      photo: 'stored-id',
      name: 'Blue wide leg jeans',
    },
  ]
  const before = structuredClone(owned)
  const input =
    'White T-shirt; blue jeans; pink jumper; pink jumper; black top; teal and green sneakers; socks'
  const initial = closetList(input, owned).rows
  assert.deepEqual(
    initial.map((r) => r.status),
    ['owned', 'owned', 'ready', 'repeat', 'review', 'review', 'review'],
  )
  const revised = closetList(input, owned, {
    [initial[0].key]: { color: 'Blue' },
    [initial[3].key]: { color: 'Red', material: 'Cashmere' },
    [initial[4].key]: { basic: basic('tee') },
    [initial[5].key]: { color: 'Teal' },
    [initial[6].key]: { basic: basic('tee'), color: 'Blue' },
  }).rows
  assert.deepEqual(
    revised.map((r) => r.key),
    initial.map((r) => r.key),
  )
  assert.equal(new Set(revised.map((r) => r.key)).size, 7)
  assert.deepEqual(
    revised.map((r) => r.status),
    ['ready', 'owned', 'ready', 'ready', 'ready', 'ready', 'repeat'],
  )
  assert.equal(revised[2].piece?.name, 'Pink sweater')
  assert.equal(revised[3].piece?.name, 'Red sweater')
  assert.equal(revised[3].piece?.material, 'Cashmere')
  assert.equal(revised[4].piece?.name, 'Black T-shirt')
  assert.equal(revised[5].piece?.name, 'Teal sneakers')
  assert.deepEqual(owned, before)
})

test('product links use only validated path hints and stay in review', () => {
  const { rows } = closetList(
    '• https://shop.example/p/Navy-merino-wool-jumper?track=red-tee,blue-jeans&color=white#pink-shoes\nhttps://shop.example/red-white-shirt\nhttps://shop.example/blue-hoodie',
  )
  assert.equal(rows.length, 3)
  assert.ok(rows.every((r) => r.status === 'review' && r.reasons.includes('link')))
  assert.equal(rows[0].piece?.name, 'Navy sweater')
  assert.equal(rows[0].piece?.material, 'Merino wool')
  assert.equal(rows[1].color, undefined)
  assert.ok(rows[2].reasons.includes('approximate'))
  assert.doesNotMatch(JSON.stringify(rows), /shop\.example|track=|https:|pink-shoes/i)
})

test('addresses, order metadata, URL credentials and unknown prose cannot become wardrobe names', () => {
  const input = [
    'private-person-red-tee@example.com',
    'Order 46217 for Red tee',
    'Tracking blue jeans',
    'https://private:credentials@example.org/red-tee',
    'https://shop.example/orders/blue-jeans/123',
    'https://shop.example/p/123?tracking=red-tee&name=blue-jeans',
    'javascript:example/white-tee',
    'www.example.com/blue-jeans',
    'Leave my parcel at reception',
  ]
  const { rows } = closetList(input.join('\n'))
  assert.equal(rows.length, input.length)
  assert.ok(rows.every((r) => !r.piece && r.status === 'review'))
  assert.doesNotMatch(
    JSON.stringify(rows),
    /private|example|46217|tracking|parcel|credentials|reception/i,
  )
  const fixed = closetList(input[0], [], {
    [rows[0].key]: {
      basic: { ...basic('tee'), label: 'private' },
      color: 'Red',
      material: 'private note',
    },
  }).rows[0]
  assert.equal(fixed.piece?.name, 'Red T-shirt')
  assert.doesNotMatch(JSON.stringify(fixed), /private/)
})

test('limits reject a full batch without silently losing the final row', () => {
  assert.deepEqual(closetList(' \n ; , ').rows, [])
  const max = Array(closetListLimit).fill('Red tee').join(', ')
  assert.equal(closetList(max).rows.length, closetListLimit)
  assert.equal(closetList('red tee'.padEnd(closetTextLimit)).rows[0].status, 'ready')
  for (const text of [max + ' and blue jeans', 'red tee'.padEnd(closetTextLimit + 1)]) {
    const { rows, error } = closetList(text)
    assert.ok(error)
    assert.deepEqual(rows, [])
  }
})

test('catalog names round trip without guessing a fabric from the reference image', () => {
  for (const item of basicCatalog) {
    const name = basicName(item, item.color)
    const [candidate] = closetList(name).rows
    assert.equal(candidate.status, 'ready')
    assert.equal(candidate.piece?.name, name)
    assert.equal(candidate.piece?.material, '')
  }
})

test('multi-color quantities and nested URLs never split off another automatic choice', () => {
  const { rows } = closetList(
    'white tee and 2 black & white shirts; a green and gray jumper; https://shop.example/red-jacket?track=a,https://shop.example/blue-jeans',
  )
  assert.equal(rows.length, 4)
  assert.deepEqual(
    rows.map((r) => r.status),
    ['ready', 'review', 'review', 'review'],
  )
  assert.ok(rows[1].reasons.includes('quantity'))
  assert.equal(rows[1].color, undefined)
  assert.equal(rows[2].color, undefined)
  assert.equal(rows[3].piece?.name, 'Red jacket')
})

test('two words for the same shape name one garment', () => {
  const [row] = closetList('black turtleneck sweater').rows
  assert.equal(row.basic?.template, 'knit')
  assert.ok(!row.reasons.includes('ambiguous'))
})

test('a note in brackets or a brand with an ampersand stays with its piece', () => {
  const names = (text: string) => closetList(text).rows.map((r) => r.piece?.name)
  assert.deepEqual(names('Navy blazer (Zara, size M)\nCream trousers - H&M'), [
    'Navy blazer',
    'Cream trousers',
  ])
  assert.deepEqual(names('white tee & blue jeans'), ['White T-shirt', 'Blue jeans'])
  assert.deepEqual(names('balti marškinėliai ir mėlyni džinsai'), ['White T-shirt', 'Blue jeans'])
  // Fully understood words need no review. Anything else still does.
  const states = (text: string) => closetList(text).rows.map((r) => r.status)
  assert.deepEqual(states('juodos vilnonės kelnės, rotes Kleid'), ['ready', 'ready'])
  assert.deepEqual(states('juodos kelnės darbui, juoda balta suknelė'), ['review', 'review'])
})

test('a piece without an illustration says what to do instead', () => {
  const [row] = closetList('brown belt').rows
  assert.equal(row.message, 'No illustration of a belt yet. Add a photo of it later.')
})

test('a piece keeps the name the owner gave its type, whatever the picture shows', () => {
  const { rows } = closetList(
    'navy puffer jacket; black wool coat; black hoodie; black sweater; black leggings; pilkas džemperis; rotes pull',
  )
  assert.deepEqual(
    rows.map((r) => [r.piece?.name, r.status]),
    [
      ['Navy puffer jacket', 'ready'],
      ['Black coat', 'ready'],
      ['Black hoodie', 'ready'],
      ['Black sweater', 'ready'],
      ['Black leggings', 'ready'],
      ['Gray hoodie', 'ready'],
      // "Pull" is only a guess at another language.
      ['Red sweater', 'review'],
    ],
  )
  assert.equal(rows[2].message, 'Shown as the closest shape.')
  // Picking another type by hand replaces the word.
  const other = closetList('black hoodie', [], { [rows[2].key]: { basic: basic('shirt') } }).rows[0]
  assert.equal(other.piece?.name, 'Black shirt')
  // A sweater the owner has says nothing about a hoodie, but the same hoodie does.
  const owned = [{ ...basicPiece('knit', 'Black', 'mine') }]
  assert.equal(closetList('black hoodie', owned).rows[0].status, 'ready')
  owned[0].name = 'Black hoodie'
  assert.equal(closetList('black hoodie', owned).rows[0].status, 'owned')
})

test('a suit is listed as two pieces, and a linen shirt is not a second plain one', () => {
  assert.equal(
    closetList('gray suit', []).rows[0].message,
    'List the jacket and trousers as separate pieces.',
  )
  const { rows } = closetList('white shirt, white linen shirt', [])
  assert.deepEqual(
    rows.map((r) => [r.status, r.piece?.name, r.message]),
    [
      ['ready', 'White shirt', ''],
      ['ready', 'White linen shirt', ''],
    ],
  )
})

test('a price in the list is kept with its piece', () => {
  const read = (text: string) =>
    closetList(text).rows.map(({ piece, status }) => [piece?.name, piece?.paidCents, status])
  assert.deepEqual(read('white tee €20, blue jeans 39,99, red dress (35€), 2025 navy blazer'), [
    ['White T-shirt', 2000, 'ready'],
    ['Blue jeans', 3999, 'ready'],
    ['Red dress', 3500, 'ready'],
    ['Navy blazer', undefined, 'review'],
  ])
  // Sizes and other currencies are not euros.
  assert.deepEqual(
    closetList('white sneakers 42.5; black coat $50.00; blue jeans size 38.40').rows.map(
      (row) => row.piece?.paidCents,
    ),
    [undefined, undefined, undefined],
  )
})

test('denim without a color is taken as blue until another color is picked', () => {
  const [jeans, jacket, black, leather] = closetList(
    'jeans, denim jacket, black jeans, leather jacket',
  ).rows
  assert.equal(jeans.piece?.name, 'Blue jeans')
  assert.deepEqual(
    [jeans.status, jeans.message],
    ['ready', 'Assumed blue. Tap the pencil to change it.'],
  )
  assert.equal(jacket.piece?.name, 'Blue denim jacket')
  assert.equal(black.status, 'ready')
  assert.equal(leather.piece, undefined)
  const [gray] = closetList('jeans', [], { [jeans.key]: { color: 'Gray' } }).rows
  assert.deepEqual([gray.piece?.name, gray.message], ['Gray jeans', ''])
})

test('a jean jacket and a golfas are single pieces', () => {
  const names = closetList('black jean jacket, golfas juodas, blue jean').rows.map((r) => r.piece?.name)
  assert.deepEqual(names, ['Black denim jacket', 'Black turtleneck', 'Blue jeans'])
})

test('what was typed is shown beside its match, except links and private-looking text', () => {
  const { rows, typed } = closetList(
    'kimno, navy wool blazer, https://example.com/black-boots?ref=1, order 1234',
  )
  assert.deepEqual(typed, ['kimno', 'navy wool blazer', undefined, undefined])
  assert.doesNotMatch(JSON.stringify(rows), /kimno/)
})

test('a misspelled entry becomes a suggestion to check, never an automatic pick', () => {
  const { rows } = closetList('navy blazr, balck jeans, grey hodie, my plants')
  assert.deepEqual(
    rows.map((r) => r.piece?.name),
    ['Navy blazer', 'Black jeans', 'Gray hoodie', undefined],
  )
  assert.ok(rows.every((r) => r.status === 'review'))
  assert.equal(closetList('navy blazer').rows[0].status, 'ready')
})
