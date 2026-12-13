import { ACTIVE_PLAYERS, LEGEND_PLAYERS } from '../../engine/dataLoader';

export function AttributeRoutesGuideContent() {
  const totalPlayers = ACTIVE_PLAYERS.length + LEGEND_PLAYERS.length;

  return (
    <div className="space-y-3.5 pb-2 text-xs leading-relaxed text-slate-300 break-keep">
      {/* 1. Sub-Attributes System Overview */}
      <div className="border-t border-line pt-3.5 first:border-t-0 first:pt-0 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="hud-title text-[13px]">
            1. 선수 세부 능력치 체계 (필드 9대 항목 · GK 6대 항목 · OVR 정합성 ±2)
          </div>
          <span className="hud-chip border-emerald-500/40 bg-emerald-500/15 text-emerald-300">
            전 선수 {totalPlayers.toLocaleString()}명 적용
          </span>
        </div>

        <p className="text-[11px] text-slate-300">
          단일 OVR만으로는 구분되지 않던 선수 개성(예: 결정력형 9번 vs 크로스·스루패스 창조형 vs 폭발적 드리블러)을{' '}
          <strong className="text-white">세부 능력치(40~99)</strong>로 세분화했습니다. 선수 상세 모달에서 레이더 차트와 스탯 바, 아키타입 배지를 확인할 수 있으며 시너지·감독 궁합·사기·부상으로 변동된 실효 OVR이 세부 능력치에도 그대로 반영됩니다.
        </p>

        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          <div className="rounded-md bg-canvas p-2">
            <div className="font-mono text-[11px] font-black text-rose-300">SHO · 슈팅/결정력</div>
            <div className="mt-0.5 text-[10px] text-slate-400">박스 마무리, 중거리 슛, 승부차기·PK 성공률</div>
          </div>
          <div className="rounded-md bg-canvas p-2">
            <div className="font-mono text-[11px] font-black text-sky-300">PAS · 패스/시야</div>
            <div className="mt-0.5 text-[10px] text-slate-400">스루패스, 티키타카 연계, 점유율·도움 확률</div>
          </div>
          <div className="rounded-md bg-canvas p-2">
            <div className="font-mono text-[11px] font-black text-cyan-300">CRO · 크로스/킥</div>
            <div className="mt-0.5 text-[10px] text-slate-400">얼리 크로스, 컷백, 코너킥·직접 프리킥</div>
          </div>
          <div className="rounded-md bg-canvas p-2">
            <div className="font-mono text-[11px] font-black text-amber-300">DRI · 드리블/돌파</div>
            <div className="mt-0.5 text-[10px] text-slate-400">원맨 드리블 쇼, 1대1 돌파, PK 유도</div>
          </div>
          <div className="rounded-md bg-canvas p-2">
            <div className="font-mono text-[11px] font-black text-orange-300">AER · 헤더/공중볼</div>
            <div className="mt-0.5 text-[10px] text-slate-400">크로스·코너킥 헤더 경합, 공중볼 수비</div>
          </div>
          <div className="rounded-md bg-canvas p-2">
            <div className="font-mono text-[11px] font-black text-emerald-300">DEF · 수비/태클</div>
            <div className="mt-0.5 text-[10px] text-slate-400">드리블 차단, 슈팅 블록, 1대1 대인 방어</div>
          </div>
          <div className="rounded-md bg-canvas p-2">
            <div className="font-mono text-[11px] font-black text-yellow-300">PAC · 속도</div>
            <div className="mt-0.5 text-[10px] text-slate-400">최고 속도·첫걸음, 뒷공간 경주, 역습 침투, 1대1 돌파</div>
          </div>
          <div className="rounded-md bg-canvas p-2">
            <div className="font-mono text-[11px] font-black text-violet-300">PHY · 피지컬</div>
            <div className="mt-0.5 text-[10px] text-slate-400">힘·몸싸움·균형·점프, 공 지키기, 공중볼 경합</div>
          </div>
          <div className="rounded-md bg-sky-500/8 p-2">
            <div className="font-mono text-[11px] font-black text-sky-300">IQ · 판단/침착</div>
            <div className="mt-0.5 text-[10px] text-slate-400">빈 공간 읽기, 받으러 가기·수비 커버 협업, 압박 속 선택, 큰 경기 침착성</div>
          </div>
        </div>
        <div className="rounded-md bg-amber-500/8 p-2">
          <div className="font-mono text-[11px] font-black text-amber-200">GK · 6대 전문 스탯</div>
          <div className="mt-0.5 text-[10px] text-amber-100/80">DIV·HAN·REF·KIC(빌드업)·POS·IQ</div>
        </div>
        <p className="text-[11px] text-slate-400">
          <strong className="text-sky-300">IQ</strong>는 나이가 들수록 대체로 오르지만(10대 낮음 · 30대 유지·소폭 상승) 야말·벨링엄·페드리 같은 영재는 어려도 높습니다. 유스에는 드물게 <strong className="text-sky-300">축구 도사</strong> 태그가 붙어 일찍부터 높은 IQ로 등장하며, 실전 출전과 역할 성장으로 자랍니다. 2D 경기에서는 IQ가 높을수록 동료의 패스 출구 위기·1대1·압박 뒷공간을 빨리 읽고 정확한 자리로 움직이며, 공을 받고 결정하는 속도도 빠릅니다. 어떤 패스를 볼 수 있는지(시야)는 PAS가 맡습니다. <strong className="text-yellow-300">PAC</strong>와 <strong className="text-violet-300">PHY</strong>는 따로 매겨져 크고 강하지만 느린 선수, 빠르지만 가벼운 선수가 구분되고, 현역 선수는 실제 평가(EA SPORTS FC 27)를 기준으로 합니다.
        </p>
      </div>

      {/* 2. Staged Attack Chain & Scoring/Assist Routes */}
      <div className="border-t border-line pt-3.5 first:border-t-0 first:pt-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="hud-title hud-title--gold text-[13px]">
            2. 단계별 공격 체인 &amp; 다채로운 득점 · 어시스트 루트
          </div>
          <span className="text-[10px] text-slate-400">
            빌드업 → 찬스 루트 → 창출자(PAS/CRO/DRI) → 수비 경합(DEF/AER) → 마무리(SHO/AER)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-[11px] tabular-nums break-keep">
            <thead>
              <tr className="border-b border-line-strong text-slate-500">
                <th className="py-2.5 px-3 whitespace-nowrap">공격 루트</th>
                <th className="py-2.5 px-2.5 whitespace-nowrap">핵심 공격 능력치</th>
                <th className="py-2.5 px-2.5 whitespace-nowrap">상대 수비 경합</th>
                <th className="py-2.5 px-3 whitespace-nowrap">특징 &amp; 강화 전술</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              <tr>
                <td className="py-2.5 px-3 font-bold text-amber-300 whitespace-nowrap">🔥 원맨 드리블 쇼</td>
                <td className="py-2.5 px-2.5 font-mono text-slate-200 whitespace-nowrap">DRI · PHY · SHO</td>
                <td className="py-2.5 px-2.5 font-mono text-slate-400 whitespace-nowrap">수비수 DEF</td>
                <td className="py-2.5 px-3 text-slate-300">
                  측면·하프스페이스에서 수비 1~3명을 단독 드리블로 제치고 마무리 (단독 골 비중 높음)
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-bold text-cyan-300 whitespace-nowrap">🎯 얼리 크로스 · 컷백</td>
                <td className="py-2.5 px-2.5 font-mono text-slate-200 whitespace-nowrap">CRO · DRI → AER · SHO</td>
                <td className="py-2.5 px-2.5 font-mono text-slate-400 whitespace-nowrap">수비수 AER · DEF</td>
                <td className="py-2.5 px-3 text-slate-300">
                  측면 윙어·윙백의 높은 어시스트 비중, 9번 스트라이커의 헤더·발리·논스톱 마무리 (<strong className="text-emerald-300">측면 공략</strong> 강화)
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-bold text-emerald-300 whitespace-nowrap">⚡ 티키타카 · 스루패스</td>
                <td className="py-2.5 px-2.5 font-mono text-slate-200 whitespace-nowrap">PAS → PHY · SHO</td>
                <td className="py-2.5 px-2.5 font-mono text-slate-400 whitespace-nowrap">수비 라인 · GK</td>
                <td className="py-2.5 px-3 text-slate-300">
                  삼각형 원투패스 및 하프스페이스 킬패스 1대1 침투·칩슛 (<strong className="text-sky-300">점유율</strong> 강화)
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-bold text-orange-300 whitespace-nowrap">💨 압박 탈취 · 고속 역습</td>
                <td className="py-2.5 px-2.5 font-mono text-slate-200 whitespace-nowrap">PHY · PAS · SHO</td>
                <td className="py-2.5 px-2.5 font-mono text-slate-400 whitespace-nowrap">수비 복귀 속도</td>
                <td className="py-2.5 px-3 text-slate-300">
                  게겐프레싱 탈취 직후 속공 또는 낮은 블록 탈취 후 롱볼 뒷공간 침투 (<strong className="text-orange-300">게겐·역습</strong> 강화)
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-bold text-sky-300 whitespace-nowrap">🚀 중거리 · 컷인 감아차기</td>
                <td className="py-2.5 px-2.5 font-mono text-slate-200 whitespace-nowrap">SHO · DRI</td>
                <td className="py-2.5 px-2.5 font-mono text-slate-400 whitespace-nowrap">GK DIV · REF</td>
                <td className="py-2.5 px-3 text-slate-300">
                  2선 미드필더의 아크 정면 대포알 슈팅 및 인버티드 윙어의 파포스트 감아차기
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-bold text-rose-300 whitespace-nowrap">🚩 코너킥 · 프리킥 · PK</td>
                <td className="py-2.5 px-2.5 font-mono text-slate-200 whitespace-nowrap">CRO · AER · SHO</td>
                <td className="py-2.5 px-2.5 font-mono text-slate-400 whitespace-nowrap">수비 AER · GK</td>
                <td className="py-2.5 px-3 text-slate-300">
                  제공권 센터백·9번의 코너킥 헤더, 키커의 직접 프리킥, 크랙 드리블러의 PK 유도 (<strong className="text-teal-300">세트피스 장인</strong> 시 2.8배)
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Realistic Player Archetype Balance */}
      <div className="border-t border-line pt-3.5 first:border-t-0 first:pt-0 space-y-2.5">
        <div className="hud-title hud-title--sky text-[13px]">
          3. 선수 유형(아키타입)별 자연스러운 골 · 도움 균형
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-[11px]">
          <div className="rounded-md bg-canvas p-2.5 space-y-1">
            <div className="font-bold text-rose-300">
              정통 9번 / 완성형 스트라이커
            </div>
            <p className="text-slate-400">
              최상위 <code className="text-slate-200">SHO·AER·PHY</code>와 박스 점유 계수로 크로스 헤더·원터치·리바운드 득점 비중이 가장 높습니다. 연계형 9번은 어시스트도 함께 생산합니다.
            </p>
          </div>
          <div className="rounded-md bg-canvas p-2.5 space-y-1">
            <div className="font-bold text-cyan-300">
              크랙 &amp; 찬스메이커 윙어 · 10번
            </div>
            <p className="text-slate-400">
              뛰어난 <code className="text-slate-200">PAS·CRO·DRI</code>로 어시스트 창출 확률이 크게 높아지되, 준수한 <code className="text-slate-200">SHO</code>를 유지해 컷인 감아차기·침투 골도 자연스럽게 기록합니다.
            </p>
          </div>
          <div className="rounded-md bg-canvas p-2.5 space-y-1">
            <div className="font-bold text-emerald-300">
              수비수 · 윙백 · 골키퍼
            </div>
            <p className="text-slate-400">
              오버래핑 윙백은 크로스 도움, 볼플레잉 CB는 대각선 전환, 스토퍼 CB는 코너킥 헤더 골, 스위퍼 키퍼는 후방 빌드업과 승부차기 선방에 기여합니다.
            </p>
          </div>
        </div>
      </div>

      {/* 4. 2D Tactical Pitch Movement */}
      <div className="border-t border-line pt-3.5 first:border-t-0 first:pt-0 space-y-2">
        <div className="hud-title text-[13px]">
          4. 전술별 2D 피치 빌드업 · 오프더볼 · 수비 조직력 움직임
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-[11px] text-slate-300">
          <div className="rounded-md bg-canvas p-2.5">
            <strong className="text-sky-300">점유율 (티키타카)</strong>: GK가 전진해 후방 빌드업에 가담하고 풀백이 하프스페이스로 인버티드 진입, 삼각형 짧은 패스 연계를 전개합니다.
          </div>
          <div className="rounded-md bg-canvas p-2.5">
            <strong className="text-orange-300">게겐프레싱</strong>: 높은 수비 라인과 공 주변 3인 압박 트랩을 형성해 볼 탈취 직후 즉각 수직 전진합니다.
          </div>
          <div className="rounded-md bg-canvas p-2.5">
            <strong className="text-amber-300">선수비 후역습</strong>: 중앙을 좁힌 낮은 블록으로 수비하다가 탈취 즉시 빠른 윙어·ST에게 뒷공간 롱볼을 찔러줍니다.
          </div>
          <div className="rounded-md bg-canvas p-2.5">
            <strong className="text-emerald-300">측면 공략</strong>: 풀백이 터치라인으로 깊게 오버래핑하고, 윙어가 안쪽으로 좁히며 최전방 공격수가 박스로 쇄도해 크로스를 노립니다.
          </div>
        </div>
      </div>
    </div>
  );
}
