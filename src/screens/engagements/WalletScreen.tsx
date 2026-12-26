import React, { useCallback, useState } from 'react';
import { View, Text, FlatList, Pressable, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { PrimaryButton, SecondaryButton } from '../../components/UI';
import { COLORS, SPACING, RADIUS } from '../../theme/colors';
import { useUserStore } from '../../store/userStore';
import { fetchWallet, fetchMyPayouts, WalletDto, PayoutHistoryItemDto } from '../../services/walletApi';
import { redeemReferralPoints } from '../../services/referralApi';

function formatUsd(minor: number): string {
  return `$${(minor / 100).toFixed(2)}`;
}

// Mirrors PayoutStatus::label() in the backend - myPayouts() sends the
// raw enum value, not the label, so this is kept in sync by hand.
const STATUS_LABELS: Record<string, string> = {
  REQUESTED: 'Awaiting approval',
  APPROVED: 'Approved — queued',
  PROCESSING: 'Sending',
  PAID: 'Paid',
  FAILED: 'Cancelled — refunded',
};

/**
 * Member wallet - survey commissions land here automatically (server-side,
 * via CPX's postback), this screen is purely read-balance + request a
 * cash-out. Reloads on focus so coming back from CashOutScreen after a
 * confirmed request shows the new reserved/paid amounts immediately.
 */
export default function WalletScreen({ navigation }: any) {
  const user = useUserStore((s) => s.user);
  const [wallet, setWallet] = useState<WalletDto | null>(null);
  const [payouts, setPayouts] = useState<PayoutHistoryItemDto[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [redeeming, setRedeeming] = useState(false);

  const minimumMinor = wallet?.minimum_withdrawal_minor ?? 0;
  const belowMinimum = minimumMinor > 0 && (wallet?.available_minor ?? 0) < minimumMinor;

  const load = useCallback(() => {
    if (!user?.token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    Promise.all([fetchWallet(user.token), fetchMyPayouts(user.token)])
      .then(([walletData, payoutsData]) => {
        setWallet(walletData);
        setPayouts(payoutsData);
      })
      .catch((err) => setErrorMessage(err instanceof Error ? err.message : "Couldn't load your wallet."))
      .finally(() => setLoading(false));
  }, [user?.token]);

  useFocusEffect(load);

  const referral = wallet?.referral;
  // Always shown once the server sends it, even at zero - a card that only appears
  // sometimes reads as "points aren't a thing here". What it SAYS adapts instead.
  const showReferralCard = !!referral;

  const confirmRedeem = () => {
    if (!user?.token || !referral || referral.redeemable_points < 1 || redeeming) return;
    Alert.alert(
      'Move points to your wallet?',
      `${referral.redeemable_points.toLocaleString()} points will become ${formatUsd(referral.redeemable_minor)} in your wallet, ready to cash out.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Move to wallet',
          onPress: () => {
            setRedeeming(true);
            redeemReferralPoints(user.token, referral.redeemable_points)
              .then((result) => {
                Alert.alert('Done', `${formatUsd(result.amount_minor)} was added to your wallet.`);
                load();
              })
              .catch((err) => Alert.alert("Couldn't move your points", err instanceof Error ? err.message : 'Please try again.'))
              .finally(() => setRedeeming(false));
          },
        },
      ]
    );
  };

  if (!user) {
    return (
      <SafeAreaView style={styles.flex}>
        <View style={[styles.flex, styles.centered]}>
          <Text style={styles.subtitle}>Sign in to see your wallet.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.flex}>
      <FlatList
        data={payouts ?? []}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View style={{ gap: SPACING.md, marginBottom: SPACING.lg }}>
            <Pressable onPress={() => navigation.goBack()} style={styles.backRow}>
              <Ionicons name="chevron-back" size={18} color={COLORS.secondary} />
              <Text style={styles.backText}>Back</Text>
            </Pressable>
            <Text style={styles.screenTitle}>Wallet</Text>

            {loading && !wallet ? (
              <ActivityIndicator color={COLORS.secondary} style={{ marginTop: SPACING.lg }} />
            ) : errorMessage ? (
              <Text style={styles.emptyText}>{errorMessage}</Text>
            ) : wallet ? (
              <>
                <View style={styles.balanceCard}>
                  <Text style={styles.balanceLabel}>Available to cash out</Text>
                  <Text style={styles.balanceAmount}>{formatUsd(wallet.available_minor)}</Text>
                  <View style={styles.subBalanceRow}>
                    <View>
                      <Text style={styles.subBalanceLabel}>Pending</Text>
                      <Text style={styles.subBalanceValue}>{formatUsd(wallet.pending_minor)}</Text>
                    </View>
                    <View>
                      <Text style={styles.subBalanceLabel}>Paid out</Text>
                      <Text style={styles.subBalanceValue}>{formatUsd(wallet.paid_minor)}</Text>
                    </View>
                  </View>
                  {minimumMinor > 0 && (
                    <Text style={styles.minimumHint}>
                      {belowMinimum
                        ? `You need at least ${formatUsd(minimumMinor)} available to cash out - ${formatUsd(minimumMinor - wallet.available_minor)} to go.`
                        : `Minimum to cash out: ${formatUsd(minimumMinor)}`}
                    </Text>
                  )}
                  <PrimaryButton
                    title="Cash Out"
                    onPress={() =>
                      navigation.navigate('CashOut', {
                        availableMinor: wallet.available_minor,
                        minimumMinor,
                        countries: wallet.countries,
                      })
                    }
                    disabled={wallet.available_minor <= 0 || belowMinimum || wallet.countries.length === 0}
                    style={{ marginTop: SPACING.md }}
                  />
                </View>
                {showReferralCard && referral && (
                  <View style={styles.balanceCard}>
                    <Text style={styles.balanceLabel}>Referral points</Text>
                    <Text style={styles.pointsAmount}>{referral.redeemable_points.toLocaleString()} pts</Text>
                    {referral.points_per_usd ? (
                      <Text style={styles.subBalanceLabel}>
                        Worth {formatUsd(referral.redeemable_minor)} · {referral.points_per_usd.toLocaleString()} points = $1
                      </Text>
                    ) : null}
                    {referral.program_active ? (
                      <Text style={styles.minimumHint}>
                        {referral.pending_points > 0
                          ? `${referral.pending_points.toLocaleString()} more points on the way from friends still completing their first ${referral.window_months ?? ''} months. `
                          : ''}
                        Invite a friend: when they stay {referral.window_months} month{referral.window_months === 1 ? '' : 's'}, you earn {referral.bonus_points} points you can turn into cash.
                      </Text>
                    ) : (
                      <Text style={styles.minimumHint}>Invite friends with your personal link. Referral rewards will show here.</Text>
                    )}
                    {!!referral.total_points && referral.total_points > referral.redeemable_points && (
                      <Text style={styles.minimumHint}>
                        You've earned {referral.total_points.toLocaleString()} points in total. Only referral points above can be turned into cash - the rest count towards the leaderboard.
                      </Text>
                    )}
                    <PrimaryButton
                      title={redeeming ? 'Moving...' : 'Move to wallet'}
                      onPress={confirmRedeem}
                      disabled={redeeming || referral.redeemable_points < 1 || !referral.points_per_usd}
                      style={{ marginTop: SPACING.md }}
                    />
                    <SecondaryButton
                      title="Refer & Earn"
                      onPress={() => navigation.navigate('Referral')}
                      style={{ marginTop: SPACING.sm }}
                    />
                  </View>
                )}
                <Text style={styles.sectionTitle}>Payout History</Text>
              </>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          !loading && wallet ? <Text style={styles.emptyText}>No cash-out requests yet.</Text> : null
        }
        renderItem={({ item }) => (
          <View style={styles.payoutCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.payoutAmount}>{formatUsd(item.net_amount_minor)}</Text>
              <Text style={styles.payoutDestination}>
                {item.destination_name} • {item.destination_number_masked}
                {item.payout_currency ? ` • paid in ${item.payout_currency}` : ''}
              </Text>
            </View>
            <Text style={styles.payoutStatus}>{STATUS_LABELS[item.status] ?? item.status}</Text>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  minimumHint: { fontSize: 12, color: COLORS.onSurfaceVariant, marginTop: SPACING.sm },
  flex: { flex: 1, backgroundColor: COLORS.surface },
  centered: { alignItems: 'center', justifyContent: 'center', padding: SPACING.lg },
  listContent: { padding: SPACING.md, gap: SPACING.xs },
  screenTitle: { fontSize: 28, fontWeight: '700', color: COLORS.onSurface },
  subtitle: { fontSize: 13, color: COLORS.onSurfaceVariant },
  backRow: { flexDirection: 'row', alignItems: 'center', marginBottom: SPACING.sm },
  backText: { color: COLORS.secondary, fontWeight: '600', fontSize: 14 },
  balanceCard: {
    backgroundColor: COLORS.surfaceContainerLowest,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    padding: SPACING.lg,
  },
  balanceLabel: { fontSize: 13, color: COLORS.onSurfaceVariant },
  pointsAmount: { fontSize: 26, fontWeight: '800', color: COLORS.onSurface, marginTop: 2 },
  balanceAmount: { fontSize: 32, fontWeight: '800', color: COLORS.onSurface, marginTop: 2 },
  subBalanceRow: { flexDirection: 'row', gap: SPACING.xl, marginTop: SPACING.md },
  subBalanceLabel: { fontSize: 12, color: COLORS.onSurfaceVariant },
  subBalanceValue: { fontSize: 15, fontWeight: '700', color: COLORS.onSurface, marginTop: 2 },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: COLORS.onSurface },
  payoutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceContainerLowest,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
    gap: SPACING.sm,
  },
  payoutAmount: { fontSize: 16, fontWeight: '700', color: COLORS.onSurface },
  payoutDestination: { fontSize: 12, color: COLORS.onSurfaceVariant, marginTop: 2 },
  payoutStatus: { fontSize: 12, fontWeight: '600', color: COLORS.secondary, textAlign: 'right' },
  emptyText: { color: COLORS.onSurfaceVariant, textAlign: 'center', marginTop: SPACING.lg, fontSize: 14 },
});
