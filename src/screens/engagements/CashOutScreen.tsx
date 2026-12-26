import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, KeyboardAvoidingView, Platform, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { Card, PrimaryButton, SecondaryButton, InputGroup } from '../../components/UI';
import { COLORS, SPACING, RADIUS } from '../../theme/colors';
import DestinationPickerModal from '../../components/DestinationPickerModal';
import { hasMore, quickPicks, uniqueByCode } from '../../utils/destinationPicker';
import { useUserStore } from '../../store/userStore';
import {
  initiateCashout,
  resendCashoutCode,
  confirmCashout,
  cancelCashoutChallenge,
  fetchPayoutDestinations,
  verifyPayoutAccount,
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
 * from Flutterwave (fetchPayoutDestinations).
 *
 * Two kinds of country:
 *  - Flutterwave countries are paid automatically in LOCAL currency
 *    (converted from USD at the time of payment). Where we can't look the
 *    account holder's name up ourselves (everywhere except Ghana/Nigeria)
 *    the member types it, and the request is reviewed before it's paid.
 *  - "Other countries" (mode 'manual') are paid in USD by our team: the
 *    member says how (PayPal, bank transfer...) and gives the details.
 */
export default function CashOutScreen({ route, navigation }: any) {
  const { availableMinor, minimumMinor = 0, countries } = route.params as {
    availableMinor: number;
    minimumMinor?: number;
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
  const [accountName, setAccountName] = useState('');
  const [payoutMethod, setPayoutMethod] = useState('');
  const [code, setCode] = useState('');
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [pickerVisible, setPickerVisible] = useState(false);

  // "Whose account is this?" for the countries where we can look the name up
  // (Ghana, Nigeria): the member sees the name on file and ticks that it's their
  // account before a code is sent. It is not compared with their sign-up name
  // (sign-up names are free text) - the member is the one who knows. Any change to
  // the account or bank starts over.
  type Verification =
    | { status: 'idle' }
    | { status: 'checking' }
    | { status: 'ok'; name: string }
    | { status: 'error'; message: string };
  const [verification, setVerification] = useState<Verification>({ status: 'idle' });
  const [accountConfirmed, setAccountConfirmed] = useState(false);

  // Leaving this screen by ANY route (back button, iOS swipe-back, Android back)
  // while a confirmation code is pending must release the reserved challenge -
  // it used to be only the modal's X button, which a normal screen doesn't have.
  const releaseChallengeOnExit = useRef(false);
  useEffect(() => {
    releaseChallengeOnExit.current = step === 'code';
  }, [step]);
  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', () => {
      if (releaseChallengeOnExit.current) {
        releaseChallengeOnExit.current = false;
        cancelCashoutChallenge(token).catch(() => {});
      }
    });

    return unsubscribe;
  }, [navigation, token]);

  const selectedCountry = countries.find((c) => c.code === country);
  const isManual = selectedCountry?.mode === 'manual';
  const needsAccountName = isManual || !!selectedCountry?.needs_account_name;
  const selectedDestination = destinations.find((d) => d.code === destinationCode);
  const isMobileMoney = selectedDestination?.type === 'mobile-money';
  const canVerifyName = !!selectedCountry && !isManual && !needsAccountName;

  useEffect(() => {
    setVerification({ status: 'idle' });
    setAccountConfirmed(false);
  }, [country, destinationCode, destinationNumber]);

  const handleVerify = async () => {
    setErrorMessage(null);
    if (!selectedDestination) {
      setErrorMessage('Choose where to send the money first.');
      return;
    }
    if (!/^\+?[A-Za-z0-9\- ]+$/.test(destinationNumber.trim())) {
      setErrorMessage('Enter a valid account or mobile money number.');
      return;
    }
    setVerification({ status: 'checking' });
    try {
      const result = await verifyPayoutAccount(token, country, selectedDestination.code, destinationNumber.trim());
      if (result.account_name) {
        setVerification({ status: 'ok', name: result.account_name });
      } else {
        setVerification({ status: 'error', message: "We couldn't find a name for that account. Check the bank and number." });
      }
    } catch (e) {
      setVerification({ status: 'error', message: e instanceof WalletApiError ? e.message : "Couldn't check that account. Try again." });
    }
  };

  useEffect(() => {
    if (!country) return;
    setErrorMessage(null);
    if (isManual) {
      // "Other countries" has no bank/operator list - the member describes how to pay them instead.
      setDestinations([]);
      setDestinationCode('');
      return;
    }
    setDestinationsLoading(true);
    setDestinationCode('');
    fetchPayoutDestinations(token, country)
      .then((data) => {
        const unique = uniqueByCode(data.destinations);
        setDestinations(unique);
        setDestinationCode(unique[0]?.code ?? '');
      })
      .catch((e) => setErrorMessage(e instanceof WalletApiError ? e.message : "Couldn't load destinations for that country."))
      .finally(() => setDestinationsLoading(false));
  }, [country, token, isManual]);

  const handleClose = () => {
    // The beforeRemove listener above releases a pending challenge.
    navigation.goBack();
  };

  const handleSendCode = async () => {
    setErrorMessage(null);
    if (!/^\d+(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) {
      setErrorMessage('Enter a valid amount, e.g. 50 or 50.00.');
      return;
    }
    if (needsAccountName && accountName.trim().length < 3) {
      setErrorMessage('Enter the name on the account. It must match your GhanaTalksRadio account name.');
      return;
    }

    let destination: WalletDestinationDto | undefined;
    if (isManual) {
      if (payoutMethod.trim().length < 2) {
        setErrorMessage('Tell us how you want to be paid, e.g. PayPal or bank transfer.');
        return;
      }
      if (destinationNumber.trim().length < 5) {
        setErrorMessage('Enter your payment details, e.g. your PayPal email, or your bank name, account number and SWIFT/IBAN.');
        return;
      }
    } else {
      destination = destinations.find((d) => d.code === destinationCode);
      if (!destination) {
        setErrorMessage('Choose where to send the money.');
        return;
      }
      if (!/^\+?[A-Za-z0-9\- ]+$/.test(destinationNumber.trim())) {
        setErrorMessage('Enter a valid account or mobile money number.');
        return;
      }
    }
    setIsSubmitting(true);
    try {
      const message = isManual
        ? await initiateCashout(token, amount, country, '', payoutMethod.trim(), destinationNumber.trim(), accountName.trim())
        : await initiateCashout(token, amount, country, destination!.code, destination!.name, destinationNumber.trim(), needsAccountName ? accountName.trim() : undefined);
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
      releaseChallengeOnExit.current = false; // consumed by the confirm - nothing left to release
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
        <Pressable onPress={handleClose} hitSlop={10} disabled={isSubmitting} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={24} color={COLORS.onSurfaceVariant} />
        </Pressable>
        <Text style={styles.title}>Cash Out</Text>
        <View style={{ width: 24 }} />
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.container}>
          {step === 'amount' ? (
            <Card>
              <Text style={styles.availableText}>
                Available: {formatUsd(availableMinor)}
                {minimumMinor > 0 ? ` · Minimum: ${formatUsd(minimumMinor)}` : ''}
              </Text>

              {!!errorMessage && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{errorMessage}</Text>
                </View>
              )}

              <InputGroup
                label="Amount (USD)"
                placeholder="10.00"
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

              {!!selectedCountry && (
                <Text style={styles.noteText}>
                  {isManual
                    ? 'We pay countries outside our payment partner in US dollars (USD). Our team checks your details first, then sends the money.'
                    : `You'll be paid in ${selectedCountry.currency}, converted from your US dollar balance when we send it.`}
                </Text>
              )}

              {isManual ? (
                <>
                  <InputGroup
                    label="How should we pay you?"
                    placeholder="PayPal, bank transfer, Wise..."
                    value={payoutMethod}
                    onChangeText={setPayoutMethod}
                    autoCapitalize="words"
                  />
                  <InputGroup
                    label="Payment details"
                    placeholder={'PayPal email, or bank name, account number,\nIBAN / SWIFT'}
                    value={destinationNumber}
                    onChangeText={setDestinationNumber}
                    multiline
                    numberOfLines={4}
                    autoCapitalize="none"
                    style={styles.multiline}
                  />
                </>
              ) : (
                <>
                  <Text style={styles.label}>Send to</Text>
                  {destinationsLoading ? (
                    <ActivityIndicator color={COLORS.secondary} style={{ marginVertical: SPACING.sm }} />
                  ) : (
                    <View style={styles.destinationRow}>
                      {quickPicks(destinations, destinationCode).map((d) => (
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
                      {hasMore(destinations) && (
                        <Pressable onPress={() => setPickerVisible(true)} style={[styles.destinationChip, styles.othersChip]} accessibilityLabel="See all banks">
                          <Text style={styles.destinationChipText}>Others</Text>
                          <Ionicons name="search" size={14} color={COLORS.secondary} />
                        </Pressable>
                      )}
                    </View>
                  )}

                  <InputGroup
                    label={isMobileMoney ? 'Mobile Money Number' : 'Account Number'}
                    placeholder={isMobileMoney ? (selectedCountry?.dial_code ? `+${selectedCountry.dial_code} 7XX XXX XXX` : '024XXXXXXX') : 'Account number'}
                    value={destinationNumber}
                    onChangeText={setDestinationNumber}
                    keyboardType={isMobileMoney ? 'phone-pad' : 'default'}
                    autoCapitalize="none"
                    style={{ marginTop: SPACING.md }}
                  />
                </>
              )}

              {canVerifyName && (
                <View style={styles.verifyBox}>
                  <SecondaryButton
                    title={verification.status === 'ok' ? 'Verified' : 'Verify account'}
                    onPress={handleVerify}
                    loading={verification.status === 'checking'}
                    disabled={verification.status === 'ok' || destinationNumber.trim().length < 5}
                  />
                  {verification.status === 'ok' && (
                    <View style={styles.verifiedCard}>
                      <Text style={styles.verifiedLabel}>Account name</Text>
                      <Text style={styles.verifiedName}>{verification.name}</Text>
                      <Pressable
                        style={styles.confirmRow}
                        onPress={() => setAccountConfirmed((v) => !v)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: accountConfirmed }}
                      >
                        <Ionicons
                          name={accountConfirmed ? 'checkbox' : 'square-outline'}
                          size={22}
                          color={accountConfirmed ? COLORS.secondary : COLORS.outline}
                        />
                        <Text style={styles.confirmText}>Yes, this is my account and I want the money sent here.</Text>
                      </Pressable>
                    </View>
                  )}
                  {verification.status === 'error' && <Text style={styles.verifyBad}>{verification.message}</Text>}
                  {verification.status === 'idle' && <Text style={styles.noteText}>Check the name on this account before we send a code.</Text>}
                </View>
              )}

              {needsAccountName && (
                <InputGroup
                  label="Name on the account"
                  placeholder="Exactly as it appears on the account"
                  value={accountName}
                  onChangeText={setAccountName}
                  autoCapitalize="words"
                />
              )}

              {needsAccountName && (
                <Text style={styles.noteText}>
                  This must be your own account. Because we can't look this name up automatically, our team checks the request before it's paid.
                </Text>
              )}

              <PrimaryButton
                title="Send Confirmation Code"
                onPress={handleSendCode}
                loading={isSubmitting}
                disabled={canVerifyName && !(verification.status === 'ok' && accountConfirmed)}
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

      <DestinationPickerModal
        visible={pickerVisible}
        destinations={destinations}
        selectedCode={destinationCode}
        onSelect={setDestinationCode}
        onClose={() => setPickerVisible(false)}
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
  othersChip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderColor: COLORS.secondary, borderStyle: 'dashed' },
  destinationChipActive: { backgroundColor: COLORS.secondary, borderColor: COLORS.secondary },
  destinationChipText: { fontSize: 13, fontWeight: '600', color: COLORS.onSurface },
  destinationChipTextActive: { color: COLORS.onSecondary },
  noteText: { fontSize: 12, color: COLORS.onSurfaceVariant, lineHeight: 18, marginBottom: SPACING.md },
  multiline: { minHeight: 90, textAlignVertical: 'top' },
  verifyBox: { marginBottom: SPACING.md, gap: SPACING.xs },
  verifiedCard: { backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#bbf7d0', borderRadius: RADIUS.md, padding: SPACING.md, gap: SPACING.xs },
  verifiedLabel: { fontSize: 12, color: '#166534' },
  verifiedName: { fontSize: 18, fontWeight: '800', color: '#14532d' },
  confirmRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginTop: SPACING.xs },
  confirmText: { flex: 1, fontSize: 13, fontWeight: '600', color: COLORS.onSurface, lineHeight: 18 },
  verifyBad: { fontSize: 13, fontWeight: '600', color: COLORS.error, lineHeight: 19 },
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
