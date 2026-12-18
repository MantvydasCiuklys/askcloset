import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  DirectionalLight,
  DoubleSide,
  FrontSide,
  Group,
  HemisphereLight,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  Texture,
  Vector3,
  WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { GarmentModel } from './garmentModel'
import { observeSpinExport } from './spinSession'

// A soft oval under the hem, generated once. No external environment map
// or additional WebGL context is needed for the light or shadow.
function floorShadow() {
  const width = 96,
    height = 32
  const pixels = new Uint8Array(width * height * 4).fill(255)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const r2 = (((x + 0.5) * 2) / width - 1) ** 2 + (((y + 0.5) * 2) / height - 1) ** 2
      pixels[(y * width + x) * 4 + 3] = 255 * Math.max(0, 1 - r2) ** 3
    }
  }
  const map = new DataTexture(pixels, width, height)
  map.magFilter = map.minFilter = LinearFilter
  map.needsUpdate = true
  return new Mesh(
    new PlaneGeometry(),
    new MeshBasicMaterial({ color: 0x50444c, transparent: true, depthWrite: false, map }),
  )
}

export type Placement = { x: number; y: number; scale: number; angle: number }

type StageEvents = {
  ready: () => void
  interacted: () => void
  spinning: (value: boolean) => void
  failed: () => void
}

type Subject = { model: GarmentModel; image: ImageBitmap | HTMLImageElement }

function garmentScene({ model, image }: Subject) {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(model.positions, 3))
  geometry.setAttribute('normal', new BufferAttribute(model.normals, 3))
  geometry.setAttribute('uv', new BufferAttribute(model.uv, 2))
  geometry.setIndex(new BufferAttribute(model.indices, 1))
  geometry.computeBoundingBox()
  const bounds = geometry.boundingBox!
  const size = bounds.getSize(new Vector3())
  if (!size.x || !size.y) throw new Error('Empty garment')
  const map = new Texture(image)
  // glTF's UV origin is at the top of the atlas.
  map.flipY = false
  map.colorSpace = SRGBColorSpace
  map.minFilter = LinearFilter
  map.generateMipmaps = false
  map.needsUpdate = true
  const garment = new Mesh(
    geometry,
    new MeshStandardMaterial({
      map,
      roughness: model.roughness,
      metalness: 0,
      side: model.doubleSided ? DoubleSide : FrontSide,
    }),
  )
  // Keep the uploaded bytes unchanged for downloading.
  bounds.getCenter(garment.position).negate()
  const scene = new Scene()
  const shadow = floorShadow()
  const lights = new Group()
  const key = new DirectionalLight(0xfffcf8, 1.05)
  key.position.set(-2, 3, 4)
  const fill = new DirectionalLight(0xf6f7ff, 0.55)
  fill.position.set(3, 0.2, 2)
  lights.add(key, fill)
  scene.add(garment, shadow, lights, new HemisphereLight(0xfffefa, 0xe9e6ef, 2.2))

  const camera = new PerspectiveCamera(26, 1, 0.01, 50)
  let fit = 0

  // Each mesh has its own unit scale. Share the rotation and the zoom
  // fraction, but frame each bounding box independently in its viewport.
  function resize(aspect: number) {
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    const span = Math.max(size.y, Math.hypot(size.x, size.z) / aspect)
    const closest = size.length() * 0.55
    fit = Math.max(closest, (span * 0.58) / Math.tan((camera.fov * Math.PI) / 360) + size.z / 2)
    return closest / fit
  }

  function draw(
    renderer: WebGLRenderer,
    pose: PerspectiveCamera,
    yaw: number,
    elevation: number,
    placement?: Placement,
  ) {
    shadow.visible = !placement
    if (placement) {
      // Move the projected model within the camera image, independently
      // of the viewing angle. This is screen space, with no physical scale.
      const { x, y, scale, angle } = placement
      camera.position.set(Math.sin(angle) * fit, 0, Math.cos(angle) * fit)
      camera.lookAt(0, 0, 0)
      camera.zoom = scale
      const w = camera.aspect
      camera.setViewOffset(w, 1, -x * w, -y, w, 1)
    } else {
      if (camera.view?.enabled) {
        camera.zoom = 1
        camera.clearViewOffset()
      }
      camera.position.copy(pose.position).multiplyScalar(fit)
      camera.quaternion.copy(pose.quaternion)
    }
    // Keep the studio lights facing the camera as the user turns the piece.
    lights.quaternion.copy(camera.quaternion)
    shadow.quaternion.copy(camera.quaternion)
    const span = Math.hypot(size.x * Math.cos(yaw), size.z * Math.sin(yaw))
    // At an angle the nearest cuff can project below the center of the hem.
    // Place the soft shadow just below the lower of the two projected edges.
    const depth = Math.hypot(size.x * Math.sin(yaw), size.z * Math.cos(yaw)) / 2
    const vertical = Math.cos(elevation),
      tilt = Math.sin(elevation)
    const distance = camera.position.length()
    const hem = (z: number) =>
      (((size.y / 2) * vertical + z * tilt) * distance) / (distance + (size.y / 2) * tilt - z * vertical)
    const floor = Math.max(hem(depth), hem(-depth)) + size.y * 0.01
    shadow.position.set(0, -floor, 0).applyQuaternion(camera.quaternion)
    shadow.scale.set(span * 1.18, size.y * 0.1, 1)
    shadow.material.opacity = 0.2 * vertical ** 16
    renderer.render(scene, camera)
  }

  return {
    resize,
    draw,
    dispose() {
      geometry.dispose()
      map.dispose()
      garment.material.dispose()
      shadow.geometry.dispose()
      shadow.material.map?.dispose()
      shadow.material.dispose()
    },
  }
}

export function garmentStage(
  canvas: HTMLCanvasElement,
  context: WebGL2RenderingContext,
  primary: Subject,
  events: StageEvents,
  secondary?: Subject,
) {
  const views = [garmentScene(primary)]
  if (secondary) views.push(garmentScene(secondary))
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  // Clear once across both viewports. Set transparent black explicitly
  // before the first manual clear so the canvas shows the studio backdrop.
  renderer.setClearColor(0x000000, 0)
  renderer.autoClear = false
  // Orbit controls operate on a unit-radius camera shared by both views.
  const pose = new PerspectiveCamera()
  pose.position.z = 1
  const handlers = new AbortController()
  const { signal } = handlers
  // Let ordinary scrolling reach the sheet until the canvas has focus.
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!e.ctrlKey && document.activeElement !== canvas) e.stopImmediatePropagation()
    },
    { signal },
  )
  const controls = new OrbitControls(pose, canvas)
  // OrbitControls sets touch-action to none on connection. A regular
  // vertical swipe should still scroll the sheet around an inline view.
  canvas.style.touchAction = 'pan-y'
  controls.enablePan = false
  controls.cursorStyle = 'grab'
  controls.rotateSpeed = 0.7
  controls.zoomSpeed = 1.4
  controls.minPolarAngle = 0.18
  controls.maxPolarAngle = Math.PI - 0.18
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  let visible = typeof IntersectionObserver === 'undefined'
  let exporting = false
  let pendingResize = false
  let started = false
  let frame = 0
  let last = 0
  let width = 0
  let height = 0
  let viewport = 0
  let placement: Placement | undefined

  function schedule() {
    if (!signal.aborted && !frame && visible && !document.hidden && !exporting && viewport > 0)
      frame = requestAnimationFrame(draw)
  }
  function draw(time: number) {
    frame = 0
    if (signal.aborted || !visible || document.hidden || exporting) return
    if (controls.autoRotate) {
      controls.update(last ? Math.min((time - last) / 1000, 0.08) : 0)
      last = time
    }
    const yaw = controls.getAzimuthalAngle()
    const elevation = Math.PI / 2 - controls.getPolarAngle()
    try {
      renderer.clear()
      if (secondary) renderer.setScissorTest(true)
      for (const [i, view] of views.entries()) {
        const x = i === 0 ? 0 : width - viewport
        renderer.setViewport(x, 0, viewport, height)
        if (secondary) renderer.setScissor(x, 0, viewport, height)
        view.draw(renderer, pose, yaw, elevation, placement)
      }
      if (secondary) renderer.setScissorTest(false)
    } catch {
      events.failed()
      return
    }
    if (!started) {
      started = true
      events.ready()
    }
    if (controls.autoRotate) schedule()
  }
  function visibility() {
    last = 0
    if (!visible || document.hidden || exporting) {
      cancelAnimationFrame(frame)
      frame = 0
    } else schedule()
  }
  function resize() {
    // Resizing clears WebGL's presented frame. Retain the last good view
    // behind the sheet and apply any orientation change when it closes.
    pendingResize = exporting
    if (pendingResize) return
    width = canvas.clientWidth
    height = canvas.clientHeight
    if (!width || !height) return
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height, false)
    viewport = secondary ? Math.max(1, Math.floor((width - 8) / 2)) : width
    // Keep the eye outside both garments even when zoomed in side-on.
    controls.minDistance = Math.max(0.4, ...views.map((view) => view.resize(viewport / height)))
    controls.maxDistance = 1.45
    controls.update(0)
    schedule()
  }
  function spin(value: boolean) {
    if (controls.autoRotate === value) return
    controls.autoRotate = value
    controls.autoRotateSpeed = reduced.matches ? 1.8 : 4
    last = 0
    events.spinning(value)
    schedule()
  }
  function manual() {
    spin(false)
    events.interacted()
  }
  function reset() {
    manual()
    controls.reset()
  }
  function face(angle: number) {
    manual()
    pose.position.set(Math.sin(angle), 0, Math.cos(angle))
    controls.update(0)
    schedule()
  }
  function zoom(inward: boolean) {
    manual()
    if (inward) controls.dollyIn(0.82)
    else controls.dollyOut(0.82)
  }
  const keys: Record<string, () => void> = {
    ArrowLeft: () => controls.rotateLeft(-Math.PI / 8),
    ArrowRight: () => controls.rotateLeft(Math.PI / 8),
    ArrowUp: () => controls.rotateUp(-Math.PI / 12),
    ArrowDown: () => controls.rotateUp(Math.PI / 12),
    '+': () => zoom(true),
    '=': () => zoom(true),
    '-': () => zoom(false),
    Home: reset,
    '0': reset,
  }
  canvas.addEventListener(
    'keydown',
    (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || !Object.hasOwn(keys, event.key)) return
      event.preventDefault()
      manual()
      keys[event.key]()
    },
    { signal },
  )
  controls.addEventListener('start', manual)
  controls.addEventListener('change', schedule)
  reduced.addEventListener('change', () => spin(false), { signal })
  document.addEventListener('visibilitychange', visibility, { signal })
  const unsubscribe = observeSpinExport((paused) => {
    exporting = paused
    if (!paused && pendingResize) resize()
    visibility()
  })
  const observer =
    typeof IntersectionObserver !== 'undefined' &&
    new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].isIntersecting
      visibility()
    })
  if (observer) observer.observe(canvas)
  const layout = new ResizeObserver(resize)
  layout.observe(canvas)
  resize()
  return {
    spin,
    reset,
    face,
    place(next?: Placement) {
      if (!placement && next) manual()
      controls.enabled = !next
      placement = next
      schedule()
    },
    angle: () => controls.getAzimuthalAngle(),
    zoom,
    dispose() {
      handlers.abort()
      unsubscribe()
      cancelAnimationFrame(frame)
      layout.disconnect()
      if (observer) observer.disconnect()
      controls.dispose()
      views.forEach((view) => view.dispose())
      renderer.dispose()
    },
  }
}

export type GarmentStage = ReturnType<typeof garmentStage>

// Use a separate opaque buffer for an export. The viewer keeps its own
// zoom, background and pose. Both scenes share the same framing and lights.
export function spinContext(canvas: HTMLCanvasElement | OffscreenCanvas) {
  const context = canvas.getContext('webgl2', {
    alpha: false,
    antialias: true,
    preserveDrawingBuffer: true,
  })
  if (!context) throw new Error('3D graphics unavailable')
  return context
}

export function spinRenderer(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  subject: Subject,
  context = spinContext(canvas),
) {
  const renderer = new WebGLRenderer({ canvas, context, antialias: true })
  const release = () => {
    renderer.dispose()
    renderer.forceContextLoss()
  }
  try {
    renderer.setClearColor(0xf7f5f2, 1)
    renderer.setSize(canvas.width, canvas.height, false)
    const scene = garmentScene(subject)
    scene.resize(1)
    const camera = new PerspectiveCamera()
    return {
      draw(yaw: number) {
        if (context.isContextLost()) throw new Error('Interrupted render')
        camera.position.set(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(1.05)
        camera.lookAt(0, 0, 0)
        scene.draw(renderer, camera, yaw, 0)
      },
      dispose() {
        scene.dispose()
        release()
      },
    }
  } catch (error) {
    release()
    throw error
  }
}
