import React, { useState } from 'react';
import { Pressable, Text, StyleSheet, ActivityIndicator, Share } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { COLORS, SPACING, RADIUS } from '../theme/colors';
import { useUserStore } from '../store/userStore';
import { buildShareMessage, fetchReferral } from '../services/referralApi';

interface Props {
  /** What's being shared, e.g. "Play the prediction game" - becomes the lead of the message. */
  context?: string;
}

/**
 * "Share & earn" pill for engagement screens (predictions, raffles, ...).
 * Shares the member's own referral link via the OS share sheet; a guest is
 * sent to sign in first, since there's no code to share without an account.
 */
export default function ShareReferralButton({ context }: Props) {
  const navigation = useNavigation<any>();
  const user = useUserStore((s) => s.user);
  const [busy, setBusy] = useState(false);

  const onPress = async () => {
    if (!user?.token) {
      navigation.navigate('AuthModal', { screen: 'Login', source: 'share_referral' });
      return;
    }
    setBusy(true);
    try {
      const referral = await fetchReferral(user.token);
      await Share.share({ message: buildShareMessage(referral, context) });
    } catch {
      // Share sheet dismissed, or the lookup failed - nothing useful to tell the member either way.
    } finally {
      setBusy(false);
    }
  };

  return (
    <Pressable style={styles.pill} onPress={onPress} disabled={busy} accessibilityRole="button" accessibilityLabel="Share and earn">
      {busy ? (
        <ActivityIndicator size="small" color={COLORS.onSecondaryContainer} />
      ) : (
        <Ionicons name="share-social" size={14} color={COLORS.onSecondaryContainer} />
      )}
      <Text style={styles.text}>Share & earn</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: COLORS.secondaryContainer,
    borderRadius: RADIUS.pill,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
  },
  text: { fontSize: 12, fontWeight: '700', color: COLORS.onSecondaryContainer },
});
