import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, Pressable, TextInput, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { COLORS, SPACING, RADIUS } from '../../theme/colors';
import { PrimaryButton } from '../../components/UI';
import { useUserStore } from '../../store/userStore';
import { fetchSurveyDetail, submitSurvey, SurveyDetailDto, SurveySubmitResultDto } from '../../services/surveyApi';

/**
 * Renders each question: TEXT -> multiline input, SINGLE_CHOICE/
 * ATTENTION_CHECK -> identical-looking selectable rows (the server never
 * tells this client which one is the attention check - see
 * PublicSurveyController::showSurvey(), which strips expected_answer
 * before serializing). On a rejected result, no reason is ever shown -
 * just a plain thank-you, same as the server never reveals which check
 * was failed.
 */
export default function SurveyTakeScreen({ navigation, route }: any) {
  // Number(...) guards against a deep link's path param arriving as a
  // string (React Navigation's `linking` config passes raw URL segments)
  // - an internal navigation.navigate() call already passes a real number.
  const surveyId = Number(route.params.surveyId);
  const user = useUserStore((s) => s.user);
  const [survey, setSurvey] = useState<SurveyDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<SurveySubmitResultDto | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchSurveyDetail(surveyId)
      .then(setSurvey)
      .catch((e) => Alert.alert("Couldn't open survey", e instanceof Error ? e.message : 'Please try again.'))
      .finally(() => setLoading(false));
  }, [surveyId]);

  const handleSubmit = async () => {
    if (!survey) return;
    if (!user) {
      navigation.navigate('AuthModal', { screen: 'Login', source: 'survey' });
      return;
    }

    const missingRequired = survey.questions.some((q) => q.required && !answers[q.id]?.trim());
    if (missingRequired) {
      Alert.alert('Answer every question', 'Please answer every required question before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const submitResult = await submitSurvey(survey.id, answers, user.token);
      setResult(submitResult);
    } catch (e) {
      Alert.alert("Couldn't submit survey", e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.flex}>
        <ActivityIndicator color={COLORS.secondary} style={{ marginTop: SPACING.lg }} />
      </SafeAreaView>
    );
  }

  if (!survey) {
    return (
      <SafeAreaView style={styles.flex}>
        <Text style={styles.emptyText}>This survey is no longer available.</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.flex}>
      <FlatList
        contentContainerStyle={styles.listContent}
        data={result ? [] : survey.questions}
        keyExtractor={(q) => q.id}
        ListHeaderComponent={
          <View style={{ gap: 4, marginBottom: SPACING.md, paddingTop: 10 }}>
            <Pressable onPress={() => navigation.goBack()} style={styles.backRow}>
              <Ionicons name="chevron-back" size={18} color={COLORS.secondary} />
              <Text style={styles.backText}>Back</Text>
            </Pressable>
            <Text style={styles.screenTitle}>{survey.title}</Text>
            {!!survey.description && <Text style={styles.subtitle}>{survey.description}</Text>}

            {result && (
              <View style={styles.resultBanner}>
                <Text style={styles.resultText}>
                  {result.status === 'APPROVED'
                    ? 'Thanks! Your reward has been added to your balance.'
                    : 'Thanks for taking the time to respond.'}
                </Text>
              </View>
            )}
          </View>
        }
        renderItem={({ item: question }) => (
          <View style={styles.card}>
            <Text style={styles.questionText}>
              {question.prompt}
              {question.required ? ' *' : ''}
            </Text>

            {question.type === 'TEXT' ? (
              <TextInput
                style={styles.textInput}
                multiline
                placeholder="Your answer"
                placeholderTextColor={COLORS.outline}
                value={answers[question.id] ?? ''}
                onChangeText={(text) => setAnswers((prev) => ({ ...prev, [question.id]: text }))}
              />
            ) : (
              (question.options ?? []).map((option) => {
                const selected = answers[question.id] === option;
                return (
                  <Pressable
                    key={option}
                    style={[styles.choiceRow, selected && styles.choiceRowSelected]}
                    onPress={() => setAnswers((prev) => ({ ...prev, [question.id]: option }))}
                  >
                    <Ionicons
                      name={selected ? 'radio-button-on' : 'radio-button-off'}
                      size={18}
                      color={selected ? COLORS.secondary : COLORS.outline}
                    />
                    <Text style={styles.choiceText}>{option}</Text>
                  </Pressable>
                );
              })
            )}
          </View>
        )}
        ListFooterComponent={
          !result ? (
            <PrimaryButton title="Submit survey" onPress={handleSubmit} loading={submitting} style={{ marginTop: SPACING.md }} />
          ) : null
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.surface },
  listContent: { padding: SPACING.md, gap: SPACING.xs },
  screenTitle: { fontSize: 24, fontWeight: '700', color: COLORS.onSurface },
  subtitle: { fontSize: 13, color: COLORS.onSurfaceVariant },
  backRow: { flexDirection: 'row', alignItems: 'center', marginBottom: SPACING.sm },
  backText: { color: COLORS.secondary, fontWeight: '600', fontSize: 14 },
  card: {
    backgroundColor: COLORS.surfaceContainerLowest,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    padding: SPACING.md,
    gap: 6,
    marginBottom: SPACING.md,
  },
  questionText: { fontSize: 15, fontWeight: '600', color: COLORS.onSurface, marginBottom: 6 },
  textInput: {
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    minHeight: 72,
    textAlignVertical: 'top',
    color: COLORS.onSurface,
    fontSize: 14,
  },
  choiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    marginTop: 6,
  },
  choiceRowSelected: { borderColor: COLORS.secondary, backgroundColor: COLORS.secondaryContainer },
  choiceText: { fontSize: 14, color: COLORS.onSurface, flex: 1 },
  resultBanner: {
    backgroundColor: COLORS.secondaryContainer,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    marginTop: SPACING.sm,
  },
  resultText: { color: COLORS.onSecondaryContainer, fontWeight: '700', fontSize: 15 },
  emptyText: { color: COLORS.onSurfaceVariant, textAlign: 'center', marginTop: SPACING.lg, fontSize: 14 },
});
