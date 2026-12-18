import { Ionicons } from '@expo/vector-icons';
import { Picker } from '@react-native-picker/picker';
import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

export interface ThemedPickerProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  options: string[];
  isDarkMode: boolean;
}

export function ThemedPicker({
  value,
  onChange,
  placeholder,
  options,
  isDarkMode,
}: ThemedPickerProps) {
  const [modalVisible, setModalVisible] = useState(false);
  const [query, setQuery] = useState('');

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => opt.toLowerCase().includes(q));
  }, [options, query]);

  if (options.length > 12) {
    return (
      <>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={placeholder}
          onPress={() => {
            setQuery('');
            setModalVisible(true);
          }}
          style={searchStyles.trigger}
          activeOpacity={0.8}
        >
          <Text
            style={[
              searchStyles.triggerText,
              {
                color: value
                  ? isDarkMode
                    ? '#F8FAFC'
                    : '#1E293B'
                  : isDarkMode
                    ? '#94A3B8'
                    : '#64748B',
              },
            ]}
            numberOfLines={1}
          >
            {value || placeholder}
          </Text>
          <Ionicons
            name="chevron-down"
            size={18}
            color={isDarkMode ? '#94A3B8' : '#64748B'}
          />
        </TouchableOpacity>

        <Modal
          visible={modalVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setModalVisible(false)}
        >
          <View style={searchStyles.backdrop}>
            <TouchableOpacity
              style={StyleSheet.absoluteFill}
              activeOpacity={1}
              onPress={() => setModalVisible(false)}
            />
            <View
              style={[
                searchStyles.sheet,
                isDarkMode && { backgroundColor: '#1C2541', borderColor: '#3A506B' },
              ]}
            >
              <View style={searchStyles.sheetHeader}>
                <Text
                  style={[
                    searchStyles.sheetTitle,
                    isDarkMode && { color: '#F8FAFC' },
                  ]}
                >
                  {placeholder}
                </Text>
                <TouchableOpacity
                  onPress={() => setModalVisible(false)}
                  accessibilityLabel="Close picker"
                >
                  <Ionicons name="close" size={22} color="#64748B" />
                </TouchableOpacity>
              </View>

              <View
                style={[
                  searchStyles.searchBox,
                  isDarkMode && { backgroundColor: '#0F172A', borderColor: '#3A506B' },
                ]}
              >
                <Ionicons name="search-outline" size={18} color="#64748B" />
                <TextInput
                  style={[
                    searchStyles.searchInput,
                    isDarkMode && { color: '#F8FAFC' },
                  ]}
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Type to search (e.g. 171)..."
                  placeholderTextColor="#94A3B8"
                  autoCorrect={false}
                  autoCapitalize="none"
                />
                {query ? (
                  <TouchableOpacity onPress={() => setQuery('')}>
                    <Ionicons name="close-circle" size={18} color="#94A3B8" />
                  </TouchableOpacity>
                ) : null}
              </View>

              <FlatList
                data={filteredOptions}
                keyExtractor={(item) => item}
                keyboardShouldPersistTaps="handled"
                style={searchStyles.list}
                renderItem={({ item }) => {
                  const selected = item === value;
                  return (
                    <TouchableOpacity
                      style={[
                        searchStyles.optionRow,
                        isDarkMode && { borderBottomColor: '#334155' },
                        selected && {
                          backgroundColor: isDarkMode ? '#0F2942' : '#EBF5FB',
                        },
                      ]}
                      onPress={() => {
                        onChange(item);
                        setModalVisible(false);
                      }}
                    >
                      <Text
                        style={[
                          searchStyles.optionText,
                          isDarkMode && { color: '#F8FAFC' },
                          selected && { color: '#176B87', fontWeight: '700' },
                        ]}
                      >
                        {item}
                      </Text>
                      {selected ? (
                        <Ionicons name="checkmark" size={18} color="#176B87" />
                      ) : null}
                    </TouchableOpacity>
                  );
                }}
                ListEmptyComponent={
                  <Text style={searchStyles.emptyText}>No matching options.</Text>
                }
              />
            </View>
          </View>
        </Modal>
      </>
    );
  }

  if (Platform.OS === 'web') {
    return React.createElement(
      'select',
      {
        value,
        onChange: (event: { target: { value: string } }) => onChange(event.target.value),
        style: {
          boxSizing: 'border-box',
          width: '100%',
          height: 50,
          padding: '0 10px',
          color: isDarkMode ? '#F8FAFC' : '#1E293B',
          backgroundColor: isDarkMode ? '#0F172A' : '#FFFFFF',
          border: `1px solid ${isDarkMode ? '#3A506B' : '#CBD5E1'}`,
          borderRadius: 8,
          fontSize: 13,
          fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          appearance: 'auto',
        },
      },
      React.createElement(
        'option',
        {
          value: '',
          style: {
            color: isDarkMode ? '#94A3B8' : '#64748B',
            backgroundColor: isDarkMode ? '#0F172A' : '#FFFFFF',
          },
        },
        placeholder,
      ),
      ...options.map((option) =>
        React.createElement(
          'option',
          {
            key: option,
            value: option,
            style: {
              color: isDarkMode ? '#F8FAFC' : '#1E293B',
              backgroundColor: isDarkMode ? '#0F172A' : '#FFFFFF',
            },
          },
          option,
        ),
      ),
    );
  }

  return (
    <Picker
      selectedValue={value}
      onValueChange={onChange}
      dropdownIconColor={isDarkMode ? '#CBD5E1' : '#64748B'}
      style={{ color: isDarkMode ? '#F8FAFC' : '#1E293B', height: 50 }}
    >
      <Picker.Item label={placeholder} value="" color={isDarkMode ? '#94A3B8' : '#64748B'} />
      {options.map((option) => (
        <Picker.Item
          key={option}
          label={option}
          value={option}
          color={isDarkMode ? '#F8FAFC' : '#1E293B'}
        />
      ))}
    </Picker>
  );
}

const searchStyles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 48,
    paddingHorizontal: 12,
  },
  triggerText: {
    fontSize: 13,
    flex: 1,
    marginRight: 8,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
  },
  sheet: {
    maxHeight: '72%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
  },
  list: {
    maxHeight: 360,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    borderRadius: 8,
  },
  optionText: {
    fontSize: 14,
    color: '#1E293B',
  },
  emptyText: {
    textAlign: 'center',
    color: '#94A3B8',
    fontSize: 13,
    paddingVertical: 24,
  },
});
