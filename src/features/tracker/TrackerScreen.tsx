import { IconSymbol } from '@/src/components/ui/icon-symbol';
import { useTheme } from '@/src/context/ThemeContext';
import {
  fetchPublicHealthData,
  PublicSurveillanceSummaryItem,
} from '@/src/services/supabase-health-service';
import { evaluateNearbyWarningZones } from '@/src/utils/proximity-alerts';
import { BlurView } from 'expo-blur';
import * as Location from 'expo-location';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { styles } from './styles/TrackerScreen.styles';

const CALOOCAN_CENTER = { latitude: 14.6507, longitude: 120.9679 };
const CALOOCAN_BOUNDS = [[14.58, 120.90], [14.82, 121.15]];

interface RiskArea {
  id: string;
  name: string;
  barangay: string;
  district: string;
  color: string;
  latitude: number;
  longitude: number;
  radius: number;
  status: string;
  casesCount: number;
  description: string;
}

const KNOWN_BARANGAY_COORDS: Record<string, { latitude: number; longitude: number }> = {
  'san jose': { latitude: 14.6542, longitude: 120.9775 },
  'barangay 1': { latitude: 14.6562, longitude: 120.9718 },
  'dagat-dagatan': { latitude: 14.655, longitude: 120.973 },
  'maypajo': { latitude: 14.6442, longitude: 120.9692 },
  'grace park': { latitude: 14.6512, longitude: 120.9854 },
  'sangandaan': { latitude: 14.6578, longitude: 120.9712 },
  'monumento': { latitude: 14.6571, longitude: 120.9841 },
  'bagumbong': { latitude: 14.7497, longitude: 121.0372 },
  'bagong silang': { latitude: 14.7731, longitude: 121.0456 },
  'camarin': { latitude: 14.7565, longitude: 121.0468 },
  'deparo': { latitude: 14.7435, longitude: 121.0282 },
  'tala': { latitude: 14.7654, longitude: 121.0695 },
  'llano': { latitude: 14.7368, longitude: 121.0156 },
  'kaybiga': { latitude: 14.7276, longitude: 121.0084 },
  'baesa': { latitude: 14.6778, longitude: 121.0102 },
};

function coordsForBarangay(barangay: string): { latitude: number; longitude: number } {
  const norm = barangay.trim().toLowerCase();
  for (const [key, coords] of Object.entries(KNOWN_BARANGAY_COORDS)) {
    if (norm.includes(key)) {
      return coords;
    }
  }
  const numMatch = norm.match(/barangay\s*(\d+)/i) || norm.match(/brgy\.?\s*(\d+)/i);
  if (numMatch) {
    const num = Number(numMatch[1]);
    // Caloocan South (Brgy 1-164) vs Caloocan North (Brgy 165-188)
    const base = num >= 165
      ? { latitude: 14.752, longitude: 121.038 }
      : { latitude: 14.653, longitude: 120.978 };
    const latOffset = (((num * 17) % 40) - 20) * 0.0006;
    const lngOffset = (((num * 29) % 40) - 20) * 0.0006;
    return { latitude: base.latitude + latOffset, longitude: base.longitude + lngOffset };
  }
  let hash = 0;
  for (let i = 0; i < norm.length; i++) {
    hash = (hash * 31 + norm.charCodeAt(i)) % 10000;
  }
  const latOffset = ((hash % 100) / 100 - 0.5) * 0.03;
  const lngOffset = (((Math.floor(hash / 100)) % 100) / 100 - 0.5) * 0.03;
  return {
    latitude: CALOOCAN_CENTER.latitude + latOffset,
    longitude: CALOOCAN_CENTER.longitude + lngOffset,
  };
}

function mapSummaryToRiskArea(item: PublicSurveillanceSummaryItem): RiskArea {
  const color =
    item.risk === 'High' ? '#DC2626' : item.risk === 'Moderate' ? '#F97316' : '#EAB308';
  const fallbackCoords = coordsForBarangay(item.barangay);
  const latitude =
    typeof item.latitude === 'number' && Number.isFinite(item.latitude)
      ? item.latitude
      : fallbackCoords.latitude;
  const longitude =
    typeof item.longitude === 'number' && Number.isFinite(item.longitude)
      ? item.longitude
      : fallbackCoords.longitude;
  return {
    id: item.id,
    name: `${item.disease} Risk`,
    barangay: item.barangay,
    district: 'Caloocan City',
    color,
    latitude,
    longitude,
    radius: Math.min(500, 240 + item.cases * 20),
    status: item.status,
    casesCount: item.cases,
    description: `${item.cases} anonymized surveillance report${item.cases === 1 ? '' : 's'} in ${item.barangay}`,
  };
}

function getLeafletMapHtml(
  riskAreas: RiskArea[],
  userLocation: Location.LocationObject | null,
  isDarkMode: boolean
): string {
  const bounds = JSON.stringify(CALOOCAN_BOUNDS);
  const risks = JSON.stringify(riskAreas).replace(/</g, '\\u003c');
  const tileUrl = isDarkMode
    ? 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'
    : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  const tileAttr = isDarkMode
    ? '&copy; Esri &mdash; Esri, DeLorme, NAVTEQ'
    : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
  const user = JSON.stringify(userLocation ? {
    latitude: userLocation.coords.latitude,
    longitude: userLocation.coords.longitude,
    accuracy: userLocation.coords.accuracy,
  } : null).replace(/</g, '\\u003c');

  return `<!doctype html>
<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<style>
  html,body,#map { height:100%; margin:0; padding:0; background:${isDarkMode ? '#0B132B' : '#DDE7EA'}; font-family: system-ui, sans-serif; }
  .leaflet-control-attribution { font-size:9px !important; }
  
  @keyframes case-pulse {
    0%   { transform: scale(0.6); opacity: 0.9; }
    100% { transform: scale(2.2); opacity: 0; }
  }
  .case-dot-container {
    position: relative;
    width: 22px;
    height: 22px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .case-dot-pulse {
    position: absolute;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    animation: case-pulse 2.4s infinite ease-out;
    pointer-events: none;
  }
  .case-dot-badge {
    position: relative;
    z-index: 2;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    border: 2px solid #ffffff;
    box-shadow: 0 2px 6px rgba(0,0,0,0.4);
  }
</style>
</head><body><div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
const user = ${user};
const risks = ${risks};
const center = user ? [user.latitude, user.longitude] : [${CALOOCAN_CENTER.latitude}, ${CALOOCAN_CENTER.longitude}];
const map = L.map('map', {
  zoomControl: true,
  scrollWheelZoom: true,
  touchZoom: true,
  doubleClickZoom: true,
  dragging: true,
  minZoom: 5,
  maxZoom: 18
}).setView(center, 14);
L.tileLayer('${tileUrl}', { maxZoom: 19, attribution: '${tileAttr}' }).addTo(map);

const bounds = [];
risks.forEach((risk) => {
  const point = [risk.latitude, risk.longitude];

  // Coverage circle boundary tailored to Barangay zone
  L.circle(point, {
    radius: risk.radius,
    color: risk.color,
    weight: 2.5,
    opacity: 0.85,
    fillColor: risk.color,
    fillOpacity: 0.16
  }).addTo(map).bindTooltip('<strong>' + risk.name + ' Zone</strong><br>📍 ' + risk.barangay + '<br>Total Cases: ' + risk.casesCount);

  // Generate multiple case dots scattered inside the circle corresponding to case count
  const count = risk.casesCount;
  for (let i = 0; i < count; i++) {
    // Golden angle distribution inside circle radius
    const angle = i * 2.3999632297286533; 
    const rRatio = Math.sqrt((i + 0.5) / count) * 0.72;
    const distanceMeters = risk.radius * rRatio;
    
    // Degree conversion
    const latOffset = (distanceMeters / 111320) * Math.sin(angle);
    const lngOffset = (distanceMeters / (111320 * Math.cos(risk.latitude * Math.PI / 180))) * Math.cos(angle);
    
    const dotLat = risk.latitude + latOffset;
    const dotLng = risk.longitude + lngOffset;

    const caseDotHtml = \`
      <div class="case-dot-container">
        <div class="case-dot-pulse" style="background-color: \${risk.color}"></div>
        <div class="case-dot-badge" style="background-color: \${risk.color}"></div>
      </div>
    \`;

    const caseIcon = L.divIcon({
      className: '',
      html: caseDotHtml,
      iconSize: [22, 22],
      iconAnchor: [11, 11]
    });

    L.marker([dotLat, dotLng], { icon: caseIcon })
      .addTo(map)
      .bindTooltip('<strong style="color:' + risk.color + '">' + risk.name + ' (Case #' + (i + 1) + ')</strong><br>📍 ' + risk.barangay + '<br><small>Status: Active Surveillance</small>', { direction: 'top', offset: [0, -8] });

    bounds.push([dotLat, dotLng]);
  }
});

if (user) {
  const userPoint = [user.latitude, user.longitude];
  L.circle(userPoint, { radius: user.accuracy || 50, color: '#3B82F6', weight: 1.5, fillColor: '#3B82F6', fillOpacity: 0.15 }).addTo(map);
  const userIcon = L.divIcon({ className: 'user-pin', html: '<svg width="34" height="42" viewBox="0 0 34 42" xmlns="http://www.w3.org/2000/svg"><path d="M17 1C8.2 1 1 8.2 1 17c0 11.7 16 23 16 23s16-11.3 16-23C33 8.2 25.8 1 17 1z" fill="#3B82F6" stroke="white" stroke-width="3"/><circle cx="17" cy="17" r="5" fill="white"/></svg>', iconSize: [34,42], iconAnchor: [17,42] });
  L.marker(userPoint, { icon: userIcon }).addTo(map).bindTooltip('You are here', { direction: 'top', offset: [0, -40] }).bindPopup('Your current location');
  bounds.push(userPoint);
}
if (bounds.length === 1) {
  map.setView(bounds[0], 14);
} else if (bounds.length > 1) {
  map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
}
</script></body></html>`;
}

export function TrackerScreen() {
  const { isDarkMode } = useTheme();
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [riskAreas, setRiskAreas] = useState<RiskArea[]>([]);

  const requestLocation = async () => {
    setIsLoading(true);
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.geolocation) {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 15000,
            maximumAge: 0,
          });
        });
        setPermissionDenied(false);
        setLocation({
          coords: {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            altitude: pos.coords.altitude,
            accuracy: pos.coords.accuracy,
            altitudeAccuracy: pos.coords.altitudeAccuracy,
            heading: pos.coords.heading,
            speed: pos.coords.speed,
          },
          timestamp: pos.timestamp,
        });
        return;
      }

      const response = await Location.requestForegroundPermissionsAsync();
      if (!response.granted) {
        setPermissionDenied(true);
        return;
      }

      setPermissionDenied(false);
      const currentLocation = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      setLocation(currentLocation);
    } catch {
      setPermissionDenied(true);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    requestLocation();
    let cancelled = false;
    void fetchPublicHealthData()
      .then((data) => {
        if (!cancelled) {
          setRiskAreas(data.surveillance_summary.map(mapSummaryToRiskArea));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const proximity = useMemo(
    () =>
      evaluateNearbyWarningZones(
        location
          ? { latitude: location.coords.latitude, longitude: location.coords.longitude }
          : null,
        riskAreas,
        2000
      ),
    [location, riskAreas]
  );

  const displayedZones = useMemo(() => {
    if (location) {
      return proximity.nearbyZones;
    }
    return riskAreas.slice(0, 3);
  }, [location, proximity.nearbyZones, riskAreas]);

  const mapZones = useMemo(() => {
    if (!location) return riskAreas.slice(0, 3);
    if (proximity.nearbyZones.length > 0) return proximity.nearbyZones;
    return proximity.nearestZone ? [proximity.nearestZone] : [];
  }, [location, proximity.nearbyZones, proximity.nearestZone, riskAreas]);

  const mapHtml = useMemo(
    () => getLeafletMapHtml(mapZones, location, isDarkMode),
    [mapZones, isDarkMode, location]
  );

  return (
    <View style={[styles.container, isDarkMode && styles.containerDark]}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.headerContainer}>
          <View style={styles.titleRow}>
            <View>
              <Text style={[styles.headerTitle, isDarkMode && styles.textLight]}>Public Health Map</Text>
              <Text style={[styles.headerSubtitle, isDarkMode && styles.textMuted]}>Nearby health warning zones within 2 km of your location.</Text>
            </View>
            <View style={styles.locationIcon}><IconSymbol name="map" size={22} color="#176B87" /></View>
          </View>
        </View>

        <View style={[styles.mapCard, isDarkMode && styles.mapCardDark]}>
          {isLoading ? (
            <View style={styles.mapLoading}><ActivityIndicator size="large" color={isDarkMode ? '#38BDF8' : '#176B87'} /><Text style={[styles.mapLoadingText, isDarkMode && styles.textMuted]}>Finding your location...</Text></View>
          ) : Platform.OS === 'web' ? (
            <iframe title="Public health map" srcDoc={mapHtml} style={{ width: '100%', height: '100%', border: 'none' }} />
          ) : (
            <WebView
              originWhitelist={[
                'about:blank',
                'data:*',
                'https://unpkg.com',
                'https://tile.openstreetmap.org',
                'https://server.arcgisonline.com',
              ]}
              onShouldStartLoadWithRequest={(req) => {
                const url = req.url || '';
                return (
                  url === 'about:blank' ||
                  url.startsWith('data:') ||
                  url.startsWith('https://unpkg.com/') ||
                  url.startsWith('https://tile.openstreetmap.org/') ||
                  url.startsWith('https://server.arcgisonline.com/')
                );
              }}
              source={{ html: mapHtml }}
              style={styles.map}
              javaScriptEnabled
            />
          )}
          <BlurView
            intensity={82}
            tint={isDarkMode ? 'dark' : 'light'}
            style={styles.legendOverlay}
          >
            <Text style={[styles.legendTitle, isDarkMode && styles.textLight]}>
              {location
                ? proximity.isNearWarningZone
                  ? `Nearby Warning Zones (${proximity.nearbyZones.length})`
                  : 'Area Status: Clear (Within 2 km)'
                : 'Nearest Monitored Zones'}
            </Text>
            <View style={styles.legendGrid}>
              {displayedZones.length === 0 ? (
                <Text style={[styles.legendText, isDarkMode && styles.textMuted]}>
                  {location
                    ? 'No warning zones within 2 km of your location.'
                    : 'No active surveillance clusters reported.'}
                </Text>
              ) : (
                displayedZones.map((risk) => (
                  <View key={risk.id} style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: risk.color }]} />
                    <Text style={[styles.legendText, isDarkMode && styles.textMuted]}>
                      {risk.name} {'distanceLabel' in risk ? `(${(risk as any).distanceLabel})` : `(${risk.barangay})`}
                    </Text>
                  </View>
                ))
              )}
            </View>
          </BlurView>
        </View>

        {location ? (
          <View
            style={[
              styles.permissionCard,
              isDarkMode && styles.cardDark,
              proximity.isNearWarningZone
                ? { borderLeftWidth: 4, borderLeftColor: '#DC2626' }
                : { borderLeftWidth: 4, borderLeftColor: '#10B981' },
            ]}
          >
            <IconSymbol
              name={proximity.isNearWarningZone ? 'exclamationmark.triangle.fill' : 'checkmark.seal.fill'}
              size={24}
              color={proximity.isNearWarningZone ? '#DC2626' : '#10B981'}
            />
            <View style={styles.permissionCopy}>
              <Text style={[styles.permissionTitle, isDarkMode && styles.textLight]}>
                {proximity.isNearWarningZone
                  ? `Warning Zone Nearby (${proximity.nearestZone?.distanceLabel})`
                  : 'You Are in a Clear Area'}
              </Text>
              <Text style={[styles.permissionText, isDarkMode && styles.textMuted]}>
                {proximity.isNearWarningZone
                  ? `${proximity.nearestZone?.name} reported in ${proximity.nearestZone?.barangay}. Take precautions in this area.`
                  : proximity.nearestZone
                    ? `No active health warnings within 2 km. Nearest monitored report is ${proximity.nearestZone.distanceLabel} away (${proximity.nearestZone.barangay}).`
                    : 'No active health warning zones reported near your location.'}
              </Text>
            </View>
          </View>
        ) : null}

        {permissionDenied ? (
          <View style={[styles.permissionCard, isDarkMode && styles.cardDark]}>
            <IconSymbol name="location.fill" size={26} color="#DC2626" />
            <View style={styles.permissionCopy}><Text style={[styles.permissionTitle, isDarkMode && styles.textLight]}>Location access is off</Text><Text style={[styles.permissionText, isDarkMode && styles.textMuted]}>Enable location to check if you are near any health warning zone.</Text></View>
            <TouchableOpacity style={styles.permissionButton} onPress={requestLocation} activeOpacity={0.85}><Text style={styles.permissionButtonText}>Grant</Text></TouchableOpacity>
          </View>
        ) : null}

        {/* Nearby Warning Zones List */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, isDarkMode && styles.textLight]}>
            {location ? 'Nearby Warning Zones (Within 2 km)' : 'Top Monitored Areas'}
          </Text>
        </View>

        <View style={styles.riskGrid}>
          {displayedZones.length === 0 ? (
            <View style={[styles.riskCard, isDarkMode && styles.riskCardDark]}>
              <View style={styles.riskInfo}>
                <Text style={[styles.riskName, isDarkMode && styles.textLight]}>
                  {location ? 'No Warning Zones Nearby' : 'No Active Surveillance Clusters'}
                </Text>
                <Text style={[styles.riskDetail, isDarkMode && styles.textMuted]}>
                  {location
                    ? 'You will be alerted here if an active health warning is reported within 2 km of your location.'
                    : 'Live anonymized barangay disease alerts from Caloocan City Health Office will appear here automatically.'}
                </Text>
              </View>
            </View>
          ) : (
            displayedZones.map((risk) => (
              <View key={risk.id} style={[styles.riskCard, isDarkMode && styles.riskCardDark]}>
                <View style={[styles.circleBadgeWrapper, { backgroundColor: risk.color + '1F' }]}>
                  <View style={[styles.circleBadgeInner, { backgroundColor: risk.color }]} />
                </View>
                <View style={styles.riskInfo}>
                  <View style={styles.riskHeaderRow}>
                    <Text style={[styles.riskName, isDarkMode && styles.textLight]}>{risk.name}</Text>
                    <View style={[styles.barangayTag, isDarkMode && styles.barangayTagDark]}>
                      <Text style={styles.barangayTagText}>
                        {risk.barangay}{'distanceLabel' in risk ? ` • ${(risk as any).distanceLabel}` : ''}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.riskDetail, isDarkMode && styles.textMuted]}>{risk.description}</Text>
                </View>
                <View style={styles.badgeColumn}>
                  <View style={[styles.radiusBadge, isDarkMode && styles.radiusBadgeDark]}>
                    <Text style={[styles.radiusText, { color: risk.color }]}>{risk.status}</Text>
                  </View>
                  <View style={[styles.casesCountBadge, { backgroundColor: risk.color + '1F', borderColor: risk.color + '4D' }]}>
                    <Text style={[styles.casesCountText, { color: risk.color }]}>{risk.casesCount} Reports</Text>
                  </View>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
}
