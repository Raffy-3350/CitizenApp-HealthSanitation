import { IconSymbol } from "@/src/components/ui/icon-symbol";
import { Badge } from "@/src/components/ui/Badge";
import { useTheme } from "@/src/context/ThemeContext";
import { getStatusColor } from "@/src/utils";
import { AuthService } from "@/src/services/auth-service";
import { checkAndNotifyStatusTransitions } from "@/src/services/status-notification-service";
import {
    CitizenProfileData,
    ProfileService,
} from "@/src/services/profile-service";
import { CivicApiService, SummaryCounts, TrackedItem } from "@/src/services/api";
import { fetchPublicHealthData } from "@/src/services/supabase-health-service";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
    ImageBackground,
    Modal,
    RefreshControl,
    ScrollView,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { styles } from "./styles/HomeScreen.styles";
import { UnderDevelopmentModal } from "@/src/components/common/UnderDevelopmentModal";
import { AuthGateModal } from "@/src/components/common/AuthGateModal";
import { OfflineNotice } from "@/src/components/common/OfflineNotice";
import { CACHE_KEYS, getCachedData, setCachedData } from "@/src/utils/offlineCache";

import { HomeScreenSkeleton } from "./HomeScreenSkeleton";

export interface AnnouncementItem {
  id: string;
  category: "EMERGENCY ADVISORY" | "COMMUNITY BROADCAST" | "CIVIC NOTICE";
  badgeVariant: "danger" | "info" | "success";
  title: string;
  date: string;
  summary: string;
  fullBody: string;
  department: string;
}

interface ActivityItem {
  id: string;
  serviceTitle: string;
  status: "Under Review" | "Approved" | "Completed" | "Processing";
  updatedAt: string;
  domainId: string;
}

// Live announcements are fetched from Supabase via fetchPublicHealthData() — no hardcoded demo advisories.


function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function getActivityIcon(domainId: string): string {
  switch (domainId) {
    case "business":
      return "briefcase.fill";
    case "treasury":
      return "creditcard.fill";
    case "education":
      return "book.closed.fill";
    case "health":
      return "cross.case.fill";
    default:
      return "person.text.rectangle.fill";
  }
}

export function HomeScreen() {
  const router = useRouter();
  const { isDarkMode } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    isGuest?: string;
    email?: string;
    citizenUserId?: string;
  }>();

  const session = AuthService.getCurrentUser();
  const activeEmail = session.isGuest ? "" : params.email || session.email || "";
  const activeUserId = session.isGuest
    ? undefined
    : params.citizenUserId
    ? parseInt(params.citizenUserId, 10)
    : session.citizen_user_id || undefined;
  const isGuestMode =
    session.isGuest ||
    params.isGuest === "true" ||
    (!activeEmail && !activeUserId);

  const [searchQuery, setSearchQuery] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingProfile, setIsLoadingProfile] = useState(!isGuestMode);
  const [userProfile, setUserProfile] = useState<CitizenProfileData>({
    citizen_user_id: activeUserId || 0,
    first_name: isGuestMode ? "Guest" : "",
    middle_name: "",
    last_name: isGuestMode ? "Resident" : "",
    suffix: "",
    fullName: isGuestMode ? "Guest Resident" : "Active Citizen",
    initials: isGuestMode ? "GR" : "AC",
    email: activeEmail || (isGuestMode ? "guest@civentral.gov.ph" : ""),
    phone: "",
    address: "",
    city: "Caloocan City",
    barangay: "",
    birthDate: "",
    civilStatus: "Registered Resident",
    citizenId: activeUserId
      ? `CIV-2026-${String(activeUserId).padStart(5, "0")}`
      : isGuestMode
        ? "CIV-GUEST-2026"
        : "CIV-2026-00001",
    status: isGuestMode ? "Guest" : "Active",
    isVerified: false,
    registryCompleted: true,
    biometricEnabled: false,
    memberSince: "2026",
    lastLogin: isGuestMode ? "Current Session (Guest Mode)" : "Just Now",
  });

  const initialIsVerified =
    Number(session.user?.is_citizen_verified) === 1 ||
    session.user?.verification_status === 'Approved';
  const [verificationData, setVerificationData] = useState<{
    status: 'Not_Submitted' | 'Pending' | 'Under_Review' | 'Returned_For_Correction' | 'Approved' | 'Rejected';
    citizen_id_number?: string;
    admin_action_notes?: string;
    rejection_reason?: string;
  }>({
    status: initialIsVerified ? 'Approved' : ((session.user?.verification_status as any) || 'Not_Submitted'),
    citizen_id_number: session.user?.citizen_id_number,
  });

  const [liveAnnouncements, setLiveAnnouncements] = useState<AnnouncementItem[]>([]);
  const [selectedAnnouncement, setSelectedAnnouncement] =
    useState<AnnouncementItem | null>(null);

  useEffect(() => {
    let active = true;
    void fetchPublicHealthData()
      .then((pub) => {
        if (!active || !Array.isArray(pub.announcements)) return;
        const mapped: AnnouncementItem[] = pub.announcements.map((a) => {
          const catRaw = String(a.category || "").toLowerCase();
          const isAlert = /alert|emergency|outbreak|warning/.test(catRaw);
          return {
            id: String(a.id),
            category: isAlert ? "EMERGENCY ADVISORY" : "COMMUNITY BROADCAST",
            badgeVariant: isAlert ? "danger" : "info",
            title: a.title || "Caloocan Health Advisory",
            date: a.timestamp || "Recent",
            summary: a.body || "Published by Caloocan City Health & Sanitation Office.",
            fullBody: a.body || "Published by Caloocan City Health & Sanitation Office.",
            department: a.department || "Caloocan City Health Office",
          };
        });
        setLiveAnnouncements(mapped);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const [isQrModalVisible, setIsQrModalVisible] = useState(false);
  const [underDevModal, setUnderDevModal] = useState<{ visible: boolean; serviceName: string }>({
    visible: false,
    serviceName: '',
  });
  const [isAuthGateVisible, setIsAuthGateVisible] = useState(false);
  const [authGateContent, setAuthGateContent] = useState<{ title?: string; message?: string }>({});

  const handleVerifyPress = () => {
    if (isGuestMode) {
      setAuthGateContent({
        title: 'Sign In Required',
        message:
          'You must be signed in with a registered Civentral account to verify your citizenship and obtain an official Digital Resident ID.',
      });
      setIsAuthGateVisible(true);
      return;
    }
    router.push('/(auth)/verify-citizen');
  };

  const handleEducationPress = () => {
    if (isGuestMode) {
      setAuthGateContent({
        title: 'Sign In Required',
        message:
          `Education assistance and scholarship programs are only accessible to registered ${process.env.EXPO_PUBLIC_CITY_NAME || 'Caloocan City'} citizens. Please sign in to continue.`,
      });
      setIsAuthGateVisible(true);
      return;
    }
    setUnderDevModal({ visible: true, serviceName: 'Education and Scholarship' });
  };

  const [summaryCounts, setSummaryCounts] = useState<SummaryCounts | null>(null);
  const [isSummaryError, setIsSummaryError] = useState(false);
  const [recentActivity, setRecentActivity] = useState<ActivityItem[]>([]);
  const [isOfflineFallback, setIsOfflineFallback] = useState(false);

  const loadProfile = async () => {
    if (isGuestMode) return;
    const emailToUse = activeEmail || userProfile.email;
    const res = await ProfileService.getProfile(
      emailToUse,
      activeUserId || userProfile.citizen_user_id,
    );
    if (res.status === "success" && res.data) {
      const data = res.data;
      setCachedData(CACHE_KEYS.CITIZEN_PROFILE, data);
      const isVerifiedCitizen =
        Number((data as any).is_citizen_verified) === 1 ||
        (data as any).verification_status === 'Approved';
      setUserProfile((prev) => ({
        ...prev,
        ...data,
        status: data.status || "Active",
        isVerified: isVerifiedCitizen || prev.isVerified,
        citizenId: (data as any).citizen_id_number || prev.citizenId,
      }));
      if (isVerifiedCitizen) {
        setVerificationData((prev) => ({
          ...prev,
          status: 'Approved',
          citizen_id_number: (data as any).citizen_id_number || prev.citizen_id_number,
        }));
      }
      AuthService.setCurrentUser({
        email: data.email || activeEmail,
        citizen_user_id: data.citizen_user_id || activeUserId,
        user: data,
      });
    }

    try {
      const verifRes = await ProfileService.getVerificationStatus(
        activeUserId || userProfile.citizen_user_id,
        emailToUse
      );
      if (verifRes && verifRes.verification_status) {
        setCachedData(CACHE_KEYS.VERIFICATION_DATA, verifRes);
        void checkAndNotifyStatusTransitions({ verificationResult: verifRes });
        setVerificationData({
          status: verifRes.verification_status,
          citizen_id_number: verifRes.citizen_id_number,
          admin_action_notes: verifRes.admin_action_notes,
          rejection_reason: verifRes.rejection_reason,
        });
        if (verifRes.citizen_id_number) {
          setUserProfile((prev) => ({
            ...prev,
            citizenId: verifRes.citizen_id_number || prev.citizenId,
            isVerified: verifRes.verification_status === 'Approved',
          }));
        } else {
          setUserProfile((prev) => ({
            ...prev,
            isVerified: verifRes.verification_status === 'Approved',
          }));
        }
      }
    } catch (e) {
      console.warn('Error loading verification status:', e);
    }
  };

  const loadDashboardMetrics = async () => {
    if (isGuestMode) {
      setSummaryCounts({ active_requests_count: 0, ready_documents_count: 0, grant_release_count: 0 });
      setIsSummaryError(false);
      setRecentActivity([]);
      setIsOfflineFallback(false);
      return;
    }

    let networkCountsSuccess = false;
    let networkItemsSuccess = false;

    try {
      const counts = await CivicApiService.getCitizenSummaryCounts();
      if (counts !== null) {
        setSummaryCounts(counts);
        setIsSummaryError(false);
        setCachedData(CACHE_KEYS.DASHBOARD_COUNTS, counts);
        networkCountsSuccess = true;
      } else {
        const cachedCounts = await getCachedData<SummaryCounts>(CACHE_KEYS.DASHBOARD_COUNTS);
        if (cachedCounts?.data) {
          setSummaryCounts(cachedCounts.data);
          setIsSummaryError(false);
        } else {
          setIsSummaryError(true);
        }
      }
    } catch {
      const cachedCounts = await getCachedData<SummaryCounts>(CACHE_KEYS.DASHBOARD_COUNTS);
      if (cachedCounts?.data) {
        setSummaryCounts(cachedCounts.data);
        setIsSummaryError(false);
      } else {
        setIsSummaryError(true);
      }
    }

    try {
      const items = await CivicApiService.getTrackedItems();
      if (items && items.length > 0) {
        const mapped: ActivityItem[] = items.slice(0, 3).map((item: TrackedItem) => ({
          id: item.id,
          serviceTitle: item.serviceTitle,
          status: (item.displayStatus as ActivityItem['status']) || 'Processing',
          updatedAt: item.updatedAt ? item.updatedAt.split(' ')[0] : 'Recently',
          domainId: 'education',
        }));
        setRecentActivity(mapped);
        setCachedData(CACHE_KEYS.RECENT_ACTIVITY, mapped);
        networkItemsSuccess = true;
      } else if (items !== null) {
        setRecentActivity([]);
        setCachedData(CACHE_KEYS.RECENT_ACTIVITY, []);
        networkItemsSuccess = true;
      } else {
        const cachedActivity = await getCachedData<ActivityItem[]>(CACHE_KEYS.RECENT_ACTIVITY);
        if (cachedActivity?.data) {
          setRecentActivity(cachedActivity.data);
        } else {
          setRecentActivity([]);
        }
      }
    } catch {
      const cachedActivity = await getCachedData<ActivityItem[]>(CACHE_KEYS.RECENT_ACTIVITY);
      if (cachedActivity?.data) {
        setRecentActivity(cachedActivity.data);
      } else {
        setRecentActivity([]);
      }
    }

    // Keep standalone Health app online when optional Education summary/tracker endpoints are unconfigured or empty
    setIsOfflineFallback(false);
  };

  useEffect(() => {
    async function initData() {
      if (isGuestMode) {
        AuthService.setGuestMode(true);
        setIsLoadingProfile(false);
        return;
      }
      if (activeUserId || activeEmail) {
        AuthService.setCurrentUser({
          email: activeEmail,
          citizen_user_id: activeUserId,
        });
      }

      // Fast stale-while-revalidate initial hydration from offline cache
      try {
        const [cachedCounts, cachedActivity, cachedProfile, cachedVerif] = await Promise.all([
          getCachedData<SummaryCounts>(CACHE_KEYS.DASHBOARD_COUNTS),
          getCachedData<ActivityItem[]>(CACHE_KEYS.RECENT_ACTIVITY),
          getCachedData<CitizenProfileData>(CACHE_KEYS.CITIZEN_PROFILE),
          getCachedData<any>(CACHE_KEYS.VERIFICATION_DATA),
        ]);
        if (cachedCounts?.data) setSummaryCounts(cachedCounts.data);
        if (cachedActivity?.data) setRecentActivity(cachedActivity.data);
        if (cachedProfile?.data) setUserProfile((prev) => ({ ...prev, ...cachedProfile.data }));
        if (cachedVerif?.data) setVerificationData((prev) => ({ ...prev, ...cachedVerif.data }));
      } catch {}

      setIsLoadingProfile(true);
      await Promise.all([loadProfile(), loadDashboardMetrics()]);
      setIsLoadingProfile(false);
    }
    initData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGuestMode, activeEmail, activeUserId]);

  useFocusEffect(
    React.useCallback(() => {
      if (!isGuestMode) {
        loadProfile();
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isGuestMode, activeEmail, activeUserId])
  );

  const handleRefresh = async () => {
    if (isGuestMode) return;
    setIsRefreshing(true);
    await Promise.all([loadProfile(), loadDashboardMetrics()]);
    setIsRefreshing(false);
  };

  const firstName =
    userProfile.first_name ||
    (userProfile.fullName ? userProfile.fullName.split(" ")[0] : "Citizen");

  const cityName = process.env.EXPO_PUBLIC_CITY_NAME || 'Caloocan City';
  const locationLabel = userProfile.barangay
    ? `${userProfile.barangay}, ${cityName}`
    : `${cityName} Resident`;

  const dm = isDarkMode;
  const C = {
    bg: dm ? "#0B132B" : "#F6F8FA",
    surface: dm ? "#1C2541" : "#FFFFFF",
    border: dm ? "#3A506B" : "#E5E7EB",
    textPrimary: dm ? "#F8FAFC" : "#111827",
    textSecondary: dm ? "#94A3B8" : "#667085",
    blue: dm ? "#38BDF8" : "#176B87",
    blueLight: dm ? "#0F2942" : "#EBF5FB",
  };

  if (isLoadingProfile) {
    return <HomeScreenSkeleton />;
  }

  return (
    <View style={[styles.container, { backgroundColor: C.bg }]}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 124, 136) },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          !isGuestMode ? (
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor="#176B87"
            />
          ) : undefined
        }
      >
        {/* TOP HERO BANNER WITH EDGE-TO-EDGE CITYHALL BACKGROUND */}
        <View style={styles.heroContainer}>
          <ImageBackground
            source={
              isDarkMode
                ? require("@/assets/images/cityhall-dark.png")
                : require("@/assets/images/cityhall.png")
            }
            style={styles.heroBackground}
            imageStyle={styles.heroImageStyle}
            resizeMode="cover"
          >
            <View style={styles.heroOverlay}>
              <Text style={[styles.heroGreetingText, { color: dm ? "#F8FAFC" : "#1E293B" }]}>
                {getGreeting()}, {firstName} 👋
              </Text>
              <Text style={[styles.heroSubText, { color: dm ? "#CBD5E1" : "#64748B" }]}>
                {locationLabel}
              </Text>
            </View>
          </ImageBackground>
        </View>

        {/* MAIN PADDED CONTAINER WITH OVERLAY CIVIC ACTIVITY CARD */}
        <View style={styles.bodyContent}>
          {/* CIVIC ACTIVITY CARD */}
          <View
            style={[
              styles.civicCard,
              { backgroundColor: C.surface, borderColor: C.border },
            ]}
          >
            <View style={styles.civicCardHeader}>
              <Text style={[styles.civicCardTitle, { color: C.textPrimary }]}>
                My Civic Activity
              </Text>
              <TouchableOpacity
                onPress={() => router.push("/(tabs)/tracker")}
                style={styles.viewAllRow}
                activeOpacity={0.7}
              >
                <Text style={[styles.viewAllText, { color: dm ? "#38BDF8" : "#2563EB" }]}>
                  View all
                </Text>
                <IconSymbol name="chevron.right" size={14} color={dm ? "#38BDF8" : "#2563EB"} />
              </TouchableOpacity>
            </View>

            {/* 4 ROUNDED PILLAR CARDS */}
            {(() => {
              const isLoadingCounts = summaryCounts === null && !isSummaryError && !isGuestMode;
              const inReviewCount = summaryCounts ? summaryCounts.active_requests_count : 0;
              const completedCount = summaryCounts
                ? summaryCounts.ready_documents_count + summaryCounts.grant_release_count
                : 0;
              const totalCount = inReviewCount + completedCount;

              return (
                <View style={styles.pillarGrid}>
                  {/* PILLAR 1: Total Requests */}
                  <TouchableOpacity
                    style={[
                      styles.pillarCard,
                      { backgroundColor: dm ? "#0F1E36" : "#EFF6FF" },
                    ]}
                    onPress={() => router.push("/(tabs)/tracker")}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.pillarIconBadge, { backgroundColor: "#2563EB" }]}>
                      <IconSymbol name="doc.text.fill" size={20} color="#FFFFFF" />
                    </View>
                    <Text style={[styles.pillarValue, { color: C.textPrimary }]}>
                      {isLoadingCounts ? "..." : totalCount}
                    </Text>
                    <Text style={[styles.pillarLabel, { color: C.textSecondary }]}>
                      Total{"\n"}Requests
                    </Text>
                  </TouchableOpacity>

                  {/* PILLAR 2: In Review */}
                  <TouchableOpacity
                    style={[
                      styles.pillarCard,
                      { backgroundColor: dm ? "#291D07" : "#FFFBEB" },
                    ]}
                    onPress={() => router.push("/(tabs)/tracker")}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.pillarIconBadge, { backgroundColor: "#D97706" }]}>
                      <IconSymbol name="clock.fill" size={20} color="#FFFFFF" />
                    </View>
                    <Text style={[styles.pillarValue, { color: C.textPrimary }]}>
                      {isLoadingCounts ? "..." : inReviewCount}
                    </Text>
                    <Text style={[styles.pillarLabel, { color: C.textSecondary }]}>
                      In{"\n"}Review
                    </Text>
                  </TouchableOpacity>

                  {/* PILLAR 3: Completed */}
                  <TouchableOpacity
                    style={[
                      styles.pillarCard,
                      { backgroundColor: dm ? "#052818" : "#F0FDF4" },
                    ]}
                    onPress={() => router.push("/(tabs)/tracker")}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.pillarIconBadge, { backgroundColor: "#16A34A", borderRadius: 20 }]}>
                      <IconSymbol name="checkmark.circle.fill" size={20} color="#FFFFFF" />
                    </View>
                    <Text style={[styles.pillarValue, { color: C.textPrimary }]}>
                      {isLoadingCounts ? "..." : completedCount}
                    </Text>
                    <Text style={[styles.pillarLabel, { color: C.textSecondary }]}>
                      Completed{"\n"}Services
                    </Text>
                  </TouchableOpacity>

                  {/* PILLAR 4: Digital Resident ID */}
                  {(() => {
                    const vStatus = verificationData.status;
                    const isApproved =
                      vStatus === 'Approved' ||
                      userProfile.isVerified ||
                      Number(session.user?.is_citizen_verified) === 1;
                    const isPending = vStatus === 'Pending' || vStatus === 'Under_Review';
                    const isRework = vStatus === 'Returned_For_Correction';
                    const isDeclined = vStatus === 'Rejected';

                    let pillarBadgeBg = dm ? '#0F1E36' : '#EFF6FF';
                    let pillarBadgeColor = dm ? '#38BDF8' : '#2563EB';
                    let pillarStatusLabel = 'Get ID';

                    if (isApproved) {
                      pillarBadgeBg = dm ? '#052818' : '#DCFCE7';
                      pillarBadgeColor = '#16A34A';
                      pillarStatusLabel = 'Active';
                    } else if (isPending) {
                      pillarBadgeBg = dm ? '#291D07' : '#FEF3C7';
                      pillarBadgeColor = '#D97706';
                      pillarStatusLabel = 'Pending';
                    } else if (isRework) {
                      pillarBadgeBg = dm ? '#301306' : '#FFEDD5';
                      pillarBadgeColor = '#EA580C';
                      pillarStatusLabel = 'Action';
                    } else if (isDeclined) {
                      pillarBadgeBg = dm ? '#300808' : '#FEE2E2';
                      pillarBadgeColor = '#DC2626';
                      pillarStatusLabel = 'Declined';
                    }

                    return (
                      <TouchableOpacity
                        style={[
                          styles.pillarCard,
                          { backgroundColor: dm ? '#210C36' : '#FAF5FF' },
                        ]}
                        onPress={handleVerifyPress}
                        activeOpacity={0.8}
                        accessibilityRole="button"
                        accessibilityLabel={`Digital Resident ID: ${pillarStatusLabel}`}
                      >
                        <View style={[styles.pillarIconBadge, { backgroundColor: '#9333EA' }]}>
                          <IconSymbol name="person.text.rectangle.fill" size={20} color="#FFFFFF" />
                        </View>
                        <View
                          style={{
                            paddingHorizontal: 6,
                            paddingVertical: 2,
                            borderRadius: 8,
                            backgroundColor: pillarBadgeBg,
                            marginBottom: 4,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: '800',
                              color: pillarBadgeColor,
                              textAlign: 'center',
                            }}
                            numberOfLines={1}
                          >
                            {pillarStatusLabel}
                          </Text>
                        </View>
                        <Text style={[styles.pillarLabel, { color: C.textSecondary }]}>
                          Digital{'\n'}Resident ID
                        </Text>
                      </TouchableOpacity>
                    );
                  })()}
                </View>
              );
            })()}

            {/* BOTTOM PAGINATION INDICATOR BAR */}
            <View style={styles.paginationRow}>
              <View style={[styles.paginationPillActive, { backgroundColor: dm ? '#38BDF8' : '#2563EB' }]} />
              <View style={[styles.paginationPill, { backgroundColor: dm ? '#334155' : '#E2E8F0' }]} />
            </View>
          </View>

          {/* OFFLINE NOTICE BANNER */}
          <OfflineNotice
            visible={isOfflineFallback}
            onRetry={handleRefresh}
            isRetrying={isRefreshing}
            style={{ marginHorizontal: 0, marginBottom: 14 }}
          />

          {/* DYNAMIC CITIZEN VERIFICATION ONBOARDING BANNER */}
          {verificationData.status !== 'Approved' && !userProfile.isVerified && Number(session.user?.is_citizen_verified) !== 1 && (() => {
            const vStatus = verificationData.status;
            let bannerBg = dm ? '#0284C7' : '#176B87';
            let iconName: any = 'checkmark.seal.fill';
            let bannerTitle = 'Verify Your Citizenship';
            let bannerSub =
              'Complete identity verification to access official Digital Resident IDs, scholarship releases, and municipal services.';
            let buttonText = 'Verify Now';

            if (vStatus === 'Pending' || vStatus === 'Under_Review') {
              bannerBg = '#D97706';
              iconName = 'clock.fill';
              bannerTitle = 'Verification Under Review';
              bannerSub =
                'City Civil Registry staff are verifying your documents. Tap to check status.';
              buttonText = 'Check Status';
            } else if (vStatus === 'Returned_For_Correction') {
              bannerBg = '#EA580C';
              iconName = 'exclamationmark.triangle.fill';
              bannerTitle = 'Action Required: Rework Requested';
              bannerSub =
                'Admin requested corrections on your verification documents. Tap to review & resubmit.';
              buttonText = 'Review Now';
            } else if (vStatus === 'Rejected') {
              bannerBg = '#DC2626';
              iconName = 'xmark.circle.fill';
              bannerTitle = 'Application Declined';
              bannerSub =
                'Tap to review administrative reason and resubmit your verification.';
              buttonText = 'Review';
            }

            return (
              <TouchableOpacity
                style={[
                  styles.registerNowBanner,
                  { backgroundColor: bannerBg },
                ]}
                onPress={handleVerifyPress}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={bannerTitle}
              >
                <View style={styles.registerNowBannerLeft}>
                  <View style={styles.registerNowIconBox}>
                    <IconSymbol name={iconName} size={20} color="#FFFFFF" />
                  </View>
                  <View style={styles.registerNowTextBlock}>
                    <Text style={styles.registerNowBannerText}>
                      {bannerTitle}
                    </Text>
                    <Text style={styles.registerNowBannerSub} numberOfLines={2}>
                      {bannerSub}
                    </Text>
                  </View>
                </View>
                <View style={styles.registerNowBtn}>
                  <Text style={styles.registerNowBtnText}>{buttonText}</Text>
                  <IconSymbol name="chevron.right" size={12} color="#FFFFFF" />
                </View>
              </TouchableOpacity>
            );
          })()}

          {/* SEARCH BAR CONTAINER */}
          <View
            style={[
              styles.searchBar,
              { backgroundColor: C.surface, borderColor: C.border },
            ]}
          >
            <IconSymbol
              name="magnifyingglass"
              size={20}
              color={C.textSecondary}
            />
            <TextInput
              style={[styles.searchInput, { color: C.textPrimary }]}
              placeholder="Search services, permits, announcements..."
              placeholderTextColor={C.textSecondary}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 ? (
              <TouchableOpacity
                onPress={() => setSearchQuery("")}
                style={styles.clearBtn}
              >
                <Text style={[styles.clearText, { color: C.textSecondary }]}>
                  x
                </Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                onPress={() => setIsQrModalVisible(true)}
                style={styles.scanBtn}
                activeOpacity={0.7}
              >
                <IconSymbol
                  name="qrcode.viewfinder"
                  size={20}
                  color={dm ? "#38BDF8" : "#0284C7"}
                />
              </TouchableOpacity>
            )}
          </View>

        {/* SECTION 4: SERVICE LAUNCHER */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: C.textPrimary }]}>
              City Services
            </Text>
            <TouchableOpacity onPress={() => router.push("/(tabs)/services")}>
              <Text style={[styles.sectionLink, { color: C.blue }]}>
                View all
              </Text>
            </TouchableOpacity>
          </View>
          <View style={styles.serviceGrid}>
            <TouchableOpacity
              style={[
                styles.serviceItem,
                { backgroundColor: C.surface, borderColor: C.border },
              ]}
              onPress={() => setUnderDevModal({ visible: true, serviceName: "Barangay Clearance" })}
              activeOpacity={0.8}
            >
              <View
                style={[
                  styles.serviceIconBox,
                  { backgroundColor: C.blueLight },
                ]}
              >
                <IconSymbol
                  name="person.text.rectangle.fill"
                  size={20}
                  color={C.blue}
                />
              </View>
              <View style={styles.serviceTextBlock}>
                <Text
                  style={[styles.serviceItemTitle, { color: C.textPrimary }]}
                  numberOfLines={1}
                >
                  Barangay Clearance
                </Text>
                <Text
                  style={[styles.serviceItemSub, { color: C.textSecondary }]}
                  numberOfLines={1}
                >
                  Documents and ID
                </Text>
              </View>
              <IconSymbol
                name="chevron.right"
                size={14}
                color={C.textSecondary}
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.serviceItem,
                { backgroundColor: C.surface, borderColor: C.border },
              ]}
              onPress={() => setUnderDevModal({ visible: true, serviceName: "Business Permit" })}
              activeOpacity={0.8}
            >
              <View
                style={[
                  styles.serviceIconBox,
                  { backgroundColor: C.blueLight },
                ]}
              >
                <IconSymbol name="briefcase.fill" size={20} color={C.blue} />
              </View>
              <View style={styles.serviceTextBlock}>
                <Text
                  style={[styles.serviceItemTitle, { color: C.textPrimary }]}
                  numberOfLines={1}
                >
                  Business Permit
                </Text>
                <Text
                  style={[styles.serviceItemSub, { color: C.textSecondary }]}
                  numberOfLines={1}
                >
                  Apply and renew
                </Text>
              </View>
              <IconSymbol
                name="chevron.right"
                size={14}
                color={C.textSecondary}
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.serviceItem,
                { backgroundColor: C.surface, borderColor: C.border },
              ]}
              onPress={() => setUnderDevModal({ visible: true, serviceName: "Real Property Tax" })}
              activeOpacity={0.8}
            >
              <View
                style={[
                  styles.serviceIconBox,
                  { backgroundColor: C.blueLight },
                ]}
              >
                <IconSymbol name="creditcard.fill" size={20} color={C.blue} />
              </View>
              <View style={styles.serviceTextBlock}>
                <Text
                  style={[styles.serviceItemTitle, { color: C.textPrimary }]}
                  numberOfLines={1}
                >
                  Real Property Tax
                </Text>
                <Text
                  style={[styles.serviceItemSub, { color: C.textSecondary }]}
                  numberOfLines={1}
                >
                  View and pay
                </Text>
              </View>
              <IconSymbol
                name="chevron.right"
                size={14}
                color={C.textSecondary}
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.serviceItem,
                { backgroundColor: C.surface, borderColor: C.border },
              ]}
              onPress={handleEducationPress}
              activeOpacity={0.8}
            >
              <View
                style={[
                  styles.serviceIconBox,
                  { backgroundColor: C.blueLight },
                ]}
              >
                <IconSymbol name="book.closed.fill" size={20} color={C.blue} />
              </View>
              <View style={styles.serviceTextBlock}>
                <Text
                  style={[styles.serviceItemTitle, { color: C.textPrimary }]}
                  numberOfLines={1}
                >
                  Education and Scholarship
                </Text>
                <Text
                  style={[styles.serviceItemSub, { color: C.textSecondary }]}
                  numberOfLines={1}
                >
                  Programs and grants
                </Text>
              </View>
              <IconSymbol
                name="chevron.right"
                size={14}
                color={C.textSecondary}
              />
            </TouchableOpacity>
          </View>
          <View style={[styles.shortcutRow, { backgroundColor: C.surface, borderColor: C.border }]}>
            <TouchableOpacity
              style={styles.shortcutItem}
              onPress={() => router.push('/health' as any)}
              activeOpacity={0.8}
            >
              <IconSymbol name="cross.case.fill" size={15} color={C.blue} />
              <Text style={[styles.shortcutText, { color: C.textPrimary }]}>
                Health and Medical
              </Text>
            </TouchableOpacity>
            <View
              style={[styles.shortcutDivider, { backgroundColor: C.border }]}
            />
            <TouchableOpacity
              style={styles.shortcutItem}
              onPress={() => router.push("/(tabs)/services")}
              activeOpacity={0.8}
            >
              <Text style={[styles.shortcutText, { color: C.blue }]}>
                More City Services
              </Text>
              <IconSymbol name="chevron.right" size={14} color={C.blue} />
            </TouchableOpacity>
          </View>
        </View>

        {/* SECTION 5: MY ACTIVITY */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: C.textPrimary }]}>
              My Activity
            </Text>
            <TouchableOpacity onPress={() => router.push("/(tabs)/tracker")}>
              <Text style={[styles.sectionLink, { color: C.blue }]}>
                View all
              </Text>
            </TouchableOpacity>
          </View>
          <View
            style={[
              styles.activityCard,
              { backgroundColor: C.surface, borderColor: C.border },
            ]}
          >
            {recentActivity.length > 0 ? (
              recentActivity.map((item, index) => {
                const statusColor = getStatusColor(item.status);
                const isLast = index === recentActivity.length - 1;
                return (
                  <View key={item.id}>
                    <TouchableOpacity
                      style={styles.activityRow}
                      onPress={() => router.push("/(tabs)/tracker")}
                      activeOpacity={0.8}
                    >
                      <View
                        style={[
                          styles.activityIconBox,
                          { backgroundColor: C.blueLight },
                        ]}
                      >
                        <IconSymbol
                          name={getActivityIcon(item.domainId) as any}
                          size={16}
                          color={C.blue}
                        />
                      </View>
                      <View style={styles.activityInfo}>
                        <Text
                          style={[styles.activityTitle, { color: C.textPrimary }]}
                          numberOfLines={1}
                        >
                          {item.serviceTitle}
                        </Text>
                        <Text
                          style={[
                            styles.activityMeta,
                            { color: C.textSecondary },
                          ]}
                        >
                          Updated {item.updatedAt}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.statusBadge,
                          { backgroundColor: statusColor.bg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusBadgeText,
                            { color: statusColor.text },
                          ]}
                        >
                          {item.status}
                        </Text>
                      </View>
                    </TouchableOpacity>
                    {!isLast && (
                      <View
                        style={[styles.rowDivider, { backgroundColor: C.border }]}
                      />
                    )}
                  </View>
                );
              })
            ) : (
              <View style={{ padding: 20, alignItems: "center" }}>
                <Text style={{ color: C.textSecondary, fontSize: 13 }}>
                  No recent health &amp; sanitation activity.
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* SECTION 6: CITY UPDATES */}
        <View style={[styles.sectionBlock, styles.lastSection]}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: C.textPrimary }]}>
              Health &amp; Sanitation Updates
            </Text>
            <TouchableOpacity
              onPress={() => router.push("/(tabs)/notifications")}
            >
              <Text style={[styles.sectionLink, { color: C.blue }]}>
                See all
              </Text>
            </TouchableOpacity>
          </View>
          {liveAnnouncements.length === 0 ? (
            <View
              style={[
                styles.secondaryRow,
                { backgroundColor: C.surface, borderColor: C.border },
              ]}
            >
              <View style={styles.secondaryLeft}>
                <Text style={[styles.secondaryCategory, { color: C.blue }]}>
                  CITY HEALTH OFFICE
                </Text>
                <Text style={[styles.secondaryTitle, { color: C.textPrimary }]}>
                  No active advisories right now
                </Text>
                <Text style={[styles.secondaryDate, { color: C.textSecondary }]}>
                  Official Caloocan Health &amp; Sanitation updates will appear here.
                </Text>
              </View>
            </View>
          ) : null}
          {liveAnnouncements[0] && (
            <TouchableOpacity
              style={[
                styles.featuredCard,
                { backgroundColor: C.surface, borderColor: C.border },
              ]}
              onPress={() => setSelectedAnnouncement(liveAnnouncements[0])}
              activeOpacity={0.85}
            >
              <View style={styles.featuredAccent} />
              <View style={styles.featuredContent}>
                <View style={styles.featuredTopRow}>
                  <View style={styles.emergencyBadge}>
                    <Text style={styles.emergencyBadgeText}>
                      {liveAnnouncements[0].category}
                    </Text>
                  </View>
                  <Text
                    style={[styles.featuredDate, { color: C.textSecondary }]}
                  >
                    {liveAnnouncements[0].date}
                  </Text>
                </View>
                <Text
                  style={[styles.featuredTitle, { color: C.textPrimary }]}
                  numberOfLines={2}
                >
                  {liveAnnouncements[0].title}
                </Text>
                <Text
                  style={[styles.featuredSummary, { color: C.textSecondary }]}
                  numberOfLines={2}
                >
                  {liveAnnouncements[0].summary}
                </Text>
                <View style={styles.featuredFooter}>
                  <Text
                    style={[styles.featuredDept, { color: C.textSecondary }]}
                  >
                    {liveAnnouncements[0].department}
                  </Text>
                  <View style={styles.readRow}>
                    <Text style={[styles.readText, { color: C.blue }]}>
                      Read advisory
                    </Text>
                    <IconSymbol name="chevron.right" size={13} color={C.blue} />
                  </View>
                </View>
              </View>
            </TouchableOpacity>
          )}
          {liveAnnouncements[1] && (
            <TouchableOpacity
              style={[
                styles.secondaryRow,
                { backgroundColor: C.surface, borderColor: C.border },
              ]}
              onPress={() => setSelectedAnnouncement(liveAnnouncements[1])}
              activeOpacity={0.85}
            >
              <View style={styles.secondaryLeft}>
                <Text style={[styles.secondaryCategory, { color: C.blue }]}>
                  HEALTH ADVISORY
                </Text>
                <Text
                  style={[styles.secondaryTitle, { color: C.textPrimary }]}
                  numberOfLines={1}
                >
                  {liveAnnouncements[1].title}
                </Text>
                <Text
                  style={[styles.secondaryDate, { color: C.textSecondary }]}
                >
                  {liveAnnouncements[1].date}
                </Text>
              </View>
              <IconSymbol
                name="chevron.right"
                size={16}
                color={C.textSecondary}
              />
            </TouchableOpacity>
          )}
        </View>
        </View>
      </ScrollView>

      {/* MODAL 1: QR PASS */}
      <Modal
        visible={isQrModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setIsQrModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.qrModalContainer,
              dm && {
                backgroundColor: "#1C2541",
                borderColor: "#3A506B",
                borderWidth: 1,
              },
            ]}
          >
            <View style={styles.qrModalHeader}>
              <Text style={[styles.qrModalTitle, dm && { color: "#F8FAFC" }]}>
                Civentral Resident Pass
              </Text>
              <TouchableOpacity
                onPress={() => setIsQrModalVisible(false)}
                style={[
                  styles.modalCloseBtn,
                  dm && { backgroundColor: "#0B132B" },
                ]}
              >
                <Text
                  style={[styles.modalCloseText, dm && { color: "#F8FAFC" }]}
                >
                  x
                </Text>
              </TouchableOpacity>
            </View>
            <View
              style={[
                styles.qrCodeBox,
                dm && {
                  backgroundColor: "#FFFFFF",
                  padding: 12,
                  borderRadius: 16,
                },
              ]}
            >
              <IconSymbol name="qrcode" size={180} color="#0F172A" />
            </View>
            <Text style={[styles.qrCitizenName, dm && { color: "#F8FAFC" }]}>
              {userProfile.fullName || "Citizen Resident"}
            </Text>
            <Text style={[styles.qrCitizenId, dm && { color: "#38BDF8" }]}>
              {userProfile.citizenId || "CITIZEN-PASS"}
            </Text>
            <View style={styles.qrBadgeWrapper}>
              <Badge
                label={
                  userProfile.isVerified || verificationData.status === 'Approved'
                    ? `VERIFIED CITIZEN • ${cityName.toUpperCase()}`
                    : isGuestMode
                    ? `GUEST PASS • ${cityName.toUpperCase()}`
                    : `ACTIVE RESIDENT • ${cityName.toUpperCase()}`
                }
                variant={
                  userProfile.isVerified || verificationData.status === 'Approved'
                    ? "success"
                    : isGuestMode
                    ? "neutral"
                    : "info"
                }
                style={{
                  alignSelf: "center",
                }}
                textStyle={{
                  textAlign: "center",
                }}
              />
            </View>
            <Text
              style={[styles.qrInstructionText, dm && { color: "#CBD5E1" }]}
            >
              Scan this QR code at City Hall entry checkpoints, Barangay Health
              Centers, or Civic Service counters.
            </Text>
            <TouchableOpacity
              style={styles.primaryModalBtn}
              onPress={() => setIsQrModalVisible(false)}
              activeOpacity={0.85}
            >
              <Text style={styles.primaryModalBtnText}>Close Digital Pass</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* MODAL 2: ANNOUNCEMENT DETAIL */}
      <Modal
        visible={selectedAnnouncement !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedAnnouncement(null)}
      >
        <View style={styles.modalOverlay}>
          {selectedAnnouncement ? (
            <View
              style={[
                styles.announcementModalContainer,
                dm && {
                  backgroundColor: "#1C2541",
                  borderColor: "#3A506B",
                  borderWidth: 1,
                },
              ]}
            >
              <View style={styles.qrModalHeader}>
                <Badge
                  label={selectedAnnouncement.category}
                  variant={selectedAnnouncement.badgeVariant}
                />
                <TouchableOpacity
                  onPress={() => setSelectedAnnouncement(null)}
                  style={[
                    styles.modalCloseBtn,
                    dm && { backgroundColor: "#0B132B" },
                  ]}
                >
                  <Text
                    style={[styles.modalCloseText, dm && { color: "#F8FAFC" }]}
                  >
                    x
                  </Text>
                </TouchableOpacity>
              </View>
              <ScrollView style={{ maxHeight: 380, marginVertical: 12 }}>
                <Text
                  style={[styles.ancModalTitle, dm && { color: "#F8FAFC" }]}
                >
                  {selectedAnnouncement.title}
                </Text>
                <Text style={[styles.ancModalDate, dm && { color: "#94A3B8" }]}>
                  {selectedAnnouncement.date}
                </Text>
                <Text style={[styles.ancModalDept, dm && { color: "#38BDF8" }]}>
                  Issued by: {selectedAnnouncement.department}
                </Text>
                <View
                  style={[
                    styles.ancModalDivider,
                    dm && { backgroundColor: "#3A506B" },
                  ]}
                />
                <Text style={[styles.ancModalBody, dm && { color: "#CBD5E1" }]}>
                  {selectedAnnouncement.fullBody}
                </Text>
              </ScrollView>
              <TouchableOpacity
                style={styles.primaryModalBtn}
                onPress={() => setSelectedAnnouncement(null)}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryModalBtnText}>
                  Dismiss Announcement
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      </Modal>

      {/* Reusable Under Development Modal */}
      <UnderDevelopmentModal
        visible={underDevModal.visible}
        serviceName={underDevModal.serviceName}
        onClose={() => setUnderDevModal({ visible: false, serviceName: "" })}
      />

      {/* Reusable Auth Gate Modal for Guests */}
      <AuthGateModal
        visible={isAuthGateVisible}
        title={authGateContent.title}
        message={authGateContent.message}
        onClose={() => setIsAuthGateVisible(false)}
      />
    </View>
  );
}

// Re-export modals for backward compatibility
export { ApplySanitationPermitModal, BookAppointmentModal } from '@/src/features/services/components/HealthServiceModals';
