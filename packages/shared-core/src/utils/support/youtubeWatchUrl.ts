/** The page on YouTube that plays a video, for a phone that shows the link rather than embedding it. */
export function youtubeWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}
