import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRevisions } from '../src/revisions.ts'

const quote = (id: string) => '"' + id + '"'

// The server's rule: accept the known revision, or one the client picked itself.
function server() {
  let current: string | undefined
  return {
    current: () => current,
    put(headers: Record<string, string>) {
      const own = (headers['X-Own-Revisions'] ?? '').split(',')
      const known = current && (headers['If-Match'] === quote(current) || own.includes(current))
      if (current ? !known : headers['If-Match']) return
      current = headers['X-Revision']
      return quote(current)
    },
  }
}

function device(name: string) {
  let n = 0
  return createRevisions(() => name + ++n)
}

test('a save after a lost reply is not mistaken for another device', () => {
  const cloud = server()
  const phone = device('phone')
  phone.pack('first')
  cloud.put(phone.request().headers) // The first save arrives. Its reply does not.
  phone.pack('second')
  cloud.put(phone.request().headers)
  phone.pack('third')
  const save = phone.request()
  const reply = cloud.put(save.headers)
  assert.equal(reply, '"phone3"')
  save.saved(reply!)
  phone.pack('fourth')
  assert.deepEqual(phone.request().headers, {
    'If-Match': '"phone3"',
    'X-Revision': 'phone4',
    'X-Own-Revisions': 'phone4',
  })
})

test('an edit from another device is still a conflict', () => {
  const cloud = server()
  const phone = device('phone')
  phone.pack('first')
  cloud.put(phone.request().headers)
  const laptop = device('laptop')
  laptop.adopt(quote(cloud.current()!))
  laptop.pack('laptop edit')
  assert.ok(cloud.put(laptop.request().headers))
  phone.pack('second')
  assert.equal(cloud.put(phone.request().headers), undefined)
  assert.equal(cloud.current(), 'laptop1')
})

test('a stored edit keeps its revisions across a restart and a late reply', () => {
  const phone = device('phone')
  phone.adopt('"base"')
  phone.pack('first')
  const save = phone.request()
  const stored = phone.pack('second')
  const reopened = device('later')
  assert.equal(reopened.unpack(stored, false), 'second')
  assert.equal(reopened.base(), null)
  assert.equal(reopened.unpack(stored, true), 'second')
  assert.deepEqual(reopened.request().headers, {
    'If-Match': '"base"',
    'X-Revision': 'phone2',
    'X-Own-Revisions': 'phone1,phone2',
  })
  save.saved('"phone1"')
  assert.equal(phone.request().headers['X-Own-Revisions'], 'phone2')
})

test('edits stored before revisions were chosen still open, and broken ones do not', () => {
  const phone = device('phone')
  assert.equal(phone.unpack('{"revision":"\\"a\\"","snapshot":"{}"}', true), '{}')
  assert.deepEqual(phone.request().headers, { 'If-Match': '"a"' })
  for (const broken of [
    '{}',
    '{"revision":"","snapshot":"{}"}',
    '{"revision":null,"tried":[1],"snapshot":""}',
  ])
    assert.throws(() => phone.unpack(broken, true))
})

test('the starting copy is used only with the revision it belongs to', () => {
  const phone = device('phone')
  phone.adopt('"a"', '{"name":"A"}')
  const edit = phone.pack('mine')
  const copy = phone.packCopy()!
  const reopened = device('later')
  reopened.unpack(edit, true)
  reopened.unpackCopy(copy)
  assert.equal(reopened.copy(), '{"name":"A"}')
  reopened.adopt('"b"')
  reopened.unpackCopy(copy)
  assert.equal(reopened.copy(), undefined)
  for (const broken of [null, '', '{', '[]']) assert.doesNotThrow(() => reopened.unpackCopy(broken))
  const save = phone.request()
  save.saved('"c"', 'mine')
  assert.equal(phone.copy(), 'mine')
})
