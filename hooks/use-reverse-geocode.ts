import { useEffect, useState } from 'react'
import { LocationGeocodedAddress, reverseGeocodeAsync } from 'expo-location'

export function useReverseGeoCoding(
  location: Omit<LocationType, 'formattedAddress'>,
  enabled = true
) {
  const [locationDetails, setLocationDetails] =
    useState<LocationGeocodedAddress[]>()

  useEffect(() => {
    if (!enabled) return

    const getLocation = async () => {
      try {
        const details = await reverseGeocodeAsync(location)
        setLocationDetails(details)
      } catch (error) {
        console.error('Failed to reverse geocode coordinates:', error)
      }
    }

    getLocation()
  }, [location, enabled])

  return locationDetails?.[0]
}
