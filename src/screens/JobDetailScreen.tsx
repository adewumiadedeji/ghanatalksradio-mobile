import React from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet, ActivityIndicator, Linking, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { COLORS, SPACING, RADIUS } from '../theme/colors';
import { useJobDetail } from '../services/jobsQueries';
import { JobDto } from '../services/jobsApi';

/**
 * Jooble/Adzuna/Himalayas have no real single-job-by-id endpoint (see
 * each adapter's own docblock on the backend) - `useJobDetail` falls back
 * to whatever was already on hand from the search result
 * (`route.params.fallbackJob`) if the detail fetch comes back empty,
 * rather than showing a blank screen for those providers.
 */
export default function JobDetailScreen({ route, navigation }: any) {
  const { provider, reference, fallbackJob } = route.params as {
    provider: string;
    reference: string | null;
    fallbackJob: JobDto;
  };

  const { data, isLoading } = useJobDetail(provider, reference ?? '');
  const job = data ?? fallbackJob;

  const handleApply = () => {
    Linking.openURL(job.apply_url).catch(() =>
      Alert.alert('Could not open link', 'Please check your internet connection and try again.')
    );
  };

  return (
    <SafeAreaView style={styles.flex}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={10}>
          <Ionicons name="close" size={24} color={COLORS.onSurface} />
        </Pressable>
        <Text style={styles.headerTitle}>Job Details</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{job.title}</Text>
        {job.company && <Text style={styles.company}>{job.company}</Text>}

        <View style={styles.metaRow}>
          {job.location && (
            <View style={styles.metaChip}>
              <Ionicons name="location-outline" size={13} color={COLORS.onSurfaceVariant} />
              <Text style={styles.metaText}>{job.location}</Text>
            </View>
          )}
          {job.employment_type && (
            <View style={styles.metaChip}>
              <Ionicons name="briefcase-outline" size={13} color={COLORS.onSurfaceVariant} />
              <Text style={styles.metaText}>{job.employment_type}</Text>
            </View>
          )}
          {job.workplace_type && (
            <View style={styles.metaChip}>
              <Ionicons name="globe-outline" size={13} color={COLORS.onSurfaceVariant} />
              <Text style={styles.metaText}>{job.workplace_type}</Text>
            </View>
          )}
        </View>

        {job.salary && (job.salary.min || job.salary.max) && (
          <Text style={styles.salary}>
            {job.salary.currency} {job.salary.min?.toLocaleString()}
            {job.salary.max ? ` - ${job.salary.max.toLocaleString()}` : ''}
          </Text>
        )}

        {isLoading && !fallbackJob.description && <ActivityIndicator color={COLORS.secondary} style={{ marginTop: SPACING.lg }} />}

        {job.description && <Text style={styles.description}>{job.description}</Text>}

        <Text style={styles.sourceNote}>Source: {job.source}</Text>
      </ScrollView>

      <View style={styles.footer}>
        <Pressable style={styles.applyButton} onPress={handleApply}>
          <Text style={styles.applyButtonText}>Apply Now</Text>
          <Ionicons name="open-outline" size={18} color={COLORS.onSecondary} />
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.md,
  },
  headerTitle: { fontSize: 16, fontWeight: '700', color: COLORS.onSurface },
  content: { padding: SPACING.md, paddingBottom: SPACING.xl, gap: SPACING.sm },
  title: { fontSize: 22, fontWeight: '700', color: COLORS.onSurface },
  company: { fontSize: 15, color: COLORS.onSurfaceVariant },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  metaText: { fontSize: 12, color: COLORS.onSurfaceVariant },
  salary: { fontSize: 16, fontWeight: '700', color: COLORS.secondary, marginTop: SPACING.xs },
  description: { fontSize: 14, lineHeight: 21, color: COLORS.onSurface, marginTop: SPACING.md },
  sourceNote: { fontSize: 11, color: COLORS.outline, marginTop: SPACING.lg },
  footer: {
    padding: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.outlineVariant,
  },
  applyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.secondary,
    borderRadius: RADIUS.pill,
    paddingVertical: 14,
  },
  applyButtonText: { color: COLORS.onSecondary, fontWeight: '700', fontSize: 15 },
});
