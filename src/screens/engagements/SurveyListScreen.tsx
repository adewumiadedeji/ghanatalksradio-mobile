import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, FlatList, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { COLORS, SPACING, RADIUS } from '../../theme/colors';
import { useUserStore } from '../../store/userStore';
import { fetchSurveyPlatform, SurveyPlatformDetailDto } from '../../services/surveyApi';

function formatReward(minor: number): string {
  return (minor / 100).toFixed(2);
}

/**
 * "Available to you" + "Your responses" for one live platform (only
 * `native` is ever live today). `your_responses` and the already-
 * responded exclusion in `available` both need a real signed-in user -
 * an anonymous visitor still sees the full unpersonalized available list
 * (same as the web preview), just with no "your responses" section and
 * no exclusion of surveys already taken on another device.
 */
export default function SurveyListScreen({ navigation, route }: any) {
  const { platformCode, label } = route.params;
  const user = useUserStore((s) => s.user);
  const [detail, setDetail] = useState<SurveyPlatformDetailDto | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    fetchSurveyPlatform(platformCode, user?.token)
      .then(setDetail)
      .catch(() => setDetail(null))
      .finally(() => setLoading(false));
  }, [platformCode, user?.token]);

  useEffect(load, [load]);

  // Refetch on refocus - returning from SurveyTake after a submission
  // should show it in "Your responses" and drop it from "Available"
  // without needing to back all the way out and back in.
  useFocusEffect(load);

  const openSurvey = (surveyId: number) => {
    if (!user) {
      navigation.navigate('AuthModal', { screen: 'Login', source: 'survey' });
      return;
    }
    navigation.navigate('SurveyTake', { surveyId });
  };

  return (
    <SafeAreaView style={styles.flex}>
      <FlatList
        data={detail?.available ?? []}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View style={{ gap: 4, marginBottom: SPACING.md }}>
            <Pressable onPress={() => navigation.goBack()} style={styles.backRow}>
              <Ionicons name="chevron-back" size={18} color={COLORS.secondary} />
              <Text style={styles.backText}>Surveys</Text>
            </Pressable>
            <Text style={styles.screenTitle}>{label}</Text>
            {!user && <Text style={styles.subtitle}>Sign in to take a survey and track your responses.</Text>}

            <Text style={styles.sectionTitle}>Available to you</Text>
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={COLORS.secondary} style={{ marginTop: SPACING.lg }} />
          ) : (
            <Text style={styles.emptyText}>No surveys available right now - check back soon.</Text>
          )
        }
        renderItem={({ item }) => (
          <Pressable style={styles.card} onPress={() => openSurvey(item.id)}>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.reward}>Earn {formatReward(item.reward_amount_minor)}</Text>
          </Pressable>
        )}
        ListFooterComponent={
          user && detail && detail.your_responses.length > 0 ? (
            <View style={{ marginTop: SPACING.lg }}>
              <Text style={styles.sectionTitle}>Your responses</Text>
              {detail.your_responses.map((r, i) => (
                <View key={i} style={styles.responseRow}>
                  <Text style={styles.responseTitle}>{r.survey_title ?? 'Survey'}</Text>
                  <Text style={[styles.responseStatus, r.status === 'REJECTED' && styles.responseStatusRejected]}>
                    {r.status === 'APPROVED' ? `+${formatReward(r.reward_amount_minor ?? 0)}` : '—'}
                  </Text>
                </View>
              ))}
            </View>
          ) : null
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.surface },
  listContent: { padding: SPACING.md, gap: SPACING.xs },
  screenTitle: { fontSize: 28, fontWeight: '700', color: COLORS.onSurface },
  subtitle: { fontSize: 13, color: COLORS.onSurfaceVariant, marginTop: 4 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: COLORS.onSurface, marginTop: SPACING.sm },
  backRow: { flexDirection: 'row', alignItems: 'center', marginBottom: SPACING.sm },
  backText: { color: COLORS.secondary, fontWeight: '600', fontSize: 14 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceContainerLowest,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  title: { fontSize: 16, fontWeight: '700', color: COLORS.onSurface, flex: 1, marginRight: SPACING.sm },
  reward: { fontSize: 13, fontWeight: '700', color: COLORS.secondary },
  responseRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.outlineVariant,
  },
  responseTitle: { fontSize: 14, color: COLORS.onSurface, flex: 1, marginRight: SPACING.sm },
  responseStatus: { fontSize: 14, fontWeight: '700', color: COLORS.secondary },
  responseStatusRejected: { color: COLORS.outline },
  emptyText: { color: COLORS.onSurfaceVariant, textAlign: 'center', marginTop: SPACING.lg, fontSize: 14 },
});
