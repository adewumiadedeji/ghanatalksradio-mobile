#import "AppDelegate.h"

#import <React/RCTBundleURLProvider.h>
#import <React/RCTLinkingManager.h>
#import <Firebase.h>
#import <AuthenticationServices/AuthenticationServices.h>
#import <SafariServices/SafariServices.h>
#import <FBSDKCoreKit/FBSDKCoreKit-Swift.h>

@implementation AppDelegate

- (BOOL)application:(UIApplication *)application didFinishLaunchingWithOptions:(NSDictionary *)launchOptions
{
  // Must run before anything touches the Firebase SDK (e.g.
  // @react-native-firebase/messaging in index.js, which runs as soon as
  // the JS bundle loads) - @react-native-firebase/app's auto-init swizzle
  // doesn't reliably win that race in every build configuration, and an
  // unconfigured default app throws "No Firebase App '[DEFAULT]' has been
  // created", which crashes JS load before AppRegistry.registerComponent
  // even runs. Explicit configure() is what Firebase's own iOS setup docs
  // recommend, and removes any dependency on swizzle timing.
  if ([FIRApp defaultApp] == nil) {
    [FIRApp configure];
  }

  self.moduleName = @"GhanaTalksRadio";
  // You can add your custom initial props in the dictionary below.
  // They will be passed down to the ViewController used by React Native.
  self.initialProps = @{};

  // The actual UIWindow is now built by SceneDelegate instead (see that
  // file's own comment) - the iOS 27 SDK hard-requires UIScene adoption to
  // launch at all, and RCTAppDelegate's own default window-loading path
  // (this flag left YES) builds a window from [UIScreen mainScreen].bounds
  // that's never attached to any UIWindowScene.
  self.automaticallyLoadReactNativeWindow = NO;

  [[FBSDKApplicationDelegate sharedInstance] application:application
                             didFinishLaunchingWithOptions:launchOptions];

  return [super application:application didFinishLaunchingWithOptions:launchOptions];
}

// Facebook Login's redirect back into the app (fb2143865586338392://...)
// lands here - without forwarding it to FBSDKApplicationDelegate, the
// native SDK never learns the login completed and LoginManager's promise
// hangs forever (exactly the "spinning, no error" symptom). Checked first
// and returns early on YES so RCTLinkingManager (ghanatalksradio.com
// custom-scheme deep links, if any are ever added) never intercepts a
// Facebook SSO callback and breaks it - see react-native-fbsdk-next's own
// setup docs for why the ordering matters.
- (BOOL)application:(UIApplication *)app
            openURL:(NSURL *)url
            options:(NSDictionary<UIApplicationOpenURLOptionsKey, id> *)options
{
  if ([[FBSDKApplicationDelegate sharedInstance] application:app openURL:url options:options]) {
    return YES;
  }

  return [RCTLinkingManager application:app openURL:url options:options];
}

// Universal Links land here (see GhanaTalksRadio.entitlements' associated
// domains) - forwards the tapped ghanatalksradio.com URL into React
// Native's Linking module so Linking.getInitialURL()/'url' event fire,
// same as they would for a custom-scheme link.
- (BOOL)application:(UIApplication *)application continueUserActivity:(NSUserActivity *)userActivity restorationHandler:(void (^)(NSArray<id<UIUserActivityRestoring>> *_Nullable))restorationHandler
{
  return [RCTLinkingManager application:application continueUserActivity:userActivity restorationHandler:restorationHandler];
}

- (NSURL *)sourceURLForBridge:(RCTBridge *)bridge
{
  return [self bundleURL];
}

- (NSURL *)bundleURL
{
#if DEBUG
  return [[RCTBundleURLProvider sharedSettings] jsBundleURLForBundleRoot:@"index"];
#else
  return [[NSBundle mainBundle] URLForResource:@"main" withExtension:@"jsbundle"];
#endif
}

@end
