import { StyleSheet, View } from 'react-native'
import { useEffect, useRef, useState } from 'react'
import { Divider } from 'react-native-paper'
import { useRouter } from 'expo-router'
import { LogOut, UserRoundX } from 'lucide-react-native'

import { ThemedView } from '@/components/themed-view'
import ProfileHeader from '@/modules/profile/components/user-profile-header'
import Tile from '@/modules/profile/components/tile'
import { PROFILE_DATA } from '@/modules/profile/profile.data'
import AccountTransaction from '@/modules/profile/components/account-transaction'
import ScrollView from '@/components/scrollview'
import Button from '@/components/ui/button'
import { useBoundStore } from '@/state'
import AppStorage from '@/utils/storage'
import { STORE_KEYS } from '@/constants'
import { COLORS } from '@/constants/theme'
import { AuthenticatedAPI } from '@/services'
import { registerForPushNoft } from '@/services/profile'
import { API_ENDPOINTS } from '@/constants/endpoints'
import { catchErr } from '@/utils/error-handlers'
import { showToastMessage } from '@/components/notification'
import BackgroundLocationDisclosure from '@/components/background-location-disclosure'
import { storePreference } from '@/modules/profile/profile.handlers'
import { sessionToken } from '@/utils/session-token'
import CloseAccount from '@/modules/account/components/close-account'
import {
  requestGeofencingPermissions,
  setupGeofencing,
  stopGeofencing,
} from '@/utils/task_manager'

const UserProfile = () => {
  const [isSwitchOn, setIsSwitchOn] = useState(false)
  const [isAutoLocationOn, setIsAutoLocationOn] = useState(false)
  const [isCloseAccountVisible, setIsCloseAccountVisible] = useState(false)
  const [isLocationDisclosureVisible, setIsLocationDisclosureVisible] =
    useState(false)

  const logout = useBoundStore((state) => state.logout)
  const user = useBoundStore((state) => state.user ?? null)

  const storage = useRef(new AppStorage()).current

  const router = useRouter()

  const handleLogout = () => {
    logout()
    sessionToken.clear()
    storage.removeItem(STORE_KEYS.token)
    storage.removeItem(STORE_KEYS.userId)

    router.replace('/(auth)/login' as any)
  }

  useEffect(() => {
    if (!user?.id) return
    const preferenceKey = `${STORE_KEYS.preference}_${user.id}`
    const storedPreference = storage.getItem<'string'>(preferenceKey)

    if (!storedPreference) {
      setIsSwitchOn(false)
      setIsAutoLocationOn(false)
      return
    }

    const preference = JSON.parse(storedPreference) as UserPreference
    const disclosureKey = `${STORE_KEYS.backgroundLocationDisclosure}_${user.id}`
    const hasDisclosureConsent = storage.getItem<'boolean'>(
      disclosureKey,
      'boolean'
    )

    setIsSwitchOn(!!preference['pushEnabled'])
    setIsAutoLocationOn(!!preference.autoLocation && !!hasDisclosureConsent)
    if (preference.autoLocation && !hasDisclosureConsent) {
      storePreference(
        storage,
        { key: 'autoLocation', value: false },
        user.id
      )
    }
  }, [user?.id, user?.device_token])

  const handleNotification = async (value: boolean) => {
    try {
      if (!user?.id) return

      if (value) {
        const registered = await registerForPushNoft(
          storage,
          API_ENDPOINTS.profile.notification,
          user.id
        )
        if (!registered) {
          storePreference(
            storage,
            { key: 'pushEnabled', value: false },
            user.id
          )
          setIsSwitchOn(false)
          return
        }
      }

      await AuthenticatedAPI.patch(API_ENDPOINTS.profile.toggle_notification, {
        enabled: value ? 1 : 0,
      })

      setIsSwitchOn(value)
      storePreference(storage, { key: 'pushEnabled', value }, user?.id)
      showToastMessage(
        value
          ? "You've subscribed for push notifications"
          : "You've unsubscribed for push notification",
        'success'
      )
    } catch (error) {
      if (value && user?.id) {
        storePreference(
          storage,
          { key: 'pushEnabled', value: false },
          user.id
        )
        setIsSwitchOn(false)
      }
      showToastMessage(
        catchErr(error).message ?? 'Something went wrong',
        'error'
      )
    }
  }

  const handleLocationAutoUpdate = async (value: boolean) => {
    try {
      if (!user?.id) return

      if (value) {
        setIsLocationDisclosureVisible(true)
        return
      }

      storePreference(storage, { key: 'autoLocation', value }, user.id)
      await stopGeofencing()
      setIsAutoLocationOn(false)
    } catch (error) {
      if (user?.id) {
        storePreference(storage, { key: 'autoLocation', value: false }, user.id)
      }
      setIsAutoLocationOn(false)
      const errMsg =
        catchErr(error).message ?? 'Failed to update location tracking'
      showToastMessage(errMsg, 'error')
    }
  }

  const handleLocationDisclosureAgree = async () => {
    if (!user?.id) return

    setIsLocationDisclosureVisible(false)

    try {
      const permissionsGranted = await requestGeofencingPermissions()
      if (!permissionsGranted) {
        storePreference(
          storage,
          { key: 'autoLocation', value: false },
          user.id
        )
        setIsAutoLocationOn(false)
        return
      }

      storage.setItem(
        `${STORE_KEYS.backgroundLocationDisclosure}_${user.id}`,
        true
      )
      storePreference(storage, { key: 'autoLocation', value: true }, user.id)
      const isTrackingEnabled = await setupGeofencing(user.id)
      setIsAutoLocationOn(isTrackingEnabled)
      if (!isTrackingEnabled) {
        storePreference(
          storage,
          { key: 'autoLocation', value: false },
          user.id
        )
      }
    } catch (error) {
      storePreference(storage, { key: 'autoLocation', value: false }, user.id)
      setIsAutoLocationOn(false)
      showToastMessage(
        catchErr(error).message ?? 'Failed to update location tracking',
        'error'
      )
    }
  }

  return (
    <ThemedView style={styles.container}>
      <ScrollView style={styles.scrollContent}>
        <ProfileHeader />
        <AccountTransaction />
        <Divider style={styles.divider} />
        <View style={styles.tileWrapper}>
          {PROFILE_DATA.map((item, index) => (
            <Tile
              key={item.title + index}
              title={item.title}
              description={item.description}
              icon={item.icon}
              link={item.link}
              isEnabled={
                item.title === 'Notifications'
                  ? isSwitchOn
                  : item.title === 'Auto-update location'
                    ? isAutoLocationOn
                    : undefined
              }
              onToggle={
                item.title === 'Notifications'
                  ? handleNotification
                  : item.title === 'Auto-update location'
                    ? handleLocationAutoUpdate
                    : undefined
              }
            />
          ))}
        </View>
        <View style={styles.buttonWrapper}>
          <Button
            label="Log out"
            icon={<LogOut size={24} color={COLORS.red[500]} />}
            alignIcon="right"
            labelColor="red-500"
            btnStyle={styles.logoutBtn}
            buttonColor="white"
            onPress={handleLogout}
          />
          <Button
            label="Close Account"
            icon={<UserRoundX size={24} color={COLORS.white} />}
            alignIcon="right"
            labelColor="white"
            buttonColor="red-500"
            onPress={() => setIsCloseAccountVisible(true)}
          />
        </View>
      </ScrollView>
      <CloseAccount
        visible={isCloseAccountVisible}
        onClose={() => setIsCloseAccountVisible(false)}
      />
      <BackgroundLocationDisclosure
        visible={isLocationDisclosureVisible}
        onAgree={handleLocationDisclosureAgree}
        onNotNow={() => setIsLocationDisclosureVisible(false)}
      />
    </ThemedView>
  )
}

const styles = StyleSheet.create({
  container: {
    paddingTop: 12,
  },
  scrollContent: {
    rowGap: 24,
    paddingBottom: 16,
  },
  divider: {
    backgroundColor: COLORS.grey[50],
    height: 1,
  },
  tileWrapper: {},
  logoutBtn: {
    borderWidth: 1,
    borderColor: '#CDCDCD',
  },
  buttonWrapper: {
    rowGap: 24,
  },
})

export default UserProfile
