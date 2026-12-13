import { Stack, useSegments } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import * as WebBrowser from 'expo-web-browser'
import * as SplashScreen from 'expo-splash-screen'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useFonts } from 'expo-font'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { KeyboardProvider } from 'react-native-keyboard-controller'
import { PaperProvider } from 'react-native-paper'
// ✅ OneSignal imports
import { LogLevel, OneSignal } from 'react-native-onesignal'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { Toaster } from 'sonner-native'
import { GoogleSignin } from '@react-native-google-signin/google-signin'
import { StyleSheet, View } from 'react-native'
import { QueryClientProvider } from '@tanstack/react-query'
import { PaystackProvider } from 'react-native-paystack-webview'

import { toastOptions } from '@/components/notification'
import { initStorage } from '@/utils/storage'
import { queryClient } from '@/services'
import AppStorage from '@/utils/storage'
import { useBoundStore } from '@/state'
import { STORE_KEYS } from '@/constants'
import { envConfig } from '@/utils/config'
import { pusherService } from '@/lib/pusher'
import useOneSignalPushNotification from '@/hooks/use-one-signal-push'

import '@/utils/task_manager'

SplashScreen.preventAutoHideAsync()

SplashScreen.setOptions({
  duration: 2000,
  fade: true,
})

export const unstable_settings = {
  anchor: '(tabs)',
  unmountOnBlur: true,
}

// import { RequestProvider } from './context/requestContext'

// WebBrowser.maybeCompleteAuthSession()

// const tokenCache = {
//   async getToken(key) {
//     return SecureStore.getItemAsync(key)
//   },
//   async saveToken(key, value) {
//     return SecureStore.setItemAsync(key, value)
//   },
// }

GoogleSignin.configure({
  webClientId: envConfig.googleSigninWebClientId,
  iosClientId: envConfig.googleSigninIosClientId,
  offlineAccess: true,
})

const lightStatusRoutes = ['', '(tabs)/home']

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
})

const InitialLayout = () => {
  const [fontLoaded] = useFonts({
    dmSansRegular: require('@/assets/fonts/DM_Sans/DMSans-Regular.ttf'),
    dmSansMedium: require('@/assets/fonts/DM_Sans/DMSans-Medium.ttf'),
    dmSansSemiBold: require('@/assets/fonts/DM_Sans/DMSans-SemiBold.ttf'),
    dmSansBold: require('@/assets/fonts/DM_Sans/DMSans-Bold.ttf'),
    // TwemojiMozilla: require('../node_modules/rn-country-select/lib/assets/fonts/TwemojiMozilla.woff2'),
  })

  const [appIsReady, setAppIsReady] = useState(false)

  const segments = useSegments() as string[]
  const pathname = segments.join('/')
  const storage = useRef(new AppStorage()).current

  useOneSignalPushNotification()

  const token = storage.getItem(STORE_KEYS.token)
  const isAuthenticated = useBoundStore((state) => state.isAuthenticated)

  const isInSession = isAuthenticated || !!token

  const isReady = appIsReady && fontLoaded

  useEffect(() => {
    pusherService.init()
  }, [])

  useEffect(() => {
    async function prepare() {
      try {
        await initStorage()
        await new Promise((resolve) => setTimeout(resolve, 2500))
      } catch (err) {
        console.warn(err)
      } finally {
        setAppIsReady(true)
      }
    }

    prepare()
  }, [])

  const onLayoutRootView = useCallback(async () => {
    if (isReady) {
      await SplashScreen.hideAsync()
    }
  }, [isReady])

  if (!isReady) {
    return null
  }

  return (
    <View style={styles.container} onLayout={onLayoutRootView}>
      <StatusBar
        style={lightStatusRoutes.includes(pathname) ? 'light' : 'dark'}
      />
      <Stack screenOptions={{ headerShown: false }} initialRouteName="index">
        <Stack.Screen name="index" />
        <Stack.Protected guard={!isAuthenticated}>
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(onboarding)" />
        </Stack.Protected>
        <Stack.Protected guard={isInSession}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="(profile)" />
          <Stack.Screen name="(requests)" />
          <Stack.Screen name="(search)" />
        </Stack.Protected>
      </Stack>
    </View>
  )
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <PaperProvider>
            <KeyboardProvider>
              <PaystackProvider
                publicKey={envConfig.paystackPubKey || ''}
                defaultChannels={[
                  'card',
                  'bank',
                  'ussd',
                  'qr',
                  'mobile_money',
                  'bank_transfer',
                ]}
              >
                <InitialLayout />
              </PaystackProvider>
              <Toaster toastOptions={toastOptions} />
            </KeyboardProvider>
          </PaperProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}
