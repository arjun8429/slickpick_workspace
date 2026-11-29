import { queryOptions } from '@tanstack/react-query'

type Place = [latitude: number, longitude: number, locality: string, district: string]

export function attendancePlacesQuery(enabled: boolean) {
  return queryOptions({
    queryKey: ['attendance-places-in'],
    enabled,
    queryFn: async ({ signal }): Promise<Place[]> => {
      const response = await fetch(`${import.meta.env.BASE_URL}attendance-places-in.json`, { signal })
      if (!response.ok) throw new Error('Could not load nearby places.')
      const data = await response.json() as { places: Place[] }
      return data.places
    },
    staleTime: Infinity,
    retry: false,
    // The browser can still load a cached copy while offline.
    networkMode: 'always',
  })
}

export function nearbyAttendancePlace(places: Place[], latitude: number, longitude: number) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null
  // The index contains Indian place points, so keep the lookup local and approximate.
  const longitudeScale = Math.cos(latitude * Math.PI / 180)
  let maxDistanceSquared = (8 / 111) ** 2
  let nearest: Place | undefined

  for (const place of places) {
    const latitudeDistance = (place[0] - latitude) ** 2
    if (latitudeDistance >= maxDistanceSquared) continue
    const distanceSquared = latitudeDistance + ((place[1] - longitude) * longitudeScale) ** 2
    if (distanceSquared >= maxDistanceSquared) continue
    nearest = place
    maxDistanceSquared = distanceSquared
  }

  if (!nearest) return null
  const [, , locality, district] = nearest
  return district && district.toLowerCase() !== locality.toLowerCase() ? `${locality}, ${district}` : locality
}
