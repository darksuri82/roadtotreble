import type { ManagerEventTemplate } from '../types/condition';

/**
 * v11.4.0 Club Commercial, Sponsorship & Investment Decision Events (15 scenarios).
 * - Strictly Solo Career / 3-Season Dynasty only (never triggered in Story Mode or Multiplayer).
 * - Replaces ~23% of existing manager event triggers (max 4/season, min 7-match gap) — ZERO popup fatigue increase.
 * - Financial impacts (`deferredCashDeltaM`) are NEVER added to mid-season transferCashM;
 *   they settle at season's end in Offseason Step 2 (losses genuinely bite, final cash floored at €0M).
 */
export const COMMERCIAL_MANAGER_EVENTS: ManagerEventTemplate[] = [
  // 1. 유니폼 메인 스폰서 계약
  {
    id: 'com_shirt_sponsor',
    category: 'commercial',
    targetScope: 'team',
    trigger: 'commercial_opportunity',
    sceneIdOverride: 'commercial_sponsor_wall',
    title: '유니폼 가슴 메인 스폰서 입찰전',
    speakerLabel: '구단 커머셜 디렉터',
    prompt:
      '다음 시즌 유니폼 정면 스폰서 계약을 두고 3곳이 최종 제안서를 제출했습니다. 글로벌 완성차의 안정적 계약, 논란이 있지만 파격 조건을 내건 크립토·베팅 기업, 그리고 팬 여론이 우호적인 친환경 파트너 중 어느 쪽을 택하시겠습니까?',
    choices: [
      {
        id: 'com_shirt_safe',
        label: '글로벌 완성차 안정 계약 체결',
        toneTag: '안정 흑자',
        previewCashTag: '오프시즌 +€7M 확정',
        riskTier: 'safe',
        quote: '브랜드 신뢰도와 지급 안정성이 최우선입니다. 탄탄한 글로벌 완성차와 손잡겠습니다.',
        successEffect: {
          deferredCashDeltaM: 7,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName}, 글로벌 완성차와 메인 스폰서 체결… 탄탄한 재정 기반 확보',
          reactionText:
            '보드진과 후원사 모두 만족한 깔끔한 계약입니다. 오프시즌 재계약 자금으로 +€7M이 안전하게 확보되었습니다.',
        },
      },
      {
        id: 'com_shirt_risk',
        label: '크립토·베팅 기업 초고액 베팅',
        toneTag: '고수익 · 먹튀 리스크',
        previewCashTag: '성공 +€15M · 실패 -€6M',
        riskTier: 'high',
        successChance: 0.58,
        quote: '우승 경쟁엔 실탄이 필요합니다. 논란을 감수하더라도 최고액 제안에 사인하겠습니다.',
        successEffect: {
          deferredCashDeltaM: 15,
          teamMoraleDelta: -1,
          newsTone: 'mixed',
          newsHeadlineTemplate: '{teamName}, 파격 크립토 스폰서 계약 대박… 팬 여론 엇갈려도 +€15M 확보',
          reactionText:
            '현지 언론의 도덕성 비판이 잠시 이어졌지만 거액의 계약금이 정상 입금 확정되었습니다. 오프시즌 자금 +€15M 확보!',
        },
        failEffect: {
          deferredCashDeltaM: -6,
          teamMoraleDelta: -2,
          newsTone: 'deficit',
          newsHeadlineTemplate: '[충격] {teamName} 크립토 스폰서 규제 철퇴·지급 불능! 유니폼 교체비까지 적자',
          reactionText:
            '금융 당국의 규제로 스폰서가 돌연 파산하며 계약이 백지화되었습니다. 유니폼 긴급 재제작과 법무 비용으로 -€6M 손실이 발생했습니다.',
        },
      },
      {
        id: 'com_shirt_fan',
        label: '지역 친환경·공익 파트너십 선택',
        toneTag: '팬심 · 티켓 보너스',
        previewCashTag: '+€3M · 티켓 +€2M · 사기↑',
        riskTier: 'safe',
        quote: '우리 구단은 돈보다 품격과 지역사회가 먼저입니다. 팬들이 자랑스러워할 엠블럼을 달겠습니다.',
        successEffect: {
          deferredCashDeltaM: 3,
          ticketRevenueDeltaM: 2,
          teamMoraleDelta: 1,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName}, 돈 대신 품격 택했다… 친환경 메인 스폰서에 서포터즈 극찬',
          reactionText:
            '현지 서포터즈가 "진짜 근본 구단"이라며 열광했고, 유니폼 구매와 홈 구장 분위기가 함께 살아났습니다.',
        },
      },
    ],
  },

  // 2. 홈 구장 명명권(네이밍 라이츠) 매각
  {
    id: 'com_stadium_naming',
    category: 'commercial',
    targetScope: 'team',
    trigger: 'commercial_opportunity',
    sceneIdOverride: 'commercial_stadium_vip',
    title: '홈 구장 명명권(네이밍 라이츠) 매각 제안',
    speakerLabel: '구단 재무이사(CFO)',
    prompt:
      '다국적 통신 대기업이 우리 홈 구장 명명권을 거액에 매입하겠다고 나섰습니다. 막대한 오프시즌 자금을 확보할 절호의 기회지만, 오랜 전통 명칭을 아끼는 핵심 서포터즈의 거센 반발이 예상됩니다.',
    choices: [
      {
        id: 'com_naming_hybrid',
        label: '전통 명칭 병기 절충안 체결',
        toneTag: '절충 흑자',
        previewCashTag: '오프시즌 +€6M · 티켓 -€1M',
        riskTier: 'safe',
        quote: '구장 원래 이름을 유지한 채 후원사 이름을 병기하는 절충안으로 재정과 전통을 모두 지키겠습니다.',
        successEffect: {
          deferredCashDeltaM: 6,
          ticketRevenueDeltaM: -1,
          newsTone: 'mixed',
          newsHeadlineTemplate: '{teamName}, 홈 구장 명명권 병기 계약 체결… 팬덤 "아쉽지만 현실적 선택"',
          reactionText:
            '일부 원로 팬들의 볼멘소리는 있었지만 큰 갈등 없이 +€6M의 명명권 수익을 확보했습니다.',
        },
      },
      {
        id: 'com_naming_full',
        label: '단독 명명권 장기 매각 강행',
        toneTag: '거액 · 보이콧 리스크',
        previewCashTag: '성공 +€14M · 실패 티켓 -€5M',
        riskTier: 'high',
        successChance: 0.64,
        quote: '빅클럽들과 경쟁하려면 과감한 결단이 필요합니다. 단독 명명권으로 확실한 실탄을 챙기겠습니다.',
        successEffect: {
          deferredCashDeltaM: 14,
          ticketRevenueDeltaM: -2,
          teamMoraleDelta: -1,
          newsTone: 'scandal',
          newsHeadlineTemplate: '{teamName} 홈 구장 이름 바뀐다! +€14M 거액 확보 속 서포터즈 찬반 격돌',
          reactionText:
            '초반 반발은 거셌지만 막대한 재정 확보에 실리파 팬들이 돌아서며 계약이 성사되었습니다. 오프시즌 +€14M 확보!',
        },
        failEffect: {
          deferredCashDeltaM: 4,
          ticketRevenueDeltaM: -5,
          teamMoraleDelta: -2,
          newsTone: 'scandal',
          newsHeadlineTemplate: '[여론 악화] {teamName} 구장 명명권 강행에 서포터즈 보이콧 선언!',
          reactionText:
            '핵심 서포터즈가 경기장 앞 시위와 홈 경기 보이콧을 선언했습니다. 계약 조건도 대폭 삭감되고 홈 티켓 흥행까지 큰 타격을 입었습니다.',
        },
      },
      {
        id: 'com_naming_protect',
        label: '구장 전통 명칭 영구 수호 선언',
        toneTag: '팬심 폭발 · 티켓↑',
        previewCashTag: '티켓 +€4M · 팀 사기 +2',
        riskTier: 'safe',
        quote: '우리 홈 구장의 이름은 돈으로 살 수 있는 상품이 아닙니다. 제안을 정중히 거절합니다.',
        successEffect: {
          deferredCashDeltaM: 0,
          ticketRevenueDeltaM: 4,
          teamMoraleDelta: 2,
          newsTone: 'positive',
          newsHeadlineTemplate: '"{teamName}의 성지는 팔지 않는다" 명명권 거절 선언에 홈 구장 열기 폭발',
          reactionText:
            '현지 언론과 팬들이 일제히 박수를 보냈습니다! 홈 경기 예매율이 급등하며 시즌 티켓 수익 +€4M과 선수단 사기 상승을 이끌어냈습니다.',
        },
      },
    ],
  },

  // 3. 글로벌 OTT 다큐멘터리 촬영 계약
  {
    id: 'com_ott_docu',
    category: 'commercial',
    targetScope: 'team',
    trigger: 'commercial_opportunity',
    sceneIdOverride: 'commercial_ott_studio',
    title: '글로벌 OTT 구단 다큐멘터리 촬영 제안',
    speakerLabel: '미디어 홍보실장',
    prompt:
      '세계 최대 OTT 플랫폼이 {teamName}의 이번 시즌을 담은 다큐멘터리 시리즈 제작을 제안했습니다. 라커룸과 하프타임까지 전면 공개하면 엄청난 제작비를 받지만, 선수단 집중력 저하와 내부 갈등 유출 위험이 따릅니다.',
    choices: [
      {
        id: 'com_ott_limited',
        label: '훈련장·공식 일정만 제한 공개',
        toneTag: '안정 흑자',
        previewCashTag: '오프시즌 +€5M 확정',
        riskTier: 'safe',
        quote: '라커룸은 선수들만의 성역입니다. 훈련장과 미디어 구역 촬영만 허용하겠습니다.',
        successEffect: {
          deferredCashDeltaM: 5,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName}, 글로벌 OTT 다큐 제작 확정… "라커룸 비공개 원칙 지켰다"',
          reactionText:
            '선수단의 프라이버시를 지키면서도 글로벌 홍보 효과와 +€5M의 제작비를 깔끔하게 챙겼습니다.',
        },
      },
      {
        id: 'com_ott_allaccess',
        label: '라커룸·하프타임 밀착 올액세스',
        toneTag: '고수익 · 내분 리스크',
        previewCashTag: '성공 +€13M+티켓 · 실패 사기↓',
        riskTier: 'high',
        successChance: 0.55,
        quote: '우리 팀의 진짜 열정과 드라마를 전 세계에 보여줍시다. 올액세스 계약에 합의하겠습니다.',
        successEffect: {
          deferredCashDeltaM: 13,
          ticketRevenueDeltaM: 2,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName} 밀착 OTT 다큐 전 세계 흥행 대박! 글로벌 팬 유입·+€13M 쾌거',
          reactionText:
            '감독의 카리스마 넘치는 라커룸 연설이 전 세계에 화제가 되며 흥행 대박이 터졌습니다! 오프시즌 +€13M과 티켓 보너스 +€2M 확보!',
        },
        failEffect: {
          deferredCashDeltaM: 2,
          teamMoraleDelta: -2,
          starterMoraleDelta: -2,
          newsTone: 'scandal',
          newsHeadlineTemplate: '[유출 논란] {teamName} 다큐 촬영 중 라커룸 언쟁 포착… 선수단 분위기 급랭',
          reactionText:
            '편집본 유출로 선수들 간 민감한 언쟁이 보도되며 라커룸이 얼어붙었습니다. 수익은 쪼그라들고 선수단 사기가 크게 흔들립니다.',
        },
      },
      {
        id: 'com_ott_decline',
        label: '촬영 전면 거절 · 경기력 집중',
        toneTag: '라커룸 결속',
        previewCashTag: '팀·벤치 사기↑',
        riskTier: 'safe',
        quote: '지금 우리에게 필요한 건 카메라가 아니라 승점 3점입니다. 정중히 사양하겠습니다.',
        successEffect: {
          deferredCashDeltaM: 0,
          teamMoraleDelta: 1,
          benchMoraleDelta: 1,
          newsTone: 'positive',
          newsHeadlineTemplate: '{managerName} 감독, 거액 OTT 촬영 거절… "오직 그라운드에만 집중"',
          reactionText:
            '외부 소음을 단호히 차단한 감독의 결단에 라커룸 신뢰가 깊어졌습니다. 벤치 자원까지 하나 되어 뭉칩니다.',
        },
      },
    ],
  },

  // 4. 해외(아시아·북미) 프리시즌 투어 선계약
  {
    id: 'com_preseason_tour',
    category: 'commercial',
    targetScope: 'team',
    trigger: 'commercial_opportunity',
    sceneIdOverride: 'commercial_tour_stage',
    title: '해외(아시아·북미) 프리시즌 투어 선계약',
    speakerLabel: '글로벌 사업본부장',
    prompt:
      '시즌 종료 후 진행할 해외 프리시즌 투어 주최 측에서 거액의 선계약금을 제시했습니다. 3개국 순회 메가 투어는 엄청난 수익을 보장하지만, 장거리 이동과 흥행 실패 시 위약금 조항이 걸려 있습니다.',
    choices: [
      {
        id: 'com_tour_single',
        label: '단일 거점 단기 친선 투어 계약',
        toneTag: '안정 흑자',
        previewCashTag: '오프시즌 +€6M 확정',
        riskTier: 'safe',
        quote: '선수들 피로를 최소화하면서 해외 팬도 만날 수 있는 단일 도시 단기 투어로 합의합시다.',
        successEffect: {
          deferredCashDeltaM: 6,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName}, 여름 아시아 단일 거점 투어 확정… 실리와 컨디션 모두 잡았다',
          reactionText:
            '무리 없는 동선으로 해외 팬들의 환영과 +€6M의 투어 개런티를 안정적으로 확보했습니다.',
        },
      },
      {
        id: 'com_tour_mega',
        label: '3개국 강행군 메가 투어 선지급',
        toneTag: '고수익 · 위약금 리스크',
        previewCashTag: '성공 +€14M · 실패 -€5M',
        riskTier: 'high',
        successChance: 0.6,
        quote: '글로벌 브랜드 도약의 기회입니다. 3개국 메가 투어로 역대급 투어 수익을 끌어올립시다.',
        successEffect: {
          deferredCashDeltaM: 14,
          ticketRevenueDeltaM: 1,
          teamMoraleDelta: -1,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName} 3개국 메가 투어 전석 매진 예고! 오프시즌 +€14M 대박',
          reactionText:
            '일정이 빡빡해 선수들이 다소 부담을 느꼈지만, 현지 티켓이 10분 만에 매진되며 +€14M 수익이 확정되었습니다!',
        },
        failEffect: {
          deferredCashDeltaM: -5,
          teamMoraleDelta: -2,
          newsTone: 'deficit',
          newsHeadlineTemplate: '[투어 파행] {teamName} 해외 프로모터 부실로 메가 투어 취소… 위약금 손실',
          reactionText:
            '현지 프로모터의 준비 부실과 일정 충돌로 투어가 파행되며 선지급금 반환과 위약금 -€5M 손실이 발생했습니다.',
        },
      },
      {
        id: 'com_tour_europe',
        label: '유럽 내 근거리 회복 캠프 유지',
        toneTag: '컨디션 · 사기 최우선',
        previewCashTag: '+€2M · 팀 사기 +2',
        riskTier: 'safe',
        quote: '장거리 비행은 선수들에게 독입니다. 유럽 내 친선전으로 체력을 아끼겠습니다.',
        successEffect: {
          deferredCashDeltaM: 2,
          teamMoraleDelta: 2,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName}, 강행군 투어 대신 유럽 회복 캠프 선택… 선수단 대환영',
          reactionText:
            '선수들이 감독의 세심한 배려에 크게 고무되었습니다. 소폭의 친선전 수익(+€2M)과 사기 급상승을 얻었습니다.',
        },
      },
    ],
  },

  // 5. 레트로 유니폼 · 한정판 MD 대규모 투자
  {
    id: 'com_retro_merch',
    category: 'commercial',
    targetScope: 'team',
    trigger: 'commercial_opportunity',
    sceneIdOverride: 'commercial_megastore',
    title: '레트로 유니폼 · 한정판 MD 대규모 제작 투자',
    speakerLabel: '머천다이징 총괄',
    prompt:
      '구단 레트로 감성의 한정판 유니폼과 기념 굿즈 프로젝트가 기획되었습니다. 글로벌 대량 선생산에 올인하면 막대한 마진을 남길 수 있지만, 디자인 호불호가 갈려 재고가 남으면 큰 적자를 떠안게 됩니다.',
    choices: [
      {
        id: 'com_merch_preorder',
        label: '소량 예약 주문(프리오더) 생산',
        toneTag: '무리스크 흑자',
        previewCashTag: '오프시즌 +€5M 확정',
        riskTier: 'safe',
        quote: '재고 리스크는 남기지 않겠습니다. 확실한 예약 수요만큼만 고급 한정판으로 제작합시다.',
        successEffect: {
          deferredCashDeltaM: 5,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName} 한정판 레트로 유니폼 완판 행진… 알짜 +€5M 수익',
          reactionText:
            '예약 개시 당일 준비 수량이 깔끔히 완판되며 재고 부담 없이 +€5M 순수익을 챙겼습니다.',
        },
      },
      {
        id: 'com_merch_mass',
        label: '글로벌 대규모 선생산 올인 투자',
        toneTag: '대박 · 재고 적자 리스크',
        previewCashTag: '성공 +€13M · 실패 -€8M',
        riskTier: 'high',
        successChance: 0.6,
        quote: '이 디자인은 무조건 대박입니다. 전 세계 메가스토어에 대규모 물량을 풀겠습니다!',
        successEffect: {
          deferredCashDeltaM: 13,
          ticketRevenueDeltaM: 2,
          newsTone: 'positive',
          newsHeadlineTemplate: '[품절 대란] {teamName} 레트로 킷 전 세계 힙스터 강타! MD 매출 +€13M 대박',
          reactionText:
            '유명 셀럽들까지 착용하며 품절 대란이 터졌습니다! 오프시즌 +€13M 수익과 홈 구장 열기 상승(+€2M)까지 일석이조입니다.',
        },
        failEffect: {
          deferredCashDeltaM: -8,
          newsTone: 'deficit',
          newsHeadlineTemplate: '{teamName} 한정판 유니폼 디자인 혹평… 메가스토어 악성 재고 -€8M 적자',
          reactionText:
            '"실물 색감이 최악"이라는 팬들의 혹평 속에 대량 생산 물량이 창고에 쌓였습니다. 폐기·할인 손실 -€8M이 오프시즌 정산에 반영됩니다.',
        },
      },
      {
        id: 'com_merch_fan',
        label: '팬 디자인 공모 · 합리적 가격 출시',
        toneTag: '팬덤 열광 · 티켓↑',
        previewCashTag: '+€2M · 티켓 +€3M · 사기↑',
        riskTier: 'safe',
        quote: '마진을 줄이더라도 팬들이 직접 고른 디자인을 착한 가격에 보급합시다.',
        successEffect: {
          deferredCashDeltaM: 2,
          ticketRevenueDeltaM: 3,
          teamMoraleDelta: 1,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName} 팬 참여 레트로 킷 호평 릴레이… 홈 구장 물결 장관',
          reactionText:
            '관중석 전체가 구단 색깔의 새 유니폼으로 물들었습니다! 팬 충성도와 티켓 흥행 수익(+€3M)이 크게 올랐습니다.',
        },
      },
    ],
  },

  // 6. VIP 스카이박스 증축 공동 투자
  {
    id: 'com_vip_skybox',
    category: 'commercial',
    targetScope: 'team',
    trigger: 'commercial_opportunity',
    sceneIdOverride: 'commercial_stadium_vip',
    title: '홈 구장 VIP 스카이박스 증축 공동 투자',
    speakerLabel: '스타디움 시설본부장',
    prompt:
      '지역 대기업과 함께 홈 구장 상단부에 프리미엄 VIP 스카이박스를 증축하는 안건이 올라왔습니다. 완공 시 매치데이 티켓 수익이 크게 뛰지만, 자체 대규모 투자 시 공사 지연과 자재비 폭등 적자 위험이 존재합니다.',
    choices: [
      {
        id: 'com_vip_joint',
        label: '스폰서 지분 분할 소규모 리모델링',
        toneTag: '안정 · 티켓↑',
        previewCashTag: '+€3M · 티켓 +€2M 확정',
        riskTier: 'safe',
        quote: '초기 부담을 스폰서와 나누어 무리 없이 프리미엄 라운지를 개선하겠습니다.',
        successEffect: {
          deferredCashDeltaM: 3,
          ticketRevenueDeltaM: 2,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName}, 홈 구장 VIP 라운지 새 단장… 기업 고객 예매율 상승',
          reactionText:
            '공사 차질 없이 프리미엄 좌석이 개장되어 +€3M 계약금과 시즌 티켓 수익 +€2M을 안정적으로 올렸습니다.',
        },
      },
      {
        id: 'com_vip_expand',
        label: '구단 자체 대규모 스카이박스 증축',
        toneTag: '티켓 대박 · 공사 적자 리스크',
        previewCashTag: '성공 +€5M·티켓+€6M / 실패 -€9M',
        riskTier: 'high',
        successChance: 0.62,
        quote: '수익을 100% 구단이 가져오는 대규모 증축으로 유럽 최고 수준의 홈 구장을 만들겠습니다!',
        successEffect: {
          deferredCashDeltaM: 5,
          ticketRevenueDeltaM: 6,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName} 초호화 VIP 스카이박스 완판 개장! 홈 구장 매치데이 수익 폭증',
          reactionText:
            '기업 시즌권이 전량 조기 완판되며 대성공을 거뒀습니다! 오프시즌 +€5M과 시즌 티켓 수익 +€6M이 가산됩니다.',
        },
        failEffect: {
          deferredCashDeltaM: -9,
          ticketRevenueDeltaM: -1,
          newsTone: 'deficit',
          newsHeadlineTemplate: '[공사 차질] {teamName} 스카이박스 증축 지연·안전 재시공으로 -€9M 초과 지출',
          reactionText:
            '자재비 급등과 안전 점검 보완 명령이 겹쳐 공사가 지연되고 막대한 추가 공사비(-€9M)가 발생했습니다.',
        },
      },
      {
        id: 'com_vip_fanzone',
        label: '일반 응원석 쾌적화 · 팬존 개선',
        toneTag: '서포터즈 열기 · 티켓↑',
        previewCashTag: '-€2M · 티켓 +€5M · 사기↑',
        riskTier: 'safe',
        quote: 'VIP보다 매주 목청껏 응원하는 일반 팬들이 먼저입니다. 응원석과 팬존에 투자합시다.',
        successEffect: {
          deferredCashDeltaM: -2,
          ticketRevenueDeltaM: 5,
          teamMoraleDelta: 1,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName}, VIP 대신 일반 팬존 대대적 리뉴얼… "직관 만족도 리그 1위"',
          reactionText:
            '소액의 시설비(-€2M)를 들였지만 직관 만족도가 수직 상승해 티켓 수익 +€5M(순이익 +€3M)과 뜨거운 홈 분위기를 얻었습니다!',
        },
      },
    ],
  },

  // 7. 신흥 핀테크 기업 슬리브 스폰서
  {
    id: 'com_fintech_sleeve',
    category: 'commercial',
    targetScope: 'team',
    trigger: 'commercial_opportunity',
    sceneIdOverride: 'commercial_sponsor_wall',
    title: '신흥 핀테크 기업 유니폼 슬리브 스폰서',
    speakerLabel: '스폰서십 팀장',
    prompt:
      '급성장 중인 신흥 핀테크 기업이 유니폼 소매(슬리브) 스폰서로 시장가 2배에 가까운 거액을 제시했습니다. 다만 재무 건전성 검증이 완벽하지 않아 중도 파산·먹튀 우려가 제기되고 있습니다.',
    choices: [
      {
        id: 'com_sleeve_it',
        label: '검증된 중견 IT 기업과 안정 계약',
        toneTag: '안정 흑자',
        previewCashTag: '오프시즌 +€5M 확정',
        riskTier: 'safe',
        quote: '겉만 화려한 신생 업체보다 재무제표가 투명한 중견 기업이 훨씬 안전합니다.',
        successEffect: {
          deferredCashDeltaM: 5,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName}, 탄탄한 중견 IT 기업과 슬리브 스폰서 체결 (+€5M)',
          reactionText:
            '잡음 없이 깔끔하게 계약이 마무리되어 오프시즌 정산금 +€5M이 확정되었습니다.',
        },
      },
      {
        id: 'com_sleeve_fintech',
        label: '신흥 핀테크 초고액 조건 승부수',
        toneTag: '하이리스크 · 먹튀 주의',
        previewCashTag: '성공 +€14M · 실패 -€9M',
        riskTier: 'high',
        successChance: 0.52,
        quote: '기회는 위험 속에 있습니다. 지급 보증 조항을 걸고 초고액 계약을 밀어붙입시다.',
        successEffect: {
          deferredCashDeltaM: 14,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName} 핀테크 슬리브 스폰서 대성공! 유럽 최고액급 +€14M 수령 확정',
          reactionText:
            '우려를 깨고 해당 핀테크가 대규모 투자 유치에 성공하며 약속된 거액(+€14M)을 완납했습니다!',
        },
        failEffect: {
          deferredCashDeltaM: -9,
          teamMoraleDelta: -1,
          newsTone: 'deficit',
          newsHeadlineTemplate: '[스폰서 먹튀] {teamName} 핀테크 후원사 돌연 파산! 선수단 광고 소송까지 -€9M 손실',
          reactionText:
            '우려가 현실이 되었습니다. 후원사가 회계 부정으로 파산하며 대금 미수 및 연대 손해배상으로 -€9M의 뼈아픈 적자를 입었습니다.',
        },
      },
      {
        id: 'com_sleeve_local',
        label: '지역 유망 스타트업 상생 계약',
        toneTag: '지역 밀착 · 사기↑',
        previewCashTag: '+€3M · 팀 사기 +1',
        riskTier: 'safe',
        quote: '연고지 유망 기업과 함께 성장하는 건강한 파트너십을 만들겠습니다.',
        successEffect: {
          deferredCashDeltaM: 3,
          teamMoraleDelta: 1,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName}, 연고지 스타트업과 상생 슬리브 계약… 지역 언론 호평',
          reactionText:
            '지역 팬들과 언론의 따뜻한 응원이 이어지며 +€3M 수익과 온화한 구단 분위기를 얻었습니다.',
        },
      },
    ],
  },

  // 8. 핵심 스타 글로벌 광고 캠페인
  {
    id: 'com_star_global_ad',
    category: 'commercial',
    targetScope: 'team',
    trigger: 'commercial_opportunity',
    sceneIdOverride: 'commercial_ott_studio',
    title: '핵심 스타 글로벌 브랜드 광고 캠페인',
    speakerLabel: '커머셜 마케팅 실장',
    prompt:
      '글로벌 럭셔리 브랜드가 {teamName} 주축 공격진과 간판 스타를 앞세운 대규모 국제 광고 캠페인을 요청했습니다. 초상권 수익이 쏠쏠하지만, 시즌 중 잦은 촬영 일정이 선수단 집중력을 해칠 수 있습니다.',
    choices: [
      {
        id: 'com_ad_short',
        label: '휴식일 하루 단기 화보 촬영만 허용',
        toneTag: '안정 흑자',
        previewCashTag: '오프시즌 +€5M 확정',
        riskTier: 'safe',
        quote: '훈련 일정에 전혀 지장이 없는 범위에서 하루 단기 촬영만 승인하겠습니다.',
        successEffect: {
          deferredCashDeltaM: 5,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName} 간판 스타 화보 캠페인 공개… 절제된 일정 속 +€5M 확보',
          reactionText:
            '경기력에 지장 없이 깔끔하게 촬영을 마쳤고 구단 초상권 배분금 +€5M을 챙겼습니다.',
        },
      },
      {
        id: 'com_ad_global',
        label: '다국적 브랜드 대형 투어 광고 수락',
        toneTag: '고수익 · 집중력 리스크',
        previewCashTag: '성공 +€12M·티켓+€3M / 실패 사기↓',
        riskTier: 'medium',
        successChance: 0.6,
        quote: '우리 선수들이 세계적인 슈퍼스타로 도약할 무대입니다. 대형 캠페인을 진행합시다.',
        successEffect: {
          deferredCashDeltaM: 12,
          ticketRevenueDeltaM: 3,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName} 글로벌 럭셔리 캠페인 대히트! 스타 파워 폭발·티켓 매출 급등',
          reactionText:
            '전 세계 광고판을 장식한 캠페인이 대히트를 치며 구단 브랜드 가치와 티켓 수요(+€3M), 수익(+€12M)이 동반 급등했습니다!',
        },
        failEffect: {
          deferredCashDeltaM: 2,
          teamMoraleDelta: -1,
          secondaryGroup: 'FW',
          secondaryGroupDelta: -2,
          newsTone: 'scandal',
          newsHeadlineTemplate: '"축구보다 광고 찍느라 바쁘냐" {teamName} 주축 공격진 잦은 촬영에 팬 여론 싸늘',
          reactionText:
            '장시간 촬영 여파로 공격진 집중력 논란이 터지며 팬들의 비판이 쏟아졌고, 계약 보너스도 대부분 무산되었습니다.',
        },
      },
      {
        id: 'com_ad_focus',
        label: '시즌 집중 위해 광고 전면 고사',
        toneTag: '선발 집중력↑',
        previewCashTag: '선발 11인 사기 +2',
        riskTier: 'safe',
        quote: '트로피를 들어 올리면 광고는 지금보다 10배 더 들어옵니다. 지금은 축구가 전부입니다.',
        successEffect: {
          deferredCashDeltaM: 0,
          starterMoraleDelta: 2,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName}, 럭셔리 광고 거절하고 훈련 매진… 선발진 투지 최고조',
          reactionText:
            '선발 주축들이 감독의 결연한 우승 의지에 감화되어 경기장 안팎으로 눈빛이 달라졌습니다.',
        },
      },
    ],
  },

  // 9. 홈 구장 비시즌 대형 콘서트 대관
  {
    id: 'com_stadium_concert',
    category: 'commercial',
    targetScope: 'team',
    trigger: 'commercial_opportunity',
    sceneIdOverride: 'commercial_concert_pitch',
    title: '홈 구장 대형 월드투어 콘서트 대관 제안',
    speakerLabel: '경기장 운영 총괄',
    prompt:
      '세계적인 팝스타의 월드투어 측에서 A매치 휴식기 동안 우리 홈 구장 메인 피치 대관을 요청했습니다. 파격적인 대관료가 들어오지만, 대형 무대 설치로 잔디가 심각하게 훼손되면 복구 비용과 수비진 불만이 터질 수 있습니다.',
    choices: [
      {
        id: 'com_concert_plaza',
        label: '구장 외곽 광장 페스티벌만 허용',
        toneTag: '안정 흑자',
        previewCashTag: '오프시즌 +€4M 확정',
        riskTier: 'safe',
        quote: '그라운드 잔디는 절대 건드릴 수 없습니다. 스타디움 외곽 광장 대관만 허용하겠습니다.',
        successEffect: {
          deferredCashDeltaM: 4,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName}, 잔디 보호 원칙 속 구장 광장 페스티벌 대관 (+€4M)',
          reactionText:
            '그라운드 컨디션을 100% 보존하면서도 알짜 대관 수익 +€4M을 확보했습니다.',
        },
      },
      {
        id: 'com_concert_pitch',
        label: '메인 피치 대형 월드투어 대관 수락',
        toneTag: '고수익 · 잔디 훼손 리스크',
        previewCashTag: '성공 +€11M · 실패 -€6M',
        riskTier: 'medium',
        successChance: 0.62,
        quote: '특수 보호 매트를 깔면 충분합니다. 거액의 대관료로 구단 재정을 두둑이 채웁시다.',
        successEffect: {
          deferredCashDeltaM: 11,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName} 홈 구장 월드투어 콘서트 성료… 잔디 복구 완벽·+€11M 잭팟',
          reactionText:
            '철저한 보호 작업 덕분에 잔디 손상 없이 행사를 마쳤고, 대관료 +€11M이 오프시즌 자금에 적립되었습니다!',
        },
        failEffect: {
          deferredCashDeltaM: -6,
          secondaryGroup: 'DF_GK',
          secondaryGroupDelta: -2,
          newsTone: 'deficit',
          newsHeadlineTemplate: '[논두렁 잔디 참사] {teamName} 콘서트 후 피치 전면 훼손… 긴급 교체비 -€6M',
          reactionText:
            '우천 속 무대 철거로 잔디가 논두렁처럼 망가졌습니다. 긴급 전면 잔디 교체비로 -€6M 적자가 나고 수비진·GK 불만이 폭발했습니다.',
        },
      },
      {
        id: 'com_concert_refuse',
        label: '최상급 잔디 컨디션 보존 선언',
        toneTag: '수비·팀 사기↑',
        previewCashTag: '팀·수비/GK 사기 +1',
        riskTier: 'safe',
        quote: '우리 축구는 완벽한 잔디 위에서 완성됩니다. 대관 제안을 단호히 거절합니다.',
        successEffect: {
          deferredCashDeltaM: 0,
          teamMoraleDelta: 1,
          secondaryGroup: 'DF_GK',
          secondaryGroupDelta: 1,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName}, 거액 콘서트 대관 거절… "유럽 최고 잔디 품질 지킨다"',
          reactionText:
            '최상급 피치를 지켜낸 결정에 특히 패스 빌드업을 책임지는 수비진과 골키퍼가 크게 반겼습니다.',
        },
      },
    ],
  },

  // 10. 스포츠 데이터 · 스카우팅 스타트업 지분 투자
  {
    id: 'com_data_startup',
    category: 'commercial',
    targetScope: 'team',
    trigger: 'commercial_opportunity',
    sceneIdOverride: 'commercial_finance_desk',
    title: '스포츠 데이터 · 스카우팅 스타트업 지분 투자',
    speakerLabel: '전략기획실장',
    prompt:
      '차세대 경기 트래킹·스카우팅 분석 플랫폼을 개발 중인 스타트업이 구단 전략 투자자를 모집하고 있습니다. 글로벌 대기업 인수 시 엄청난 차익(엑시트)이 기대되지만, 실패하면 투자금 전액을 날릴 수 있습니다.',
    choices: [
      {
        id: 'com_startup_partner',
        label: '소액 기술 제휴 파트너십만 체결',
        toneTag: '안정 흑자',
        previewCashTag: '오프시즌 +€3M 확정',
        riskTier: 'safe',
        quote: '직접 자금 투자는 위험합니다. 구단 데이터 라이선스 제휴로 안정적 로열티만 받겠습니다.',
        successEffect: {
          deferredCashDeltaM: 3,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName}, 스포츠 데이터 기업과 스마트 제휴… 무리스크 +€3M 확보',
          reactionText:
            '리스크 없이 데이터 라이선스 수익 +€3M을 확보하며 실속을 챙겼습니다.',
        },
      },
      {
        id: 'com_startup_seed',
        label: '구단 자금 대규모 시드 지분 투자',
        toneTag: '초고수익 · 전액 손실 리스크',
        previewCashTag: '성공 +€16M · 실패 -€10M',
        riskTier: 'high',
        successChance: 0.5,
        quote: '축구의 미래는 데이터에 있습니다. 과감한 지분 투자로 대형 엑시트를 노리겠습니다!',
        successEffect: {
          deferredCashDeltaM: 16,
          newsTone: 'positive',
          newsHeadlineTemplate: '[잭팟] {teamName} 투자한 데이터 스타트업 글로벌 매각 대박! 차익 +€16M 회수',
          reactionText:
            '글로벌 빅테크가 해당 스타트업을 전격 인수하며 초대형 엑시트에 성공했습니다! 오프시즌 자금 +€16M 잭팟!',
        },
        failEffect: {
          deferredCashDeltaM: -10,
          newsTone: 'deficit',
          newsHeadlineTemplate: '[투자 실패] {teamName} 투자 스타트업 사업 철수… 구단 자금 -€10M 증발',
          reactionText:
            '기술 상용화에 실패한 스타트업이 사업을 접으며 투자금 -€10M이 전액 손실 처리되었습니다. 보드진의 책임론이 불거집니다.',
        },
      },
      {
        id: 'com_startup_internal',
        label: '외부 투자 보류 · 내부 스카우트진 격려',
        toneTag: '선수단·벤치 결속',
        previewCashTag: '벤치 멤버 사기 +2',
        riskTier: 'safe',
        quote: '무리한 외부 투자 대신 우리 현장의 눈과 선수단 육성에 집중하겠습니다.',
        successEffect: {
          deferredCashDeltaM: 0,
          benchMoraleDelta: 2,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName}, 외부 투자 대신 내부 전력·유망주 관찰 강화',
          reactionText:
            '현장 중심 기조에 출전 기회를 노리는 벤치 멤버들의 동기부여가 눈에 띄게 높아졌습니다.',
        },
      },
    ],
  },

  // 11. 시즌권 · 홈 경기 티켓 가격 정책
  {
    id: 'com_season_ticket',
    category: 'commercial',
    targetScope: 'team',
    trigger: 'commercial_opportunity',
    sceneIdOverride: 'commercial_boardroom',
    title: '시즌권 · 홈 경기 티켓 가격 정책 결정',
    speakerLabel: '구단 마케팅 본부장',
    prompt:
      '구단 재무팀이 물가 상승과 빅매치 수요 급증을 근거로 홈 경기 티켓 가격 인상을 건의했습니다. 다이내믹 프라이싱을 도입하면 티켓 매출이 크게 늘지만, 서포터즈의 거센 반발과 관중 이탈이 일어날 수 있습니다.',
    choices: [
      {
        id: 'com_ticket_mild',
        label: '물가 연동 소폭 조정',
        toneTag: '균형 증수',
        previewCashTag: '+€2M · 티켓 +€2M 확정',
        riskTier: 'safe',
        quote: '팬들이 납득할 수 있는 최소한의 물가 반영 수준으로만 조심스럽게 조정합시다.',
        successEffect: {
          deferredCashDeltaM: 2,
          ticketRevenueDeltaM: 2,
          newsTone: 'mixed',
          newsHeadlineTemplate: '{teamName}, 티켓 가격 소폭 인상 확정… 큰 잡음 없이 수익 보강',
          reactionText:
            '합리적인 폭의 조정 덕분에 팬 반발을 최소화하며 +€2M 및 티켓 수익 +€2M을 확보했습니다.',
        },
      },
      {
        id: 'com_ticket_dynamic',
        label: '빅매치 다이내믹 프라이싱 대폭 인상',
        toneTag: '고수익 · 관중 이탈 리스크',
        previewCashTag: '성공 +€4M·티켓+€6M / 실패 티켓-€4M',
        riskTier: 'high',
        successChance: 0.55,
        quote: '빅매치 수요가 넘쳐납니다. 시장 논리에 맞춘 프리미엄 티켓 정책으로 수익을 극대화합시다.',
        successEffect: {
          deferredCashDeltaM: 4,
          ticketRevenueDeltaM: 6,
          teamMoraleDelta: -1,
          newsTone: 'mixed',
          newsHeadlineTemplate: '{teamName} 빅매치 프리미엄 티켓 완판 행진… 비싸도 팔리는 흥행력',
          reactionText:
            '가격 비판이 있었지만 빅매치 직관 열기가 워낙 뜨거워 전석 매진이 이어졌습니다! +€4M과 티켓 수익 +€6M 대폭 상승!',
        },
        failEffect: {
          deferredCashDeltaM: -2,
          ticketRevenueDeltaM: -4,
          teamMoraleDelta: -2,
          newsTone: 'scandal',
          newsHeadlineTemplate: '[티켓값 폭동] "팬이 호구냐!" {teamName} 급격한 인상에 홈 구장 빈자리 속출',
          reactionText:
            '성난 팬들이 시즌권 환불 운동과 항의 걸개를 내걸었습니다. 예매율이 급락하며 티켓 수익 -€4M과 환불 손실 -€2M을 떠안았습니다.',
        },
      },
      {
        id: 'com_ticket_freeze',
        label: '시즌권 전격 동결 · 서포터즈 우대',
        toneTag: '팬심 폭발 · 만원 관중',
        previewCashTag: '티켓 +€3M · 팀 사기 +2',
        riskTier: 'safe',
        quote: '축구는 팬 없이는 아무것도 아닙니다. 올 시즌 티켓 가격을 전격 동결하겠습니다!',
        successEffect: {
          deferredCashDeltaM: 0,
          ticketRevenueDeltaM: 3,
          teamMoraleDelta: 2,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName}, 시즌권 전격 동결 선언! 감동한 팬들 매 경기 만원 관중 화답',
          reactionText:
            '가격은 묶었지만 홈 구장이 매 경기 가득 차면서 오히려 티켓 수익(+€3M)과 엄청난 홈 응원이 쏟아집니다!',
        },
      },
    ],
  },

  // 12. 글로벌 스포츠 용품사 재계약 협상
  {
    id: 'com_kit_supplier',
    category: 'commercial',
    targetScope: 'team',
    trigger: 'commercial_opportunity',
    sceneIdOverride: 'commercial_megastore',
    title: '글로벌 스포츠 용품사(킷 스폰서) 재계약 협상',
    speakerLabel: '구단 CEO',
    prompt:
      '글로벌 스포츠 용품사와의 킷 스폰서 재계약 테이블이 열렸습니다. 안정적으로 기본금을 높이는 계약과, 기본금을 줄이는 대신 우승·상위권 성과 연동 인센티브에 올인하는 파격 조건이 놓여 있습니다.',
    choices: [
      {
        id: 'com_kit_base',
        label: '안정적 기본금 상향 계약 선택',
        toneTag: '확정 대형 흑자',
        previewCashTag: '오프시즌 +€7M 확정',
        riskTier: 'safe',
        quote: '변동성보다는 확실한 기본금 인상이 장기 왕조 운영에 유리합니다.',
        successEffect: {
          deferredCashDeltaM: 7,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName}, 글로벌 용품사와 킷 스폰서 연장 체결… 확정 +€7M 확보',
          reactionText:
            '양측 모두 만족한 안정적 재계약으로 오프시즌 이적·재계약 자금 +€7M을 확보했습니다.',
        },
      },
      {
        id: 'com_kit_incentive',
        label: '성과·판매량 인센티브 올인 계약',
        toneTag: '대박 · 미달 손실 리스크',
        previewCashTag: '성공 +€15M · 실패 -€4M',
        riskTier: 'high',
        successChance: 0.58,
        quote: '우리 팀의 성적과 인기를 믿습니다. 로열티와 성과 보너스 비율을 최대치로 끌어올립시다!',
        successEffect: {
          deferredCashDeltaM: 15,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName} 킷 스폰서 인센티브 조항 대박! 유니폼 판매 폭주로 +€15M 잭팟',
          reactionText:
            '글로벌 유니폼 판매량과 성적 옵션이 모두 발동되며 무려 +€15M의 초대형 보너스가 확정되었습니다!',
        },
        failEffect: {
          deferredCashDeltaM: -4,
          newsTone: 'deficit',
          newsHeadlineTemplate: '{teamName}, 킷 스폰서 최소 판매량 조항 미달… 정산 정산금 -€4M 감액',
          reactionText:
            '해외 판매량 목표치를 채우지 못해 계약상 최소 보증 정산금(-€4M)을 반환하게 되었습니다.',
        },
      },
      {
        id: 'com_kit_academy',
        label: '아카데미·유스 장비 풀지원 포함 협상',
        toneTag: '육성 · 벤치 사기↑',
        previewCashTag: '+€4M · 벤치 사기 +2',
        riskTier: 'safe',
        quote: '현금 일부를 양보하더라도 아카데미와 스쿼드 전체의 최첨단 장비 지원을 받아냅시다.',
        successEffect: {
          deferredCashDeltaM: 4,
          benchMoraleDelta: 2,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName}, 유스·선수단 전폭 장비 지원 포함한 스마트 킷 재계약',
          reactionText:
            '알짜 현금(+€4M)과 함께 최상급 훈련 장비가 지급되어 젊은 선수들과 벤치 멤버 사기가 치솟았습니다.',
        },
      },
    ],
  },

  // 13. 지역 은행 · 구단 채권 유동성 리파이낸싱
  {
    id: 'com_club_bond',
    category: 'commercial',
    targetScope: 'team',
    trigger: 'commercial_opportunity',
    sceneIdOverride: 'commercial_finance_desk',
    title: '유럽 투자은행 · 구단 채권 리파이낸싱 제안',
    speakerLabel: '구단 재무이사(CFO)',
    prompt:
      '유럽 투자은행이 오프시즌 재계약 자금 확보를 위한 금융 패키지를 제안했습니다. 안정적인 저금리 유동성 약정과 고수익 구조화 채권 차익 거래 중 구단의 재무 노선을 선택해 주십시오.',
    choices: [
      {
        id: 'com_bond_safe',
        label: '저금리 단기 유동성 약정 체결',
        toneTag: '안정 유동성',
        previewCashTag: '오프시즌 +€5M 확정',
        riskTier: 'safe',
        quote: '위험한 금융 기법은 사양합니다. 저금리 우대 조건으로 안전한 유동성만 확보합시다.',
        successEffect: {
          deferredCashDeltaM: 5,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName}, 지역 은행과 우대 금리 리파이낸싱 완료… 재무 건전성 강화',
          reactionText:
            '기존 금융 비용을 절감하며 오프시즌 가용 자금 +€5M을 안전하게 확보했습니다.',
        },
      },
      {
        id: 'com_bond_structured',
        label: '고수익 구조화 채권 차익 거래',
        toneTag: '고수익 · 금리 폭탄 리스크',
        previewCashTag: '성공 +€13M · 실패 -€9M',
        riskTier: 'high',
        successChance: 0.56,
        quote: '금융 시장의 흐름을 활용할 때입니다. 구조화 채권으로 오프시즌 이적 자금을 불려봅시다.',
        successEffect: {
          deferredCashDeltaM: 13,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName} 보드진의 재무 승부수 적중! 채권 차익 +€13M 확보',
          reactionText:
            '금리 흐름이 구단에 완벽하게 유리하게 움직이며 +€13M의 금융 차익을 거뒀습니다!',
        },
        failEffect: {
          deferredCashDeltaM: -9,
          newsTone: 'deficit',
          newsHeadlineTemplate: '[재무 쇼크] {teamName} 구조화 채권 금리 급등 직격탄! 이자 손실 -€9M',
          reactionText:
            '유럽 금리가 급등하면서 파생 조항이 역풍으로 돌아왔습니다. -€9M의 금융 손실이 오프시즌 정산에서 차감됩니다.',
        },
      },
      {
        id: 'com_bond_debtfree',
        label: '무차입 건전 재정 원칙 고수',
        toneTag: '건전 경영 · 사기↑',
        previewCashTag: '+€2M · 팀 사기 +1',
        riskTier: 'safe',
        quote: '빚을 내서 이기는 구단은 오래가지 못합니다. 건전 재정으로 신뢰를 지키겠습니다.',
        successEffect: {
          deferredCashDeltaM: 2,
          teamMoraleDelta: 1,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName}, 무차입 건전 재정 천명… 리그 사무국·팬들 호평',
          reactionText:
            '신용등급 상승에 따른 이자 환급(+€2M)과 함께 구단 운영 안정감이 선수단에도 전해졌습니다.',
        },
      },
    ],
  },

  // 14. 해외 중계권 · 디지털 멤버십 론칭
  {
    id: 'com_broadcast_rights',
    category: 'commercial',
    targetScope: 'team',
    trigger: 'commercial_opportunity',
    sceneIdOverride: 'commercial_boardroom',
    title: '해외 디지털 멤버십 · 자체 중계 플랫폼 론칭',
    speakerLabel: '디지털 미디어 본부장',
    prompt:
      '해외 팬층이 급격히 늘어나며 유료 디지털 멤버십 사업이 제안되었습니다. 기존 플랫폼과 제휴해 안정적 수익을 나눌지, 대규모 개발비를 투입해 구단 자체 글로벌 스트리밍 앱을 출시할지 결정해 주십시오.',
    choices: [
      {
        id: 'com_digital_partner',
        label: '기존 글로벌 플랫폼 제휴 배포',
        toneTag: '안정 흑자',
        previewCashTag: '오프시즌 +€5M 확정',
        riskTier: 'safe',
        quote: '개발 리스크 없이 검증된 글로벌 플랫폼의 유통망을 활용해 안정적으로 수익을 내겠습니다.',
        successEffect: {
          deferredCashDeltaM: 5,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName}, 글로벌 디지털 멤버십 제휴 출범… 해외 수익 +€5M 확보',
          reactionText:
            '초기 비용 부담 없이 해외 유료 구독자가 빠르게 유입되며 +€5M 수익을 달성했습니다.',
        },
      },
      {
        id: 'com_digital_app',
        label: '자체 글로벌 스트리밍 앱 대규모 개발',
        toneTag: '대박 · 개발 적자 리스크',
        previewCashTag: '성공 +€14M·티켓+€2M / 실패 -€8M',
        riskTier: 'high',
        successChance: 0.54,
        quote: '플랫폼 수수료를 남에게 줄 수 없습니다. 구단 자체 스트리밍 앱으로 글로벌 시장을 평정합시다!',
        successEffect: {
          deferredCashDeltaM: 14,
          ticketRevenueDeltaM: 2,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName} 자체 스트리밍 앱 100만 구독 돌파! 디지털 수익 +€14M 신화',
          reactionText:
            '해외 팬들의 폭발적 가입으로 구단 자체 플랫폼이 대성공을 거뒀습니다! +€14M 수익과 글로벌 직관 관광객 증가(+€2M)!',
        },
        failEffect: {
          deferredCashDeltaM: -8,
          newsTone: 'deficit',
          newsHeadlineTemplate: '[서버 대란] {teamName} 자체 스트리밍 앱 접속 장애·환불 러시… -€8M 적자',
          reactionText:
            '빅매치 당일 서버가 마비되며 환불 요청이 빗발쳤습니다. 개발비와 보상금으로 -€8M의 큰 적자를 떠안았습니다.',
        },
      },
      {
        id: 'com_digital_free',
        label: '무료 하이라이트 개방 · 팬덤 저변 확대',
        toneTag: '팬덤 확장 · 티켓↑',
        previewCashTag: '+€1M · 티켓 +€4M · 사기↑',
        riskTier: 'safe',
        quote: '유료 장벽을 낮추고 누구나 우리 팀의 축구를 즐길 수 있게 열어둡시다. 팬이 늘면 구장도 찹니다.',
        successEffect: {
          deferredCashDeltaM: 1,
          ticketRevenueDeltaM: 4,
          teamMoraleDelta: 1,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName} 구단 콘텐츠 전면 무료 개방… 신규 팬 유입에 홈 예매 폭증',
          reactionText:
            '입소문을 타고 신규 팬이 대거 유입되며 홈 경기 직관 수요(+€4M)가 뚜렷하게 상승했습니다.',
        },
      },
    ],
  },

  // 15. 훈련장 네이밍 & 스포츠 음료 파트너십
  {
    id: 'com_naming_training',
    category: 'commercial',
    targetScope: 'team',
    trigger: 'commercial_opportunity',
    sceneIdOverride: 'commercial_tour_stage',
    title: '훈련장 네이밍 & 스포츠 음료 독점 파트너십',
    speakerLabel: '구단 스폰서십 디렉터',
    prompt:
      '신흥 글로벌 에너지드링크 브랜드가 훈련장 네이밍과 공식 음료 독점권을 두고 거액의 조건을 제시했습니다. 공격적인 마케팅으로 유명하지만, 성분·과장광고 구설에 휘말릴 우려도 있습니다.',
    choices: [
      {
        id: 'com_training_board',
        label: '훈련장 보드 광고 패키지 선택',
        toneTag: '안정 흑자',
        previewCashTag: '오프시즌 +€5M 확정',
        riskTier: 'safe',
        quote: '독점권 대신 안전한 훈련장 보드 광고 패키지로 깔끔하게 수익을 확보하겠습니다.',
        successEffect: {
          deferredCashDeltaM: 5,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName}, 훈련장 스폰서 패키지 계약 완료… 실속 +€5M 확보',
          reactionText:
            '선수단 훈련 루틴에 영향을 주지 않고 깔끔하게 +€5M의 스폰서 수익을 확보했습니다.',
        },
      },
      {
        id: 'com_training_energy',
        label: '글로벌 에너지드링크 독점 계약 강행',
        toneTag: '고수익 · 구설 위약금 리스크',
        previewCashTag: '성공 +€11M · 실패 -€6M',
        riskTier: 'medium',
        successChance: 0.62,
        quote: '젊고 역동적인 글로벌 브랜드와 손잡고 막대한 후원금을 챙기겠습니다.',
        successEffect: {
          deferredCashDeltaM: 11,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName}, 글로벌 에너지드링크 독점 파트너십 흥행… +€11M 확보',
          reactionText:
            '글로벌 바이럴 캠페인이 대박을 터뜨리며 +€11M의 후원금이 오프시즌 정산에 적립되었습니다!',
        },
        failEffect: {
          deferredCashDeltaM: -6,
          teamMoraleDelta: -1,
          newsTone: 'deficit',
          newsHeadlineTemplate: '[과장광고 파문] {teamName} 음료 스폰서 논란에 중도 해지… 위약금 -€6M',
          reactionText:
            '해당 음료의 과장광고 논란이 불거지자 리그 여론이 악화되어 계약을 급히 해지했고, 정산·위약금 -€6M 손실을 입었습니다.',
        },
      },
      {
        id: 'com_training_science',
        label: '스포츠 과학 회복 센터 공동 설립',
        toneTag: '주전 회복 · 사기↑',
        previewCashTag: '+€2M · 선발 사기 +2',
        riskTier: 'safe',
        quote: '후원금 일부를 스포츠 과학 회복 설비 투자로 돌려 선수단 몸 상태를 끌어올립시다.',
        successEffect: {
          deferredCashDeltaM: 2,
          starterMoraleDelta: 2,
          newsTone: 'positive',
          newsHeadlineTemplate: '{teamName}, 파트너사와 최첨단 회복 센터 개소… 주전 선수단 대만족',
          reactionText:
            '최첨단 회복 설비 도입에 주전 선수들이 크게 환호했습니다. 소액 수익(+€2M)과 함께 사기가 급상승합니다.',
        },
      },
    ],
  },
];
