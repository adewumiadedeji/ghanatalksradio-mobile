import React, { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { View, ActivityIndicator, Linking } from 'react-native';

import { useUserStore } from '../store/userStore';
import { useRadioStore } from '../store/radioStore';
import { useVideoLiveStore } from '../store/videoLiveStore';
import { COLORS } from '../theme/colors';
import { MiniPlayer } from '../components/MiniPlayer';
import { LiveVideoBanner } from '../components/LiveVideoBanner';
import { navigationRef } from './navigationRef';

import LoginScreen from '../screens/LoginScreen';
import SignUpScreen from '../screens/SignUpScreen';
import NewsScreen from '../screens/NewsScreen';
import DiscoverScreen from '../screens/DiscoverScreen';
import RaffleScreen from '../screens/engagements/RaffleScreen';
import ProfileScreen from '../screens/ProfileScreen';
import PodcastStackNavigator from './PodcastStackNavigator';
import NowPlayingScreen from '../screens/NowPlayingScreen';
import RafflePaymentScreen from '../screens/engagements/RafflePaymentScreen';
import PasswordResetScreen from '../screens/PasswordResetScreen';
import ForgotPasswordScreen from '../screens/ForgotPasswordScreen';
import ConfirmResetPinScreen from '../screens/ConfirmResetPinScreen';
import ChangePasswordScreen from '../screens/ChangePasswordScreen';
import YoutubeVideoScreen from '../screens/YoutubeVideoScreen';
import LiveVideoScreen from '../screens/LiveVideoScreen';
import JobsScreen from '../screens/JobsScreen';
import JobDetailScreen from '../screens/JobDetailScreen';
import PredictionsScreen from '../screens/engagements/PredictionsScreen';
import LeaderboardScreen from '../screens/engagements/LeaderboardScreen';
import QuizzesScreen from '../screens/engagements/QuizzesScreen';
import SurveysScreen from '../screens/engagements/SurveysScreen';
import SurveyListScreen from '../screens/engagements/SurveyListScreen';
import SurveyTakeScreen from '../screens/engagements/SurveyTakeScreen';
import CpxSurveyListScreen from '../screens/engagements/CpxSurveyListScreen';
import CpxSurveyWebViewScreen from '../screens/engagements/CpxSurveyWebViewScreen';
import ReferralScreen from '../screens/engagements/ReferralScreen';
import { captureReferralFromClipboardOnce, captureReferralFromUrl } from '../utils/pendingReferral';
import { linking } from './linking';
import WalletScreen from '../screens/engagements/WalletScreen';
import CashOutScreen from '../screens/engagements/CashOutScreen';
import PollsScreen from '../screens/engagements/PollsScreen';
import EngagementScreen from '../screens/EngagementScreen';

const AuthStack = createNativeStackNavigator();
const RootStack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const TAB_ICONS: Record<string, string> = {
  News: 'newspaper',
  Discover: 'compass',
  Podcast: 'radio',
  Arena: 'trophy',
  Profile: 'person',
};

function MainTabs() {
  return (
    <View style={{ flex: 1 }}>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: COLORS.secondary,
          tabBarInactiveTintColor: COLORS.onSurfaceVariant,
          // Explicit height, no extra bottom inset - React Navigation's
          // default height auto-adds the safe-area bottom inset (~34pt on
          // notched devices) assuming the tab bar is the screen's true
          // bottom edge. It isn't here: MiniPlayer renders below it (see
          // MainTabs), so that auto-added inset was just dead space
          // between the tab icons and MiniPlayer. MiniPlayer now owns its
          // own safe-area padding instead, since it's the actual last
          // thing before the home indicator.
          tabBarStyle: { backgroundColor: COLORS.surfaceContainer, borderTopColor: COLORS.outlineVariant, height: 54 },
          tabBarIcon: ({ color, size }) => (
            <Ionicons name={TAB_ICONS[route.name]} size={size} color={color} />
          ),
        })}
      >
        <Tab.Screen name="News" component={NewsScreen} />
        <Tab.Screen name="Discover" component={DiscoverScreen} />
        <Tab.Screen name="Podcast" component={PodcastStackNavigator} />
        <Tab.Screen name="Arena" component={EngagementScreen} />
        <Tab.Screen name="Profile" component={ProfileScreen} />
      </Tab.Navigator>
      {/* Renders nothing unless the studio is actually live on video right
          now - sits above MiniPlayer so both are visible together when a
          video broadcast coincides with radio playback. */}
      <LiveVideoBanner />
      {/* Persistent mini-player sits above the tab bar */}
      <MiniPlayer />
    </View>
  );
}

// Presented as a modal from anywhere (Profile tab, Raffles gate, or a voluntary
// "Sign In" prompt on News) rather than gating app entry the way the original
// Stitch prototype did.
//
// `route.params.source` is a signup-attribution tag (e.g. "profile_tab",
// "news", "polls", "raffle") set by whichever screen opened this modal -
// forwarded here as `initialParams` on both Login and SignUp so it
// survives regardless of which one is the initial route, and so Login's
// own "Create an Account" link can read it back off its own route params
// and pass it along to SignUp (see LoginScreen). Ends up on the `users`
// row as `signup_source` - see Modules/Identity's AuthController::register()
// in the portal backend.
function AuthNavigator({ route }: any) {
  const initialRoute = route?.params?.screen ?? 'Login';
  const source = route?.params?.source;
  return (
    <AuthStack.Navigator initialRouteName={initialRoute} screenOptions={{ headerShown: false }}>
      <AuthStack.Screen name="Login" component={LoginScreen} initialParams={{ source }} />
      <AuthStack.Screen name="SignUp" component={SignUpScreen} initialParams={{ source }} />
      <AuthStack.Screen name="PasswordReset" component={PasswordResetScreen} />
      <AuthStack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
      <AuthStack.Screen name="ConfirmResetPin" component={ConfirmResetPinScreen} />
    </AuthStack.Navigator>
  );
}

export default function RootNavigator() {
  const hasHydrated = useUserStore((s) => s.hasHydrated);
  const initReconnectWatcher = useRadioStore((s) => s.initReconnectWatcher);
  const initAudioInterruptionWatcher = useRadioStore((s) => s.initAudioInterruptionWatcher);
  const initPlaybackStateWatcher = useRadioStore((s) => s.initPlaybackStateWatcher);
  const initKickWatcher = useRadioStore((s) => s.initKickWatcher);
  const initVideoLivePoll = useVideoLiveStore((s) => s.init);

  useEffect(() => {
    initReconnectWatcher();
    initAudioInterruptionWatcher();
    initPlaybackStateWatcher();
    initKickWatcher();
    initVideoLivePoll();
  }, [initReconnectWatcher, initAudioInterruptionWatcher, initPlaybackStateWatcher, initKickWatcher, initVideoLivePoll]);

  const hasUser = useUserStore((s) => !!s.user);

  // A shared https://ghanatalksradio.com/join/{CODE} link: the OS opens the
  // app straight from it (App Links / Universal Links, already configured
  // for the whole site) - remember the code until the member signs up. See
  // utils/pendingReferral.ts, which also covers the not-installed-yet case.
  useEffect(() => {
    Linking.getInitialURL().then((url) => captureReferralFromUrl(url)).catch(() => {});
    const subscription = Linking.addEventListener('url', ({ url }) => {
      captureReferralFromUrl(url);
    });

    return () => subscription.remove();
  }, []);

  // Fresh install from the website's /join page: its clipboard hand-off.
  // Only for someone with no account yet, and only once per install.
  useEffect(() => {
    if (hasHydrated && !hasUser) {
      captureReferralFromClipboardOnce();
    }
  }, [hasHydrated, hasUser]);

  if (!hasHydrated) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surface }}>
        <ActivityIndicator size="large" color={COLORS.secondary} />
      </View>
    );
  }

  return (
    <NavigationContainer ref={navigationRef} linking={linking}>
      <RootStack.Navigator screenOptions={{ headerShown: false }}>
        {/* Guests land here directly - News/Discover/Listen are open, Raffles/Profile gate individually */}
        <RootStack.Screen name="Main" component={MainTabs} />
        <RootStack.Screen
          name="NowPlaying"
          component={NowPlayingScreen}
          options={{ presentation: 'modal' }}
        />
        <RootStack.Screen
          name="AuthModal"
          component={AuthNavigator}
          options={{ presentation: 'modal' }}
        />
        <RootStack.Screen
          name="RafflePayment"
          component={RafflePaymentScreen}
          options={{ presentation: 'modal' }}
        />
        <RootStack.Screen
          name="ChangePassword"
          component={ChangePasswordScreen}
          options={{ presentation: 'modal' }}
        />
        <RootStack.Screen
          name="YoutubeVideo"
          component={YoutubeVideoScreen}
          options={{ presentation: 'modal' }}
        />
        <RootStack.Screen
          name="LiveVideo"
          component={LiveVideoScreen}
          options={{ presentation: 'modal' }}
        />
        <RootStack.Screen name="Raffle" component={RaffleScreen} />
        <RootStack.Screen name="Predictions" component={PredictionsScreen} />
        <RootStack.Screen name="Leaderboard" component={LeaderboardScreen} />
        <RootStack.Screen name="Quizzes" component={QuizzesScreen} />
        <RootStack.Screen name="Surveys" component={SurveysScreen} />
        <RootStack.Screen name="SurveyList" component={SurveyListScreen} />
        <RootStack.Screen name="SurveyTake" component={SurveyTakeScreen} />
        <RootStack.Screen name="CpxSurveyList" component={CpxSurveyListScreen} />
        <RootStack.Screen
          name="CpxSurveyWebView"
          component={CpxSurveyWebViewScreen}
          options={{ presentation: 'modal' }}
        />
        <RootStack.Screen name="Wallet" component={WalletScreen} />
        <RootStack.Screen name="Referral" component={ReferralScreen} />
        {/* A regular pushed screen, not a modal: it opens its own searchable bank list
            as a modal, and a modal on top of a modal is a poor experience. */}
        <RootStack.Screen name="CashOut" component={CashOutScreen} />
        <RootStack.Screen name="Polls" component={PollsScreen} />
        <RootStack.Screen name="Jobs" component={JobsScreen} />
        <RootStack.Screen name="JobDetail" component={JobDetailScreen} options={{ presentation: 'modal' }} />
      </RootStack.Navigator>
    </NavigationContainer>
  );
}
