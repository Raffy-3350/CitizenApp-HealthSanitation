import { AuthGateModal } from "@/src/components/common/AuthGateModal";
import { Badge } from "@/src/components/ui/Badge";
import { IconSymbol } from "@/src/components/ui/icon-symbol";
import { useLanguage } from "@/src/context/LanguageContext";
import { useTheme } from "@/src/context/ThemeContext";
import { AuthService } from "@/src/services/auth-service";
import { useHealthRecordsState } from "@/src/services/health-records-store";
import {
  CitizenProfileData,
  FamilyMember,
  HealthRecord,
  ProfileService,
} from "@/src/services/profile-service";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Clipboard,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import {
  resolveCardAssetUrl,
  resolveCitizenCategory,
} from "./components/OfficialCitizenCard";
import { CitizenQrModal } from "./profile/modals/CitizenQrModal";
import { styles } from "./styles/ProfileScreen.styles";
import { isApprovedVerificationStatus } from "./verification/VerificationStatusGuards";

const CITY_NAME = process.env.EXPO_PUBLIC_CITY_NAME || "Caloocan City";

function getHeroStatusBadgeConfig(params: {
  isVerified: boolean;
  isGuestMode: boolean;
  isUnderReview: boolean;
  isReturned: boolean;
  isRejected: boolean;
  isDarkMode: boolean;
}) {
  const { isVerified, isGuestMode, isUnderReview, isReturned, isRejected, isDarkMode } = params;
  if (isVerified) {
    return {
      label: "VERIFIED RESIDENT",
      bg: isDarkMode ? "#064E3B" : "#DCFCE7",
      border: isDarkMode ? "#059669" : "#BBF7D0",
      text: isDarkMode ? "#4ADE80" : "#15803D",
      icon: "checkmark-circle" as const,
    };
  }
  if (isGuestMode) {
    return {
      label: "GUEST SESSION",
      bg: isDarkMode ? "#1C2541" : "#F1F5F9",
      border: isDarkMode ? "#3A506B" : "#CBD5E1",
      text: isDarkMode ? "#94A3B8" : "#475569",
      icon: "person-outline" as const,
    };
  }
  if (isReturned) {
    return {
      label: "ACTION REQUIRED",
      bg: isDarkMode ? "rgba(234, 88, 12, 0.2)" : "#FFEDD5",
      border: isDarkMode ? "#EA580C" : "#FED7AA",
      text: isDarkMode ? "#FDBA74" : "#C2410C",
      icon: "alert-circle-outline" as const,
    };
  }
  if (isRejected) {
    return {
      label: "VERIFICATION DECLINED",
      bg: isDarkMode ? "#3B1D28" : "#FEE2E2",
      border: isDarkMode ? "#991B1B" : "#FECACA",
      text: isDarkMode ? "#F87171" : "#B91C1C",
      icon: "close-circle-outline" as const,
    };
  }
  if (isUnderReview) {
    return {
      label: "UNDER REVIEW",
      bg: isDarkMode ? "rgba(217, 119, 6, 0.2)" : "#FEF3C7",
      border: isDarkMode ? "#B45309" : "#FDE68A",
      text: isDarkMode ? "#FBBF24" : "#B45309",
      icon: "time-outline" as const,
    };
  }
  return {
    label: "UNVERIFIED",
    bg: isDarkMode ? "#1C2541" : "#F1F5F9",
    border: isDarkMode ? "#3A506B" : "#CBD5E1",
    text: isDarkMode ? "#CBD5E1" : "#475569",
    icon: "shield-outline" as const,
  };
}

function formatVerifiedMunicipalAddress(data: any): string {
  if (!data) return "";
  const barangayRaw = String(data.barangay || "").trim();
  const barangayPart = barangayRaw
    ? /^barangay\b/i.test(barangayRaw)
      ? barangayRaw
      : `Barangay ${barangayRaw}`
    : "";

  const districtRaw = String(data.district || "").trim();
  const districtPart = districtRaw
    ? /^district\b/i.test(districtRaw)
      ? districtRaw
      : `District ${districtRaw}`
    : "";

  const parts = [
    data.street_address,
    barangayPart,
    districtPart,
    data.city || CITY_NAME,
  ].filter(Boolean);

  return parts.length > 0 ? parts.join(", ") : String(data.address || "");
}

function SkeletonItem({
  width,
  height,
  borderRadius = 8,
  style,
}: {
  width?: number | string;
  height: number;
  borderRadius?: number;
  style?: any;
}) {
  const { isDarkMode } = useTheme();
  const opacity = useRef(new Animated.Value(0.35)).current;

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.85,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.35,
          duration: 700,
          useNativeDriver: true,
        }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [opacity]);

  const baseColor = isDarkMode ? "#2A3656" : "#E2E8F0";

  return (
    <Animated.View
      style={[
        {
          width: width ?? "100%",
          height,
          borderRadius,
          backgroundColor: baseColor,
          opacity,
        },
        style,
      ]}
    />
  );
}

function ProfileSkeletonLoading({ isDarkMode }: { isDarkMode: boolean }) {
  return (
    <View
      style={[styles.container, isDarkMode && { backgroundColor: "#0B132B" }]}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header Card Skeleton */}
        <View
          style={[
            styles.headerCard,
            isDarkMode && {
              backgroundColor: "#1C2541",
              borderColor: "#3A506B",
            },
          ]}
        >
          <View style={styles.avatarRow}>
            <SkeletonItem width={64} height={64} borderRadius={32} />
            <View style={[styles.headerInfo, { gap: 8 }]}>
              <SkeletonItem width="75%" height={22} borderRadius={6} />
              <SkeletonItem width="55%" height={14} borderRadius={4} />
              <SkeletonItem width="65%" height={14} borderRadius={4} />
            </View>
            <SkeletonItem width={50} height={50} borderRadius={12} />
          </View>
          <View style={[styles.badgesRow, { marginTop: 16 }]}>
            <SkeletonItem width={120} height={24} borderRadius={12} />
            <View style={styles.badgeSpacer} />
            <SkeletonItem width={140} height={24} borderRadius={12} />
          </View>
        </View>

        {/* Tab Switcher Skeleton */}
        <View
          style={[
            styles.tabBarContainer,
            isDarkMode && {
              backgroundColor: "#1C2541",
              borderColor: "#3A506B",
            },
          ]}
        >
          <SkeletonItem width="48%" height={38} borderRadius={10} />
          <SkeletonItem width="48%" height={38} borderRadius={10} />
        </View>

        {/* Section Card 1 Skeleton */}
        <View
          style={[
            styles.card,
            isDarkMode && {
              backgroundColor: "#1C2541",
              borderColor: "#3A506B",
            },
            { gap: 16, padding: 18 },
          ]}
        >
          <SkeletonItem width={180} height={20} borderRadius={6} />
          <View style={{ gap: 12 }}>
            <SkeletonItem height={48} borderRadius={10} />
            <SkeletonItem height={48} borderRadius={10} />
            <SkeletonItem height={48} borderRadius={10} />
            <SkeletonItem height={48} borderRadius={10} />
          </View>
        </View>

        {/* Section Card 2 Skeleton */}
        <View
          style={[
            styles.card,
            isDarkMode && {
              backgroundColor: "#1C2541",
              borderColor: "#3A506B",
            },
            { gap: 16, padding: 18, marginTop: 16 },
          ]}
        >
          <SkeletonItem width={160} height={20} borderRadius={6} />
          <View style={{ gap: 12 }}>
            <SkeletonItem height={54} borderRadius={12} />
            <SkeletonItem height={54} borderRadius={12} />
            <SkeletonItem height={54} borderRadius={12} />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

// ─── Privacy Policy Modal Styles ──────────────────────────────────────────────

const privacyStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "flex-end",
  },
  container: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: "92%",
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#176B87",
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  headerIconRing: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.22)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  headerSub: {
    fontSize: 11,
    color: "rgba(255,255,255,0.8)",
    marginTop: 1,
  },
  headerCloseBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8,
  },
  headerCloseBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  scrollReminderBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FFFBEB",
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: "#FDE68A",
  },
  scrollReminderIcon: {
    fontSize: 14,
    color: "#D97706",
  },
  scrollReminderText: {
    fontSize: 12,
    color: "#92400E",
    flex: 1,
  },
  scrollCompleteBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#F0FDF4",
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: "#BBF7D0",
  },
  scrollCompleteIcon: {
    fontSize: 14,
    color: "#16A34A",
    fontWeight: "700",
  },
  scrollCompleteText: {
    fontSize: 12,
    color: "#15803D",
    fontWeight: "600",
    flex: 1,
  },
  scrollBody: {
    flex: 1,
  },
  scrollContent: {
    padding: 14,
    gap: 12,
    paddingBottom: 20,
  },
  introCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 14,
    gap: 6,
  },
  introTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#0F172A",
    lineHeight: 19,
  },
  introSub: {
    fontSize: 12,
    color: "#176B87",
    lineHeight: 17,
  },
  sectionCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 14,
    gap: 8,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  sectionNumberBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#176B87",
    alignItems: "center",
    justifyContent: "center",
  },
  sectionNumber: {
    fontSize: 13,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
  },
  sectionSummary: {
    fontSize: 12,
    fontWeight: "600",
    color: "#374151",
    fontStyle: "italic",
  },
  bulletRow: {
    flexDirection: "row",
    gap: 6,
    paddingLeft: 4,
  },
  bullet: {
    fontSize: 12,
    color: "#64748B",
    lineHeight: 18,
    marginTop: 1,
  },
  bulletText: {
    fontSize: 12,
    color: "#64748B",
    flex: 1,
    lineHeight: 18,
  },
  acknowledgmentCard: {
    backgroundColor: "#F0FDF4",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#BBF7D0",
    padding: 14,
    gap: 8,
  },
  acknowledgmentIconRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  acknowledgmentIconCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#16A34A",
    alignItems: "center",
    justifyContent: "center",
  },
  acknowledgmentCheckIcon: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
  acknowledgmentTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#15803D",
  },
  acknowledgmentBody: {
    fontSize: 12,
    color: "#166534",
    lineHeight: 18,
  },
  acknowledgmentBold: {
    fontWeight: "700",
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
  },
  footerCancelBtn: {
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  footerCancelText: {
    fontSize: 14,
    color: "#64748B",
    fontWeight: "600",
  },
  footerAgreeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#176B87",
    paddingVertical: 11,
    paddingHorizontal: 18,
    borderRadius: 12,
  },
  footerAgreeBtnDisabled: {
    backgroundColor: "#E2E8F0",
  },
  footerAgreeBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});

const languageStyles = StyleSheet.create({
  optionCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#F8FAFC",
    padding: 16,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
  },
  optionCardSelected: {
    backgroundColor: "#F0FDF4",
    borderColor: "#176B87",
  },
  flagBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#E0F2FE",
    alignItems: "center",
    justifyContent: "center",
  },
  flagText: {
    fontSize: 20,
  },
  label: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  sublabel: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
  },
  radioOuterSelected: {
    borderColor: "#176B87",
  },
  radioInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#176B87",
  },
});

export function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    isGuest?: string;
    email?: string;
    phone?: string;
    citizenUserId?: string;
    openDigitalId?: string;
  }>();

  // Check active session or params
  const session = AuthService.getCurrentUser();
  const activeEmail = session.isGuest
    ? ""
    : params.email || session.email || "";
  const activePhone = session.isGuest
    ? ""
    : params.phone || session.phone || "";
  const activeUserId = session.isGuest
    ? undefined
    : params.citizenUserId
      ? parseInt(params.citizenUserId, 10)
      : session.citizen_user_id || undefined;

  // Is Guest if session isGuest OR explicitly passed isGuest=true OR if no active contact/id is found
  const isGuestMode =
    session.isGuest ||
    params.isGuest === "true" ||
    (!activeEmail && !activePhone && !activeUserId);

  // Loading & Refresh State
  const [isLoadingApi, setIsLoadingApi] = useState(!isGuestMode);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // User Profile Data state initialized with real dynamic state (No hardcoded mock data)
  const [userProfile, setUserProfile] = useState<CitizenProfileData>({
    citizen_user_id: activeUserId || 0,
    first_name: isGuestMode ? "Guest" : "",
    middle_name: "",
    last_name: isGuestMode ? "Resident" : "",
    suffix: "",
    fullName: isGuestMode ? "Guest Resident" : "",
    initials: isGuestMode ? "GR" : "",
    email: activeEmail || (isGuestMode ? "guest@caloocan.gov.ph" : ""),
    phone: "",
    address: "",
    city: CITY_NAME,
    barangay: "",
    birthDate: "",
    civilStatus: "",
    citizenId: isGuestMode
      ? "CIV-GUEST-2026"
      : activeUserId
        ? `CIV-2026-${String(activeUserId).padStart(5, "0")}`
        : "",
    status: isGuestMode ? "Guest" : "Active",
    isVerified: false,
    registryCompleted: false,
    biometricEnabled: false,
    memberSince: "",
    lastLogin: isGuestMode ? "Current Session (Guest Mode)" : "",
  });

  // Citizen Verification & Digital ID State
  const [verificationStatus, setVerificationStatus] = useState<
    | "Not_Submitted"
    | "Pending"
    | "Under_Review"
    | "Returned_For_Correction"
    | "Approved"
    | "Rejected"
  >("Not_Submitted");
  const [verificationData, setVerificationData] = useState<any>(null);
  const [avatarPhotoError, setAvatarPhotoError] = useState(false);
  const [isAuthGateVisible, setIsAuthGateVisible] = useState(false);

  const isCitizenApproved =
    !isGuestMode &&
    (isApprovedVerificationStatus(verificationStatus) ||
      Boolean(verificationData?.is_verified) ||
      Number((session.user as any)?.is_citizen_verified) === 1);

  const effectiveCitizenIdNumber = useMemo(() => {
    return (
      verificationData?.citizen_id_number ||
      (isCitizenApproved ? userProfile.citizenId || "CAL-2026-000001" : "")
    );
  }, [verificationData, isCitizenApproved, userProfile.citizenId]);

  const verifiedPhotoUrl = useMemo(() => {
    if (!isCitizenApproved) return null;
    return resolveCardAssetUrl(verificationData?.photo_1x1_url);
  }, [isCitizenApproved, verificationData]);

  useEffect(() => {
    setAvatarPhotoError(false);
  }, [verifiedPhotoUrl]);

  const { isDarkMode } = useTheme();
  const { labels } = useLanguage();
  const [copiedId, setCopiedId] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Modals & Loading
  const [isQrModalVisible, setIsQrModalVisible] = useState(false);

  useEffect(() => {
    if (params.openDigitalId === "true") {
      setIsQrModalVisible(true);
      router.setParams({ openDigitalId: undefined });
    }
  }, [params.openDigitalId, router]);
  const [isEditProfileModalVisible, setIsEditProfileModalVisible] =
    useState(false);
  const [isLogoutModalVisible, setIsLogoutModalVisible] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Temporary Edit Form State
  const [editFirstName, setEditFirstName] = useState(userProfile.first_name || "");
  const [editLastName, setEditLastName] = useState(userProfile.last_name || "");
  const [editPhone, setEditPhone] = useState(userProfile.phone);
  const [editEmail, setEditEmail] = useState(userProfile.email);
  const [editAddress, setEditAddress] = useState(userProfile.address);
  const [editBarangay, setEditBarangay] = useState(userProfile.barangay || "");
  const [editBirthDate, setEditBirthDate] = useState(userProfile.birthDate || "");
  const [editCivilStatus, setEditCivilStatus] = useState(userProfile.civilStatus || "Single");
  const [isSaving, setIsSaving] = useState(false);

  // Family Members & Dependents State
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>(ProfileService.getInitialFamilyMembers());
  const [isAddFamilyModalVisible, setIsAddFamilyModalVisible] = useState(false);
  const [famFullName, setFamFullName] = useState("");
  const [famRelationship, setFamRelationship] = useState<'Spouse' | 'Child' | 'Parent' | 'Sibling' | 'Dependent'>('Child');
  const [famBirthDate, setFamBirthDate] = useState("");
  const [famGender, setFamGender] = useState<'Male' | 'Female'>('Female');
  const [famCitizenId, setFamCitizenId] = useState("");
  const [famContactNumber, setFamContactNumber] = useState("");

  // Health Records & History State (live from verified Supabase store)
  const { records: liveSupabaseHealthRecords, refresh: refreshLiveHealthRecords } = useHealthRecordsState();
  const [healthRecords, setHealthRecords] = useState<HealthRecord[]>(ProfileService.getInitialHealthRecords());
  const [selectedHealthRecord, setSelectedHealthRecord] = useState<HealthRecord | null>(null);

  useEffect(() => {
    if (isGuestMode) {
      setHealthRecords([]);
      return;
    }
    void refreshLiveHealthRecords();
  }, [isGuestMode, refreshLiveHealthRecords]);

  useEffect(() => {
    if (isGuestMode) {
      setHealthRecords([]);
      return;
    }
    const mapped: HealthRecord[] = liveSupabaseHealthRecords.map((r) => ({
      id: r.id,
      title: r.title,
      type:
        r.category === "IMMUNIZATION RECORD"
          ? "Immunization"
          : r.category === "SANITATION PERMIT"
            ? "Medical Clearance"
            : "Consultation",
      date: r.certificateDate || (r.createdAt ? r.createdAt.slice(0, 10) : ""),
      facility: r.address || "Caloocan City Health Center",
      doctor: "Caloocan City Health Office",
      status:
        r.status === "Verified"
          ? "Verified"
          : r.status === "In Progress"
            ? "Pending Review"
            : "Pending Review",
      details: r.description,
    }));
    setHealthRecords(mapped);
  }, [isGuestMode, liveSupabaseHealthRecords]);

  // Accordion / Dropdown Expanded States
  const [isFamilyExpanded, setIsFamilyExpanded] = useState(false);
  const [isHealthExpanded, setIsHealthExpanded] = useState(false);

  // 1. Fetch Profile & Verification Status from PHP API - Skip if Guest Mode
  const fetchProfileFromApi = async () => {
    if (isGuestMode) return;

    const identifierToUse =
      activeEmail || activePhone || userProfile.email || userProfile.phone;
    const targetUserId = activeUserId || userProfile.citizen_user_id;

    const [response, vRes] = await Promise.all([
      ProfileService.getProfile(identifierToUse, targetUserId, activePhone),
      ProfileService.getVerificationStatus(targetUserId, identifierToUse).catch(
        () => null,
      ),
    ]);

    const isReachableVerif =
      Boolean(vRes) &&
      !(
        vRes?.verification_status === "Not_Submitted" &&
        !vRes?.data &&
        typeof vRes?.message === "string" &&
        vRes.message.includes("Unable to reach")
      );

    let approvedFromVerif = false;
    let combinedVData: any = null;

    if (isReachableVerif && vRes?.verification_status) {
      setVerificationStatus(vRes.verification_status);
      combinedVData = {
        ...(vRes.data || {}),
        ...vRes,
      };
      setVerificationData(combinedVData);
      approvedFromVerif =
        isApprovedVerificationStatus(vRes.verification_status) ||
        Boolean(vRes.is_verified);
    }

    if (response.status === "success" && response.data) {
      const data = response.data;
      const isApproved =
        approvedFromVerif ||
        Boolean(data.isVerified) ||
        Number((session.user as any)?.is_citizen_verified) === 1;
      const resolvedVerifiedAddr =
        isApproved && combinedVData
          ? formatVerifiedMunicipalAddress(combinedVData)
          : "";

      setUserProfile((prev) => ({
        ...prev,
        ...data,
        first_name:
          (isApproved && combinedVData?.first_name) ||
          data.first_name ||
          prev.first_name,
        last_name:
          (isApproved && combinedVData?.last_name) ||
          data.last_name ||
          prev.last_name,
        middle_name:
          (isApproved && combinedVData?.middle_name) ||
          data.middle_name ||
          prev.middle_name,
        suffix:
          (isApproved && combinedVData?.suffix) || data.suffix || prev.suffix,
        fullName:
          (isApproved && combinedVData?.full_name) ||
          data.fullName ||
          `${data.first_name || ""} ${data.last_name || ""}`.trim() ||
          prev.fullName ||
          "Civentral Citizen",
        initials:
          data.initials ||
          (data.first_name
            ? data.first_name.charAt(0).toUpperCase()
            : prev.initials || "CC"),
        barangay:
          (isApproved && combinedVData?.barangay) ||
          data.barangay ||
          prev.barangay,
        address: resolvedVerifiedAddr || data.address || prev.address,
        citizenId:
          (isApproved && combinedVData?.citizen_id_number) ||
          data.citizenId ||
          prev.citizenId,
        status: data.status || "Active",
        isVerified: isApproved,
        registryCompleted: isApproved,
      }));
    } else if (approvedFromVerif && combinedVData) {
      const resolvedVerifiedAddr = formatVerifiedMunicipalAddress(combinedVData);
      setUserProfile((prev) => ({
        ...prev,
        citizenId: combinedVData.citizen_id_number || prev.citizenId,
        barangay: combinedVData.barangay || prev.barangay,
        address: resolvedVerifiedAddr || prev.address,
        first_name: combinedVData.first_name || prev.first_name,
        last_name: combinedVData.last_name || prev.last_name,
        middle_name: combinedVData.middle_name || prev.middle_name,
        suffix: combinedVData.suffix || prev.suffix,
        fullName: combinedVData.full_name || prev.fullName,
        isVerified: true,
        registryCompleted: true,
      }));
    }
  };

  useEffect(() => {
    async function loadData() {
      if (isGuestMode) {
        setIsLoadingApi(false);
        return;
      }
      setIsLoadingApi(true);
      await fetchProfileFromApi();
      setIsLoadingApi(false);
    }
    loadData();
  }, [isGuestMode, activeEmail, activeUserId]);

  useFocusEffect(
    useCallback(() => {
      if (!isGuestMode) {
        fetchProfileFromApi();
      }
    }, [isGuestMode, activeEmail, activeUserId]),
  );

  const handleRefresh = async () => {
    if (isGuestMode) return;
    setIsRefreshing(true);
    await fetchProfileFromApi();
    setIsRefreshing(false);
  };

  // 2. Open Edit Profile Modal with values synced
  const handleOpenEditModal = () => {
    setEditFirstName(userProfile.first_name || "");
    setEditLastName(userProfile.last_name || "");
    setEditPhone(userProfile.phone || "");
    setEditEmail(userProfile.email || "");
    setEditAddress(userProfile.address || "");
    setEditBarangay(userProfile.barangay || "");
    setEditBirthDate(userProfile.birthDate || "");
    setEditCivilStatus(userProfile.civilStatus || "Single");
    setIsEditProfileModalVisible(true);
  };

  // 3. Add Family Member Handler
  const handleAddFamilyMember = () => {
    if (!famFullName.trim()) {
      Alert.alert("Missing Information", "Please enter the family member's full name.");
      return;
    }
    const newMember: FamilyMember = {
      id: `FAM-${String(familyMembers.length + 1).padStart(3, "0")}`,
      fullName: famFullName.trim(),
      relationship: famRelationship,
      birthDate: famBirthDate.trim() || "2020-01-01",
      gender: famGender,
      citizenId: famCitizenId.trim() || undefined,
      contactNumber: famContactNumber.trim() || undefined,
    };
    setFamilyMembers((prev) => [newMember, ...prev]);
    setFamFullName("");
    setFamBirthDate("");
    setFamCitizenId("");
    setFamContactNumber("");
    setIsAddFamilyModalVisible(false);
    Alert.alert("Family Member Added", `${newMember.fullName} has been added as ${newMember.relationship}.`);
  };

  // 4. Update Profile to API & Local State
  const handleSaveProfile = async () => {
    const updatedFirstName = editFirstName.trim();
    const updatedLastName = editLastName.trim();
    const updatedPhone = editPhone.trim();
    const updatedEmail = editEmail.trim();
    const updatedAddress = editAddress.trim();
    const updatedBarangay = editBarangay.trim();
    const updatedBirthDate = editBirthDate.trim();
    const updatedCivilStatus = editCivilStatus.trim();

    if (!updatedFirstName || !updatedLastName) {
      Alert.alert(
        labels.missingInfoTitle || "Missing Information",
        labels.missingInfoMsg || "Please enter both your First Name and Last Name."
      );
      return;
    }

    setIsSaving(true);

    const updatedFullName = `${updatedFirstName} ${updatedLastName}`.trim() || userProfile.fullName;
    const updatedInitials = updatedFirstName ? updatedFirstName.charAt(0).toUpperCase() : (userProfile.initials || "GR");

    setUserProfile((prev) => ({
      ...prev,
      first_name: updatedFirstName || prev.first_name,
      last_name: updatedLastName || prev.last_name,
      fullName: updatedFullName,
      initials: updatedInitials,
      phone: updatedPhone,
      email: updatedEmail,
      address: updatedAddress,
      barangay: updatedBarangay,
      birthDate: updatedBirthDate,
      civilStatus: updatedCivilStatus,
    }));

    if (!isGuestMode) {
      await ProfileService.updateProfile({
        citizen_user_id: userProfile.citizen_user_id,
        first_name: updatedFirstName,
        last_name: updatedLastName,
        email: updatedEmail,
        phone: updatedPhone,
        address: updatedAddress,
        barangay: updatedBarangay,
        birthDate: updatedBirthDate,
        civilStatus: updatedCivilStatus,
      });
    }

    setIsSaving(false);
    setIsEditProfileModalVisible(false);

    Alert.alert(
      labels.profileUpdatedTitle || "Profile Updated",
      labels.profileUpdatedMsg || "Your personal details and profile information have been updated.",
    );
  };


  const handleSignOut = async () => {
    if (isGuestMode) {
      setIsLoggingOut(true);
      await new Promise((resolve) => setTimeout(resolve, 800));
      AuthService.clearCurrentUser();
      setIsLoggingOut(false);
      router.replace("/(auth)");
      return;
    }
    setIsLogoutModalVisible(true);
  };

  const handleConfirmLogout = async () => {
    setIsLoggingOut(true);
    await new Promise((resolve) => setTimeout(resolve, 800));
    AuthService.clearCurrentUser();
    setIsLoggingOut(false);
    setIsLogoutModalVisible(false);
    router.replace("/(auth)");
  };

  if (isLoadingApi) {
    return <ProfileSkeletonLoading isDarkMode={isDarkMode} />;
  }

  const isVerified = isCitizenApproved;
  const isUnderReview =
    verificationStatus === "Pending" || verificationStatus === "Under_Review";
  const isReturned = verificationStatus === "Returned_For_Correction";
  const isRejected = verificationStatus === "Rejected";

  const displayName =
    verificationData?.full_name ||
    userProfile.fullName ||
    (isGuestMode ? "Guest Resident" : `${CITY_NAME} Resident`);
  const displayBarangay =
    verificationData?.barangay || userProfile.barangay || "";
  const displayDistrict = verificationData?.district || "";
  const displayCity = userProfile.city || CITY_NAME;
  const passLocation = [
    displayBarangay
      ? /^barangay\b|^brgy\.?\b/i.test(displayBarangay.trim())
        ? displayBarangay.trim()
        : `Brgy. ${displayBarangay.trim()}`
      : "",
    displayDistrict
      ? /^district\b/i.test(displayDistrict.trim())
        ? displayDistrict.trim()
        : `District ${displayDistrict.trim()}`
      : "",
    displayCity,
  ]
    .filter(Boolean)
    .join(" • ");
  const displayAddress =
    verificationData?.street_address || userProfile.address || "Not set";
  const displayDob = verificationData?.birth_date || userProfile.birthDate || "Not set";
  const genderCivilParts = [
    verificationData?.sex,
    verificationData?.civil_status || userProfile.civilStatus,
  ].filter(Boolean);
  const displayGenderCivil =
    genderCivilParts.length > 0 ? genderCivilParts.join(" • ") : "Not set";

  const displayId = effectiveCitizenIdNumber || userProfile.citizenId || "";
  const statusBadge = getHeroStatusBadgeConfig({
    isVerified,
    isGuestMode,
    isUnderReview,
    isReturned,
    isRejected,
    isDarkMode,
  });

  const citizenCategory = isVerified
    ? resolveCitizenCategory(
        verificationData?.birth_date || userProfile.birthDate || null,
        Boolean(verificationData?.is_pwd || verificationData?.pwd),
        Boolean(
          verificationData?.is_non_resident || verificationData?.non_resident,
        ),
      )
    : null;

  const cleanBrgyLabel = displayBarangay
    ? /^barangay\b|^brgy\.?\b/i.test(displayBarangay.trim())
      ? displayBarangay.trim()
      : `Brgy. ${displayBarangay.trim()}`
    : displayCity;

  const handleOpenVerification = () => {
    if (isGuestMode) {
      setIsAuthGateVisible(true);
      return;
    }
    router.push("/(auth)/verify-citizen" as any);
  };

  const handleCopyCitizenId = () => {
    if (!displayId) return;
    Clipboard.setString(displayId);
    setCopiedId(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopiedId(false), 1800);
  };

  const unverifiedActionCopy = isGuestMode
    ? {
        icon: "person-circle-outline" as const,
        title: "Sign In for Official Citizen Services",
        description:
          "Sign in or register an account to verify your residency and unlock your Digital Resident QR ID.",
        ctaLabel: "Sign In to Continue →",
      }
    : isReturned
      ? {
          icon: "alert-circle-outline" as const,
          title: "Corrections Needed on Verification",
          description:
            verificationData?.admin_action_notes ||
            "Civil Registry requested document updates. Review remarks and resubmit.",
          ctaLabel: "Resubmit Documents →",
        }
      : isRejected
        ? {
            icon: "close-circle-outline" as const,
            title: "Verification Not Approved",
            description:
              verificationData?.rejection_reason ||
              "Your previous verification was not approved. Review the details and re-apply.",
            ctaLabel: "Review & Re-apply →",
          }
        : isUnderReview
          ? {
              icon: "time-outline" as const,
              title: "Identity Verification Under Review",
              description:
                `${CITY_NAME} Civil Registry officers are reviewing your submitted identification and residency records.`,
              ctaLabel: "Check Verification Status →",
            }
          : {
              icon: "shield-checkmark-outline" as const,
              title: `Get Official ${CITY_NAME} Citizen ID`,
              description:
                "Verify once with a valid government ID to unlock your official QR Pass and municipal services.",
              ctaLabel: "Start Citizen Verification →",
            };

  const iconTint = isDarkMode ? "#38BDF8" : "#176B87";

  return (
    <View
      style={[styles.container, isDarkMode && { backgroundColor: "#0B132B" }]}
    >
      <ScrollView
        contentContainerStyle={[
          styles.profileScrollContent,
          { paddingBottom: Math.max(insets.bottom + 124, 136) },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          !isGuestMode ? (
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={iconTint}
            />
          ) : undefined
        }
      >
        {/* A. Centered Curved Top Hero & Overlapping Avatar */}
        <View style={styles.curvedHeroWrapper}>
          <View style={styles.curvedBackdropBox}>
            <Svg
              width="100%"
              height={86}
              viewBox="0 0 360 86"
              preserveAspectRatio="none"
            >
              <Path
                d="M 0,0 L 360,0 L 360,52 Q 180,94 0,52 Z"
                fill={isDarkMode ? "#1C2541" : "#EBF5FB"}
              />
              <Path
                d="M 0,52 Q 180,94 360,52"
                stroke={isDarkMode ? "#2D3B5E" : "#D3E7F4"}
                strokeWidth={1.2}
                fill="none"
              />
            </Svg>
          </View>

          <TouchableOpacity
            style={styles.avatarOuterWrapper}
            onPress={() => {
              if (!isGuestMode) handleOpenEditModal();
            }}
            disabled={isGuestMode}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={
              isGuestMode ? "Resident avatar" : "Edit profile information"
            }
          >
            <View
              style={[
                styles.heroAvatarCircle,
                isDarkMode && styles.heroAvatarCircleDark,
              ]}
            >
              {isVerified && verifiedPhotoUrl && !avatarPhotoError ? (
                <Image
                  source={{ uri: verifiedPhotoUrl }}
                  style={styles.heroAvatarImage}
                  resizeMode="cover"
                  onError={() => setAvatarPhotoError(true)}
                />
              ) : (
                <Text style={styles.heroAvatarInitials}>
                  {userProfile.initials || (isGuestMode ? "GR" : "C")}
                </Text>
              )}
            </View>

            {!isGuestMode ? (
              <View
                style={[
                  styles.avatarEditBadge,
                  isDarkMode && styles.avatarEditBadgeDark,
                ]}
              >
                <Ionicons
                  name="pencil"
                  size={13}
                  color={isDarkMode ? "#0B132B" : "#FFFFFF"}
                />
              </View>
            ) : null}
          </TouchableOpacity>

          <View style={styles.heroIdentityBlock}>
            <Text
              style={[
                styles.heroDisplayName,
                isDarkMode && styles.heroDisplayNameDark,
              ]}
              numberOfLines={2}
            >
              {displayName}
            </Text>

            {userProfile.email || displayId ? (
              <View style={styles.heroContactSubRow}>
                {userProfile.email ? (
                  <Text
                    style={[
                      styles.heroContactText,
                      isDarkMode && styles.heroContactTextDark,
                    ]}
                    numberOfLines={1}
                  >
                    {userProfile.email}
                  </Text>
                ) : null}
                {userProfile.email && displayId ? (
                  <Text
                    style={[
                      styles.heroContactText,
                      isDarkMode && styles.heroContactTextDark,
                    ]}
                  >
                    |
                  </Text>
                ) : null}
                {displayId ? (
                  <TouchableOpacity
                    style={styles.heroCopyChip}
                    onPress={handleCopyCitizenId}
                    activeOpacity={0.65}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    accessibilityRole="button"
                    accessibilityLabel={`Copy ID ${displayId}`}
                  >
                    <Text
                      style={[
                        styles.heroCopyIdText,
                        isDarkMode && styles.heroCopyIdTextDark,
                        copiedId && {
                          color: isDarkMode ? "#4ADE80" : "#15803D",
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {copiedId ? "Copied" : displayId}
                    </Text>
                    <Ionicons
                      name={copiedId ? "checkmark" : "copy-outline"}
                      size={12}
                      color={
                        copiedId
                          ? isDarkMode
                            ? "#4ADE80"
                            : "#15803D"
                          : iconTint
                      }
                    />
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : null}

            <View style={styles.heroStatusLocationRow}>
              <View
                style={[
                  styles.heroStatusPill,
                  {
                    backgroundColor: statusBadge.bg,
                    borderColor: statusBadge.border,
                  },
                ]}
              >
                <Ionicons
                  name={statusBadge.icon}
                  size={12}
                  color={statusBadge.text}
                />
                <Text
                  style={[
                    styles.heroStatusPillText,
                    { color: statusBadge.text },
                  ]}
                >
                  {statusBadge.label}
                </Text>
              </View>

              {isVerified ? (
                <View style={styles.heroLocationChip}>
                  <Ionicons
                    name="location-outline"
                    size={13}
                    color={isDarkMode ? "#94A3B8" : "#64748B"}
                  />
                  <Text
                    style={[
                      styles.heroLocationText,
                      isDarkMode && styles.heroLocationTextDark,
                    ]}
                    numberOfLines={1}
                  >
                    {passLocation}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>

        <View style={styles.dossierBodyStack}>
          {/* Group 1: Primary Credential / Verification Action Card */}
          {isVerified ? (
            <View
              style={[
                styles.verifiedCredentialCard,
                isDarkMode && styles.verifiedCredentialCardDark,
              ]}
            >
              <View style={styles.credentialTopRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.credentialEyebrow}>
                    DIGITAL RESIDENT ID
                  </Text>
                  <Text style={styles.credentialTitle} numberOfLines={1}>
                    {citizenCategory?.title || "RESIDENT"} • {cleanBrgyLabel}
                  </Text>
                </View>

                <View style={styles.credentialMetaRight}>
                  <Text style={styles.credentialEyebrow}>MEMBER SINCE</Text>
                  <Text style={styles.credentialMetaValue}>
                    {userProfile.memberSince || "2026"}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={[
                  styles.credentialQrCtaBtn,
                  isDarkMode && styles.credentialQrCtaBtnDark,
                ]}
                onPress={() => setIsQrModalVisible(true)}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Open Digital ID and QR"
              >
                <Ionicons
                  name="qr-code-outline"
                  size={17}
                  color={isDarkMode ? "#0B132B" : "#0F4C64"}
                />
                <Text
                  style={[
                    styles.credentialQrCtaText,
                    isDarkMode && styles.credentialQrCtaTextDark,
                  ]}
                >
                  Open Digital ID & QR →
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View
              style={[
                styles.verifyActionCard,
                isDarkMode && styles.verifyActionCardDark,
                isReturned && { borderColor: "#EA580C" },
                isRejected && {
                  borderColor: isDarkMode ? "#991B1B" : "#FCA5A5",
                },
              ]}
            >
              <View style={styles.verifyActionHeader}>
                <View
                  style={[
                    styles.verifyActionIconBox,
                    isDarkMode && styles.verifyActionIconBoxDark,
                    isReturned && {
                      backgroundColor: isDarkMode
                        ? "rgba(234, 88, 12, 0.2)"
                        : "#FFEDD5",
                    },
                    isRejected && {
                      backgroundColor: isDarkMode ? "#3B1D28" : "#FEE2E2",
                    },
                    isUnderReview && {
                      backgroundColor: isDarkMode
                        ? "rgba(217, 119, 6, 0.2)"
                        : "#FEF3C7",
                    },
                  ]}
                >
                  <Ionicons
                    name={unverifiedActionCopy.icon}
                    size={20}
                    color={
                      isReturned
                        ? "#EA580C"
                        : isRejected
                          ? isDarkMode
                            ? "#F87171"
                            : "#DC2626"
                          : isUnderReview
                            ? isDarkMode
                              ? "#FBBF24"
                              : "#D97706"
                            : iconTint
                    }
                  />
                </View>

                <View style={styles.verifyActionTextCol}>
                  <Text
                    style={[
                      styles.verifyActionTitle,
                      isDarkMode && styles.verifyActionTitleDark,
                    ]}
                  >
                    {unverifiedActionCopy.title}
                  </Text>
                  <Text
                    style={[
                      styles.verifyActionSub,
                      isDarkMode && styles.verifyActionSubDark,
                    ]}
                  >
                    {unverifiedActionCopy.description}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={[
                  styles.verifyActionCtaBtn,
                  isDarkMode && styles.verifyActionCtaBtnDark,
                  isReturned && { backgroundColor: "#EA580C" },
                  isRejected && { backgroundColor: "#DC2626" },
                ]}
                onPress={handleOpenVerification}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={unverifiedActionCopy.ctaLabel}
              >
                <Text style={styles.verifyActionCtaText}>
                  {unverifiedActionCopy.ctaLabel}
                </Text>
              </TouchableOpacity>

              <Text
                style={[
                  styles.verifyPerksLine,
                  isDarkMode && styles.verifyPerksLineDark,
                ]}
              >
                Digital QR ID • Verified Profile • Health & Sanitation
              </Text>
            </View>
          )}

          {/* Group 2: Account & Contact */}
          <View
            style={[
              styles.dossierCard,
              isDarkMode && styles.dossierCardDark,
            ]}
          >
            <Text
              style={[
                styles.dossierSectionLabel,
                isDarkMode && styles.dossierSectionLabelDark,
              ]}
            >
              Account & Contact
            </Text>

            {!isGuestMode ? (
              <TouchableOpacity
                style={[
                  styles.dossierRow,
                  styles.dossierRowDivider,
                  isDarkMode && styles.dossierRowDividerDark,
                ]}
                onPress={handleOpenEditModal}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Edit Profile Information"
              >
                <View
                  style={[
                    styles.dossierRowIconBox,
                    isDarkMode && styles.dossierRowIconBoxDark,
                  ]}
                >
                  <Ionicons name="create-outline" size={16} color={iconTint} />
                </View>
                <View style={styles.dossierRowContent}>
                  <Text
                    style={[
                      styles.dossierActionLabel,
                      isDarkMode && styles.dossierActionLabelDark,
                    ]}
                  >
                    {labels.editProfile || "Edit Profile Information"}
                  </Text>
                  <View style={styles.dossierActionRight}>
                    <Text
                      style={[
                        styles.dossierActionHint,
                        isDarkMode && styles.dossierActionHintDark,
                      ]}
                    >
                      Update
                    </Text>
                    <Ionicons
                      name="chevron-forward"
                      size={15}
                      color={iconTint}
                    />
                  </View>
                </View>
              </TouchableOpacity>
            ) : null}

            <View
              style={[
                styles.dossierRow,
                styles.dossierRowDivider,
                isDarkMode && styles.dossierRowDividerDark,
              ]}
            >
              <View
                style={[
                  styles.dossierRowIconBox,
                  isDarkMode && styles.dossierRowIconBoxDark,
                ]}
              >
                <Ionicons name="mail-outline" size={16} color={iconTint} />
              </View>
              <View style={styles.dossierRowContent}>
                <Text
                  style={[
                    styles.dossierRowLabel,
                    isDarkMode && styles.dossierRowLabelDark,
                  ]}
                >
                  {labels.emailAddress || "Email Address"}
                </Text>
                <Text
                  style={[
                    styles.dossierRowValue,
                    isDarkMode && styles.dossierRowValueDark,
                  ]}
                  numberOfLines={1}
                >
                  {userProfile.email || labels.notProvided || "Not set"}
                </Text>
              </View>
            </View>

            <View style={styles.dossierRow}>
              <View
                style={[
                  styles.dossierRowIconBox,
                  isDarkMode && styles.dossierRowIconBoxDark,
                ]}
              >
                <Ionicons name="call-outline" size={16} color={iconTint} />
              </View>
              <View style={styles.dossierRowContent}>
                <Text
                  style={[
                    styles.dossierRowLabel,
                    isDarkMode && styles.dossierRowLabelDark,
                  ]}
                >
                  Mobile Number
                </Text>
                <Text
                  style={[
                    styles.dossierRowValue,
                    isDarkMode && styles.dossierRowValueDark,
                  ]}
                  numberOfLines={1}
                >
                  {userProfile.phone || labels.notProvided || "Not provided"}
                </Text>
              </View>
            </View>
          </View>

          {/* Group 3: Civic Residency & Identity */}
          <View
            style={[
              styles.dossierCard,
              isDarkMode && styles.dossierCardDark,
            ]}
          >
            <Text
              style={[
                styles.dossierSectionLabel,
                isDarkMode && styles.dossierSectionLabelDark,
              ]}
            >
              {labels.personalInformation || "Civic Residency & Identity"}
            </Text>

            <View
              style={[
                styles.dossierRow,
                styles.dossierRowDivider,
                isDarkMode && styles.dossierRowDividerDark,
              ]}
            >
              <View
                style={[
                  styles.dossierRowIconBox,
                  isDarkMode && styles.dossierRowIconBoxDark,
                ]}
              >
                <Ionicons name="calendar-outline" size={16} color={iconTint} />
              </View>
              <View style={styles.dossierRowContent}>
                <Text
                  style={[
                    styles.dossierRowLabel,
                    isDarkMode && styles.dossierRowLabelDark,
                  ]}
                >
                  Date of Birth
                </Text>
                <Text
                  style={[
                    styles.dossierRowValue,
                    isDarkMode && styles.dossierRowValueDark,
                  ]}
                >
                  {displayDob}
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.dossierRow,
                styles.dossierRowDivider,
                isDarkMode && styles.dossierRowDividerDark,
              ]}
            >
              <View
                style={[
                  styles.dossierRowIconBox,
                  isDarkMode && styles.dossierRowIconBoxDark,
                ]}
              >
                <Ionicons name="person-outline" size={16} color={iconTint} />
              </View>
              <View style={styles.dossierRowContent}>
                <Text
                  style={[
                    styles.dossierRowLabel,
                    isDarkMode && styles.dossierRowLabelDark,
                  ]}
                >
                  Gender & Civil Status
                </Text>
                <Text
                  style={[
                    styles.dossierRowValue,
                    isDarkMode && styles.dossierRowValueDark,
                  ]}
                >
                  {displayGenderCivil}
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.dossierRow,
                styles.dossierRowDivider,
                isDarkMode && styles.dossierRowDividerDark,
              ]}
            >
              <View
                style={[
                  styles.dossierRowIconBox,
                  isDarkMode && styles.dossierRowIconBoxDark,
                ]}
              >
                <Ionicons name="business-outline" size={16} color={iconTint} />
              </View>
              <View style={styles.dossierRowContent}>
                <Text
                  style={[
                    styles.dossierRowLabel,
                    isDarkMode && styles.dossierRowLabelDark,
                  ]}
                >
                  Barangay
                </Text>
                <Text
                  style={[
                    styles.dossierRowValue,
                    isDarkMode && styles.dossierRowValueDark,
                  ]}
                >
                  {displayBarangay || "Not set"}
                </Text>
              </View>
            </View>

            <View style={[styles.dossierRow, styles.dossierRowTopAligned]}>
              <View
                style={[
                  styles.dossierRowIconBox,
                  isDarkMode && styles.dossierRowIconBoxDark,
                ]}
              >
                <Ionicons name="location-outline" size={16} color={iconTint} />
              </View>
              <View style={styles.dossierRowContentStacked}>
                <Text
                  style={[
                    styles.dossierRowLabel,
                    isDarkMode && styles.dossierRowLabelDark,
                  ]}
                >
                  Residential Address
                </Text>
                <Text
                  style={[
                    styles.dossierRowValueStacked,
                    isDarkMode && styles.dossierRowValueDark,
                  ]}
                >
                  {displayAddress}
                </Text>
              </View>
            </View>
          </View>

            {/* Family Members Card — Accordion */}
            <View
              style={[
                styles.dossierCard,
                isDarkMode && styles.dossierCardDark,
                { paddingVertical: 10 },
              ]}
            >
              {/* Tappable header row acts as the toggle */}
              <TouchableOpacity
                onPress={() => setIsFamilyExpanded((prev) => !prev)}
                activeOpacity={0.75}
              >
                <View style={[styles.dossierRow, { paddingVertical: 4 }]}>
                  <View
                    style={[
                      styles.dossierRowIconBox,
                      isDarkMode && styles.dossierRowIconBoxDark,
                    ]}
                  >
                    <IconSymbol name="person.2.fill" size={16} color={iconTint} />
                  </View>
                  <View style={styles.dossierRowContent}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.dossierActionLabel, isDarkMode && styles.dossierActionLabelDark]}>
                        {labels.familyMembersTitle || "Family Members & Dependents"}
                      </Text>
                      <Text style={[styles.dossierRowLabel, isDarkMode && styles.dossierRowLabelDark, { marginTop: 2, fontSize: 12 }]}>
                        {isFamilyExpanded
                          ? (labels.familyMembersSubtitle || "Registered family members linked to your citizen account.")
                          : `${familyMembers.length} registered member${familyMembers.length !== 1 ? "s" : ""} — tap to expand`}
                      </Text>
                    </View>
                    <View style={styles.dossierActionRight}>
                      <View
                        style={{
                          backgroundColor: isDarkMode ? "#0F2942" : "#E0F2FE",
                          borderRadius: 10,
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                        }}
                      >
                        <Text style={[styles.dossierActionHint, isDarkMode && styles.dossierActionHintDark, { fontSize: 11 }]}>
                          {familyMembers.length}
                        </Text>
                      </View>
                      <IconSymbol
                        name={isFamilyExpanded ? "chevron.up" : "chevron.down"}
                        size={16}
                        color={isDarkMode ? "#94A3B8" : "#64748B"}
                      />
                    </View>
                  </View>
                </View>
              </TouchableOpacity>

              {/* Expanded content */}
              {isFamilyExpanded && (
                <View style={{ marginTop: 8 }}>
                  <View style={[styles.dossierRowDivider, isDarkMode && styles.dossierRowDividerDark, { marginBottom: 6 }]} />

                  {familyMembers.length === 0 ? (
                    <Text style={[styles.dossierRowLabel, isDarkMode && styles.dossierRowLabelDark, { fontStyle: "italic", textAlign: "center", paddingVertical: 12 }]}>
                      {labels.noFamilyMembers || "No Family Members Registered"}
                    </Text>
                  ) : (
                    familyMembers.map((member, index) => (
                      <View
                        key={member.id}
                        style={[
                          styles.dossierRow,
                          index < familyMembers.length - 1 && styles.dossierRowDivider,
                          index < familyMembers.length - 1 && isDarkMode && styles.dossierRowDividerDark,
                        ]}
                      >
                        <View
                          style={[
                            styles.dossierRowIconBox,
                            isDarkMode && styles.dossierRowIconBoxDark,
                          ]}
                        >
                          <IconSymbol
                            name={member.relationship === "Spouse" ? "heart.fill" : member.relationship === "Child" ? "person.crop.circle.fill" : "person.fill"}
                            size={16}
                            color={iconTint}
                          />
                        </View>
                        <View style={styles.dossierRowContent}>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.dossierActionLabel, isDarkMode && styles.dossierActionLabelDark]}>
                              {member.fullName}
                            </Text>
                            <Text style={[styles.dossierRowLabel, isDarkMode && styles.dossierRowLabelDark, { fontSize: 12, marginTop: 2 }]}>
                              {member.birthDate} • {member.gender}{member.citizenId ? ` • ${member.citizenId}` : ""}
                            </Text>
                          </View>
                          <Badge
                            variant={member.relationship === "Spouse" ? "info" : member.relationship === "Child" ? "success" : "neutral"}
                            label={member.relationship}
                          />
                        </View>
                      </View>
                    ))
                  )}

                  {/* Add Member Button inside expanded content */}
                  <TouchableOpacity
                    onPress={() => setIsAddFamilyModalVisible(true)}
                    activeOpacity={0.7}
                    style={{
                      marginTop: 8,
                      marginBottom: 4,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 6,
                      paddingVertical: 10,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderStyle: "dashed",
                      borderColor: isDarkMode ? "#2D3B5E" : "#94C5D1",
                      backgroundColor: isDarkMode ? "#0F2942" : "#F0F9FF",
                    }}
                  >
                    <IconSymbol name="plus.circle.fill" size={15} color={iconTint} />
                    <Text style={[styles.dossierActionHint, isDarkMode && styles.dossierActionHintDark]}>
                      {labels.addFamilyMember || "Add Family Member"}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {/* Health Records Card — Accordion */}
            <View
              style={[
                styles.dossierCard,
                isDarkMode && styles.dossierCardDark,
                { paddingVertical: 10 },
              ]}
            >
              {/* Tappable header row acts as the toggle */}
              <TouchableOpacity
                onPress={() => setIsHealthExpanded((prev) => !prev)}
                activeOpacity={0.75}
              >
                <View style={[styles.dossierRow, { paddingVertical: 4 }]}>
                  <View
                    style={[
                      styles.dossierRowIconBox,
                      isDarkMode && styles.dossierRowIconBoxDark,
                    ]}
                  >
                    <IconSymbol name="cross.case.fill" size={16} color={iconTint} />
                  </View>
                  <View style={styles.dossierRowContent}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.dossierActionLabel, isDarkMode && styles.dossierActionLabelDark]}>
                        {labels.healthRecordsTitle || "My Health Records & Immunizations"}
                      </Text>
                      <Text style={[styles.dossierRowLabel, isDarkMode && styles.dossierRowLabelDark, { marginTop: 2, fontSize: 12 }]}>
                        {isHealthExpanded
                          ? (labels.healthRecordsSubtitle || "Verified medical checkups, immunizations, and clinical clearances.")
                          : `${healthRecords.length} record${healthRecords.length !== 1 ? "s" : ""} on file — tap to expand`}
                      </Text>
                    </View>
                    <View style={styles.dossierActionRight}>
                      <View
                        style={{
                          backgroundColor: isDarkMode ? "#173B3A" : "#DCFCE7",
                          borderRadius: 10,
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                        }}
                      >
                        <Text style={{ fontSize: 11, fontWeight: "700", color: isDarkMode ? "#4ADE80" : "#16A34A" }}>
                          {healthRecords.length}
                        </Text>
                      </View>
                      <IconSymbol
                        name={isHealthExpanded ? "chevron.up" : "chevron.down"}
                        size={16}
                        color={isDarkMode ? "#94A3B8" : "#64748B"}
                      />
                    </View>
                  </View>
                </View>
              </TouchableOpacity>

              {/* Expanded content */}
              {isHealthExpanded && (
                <View style={{ marginTop: 8 }}>
                  <View style={[styles.dossierRowDivider, isDarkMode && styles.dossierRowDividerDark, { marginBottom: 6 }]} />

                  {healthRecords.length === 0 ? (
                    <Text style={[styles.dossierRowLabel, isDarkMode && styles.dossierRowLabelDark, { fontStyle: "italic", textAlign: "center", paddingVertical: 12 }]}>
                      {labels.noHealthRecords || "No Health Records Found"}
                    </Text>
                  ) : (
                    healthRecords.map((record, index) => (
                      <View
                        key={record.id}
                        style={[
                          styles.dossierRow,
                          styles.dossierRowTopAligned,
                          index < healthRecords.length - 1 && styles.dossierRowDivider,
                          index < healthRecords.length - 1 && isDarkMode && styles.dossierRowDividerDark,
                        ]}
                      >
                        <View
                          style={[
                            styles.dossierRowIconBox,
                            { backgroundColor: isDarkMode ? "#173B3A" : "#DCFCE7", marginTop: 2 },
                          ]}
                        >
                          <IconSymbol name="doc.text.fill" size={16} color={isDarkMode ? "#4ADE80" : "#16A34A"} />
                        </View>
                        <View style={styles.dossierRowContent}>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.dossierActionLabel, isDarkMode && styles.dossierActionLabelDark]}>
                              {record.title}
                            </Text>
                            <Text style={[styles.dossierRowLabel, isDarkMode && styles.dossierRowLabelDark, { fontSize: 12, marginTop: 2 }]}>
                              {record.facility} • {record.date}
                            </Text>
                            {record.doctor ? (
                              <Text style={[styles.dossierActionHint, isDarkMode && styles.dossierActionHintDark, { fontSize: 11, marginTop: 2 }]}>
                                👨‍⚕️ {record.doctor}
                              </Text>
                            ) : null}
                          </View>
                          <View style={{ alignItems: "flex-end", gap: 6 }}>
                            <Badge
                              variant={record.status === "Verified" ? "success" : "info"}
                              label={record.status}
                            />
                            <TouchableOpacity
                              onPress={() => setSelectedHealthRecord(record)}
                              activeOpacity={0.7}
                              style={{
                                paddingVertical: 4,
                                paddingHorizontal: 8,
                                borderRadius: 8,
                                backgroundColor: isDarkMode ? "#0F2942" : "#F0F9FF",
                              }}
                            >
                              <Text style={[styles.dossierActionHint, isDarkMode && styles.dossierActionHintDark, { fontSize: 11 }]}>
                                {labels.viewHealthDetails || "Details →"}
                              </Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      </View>
                    ))
                  )}
                </View>
              )}
            </View>

            {/* Sign Out / Exit Guest Mode Button */}
            <TouchableOpacity
              style={[
                styles.signOutBtn,
                isDarkMode && {
                  backgroundColor: "#451A1A",
                  borderColor: "#7F1D1D",
                },
              ]}
              onPress={handleSignOut}
              activeOpacity={0.85}
            >
              <IconSymbol
                name="rectangle.portrait.and.arrow.right"
                size={20}
                color="#EF4444"
              />
              <Text style={styles.signOutBtnText}>
                {isGuestMode
                  ? "Exit Guest Mode / Sign In"
                  : "Log Out of Civentral"}
              </Text>
            </TouchableOpacity>
          </View>
      </ScrollView>

      {/* MODAL 1: OFFICIAL DIGITAL CITIZEN ID & QR PASS */}
      <CitizenQrModal
        visible={isQrModalVisible}
        onClose={() => setIsQrModalVisible(false)}
        isCitizenApproved={isCitizenApproved}
        isGuestMode={isGuestMode}
        effectiveCitizenIdNumber={effectiveCitizenIdNumber}
        verificationData={verificationData}
        userProfile={userProfile}
        isDarkMode={isDarkMode}
      />

      <AuthGateModal
        visible={isAuthGateVisible}
        onClose={() => setIsAuthGateVisible(false)}
        title="Sign In Required"
      />

      {/* MODAL: LOGOUT CONFIRMATION */}
      <Modal
        visible={isLogoutModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsLogoutModalVisible(false)}
      >
        <View style={styles.logoutOverlay}>
          <View
            style={[
              styles.logoutCard,
              isDarkMode && {
                backgroundColor: "#1C2541",
                borderColor: "#3A506B",
                borderWidth: 1,
              },
            ]}
          >
            {/* Warning Icon Ring */}
            <View
              style={[
                styles.logoutIconRing,
                isDarkMode && { backgroundColor: "#451A03" },
              ]}
            >
              <IconSymbol
                name="rectangle.portrait.and.arrow.right"
                size={32}
                color="#EF4444"
              />
            </View>

            {/* Header Text */}
            <Text
              style={[styles.logoutTitle, isDarkMode && { color: "#F8FAFC" }]}
            >
              Sign Out of Civentral?
            </Text>
            <Text
              style={[
                styles.logoutSubtitle,
                isDarkMode && { color: "#CBD5E1" },
              ]}
            >
              You are about to leave your secure citizen session. You will need
              to sign in again to access your government services.
            </Text>

            {/* Citizen Info Preview Strip */}
            <View
              style={[
                styles.logoutCitizenStrip,
                isDarkMode && {
                  backgroundColor: "#0B132B",
                  borderColor: "#3A506B",
                },
              ]}
            >
              <View style={styles.logoutCitizenAvatar}>
                <Text style={styles.logoutCitizenAvatarText}>
                  {userProfile.initials || "CR"}
                </Text>
              </View>
              <View style={styles.logoutCitizenInfo}>
                <Text
                  style={[
                    styles.logoutCitizenName,
                    isDarkMode && { color: "#F8FAFC" },
                  ]}
                >
                  {userProfile.fullName || "Citizen Resident"}
                </Text>
                <Text
                  style={[
                    styles.logoutCitizenId,
                    isDarkMode && { color: "#94A3B8" },
                  ]}
                >
                  {userProfile.citizenId || "CALOOCAN CITY RESIDENT"}
                </Text>
              </View>
              <View style={styles.logoutActiveBadge}>
                <View style={styles.logoutActiveDot} />
                <Text style={styles.logoutActiveLabel}>ACTIVE</Text>
              </View>
            </View>

            {/* Action Buttons */}
            <View style={styles.logoutActionsCol}>
              <TouchableOpacity
                style={[
                  styles.logoutConfirmBtn,
                  isLoggingOut && { opacity: 0.8 },
                ]}
                onPress={handleConfirmLogout}
                disabled={isLoggingOut}
                activeOpacity={0.88}
              >
                {isLoggingOut ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <>
                    <IconSymbol
                      name="rectangle.portrait.and.arrow.right"
                      size={18}
                      color="#FFFFFF"
                    />
                    <Text style={styles.logoutConfirmText}>
                      Yes, Sign Me Out
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.logoutCancelBtn,
                  isDarkMode && {
                    backgroundColor: "#334155",
                    borderColor: "#475569",
                  },
                ]}
                onPress={() => setIsLogoutModalVisible(false)}
                disabled={isLoggingOut}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.logoutCancelText,
                    isDarkMode && { color: "#F8FAFC" },
                  ]}
                >
                  Keep Me Signed In
                </Text>
              </TouchableOpacity>
            </View>

            {/* Footer Security Notice */}
            <View style={styles.logoutFooterNote}>
              <IconSymbol name="shield.fill" size={12} color="#94A3B8" />
              <Text
                style={[
                  styles.logoutFooterText,
                  isDarkMode && { color: "#94A3B8" },
                ]}
              >
                {" "}
                Secured by Caloocan City E-Governance Portal
              </Text>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL 2: EDIT PROFILE */}
      <Modal
        visible={isEditProfileModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsEditProfileModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.keyboardAvoidOverlay}
        >
          <View style={styles.modalOverlay}>
            <View
              style={[
                styles.editModalContainer,
                { maxHeight: "90%" },
                isDarkMode && {
                  backgroundColor: "#1C2541",
                  borderColor: "#3A506B",
                  borderWidth: 1,
                },
              ]}
            >
              <ScrollView showsVerticalScrollIndicator={false}>
                <Text
                  style={[
                    styles.modalHeaderTitle,
                    isDarkMode && { color: "#F8FAFC" },
                  ]}
                >
                  {labels.editProfileTitle || "Edit Profile Details"}
                </Text>
                <Text
                  style={[
                    styles.modalHeaderSub,
                    isDarkMode && { color: "#CBD5E1" },
                  ]}
                >
                  {labels.editProfileSub || "Ensure your personal information and contact details are up to date."}
                </Text>

                {/* First Name & Last Name */}
                <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.inputLabel, isDarkMode && { color: "#CBD5E1" }]}>
                      {labels.firstName || "First Name"}
                    </Text>
                    <TextInput
                      style={[
                        styles.modalInput,
                        isDarkMode && {
                          backgroundColor: "#0F172A",
                          borderColor: "#3A506B",
                          color: "#F8FAFC",
                        },
                      ]}
                      placeholder="First Name"
                      placeholderTextColor={isDarkMode ? "#64748B" : "#94A3B8"}
                      value={editFirstName}
                      onChangeText={setEditFirstName}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.inputLabel, isDarkMode && { color: "#CBD5E1" }]}>
                      {labels.lastName || "Last Name"}
                    </Text>
                    <TextInput
                      style={[
                        styles.modalInput,
                        isDarkMode && {
                          backgroundColor: "#0F172A",
                          borderColor: "#3A506B",
                          color: "#F8FAFC",
                        },
                      ]}
                      placeholder="Last Name"
                      placeholderTextColor={isDarkMode ? "#64748B" : "#94A3B8"}
                      value={editLastName}
                      onChangeText={setEditLastName}
                    />
                  </View>
                </View>

                {/* Mobile & Email */}
                <Text style={[styles.inputLabel, { marginTop: 12 }, isDarkMode && { color: "#CBD5E1" }]}>
                  {labels.mobileNumber || "Mobile Number"}
                </Text>
                <TextInput
                  style={[
                    styles.modalInput,
                    isDarkMode && {
                      backgroundColor: "#0F172A",
                      borderColor: "#3A506B",
                      color: "#F8FAFC",
                    },
                  ]}
                  placeholder="e.g. 0917-123-4567"
                  placeholderTextColor={isDarkMode ? "#64748B" : "#94A3B8"}
                  value={editPhone}
                  onChangeText={setEditPhone}
                  keyboardType="phone-pad"
                />

                <Text style={[styles.inputLabel, { marginTop: 12 }, isDarkMode && { color: "#CBD5E1" }]}>
                  {labels.emailAddress || "Email Address"}
                </Text>
                <TextInput
                  style={[
                    styles.modalInput,
                    isDarkMode && {
                      backgroundColor: "#0F172A",
                      borderColor: "#3A506B",
                      color: "#F8FAFC",
                    },
                  ]}
                  placeholder="Enter email"
                  placeholderTextColor={isDarkMode ? "#64748B" : "#94A3B8"}
                  value={editEmail}
                  onChangeText={setEditEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />

                {/* Barangay & Birth Date */}
                <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.inputLabel, isDarkMode && { color: "#CBD5E1" }]}>
                      {labels.barangay || "Barangay"}
                    </Text>
                    <TextInput
                      style={[
                        styles.modalInput,
                        isDarkMode && {
                          backgroundColor: "#0F172A",
                          borderColor: "#3A506B",
                          color: "#F8FAFC",
                        },
                      ]}
                      placeholder="e.g. Barangay 171"
                      placeholderTextColor={isDarkMode ? "#64748B" : "#94A3B8"}
                      value={editBarangay}
                      onChangeText={setEditBarangay}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.inputLabel, isDarkMode && { color: "#CBD5E1" }]}>
                      {labels.birthDate || "Birth Date"}
                    </Text>
                    <TextInput
                      style={[
                        styles.modalInput,
                        isDarkMode && {
                          backgroundColor: "#0F172A",
                          borderColor: "#3A506B",
                          color: "#F8FAFC",
                        },
                      ]}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={isDarkMode ? "#64748B" : "#94A3B8"}
                      value={editBirthDate}
                      onChangeText={setEditBirthDate}
                    />
                  </View>
                </View>

                {/* Civil Status Selection */}
                <Text style={[styles.inputLabel, { marginTop: 12 }, isDarkMode && { color: "#CBD5E1" }]}>
                  {labels.civilStatus || "Civil Status"}
                </Text>
                <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
                  {(["Single", "Married", "Widowed"] as const).map((status) => (
                    <TouchableOpacity
                      key={status}
                      onPress={() => setEditCivilStatus(status)}
                      style={[
                        {
                          flex: 1,
                          paddingVertical: 8,
                          borderRadius: 8,
                          alignItems: "center",
                          borderWidth: 1,
                          borderColor: editCivilStatus === status ? "#176B87" : isDarkMode ? "#3A506B" : "#CBD5E1",
                          backgroundColor: editCivilStatus === status ? (isDarkMode ? "#0F2942" : "#E0F2FE") : "transparent",
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "700",
                          color: editCivilStatus === status ? "#176B87" : isDarkMode ? "#CBD5E1" : "#64748B",
                        }}
                      >
                        {status === "Single" ? labels.single || "Single" : status === "Married" ? labels.married || "Married" : labels.widowed || "Widowed"}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Registered Address */}
                <Text style={[styles.inputLabel, { marginTop: 12 }, isDarkMode && { color: "#CBD5E1" }]}>
                  {labels.registeredAddress || "Registered Address"}
                </Text>
                <TextInput
                  style={[
                    styles.modalInput,
                    { height: 60 },
                    isDarkMode && {
                      backgroundColor: "#0F172A",
                      borderColor: "#3A506B",
                      color: "#F8FAFC",
                    },
                  ]}
                  placeholder="Enter complete residential address"
                  placeholderTextColor={isDarkMode ? "#64748B" : "#94A3B8"}
                  value={editAddress}
                  onChangeText={setEditAddress}
                  multiline
                />
              </ScrollView>

              <View style={[styles.modalActionsRow, { marginTop: 16 }]}>
                <TouchableOpacity
                  style={[
                    styles.modalCancelBtn,
                    isDarkMode && { backgroundColor: "#334155" },
                  ]}
                  onPress={() => setIsEditProfileModalVisible(false)}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.modalCancelText,
                      isDarkMode && { color: "#F8FAFC" },
                    ]}
                  >
                    {labels.cancelText || "Cancel"}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.modalSaveBtn}
                  onPress={handleSaveProfile}
                  disabled={isSaving}
                  activeOpacity={0.85}
                >
                  {isSaving ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.modalSaveText}>{labels.saveLanguage || "Save Changes"}</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* MODAL 2B: ADD FAMILY MEMBER */}
      <Modal
        visible={isAddFamilyModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsAddFamilyModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.keyboardAvoidOverlay}
        >
          <View style={styles.modalOverlay}>
            <View
              style={[
                styles.editModalContainer,
                { maxHeight: "90%" },
                isDarkMode && {
                  backgroundColor: "#1C2541",
                  borderColor: "#3A506B",
                  borderWidth: 1,
                },
              ]}
            >
              <ScrollView showsVerticalScrollIndicator={false}>
                <Text
                  style={[
                    styles.modalHeaderTitle,
                    isDarkMode && { color: "#F8FAFC" },
                  ]}
                >
                  {labels.addMemberTitle || "Register Family Member"}
                </Text>
                <Text
                  style={[
                    styles.modalHeaderSub,
                    isDarkMode && { color: "#CBD5E1" },
                  ]}
                >
                  {labels.addMemberSub || "Enter details to link a family member to your profile."}
                </Text>

                {/* Full Name */}
                <Text style={[styles.inputLabel, { marginTop: 12 }, isDarkMode && { color: "#CBD5E1" }]}>
                  {labels.fullNameCaps || "Full Name"} *
                </Text>
                <TextInput
                  style={[
                    styles.modalInput,
                    isDarkMode && {
                      backgroundColor: "#0F172A",
                      borderColor: "#3A506B",
                      color: "#F8FAFC",
                    },
                  ]}
                  placeholder="e.g. Maria Clara Santos"
                  placeholderTextColor={isDarkMode ? "#64748B" : "#94A3B8"}
                  value={famFullName}
                  onChangeText={setFamFullName}
                />

                {/* Relationship Picker */}
                <Text style={[styles.inputLabel, { marginTop: 12 }, isDarkMode && { color: "#CBD5E1" }]}>
                  {labels.relationship || "Relationship"}
                </Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                  {(["Spouse", "Child", "Parent", "Sibling", "Dependent"] as const).map((rel) => (
                    <TouchableOpacity
                      key={rel}
                      onPress={() => setFamRelationship(rel)}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: famRelationship === rel ? "#176B87" : isDarkMode ? "#3A506B" : "#CBD5E1",
                        backgroundColor: famRelationship === rel ? (isDarkMode ? "#0F2942" : "#E0F2FE") : "transparent",
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "700",
                          color: famRelationship === rel ? "#176B87" : isDarkMode ? "#CBD5E1" : "#64748B",
                        }}
                      >
                        {rel}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Birth Date & Gender */}
                <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.inputLabel, isDarkMode && { color: "#CBD5E1" }]}>
                      {labels.birthDate || "Birth Date"}
                    </Text>
                    <TextInput
                      style={[
                        styles.modalInput,
                        isDarkMode && {
                          backgroundColor: "#0F172A",
                          borderColor: "#3A506B",
                          color: "#F8FAFC",
                        },
                      ]}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={isDarkMode ? "#64748B" : "#94A3B8"}
                      value={famBirthDate}
                      onChangeText={setFamBirthDate}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.inputLabel, isDarkMode && { color: "#CBD5E1" }]}>
                      {labels.gender || "Gender"}
                    </Text>
                    <View style={{ flexDirection: "row", gap: 6, marginTop: 6 }}>
                      {(["Female", "Male"] as const).map((g) => (
                        <TouchableOpacity
                          key={g}
                          onPress={() => setFamGender(g)}
                          style={{
                            flex: 1,
                            paddingVertical: 8,
                            borderRadius: 8,
                            alignItems: "center",
                            borderWidth: 1,
                            borderColor: famGender === g ? "#176B87" : isDarkMode ? "#3A506B" : "#CBD5E1",
                            backgroundColor: famGender === g ? (isDarkMode ? "#0F2942" : "#E0F2FE") : "transparent",
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: "700",
                              color: famGender === g ? "#176B87" : isDarkMode ? "#CBD5E1" : "#64748B",
                            }}
                          >
                            {g === "Female" ? labels.female || "Female" : labels.male || "Male"}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                </View>

                {/* Citizen ID & Phone (Optional) */}
                <Text style={[styles.inputLabel, { marginTop: 12 }, isDarkMode && { color: "#CBD5E1" }]}>
                  {labels.citizenIdNoCaps || "Citizen ID Number (Optional)"}
                </Text>
                <TextInput
                  style={[
                    styles.modalInput,
                    isDarkMode && {
                      backgroundColor: "#0F172A",
                      borderColor: "#3A506B",
                      color: "#F8FAFC",
                    },
                  ]}
                  placeholder="e.g. CIV-2026-00412"
                  placeholderTextColor={isDarkMode ? "#64748B" : "#94A3B8"}
                  value={famCitizenId}
                  onChangeText={setFamCitizenId}
                />

                <Text style={[styles.inputLabel, { marginTop: 12 }, isDarkMode && { color: "#CBD5E1" }]}>
                  {labels.mobileNumber || "Contact Number (Optional)"}
                </Text>
                <TextInput
                  style={[
                    styles.modalInput,
                    isDarkMode && {
                      backgroundColor: "#0F172A",
                      borderColor: "#3A506B",
                      color: "#F8FAFC",
                    },
                  ]}
                  placeholder="e.g. 0917-889-2104"
                  placeholderTextColor={isDarkMode ? "#64748B" : "#94A3B8"}
                  value={famContactNumber}
                  onChangeText={setFamContactNumber}
                  keyboardType="phone-pad"
                />
              </ScrollView>

              <View style={[styles.modalActionsRow, { marginTop: 16 }]}>
                <TouchableOpacity
                  style={[
                    styles.modalCancelBtn,
                    isDarkMode && { backgroundColor: "#334155" },
                  ]}
                  onPress={() => setIsAddFamilyModalVisible(false)}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.modalCancelText,
                      isDarkMode && { color: "#F8FAFC" },
                    ]}
                  >
                    {labels.cancelText || "Cancel"}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.modalSaveBtn}
                  onPress={handleAddFamilyMember}
                  activeOpacity={0.85}
                >
                  <Text style={styles.modalSaveText}>{labels.saveFamilyMember || "Save Member"}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* MODAL 2C: HEALTH RECORD DETAILS */}
      <Modal
        visible={Boolean(selectedHealthRecord)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedHealthRecord(null)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.editModalContainer,
              { maxHeight: "85%" },
              isDarkMode && {
                backgroundColor: "#1C2541",
                borderColor: "#3A506B",
                borderWidth: 1,
              },
            ]}
          >
            {selectedHealthRecord && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                  <Badge
                    variant={selectedHealthRecord.status === "Verified" ? "success" : "info"}
                    label={selectedHealthRecord.status}
                  />
                  <Badge variant="neutral" label={selectedHealthRecord.type} />
                </View>

                <Text
                  style={[
                    styles.modalHeaderTitle,
                    { fontSize: 18, marginTop: 4 },
                    isDarkMode && { color: "#F8FAFC" },
                  ]}
                >
                  {selectedHealthRecord.title}
                </Text>

                <View style={[styles.infoDivider, { marginVertical: 12 }, isDarkMode && { backgroundColor: "#3A506B" }]} />

                {/* Facility & Doctor */}
                <View style={{ gap: 10 }}>
                  <View>
                    <Text style={[{ fontSize: 11, fontWeight: "700", color: "#64748B" }, isDarkMode && { color: "#94A3B8" }]}>
                      {labels.facility || "Facility / Health Center"}
                    </Text>
                    <Text style={[{ fontSize: 13, fontWeight: "600", color: "#0F172A", marginTop: 2 }, isDarkMode && { color: "#F8FAFC" }]}>
                      🏥 {selectedHealthRecord.facility}
                    </Text>
                  </View>

                  <View>
                    <Text style={[{ fontSize: 11, fontWeight: "700", color: "#64748B" }, isDarkMode && { color: "#94A3B8" }]}>
                      {labels.attendingDoctor || "Attending Physician"}
                    </Text>
                    <Text style={[{ fontSize: 13, fontWeight: "600", color: "#0F172A", marginTop: 2 }, isDarkMode && { color: "#F8FAFC" }]}>
                      👨‍⚕️ {selectedHealthRecord.doctor}
                    </Text>
                  </View>

                  <View style={{ flexDirection: "row", gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={[{ fontSize: 11, fontWeight: "700", color: "#64748B" }, isDarkMode && { color: "#94A3B8" }]}>
                        {labels.birthDate || "Date Administered"}
                      </Text>
                      <Text style={[{ fontSize: 13, fontWeight: "600", color: "#0F172A", marginTop: 2 }, isDarkMode && { color: "#F8FAFC" }]}>
                        📅 {selectedHealthRecord.date}
                      </Text>
                    </View>
                    {selectedHealthRecord.dosageOrResult ? (
                      <View style={{ flex: 1 }}>
                        <Text style={[{ fontSize: 11, fontWeight: "700", color: "#64748B" }, isDarkMode && { color: "#94A3B8" }]}>
                          Dosage / Clearance
                        </Text>
                        <Text style={[{ fontSize: 13, fontWeight: "600", color: "#176B87", marginTop: 2 }, isDarkMode && { color: "#38BDF8" }]}>
                          💉 {selectedHealthRecord.dosageOrResult}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <View>
                    <Text style={[{ fontSize: 11, fontWeight: "700", color: "#64748B" }, isDarkMode && { color: "#94A3B8" }]}>
                      {labels.clinicalNotes || "Clinical Details & Result"}
                    </Text>
                    <Text
                      style={[
                        {
                          fontSize: 13,
                          color: "#334155",
                          marginTop: 4,
                          lineHeight: 20,
                          backgroundColor: isDarkMode ? "#0F172A" : "#F8FAFC",
                          padding: 12,
                          borderRadius: 10,
                          borderWidth: 1,
                          borderColor: isDarkMode ? "#3A506B" : "#E2E8F0",
                        },
                        isDarkMode && { color: "#CBD5E1" },
                      ]}
                    >
                      {selectedHealthRecord.details}
                    </Text>
                  </View>
                </View>

                {/* Verification Seal */}
                <View
                  style={{
                    marginTop: 16,
                    padding: 10,
                    borderRadius: 10,
                    backgroundColor: isDarkMode ? "#0F2942" : "#F0F9FF",
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <IconSymbol name="checkmark.seal.fill" size={16} color="#16A34A" />
                  <Text style={{ fontSize: 11, color: "#176B87", fontWeight: "600", flex: 1 }}>
                    Official record from Caloocan City Health Department Registry
                  </Text>
                </View>
              </ScrollView>
            )}

            <View style={{ marginTop: 16 }}>
              <TouchableOpacity
                style={[
                  styles.modalSaveBtn,
                  { width: "100%" },
                ]}
                onPress={() => setSelectedHealthRecord(null)}
                activeOpacity={0.85}
              >
                <Text style={styles.modalSaveText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

    </View>
  );
}


