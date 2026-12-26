import type { LinkingOptions } from '@react-navigation/native';

/**
 * React Navigation's URL-to-screen routing - distinct from (and on top of)
 * the OS-level Universal Links (iOS)/App Links (Android) verification already
 * configured via AppLinksController in ghanatalksradio-laravel-web
 * (apple-app-site-association/assetlinks.json, covering the whole
 * https://ghanatalksradio.com/* site). That OS-level config is what lets a
 * real https:// link open this app at all instead of a browser; this config
 * is what tells React Navigation WHICH screen, and which item on it, once it
 * does.
 *
 * Every path below mirrors a real page on the website (routes/web.php in
 * ghanatalksradio-laravel-web), so a link shared from the website, an email
 * or a push opens the same thing in the app that it shows in a browser:
 *
 *   /predictions/{slug}            Predictions, that game open
 *   /quizzes/{slug}                Quizzes, that quiz open
 *   /raffle/{slug}                 Raffle, that raffle's details open
 *   /post/{slug}                   News, that article open
 *   /podcast/{show}/{episode}      Podcast tab, that episode
 *   /jobs/{provider}/{reference}   that job
 *
 * `slug` is optional on the engagement screens so the bare list pages
 * (/predictions, /raffle, /quizzes) still open the list. A path that isn't
 * listed here opens the app on its default tab - there is no screen for it.
 *
 * Kept in its own file (pure data, no React/native imports) so
 * __tests__/linking.test.ts can run real paths through React Navigation's
 * own matcher.
 */
export const linking: LinkingOptions<any> = {
  prefixes: ['https://ghanatalksradio.com', 'https://www.ghanatalksradio.com'],
  config: {
    screens: {
      Main: {
        screens: {
          News: 'post/:slug',
          Podcast: {
            initialRouteName: 'PodcastList',
            screens: {
              PodcastList: 'podcast',
              PodcastShow: 'podcast/:showSlug',
              PodcastEpisodeDetail: 'podcast/:showSlug/:episodeSlug',
            },
          },
        },
      },
      Predictions: 'predictions/:slug?',
      Quizzes: 'quizzes/:slug?',
      Raffle: 'raffle/:slug?',
      Leaderboard: 'leaderboard',
      Surveys: 'surveys',
      SurveyList: 'surveys/:platformCode',
      SurveyTake: 'surveys/native/:surveyId',
      Jobs: 'jobs',
      JobDetail: 'jobs/:provider/:reference',
    },
  },
};
