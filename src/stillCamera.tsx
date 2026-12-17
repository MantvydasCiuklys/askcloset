import * as ImagePicker from 'expo-image-picker'

export async function takeStillPhoto(signal?: AbortSignal): Promise<ImagePicker.ImagePickerResult> {
  if (signal?.aborted) return { canceled: true, assets: null }
  return ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    quality: 1,
    cameraType: ImagePicker.CameraType.back,
  })
}

export function StillCamera() {
  return null
}
