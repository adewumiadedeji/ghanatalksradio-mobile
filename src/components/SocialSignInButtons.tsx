import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { SecondaryButton } from './UI';
import { COLORS, SPACING } from '../theme/colors';
import { useUserStore } from '../store/userStore';
import { isAppleSignInSupported, SocialSignInCancelledError } from '../services/socialAuthService';

type Provider = 'google' | 'apple' | 'facebook';

/**
 * Shared "Continue with Google/Apple/Facebook" row for LoginScreen and
 * SignUpScreen - same buttons work for both, since the backend's
 * login/{provider} endpoints already cover sign-up and sign-in with one
 * call (see userStore's signInWithGoogle/Apple/Facebook docblock).
 */
export default function SocialSignInButtons({
  onSuccess,
  onError,
}: {
  onSuccess: () => void;
  onError: (message: string) => void;
}) {
  const signInWithGoogle = useUserStore((s) => s.signInWithGoogle);
  const signInWithApple = useUserStore((s) => s.signInWithApple);
  const signInWithFacebook = useUserStore((s) => s.signInWithFacebook);
  const [loading, setLoading] = useState<Provider | null>(null);

  const run = async (provider: Provider, action: () => Promise<void>) => {
    setLoading(provider);
    try {
      await action();
      onSuccess();
    } catch (e) {
      if (!(e instanceof SocialSignInCancelledError)) {
        onError(e instanceof Error ? e.message : 'Sign-in failed. Please try again.');
      }
    } finally {
      setLoading(null);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>OR CONTINUE WITH</Text>
        <View style={styles.dividerLine} />
      </View>

      <SecondaryButton
        title="Continue with Google"
        onPress={() => run('google', signInWithGoogle)}
        loading={loading === 'google'}
        disabled={loading !== null}
        icon={<Ionicons name="logo-google" size={18} color={COLORS.onSurface} />}
      />

      {isAppleSignInSupported() && (
        <SecondaryButton
          title="Continue with Apple"
          onPress={() => run('apple', signInWithApple)}
          loading={loading === 'apple'}
          disabled={loading !== null}
          icon={<Ionicons name="logo-apple" size={18} color={COLORS.onSurface} />}
          style={{ marginTop: SPACING.sm }}
        />
      )}

      <SecondaryButton
        title="Continue with Facebook"
        onPress={() => run('facebook', signInWithFacebook)}
        loading={loading === 'facebook'}
        disabled={loading !== null}
        icon={<Ionicons name="logo-facebook" size={18} color={COLORS.onSurface} />}
        style={{ marginTop: SPACING.sm }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: SPACING.sm },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: COLORS.outlineVariant },
  dividerText: { fontSize: 11, fontWeight: '600', color: COLORS.onSurfaceVariant },
});
