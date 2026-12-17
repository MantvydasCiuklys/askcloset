import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { scheduleTurnCue } from '../src/guidedTimer.ts'
import { liveSampler } from '../src/videoFrames.ts'

// Model delayed browser timers separately from actual video presentations.
function clock(t: TestContext) {
  let now = 0
  let next = 0
  const timers = new Map<number, { at: number; run: () => void }>()
  let frame: (() => void) | undefined
  t.mock.method(performance, 'now', () => now)
  t.mock.method(globalThis, 'setTimeout', (run: () => void, delay: number) => {
    timers.set(++next, { at: now + delay, run })
    return next
  })
  t.mock.method(globalThis, 'clearTimeout', (id: number) => timers.delete(id))
  const video = {
    requestVideoFrameCallback(run: () => void) {
      frame = run
      return ++next
    },
    cancelVideoFrameCallback() {
      frame = undefined
    },
  } as unknown as HTMLVideoElement
  function at(ms: number, present = false) {
    now = ms
    if (present) frame?.()
  }
  return { video, at, timers }
}

test('camera presentations keep one cue on time when the browser timer falls behind', (t) => {
  const { video, at, timers } = clock(t)
  const buffers: number[] = []
  const cues: number[] = []
  scheduleTurnCue(
    video,
    1000,
    () => buffers.push(performance.now()),
    () => cues.push(performance.now()),
  )
  const [delayed] = timers.values()
  for (const ms of [200, 600, 700, 915, 990, 1010]) at(ms, true)
  assert.deepEqual(buffers, [600, 915])
  assert.equal(timers.size, 0)
  at(1600, true)
  delayed.run()
  assert.deepEqual(cues, [1010])
})

test('cancelling a guided capture invalidates timer and camera callbacks', (t) => {
  const { video, at, timers } = clock(t)
  const cancel = scheduleTurnCue(
    video,
    1000,
    () => assert.fail('buffered after cancel'),
    () => assert.fail('captured after cancel'),
  )
  const [delayed] = timers.values()
  cancel()
  at(580, true)
  at(1000, true)
  delayed.run()
  assert.equal(timers.size, 0)
})

test('timer fallback keeps the closer real frame and rejects a missed or frozen view', (t) => {
  const { at, timers } = clock(t)
  let painted = 0
  let presented = 1
  const video = {
    videoWidth: 480,
    videoHeight: 480,
    readyState: 4,
    get currentTime() {
      return performance.now() / 1000
    },
    getVideoPlaybackQuality: () => ({ totalVideoFrames: presented }),
  } as HTMLVideoElement
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({
      drawImage() {
        painted = presented
      },
    }),
    toDataURL: () => 'data:image/jpeg;base64,' + painted,
  }
  const original = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => canvas },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'document', original)
    else Reflect.deleteProperty(globalThis, 'document')
  })
  const sampler = liveSampler(video)
  sampler.take(0)
  const captured: string[] = []
  scheduleTurnCue(
    video,
    1000,
    () => sampler.buffer(1000),
    () => captured.push(sampler.take(1000)),
  )
  const [early, closer, cue] = [...timers.values()].sort((a, b) => a.at - b.at)
  at(early.at)
  presented = 2
  early.run()
  at(closer.at)
  presented = 3
  closer.run()
  at(1610)
  presented = 4
  cue.run()
  assert.deepEqual(captured, ['data:image/jpeg;base64,3'])
  at(2000)
  assert.equal(sampler.take(2000), 'data:image/jpeg;base64,4')
  at(3000)
  assert.throws(() => sampler.take(3000), /camera paused/)
  presented = 5
  at(3630)
  assert.throws(() => sampler.take(3000), /missed part/)
  sampler.close()
  assert.deepEqual([canvas.width, canvas.height], [0, 0])
})
