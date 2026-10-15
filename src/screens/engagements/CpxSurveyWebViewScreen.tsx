import React, { useRef } from 'react';
import { View, Text, StyleSheet, Pressable, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView, WebViewNavigation } from 'react-native-webview';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { COLORS, SPACING } from '../../theme/colors';

/**
 * Must match the path segment in the Redirect URL configured on CPX's
 * dashboard (see the backend's SurveyPlatformIndex credentials modal -
 * `{app.url}/cpx-survey-complete?message_id={message_id}`). This is a
 * SEPARATE CPX setting from the Postback URL - CPX sends the user's own
 * WebView here after a survey finishes, purely as a UX signal; it's
 * unauthenticated (no secure_hash) and never trusted for crediting. There
 * is no real page behind this URL on purpose - onShouldStartLoadWithRequest
 * below intercepts and cancels the navigation before it would ever load
 * (and 404), the same no-real-route pattern PublicAirtimeController uses
 * for '/airtime/payment-complete'.
 */
const REDIRECT_MARKER = 'cpx-survey-complete';

/**
 * Opens one CPX survey link - the link itself was already validated
 * server-side (https, cpx-research.com or a subdomain only - see
 * CpxSurveyListClient), so this screen trusts it as-is. The actual
 * reward crediting happens entirely server-side via CPX's own postback
 * once the member finishes - this screen plays no role in that beyond
 * displaying the survey and closing itself once CPX signals "done".
 */
export default function CpxSurveyWebViewScreen({ route, navigation }: any) {
  const { url, youEarn } = route.params as { url: string; youEarn: number };
  const handledRedirect = useRef(false);

  const handleShouldStartLoad = (request: WebViewNavigation): boolean => {
    if (handledRedirect.current || !request.url.includes(REDIRECT_MARKER)) {
      return true;
    }
    handledRedirect.current = true;
    navigation.goBack();
    Alert.alert('Survey submitted', "Thanks! If it's approved, your reward will show up in your wallet shortly.");

    return false;
  };

  return (
    <SafeAreaView style={styles.flex}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={10}>
          <Ionicons name="close" size={24} color={COLORS.onSurfaceVariant} />
        </Pressable>
        <Text style={styles.title}>You earn ${youEarn.toFixed(2)}</Text>
        <View style={{ width: 24 }} />
      </View>
      <WebView source={{ uri: url }} onShouldStartLoadWithRequest={handleShouldStartLoad} />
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
});
