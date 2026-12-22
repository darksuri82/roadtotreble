import type {
  StoryScenarioDataBundle,
  StoryScenarioId,
  StoryScenarioMeta,
} from '../../types/storyMode';

export const STORY_SCENARIOS: readonly StoryScenarioMeta[] = [
  {
    id: '1516_leicester',
    seasonLabel: '15-16',
    clubName: '레스터 시티',
    clubShortName: 'LEI',
    title: '5000분의 1의 기적',
    subtitle: '강등 후보에서 프리미어리그 우승까지',
    leagueId: 'epl',
    leagueLabel: '15-16 EPL',
    cupLabel: 'FA 컵',
    hasUcl: false,
    difficulty: '극한',
    accentColor: '#3b82f6',
    clubProfile: {
      name: '레스터 시티',
      shortName: 'LEI',
      primaryColor: '#003090',
      secondaryColor: '#FDBE11',
      pattern: 'solid',
    },
    managerName: '클라우디오 라니에리',
    managerAvatar: {
      gender: 'male',
      skinTone: 'peach',
      hairStyle: 'parted',
      hairColor: 'silver',
      outfit: 'navy_coat',
    },
    defaultFormation: '4-4-2',
    defaultTactic: 'counter',
    managerTraitOptions: [
      {
        traitId: 'underdog_killer',
        tag: '당시 방식 · 언더독',
        pitch: '강팀을 만나면 수비가 단단해지고 역습이 살아나는 운영',
      },
      {
        traitId: 'direct_football',
        tag: '대안 1 · 바디 직선 역습',
        pitch: '롱패스와 뒷공간 침투로 바디에게 공을 몰아주는 축구',
      },
      {
        traitId: 'defensive_architect',
        tag: '대안 2 · 1-0 짠물 수비',
        pitch: '모건·후트·캉테로 후반 1-0을 지키는 수비',
      },
    ],
    cashBudgetM: 35,
    cashBudgetNote: '승격 2년 차 레스터 재정 (€35M)',
    transferRule: 'winter_1_only',
    allowUclTransferWindow: false,
    transferRuleLabel: '겨울 1회 이적시장(19R) · 유스 콜업 · FA 상시 · €35M',
    transferRuleReason:
      '겨울 1회(19R) 이적시장이 열립니다. 같은 리그 19팀과 다른 4대 리그 상위 4팀씩, 모두 35구단과 사고팝니다. 유스 콜업(€0)은 언제든, FA 영입은 한 시즌 2명까지 됩니다.',
    checklist: [
      {
        id: 'lei_epl_title',
        starIndex: 1,
        shortLabel: 'EPL 우승',
        detail: '15-16 프리미어리그 1위',
      },
      {
        id: 'lei_trio_vardy',
        starIndex: 2,
        shortLabel: '3인방 중 2명 각성 & 바디 20골+',
        detail: '바디·마레즈·캉테 중 2명 이상 각성, 바디 리그 20골 이상',
      },
      {
        id: 'lei_double_or_85',
        starIndex: 3,
        shortLabel: 'FA 컵 더블 또는 승점 85+',
        detail: 'EPL과 FA 컵 동시 우승, 또는 리그 승점 85점 이상',
      },
    ],
    historicalLeagueRecord: { rank: 1, points: 81 },
    introSlides: [
      {
        id: 'lei-1',
        chapterLabel: 'CHAPTER 01',
        eraTag: '2015년 8월 · 킹 파워 스타디움',
        title: '도박사들의 배당, 5000 대 1',
        narrative:
          '레스터는 지난 시즌 4월까지 꼴찌였습니다. 마지막 아홉 경기에서 일곱 번 이겨 14위로 살아남았습니다. 새 감독 라니에리는 아홉 달 전 페로 제도에 지고 그리스 대표팀에서 경질된 사람입니다.',
        quote: '“목표는 승점 40점입니다. 그다음은 40점을 따고 나서 이야기하죠.”',
        backdrop: 'king_power_night',
        characters: [
          {
            name: '라니에리',
            roleLabel: '감독',
            kind: 'manager',
            x: 130,
            emblem: 'shield',
          },
        ],
      },
      {
        id: 'lei-2',
        chapterLabel: 'CHAPTER 02',
        eraTag: '8부 리그에서, 프랑스 2부에서',
        title: '공장에서 퇴근하고 뛰던 스트라이커',
        narrative:
          '바디는 공장에서 일하며 8부 리그를 뛰었습니다. 마레즈는 프랑스 2부 르아브르에 있었고, 캉테는 올여름 캉에서 왔습니다. 셋 다 비싸게 산 선수는 아닙니다. 대신 공을 뺏으면 패스 두 번으로 골문 앞까지 갑니다.',
        quote: '“뺏으면 고개부터 들어. 내가 벌써 뛰고 있을 테니까.”',
        backdrop: 'counter_sprint',
        characters: [
          {
            name: '마레즈',
            shirtNumber: 26,
            kind: 'player',
            player: { id: 's1516_lei_1516_mahrez', nationalityCode: 'DZ', position: 'MF', mainPositions: ['RM', 'RW'] },
            x: 74,
            emblem: 'ball',
          },
          {
            name: '바디',
            shirtNumber: 9,
            kind: 'player',
            player: { id: 's1516_lei_1516_vardy', nationalityCode: 'GB-ENG', position: 'FW', mainPositions: ['ST'] },
            x: 130,
            emblem: 'bolt',
          },
          {
            name: '캉테',
            shirtNumber: 14,
            kind: 'player',
            player: { id: 's1516_lei_1516_kante', nationalityCode: 'FR', position: 'MF', mainPositions: ['CM', 'CDM'] },
            x: 186,
            emblem: 'lungs',
          },
        ],
      },
      {
        id: 'lei-3',
        chapterLabel: 'CHAPTER 03',
        eraTag: '15-16 시즌 · 38라운드',
        title: '실제 레스터는 세 번만 졌다',
        narrative:
          '그해 레스터의 승점은 81점이었습니다. 같은 선수단과 €35M으로 시작합니다. 이적시장은 겨울 19라운드 한 번뿐이라, 그 전에 다치는 선수가 나오면 유스와 FA로 메워야 합니다.',
        quote: '“딜리 딩, 딜리 동! 이제 깨어날 시간입니다.”',
        backdrop: 'underdog_crown',
        trophy: 'epl_league',
        characters: [
          {
            name: '슈마이켈',
            shirtNumber: 1,
            kind: 'player',
            player: { id: 's1516_lei_1516_schmeichel', nationalityCode: 'DK', position: 'GK', mainPositions: ['GK'] },
            x: 68,
          },
          {
            name: '바디',
            shirtNumber: 9,
            kind: 'player',
            player: { id: 's1516_lei_1516_vardy', nationalityCode: 'GB-ENG', position: 'FW', mainPositions: ['ST'] },
            x: 130,
            emblem: 'crown',
          },
          {
            name: '모건',
            shirtNumber: 5,
            kind: 'player',
            player: { id: 's1516_lei_1516_morgan', nationalityCode: 'JM', position: 'DF', mainPositions: ['CB'] },
            x: 192,
          },
        ],
      },
    ],
    isPlayable: true,
  },
  {
    id: '0708_manutd',
    seasonLabel: '07-08',
    clubName: '맨체스터 유나이티드',
    clubShortName: 'MUN',
    title: '세 개의 폐, 박지성 에이스 프로젝트',
    subtitle: '모스크바 결승 명단에 없던 박지성을 결승 선발로',
    leagueId: 'epl',
    leagueLabel: '07-08 EPL',
    cupLabel: 'FA 컵',
    hasUcl: true,
    uclLabel: '07-08 UCL 16강',
    difficulty: '어려움',
    accentColor: '#ef4444',
    clubProfile: {
      name: '맨체스터 유나이티드',
      shortName: 'MUN',
      primaryColor: '#DA291C',
      secondaryColor: '#FBE122',
      pattern: 'solid',
    },
    managerName: '알렉스 퍼거슨',
    managerAvatar: {
      gender: 'male',
      skinTone: 'light',
      hairStyle: 'parted',
      hairColor: 'silver',
      outfit: 'classic_suit',
    },
    defaultFormation: '4-4-2',
    defaultTactic: 'counter',
    managerTraitOptions: [
      {
        traitId: 'big_game_hunter',
        tag: '당시 방식 · 퍼거슨의 승부사',
        pitch: '강팀전과 UCL 토너먼트에서 더 강해지는 운영',
      },
      {
        traitId: 'gegenpress_guru',
        tag: '대안 1 · 산소탱크 압박',
        pitch: '박지성·루니·테베스가 앞에서부터 따라붙는 압박',
      },
      {
        traitId: 'total_football',
        tag: '대안 2 · 포지션 스위칭',
        pitch: '박지성·루니·호날두를 여러 자리에 돌려 쓰는 축구',
      },
    ],
    cashBudgetM: 45,
    cashBudgetNote: '07-08 맨유 시즌 이적 자금 (€45M)',
    transferRule: 'winter_1_only',
    allowUclTransferWindow: false,
    transferRuleLabel: '겨울 1회 이적시장(19R) · 유스 콜업 · FA 상시 · UCL 직행 · €45M',
    transferRuleReason:
      '겨울 1회(19R) 이적시장이 열립니다. 같은 리그 19팀과 다른 4대 리그 상위 4팀씩, 모두 35구단과 사고팝니다. 유스 콜업(€0)은 언제든, FA 영입은 한 시즌 2명까지 됩니다. 리그가 끝나면 이적시장 없이 바로 UCL 16강입니다.',
    checklist: [
      {
        id: 'mun_double',
        starIndex: 1,
        shortLabel: '리그 + UCL 더블',
        detail: '07-08 EPL과 UEFA 챔피언스리그 동시 우승',
      },
      {
        id: 'mun_park_awaken_ga',
        starIndex: 2,
        shortLabel: '박지성 각성 & 공격P 20+',
        detail: '박지성 각성, 시즌 전 대회 공격포인트(골+도움) 20 이상',
      },
      {
        id: 'mun_park_ucl_final',
        starIndex: 3,
        // id는 도감 호환을 위해 유지 (v12.72.0: 라벨을 실제 판정 기준에 맞춤)
        shortLabel: '박지성 시즌 베스트 11 선정',
        detail: '시즌 결산 베스트 11(리그·컵·UCL 기준)에 박지성 선정',
      },
    ],
    historicalLeagueRecord: { rank: 1, points: 87 },
    introSlides: [
      {
        id: 'mun-1',
        chapterLabel: 'CHAPTER 01',
        eraTag: '2007년 8월 · 올드 트래포드',
        title: '리그는 되찾았다, 남은 건 유럽',
        narrative:
          '지난 시즌 맨유는 리그 우승을 되찾았지만, 챔피언스리그는 1999년 이후 들지 못했습니다. 올여름 테베스가 와서 호날두, 루니와 함께 뜁니다. 뒤에는 퍼디난드와 비디치, 판 데르 사르가 있습니다.',
        quote: '“골 넣을 선수는 많다. 그 뒤를 누가 뛰어 주느냐가 문제지.”',
        backdrop: 'old_trafford_night',
        characters: [
          {
            name: '퍼거슨',
            roleLabel: '감독',
            kind: 'manager',
            x: 130,
            emblem: 'crown',
          },
        ],
      },
      {
        id: 'mun-2',
        chapterLabel: 'CHAPTER 02',
        eraTag: '등번호 13번',
        title: '여덟 달 만에 돌아온 선수',
        narrative:
          '박지성은 2007년 4월 무릎을 수술했고, 실제로는 12월에야 돌아왔습니다. 그러고는 이듬해 봄 바르셀로나와의 4강 두 경기에 모두 선발로 나섰습니다. 이 시나리오에서는 개막전부터 뛸 수 있습니다.',
        quote: '“공이 없을 때 뛰는 건 자신 있습니다.”',
        backdrop: 'three_lungs_engine',
        characters: [
          {
            name: '호날두',
            shirtNumber: 7,
            kind: 'player',
            player: { id: 's0708_mun_0708_ronaldo', nationalityCode: 'PT', position: 'FW', mainPositions: ['RM', 'RW', 'LW', 'ST'] },
            x: 72,
          },
          {
            name: '박지성',
            shirtNumber: 13,
            kind: 'player',
            player: { id: 's0708_mun_0708_park', nationalityCode: 'KR', position: 'MF', mainPositions: ['LM', 'RM', 'LW', 'CM'] },
            x: 130,
            emblem: 'lungs',
          },
          {
            name: '루니',
            shirtNumber: 10,
            kind: 'player',
            player: { id: 's0708_mun_0708_rooney', nationalityCode: 'GB-ENG', position: 'FW', mainPositions: ['ST', 'RW'] },
            x: 188,
          },
        ],
      },
      {
        id: 'mun-3',
        chapterLabel: 'CHAPTER 03',
        eraTag: '2008년 5월 · 모스크바 루즈니키',
        title: '교체 명단에도 없던 이름',
        narrative:
          '비가 내린 모스크바에서 맨유는 승부차기로 첼시를 이겼습니다. 박지성의 이름은 선발에도 벤치에도 없었습니다. 이번 결승 명단은 당신이 씁니다.',
        quote: '“2008년 결승 때 박지성을 아예 뺀 일, 어쩌면 지금도 후회합니다.” — 알렉스 퍼거슨, 2017년',
        backdrop: 'moscow_rain_final',
        trophy: 'ucl',
        characters: [
          {
            name: '에브라',
            shirtNumber: 3,
            kind: 'player',
            player: { id: 's0708_mun_0708_evra', nationalityCode: 'FR', position: 'DF', mainPositions: ['LB', 'LWB'] },
            x: 76,
          },
          {
            name: '박지성',
            shirtNumber: 13,
            kind: 'player',
            player: { id: 's0708_mun_0708_park', nationalityCode: 'KR', position: 'MF', mainPositions: ['LM', 'RM', 'LW', 'CM'] },
            x: 130,
            emblem: 'crown',
          },
          {
            name: '판 데르 사르',
            shirtNumber: 1,
            kind: 'player',
            player: { id: 's0708_mun_0708_vandersar', nationalityCode: 'NL', position: 'GK', mainPositions: ['GK'] },
            x: 184,
          },
        ],
      },
    ],
    isPlayable: true,
  },
  {
    id: '1819_tottenham',
    seasonLabel: '18-19',
    clubName: '토트넘 홋스퍼',
    clubShortName: 'TOT',
    title: 'DESK의 마지막 춤',
    subtitle: '맨시티 98점, 리버풀 97점. 그 위로 올라가야 하는 시즌',
    leagueId: 'epl',
    leagueLabel: '18-19 EPL',
    cupLabel: 'FA 컵',
    hasUcl: true,
    uclLabel: '18-19 UCL 16강',
    difficulty: '극한',
    accentColor: '#e2e8f0',
    clubProfile: {
      name: '토트넘 홋스퍼',
      shortName: 'TOT',
      // v12.72.0: 18-19 홈 유니폼은 흰 상의 · 네이비 하의
      primaryColor: '#FFFFFF',
      secondaryColor: '#132257',
      pattern: 'solid',
    },
    managerName: '마우리시오 포체티노',
    managerAvatar: {
      gender: 'male',
      skinTone: 'peach',
      hairStyle: 'parted',
      hairColor: 'brown',
      outfit: 'navy_coat',
    },
    defaultFormation: '4-2-3-1',
    defaultTactic: 'gegenpressing',
    managerTraitOptions: [
      {
        traitId: 'gegenpress_guru',
        tag: '당시 방식 · 포체티노 압박',
        pitch: '젊은 선수들이 앞에서 공을 빼앗고 DESK가 바로 끝내는 축구',
      },
      {
        traitId: 'wing_bomber',
        tag: '대안 1 · 손흥민 측면 침투',
        pitch: '손흥민의 침투와 풀백 오버래핑으로 측면을 뚫는 공격',
      },
      {
        traitId: 'big_game_hunter',
        tag: '대안 2 · 빅6 맞대결',
        pitch: '맨시티·리버풀전과 UCL 토너먼트에 힘을 싣는 운영',
      },
    ],
    cashBudgetM: 65,
    cashBudgetNote: '북런던 신구장 시즌 재정 (€65M)',
    transferRule: 'winter_1_only',
    allowUclTransferWindow: false,
    transferRuleLabel: '겨울 1회 이적시장(19R) · 유스 콜업 · FA 상시 · UCL 직행 · €65M',
    transferRuleReason:
      '겨울 1회(19R) 이적시장이 열립니다. 같은 리그 19팀과 다른 4대 리그 상위 4팀씩, 모두 35구단과 사고팝니다. 유스 콜업(€0)은 언제든, FA 영입은 한 시즌 2명까지 됩니다. 리그가 끝나면 이적시장 없이 바로 UCL 16강입니다.',
    checklist: [
      {
        id: 'tot_epl_title',
        starIndex: 1,
        shortLabel: 'EPL 우승',
        detail: '맨시티와 리버풀을 제치고 18-19 EPL 우승',
      },
      {
        id: 'tot_desk_60',
        starIndex: 2,
        shortLabel: 'DESK 합산 리그 공격P 100+',
        detail: '케인·손흥민·에릭센·델레 알리 넷의 리그 공격포인트 합계 100 이상',
      },
      {
        id: 'tot_ucl_double',
        starIndex: 3,
        shortLabel: 'UCL 포함 더블 이상',
        detail: '18-19 UCL 우승에 EPL이나 FA 컵 우승까지',
      },
    ],
    historicalLeagueRecord: { rank: 4, points: 71 },
    introSlides: [
      {
        id: 'tot-1',
        chapterLabel: 'CHAPTER 01',
        eraTag: '2018년 8월 · 북런던',
        title: '영입 0명',
        narrative:
          '이적시장 제도가 생긴 뒤 여름에 한 명도 사지 않은 프리미어리그 팀은 토트넘이 처음이었습니다. 새 경기장도 공사가 끝나지 않아 웸블리를 빌려 썼습니다. 포체티노는 있는 선수들로 시즌을 시작합니다.',
        quote: '“새 얼굴은 없습니다. 대신 서로 모르는 얼굴도 없습니다.”',
        backdrop: 'white_hart_lane',
        characters: [
          {
            name: '포체티노',
            roleLabel: '감독',
            kind: 'manager',
            x: 130,
            emblem: 'shield',
          },
        ],
      },
      {
        id: 'tot-2',
        chapterLabel: 'CHAPTER 02',
        eraTag: 'DESK',
        title: '델레, 에릭센, 손흥민, 케인',
        narrative:
          '델레가 파고들고, 에릭센이 찔러 주고, 손흥민이 뛰고, 케인이 끝냅니다. 그해 1위 맨시티는 98점, 2위 리버풀은 97점이었습니다. 이 넷으로 그 위에 서야 합니다.',
        quote: '“넷이 다 맞아떨어지는 날에는 막을 팀이 없다.”',
        backdrop: 'counter_sprint',
        characters: [
          {
            name: '델레',
            shirtNumber: 20,
            kind: 'player',
            player: { id: 's1819_tot_1819_alli', nationalityCode: 'GB-ENG', position: 'MF', mainPositions: ['CAM', 'CM'] },
            x: 56,
          },
          {
            name: '에릭센',
            shirtNumber: 23,
            kind: 'player',
            player: { id: 's1819_tot_1819_eriksen', nationalityCode: 'DK', position: 'MF', mainPositions: ['CAM', 'RW', 'RM', 'CM'] },
            x: 105,
            emblem: 'ball',
          },
          {
            name: '손흥민',
            shirtNumber: 7,
            kind: 'player',
            player: { id: 's1819_tot_1819_son', nationalityCode: 'KR', position: 'FW', mainPositions: ['LW', 'LM', 'ST'] },
            x: 155,
            emblem: 'bolt',
          },
          {
            name: '케인',
            shirtNumber: 10,
            kind: 'player',
            player: { id: 's1819_tot_1819_kane', nationalityCode: 'GB-ENG', position: 'FW', mainPositions: ['ST'] },
            x: 204,
            emblem: 'crown',
          },
        ],
      },
      {
        id: 'tot-3',
        chapterLabel: 'CHAPTER 03',
        eraTag: '2019년 6월 · 마드리드',
        title: '마드리드에서 못 든 트로피',
        narrative:
          '8강 맨시티 원정에서는 지고도 원정 다득점으로 올라갔고, 4강 암스테르담에서는 추가시간 골로 뒤집었습니다. 그러고는 결승에서 리버풀에 졌습니다. 리그가 끝나면 16강부터 다시 시작합니다.',
        quote: '“도전하는 것이 곧 해내는 것이다.” — 토트넘 구단 표어 To Dare Is To Do',
        backdrop: 'underdog_crown',
        trophy: 'ucl',
        neutralVenue: true,
        characters: [
          {
            name: '요리스',
            shirtNumber: 1,
            kind: 'player',
            player: { id: 's1819_tot_1819_lloris', nationalityCode: 'FR', position: 'GK', mainPositions: ['GK'] },
            x: 72,
          },
          {
            name: '손흥민',
            shirtNumber: 7,
            kind: 'player',
            player: { id: 's1819_tot_1819_son', nationalityCode: 'KR', position: 'FW', mainPositions: ['LW', 'LM', 'ST'] },
            x: 130,
            emblem: 'crown',
          },
          {
            name: '케인',
            shirtNumber: 10,
            kind: 'player',
            player: { id: 's1819_tot_1819_kane', nationalityCode: 'GB-ENG', position: 'FW', mainPositions: ['ST'] },
            x: 188,
          },
        ],
      },
    ],
    isPlayable: true,
  },
  {
    id: '0304_arsenal',
    seasonLabel: '03-04',
    clubName: '아스널',
    clubShortName: 'ARS',
    title: '무패의 전설',
    subtitle: '한 번도 지지 않고 38경기를 마친 팀',
    leagueId: 'epl',
    leagueLabel: '03-04 EPL',
    cupLabel: 'FA 컵',
    hasUcl: true,
    uclLabel: '03-04 UCL 16강',
    difficulty: '어려움',
    accentColor: '#f59e0b',
    clubProfile: {
      name: '아스널',
      shortName: 'ARS',
      primaryColor: '#EF0107',
      secondaryColor: '#FFFFFF',
      pattern: 'solid',
    },
    managerName: '아르센 벵거',
    managerAvatar: {
      gender: 'male',
      skinTone: 'light',
      hairStyle: 'parted',
      hairColor: 'silver',
      outfit: 'puffer_jacket',
    },
    defaultFormation: '4-4-2',
    defaultTactic: 'possession',
    managerTraitOptions: [
      {
        traitId: 'tiki_taka',
        tag: '당시 방식 · 벵거볼',
        pitch: '앙리·베르캄프·피레스가 짧은 패스로 풀어 가는 축구',
      },
      {
        traitId: 'direct_football',
        tag: '대안 1 · 앙리 빠른 역습',
        pitch: '비에이라가 빼앗으면 앙리가 곧바로 뛰는 전환',
      },
      {
        traitId: 'defensive_architect',
        tag: '대안 2 · 지지 않는 수비',
        pitch: '캠벨·투레·콜을 앞세워 원정에서도 버티는 수비',
      },
    ],
    cashBudgetM: 25,
    cashBudgetNote: '애슈버턴 그로브 신구장 준비로 빠듯한 자금 (€25M)',
    transferRule: 'winter_1_only',
    allowUclTransferWindow: false,
    transferRuleLabel: '겨울 1회 이적시장(19R) · 유스 콜업 · FA 상시 · UCL 직행 · €25M',
    transferRuleReason:
      '겨울 1회(19R) 이적시장이 열립니다. 같은 리그 19팀과 다른 4대 리그 상위 4팀씩, 모두 35구단과 사고팝니다. 유스 콜업(€0)은 언제든, FA 영입은 한 시즌 2명까지 됩니다. 리그가 끝나면 이적시장 없이 바로 UCL 16강입니다.',
    checklist: [
      {
        id: 'ars_epl_title',
        starIndex: 1,
        shortLabel: 'EPL 우승',
        detail: '03-04 프리미어리그 1위',
      },
      {
        id: 'ars_invincible',
        starIndex: 2,
        shortLabel: '3패 이하 리그 우승',
        detail: '38경기를 3패 이하로 마치고 우승',
      },
      {
        id: 'ars_invincible_ucl',
        starIndex: 3,
        shortLabel: '무패 우승 또는 리그·UCL 더블',
        detail: '38경기 무패 우승, 또는 EPL과 UEFA 챔피언스리그 동시 우승',
      },
    ],
    historicalLeagueRecord: { rank: 1, points: 90 },
    introSlides: [
      {
        id: 'ars-1',
        chapterLabel: 'CHAPTER 01',
        eraTag: '2003년 8월 · 하이버리',
        title: '“한 시즌 내내 지지 않는 것도 불가능하지 않다”',
        narrative:
          '2002년, 벵거는 무패 시즌도 가능하다고 말했습니다. 그해 10월 에버턴의 열여섯 살 루니에게 결승골을 내주고 졌고, 우승은 맨유가 가져갔습니다. 신구장 준비로 쓸 돈은 €25M뿐이지만 선발 열한 명은 이미 갖춰져 있습니다.',
        quote: '“한 경기를 이기는 건 할 수 있다. 서른여덟 번 지지 않는 게 어렵다.”',
        backdrop: 'highbury_unbeaten',
        characters: [
          {
            name: '벵거',
            roleLabel: '감독',
            kind: 'manager',
            x: 130,
            emblem: 'shield',
          },
        ],
      },
      {
        id: 'ars-2',
        chapterLabel: 'CHAPTER 02',
        eraTag: '26승 12무',
        title: '비에이라에서 앙리까지',
        narrative:
          '비에이라가 공을 빼앗고 피레스가 왼쪽으로 빠집니다. 베르캄프가 한 번에 내주면 앙리는 이미 뛰고 있습니다. 실제 그 시즌 아스널은 이렇게 26번 이기고 12번 비겼습니다.',
        quote: '“저 팀이 패스를 돌리기 시작하면 원정 응원석이 먼저 조용해진다.”',
        backdrop: 'counter_sprint',
        characters: [
          {
            name: '피레스',
            shirtNumber: 7,
            kind: 'player',
            player: { id: 's0304_ars_0304_pires', nationalityCode: 'FR', position: 'MF', mainPositions: ['LM', 'LW'] },
            x: 68,
          },
          {
            name: '앙리',
            shirtNumber: 14,
            kind: 'player',
            player: { id: 's0304_ars_0304_henry', nationalityCode: 'FR', position: 'FW', mainPositions: ['ST', 'LW'] },
            x: 130,
            emblem: 'crown',
          },
          {
            name: '베르캄프',
            shirtNumber: 10,
            kind: 'player',
            player: { id: 's0304_ars_0304_bergkamp', nationalityCode: 'NL', position: 'FW', mainPositions: ['ST', 'CAM'] },
            x: 192,
            emblem: 'ball',
          },
        ],
      },
      {
        id: 'ars-3',
        chapterLabel: 'CHAPTER 03',
        eraTag: '2004년 4월',
        title: '사흘 사이에 놓친 두 대회',
        narrative:
          '실제 아스널은 4월 3일 FA 컵 4강에서 맨유에 졌고, 6일에는 챔피언스리그 8강에서 첼시에 졌습니다. 9일 리버풀을 4-2로 잡아 리그 무패는 지켰습니다. 겨울 이적시장은 한 번뿐이니, 봄에 뛸 선수를 19라운드에 챙겨 두는 편이 좋습니다.',
        quote: '“한 번도 지지 않는 시즌이 정말 있을까. 5월에 답이 나온다.”',
        backdrop: 'underdog_crown',
        trophy: 'epl_league',
        characters: [
          {
            name: '캠벨',
            shirtNumber: 23,
            kind: 'player',
            player: { id: 's0304_ars_0304_campbell', nationalityCode: 'GB-ENG', position: 'DF', mainPositions: ['CB'] },
            x: 72,
            emblem: 'shield',
          },
          {
            name: '비에이라',
            shirtNumber: 4,
            kind: 'player',
            player: { id: 's0304_ars_0304_vieira', nationalityCode: 'FR', position: 'MF', mainPositions: ['CM', 'CDM'] },
            x: 130,
            emblem: 'crown',
          },
          {
            name: '콜',
            shirtNumber: 3,
            kind: 'player',
            player: { id: 's0304_ars_0304_cole_a', nationalityCode: 'GB-ENG', position: 'DF', mainPositions: ['LB', 'LWB'] },
            x: 188,
          },
        ],
      },
    ],
    isPlayable: true,
  },
  {
    id: '1314_atletico',
    seasonLabel: '13-14',
    clubName: '아틀레티코 마드리드',
    clubShortName: 'ATM',
    title: '메호대전 시대의 반란',
    subtitle: '메시의 바르사와 BBC의 레알을 제친 시즌',
    leagueId: 'laliga',
    leagueLabel: '13-14 라리가',
    cupLabel: '코파 델 레이',
    hasUcl: true,
    uclLabel: '13-14 UCL 16강',
    difficulty: '어려움',
    accentColor: '#f43f5e',
    clubProfile: {
      name: '아틀레티코 마드리드',
      shortName: 'ATM',
      primaryColor: '#CB3524',
      secondaryColor: '#FFFFFF',
      pattern: 'stripes',
    },
    managerName: '디에고 시메오네',
    managerAvatar: {
      gender: 'male',
      skinTone: 'tan',
      hairStyle: 'slick',
      hairColor: 'black',
      outfit: 'classic_suit',
    },
    defaultFormation: '4-4-2',
    defaultTactic: 'counter',
    managerTraitOptions: [
      {
        traitId: 'catenaccio',
        tag: '당시 방식 · 촐리스모',
        pitch: '네 명씩 두 줄로 막고 빼앗으면 곧장 달려가는 축구',
      },
      {
        traitId: 'set_piece_master',
        tag: '대안 1 · 코케·고딘 세트피스',
        pitch: '코너킥과 프리킥으로 강팀의 골문을 여는 운영',
      },
      {
        traitId: 'underdog_killer',
        tag: '대안 2 · 바르사·레알 잡기',
        pitch: '전력이 앞선 팀을 만났을 때 더 단단해지는 운영',
      },
    ],
    cashBudgetM: 55,
    cashBudgetNote: '13-14 아틀레티코 시즌 재정 (€55M)',
    transferRule: 'winter_1_only',
    allowUclTransferWindow: false,
    transferRuleLabel: '겨울 1회 이적시장(19R) · 유스 콜업 · FA 상시 · UCL 직행 · €55M',
    transferRuleReason:
      '겨울 1회(19R) 이적시장이 열립니다. 같은 리그 19팀과 다른 4대 리그 상위 4팀씩, 모두 35구단과 사고팝니다. 유스 콜업(€0)은 언제든, FA 영입은 한 시즌 2명까지 됩니다. 리그가 끝나면 이적시장 없이 바로 UCL 16강입니다.',
    checklist: [
      {
        id: 'atm_laliga_title',
        starIndex: 1,
        shortLabel: '라리가 우승',
        detail: '바르사와 레알을 제치고 13-14 라리가 1위',
      },
      {
        id: 'atm_best_defense_28',
        starIndex: 2,
        shortLabel: '리그 최소 실점 1위 (28실점 이하)',
        detail: '38경기 28실점 이하로 리그에서 가장 적게 실점',
      },
      {
        id: 'atm_double_ucl',
        starIndex: 3,
        shortLabel: '라리가 + UCL 동시 우승',
        detail: '13-14 라리가와 UEFA 챔피언스리그 동시 우승',
      },
    ],
    historicalLeagueRecord: { rank: 1, points: 90 },
    introSlides: [
      {
        id: 'atm-1',
        chapterLabel: 'CHAPTER 01',
        eraTag: '2013년 8월 · 비센테 칼데론',
        title: '팔카오를 보낸 여름',
        narrative:
          '팔카오는 모나코로 갔고, 바르셀로나에서 비야가 왔습니다. 석 달 전 코파 델 레이 결승에서는 레알을 이겼습니다. 14년 만에 이긴 마드리드 더비였습니다. 그래도 리그 우승 후보로는 아직 바르사와 레알만 꼽힙니다.',
        quote: '“노력은 흥정하지 않는다.”',
        backdrop: 'calderon_fortress',
        characters: [
          {
            name: '시메오네',
            roleLabel: '감독',
            kind: 'manager',
            x: 130,
            emblem: 'shield',
          },
        ],
      },
      {
        id: 'atm-2',
        chapterLabel: 'CHAPTER 02',
        eraTag: '촐리스모',
        title: '두 줄로 막고 한 번에 끝낸다',
        narrative:
          '쿠르투아 앞에 고딘과 미란다가 서고, 가비와 코케가 쉬지 않고 중원을 막습니다. 상대가 지칠 때쯤 디에고 코스타가 뒷공간으로 뛰어듭니다.',
        quote: '“한 골이면 된다. 그 한 골을 지키는 건 우리가 제일 잘한다.”',
        backdrop: 'three_lungs_engine',
        characters: [
          {
            name: '고딘',
            shirtNumber: 2,
            kind: 'player',
            player: { id: 's1314_atm_1314_godin', nationalityCode: 'UY', position: 'DF', mainPositions: ['CB'] },
            x: 70,
            emblem: 'shield',
          },
          {
            name: '코케',
            shirtNumber: 6,
            kind: 'player',
            player: { id: 's1314_atm_1314_koke', nationalityCode: 'ES', position: 'MF', mainPositions: ['LM', 'CM'] },
            x: 130,
            emblem: 'lungs',
          },
          {
            name: '코스타',
            shirtNumber: 19,
            kind: 'player',
            player: { id: 's1314_atm_1314_costa', nationalityCode: 'ES', position: 'FW', mainPositions: ['ST'] },
            x: 190,
            emblem: 'bolt',
          },
        ],
      },
      {
        id: 'atm-3',
        chapterLabel: 'CHAPTER 03',
        eraTag: '2014년 5월 · 캄프 누와 리스본',
        title: '92분 48초',
        narrative:
          '아틀레티코는 캄프 누 최종전에서 고딘의 헤더로 1-1을 만들어 18년 만에 리그 정상에 올랐습니다. 일주일 뒤 리스본 결승에서는 92분 48초에 동점골을 내주고 연장에서 졌습니다. 이번에는 그 몇 초를 더 버텨야 합니다.',
        quote: '“다음 경기만 본다. 그다음은 그때 생각한다.”',
        backdrop: 'underdog_crown',
        trophy: 'ucl',
        neutralVenue: true,
        characters: [
          {
            name: '쿠르투아',
            shirtNumber: 13,
            kind: 'player',
            player: { id: 's1314_atm_1314_courtois', nationalityCode: 'BE', position: 'GK', mainPositions: ['GK'] },
            x: 72,
          },
          {
            name: '고딘',
            shirtNumber: 2,
            kind: 'player',
            player: { id: 's1314_atm_1314_godin', nationalityCode: 'UY', position: 'DF', mainPositions: ['CB'] },
            x: 130,
            emblem: 'crown',
          },
          {
            name: '가비',
            shirtNumber: 14,
            kind: 'player',
            player: { id: 's1314_atm_1314_gabi', nationalityCode: 'ES', position: 'MF', mainPositions: ['CM', 'CDM'] },
            x: 188,
          },
        ],
      },
    ],
    isPlayable: true,
  },
  {
    id: '2324_leverkusen',
    seasonLabel: '23-24',
    clubName: '바이어 레버쿠젠',
    clubShortName: 'B04',
    title: '네버쿠젠에서 무패쿠젠으로',
    subtitle: '첫 분데스리가 우승에 도전한 사비 알론소의 레버쿠젠',
    leagueId: 'bundesliga',
    leagueLabel: '23-24 분데스리가',
    cupLabel: 'DFB-포칼',
    hasUcl: false,
    difficulty: '어려움',
    accentColor: '#dc2626',
    clubProfile: {
      name: '바이어 레버쿠젠',
      shortName: 'B04',
      primaryColor: '#E32221',
      secondaryColor: '#111111',
      pattern: 'solid',
    },
    managerName: '사비 알론소',
    managerAvatar: {
      gender: 'male',
      skinTone: 'peach',
      hairStyle: 'parted',
      hairColor: 'brown',
      outfit: 'navy_coat',
    },
    defaultFormation: '3-4-2-1',
    defaultTactic: 'possession',
    managerTraitOptions: [
      {
        traitId: 'tiki_taka',
        tag: '당시 방식 · 알론소의 점유',
        pitch: '자카·팔라시오스가 풀어 주고 비르츠가 수비 사이에서 받는 축구',
      },
      {
        traitId: 'wing_bomber',
        tag: '대안 1 · 양쪽 윙백',
        pitch: '그리말도·프림퐁의 오버래핑과 컷백으로 측면을 뚫는 공격',
      },
      {
        traitId: 'halftime_wizard',
        tag: '대안 2 · 후반에 뒤집기',
        pitch: '하프타임에 전술을 바꿔 막판에 뒤집는 운영',
      },
    ],
    cashBudgetM: 50,
    cashBudgetNote: '23-24 레버쿠젠 시즌 재정 (€50M)',
    transferRule: 'winter_1_only',
    allowUclTransferWindow: false,
    transferRuleLabel: '겨울 1회 이적시장(17R) · 유스 콜업 · FA 상시 · €50M',
    transferRuleReason:
      '겨울 1회(17R) 이적시장이 열립니다. 같은 리그 17팀과 다른 4대 리그 상위 4팀씩, 모두 33구단과 사고팝니다. 유스 콜업(€0)은 언제든, FA 영입은 한 시즌 2명까지 됩니다.',
    checklist: [
      {
        id: 'lev_bundesliga_title',
        starIndex: 1,
        shortLabel: '분데스리가 첫 우승',
        detail: '바이에른의 12년 연속 우승을 막고 구단 첫 분데스리가 우승',
      },
      {
        id: 'lev_trio_wirtz',
        starIndex: 2,
        shortLabel: '3인방 중 2명 각성 & 비르츠 공격P 18+',
        detail: '비르츠·그리말도·보니페이스 중 2명 이상 각성, 비르츠 리그 공격포인트 18 이상',
      },
      {
        id: 'lev_unbeaten_or_double',
        starIndex: 3,
        shortLabel: '무패 우승 또는 DFB-포칼 더블',
        detail: '34경기 무패 우승, 또는 분데스리가와 DFB-포칼 동시 우승',
      },
    ],
    historicalLeagueRecord: { rank: 1, points: 90 },
    introSlides: [
      {
        id: 'lev-1',
        chapterLabel: 'CHAPTER 01',
        eraTag: '2023년 8월 · 바이아레나',
        title: '네버쿠젠이라는 별명',
        narrative:
          '2002년 레버쿠젠은 리그, 포칼, 챔피언스리그를 모두 준우승으로 끝냈습니다. “네버쿠젠”은 그때부터 따라붙은 별명입니다. UEFA 컵(1988)과 포칼(1993)은 들어 봤지만 리그 우승은 없습니다. 알론소는 17위이던 팀을 맡아 지난 시즌 6위까지 올렸습니다.',
        quote: '“별명은 우리가 지은 게 아니다. 바꾸는 건 우리가 할 수 있다.”',
        backdrop: 'bayarena_unbeaten',
        characters: [
          {
            name: '알론소',
            roleLabel: '감독',
            kind: 'manager',
            x: 130,
            emblem: 'shield',
          },
        ],
      },
      {
        id: 'lev-2',
        chapterLabel: 'CHAPTER 02',
        eraTag: '3-4-2-1',
        title: '스무 살 비르츠와 양쪽 윙백',
        narrative:
          '그라니트 자카가 속도를 정하면 그리말도와 프림퐁이 양쪽으로 올라갑니다. 스무 살 비르츠는 수비 사이에서 공을 받아 보니페이스에게 넘깁니다. 한 골 뒤진 채 추가시간에 들어가도 이 순서는 바뀌지 않습니다.',
        quote: '“추가시간이 몇 분이야? 그럼 아직 한 번은 더 간다.”',
        backdrop: 'counter_sprint',
        characters: [
          {
            name: '그리말도',
            shirtNumber: 20,
            kind: 'player',
            player: { id: 's2324_lev_2324_grimaldo', nationalityCode: 'ES', position: 'DF', mainPositions: ['LWB', 'LB'] },
            x: 70,
            emblem: 'bolt',
          },
          {
            name: '비르츠',
            shirtNumber: 10,
            kind: 'player',
            player: { id: 's2324_lev_2324_wirtz', nationalityCode: 'DE', position: 'MF', mainPositions: ['CAM', 'LW'] },
            x: 130,
            emblem: 'ball',
          },
          {
            name: '보니페이스',
            shirtNumber: 22,
            kind: 'player',
            player: { id: 's2324_lev_2324_boniface', nationalityCode: 'NG', position: 'FW', mainPositions: ['ST'] },
            x: 190,
          },
        ],
      },
      {
        id: 'lev-3',
        chapterLabel: 'CHAPTER 03',
        eraTag: '23-24 시즌 · 34라운드',
        title: '28승 6무',
        narrative:
          '바이에른은 11년 연속 우승한 데다 해리 케인까지 데려왔습니다. 실제 레버쿠젠은 28승 6무로 한 번도 지지 않고 그 바이에른을 끌어내렸고, 포칼까지 들었습니다. 이적시장은 겨울 17라운드에 한 번 열립니다.',
        quote: '“이제 아무도 우리를 네버쿠젠이라고 부르지 못한다.”',
        backdrop: 'underdog_crown',
        trophy: 'bundesliga_league',
        characters: [
          {
            name: '자카',
            shirtNumber: 34,
            kind: 'player',
            player: { id: 's2324_lev_2324_xhaka', nationalityCode: 'CH', position: 'MF', mainPositions: ['CM', 'CDM'] },
            x: 72,
          },
          {
            name: '비르츠',
            shirtNumber: 10,
            kind: 'player',
            player: { id: 's2324_lev_2324_wirtz', nationalityCode: 'DE', position: 'MF', mainPositions: ['CAM', 'LW'] },
            x: 130,
            emblem: 'crown',
          },
          {
            name: '타',
            shirtNumber: 4,
            kind: 'player',
            player: { id: 's2324_lev_2324_tah', nationalityCode: 'DE', position: 'DF', mainPositions: ['CB'] },
            x: 188,
            emblem: 'shield',
          },
        ],
      },
    ],
    isPlayable: true,
  },
  {
    id: '0910_inter',
    seasonLabel: '09-10',
    clubName: '인테르 밀란',
    clubShortName: 'INT',
    title: '스페셜 원의 이탈리아 최초 트레블',
    subtitle: '펩의 바르사와 판 할의 바이에른을 넘은 시즌',
    leagueId: 'seriea',
    leagueLabel: '09-10 세리에 A',
    cupLabel: '코파 이탈리아',
    hasUcl: true,
    uclLabel: '09-10 UCL 16강',
    difficulty: '도전',
    accentColor: '#2563eb',
    clubProfile: {
      name: '인테르 밀란',
      shortName: 'INT',
      primaryColor: '#0068A8',
      secondaryColor: '#111111',
      pattern: 'stripes',
    },
    managerName: '조제 무리뉴',
    managerAvatar: {
      gender: 'male',
      skinTone: 'warm',
      hairStyle: 'parted',
      hairColor: 'silver',
      outfit: 'classic_suit',
    },
    defaultFormation: '4-2-3-1',
    defaultTactic: 'counter',
    managerTraitOptions: [
      {
        traitId: 'catenaccio',
        tag: '당시 방식 · 무리뉴의 수비',
        pitch: '루시우·사무엘·사네티로 잠그고 역습으로 끝내는 축구',
      },
      {
        traitId: 'big_game_hunter',
        tag: '대안 1 · 토너먼트 승부사',
        pitch: '첼시·바르셀로나·바이에른 같은 강팀을 만나면 강해지는 운영',
      },
      {
        traitId: 'underdog_killer',
        tag: '대안 2 · 캄프 누에서 버티기',
        pitch: '공은 내주고 결과를 가져오는 바르셀로나전 방식',
      },
    ],
    cashBudgetM: 60,
    cashBudgetNote: '09-10 인테르 시즌 재정 (€60M)',
    transferRule: 'winter_1_only',
    allowUclTransferWindow: false,
    transferRuleLabel: '겨울 1회 이적시장(19R) · 유스 콜업 · FA 상시 · UCL 직행 · €60M',
    transferRuleReason:
      '겨울 1회(19R) 이적시장이 열립니다. 같은 리그 19팀과 다른 4대 리그 상위 4팀씩, 모두 35구단과 사고팝니다. 유스 콜업(€0)은 언제든, FA 영입은 한 시즌 2명까지 됩니다. 리그가 끝나면 이적시장 없이 바로 UCL 16강입니다.',
    checklist: [
      {
        id: 'int_seriea_title',
        starIndex: 1,
        shortLabel: '세리에 A 우승',
        detail: '로마를 제치고 09-10 세리에 A 우승',
      },
      {
        id: 'int_trio_milito',
        starIndex: 2,
        shortLabel: '트리오 공격P 90+ & 밀리토 28골+',
        detail: '밀리토·스네이더르·에투 리그 공격포인트 합계 90 이상, 밀리토 리그 28골 이상',
      },
      {
        id: 'int_historic_treble',
        starIndex: 3,
        shortLabel: '이탈리아 최초 트레블',
        detail: '세리에 A, 코파 이탈리아, UEFA 챔피언스리그 모두 우승',
      },
    ],
    historicalLeagueRecord: { rank: 1, points: 82 },
    introSlides: [
      {
        id: 'int-1',
        chapterLabel: 'CHAPTER 01',
        eraTag: '2009년 8월 · 주세페 메아차',
        title: '한 명을 보내고 다섯 명이 왔다',
        narrative:
          '이브라히모비치는 바르셀로나로 갔습니다. 대신 에투, 밀리토, 스네이더르, 루시우, 모타가 왔습니다. 무리뉴의 선발 열한 명 가운데 절반 가까이가 새 얼굴입니다.',
        quote: '“스타 한 명이 떠났다고? 나는 다섯 명을 받았다.”',
        backdrop: 'san_siro_treble',
        characters: [
          {
            name: '무리뉴',
            roleLabel: '감독',
            kind: 'manager',
            x: 130,
            emblem: 'shield',
          },
        ],
      },
      {
        id: 'int-2',
        chapterLabel: 'CHAPTER 02',
        eraTag: '밀리토 · 스네이더르 · 에투',
        title: '새로 온 셋이 만드는 역습',
        narrative:
          '스네이더르가 한 번에 찔러 주면 밀리토는 그 공을 놓치지 않습니다. 에투는 골잡이인데도 측면 수비까지 내려옵니다. 인테르는 공을 오래 갖지 않고도 이깁니다.',
        quote: '“공은 상대가 갖고 있으라고 해. 골은 우리가 넣으면 된다.”',
        backdrop: 'counter_sprint',
        characters: [
          {
            name: '스네이더르',
            shirtNumber: 10,
            kind: 'player',
            player: { id: 's0910_int_0910_sneijder', nationalityCode: 'NL', position: 'MF', mainPositions: ['CAM', 'CM'] },
            x: 70,
            emblem: 'ball',
          },
          {
            name: '밀리토',
            shirtNumber: 22,
            kind: 'player',
            player: { id: 's0910_int_0910_milito', nationalityCode: 'AR', position: 'FW', mainPositions: ['ST'] },
            x: 130,
            emblem: 'crown',
          },
          {
            name: '에투',
            shirtNumber: 9,
            kind: 'player',
            player: { id: 's0910_int_0910_etoo', nationalityCode: 'CM', position: 'FW', mainPositions: ['LW', 'ST'] },
            x: 190,
            emblem: 'bolt',
          },
        ],
      },
      {
        id: 'int-3',
        chapterLabel: 'CHAPTER 03',
        eraTag: '2010년 5월 · 산티아고 베르나베우',
        title: '45년 만의 빅이어, 이탈리아 최초의 트레블',
        narrative:
          '2010년 5월 밀리토는 로마와의 코파 이탈리아 결승, 시에나와의 리그 최종전, 바이에른과의 챔피언스리그 결승에서 모두 결승골을 넣었습니다. 리그 2위 로마와는 승점 2점 차였습니다. 하나만 놓쳤어도 트레블은 없었습니다.',
        quote: '“이탈리아 팀은 아직 아무도 못 해 본 일이다. 우리가 먼저 한다.”',
        backdrop: 'underdog_crown',
        trophy: 'ucl',
        neutralVenue: true,
        characters: [
          {
            name: '줄리우 세자르',
            shirtNumber: 12,
            kind: 'player',
            player: { id: 's0910_int_0910_juliocesar', nationalityCode: 'BR', position: 'GK', mainPositions: ['GK'] },
            x: 72,
          },
          {
            name: '사네티',
            shirtNumber: 4,
            kind: 'player',
            player: { id: 's0910_int_0910_zanetti', nationalityCode: 'AR', position: 'MF', mainPositions: ['CDM', 'LB'] },
            x: 130,
            emblem: 'crown',
          },
          {
            name: '루시우',
            shirtNumber: 6,
            kind: 'player',
            player: { id: 's0910_int_0910_lucio', nationalityCode: 'BR', position: 'DF', mainPositions: ['CB'] },
            x: 188,
            emblem: 'shield',
          },
        ],
      },
    ],
    isPlayable: true,
  },
];

export const STORY_SCENARIO_BY_ID: Record<StoryScenarioId, StoryScenarioMeta> =
  Object.fromEntries(STORY_SCENARIOS.map((s) => [s.id, s])) as Record<
    StoryScenarioId,
    StoryScenarioMeta
  >;

export function getStoryScenarioMeta(id: StoryScenarioId): StoryScenarioMeta {
  return STORY_SCENARIO_BY_ID[id];
}

const bundleCache = new Map<StoryScenarioId, StoryScenarioDataBundle>();

/**
 * Dynamically imports a scenario's historical roster JSON chunk on demand
 * so Story Mode data never bloats the initial main bundle.
 */
export async function loadStoryScenarioBundle(
  id: StoryScenarioId,
): Promise<StoryScenarioDataBundle> {
  const cached = bundleCache.get(id);
  if (cached) return cached;

  let mod: { default: StoryScenarioDataBundle };
  switch (id) {
    case '1516_leicester':
      mod = (await import('./scenarios/1516_leicester.json')) as unknown as {
        default: StoryScenarioDataBundle;
      };
      break;
    case '0708_manutd':
      mod = (await import('./scenarios/0708_manutd.json')) as unknown as {
        default: StoryScenarioDataBundle;
      };
      break;
    case '1819_tottenham':
      mod = (await import('./scenarios/1819_tottenham.json')) as unknown as {
        default: StoryScenarioDataBundle;
      };
      break;
    case '0304_arsenal':
      mod = (await import('./scenarios/0304_arsenal.json')) as unknown as {
        default: StoryScenarioDataBundle;
      };
      break;
    case '1314_atletico':
      mod = (await import('./scenarios/1314_atletico.json')) as unknown as {
        default: StoryScenarioDataBundle;
      };
      break;
    case '2324_leverkusen':
      mod = (await import('./scenarios/2324_leverkusen.json')) as unknown as {
        default: StoryScenarioDataBundle;
      };
      break;
    case '0910_inter':
      mod = (await import('./scenarios/0910_inter.json')) as unknown as {
        default: StoryScenarioDataBundle;
      };
      break;
  }
  const bundle = mod.default;
  bundleCache.set(id, bundle);
  return bundle;
}

/**
 * Historical explanation for story scenarios that did not participate in the UEFA Champions League
 * due to their actual previous-season league finish (e.g. 15-16 Leicester, 23-24 Leverkusen).
 */
export function getStoryNoUclReason(
  scenarioId: StoryScenarioId | undefined | null,
): string | null {
  if (!scenarioId) return null;
  switch (scenarioId) {
    case '1516_leicester':
      return '직전 시즌 순위(14-15 EPL 14위)로는 챔피언스리그에 나갈 수 없어, 15-16 시즌은 국내 대회만 치릅니다.';
    case '2324_leverkusen':
      return '직전 시즌 순위(22-23 분데스리가 6위)로는 챔피언스리그에 나갈 수 없어, 23-24 시즌은 국내 대회만 치릅니다.';
    default: {
      const meta = STORY_SCENARIOS.find((s) => s.id === scenarioId);
      if (meta && !meta.hasUcl) {
        return `직전 시즌 순위로는 챔피언스리그에 나갈 수 없어, ${meta.seasonLabel} 시즌은 국내 대회만 치릅니다.`;
      }
      return null;
    }
  }
}

