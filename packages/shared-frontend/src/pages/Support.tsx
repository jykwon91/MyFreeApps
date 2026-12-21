import { SUPPORT_LINKS, SUPPORT_MESSAGES } from "@platform/core/constants/support";
import { Link } from "react-router-dom";
import Button from "../components/ui/Button";
import YouTubeEmbed from "../components/embed/YouTubeEmbed";
import KofiButton from "../components/widgets/KofiButton";
import TransparencyWidget from "../components/widgets/TransparencyWidget";

interface Props {
  /** Host app name, used in the "← Back to {appName}" link, e.g. "MyBookkeeper". */
  appName: string;
  /** Where the back link points. Defaults to the app root. */
  homePath?: string;
  /**
   * The Ko-fi donate URL; defaults to `SUPPORT_LINKS.kofiUrl`. When empty, the donate button renders disabled
   * ("Donations coming soon") — set `SUPPORT_LINKS.kofiUrl` once.
   */
  kofiUrl?: string;
  /** Unlisted YouTube video ID for the inspiration video. Omit to show a "coming soon" placeholder. */
  youtubeVideoId?: string;
  /**
   * Render the live cost-transparency widget. Default true. Set false for an app
   * that can't read the shared transparency object — e.g. MyGamingAssistant serves
   * from Cloudflare R2, not the shared MinIO, so it never sees the shared object.
   * The donation CTA, story, and video still render.
   */
  showTransparency?: boolean;
}

/**
 * Public "Support" page shared across every MyFreeApps app: the maker's story,
 * an inspiration video, a live cost-transparency widget, and a single Ko-fi
 * donate CTA. Renders as a standalone page (no auth, no app shell) so logged-out
 * visitors can reach it. Content is platform-wide and identical across apps;
 * only the back-link target differs per app.
 */
export default function Support({
  appName,
  homePath = "/",
  kofiUrl = SUPPORT_LINKS.kofiUrl,
  youtubeVideoId = SUPPORT_LINKS.youtubeVideoId,
  showTransparency = true,
}: Props) {
  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-3xl mx-auto px-6 py-12">
        <div className="mb-8">
          <Link to={homePath} className="text-sm text-muted-foreground hover:underline">
            ← Back to {appName}
          </Link>
        </div>

        <h1 className="text-3xl font-bold mb-8">{SUPPORT_MESSAGES.heading}</h1>

        <div className="space-y-10">
          <section>
            <h2 className="sr-only">{SUPPORT_MESSAGES.storyHeading}</h2>
            <YouTubeEmbed videoId={youtubeVideoId} title={SUPPORT_MESSAGES.videoTitle} />
          </section>

          {showTransparency && (
            <section>
              <TransparencyWidget />
            </section>
          )}

          <section className="flex flex-col items-center gap-3 text-center">
            <h2 className="sr-only">{SUPPORT_MESSAGES.donateHeading}</h2>
            <p className="text-sm text-muted-foreground">
              {SUPPORT_MESSAGES.donateBlurb}
            </p>
            {kofiUrl ? (
              <>
                <KofiButton url={kofiUrl} />
                <p className="text-xs text-muted-foreground">
                  {SUPPORT_MESSAGES.donateNote}
                </p>
              </>
            ) : (
              <>
                <Button variant="primary" disabled>
                  {SUPPORT_MESSAGES.donateLabel}
                </Button>
                <p className="text-xs text-muted-foreground">{SUPPORT_MESSAGES.donateComingSoon}</p>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
