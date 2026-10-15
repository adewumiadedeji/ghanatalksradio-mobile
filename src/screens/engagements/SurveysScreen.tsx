import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { COLORS, SPACING, RADIUS } from '../../theme/colors';
import { fetchSurveyPlatforms, SurveyPlatformSummaryDto } from '../../services/surveyApi';

/**
 * Lists every survey platform (live + "coming soon" placeholders) - the
 * mobile equivalent of the web's read-only SurveyHub.tsx, except here
 * tapping a live platform actually goes somewhere (SurveyList), since
 * this app already has real Sanctum-authenticated users and is where the
 * real take-survey/earn-reward flow lives (see surveyApi.ts's own
 * docblock for why the web client can't do this).
 */
export default function SurveysScreen({ navigation }: any) {
  const [platforms, setPlatforms] = useState<SurveyPlatformSummaryDto[] | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchSurveyPlatforms()
      .then(setPlatforms)
      .catch(() => setPlatforms([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <SafeAreaView style={styles.flex}>
      <FlatList
        data={platforms ?? []}
        keyExtractor={(item) => item.code}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View style={{ gap: 4, marginBottom: SPACING.md }}>
            <Pressable onPress={() => navigation.goBack()} style={styles.backRow}>
              <Ionicons name="chevron-back" size={18} color={COLORS.secondary} />
              <Text style={styles.backText}>Back</Text>
            </Pressable>
            <Text style={styles.screenTitle}>Surveys</Text>
            <Text style={styles.subtitle}>Complete a short survey and earn a reward.</Text>
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={COLORS.secondary} style={{ marginTop: SPACING.lg }} />
          ) : (
            <Text style={styles.emptyText}>No survey platforms available right now.</Text>
          )
        }
        renderItem={({ item }) => (
          <Pressable
            style={styles.card}
            disabled={!item.is_live}
            onPress={() =>
              item.code === 'cpx_research'
                ? navigation.navigate('CpxSurveyList')
                : navigation.navigate('SurveyList', { platformCode: item.code, label: item.label })
            }
          >
            <Text style={styles.title}>{item.label}</Text>
            {item.is_live ? (
              <Ionicons name="chevron-forward" size={18} color={COLORS.outline} />
            ) : (
              <View style={styles.comingSoonTag}>
                <Text style={styles.comingSoonText}>Coming soon</Text>
              </View>
            )}
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.surface },
  listContent: { padding: SPACING.md, gap: SPACING.xs },
  screenTitle: { fontSize: 28, fontWeight: '700', color: COLORS.onSurface },
  subtitle: { fontSize: 13, color: COLORS.onSurfaceVariant, marginTop: 4 },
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
  title: { fontSize: 16, fontWeight: '700', color: COLORS.onSurface },
  comingSoonTag: {
    backgroundColor: COLORS.secondaryContainer,
    borderRadius: RADIUS.md,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  comingSoonText: { fontSize: 11, fontWeight: '700', color: COLORS.onSecondaryContainer, textTransform: 'uppercase' },
  emptyText: { color: COLORS.onSurfaceVariant, textAlign: 'center', marginTop: SPACING.lg, fontSize: 14 },
});
