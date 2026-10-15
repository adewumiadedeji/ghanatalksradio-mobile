import React, { useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Video, { VideoRef } from 'react-native-video';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import KeepAwake from 'react-native-keep-awake';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { COLORS, SPACING } from '../theme/colors';
import { useRadioStore } from '../store/radioStore';
import { useLiveVideo } from '../hooks/useLiveVideo';
import { isYoutubeUrl, extractYoutubeVideoId } from '../services/vodApi';
import { buildYoutubeEmbedHtml, YOUTUBE_UNPLAYABLE_ERROR_CODES } from '../utils/youtubeEmbed';

/**
 * Mobile port of the studio's live video broadcast + scheduled
 * video-playlist system - the video analog of the always-on radio live
 * stream. ghanatalksradio-laravel-web's VodSection.tsx is the reference
 * implementation for the priority (live outranks scheduled) and polling
 * logic, both mirrored here via useLiveVideo(). Deliberately scoped to
 * just live + scheduled playback, not the full on-demand video library
 * (browsing/likes/comments) - that's a separate, much larger feature this
 * wasn't asked for.
 */
export default function LiveVideoScreen({ navigation }: any) {
  const { loading, isLive, hlsUrl, scheduledCurrent } = useLiveVideo();
  const videoRef = useRef<VideoRef>(null);
  const [playbackError, setPlaybackError] = useState(false);
  const [youtubeUnplayable, setYoutubeUnplayable] = useState(false);

  // Same exclusivity reasoning as YoutubeVideoScreen: don't let the
  // radio's own audio play under this video's audio. Only resume on the
  // way out if this screen is the one that paused it.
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

  // Same reasoning as YoutubeVideoScreen: this screen's player only
  // advances while the screen is on and the app is foregrounded, so the
  // device's normal screen-sleep timer would otherwise black out/pause a
  // live broadcast mid-watch.
  useFocusEffect(
    useCallback(() => {
      KeepAwake.activate();
      return () => KeepAwake.deactivate();
    }, [])
  );

  const scheduledVideoUrl = scheduledCurrent?.video.video_url ?? null;
  const scheduledIsYoutube = !!scheduledVideoUrl && isYoutubeUrl(scheduledVideoUrl);
  const scheduledYoutubeId = scheduledIsYoutube ? extractYoutubeVideoId(scheduledVideoUrl!) : null;

  const handleYoutubeMessage = (event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'error' && YOUTUBE_UNPLAYABLE_ERROR_CODES.has(data.code)) {
        setYoutubeUnplayable(true);
      }
    } catch {
      // ignore malformed/unexpected messages
    }
  };

  let body: React.ReactNode;

  if (loading) {
    body = (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#fff" />
      </View>
    );
  } else if (isLive && hlsUrl) {
    body = playbackError ? (
      <View style={styles.centered}>
        <Ionicons name="alert-circle-outline" size={40} color={COLORS.error} />
        <Text style={styles.fallbackText}>The live stream is having trouble loading.</Text>
      </View>
    ) : (
      <Video
        ref={videoRef}
        source={{ uri: hlsUrl }}
        style={StyleSheet.absoluteFill}
        resizeMode="contain"
        controls
        onError={() => setPlaybackError(true)}
      />
    );
  } else if (scheduledCurrent && scheduledIsYoutube && scheduledYoutubeId) {
    body = youtubeUnplayable ? (
      <View style={styles.centered}>
        <Ionicons name="logo-youtube" size={40} color={COLORS.error} />
        <Text style={styles.fallbackText}>This video can't be played here.</Text>
      </View>
    ) : (
      <WebView
        source={{
          html: buildYoutubeEmbedHtml(scheduledYoutubeId, scheduledCurrent.offset_seconds),
          baseUrl: 'https://ghanatalksradio.com',
        }}
        originWhitelist={['*']}
        allowsInlineMediaPlayback
        allowsFullscreenVideo
        mediaPlaybackRequiresUserAction={false}
        domStorageEnabled
        onMessage={handleYoutubeMessage}
        style={styles.webview}
      />
    );
  } else if (scheduledCurrent && scheduledVideoUrl) {
    body = playbackError ? (
      <View style={styles.centered}>
        <Ionicons name="alert-circle-outline" size={40} color={COLORS.error} />
        <Text style={styles.fallbackText}>This video is having trouble loading.</Text>
      </View>
    ) : (
      <Video
        ref={videoRef}
        source={{ uri: scheduledVideoUrl }}
        style={StyleSheet.absoluteFill}
        resizeMode="contain"
        controls
        onLoad={() => videoRef.current?.seek(scheduledCurrent.offset_seconds)}
        onError={() => setPlaybackError(true)}
      />
    ) as React.ReactNode;
  } else {
    body = (
      <View style={styles.centered}>
        <Ionicons name="videocam-off-outline" size={40} color={COLORS.onSurfaceVariant} />
        <Text style={styles.fallbackText}>Nothing live right now. Check back later.</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.flex}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={10}>
          <Ionicons name="close" size={24} color="#fff" />
        </Pressable>
        <Text style={styles.title} numberOfLines={1}>
          {isLive ? 'Live now' : scheduledCurrent?.playlist_name ?? 'Watch'}
        </Text>
        <View style={{ width: 24 }} />
      </View>
      <View style={styles.player}>{body}</View>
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
  player: { flex: 1 },
  webview: { flex: 1, backgroundColor: '#000' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACING.md, padding: SPACING.lg },
  fallbackText: { color: '#fff', fontSize: 15, textAlign: 'center' },
});
