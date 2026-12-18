import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { getEventListeners } from 'node:events'
import {
  spinFrames,
  spinFrame,
  spinRate,
  spinSeconds,
  holdSpinViewer,
  observeSpinExport,
} from '../src/spinSession.ts'
import { spinVideo } from '../src/spinVideo.ts'
import type { SpinUpdate } from '../src/spinVideoFrames.ts'

test('each export covers one complete six-second turn with no repeated end frame', () => {
  const frames = Array.from({ length: spinFrames }, (_, i) => spinFrame(i))
  assert.equal(spinFrames, 144)
  assert.equal(spinRate, 24)
  assert.equal(spinSeconds, 6)
  for (const [i, frame] of frames.entries()) {
    const next = frames[i + 1] ?? { time: spinSeconds, angle: -2 * Math.PI }
    assert.ok(Math.abs(frame.time + frame.duration - next.time) < 1e-10)
    assert.ok(Math.abs(frame.angle - next.angle - Math.PI / 72) < 1e-10)
  }
  assert.equal(frames[36].angle, -Math.PI / 2)
  assert.equal(frames[72].angle, -Math.PI)
  assert.equal(frames[108].angle, (-3 * Math.PI) / 2)
})

test('covered viewers stay idle until every export sheet closes, including late arrivals', () => {
  const first: boolean[] = []
  const second: boolean[] = []
  const unsubscribe = observeSpinExport((paused) => first.push(paused))
  const close = holdSpinViewer()
  const closeOther = holdSpinViewer()
  const unsubscribeOther = observeSpinExport((paused) => second.push(paused))
  close()
  close()
  unsubscribe()
  assert.deepEqual(first, [true])
  assert.deepEqual(second, [true])
  closeOther()
  unsubscribeOther()
  assert.deepEqual(first, [true])
  assert.deepEqual(second, [true, false])
})

// Run the public export entry with a real transfer and controllable worker
// messages. No actual camera, WebGL context, or external request is needed.
function environment(t: TestContext) {
  const timers = new Map<number, () => void>()
  let sequence = 0
  class Worker {
    onmessage?: (event: { data: SpinUpdate }) => void
    received?: Uint8Array
    terminated = false
    constructor() {
      current = this
    }
    postMessage(data: Uint8Array, transfer: ArrayBuffer[]) {
      this.received = structuredClone(data, { transfer })
    }
    send(data: SpinUpdate) {
      this.onmessage?.({ data })
    }
    terminate() {
      this.terminated = true
    }
  }
  let current: Worker
  const globals = {
    Worker,
    OffscreenCanvas: class {},
    window: {
      location: { href: 'http://localhost/' },
      clearTimeout: (id: number) => timers.delete(id),
      setTimeout: (run: () => void) => {
        timers.set(++sequence, run)
        return sequence
      },
    },
    document: {
      createElement: () => {
        throw new Error('Entered local fallback')
      },
    },
  }
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { value, configurable: true })
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous)
      else Reflect.deleteProperty(globalThis, key)
    })
  }
  const task = new AbortController()
  const updates: number[] = []
  const backing = new Uint8Array([99, 1, 2, 3, 98])
  const result = spinVideo(backing.subarray(1, 4), task.signal, (value) => updates.push(value))
  t.after(() => {
    assert.equal(current.terminated, true)
    assert.equal(timers.size, 0)
    assert.equal(getEventListeners(task.signal, 'abort').length, 0)
    assert.deepEqual(backing, new Uint8Array([99, 1, 2, 3, 98]))
  })
  return { worker: current!, updates, task, timers, result }
}

test('the worker receives only the selected model bytes and leaves the original downloadable', async (t) => {
  const { worker, result, updates } = environment(t)
  assert.deepEqual(worker.received, new Uint8Array([1, 2, 3]))
  assert.equal(worker.received?.buffer.byteLength, 3)
  const movie = { file: new Blob(['output'], { type: 'video/mp4' }), extension: 'mp4' } as const
  worker.send({ type: 'progress', percent: 35 })
  worker.send({ type: 'done', movie })
  assert.equal(await result, movie)
  assert.deepEqual(updates, [35])
})

test('abort during rendering discards queued progress and never retries on the main thread', async (t) => {
  const { worker, task, result, updates } = environment(t)
  worker.send({ type: 'progress', percent: 10 })
  task.abort()
  worker.send({ type: 'progress', percent: 80 })
  worker.send({ type: 'unavailable' })
  await assert.rejects(result, { name: 'AbortError' })
  assert.deepEqual(updates, [10])
})

test('worker startup failure can fall back to local rendering', async (t) => {
  const { worker, result } = environment(t)
  worker.send({ type: 'unavailable' })
  await assert.rejects(result, /Entered local fallback/)
})

test('closing as the worker declines prevents a second renderer from starting', async (t) => {
  const { worker, task, result } = environment(t)
  worker.send({ type: 'unavailable' })
  task.abort()
  await assert.rejects(result, { name: 'AbortError' })
})

test('a stalled export after progress ends without restarting the whole turn', async (t) => {
  const { worker, result, timers } = environment(t)
  worker.send({ type: 'progress', percent: 50 })
  assert.equal(timers.size, 1)
  for (const run of timers.values()) run()
  await assert.rejects(result, /interrupted/)
})
