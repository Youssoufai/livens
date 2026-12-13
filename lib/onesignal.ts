import { OneSignal } from 'react-native-onesignal'

export const getPushSubscriptionId = async (): Promise<string | null> => {
  const alreadyGranted = await OneSignal.Notifications.getPermissionAsync()

  const isGranted =
    alreadyGranted || (await OneSignal.Notifications.requestPermission(true))

  if (!isGranted) return null

  return OneSignal.User.pushSubscription.getIdAsync()
}
