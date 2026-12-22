import { ACTIVE_PLAYERS, LEGEND_PLAYERS } from '../../engine/dataLoader';
import { GuideRule, GuideRules } from './GuideRules';
import { GuideTable } from './GuideTable';

const ATTACK_ROUTES: { name: string; tone: string; attrs: string; stops: string; scene: string }[] = [
  {
    name: '단독 돌파',
    tone: 'text-amber-300',
    attrs: 'DRI · PAC · SHO',
    stops: '수비수 DEF',
    scene: '혼자 수비를 제치고 끝냅니다. 도움 없는 골이 많습니다.',
  },
  {
    name: '얼리 크로스 · 컷백',
    tone: 'text-cyan-300',
    attrs: 'CRO · DRI → AER · SHO',
    stops: '수비수 AER · DEF',
    scene: '윙어와 윙백이 올리고 9번이 머리나 발로 끝냅니다. 측면 전술에서 늘어납니다.',
  },
  {
    name: '원투와 스루패스',
    tone: 'text-emerald-300',
    attrs: 'PAS → PAC · SHO',
    stops: '수비 라인 · GK',
    scene: '짧게 주고받다 수비 사이로 찔러 1대1을 만듭니다. 점유율 전술에서 늘어납니다.',
  },
  {
    name: '압박 탈취 · 역습',
    tone: 'text-orange-300',
    attrs: 'PAC · PAS · SHO',
    stops: '수비 복귀 속도',
    scene: '공을 뺏자마자 뒷공간으로 달립니다. 압박과 역습 전술에서 늘어납니다.',
  },
  {
    name: '중거리 · 감아차기',
    tone: 'text-sky-300',
    attrs: 'SHO · DRI',
    stops: 'GK DIV · REF',
    scene: '미드필더가 박스 앞에서 때리거나, 반대발 윙어가 안으로 들어와 먼 쪽 골대로 감아 찹니다.',
  },
  {
    name: '코너킥 · 프리킥 · PK',
    tone: 'text-rose-300',
    attrs: 'CRO · AER · SHO',
    stops: '수비 AER · GK',
    scene: '센터백과 9번의 헤더, 키커의 직접 프리킥. 세트피스 장인 감독이면 코너킥과 프리킥이 2.8배 자주 나옵니다.',
  },
];

const FIELD_ATTRS: { name: string; tone: string; detail: string }[] = [
  { name: 'SHO · 슈팅', tone: 'text-rose-300', detail: '마무리, 중거리 슛, 페널티킥과 승부차기' },
  { name: 'PAS · 패스', tone: 'text-sky-300', detail: '스루패스와 연계, 점유율, 도움' },
  { name: 'CRO · 크로스', tone: 'text-cyan-300', detail: '얼리 크로스, 컷백, 코너킥과 직접 프리킥' },
  { name: 'DRI · 드리블', tone: 'text-amber-300', detail: '1대1 돌파, 페널티킥 얻어 내기' },
  { name: 'AER · 공중볼', tone: 'text-orange-300', detail: '크로스와 코너킥 헤더, 공중볼 수비' },
  { name: 'DEF · 수비', tone: 'text-emerald-300', detail: '태클, 슈팅 막기, 대인 방어' },
  { name: 'PAC · 속도', tone: 'text-yellow-300', detail: '뒷공간 달리기, 역습 침투, 첫걸음' },
  { name: 'PHY · 피지컬', tone: 'text-violet-300', detail: '몸싸움, 균형, 공 지키기, 점프' },
  { name: 'IQ · 판단', tone: 'text-sky-300', detail: '빈자리 찾기, 압박 속 선택, 큰 경기에서의 침착함' },
];

export function AttributeRoutesGuideContent() {
  const totalPlayers = ACTIVE_PLAYERS.length + LEGEND_PLAYERS.length;

  return (
    <div className="space-y-3.5 pb-2 text-xs leading-relaxed text-slate-300 break-keep">
      {/* 1. Sub-Attributes System Overview */}
      <div className="border-t border-line pt-3.5 first:border-t-0 first:pt-0 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="hud-title text-[13px]">1. 세부 능력치 (필드 9개 · GK 6개)</div>
          <span className="text-[11px] text-slate-400 tabular-nums">선수 {totalPlayers.toLocaleString()}명</span>
        </div>

        <p className="text-[11px] text-slate-300">
          OVR이 같아도 골잡이, 도우미, 드리블러가 갈리도록 능력치를{' '}
          <strong className="text-white">40~99</strong>로 나눴습니다. 사기, 부상, 시너지로 바뀐 OVR만큼 세부 능력치도 함께
          움직입니다.
        </p>

        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {FIELD_ATTRS.map((a) => (
            <div key={a.name} className="rounded-md bg-canvas p-2">
              <div className={`font-mono text-[11px] font-black ${a.tone}`}>{a.name}</div>
              <div className="mt-0.5 text-[11px] text-slate-400">{a.detail}</div>
            </div>
          ))}
        </div>
        <GuideRules>
          <GuideRule name="골키퍼">
            다이빙(DIV), 캐치(HAN), 반사 신경(REF), 킥(KIC), 위치 선정(POS), IQ 여섯 가지로 봅니다.
          </GuideRule>
          <GuideRule name="IQ">
            높을수록 빈자리를 먼저 찾고 더 빨리 결정합니다. 어떤 패스가 보이는지(시야)는 PAS가 맡습니다.
          </GuideRule>
          <GuideRule name="IQ와 나이">
            대체로 나이가 들며 오르지만 야말, 벨링엄, 페드리는 어려도 높습니다. 유스에도 드물게 <strong className="text-sky-300">축구 도사</strong>가 나옵니다.
          </GuideRule>
          <GuideRule name="속도와 힘">
            PAC와 PHY는 따로 매깁니다. 현역 선수는 EA SPORTS FC 27의 평가를 바탕으로 합니다.
          </GuideRule>
        </GuideRules>
      </div>

      {/* 2. Attack Chain & Scoring/Assist Routes */}
      <div className="border-t border-line pt-3.5 first:border-t-0 first:pt-0 space-y-3">
        <div className="space-y-1">
          <div className="hud-title hud-title--gold text-[13px]">2. 골이 나오는 길</div>
          <p className="text-[11px] text-slate-400">찬스를 만드는 선수, 막는 수비, 마무리하는 선수의 능력치를 차례로 견줍니다.</p>
        </div>

        <GuideTable
          label="골이 나오는 길"
          template="8.5rem 9.5rem 7.5rem 1fr"
          columns={[
            { label: '공격 방법', phone: 'line', hideLabelOnPhone: true },
            { label: '공격 능력치', hideLabelOnPhone: true },
            { label: '막는 쪽' },
            { label: '어떤 장면인가', phone: 'line', hideLabelOnPhone: true },
          ]}
          rows={ATTACK_ROUTES.map((r) => ({
            key: r.name,
            cells: [
              <strong className={r.tone}>{r.name}</strong>,
              <span className="font-mono text-slate-200">{r.attrs}</span>,
              <span className="font-mono text-slate-400">{r.stops}</span>,
              <span className="text-slate-300">{r.scene}</span>,
            ],
          }))}
        />
      </div>

      {/* 3. Player archetypes */}
      <div className="border-t border-line pt-3.5 first:border-t-0 first:pt-0 space-y-2.5">
        <div className="hud-title hud-title--sky text-[13px]">3. 누가 넣고 누가 돕나</div>
        <GuideRules>
          <GuideRule name="9번 스트라이커">
            크로스를 머리로, 흐른 공을 발로 넣습니다. 골이 가장 많고, 연계형이면 도움도 올립니다.
          </GuideRule>
          <GuideRule name="윙어와 10번">
            도움이 많습니다. SHO가 받쳐 주면 안으로 파고들어 감아 차는 골도 나옵니다.
          </GuideRule>
          <GuideRule name="수비수와 골키퍼">
            윙백은 크로스로 돕고 센터백은 코너킥에서 머리로 넣습니다. 스위퍼 키퍼는 뒤에서 공을 풀어 줍니다.
          </GuideRule>
        </GuideRules>
      </div>

      {/* 4. 2D Tactical Pitch Movement */}
      <div className="border-t border-line pt-3.5 first:border-t-0 first:pt-0 space-y-2.5">
        <div className="hud-title text-[13px]">4. 전술마다 다른 경기 모습</div>
        <GuideRules>
          <GuideRule name={<span className="text-sky-300">점유율</span>}>
            골키퍼까지 공을 돌리고 풀백이 안쪽으로 들어와 짧게 이어 갑니다.
          </GuideRule>
          <GuideRule name={<span className="text-orange-300">압박</span>}>
            라인을 올리고 셋이 에워싸 공을 뺏은 뒤 곧장 앞으로 찌릅니다.
          </GuideRule>
          <GuideRule name={<span className="text-amber-300">역습</span>}>
            가운데를 잠그고 버티다가, 뺏는 순간 윙어와 ST의 뒷공간으로 길게 보냅니다.
          </GuideRule>
          <GuideRule name={<span className="text-emerald-300">측면</span>}>
            풀백이 터치라인을 타고 올라가고, 최전방은 박스로 뛰어들어 크로스를 기다립니다.
          </GuideRule>
        </GuideRules>
      </div>
    </div>
  );
}
