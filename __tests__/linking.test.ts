import { getStateFromPath } from '@react-navigation/native';
import { linking } from '../src/navigation/linking';

// The path part of a https://ghanatalksradio.com/... link, run through React
// Navigation's own matcher with the app's real link config.
const resolve = (path: string) => getStateFromPath(path, linking.config as any);

const leaf = (state: any): { name: string; params?: any } => {
  let route = state.routes[state.routes.length - 1];
  while (route.state) route = route.state.routes[route.state.routes.length - 1];
  return { name: route.name, params: route.params };
};

describe('deep links open the exact item, not just the app', () => {
  it('opens one prediction game by its slug', () => {
    expect(leaf(resolve('/predictions/match-day-16-european-league-1vd1'))).toEqual({
      name: 'Predictions',
      params: { slug: 'match-day-16-european-league-1vd1' },
    });
  });

  it('opens one quiz and one raffle by slug', () => {
    expect(leaf(resolve('/quizzes/world-cup-quiz'))).toEqual({ name: 'Quizzes', params: { slug: 'world-cup-quiz' } });
    expect(leaf(resolve('/raffle/win-a-phone'))).toEqual({ name: 'Raffle', params: { slug: 'win-a-phone' } });
  });

  it('opens one news article on the News tab', () => {
    const state: any = resolve('/post/some-news-story');
    expect(state.routes[0].name).toBe('Main');
    expect(leaf(state)).toEqual({ name: 'News', params: { slug: 'some-news-story' } });
  });

  it('opens a podcast episode with the show list behind it, so Back works', () => {
    const state: any = resolve('/podcast/the-show/episode-12');
    const podcastStack = state.routes[0].state.routes[0].state;
    expect(podcastStack.routes.map((r: any) => r.name)).toEqual(['PodcastList', 'PodcastEpisodeDetail']);
    expect(leaf(state).params).toEqual({ showSlug: 'the-show', episodeSlug: 'episode-12' });
  });

  it('still opens the bare list pages and the survey links that already worked', () => {
    expect(leaf(resolve('/predictions')).name).toBe('Predictions');
    expect(leaf(resolve('/raffle')).name).toBe('Raffle');
    expect(leaf(resolve('/surveys/native/42'))).toEqual({ name: 'SurveyTake', params: { surveyId: '42' } });
    expect(leaf(resolve('/surveys/cpx'))).toEqual({ name: 'SurveyList', params: { platformCode: 'cpx' } });
  });

  it('leaves pages the app has no screen for on the default tab', () => {
    expect(resolve('/about-us')).toBeUndefined();
    expect(resolve('/join/ABCD1234')).toBeUndefined();
  });

  it('claims both the bare and www host', () => {
    expect(linking.prefixes).toEqual(['https://ghanatalksradio.com', 'https://www.ghanatalksradio.com']);
  });
});
