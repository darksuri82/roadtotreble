import {
  BUSINESS_ACTIONS_MAX,
  BUSINESS_ACTIONS_PER_STRETCH,
  FRIENDLY_FATIGUE_MATCHES,
  FRIENDLY_FATIGUE_OVR,
  FRIENDLY_PLANS,
  SCOUT_REGIONS,
} from '../../engine/clubBusinessEngine';
import { CLUB_TIER_ORDER, CLUB_TIER_PROFILES, getBoardTarget } from '../../engine/clubTierEngine';
import { LEAGUES } from '../../engine/dataLoader';
import { INBOX_ANSWER_WINDOW } from '../../engine/managerPhoneEngine';
import { PLEDGE_STAKES, STORY_SEASON_CAP } from '../../engine/narrativePhoneEngine';
import type { ClubTierProfile } from '../../engine/clubTierEngine';
import { GuideRule, GuideRules } from './GuideRules';

const TH = 'px-1.5 py-1.5 font-bold break-keep sm:px-2.5';
const TD = 'px-1.5 py-2 whitespace-nowrap text-slate-200 sm:px-2.5';
const ROW_LABEL = 'px-1.5 py-2 font-bold text-slate-400 break-keep sm:px-2.5';

const ROWS: [string, (p: ClubTierProfile) => string][] = [
  ['드래프트 예산', (p) => `€${p.draftCapM}M`],
  ['드래프트 잔액 이월', (p) => `${Math.round(p.draftCarryRate * 100)}%`],
  ['개막 지원금', (p) => `€${p.openingGrantM}M`],
  ['FFP 1단계 허용 폭', (p) => `+${Math.round(p.ffpStage1Ratio * 100)}%`],
  ['구단주 유지비 분담', (p) => (p.upkeepSupportRate > 0 ? `${Math.round(p.upkeepSupportRate * 100)}%` : '없음')],
  ['기본 스폰서', (p) => `€${p.baseSponsorM}M`],
  ['이사회 지원금', (p) => `€${p.boardGrantM}M`],
  ['시작 평판', (p) => `${p.startingReputation}`],
  ['글로벌 랭킹', (p) => (p.rankingEligible ? '등록 가능' : '대상 아님')],
];

/** v12.89 guide: club tiers. v12.91: the manager's phone, which holds the club desk (solo careers). */
export function GuideClubTierSection() {
  return (
    <>
      <div id="guide-budget-tier" className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="hud-title text-[13px]">구단 체급 (싱글플레이)</div>
          <span className="hud-chip border-amber-400/40 bg-amber-500/15 text-amber-200">
            글로벌 랭킹은 스몰클럽 전용
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[11px] tabular-nums">
            <thead className="border-b border-line-strong text-slate-500">
              <tr>
                <th className={TH}>항목</th>
                {CLUB_TIER_ORDER.map((id) => (
                  <th key={id} className={TH}>
                    {CLUB_TIER_PROFILES[id].label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {ROWS.map(([label, read]) => (
                <tr key={label}>
                  <td className={ROW_LABEL}>{label}</td>
                  {CLUB_TIER_ORDER.map((id) => (
                    <td key={id} className={TD}>
                      {read(CLUB_TIER_PROFILES[id])}
                    </td>
                  ))}
                </tr>
              ))}
              {LEAGUES.map((league) => (
                <tr key={league.id}>
                  <td className={ROW_LABEL}>목표 · {league.koreanName}</td>
                  {CLUB_TIER_ORDER.map((id) => {
                    const { rank } = getBoardTarget(id, league.id);
                    return (
                      <td key={id} className={TD}>
                        {rank === 1 ? '우승' : `${rank}위 이내`}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-slate-300">
          <li>목표는 이사회가 바라는 리그 순위이고, 기본 스폰서는 평판 50일 때 금액입니다.</li>
          <li>체급은 내 팀의 살림만 바꿉니다. 상대 구단의 선수 능력치는 세 체급 모두 같습니다.</li>
          <li>이사회 지원금은 목표보다 한 순위 낮을 때마다 10%씩 줄고, 높을 때마다 10%씩 늘어납니다. 평판도 함께 움직여 다음 시즌 스폰서 금액이 달라집니다.</li>
          <li>오프시즌 정산이 적자면 이월 잔금에서 빠지고, 모자란 금액은 다음 시즌 수입에서 먼저 갚습니다.</li>
          <li>체급이 생기기 전에 시작한 커리어는 예전 규칙 그대로 이어지고, 명예의 전당에는 빅클럽으로 표시됩니다.</li>
        </ul>
      </div>

      <div id="guide-budget-business" className="scroll-mt-2 border-t border-line pt-3.5 space-y-2.5">
        <div className="hud-title text-[13px]">감독 핸드폰과 구단 업무</div>
        <p className="text-[11px] text-slate-300">
          시즌 화면과 챔피언스리그 화면의 [핸드폰], 클럽하우스의 감독 책상에서 엽니다. 스토리 모드, 드림 매치, 멀티플레이에는
          없습니다.
        </p>
        <GuideRules>
          <GuideRule name="메시지">
            홍보팀, 주장, 선수, 코치진, 사업팀, 기자, 상대 감독이 묻고 이사회, 스폰서, 에이전트, 옛 제자가 소식을 전합니다. 지난 경기나 다음
            경기를 두고 한 질문은 다음 경기 전까지, 나머지는 {INBOX_ANSWER_WINDOW}경기 안에 답하면 됩니다. 답하지 않아도
            불이익은 없습니다.
          </GuideRule>
          <GuideRule name="상대 감독, 옛 제자, 기자">
            셋을 합쳐 한 시즌에 {STORY_SEASON_CAP}번까지 연락합니다. 답한 말은 바로 기사로 나옵니다. 상대 감독에게 큰소리를 쳤다면 그
            경기에서 이겼을 때 팀 사기 +{PLEDGE_STAKES.win}, 졌을 때 {PLEDGE_STAKES.loss}입니다.
          </GuideRule>
          <GuideRule name="구단 업무">
            스폰서, 친선, 유스, 수지를 봅니다. 구단 체급을 고르고 시작한 커리어에만 있습니다.
          </GuideRule>
          <GuideRule name="구단 현황">이사회 목표와 지금 순위, 이적 자금, 평판, 팀 사기, 스폰서 계약을 봅니다.</GuideRule>
          <GuideRule name="다음 시즌">지난 문자와 이사회 평가는 새 시즌에도 남습니다.</GuideRule>
        </GuideRules>
        <p className="pt-1 text-[11px] text-slate-300 tabular-nums">
          <strong className="text-slate-100">구단 업무의 행동:</strong> 시즌을 네 구간으로 나눠 구간마다{' '}
          {BUSINESS_ACTIONS_PER_STRETCH}회를 받고, 최대 {BUSINESS_ACTIONS_MAX}회까지 모읍니다. 스폰서 미팅, 친선 경기,
          유스 스카우트, 유스 매각에 1회씩 듭니다.
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-[11px]">
          <div className="rounded-md bg-canvas p-2.5">
            <div className="font-bold text-emerald-300">스폰서 미팅</div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-300">
              <li>한 번에 선급금형, 절충형, 성과형 세 제안이 들어옵니다.</li>
              <li>선급금, 보너스, 위약금, 목표를 조율합니다. 거절당할 때마다 상대의 인내심이 줄고, 바닥나면 제안이 사라집니다.</li>
              <li>목표는 계약 뒤 리그 경기만 셉니다. 놓치면 모자란 만큼 위약금을 내고 평판이 떨어집니다.</li>
              <li>계약은 한 번에 하나만 진행됩니다.</li>
            </ul>
          </div>
          <div className="rounded-md bg-canvas p-2.5">
            <div className="font-bold text-sky-300">친선 경기</div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-300">
              {FRIENDLY_PLANS.map((p) => (
                <li key={p.id}>
                  {p.label}: 수익 {Math.round(p.cashShare * 100)}%
                  {p.id === 'reserves' ? ' · 피로 없음, 벤치 사기 +1' : ` · ${p.id === 'first_team' ? '선발 11명' : '선발 5명'} 피로`}
                </li>
              ))}
              <li>
                피로는 다음 {FRIENDLY_FATIGUE_MATCHES}경기 동안 OVR {FRIENDLY_FATIGUE_OVR}입니다. 거듭할수록 수익이 20%씩 줄어듭니다.
              </li>
            </ul>
          </div>
          <div className="rounded-md bg-canvas p-2.5">
            <div className="font-bold text-amber-300">유스 스카우트와 매각</div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-300">
              <li>
                출장지는 {SCOUT_REGIONS.map((r) => `${r.label}(€${r.tripCostM}M)`).join(', ')}입니다. 남미는 대박과 쪽박이 크게 갈리고, 아시아는 계약금이 쌉니다.
              </li>
              <li>데려온 유스는 아카데미에서 1군으로 올리거나, 사 갈 구단을 찾아 팝니다.</li>
            </ul>
          </div>
          <div className="rounded-md bg-canvas p-2.5">
            <div className="font-bold text-rose-300">매각과 재계약 협상</div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-300">
              <li>이적료는 더 부르고, 재계약 요구액은 깎아 봅니다. 버튼의 숫자는 상대가 받아들일 확률입니다.</li>
              <li>상대의 인내심이 바닥나면 매각 상대는 떠나고, 재계약은 요구액이 오릅니다.</li>
              <li>협상은 행동을 쓰지 않습니다.</li>
            </ul>
          </div>
        </div>
      </div>
    </>
  );
}
