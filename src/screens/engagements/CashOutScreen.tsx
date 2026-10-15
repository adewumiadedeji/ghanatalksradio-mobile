import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, KeyboardAvoidingView, Platform, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { Card, PrimaryButton, SecondaryButton, InputGroup } from '../../components/UI';
import { COLORS, SPACING, RADIUS } from '../../theme/colors';
import { useUserStore } from '../../store/userStore';
import {
  initiateCashout,
  resendCashoutCode,
  confirmCashout,
  cancelCashoutChallenge,
  fetchPayoutDestinations,
  WalletApiError,
  WalletCountryDto,
  WalletDestinationDto,
} from '../../services/walletApi';

function formatUsd(minor: number): string {
  return `$${(minor / 100).toFixed(2)}`;
}

/**
 * Two-step cash-out, mirroring PayoutService's own two-step shape
 * exactly: step "amount" calls initiateCashout() (server validates,
 * reserves the amount, emails a code - nothing is created yet), step
 * "code" calls confirmCashout() (the actual Payout row is only created
 * here, from server-held params - this screen never re-sends the amount
 * or destination on confirm, only the code). Going back or closing the
 * modal mid-code-entry cancels the pending challenge server-side so the
 * reserved amount isn't left stuck.
 *
 * Country isn't hardcoded to Ghana - `countries` comes from the wallet
 * endpoint (config('engagement.payout_countries') server-side), and
 * picking one fetches that country's real, live bank/mobile-money list
 * from Flutterwave (fetchPayoutDestinations) - there's just only one
 * country configured today, so in practice this renders as a single
 * chip.
 */
export default function CashOutScreen({ route, navigation }: any) {
  const { availableMinor, countries } = route.params as {
    availableMinor: number;
    countries: WalletCountryDto[];
  };
  const user = useUserStore((s) => s.user);
  const token = user?.token ?? '';

  const [step, setStep] = useState<'amount' | 'code'>('amount');
  const [amount, setAmount] = useState('');
  const [country, setCountry] = useState(countries[0]?.code ?? '');
  const [destinations, setDestinations] = useState<WalletDestinationDto[]>([]);
  const [destinationsLoading, setDestinationsLoading] = useState(false);
  const [destinationCode, setDestinationCode] = useState('');
  const [destinationNumber, setDestinationNumber] = useState('');
  const [code, setCode] = useState('');
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);

  useEffect(() => {
    if (!country) return;
    setDestinationsLoading(true);
    setDestinationCode('');
    fetchPayoutDestinations(token, country)
      .then((data) => {
        setDestinations(data.destinations);
        setDestinationCode(data.destinations[0]?.code ?? '');
      })
      .catch((e) => setErrorMessage(e instanceof WalletApiError ? e.message : "Couldn't load destinations for that country."))
      .finally(() => setDestinationsLoading(false));
  }, [country, token]);

  const handleClose = () => {
    if (step === 'code') {
      cancelCashoutChallenge(token).catch(() => {});
    }
    navigation.goBack();
  };

  const handleSendCode = async () => {
    setErrorMessage(null);
    if (!/^\d+(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) {
      setErrorMessage('Enter a valid amount, e.g. 50 or 50.00.');
      return;
    }
    const destination = destinations.find((d) => d.code === destinationCode);
    if (!destination) {
      setErrorMessage('Choose where to send the money.');
      return;
    }
    if (!/^[A-Za-z0-9-]+$/.test(destinationNumber)) {
      setErrorMessage('Enter a valid account or mobile money number.');
      return;
    }
    setIsSubmitting(true);
    try {
      const message = await initiateCashout(token, amount, country, destination.code, destination.name, destinationNumber);
      setInfoMessage(message);
      setStep('code');
    } catch (e) {
      setErrorMessage(e instanceof WalletApiError ? e.message : "Couldn't start the cash-out. Try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResend = async () => {
    setErrorMessage(null);
    setIsResending(true);
    try {
      const message = await resendCashoutCode(token);
      setInfoMessage(message);
    } catch (e) {
      setErrorMessage(e instanceof WalletApiError ? e.message : "Couldn't resend the code.");
    } finally {
      setIsResending(false);
    }
  };

  const handleConfirm = async () => {
    setErrorMessage(null);
    if (!/^\d+$/.test(code)) {
      setErrorMessage('Enter the code we emailed you.');
      return;
    }
    setIsSubmitting(true);
    try {
      await confirmCashout(token, code);
      navigation.goBack();
      Alert.alert('Cash-out requested', "We've received your request and it's being reviewed.");
    } catch (e) {
      setErrorMessage(e instanceof WalletApiError ? e.message : "Couldn't confirm the code. Try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.flex}>
      <View style={styles.header}>
        <Pressable onPress={handleClose} hitSlop={10} disabled={isSubmitting}>
          <Ionicons name="close" size={24} color={COLORS.onSurfaceVariant} />
        </Pressable>
        <Text style={styles.title}>Cash Out</Text>
        <View style={{ width: 24 }} />
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.container}>
          {step === 'amount' ? (
            <Card>
              <Text style={styles.availableText}>Available: {formatUsd(availableMinor)}</Text>

              {!!errorMessage && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{errorMessage}</Text>
                </View>
              )}

              <InputGroup
                label="Amount (USD)"
                placeholder="50.00"
                value={amount}
                onChangeText={(text) => setAmount(text.replace(/[^0-9.]/g, ''))}
                keyboardType="decimal-pad"
              />

              <Text style={styles.label}>Country</Text>
              <View style={styles.destinationRow}>
                {countries.map((c) => (
                  <Pressable
                    key={c.code}
                    onPress={() => setCountry(c.code)}
                    style={[styles.destinationChip, country === c.code && styles.destinationChipActive]}
                  >
                    <Text style={[styles.destinationChipText, country === c.code && styles.destinationChipTextActive]}>
                      {c.name}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.label}>Send to</Text>
              {destinationsLoading ? (
                <ActivityIndicator color={COLORS.secondary} style={{ marginVertical: SPACING.sm }} />
              ) : (
                <View style={styles.destinationRow}>
                  {destinations.map((d) => (
                    <Pressable
                      key={d.code}
                      onPress={() => setDestinationCode(d.code)}
                      style={[styles.destinationChip, destinationCode === d.code && styles.destinationChipActive]}
                    >
                      <Text
                        style={[
                          styles.destinationChipText,
                          destinationCode === d.code && styles.destinationChipTextActive,
                        ]}
                      >
                        {d.name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}

              <InputGroup
                label="Account / Mobile Money Number"
                placeholder="024XXXXXXX"
                value={destinationNumber}
                onChangeText={setDestinationNumber}
                keyboardType="default"
                autoCapitalize="none"
                style={{ marginTop: SPACING.md }}
              />

              <PrimaryButton
                title="Send Confirmation Code"
                onPress={handleSendCode}
                loading={isSubmitting}
                style={{ marginTop: SPACING.sm }}
              />
            </Card>
          ) : (
            <Card>
              <Text style={styles.subtitle}>{infoMessage}</Text>

              {!!errorMessage && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{errorMessage}</Text>
                </View>
              )}

              <InputGroup
                label="6-Digit Code"
                placeholder="123456"
                value={code}
                onChangeText={(text) => setCode(text.replace(/[^0-9]/g, '').slice(0, 6))}
                keyboardType="number-pad"
                maxLength={6}
              />

              <PrimaryButton
                title="Confirm Cash Out"
                onPress={handleConfirm}
                loading={isSubmitting}
                style={{ marginTop: SPACING.sm }}
              />
              <SecondaryButton
                title="Resend Code"
                onPress={handleResend}
                loading={isResending}
                style={{ marginTop: SPACING.sm }}
              />
            </Card>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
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
    borderBottomWidth: 1,
    borderBottomColor: COLORS.outlineVariant,
  },
  title: { fontSize: 16, fontWeight: '700', color: COLORS.onSurface },
  container: { flexGrow: 1, padding: SPACING.md },
  availableText: { fontSize: 14, fontWeight: '600', color: COLORS.onSurfaceVariant, marginBottom: SPACING.md },
  subtitle: { fontSize: 14, color: COLORS.onSurfaceVariant, marginBottom: SPACING.md, lineHeight: 20 },
  label: { fontSize: 14, fontWeight: '600', letterSpacing: 0.5, color: COLORS.onSurfaceVariant, marginBottom: 6 },
  destinationRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs, marginBottom: SPACING.sm },
  destinationChip: {
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    borderRadius: RADIUS.pill,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  destinationChipActive: { backgroundColor: COLORS.secondary, borderColor: COLORS.secondary },
  destinationChipText: { fontSize: 13, fontWeight: '600', color: COLORS.onSurface },
  destinationChipTextActive: { color: COLORS.onSecondary },
  errorBox: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 4,
    padding: 10,
    marginBottom: SPACING.md,
  },
  errorText: { color: COLORS.error, fontSize: 13, fontWeight: '600' },
});
