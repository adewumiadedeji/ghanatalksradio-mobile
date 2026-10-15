import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { useVideoLiveStore } from '../store/videoLiveStore';
import { COLORS, RADIUS, SPACING } from '../theme/colors';

/**
 * App-wide "the studio is live on video right now" indicator - renders
 * nothing at all when not live, so there's zero cost/clutter the rest of
 * the time. Fixes a real gap: before this, a live video broadcast was only
 * discoverable via a generic, non-live-aware "Watch Live" card buried in
 * the Discover tab, with nothing telling a user a broadcast was actually
 * happening right now - unlike radio, whose MiniPlayer is persistent and
 * always visible. Rendered in MainTabs alongside MiniPlayer so it has the
 * same app-wide visibility, regardless of which tab the user is on.
 */
export function LiveVideoBanner() {
  const navigation = useNavigation<any>();
  const isLive = useVideoLiveStore((s) => s.isLive);

  if (!isLive) return null;

  return (
    <Pressable style={styles.bar} onPress={() => navigation.navigate('LiveVideo')}>
      <View style={styles.liveDot} />
      <Ionicons name="videocam" size={18} color={COLORS.onTertiaryContainer} />
      <Text style={styles.text} numberOfLines={1}>
        LIVE NOW — the studio is broadcasting live video. Tap to watch.
      </Text>
      <Ionicons name="chevron-forward" size={18} color={COLORS.onTertiaryContainer} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.tertiaryContainer,
    paddingVertical: 10,
    paddingHorizontal: SPACING.md,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.onTertiaryContainer,
  },
  text: {
    flex: 1,
    color: COLORS.onTertiaryContainer,
    fontWeight: '700',
    fontSize: 13,
  },
});
