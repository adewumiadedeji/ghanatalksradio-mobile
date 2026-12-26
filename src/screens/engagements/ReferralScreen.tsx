import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator, Share, Alert, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Clipboard from '@react-native-clipboard/clipboard';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { COLORS, SPACING, RADIUS } from '../../theme/colors';
import { useUserStore } from '../../store/userStore';
import { PrimaryButton, SecondaryButton } from '../../components/UI';
import { buildShareMessage, fetchReferral, redeemReferralPoints, ReferralApiError, ReferralDto, ReferralFriendDto } from '../../services/referralApi';

function formatUsd(minor: number): string {
  return `$${(minor / 100).toFixed(2)}`;
}

function formatDate(isoDate: string): string {
  return new Date(isoDate).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function friendStatusText(friend: ReferralFriendDto): string {
  if (friend.status === 'earned') return `You earned ${friend.points ?? 0} points`;
  if (friend.status === 'pending') return friend.qualifies_on ? `Earns you ${friend.points ?? ''} points on ${formatDate(friend.qualifies_on)}`.replace('  ', ' ') : 'Waiting for the qualifying period';
  return 'Not eligible';
}

/**
 * Refer & Earn. A member shares their link/code; when a friend signs up with
 * it and is still a member after the qualifying period, the member earns a
 * fixed number of points - once. No commission on anything the friend does.
 * The Referral commission rule in the admin portal sets the period, the
 * points, and how many points are worth $1; points can be cashed into the
 * wallet from here. Until staff set that rule up (`program_active` false)
 * this still lets people share, but makes no earnings claims.
 */
export default function ReferralScreen({ navigation }: any) {
  const user = useUserStore((s) => s.user);
  const [referral, setReferral] = useState<ReferralDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pointsToRedeem, setPointsToRedeem] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => {
    if (!user?.token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    fetchReferral(user.token)
      .then((data) => {
        setReferral(data);
        setErrorMessage(null);
      })
      .catch((e) => setErrorMessage(e instanceof ReferralApiError ? e.message : "Couldn't load your referral details."))
      .finally(() => setLoading(false));
  }, [user?.token]);

  useFocusEffect(load);

  const onShare = () => {
    if (!referral) return;
    Share.share({ message: buildShareMessage(referral) }).catch(() => {});
  };

  const onCopy = () => {
    if (!referral) return;
    Clipboard.setString(referral.referral_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const onRedeem = async () => {
    if (!user?.token || !referral) return;
    const points = Number(pointsToRedeem || referral.redeemable_points);
    if (!Number.isInteger(points) || points < 1) {
      Alert.alert('Redeem points', 'Enter how many points to redeem.');
      return;
    }
    setRedeeming(true);
    try {
      const result = await redeemReferralPoints(user.token, points);
      Alert.alert('Added to your wallet', `${formatUsd(result.amount_minor)} is now in your wallet.`);
      setPointsToRedeem('');
      load();
    } catch (e) {
      Alert.alert('Could not redeem', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setRedeeming(false);
    }
  };

  if (!user) {
    return (
      <SafeAreaView style={styles.flex}>
        <View style={[styles.flex, styles.centered]}>
          <SecondaryButton title="Sign in to refer friends" onPress={() => navigation.navigate('AuthModal', { screen: 'Login', source: 'profile_tab' })} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.flex}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backRow}>
          <Ionicons name="chevron-back" size={18} color={COLORS.secondary} />
          <Text style={styles.backText}>Back</Text>
        </Pressable>
        <Text style={styles.screenTitle}>Refer & Earn</Text>

        {loading && !referral ? (
          <ActivityIndicator color={COLORS.secondary} style={{ marginTop: SPACING.lg }} />
        ) : errorMessage ? (
          <Text style={styles.muted}>{errorMessage}</Text>
        ) : referral ? (
          <>
            <Text style={styles.muted}>
              {referral.program_active
                ? `Invite friends. When a friend joins with your code and is still a member after ${referral.window_months} month${referral.window_months === 1 ? '' : 's'}, you earn ${referral.bonus_points} points.`
                : 'Invite friends to GhanaTalksRadio with your personal link.'}
            </Text>

            <View style={styles.card}>
              <Text style={styles.cardLabel}>Your referral code</Text>
              <Pressable onPress={onCopy} style={styles.codeRow} accessibilityLabel="Copy referral code">
                <Text style={styles.code}>{referral.referral_code}</Text>
                <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={20} color={COLORS.secondary} />
              </Pressable>
              <PrimaryButton title="Share my link" onPress={onShare} style={{ marginTop: SPACING.md }} />
            </View>

            <View style={styles.statRow}>
              <View style={styles.statBox}>
                <Text style={styles.statValue}>{referral.referred_count}</Text>
                <Text style={styles.statLabel}>Friends joined</Text>
              </View>
              {referral.program_active && (
                <View style={styles.statBox}>
                  <Text style={styles.statValue}>{referral.redeemable_points.toLocaleString()}</Text>
                  <Text style={styles.statLabel}>Points to redeem</Text>
                </View>
              )}
            </View>

            {referral.friends.length > 0 && (
              <View style={styles.card}>
                <Text style={styles.cardLabel}>Your friends</Text>
                {referral.friends.map((friend, index) => (
                  <View key={`${friend.name}-${index}`} style={styles.friendRow}>
                    <Text style={styles.friendName}>{friend.name}</Text>
                    <Text style={styles.friendStatus}>{friendStatusText(friend)}</Text>
                  </View>
                ))}
              </View>
            )}

            {referral.program_active && referral.points_per_usd && (
              <View style={styles.card}>
                <Text style={styles.cardLabel}>Cash in your points</Text>
                <Text style={styles.muted}>
                  {referral.points_per_usd.toLocaleString()} points = $1. You have {formatUsd(referral.redeemable_minor)} ready to move to your wallet.
                </Text>
                <TextInput
                  style={styles.input}
                  value={pointsToRedeem}
                  onChangeText={setPointsToRedeem}
                  placeholder={`Points (all ${referral.redeemable_points.toLocaleString()})`}
                  placeholderTextColor={COLORS.outline}
                  keyboardType="number-pad"
                />
                <PrimaryButton
                  title={redeeming ? 'Redeeming...' : 'Add to wallet'}
                  onPress={onRedeem}
                  disabled={redeeming || referral.redeemable_points < 1}
                  style={{ marginTop: SPACING.sm }}
                />
                <SecondaryButton title="Open wallet" onPress={() => navigation.navigate('Wallet')} style={{ marginTop: SPACING.sm }} />
              </View>
            )}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.surface },
  centered: { alignItems: 'center', justifyContent: 'center', padding: SPACING.lg },
  content: { padding: SPACING.md, gap: SPACING.md },
  backRow: { flexDirection: 'row', alignItems: 'center' },
  backText: { color: COLORS.secondary, fontWeight: '600', fontSize: 14 },
  screenTitle: { fontSize: 28, fontWeight: '700', color: COLORS.onSurface },
  muted: { fontSize: 13, color: COLORS.onSurfaceVariant, lineHeight: 19 },
  card: {
    backgroundColor: COLORS.surfaceContainerLowest,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  cardLabel: { fontSize: 12, color: COLORS.onSurfaceVariant },
  codeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  code: { fontSize: 28, fontWeight: '800', letterSpacing: 3, color: COLORS.onSurface },
  statRow: { flexDirection: 'row', gap: SPACING.md },
  statBox: {
    flex: 1,
    backgroundColor: COLORS.surfaceContainerLowest,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    padding: SPACING.md,
  },
  friendRow: { paddingVertical: SPACING.xs },
  friendName: { fontSize: 15, fontWeight: '600', color: COLORS.onSurface },
  friendStatus: { fontSize: 12, color: COLORS.onSurfaceVariant },
  statValue: { fontSize: 22, fontWeight: '800', color: COLORS.onSurface },
  statLabel: { fontSize: 12, color: COLORS.onSurfaceVariant },
  input: {
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    color: COLORS.onSurface,
    marginTop: SPACING.sm,
  },
});
