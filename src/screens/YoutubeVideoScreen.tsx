import React, { useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import KeepAwake from 'react-native-keep-awake';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { COLORS, SPACING } from '../theme/colors';
import { useRadioStore } from '../store/radioStore';
import { buildYoutubeEmbedHtml, YOUTUBE_UNPLAYABLE_ERROR_CODES } from '../utils/youtubeEmbed';

export default function YoutubeVideoScreen({ route, navigation }: any) {
  const { videoId, title } = route.params as { videoId: string; title: string };
  const [unplayable, setUnplayable] = useState(false);
  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;

  // Prevent the live radio stream's audio from playing under the video's
  // own audio. Only resume on the way out if we're the ones who paused it -
  // if the user had already paused the radio themselves before opening this
  // screen, leave it paused.
  const pausedRadioRef = useRef(false);
  useFocusEffect(
    useCallback(() => {
      const { playbackState, pause } = useRadioStore.getState();
      if (playbackState === 'playing') {
        pausedRadioRef.current = true;
        pause();
      }
      return () => {
        if (pausedRadioRef.current) {
          pausedRadioRef.current = false;
          useRadioStore.getState().resume();
        }
      };
    }, [])
  );

  // The WebView-embedded YouTube player only advances while the screen is
  // actually on and the app is foregrounded - unlike react-native-track-player's
  // native background audio session (radioService.ts), there's no OS-level
  // mechanism keeping this alive, so the device's normal screen-sleep timer
  // was blacking out/pausing video mid-watch. Keep the screen awake only
  // while this screen is focused; deactivating on blur/unmount lets the
  // device sleep normally everywhere else in the app.
  useFocusEffect(
    useCallback(() => {
      KeepAwake.activate();
      return () => KeepAwake.deactivate();
    }, [])
  );

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'error' && YOUTUBE_UNPLAYABLE_ERROR_CODES.has(data.code)) {
        setUnplayable(true);
      }
    } catch {
      // ignore malformed/unexpected messages
    }
  };

  return (
    <SafeAreaView style={styles.flex}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={10}>
          <Ionicons name="close" size={24} color={COLORS.onSurfaceVariant} />
        </Pressable>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <View style={{ width: 24 }} />
      </View>

      {unplayable ? (
        <View style={styles.fallback}>
          <Ionicons name="logo-youtube" size={48} color={COLORS.error} />
          <Text style={styles.fallbackText}>This video can't be played here.</Text>
          <Pressable style={styles.fallbackButton} onPress={() => Linking.openURL(watchUrl).catch(() => {})}>
            <Text style={styles.fallbackButtonText}>Watch on YouTube</Text>
          </Pressable>
        </View>
      ) : (
        <WebView
          // baseUrl gives this injected HTML a real https:// origin (rather
          // than about:blank/null) - without it, the 'origin' playerVar
          // below has nothing real to match against and YouTube's player
          // rejects it the same way a bare embed URL does.
          source={{ html: buildYoutubeEmbedHtml(videoId), baseUrl: 'https://ghanatalksradio.com' }}
          originWhitelist={['*']}
          allowsInlineMediaPlayback
          allowsFullscreenVideo
          mediaPlaybackRequiresUserAction={false}
          domStorageEnabled
          onMessage={handleMessage}
          style={styles.webview}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#000' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.md,
  },
  title: { flex: 1, textAlign: 'center', fontSize: 14, fontWeight: '700', color: '#fff' },
  webview: { flex: 1, backgroundColor: '#000' },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACING.md, padding: SPACING.lg },
  fallbackText: { color: '#fff', fontSize: 15, textAlign: 'center' },
  fallbackButton: {
    backgroundColor: COLORS.secondary,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 999,
  },
  fallbackButtonText: { color: COLORS.onSecondary, fontWeight: '700', fontSize: 14 },
});
