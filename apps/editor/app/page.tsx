import type { Viewport } from "next";
import Link from "next/link";
import { buttonClassName } from "@/lib/litt-button-classes";
import { LandingHero } from "@/components/LandingHero";
import { LANDING_LOOKS } from "@/lib/landing-looks";

// The landing is the piece the editor opens on, running over the whole view,
// with the words in the quiet part of its wall. A screen without room beside
// the opening (`over:` in globals.css) gives the piece the top and sets the
// words under it, on black: text is never set over the light. The piece is the view's accent, so the button is a neutral
// one, and nothing is above 18px.

const REPO = "https://github.com/litterthanlit/wavr";

// litt's dark --litt-canvas (lib/litt/tokens.css), in either system theme.
export const viewport: Viewport = { themeColor: "#0a0908", colorScheme: "dark" };

const link =
  "rounded-litt-control text-litt-fg-muted underline-offset-4 transition-colors duration-(--litt-dur-instant) ease-litt " +
  "hover:text-litt-fg hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-litt-focus " +
  "pointer-coarse:inline-flex pointer-coarse:h-litt-control-md pointer-coarse:items-center";

export default function LandingPage() {
  return (
    <main
      data-theme="dark"
      className="relative flex min-h-dvh flex-col bg-litt-canvas text-litt-fg over:h-dvh over:min-h-[36rem] over:justify-end"
    >
      <div className="relative h-[56dvh] min-h-72 overflow-hidden mask-b-from-86% over:absolute over:inset-0 over:h-auto over:mask-none">
        <LandingHero
          preset="aperture"
          poster="/landing/aperture.webp"
          alt="Aperture: a tall opening of blue and lilac light, warm at its edges, in a slate wall"
        />
      </div>

      <Link
        href="/"
        className="absolute top-[calc(var(--litt-gutter)/2+env(safe-area-inset-top,0px))] left-(--litt-gutter) flex h-litt-control-md items-center rounded-litt-control text-litt-body font-litt-title focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-litt-focus"
      >
        Wavr
      </Link>

      <div className="relative grid gap-8 px-(--litt-gutter) pt-6 pb-[calc(var(--litt-gutter)+env(safe-area-inset-bottom,0px))] over:pointer-events-none over:grid-cols-[minmax(0,min(27vw,24rem))_1fr] over:items-end over:pt-0 over:*:pointer-events-auto">
        <div className="grid justify-items-start gap-8">
          <div className="grid gap-2">
            <h1 className="text-litt-display text-balance">Light that moves, made in your browser.</h1>
            <p className="max-w-[48ch] text-litt-reading text-litt-fg-muted">
              Shape a piece of light, set how it moves and how it answers your hand, then keep it as a picture, a video
              or an embed.
            </p>
          </div>
          <Link href="/editor" className={buttonClassName({ variant: "secondary", size: "lg" })}>
            <span className="litt-trim">Open the editor</span>
          </Link>
        </div>

        <div className="grid gap-x-6 gap-y-2 text-litt-small over:justify-items-end">
          <nav aria-label="Pieces to start with" className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <span className="text-litt-fg-muted">Or start with</span>
            {LANDING_LOOKS.map((look) => (
              <Link key={look.id} href={`/editor?preset=${look.id}`} className={link}>
                {look.name}
              </Link>
            ))}
          </nav>
          <p className="flex flex-wrap items-center gap-x-5 gap-y-1 text-litt-fg-subtle">
            Nothing is uploaded.
            <a href={REPO} className={link}>
              Source on GitHub
            </a>
          </p>
        </div>
      </div>
    </main>
  );
}
