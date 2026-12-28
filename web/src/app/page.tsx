import Link from "next/link";
import { MAX_SOURCE_MINUTES, RENDER_CREDITS } from "@clipforge/shared";
import { HeroExample } from "@/components/hero-example";
import { Logo } from "@/components/logo";
import { buttonVariants } from "@/components/ui/button";

const STEPS = [
  { title: "Upload the long version", text: `Podcasts, interviews, streams: up to ${MAX_SOURCE_MINUTES / 60} hours per video. Your file stays private to your account.` },
  { title: "Read what was said", text: "You get a transcript with a time for every word, and a list of moments that hold up on their own, each with the reason it was picked." },
  { title: "Trim, caption, download", text: "Move the start and end, choose the framing, fix a word in the captions, then render a 1080×1920 MP4." },
];

const DETAILS = [
  ["Clips you can trace", "Every suggestion points to exact lines in your transcript. If a quote isn't in the video, the clip is thrown out."],
  ["Three caption looks", "Bold, word-by-word highlight, or clean. Edit the text before you render, and take the SRT file with you."],
  ["Two ways to frame", "Fill the vertical frame and choose which side to show, or keep the whole picture over a blurred background."],
  ["Post text included", "A title, hook, description and hashtags for each clip, ready to edit."],
];

export default function LandingPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8">
      <header className="flex h-16 items-center justify-between">
        <Logo />
        <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
          <Link href="/login" className={buttonVariants({ variant: "ghost", size: "sm" })}>Log in</Link>
          <Link href="/signup" className={buttonVariants({ variant: "secondary", size: "sm" })}>Sign up</Link>
        </nav>
      </header>

      <main>
        <section className="grid gap-10 pt-12 pb-20 sm:pt-20 lg:grid-cols-[5fr_6fr] lg:items-center lg:gap-14">
          <div>
            <h1 className="text-4xl leading-[1.08] font-semibold tracking-tight sm:text-5xl">The best minute of your video is buried in hour two</h1>
            <p className="mt-5 max-w-prose text-lg text-muted-foreground">
              ClipForge AI transcribes long videos, finds the moments that stand on their own, and renders them as vertical clips with captions for TikTok, Reels and Shorts.
            </p>
            <div className="mt-8">
              <Link href="/signup" className={buttonVariants({ size: "lg" })}>Upload your first video</Link>
            </div>
          </div>
          <HeroExample />
        </section>

        <section aria-labelledby="how" className="border-t py-16">
          <h2 id="how" className="text-2xl font-semibold tracking-tight">From one long file to a folder of clips</h2>
          <ol className="mt-8 grid gap-8 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <span className="font-mono text-primary">{i + 1}</span>
                <h3 className="mt-2 font-semibold">{s.title}</h3>
                <p className="mt-2 text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="details" className="border-t py-16">
          <h2 id="details" className="text-2xl font-semibold tracking-tight">You keep the final cut</h2>
          <dl className="mt-8 grid gap-x-12 gap-y-8 md:grid-cols-2">
            {DETAILS.map(([term, text]) => (
              <div key={term}>
                <dt className="font-semibold">{term}</dt>
                <dd className="mt-1.5 text-muted-foreground">{text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="start" className="mb-20 grid gap-6 rounded-lg border bg-card p-6 sm:p-10 md:grid-cols-[1fr_auto] md:items-center">
          <div>
            <h2 id="start" className="text-2xl font-semibold tracking-tight">New accounts start with 60 credits</h2>
            <p className="mt-2 max-w-prose text-muted-foreground">
              A minute of video costs one credit to analyze, and a rendered clip costs {RENDER_CREDITS}. If a step fails, its credits come back.
            </p>
          </div>
          <Link href="/signup" className={buttonVariants({ size: "lg" })}>Create an account</Link>
        </section>
      </main>
      <footer className="border-t py-8 text-sm text-muted-foreground">ClipForge AI. Only upload videos you own or have permission to use.</footer>
    </div>
  );
}
