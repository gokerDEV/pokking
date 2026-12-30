import { Clapperboard, Gamepad2, Palette } from "lucide-react";
import { useState } from "react";
import { CharacterLabView } from "./components/CharacterLabView";
import { PlayView } from "./components/PlayView";
import { StoryStudioView } from "./components/StoryStudioView";
import { useRoster } from "./hooks/useRoster";

type TabId = "play" | "lab" | "story";

export function App() {
  const [tab, setTab] = useState<TabId>("play");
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

  return (
    <div className="min-h-screen bg-[#111113] text-zinc-100">
      {/* Top Blueprint Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-[#141417]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="font-mono text-sm font-bold tracking-tight text-white">
              pokking
            </span>
            <span className="rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-0.5 font-mono text-[10px] text-zinc-400">
              @goker/game v2
            </span>
          </div>

          <nav className="flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-950/80 p-1 text-xs">
            {[
              { id: "play" as const, label: "Play (8 Realms)", icon: Gamepad2 },
              { id: "lab" as const, label: "Character Lab", icon: Palette },
              { id: "story" as const, label: "Story & WebM", icon: Clapperboard },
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
                      ? "bg-zinc-100 text-zinc-950"
                      : "text-zinc-400 hover:text-zinc-100"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          <a
            href="https://github.com/gokerDEV/pokking"
            target="_blank"
            rel="noreferrer"
            className="font-mono text-xs text-zinc-400 hover:text-zinc-100"
          >
            github
          </a>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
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

      {/* Minimal Footer */}
      <footer className="mt-10 border-t border-zinc-800/80 py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 font-mono text-[11px] text-zinc-500 sm:px-6">
          <span>
            pokking.com · powered by{" "}
            <a
              href="https://github.com/gokerDEV/game"
              target="_blank"
              rel="noreferrer"
              className="text-zinc-300 underline-offset-2 hover:underline"
            >
              @goker/game
            </a>{" "}
            by goker
          </span>
          <span>
            Modular 1/8-frame Puppet Rig · Bidirectional 8-Realm Campaigns · POKSCRIPT to WebM
          </span>
        </div>
      </footer>
    </div>
  );
}
