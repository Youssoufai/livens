import { useRouter } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ImageBackground, StyleSheet, Text as RNText, View } from 'react-native'

import Text from '@/components/text'
import ParallaxScrollView from '@/components/parallax-scroll-view'
import { HOME_OPTIONS } from '@/modules/search/search.data'
import ActionRow from '@/components/action-row'
import { COLORS } from '@/constants/theme'
import { showToastMessage } from '@/components/notification'
import { catchErr } from '@/utils/error-handlers'
import SearchModal from '@/components/search-modal'
import BackgroundLocationDisclosure from '@/components/background-location-disclosure'
import { API_ENDPOINTS } from '@/constants/endpoints'
import { useBoundStore } from '@/state'
import { registerForPushNoft } from '@/services/profile'
import AppStorage from '@/utils/storage'
import { STORE_KEYS } from '@/constants'
import { Coordinates } from '@/services/services.type'
import { storePreference } from '@/modules/profile/profile.handlers'
import {
  requestGeofencingPermissions,
  setupGeofencing,
} from '@/utils/task_manager'

export default function SearchScreen() {
  const [searchQuery, setSearchQuery] = useState('')
  const [isLocationDisclosureVisible, setIsLocationDisclosureVisible] =
    useState(false)

  const router = useRouter()

  const userLatitude = useBoundStore((state) =>
    state.user?.latitude ? +state.user?.latitude : null
  )
  const userLongitude = useBoundStore((state) =>
    state.user?.longitude ? +state.user?.longitude : null
  )
  const userLocation = useBoundStore((state) => state.user?.location)
  const userId = useBoundStore((state) => state.user?.id)
  const getUser = useBoundStore((state) => state.getUser)

  const storage = useRef(new AppStorage()).current
  const hasSetCoords = useRef(false)

  const location = userLocation
    ?.slice(userLocation.lastIndexOf(',') + 1)
    .trimStart()

  useEffect(() => {
    ;(async () => {
      if (!userLocation) {
        await getUser()
      }
    })()
  }, [userLocation])

  useEffect(() => {
    if (
      !userId ||
      userLatitude == null ||
      userLongitude == null ||
      hasSetCoords.current
    ) {
      return
    }

    const coordinates: Coordinates = {
      latitude: userLatitude,
      longitude: userLongitude,
    }

    storage.setItem(
      `${STORE_KEYS.auto_location}_${userId}`,
      JSON.stringify(coordinates)
    )
    hasSetCoords.current = true
  }, [userId, userLatitude, userLongitude])

  useEffect(() => {
    let storedUserId = storage.getItem<'string'>(STORE_KEYS.userId)

    if (storedUserId) return

    if (!userId) return

    storage.setItem(STORE_KEYS.userId, userId)
  }, [userId])

  useEffect(() => {
    if (!userId) return

    const preferenceKey = `${STORE_KEYS.preference}_${userId}`
    const storedPreference = storage.getItem<'string'>(preferenceKey)
    const preference = storedPreference
      ? (JSON.parse(storedPreference) as Partial<UserPreference>)
      : {}
    const disclosureKey = `${STORE_KEYS.backgroundLocationDisclosure}_${userId}`
    const hasDisclosureConsent = storage.getItem<'boolean'>(
      disclosureKey,
      'boolean'
    )
    const shouldShowLocationDisclosure =
      !hasDisclosureConsent && preference.autoLocation !== false

    const initializePreferences = async () => {
      if (typeof preference.pushEnabled === 'undefined') {
        try {
          const registered = await registerForPushNoft(
            storage,
            API_ENDPOINTS.profile.notification,
            userId
          )
          if (!registered) {
            storePreference(
              storage,
              { key: 'pushEnabled', value: false },
              userId
            )
          }
        } catch (error) {
          storePreference(
            storage,
            { key: 'pushEnabled', value: false },
            userId
          )
          showToastMessage(
            catchErr(error).message ?? 'Failed to register for notifications',
            'error'
          )
        }
      }

      if (shouldShowLocationDisclosure) {
        setIsLocationDisclosureVisible(true)
      }
    }

    void initializePreferences()
  }, [userId])

  const handleLocationDisclosureAgree = async () => {
    if (!userId) return

    setIsLocationDisclosureVisible(false)

    try {
      const permissionsGranted = await requestGeofencingPermissions()
      if (!permissionsGranted) {
        storePreference(
          storage,
          { key: 'autoLocation', value: false },
          userId
        )
        return
      }

      storage.setItem(
        `${STORE_KEYS.backgroundLocationDisclosure}_${userId}`,
        true
      )
      storePreference(storage, { key: 'autoLocation', value: true }, userId)

      const isTrackingEnabled = await setupGeofencing(userId)
      if (!isTrackingEnabled) {
        storePreference(
          storage,
          { key: 'autoLocation', value: false },
          userId
        )
      }
    } catch (error) {
      storePreference(storage, { key: 'autoLocation', value: false }, userId)
      showToastMessage(
        catchErr(error).message ?? 'Failed to enable location updates',
        'error'
      )
    }
  }

  const handleLocationDisclosureNotNow = () => {
    if (userId) {
      storePreference(storage, { key: 'autoLocation', value: false }, userId)
    }
    setIsLocationDisclosureVisible(false)
  }

  const headerImage = (
    <View style={styles.headerText}>
      <Text size={28} lineHeight={32} weight={700} color="white">
        Search a place in <RNText style={styles.location}>{location}</RNText>
      </Text>
      <Text size={16} lineHeight={24} color="white">
        Search any location to see what's happening there.
      </Text>
    </View>
  )

  const selectQueryItem = useCallback(async (item: string) => {
    setSearchQuery(item)
    try {
    } catch (error) {
      showToastMessage(catchErr(error).message ?? '', 'error')
    }
  }, [])

  return (
    <>
      <ImageBackground
        source={require('@/assets/images/search.png')}
        style={styles.hero}
        imageStyle={{ height: 336 }}
        resizeMode="cover"
      >
        <ParallaxScrollView
          headerImage={headerImage}
          headerheight={316}
          backgroundColor="transparent"
          contentBackgroundColor="white"
        >
          <View style={styles.main}>
            <SearchModal />

            <View>
              <Text
                size={20}
                lineHeight={24}
                weight={600}
                color="black"
                style={styles.sectionTitle}
              >
                Get started with Livelens
              </Text>
              <Text
                size={14}
                lineHeight={20}
                color="grey-400"
                style={styles.sectionDesc}
              >
                You can also start on your own and choose one of these options
                later.
              </Text>
            </View>

            <View style={styles.optionsRow}>
              {HOME_OPTIONS.map((option, index) => (
                <ActionRow
                  key={`${option.title}_${index}`}
                  title={option.title}
                  description={option.description}
                  link={option.link}
                  icon={option.icon}
                />
              ))}
            </View>
          </View>
        </ParallaxScrollView>
      </ImageBackground>
      <BackgroundLocationDisclosure
        visible={isLocationDisclosureVisible}
        onAgree={handleLocationDisclosureAgree}
        onNotNow={handleLocationDisclosureNotNow}
      />
    </>
  )
}

const styles = StyleSheet.create({
  headerText: {
    rowGap: 4,
    paddingHorizontal: 16,
    paddingBottom: 13,
    justifyContent: 'flex-end',
    height: '100%',
  },
  loader: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  hero: {
    width: '100%',
    flex: 1,
    backgroundColor: COLORS.white,
  },
  heroContent: {
    flex: 1,
    padding: 20,
    justifyContent: 'flex-end',
    paddingBottom: 24,
  },
  location: {
    textTransform: 'capitalize',
    textDecorationLine: 'underline',
  },
  searchBar: {
    backgroundColor: '#fff',
    borderRadius: 14,
    height: 52,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  main: {
    paddingHorizontal: 16,
    paddingBottom: 24,
    rowGap: 24,
  },
  optionsRow: {
    rowGap: 12,
  },
  sectionTitle: { marginBottom: 8 },
  sectionDesc: {},
})
