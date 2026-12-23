import { Share } from 'react-native'

export async function shareText(message: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    await Share.share({ message })
    return 'shared'
  } catch {
    return 'failed'
  }
}
