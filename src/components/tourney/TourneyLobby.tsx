import { ArrowRight, Check, ChevronDown, Copy, Dices, Link2, Play } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { TOURNEY_THEME_BY_ID, TOURNEY_THEMES } from '../../data/tournamentThemes';
import {
  drawTourneyBracket,
  getUserTie,
  getWeeklyTourney,
  tourneyFinishLabel,
} from '../../engine/mixedTournamentEngine';
import type { TourneyRun, TourneyThemeId } from '../../types/mixedTournament';
import { buildCupLink, formatCupCode, parseCupInput } from '../../utils/cupLink';
import type { CupCode } from '../../utils/cupLink';
import { PixelRelicSvg } from '../common/PixelRelicSvg';
import { DreamModeTabs } from './DreamModeTabs';
import { TourneyBracket } from './TourneyBracket';
import { createTourneySeed } from './tourneySquad';
import { useCopyText } from './useCopyText';

/** The draw on the lobby table; `shared` = it came from a link or a typed code. */
export interface TourneyDraw extends CupCode {
  shared: boolean;
}

interface TourneyLobbyProps {
  draw: TourneyDraw;
  /** this week's Monday (KST), 'YYYY-MM-DD' */
  weekKey: string;
  /** the saved run while it is still being played */
  savedRun: TourneyRun | null;
  /** themes with a title in the codex, by id */
  wonThemes: readonly string[];
  onPickDraw: (draw: TourneyDraw) => void;
  onResume: () => void;
  onStart: () => void;
}

const HOUR_MS = 60 * 60 * 1000;

/** How long this week's draw stays: until next Monday 00:00 KST. */
export function describeWeekLeft(weekKey: string, now: number): string {
  const end = Date.parse(`${weekKey}T00:00:00+09:00`) + 7 * 24 * HOUR_MS;
  const hours = Math.max(1, Math.ceil((end - now) / HOUR_MS));
  return hours >= 24 ? `${Math.floor(hours / 24)}일 남음` : `${hours}시간 남음`;
}

/** The check stays on the line of the last word. */
function WonThemeName({ name }: { name: string }) {
  const lastWord = name.lastIndexOf(' ') + 1;
  return (
    <>
      {name.slice(0, lastWord)}
      <span className="whitespace-nowrap">
        {name.slice(lastWord)}
        <Check className="ml-1 inline-block h-3.5 w-3.5 align-[-2px] text-amber-300" aria-hidden="true" />{' '}
        <span className="sr-only">우승한 테마</span>
      </span>
    </>
  );
}

export function TourneyLobby({
  draw,
  weekKey,
  savedRun,
  wonThemes,
  onPickDraw,
  onResume,
  onStart,
}: TourneyLobbyProps) {
  const [weekLeft] = useState(() => describeWeekLeft(weekKey, Date.now()));
  const [codeText, setCodeText] = useState('');
  const [codeError, setCodeError] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  // on a phone the ten themes stay folded, so the start button is on the first screen
  const [themesOpen, setThemesOpen] = useState(false);
  const { copiedKey, copy } = useCopyText();

  const weekly = getWeeklyTourney(weekKey);
  const weeklyTheme = TOURNEY_THEME_BY_ID[weekly.themeId];
  const isWeekly = weekly.themeId === draw.themeId && weekly.seed === draw.seed;
  const theme = TOURNEY_THEME_BY_ID[draw.themeId];
  const code = formatCupCode(draw);
  const slots = useMemo(() => drawTourneyBracket(draw.themeId, draw.seed), [draw.themeId, draw.seed]);

  const pick = (next: TourneyDraw) => {
    setCodeError(false);
    setConfirmReplace(false);
    onPickDraw(next);
  };
  const pickFree = (themeId: TourneyThemeId) => pick({ themeId, seed: createTourneySeed(), shared: false });

  const submitCode = (e: FormEvent) => {
    e.preventDefault();
    if (!codeText.trim()) return;
    // a pasted result line ends with its code, or with the link when both lines came along
    const parsed = parseCupInput(codeText.split('·').at(-1) ?? '', draw.themeId);
    if (!parsed) {
      setCodeError(true);
      return;
    }
    setCodeText('');
    pick({ ...parsed, shared: true });
  };

  const savedTie = savedRun ? getUserTie(savedRun) : null;

  return (
    <div className="space-y-4">
      <DreamModeTabs active="tourney" />

      {savedRun && (
        <section
          id="tourney-resume-card"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sky-400/45 bg-panel px-4 py-3"
        >
          <div className="min-w-0">
            <p className="text-sm font-black text-white break-keep">
              {TOURNEY_THEME_BY_ID[savedRun.setup.themeId].name}{' '}
              <span className="whitespace-nowrap text-sky-300">{tourneyFinishLabel(savedRun)}</span>
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400 break-keep">
              {savedRun.squad.userClub.name}
              {savedTie && ` · 다음 상대 ${savedTie.opponent.club.name}`}
            </p>
          </div>
          <button
            id="tourney-resume-btn"
            type="button"
            onClick={onResume}
            className="btn-primary min-h-10 w-full px-5 py-2 text-sm sm:w-auto"
          >
            <Play className="h-4 w-4 shrink-0 fill-current" />
            이어 하기
          </button>
        </section>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[5fr_6fr] lg:grid-rows-[1fr_auto]">
        <button
          id="tourney-weekly-card"
          type="button"
          aria-pressed={isWeekly}
          onClick={() => {
            if (!isWeekly) pick({ ...weekly, shared: false });
          }}
          className={`flex w-full items-center gap-3 rounded-lg border p-3.5 text-left transition-colors duration-150 cursor-pointer sm:gap-4 sm:p-4 ${
            isWeekly ? 'border-amber-400/70 bg-amber-500/10' : 'border-line bg-panel hover:bg-raised'
          }`}
        >
          <PixelRelicSvg id="mixed_cup_trophy" size={48} className="shrink-0" />
          <span className="block min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="hud-chip border-amber-400/35 bg-amber-500/15 text-amber-300">이번 주 대진</span>
              <span className="hud-chip">{weekLeft}</span>
            </span>
            <span className="mt-1 block text-base font-black text-white break-keep sm:text-lg">{weeklyTheme.name}</span>
            <span className="mt-0.5 block text-xs leading-relaxed text-slate-400 break-keep">{weeklyTheme.blurb}</span>
          </span>
        </button>

        <section
          className={`rounded-lg border border-line bg-panel px-3.5 pt-1.5 sm:px-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:space-y-3 lg:py-4 ${
            themesOpen ? 'space-y-1.5 pb-3.5' : 'pb-1.5'
          }`}
        >
          <h2 className="hidden lg:block">
            <span className="hud-title hud-title--gold text-sm">테마 고르기</span>
          </h2>
          <button
            id="tourney-themes-toggle"
            type="button"
            aria-expanded={themesOpen}
            aria-controls="tourney-theme-list"
            onClick={() => setThemesOpen((v) => !v)}
            className="flex min-h-9 w-full items-center justify-between gap-2 text-left cursor-pointer lg:hidden"
          >
            <span className="hud-title hud-title--gold text-sm">테마 고르기</span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 ${themesOpen ? 'rotate-180' : ''}`}
            />
          </button>
          <div
            id="tourney-theme-list"
            className={`${themesOpen ? 'grid' : 'hidden'} grid-cols-2 gap-1.5 sm:gap-2 lg:grid`}
          >
            {TOURNEY_THEMES.map((t) => {
              const selected = !isWeekly && t.id === draw.themeId;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    if (!selected) pickFree(t.id);
                    setThemesOpen(false);
                  }}
                  className={`min-h-11 min-w-0 rounded-md border px-2 py-2 text-center text-xs font-bold leading-snug break-keep transition-colors duration-150 cursor-pointer ${
                    selected
                      ? 'border-amber-400/70 bg-amber-500/12 text-amber-100'
                      : 'border-line text-slate-300 hover:bg-hover hover:text-white'
                  }`}
                >
                  {wonThemes.includes(t.id) ? <WonThemeName name={t.name} /> : t.name}
                </button>
              );
            })}
          </div>
        </section>

        <form
          onSubmit={submitCode}
          className="space-y-2 rounded-lg border border-line bg-panel p-3.5 sm:p-4 lg:col-start-1"
        >
          <label htmlFor="tourney-code-input" className="hud-title hud-title--gold block text-sm">
            받은 링크나 시드 코드
          </label>
          <div className="flex gap-2">
            <input
              id="tourney-code-input"
              type="text"
              value={codeText}
              maxLength={300}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="iron_wall-7k3m2p"
              aria-invalid={codeError}
              aria-describedby={codeError ? 'tourney-code-error' : undefined}
              onChange={(e) => {
                setCodeText(e.target.value);
                setCodeError(false);
              }}
              className="min-h-10 w-full min-w-0 rounded-md border border-line-strong bg-canvas px-3 font-mono text-sm text-white placeholder:text-slate-600 focus:border-emerald-500/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
            />
            <button type="submit" className="btn-ghost min-h-10 shrink-0 px-4 text-xs">
              불러오기
            </button>
          </div>
          {codeError && (
            <p id="tourney-code-error" role="alert" className="text-[11px] font-semibold text-rose-300 break-keep">
              읽을 수 없는 코드입니다. 테마와 시드를 확인하세요.
            </p>
          )}
        </form>
      </div>

      <section id="tourney-draw" className="space-y-3 rounded-lg border border-line bg-panel p-3.5 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h2 className="hud-title hud-title--gold text-base">{theme.name}</h2>
              {draw.shared ? (
                <span className="hud-chip border-sky-400/35 bg-sky-500/15 text-sky-300">공유받은 대진</span>
              ) : (
                isWeekly && (
                  <span className="hud-chip border-amber-400/35 bg-amber-500/15 text-amber-300">이번 주 대진</span>
                )
              )}
            </div>
            {!isWeekly && (
              <p className="mt-1 pl-2.5 text-xs leading-relaxed text-slate-400 break-keep">{theme.blurb}</p>
            )}
            <div className="mt-1 flex min-h-9 items-center justify-between gap-3 pl-2.5 lg:justify-start">
              <p id="tourney-draw-code" className="min-w-0 font-mono text-xs text-slate-300 break-all">
                {code}
              </p>
              {!isWeekly && (
                <button
                  id="tourney-reseed-btn"
                  type="button"
                  onClick={() => pickFree(draw.themeId)}
                  className="btn-ghost min-h-9 shrink-0 px-3 text-xs"
                >
                  <Dices className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                  다른 시드
                </button>
              )}
            </div>
          </div>

          <div className="shrink-0 space-y-2 lg:w-88">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void copy('link', buildCupLink(draw, window.location.href))}
                className="btn-ghost min-h-9 px-3 text-xs"
              >
                {copiedKey === 'link' ? (
                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                ) : (
                  <Link2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                )}
                {copiedKey === 'link' ? '링크 복사됨' : '대진 링크 복사'}
              </button>
              <button type="button" onClick={() => void copy('code', code)} className="btn-ghost min-h-9 px-3 text-xs">
                {copiedKey === 'code' ? (
                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                )}
                {copiedKey === 'code' ? '코드 복사됨' : '시드 코드 복사'}
              </button>
            </div>
            {confirmReplace ? (
              <div className="flex min-h-11 items-center gap-2 rounded-lg border border-rose-400/40 bg-rose-500/8 px-3 py-1.5">
                <span className="min-w-0 flex-1 text-[11px] font-semibold text-rose-100 break-keep sm:text-xs">
                  진행 중인 토너먼트를 덮어씁니다
                </span>
                <button
                  id="tourney-start-btn"
                  type="button"
                  onClick={onStart}
                  className="min-h-9 shrink-0 rounded-md border border-rose-400/55 px-2.5 py-1.5 text-[11px] font-bold text-rose-100 hover:bg-rose-500/15 touch-manipulation"
                >
                  새로 시작
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReplace(false)}
                  className="min-h-9 shrink-0 rounded-md border border-line-strong px-2.5 py-1.5 text-[11px] font-bold text-slate-300 hover:bg-hover touch-manipulation"
                >
                  취소
                </button>
              </div>
            ) : (
              <button
                id="tourney-start-btn"
                type="button"
                onClick={() => {
                  // a run in progress is never replaced by one tap
                  if (savedRun) setConfirmReplace(true);
                  else onStart();
                }}
                className={`${savedRun ? 'btn-ghost' : 'btn-primary'} min-h-11 w-full gap-2 px-5 py-2.5 text-sm`}
              >
                이 대진으로 시작
                <ArrowRight className="h-4 w-4 shrink-0" />
              </button>
            )}
          </div>
        </div>

        <TourneyBracket slots={slots} matches={[]} userClub={null} currentStage={null} />
      </section>
    </div>
  );
}
