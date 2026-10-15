import React, { useCallback, useState } from 'react';
import { View, Text, FlatList, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { PrimaryButton } from '../../components/UI';
import { COLORS, SPACING, RADIUS } from '../../theme/colors';
import { useUserStore } from '../../store/userStore';
import { fetchWallet, fetchMyPayouts, WalletDto, PayoutHistoryItemDto } from '../../services/walletApi';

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
                  <PrimaryButton
                    title="Cash Out"
                    onPress={() =>
                      navigation.navigate('CashOut', {
                        availableMinor: wallet.available_minor,
                        countries: wallet.countries,
                      })
                    }
                    disabled={wallet.available_minor <= 0 || wallet.countries.length === 0}
                    style={{ marginTop: SPACING.md }}
                  />
                </View>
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
