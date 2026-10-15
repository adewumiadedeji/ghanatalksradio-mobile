import React, { useState } from 'react';
import {  View,
  Text,
  TextInput,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  Linking,
  Alert,} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { COLORS, SPACING, RADIUS } from '../theme/colors';
import { useSearchArticles } from '../services/queries';
import { useYoutubeVideos } from '../services/youtubeQueries';
import { YoutubeVideoDto } from '../services/youtubeApi';
import { useRefetchOnFocus } from '../hooks/useRefetchOnFocus';
import { BannerAdSlot } from '../components/ads/BannerAdSlot';
import { useVideoLiveStore } from '../store/videoLiveStore';

const FACEBOOK_URL = 'https://www.facebook.com/GhanaTalksRadio/';
const INSTAGRAM_URL = 'https://www.instagram.com/ghanatalksradio/';

export default function DiscoverScreen({ navigation }: any) {
  const [searchQuery, setSearchQuery] = useState('');
  const { data: results, isLoading, isError } = useSearchArticles(searchQuery);

  const {
    data: videoPages,
    isLoading: videosLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch: refetchVideos,
  } = useYoutubeVideos();

  // Discover sits in a bottom-tab navigator, so it stays mounted in the
  // background when the user switches tabs - without this, videos only
  // ever refresh on the very first mount, not on returning to the tab.
  useRefetchOnFocus(refetchVideos);

  const isStudioLive = useVideoLiveStore((s) => s.isLive);

  const liveVideos = videoPages?.pages[0]?.live ?? [];
  const isYoutubeChannelLive = liveVideos.length > 0;
  const liveIds = new Set(liveVideos.map((v) => v.videoId));
  const recentVideos = (videoPages?.pages.flatMap((p) => p.videos) ?? []).filter(
    (v) => !liveIds.has(v.videoId)
  );
  const allVideos: (YoutubeVideoDto & { isLive: boolean })[] = [
    ...liveVideos.map((v) => ({ ...v, isLive: true })),
    ...recentVideos.map((v) => ({ ...v, isLive: false })),
  ];

  const isSearching = searchQuery.trim().length > 1;

  const openVideo = (video: YoutubeVideoDto) => {
    navigation.navigate('YoutubeVideo', { videoId: video.videoId, title: video.title });
  };

  return (
    <SafeAreaView style={styles.flex}>
      <View style={styles.header}>
        <Text style={styles.screenTitle}>Discover</Text>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color={COLORS.outline} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search news, topics..."
            placeholderTextColor={COLORS.outline}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>
      </View>

      <FlatList
        data={isSearching ? results ?? [] : []}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          isSearching ? (
            isLoading ? (
              <ActivityIndicator color={COLORS.secondary} style={{ marginTop: SPACING.xl }} />
            ) : isError ? (
              <Text style={styles.emptyText}>Couldn't search right now. Try again shortly.</Text>
            ) : (
              <Text style={styles.emptyText}>No results for "{searchQuery}"</Text>
            )
          ) : (
            <View style={{ gap: SPACING.lg }}>
              <BannerAdSlot />

              {/* --- Watch Live ---
                  Only rendered when something is actually live - previously
                  this card showed unconditionally, and tapping it when
                  nothing was live landed on a dead-end "Nothing live right
                  now" message. isStudioLive is the native stream
                  (LiveVideoScreen's own signal, shared via videoLiveStore);
                  isYoutubeChannelLive is the already-fetched YouTube
                  live-video signal this screen uses for its own YouTube
                  section below - no new data source needed for either. */}
              {(isStudioLive || isYoutubeChannelLive) && (
                <Pressable
                  style={styles.liveCard}
                  onPress={() =>
                    isStudioLive
                      ? navigation.navigate('LiveVideo')
                      : openVideo(liveVideos[0])
                  }
                >
                  <View style={styles.liveCardIcon}>
                    <Ionicons name="videocam" size={22} color="#fff" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.liveCardTitle}>Watch Live</Text>
                    <Text style={styles.liveCardSubtitle}>
                      {isStudioLive
                        ? "Tap to watch the studio's live video broadcast"
                        : 'Tap to watch the live stream on YouTube'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color={COLORS.onSurfaceVariant} />
                </Pressable>
              )}

              {/* --- YouTube --- */}
              <View style={{ gap: SPACING.sm }}>
                <Text style={styles.sectionTitle}>YouTube</Text>
                {videosLoading ? (
                  <ActivityIndicator color={COLORS.secondary} />
                ) : allVideos.length === 0 ? (
                  <Text style={styles.emptyText}>No videos available right now.</Text>
                ) : (
                  <FlatList
                    horizontal
                    data={allVideos}
                    keyExtractor={(item) => item.videoId}
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.videoRow}
                    onEndReached={() => {
                      if (hasNextPage && !isFetchingNextPage) fetchNextPage();
                    }}
                    onEndReachedThreshold={0.5}
                    ListFooterComponent={
                      isFetchingNextPage ? (
                        <ActivityIndicator color={COLORS.secondary} style={{ marginHorizontal: SPACING.md }} />
                      ) : null
                    }
                    renderItem={({ item }) => (
                      <Pressable style={styles.videoCard} onPress={() => openVideo(item)}>
                        <View>
                          <Image source={{ uri: item.thumbnail }} style={styles.videoThumb} />
                          {item.isLive && (
                            <View style={styles.liveBadge}>
                              <Text style={styles.liveBadgeText}>LIVE</Text>
                            </View>
                          )}
                          <View style={styles.playOverlay}>
                            <Ionicons name="play-circle" size={36} color="#fff" />
                          </View>
                        </View>
                        <Text style={styles.videoTitle} numberOfLines={2}>
                          {item.title}
                        </Text>
                      </Pressable>
                    )}
                  />
                )}
              </View>

              {/* --- Facebook --- */}
              <SocialSection
                icon="logo-facebook"
                title="Facebook"
                message="Follow us on Facebook for more updates."
                actionLabel="Follow us on Facebook"
                onPress={() =>
                  Linking.openURL(FACEBOOK_URL).catch(() =>
                    Alert.alert('Could not open link', 'Please check your internet connection and try again.')
                  )
                }
              />

              {/* --- TikTok --- */}
              <SocialSection
                icon="logo-tiktok"
                title="TikTok"
                message="Our TikTok content is coming soon."
              />

              {/* --- Instagram --- */}
              <SocialSection
                icon="logo-instagram"
                title="Instagram"
                message="Follow us on Instagram for more updates."
                actionLabel="Follow us on Instagram"
                onPress={() =>
                  Linking.openURL(INSTAGRAM_URL).catch(() =>
                    Alert.alert('Could not open link', 'Please check your internet connection and try again.')
                  )
                }
              />
            </View>
          )
        }
        renderItem={({ item }) => (
          <View style={styles.resultCard}>
            <Text style={styles.resultCategory}>{item.category.toUpperCase()}</Text>
            <Text style={styles.resultTitle}>{item.title}</Text>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

function SocialSection({
  icon,
  title,
  message,
  actionLabel,
  onPress,
}: {
  icon: string;
  title: string;
  message: string;
  actionLabel?: string;
  onPress?: () => void;
}) {
  return (
    <View style={{ gap: SPACING.sm }}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.socialCard}>
        <Ionicons name={icon as any} size={28} color={COLORS.secondary} />
        <Text style={styles.socialMessage}>{message}</Text>
        {actionLabel && onPress && (
          <Pressable style={styles.socialButton} onPress={onPress}>
            <Text style={styles.socialButtonText}>{actionLabel}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.surface },
  header: { padding: SPACING.md, gap: SPACING.md },
  screenTitle: { fontSize: 28, fontWeight: '700', color: COLORS.onSurface },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
  },
  searchInput: { flex: 1, fontSize: 15, color: COLORS.onSurface },
  listContent: { padding: SPACING.md, gap: SPACING.md },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: COLORS.onSurface },
  liveCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
  },
  liveCardIcon: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.error,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveCardTitle: { fontSize: 15, fontWeight: '700', color: COLORS.onSurface },
  liveCardSubtitle: { fontSize: 12, color: COLORS.onSurfaceVariant, marginTop: 2 },
  videoRow: { gap: SPACING.sm },
  videoCard: { width: 160 },
  videoThumb: { width: 160, height: 96, borderRadius: RADIUS.md, backgroundColor: COLORS.surfaceContainer },
  liveBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: COLORS.error,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: RADIUS.pill,
  },
  liveBadgeText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  playOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoTitle: { fontSize: 12, fontWeight: '600', color: COLORS.onSurface, marginTop: 6 },
  socialCard: {
    backgroundColor: COLORS.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    alignItems: 'center',
    gap: 8,
  },
  socialMessage: { fontSize: 13, color: COLORS.onSurfaceVariant, textAlign: 'center' },
  socialButton: {
    backgroundColor: COLORS.secondary,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: RADIUS.pill,
    marginTop: 4,
  },
  socialButtonText: { color: COLORS.onSecondary, fontWeight: '700', fontSize: 13 },
  resultCard: {
    backgroundColor: COLORS.surfaceContainerLowest,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
  },
  resultCategory: { fontSize: 11, fontWeight: '700', color: COLORS.secondary, marginBottom: 4 },
  resultTitle: { fontSize: 15, fontWeight: '600', color: COLORS.onSurface },
  emptyText: { textAlign: 'center', color: COLORS.onSurfaceVariant, marginTop: SPACING.md },
});
