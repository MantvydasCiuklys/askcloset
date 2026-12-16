// This viewer only reads AskCloset's self-contained glTF 2.0 garments. It
// doesn't instantiate a scene loader, follow links or resolve other assets.
function check(test: unknown): asserts test {
  if (!test) throw new Error('Unsupported garment model')
}

function object(value: unknown) {
  check(value && typeof value === 'object' && !Array.isArray(value))
  return value as Record<string, unknown>
}

function records(value: unknown, length = 1) {
  check(Array.isArray(value) && value.length === length)
  return value.map(object)
}

function integer(n: unknown, max: number) {
  check(typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max)
  return n
}

// Bound the decoded atlas before handing compressed bytes to the browser.
function jpegAtlas(bytes: Uint8Array) {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  check(data.getUint16(0) === 0xffd8)
  let at = 2
  while (at + 4 <= bytes.length) {
    check(bytes[at++] === 0xff)
    while (bytes[at] === 0xff) at++
    const marker = bytes[at++]
    const length = data.getUint16(at)
    check(length >= 2 && at + length <= bytes.length && marker !== 0xda)
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      check(length >= 8)
      const height = data.getUint16(at + 3)
      const width = data.getUint16(at + 5)
      check(height > 0 && height <= 2048 && width > 0 && width <= 2048)
      return new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' })
    }
    at += length
  }
  throw new Error('Missing garment texture')
}

export function readGarmentModel(input: Uint8Array) {
  check(input.byteLength >= 128 && input.byteLength <= 5 * 1024 * 1024)
  // A caller can pass a subarray with a non-aligned start.
  const bytes = input.byteOffset % 4 ? new Uint8Array(input) : input
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u32 = (at: number) => data.getUint32(at, true)
  check(u32(0) === 0x46546c67 && u32(4) === 2 && u32(8) === bytes.length)
  const jsonLength = u32(12)
  check(u32(16) === 0x4e4f534a && jsonLength % 4 === 0 && jsonLength <= 65536)
  const binStart = 28 + jsonLength
  check(binStart <= bytes.length && u32(binStart - 4) === 0x004e4942)
  const binLength = u32(binStart - 8)
  check(binLength % 4 === 0 && binLength + binStart === bytes.length)
  const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(20, 20 + jsonLength))
  const doc = object(
    JSON.parse(json, (key, value) => {
      check(!/^(uri|extensions|extensionsUsed|extensionsRequired|sparse|skins|animations)$/i.test(key))
      return value
    }),
  )
  check(object(doc.asset).version === '2.0' && (doc.scene ?? 0) === 0)
  const nodes = records(doc.scenes)[0].nodes
  check(Array.isArray(nodes) && nodes.length === 1 && nodes[0] === 0)
  const [node] = records(doc.nodes)
  check(node.mesh === 0 && Object.keys(node).every((key) => key === 'name' || key === 'mesh'))
  const [primitive] = records(records(doc.meshes)[0].primitives)
  check((primitive.mode ?? 4) === 4 && primitive.material === 0 && !primitive.targets)
  const attributes = object(primitive.attributes)
  check(Object.keys(attributes).length === 3)

  const size = integer(records(doc.buffers)[0].byteLength, binLength)
  check(binLength - size <= 3)
  const views = records(doc.bufferViews, 5).map((view) => {
    check(view.buffer === 0 && view.byteStride === undefined)
    const offset = integer(view.byteOffset ?? 0, size)
    const length = integer(view.byteLength, size - offset)
    check(offset % 4 === 0 && length > 0)
    return bytes.subarray(binStart + offset, binStart + offset + length)
  })
  const sorted = [...views].sort((a, b) => a.byteOffset - b.byteOffset)
  for (let i = 1; i < sorted.length; i++)
    check(sorted[i - 1].byteOffset + sorted[i - 1].length <= sorted[i].byteOffset)

  const used = new Set<number>()
  function viewAt(index: unknown) {
    const i = integer(index, views.length - 1)
    check(!used.has(i))
    used.add(i)
    return views[i]
  }
  const accessors = records(doc.accessors, 4)
  function attribute(index: unknown, components: 1 | 2 | 3) {
    const entry = accessors[integer(index, 3)]
    check(!entry.normalized && (entry.byteOffset ?? 0) === 0)
    check(entry.componentType === (components === 1 ? 5123 : 5126))
    check(entry.type === (components === 1 ? 'SCALAR' : 'VEC' + components))
    const count = integer(entry.count, components === 1 ? 500000 : 65535)
    const view = viewAt(entry.bufferView)
    check(count >= 3 && view.length === count * components * (components === 1 ? 2 : 4))
    return view
  }
  function floats(index: unknown, components: 2 | 3) {
    const view = attribute(index, components)
    const values = new Float32Array(view.buffer, view.byteOffset, view.length / 4)
    for (const value of values) check(Number.isFinite(value) && Math.abs(value) <= 2)
    return values
  }
  const positions = floats(attributes.POSITION, 3)
  const normals = floats(attributes.NORMAL, 3)
  const uv = floats(attributes.TEXCOORD_0, 2)
  const vertices = positions.length / 3
  check(normals.length === positions.length && uv.length === vertices * 2)
  for (let i = 0; i < normals.length; i += 3) {
    const lengthSq = normals[i] ** 2 + normals[i + 1] ** 2 + normals[i + 2] ** 2
    check(Math.abs(lengthSq - 1) < 0.001)
  }
  for (const coordinate of uv) check(coordinate >= 0 && coordinate <= 1)
  const index = attribute(primitive.indices, 1)
  const indices = new Uint16Array(index.buffer, index.byteOffset, index.length / 2)
  check(indices.length % 3 === 0)
  for (const id of indices) check(id < vertices)

  const [material] = records(doc.materials)
  const pbr = object(material.pbrMetallicRoughness)
  const roughness = pbr.roughnessFactor ?? 1
  check(pbr.metallicFactor === 0 && typeof roughness === 'number' && roughness >= 0 && roughness <= 1)
  const color = object(pbr.baseColorTexture)
  check(color.index === 0 && (color.texCoord ?? 0) === 0)
  const [tex] = records(doc.textures)
  check(tex.sampler === 0 && tex.source === 0)
  const [sampler] = records(doc.samplers)
  check(sampler.wrapS === 33071 && sampler.wrapT === 33071)
  const [image] = records(doc.images)
  check(image.mimeType === 'image/jpeg')
  const atlas = jpegAtlas(viewAt(image.bufferView))
  return {
    positions,
    normals,
    uv,
    indices,
    atlas,
    roughness,
    doubleSided: material.doubleSided === true,
  }
}

export type GarmentModel = ReturnType<typeof readGarmentModel>

export async function decodeAtlas(blob: Blob) {
  if (typeof createImageBitmap === 'function') return createImageBitmap(blob)
  const url = URL.createObjectURL(blob)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return image
  } finally {
    URL.revokeObjectURL(url)
  }
}
