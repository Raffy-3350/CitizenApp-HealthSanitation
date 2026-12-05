import React, { useEffect, useState } from "react";
import {
  Alert,
  ActivityIndicator,
  Modal,
  ScrollView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/src/context/ThemeContext";
import { useLanguage } from "@/src/context/LanguageContext";
import { AuthService } from "@/src/services/auth-service";
import { ProfileService } from "@/src/services/profile-service";
import { getStatusNotificationsEnabled, setStatusNotificationsEnabled } from "@/src/services/status-notification-service";
import { IconSymbol } from "@/src/components/ui/icon-symbol";

/**
 * Dedicated Settings screen migrated from ProfileScreen's Settings tab.
 * Houses Appearance & Theme, Security & Biometrics, Notifications & Alerts,
 * Support & About, and Logout controls.
 */
export function SettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isDarkMode, setIsDarkMode } = useTheme();
  const { language, setLanguage, labels } = useLanguage();

  const currentUser = AuthService.getCurrentUser();
  const isGuestMode = currentUser.isGuest;
  const userProfile = currentUser.user;

  const [pushNotificationsEnabled, setPushNotificationsEnabled] =
    useState(true);
  const [sosAlertsEnabled, setSosAlertsEnabled] = useState(true);

  // Change Password state
  const [isChangePasswordModalVisible, setIsChangePasswordModalVisible] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [changePasswordErrorMessage, setChangePasswordErrorMessage] = useState<string | null>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // Privacy Policy state
  const [isPrivacyPolicyModalVisible, setIsPrivacyPolicyModalVisible] = useState(false);
  const [hasScrolledToEnd, setHasScrolledToEnd] = useState(false);

  // Language Modal state
  const [isLanguageModalVisible, setIsLanguageModalVisible] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState(language);

  // Logout state
  const [isLogoutModalVisible, setIsLogoutModalVisible] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Success toast state
  const [isSuccessToastVisible, setIsSuccessToastVisible] = useState(false);
  const [successToastTitle, setSuccessToastTitle] =
    useState("Settings Updated");
  const [successToastMessage, setSuccessToastMessage] = useState(
    "Your changes have been saved successfully."
  );

  // Load initial settings
  useEffect(() => {
    let active = true;
    getStatusNotificationsEnabled().then((enabled) => {
      if (active) setPushNotificationsEnabled(enabled);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleTogglePushNotifications = (enabled: boolean) => {
    setPushNotificationsEnabled(enabled);
    void setStatusNotificationsEnabled(enabled);
  };

  const showSuccessToast = (title: string, message: string) => {
    setSuccessToastTitle(title);
    setSuccessToastMessage(message);
    setIsSuccessToastVisible(true);
    setTimeout(() => {
      setIsSuccessToastVisible(false);
    }, 2500);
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

  const handleChangePassword = async () => {
    setChangePasswordErrorMessage(null);

    if (!currentPassword) {
      setChangePasswordErrorMessage("Please enter your current password.");
      return;
    }

    if (!newPassword) {
      setChangePasswordErrorMessage("Please enter a new password.");
      return;
    }

    const getNewStrengthLevel = () => {
      if (newPassword.length < 8) return "weak";
      const hasUpper = /[A-Z]/.test(newPassword);
      const hasLower = /[a-z]/.test(newPassword);
      const hasNumber = /\d/.test(newPassword);
      const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(newPassword);
      const score = [hasUpper, hasLower, hasNumber, hasSpecial].filter(Boolean).length;
      if (score >= 3) return "strong";
      if (score >= 2) return "medium";
      return "weak";
    };

    const newStrengthLevel = getNewStrengthLevel();

    if (newStrengthLevel !== "strong") {
      setChangePasswordErrorMessage("New password must be STRONG to be saved.");
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setChangePasswordErrorMessage("New passwords do not match.");
      return;
    }

    setIsChangingPassword(true);
    const response = await AuthService.changePassword({
      citizenUserId: userProfile?.citizen_user_id || 0,
      email: userProfile?.email,
      currentPassword,
      newPassword,
    });
    setIsChangingPassword(false);

    if (response.status === "success") {
      // Clear fields
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      setIsChangePasswordModalVisible(false);

      showSuccessToast(
        labels.passwordUpdatedTitle || "Password Updated",
        labels.passwordUpdatedMsg || "Your account password has been changed successfully."
      );
    } else {
      setChangePasswordErrorMessage(
        response.message || "Failed to update password."
      );
    }
  };

  const accentColor = isDarkMode ? "#38BDF8" : "#176B87";

  return (
    <View
      style={[
        styles.container,
        isDarkMode && { backgroundColor: "#0B132B" },
      ]}
    >
      {/* Top Navigation & Typographic Header */}
      <View
        style={[
          styles.topHeader,
          { paddingTop: Math.max(insets.top + 10, 18) },
          isDarkMode && {
            backgroundColor: "#0B132B",
            borderBottomColor: "#1E293B",
          },
        ]}
      >
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.back()}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 12 }}
        >
          <Ionicons name="chevron-back" size={20} color={accentColor} />
          <Text style={[styles.backText, { color: accentColor }]}>
            Back
          </Text>
        </TouchableOpacity>

        <Text
          style={[
            styles.headerTitle,
            isDarkMode && { color: "#F8FAFC" },
          ]}
        >
          Settings
        </Text>
        <Text
          style={[
            styles.headerSubtitle,
            isDarkMode && { color: "#94A3B8" },
          ]}
          numberOfLines={1}
        >
          Manage appearance, account security, and preferences.
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 16,
          paddingBottom: Math.max(insets.bottom + 40, 60),
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* App Appearance & Theme (Dark & Light Mode) */}
        <View
          style={[
            styles.card,
            isDarkMode && {
              backgroundColor: "#1C2541",
              borderColor: "#3A506B",
            },
          ]}
        >
          <Text
            style={[
              styles.cardSectionTitle,
              isDarkMode && { color: "#F8FAFC" },
            ]}
          >
            {labels.appearanceAndTheme || "Appearance & Theme"}
          </Text>

          <View style={styles.settingRow}>
            <View style={styles.settingTextStack}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <IconSymbol
                  name={isDarkMode ? "moon.stars.fill" : "sun.max.fill"}
                  size={18}
                  color={isDarkMode ? "#A855F7" : "#F59E0B"}
                  style={{ marginRight: 8 }}
                />
                <Text
                  style={[
                    styles.settingLabel,
                    isDarkMode && { color: "#F8FAFC" },
                  ]}
                >
                  {isDarkMode
                    ? labels.darkMode || "Dark Mode"
                    : labels.lightMode || "Light Mode"}
                </Text>
              </View>
              <Text
                style={[
                  styles.settingSub,
                  isDarkMode && { color: "#94A3B8" },
                ]}
              >
                {isDarkMode
                  ? labels.darkModeSub || "Sleek dark theme active"
                  : labels.lightModeSub || "Bright modern light theme active"}
              </Text>
            </View>
            <Switch
              value={isDarkMode}
              onValueChange={setIsDarkMode}
              trackColor={{
                false: isDarkMode ? "#334155" : "#CBD5E1",
                true: isDarkMode ? "#38BDF8" : "#176B87",
              }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>

        {/* Account & Security */}
        <View
          style={[
            styles.card,
            isDarkMode && {
              backgroundColor: "#1C2541",
              borderColor: "#3A506B",
            },
          ]}
        >
          <Text
            style={[
              styles.cardSectionTitle,
              isDarkMode && { color: "#F8FAFC" },
            ]}
          >
            {labels.securityAndBiometrics || "Account Security"}
          </Text>

          <TouchableOpacity
            style={styles.settingActionRow}
            onPress={() => setIsChangePasswordModalVisible(true)}
            activeOpacity={0.7}
          >
            <View style={styles.settingLeftIcon}>
              <IconSymbol
                name="lock.fill"
                size={18}
                color={isDarkMode ? "#38BDF8" : "#176B87"}
              />
              <Text
                style={[
                  styles.settingActionText,
                  isDarkMode && { color: "#F8FAFC" },
                ]}
              >
                {labels.changeAccountPassword || "Change Account Password"}
              </Text>
            </View>
            <IconSymbol
              name="chevron.right"
              size={18}
              color={isDarkMode ? "#64748B" : "#94A3B8"}
            />
          </TouchableOpacity>
        </View>

        {/* Notifications */}
        <View
          style={[
            styles.card,
            isDarkMode && {
              backgroundColor: "#1C2541",
              borderColor: "#3A506B",
            },
          ]}
        >
          <Text
            style={[
              styles.cardSectionTitle,
              isDarkMode && { color: "#F8FAFC" },
            ]}
          >
            {labels.notificationsAndAlerts || "Notifications & Alerts"}
          </Text>

          <View style={styles.settingRow}>
            <View style={styles.settingTextStack}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <IconSymbol
                  name="bell.fill"
                  size={18}
                  color={isDarkMode ? "#38BDF8" : "#176B87"}
                  style={{ marginRight: 8 }}
                />
                <Text
                  style={[
                    styles.settingLabel,
                    isDarkMode && { color: "#F8FAFC" },
                  ]}
                >
                  {labels.cityPushNotifications || "City Push Notifications"}
                </Text>
              </View>
              <Text
                style={[
                  styles.settingSub,
                  isDarkMode && { color: "#94A3B8" },
                ]}
              >
                {labels.cityPushNotificationsSub || "Receive updates on civic services & announcements"}
              </Text>
            </View>
            <Switch
              value={pushNotificationsEnabled}
              onValueChange={handleTogglePushNotifications}
              trackColor={{
                false: isDarkMode ? "#334155" : "#CBD5E1",
                true: isDarkMode ? "#38BDF8" : "#176B87",
              }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View
            style={[
              styles.infoDivider,
              isDarkMode && { backgroundColor: "#3A506B" },
            ]}
          />

          <View style={styles.settingRow}>
            <View style={styles.settingTextStack}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <IconSymbol
                  name="exclamationmark.triangle.fill"
                  size={18}
                  color="#EF4444"
                  style={{ marginRight: 8 }}
                />
                <Text
                  style={[
                    styles.settingLabel,
                    isDarkMode && { color: "#F8FAFC" },
                  ]}
                >
                  {labels.emergencySosBroadcasts || "Emergency SOS Broadcasts"}
                </Text>
              </View>
              <Text
                style={[
                  styles.settingSub,
                  isDarkMode && { color: "#94A3B8" },
                ]}
              >
                {labels.emergencySosBroadcastsSub || "Receive real-time disaster & emergency warnings"}
              </Text>
            </View>
            <Switch
              value={sosAlertsEnabled}
              onValueChange={setSosAlertsEnabled}
              trackColor={{
                false: isDarkMode ? "#334155" : "#CBD5E1",
                true: "#DC2626",
              }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>

        {/* App Info & Legal */}
        <View
          style={[
            styles.card,
            isDarkMode && {
              backgroundColor: "#1C2541",
              borderColor: "#3A506B",
            },
          ]}
        >
          <Text
            style={[
              styles.cardSectionTitle,
              isDarkMode && { color: "#F8FAFC" },
            ]}
          >
            {labels.supportAboutTitle || "Support & About"}
          </Text>

          <TouchableOpacity
            style={styles.settingActionRow}
            onPress={() =>
              Alert.alert(
                "City Hall Support Hotline",
                labels.hotlineText || "Connecting to Caloocan City Citizen Desk: (02) 8888-CALOOCAN"
              )
            }
            activeOpacity={0.7}
          >
            <View style={styles.settingLeftIcon}>
              <IconSymbol
                name="help.circle.fill"
                size={18}
                color={isDarkMode ? "#38BDF8" : "#176B87"}
              />
              <Text
                style={[
                  styles.settingActionText,
                  isDarkMode && { color: "#F8FAFC" },
                ]}
              >
                {labels.cityHallHelpDesk || "City Hall Citizen Help Desk"}
              </Text>
            </View>
            <IconSymbol
              name="chevron.right"
              size={18}
              color={isDarkMode ? "#64748B" : "#94A3B8"}
            />
          </TouchableOpacity>

          <View
            style={[
              styles.infoDivider,
              isDarkMode && { backgroundColor: "#3A506B" },
            ]}
          />

          <TouchableOpacity
            style={styles.settingActionRow}
            onPress={() => {
              setHasScrolledToEnd(false);
              setIsPrivacyPolicyModalVisible(true);
            }}
            activeOpacity={0.7}
          >
            <View style={styles.settingLeftIcon}>
              <IconSymbol
                name="shield.fill"
                size={18}
                color={isDarkMode ? "#38BDF8" : "#64748B"}
              />
              <Text
                style={[
                  styles.settingActionText,
                  isDarkMode && { color: "#F8FAFC" },
                ]}
              >
                {labels.privacyPolicy || "Privacy & Data Protection Policy"}
              </Text>
            </View>
            <IconSymbol name="chevron.right" size={18} color="#94A3B8" />
          </TouchableOpacity>

          <View
            style={[
              styles.infoDivider,
              isDarkMode && { backgroundColor: "#3A506B" },
            ]}
          />

          {/* Language Preference Row */}
          <TouchableOpacity
            style={styles.settingActionRow}
            onPress={() => setIsLanguageModalVisible(true)}
            activeOpacity={0.7}
          >
            <View style={styles.settingLeftIcon}>
              <IconSymbol
                name="globe"
                size={18}
                color={isDarkMode ? "#38BDF8" : "#64748B"}
              />
              <Text
                style={[
                  styles.settingActionText,
                  isDarkMode && { color: "#F8FAFC" },
                ]}
              >
                {labels.appLanguage || "App Language"}
              </Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Text style={{ fontSize: 13, color: isDarkMode ? "#38BDF8" : "#176B87", fontWeight: "600" }}>
                {language === "en"
                  ? labels.englishLabel || "English"
                  : labels.tagalogLabel || "Tagalog"}
              </Text>
              <IconSymbol name="chevron.right" size={18} color="#94A3B8" />
            </View>
          </TouchableOpacity>

          <View
            style={[
              styles.infoDivider,
              isDarkMode && { backgroundColor: "#3A506B" },
            ]}
          />

          <View style={styles.versionRow}>
            <Text
              style={[
                styles.versionLabel,
                isDarkMode && { color: "#94A3B8" },
              ]}
            >
              Civentral Citizen App
            </Text>
            <Text
              style={[
                styles.versionValue,
                isDarkMode && { color: "#F8FAFC" },
              ]}
            >
              v2.4.1 (Build 2026)
            </Text>
          </View>
        </View>

        {/* Sign Out / Exit Guest Mode Button */}
        <TouchableOpacity
          style={[
            styles.signOutBtn,
            isDarkMode && { backgroundColor: "#451A1A", borderColor: "#7F1D1D" },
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
              : labels.logOut || "Log Out of Civentral"}
          </Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Change Password Modal */}
      <Modal
        visible={isChangePasswordModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setIsChangePasswordModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.changePasswordModalContainer,
              { maxHeight: "85%" },
              isDarkMode && {
                backgroundColor: "#1C2541",
                borderColor: "#3A506B",
                borderWidth: 1,
              },
            ]}
          >
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.modalHeader}>
                <Text
                  style={[
                    styles.modalHeaderTitle,
                    isDarkMode && { color: "#F8FAFC" },
                  ]}
                >
                  {labels.changePasswordTitle || "Change Account Password"}
                </Text>
                <Text
                  style={[
                    styles.modalHeaderSub,
                    isDarkMode && { color: "#CBD5E1" },
                  ]}
                >
                  {labels.changePasswordSub || "Update your password to keep your account secure. Your new password must be STRONG."}
                </Text>
              </View>

              {/* Current Password */}
              <Text style={[
                styles.inputLabel,
                { marginTop: 16 },
                isDarkMode && { color: "#CBD5E1" },
              ]}>
                {labels.currentPassword || "Current Password"}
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
                placeholder={labels.currentPasswordPlaceholder || "Enter current password"}
                placeholderTextColor={isDarkMode ? "#64748B" : "#94A3B8"}
                value={currentPassword}
                onChangeText={setCurrentPassword}
                secureTextEntry
                autoComplete="current-password"
              />

              {/* New Password */}
              <Text style={[
                styles.inputLabel,
                { marginTop: 16 },
                isDarkMode && { color: "#CBD5E1" },
              ]}>
                {labels.newPassword || "New Password"}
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
                placeholder={labels.newPasswordPlaceholder || "Enter new strong password"}
                placeholderTextColor={isDarkMode ? "#64748B" : "#94A3B8"}
                value={newPassword}
                onChangeText={setNewPassword}
                secureTextEntry
                autoComplete="new-password"
              />

              {/* Password Strength Indicator */}
              {newPassword.length > 0 && (
                <View style={styles.strengthContainer}>
                  <View style={styles.strengthBars}>
                    {["weak", "medium", "strong"].map((level, index) => (
                      <View
                        key={level}
                        style={[
                          styles.strengthBar,
                          getStrengthBarColor(level, newPassword, index),
                        ]}
                      />
                    ))}
                  </View>
                  <Text style={[
                    styles.strengthText,
                    isDarkMode && { color: "#94A3B8" },
                    getStrengthTextColor(newPassword),
                  ]}>
                    {getStrengthLabel(newPassword)}
                  </Text>
                </View>
              )}

              {/* Confirm New Password */}
              <Text style={[
                styles.inputLabel,
                { marginTop: 16 },
                isDarkMode && { color: "#CBD5E1" },
              ]}>
                {labels.confirmPassword || "Confirm New Password"}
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
                placeholder={labels.confirmPasswordPlaceholder || "Re-enter new password"}
                placeholderTextColor={isDarkMode ? "#64748B" : "#94A3B8"}
                value={confirmNewPassword}
                onChangeText={setConfirmNewPassword}
                secureTextEntry
                autoComplete="new-password"
              />

              {changePasswordErrorMessage && (
                <Text
                  style={[
                    styles.errorText,
                    { marginTop: 12 },
                    isDarkMode && { color: "#FCA5A5" },
                  ]}
                >
                  {changePasswordErrorMessage}
                </Text>
              )}

              {/* Action Buttons */}
              <View style={styles.modalActionsRow}>
                <TouchableOpacity
                  style={[
                    styles.modalCancelBtn,
                    isDarkMode && {
                      backgroundColor: "#334155",
                      borderColor: "#475569",
                    },
                  ]}
                  onPress={() => {
                    setIsChangePasswordModalVisible(false);
                    setCurrentPassword("");
                    setNewPassword("");
                    setConfirmNewPassword("");
                    setChangePasswordErrorMessage(null);
                  }}
                  disabled={isChangingPassword}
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
                  style={[
                    styles.modalSaveBtn,
                    (isChangingPassword ||
                      getStrengthLevel(newPassword) !== "strong" ||
                      newPassword !== confirmNewPassword) &&
                      styles.modalSaveBtnDisabled,
                  ]}
                  onPress={handleChangePassword}
                  disabled={
                    isChangingPassword ||
                    getStrengthLevel(newPassword) !== "strong" ||
                    newPassword !== confirmNewPassword
                  }
                  activeOpacity={0.85}
                >
                  {isChangingPassword ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.modalSaveText}>
                      {labels.updatePassword || "Update Password"}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Privacy Policy Modal */}
      <Modal
        visible={isPrivacyPolicyModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setIsPrivacyPolicyModalVisible(false)}
      >
        <View style={styles.privacyOverlay}>
          <View
            style={[
              styles.privacyContainer,
              isDarkMode && { backgroundColor: "#1C2541", borderColor: "#3A506B", borderWidth: 1 },
            ]}
          >
            {/* Header */}
            <View style={styles.privacyHeader}>
              <View style={styles.privacyHeaderLeft}>
                <View style={styles.privacyHeaderIconRing}>
                  <IconSymbol name="shield.fill" size={18} color="#FFFFFF" />
                </View>
                <View>
                  <Text style={[
                    styles.privacyHeaderTitle,
                    isDarkMode && { color: "#F8FAFC" },
                  ]}>
                    {labels.privacyPolicyTitle || "Privacy & Data Protection Policy"}
                  </Text>
                  <Text style={[
                    styles.privacyHeaderSub,
                    isDarkMode && { color: "#94A3B8" },
                  ]}>
                    {labels.privacyPolicyLaw || "In compliance with the Data Privacy Act of 2012 (R.A. 10173)"}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setIsPrivacyPolicyModalVisible(false)}
                activeOpacity={0.7}
                style={styles.privacyHeaderCloseBtn}
              >
                <Text style={styles.privacyHeaderCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Scroll Reminder Banner */}
            {!hasScrolledToEnd ? (
              <View style={styles.scrollReminderBanner}>
                <Text style={styles.scrollReminderIcon}>⬇</Text>
                <Text style={[
                  styles.scrollReminderText,
                  isDarkMode && { color: "#F8FAFC" },
                ]}>
                  {labels.scrollBannerText || "Please scroll down to read the full policy before agreeing."}
                </Text>
              </View>
            ) : (
              <View style={styles.scrollCompleteBanner}>
                <Text style={styles.scrollCompleteIcon}>✓</Text>
                <Text style={[
                  styles.scrollCompleteText,
                  isDarkMode && { color: "#4ADE80" },
                ]}>
                  {labels.scrollCompleteText || "You have read the full policy. You may now agree."}
                </Text>
              </View>
            )}

            {/* Scrollable Policy Body */}
            <ScrollView
              style={styles.privacyScrollBody}
              contentContainerStyle={styles.privacyScrollContent}
              showsVerticalScrollIndicator={true}
              onScroll={(e) => {
                const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
                const isEnd = layoutMeasurement.height + contentOffset.y >= contentSize.height - 30;
                if (isEnd && !hasScrolledToEnd) setHasScrolledToEnd(true);
              }}
              scrollEventThrottle={16}
            >
              {/* Intro Card */}
              <View
                style={[
                  styles.privacyIntroCard,
                  isDarkMode && { backgroundColor: "#0F172A", borderColor: "#3A506B" },
                ]}
              >
                <Text style={[
                  styles.privacyIntroTitle,
                  isDarkMode && { color: "#F8FAFC" },
                ]}>
                  {labels.introTitle || "Your Privacy Matters"}
                </Text>
                <Text style={[
                  styles.privacyIntroSub,
                  isDarkMode && { color: "#94A3B8" },
                ]}>
                  {labels.introSub || "Caloocan City is committed to protecting your personal information in accordance with the Data Privacy Act of 2012 (R.A. 10173). This policy explains how we collect, use, and safeguard your data."}
                </Text>
              </View>

              {/* Privacy Sections */}
              {[
                {
                  number: "1",
                  title: labels.sec1Title || "Personal Data Protection",
                  summary: labels.sec1Summary || "We collect only the data necessary to provide city services.",
                  bullets: [
                    labels.sec1Bullet1 || "Citizen ID, contact details, and service request data",
                    labels.sec1Bullet2 || "Health records and immunization data (with consent)",
                    labels.sec1Bullet3 || "Biometric data for secure authentication (opt-in)",
                  ],
                },
                {
                  number: "2",
                  title: labels.sec2Title || "Consent Management",
                  summary: labels.sec2Summary || "You control how your data is used and shared.",
                  bullets: [
                    labels.sec2Bullet1 || "Explicit consent required for sensitive data",
                    labels.sec2Bullet2 || "Withdraw consent anytime in Settings",
                    labels.sec2Bullet3 || "Separate consent for each data category",
                  ],
                },
                {
                  number: "3",
                  title: labels.sec3Title || "Right to Delete Data",
                  summary: labels.sec3Summary || "You may request complete data erasure per R.A. 10173.",
                  bullets: [
                    labels.sec3Bullet1 || "Submit erasure request via Settings > Privacy Erasure",
                    labels.sec3Bullet2 || "Processed within 30 days per law",
                    labels.sec3Bullet3 || "Confirmation provided upon completion",
                  ],
                },
                {
                  number: "4",
                  title: labels.sec4Title || "Data Breach Reporting",
                  summary: labels.sec4Summary || "We follow mandatory breach notification protocols.",
                  bullets: [
                    labels.sec4Bullet1 || "Notify NPC within 72 hours of discovery",
                    labels.sec4Bullet2 || "Inform affected citizens without undue delay",
                    labels.sec4Bullet3 || "Publish remediation steps publicly",
                  ],
                },
              ].map((section, index) => (
                <View
                  key={index}
                  style={[
                    styles.privacySectionCard,
                    isDarkMode && { backgroundColor: "#0F172A", borderColor: "#3A506B" },
                  ]}
                >
                  <View style={styles.privacySectionHeader}>
                    <View style={styles.privacySectionNumberBadge}>
                      <Text style={styles.privacySectionNumber}>{section.number}</Text>
                    </View>
                    <Text style={[
                      styles.privacySectionTitle,
                      isDarkMode && { color: "#F8FAFC" },
                    ]}>
                      {section.title}
                    </Text>
                  </View>
                  <Text style={[
                    styles.privacySectionSummary,
                    isDarkMode && { color: "#CBD5E1" },
                  ]}>
                    {section.summary}
                  </Text>
                  {section.bullets.map((item, i) => (
                    <View key={i} style={styles.privacyBulletRow}>
                      <Text style={[
                        styles.privacyBullet,
                        isDarkMode && { color: "#94A3B8" },
                      ]}>•</Text>
                      <Text style={[
                        styles.privacyBulletText,
                        isDarkMode && { color: "#94A3B8" },
                      ]}>{item}</Text>
                    </View>
                  ))}
                </View>
              ))}

              {/* Acknowledgment Section */}
              <View
                style={[
                  styles.privacyAcknowledgmentCard,
                  isDarkMode && { backgroundColor: "#0F2942", borderColor: "#176B87" },
                ]}
              >
                <View style={styles.privacyAcknowledgmentHeader}>
                  <IconSymbol
                    name="checkmark.seal.fill"
                    size={20}
                    color="#176B87"
                  />
                  <Text style={[
                    styles.privacyAcknowledgmentTitle,
                    isDarkMode && { color: "#F8FAFC" },
                  ]}>
                    {labels.acknowledgmentTitle || "Acknowledgment & Consent"}
                  </Text>
                </View>
                <Text style={[
                  styles.privacyAcknowledgmentBody,
                  isDarkMode && { color: "#CBD5E1" },
                ]}>
                  {labels.acknowledgmentBody || "By using the Caloocan City Citizen App, you acknowledge that you have read and understood this Privacy & Data Protection Policy. You consent to the collection, use, and protection of your personal data as described herein, in compliance with the Data Privacy Act of 2012 (R.A. 10173)."}
                </Text>
              </View>
            </ScrollView>

            {/* Footer Actions */}
            <View
              style={[
                styles.privacyFooter,
                isDarkMode && { borderTopColor: "#3A506B" },
              ]}
            >
              <TouchableOpacity
                onPress={() => setIsPrivacyPolicyModalVisible(false)}
                activeOpacity={0.7}
                style={styles.privacyFooterCancelBtn}
              >
                <Text style={[
                  styles.privacyFooterCancelText,
                  isDarkMode && { color: "#94A3B8" },
                ]}>
                  {labels.cancelText || "Cancel"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.privacyFooterAgreeBtn,
                  !hasScrolledToEnd && styles.privacyFooterAgreeBtnDisabled,
                ]}
                disabled={!hasScrolledToEnd}
                onPress={() => {
                  setHasScrolledToEnd(true);
                  setIsPrivacyPolicyModalVisible(false);
                  Alert.alert(
                    labels.agreedAlertTitle || "Policy Acknowledged",
                    labels.agreedAlertBody || "Thank you for reviewing our Privacy & Data Protection Policy."
                  );
                }}
                activeOpacity={0.88}
              >
                <IconSymbol
                  name="checkmark.seal.fill"
                  size={16}
                  color={hasScrolledToEnd ? "#FFFFFF" : "#94A3B8"}
                />
                <Text
                  style={[
                    styles.privacyFooterAgreeBtnText,
                    !hasScrolledToEnd && { color: "#94A3B8" },
                  ]}
                >
                  {hasScrolledToEnd
                    ? labels.agreeBtnText || "I Agree"
                    : labels.scrollReminderBtnText || "Read Full Policy First"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Language Modal */}
      <Modal
        visible={isLanguageModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setIsLanguageModalVisible(false)}
      >
        <View style={styles.privacyOverlay}>
          <View
            style={[
              styles.privacyContainer,
              { maxHeight: "65%" },
              isDarkMode && { backgroundColor: "#1C2541", borderColor: "#3A506B", borderWidth: 1 },
            ]}
          >
            {/* Header */}
            <View style={styles.privacyHeader}>
              <View style={styles.privacyHeaderLeft}>
                <View style={styles.privacyHeaderIconRing}>
                  <IconSymbol name="globe" size={18} color="#FFFFFF" />
                </View>
                <View>
                  <Text style={[
                    styles.privacyHeaderTitle,
                    isDarkMode && { color: "#F8FAFC" },
                  ]}>
                    {labels.appLanguage || "App Language / Wika"}
                  </Text>
                  <Text style={[
                    styles.privacyHeaderSub,
                    isDarkMode && { color: "#94A3B8" },
                  ]}>
                    {labels.selectLanguage || "Select your preferred display language"}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setIsLanguageModalVisible(false)}
                activeOpacity={0.7}
                style={styles.privacyHeaderCloseBtn}
              >
                <Text style={styles.privacyHeaderCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Language Options */}
            <View style={{ padding: 20, gap: 14 }}>
              {/* Option 1: English */}
              <TouchableOpacity
                style={[
                  styles.languageOptionCard,
                  selectedLanguage === "en" && styles.languageOptionCardSelected,
                  isDarkMode && {
                    backgroundColor: selectedLanguage === "en" ? "#1E293B" : "#0F172A",
                    borderColor: selectedLanguage === "en" ? "#38BDF8" : "#3A506B",
                  },
                ]}
                onPress={() => setSelectedLanguage("en")}
                activeOpacity={0.8}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
                  <View style={styles.languageFlagBadge}>
                    <Text style={styles.languageFlagText}>🇺🇸</Text>
                  </View>
                  <View>
                    <Text style={[
                      styles.languageLabel,
                      isDarkMode && { color: "#F8FAFC" },
                    ]}>
                      English
                    </Text>
                    <Text style={[
                      styles.languageSublabel,
                      isDarkMode && { color: "#94A3B8" },
                    ]}>
                      Standard English interface
                    </Text>
                  </View>
                </View>
                <View
                  style={[
                    styles.languageRadioOuter,
                    selectedLanguage === "en" && styles.languageRadioOuterSelected,
                    isDarkMode && selectedLanguage === "en" && { borderColor: "#38BDF8" },
                  ]}
                >
                  {selectedLanguage === "en" && (
                    <View style={[styles.languageRadioInner, isDarkMode && { backgroundColor: "#38BDF8" }]} />
                  )}
                </View>
              </TouchableOpacity>

              {/* Option 2: Tagalog */}
              <TouchableOpacity
                style={[
                  styles.languageOptionCard,
                  selectedLanguage === "tl" && styles.languageOptionCardSelected,
                  isDarkMode && {
                    backgroundColor: selectedLanguage === "tl" ? "#1E293B" : "#0F172A",
                    borderColor: selectedLanguage === "tl" ? "#38BDF8" : "#3A506B",
                  },
                ]}
                onPress={() => setSelectedLanguage("tl")}
                activeOpacity={0.8}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
                  <View style={styles.languageFlagBadge}>
                    <Text style={styles.languageFlagText}>🇵🇭</Text>
                  </View>
                  <View>
                    <Text style={[
                      styles.languageLabel,
                      isDarkMode && { color: "#F8FAFC" },
                    ]}>
                      Tagalog (Filipino)
                    </Text>
                    <Text style={[
                      styles.languageSublabel,
                      isDarkMode && { color: "#94A3B8" },
                    ]}>
                      Wikang Filipino sa UI
                    </Text>
                  </View>
                </View>
                <View
                  style={[
                    styles.languageRadioOuter,
                    selectedLanguage === "tl" && styles.languageRadioOuterSelected,
                    isDarkMode && selectedLanguage === "tl" && { borderColor: "#38BDF8" },
                  ]}
                >
                  {selectedLanguage === "tl" && (
                    <View style={[styles.languageRadioInner, isDarkMode && { backgroundColor: "#38BDF8" }]} />
                  )}
                </View>
              </TouchableOpacity>
            </View>

            {/* Footer */}
            <View
              style={[
                styles.privacyFooter,
                isDarkMode && { borderTopColor: "#3A506B" },
              ]}
            >
              <TouchableOpacity
                onPress={() => setIsLanguageModalVisible(false)}
                activeOpacity={0.7}
                style={styles.privacyFooterCancelBtn}
              >
                <Text style={[
                  styles.privacyFooterCancelText,
                  isDarkMode && { color: "#94A3B8" },
                ]}>
                  {labels.cancelText || "Cancel"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.privacyFooterAgreeBtn}
                onPress={() => {
                  setLanguage(selectedLanguage);
                  setIsLanguageModalVisible(false);
                  Alert.alert(
                    selectedLanguage === "en"
                      ? labels.languageUpdatedEn || "Language Updated"
                      : labels.languageUpdatedTl || "Na-update ang Wika",
                    selectedLanguage === "en"
                      ? labels.languageChangedEn || "App language changed to English."
                      : labels.languageChangedTl || "Naipalit na sa Tagalog ang wika ng app."
                  );
                }}
                activeOpacity={0.88}
              >
                <Text style={styles.privacyFooterAgreeBtnText}>
                  {labels.saveText || "Save"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Logout Confirmation Modal */}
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
              style={[
                styles.logoutTitle,
                isDarkMode && { color: "#F8FAFC" },
              ]}
            >
              {labels.logoutTitle || "Sign Out of Civentral?"}
            </Text>
            <Text
              style={[
                styles.logoutSubtitle,
                isDarkMode && { color: "#CBD5E1" },
              ]}
            >
              {labels.logoutSubtitle || "You are about to leave your secure citizen session. You will need to sign in again to access your government services."}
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
                  {userProfile?.initials || "CR"}
                </Text>
              </View>
              <View style={styles.logoutCitizenInfo}>
                <Text
                  style={[
                    styles.logoutCitizenName,
                    isDarkMode && { color: "#F8FAFC" },
                  ]}
                >
                  {userProfile?.fullName || labels.citizenResident || "Citizen Resident"}
                </Text>
                <Text
                  style={[
                    styles.logoutCitizenId,
                    isDarkMode && { color: "#94A3B8" },
                  ]}
                >
                  {userProfile?.citizenId || labels.caloocanResident || "CALOOCAN CITY RESIDENT"}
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
                      {labels.confirmLogout || "Yes, Sign Me Out"}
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
                  {labels.keepSignedIn || "Keep Me Signed In"}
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
                {labels.securedBy || "Secured by Caloocan City E-Governance Portal"}
              </Text>
            </View>
          </View>
        </View>
      </Modal>

      {/* Logout Loading Overlay */}
      <Modal visible={isLoggingOut} transparent animationType="fade">
        <View style={styles.logoutLoadingOverlay}>
          <View
            style={[
              styles.logoutLoadingCard,
              isDarkMode && {
                backgroundColor: "#1C2541",
                borderColor: "#3A506B",
                borderWidth: 1,
              },
            ]}
          >
            <ActivityIndicator size="large" color="#176B87" />
            <Text
              style={[
                styles.logoutLoadingText,
                isDarkMode && { color: "#F8FAFC" },
              ]}
            >
              {labels.signingOut || "Signing out safely..."}
            </Text>
            <Text
              style={[
                styles.logoutLoadingSub,
                isDarkMode && { color: "#CBD5E1" },
              ]}
            >
              {labels.clearingSession || "Clearing your active session"}
            </Text>
          </View>
        </View>
      </Modal>

      {/* Success Toast Modal */}
      <Modal
        visible={isSuccessToastVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsSuccessToastVisible(false)}
      >
        <View style={styles.successToastOverlay}>
          <View style={[
            styles.successToastCard,
            isDarkMode && { backgroundColor: "#1C2541", borderColor: "#3A506B", borderWidth: 1 },
          ]}>
            <View style={styles.successToastCheckCircle}>
              <IconSymbol
                name="checkmark.seal.fill"
                size={38}
                color="#FFFFFF"
              />
            </View>
            <Text style={[
              styles.successToastTitle,
              isDarkMode && { color: "#F8FAFC" },
            ]}>
              {successToastTitle}
            </Text>
            <Text style={[
              styles.successToastSub,
              isDarkMode && { color: "#CBD5E1" },
            ]}>
              {successToastMessage}
            </Text>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// Helper functions for password strength
function getStrengthLevel(password: string): "weak" | "medium" | "strong" {
  if (password.length < 8) return "weak";
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(password);
  const score = [hasUpper, hasLower, hasNumber, hasSpecial].filter(Boolean).length;
  if (score >= 3) return "strong";
  if (score >= 2) return "medium";
  return "weak";
}

function getStrengthLabel(password: string): string {
  const level = getStrengthLevel(password);
  if (level === "strong") return "STRONG - Excellent password";
  if (level === "medium") return "MEDIUM - Add more character types";
  return "WEAK - Must be 8+ chars with mixed types";
}

function getStrengthTextColor(password: string): { color: string } {
  const level = getStrengthLevel(password);
  if (level === "strong") return { color: "#16A34A" };
  if (level === "medium") return { color: "#F59E0B" };
  return { color: "#EF4444" };
}

function getStrengthBarColor(level: string, password: string, index: number): any {
  const passwordLevel = getStrengthLevel(password);
  const levels = ["weak", "medium", "strong"];
  const isActive = levels.indexOf(passwordLevel) >= index;

  if (!isActive) {
    return { backgroundColor: "#E5E7EB" };
  }

  if (level === "weak") return { backgroundColor: "#EF4444" };
  if (level === "medium") return { backgroundColor: "#F59E0B" };
  return { backgroundColor: "#16A34A" };
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  topHeader: {
    paddingHorizontal: 16,
    paddingBottom: 14,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  backBtn: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingVertical: 4,
    marginBottom: 8,
    gap: 2,
  },
  backText: {
    fontSize: 15,
    fontWeight: "600",
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: "700",
    color: "#0F172A",
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 13.5,
    color: "#64748B",
    marginTop: 4,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  cardSectionTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#64748B",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    marginBottom: 12,
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
  },
  settingTextStack: {
    flex: 1,
  },
  settingLabel: {
    fontSize: 15,
    fontWeight: "600",
    color: "#0F172A",
  },
  settingSub: {
    fontSize: 12,
    color: "#94A3B8",
    marginTop: 2,
    lineHeight: 16,
  },
  infoDivider: {
    height: 1,
    backgroundColor: "#E5E7EB",
    marginHorizontal: -16,
  },
  settingActionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
  },
  settingLeftIcon: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  settingActionText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#0F172A",
  },
  versionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
  },
  versionLabel: {
    fontSize: 14,
    fontWeight: "500",
    color: "#94A3B8",
  },
  versionValue: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
    fontFamily: "monospace",
  },
  signOutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 16,
    borderRadius: 12,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    marginTop: 16,
  },
  signOutBtnText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#DC2626",
  },

  // Modals
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  changePasswordModalContainer: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingBottom: 30,
    maxHeight: "85%",
  },
  modalHeader: {
    paddingTop: 20,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
    marginBottom: 8,
  },
  modalHeaderTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0F172A",
  },
  modalHeaderSub: {
    fontSize: 13,
    color: "#94A3B8",
    marginTop: 4,
    lineHeight: 18,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#475569",
  },
  modalInput: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: "#0F172A",
    marginTop: 6,
  },
  strengthContainer: {
    marginTop: 8,
    gap: 6,
  },
  strengthBars: {
    flexDirection: "row",
    gap: 4,
  },
  strengthBar: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#E5E7EB",
  },
  strengthText: {
    fontSize: 11,
    fontWeight: "600",
  },
  errorText: {
    fontSize: 12,
    fontWeight: "500",
  },
  modalActionsRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 24,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
  },
  modalCancelText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#475569",
  },
  modalSaveBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#176B87",
  },
  modalSaveBtnDisabled: {
    backgroundColor: "#94A3B8",
  },
  modalSaveText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#FFFFFF",
  },

  // Privacy Policy Modal Styles
  privacyOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  privacyContainer: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    maxHeight: "90%",
    overflow: "hidden",
  },
  privacyHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    backgroundColor: "#176B87",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  privacyHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  privacyHeaderIconRing: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  privacyHeaderTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  privacyHeaderSub: {
    fontSize: 12,
    color: "rgba(255,255,255,0.8)",
    marginTop: 1,
  },
  privacyHeaderCloseBtn: {
    padding: 4,
  },
  privacyHeaderCloseBtnText: {
    fontSize: 18,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  scrollReminderBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 14,
    backgroundColor: "#FEF3C7",
    borderBottomWidth: 1,
    borderBottomColor: "#FCD34D",
  },
  scrollReminderIcon: {
    fontSize: 18,
  },
  scrollReminderText: {
    fontSize: 13,
    fontWeight: "500",
    color: "#92400E",
    flex: 1,
  },
  scrollCompleteBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 14,
    backgroundColor: "#DCFCE7",
    borderBottomWidth: 1,
    borderBottomColor: "#86EFAC",
  },
  scrollCompleteIcon: {
    fontSize: 18,
    color: "#16A34A",
  },
  scrollCompleteText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#16A34A",
  },
  privacyScrollBody: {
    maxHeight: 400,
  },
  privacyScrollContent: {
    padding: 16,
    gap: 16,
  },
  privacyIntroCard: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    padding: 16,
  },
  privacyIntroTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 6,
  },
  privacyIntroSub: {
    fontSize: 13,
    color: "#64748B",
    lineHeight: 20,
  },
  privacySectionCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    padding: 16,
  },
  privacySectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 8,
  },
  privacySectionNumberBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#176B87",
    alignItems: "center",
    justifyContent: "center",
  },
  privacySectionNumber: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  privacySectionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  privacySectionSummary: {
    fontSize: 13,
    color: "#64748B",
    lineHeight: 20,
    marginBottom: 10,
  },
  privacyBulletRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 6,
  },
  privacyBullet: {
    fontSize: 13,
    color: "#94A3B8",
  },
  privacyBulletText: {
    fontSize: 13,
    color: "#64748B",
    flex: 1,
    lineHeight: 20,
  },
  privacyAcknowledgmentCard: {
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#176B87",
    borderRadius: 12,
    padding: 16,
  },
  privacyAcknowledgmentHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  privacyAcknowledgmentTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#176B87",
  },
  privacyAcknowledgmentBody: {
    fontSize: 13,
    color: "#1E3A5F",
    lineHeight: 20,
  },
  privacyFooter: {
    flexDirection: "row",
    padding: 16,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
  },
  privacyFooterCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
    backgroundColor: "#F1F5F9",
  },
  privacyFooterCancelText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#475569",
  },
  privacyFooterAgreeBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: "#176B87",
  },
  privacyFooterAgreeBtnDisabled: {
    backgroundColor: "#94A3B8",
  },
  privacyFooterAgreeBtnText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#FFFFFF",
  },

  // Language Modal Styles
  languageOptionCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  languageOptionCardSelected: {
    borderWidth: 2,
  },
  languageFlagBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  languageFlagText: {
    fontSize: 20,
  },
  languageLabel: {
    fontSize: 15,
    fontWeight: "600",
    color: "#0F172A",
  },
  languageSublabel: {
    fontSize: 12,
    color: "#94A3B8",
    marginTop: 2,
  },
  languageRadioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
  },
  languageRadioOuterSelected: {
    borderColor: "#176B87",
  },
  languageRadioInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#176B87",
  },

  // Logout Modal Styles
  logoutOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  logoutCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
  },
  logoutIconRing: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#FEF2F2",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 16,
  },
  logoutTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#0F172A",
    textAlign: "center",
    marginBottom: 8,
  },
  logoutSubtitle: {
    fontSize: 14,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 20,
  },
  logoutCitizenStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 12,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: 20,
  },
  logoutCitizenAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#176B87",
    alignItems: "center",
    justifyContent: "center",
  },
  logoutCitizenAvatarText: {
    fontSize: 18,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  logoutCitizenInfo: {
    flex: 1,
  },
  logoutCitizenName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  logoutCitizenId: {
    fontSize: 12,
    fontWeight: "600",
    color: "#94A3B8",
    marginTop: 2,
    fontFamily: "monospace",
  },
  logoutActiveBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: "#DCFCE7",
  },
  logoutActiveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#16A34A",
  },
  logoutActiveLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#16A34A",
  },
  logoutActionsCol: {
    gap: 10,
  },
  logoutConfirmBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: "#DC2626",
  },
  logoutConfirmText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  logoutCancelBtn: {
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  logoutCancelText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#475569",
  },
  logoutFooterNote: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
  },
  logoutFooterText: {
    fontSize: 11,
    color: "#94A3B8",
  },

  // Logout Loading Styles
  logoutLoadingOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    alignItems: "center",
  },
  logoutLoadingCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 32,
    alignItems: "center",
    gap: 16,
    borderWidth: 1,
  },
  logoutLoadingText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#0F172A",
  },
  logoutLoadingSub: {
    fontSize: 13,
    color: "#94A3B8",
  },

  // Success Toast Styles
  successToastOverlay: {
    flex: 1,
    backgroundColor: "transparent",
    justifyContent: "flex-end",
    paddingBottom: 100,
    paddingHorizontal: 16,
  },
  successToastCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderRadius: 12,
    backgroundColor: "#16A34A",
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 6,
  },
  successToastCheckCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  successToastTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  successToastSub: {
    fontSize: 13,
    color: "rgba(255,255,255,0.9)",
    marginTop: 2,
  },
});

import { StyleSheet } from "react-native";