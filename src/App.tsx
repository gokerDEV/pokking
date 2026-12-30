import { Clapperboard, Gamepad2, Moon, Palette, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { GokerFooterLogo, PokkingLogo } from "./components/BrandLogos";
import { CharacterLabView } from "./components/CharacterLabView";
import { IntroOverlay } from "./components/IntroOverlay";
import { PlayView } from "./components/PlayView";
import { StoryStudioView } from "./components/StoryStudioView";
import { useRoster } from "./hooks/useRoster";

type TabId = "play" | "lab" | "story";
const INTRO_SEEN_KEY = "pokking.intro-seen.v2";
const THEME_KEY = "pokking-theme";

function readInitialTheme(): "light" | "dark" {
  if (typeof window === "undefined") return "dark";
  const saved = window.localStorage.getItem(THEME_KEY);
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function App() {
  const [tab, setTab] = useState<TabId>("play");
  const [theme, setTheme] = useState<"light" | "dark">(readInitialTheme);
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    return window.sessionStorage.getItem(INTRO_SEEN_KEY) !== "1";
  });

  const {
    roster,
    activeHeroId,
    setActiveHeroId,
    activeEnemyId,
    setActiveEnemyId,
    activeBossId,
    saveCustomPuppet,
    assetCache,
    sfx,
    muted,
    setMuted,
  } = useRoster();

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  const handleDismissIntro = () => {
    try {
      window.sessionStorage.setItem(INTRO_SEEN_KEY, "1");
    } catch {
      // ignore
    }
    setShowIntro(false);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--text)] transition-colors duration-200">
      {showIntro && (
        <IntroOverlay
          onStart={handleDismissIntro}
          theme={theme}
          onToggleTheme={toggleTheme}
        />
      )}

      {/* Top Blueprint Header (ui.goker.dev rails + intersection circles) */}
      <header className="frame-band sticky top-0 z-30 bg-[var(--header-bg)] backdrop-blur-md">
        <div className="frame-inner has-dots flex flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => setTab("play")}
            aria-label="POKKING Home"
            className="inline-flex items-center gap-3 text-left transition hover:opacity-85"
          >
            <PokkingLogo className="h-6 w-auto fill-[var(--text-strong)]" />
          </button>

          <nav className="flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] p-1 text-xs">
            {[
              { id: "play" as const, label: "Play (8 Realms)", icon: Gamepad2 },
              { id: "lab" as const, label: "Character Lab", icon: Palette },
              {
                id: "story" as const,
                label: "Story & WebM",
                icon: Clapperboard,
              },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium transition ${
                    active
                      ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)]"
                      : "text-[var(--muted)] hover:text-[var(--text-strong)]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 font-mono text-xs text-[var(--muted)]">
            <button
              type="button"
              onClick={() => setShowIntro(true)}
              className="transition hover:text-[var(--text-strong)]"
            >
              intro
            </button>
            <a
              href="/llms.txt"
              target="_blank"
              rel="noreferrer"
              className="transition hover:text-[var(--text-strong)]"
            >
              llms.txt
            </a>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
              title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text)] transition hover:border-[var(--border-strong)]"
            >
              {theme === "dark" ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Blueprint Workspace (rails stretch seamlessly to sticky footer) */}
      <div className="flex flex-1 flex-col">
        <main className="frame-inner flex-1 px-4 py-6 sm:px-6">
          {tab === "play" && (
            <PlayView
              roster={roster}
              heroId={activeHeroId}
              enemyId={activeEnemyId}
              bossId={activeBossId}
              onChangeHero={setActiveHeroId}
              onChangeEnemy={setActiveEnemyId}
              assetCache={assetCache}
              sfx={sfx}
              muted={muted}
              onToggleMute={() => setMuted((m) => !m)}
            />
          )}

          {tab === "lab" && (
            <CharacterLabView
              roster={roster}
              activeHeroId={activeHeroId}
              activeEnemyId={activeEnemyId}
              onSavePuppet={saveCustomPuppet}
              onSetHero={setActiveHeroId}
              onSetEnemy={setActiveEnemyId}
              assetCache={assetCache}
              sfx={sfx}
            />
          )}

          {tab === "story" && (
            <StoryStudioView
              roster={roster}
              activeHeroId={activeHeroId}
              assetCache={assetCache}
              sfx={sfx}
            />
          )}
        </main>
      </div>

      {/* Sticky Bottom Blueprint Footer with Mouse-Tracking goker Logo on Bottom-Left */}
      <footer className="frame-band-top sticky bottom-0 z-20 bg-[var(--footer-bg)] backdrop-blur-md">
        <div className="frame-inner has-top-dots flex flex-wrap items-center justify-between gap-3 px-4 py-3 font-mono text-[11px] text-[var(--muted)] sm:px-6">
          <div className="flex items-center gap-3.5">
            <GokerFooterLogo className="h-6 w-auto text-[var(--text-strong)]" />
            <span className="hidden sm:inline">
              POKKING · powered by{" "}
              <a
                href="https://github.com/gokerDEV/game"
                target="_blank"
                rel="noreferrer"
                className="text-[var(--text)] underline-offset-2 hover:underline"
              >
                @goker/game
              </a>
            </span>
          </div>

          <nav
            aria-label="goker network"
            className="flex flex-wrap items-center gap-3 text-[11px]"
          >
            <a
              href="https://goker.me"
              target="_blank"
              rel="noreferrer"
              className="transition hover:text-[var(--text-strong)]"
            >
              gokerME
            </a>
            <a
              href="https://goker.dev"
              target="_blank"
              rel="noreferrer"
              className="transition hover:text-[var(--text-strong)]"
            >
              gokerDEV
            </a>
            <a
              href="https://goker.art"
              target="_blank"
              rel="noreferrer"
              className="transition hover:text-[var(--text-strong)]"
            >
              gokerART
            </a>
            <a
              href="https://goker.in"
              target="_blank"
              rel="noreferrer"
              className="transition hover:text-[var(--text-strong)]"
            >
              gokerIN
            </a>
            <a
              href="https://ui.goker.dev"
              target="_blank"
              rel="noreferrer"
              className="transition hover:text-[var(--text-strong)]"
            >
              ui.goker.dev
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
