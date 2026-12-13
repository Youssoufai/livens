import { useEffect } from 'react'

import { useBoundStore } from '@/state'
import { setupGeofencing } from '@/utils/task_manager'

export function useLocationTracking() {
  const userId = useBoundStore((state) => state.user?.id)

  useEffect(() => {
    if (!userId) return

    setupGeofencing(userId).catch((error) => {
      console.error('Failed to setup geofence:', error)
    })
  }, [userId])
}
