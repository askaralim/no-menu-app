import * as ImageManipulator from 'expo-image-manipulator'
import { Platform } from 'react-native'

export type PosterCaptureFormat = 'jpeg' | 'png'

export async function normalizePosterCapture(
  uri: string,
  width: number,
  height: number,
  format: PosterCaptureFormat,
): Promise<string> {
  if (Platform.OS !== 'ios') return uri

  const result = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width, height } }],
    {
      compress: 1,
      format: format === 'png'
        ? ImageManipulator.SaveFormat.PNG
        : ImageManipulator.SaveFormat.JPEG,
    },
  )
  return result.uri
}
