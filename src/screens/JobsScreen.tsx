import React, { useCallback, useState } from 'react';
import {  View,
  Text,
  TextInput,
  FlatList,
  Pressable,
  StyleSheet,
  ActivityIndicator,} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { COLORS, SPACING, RADIUS } from '../theme/colors';
import { useJobs } from '../services/jobsQueries';
import { JobDto, JobSalary } from '../services/jobsApi';

function formatSalary(salary: JobSalary | null): string | null {
  if (!salary || (!salary.min && !salary.max)) return null;
  const currency = salary.currency ?? '';
  if (salary.min && salary.max) return `${currency} ${salary.min.toLocaleString()} - ${salary.max.toLocaleString()}`;
  const only = salary.min ?? salary.max;
  return `${currency} ${only!.toLocaleString()}`;
}

function timeAgo(dateString: string | null): string | null {
  if (!dateString) return null;
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return null;
  const days = Math.floor((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24));
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days}d ago`;
  return date.toLocaleDateString();
}

/**
 * GTR's own Ghana-biased job feed (Modules\Careers on the portal backend) -
 * the mobile counterpart to ghanatalksradio-laravel-web's /jobs search
 * page, reached from the Arena tab rather than its own bottom tab (Jobs
 * isn't a "play/win" engagement feature like the rest of Arena, but there
 * was no other obvious home for it in this app's current navigation, and
 * Arena is already the catch-all for "things beyond News/Discover/Podcast").
 */
export default function JobsScreen({ navigation }: any) {
  const [query, setQuery] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  const {
    data,
    isLoading,
    isError,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch,
    isRefetching,
  } = useJobs({ q: searchTerm || undefined });

  const jobs = data?.pages.flatMap((p) => p.jobs) ?? [];

  const submitSearch = useCallback(() => setSearchTerm(query.trim()), [query]);

  const openJob = (job: JobDto) => {
    navigation.navigate('JobDetail', { provider: job.source, reference: job.source_job_id, fallbackJob: job });
  };

  return (
    <SafeAreaView style={styles.flex}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={10}>
          <Ionicons name="chevron-back" size={24} color={COLORS.onSurface} />
        </Pressable>
        <Text style={styles.screenTitle}>Jobs</Text>
        <View style={{ width: 24 }} />
      </View>

      <View style={styles.searchBar}>
        <Ionicons name="search" size={18} color={COLORS.outline} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search job title, company..."
          placeholderTextColor={COLORS.outline}
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={submitSearch}
          returnKeyType="search"
        />
      </View>

      <FlatList
        data={jobs}
        keyExtractor={(item, index) => `${item.source}-${item.source_job_id ?? index}`}
        contentContainerStyle={styles.listContent}
        refreshing={isRefetching}
        onRefresh={refetch}
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage) fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        ListFooterComponent={
          isFetchingNextPage ? <ActivityIndicator color={COLORS.secondary} style={{ marginVertical: SPACING.md }} /> : null
        }
        ListEmptyComponent={
          isLoading ? (
            <ActivityIndicator color={COLORS.secondary} style={{ marginTop: SPACING.xl }} />
          ) : isError ? (
            <Text style={styles.emptyText}>Couldn't load jobs right now. Pull down to try again.</Text>
          ) : (
            <Text style={styles.emptyText}>No jobs found{searchTerm ? ` for "${searchTerm}"` : ''}.</Text>
          )
        }
        renderItem={({ item }) => {
          const salary = formatSalary(item.salary);
          const posted = timeAgo(item.posted_at);
          return (
            <Pressable style={styles.card} onPress={() => openJob(item)}>
              <Text style={styles.cardTitle} numberOfLines={2}>
                {item.title}
              </Text>
              {item.company && <Text style={styles.cardCompany}>{item.company}</Text>}
              <View style={styles.metaRow}>
                {item.location && (
                  <View style={styles.metaChip}>
                    <Ionicons name="location-outline" size={12} color={COLORS.onSurfaceVariant} />
                    <Text style={styles.metaText}>{item.location}</Text>
                  </View>
                )}
                {item.employment_type && (
                  <View style={styles.metaChip}>
                    <Text style={styles.metaText}>{item.employment_type}</Text>
                  </View>
                )}
              </View>
              <View style={styles.footerRow}>
                {salary ? <Text style={styles.salaryText}>{salary}</Text> : <View />}
                {posted && <Text style={styles.postedText}>{posted}</Text>}
              </View>
            </Pressable>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
  },
  screenTitle: { fontSize: 20, fontWeight: '700', color: COLORS.onSurface },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    marginHorizontal: SPACING.md,
    marginVertical: SPACING.sm,
  },
  searchInput: { flex: 1, fontSize: 15, color: COLORS.onSurface },
  listContent: { padding: SPACING.md, gap: SPACING.sm },
  emptyText: { textAlign: 'center', color: COLORS.onSurfaceVariant, marginTop: SPACING.xl },
  card: {
    backgroundColor: COLORS.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
    gap: 6,
  },
  cardTitle: { fontSize: 16, fontWeight: '700', color: COLORS.onSurface },
  cardCompany: { fontSize: 13, color: COLORS.onSurfaceVariant },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surfaceContainer,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  metaText: { fontSize: 11, color: COLORS.onSurfaceVariant },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  salaryText: { fontSize: 13, fontWeight: '700', color: COLORS.secondary },
  postedText: { fontSize: 11, color: COLORS.outline },
});
