import { DpaConsentCheckbox } from "@/src/components/common/DpaConsentCheckbox";
import { ThemedPicker } from "@/src/components/common/ThemedPicker";
import { useTheme } from "@/src/context/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker, {
  DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { BlurView } from "expo-blur";
import React, { useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { requestFileAccessPermission, validateFileSecurity } from "@/src/utils/file-security";
import { addHealthRecord } from "@/src/services/health-records-store";
import { fetchPublicHealthData } from "@/src/services/supabase-health-service";

interface BookAppointmentModalProps {
  visible: boolean;
  onClose: () => void;
}

const DEFAULT_HEALTH_CENTERS = ["Caloocan City Main Health Center"];

const SERVICE_TYPES = [
  "General Consultation",
  "Dental Checkup",
  "Pediatrics",
  "Vaccination",
];

const DEFAULT_DOCTOR_OPTIONS = ["No Preference"];

function formatDateInputValue(value: Date | null): string {
  if (!value) return "";
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${value.getFullYear()}-${month}-${day}`;
}

function formatTimeInputValue(value: Date | null): string {
  if (!value) return "";
  const hours = String(value.getHours()).padStart(2, "0");
  const minutes = String(value.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

function parseDateInputValue(value: string): Date | null {
  if (!value) return null;
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function parseTimeInputValue(value: string): Date | null {
  if (!value) return null;
  const [hours, minutes] = value.split(":").map(Number);
  const result = new Date();
  result.setHours(hours, minutes, 0, 0);
  return result;
}

export function BookAppointmentModal({
  visible,
  onClose,
}: BookAppointmentModalProps) {
  const { isDarkMode } = useTheme();
  const [healthCenter, setHealthCenter] = useState("");
  const [serviceType, setServiceType] = useState("");
  const [preferredDoctor, setPreferredDoctor] = useState("");
  const [appointmentDate, setAppointmentDate] = useState<Date | null>(null);
  const [appointmentTime, setAppointmentTime] = useState<Date | null>(null);
  const [reason, setReason] = useState("");
  const [pickerMode, setPickerMode] = useState<"date" | "time" | null>(null);
  const [appointmentError, setAppointmentError] = useState("");
  const [dpaAccepted, setDpaAccepted] = useState(false);
  const [healthCenterOptions, setHealthCenterOptions] = useState<string[]>(DEFAULT_HEALTH_CENTERS);
  const [doctorOptions, setDoctorOptions] = useState<string[]>(DEFAULT_DOCTOR_OPTIONS);
  const [doctorDirectory, setDoctorDirectory] = useState<Array<{ id: number; name: string }>>([]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    void fetchPublicHealthData()
      .then((data) => {
        if (cancelled) return;
        if (data.health_centers.length > 0) {
          setHealthCenterOptions(data.health_centers);
        }
        const liveEntries = data.doctors
          .filter((d) => d.id > 0 && Boolean(d.name))
          .map((d) => ({ id: d.id, name: d.name }));
        setDoctorDirectory(liveEntries);
        setDoctorOptions([...liveEntries.map((d) => d.name), "No Preference"]);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [visible]);

  const openPicker = (mode: "date" | "time") => {
    setAppointmentError("");
    setPickerMode(mode);
  };

  const handleDateTimeChange = (
    mode: "date" | "time",
    event: DateTimePickerEvent,
    value?: Date,
  ) => {
    if (Platform.OS !== "ios" || event.type === "dismissed") {
      setPickerMode(null);
    }

    if (event.type !== "set" || !value) return;

    if (mode === "date") {
      setAppointmentDate(value);
    } else {
      setAppointmentTime(value);
    }
  };

  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (isSubmitting) return;
    if (!healthCenter || !serviceType || !appointmentDate || !appointmentTime) {
      setAppointmentError("Please select a health center, service, date, and time.");
      return;
    }

    const dayOfWeek = appointmentDate.getDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) {
      setAppointmentError("Caloocan Health Centers are open Monday to Friday. Please choose a weekday.");
      return;
    }

    const pad = (n: number) => String(n).padStart(2, "0");
    const hhmm = `${pad(appointmentTime.getHours())}:${pad(appointmentTime.getMinutes())}`;
    const inClinicHours = (hhmm >= "08:00" && hhmm <= "12:00") || (hhmm >= "13:00" && hhmm <= "17:00");
    if (!inClinicHours) {
      setAppointmentError("Please choose a time within clinic hours (AM: 08:00–12:00, PM: 13:00–17:00).");
      return;
    }

    if (!dpaAccepted) {
      setAppointmentError("Please agree to the Data Privacy Act (RA 10173) Privacy Notice before submitting.");
      return;
    }

    const localDate = `${appointmentDate.getFullYear()}-${pad(appointmentDate.getMonth() + 1)}-${pad(appointmentDate.getDate())}`;
    const localTime = `${hhmm}:00`;

    const selectedDoctor =
      preferredDoctor && preferredDoctor !== "No Preference"
        ? doctorDirectory.find((d) => d.name === preferredDoctor)
        : undefined;

    setAppointmentError("");
    setIsSubmitting(true);
    try {
      const created = await addHealthRecord({
        category: "APPOINTMENT",
        title: serviceType,
        description: reason.trim() || `Appointment at ${healthCenter}${preferredDoctor ? ` with ${preferredDoctor}` : ""}`,
        address: healthCenter,
        employeeId: selectedDoctor?.id,
        dpaConsentAccepted: true,
        certificateSubject: serviceType,
        certificateType: healthCenter,
        certificateDate: localDate,
        appointmentTime: localTime,
      });
      Alert.alert(
        "Appointment Submitted",
        `Reference: ${created.id}\nScheduled for ${localDate} at ${hhmm}. Present your QR code at the health center.`
      );
      onClose();
    } catch (err: any) {
      const msg = err?.message || "Unable to book appointment. Verified citizen account required.";
      setAppointmentError(msg);
      Alert.alert("Booking Failed", msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <BlurView intensity={35} tint="dark" style={StyleSheet.absoluteFill} />
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />
        <KeyboardAvoidingView
          style={appointmentStyles.overlay}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          pointerEvents="box-none"
        >
          <View style={[appointmentStyles.container, isDarkMode && { backgroundColor: "#1C2541", borderColor: "#3A506B" }]}>
            <View style={[appointmentStyles.header, isDarkMode && { borderBottomColor: "#3A506B" }]}>
              <Text style={[appointmentStyles.title, isDarkMode && { color: "#F8FAFC" }]}>Book Appointment</Text>
              <TouchableOpacity
                accessibilityLabel="Close appointment form"
                onPress={onClose}
                style={appointmentStyles.closeButton}
              >
                <Ionicons name="close" size={24} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView
              contentContainerStyle={appointmentStyles.formContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <Text style={[appointmentStyles.label, isDarkMode && { color: "#CBD5E1" }]}>
                Health Center <Text style={appointmentStyles.required}>*</Text>
              </Text>
              <View style={[appointmentStyles.pickerContainer, isDarkMode && { backgroundColor: "#0F172A", borderColor: "#3A506B" }]}>
                <ThemedPicker value={healthCenter} onChange={setHealthCenter} placeholder="Select a health center" options={healthCenterOptions} isDarkMode={isDarkMode} />
              </View>

              <Text style={[appointmentStyles.label, isDarkMode && { color: "#CBD5E1" }]}>
                Service Type <Text style={appointmentStyles.required}>*</Text>
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {SERVICE_TYPES.map((option) => {
                  const selected = serviceType === option;
                  return (
                    <TouchableOpacity
                      key={option}
                      activeOpacity={0.8}
                      onPress={() => {
                        setServiceType(option);
                        setAppointmentError("");
                      }}
                      style={{
                        width: "48%",
                        minHeight: 46,
                        paddingHorizontal: 10,
                        paddingVertical: 10,
                        borderRadius: 10,
                        borderWidth: 1.5,
                        borderColor: selected
                          ? "#176B87"
                          : isDarkMode
                            ? "#3A506B"
                            : "#CBD5E1",
                        backgroundColor: selected
                          ? isDarkMode
                            ? "#0F2942"
                            : "#EBF5FB"
                          : isDarkMode
                            ? "#0F172A"
                            : "#FFFFFF",
                        justifyContent: "center",
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: selected ? "700" : "600",
                          color: selected
                            ? isDarkMode
                              ? "#38BDF8"
                              : "#176B87"
                            : isDarkMode
                              ? "#E2E8F0"
                              : "#1E293B",
                        }}
                      >
                        {option}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text
                style={{
                  fontSize: 12,
                  color: isDarkMode ? "#94A3B8" : "#475569",
                  marginTop: 12,
                  marginBottom: 2,
                }}
              >
                Clinic hours: Mon–Fri • Morning 8:00 AM–12:00 PM • Afternoon 1:00 PM–5:00 PM
              </Text>

              <View style={appointmentStyles.dateTimeRow}>
                <View style={appointmentStyles.dateTimeField}>
                  <Text style={[appointmentStyles.label, isDarkMode && { color: "#CBD5E1" }]}>
                    Date <Text style={appointmentStyles.required}>*</Text>
                  </Text>
                  {Platform.OS === "web" ? (
                    React.createElement("input", {
                      type: "date",
                      value: formatDateInputValue(appointmentDate),
                      min: formatDateInputValue(new Date()),
                      onChange: (event: { target: { value: string } }) =>
                        setAppointmentDate(parseDateInputValue(event.target.value)),
                      style: getDateTimeInputStyle(isDarkMode),
                      "aria-label": "Appointment date",
                    })
                  ) : (
                    <TouchableOpacity
                      style={[appointmentStyles.dateTimeButton, isDarkMode && { backgroundColor: "#0F172A", borderColor: "#3A506B" }]}
                      onPress={() => openPicker("date")}
                      activeOpacity={0.8}
                    >
                      <Text style={[appointmentDate ? appointmentStyles.value : appointmentStyles.placeholder, isDarkMode && { color: appointmentDate ? "#F8FAFC" : "#94A3B8" }]}>
                        {appointmentDate ? appointmentDate.toLocaleDateString() : "Select date"}
                      </Text>
                      <Ionicons name="calendar-outline" size={18} color="#38BDF8" />
                    </TouchableOpacity>
                  )}
                </View>

                <View style={appointmentStyles.dateTimeField}>
                  <Text style={[appointmentStyles.label, isDarkMode && { color: "#CBD5E1" }]}>
                    Time <Text style={appointmentStyles.required}>*</Text>
                  </Text>
                  {Platform.OS === "web" ? (
                    React.createElement("input", {
                      type: "time",
                      value: formatTimeInputValue(appointmentTime),
                      onChange: (event: { target: { value: string } }) =>
                        setAppointmentTime(parseTimeInputValue(event.target.value)),
                      style: getDateTimeInputStyle(isDarkMode),
                      "aria-label": "Appointment time",
                    })
                  ) : (
                    <TouchableOpacity
                      style={[appointmentStyles.dateTimeButton, isDarkMode && { backgroundColor: "#0F172A", borderColor: "#3A506B" }]}
                      onPress={() => openPicker("time")}
                      activeOpacity={0.8}
                    >
                      <Text style={[appointmentTime ? appointmentStyles.value : appointmentStyles.placeholder, isDarkMode && { color: appointmentTime ? "#F8FAFC" : "#94A3B8" }]}>
                        {appointmentTime
                          ? appointmentTime.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
                          : "Select time"}
                      </Text>
                      <Ionicons name="time-outline" size={18} color="#38BDF8" />
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              {Platform.OS !== "web" && pickerMode ? (
                <DateTimePicker
                  value={pickerMode === "date" ? appointmentDate || new Date() : appointmentTime || new Date()}
                  mode={pickerMode}
                  display={Platform.OS === "ios" ? "spinner" : "default"}
                  onChange={(event, value) => handleDateTimeChange(pickerMode, event, value)}
                  minimumDate={pickerMode === "date" ? new Date() : undefined}
                />
              ) : null}

              {appointmentError ? (
                <Text style={appointmentStyles.errorText}>{appointmentError}</Text>
              ) : null}

              <Text style={[appointmentStyles.label, isDarkMode && { color: "#CBD5E1" }]}>Preferred Doctor (Optional)</Text>
              <View style={[appointmentStyles.pickerContainer, isDarkMode && { backgroundColor: "#0F172A", borderColor: "#3A506B" }]}>
                <ThemedPicker value={preferredDoctor} onChange={setPreferredDoctor} placeholder="Choose a doctor" options={doctorOptions} isDarkMode={isDarkMode} />
              </View>

              <Text style={[appointmentStyles.label, isDarkMode && { color: "#CBD5E1" }]}>Reason for Visit</Text>
              <TextInput
                style={[appointmentStyles.reasonInput, isDarkMode && { backgroundColor: "#0F172A", borderColor: "#3A506B", color: "#F8FAFC" }]}
                placeholder="Tell us briefly how we can help"
                placeholderTextColor="#94A3B8"
                value={reason}
                onChangeText={setReason}
                multiline
                textAlignVertical="top"
              />

              <DpaConsentCheckbox
                checked={dpaAccepted}
                onToggle={setDpaAccepted}
                isDarkMode={isDarkMode}
              />

              <TouchableOpacity
                style={appointmentStyles.submitButton}
                onPress={handleSubmit}
                activeOpacity={0.85}
              >
                <Text style={appointmentStyles.submitButtonText}>CONFIRM APPOINTMENT</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

interface ApplySanitationPermitModalProps {
  visible: boolean;
  onClose: () => void;
}

const BUSINESS_CATEGORIES = [
  "Food Establishment",
  "Retail Store",
  "Manufacturing",
  "Service Business",
];

const SANITATION_REQUIREMENTS = [
  { title: "Business Registration / DTI", subtitle: "PDF or JPG format" },
  { title: "Facility Floor Plan", subtitle: "Sanitation layout plan" },
  { title: "Staff Health Cards", subtitle: "Medical clearance of workers" },
];

export function ApplySanitationPermitModal({
  visible,
  onClose,
}: ApplySanitationPermitModalProps) {
  const { isDarkMode } = useTheme();
  const [businessName, setBusinessName] = useState("");
  const [businessCategory, setBusinessCategory] = useState("");
  const [businessAddress, setBusinessAddress] = useState("");
  const [uploadedRequirements, setUploadedRequirements] = useState<
    Record<string, { name: string; uri: string; size?: number } | null>
  >({});

  const handlePickRequirement = async (title: string) => {
    // 1. Storage Access Permission Pop-up
    const hasPermission = await requestFileAccessPermission(title);
    if (!hasPermission) return;

    try {
      // 2. Open System Document Picker
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/jpeg', 'image/png'],
        copyToCacheDirectory: true,
      });

      if (!res.canceled && res.assets && res.assets.length > 0) {
        const asset = res.assets[0];

        // 3. Perform Security, Malware, Size & Extension Validation
        const securityResult = validateFileSecurity({
          name: asset.name,
          size: asset.size,
          mimeType: asset.mimeType,
          maxSizeBytes: 10 * 1024 * 1024,
          isVideo: false,
        });

        if (!securityResult.isValid) {
          Alert.alert(
            securityResult.errorTitle || 'File Security Alert',
            securityResult.errorMessage || 'The selected file failed security validation.'
          );
          return;
        }

        // 4. Save securely picked file state
        setUploadedRequirements((prev) => ({
          ...prev,
          [title]: {
            name: securityResult.sanitizedName || asset.name,
            uri: asset.uri,
            size: asset.size,
          },
        }));
      }
    } catch (err) {
      console.error('[ApplySanitationPermitModal] Picker error:', err);
      Alert.alert('Error', 'Unable to pick file. Please try again.');
    }
  };

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [permitError, setPermitError] = useState("");
  const [dpaAccepted, setDpaAccepted] = useState(false);

  const handleSubmit = async () => {
    if (isSubmitting) return;
    if (!businessName.trim() || !businessCategory || !businessAddress.trim()) {
      setPermitError("Please enter your Business Name, Business Category, and Business Address.");
      return;
    }
    if (!dpaAccepted) {
      setPermitError("Please agree to the Data Privacy Act (RA 10173) Privacy Notice before submitting.");
      return;
    }
    setPermitError("");
    setIsSubmitting(true);
    try {
      const attachedNames = Object.entries(uploadedRequirements)
        .filter(([, file]) => Boolean(file))
        .map(([reqTitle, file]) => `${reqTitle}: ${file?.name}`)
        .join("; ");
      const created = await addHealthRecord({
        category: "SANITATION PERMIT",
        title: businessName.trim() || "Sanitation Permit Application",
        description:
          `${businessCategory || "Business"} sanitation permit application` +
          (attachedNames ? ` (Requirements: ${attachedNames})` : ""),
        address: businessAddress.trim() || "Caloocan City",
        dpaConsentAccepted: true,
        certificateSubject: businessName.trim() || "Sanitation Permit",
        certificateType: businessCategory || "Sanitation Establishment",
      });
      Alert.alert(
        "Permit Application Submitted",
        `Reference: ${created.id}\nThe Sanitation Office will review your application and issue your Order of Payment for City Treasury.`
      );
      onClose();
    } catch (err: any) {
      Alert.alert(
        "Submission Failed",
        err?.message || "Only verified citizens can submit sanitation permit applications."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <BlurView intensity={35} tint="dark" style={StyleSheet.absoluteFill} />
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />
        <KeyboardAvoidingView
          style={permitStyles.overlay}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          pointerEvents="box-none"
        >
          <View style={[permitStyles.container, isDarkMode && { backgroundColor: "#1C2541", borderColor: "#3A506B" }]}>
            <View style={[permitStyles.header, isDarkMode && { borderBottomColor: "#3A506B" }]}>
              <Text style={[permitStyles.title, isDarkMode && { color: "#F8FAFC" }]}>Apply Sanitation Permit</Text>
              <TouchableOpacity
                accessibilityLabel="Close sanitation permit form"
                onPress={onClose}
                style={permitStyles.closeButton}
              >
                <Ionicons name="close" size={24} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView
              contentContainerStyle={permitStyles.formContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <Text style={[permitStyles.label, isDarkMode && { color: "#CBD5E1" }]}>
                Business Name <Text style={permitStyles.required}>*</Text>
              </Text>
              <TextInput
                style={[permitStyles.input, isDarkMode && { backgroundColor: "#0F172A", borderColor: "#3A506B", color: "#F8FAFC" }]}
                placeholder="Enter registered business name"
                placeholderTextColor="#64748B"
                value={businessName}
                onChangeText={setBusinessName}
              />

              <Text style={[permitStyles.label, isDarkMode && { color: "#CBD5E1" }]}>
                Business Category <Text style={permitStyles.required}>*</Text>
              </Text>
              <View style={[permitStyles.pickerContainer, isDarkMode && { backgroundColor: "#0F172A", borderColor: "#3A506B" }]}>
                <ThemedPicker
                  value={businessCategory}
                  onChange={setBusinessCategory}
                  placeholder="Select Business Category"
                  options={BUSINESS_CATEGORIES}
                  isDarkMode={isDarkMode}
                />
              </View>

              <Text style={[permitStyles.label, isDarkMode && { color: "#CBD5E1" }]}>
                Business Address <Text style={permitStyles.required}>*</Text>
              </Text>
              <TextInput
                style={[permitStyles.input, isDarkMode && { backgroundColor: "#0F172A", borderColor: "#3A506B", color: "#F8FAFC" }]}
                placeholder="Building No, Street, Barangay"
                placeholderTextColor="#64748B"
                value={businessAddress}
                onChangeText={setBusinessAddress}
              />

              <Text style={[permitStyles.sectionHeader, isDarkMode && { color: "#F8FAFC" }]}>Upload Requirements</Text>
              {SANITATION_REQUIREMENTS.map((requirement) => {
                const pickedFile = uploadedRequirements[requirement.title];
                const isUploaded = Boolean(pickedFile);
                return (
                  <View key={requirement.title} style={permitStyles.requirementRow}>
                    <Ionicons name={isUploaded ? "document-attach-outline" : "document-text-outline"} size={24} color={isUploaded ? "#10B981" : "#0EA5E9"} />
                    <View style={permitStyles.requirementInfo}>
                      <Text style={[permitStyles.requirementTitle, isDarkMode && { color: "#F8FAFC" }]}>{requirement.title}</Text>
                      <Text style={[permitStyles.requirementSubtitle, isDarkMode && { color: isUploaded ? "#10B981" : "#94A3B8" }]} numberOfLines={1}>
                        {isUploaded ? `📄 ${pickedFile?.name}` : requirement.subtitle}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={[permitStyles.uploadButton, isUploaded && permitStyles.uploadedButton]}
                      onPress={() => handlePickRequirement(requirement.title)}
                      activeOpacity={0.8}
                    >
                      <Text style={permitStyles.uploadButtonText}>{isUploaded ? "Added" : "Upload"}</Text>
                      <Ionicons name={isUploaded ? "checkmark" : "chevron-forward"} size={14} color="#FFFFFF" />
                    </TouchableOpacity>
                  </View>
                );
              })}

              <Text style={[permitStyles.feeLabel, isDarkMode && { color: "#F8FAFC" }]}>
                Order of Payment (City Treasury)
              </Text>
              <Text style={[permitStyles.requirementSubtitle, { marginBottom: 12 }, isDarkMode && { color: "#94A3B8" }]}>
                Permit fees are assessed by the Sanitation Office after review. Once issued, settle your Order of Payment (PRM reference) at City Treasury (revenue.civentral.tech) or the City Hall Cashier — no payment is processed inside this app.
              </Text>

              <DpaConsentCheckbox
                checked={dpaAccepted}
                onToggle={setDpaAccepted}
                isDarkMode={isDarkMode}
              />

              {permitError ? (
                <Text style={appointmentStyles.errorText}>{permitError}</Text>
              ) : null}

              <TouchableOpacity
                style={permitStyles.submitButton}
                onPress={handleSubmit}
                activeOpacity={0.85}
              >
                <Text style={permitStyles.submitButtonText}>SUBMIT APPLICATION</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

function getDateTimeInputStyle(isDarkMode: boolean) {
  return {
    boxSizing: "border-box",
    width: "100%",
    height: 50,
    padding: "0 12px",
    color: isDarkMode ? "#F8FAFC" : "#0F172A",
    backgroundColor: isDarkMode ? "#0F172A" : "#FFFFFF",
    border: `1px solid ${isDarkMode ? "#3A506B" : "#CBD5E1"}`,
    borderRadius: 8,
    fontSize: 13,
    fontFamily: "inherit",
  } as React.CSSProperties;
}

const appointmentStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(15, 23, 42, 0.5)",
  },
  container: {
    maxHeight: "94%",
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  title: { color: "#0F172A", fontSize: 20, fontWeight: "800" },
  closeButton: { padding: 3 },
  formContent: { padding: 20, paddingBottom: 80 },
  label: { color: "#0F172A", fontSize: 13, fontWeight: "700", marginBottom: 7, marginTop: 13 },
  required: { color: "#F87171" },
  pickerContainer: {
    height: 50,
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    overflow: "hidden",
  },
  picker: { color: "#0F172A", height: 50 },
  dateTimeRow: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  dateTimeField: { flex: 1 },
  dateTimeButton: {
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
  },
  placeholder: { color: "#94A3B8", fontSize: 13 },
  value: { color: "#0F172A", fontSize: 13 },
  errorText: { color: "#DC2626", fontSize: 12, marginTop: 10 },
  reasonInput: {
    height: 100,
    padding: 12,
    color: "#0F172A",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    fontSize: 13,
  },
  submitButton: {
    width: "100%",
    alignItems: "center",
    backgroundColor: "#38BDF8",
    borderRadius: 8,
    paddingVertical: 14,
    marginTop: 24,
  },
  submitButtonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
});

const permitStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(15, 23, 42, 0.5)",
  },
  container: {
    maxHeight: "94%",
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  title: { color: "#1E293B", fontSize: 20, fontWeight: "800" },
  closeButton: { padding: 3 },
  formContent: { padding: 20, paddingBottom: 80 },
  label: { color: "#1E293B", fontSize: 13, fontWeight: "700", marginBottom: 7, marginTop: 13 },
  required: { color: "#DC2626" },
  input: {
    height: 48,
    paddingHorizontal: 12,
    color: "#1E293B",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    fontSize: 13,
  },
  pickerContainer: {
    height: 50,
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    overflow: "hidden",
  },
  picker: { color: "#1E293B", height: 50 },
  sectionHeader: { color: "#1E293B", fontSize: 16, fontWeight: "800", marginTop: 24, marginBottom: 10 },
  requirementRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    gap: 10,
  },
  requirementInfo: { flex: 1 },
  requirementTitle: { color: "#1E293B", fontSize: 13, fontWeight: "700" },
  requirementSubtitle: { color: "#64748B", fontSize: 11, marginTop: 3 },
  uploadButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingHorizontal: 9,
    paddingVertical: 7,
    backgroundColor: "#0EA5E9",
    borderRadius: 6,
  },
  uploadedButton: { backgroundColor: "#16A34A" },
  uploadButtonText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  feeLabel: { color: "#1E293B", fontSize: 14, fontWeight: "800", marginTop: 22 },
  feeValue: { color: "#0EA5E9", fontSize: 25, fontWeight: "900", marginTop: 4 },
  submitButton: {
    width: "100%",
    alignItems: "center",
    backgroundColor: "#0EA5E9",
    borderRadius: 8,
    paddingVertical: 14,
    marginTop: 20,
  },
  submitButtonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
});
