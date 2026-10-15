/**
 * Shared with YoutubeVideoScreen.tsx and LiveVideoScreen.tsx - loading a
 * bare `youtube.com/embed/<id>` URL as a WebView's top-level page (rather
 * than as an <iframe> inside an actual HTML document) gives YouTube's
 * player no valid page origin to check against, which YouTube's player
 * rejects with "Error 153: Video player configuration error." Using the
 * real IFrame Player API inside a local HTML document (with a same-site
 * `origin` and a JS onError hook) fixes that and lets callers detect the
 * small number of videos that genuinely can't be embedded (uploader
 * disabled it) so they can offer a working fallback instead of a dead
 * player.
 */
export function buildYoutubeEmbedHtml(videoId: string, startSeconds = 0): string {
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
        <style>
          html, body { margin: 0; padding: 0; background: #000; height: 100%; }
          #player { position: absolute; top: 0; left: 0; width: 100%; height: 100%; }
        </style>
      </head>
      <body>
        <div id="player"></div>
        <script>
          var tag = document.createElement('script');
          tag.src = "https://www.youtube.com/iframe_api";
          document.getElementsByTagName('script')[0].parentNode.insertBefore(tag, document.getElementsByTagName('script')[0]);

          function onYouTubeIframeAPIReady() {
            new YT.Player('player', {
              videoId: '${videoId}',
              playerVars: { autoplay: 1, playsinline: 1, start: ${Math.max(0, Math.floor(startSeconds))}, origin: 'https://ghanatalksradio.com' },
              events: {
                onError: function (e) {
                  window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'error', code: e.data }));
                }
              }
            });
          }
        </script>
      </body>
    </html>
  `;
}

// Error codes the YouTube IFrame Player API reports via onError - 101/150
// mean the video's owner has disabled embedding for it (nothing fixable
// client-side), 100 means it's been removed/is private, 2 is a bad
// parameter, 5 is an HTML5 player error. Any of these means "fall back to
// opening it directly on YouTube" rather than showing a dead player.
export const YOUTUBE_UNPLAYABLE_ERROR_CODES = new Set([2, 5, 100, 101, 150]);
