import type { PhotoPicker } from './pickerRecovery'

// Preserve the synchronous user gesture on web. Only Android has a second
// delivery path for selections interrupted by Activity destruction.
export const photoPicker: PhotoPicker = {
  launch: (_, open) => open(),
  recover: async () => undefined,
}
