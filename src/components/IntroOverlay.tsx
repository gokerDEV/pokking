import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { PokkingLogo } from "./BrandLogos";

interface IntroOverlayProps {
  onStart: () => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
}

const INTRO_LINES = [
  'I\'m "goker".',
  "A few years ago, while I was sitting peacefully on my couch, the world began to fall apart.",
  "Driven by their insatiable appetites, they just couldn't resist poking everything.",
  'Back in Thrace, we call it "pırkalamak." Sounds a lot like the Finnish "perkele," doesn\'t it?',
  "Yep. They poke everything, and the whole world turns to PERKELE.",
];

const FULL_TEXT = INTRO_LINES.join("\n\n");

export function IntroOverlay({
  onStart,
  theme,
  onToggleTheme,
}: IntroOverlayProps) {
  const [charCount, setCharCount] = useState(0);
  const [accepted, setAccepted] = useState(false);
  const done = charCount >= FULL_TEXT.length;

  useEffect(() => {
    if (done) return;
    const ch = FULL_TEXT[charCount];
    const delay =
      ch === "\n" ? 240 : ch === "." || ch === "?" ? 160 : ch === "," ? 85 : 26;
    const id = window.setTimeout(() => setCharCount((c) => c + 1), delay);
    return () => window.clearTimeout(id);
  }, [charCount, done]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Enter" && accepted) {
        e.preventDefault();
        onStart();
      } else if ((e.code === "Escape" || e.code === "Space") && !done) {
        e.preventDefault();
        setCharCount(FULL_TEXT.length);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [accepted, done, onStart]);

  const visibleText = FULL_TEXT.slice(0, charCount);
  const paragraphs = visibleText.split("\n\n");

  return (
    <div
      onClick={() => {
        if (!done) setCharCount(FULL_TEXT.length);
      }}
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[var(--intro-bg)] text-[var(--intro-text)] transition-colors duration-300"
    >
      {/* Top Blueprint Strip inside Intro */}
      <div
        className="border-b"
        style={{ borderColor: "var(--intro-line)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="mx-auto flex w-[min(1240px,calc(100%-24px))] items-center justify-between border-x px-4 py-3.5 sm:px-6"
          style={{ borderColor: "var(--intro-line)" }}
        >
          <PokkingLogo
            className={`h-6 w-auto ${
              theme === "light" ? "fill-[#1c1917]" : "fill-[#fff8eb]"
            }`}
          />
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border transition hover:scale-105"
            style={{
              borderColor: "var(--intro-line)",
              backgroundColor:
                theme === "light"
                  ? "rgba(255, 248, 235, 0.22)"
                  : "rgba(255, 248, 235, 0.06)",
              color: theme === "light" ? "#1c1917" : "#fff8eb",
            }}
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Center Content */}
      <div
        className="mx-auto flex w-[min(1240px,calc(100%-24px))] flex-1 flex-col items-center justify-center border-x px-6 py-10"
        style={{ borderColor: "var(--intro-line)" }}
      >
        <div className="flex w-full max-w-5xl flex-col items-center justify-center gap-8 md:flex-row md:items-center md:gap-12">
          {/* Hero Character Illustration */}
          <div className="flex shrink-0 items-center justify-center">
            <img
              src="/hero.svg"
              alt="POKKING Hero raising a sword to save the world"
              width={260}
              height={315}
              className="h-auto w-40 select-none drop-shadow-[0_14px_28px_rgba(0,0,0,0.22)] sm:w-48 md:w-64 lg:w-72"
            />
          </div>

          <div className="w-full max-w-xl space-y-7">
          {/* Official POKKING Wordmark */}
          <div className="space-y-1.5">
            <PokkingLogo className="h-10 w-auto fill-[#fff8eb] sm:h-12" />
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.26em] text-[#fff8eb]/80">
              SAVE THE WORLD
            </p>
          </div>

          {/* Monospace Typewriter Monologue */}
          <div className="min-h-[215px] space-y-4 font-mono text-sm leading-relaxed sm:text-base">
            {paragraphs.map((p, idx) => (
              <p
                key={idx}
                className={
                  idx === 0 || idx === INTRO_LINES.length - 1
                    ? "font-semibold text-[#fff8eb]"
                    : "text-[var(--intro-text-muted)]"
                }
              >
                {p}
                {!done && idx === paragraphs.length - 1 && (
                  <span className="ml-0.5 inline-block h-4 w-2 animate-pulse bg-[#fff8eb] align-middle" />
                )}
              </p>
            ))}
          </div>

          {/* Disclaimer + 18+ Responsibility Checkbox RIGHT ABOVE Save the World */}
          <div
            onClick={(e) => e.stopPropagation()}
            className={`space-y-4 border-t pt-5 transition-opacity duration-500 ${
              done ? "opacity-100" : "opacity-80"
            }`}
            style={{ borderColor: "var(--intro-line)" }}
          >
            <p className="font-mono text-xs leading-relaxed text-[var(--intro-text-muted)]">
              DISCLAIMER: This game includes a lot of sarcasm. If you are not
              very, very open-minded, please DO NOT PLAY!
            </p>

            <label className="flex cursor-pointer items-start gap-2.5 text-left text-xs leading-relaxed text-[#fff8eb] select-none">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(e) => setAccepted(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-[#fff8eb]/60 bg-black/20 accent-[#fff8eb]"
              />
              <span>
                I am 18 or older, and I can manage my own intellectual and
                emotional responsibility.
              </span>
            </label>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={!accepted}
                onClick={onStart}
                className="rounded-full bg-[var(--intro-btn-bg)] px-7 py-3 text-sm font-bold tracking-wide text-[var(--intro-btn-fg)] shadow-sm transition hover:opacity-95 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-35"
              >
                Save the World
              </button>
              {!done && (
                <button
                  type="button"
                  onClick={() => setCharCount(FULL_TEXT.length)}
                  className="rounded-full border px-4 py-2.5 font-mono text-xs text-[#fff8eb]/85 transition hover:text-[#fff8eb]"
                  style={{ borderColor: "var(--intro-line)" }}
                >
                  Skip Typing
                </button>
              )}
            </div>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}
