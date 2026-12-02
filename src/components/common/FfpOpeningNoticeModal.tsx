import {
  AlertTriangle,
  Check,
  FileWarning,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useEffect, useMemo } from 'react';
import {
  FFP_TIER1_CHEM_PENALTY,
  FFP_TIER1_LOSS_MORALE_EXTRA,
  FFP_TIER1_MAX_OVERRUN_PCT,
  FFP_TIER1_SCORE_PENALTY_PCT,
  FFP_TIER1_WINDOW1_MAX_ATTEMPTS,
  FFP_TIER1_WINDOW2_MAX_ATTEMPTS,
  FFP_TIER1_WINDOW3_MAX_ATTEMPTS,
  FFP_TIER2_CHEM_PENALTY,
  FFP_TIER2_LOSS_MORALE_EXTRA,
  FFP_TIER2_SCORE_PENALTY_PCT,
  FFP_TIER2_WINDOW1_MAX_ATTEMPTS,
  FFP_TIER2_WINDOW2_MAX_ATTEMPTS,
  FFP_TIER2_WINDOW3_MAX_ATTEMPTS,
  FFP_UCL_SPECIAL_MAX_ATTEMPTS,
} from '../../engine/budgetEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import type {
  ManagerAvatarConfig,
  SeasonBudgetState,
  UserClubProfile,
} from '../../types/game';
import { getManagerAvatarRects } from './PixelManagerAvatar';

interface FfpOpeningNoticeModalProps {
  budgetState: SeasonBudgetState;
  managerAvatar?: ManagerAvatarConfig;
  managerName?: string;
  userClub?: UserClubProfile;
  onDismiss: () => void;
}

function PixelFfpAuditBanner({
  isTier2,
  excessPct,
  managerAvatar,
  managerName,
  userClub,
}: {
  isTier2: boolean;
  excessPct: number;
  managerAvatar?: ManagerAvatarConfig;
  managerName?: string;
  userClub?: UserClubProfile;
}) {
  const accent = isTier2 ? '#f43f5e' : '#f59e0b';
  const accentSoft = isTier2 ? '#fda4af' : '#fcd34d';
  const accentDeep = isTier2 ? '#881337' : '#78350f';
  const primary = userClub?.primaryColor ?? '#10b981';
  const secondary = userClub?.secondaryColor ?? '#f8fafc';

  const mgrSprite = useMemo(
    () =>
      getManagerAvatarRects({
        avatar: managerAvatar,
        clubPrimaryColor: primary,
        clubSecondaryColor: secondary,
        expression: 'dizzy_shock',
        pose: 'hands_on_head_despair',
      }),
    [managerAvatar, primary, secondary],
  );

  return (
    <div className="w-full overflow-hidden border-b border-line bg-canvas">
      {/* High-Density 360x132 Native 1px FFP Disciplinary Hearing Chamber */}
      <svg
        viewBox="0 0 360 132"
        preserveAspectRatio="xMidYMid slice"
        shapeRendering="crispEdges"
        className="pixel-crisp block h-[126px] sm:h-[144px] w-full select-none"
        aria-hidden="true"
      >
        {/* Dark Navy-Slate Panelled Chamber Walls + 4x4 Bayer Dither */}
        <rect x="0" y="0" width="360" height="94" fill="#0b111c" />
        <rect x="0" y="0" width="360" height="16" fill="#070b13" />
        <rect x="0" y="16" width="360" height="2" fill="#1b263b" />
        {Array.from({ length: 90 }, (_, i) => (
          <g key={`ffp-d-${i}`}>
            <rect x={i * 4} y="18" width="2" height="1" fill="#070b13" />
            <rect x={i * 4 + 2} y="20" width="1" height="1" fill="#070b13" />
            <rect x={i * 4} y="82" width="2" height="1" fill="#131d2e" />
          </g>
        ))}
        {/* Carved Architectural Vertical Wall Flutes */}
        {[14, 30, 128, 230, 328, 344].map((wx) => (
          <g key={`wfl-${wx}`}>
            <rect x={wx} y="18" width="2" height="74" fill="#152033" />
            <rect x={wx + 2} y="18" width="1" height="74" fill="#060910" />
          </g>
        ))}
        {/* Wainscoting Mahogany Dado Rail */}
        <rect x="0" y="84" width="360" height="10" fill="#1a1412" />
        <rect x="0" y="84" width="360" height="1" fill="#44332a" />
        <rect x="0" y="93" width="360" height="1" fill="#090d13" />

        {/* Overhead Disciplinary Spotlight Rig + Restrained Volumetric Beam */}
        <rect x="140" y="2" width="80" height="6" fill="#162033" />
        <rect x="144" y="8" width="72" height="3" fill={accent} opacity="0.92" />
        <rect x="156" y="9" width="48" height="2" fill="#ffffff" opacity="0.85" />
        <g shapeRendering="auto">
          <polygon
            points="146,11 214,11 264,96 96,96"
            fill={accent}
            opacity="0.085"
          />
          <polygon
            points="162,11 198,11 226,96 134,96"
            fill="#ffffff"
            opacity="0.045"
          />
        </g>

        {/* Left: High-Density FFP Financial Telemetry & Budget-Cap Breach Monitor */}
        <rect x="20" y="22" width="102" height="58" fill="#070b12" />
        <rect x="21" y="23" width="100" height="56" fill="#1e293b" />
        <rect x="23" y="25" width="96" height="52" fill="#09111e" />
        {/* Screen header strip */}
        <rect x="23" y="25" width="96" height="7" fill={accentDeep} opacity="0.85" />
        <rect x="27" y="27" width="4" height="3" fill={accent} />
        <rect x="34" y="28" width="28" height="2" fill="#e2e8f0" opacity="0.8" />
        <rect x="96" y="27" width="18" height="3" fill={accent} />
        {/* Grid lines */}
        {[40, 50, 60, 70].map((gy) => (
          <rect key={`fg-${gy}`} x="26" y={gy} width="90" height="1" fill="#162338" />
        ))}
        {/* Budget Cap Dashed Warning Line */}
        {Array.from({ length: 15 }, (_, i) => (
          <rect key={`cap-${i}`} x={26 + i * 6} y="49" width="4" height="1" fill="#fbbf24" />
        ))}
        {/* Spending Bars Breaching Cap */}
        {[
          [30, 58, 16, '#34d399'],
          [44, 53, 21, '#38bdf8'],
          [58, 45, 29, '#f59e0b'],
          [72, 38, 36, '#f43f5e'],
          [86, 35, 39, '#e11d48'],
          [100, 33, 41, '#be123c'],
        ].map(([bx, by, bh, bc], i) => (
          <g key={`bar-${i}`}>
            <rect x={bx as number} y={by as number} width="10" height={bh as number} fill={bc as string} />
            <rect x={bx as number} y={by as number} width="10" height="1" fill="#ffffff" opacity="0.35" />
          </g>
        ))}

        {/* Right: Official FFP Disciplinary Committee Board & Red Wax Audit Seal */}
        <rect x="238" y="22" width="102" height="58" fill="#070b12" />
        <rect x="239" y="23" width="100" height="56" fill="#1e293b" />
        <rect x="241" y="25" width="96" height="52" fill="#0d1422" />
        <rect x="241" y="25" width="96" height="4" fill={accent} opacity="0.85" />
        {/* Dossier lines & red stamp */}
        <rect x="247" y="34" width="44" height="3" fill="#e2e8f0" opacity="0.8" />
        <rect x="247" y="41" width="60" height="2" fill="#475569" />
        <rect x="247" y="46" width="52" height="2" fill="#475569" />
        <rect x="247" y="51" width="48" height="2" fill="#475569" />
        <rect x="247" y="57" width="36" height="2" fill={accentSoft} opacity="0.7" />
        <rect x="247" y="62" width="42" height="2" fill="#334155" />
        {/* Framed Official Audit Seal */}
        <rect x="304" y="46" width="24" height="24" fill="#141016" />
        <rect x="305" y="47" width="22" height="22" fill={accent} />
        <rect x="307" y="49" width="18" height="18" fill="#111827" />
        <rect x="311" y="53" width="10" height="10" fill={accent} />
        <rect x="314" y="56" width="4" height="4" fill={accentSoft} />

        {/* Center Background Club Emblem Crest Hanging Behind Hearing Chair */}
        <rect x="164" y="22" width="32" height="30" fill="#070b12" />
        <rect x="165" y="23" width="30" height="28" fill="#141e30" />
        <rect x="165" y="23" width="30" height="2" fill={accent} opacity="0.65" />
        <rect x="172" y="29" width="16" height="16" fill={primary} opacity="0.85" />
        <rect x="176" y="33" width="8" height="8" fill={secondary} opacity="0.85" />

        {/* Embedded Custom User Manager Sprite (Native 1:1 Integer Grid, Flustered at Hearing!) */}
        <g transform="translate(166 58)">
          {mgrSprite.rects.map((r, idx) => (
            <rect key={`ffp-m-${idx}`} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
          ))}
        </g>

        {/* Crisp Pixel Sweat Drop & Tension Sparks beside Manager */}
        <rect x="197" y="61" width="2" height="2" fill="#38bdf8" />
        <rect x="196" y="63" width="4" height="3" fill="#38bdf8" />
        <rect x="197" y="64" width="1" height="1" fill="#e0f2fe" />
        <rect x="158" y="61" width="4" height="1" fill={accentSoft} />
        <rect x="156" y="65" width="5" height="1" fill={accentSoft} />

        {/* Foreground Mahogany & Slate Disciplinary Hearing Table */}
        <rect x="0" y="94" width="360" height="38" fill="#080c14" />
        <rect x="28" y="88" width="304" height="5" fill="#3d2415" />
        <rect x="28" y="88" width="304" height="1" fill="#7c4a26" />
        <rect x="32" y="93" width="296" height="39" fill="#171f2e" />
        <rect x="32" y="93" width="296" height="2" fill={accent} opacity="0.72" />
        {/* Center Hearing Desk Emblem Plate */}
        <rect x="148" y="102" width="64" height="16" fill="#0b111c" />
        <rect x="148" y="102" width="64" height="1" fill={accent} opacity="0.75" />
        <rect x="156" y="108" width="48" height="3" fill={accentSoft} opacity="0.8" />

        {/* Stacked Paper Audit Dossiers & Gavel on Desk */}
        <rect x="54" y="76" width="34" height="12" fill="#141016" />
        <rect x="55" y="77" width="32" height="10" fill="#cbd5e1" />
        <rect x="55" y="80" width="32" height="1" fill="#94a3b8" />
        <rect x="55" y="84" width="32" height="1" fill="#94a3b8" />
        <rect x="58" y="73" width="26" height="4" fill={accent} />

        <rect x="272" y="78" width="36" height="10" fill="#141016" />
        <rect x="273" y="79" width="34" height="8" fill="#e2e8f0" />
        <rect x="273" y="82" width="34" height="1" fill="#94a3b8" />
        <rect x="277" y="75" width="24" height="4" fill="#f59e0b" />

        {/* Twin Gooseneck Hearing Microphones */}
        {[162, 196].map((mx) => (
          <g key={`hmic-${mx}`}>
            <rect x={mx - 3} y="85" width="6" height="3" fill="#334155" />
            <rect x={mx - 1} y="78" width="2" height="7" fill="#94a3b8" />
            <rect x={mx - 2} y="74" width="4" height="4" fill="#141016" />
            <rect x={mx - 1} y="75" width="2" height="2" fill="#e2e8f0" />
          </g>
        ))}

        {/* Crisp Frame Edge Vignette */}
        <rect x="0" y="0" width="360" height="2" fill="#04070d" opacity="0.6" />
        <rect x="0" y="130" width="360" height="2" fill="#04070d" opacity="0.65" />
      </svg>

      {/* Clean Non-Overlapping HTML Caption Strip */}
      <div className="flex items-center justify-between gap-2 border-t border-line bg-canvas px-3 py-1.5">
        <span
          className={`inline-flex items-center gap-1 text-[10px] font-black whitespace-nowrap truncate ${
            isTier2 ? 'text-rose-300' : 'text-amber-300'
          }`}
        >
          {isTier2 ? (
            <ShieldAlert className="w-3 h-3 shrink-0" />
          ) : (
            <FileWarning className="w-3 h-3 shrink-0" />
          )}
          리그 재정 감사 위원회 · FFP 통지
        </span>
        <div className="flex items-center gap-1.5 text-[10px] font-bold shrink-0">
          <span
            className={`rounded border px-1.5 py-px font-black tabular-nums whitespace-nowrap ${
              isTier2
                ? 'border-rose-400/50 bg-rose-950/80 text-rose-200'
                : 'border-amber-400/50 bg-amber-950/80 text-amber-200'
            }`}
          >
            +{excessPct}% 초과
          </span>
          {managerName && (
            <span className="hidden sm:inline text-slate-400 max-w-[7rem] truncate">
              {managerName} 감독
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export function FfpOpeningNoticeModal({
  budgetState,
  managerAvatar,
  managerName,
  userClub,
  onDismiss,
}: FfpOpeningNoticeModalProps) {
  useBodyScrollLock(true);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onDismiss]);

  const isTier2 = budgetState.ffpTier === 2;
  const accentBorder = isTier2
    ? 'modal-panel--crimson'
    : 'modal-panel--gold';
  const badgeStyle = isTier2
    ? 'bg-rose-500/10 text-rose-200 border-rose-400/40'
    : 'bg-amber-500/10 text-amber-200 border-amber-400/40';

  const penaltyItems: { label: string; detail: string; severe?: boolean }[] = isTier2
    ? [
        {
          label: '이월 이적 자금 €0M',
          detail: '잔여 예산 없음 — 트레이드 현금 얹기 불가',
        },
        {
          label: `팀 케미 상시 -${FFP_TIER2_CHEM_PENALTY}`,
          detail: '시즌 내내 구단 재정 징계로 팀 케미스트리 대폭 감점',
          severe: true,
        },
        {
          label: `이적 제한: 1차 동결(${FFP_TIER2_WINDOW1_MAX_ATTEMPTS}회) · 2차 ${FFP_TIER2_WINDOW2_MAX_ATTEMPTS}회 · 3차 동결(${FFP_TIER2_WINDOW3_MAX_ATTEMPTS}회)`,
          detail: `정규 1·3차 영입 전면 동결, 2차만 ${FFP_TIER2_WINDOW2_MAX_ATTEMPTS}회 허용 (UCL 특별 이적시장 ${FFP_UCL_SPECIAL_MAX_ATTEMPTS}회 정상)`,
          severe: true,
        },
        {
          label: `패배 시 사기 추가 하락 (-${FFP_TIER2_LOSS_MORALE_EXTRA}단계)`,
          detail: '경기 패배 시 선수단 사기 하락폭이 크게 가중 적용',
          severe: true,
        },
        {
          label: `명예의 전당 · 글로벌 랭킹 점수 -${FFP_TIER2_SCORE_PENALTY_PCT}%`,
          detail: '시즌 최종 점수 정산 시 FFP 2단계 초과 감점 반영',
          severe: true,
        },
      ]
    : [
        {
          label: '이월 이적 자금 €0M',
          detail: '잔여 예산 없음 — 트레이드 현금 얹기 불가',
        },
        {
          label: `팀 케미 상시 -${FFP_TIER1_CHEM_PENALTY}`,
          detail: `시즌 내내 팀 케미스트리 -${FFP_TIER1_CHEM_PENALTY} 페널티 적용`,
        },
        {
          label: `이적 제한: 1·2·3차 각 ${FFP_TIER1_WINDOW1_MAX_ATTEMPTS}회 (UCL ${FFP_UCL_SPECIAL_MAX_ATTEMPTS}회)`,
          detail: `정규 1차(${FFP_TIER1_WINDOW1_MAX_ATTEMPTS}회)·2차(${FFP_TIER1_WINDOW2_MAX_ATTEMPTS}회)·3차(${FFP_TIER1_WINDOW3_MAX_ATTEMPTS}회) 모두 3회→1회 축소, UCL 특별 이적시장 정상`,
        },
        {
          label: `패배 시 사기 추가 하락 (-${FFP_TIER1_LOSS_MORALE_EXTRA}단계)`,
          detail: '경기 패배 시 선수단 사기 하락폭 추가 적용',
        },
        {
          label: `명예의 전당 · 글로벌 랭킹 점수 -${FFP_TIER1_SCORE_PENALTY_PCT}%`,
          detail: '시즌 최종 점수 정산 시 FFP 1단계 초과 감점 반영',
        },
      ];

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[72] flex items-center justify-center p-3 sm:p-4"
      onClick={onDismiss}
    >
      <div
        className={`modal-panel flex w-full max-w-md max-h-[90dvh] flex-col ${accentBorder} overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pixel-Art Audit Committee Banner */}
        <div className="relative shrink-0">
          <PixelFfpAuditBanner
            isTier2={isTier2}
            excessPct={budgetState.excessPct}
            managerAvatar={managerAvatar}
            managerName={managerName}
            userClub={userClub}
          />
          <button
            type="button"
            onClick={onDismiss}
            className="modal-close absolute top-2 right-2"
            aria-label="닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Title Header */}
        <div className="shrink-0 border-b border-line px-4 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-black whitespace-nowrap ${badgeStyle}`}
            >
              <AlertTriangle className="w-3 h-3" />
              {isTier2
                ? `FFP 2단계 징계 (+${FFP_TIER1_MAX_OVERRUN_PCT}% 초과)`
                : `FFP 1단계 주의 (+1~${FFP_TIER1_MAX_OVERRUN_PCT}%)`}
            </span>
            <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap">
              개막 전 재정 감사 결과
            </span>
          </div>
          <h3
            className={`modal-title mt-1.5 break-keep ${
              isTier2 ? 'modal-title--crimson' : 'modal-title--gold'
            }`}
          >
            {isTier2
              ? '드래프트 예산 대폭 초과로 FFP 2단계 징계가 확정되었습니다'
              : '드래프트 예산 초과로 FFP 1단계 제한 조치가 적용됩니다'}
          </h3>
        </div>

        {/* Scrollable Body */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 space-y-3.5">
          {/* Spend Summary Box */}
          <div className="rounded-md bg-canvas p-3 space-y-2 tabular-nums">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400 font-semibold whitespace-nowrap">
                스쿼드 총 지출 / 한도
              </span>
              <span className="font-black text-white whitespace-nowrap">
                <span className={isTier2 ? 'text-rose-300' : 'text-amber-300'}>
                  €{budgetState.initialSpentM}M
                </span>{' '}
                / €{budgetState.capM}M
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400 font-semibold whitespace-nowrap">
                예산 초과분
              </span>
              <span
                className={`font-black whitespace-nowrap ${
                  isTier2 ? 'text-rose-400' : 'text-amber-300'
                }`}
              >
                +€{budgetState.excessM}M (+{budgetState.excessPct}%)
              </span>
            </div>
          </div>

          {/* Active Penalty Checklist */}
          <div className="space-y-2">
            <div className="hud-title hud-title--mono text-xs tabular-nums">
              이번 시즌 적용 페널티 ({penaltyItems.length}건)
            </div>
            <div className="overflow-hidden rounded-md border border-line divide-y divide-line">
              {penaltyItems.map((item) => (
                <div
                  key={item.label}
                  className={`px-3 py-2 ${
                    item.severe ? 'bg-rose-950/25' : ''
                  }`}
                >
                  <div
                    className={`text-xs font-extrabold break-keep ${
                      item.severe
                        ? 'text-rose-200'
                        : isTier2
                          ? 'text-rose-200/90'
                          : 'text-amber-200'
                    }`}
                  >
                    • {item.label}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 break-keep">
                    {item.detail}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="modal-footer shrink-0 justify-between">
          <span className="min-w-0 text-[10.5px] text-slate-500 break-keep">
            상세 내용은 대시보드 상단 FFP 배지에서 언제든 확인할 수 있습니다.
          </span>
          <button
            type="button"
            onClick={onDismiss}
            className="btn-primary shrink-0 px-4 py-2 text-xs"
          >
            <Check className="w-3.5 h-3.5" />
            확인하고 개막
          </button>
        </div>
      </div>
    </div>
  );
}
