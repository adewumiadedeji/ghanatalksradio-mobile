import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, StyleSheet, Pressable, Alert, ActivityIndicator, Switch, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, SPACING, RADIUS } from '../theme/colors';
import { SecondaryButton } from '../components/UI';
import { GuestGate } from '../components/GuestGate';
import { ArticleDetailModal } from '../components/ArticleDetailModal';
import { useUserStore } from '../store/userStore';
import { useBookmarkedArticles } from '../services/queries';
import { useMyRaffleEntries } from '../services/raffleQueries';
import { isPromotionsEnabled, setPromotionsEnabled } from '../services/pushNotifications';
import { Article } from '../types';

const SUPPORT_PHONE = '+233202544614';
const SUPPORT_EMAIL = 'contact@ghanatalksradio.com';

function handleContactSupport() {
  Alert.alert('Contact GhanaTalksRadio Support', `Phone: ${SUPPORT_PHONE}\nEmail: ${SUPPORT_EMAIL}`, [
    { text: 'Call', onPress: () => Linking.openURL(`tel:${SUPPORT_PHONE}`).catch(() => {}) },
    { text: 'Email', onPress: () => Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => {}) },
    { text: 'Close', style: 'cancel' },
  ]);
}

export default function ProfileScreen({ navigation }: any) {
  const user = useUserStore((s) => s.user);
  const logout = useUserStore((s) => s.logout);
  const deleteAccount = useUserStore((s) => s.deleteAccount);
  const toggleBookmark = useUserStore((s) => s.toggleBookmark);
  const {
    data: bookmarkedArticles,
    isLoading: bookmarksLoading,
    isError: bookmarksError,
  } = useBookmarkedArticles(user?.bookmarkedArticleIds ?? []);
  const { data: raffleEntries } = useMyRaffleEntries(user?.token ?? null);

  const [activeArticle, setActiveArticle] = useState<Article | null>(null);
  // Likes are a local, cosmetic-only counter (same as NewsScreen.tsx) - there's
  // no WordPress likes/comments endpoint to persist them to.
  const [localLikes, setLocalLikes] = useState<Record<string, number>>({});
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  // Device-level FCM topic preference, not account data - see
  // pushNotifications.ts's docblock. Starts true (matches the default
  // subscribed-until-opted-out behavior) and is corrected from
  // AsyncStorage once read, avoiding a flash of the wrong state on a
  // device that already opted out.
  const [promotionsEnabled, setPromotionsEnabledState] = useState(true);

  useEffect(() => {
    isPromotionsEnabled().then(setPromotionsEnabledState);
  }, []);

  const handleTogglePromotions = (value: boolean) => {
    setPromotionsEnabledState(value);
    setPromotionsEnabled(value).catch(() => {
      // Revert the switch if the AsyncStorage write itself failed (the
      // topic (un)subscribe call already fails soft on its own - see
      // setPromotionsEnabled).
      setPromotionsEnabledState(!value);
    });
  };

  if (!user) {
    return (
      <SafeAreaView style={styles.flex}>
        <GuestGate
          icon="person"
          title="Sign In to Your Profile"
          message="Create a free account to save articles, track your points, and manage your raffle entries."
          onSignIn={() => navigation.navigate('AuthModal', { screen: 'Login', source: 'profile_tab' })}
          onSignUp={() => navigation.navigate('AuthModal', { screen: 'SignUp', source: 'profile_tab' })}
        />
        <SecondaryButton
          title="Contact Support"
          onPress={handleContactSupport}
          style={styles.guestContactButton}
        />
      </SafeAreaView>
    );
  }

  const handleLogout = () => {
    Alert.alert('Log out?', 'You can sign back in any time.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log Out', style: 'destructive', onPress: logout },
    ]);
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete your account?',
      'This permanently deletes your account, saved articles, and raffle history. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setIsDeletingAccount(true);
            try {
              await deleteAccount();
            } catch (e) {
              Alert.alert(
                "Couldn't delete account",
                e instanceof Error ? e.message : 'Please try again.'
              );
            } finally {
              setIsDeletingAccount(false);
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.flex}>
      <FlatList
        data={bookmarkedArticles ?? []}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View style={{ gap: SPACING.md, marginBottom: SPACING.lg }}>
            <Text style={styles.screenTitle}>Profile</Text>

            <View style={styles.profileCard}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{user.name.charAt(0).toUpperCase()}</Text>
              </View>
              <Text style={styles.name}>{user.name}</Text>
              <Text style={styles.email}>{user.email}</Text>

              <View style={styles.statsRow}>
                <View style={styles.statBox}>
                  <Text style={styles.statValue}>{user.points}</Text>
                  <Text style={styles.statLabel}>Points</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statValue}>{user.bookmarkedArticleIds.length}</Text>
                  <Text style={styles.statLabel}>Saved</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statValue}>{raffleEntries?.length ?? 0}</Text>
                  <Text style={styles.statLabel}>Entries</Text>
                </View>
              </View>

              <SecondaryButton
                title="Wallet"
                onPress={() => navigation.navigate('Wallet')}
                style={{ marginTop: SPACING.md }}
              />
              <SecondaryButton
                title="Change Password"
                onPress={() => navigation.navigate('ChangePassword')}
                style={{ marginTop: SPACING.sm }}
              />
              <SecondaryButton title="Log Out" onPress={handleLogout} style={{ marginTop: SPACING.sm }} />
              <SecondaryButton
                title="Contact Support"
                onPress={handleContactSupport}
                style={{ marginTop: SPACING.sm }}
              />
              <SecondaryButton
                title="Delete My Account"
                onPress={handleDeleteAccount}
                loading={isDeletingAccount}
                style={{ marginTop: SPACING.sm, borderColor: COLORS.error }}
                textStyle={{ color: COLORS.error }}
              />
            </View>

            <View style={styles.settingsCard}>
              <View style={styles.settingsRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.settingsLabel}>Promotional notifications</Text>
                  <Text style={styles.settingsHint}>
                    Occasional pushes from advertisers. Turning this off won't affect live-show
                    alerts.
                  </Text>
                </View>
                <Switch
                  value={promotionsEnabled}
                  onValueChange={handleTogglePromotions}
                  trackColor={{ false: COLORS.outlineVariant, true: COLORS.secondary }}
                />
              </View>
            </View>

            <Text style={styles.sectionTitle}>Saved Articles</Text>
          </View>
        }
        ListEmptyComponent={
          bookmarksLoading ? (
            <ActivityIndicator color={COLORS.secondary} style={{ marginTop: SPACING.lg }} />
          ) : bookmarksError ? (
            <Text style={styles.emptyText}>Couldn't load saved articles right now.</Text>
          ) : (
            <Text style={styles.emptyText}>No saved articles yet — tap the bookmark icon on any article.</Text>
          )
        }
        renderItem={({ item }) => (
          <Pressable style={styles.bookmarkCard} onPress={() => setActiveArticle(item)}>
            <Text style={styles.bookmarkCategory}>{item.category.toUpperCase()}</Text>
            <Text style={styles.bookmarkTitle} numberOfLines={2}>
              {item.title}
            </Text>
          </Pressable>
        )}
      />

      <ArticleDetailModal
        article={activeArticle}
        likeCount={activeArticle ? activeArticle.likes + (localLikes[activeArticle.id] ?? 0) : 0}
        isBookmarked={!!activeArticle && !!user.bookmarkedArticleIds.includes(activeArticle.id)}
        onClose={() => setActiveArticle(null)}
        onLike={() =>
          activeArticle &&
          setLocalLikes((prev) => ({
            ...prev,
            [activeArticle.id]: (prev[activeArticle.id] ?? 0) + 1,
          }))
        }
        onBookmark={() => activeArticle && toggleBookmark(activeArticle.id)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.surface },
  guestContactButton: { marginHorizontal: SPACING.xl, marginBottom: SPACING.xl, width: '83%' },
  listContent: { padding: SPACING.md },
  screenTitle: { fontSize: 28, fontWeight: '700', color: COLORS.onSurface },
  profileCard: {
    backgroundColor: COLORS.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: 6,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.secondaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  avatarText: { fontSize: 26, fontWeight: '700', color: COLORS.onSecondaryContainer },
  name: { fontSize: 20, fontWeight: '700', color: COLORS.onSurface },
  email: { fontSize: 13, color: COLORS.onSurfaceVariant },
  statsRow: { flexDirection: 'row', gap: SPACING.lg, marginTop: SPACING.md },
  statBox: { alignItems: 'center' },
  statValue: { fontSize: 20, fontWeight: '700', color: COLORS.onSurface },
  statLabel: { fontSize: 12, color: COLORS.onSurfaceVariant },
  settingsCard: {
    backgroundColor: COLORS.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
  },
  settingsRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  settingsLabel: { fontSize: 15, fontWeight: '600', color: COLORS.onSurface },
  settingsHint: { fontSize: 12, color: COLORS.onSurfaceVariant, marginTop: 2 },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: COLORS.onSurface },
  bookmarkCard: {
    backgroundColor: COLORS.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
  },
  bookmarkCategory: { fontSize: 11, fontWeight: '700', color: COLORS.secondary, marginBottom: 4 },
  bookmarkTitle: { fontSize: 15, fontWeight: '600', color: COLORS.onSurface },
  emptyText: { color: COLORS.onSurfaceVariant, fontSize: 13, textAlign: 'center', marginTop: SPACING.lg },
});
