import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, FlatList, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { COLORS, SPACING, RADIUS } from '../../theme/colors';
import { useUserStore } from '../../store/userStore';
import { fetchCpxSurveys, refreshCpxSurveys, CpxSurveyDto } from '../../services/cpxSurveyApi';
import { SecondaryButton } from '../../components/UI';

function formatUsd(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

function Stars({ ratingAvg }: { ratingAvg: number | null }) {
  const rounded = ratingAvg != null ? Math.round(ratingAvg) : 0;
  return (
    <View style={styles.starsRow}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Ionicons key={i} name={i <= rounded ? 'star' : 'star-outline'} size={12} color={COLORS.secondary} />
      ))}
    </View>
  );
}

/**
 * CPX's own survey list - loaded on first paint (mirrors the web
 * SurveyHub's `wire:init` lazy-load intent, adapted to this screen's own
 * useEffect) so navigating here never blocks on the network. Tapping a
 * card opens CpxWebViewScreen - the real take-survey flow happens
 * server-side via CPX's own postback, this screen never submits
 * anything itself. Refresh is rate-limited server-side (6/min); a
 * failure there surfaces as a plain banner, not a crash.
 */
export default function CpxSurveyListScreen({ navigation }: any) {
  const user = useUserStore((s) => s.user);
  const [surveys, setSurveys] = useState<CpxSurveyDto[] | null>(null);
  const [isLive, setIsLive] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    if (!user?.token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    fetchCpxSurveys(user.token)
      .then((data) => {
        setIsLive(data.is_live);
        setSurveys(data.surveys);
        setMessage(data.message ?? null);
      })
      .catch((err) => {
        setSurveys([]);
        setMessage(err instanceof Error ? err.message : "Couldn't load surveys, try again.");
      })
      .finally(() => setLoading(false));
  }, [user?.token]);

  useEffect(load, [load]);
  useFocusEffect(load);

  const onRefresh = () => {
    if (!user?.token || refreshing) return;
    setRefreshing(true);
    refreshCpxSurveys(user.token)
      .then((data) => {
        setIsLive(data.is_live);
        setSurveys(data.surveys);
        setMessage(data.message ?? null);
      })
      .catch((err) => setMessage(err instanceof Error ? err.message : "Couldn't refresh, try again."))
      .finally(() => setRefreshing(false));
  };

  const openSurvey = (survey: CpxSurveyDto) => {
    navigation.navigate('CpxSurveyWebView', { url: survey.link, youEarn: survey.you_earn });
  };

  const handleLogin = () => {
    navigation.navigate('AuthModal', { screen: 'Login', source: 'profile_tab' })
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.flex}>
        <View style={[styles.flex, styles.centered]}>
          <SecondaryButton
              title="Sign in to see available CPX surveys"
              onPress={handleLogin}
              style={{ marginTop: SPACING.sm }}
            />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.flex}>
      <FlatList
        data={surveys ?? []}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View style={{ gap: 4, marginBottom: SPACING.md }}>
            <Pressable onPress={() => navigation.goBack()} style={styles.backRow}>
              <Ionicons name="chevron-back" size={18} color={COLORS.secondary} />
              <Text style={styles.backText}>Surveys</Text>
            </Pressable>
            <View style={styles.titleRow}>
              <Text style={styles.screenTitle}>CPX Research</Text>
              <Pressable onPress={onRefresh} disabled={refreshing} hitSlop={10}>
                {refreshing ? (
                  <ActivityIndicator size="small" color={COLORS.secondary} />
                ) : (
                  <Ionicons name="refresh" size={20} color={COLORS.secondary} />
                )}
              </Pressable>
            </View>
            {message && <Text style={styles.subtitle}>{message}</Text>}
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={COLORS.secondary} style={{ marginTop: SPACING.lg }} />
          ) : !isLive ? (
            <Text style={styles.emptyText}>{message ?? 'Surveys are being set up.'}</Text>
          ) : (
            <Text style={styles.emptyText}>No surveys available right now - pull to refresh.</Text>
          )
        }
        renderItem={({ item }) => (
          <Pressable style={styles.card} onPress={() => openSurvey(item)} accessibilityLabel={`Take survey, earn ${formatUsd(item.you_earn)}`}>
            <View style={styles.cardTopRow}>
              <View>
                <Text style={styles.earnLabel}>You earn</Text>
                <Text style={styles.earnAmount}>{formatUsd(item.you_earn)}</Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 2 }}>
                <Stars ratingAvg={item.rating_avg} />
                {item.rating_count != null && (
                  <Text style={styles.ratingCount}>{item.rating_count} Rating{item.rating_count === 1 ? '' : 's'}</Text>
                )}
              </View>
            </View>

            {(item.is_top || item.needs_webcam) && (
              <View style={styles.badgeRow}>
                {item.is_top && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>Top survey</Text>
                  </View>
                )}
                {item.needs_webcam && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>Webcam needed</Text>
                  </View>
                )}
              </View>
            )}

            <View style={styles.cardBottomRow}>
              <View style={styles.loiRow}>
                <Ionicons name="time-outline" size={14} color={COLORS.onSurfaceVariant} />
                <Text style={styles.loiText}>
                  ~ {item.loi_minutes} Minute{item.loi_minutes === 1 ? '' : 's'}
                </Text>
              </View>
              <Ionicons name="arrow-forward" size={18} color={COLORS.outline} />
            </View>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.surface },
  centered: { alignItems: 'center', justifyContent: 'center', padding: SPACING.lg },
  listContent: { padding: SPACING.md, gap: SPACING.xs },
  screenTitle: { fontSize: 28, fontWeight: '700', color: COLORS.onSurface },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  subtitle: { fontSize: 13, color: COLORS.onSurfaceVariant, marginTop: 4 },
  backRow: { flexDirection: 'row', alignItems: 'center', marginBottom: SPACING.sm },
  backText: { color: COLORS.secondary, fontWeight: '600', fontSize: 14 },
  card: {
    backgroundColor: COLORS.surfaceContainerLowest,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    gap: SPACING.sm,
  },
  cardTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  earnLabel: { fontSize: 12, color: COLORS.onSurfaceVariant },
  earnAmount: { fontSize: 22, fontWeight: '800', color: COLORS.onSurface },
  starsRow: { flexDirection: 'row', gap: 1 },
  ratingCount: { fontSize: 11, color: COLORS.onSurfaceVariant },
  badgeRow: { flexDirection: 'row', gap: SPACING.xs },
  badge: { backgroundColor: COLORS.secondaryContainer, borderRadius: RADIUS.md, paddingVertical: 3, paddingHorizontal: 8 },
  badgeText: { fontSize: 10, fontWeight: '700', color: COLORS.onSecondaryContainer, textTransform: 'uppercase' },
  cardBottomRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  loiRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  loiText: { fontSize: 13, color: COLORS.onSurfaceVariant },
  emptyText: { color: COLORS.onSurfaceVariant, textAlign: 'center', marginTop: SPACING.lg, fontSize: 14 },
});
