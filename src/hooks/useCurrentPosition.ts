import { useCallback, useState } from 'react'

export type PositionResult = {
  latitude: number
  longitude: number
  accuracy: number
}

export type PositionFailure = 'permission-denied' | 'timeout' | 'unavailable' | 'unsupported'

export function useCurrentPosition() {
  const [status, setStatus] = useState<'idle' | 'getting' | 'success' | 'failure'>('idle')
  const [failure, setFailure] = useState<PositionFailure | null>(null)

  const request = useCallback((options?: PositionOptions) => new Promise<PositionResult>((resolve, reject) => {
    function fail(reason: PositionFailure) {
      setStatus('failure')
      setFailure(reason)
      reject(reason)
    }

    if (!navigator.geolocation) {
      fail('unsupported')
      return
    }

    setStatus('getting')
    setFailure(null)
    try {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude, accuracy } = position.coords
          if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
            fail('unavailable')
            return
          }
          setStatus('success')
          resolve({ latitude, longitude, accuracy: Number.isFinite(accuracy) ? accuracy : 0 })
        },
        (error) => fail(error.code === 1 ? 'permission-denied' : error.code === 3 ? 'timeout' : 'unavailable'),
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000, ...options },
      )
    } catch {
      fail('unavailable')
    }
  }), [])

  const reset = useCallback(() => {
    setStatus('idle')
    setFailure(null)
  }, [])

  return { status, failure, request, reset }
}
