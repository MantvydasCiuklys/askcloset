import type { Capture } from './capture'
import type { Bounds } from './cropGeometry'

export type EdgeEditor = {
  cutout: string
  restore?: string
  isolation?: Bounds
}

// Manual mask editing is available on web. Native uses the existing crop tool.
export async function prepareEdges(source: Capture): Promise<EdgeEditor> {
  if (!source.cutout) throw new Error('Missing cutout')
  return { cutout: source.cutout }
}
export async function trimEdges(editor: EdgeEditor, cutout: string): Promise<EdgeEditor> {
  return { cutout, isolation: editor.isolation }
}
