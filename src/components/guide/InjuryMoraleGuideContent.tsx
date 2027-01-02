import { Flame, Snowflake } from 'lucide-react';
import { ALL_MANAGER_EVENTS } from '../../data/managerEvents';
import {
  FFP_TIER1_LOSS_MORALE_EXTRA,
  FFP_TIER2_LOSS_MORALE_EXTRA,
} from '../../engine/budgetEngine';
import { CLUB_TIER_ORDER, CLUB_TIER_PROFILES } from '../../engine/clubTierEngine';
import { SEVERITY_LABELS } from '../../engine/conditionEngine';
import { MOMENT_POPUP_MIN_GAP, MOMENT_POPUP_SEASON_CAP } from '../../engine/managerMomentEngine';
import { INBOX_ANSWER_WINDOW } from '../../engine/managerPhoneEngine';
import {
  STAFF_COACH_LATE_STAMINA_REDUCTION,
  STAFF_COACH_MORALE_DEFENSE,
  STAFF_COACH_SUB_OVR_LIFT,
} from '../../engine/staffCoachEngine';
import {
  MAX_MATCH_SUBS,
  TACTIC_STAMINA_MULT,
} from '../../engine/staminaEngine';
import { PixelStatusIcon } from '../common/PixelStatusIcon';
import { GuideRule, GuideRules } from './GuideRules';
import { GuideTable } from './GuideTable';

const ffpStage1Summary = CLUB_TIER_ORDER.map(
  (id) => `${CLUB_TIER_PROFILES[id].label} ${Math.round(CLUB_TIER_PROFILES[id].ffpStage1Ratio * 100)}%`,
).join(', ');

export function InjuryMoraleGuideContent() {
  const eventCount = ALL_MANAGER_EVENTS.length;

  return (
    <div className="space-y-3.5 pb-2 text-xs leading-relaxed text-slate-300 break-keep">
      {/* 1. One-Glance Effective OVR Formula Banner */}
      <div className="border-t border-line pt-3.5 first:border-t-0 first:pt-0 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="hud-title text-[13px]">1. 실효 OVR 계산</div>
          <span className="text-[11px] text-slate-400">피치와 선수 카드에 보이는 숫자로 경기도 치릅니다</span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6 text-center">
          <div className="rounded-md bg-canvas px-2.5 py-2">
            <div className="text-[11px] font-bold text-slate-400">기본 OVR</div>
            <div className="mt-0.5 text-xs sm:text-sm font-black text-white">
              선수 능력치
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              안 맞는 자리 -3 ~ -15
            </div>
          </div>

          <div className="rounded-md bg-emerald-500/8 px-2.5 py-2">
            <div className="text-[11px] font-bold text-emerald-300">시너지</div>
            <div className="mt-0.5 font-mono text-xs sm:text-sm font-black text-emerald-300 whitespace-nowrap">
              +0 ~ +3
            </div>
            <div className="mt-0.5 text-[11px] text-emerald-200/75">
              <span className="whitespace-nowrap">2 / 4 / 8선 →</span>{' '}
              <span className="whitespace-nowrap">+1 / +2 / +3</span>
            </div>
          </div>

          <div className="rounded-md bg-amber-500/8 px-2.5 py-2">
            <div className="text-[11px] font-bold text-amber-300">★ 감독 궁합</div>
            <div className="mt-0.5 font-mono text-xs sm:text-sm font-black text-amber-300 whitespace-nowrap">
              +0 ~ +1
            </div>
            <div className="mt-0.5 text-[11px] text-amber-200/75">
              시너지 합산 최대 +4
            </div>
          </div>

          <div className="rounded-md bg-amber-500/8 px-2.5 py-2">
            <div className="text-[11px] font-bold text-amber-300">사기</div>
            <div className="mt-0.5 font-mono text-xs sm:text-sm font-black text-amber-300 whitespace-nowrap">
              -2 ~ +2
            </div>
            <div className="mt-0.5 text-[11px] text-amber-200/75">
              팀 사기 ±5면 ±0.5 더
            </div>
          </div>

          <div className="rounded-md bg-rose-500/8 px-2.5 py-2">
            <div className="text-[11px] font-bold text-rose-300">부상 · 회복기</div>
            <div className="mt-0.5 font-mono text-xs sm:text-sm font-black text-rose-300 whitespace-nowrap">
              -1 ~ -4 / 결장
            </div>
            <div className="mt-0.5 text-[11px] text-rose-200/75">
              안고 뛸 때, 막 나았을 때
            </div>
          </div>

          <div className="rounded-md bg-sky-500/10 px-2.5 py-2">
            <div className="text-[11px] font-extrabold text-sky-300">실효 OVR</div>
            <div className="mt-0.5 font-mono text-xs sm:text-sm font-black text-white whitespace-nowrap">
              50 ~ 99
            </div>
            <div className="mt-0.5 text-[11px] text-sky-200/80">
              경기 중 체력은 따로 (-1.5 ~ -6)
            </div>
          </div>
        </div>
      </div>

      {/* 2. Injury Tiers & OVR Penalties + Auto Return Rule */}
      <div className="border-t border-line pt-3.5 first:border-t-0 first:pt-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="hud-title hud-title--crimson text-[13px]">2. 부상 세 등급</div>
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
            <PixelStatusIcon variant="injury" size={12} />
            한 경기에 새로 다치는 선수는 팀당 1명까지 · GK 확률은 0.35배
          </span>
        </div>

        <GuideTable
          label="부상 등급"
          template="9.5rem 4.5rem 5rem 6rem 1fr"
          columns={[
            { label: '부상 등급', phone: 'line', hideLabelOnPhone: true },
            { label: '90분당 확률' },
            { label: '결장' },
            { label: '출전', hideLabelOnPhone: true },
            { label: 'OVR과 사기', phone: 'line', hideLabelOnPhone: true },
          ]}
          rows={[
            {
              key: 'minor',
              cells: [
                <>
                  <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-amber-400 align-middle" aria-hidden="true" />
                  <strong className="font-extrabold text-amber-300">{SEVERITY_LABELS.minor}</strong>
                  <span className="ml-2 text-slate-400 sm:ml-0 sm:block">발목 염좌, 햄스트링 뻐근함, 타박상</span>
                </>,
                <span className="font-mono text-slate-300">0.13%</span>,
                <span className="font-mono font-bold text-amber-300">1~3경기</span>,
                <strong className="text-amber-300">안고 뛸 수 있음</strong>,
                <span className="text-slate-300">
                  안고 뛰면 <strong className="text-rose-400 whitespace-nowrap">OVR -2 ~ -4</strong>(타박상 -2, 염좌 -3, 무릎
                  통증 -4), 사기 -1. 안고 뛸 때마다 <strong className="text-rose-300">4% 확률로 악화</strong>됩니다. 열에 셋은
                  중상이 되고, 나머지는 2경기 길어지며 OVR이 1 더 깎입니다(-4까지).
                </span>,
              ],
            },
            {
              key: 'moderate',
              cells: [
                <>
                  <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-orange-400 align-middle" aria-hidden="true" />
                  <strong className="font-extrabold text-orange-300">{SEVERITY_LABELS.moderate}</strong>
                  <span className="ml-2 text-slate-400 sm:ml-0 sm:block">햄스트링 2도 파열, 인대 손상, 어깨 탈구</span>
                </>,
                <span className="font-mono text-slate-300">0.011%</span>,
                <span className="font-mono font-bold text-orange-300">4~8경기</span>,
                <strong className="text-rose-300">출전 불가</strong>,
                <span className="text-slate-300">
                  사기 -2. 나은 뒤 2경기는 몸이 덜 풀려{' '}
                  <strong className="text-rose-400 whitespace-nowrap">OVR -2 → -1</strong>로 뜁니다. 16시즌에 한 번꼴입니다.
                </span>,
              ],
            },
            {
              key: 'severe',
              cells: [
                <>
                  <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-rose-500 align-middle" aria-hidden="true" />
                  <strong className="font-extrabold text-rose-400">{SEVERITY_LABELS.severe}</strong>
                  <span className="ml-2 text-slate-400 sm:ml-0 sm:block">십자인대·아킬레스건 파열, 중족골 골절</span>
                </>,
                <span className="font-mono text-slate-300">0.0018%</span>,
                <span className="font-mono font-bold text-rose-400">18~28경기</span>,
                <strong className="text-rose-300">출전 불가</strong>,
                <span className="text-slate-300">
                  본인 사기 -3, 팀 사기 -1. 나은 뒤 3경기는{' '}
                  <strong className="text-rose-400 whitespace-nowrap">OVR -3 → -2 → -1</strong>로 뜁니다. 100시즌에 한 번꼴입니다.
                </span>,
              ],
            },
          ]}
        />

        <p className="text-[11px] text-slate-300">
          <strong className="text-emerald-300">자동 복귀:</strong> 부상 알림 창에서 다친 주전을 벤치로 내리고 대체 선수를 넣으면,
          나은 뒤 원래 자리로 돌아옵니다.
        </p>
        <p className="text-[11px] text-slate-300">
          <strong className="text-amber-300">결장 대체:</strong> 못 뛰는 선수를 선발에 두면 그 경기만 벤치 선수가 대신 나섭니다.
          골키퍼 자리는 골키퍼만 메우고, 메울 선수가 없으면 그대로 뜁니다.
        </p>
        <p className="text-[11px] text-slate-300">
          <strong className="text-rose-300">퇴장 정지:</strong> 레드카드를 받은 선수는 리그, 컵, 챔피언스리그 어디서든 다음
          1경기를 쉽니다. 나와 붙은 상대 선수도 같습니다.
        </p>
      </div>

      {/* 3. In-Match Stamina & Substitutions */}
      <div className="border-t border-line pt-3.5 first:border-t-0 first:pt-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="hud-title text-[13px]">3. 경기 중 체력과 교체</div>
          <span className="hud-chip">
            경기당 최대 {MAX_MATCH_SUBS}명 · 나간 선수는 다시 못 들어옴
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 text-center tabular-nums">
          <div className="rounded-md bg-emerald-500/8 p-2">
            <div className="text-[11px] font-bold text-emerald-300 whitespace-nowrap">체력 70% 이상</div>
            <div className="font-mono text-sm font-black text-emerald-300 mt-0.5 whitespace-nowrap">0 OVR</div>
            <div className="text-[11px] text-slate-500">정상</div>
          </div>
          <div className="rounded-md bg-yellow-500/8 p-2">
            <div className="text-[11px] font-bold text-yellow-300 whitespace-nowrap">체력 55 ~ 69%</div>
            <div className="font-mono text-sm font-black text-yellow-200 mt-0.5 whitespace-nowrap">-1.5 OVR</div>
            <div className="text-[11px] text-slate-500">조금 지침</div>
          </div>
          <div className="rounded-md bg-orange-500/8 p-2">
            <div className="text-[11px] font-bold text-orange-300 whitespace-nowrap">체력 40 ~ 54%</div>
            <div className="font-mono text-sm font-black text-orange-300 mt-0.5 whitespace-nowrap">-3.5 OVR</div>
            <div className="text-[11px] text-slate-500">많이 지침</div>
          </div>
          <div className="rounded-md bg-rose-500/8 p-2">
            <div className="text-[11px] font-bold text-rose-300 whitespace-nowrap">체력 40% 미만</div>
            <div className="font-mono text-sm font-black text-rose-300 mt-0.5 whitespace-nowrap">-6.0 OVR</div>
            <div className="text-[11px] text-slate-500">방전, 바꿔 주세요</div>
          </div>
        </div>

        <div>
          <div className="mb-1 text-[11px] font-bold text-slate-400">전술마다 다른 체력 소모</div>
          <div className="grid grid-cols-4 gap-1.5 text-center text-[11px] tabular-nums">
            {(
              [
                ['압박', TACTIC_STAMINA_MULT.gegenpressing, 'text-orange-300'],
                ['측면', TACTIC_STAMINA_MULT.wingplay, 'text-white'],
                ['점유율·밸런스', TACTIC_STAMINA_MULT.balanced, 'text-white'],
                ['역습', TACTIC_STAMINA_MULT.counter, 'text-emerald-300'],
              ] as [string, number, string][]
            ).map(([name, mult, tone]) => (
              <div key={name} className="rounded-md bg-canvas px-1 py-1.5">
                <div className="text-slate-400 break-keep">{name}</div>
                <div className={`font-mono font-black ${tone}`}>{mult.toFixed(2)}배</div>
              </div>
            ))}
          </div>
        </div>

        <GuideRules>
          <GuideRule name="게겐프레싱 전도사">
            이 감독 특성이 있으면 압박의 체력 소모가 1.15배로 줄어듭니다.
          </GuideRule>
          <GuideRule name="후반 교체 선수">
            후반에 들어간 필드 선수는 체력이 80% 이상인 동안{' '}
            <strong className="text-white">OVR +1.4</strong>이고 팀 xG도 조금 오릅니다. 교체 카드의 귀재 감독이면{' '}
            <strong className="text-amber-300">+3.0</strong>입니다.
          </GuideRule>
          <GuideRule name="경기 스킵">
            건너뛴 경기에서도 53분부터 83분 사이에 지친 선수를 자리에 맞는 벤치 선수로 바꿉니다. 시점은 [교체 방식]에 따라 다릅니다.
          </GuideRule>
        </GuideRules>
      </div>

      {/* 4. Morale 5 Tiers & OVR Modifiers */}
      <div className="border-t border-line pt-3.5 first:border-t-0 first:pt-0 space-y-3">
        <div className="hud-title hud-title--gold text-[13px]">4. 선수 사기와 팀 사기</div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
          <div className="rounded-md bg-amber-500/8 p-2.5">
            <div className="flex items-center justify-between gap-1 font-extrabold text-amber-300">
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <Flame className="h-3.5 w-3.5 shrink-0" /> 최고조 (+5)
              </span>
              <span className="font-mono text-xs sm:text-sm whitespace-nowrap">+2 OVR</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">확률이 붙은 답변이 통했을 때. 피치에 불꽃이 붙습니다.</p>
          </div>

          <div className="rounded-md bg-emerald-500/8 p-2.5">
            <div className="flex items-center justify-between gap-1 font-extrabold text-emerald-300">
              <span className="whitespace-nowrap">상승 (+3~+4)</span>
              <span className="font-mono text-xs sm:text-sm whitespace-nowrap">+1 OVR</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">회견과 면담이 잘 풀렸거나, 대승에서 해트트릭을 했을 때.</p>
          </div>

          <div className="rounded-md bg-canvas p-2.5">
            <div className="flex items-center justify-between gap-1 font-bold text-slate-300">
              <span className="whitespace-nowrap">보통 (-2~+2)</span>
              <span className="font-mono text-xs sm:text-sm text-slate-400 whitespace-nowrap">0 OVR</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">이기고 지는 평소 경기는 이 안에서 움직입니다.</p>
          </div>

          <div className="rounded-md bg-sky-500/8 p-2.5">
            <div className="flex items-center justify-between gap-1 font-extrabold text-sky-300">
              <span className="whitespace-nowrap">저조 (-3~-4)</span>
              <span className="font-mono text-xs sm:text-sm whitespace-nowrap">-1 OVR</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">답변이 어긋났거나 연패, 큰 부상을 겪었을 때.</p>
          </div>

          <div className="rounded-md bg-sky-500/12 p-2.5">
            <div className="flex items-center justify-between gap-1 font-extrabold text-sky-200">
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <Snowflake className="h-3.5 w-3.5 text-sky-300 shrink-0" /> 바닥 (-5)
              </span>
              <span className="font-mono text-xs sm:text-sm text-sky-300 whitespace-nowrap">-2 OVR</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">나쁜 일이 겹쳤을 때. 피치에 얼음이 낍니다.</p>
          </div>
        </div>

        <p className="text-[11px] text-slate-300">
          <strong className="text-slate-100">팀 사기</strong>는 따로 움직입니다.{' '}
          <strong className="text-emerald-300">+5</strong>면 출전 선수 모두{' '}
          <strong className="text-emerald-300">OVR +0.5</strong>, <strong className="text-rose-300">-5</strong>면{' '}
          <strong className="text-rose-300">-0.5</strong>입니다.
        </p>
      </div>

      {/* 5. Morale after a match */}
      <div className="border-t border-line pt-3.5 space-y-2.5">
        <div className="hud-title text-[13px]">5. 경기 뒤 사기 변화</div>
        <div className="grid grid-cols-1 gap-x-5 gap-y-2.5 sm:grid-cols-2 text-[11px]">
          <div>
            <div className="font-extrabold text-emerald-300">오르는 경우 (+1)</div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-300">
              <li>본인: MOM, 해트트릭, 평점 9.2 이상</li>
              <li>뛴 선수 모두: 5연승부터, 또는 세 골 차 이상 승리</li>
              <li>사기가 0보다 낮은 선수: 골이나 도움 하나</li>
            </ul>
          </div>
          <div>
            <div className="font-extrabold text-rose-300">내려가는 경우 (-1)</div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-300">
              <li>본인: 평점 5.2 이하</li>
              <li>팀 전체: 3연패부터, 세 골 차 이상 패배, 빅매치 두 골 차 패배</li>
              <li>주전급인데 4경기 연속 벤치 (그 뒤로 3경기마다 또)</li>
            </ul>
          </div>
        </div>
        <GuideRules>
          <GuideRule name="평소 경기의 한계">
            경기 결과만으로는 +2까지 오릅니다. +3은 대승에서 활약했을 때, 그 위는 회견과 면담으로만 갑니다.
          </GuideRule>
          <GuideRule name="식는 속도">
            +3 이상은 다음 경기에 활약이 없으면 1씩 내려옵니다. -3 이하는 이긴 경기에 뛰면 1씩 풀립니다.
          </GuideRule>
          <GuideRule name="FFP와 패배">
            FFP 1단계면 질 때 사기가 {FFP_TIER1_LOSS_MORALE_EXTRA}단계, 2단계면 {FFP_TIER2_LOSS_MORALE_EXTRA}단계 더 떨어집니다.
            1단계로 봐주는 폭은 {ffpStage1Summary}이고, 그보다 더 쓰면 2단계입니다.
          </GuideRule>
          <GuideRule name="수석코치">
            라커룸·케미 코치는 패배로 떨어지는 사기를 {STAFF_COACH_MORALE_DEFENSE}단계 막습니다. 슈퍼서브·피지컬 코치는 65분 뒤
            체력 소모를 {Math.round(STAFF_COACH_LATE_STAMINA_REDUCTION * 100)}% 줄이고 교체 선수 OVR을 +{STAFF_COACH_SUB_OVR_LIFT.toFixed(1)} 올립니다.
          </GuideRule>
        </GuideRules>
      </div>

      {/* 6. Press Conference / Locker Room Events */}
      <div className="border-t border-line pt-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="hud-title hud-title--crimson text-[13px]">6. 기자회견과 라커룸 면담</div>
          <span className="text-[11px] text-slate-400 tabular-nums">질문 {eventCount}가지</span>
        </div>

        <GuideTable
          label="답변의 결과"
          template="9rem 5rem 5rem 1fr"
          columns={[
            { label: '답변', phone: 'line', hideLabelOnPhone: true },
            { label: '통하면' },
            { label: '어긋나면' },
            { label: '한계' },
          ]}
          rows={[
            {
              key: 'safe',
              cells: [
                <strong className="text-slate-200">안정</strong>,
                <span className="font-mono text-emerald-300">+1</span>,
                <span className="text-slate-500">없음</span>,
                <span className="text-slate-300">팀 +2, 선수 한 명 +3</span>,
              ],
            },
            {
              key: 'risky',
              cells: [
                <strong className="text-rose-300">성공 확률이 붙은 답변</strong>,
                <span className="font-mono text-emerald-300">+3 ~ +5</span>,
                <span className="font-mono text-rose-300">-2 ~ -3</span>,
                <span className="text-slate-300">+5</span>,
              ],
            },
          ]}
        />

        <GuideRules>
          <GuideRule name="한계">
            사기가 이미 한계보다 높으면 더 오르지 않습니다. 결과에는 실제로 바뀐 만큼만 나옵니다.
          </GuideRule>
          <GuideRule name="싱글플레이">
            연패나 대패, 녹아웃 전날, 막판 순위 싸움, 이변처럼 할 말이 있는 경기 뒤에만 창이 뜹니다. 한 시즌에 많아야{' '}
            {MOMENT_POPUP_SEASON_CAP}번이고 창 사이는 적어도 {MOMENT_POPUP_MIN_GAP}경기입니다.
          </GuideRule>
          <GuideRule name="핸드폰 문자">
            덜 급한 질문은 핸드폰으로 옵니다. 지난 경기나 다음 경기를 두고 물으면 다음 경기 전까지, 나머지는{' '}
            {INBOX_ANSWER_WINDOW}경기 안에 답하면 됩니다. 답하지 않아도 불이익은 없습니다.
          </GuideRule>
          <GuideRule name="멀티 리그">
            친구들이 같은 라운드에 함께 답합니다. 8라운드 이상 간격을 두고 한 시즌에 최대 4번입니다.
          </GuideRule>
        </GuideRules>
      </div>
    </div>
  );
}
