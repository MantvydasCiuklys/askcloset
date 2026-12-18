import { File, Paths } from 'expo-file-system'

// Both Expo modules generate UUID filenames. Match just the returned file,
// directly inside that module's cache directory. Never walk the cache.
const photoName = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.[a-z0-9]{1,12}$/i

function cachedPhoto(uri: string, source: 'ImagePicker' | 'ImageManipulator') {
  try {
    const cache = Paths.cache.uri.replace(/\/$/, '')
    if (!cache.startsWith('file:///')) return
    const folder = cache + '/' + source + '/'
    if (!uri.startsWith(folder) || !photoName.test(uri.slice(folder.length))) return
    const file = new File(uri)
    if (file.exists) return file
  } catch {
    // The file must still be available to this installation.
  }
}

export function isPickerPhoto(uri: string) {
  return !!cachedPhoto(uri, 'ImagePicker')
}

export function releasePhoto(uri: string, source: 'ImagePicker' | 'ImageManipulator') {
  try {
    cachedPhoto(uri, source)?.delete()
  } catch {
    // The OS can evict a cache file first. Cleanup must not break an import.
  }
}
