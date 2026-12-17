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

export function parseMapPinMessage(raw: unknown): Coordinates | null {
  let obj: any = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== 'object' || obj.type !== 'pin_location') {
    return null;
  }
  const lat = Number(obj.latitude);
  const lng = Number(obj.longitude);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }
  return { latitude: lat, longitude: lng };
}

export function shouldAcceptGpsUpdate(
  currentAccuracy: number | null | undefined,
  nextAccuracy: number | null | undefined,
  isManualPin: boolean
): boolean {
  if (isManualPin) return false;
  if (currentAccuracy === null || currentAccuracy === undefined || !Number.isFinite(currentAccuracy)) {
    return true;
  }
  if (nextAccuracy === null || nextAccuracy === undefined || !Number.isFinite(nextAccuracy)) {
    return true;
  }
  // Always accept tighter fixes, or fixes within 1.5x of current accuracy (so moving users update smoothly)
  return nextAccuracy <= Math.max(currentAccuracy * 1.5, 50);
}

export function formatAccuracyLabel(
  accuracyMeters: number | null | undefined,
  isManualPin: boolean
): string {
  if (isManualPin) return 'Pinned manually';
  if (accuracyMeters === null || accuracyMeters === undefined || !Number.isFinite(accuracyMeters)) {
    return 'Locating...';
  }
  if (accuracyMeters <= 50) {
    return `GPS ±${Math.round(accuracyMeters)} m`;
  }
  return `Approx ±${formatDistance(accuracyMeters)}`;
}
