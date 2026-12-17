export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface GeoWarningZone {
  id: string;
  name: string;
  barangay: string;
  latitude: number;
  longitude: number;
  risk?: 'High' | 'Moderate' | 'Low';
  casesCount: number;
}

export type NearbyWarningZone<T extends GeoWarningZone = GeoWarningZone> = T & {
  distanceMeters: number;
  distanceLabel: string;
};

export interface ProximityEvaluation<T extends GeoWarningZone = GeoWarningZone> {
  isNearWarningZone: boolean;
  nearestZone: NearbyWarningZone<T> | null;
  nearbyZones: NearbyWarningZone<T>[];
}

const EARTH_RADIUS_METERS = 6371000;

export function calculateDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '0 m';
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(Math.round(meters / 100) / 10).toFixed(1)} km`;
}

export function evaluateNearbyWarningZones<T extends GeoWarningZone>(
  userCoords: Coordinates | null | undefined,
  zones: T[],
  radiusMeters = 2000
): ProximityEvaluation<T> {
  if (!userCoords || !Array.isArray(zones) || zones.length === 0) {
    return {
      isNearWarningZone: false,
      nearestZone: null,
      nearbyZones: [],
    };
  }

  const withDistance: NearbyWarningZone<T>[] = zones
    .map((zone) => {
      const distanceMeters = calculateDistanceMeters(
        userCoords.latitude,
        userCoords.longitude,
        zone.latitude,
        zone.longitude
      );
      return {
        ...zone,
        distanceMeters,
        distanceLabel: formatDistance(distanceMeters),
      };
    })
    .sort((a, b) => a.distanceMeters - b.distanceMeters);

  const nearestZone = withDistance[0] ?? null;
  const nearbyZones = withDistance.filter((z) => z.distanceMeters <= radiusMeters);

  return {
    isNearWarningZone: nearbyZones.length > 0,
    nearestZone,
    nearbyZones,
  };
}
