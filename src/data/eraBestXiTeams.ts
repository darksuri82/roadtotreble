import { calculateChemistry } from '../engine/chemistryEngine';
import { getPlayerAttributes } from '../engine/attributeEngine';
import type { FormationId, ManagerAvatarConfig, ManagerTraitId, UserClubProfile } from '../types/game';
import type { LeagueId, TacticId } from '../types/league';
import type { HistoricalBestXiPlayer, HistoricalTeamEntry } from '../types/legacy';
import type { ClassicEra, Player, PlaystyleId, Position, SubPosition } from '../types/player';
import { FORMATIONS } from './formations';
import { evaluateManagerPlayerSynergy } from './managerTraits';

type EraPlayerTuple = [
  id: string,
  name: string,
  era: ClassicEra,
  seasonTag: string,
  position: Position,
  mainPositions: SubPosition[],
  secondaryPositions: SubPosition[],
  ovr: number,
  nationality: string,
  nationalityCode: string,
  att: number,
  mid: number,
  def: number,
  stamina: number,
  playstyles: PlaystyleId[],
  scoutNote: string,
];

function makeEraPlayer(t: EraPlayerTuple): Player {
  const [
    id,
    name,
    era,
    seasonTag,
    position,
    mainPositions,
    secondaryPositions,
    ovr,
    nationality,
    nationalityCode,
    att,
    mid,
    def,
    stamina,
    playstyles,
    scoutNote,
  ] = t;
  const base: Player = {
    id,
    name,
    position,
    mainPositions,
    secondaryPositions,
    ovr,
    nationality,
    nationalityCode,
    leagueId: 'LEGEND',
    club: `${era} 베스트 11`,
    att,
    mid,
    def,
    stamina,
    playstyles,
    scoutNote,
    isLegend: true,
    classicEra: era,
    classicSeasonTag: seasonTag,
  };
  base.attrs = getPlayerAttributes(base);
  return base;
}

interface EraTeamSpec {
  id: string;
  seasonLabel: string;
  displayName: string;
  nickname: string;
  managerName: string;
  managerTraitId: ManagerTraitId;
  managerRating: number;
  managerStyleNote: string;
  managerAvatar: ManagerAvatarConfig;
  userClub: UserClubProfile;
  leagueId: LeagueId;
  leagueKoreanName: string;
  formation: FormationId;
  defaultTactic: TacticId;
  summaryNote: string;
  starters: EraPlayerTuple[];
  bench: EraPlayerTuple[];
}

const ERA_SPECS: EraTeamSpec[] = [
  // =========================================================================
  // 1. 1960s ALL-STAR BEST XI (4-3-3)
  // =========================================================================
  {
    id: 'era-60s-xi',
    seasonLabel: '60s',
    displayName: '1960s 올스타 베스트 11',
    nickname: '펠레·야신·가린샤의 시대',
    managerName: '엘레니오 에레라',
    managerTraitId: 'catenaccio',
    managerRating: 96,
    managerStyleNote: '카테나치오로 인테르의 유러피언컵 2년 연속 우승을 이끈 감독',
    managerAvatar: { gender: 'male', skinTone: 'peach', hairStyle: 'slick', hairColor: 'silver', outfit: 'classic_suit' },
    userClub: { name: '1960s 베스트 11', shortName: '60S', primaryColor: '#b45309', secondaryColor: '#1b140d', pattern: 'sash' },
    leagueId: 'seriea',
    leagueKoreanName: '시대별 올스타',
    formation: '4-3-3',
    defaultTactic: 'counter',
    summaryNote: '공격은 펠레·가린샤·베스트, 골문은 야신. 에우제비우가 벤치에 앉는 1960년대 올스타.',
    starters: [
      ['era60-gk-1', '레프 야신', '60s', '1963', 'GK', ['GK'], [], 93, '러시아', 'RU', 32, 68, 94, 83, ['shot_stopper', 'sweeper_keeper'], '유일한 GK 발롱도르, 검은 거미'],
      ['era60-lb-1', '자친토 파케티', '60s', '1965', 'DF', ['LB', 'LWB'], ['CB'], 91, '이탈리아', 'IT', 76, 84, 92, 91, ['attacking_wingback'], '골 넣는 풀백, 그란데 인테르의 왼쪽'],
      ['era60-cb-1', '보비 무어', '60s', '1966', 'DF', ['CB'], ['CDM'], 92, '잉글랜드', 'GB', 62, 84, 94, 88, ['ball_playing_cb', 'stopper_cb'], '66 월드컵 우승 주장, 태클보다 먼저 읽는 수비'],
      ['era60-cb-2', '체사레 말디니', '60s', '1963', 'DF', ['CB'], ['RB'], 90, '이탈리아', 'IT', 56, 78, 93, 87, ['stopper_cb', 'ball_playing_cb'], '63 유러피언컵을 든 밀란 주장, 파올로 말디니의 아버지'],
      ['era60-rb-1', '자우마 산투스', '60s', '1962', 'DF', ['RB', 'RWB'], ['CB'], 91, '브라질', 'BR', 74, 84, 92, 91, ['attacking_wingback', 'stopper_cb'], '월드컵 2회 우승, 세 대회 연속 올스타팀'],
      ['era60-cdm-1', '루이스 수아레스 미라몬테스', '60s', '1964', 'MF', ['CDM', 'CM'], ['CAM'], 92, '스페인', 'ES', 82, 94, 80, 88, ['deep_playmaker', 'playmaker_10'], '60 발롱도르, 유로 64 우승, 유러피언컵 2년 연속 우승'],
      ['era60-cm-1', '보비 찰턴', '60s', '1966', 'MF', ['CM', 'CAM'], ['LW'], 93, '잉글랜드', 'GB', 91, 93, 68, 90, ['playmaker_10', 'box_to_box'], '66 발롱도르·월드컵 우승, 대포알 양발 중거리'],
      ['era60-cm-2', '잔니 리베라', '60s', '1969', 'MF', ['CM', 'CAM'], [], 91, '이탈리아', 'IT', 85, 94, 58, 84, ['playmaker_10'], '69 발롱도르, 밀란의 골든 보이'],
      ['era60-lw-1', '조지 베스트', '60s', '1968', 'FW', ['LW', 'RW'], ['CAM'], 93, '북아일랜드', 'GB', 93, 88, 48, 86, ['inverted_winger', 'classic_winger'], '68 발롱도르와 유러피언컵, ‘다섯 번째 비틀즈’'],
      ['era60-st-1', '펠레', '60s', '1962', 'FW', ['ST', 'CAM'], ['LW', 'RW'], 96, '브라질', 'BR', 97, 92, 58, 90, ['complete_forward', 'playmaker_10'], '월드컵 3회 우승, 축구 황제'],
      ['era60-rw-1', '가린샤', '60s', '1962', 'FW', ['RW', 'RM'], ['LW'], 92, '브라질', 'BR', 93, 86, 46, 86, ['classic_winger', 'inverted_winger'], '한 번에 여럿을 제치던 ‘국민의 기쁨’'],
    ],
    bench: [
      ['era60-b-1', '고든 뱅크스', '60s', '1966', 'GK', ['GK'], [], 91, '잉글랜드', 'GB', 28, 62, 92, 82, ['shot_stopper'], '66 월드컵 우승, 펠레의 헤더를 막은 ‘세기의 선방’'],
      ['era60-b-2', '닐톤 산투스', '60s', '1962', 'DF', ['LB', 'LWB'], [], 90, '브라질', 'BR', 75, 83, 90, 89, ['attacking_wingback'], '‘백과사전’이라 불린, 앞으로 나가던 레프트백'],
      ['era60-b-3', '산드로 마촐라', '60s', '1965', 'MF', ['CAM', 'CM'], ['RW'], 90, '이탈리아', 'IT', 88, 91, 60, 87, ['playmaker_10'], '인테르에서만 뛴 그란데 인테르의 공격수'],
      ['era60-b-4', '데니스 로', '60s', '1964', 'FW', ['ST'], [], 91, '스코틀랜드', 'GB', 93, 78, 46, 86, ['poacher', 'line_breaker'], '64 발롱도르, 스트렛퍼드 엔드가 왕이라 부른 골잡이'],
      ['era60-b-5', '에우제비우', '60s', '1966', 'FW', ['ST', 'CAM'], ['RW'], 93, '포르투갈', 'PT', 95, 84, 52, 89, ['line_breaker', 'complete_forward'], '65 발롱도르·66 월드컵 득점왕, 흑표범'],
    ],
  },

  // =========================================================================
  // 2. 1970s ALL-STAR BEST XI (4-3-3)
  // =========================================================================
  {
    id: 'era-70s-xi',
    seasonLabel: '70s',
    displayName: '1970s 올스타 베스트 11',
    nickname: '토탈 풋볼과 베켄바워의 시대',
    managerName: '리누스 미헬스',
    managerTraitId: 'total_football',
    managerRating: 97,
    managerStyleNote: '모두가 자리를 바꿔 가며 압박하는 토탈 풋볼을 만든 감독',
    managerAvatar: { gender: 'male', skinTone: 'light', hairStyle: 'parted', hairColor: 'silver', outfit: 'classic_suit' },
    userClub: { name: '1970s 베스트 11', shortName: '70S', primaryColor: '#ea580c', secondaryColor: '#1c120a', pattern: 'stripes' },
    leagueId: 'bundesliga',
    leagueKoreanName: '시대별 올스타',
    formation: '4-3-3',
    defaultTactic: 'possession',
    summaryNote: '베켄바워가 뒤에서 공을 몰고 나오면 앞에 크루이프와 게르트 뮐러가 있다. 1970년대 올스타.',
    starters: [
      ['era70-gk-1', '제프 마이어', '70s', '1974', 'GK', ['GK'], [], 92, '독일', 'DE', 30, 64, 93, 83, ['shot_stopper'], '74 월드컵 우승, 유러피언컵 3년 연속 우승, 안징의 고양이'],
      ['era70-lb-1', '루드 크롤', '70s', '1974', 'DF', ['LB', 'CB'], ['LWB'], 91, '네덜란드', 'NL', 75, 86, 92, 91, ['ball_playing_cb', 'attacking_wingback'], '아약스 유러피언컵 3년 연속 우승의 레프트백'],
      ['era70-cb-1', '프란츠 베켄바워', '70s', '1974', 'DF', ['CB', 'CDM'], ['CM'], 95, '독일', 'DE', 80, 93, 96, 89, ['ball_playing_cb', 'deep_playmaker'], '리베로를 완성한 카이저'],
      ['era70-cb-2', '가에타노 시레아', '70s', '1978', 'DF', ['CB'], ['CDM'], 91, '이탈리아', 'IT', 66, 86, 93, 87, ['ball_playing_cb'], '퇴장 0회의 신사 리베로'],
      ['era70-rb-1', '카를루스 아우베르투', '70s', '1970', 'DF', ['RB', 'RWB'], ['CB'], 92, '브라질', 'BR', 81, 86, 91, 91, ['attacking_wingback'], '70 월드컵 결승 네 번째 골을 넣은 브라질 주장'],
      ['era70-cdm-1', '요한 네스컨스', '70s', '1974', 'MF', ['CDM', 'CM'], ['RB'], 92, '네덜란드', 'NL', 82, 91, 88, 95, ['box_to_box', 'ball_winner'], '쉬지 않고 뛰던 네덜란드 중원, ‘요한 2세’'],
      ['era70-cm-1', '파울 브라이트너', '70s', '1974', 'MF', ['CM', 'LB'], ['CDM'], 91, '독일', 'DE', 82, 90, 87, 92, ['box_to_box', 'deep_playmaker'], '74 월드컵·유로 72 우승, 풀백도 보던 미드필더'],
      ['era70-cm-2', '요한 크루이프', '70s', '1974', 'MF', ['CM', 'CAM', 'ST'], ['LW'], 95, '네덜란드', 'NL', 94, 96, 66, 89, ['playmaker_10', 'complete_forward'], '발롱도르 3회, 토탈 풋볼의 중심'],
      ['era70-lw-1', '로베르토 히벨리누', '70s', '1970', 'FW', ['LW', 'CAM'], ['CM'], 91, '브라질', 'BR', 90, 92, 54, 86, ['inverted_winger', 'playmaker_10'], '70 월드컵 우승, 플립플랩과 강한 왼발'],
      ['era70-st-1', '게르트 뮐러', '70s', '1974', 'FW', ['ST'], [], 93, '독일', 'DE', 95, 77, 48, 85, ['poacher'], 'A매치 62경기 68골, 별명은 ‘폭격기’'],
      ['era70-rw-1', '자이르지뉴', '70s', '1970', 'FW', ['RW', 'ST'], ['RM'], 92, '브라질', 'BR', 93, 84, 52, 91, ['line_breaker', 'inverted_winger'], '70 월드컵 전 경기 득점(7골), 브라질의 허리케인'],
    ],
    bench: [
      ['era70-b-1', '디노 조프', '70s', '1974', 'GK', ['GK'], [], 91, '이탈리아', 'IT', 30, 64, 92, 82, ['shot_stopper'], 'A매치 1142분 무실점, 유벤투스와 이탈리아의 골키퍼'],
      ['era70-b-2', '베르티 포크츠', '70s', '1974', 'DF', ['RB', 'CB'], [], 90, '독일', 'DE', 66, 78, 92, 93, ['stopper_cb'], '74 결승 크루이프 전담 마크, 독일의 테리어'],
      ['era70-b-3', '귄터 네처', '70s', '1972', 'MF', ['CM', 'CAM'], [], 91, '독일', 'DE', 84, 94, 62, 84, ['deep_playmaker', 'playmaker_10'], '유로 72 우승, 묀헨글라트바흐의 플레이메이커'],
      ['era70-b-4', '마리오 켐페스', '70s', '1978', 'FW', ['ST', 'LW'], ['CAM'], 91, '아르헨티나', 'AR', 93, 83, 48, 88, ['complete_forward', 'line_breaker'], '78 월드컵 우승·골든볼·득점왕, 엘 마타도르'],
      ['era70-b-5', '케빈 키건', '70s', '1979', 'FW', ['RW', 'ST'], ['CAM'], 91, '잉글랜드', 'GB', 91, 86, 54, 92, ['inverted_winger', 'line_breaker'], '78·79 발롱도르 2년 연속 수상, 리버풀·함부르크의 마이티 마우스'],
    ],
  },

  // =========================================================================
  // 3. 1980s ALL-STAR BEST XI (4-4-2 Diamond)
  // =========================================================================
  {
    id: 'era-80s-xi',
    seasonLabel: '80s',
    displayName: '1980s 올스타 베스트 11',
    nickname: '마라도나·플라티니·밀란 오렌지 삼총사',
    managerName: '아리고 사키',
    managerTraitId: 'gegenpress_guru',
    managerRating: 97,
    managerStyleNote: '촘촘한 간격과 전방 압박으로 밀란을 유럽 정상에 올린 감독',
    managerAvatar: { gender: 'male', skinTone: 'light', hairStyle: 'bald', hairColor: 'silver', outfit: 'navy_coat' },
    userClub: { name: '1980s 베스트 11', shortName: '80S', primaryColor: '#eab308', secondaryColor: '#1a1408', pattern: 'stripes' },
    leagueId: 'seriea',
    leagueKoreanName: '시대별 올스타',
    formation: '4-4-2-diamond',
    defaultTactic: 'gegenpressing',
    summaryNote: '마라도나와 플라티니가 한 팀에서 뛴다. 최전방은 판 바스턴과 루메니게, 1980년대 올스타.',
    starters: [
      ['era80-gk-1', '디노 조프', '80s', '1982', 'GK', ['GK'], [], 91, '이탈리아', 'IT', 30, 64, 92, 82, ['shot_stopper'], '82 월드컵 40세 우승 주장'],
      ['era80-lb-1', '안드레아스 브레메', '80s', '1990', 'DF', ['LB', 'RB'], ['LWB'], 91, '독일', 'DE', 80, 87, 90, 92, ['attacking_wingback'], '90 월드컵 결승 결승골, 양발을 다 쓰는 레프트백'],
      ['era80-cb-1', '프랑코 바레시', '80s', '1989', 'DF', ['CB'], ['CDM'], 94, '이탈리아', 'IT', 64, 84, 96, 88, ['ball_playing_cb', 'stopper_cb'], '밀란 영구 결번 6번'],
      ['era80-cb-2', '로날드 쿠만', '80s', '1988', 'DF', ['CB', 'CDM'], [], 91, '네덜란드', 'NL', 82, 89, 91, 86, ['ball_playing_cb', 'deep_playmaker'], '프리킥으로 골을 넣는 센터백'],
      ['era80-rb-1', '주세페 베르고미', '80s', '1988', 'DF', ['RB', 'CB'], [], 90, '이탈리아', 'IT', 66, 80, 92, 90, ['stopper_cb'], '인테르 원클럽맨, 18세에 월드컵 우승'],
      ['era80-cdm-1', '프랑크 레이카르트', '80s', '1989', 'MF', ['CDM', 'CB'], ['CM'], 92, '네덜란드', 'NL', 78, 91, 93, 93, ['ball_winner', 'deep_playmaker'], '밀란 중원을 지킨 홀딩 미드필더'],
      ['era80-cm-1', '로타어 마테우스', '80s', '1990', 'MF', ['CM', 'CDM'], ['CAM'], 93, '독일', 'DE', 86, 94, 91, 96, ['box_to_box', 'ball_winner'], '90 발롱도르, 공격도 수비도 하는 미드필더'],
      ['era80-cm-2', '미셸 플라티니', '80s', '1984', 'MF', ['CAM', 'CM'], [], 93, '프랑스', 'FR', 92, 95, 62, 86, ['playmaker_10', 'deep_playmaker'], '발롱도르 3년 연속 수상, 프랑스 10번'],
      ['era80-cam-1', '디에고 마라도나', '80s', '1986', 'MF', ['CAM', 'ST'], ['RW'], 96, '아르헨티나', 'AR', 96, 97, 54, 88, ['playmaker_10', 'inverted_winger'], '86 월드컵 우승, 5골 5도움'],
      ['era80-st-1', '마르코 판 바스턴', '80s', '1988', 'FW', ['ST'], [], 93, '네덜란드', 'NL', 95, 83, 50, 84, ['complete_forward', 'poacher'], '발롱도르 3회, 유로 88 결승 발리골'],
      ['era80-st-2', '카를하인츠 루메니게', '80s', '1981', 'FW', ['ST', 'RW'], ['LW'], 92, '독일', 'DE', 93, 84, 54, 89, ['line_breaker', 'inverted_winger'], '80·81 발롱도르, 서독 주장'],
    ],
    bench: [
      ['era80-b-1', '하랄트 슈마허', '80s', '1986', 'GK', ['GK'], [], 90, '독일', 'DE', 30, 62, 91, 82, ['shot_stopper'], '월드컵 결승에 두 번 선 서독 골키퍼'],
      ['era80-b-2', '안토니오 카브리니', '80s', '1982', 'DF', ['LB', 'LWB'], [], 90, '이탈리아', 'IT', 74, 82, 90, 91, ['attacking_wingback'], '82 월드컵 우승, 유벤투스의 레프트백'],
      ['era80-b-3', '소크라테스', '80s', '1982', 'MF', ['CM', 'CAM'], [], 91, '브라질', 'BR', 86, 93, 70, 84, ['playmaker_10', 'deep_playmaker'], '힐패스와 넓은 시야, 의사이기도 한 플레이메이커'],
      ['era80-b-4', '뤼트 굴리트', '80s', '1987', 'MF', ['CAM', 'CM', 'ST'], ['RW'], 92, '네덜란드', 'NL', 91, 92, 82, 94, ['box_to_box', 'complete_forward'], '87 발롱도르, 밀란 오렌지 삼총사'],
      ['era80-b-5', '지쿠', '80s', '1982', 'MF', ['CAM'], ['ST'], 92, '브라질', 'BR', 91, 94, 56, 85, ['playmaker_10'], '‘하얀 펠레’, 프리킥의 대가'],
    ],
  },

  // =========================================================================
  // 4. 1990s ALL-STAR BEST XI (4-2-3-1)
  // =========================================================================
  {
    id: 'era-90s-xi',
    seasonLabel: '90s',
    displayName: '1990s 올스타 베스트 11',
    nickname: '호나우두·바조·말디니의 시대',
    managerName: '알렉스 퍼거슨',
    managerTraitId: 'big_game_hunter',
    managerRating: 98,
    managerStyleNote: '99 트레블을 이끈 맨유의 감독',
    managerAvatar: { gender: 'male', skinTone: 'light', hairStyle: 'parted', hairColor: 'silver', outfit: 'navy_coat' },
    userClub: { name: '1990s 베스트 11', shortName: '90S', primaryColor: '#e11d48', secondaryColor: '#190f15', pattern: 'half' },
    leagueId: 'epl',
    leagueKoreanName: '시대별 올스타',
    formation: '4-2-3-1',
    defaultTactic: 'counter',
    summaryNote: '뒤는 말디니와 카푸, 2선은 바조와 피구, 맨 앞은 호나우두. 1990년대 올스타.',
    starters: [
      ['era90-gk-1', '페테르 슈마이켈', '90s', '1999', 'GK', ['GK'], [], 92, '덴마크', 'DK', 32, 65, 93, 84, ['shot_stopper'], '유로 92 우승, 99 트레블 맨유의 골키퍼'],
      ['era90-lb-1', '호베르투 카를루스', '90s', '1998', 'DF', ['LB', 'LWB'], [], 92, '브라질', 'BR', 85, 86, 89, 95, ['attacking_wingback'], 'UFO 프리킥, 쉬지 않는 오버래핑'],
      ['era90-cb-1', '파올로 말디니', '90s', '1994', 'DF', ['CB', 'LB'], [], 94, '이탈리아', 'IT', 72, 85, 96, 92, ['stopper_cb', 'attacking_wingback'], '밀란에서만 뛴 수비수, 태클 없이도 막는다'],
      ['era90-cb-2', '마티아스 잠머', '90s', '1996', 'DF', ['CB', 'CDM'], [], 92, '독일', 'DE', 74, 88, 93, 91, ['ball_playing_cb', 'stopper_cb'], '유로 96 MVP, 96 발롱도르를 받은 리베로'],
      ['era90-rb-1', '카푸', '90s', '1998', 'DF', ['RB', 'RWB'], [], 92, '브라질', 'BR', 82, 88, 91, 97, ['attacking_wingback'], '월드컵 3연속 결승 출전 우풀백'],
      ['era90-cdm-1', '페르난도 레돈도', '90s', '1998', 'MF', ['CDM', 'CM'], [], 91, '아르헨티나', 'AR', 76, 92, 89, 89, ['deep_playmaker', 'ball_winner'], '왼발 하나로 압박을 푸는 미드필더'],
      ['era90-cdm-2', '로이 킨', '90s', '1999', 'MF', ['CDM', 'CM'], [], 91, '아일랜드', 'IE', 76, 90, 91, 96, ['ball_winner', 'box_to_box'], '99 트레블 맨유의 주장'],
      ['era90-lw-1', '라이언 긱스', '90s', '1999', 'FW', ['LW', 'LM'], [], 91, '웨일스', 'GB', 88, 89, 60, 91, ['classic_winger'], '맨유 왼쪽을 달리던 드리블과 크로스'],
      ['era90-cam-1', '로베르토 바조', '90s', '1993', 'MF', ['CAM', 'ST'], [], 92, '이탈리아', 'IT', 92, 93, 48, 82, ['playmaker_10'], '93 발롱도르 판타지스타'],
      ['era90-rw-1', '루이스 피구', '90s', '2000', 'FW', ['RW', 'RM'], ['CAM'], 92, '포르투갈', 'PT', 90, 91, 58, 88, ['classic_winger', 'playmaker_10'], '2000 발롱도르, 수비를 벗겨 내고 올리는 크로스'],
      ['era90-st-1', '호나우두 (R9)', '90s', '1997', 'FW', ['ST'], [], 95, '브라질', 'BR', 97, 83, 46, 85, ['line_breaker', 'complete_forward'], '97 발롱도르, 별명은 ‘페노메노’'],
    ],
    bench: [
      ['era90-b-1', '에드윈 판 데르 사르', '90s', '1995', 'GK', ['GK'], [], 90, '네덜란드', 'NL', 32, 72, 91, 83, ['sweeper_keeper'], '94-95 아약스 무패 UCL 우승의 골키퍼'],
      ['era90-b-2', '릴리앙 튀람', '90s', '1998', 'DF', ['RB', 'CB'], [], 91, '프랑스', 'FR', 70, 82, 93, 92, ['stopper_cb'], '98 월드컵 4강에서 두 골을 넣은 수비수'],
      ['era90-b-3', '미카엘 라우드루프', '90s', '1994', 'MF', ['CAM', 'LW'], ['CM'], 92, '덴마크', 'DK', 87, 94, 54, 83, ['playmaker_10'], '드림팀 바르사의 노룩 패스'],
      ['era90-b-4', '흐리스토 스토이치코프', '90s', '1994', 'FW', ['LW', 'ST'], ['RW'], 92, '불가리아', 'BG', 93, 84, 50, 88, ['inverted_winger', 'line_breaker'], '94 발롱도르, 94 월드컵 공동 득점왕'],
      ['era90-b-5', '호마리우', '90s', '1994', 'FW', ['ST'], [], 92, '브라질', 'BR', 94, 80, 44, 82, ['poacher', 'line_breaker'], '94 월드컵 골든볼, 박스 안의 골잡이'],
    ],
  },

  // =========================================================================
  // 5. 2000s ALL-STAR BEST XI (4-3-3)
  // =========================================================================
  {
    id: 'era-00s-xi',
    seasonLabel: '00s',
    displayName: '2000s 올스타 베스트 11',
    nickname: '지단·호나우지뉴·앙리의 시대',
    managerName: '카를로 안첼로티',
    managerTraitId: 'galactico_manager',
    managerRating: 97,
    managerStyleNote: '스타가 많은 팀을 조용히 묶어 UCL을 다섯 번 든 감독',
    managerAvatar: { gender: 'male', skinTone: 'peach', hairStyle: 'parted', hairColor: 'black', outfit: 'classic_suit' },
    userClub: { name: '2000s 베스트 11', shortName: '00S', primaryColor: '#cbd5e1', secondaryColor: '#141923', pattern: 'solid' },
    leagueId: 'laliga',
    leagueKoreanName: '시대별 올스타',
    formation: '4-3-3',
    defaultTactic: 'balanced',
    summaryNote: '지단, 사비, 피를로가 중원에 함께 서고 앙리와 호나우지뉴가 앞에서 뛰는 2000년대 올스타.',
    starters: [
      ['era00-gk-1', '잔루이지 부폰', '00s', '2006', 'GK', ['GK'], [], 93, '이탈리아', 'IT', 30, 64, 94, 83, ['shot_stopper'], '06 월드컵 우승, 7경기 2실점'],
      ['era00-lb-1', '애슐리 콜', '00s', '2006', 'DF', ['LB', 'LWB'], [], 91, '잉글랜드', 'GB', 74, 84, 91, 94, ['attacking_wingback'], '윙어와의 1대1에 강한 레프트백'],
      ['era00-cb-1', '알레산드로 네스타', '00s', '2005', 'DF', ['CB'], [], 92, '이탈리아', 'IT', 58, 80, 95, 87, ['stopper_cb', 'ball_playing_cb'], '파울 없이 공만 걷어 내는 태클'],
      ['era00-cb-2', '파비오 칸나바로', '00s', '2006', 'DF', ['CB'], ['RB'], 91, '이탈리아', 'IT', 56, 76, 94, 89, ['stopper_cb'], '06 월드컵 우승 주장, 06 발롱도르'],
      ['era00-rb-1', '필립 람', '00s', '2010', 'DF', ['RB', 'LB', 'CDM'], [], 92, '독일', 'DE', 74, 90, 92, 94, ['attacking_wingback', 'deep_playmaker'], '퇴장 0회, 어느 자리에 세워도 되는 풀백'],
      ['era00-mf-1', '안드레아 피를로', '00s', '2006', 'MF', ['CDM', 'CM'], [], 92, '이탈리아', 'IT', 80, 95, 74, 86, ['deep_playmaker'], '수비 앞에서 롱패스로 경기를 푸는 미드필더'],
      ['era00-mf-2', '사비 에르난데스', '00s', '2009', 'MF', ['CM', 'CDM'], [], 93, '스페인', 'ES', 80, 96, 78, 92, ['deep_playmaker', 'playmaker_10'], '티키타카의 두뇌'],
      ['era00-mf-3', '지네딘 지단', '00s', '2002', 'MF', ['CM', 'CAM'], [], 94, '프랑스', 'FR', 90, 96, 72, 88, ['playmaker_10', 'box_to_box'], '02 UCL 결승 왼발 발리'],
      ['era00-lw-1', '호나우지뉴', '00s', '2005', 'FW', ['LW', 'CAM'], [], 94, '브라질', 'BR', 93, 94, 48, 86, ['inverted_winger', 'playmaker_10'], '05 발롱도르, 베르나베우가 박수를 보낸 드리블'],
      ['era00-st-1', '티에리 앙리', '00s', '2004', 'FW', ['ST', 'LW'], [], 94, '프랑스', 'FR', 95, 86, 52, 90, ['line_breaker', 'inverted_winger'], '03-04 무패 우승, 리그 30골'],
      ['era00-rw-1', '카카', '00s', '2007', 'FW', ['RW', 'CAM'], ['ST'], 92, '브라질', 'BR', 92, 92, 56, 89, ['playmaker_10', 'line_breaker'], '07 발롱도르, 공을 길게 치고 달리는 돌파'],
    ],
    bench: [
      ['era00-b-1', '이케르 카시야스', '00s', '2008', 'GK', ['GK'], [], 92, '스페인', 'ES', 30, 66, 93, 83, ['shot_stopper'], '‘성 이케르’, 코앞의 슛을 막는 반사신경'],
      ['era00-b-2', '마이콩', '00s', '2010', 'DF', ['RB', 'RWB'], [], 91, '브라질', 'BR', 83, 85, 88, 94, ['attacking_wingback'], '09-10 인테르 트레블의 오른쪽 풀백'],
      ['era00-b-3', '미하엘 발락', '00s', '2006', 'MF', ['CM', 'CAM'], ['CDM'], 91, '독일', 'DE', 87, 90, 84, 92, ['box_to_box'], '헤더와 중거리 슛이 좋은 독일 주장'],
      ['era00-b-4', '파트리크 비에이라', '00s', '2004', 'MF', ['CDM', 'CM'], [], 92, '프랑스', 'FR', 80, 91, 92, 95, ['ball_winner', 'box_to_box'], '03-04 무패 아스널의 주장'],
      ['era00-b-5', '뤼트 판 니스텔로이', '00s', '2003', 'FW', ['ST'], [], 91, '네덜란드', 'NL', 94, 75, 46, 86, ['poacher'], '박스 안에서 한 번에 끝내는 골잡이'],
    ],
  },

  // =========================================================================
  // 6. 2010s ALL-STAR BEST XI (4-3-3)
  // =========================================================================
  {
    id: 'era-10s-xi',
    seasonLabel: '10s',
    displayName: '2010s 올스타 베스트 11',
    nickname: '메시와 호날두의 시대',
    managerName: '펩 과르디올라',
    managerTraitId: 'tiki_taka',
    managerRating: 98,
    managerStyleNote: '선수 위치부터 정하고 공을 돌리는 점유 축구의 감독',
    managerAvatar: { gender: 'male', skinTone: 'peach', hairStyle: 'bald', hairColor: 'black', outfit: 'casual_shirt' },
    userClub: { name: '2010s 베스트 11', shortName: '10S', primaryColor: '#8b5cf6', secondaryColor: '#151126', pattern: 'sash' },
    leagueId: 'laliga',
    leagueKoreanName: '시대별 올스타',
    formation: '4-3-3',
    defaultTactic: 'possession',
    summaryNote: '메시와 호날두가 양쪽 날개로 뛴다. 중원은 모드리치·이니에스타·부스케츠, 2010년대 올스타.',
    starters: [
      ['era10-gk-1', '마누엘 노이어', '10s', '2014', 'GK', ['GK'], [], 93, '독일', 'DE', 38, 80, 94, 86, ['sweeper_keeper', 'shot_stopper'], '골문을 비우고 나와 막는 스위퍼 키퍼'],
      ['era10-lb-1', '마르셀루', '10s', '2017', 'DF', ['LB', 'LWB'], [], 91, '브라질', 'BR', 85, 89, 86, 90, ['attacking_wingback'], '레알 UCL 3년 연속 우승의 레프트백, 발재간은 공격수급'],
      ['era10-cb-1', '세르히오 라모스', '10s', '2017', 'DF', ['CB', 'RB'], [], 92, '스페인', 'ES', 74, 83, 93, 90, ['stopper_cb', 'ball_playing_cb'], '14 UCL 결승 92분 48초 동점 헤더'],
      ['era10-cb-2', '버질 판 다이크', '10s', '2019', 'DF', ['CB'], [], 92, '네덜란드', 'NL', 66, 82, 94, 89, ['stopper_cb', 'ball_playing_cb'], '19 발롱도르 2위, 18-19 UCL 우승 센터백'],
      ['era10-rb-1', '다니 알베스', '10s', '2011', 'DF', ['RB', 'RWB'], [], 91, '브라질', 'BR', 84, 89, 87, 94, ['attacking_wingback'], '메시 뒤에서 오른쪽을 오르내리던 풀백'],
      ['era10-mf-1', '세르히오 부스케츠', '10s', '2015', 'MF', ['CDM'], ['CM'], 92, '스페인', 'ES', 70, 93, 91, 89, ['deep_playmaker', 'ball_winner'], '바르사 빌드업이 시작되는 원볼란치'],
      ['era10-mf-2', '루카 모드리치', '10s', '2018', 'MF', ['CM', 'CAM'], ['CDM'], 93, '크로아티아', 'HR', 84, 95, 80, 93, ['deep_playmaker', 'playmaker_10'], '18 발롱도르, 오른발 아웃프런트 패스'],
      ['era10-mf-3', '안드레스 이니에스타', '10s', '2012', 'MF', ['CM', 'CAM'], ['LW'], 93, '스페인', 'ES', 86, 95, 70, 88, ['playmaker_10', 'deep_playmaker'], '10 월드컵 결승 결승골, 라 크로케타'],
      ['era10-lw-1', '크리스티아누 호날두', '10s', '2017', 'FW', ['LW', 'ST'], [], 96, '포르투갈', 'PT', 98, 87, 48, 93, ['line_breaker', 'complete_forward'], '챔피언스리그 통산 최다 득점자'],
      ['era10-st-1', '로베르트 레반도프스키', '10s', '2020', 'FW', ['ST'], [], 93, '폴란드', 'PL', 95, 83, 52, 90, ['complete_forward', 'poacher'], '20-21 분데스리가 41골'],
      ['era10-rw-1', '리오넬 메시', '10s', '2015', 'FW', ['RW', 'CAM'], ['ST'], 96, '아르헨티나', 'AR', 98, 97, 45, 86, ['inverted_winger', 'playmaker_10'], '발롱도르 8회, 2012년 한 해 91골'],
    ],
    bench: [
      ['era10-b-1', '얀 오블락', '10s', '2018', 'GK', ['GK'], [], 90, '슬로베니아', 'SI', 30, 64, 91, 83, ['shot_stopper'], '사모라상 4년 연속 수상'],
      ['era10-b-2', '뱅상 콤파니', '10s', '2014', 'DF', ['CB'], [], 90, '벨기에', 'BE', 62, 80, 92, 87, ['stopper_cb', 'ball_playing_cb'], '맨시티에서 리그를 네 번 든 주장'],
      ['era10-b-3', '야야 투레', '10s', '2014', 'MF', ['CM', 'CDM'], ['CAM'], 91, '코트디부아르', 'CI', 89, 91, 82, 90, ['box_to_box'], '13-14 EPL 20골, 박스까지 밀고 올라가는 미드필더'],
      ['era10-b-4', '메수트 외질', '10s', '2013', 'MF', ['CAM'], ['RW'], 90, '독일', 'DE', 82, 94, 48, 80, ['playmaker_10'], '왼발 스루패스로 도움을 쌓는 플레이메이커'],
      ['era10-b-5', '루이스 수아레스', '10s', '2016', 'FW', ['ST'], [], 93, '우루과이', 'UY', 95, 86, 54, 90, ['complete_forward', 'poacher'], '유러피언 골든슈 2회, MSN의 9번'],
    ],
  },
];

function buildEraBestXiEntry(spec: EraTeamSpec): HistoricalTeamEntry {
  const starters = spec.starters.map(makeEraPlayer);
  const bench = spec.bench.map(makeEraPlayer);
  const formationCfg = FORMATIONS[spec.formation];

  const chemResult = calculateChemistry(
    spec.formation,
    starters,
    spec.defaultTactic,
    spec.managerTraitId,
    spec.managerRating,
  );
  const rawAvg = starters.reduce((s, p) => s + p.ovr, 0) / starters.length;
  const teamAvgOvr = Math.round(rawAvg * 10) / 10;

  const slotSynValues = Object.values(chemResult.slotSynergies);
  const avgSynergyOvrBonus =
    slotSynValues.length > 0
      ? Math.round(
          (slotSynValues.reduce((sum, s) => sum + s.totalBonus, 0) /
            slotSynValues.length) *
            100,
        ) / 100
      : 0;
  const managerSynergyCount = starters.filter(
    (p) => evaluateManagerPlayerSynergy(p, spec.managerTraitId, spec.managerRating).isMatch,
  ).length;

  const bestXi: HistoricalBestXiPlayer[] = starters.map((p, idx) => ({
    position: formationCfg.slots[idx]?.label ?? p.mainPositions[0] ?? p.position,
    name: p.name,
    ovr: p.ovr,
  }));

  return {
    id: spec.id,
    seasonLabel: spec.seasonLabel,
    displayName: spec.displayName,
    nickname: spec.nickname,
    managerName: spec.managerName,
    managerTraitId: spec.managerTraitId,
    managerRating: spec.managerRating,
    managerStyleNote: spec.managerStyleNote,
    managerAvatar: spec.managerAvatar,
    userClub: spec.userClub,
    leagueId: spec.leagueId,
    leagueKoreanName: spec.leagueKoreanName,
    formation: spec.formation,
    defaultTactic: spec.defaultTactic,
    finalLeagueRank: 1,
    leaguePoints: 99,
    leagueTotalRounds: 38,
    leagueRecord: '시대 올스타',
    leagueGoalDifference: 80,
    goalsFor: 105,
    goalsAgainst: 25,
    cupName: '시대별 올스타전',
    cupResultLabel: '올스타',
    cupWon: true,
    uclResultLabel: '드림매치 전용',
    uclWon: true,
    isTreble: true,
    isLeagueChampion: true,
    teamAvgOvr,
    chemistry: chemResult.total,
    avgSynergyOvrBonus,
    managerSynergyCount,
    seasonScore: {
      leagueConvertedScore: 3000,
      leagueRankBonus: 1200,
      cupBonus: 850,
      uclBonus: 1800,
      honorsBonus: 1200,
      underdogBonus: 0,
      squadCraftBonus: 2000,
      awardsBonus: 600,
      totalScore: 10650,
      grade: 'S+',
    },
    trophies: [`${spec.seasonLabel} 베스트 11`],
    summaryNote: spec.summaryNote,
    worldBestXiCount: 11,
    leagueBestXiCount: 11,
    bestXi,
    starters,
    bench,
  };
}

export const ERA_BEST_XI_DREAM_TEAMS: HistoricalTeamEntry[] = ERA_SPECS.map(buildEraBestXiEntry);
