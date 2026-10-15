#import "SceneDelegate.h"
#import "AppDelegate.h"
#import <React/RCTLinkingManager.h>
#import <RCTRootViewFactory.h>
#import <RCTUIConfiguratorProtocol.h>

/**
 * The iOS 27 SDK hard-requires UIScene adoption to launch at all (UIKit's
 * own "UIScene life cycle is required for apps built with this SDK" fatal
 * error at startup, stuck on the launch screen forever) - see
 * UIApplicationSceneManifest in Info.plist, which points at this class.
 * React Native 0.81's own RCTAppDelegate has no scene support yet -
 * `loadReactNativeWindow` (RCTAppDelegate.mm) builds a plain
 * `[UIScreen mainScreen].bounds` UIWindow that's never attached to any
 * UIWindowScene, which (once a scene manifest exists at all, per Apple's
 * own migration notes) turns the crash into a silent blank screen instead
 * of fixing anything - the window has to actually be built from the real
 * UIWindowScene UIKit hands us here. AppDelegate sets
 * `automaticallyLoadReactNativeWindow = NO` so it never also tries to
 * build its own (scene-less) window - this class does that instead, by
 * calling the same `createRootViewController`/`setRootView:toRootViewController:`
 * RCTUIConfiguratorProtocol methods RCTAppDelegate would have called
 * itself, just anchored to `windowScene`.
 */
@implementation SceneDelegate

- (void)scene:(UIScene *)scene
    willConnectToSession:(UISceneSession *)session
                 options:(UISceneConnectionOptions *)connectionOptions
{
  if (![scene isKindOfClass:[UIWindowScene class]]) {
    return;
  }
  UIWindowScene *windowScene = (UIWindowScene *)scene;

  AppDelegate *appDelegate = (AppDelegate *)UIApplication.sharedApplication.delegate;

  UIView *rootView = [appDelegate.rootViewFactory viewWithModuleName:appDelegate.moduleName
                                                    initialProperties:appDelegate.initialProps
                                                        launchOptions:nil];

  self.window = [[UIWindow alloc] initWithWindowScene:windowScene];
  UIViewController *rootViewController = [appDelegate createRootViewController];
  [appDelegate setRootView:rootView toRootViewController:rootViewController];
  self.window.rootViewController = rootViewController;
  appDelegate.window = self.window;
  [self.window makeKeyAndVisible];
}

// Universal Links (see GhanaTalksRadio.entitlements' associated domains) -
// once a scene manifest exists, iOS delivers these to the scene delegate
// rather than the app delegate's own continueUserActivity: (which stays in
// AppDelegate.mm too, harmlessly unused, as a pre-scene-adoption fallback).
- (void)scene:(UIScene *)scene continueUserActivity:(NSUserActivity *)userActivity
{
  [RCTLinkingManager application:UIApplication.sharedApplication
             continueUserActivity:userActivity
               restorationHandler:^(NSArray<id<UIUserActivityRestoring>> *_Nullable restorableObjects) {
               }];
}

@end
