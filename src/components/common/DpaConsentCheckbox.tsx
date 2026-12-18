import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

export interface DpaConsentCheckboxProps {
  checked: boolean;
  onToggle: (next: boolean) => void;
  isDarkMode?: boolean;
}

export function DpaConsentCheckbox({
  checked,
  onToggle,
  isDarkMode = false,
}: DpaConsentCheckboxProps) {
  const [noticeVisible, setNoticeVisible] = useState(false);

  return (
    <View
      style={[
        styles.wrapper,
        isDarkMode && { backgroundColor: '#152238', borderColor: '#3A506B' },
      ]}
    >
      <TouchableOpacity
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel="Agree to Data Privacy Act RA 10173 Privacy Notice"
        onPress={() => onToggle(!checked)}
        style={styles.row}
        activeOpacity={0.8}
      >
        <View
          style={[
            styles.box,
            isDarkMode && { borderColor: '#64748B', backgroundColor: '#0F172A' },
            checked && styles.boxChecked,
          ]}
        >
          {checked ? <Ionicons name="checkmark" size={14} color="#FFFFFF" /> : null}
        </View>
        <Text style={[styles.text, isDarkMode && { color: '#CBD5E1' }]}>
          I agree to the{' '}
          <Text
            style={styles.link}
            onPress={() => setNoticeVisible(true)}
          >
            Caloocan City Health &amp; Sanitation Privacy Notice
          </Text>{' '}
          under Republic Act No. 10173 (Data Privacy Act of 2012).
        </Text>
      </TouchableOpacity>

      <Modal
        visible={noticeVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setNoticeVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              isDarkMode && { backgroundColor: '#1C2541', borderColor: '#3A506B' },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, isDarkMode && { color: '#F8FAFC' }]}>
                Data Privacy Notice (RA 10173)
              </Text>
              <TouchableOpacity
                onPress={() => setNoticeVisible(false)}
                accessibilityLabel="Close privacy notice"
              >
                <Ionicons name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              <Text style={[styles.modalBody, isDarkMode && { color: '#CBD5E1' }]}>
                Pursuant to Republic Act No. 10173 (Data Privacy Act of 2012), the Caloocan City Health &amp; Sanitation Office collects and processes your submitted details solely for municipal health triage, sanitary permit evaluation, wastewater service dispatch, and public health surveillance.
              </Text>
              <Text style={[styles.modalBody, isDarkMode && { color: '#CBD5E1' }]}>
                Sensitive contact and identity fields are encrypted in transit and at rest, and access is restricted to authorized Caloocan City Health &amp; Sanitation personnel. You retain the right to access, rectify, or request withdrawal of your data through the City Health Data Protection Officer (DPO).
              </Text>
            </ScrollView>
            <TouchableOpacity
              style={styles.modalCloseBtn}
              onPress={() => setNoticeVisible(false)}
              activeOpacity={0.85}
            >
              <Text style={styles.modalCloseBtnText}>I Understand</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginTop: 14,
    marginBottom: 8,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  box: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  boxChecked: {
    backgroundColor: '#0EA5E9',
    borderColor: '#0EA5E9',
  },
  text: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: '#334155',
  },
  link: {
    color: '#0EA5E9',
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 18,
    maxHeight: '75%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    flex: 1,
    paddingRight: 8,
  },
  modalScroll: {
    marginBottom: 14,
  },
  modalBody: {
    fontSize: 13,
    lineHeight: 20,
    color: '#334155',
    marginBottom: 10,
  },
  modalCloseBtn: {
    backgroundColor: '#0EA5E9',
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: 'center',
  },
  modalCloseBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
