import * as TaskManager from 'expo-task-manager'
import * as Location from 'expo-location'

import { STORE_KEYS } from '@/constants'
import { API_ENDPOINTS } from '@/constants/endpoints'
import { AuthenticatedAPI, queryClient } from '@/services'
import { getDistance, getStraightLineDistance } from '@/services/location'
import { useBoundStore } from '@/state'

import AppStorage, { initStorage } from './storage'

const LOCATION_TASK_NAME = 'auto-location-tracking'
const GEOFENCE_RADIUS_METERS = 500
const SIGNIFICANT_MOVEMENT_METERS = 300

export async function requestGeofencingPermissions() {
  const currentForeground = await Location.getForegroundPermissionsAsync()
  const foreground = currentForeground.granted
    ? currentForeground
    : await Location.requestForegroundPermissionsAsync()

  if (!foreground.granted) return false

  const currentBackground = await Location.getBackgroundPermissionsAsync()
  const background = currentBackground.granted
    ? currentBackground
    : await Location.requestBackgroundPermissionsAsync()

  return background.granted
}

export async function setupGeofencing(userId: string) {
  await initStorage()

  const storage = new AppStorage()
  const preferenceKey = `${STORE_KEYS.preference}_${userId}`
  const storedPreference = storage.getItem<'string'>(preferenceKey)
  const preference = storedPreference ? JSON.parse(storedPreference) : null
  const disclosureKey = `${STORE_KEYS.backgroundLocationDisclosure}_${userId}`
  const hasDisclosureConsent = storage.getItem<'boolean'>(
    disclosureKey,
    'boolean'
  )

  if (!preference?.autoLocation || !hasDisclosureConsent) {
    await stopGeofencing()
    return false
  }

  const foreground = await Location.getForegroundPermissionsAsync()
  const background = await Location.getBackgroundPermissionsAsync()
  if (!foreground.granted || !background.granted) {
    storage.setItem(
      preferenceKey,
      JSON.stringify({ ...preference, autoLocation: false })
    )
    await stopGeofencing()
    return false
  }

  const storedCoord = storage.getItem<'string'>(
    `${STORE_KEYS.auto_location}_${userId}`
  )
  let coordinates = storedCoord
    ? (JSON.parse(storedCoord) as {
        latitude: number
        longitude: number
      })
    : null

  if (!coordinates) {
    const currentPosition = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    })
    coordinates = {
      latitude: currentPosition.coords.latitude,
      longitude: currentPosition.coords.longitude,
    }

    const geocode = await Location.reverseGeocodeAsync(coordinates)
    const place = geocode[0]
    const address =
      place?.formattedAddress ||
      (place?.country ? `${place.city}, ${place.country}` : '')

    await AuthenticatedAPI.post(API_ENDPOINTS.auth.location, {
      ...coordinates,
      location: address,
    })

    await queryClient.invalidateQueries({ queryKey: ['browse-requests'] })

    storage.setItem(
      `${STORE_KEYS.auto_location}_${userId}`,
      JSON.stringify(coordinates)
    )
  }

  await startGeofencing(coordinates.latitude, coordinates.longitude)
  return true
}

TaskManager.defineTask(LOCATION_TASK_NAME, async ({ data, error }) => {
  if (error) {
    console.error('Geofence task failed:', error)
    return
  }
  if (!data) return

  const { eventType, region } = data as {
    eventType: Location.GeofencingEventType
    region: Location.LocationRegion
  }

  if (eventType !== Location.GeofencingEventType.Exit) return

  try {
    await initStorage()

    const storage = new AppStorage()
    const userId =
      useBoundStore.getState().user?.id ||
      storage.getItem<'string'>(STORE_KEYS.userId)

    if (!userId) {
      console.error('Geofence update skipped: no user ID is available')
      return
    }

    const storedPreference = storage.getItem<'string'>(
      `${STORE_KEYS.preference}_${userId}`
    )
    const preference = storedPreference ? JSON.parse(storedPreference) : null
    const disclosureKey = `${STORE_KEYS.backgroundLocationDisclosure}_${userId}`
    const hasDisclosureConsent = storage.getItem<'boolean'>(
      disclosureKey,
      'boolean'
    )

    if (!preference?.autoLocation || !hasDisclosureConsent) {
      if (preference?.autoLocation && !hasDisclosureConsent) {
        storage.setItem(
          `${STORE_KEYS.preference}_${userId}`,
          JSON.stringify({ ...preference, autoLocation: false })
        )
      }
      await stopGeofencing()
      return
    }

    await updateUserLocation(userId)
  } catch (err) {
    console.error('Geofence exit update failed:', err)
  }
})

export async function startGeofencing(latitude: number, longitude: number) {
  const foreground = await Location.getForegroundPermissionsAsync()
  if (!foreground.granted) {
    throw new Error('Foreground permission denied')
  }

  const background = await Location.getBackgroundPermissionsAsync()
  if (!background.granted) {
    throw new Error('Background permission denied')
  }

  const isRegistered =
    await Location.hasStartedGeofencingAsync(LOCATION_TASK_NAME)

  if (isRegistered) {
    await Location.stopGeofencingAsync(LOCATION_TASK_NAME)
  }

  await Location.startGeofencingAsync(LOCATION_TASK_NAME, [
    {
      identifier: 'user-current-zone',
      latitude,
      longitude,
      radius: GEOFENCE_RADIUS_METERS,
      notifyOnEnter: false,
      notifyOnExit: true,
    },
  ])
}

export async function stopGeofencing() {
  const isRegistered =
    await TaskManager.isTaskRegisteredAsync(LOCATION_TASK_NAME)

  if (isRegistered) {
    await Location.stopGeofencingAsync(LOCATION_TASK_NAME)
  }
}

async function updateUserLocation(userId: string) {
  const current = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
  })

  const newCoord = {
    latitude: current.coords.latitude,
    longitude: current.coords.longitude,
  }

  const storage = new AppStorage()

  const stored = storage.getItem<'string'>(
    `${STORE_KEYS.auto_location}_${userId}`
  )

  const [place] = await Location.reverseGeocodeAsync(newCoord)

  const address =
    place?.formattedAddress ||
    [place?.city, place?.country].filter(Boolean).join(', ')

  await AuthenticatedAPI.post(API_ENDPOINTS.auth.location, {
    ...newCoord,
    location: address,
  })

  await queryClient.invalidateQueries({ queryKey: ['browse-requests'] })

  storage.setItem(
    `${STORE_KEYS.auto_location}_${userId}`,
    JSON.stringify(newCoord)
  )

  await startGeofencing(newCoord.latitude, newCoord.longitude)

  return true
}
