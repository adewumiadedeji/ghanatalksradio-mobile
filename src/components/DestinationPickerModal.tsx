import React, { useEffect, useMemo, useState } from 'react';
import { Modal, View, Text, TextInput, FlatList, Pressable, StyleSheet, Keyboard } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { COLORS, SPACING, RADIUS } from '../theme/colors';
import { filterDestinations, sortAlphabetically } from '../utils/destinationPicker';

interface Destination {
  code: string;
  name: string;
  type?: string;
}

interface Props {
  visible: boolean;
  destinations: Destination[];
  selectedCode: string;
  onSelect: (code: string) => void;
  onClose: () => void;
}

/**
 * Every bank / mobile-money provider for the chosen country, with a search box -
 * opened from the "Others" badge on the cash-out screen when there are more than
 * fit as quick-pick badges. The cash-out screen is a real screen (not itself a
 * modal), so this can be a modal without stacking one modal on another.
 */
export default function DestinationPickerModal({ visible, destinations, selectedCode, onSelect, onClose }: Props) {
  const [query, setQuery] = useState('');

  // Start every opening with a clean search.
  useEffect(() => {
    if (visible) {
      setQuery('');
    }
  }, [visible]);

  // The full list is always A to Z (mobile money first), whatever order it arrived in.
  const sorted = useMemo(() => sortAlphabetically(destinations), [destinations]);
  const results = useMemo(() => filterDestinations(sorted, query), [sorted, query]);

  const choose = (code: string) => {
    Keyboard.dismiss();
    onSelect(code);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Text style={styles.title}>Choose where to send the money</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
            <Ionicons name="close" size={24} color={COLORS.onSurfaceVariant} />
          </Pressable>
        </View>

        <View style={styles.searchRow}>
          <Ionicons name="search" size={18} color={COLORS.outline} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Search banks and mobile money"
            placeholderTextColor={COLORS.outline}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={18} color={COLORS.outline} />
            </Pressable>
          )}
        </View>

        <Text style={styles.count}>
          {query.trim() ? `${results.length} of ${destinations.length}` : `${destinations.length} available`}
        </Text>

        <FlatList
          data={results}
          keyExtractor={(item) => item.code}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={<Text style={styles.empty}>{`No match for "${query.trim()}". Check the spelling or try a shorter name.`}</Text>}
          renderItem={({ item }) => {
            const selected = item.code === selectedCode;

            return (
              <Pressable
                onPress={() => choose(item.code)}
                style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <View style={styles.flex}>
                  <Text style={[styles.rowName, selected && styles.rowNameSelected]}>{item.name}</Text>
                  {item.type === 'mobile-money' && <Text style={styles.rowType}>Mobile money</Text>}
                </View>
                {selected && <Ionicons name="checkmark-circle" size={20} color={COLORS.secondary} />}
              </Pressable>
            );
          }}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.md,
    paddingTop: 20,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.outlineVariant,
  },
  title: { flex: 1, fontSize: 16, fontWeight: '700', color: COLORS.onSurface, marginRight: SPACING.md },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    margin: SPACING.md,
    marginBottom: SPACING.xs,
    paddingHorizontal: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.surfaceContainerLowest,
  },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 15, color: COLORS.onSurface },
  count: { fontSize: 12, color: COLORS.onSurfaceVariant, marginHorizontal: SPACING.md, marginBottom: SPACING.xs },
  listContent: { paddingBottom: SPACING.xl },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: SPACING.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.outlineVariant,
  },
  rowPressed: { backgroundColor: COLORS.surfaceContainerLowest },
  rowName: { fontSize: 15, color: COLORS.onSurface },
  rowNameSelected: { fontWeight: '700', color: COLORS.secondary },
  rowType: { fontSize: 12, color: COLORS.onSurfaceVariant, marginTop: 2 },
  empty: { textAlign: 'center', color: COLORS.onSurfaceVariant, margin: SPACING.lg, lineHeight: 20 },
});
