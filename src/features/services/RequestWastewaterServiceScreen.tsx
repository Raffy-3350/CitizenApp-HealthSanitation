import { DpaConsentCheckbox } from '@/src/components/common/DpaConsentCheckbox';
import { ThemedPicker } from '@/src/components/common/ThemedPicker';
import { addHealthRecord } from '@/src/services/health-records-store';
import { useTheme } from '@/src/context/ThemeContext';
import {
  calculateWastewaterFee,
  CITIZEN_WASTEWATER_SERVICES,
  formatPhpAmount,
} from '@/src/utils/wastewater-fees';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

export interface RequestWastewaterServiceScreenProps {
  visible?: boolean;
  onClose?: () => void;
}

type PickerMode = 'maintenanceDate' | 'scheduleDate' | 'scheduleTime';

const SERVICE_TYPES = CITIZEN_WASTEWATER_SERVICES.map((item) => item.category);
const BARANGAY_OPTIONS = Array.from({ length: 188 }, (_, i) => `Barangay ${i + 1}`);
const TANK_SIZES = ['1,000L', '2,000L', '3,000L+ (Commercial)'];

function formatDate(value: Date | null): string {
  return value ? value.toLocaleDateString() : '';
}

function formatTime(value: Date | null): string {
  return value
    ? value.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : '';
}

function formatDateInputValue(value: Date | null): string {
  if (!value) return '';
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${value.getFullYear()}-${month}-${day}`;
}

function formatTimeInputValue(value: Date | null): string {
  if (!value) return '';
  return `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`;
}

function parseDate(value: string): Date | null {
  if (!value) return null;
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function parseTime(value: string): Date | null {
  if (!value) return null;
  const [hours, minutes] = value.split(':').map(Number);
  const result = new Date();
  result.setHours(hours, minutes, 0, 0);
  return result;
}

function RequestWastewaterContent({ onClose }: { onClose?: () => void }) {
  const { isDarkMode } = useTheme();
  const [serviceType, setServiceType] = useState('');
  const [barangay, setBarangay] = useState('');
  const [locationAddress, setLocationAddress] = useState('');
  const [tankSize, setTankSize] = useState('');
  const [maintenanceDate, setMaintenanceDate] = useState<Date | null>(null);
  const [scheduleDate, setScheduleDate] = useState<Date | null>(null);
  const [scheduleTime, setScheduleTime] = useState<Date | null>(null);
  const [pickerMode, setPickerMode] = useState<PickerMode | null>(null);
  const [dpaAccepted, setDpaAccepted] = useState(false);
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const openPicker = (mode: PickerMode) => setPickerMode(mode);

  const handlePickerChange = (event: DateTimePickerEvent, value?: Date) => {
    if (Platform.OS !== 'ios' || event.type === 'dismissed') {
      setPickerMode(null);
    }
    if (event.type !== 'set' || !value || !pickerMode) return;

    if (pickerMode === 'maintenanceDate') setMaintenanceDate(value);
    if (pickerMode === 'scheduleDate') setScheduleDate(value);
    if (pickerMode === 'scheduleTime') setScheduleTime(value);
  };

  const feeBreakdown = calculateWastewaterFee(serviceType || 'Desludging (Residential)');

  const handleSubmit = async () => {
    if (isSubmitting) return;
    if (!serviceType || !locationAddress.trim() || !scheduleDate) {
      setFormError('Please select a Service Type, Service Location Address, and Preferred Date.');
      return;
    }
    if (!dpaAccepted) {
      setFormError('Please agree to the Data Privacy Act (RA 10173) Privacy Notice before submitting.');
      return;
    }
    setFormError('');
    const d = scheduleDate;
    const pad = (n: number) => String(n).padStart(2, '0');
    const localDate = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const localTime = scheduleTime
      ? `${pad(scheduleTime.getHours())}:${pad(scheduleTime.getMinutes())}:00`
      : undefined;
    const lastMaintText = maintenanceDate
      ? ` • Last maintenance: ${formatDateInputValue(maintenanceDate)}`
      : '';
    const chosenService = serviceType || feeBreakdown.category;

    setIsSubmitting(true);
    try {
      const created = await addHealthRecord({
        category: 'WASTEWATER SERVICE',
        title: chosenService,
        description: `Tank size: ${tankSize || 'Standard'}${lastMaintText} — Order of Payment generated (${formatPhpAmount(feeBreakdown.total)} incl. 6% tax). Pay at City Treasury.`,
        address: locationAddress.trim(),
        barangay: barangay || undefined,
        dpaConsentAccepted: true,
        fee: formatPhpAmount(feeBreakdown.total),
        certificateSubject: chosenService,
        certificateType: chosenService,
        certificateDate: localDate,
        appointmentTime: localTime,
      });
      Alert.alert(
        'Order of Payment Generated',
        `Reference: ${created.id}\nAmount: ${created.fee} (incl. 6% tax). Please settle at City Treasury (revenue.civentral.tech) or City Hall Cashier.`
      );
      onClose?.();
    } catch (err: any) {
      Alert.alert(
        'Request Failed',
        err?.message || 'Only verified citizens can submit wastewater service requests.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const pickerValue = pickerMode === 'maintenanceDate'
    ? maintenanceDate || new Date()
    : pickerMode === 'scheduleDate'
      ? scheduleDate || new Date()
      : scheduleTime || new Date();

  return (
    <SafeAreaView style={[styles.fullScreen, isDarkMode && { backgroundColor: '#0B132B' }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.container, isDarkMode && { backgroundColor: '#0B132B' }]}>
          <View style={[styles.header, isDarkMode && { backgroundColor: '#1C2541', borderBottomColor: '#3A506B' }]}>
            {onClose ? (
              <TouchableOpacity accessibilityLabel="Go back" onPress={onClose} style={styles.backButton}>
                <Ionicons name="arrow-back" size={22} color={isDarkMode ? '#F8FAFC' : '#0F172A'} />
              </TouchableOpacity>
            ) : null}
            <Text style={[styles.title, isDarkMode && { color: '#F8FAFC' }]}>Request Wastewater Service</Text>
          </View>

          <ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Text style={[styles.label, isDarkMode && { color: '#CBD5E1' }]}>Service Type <Text style={styles.required}>*</Text></Text>
            <View style={{ gap: 8 }}>
              {CITIZEN_WASTEWATER_SERVICES.map((item) => {
                const selected = serviceType === item.category;
                const itemFee = calculateWastewaterFee(item.category);
                return (
                  <TouchableOpacity
                    key={item.category}
                    activeOpacity={0.8}
                    onPress={() => {
                      setServiceType(item.category);
                      setFormError('');
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      minHeight: 50,
                      paddingHorizontal: 14,
                      paddingVertical: 11,
                      borderRadius: 10,
                      borderWidth: 1.5,
                      borderColor: selected
                        ? '#176B87'
                        : isDarkMode
                          ? '#3A506B'
                          : '#CBD5E1',
                      backgroundColor: selected
                        ? isDarkMode
                          ? '#0F2942'
                          : '#EBF5FB'
                        : isDarkMode
                          ? '#0F172A'
                          : '#FFFFFF',
                    }}
                  >
                    <Text
                      style={{
                        flex: 1,
                        fontSize: 13,
                        fontWeight: selected ? '700' : '600',
                        color: selected
                          ? isDarkMode
                            ? '#38BDF8'
                            : '#176B87'
                          : isDarkMode
                            ? '#F8FAFC'
                            : '#1E293B',
                        marginRight: 8,
                      }}
                    >
                      {item.category}
                    </Text>
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: '800',
                        color: selected
                          ? isDarkMode
                            ? '#38BDF8'
                            : '#176B87'
                          : isDarkMode
                            ? '#CBD5E1'
                            : '#475569',
                      }}
                    >
                      {formatPhpAmount(itemFee.total)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.label, isDarkMode && { color: '#CBD5E1' }]}>Barangay</Text>
            <View style={[styles.pickerContainer, isDarkMode && { backgroundColor: '#0F172A', borderColor: '#3A506B' }]}>
              <ThemedPicker value={barangay} onChange={setBarangay} placeholder="Select Caloocan Barangay" options={BARANGAY_OPTIONS} isDarkMode={isDarkMode} />
            </View>

            <Text style={[styles.label, isDarkMode && { color: '#CBD5E1' }]}>Service Location Address <Text style={styles.required}>*</Text></Text>
            <View style={[styles.inputContainer, isDarkMode && { backgroundColor: '#0F172A', borderColor: '#3A506B' }]}>
              <Ionicons name="location-outline" size={18} color="#94A3B8" />
              <TextInputLike value={locationAddress} onChangeText={setLocationAddress} isDarkMode={isDarkMode} />
            </View>

            <Text style={[styles.sectionHeader, isDarkMode && { color: '#F8FAFC' }]}>Septic Tank Specifications</Text>
            <Text style={[styles.label, isDarkMode && { color: '#CBD5E1' }]}>Tank Size / Capacity</Text>
            <View style={[styles.pickerContainer, isDarkMode && { backgroundColor: '#0F172A', borderColor: '#3A506B' }]}>
              <ThemedPicker value={tankSize} onChange={setTankSize} placeholder="Select Capacity" options={TANK_SIZES} isDarkMode={isDarkMode} />
            </View>

            <Text style={[styles.label, isDarkMode && { color: '#CBD5E1' }]}>Last Maintenance Date</Text>
            <DateField
              value={maintenanceDate}
              placeholder="Select Last Maintenance"
              icon="calendar-outline"
              onPress={() => openPicker('maintenanceDate')}
              webType="date"
              onWebChange={setMaintenanceDate}
              isDarkMode={isDarkMode}
            />

            <Text style={[styles.sectionHeader, isDarkMode && { color: '#F8FAFC' }]}>Preferred Schedule</Text>
            <View style={styles.dateTimeRow}>
              <View style={styles.dateTimeField}>
                <Text style={[styles.label, isDarkMode && { color: '#CBD5E1' }]}>Date <Text style={styles.required}>*</Text></Text>
                <DateField
                  value={scheduleDate}
                  placeholder="Select Date"
                  icon="calendar-outline"
                  onPress={() => openPicker('scheduleDate')}
                  webType="date"
                  onWebChange={setScheduleDate}
                  isDarkMode={isDarkMode}
                />
              </View>
              <View style={styles.dateTimeField}>
                <Text style={[styles.label, isDarkMode && { color: '#CBD5E1' }]}>Time Slot <Text style={styles.required}>*</Text></Text>
                <DateField
                  value={scheduleTime}
                  placeholder="Select Time"
                  icon="time-outline"
                  onPress={() => openPicker('scheduleTime')}
                  webType="time"
                  onWebChange={setScheduleTime}
                  isDarkMode={isDarkMode}
                />
              </View>
            </View>

            {Platform.OS !== 'web' && pickerMode ? (
              <DateTimePicker
                value={pickerValue}
                mode={pickerMode === 'scheduleTime' ? 'time' : 'date'}
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                onChange={handlePickerChange}
                maximumDate={pickerMode === 'maintenanceDate' ? new Date() : undefined}
              />
            ) : null}

            <View
              style={[
                {
                  backgroundColor: isDarkMode ? '#152238' : '#F8FAFC',
                  borderColor: isDarkMode ? '#3A506B' : '#CBD5E1',
                  borderWidth: 1,
                  borderRadius: 12,
                  padding: 14,
                  marginTop: 14,
                  marginBottom: 14,
                  gap: 4,
                },
              ]}
            >
              <Text style={[styles.costLabel, { marginTop: 0 }, isDarkMode && { color: '#F8FAFC' }]}>
                Municipal Fee Schedule &amp; Order of Payment
              </Text>
              {serviceType ? (
                <>
                  <Text style={{ fontSize: 12, color: isDarkMode ? '#CBD5E1' : '#475569' }}>
                    Base Fee ({feeBreakdown.category}): {formatPhpAmount(feeBreakdown.baseFee)}
                  </Text>
                  <Text style={{ fontSize: 12, color: isDarkMode ? '#CBD5E1' : '#475569' }}>
                    Municipal Tax (6%): {formatPhpAmount(feeBreakdown.tax)}
                  </Text>
                  <Text style={[styles.costValue, { marginTop: 4 }]}>
                    Total: {formatPhpAmount(feeBreakdown.total)}
                  </Text>
                </>
              ) : (
                <Text style={{ fontSize: 12, color: isDarkMode ? '#94A3B8' : '#475569', marginVertical: 4 }}>
                  Select a wastewater service above to preview the exact municipal fee &amp; 6% tax.
                </Text>
              )}
              <Text style={{ fontSize: 11, color: isDarkMode ? '#94A3B8' : '#64748B', lineHeight: 16, marginTop: 4 }}>
                Order of Payment only — we do not process payments in this app. After submitting, settle your WSR / INV reference via Caloocan City Treasury (revenue.civentral.tech) or City Hall Cashier.
              </Text>
            </View>

            <DpaConsentCheckbox
              checked={dpaAccepted}
              onToggle={setDpaAccepted}
              isDarkMode={isDarkMode}
            />

            {formError ? (
              <Text style={{ color: '#DC2626', fontSize: 12, fontWeight: '600', marginBottom: 10 }}>
                {formError}
              </Text>
            ) : null}

            <TouchableOpacity style={styles.submitButton} onPress={handleSubmit} activeOpacity={0.85}>
              <Text style={styles.submitButtonText}>GENERATE ORDER OF PAYMENT</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function TextInputLike({ value, onChangeText, isDarkMode }: { value: string; onChangeText: (value: string) => void; isDarkMode: boolean }) {
  return (
    <TextInput
      style={[styles.input, isDarkMode && { color: '#F8FAFC' }]}
      value={value}
      onChangeText={onChangeText}
      placeholder="123 Sampaguita St, Brgy. 7"
      placeholderTextColor="#94A3B8"
    />
  );
}

function DateField({
  value,
  placeholder,
  icon,
  onPress,
  webType,
  onWebChange,
  isDarkMode,
}: {
  value: Date | null;
  placeholder: string;
  icon: 'calendar-outline' | 'time-outline';
  onPress: () => void;
  webType: 'date' | 'time';
  onWebChange: (value: Date | null) => void;
  isDarkMode: boolean;
}) {
  if (Platform.OS === 'web') {
    return React.createElement('input', {
      type: webType,
      value: webType === 'date' ? formatDateInputValue(value) : formatTimeInputValue(value),
      onChange: (event: { target: { value: string } }) => onWebChange(webType === 'date' ? parseDate(event.target.value) : parseTime(event.target.value)),
      style: { ...webDateInputStyle, color: isDarkMode ? '#F8FAFC' : '#1E293B', backgroundColor: isDarkMode ? '#0F172A' : '#FFFFFF', border: `1px solid ${isDarkMode ? '#3A506B' : '#CBD5E1'}` },
      'aria-label': placeholder,
    });
  }

  return (
    <TouchableOpacity style={[styles.dateButton, isDarkMode && { backgroundColor: '#0F172A', borderColor: '#3A506B' }]} onPress={onPress} activeOpacity={0.8}>
      <Text style={[value ? styles.value : styles.placeholder, isDarkMode && { color: value ? '#F8FAFC' : '#94A3B8' }]}>{value ? (webType === 'date' ? formatDate(value) : formatTime(value)) : placeholder}</Text>
      <Ionicons name={icon} size={18} color="#38BDF8" />
    </TouchableOpacity>
  );
}

export function RequestWastewaterServiceScreen({ visible, onClose }: RequestWastewaterServiceScreenProps) {
  if (visible === undefined) return <RequestWastewaterContent onClose={onClose} />;

  return (
    <Modal visible={visible} transparent={false} animationType="slide" onRequestClose={onClose}>
      <RequestWastewaterContent onClose={onClose} />
    </Modal>
  );
}

const webDateInputStyle = {
  boxSizing: 'border-box',
  width: '100%',
  height: 50,
  padding: '0 12px',
  color: '#1E293B',
  backgroundColor: '#FFFFFF',
  border: '1px solid #CBD5E1',
  borderRadius: 8,
  fontSize: 13,
  fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
} as React.CSSProperties;

const styles = StyleSheet.create({
  fullScreen: { flex: 1, backgroundColor: '#F8FAFC' },
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  backButton: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, color: '#1E293B', fontSize: 19, fontWeight: '800' },
  formContent: { padding: 20, paddingBottom: 80 },
  label: { color: '#1E293B', fontSize: 13, fontWeight: '700', marginTop: 13, marginBottom: 7 },
  required: { color: '#DC2626' },
  inputContainer: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 50, paddingHorizontal: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8 },
  input: { flex: 1, height: 48, color: '#1E293B', fontSize: 13 },
  pickerContainer: { height: 50, justifyContent: 'center', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, overflow: 'hidden' },
  picker: { color: '#1E293B', height: 50 },
  sectionHeader: { color: '#1E293B', fontSize: 16, fontWeight: '800', marginTop: 24, marginBottom: 4 },
  dateTimeRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  dateTimeField: { flex: 1 },
  dateButton: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8 },
  placeholder: { color: '#64748B', fontSize: 13 },
  value: { color: '#1E293B', fontSize: 13 },
  costLabel: { color: '#1E293B', fontSize: 14, fontWeight: '800', marginTop: 24 },
  costValue: { color: '#0EA5E9', fontSize: 26, fontWeight: '900', marginTop: 4 },
  submitButton: { width: '100%', alignItems: 'center', backgroundColor: '#0EA5E9', borderRadius: 8, paddingVertical: 14, marginTop: 20 },
  submitButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
});
