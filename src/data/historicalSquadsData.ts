import type { LeagueId } from '../types/league';
import type {
  GoalkeeperAttributes,
  Player,
  PlayerAttributes,
  PlaystyleId,
  Position,
  SubPosition,
} from '../types/player';
import { getPlayerFormerClubs } from './formerClubs';

interface HistPlayerSeed {
  slug: string;
  name: string;
  pos: Position;
  main: SubPosition[];
  sec?: SubPosition[];
  ovr: number;
  nat: string;
  code: string;
  sta: number;
  styles: PlaystyleId[];
  note: string;
  /** [sho, pas, cro, dri, aer, def, phy, pac] — v12.53.0: phy = strength/duels, pac = speed */
  f: [number, number, number, number, number, number, number, number];
  /** [div, han, ref, kic, pos] for GK */
  gk?: [number, number, number, number, number];
  /** for a man the shared list does not know; a name added there would also link the decade line-ups */
  former?: string[];
}

function buildSquad(
  teamId: string,
  clubName: string,
  leagueId: LeagueId,
  seeds: HistPlayerSeed[],
): Player[] {
  return seeds.map((s) => {
    const [sho, pas, cro, dri, aer, defAttr, phy, pac] = s.f;
    const gkAttrs: GoalkeeperAttributes | undefined = s.gk
      ? {
          div: s.gk[0],
          han: s.gk[1],
          ref: s.gk[2],
          kic: s.gk[3],
          pos: s.gk[4],
        }
      : undefined;

    const attrs: PlayerAttributes = {
      sho,
      pas,
      cro,
      dri,
      aer,
      def: defAttr,
      pac,
      phy,
      ...(gkAttrs ? { gk: gkAttrs } : {}),
    };

    let att: number;
    let mid: number;
    let def: number;
    if (s.pos === 'GK' && gkAttrs) {
      att = Math.round(gkAttrs.kic * 0.65);
      mid = Math.round(gkAttrs.kic * 0.78);
      def = s.ovr;
    } else if (s.pos === 'FW') {
      att = Math.min(99, Math.round(s.ovr * 0.65 + (sho * 0.55 + dri * 0.45) * 0.35));
      mid = Math.round(pas * 0.5 + dri * 0.3 + cro * 0.2);
      def = Math.round(defAttr * 0.75 + phy * 0.25);
    } else if (s.pos === 'MF') {
      att = Math.round(sho * 0.45 + dri * 0.35 + pas * 0.2);
      mid = Math.min(99, Math.round(s.ovr * 0.65 + (pas * 0.55 + dri * 0.45) * 0.35));
      def = Math.round(defAttr * 0.72 + phy * 0.28);
    } else {
      att = Math.round(sho * 0.35 + cro * 0.4 + dri * 0.25);
      mid = Math.round(pas * 0.55 + cro * 0.25 + phy * 0.2);
      def = Math.min(99, Math.round(s.ovr * 0.65 + (defAttr * 0.6 + aer * 0.2 + phy * 0.2) * 0.35));
    }

    const basePlayer: Player = {
      id: `${teamId}__${s.slug}`,
      name: s.name,
      position: s.pos,
      mainPositions: s.main,
      secondaryPositions: s.sec ?? [],
      ovr: s.ovr,
      nationality: s.nat,
      nationalityCode: s.code,
      leagueId,
      club: clubName,
      att,
      mid,
      def,
      stamina: s.sta,
      playstyles: s.styles,
      scoutNote: s.note,
      isLegend: false,
      attrs,
    };
    const formerClubs = s.former ?? getPlayerFormerClubs(basePlayer);
    return formerClubs.length > 0 ? { ...basePlayer, formerClubs } : basePlayer;
  });
}

export interface HistoricalTeamSquadBundle {
  starters: Player[]; // Exactly 11 players ordered to match team's FormationId slots
  bench: Player[]; // 5~7 prime bench players (total 16~18 players)
}

export const HISTORICAL_SQUADS: Record<string, HistoricalTeamSquadBundle> = {
  // =========================================================================
  // 1. 19-20 바이에른 뮌헨 (4-2-3-1 · 게겐프레싱 · 한지 플릭)
  // Slots: [GK, LB, CB, CB, RB, CDM, CDM, LW, CAM, RW, ST]
  // =========================================================================
  'hist-1920-bayern': {
    starters: buildSquad('hist-1920-bayern', '19-20 바이에른 뮌헨', 'bundesliga', [
      {
        slug: 'neuer', name: '마누엘 노이어', pos: 'GK', main: ['GK'], ovr: 92,
        nat: '독일', code: 'DE', sta: 84, styles: ['sweeper_keeper', 'shot_stopper'],
        note: '결승전 선방, 하프라인까지 나와 뒷공간을 지운 골키퍼',
        f: [45, 86, 72, 68, 76, 84, 88, 70], gk: [92, 90, 95, 95, 94],
      },
      {
        slug: 'davies', name: '알폰소 데이비스', pos: 'DF', main: ['LB', 'LWB'], sec: ['LW', 'LM'], ovr: 85,
        nat: '캐나다', code: 'CA', sta: 94, styles: ['attacking_wingback', 'line_breaker'],
        note: '바르사전 8-2에서 왼쪽을 드리블로 뚫고 도움을 올린 풀백',
        f: [68, 80, 84, 90, 72, 82, 76, 96],
      },
      {
        slug: 'alaba', name: '다비드 알라바', pos: 'DF', main: ['CB', 'LB'], sec: ['CDM', 'LWB'], ovr: 86,
        nat: '오스트리아', code: 'AT', sta: 88, styles: ['ball_playing_cb'],
        note: '왼쪽 풀백에서 옮겨 와 왼발 전진 패스로 압박을 푼 센터백',
        f: [74, 89, 86, 84, 80, 88, 75, 80],
      },
      {
        slug: 'boateng', name: '제롬 보아텡', pos: 'DF', main: ['CB'], ovr: 84,
        nat: '독일', code: 'DE', sta: 80, styles: ['ball_playing_cb', 'stopper_cb'],
        note: '대각선 롱패스로 공격 방향을 바꾸던 베테랑',
        f: [58, 83, 76, 72, 87, 86, 84, 72],
      },
      {
        slug: 'kimmich', name: '요슈아 키미히', pos: 'DF', main: ['RB', 'CDM'], sec: ['CM', 'RWB'], ovr: 89,
        nat: '독일', code: 'DE', sta: 94, styles: ['attacking_wingback', 'deep_playmaker'],
        note: '결승전 결승골을 도운 오른쪽 크로스',
        f: [76, 94, 95, 87, 74, 90, 74, 72],
      },
      {
        slug: 'thiago', name: '티아고 알칸타라', pos: 'MF', main: ['CDM', 'CM'], ovr: 88,
        nat: '스페인', code: 'ES', sta: 87, styles: ['deep_playmaker', 'ball_winner'],
        note: '결승전에서 압박을 벗겨 내고 패스를 이은 미드필더',
        f: [75, 93, 84, 93, 72, 85, 64, 66],
      },
      {
        slug: 'goretzka', name: '레온 고레츠카', pos: 'MF', main: ['CDM', 'CM'], sec: ['CAM'], ovr: 86,
        nat: '독일', code: 'DE', sta: 92, styles: ['box_to_box', 'ball_winner'],
        note: '불린 몸집으로 밀어붙인 전방 압박과 박스 침투',
        f: [82, 85, 76, 83, 87, 87, 88, 76],
      },
      {
        slug: 'coman', name: '킹슬리 코망', pos: 'FW', main: ['LW', 'RW'], sec: ['LM', 'RM'], ovr: 84,
        nat: '프랑스', code: 'FR', sta: 85, styles: ['classic_winger', 'line_breaker'],
        note: 'UCL 결승전 헤더 결승골, 왼쪽에서 먼저 거는 1대1',
        f: [80, 81, 85, 90, 74, 48, 65, 92],
      },
      {
        slug: 'muller', name: '토마스 뮐러', pos: 'MF', main: ['CAM', 'RW'], sec: ['ST'], ovr: 89,
        nat: '독일', code: 'DE', sta: 92, styles: ['playmaker_10', 'box_to_box'],
        note: '리그 21도움 신기록, 빈 공간을 찾아다닌 라움도이터',
        f: [87, 92, 88, 85, 84, 72, 73, 71],
      },
      {
        slug: 'gnabry', name: '세르주 그나브리', pos: 'FW', main: ['RW', 'LW'], sec: ['RM', 'CAM'], ovr: 86,
        nat: '독일', code: 'DE', sta: 87, styles: ['inverted_winger', 'line_breaker'],
        note: 'UCL 9골, 그중 토트넘전 4골에 리옹전 멀티골',
        f: [88, 84, 83, 89, 73, 56, 74, 88],
      },
      {
        slug: 'lewandowski', name: '로베르트 레반도프스키', pos: 'FW', main: ['ST'], ovr: 94,
        nat: '폴란드', code: 'PL', sta: 90, styles: ['complete_forward', 'poacher'],
        note: '시즌 55골, 리그·포칼·UCL 세 대회 득점왕',
        f: [99, 85, 78, 90, 95, 52, 86, 80],
      },
    ]),
    bench: buildSquad('hist-1920-bayern', '19-20 바이에른 뮌헨', 'bundesliga', [
      {
        slug: 'ulreich', name: '스벤 울라이히', pos: 'GK', main: ['GK'], ovr: 80,
        nat: '독일', code: 'DE', sta: 76, styles: ['shot_stopper'],
        note: '노이어 뒤에서 차례를 기다린 백업 골키퍼',
        f: [40, 68, 55, 52, 65, 72, 76, 56], gk: [81, 79, 82, 74, 80],
      },
      {
        slug: 'pavard', name: '뱅자맹 파바르', pos: 'DF', main: ['RB', 'CB'], ovr: 83,
        nat: '프랑스', code: 'FR', sta: 88, styles: ['stopper_cb', 'attacking_wingback'],
        note: '시즌 내내 주전으로 뛴, 발리 킥 좋은 라이트백',
        f: [72, 82, 84, 79, 84, 87, 82, 76],
      },
      {
        slug: 'sule', name: '니클라스 쥘레', pos: 'DF', main: ['CB'], ovr: 83,
        nat: '독일', code: 'DE', sta: 82, styles: ['stopper_cb'],
        note: '결승전 교체 투입으로 무실점을 지킨 거구 센터백',
        f: [52, 77, 62, 68, 89, 86, 89, 64],
      },
      {
        slug: 'hernandez', name: '뤼카 에르난데스', pos: 'DF', main: ['CB', 'LB'], ovr: 84,
        nat: '프랑스', code: 'FR', sta: 86, styles: ['stopper_cb'],
        note: '센터백과 레프트백을 오간 거친 수비수',
        f: [56, 78, 75, 76, 85, 89, 80, 78],
      },
      {
        slug: 'perisic', name: '이반 페리시치', pos: 'FW', main: ['LW', 'LM'], sec: ['RW', 'ST'], ovr: 83,
        nat: '크로아티아', code: 'HR', sta: 89, styles: ['classic_winger', 'box_to_box'],
        note: '바르사전 득점, 양발로 크로스를 올린 베테랑 윙어',
        f: [83, 81, 86, 83, 83, 66, 80, 84],
      },
      {
        slug: 'coutinho', name: '필리페 쿠티뉴', pos: 'MF', main: ['CAM', 'LW'], sec: ['CM'], ovr: 84,
        nat: '브라질', code: 'BR', sta: 80, styles: ['playmaker_10', 'inverted_winger'],
        note: '자신을 빌려준 바르사를 상대로 교체 투입 2골 1도움',
        f: [85, 87, 85, 90, 58, 52, 62, 80],
      },
    ]),
  },

  // =========================================================================
  // 2. 12-13 바이에른 뮌헨 (4-2-3-1 · 측면 공략 · 유프 하인케스)
  // Slots: [GK, LB, CB, CB, RB, CDM, CDM, LW, CAM, RW, ST]
  // =========================================================================
  'hist-1213-bayern': {
    starters: buildSquad('hist-1213-bayern', '12-13 바이에른 뮌헨', 'bundesliga', [
      {
        slug: 'neuer', name: '마누엘 노이어', pos: 'GK', main: ['GK'], ovr: 91,
        nat: '독일', code: 'DE', sta: 85, styles: ['sweeper_keeper', 'shot_stopper'],
        note: '분데스리가 34R 18실점, 박스 밖 공도 걷어 낸 키퍼',
        f: [45, 85, 70, 68, 76, 84, 88, 70], gk: [92, 90, 94, 93, 93],
      },
      {
        slug: 'alaba', name: '다비드 알라바', pos: 'DF', main: ['LB', 'LWB'], sec: ['CB', 'CM'], ovr: 85,
        nat: '오스트리아', code: 'AT', sta: 91, styles: ['attacking_wingback'],
        note: '리베리가 안으로 들어오면 바깥을 돌던 오버래핑',
        f: [76, 87, 90, 86, 74, 87, 76, 82],
      },
      {
        slug: 'dante', name: '단테', pos: 'DF', main: ['CB'], ovr: 84,
        nat: '브라질', code: 'BR', sta: 84, styles: ['ball_playing_cb', 'stopper_cb'],
        note: '이적 첫해 주전, 공중볼과 왼발 빌드업을 맡은 센터백',
        f: [56, 83, 68, 72, 90, 89, 82, 62],
      },
      {
        slug: 'boateng', name: '제롬 보아텡', pos: 'DF', main: ['CB'], sec: ['RB'], ovr: 85,
        nat: '독일', code: 'DE', sta: 86, styles: ['stopper_cb', 'ball_playing_cb'],
        note: '상대 역습을 뒤에서 따라잡아 끊은 센터백',
        f: [58, 82, 74, 73, 88, 88, 86, 74],
      },
      {
        slug: 'lahm', name: '필립 람', pos: 'DF', main: ['RB', 'LB'], sec: ['CDM', 'RWB'], ovr: 91,
        nat: '독일', code: 'DE', sta: 93, styles: ['attacking_wingback', 'deep_playmaker'],
        note: '로번과 오른쪽에서 호흡을 맞춘, 태클이 깔끔한 주장',
        f: [70, 90, 91, 88, 70, 93, 68, 82],
      },
      {
        slug: 'martinez', name: '하비 마르티네스', pos: 'MF', main: ['CDM', 'CB'], ovr: 87,
        nat: '스페인', code: 'ES', sta: 91, styles: ['ball_winner', 'stopper_cb'],
        note: '바르사전 합산 7-0, 상대 패스 길을 끊어 낸 미드필더',
        f: [72, 86, 72, 81, 91, 94, 87, 66],
      },
      {
        slug: 'schweinsteiger', name: '바스티안 슈바인슈타이거', pos: 'MF', main: ['CDM', 'CM'], ovr: 90,
        nat: '독일', code: 'DE', sta: 92, styles: ['box_to_box', 'deep_playmaker'],
        note: '나갈 때와 기다릴 때를 정하던 중원의 기준점',
        f: [83, 92, 85, 87, 85, 90, 84, 72],
      },
      {
        slug: 'ribery', name: '프랑크 리베리', pos: 'FW', main: ['LW', 'LM'], sec: ['CAM'], ovr: 92,
        nat: '프랑스', code: 'FR', sta: 90, styles: ['classic_winger', 'inverted_winger'],
        note: 'UEFA 올해의 선수, 왼쪽에서 제치고 올리는 크로스',
        f: [86, 92, 93, 96, 66, 60, 68, 88],
      },
      {
        slug: 'muller', name: '토마스 뮐러', pos: 'MF', main: ['CAM', 'RW'], sec: ['ST'], ovr: 88,
        nat: '독일', code: 'DE', sta: 93, styles: ['playmaker_10', 'poacher'],
        note: '바르사전 3골, 수비 시야 밖에서 튀어나오는 침투',
        f: [88, 88, 85, 84, 85, 70, 74, 72],
      },
      {
        slug: 'robben', name: '아르연 로번', pos: 'FW', main: ['RW', 'RM'], ovr: 91,
        nat: '네덜란드', code: 'NL', sta: 87, styles: ['inverted_winger', 'line_breaker'],
        note: '웸블리 결승 89분 결승골, 알고도 못 막은 왼발 컷인',
        f: [93, 86, 89, 95, 64, 52, 66, 92],
      },
      {
        slug: 'mandzukic', name: '마리오 만주키치', pos: 'FW', main: ['ST'], sec: ['LW'], ovr: 85,
        nat: '크로아티아', code: 'HR', sta: 94, styles: ['poacher', 'complete_forward'],
        note: '결승 선제골, 공중볼을 따내고 먼저 수비하던 스트라이커',
        f: [91, 77, 74, 80, 96, 68, 88, 72],
      },
    ]),
    bench: buildSquad('hist-1213-bayern', '12-13 바이에른 뮌헨', 'bundesliga', [
      {
        slug: 'starke', name: '톰 슈타르케', pos: 'GK', main: ['GK'], ovr: 78,
        nat: '독일', code: 'DE', sta: 75, styles: ['shot_stopper'],
        note: '노이어 대신 나선 경기에서 지지 않은 베테랑',
        f: [38, 64, 52, 50, 68, 70, 74, 54], gk: [79, 78, 80, 72, 79],
      },
      {
        slug: 'vanbuyten', name: '다니엘 판 바위턴', pos: 'DF', main: ['CB'], ovr: 82,
        nat: '벨기에', code: 'BE', sta: 76, styles: ['stopper_cb'],
        note: '세트피스마다 상대 박스로 올라간 장신 센터백',
        f: [62, 71, 58, 60, 92, 85, 88, 56],
      },
      {
        slug: 'kroos', name: '토니 크로스', pos: 'MF', main: ['CM', 'CAM'], sec: ['CDM'], ovr: 86,
        nat: '독일', code: 'DE', sta: 86, styles: ['deep_playmaker', 'playmaker_10'],
        note: '부상 전까지 10번 자리에서 패스를 뿌린 주전',
        f: [84, 93, 91, 85, 70, 76, 70, 56],
      },
      {
        slug: 'gustavo', name: '루이스 구스타부', pos: 'MF', main: ['CDM'], sec: ['CB', 'LB'], ovr: 83,
        nat: '브라질', code: 'BR', sta: 88, styles: ['ball_winner'],
        note: '후반 잠그기에 투입된 태클러',
        f: [66, 77, 70, 75, 81, 86, 84, 72],
      },
      {
        slug: 'gomez', name: '마리오 고메스', pos: 'FW', main: ['ST'], ovr: 85,
        nat: '독일', code: 'DE', sta: 82, styles: ['poacher'],
        note: '포칼 결승 멀티골, 박스 안에서 끝낸 9번',
        f: [91, 70, 66, 76, 90, 44, 86, 74],
      },
      {
        slug: 'shaqiri', name: '제르단 샤키리', pos: 'FW', main: ['RW', 'LW'], sec: ['CAM'], ovr: 82,
        nat: '스위스', code: 'CH', sta: 84, styles: ['inverted_winger'],
        note: '다부진 체구, 교체로 들어와 때리는 왼발 중거리',
        f: [82, 80, 83, 86, 62, 50, 70, 84],
      },
    ]),
  },

  // =========================================================================
  // 3. 14-15 FC 바르셀로나 (4-3-3 · 점유율 · 루이스 엔리케)
  // Slots: [GK, LB, CB, CB, RB, CDM, CM, CM, LW, ST, RW]
  // =========================================================================
  'hist-1415-barca': {
    starters: buildSquad('hist-1415-barca', '14-15 FC 바르셀로나', 'laliga', [
      {
        slug: 'terstegen', name: '마르크안드레 테어 슈테겐', pos: 'GK', main: ['GK'], ovr: 86,
        nat: '독일', code: 'DE', sta: 84, styles: ['sweeper_keeper', 'shot_stopper'],
        note: 'UCL·코파 담당으로 둘 다 우승, 바이에른전 더블 세이브',
        f: [44, 85, 68, 68, 72, 80, 76, 60], gk: [88, 86, 91, 91, 87],
      },
      {
        slug: 'alba', name: '조르디 알바', pos: 'DF', main: ['LB', 'LWB'], ovr: 86,
        nat: '스페인', code: 'ES', sta: 93, styles: ['attacking_wingback'],
        note: '메시의 대각선 패스를 받아 다시 내주던 컷백',
        f: [72, 87, 89, 88, 65, 85, 66, 92],
      },
      {
        slug: 'pique', name: '제라르 피케', pos: 'DF', main: ['CB'], ovr: 88,
        nat: '스페인', code: 'ES', sta: 85, styles: ['ball_playing_cb'],
        note: '라리가 21실점, 높은 라인 뒤에서 빌드업을 연 센터백',
        f: [64, 86, 72, 77, 91, 90, 83, 64],
      },
      {
        slug: 'mascherano', name: '하비에르 마스체라노', pos: 'DF', main: ['CB', 'CDM'], ovr: 86,
        nat: '아르헨티나', code: 'AR', sta: 91, styles: ['stopper_cb', 'ball_winner'],
        note: '미드필더 출신 단신 센터백, 뒷공간으로 던지는 태클',
        f: [60, 85, 72, 77, 82, 93, 82, 72],
      },
      {
        slug: 'alves', name: '다니 알베스', pos: 'DF', main: ['RB', 'RWB'], ovr: 89,
        nat: '브라질', code: 'BR', sta: 92, styles: ['attacking_wingback', 'deep_playmaker'],
        note: '메시와 짧게 주고받으며 오른쪽을 오르내린 풀백',
        f: [78, 89, 91, 90, 72, 85, 75, 84],
      },
      {
        slug: 'busquets', name: '세르히오 부스케츠', pos: 'MF', main: ['CDM'], sec: ['CM'], ovr: 90,
        nat: '스페인', code: 'ES', sta: 89, styles: ['deep_playmaker', 'ball_winner'],
        note: '한 번 돌아서는 것으로 압박을 따돌린 피보테',
        f: [68, 93, 80, 90, 82, 90, 75, 52],
      },
      {
        slug: 'iniesta', name: '안드레스 이니에스타', pos: 'MF', main: ['CM', 'CAM'], sec: ['LW'], ovr: 91,
        nat: '스페인', code: 'ES', sta: 86, styles: ['playmaker_10', 'deep_playmaker'],
        note: 'UCL 결승전 MOM, 압박 사이를 빠져나온 라 크로케타',
        f: [80, 95, 86, 97, 62, 74, 62, 78],
      },
      {
        slug: 'rakitic', name: '이반 라키티치', pos: 'MF', main: ['CM'], sec: ['CDM', 'CAM'], ovr: 85,
        nat: '크로아티아', code: 'HR', sta: 92, styles: ['box_to_box', 'deep_playmaker'],
        note: 'UCL 결승 선제골, 알베스와 메시의 뒷자리를 메운 미드필더',
        f: [83, 89, 88, 84, 76, 81, 76, 70],
      },
      {
        slug: 'neymar', name: '네이마르', pos: 'FW', main: ['LW', 'CAM'], sec: ['LM', 'ST'], ovr: 92,
        nat: '브라질', code: 'BR', sta: 88, styles: ['inverted_winger', 'playmaker_10'],
        note: '시즌 39골, UCL 공동 득점왕, 왼쪽에서 거는 1대1',
        f: [91, 90, 88, 97, 68, 45, 61, 92],
      },
      {
        slug: 'suarez', name: '루이스 수아레스', pos: 'FW', main: ['ST'], ovr: 93,
        nat: '우루과이', code: 'UY', sta: 92, styles: ['complete_forward', 'poacher'],
        note: 'UCL 결승 결승골, 압박도 연계도 마다하지 않은 9번',
        f: [97, 89, 82, 93, 88, 56, 84, 81],
      },
      {
        slug: 'messi', name: '리오넬 메시', pos: 'FW', main: ['RW', 'CAM'], sec: ['ST'], ovr: 96,
        nat: '아르헨티나', code: 'AR', sta: 88, styles: ['inverted_winger', 'playmaker_10'],
        note: '발롱도르, 58골 27도움, 바이에른전에서 보아텡을 제친 골',
        f: [98, 97, 94, 99, 72, 46, 64, 86],
      },
    ]),
    bench: buildSquad('hist-1415-barca', '14-15 FC 바르셀로나', 'laliga', [
      {
        slug: 'bravo', name: '클라우디오 브라보', pos: 'GK', main: ['GK'], ovr: 85,
        nat: '칠레', code: 'CL', sta: 82, styles: ['sweeper_keeper', 'shot_stopper'],
        note: '라리가 19실점·23클린시트로 사모라상',
        f: [42, 82, 66, 65, 70, 78, 74, 60], gk: [87, 87, 89, 86, 88],
      },
      {
        slug: 'mathieu', name: '제레미 마티외', pos: 'DF', main: ['CB', 'LB'], ovr: 82,
        nat: '프랑스', code: 'FR', sta: 82, styles: ['stopper_cb'],
        note: '엘 클라시코 선제 헤더골, 센터백 겸 레프트백',
        f: [62, 76, 75, 72, 86, 83, 84, 72],
      },
      {
        slug: 'bartra', name: '마르크 바르트라', pos: 'DF', main: ['CB'], ovr: 81,
        nat: '스페인', code: 'ES', sta: 83, styles: ['ball_playing_cb'],
        note: '라 마시아 출신 발밑 좋은 로테이션 센터백',
        f: [55, 81, 68, 74, 80, 82, 76, 78],
      },
      {
        slug: 'xavi', name: '사비 에르난데스', pos: 'MF', main: ['CM', 'CDM'], ovr: 87,
        nat: '스페인', code: 'ES', sta: 78, styles: ['deep_playmaker', 'playmaker_10'],
        note: '후반에 들어와 공을 돌리며 경기를 닫은 주장',
        f: [76, 95, 89, 91, 60, 73, 60, 67],
      },
      {
        slug: 'rafinha', name: '하피냐 알칸타라', pos: 'MF', main: ['CM', 'CAM'], sec: ['RW'], ovr: 81,
        nat: '브라질', code: 'BR', sta: 85, styles: ['box_to_box'],
        note: '교체로 들어와 왼발로 압박을 벗기고 앞에서부터 쫓은 미드필더',
        f: [76, 83, 77, 85, 68, 72, 72, 70],
      },
      {
        slug: 'pedro', name: '페드로 로드리게스', pos: 'FW', main: ['RW', 'LW'], ovr: 84,
        nat: '스페인', code: 'ES', sta: 90, styles: ['line_breaker', 'classic_winger'],
        note: 'MSN 다음 순번, 양발로 마무리하던 윙어',
        f: [85, 82, 82, 86, 68, 60, 65, 86],
      },
    ]),
  },

  // =========================================================================
  // 4. 08-09 FC 바르셀로나 (4-3-3 · 점유율 · 펩 과르디올라)
  // Slots: [GK, LB, CB, CB, RB, CDM, CM, CM, LW, ST, RW]
  // =========================================================================
  'hist-0809-barca': {
    starters: buildSquad('hist-0809-barca', '08-09 FC 바르셀로나', 'laliga', [
      {
        slug: 'valdes', name: '빅토르 발데스', pos: 'GK', main: ['GK'], ovr: 85,
        nat: '스페인', code: 'ES', sta: 84, styles: ['sweeper_keeper', 'shot_stopper'],
        note: '1대1을 버티고 발로 첫 패스를 내준 골키퍼',
        f: [42, 81, 65, 64, 70, 78, 70, 64], gk: [87, 84, 90, 86, 87],
      },
      {
        slug: 'abidal', name: '에릭 아비달', pos: 'DF', main: ['LB', 'CB'], ovr: 84,
        nat: '프랑스', code: 'FR', sta: 88, styles: ['stopper_cb', 'ball_playing_cb'],
        note: '알베스가 올라가면 뒤에 남아 스리백을 만든 풀백',
        f: [62, 82, 80, 81, 83, 89, 81, 81],
      },
      {
        slug: 'puyol', name: '카를레스 푸욜', pos: 'DF', main: ['CB', 'RB'], ovr: 91,
        nat: '스페인', code: 'ES', sta: 93, styles: ['stopper_cb'],
        note: '별명 ‘타잔’, 공중볼과 커버에 몸을 던진 주장',
        f: [60, 81, 74, 74, 92, 95, 90, 78],
      },
      {
        slug: 'pique', name: '제라르 피케', pos: 'DF', main: ['CB'], ovr: 85,
        nat: '스페인', code: 'ES', sta: 87, styles: ['ball_playing_cb'],
        note: '레알전 6-2 쐐기골, 과르디올라가 주전으로 세운 센터백',
        f: [66, 85, 72, 78, 89, 87, 83, 64],
      },
      {
        slug: 'alves', name: '다니 알베스', pos: 'DF', main: ['RB', 'RWB'], ovr: 90,
        nat: '브라질', code: 'BR', sta: 95, styles: ['attacking_wingback'],
        note: '오른쪽 터치라인 끝에서 끝까지, 그리고 크로스',
        f: [80, 89, 94, 91, 73, 87, 76, 86],
      },
      {
        slug: 'busquets', name: '세르히오 부스케츠', pos: 'MF', main: ['CDM'], sec: ['CM'], ovr: 85,
        nat: '스페인', code: 'ES', sta: 88, styles: ['deep_playmaker', 'ball_winner'],
        note: '과르디올라가 B팀에서 올려 쓴 젊은 피보테',
        f: [65, 90, 77, 87, 81, 87, 75, 52],
      },
      {
        slug: 'xavi', name: '사비 에르난데스', pos: 'MF', main: ['CM', 'CDM'], sec: ['CAM'], ovr: 93,
        nat: '스페인', code: 'ES', sta: 92, styles: ['deep_playmaker', 'playmaker_10'],
        note: '시즌 30도움, UCL 결승에서 메시 머리에 올린 크로스',
        f: [81, 98, 92, 94, 62, 78, 63, 71],
      },
      {
        slug: 'iniesta', name: '안드레스 이니에스타', pos: 'MF', main: ['CM', 'CAM'], sec: ['LW'], ovr: 91,
        nat: '스페인', code: 'ES', sta: 89, styles: ['playmaker_10', 'deep_playmaker'],
        note: '스탬포드 브리지 극장골로 팀을 결승에 올린 미드필더',
        f: [82, 94, 86, 97, 62, 74, 63, 79],
      },
      {
        slug: 'henry', name: '티에리 앙리', pos: 'FW', main: ['LW', 'ST'], ovr: 89,
        nat: '프랑스', code: 'FR', sta: 85, styles: ['inverted_winger', 'line_breaker'],
        note: '시즌 26골, 왼쪽에서 파고들어 감아 차는 인사이드',
        f: [92, 87, 84, 92, 78, 48, 79, 94],
      },
      {
        slug: 'etoo', name: '사무엘 에투', pos: 'FW', main: ['ST', 'RW'], ovr: 91,
        nat: '카메룬', code: 'CM', sta: 91, styles: ['line_breaker', 'poacher'],
        note: '시즌 36골, UCL 결승 선제골, 수비보다 빠른 첫발',
        f: [94, 82, 78, 89, 82, 54, 80, 92],
      },
      {
        slug: 'messi', name: '리오넬 메시', pos: 'FW', main: ['RW', 'ST'], sec: ['CAM'], ovr: 94,
        nat: '아르헨티나', code: 'AR', sta: 90, styles: ['inverted_winger', 'playmaker_10'],
        note: '첫 발롱도르와 38골, UCL 결승을 헤더로 끝낸 가짜 9번',
        f: [95, 93, 90, 98, 76, 48, 66, 88],
      },
    ]),
    bench: buildSquad('hist-0809-barca', '08-09 FC 바르셀로나', 'laliga', [
      {
        slug: 'pinto', name: '호세 마누엘 핀토', pos: 'GK', main: ['GK'], ovr: 78,
        nat: '스페인', code: 'ES', sta: 75, styles: ['shot_stopper'],
        note: '코파 델 레이 전 경기를 맡아 우승한 컵 담당',
        f: [38, 66, 54, 52, 66, 70, 74, 54], gk: [79, 77, 81, 74, 78],
      },
      {
        slug: 'marquez', name: '라파엘 마르케스', pos: 'DF', main: ['CB', 'CDM'], ovr: 85,
        nat: '멕시코', code: 'MX', sta: 82, styles: ['ball_playing_cb', 'deep_playmaker'],
        note: '롱패스로 방향을 바꾸고 프리킥도 차던 센터백',
        f: [72, 87, 80, 78, 85, 86, 78, 64],
      },
      {
        slug: 'toure', name: '야야 투레', pos: 'MF', main: ['CDM', 'CM'], sec: ['CB'], ovr: 87,
        nat: '코트디부아르', code: 'CI', sta: 90, styles: ['box_to_box', 'ball_winner'],
        note: 'UCL 결승을 센터백으로 치른 수비형 미드필더',
        f: [82, 86, 78, 85, 88, 87, 92, 82],
      },
      {
        slug: 'keita', name: '세이두 케이타', pos: 'MF', main: ['CM', 'CDM'], ovr: 82,
        nat: '말리', code: 'ML', sta: 90, styles: ['box_to_box', 'ball_winner'],
        note: '과르디올라가 벤치에서 자주 부른 박스투박스',
        f: [76, 83, 74, 81, 82, 84, 81, 73],
      },
      {
        slug: 'gudjohnsen', name: '아이두르 구드욘센', pos: 'MF', main: ['CAM', 'ST'], sec: ['CM'], ovr: 81,
        nat: '아이슬란드', code: 'IS', sta: 80, styles: ['complete_forward'],
        note: '공격과 중원을 오가며 연계를 맡은 베테랑',
        f: [81, 82, 76, 80, 79, 62, 77, 71],
      },
      {
        slug: 'bojan', name: '보얀 크르키치', pos: 'FW', main: ['ST', 'RW'], sec: ['LW'], ovr: 80,
        nat: '스페인', code: 'ES', sta: 83, styles: ['line_breaker', 'poacher'],
        note: '코파 델 레이 결승에서 골, 라 마시아 유망주',
        f: [81, 77, 74, 85, 64, 42, 60, 84],
      },
    ]),
  },

  // =========================================================================
  // 5. 22-23 맨체스터 시티 (3-4-2-1 · 점유율 · 펩 과르디올라)
  // Slots: [GK, CB, CB, CB, LWB, CM, CM, RWB, CAM, CAM, ST]
  // =========================================================================
  'hist-2223-mancity': {
    starters: buildSquad('hist-2223-mancity', '22-23 맨체스터 시티', 'epl', [
      {
        slug: 'ederson', name: '에데르송', pos: 'GK', main: ['GK'], ovr: 87,
        nat: '브라질', code: 'BR', sta: 84, styles: ['sweeper_keeper'],
        note: 'UCL 결승 막판 선방, 70m 롱킥으로 여는 공격',
        f: [48, 90, 82, 72, 72, 80, 80, 66], gk: [89, 86, 90, 97, 89],
      },
      {
        slug: 'akanji', name: '마누엘 아칸지', pos: 'DF', main: ['CB', 'LB'], sec: ['RB'], ovr: 84,
        nat: '스위스', code: 'CH', sta: 88, styles: ['ball_playing_cb'],
        note: '결승전 골의 시작이 된 패스, 발 빠른 센터백',
        f: [58, 83, 74, 78, 84, 87, 80, 80],
      },
      {
        slug: 'dias', name: '후벵 디아스', pos: 'DF', main: ['CB'], ovr: 88,
        nat: '포르투갈', code: 'PT', sta: 89, styles: ['stopper_cb', 'ball_playing_cb'],
        note: '동료 위치를 잡아 주고 슈팅엔 몸을 던진 리더',
        f: [55, 84, 66, 72, 91, 93, 88, 66],
      },
      {
        slug: 'walker', name: '카일 워커', pos: 'DF', main: ['CB', 'RB'], sec: ['RWB'], ovr: 86,
        nat: '잉글랜드', code: 'GB-ENG', sta: 91, styles: ['stopper_cb', 'attacking_wingback'],
        note: '비니시우스를 달리기로 따라잡은 오른쪽 수비수',
        f: [66, 81, 81, 79, 82, 89, 82, 92],
      },
      {
        slug: 'grealish', name: '잭 그릴리시', pos: 'DF', main: ['LWB', 'LW'], sec: ['LM', 'CAM'], ovr: 84,
        nat: '잉글랜드', code: 'GB-ENG', sta: 89, styles: ['classic_winger', 'playmaker_10'],
        note: '왼쪽에서 공을 쥐고 파울을 얻어 템포를 늦춘 윙어',
        f: [78, 89, 88, 92, 64, 67, 70, 78],
      },
      {
        slug: 'stones', name: '존 스톤스', pos: 'MF', main: ['CM', 'CDM'], sec: ['CB'], ovr: 87,
        nat: '잉글랜드', code: 'GB-ENG', sta: 88, styles: ['ball_playing_cb', 'deep_playmaker'],
        note: '센터백에서 볼란치로 올라가 3-2-4-1을 만든 수비수',
        f: [70, 89, 76, 87, 86, 89, 80, 70],
      },
      {
        slug: 'rodri', name: '로드리', pos: 'MF', main: ['CM', 'CDM'], ovr: 91,
        nat: '스페인', code: 'ES', sta: 94, styles: ['deep_playmaker', 'ball_winner'],
        note: 'UCL 결승 결승골, 대회 최우수 선수',
        f: [85, 95, 83, 90, 88, 93, 84, 62],
      },
      {
        slug: 'bernardo', name: '베르나르두 실바', pos: 'DF', main: ['RWB', 'RW'], sec: ['CM', 'CAM'], ovr: 88,
        nat: '포르투갈', code: 'PT', sta: 95, styles: ['playmaker_10', 'box_to_box'],
        note: '레알 마드리드 4강 멀티골, 왼발로 공을 숨기며 뛴 윙어',
        f: [83, 94, 91, 97, 62, 79, 64, 76],
      },
      {
        slug: 'gundogan', name: '일카이 귄도안', pos: 'MF', main: ['CAM', 'CM'], sec: ['CDM'], ovr: 87,
        nat: '독일', code: 'DE', sta: 87, styles: ['box_to_box', 'playmaker_10'],
        note: 'FA 컵 결승 12초 골 포함 멀티골을 넣은 주장',
        f: [87, 91, 83, 89, 74, 78, 68, 66],
      },
      {
        slug: 'kdb', name: '케빈 더 브라위너', pos: 'MF', main: ['CAM', 'CM'], ovr: 92,
        nat: '벨기에', code: 'BE', sta: 87, styles: ['playmaker_10', 'deep_playmaker'],
        note: '시즌 31도움, 레알전 중거리 동점골',
        f: [91, 97, 97, 90, 74, 70, 77, 76],
      },
      {
        slug: 'haaland', name: '엘링 홀란', pos: 'FW', main: ['ST'], ovr: 92,
        nat: '노르웨이', code: 'NO', sta: 90, styles: ['poacher', 'line_breaker'],
        note: 'EPL 단일 시즌 신기록 36골, 공식전 52골',
        f: [98, 77, 68, 84, 94, 46, 91, 89],
      },
    ]),
    bench: buildSquad('hist-2223-mancity', '22-23 맨체스터 시티', 'epl', [
      {
        slug: 'ortega', name: '슈테판 오르테가', pos: 'GK', main: ['GK'], ovr: 82,
        nat: '독일', code: 'DE', sta: 78, styles: ['sweeper_keeper'],
        note: 'FA 컵 우승까지 골문을 맡은, 발밑 좋은 키퍼',
        f: [40, 79, 64, 62, 68, 74, 76, 56], gk: [82, 81, 84, 83, 82],
      },
      {
        slug: 'ake', name: '네이선 아케', pos: 'DF', main: ['CB', 'LB'], ovr: 84,
        nat: '네덜란드', code: 'NL', sta: 86, styles: ['stopper_cb', 'ball_playing_cb'],
        note: '상대 오른쪽 윙어를 전담한 왼발 수비수',
        f: [58, 81, 74, 75, 86, 87, 80, 72],
      },
      {
        slug: 'laporte', name: '아이메릭 라포르트', pos: 'DF', main: ['CB'], ovr: 85,
        nat: '스페인', code: 'ES', sta: 82, styles: ['ball_playing_cb'],
        note: '정확한 왼발 대각선 롱패스의 빌드업 센터백',
        f: [58, 85, 76, 74, 86, 86, 82, 64],
      },
      {
        slug: 'foden', name: '필 포든', pos: 'MF', main: ['CAM', 'LW'], sec: ['RW', 'CM'], ovr: 86,
        nat: '잉글랜드', code: 'GB-ENG', sta: 88, styles: ['inverted_winger', 'playmaker_10'],
        note: '결승전에 교체로 들어가 중원을 뛴 맨시티 유스 출신',
        f: [87, 88, 84, 92, 64, 60, 62, 82],
      },
      {
        slug: 'mahrez', name: '리야드 마레즈', pos: 'FW', main: ['RW'], sec: ['RM', 'CAM'], ovr: 85,
        nat: '알제리', code: 'DZ', sta: 84, styles: ['inverted_winger'],
        note: 'FA 컵 4강 해트트릭, 긴 패스도 발끝에 세우는 첫 터치',
        f: [87, 87, 88, 93, 62, 48, 62, 82],
      },
      {
        slug: 'alvarez', name: '훌리안 알바레스', pos: 'FW', main: ['ST', 'CAM'], sec: ['RW'], ovr: 85,
        nat: '아르헨티나', code: 'AR', sta: 93, styles: ['complete_forward', 'line_breaker'],
        note: '시즌 17골, 레알과의 4강 쐐기골, 홀란과 번갈아 선 공격수',
        f: [89, 83, 80, 87, 75, 62, 76, 82],
      },
    ]),
  },

  // =========================================================================
  // 6. 09-10 인테르 밀란 (4-2-3-1 · 역습 · 조제 무리뉴)
  // Slots: [GK, LB, CB, CB, RB, CDM, CDM, LW, CAM, RW, ST]
  // =========================================================================
  'hist-0910-inter': {
    starters: buildSquad('hist-0910-inter', '09-10 인테르 밀란', 'seriea', [
      {
        slug: 'cesar', name: '줄리우 세자르', pos: 'GK', main: ['GK'], ovr: 88,
        nat: '브라질', code: 'BR', sta: 84, styles: ['shot_stopper'],
        note: '캄프 누에서 메시의 감아차기를 쳐낸 골키퍼',
        f: [42, 76, 62, 60, 72, 80, 80, 60], gk: [91, 88, 93, 82, 90],
      },
      {
        slug: 'zanetti', name: '하비에르 사네티', pos: 'DF', main: ['LB', 'RB'], sec: ['CDM', 'CM'], ovr: 88,
        nat: '아르헨티나', code: 'AR', sta: 96, styles: ['ball_winner', 'attacking_wingback'],
        note: '4강에서 메시를 따라다니며 묶은 주장',
        f: [70, 87, 86, 88, 78, 93, 84, 84],
      },
      {
        slug: 'samuel', name: '발테르 사무엘', pos: 'DF', main: ['CB'], ovr: 87,
        nat: '아르헨티나', code: 'AR', sta: 86, styles: ['stopper_cb'],
        note: '별명 ‘더 월’, 떨어지지 않는 맨마크와 공중볼',
        f: [55, 76, 64, 68, 93, 93, 90, 68],
      },
      {
        slug: 'lucio', name: '루시우', pos: 'DF', main: ['CB'], ovr: 88,
        nat: '브라질', code: 'BR', sta: 89, styles: ['stopper_cb', 'ball_playing_cb'],
        note: '슈팅엔 몸을 던지고 틈이 나면 몰고 올라간 센터백',
        f: [66, 80, 70, 79, 93, 93, 88, 82],
      },
      {
        slug: 'maicon', name: '마이콩', pos: 'DF', main: ['RB', 'RWB'], ovr: 90,
        nat: '브라질', code: 'BR', sta: 94, styles: ['attacking_wingback'],
        note: '오른쪽을 힘으로 밀고 들어가 그대로 때리는 슈팅',
        f: [83, 87, 92, 89, 82, 88, 88, 88],
      },
      {
        slug: 'cambiasso', name: '에스테반 캄비아소', pos: 'MF', main: ['CDM', 'CM'], ovr: 87,
        nat: '아르헨티나', code: 'AR', sta: 92, styles: ['ball_winner', 'deep_playmaker'],
        note: '패스 길을 먼저 읽고 빈 곳을 메운 미드필더',
        f: [76, 88, 78, 84, 80, 91, 82, 64],
      },
      {
        slug: 'motta', name: '티아고 모타', pos: 'MF', main: ['CDM', 'CM'], ovr: 84,
        nat: '이탈리아', code: 'IT', sta: 85, styles: ['deep_playmaker', 'ball_winner'],
        note: '짧은 패스로 중원 속도를 조절한 볼란치',
        f: [74, 88, 76, 82, 84, 86, 82, 60],
      },
      {
        slug: 'pandev', name: '고란 판데프', pos: 'FW', main: ['LW', 'RW'], sec: ['CAM', 'ST'], ovr: 82,
        nat: '북마케도니아', code: 'MK', sta: 88, styles: ['classic_winger', 'line_breaker'],
        note: '겨울 합류, 수비까지 내려오고 역습에 나선 공격수',
        f: [82, 83, 81, 86, 72, 62, 74, 80],
      },
      {
        slug: 'sneijder', name: '베슬러이 스네이더르', pos: 'MF', main: ['CAM'], sec: ['CM'], ovr: 91,
        nat: '네덜란드', code: 'NL', sta: 88, styles: ['playmaker_10'],
        note: 'UCL 도움왕, 결승전 어시스트, 무회전 프리킥의 10번',
        f: [90, 95, 94, 91, 66, 65, 65, 74],
      },
      {
        slug: 'etoo', name: '사무엘 에투', pos: 'FW', main: ['RW', 'ST'], sec: ['LW'], ovr: 89,
        nat: '카메룬', code: 'CM', sta: 94, styles: ['line_breaker', 'complete_forward'],
        note: '측면에서 윙백처럼 수비하고 역습에도 뛰어든 골잡이',
        f: [91, 84, 82, 89, 80, 68, 80, 92],
      },
      {
        slug: 'milito', name: '디에고 밀리토', pos: 'FW', main: ['ST'], ovr: 89,
        nat: '아르헨티나', code: 'AR', sta: 88, styles: ['poacher', 'complete_forward'],
        note: '리그·코파·UCL 결승골을 모두 넣은 9번(UCL 결승 2골)',
        f: [95, 82, 76, 89, 86, 52, 78, 78],
      },
    ]),
    bench: buildSquad('hist-0910-inter', '09-10 인테르 밀란', 'seriea', [
      {
        slug: 'toldo', name: '프란체스코 톨도', pos: 'GK', main: ['GK'], ovr: 79,
        nat: '이탈리아', code: 'IT', sta: 74, styles: ['shot_stopper'],
        note: '세자르 뒤에서 라커룸을 챙긴 베테랑',
        f: [36, 65, 52, 48, 72, 74, 84, 54], gk: [80, 79, 81, 70, 82],
      },
      {
        slug: 'chivu', name: '크리스티안 키부', pos: 'DF', main: ['LB', 'CB'], ovr: 83,
        nat: '루마니아', code: 'RO', sta: 85, styles: ['stopper_cb'],
        note: '헤드기어를 쓰고 결승전에 선발로 나온 왼쪽 수비',
        f: [66, 83, 83, 80, 82, 89, 82, 64],
      },
      {
        slug: 'cordoba', name: '이반 코르도바', pos: 'DF', main: ['CB', 'RB'], ovr: 83,
        nat: '콜롬비아', code: 'CO', sta: 86, styles: ['stopper_cb'],
        note: '점프와 빠른 발로 버틴 베테랑 수비수',
        f: [50, 72, 64, 70, 88, 85, 82, 84],
      },
      {
        slug: 'materazzi', name: '마르코 마테라치', pos: 'DF', main: ['CB'], ovr: 81,
        nat: '이탈리아', code: 'IT', sta: 76, styles: ['stopper_cb'],
        note: '라커룸의 고참, 공중볼 강한 센터백',
        f: [64, 72, 64, 62, 89, 83, 88, 62],
      },
      {
        slug: 'stankovic', name: '데얀 스탄코비치', pos: 'MF', main: ['CM', 'CDM'], sec: ['CAM'], ovr: 84,
        nat: '세르비아', code: 'RS', sta: 89, styles: ['box_to_box', 'ball_winner'],
        note: '중거리 슛과 거친 압박을 맡은 미드필더',
        f: [87, 85, 82, 81, 80, 84, 82, 74],
      },
      {
        slug: 'balotelli', name: '마리오 발로텔리', pos: 'FW', main: ['ST', 'LW'], ovr: 83,
        nat: '이탈리아', code: 'IT', sta: 82, styles: ['complete_forward'],
        note: '힘으로 버티고 강하게 때리던 어린 조커',
        f: [86, 76, 76, 85, 83, 44, 86, 84],
      },
    ]),
  },

  // =========================================================================
  // 7. 98-99 맨체스터 유나이티드 (4-4-2 · 측면 공략 · 알렉스 퍼거슨)
  // Slots: [GK, LB, CB, CB, RB, LM, CM, CM, RM, ST, ST]
  // =========================================================================
  'hist-9899-manutd': {
    starters: buildSquad('hist-9899-manutd', '98-99 맨체스터 유나이티드', 'epl', [
      {
        slug: 'schmeichel', name: '페테르 슈마이켈', pos: 'GK', main: ['GK'], ovr: 91,
        nat: '덴마크', code: 'DK', sta: 86, styles: ['shot_stopper'],
        note: 'FA 컵 4강에서 베르캄프의 PK를 막은 거구 골키퍼',
        f: [44, 78, 68, 60, 82, 84, 92, 64], gk: [93, 91, 94, 86, 93],
      },
      {
        slug: 'irwin', name: '데니스 어윈', pos: 'DF', main: ['LB', 'RB'], ovr: 85,
        nat: '아일랜드', code: 'IE', sta: 89, styles: ['attacking_wingback'],
        note: '퍼거슨이 최고 영입으로 꼽은, 프리킥과 PK도 찬 양발 풀백',
        f: [76, 85, 88, 81, 76, 89, 74, 78],
      },
      {
        slug: 'stam', name: '야프 스탐', pos: 'DF', main: ['CB'], ovr: 90,
        nat: '네덜란드', code: 'NL', sta: 90, styles: ['stopper_cb'],
        note: '큰 몸에 빠른 발, 태클로 먼저 끊은 네덜란드 센터백',
        f: [56, 79, 66, 72, 94, 94, 93, 75],
      },
      {
        slug: 'johnsen', name: '로니 욘센', pos: 'DF', main: ['CB', 'CDM'], ovr: 82,
        nat: '노르웨이', code: 'NO', sta: 86, styles: ['ball_playing_cb', 'stopper_cb'],
        note: '스탐이 나가면 뒤를 덮고 공을 풀던 짝',
        f: [58, 79, 68, 73, 86, 85, 82, 70],
      },
      {
        slug: 'gneville', name: '게리 네빌', pos: 'DF', main: ['RB'], ovr: 85,
        nat: '잉글랜드', code: 'GB-ENG', sta: 91, styles: ['attacking_wingback'],
        note: '베컴의 바깥을 돌아 나가고 그 뒤도 지킨 라이트백',
        f: [62, 83, 86, 78, 78, 89, 78, 74],
      },
      {
        slug: 'giggs', name: '라이언 긱스', pos: 'MF', main: ['LM', 'LW'], ovr: 90,
        nat: '웨일스', code: 'GB-WLS', sta: 92, styles: ['classic_winger', 'line_breaker'],
        note: 'FA 컵 4강 아스널전, 60m를 혼자 몰고 가 넣은 골',
        f: [84, 88, 92, 95, 70, 62, 70, 92],
      },
      {
        slug: 'keane', name: '로이 킨', pos: 'MF', main: ['CM', 'CDM'], ovr: 90,
        nat: '아일랜드', code: 'IE', sta: 96, styles: ['ball_winner', 'box_to_box'],
        note: '유벤투스와의 4강 역전을 이끈 주장',
        f: [81, 90, 81, 84, 84, 93, 90, 77],
      },
      {
        slug: 'scholes', name: '폴 스콜스', pos: 'MF', main: ['CM', 'CAM'], ovr: 89,
        nat: '잉글랜드', code: 'GB-ENG', sta: 90, styles: ['deep_playmaker', 'box_to_box'],
        note: '중거리 슛과 박스 침투, 반대편까지 가는 롱패스',
        f: [89, 94, 88, 88, 76, 78, 76, 70],
      },
      {
        slug: 'beckham', name: '데이비드 베컴', pos: 'MF', main: ['RM', 'RW'], sec: ['CM'], ovr: 90,
        nat: '잉글랜드', code: 'GB-ENG', sta: 95, styles: ['classic_winger', 'deep_playmaker'],
        note: '발롱도르 2위, 캄프 누의 두 골이 시작된 코너킥',
        f: [88, 94, 99, 86, 74, 74, 75, 76],
      },
      {
        slug: 'yorke', name: '드와이트 요크', pos: 'FW', main: ['ST'], ovr: 87,
        nat: '트리니다드 토바고', code: 'TT', sta: 89, styles: ['complete_forward', 'poacher'],
        note: 'EPL 득점왕·MVP, 시즌 29골, 콜과 주고받던 투톱',
        f: [91, 84, 80, 88, 86, 52, 82, 82],
      },
      {
        slug: 'cole', name: '앤디 콜', pos: 'FW', main: ['ST'], ovr: 86,
        nat: '잉글랜드', code: 'GB-ENG', sta: 89, styles: ['poacher', 'line_breaker'],
        note: '시즌 24골, 유벤투스전 결승골, 공 없이 먼저 뛴 침투',
        f: [90, 80, 74, 85, 84, 48, 76, 88],
      },
    ]),
    bench: buildSquad('hist-9899-manutd', '98-99 맨체스터 유나이티드', 'epl', [
      {
        slug: 'vandergouw', name: '라이몬트 판 데르 하우', pos: 'GK', main: ['GK'], ovr: 77,
        nat: '네덜란드', code: 'NL', sta: 74, styles: ['shot_stopper'],
        note: '베테랑 백업 골키퍼',
        f: [36, 65, 52, 48, 66, 70, 76, 54], gk: [78, 77, 79, 72, 78],
      },
      {
        slug: 'berg', name: '헤닝 베르그', pos: 'DF', main: ['CB', 'RB'], ovr: 82,
        nat: '노르웨이', code: 'NO', sta: 84, styles: ['stopper_cb'],
        note: '자리를 먼저 잡은 노르웨이 수비수',
        f: [50, 74, 68, 68, 86, 85, 78, 70],
      },
      {
        slug: 'butt', name: '니키 버트', pos: 'MF', main: ['CDM', 'CM'], ovr: 83,
        nat: '잉글랜드', code: 'GB-ENG', sta: 90, styles: ['ball_winner', 'box_to_box'],
        note: '결승전에서 로이 킨의 빈자리를 맡은 클래스 오브 92',
        f: [72, 81, 74, 78, 78, 85, 84, 72],
      },
      {
        slug: 'blomqvist', name: '예스퍼 블롬크비스트', pos: 'MF', main: ['LM', 'LW'], ovr: 81,
        nat: '스웨덴', code: 'SE', sta: 86, styles: ['classic_winger'],
        note: '결승전에 선발로 나온 왼쪽 윙어',
        f: [76, 80, 84, 84, 66, 56, 66, 84],
      },
      {
        slug: 'sheringham', name: '테디 셰링엄', pos: 'FW', main: ['ST', 'CAM'], ovr: 84,
        nat: '잉글랜드', code: 'GB-ENG', sta: 82, styles: ['complete_forward', 'playmaker_10'],
        note: 'FA 컵 결승골, 캄프 누 91분 동점골과 93분 어시스트',
        f: [90, 88, 82, 86, 87, 54, 78, 62],
      },
      {
        slug: 'solskjaer', name: '올레 군나르 솔샤르', pos: 'FW', main: ['ST', 'RW'], ovr: 84,
        nat: '노르웨이', code: 'NO', sta: 86, styles: ['poacher'],
        note: '캄프 누 93분 극장 역전 결승골, 동안의 암살자',
        f: [91, 80, 76, 84, 82, 48, 68, 78],
      },
    ]),
  },

  // =========================================================================
  // 8. 23-24 바이어 레버쿠젠 (3-4-2-1 · 점유율 · 사비 알론소)
  // Slots: [GK, CB, CB, CB, LWB, CM, CM, RWB, CAM, CAM, ST]
  // =========================================================================
  'hist-2324-leverkusen': {
    starters: buildSquad('hist-2324-leverkusen', '23-24 바이어 레버쿠젠', 'bundesliga', [
      {
        slug: 'hradecky', name: '루카시 흐라데츠키', pos: 'GK', main: ['GK'], ovr: 83,
        nat: '핀란드', code: 'FI', sta: 82, styles: ['shot_stopper'],
        note: '분데스리가 34R 24실점·15클린시트 무패 캡틴',
        f: [40, 74, 60, 58, 70, 76, 78, 60], gk: [85, 83, 86, 78, 85],
      },
      {
        slug: 'hincapie', name: '피에로 인카피에', pos: 'DF', main: ['CB', 'LB'], sec: ['LWB'], ovr: 82,
        nat: '에콰도르', code: 'EC', sta: 89, styles: ['ball_playing_cb', 'stopper_cb'],
        note: '왼쪽에서 빠르게 덮고 앞으로 찔러 주던 스토퍼',
        f: [60, 81, 76, 79, 82, 84, 82, 80],
      },
      {
        slug: 'tah', name: '요나탄 타', pos: 'DF', main: ['CB'], ovr: 85,
        nat: '독일', code: 'DE', sta: 88, styles: ['stopper_cb', 'ball_playing_cb'],
        note: '무패 스리백의 한가운데, 공중볼 담당',
        f: [56, 82, 66, 72, 91, 89, 88, 72],
      },
      {
        slug: 'tapsoba', name: '에드몽 탑소바', pos: 'DF', main: ['CB'], ovr: 83,
        nat: '부르키나파소', code: 'BF', sta: 87, styles: ['ball_playing_cb'],
        note: '압박을 풀고 앞으로 찔러 준 패스',
        f: [58, 83, 70, 78, 84, 85, 84, 74],
      },
      {
        slug: 'grimaldo', name: '알레한드로 그리말도', pos: 'DF', main: ['LWB', 'LB'], sec: ['LM'], ovr: 86,
        nat: '스페인', code: 'ES', sta: 91, styles: ['attacking_wingback', 'playmaker_10'],
        note: '시즌 12골 20도움, 프리킥까지 차는 왼발 윙백',
        f: [84, 90, 95, 88, 62, 81, 66, 80],
      },
      {
        slug: 'xhaka', name: '그라니트 자카', pos: 'MF', main: ['CM', 'CDM'], ovr: 86,
        nat: '스위스', code: 'CH', sta: 93, styles: ['deep_playmaker', 'ball_winner'],
        note: '포칼 결승 중거리 결승골, 빌드업이 늘 거쳐 간 자리',
        f: [82, 93, 87, 85, 78, 86, 82, 58],
      },
      {
        slug: 'palacios', name: '엑세키엘 팔라시오스', pos: 'MF', main: ['CM', 'CDM'], ovr: 83,
        nat: '아르헨티나', code: 'AR', sta: 90, styles: ['box_to_box', 'ball_winner'],
        note: '자카 옆에서 먼저 달려들어 공을 빼앗은 미드필더',
        f: [76, 85, 76, 84, 72, 84, 80, 70],
      },
      {
        slug: 'frimpong', name: '제레미 프림퐁', pos: 'DF', main: ['RWB', 'RM'], sec: ['RB', 'RW'], ovr: 85,
        nat: '네덜란드', code: 'NL', sta: 93, styles: ['attacking_wingback', 'line_breaker'],
        note: '시즌 14골 12도움, 오른쪽에서 박스로 가는 돌파',
        f: [81, 83, 87, 91, 62, 78, 66, 95],
      },
      {
        slug: 'wirtz', name: '플로리안 비르츠', pos: 'MF', main: ['CAM', 'LW'], sec: ['CM'], ovr: 88,
        nat: '독일', code: 'DE', sta: 90, styles: ['playmaker_10', 'inverted_winger'],
        note: '분데스리가 올해의 선수, 우승 확정 경기 해트트릭',
        f: [86, 91, 86, 94, 62, 58, 66, 80],
      },
      {
        slug: 'hofmann', name: '요나스 호프만', pos: 'MF', main: ['CAM', 'RW'], sec: ['RM'], ovr: 81,
        nat: '독일', code: 'DE', sta: 86, styles: ['playmaker_10', 'classic_winger'],
        note: '상대 수비와 중원 사이에서 공을 받아 주던 베테랑',
        f: [80, 85, 85, 83, 66, 62, 64, 80],
      },
      {
        slug: 'boniface', name: '빅터 보니페이스', pos: 'FW', main: ['ST'], ovr: 84,
        nat: '나이지리아', code: 'NG', sta: 86, styles: ['complete_forward', 'poacher'],
        note: '시즌 21골 10도움, 수비를 등지고 돌아서는 힘',
        f: [87, 81, 74, 86, 86, 48, 86, 88],
      },
    ]),
    bench: buildSquad('hist-2324-leverkusen', '23-24 바이어 레버쿠젠', 'bundesliga', [
      {
        slug: 'kovar', name: '마테이 코바르', pos: 'GK', main: ['GK'], ovr: 78,
        nat: '체코', code: 'CZ', sta: 78, styles: ['sweeper_keeper'],
        note: '컵·유로파리그를 책임진 빌드업 골키퍼',
        f: [38, 76, 62, 60, 68, 72, 76, 58], gk: [78, 77, 80, 81, 77],
      },
      {
        slug: 'kossounou', name: '오딜롱 코수누', pos: 'DF', main: ['CB', 'RB'], ovr: 82,
        nat: '코트디부아르', code: 'CI', sta: 87, styles: ['ball_playing_cb'],
        note: '공을 몰고 전진하는 발 빠른 오른쪽 센터백',
        f: [56, 80, 70, 79, 83, 83, 86, 82],
      },
      {
        slug: 'stanisic', name: '요십 스타니시치', pos: 'DF', main: ['CB', 'RB'], sec: ['RWB'], ovr: 81,
        nat: '크로아티아', code: 'HR', sta: 86, styles: ['stopper_cb'],
        note: '바이에른전 선제골, 도르트문트전 97분 동점골',
        f: [64, 79, 77, 76, 81, 83, 78, 76],
      },
      {
        slug: 'andrich', name: '로베르트 안드리히', pos: 'MF', main: ['CDM', 'CM'], sec: ['CB'], ovr: 83,
        nat: '독일', code: 'DE', sta: 90, styles: ['ball_winner', 'box_to_box'],
        note: '거칠게 부딪치고 막판 중거리를 꽂던 미드필더',
        f: [80, 83, 75, 79, 83, 87, 84, 66],
      },
      {
        slug: 'adli', name: '아민 아들리', pos: 'FW', main: ['CAM', 'LW'], sec: ['RW', 'ST'], ovr: 81,
        nat: '모로코', code: 'MA', sta: 87, styles: ['line_breaker', 'inverted_winger'],
        note: '포칼 득점왕, 교체로 들어와 잘게 파고든 공격수',
        f: [80, 79, 78, 86, 68, 52, 66, 90],
      },
      {
        slug: 'schick', name: '파트리크 시크', pos: 'FW', main: ['ST'], ovr: 83,
        nat: '체코', code: 'CZ', sta: 82, styles: ['poacher'],
        note: '추가시간 극장골 단골, 왼발과 머리를 다 쓰는 골잡이',
        f: [88, 74, 70, 81, 89, 44, 82, 72],
      },
    ]),
  },

  // =========================================================================
  // 9. 17-18 맨체스터 시티 (4-3-3 · 점유율 · 펩 과르디올라)
  // Slots: [GK, LB, CB, CB, RB, CDM, CM, CM, LW, ST, RW]
  // =========================================================================
  'hist-1718-mancity': {
    starters: buildSquad('hist-1718-mancity', '17-18 맨체스터 시티', 'epl', [
      {
        slug: 'ederson', name: '에데르송', pos: 'GK', main: ['GK'], ovr: 86,
        nat: '브라질', code: 'BR', sta: 84, styles: ['sweeper_keeper'],
        note: '입단 첫해부터 긴 골킥으로 공격을 시작한 골키퍼',
        f: [46, 89, 80, 72, 70, 78, 80, 66], gk: [87, 85, 88, 96, 87],
      },
      {
        slug: 'delph', name: '파비안 델프', pos: 'DF', main: ['LB', 'CDM'], sec: ['CM'], ovr: 81,
        nat: '잉글랜드', code: 'GB-ENG', sta: 89, styles: ['deep_playmaker', 'ball_winner'],
        note: '풀백 자리에서 안으로 들어와 중원 숫자를 채운 미드필더',
        f: [70, 85, 80, 83, 70, 84, 76, 70],
      },
      {
        slug: 'kompany', name: '뱅상 콤파니', pos: 'DF', main: ['CB'], ovr: 88,
        nat: '벨기에', code: 'BE', sta: 82, styles: ['stopper_cb', 'ball_playing_cb'],
        note: '승점 100점 팀 주장, 1대1에 강한 센터백',
        f: [62, 82, 68, 74, 92, 92, 88, 74],
      },
      {
        slug: 'otamendi', name: '니콜라스 오타멘디', pos: 'DF', main: ['CB'], ovr: 84,
        nat: '아르헨티나', code: 'AR', sta: 86, styles: ['stopper_cb', 'ball_playing_cb'],
        note: 'PFA 올해의 팀 선정, 거친 태클과 세트피스 헤더 득점',
        f: [60, 82, 66, 72, 90, 89, 86, 62],
      },
      {
        slug: 'walker', name: '카일 워커', pos: 'DF', main: ['RB', 'RWB'], ovr: 86,
        nat: '잉글랜드', code: 'GB-ENG', sta: 93, styles: ['attacking_wingback'],
        note: 'PFA 올해의 팀, 상대 역습을 뒤에서 따라잡은 라이트백',
        f: [68, 83, 85, 82, 80, 88, 82, 93],
      },
      {
        slug: 'fernandinho', name: '페르난지뉴', pos: 'MF', main: ['CDM'], sec: ['CM', 'CB'], ovr: 87,
        nat: '브라질', code: 'BR', sta: 92, styles: ['ball_winner', 'deep_playmaker'],
        note: '더 브라위너와 실바가 올라간 뒤를 혼자 맡은 원볼란치',
        f: [76, 88, 78, 84, 82, 91, 84, 70],
      },
      {
        slug: 'dsilva', name: '다비드 실바', pos: 'MF', main: ['CM', 'CAM'], ovr: 91,
        nat: '스페인', code: 'ES', sta: 86, styles: ['playmaker_10', 'deep_playmaker'],
        note: '별명 ‘엘 마고’, 좁은 틈에서 받아 돌아서는 8번',
        f: [82, 95, 89, 95, 60, 66, 58, 70],
      },
      {
        slug: 'kdb', name: '케빈 더 브라위너', pos: 'MF', main: ['CM', 'CAM'], ovr: 92,
        nat: '벨기에', code: 'BE', sta: 92, styles: ['playmaker_10', 'box_to_box'],
        note: 'EPL 도움왕(16개), 양발로 뿌린 패스와 중거리',
        f: [90, 96, 96, 90, 74, 72, 78, 77],
      },
      {
        slug: 'sane', name: '르로이 자네', pos: 'FW', main: ['LW', 'LM'], ovr: 86,
        nat: '독일', code: 'DE', sta: 88, styles: ['classic_winger', 'line_breaker'],
        note: 'PFA 올해의 영플레이어, 10골 15도움을 올린 왼쪽 윙어',
        f: [85, 84, 88, 92, 72, 46, 72, 94],
      },
      {
        slug: 'aguero', name: '세르히오 아구에로', pos: 'FW', main: ['ST'], ovr: 91,
        nat: '아르헨티나', code: 'AR', sta: 85, styles: ['poacher', 'complete_forward'],
        note: 'EPL 21골, 가까운 포스트로 때려 넣는 강슛',
        f: [95, 83, 76, 92, 79, 44, 76, 88],
      },
      {
        slug: 'sterling', name: '라힘 스털링', pos: 'FW', main: ['RW', 'LW'], ovr: 86,
        nat: '잉글랜드', code: 'GB-ENG', sta: 90, styles: ['line_breaker', 'inverted_winger'],
        note: '리그 18골 11도움, 먼 포스트로 뛰어들어 넣은 막판 골',
        f: [86, 83, 82, 91, 64, 52, 66, 92],
      },
    ]),
    bench: buildSquad('hist-1718-mancity', '17-18 맨체스터 시티', 'epl', [
      {
        slug: 'bravo', name: '클라우디오 브라보', pos: 'GK', main: ['GK'], ovr: 81,
        nat: '칠레', code: 'CL', sta: 76, styles: ['sweeper_keeper'],
        note: '카라바오컵 우승 때 골문을 지킨 베테랑',
        f: [38, 79, 62, 60, 66, 74, 72, 58], gk: [81, 80, 82, 84, 81],
      },
      {
        slug: 'stones', name: '존 스톤스', pos: 'DF', main: ['CB'], ovr: 85,
        nat: '잉글랜드', code: 'GB-ENG', sta: 85, styles: ['ball_playing_cb'],
        note: '부드러운 전진 패스의 빌드업 센터백',
        f: [56, 85, 70, 80, 84, 86, 79, 68],
      },
      {
        slug: 'laporte', name: '아이메릭 라포르트', pos: 'DF', main: ['CB', 'LB'], ovr: 85,
        nat: '스페인', code: 'ES', sta: 85, styles: ['ball_playing_cb'],
        note: '겨울에 합류해 왼쪽을 맡은 왼발 센터백',
        f: [58, 85, 75, 75, 86, 86, 82, 64],
      },
      {
        slug: 'gundogan', name: '일카이 귄도안', pos: 'MF', main: ['CM', 'CDM'], sec: ['CAM'], ovr: 84,
        nat: '독일', code: 'DE', sta: 84, styles: ['deep_playmaker', 'box_to_box'],
        note: '템포 조절과 늦은 박스 침투',
        f: [82, 88, 80, 87, 70, 77, 68, 66],
      },
      {
        slug: 'bernardo', name: '베르나르두 실바', pos: 'MF', main: ['RW', 'CAM'], sec: ['CM'], ovr: 85,
        nat: '포르투갈', code: 'PT', sta: 92, styles: ['playmaker_10', 'box_to_box'],
        note: '거의 매 경기 나온, 압박도 잘하는 왼발 윙어',
        f: [81, 88, 86, 91, 60, 72, 63, 74],
      },
      {
        slug: 'jesus', name: '가브리엘 제주스', pos: 'FW', main: ['ST'], sec: ['RW', 'LW'], ovr: 84,
        nat: '브라질', code: 'BR', sta: 90, styles: ['line_breaker', 'complete_forward'],
        note: '최종전 94분, 승점 100점을 채운 칩슛',
        f: [86, 81, 76, 88, 78, 56, 74, 84],
      },
    ]),
  },

  // =========================================================================
  // 10. 11-12 레알 마드리드 (4-2-3-1 · 역습 · 조제 무리뉴)
  // Slots: [GK, LB, CB, CB, RB, CDM, CDM, LW, CAM, RW, ST]
  // =========================================================================
  'hist-1112-realmadrid': {
    starters: buildSquad('hist-1112-realmadrid', '11-12 레알 마드리드', 'laliga', [
      {
        slug: 'casillas', name: '이케르 카시야스', pos: 'GK', main: ['GK'], ovr: 91,
        nat: '스페인', code: 'ES', sta: 85, styles: ['shot_stopper'],
        note: '‘성 이케르’로 불린, 1대1에서 버티는 골키퍼',
        f: [42, 78, 64, 62, 72, 82, 74, 66], gk: [93, 90, 96, 82, 93],
      },
      {
        slug: 'marcelo', name: '마르셀루', pos: 'DF', main: ['LB', 'LWB'], ovr: 88,
        nat: '브라질', code: 'BR', sta: 91, styles: ['attacking_wingback'],
        note: '호날두 뒤에서 윙어처럼 공을 다루며 올라간 풀백',
        f: [78, 88, 90, 94, 68, 83, 77, 84],
      },
      {
        slug: 'ramos', name: '세르히오 라모스', pos: 'DF', main: ['CB', 'RB'], ovr: 90,
        nat: '스페인', code: 'ES', sta: 91, styles: ['stopper_cb', 'ball_playing_cb'],
        note: '라이트백에서 옮겨 온 첫 시즌에 자리를 굳힌 센터백',
        f: [72, 84, 78, 80, 95, 93, 87, 81],
      },
      {
        slug: 'pepe', name: '페페', pos: 'DF', main: ['CB'], ovr: 87,
        nat: '포르투갈', code: 'PT', sta: 89, styles: ['stopper_cb'],
        note: '빠른 발로 따라붙어 거칠게 끊는 대인 수비',
        f: [56, 78, 66, 72, 91, 92, 88, 80],
      },
      {
        slug: 'arbeloa', name: '알바로 아르벨로아', pos: 'DF', main: ['RB', 'LB'], ovr: 82,
        nat: '스페인', code: 'ES', sta: 86, styles: ['stopper_cb'],
        note: '마르셀루가 올라가면 뒤에 남은 수비형 라이트백',
        f: [58, 80, 78, 76, 78, 87, 78, 70],
      },
      {
        slug: 'alonso', name: '사비 알론소', pos: 'MF', main: ['CDM'], sec: ['CM'], ovr: 89,
        nat: '스페인', code: 'ES', sta: 89, styles: ['deep_playmaker', 'ball_winner'],
        note: '역습의 출발점, 60m를 날아가는 롱패스',
        f: [82, 95, 92, 84, 78, 88, 78, 58],
      },
      {
        slug: 'khedira', name: '사미 케디라', pos: 'MF', main: ['CDM', 'CM'], ovr: 84,
        nat: '독일', code: 'DE', sta: 92, styles: ['box_to_box', 'ball_winner'],
        note: '캄프 누 선제골, 알론소 옆에서 대신 뛰어 준 미드필더',
        f: [76, 84, 74, 80, 86, 88, 84, 70],
      },
      {
        slug: 'ronaldo', name: '크리스티아누 호날두', pos: 'FW', main: ['LW', 'ST'], ovr: 95,
        nat: '포르투갈', code: 'PT', sta: 94, styles: ['line_breaker', 'inverted_winger'],
        note: '리그 46골, 시즌 60골, 캄프 누 ‘칼마’ 결승골',
        f: [98, 86, 88, 95, 95, 46, 86, 95],
      },
      {
        slug: 'ozil', name: '메수트 외질', pos: 'MF', main: ['CAM'], sec: ['RW'], ovr: 89,
        nat: '독일', code: 'DE', sta: 83, styles: ['playmaker_10'],
        note: '라리가 도움왕(17개), 호날두에게 찔러 준 원터치 패스',
        f: [81, 96, 91, 94, 60, 48, 57, 74],
      },
      {
        slug: 'dimaria', name: '앙헬 디 마리아', pos: 'FW', main: ['RW', 'LW'], sec: ['CAM', 'RM'], ovr: 87,
        nat: '아르헨티나', code: 'AR', sta: 90, styles: ['classic_winger', 'inverted_winger'],
        note: '리그 15도움, 왼발 아웃프런트로 올리는 크로스',
        f: [84, 89, 92, 93, 64, 62, 67, 88],
      },
      {
        slug: 'benzema', name: '카림 벤제마', pos: 'FW', main: ['ST'], ovr: 88,
        nat: '프랑스', code: 'FR', sta: 87, styles: ['complete_forward'],
        note: '시즌 32골 19도움, 내려와서 호날두에게 길을 낸 9번',
        f: [91, 88, 81, 91, 85, 48, 80, 80],
      },
    ]),
    bench: buildSquad('hist-1112-realmadrid', '11-12 레알 마드리드', 'laliga', [
      {
        slug: 'adan', name: '안토니오 아단', pos: 'GK', main: ['GK'], ovr: 77,
        nat: '스페인', code: 'ES', sta: 75, styles: ['shot_stopper'],
        note: '레알 유스 출신 백업 골키퍼',
        f: [36, 66, 52, 50, 66, 70, 74, 56], gk: [78, 76, 79, 74, 77],
      },
      {
        slug: 'coentrao', name: '파비우 코엔트랑', pos: 'DF', main: ['LB', 'LWB'], sec: ['CDM'], ovr: 84,
        nat: '포르투갈', code: 'PT', sta: 89, styles: ['attacking_wingback', 'ball_winner'],
        note: '큰 경기에서 수비를 맡기던 레프트백',
        f: [70, 81, 82, 82, 74, 85, 74, 86],
      },
      {
        slug: 'varane', name: '라파엘 바란', pos: 'DF', main: ['CB'], ovr: 82,
        nat: '프랑스', code: 'FR', sta: 86, styles: ['stopper_cb', 'ball_playing_cb'],
        note: '지단의 추천으로 온 발 빠른 십 대 센터백',
        f: [52, 79, 64, 72, 86, 84, 81, 84],
      },
      {
        slug: 'kaka', name: '카카', pos: 'MF', main: ['CAM'], sec: ['CM', 'LW'], ovr: 84,
        nat: '브라질', code: 'BR', sta: 81, styles: ['playmaker_10'],
        note: '교체로 들어와 치고 달리던 2선 공격수',
        f: [85, 88, 84, 90, 74, 52, 76, 87],
      },
      {
        slug: 'callejon', name: '호세 카예혼', pos: 'FW', main: ['RW', 'LW'], sec: ['ST'], ovr: 82,
        nat: '스페인', code: 'ES', sta: 89, styles: ['line_breaker'],
        note: '시즌 13골, 무리뉴가 뒷공간에 넣은 조커',
        f: [84, 77, 79, 82, 70, 56, 70, 84],
      },
      {
        slug: 'higuain', name: '곤살로 이과인', pos: 'FW', main: ['ST'], ovr: 86,
        nat: '아르헨티나', code: 'AR', sta: 85, styles: ['poacher', 'line_breaker'],
        note: '리그 22골, 벤제마와 한 자리를 다툰 스트라이커',
        f: [91, 78, 72, 85, 83, 44, 80, 80],
      },
    ]),
  },

  // =========================================================================
  // 11. 13-14 유벤투스 (3-5-2 · 점유율 · 안토니오 콘테)
  // Slots: [GK, CB, CB, CB, LWB, CDM, CM, CAM, RWB, ST, ST]
  // =========================================================================
  'hist-1314-juventus': {
    starters: buildSquad('hist-1314-juventus', '13-14 유벤투스', 'seriea', [
      {
        slug: 'buffon', name: '잔루이지 부폰', pos: 'GK', main: ['GK'], ovr: 90,
        nat: '이탈리아', code: 'IT', sta: 84, styles: ['shot_stopper'],
        note: '세리에 A 23실점, BBC 뒤를 지킨 주장',
        f: [42, 78, 64, 60, 76, 84, 86, 62], gk: [92, 91, 93, 82, 95],
      },
      {
        slug: 'chiellini', name: '조르조 키엘리니', pos: 'DF', main: ['CB'], ovr: 89,
        nat: '이탈리아', code: 'IT', sta: 89, styles: ['stopper_cb'],
        note: 'BBC 스리백의 왼쪽, 몸으로 부딪쳐 막는 수비',
        f: [54, 76, 66, 68, 92, 93, 91, 70],
      },
      {
        slug: 'bonucci', name: '레오나르도 보누치', pos: 'DF', main: ['CB'], ovr: 86,
        nat: '이탈리아', code: 'IT', sta: 87, styles: ['ball_playing_cb'],
        note: '스리백에서 공격수 발밑까지 한 번에 보낸 롱패스',
        f: [62, 88, 76, 75, 88, 88, 80, 64],
      },
      {
        slug: 'barzagli', name: '안드레아 바르찰리', pos: 'DF', main: ['CB'], ovr: 87,
        nat: '이탈리아', code: 'IT', sta: 86, styles: ['stopper_cb'],
        note: '태클보다 위치로 먼저 막던 센터백',
        f: [50, 80, 68, 72, 88, 94, 84, 64],
      },
      {
        slug: 'asamoah', name: '콰드워 아사모아', pos: 'DF', main: ['LWB', 'LM'], sec: ['CM', 'LB'], ovr: 82,
        nat: '가나', code: 'GH', sta: 92, styles: ['attacking_wingback', 'box_to_box'],
        note: '왼쪽을 혼자 오르내린 미드필더 출신 윙백',
        f: [72, 80, 81, 84, 74, 82, 80, 84],
      },
      {
        slug: 'pirlo', name: '안드레아 피를로', pos: 'MF', main: ['CDM', 'CM'], ovr: 90,
        nat: '이탈리아', code: 'IT', sta: 83, styles: ['deep_playmaker'],
        note: '세리에 A 올해의 선수, 수비 앞에서 띄우는 롱패스와 프리킥',
        f: [84, 97, 96, 90, 62, 74, 63, 58],
      },
      {
        slug: 'vidal', name: '아르투로 비달', pos: 'MF', main: ['CM', 'CDM'], sec: ['CAM'], ovr: 88,
        nat: '칠레', code: 'CL', sta: 95, styles: ['box_to_box', 'ball_winner'],
        note: '리그 11골, 태클하고 곧장 박스로 뛰어든 미드필더',
        f: [86, 87, 79, 86, 84, 91, 86, 76],
      },
      {
        slug: 'pogba', name: '폴 포그바', pos: 'MF', main: ['CAM', 'CM'], ovr: 86,
        nat: '프랑스', code: 'FR', sta: 90, styles: ['box_to_box', 'playmaker_10'],
        note: '긴 다리로 공을 지키고 박스 밖에서 때리던 신예',
        f: [85, 87, 81, 90, 86, 80, 88, 78],
      },
      {
        slug: 'lichtsteiner', name: '슈테판 리히트슈타이너', pos: 'DF', main: ['RWB', 'RB'], ovr: 83,
        nat: '스위스', code: 'CH', sta: 95, styles: ['attacking_wingback'],
        note: '‘스위스 특급’, 90분 내내 오른쪽을 왕복한 윙백',
        f: [70, 80, 84, 80, 76, 87, 80, 82],
      },
      {
        slug: 'tevez', name: '카를로스 테베스', pos: 'FW', main: ['ST', 'CAM'], ovr: 88,
        nat: '아르헨티나', code: 'AR', sta: 93, styles: ['complete_forward', 'line_breaker'],
        note: '리그 19골, 승점 102점 팀에서 몸으로 밀고 간 공격수',
        f: [93, 87, 82, 92, 79, 60, 85, 80],
      },
      {
        slug: 'llorente', name: '페르난도 요렌테', pos: 'FW', main: ['ST'], ovr: 82,
        nat: '스페인', code: 'ES', sta: 84, styles: ['poacher'],
        note: '리그 16골, 테베스 옆에서 떨궈 준 공중볼',
        f: [91, 78, 68, 79, 97, 46, 88, 56],
      },
    ]),
    bench: buildSquad('hist-1314-juventus', '13-14 유벤투스', 'seriea', [
      {
        slug: 'storari', name: '마르코 스토라리', pos: 'GK', main: ['GK'], ovr: 79,
        nat: '이탈리아', code: 'IT', sta: 75, styles: ['shot_stopper'],
        note: '부폰이 빠진 날 골문을 지킨 베테랑',
        f: [36, 66, 52, 48, 68, 72, 76, 56], gk: [80, 78, 81, 72, 80],
      },
      {
        slug: 'caceres', name: '마르틴 카세레스', pos: 'DF', main: ['CB', 'RB'], sec: ['RWB'], ovr: 82,
        nat: '우루과이', code: 'UY', sta: 86, styles: ['stopper_cb'],
        note: 'BBC가 빠지면 들어간 네 번째 센터백',
        f: [62, 76, 74, 75, 83, 84, 80, 76],
      },
      {
        slug: 'ogbonna', name: '안젤로 오그본나', pos: 'DF', main: ['CB'], ovr: 80,
        nat: '이탈리아', code: 'IT', sta: 82, styles: ['stopper_cb'],
        note: '왼발 빌드업과 탄탄한 체격의 백업 수비수',
        f: [50, 74, 62, 68, 84, 82, 82, 72],
      },
      {
        slug: 'marchisio', name: '클라우디오 마르키시오', pos: 'MF', main: ['CM', 'CDM'], sec: ['CAM'], ovr: 85,
        nat: '이탈리아', code: 'IT', sta: 91, styles: ['box_to_box', 'deep_playmaker'],
        note: '유벤투스 유스 출신, 중원 어느 자리든 메운 미드필더',
        f: [82, 88, 81, 86, 76, 84, 76, 74],
      },
      {
        slug: 'giovinco', name: '세바스티안 조빈코', pos: 'FW', main: ['ST', 'CAM'], sec: ['LW'], ovr: 82,
        nat: '이탈리아', code: 'IT', sta: 82, styles: ['playmaker_10', 'line_breaker'],
        note: '별명 ‘원자 개미’, 프리킥도 차던 단신 조커',
        f: [82, 83, 83, 89, 52, 42, 58, 84],
      },
      {
        slug: 'vucinic', name: '미르코 부치니치', pos: 'FW', main: ['ST', 'LW'], ovr: 82,
        nat: '몬테네그로', code: 'ME', sta: 80, styles: ['complete_forward'],
        note: '넣기보다 이어 주기를 즐긴 공격수',
        f: [83, 81, 76, 85, 78, 46, 76, 78],
      },
    ]),
  },

  // =========================================================================
  // 12. 03-04 아스널 (4-4-2 · 역습 · 아르센 벵거)
  // Slots: [GK, LB, CB, CB, RB, LM, CM, CM, RM, ST, ST]
  // =========================================================================
  'hist-0304-arsenal': {
    starters: buildSquad('hist-0304-arsenal', '03-04 아스널', 'epl', [
      {
        slug: 'lehmann', name: '옌스 레만', pos: 'GK', main: ['GK'], ovr: 85,
        nat: '독일', code: 'DE', sta: 84, styles: ['sweeper_keeper', 'shot_stopper'],
        note: '무패 우승 38경기에 모두 나온, 앞으로 뛰쳐나오는 골키퍼',
        f: [42, 79, 64, 62, 76, 82, 82, 60], gk: [87, 85, 89, 83, 88],
      },
      {
        slug: 'acole', name: '애슐리 콜', pos: 'DF', main: ['LB', 'LWB'], ovr: 90,
        nat: '잉글랜드', code: 'GB-ENG', sta: 94, styles: ['attacking_wingback'],
        note: '피레스, 앙리와 왼쪽에서 삼각형을 만든 풀백',
        f: [70, 84, 86, 86, 74, 91, 79, 90],
      },
      {
        slug: 'campbell', name: '솔 캠벨', pos: 'DF', main: ['CB'], ovr: 89,
        nat: '잉글랜드', code: 'GB-ENG', sta: 88, styles: ['stopper_cb'],
        note: '공중볼과 몸싸움을 도맡은 무패 팀 센터백',
        f: [55, 76, 62, 70, 94, 93, 92, 80],
      },
      {
        slug: 'toure', name: '콜로 투레', pos: 'DF', main: ['CB', 'RB'], ovr: 85,
        nat: '코트디부아르', code: 'CI', sta: 90, styles: ['stopper_cb'],
        note: '캠벨이 부딪치면 빠른 발로 뒤를 덮은 짝',
        f: [58, 78, 68, 74, 87, 88, 84, 82],
      },
      {
        slug: 'lauren', name: '로랑', pos: 'DF', main: ['RB'], ovr: 82,
        nat: '카메룬', code: 'CM', sta: 89, styles: ['stopper_cb', 'attacking_wingback'],
        note: '거칠게 붙고 PK도 침착하게 넣던 라이트백',
        f: [66, 81, 81, 79, 78, 88, 80, 78],
      },
      {
        slug: 'pires', name: '로베르 피레스', pos: 'MF', main: ['LM', 'LW'], sec: ['CAM'], ovr: 89,
        nat: '프랑스', code: 'FR', sta: 88, styles: ['inverted_winger', 'playmaker_10'],
        note: '리그 14골 10도움, 왼쪽에서 접고 들어가는 원투',
        f: [87, 90, 88, 92, 72, 60, 68, 78],
      },
      {
        slug: 'vieira', name: '파트리크 비에이라', pos: 'MF', main: ['CM', 'CDM'], ovr: 92,
        nat: '프랑스', code: 'FR', sta: 95, styles: ['box_to_box', 'ball_winner'],
        note: '무패 팀의 주장, 공을 빼앗아 그대로 몰고 가는 미드필더',
        f: [82, 90, 78, 90, 91, 94, 92, 81],
      },
      {
        slug: 'gilberto', name: '질베르투 실바', pos: 'MF', main: ['CM', 'CDM'], ovr: 86,
        nat: '브라질', code: 'BR', sta: 91, styles: ['ball_winner', 'deep_playmaker'],
        note: '‘보이지 않는 벽’, 비에이라가 나가면 뒤에 남은 짝',
        f: [71, 87, 75, 81, 84, 91, 84, 66],
      },
      {
        slug: 'ljungberg', name: '프레드리크 융베리', pos: 'MF', main: ['RM', 'RW'], sec: ['CAM'], ovr: 85,
        nat: '스웨덴', code: 'SE', sta: 91, styles: ['line_breaker', 'classic_winger'],
        note: '베르캄프의 스루패스에 맞춰 뛰는 대각선 침투',
        f: [84, 83, 83, 87, 72, 64, 72, 84],
      },
      {
        slug: 'bergkamp', name: '데니스 베르캄프', pos: 'FW', main: ['ST', 'CAM'], ovr: 90,
        nat: '네덜란드', code: 'NL', sta: 82, styles: ['playmaker_10', 'complete_forward'],
        note: '첫 터치로 수비를 떼어 놓고 넣어 주는 스루패스',
        f: [90, 95, 89, 95, 76, 48, 73, 73],
      },
      {
        slug: 'henry', name: '티에리 앙리', pos: 'FW', main: ['ST', 'LW'], ovr: 94,
        nat: '프랑스', code: 'FR', sta: 91, styles: ['line_breaker', 'complete_forward'],
        note: 'EPL 득점왕(30골)과 MVP, 왼쪽에서 들어와 감는 오른발',
        f: [96, 89, 86, 96, 80, 48, 81, 96],
      },
    ]),
    bench: buildSquad('hist-0304-arsenal', '03-04 아스널', 'epl', [
      {
        slug: 'taylor', name: '스튜어트 테일러', pos: 'GK', main: ['GK'], ovr: 76,
        nat: '잉글랜드', code: 'GB-ENG', sta: 74, styles: ['shot_stopper'],
        note: '아스널 유스 출신 백업 골키퍼',
        f: [35, 64, 52, 48, 66, 68, 74, 54], gk: [77, 75, 78, 71, 76],
      },
      {
        slug: 'keown', name: '마틴 키언', pos: 'DF', main: ['CB'], ovr: 82,
        nat: '잉글랜드', code: 'GB-ENG', sta: 80, styles: ['stopper_cb'],
        note: '끈질긴 베테랑 스토퍼',
        f: [48, 70, 60, 62, 86, 85, 86, 66],
      },
      {
        slug: 'clichy', name: '가엘 클리시', pos: 'DF', main: ['LB', 'LWB'], ovr: 80,
        nat: '프랑스', code: 'FR', sta: 88, styles: ['attacking_wingback'],
        note: '최연소 EPL 우승 메달을 받은 발 빠른 풀백',
        f: [58, 76, 78, 79, 68, 80, 70, 88],
      },
      {
        slug: 'edu', name: '에두 가스파르', pos: 'MF', main: ['CM', 'CDM'], ovr: 83,
        nat: '브라질', code: 'BR', sta: 87, styles: ['box_to_box', 'deep_playmaker'],
        note: '30경기 출전, 왼발 패스와 중거리를 맡은 교대 미드필더',
        f: [80, 86, 80, 84, 80, 83, 76, 70],
      },
      {
        slug: 'parlour', name: '레이 팔러', pos: 'MF', main: ['CM', 'RM'], ovr: 82,
        nat: '잉글랜드', code: 'GB-ENG', sta: 90, styles: ['box_to_box'],
        note: '많이 뛰고 중거리를 때린 베테랑',
        f: [79, 82, 81, 81, 74, 81, 80, 72],
      },
      {
        slug: 'reyes', name: '호세 안토니오 레예스', pos: 'FW', main: ['LW', 'ST'], sec: ['LM'], ovr: 84,
        nat: '스페인', code: 'ES', sta: 86, styles: ['line_breaker', 'inverted_winger'],
        note: '겨울에 합류해 첼시전 멀티골을 넣은 발 빠른 공격수',
        f: [84, 82, 82, 88, 68, 48, 70, 86],
      },
    ]),
  },

  // =========================================================================
  // 13. 04-05 첼시 (4-3-3 · 역습 · 조제 무리뉴)
  // Slots: [GK, LB, CB, CB, RB, CDM, CM, CM, LW, ST, RW]
  // =========================================================================
  'hist-0405-chelsea': {
    starters: buildSquad('hist-0405-chelsea', '04-05 첼시', 'epl', [
      {
        slug: 'cech', name: '페트르 체흐', pos: 'GK', main: ['GK'], ovr: 91,
        nat: '체코', code: 'CZ', sta: 85, styles: ['shot_stopper'],
        note: 'EPL 최다 24클린시트, 15실점 시즌의 골키퍼',
        f: [42, 76, 64, 60, 80, 84, 86, 58], gk: [93, 92, 93, 84, 94],
      },
      {
        slug: 'gallas', name: '윌리암 갈라스', pos: 'DF', main: ['LB', 'CB'], sec: ['RB'], ovr: 85,
        nat: '프랑스', code: 'FR', sta: 89, styles: ['stopper_cb'],
        note: '센터백인데 왼쪽 풀백까지 맡아 1대1을 막은 수비수',
        f: [64, 79, 77, 78, 84, 91, 82, 82],
      },
      {
        slug: 'terry', name: '존 테리', pos: 'DF', main: ['CB'], ovr: 91,
        nat: '잉글랜드', code: 'GB-ENG', sta: 90, styles: ['stopper_cb'],
        note: 'PFA 올해의 선수, 15실점 수비를 이끈 주장',
        f: [62, 82, 68, 72, 96, 97, 90, 66],
      },
      {
        slug: 'carvalho', name: '히카르두 카르발류', pos: 'DF', main: ['CB'], ovr: 88,
        nat: '포르투갈', code: 'PT', sta: 87, styles: ['ball_playing_cb', 'stopper_cb'],
        note: '테리가 부딪칠 때 한발 먼저 읽고 끊은 인터셉트',
        f: [58, 85, 70, 78, 89, 95, 80, 76],
      },
      {
        slug: 'ferreira', name: '파울루 페헤이라', pos: 'DF', main: ['RB'], ovr: 82,
        nat: '포르투갈', code: 'PT', sta: 88, styles: ['stopper_cb', 'attacking_wingback'],
        note: '무리뉴가 포르투에서 데려온 수비형 라이트백',
        f: [60, 81, 84, 78, 76, 88, 78, 76],
      },
      {
        slug: 'makelele', name: '클로드 마켈렐레', pos: 'MF', main: ['CDM'], ovr: 90,
        nat: '프랑스', code: 'FR', sta: 95, styles: ['ball_winner', 'deep_playmaker'],
        note: '포백 앞을 혼자 맡아 ‘마켈렐레 롤’을 남긴 앵커',
        f: [62, 87, 74, 84, 74, 95, 80, 70],
      },
      {
        slug: 'lampard', name: '프랭크 램파드', pos: 'MF', main: ['CM', 'CAM'], ovr: 91,
        nat: '잉글랜드', code: 'GB-ENG', sta: 96, styles: ['box_to_box', 'playmaker_10'],
        note: '발롱도르 2위, 리그 13골 18도움의 미들라이커',
        f: [92, 94, 88, 87, 80, 81, 84, 77],
      },
      {
        slug: 'tiago', name: '티아구 멘데스', pos: 'MF', main: ['CM', 'CDM'], ovr: 82,
        nat: '포르투갈', code: 'PT', sta: 89, styles: ['box_to_box', 'ball_winner'],
        note: '마켈렐레와 램파드 사이를 이어 준 미드필더',
        f: [77, 85, 78, 82, 78, 85, 80, 70],
      },
      {
        slug: 'duff', name: '데미안 더프', pos: 'FW', main: ['LW', 'LM'], sec: ['RW'], ovr: 84,
        nat: '아일랜드', code: 'IE', sta: 89, styles: ['classic_winger', 'line_breaker'],
        note: '바르사전 결승골을 도운, 로번 반대편의 왼발 윙어',
        f: [82, 84, 87, 89, 68, 58, 68, 86],
      },
      {
        slug: 'drogba', name: '디디에 드로그바', pos: 'FW', main: ['ST'], ovr: 88,
        nat: '코트디부아르', code: 'CI', sta: 90, styles: ['complete_forward', 'poacher'],
        note: '긴 공을 등지고 받아 역습을 시작시킨 스트라이커',
        f: [92, 80, 76, 85, 95, 54, 93, 84],
      },
      {
        slug: 'robben', name: '아르연 로번', pos: 'FW', main: ['RW', 'LW'], ovr: 88,
        nat: '네덜란드', code: 'NL', sta: 86, styles: ['inverted_winger', 'line_breaker'],
        note: '부상에서 돌아오자마자 측면을 뚫은 드리블',
        f: [87, 84, 88, 94, 64, 48, 66, 93],
      },
    ]),
    bench: buildSquad('hist-0405-chelsea', '04-05 첼시', 'epl', [
      {
        slug: 'cudicini', name: '카를로 쿠디치니', pos: 'GK', main: ['GK'], ovr: 82,
        nat: '이탈리아', code: 'IT', sta: 78, styles: ['shot_stopper'],
        note: '체흐 뒤의 백업 골키퍼',
        f: [38, 70, 56, 54, 70, 74, 78, 58], gk: [83, 81, 84, 75, 82],
      },
      {
        slug: 'bridge', name: '웨인 브리지', pos: 'DF', main: ['LB'], ovr: 81,
        nat: '잉글랜드', code: 'GB-ENG', sta: 85, styles: ['attacking_wingback'],
        note: '왼발 크로스가 좋은 잉글랜드 레프트백',
        f: [62, 78, 83, 77, 72, 82, 74, 80],
      },
      {
        slug: 'huth', name: '로베르트 후트', pos: 'DF', main: ['CB'], ovr: 79,
        nat: '독일', code: 'DE', sta: 82, styles: ['stopper_cb'],
        note: '몸싸움과 공중볼로 버틴 젊은 센터백',
        f: [52, 67, 56, 58, 87, 83, 88, 54],
      },
      {
        slug: 'smertin', name: '알렉세이 스메르틴', pos: 'MF', main: ['CDM', 'CM'], ovr: 80,
        nat: '러시아', code: 'RU', sta: 87, styles: ['ball_winner'],
        note: '마켈렐레가 쉬는 날 포백 앞을 맡은 볼란치',
        f: [66, 79, 72, 74, 75, 84, 78, 70],
      },
      {
        slug: 'jcole', name: '조 콜', pos: 'FW', main: ['RW', 'CAM'], sec: ['LW'], ovr: 85,
        nat: '잉글랜드', code: 'GB-ENG', sta: 86, styles: ['inverted_winger', 'playmaker_10'],
        note: '로번이 다친 동안 드리블과 골로 채운 측면',
        f: [82, 85, 84, 91, 62, 54, 66, 82],
      },
      {
        slug: 'gudjohnsen', name: '아이두르 구드욘센', pos: 'FW', main: ['ST', 'CAM'], sec: ['CM'], ovr: 84,
        nat: '아이슬란드', code: 'IS', sta: 86, styles: ['complete_forward', 'playmaker_10'],
        note: '리그 12골, 최전방과 중원을 오가던 공격수',
        f: [85, 86, 80, 85, 81, 62, 78, 72],
      },
    ]),
  },

  // =========================================================================
  // 14. 15-16 레스터 시티 (4-4-2 · 역습 · 클라우디오 라니에리)
  // Slots: [GK, LB, CB, CB, RB, LM, CM, CM, RM, ST, ST]
  // =========================================================================
  'hist-1516-leicester': {
    starters: buildSquad('hist-1516-leicester', '15-16 레스터 시티', 'epl', [
      {
        slug: 'schmeichel', name: '카스페르 슈마이켈', pos: 'GK', main: ['GK'], ovr: 82,
        nat: '덴마크', code: 'DK', sta: 84, styles: ['shot_stopper', 'sweeper_keeper'],
        note: '15클린시트, 긴 킥으로 역습을 띄운 골키퍼',
        f: [40, 76, 68, 58, 70, 76, 80, 58], gk: [83, 80, 85, 84, 82],
      },
      {
        slug: 'fuchs', name: '크리스티안 푸흐스', pos: 'DF', main: ['LB'], ovr: 78,
        nat: '오스트리아', code: 'AT', sta: 86, styles: ['attacking_wingback'],
        note: '왼발로 일찍 올리는 크로스, 멀리 던지는 스로인',
        f: [64, 77, 84, 72, 74, 79, 76, 74],
      },
      {
        slug: 'morgan', name: '웨스 모건', pos: 'DF', main: ['CB'], ovr: 78,
        nat: '자메이카', code: 'JM', sta: 85, styles: ['stopper_cb'],
        note: '전 경기 풀타임, 몸과 머리로 막아 낸 주장',
        f: [46, 67, 54, 58, 86, 83, 88, 52],
      },
      {
        slug: 'huth', name: '로베르트 후트', pos: 'DF', main: ['CB'], ovr: 79,
        nat: '독일', code: 'DE', sta: 84, styles: ['stopper_cb'],
        note: '맨시티전 멀티골, 박스 안에서 거칠게 버틴 센터백',
        f: [52, 67, 56, 58, 89, 84, 88, 54],
      },
      {
        slug: 'simpson', name: '대니 심슨', pos: 'DF', main: ['RB'], ovr: 75,
        nat: '잉글랜드', code: 'GB-ENG', sta: 85, styles: ['stopper_cb'],
        note: '마레즈가 올라간 뒤를 지킨 수비형 풀백',
        f: [50, 70, 72, 70, 70, 78, 74, 76],
      },
      {
        slug: 'albrighton', name: '마크 올브라이턴', pos: 'MF', main: ['LM', 'RM'], sec: ['LW'], ovr: 77,
        nat: '잉글랜드', code: 'GB-ENG', sta: 91, styles: ['classic_winger'],
        note: '왼쪽을 오르내리며 수비와 크로스를 맡은 윙어',
        f: [72, 78, 84, 77, 62, 68, 70, 74],
      },
      {
        slug: 'kante', name: '은골로 캉테', pos: 'MF', main: ['CM', 'CDM'], ovr: 86,
        nat: '프랑스', code: 'FR', sta: 99, styles: ['ball_winner', 'box_to_box'],
        note: '태클·인터셉트 1위, 지구의 30%를 덮는다던 활동량',
        f: [69, 84, 73, 85, 68, 93, 84, 82],
      },
      {
        slug: 'drinkwater', name: '대니 드링크워터', pos: 'MF', main: ['CM', 'CDM'], ovr: 79,
        nat: '잉글랜드', code: 'GB-ENG', sta: 90, styles: ['deep_playmaker', 'box_to_box'],
        note: '바디가 뛰면 한 번에 넘겨 주는 롱패스',
        f: [73, 85, 81, 77, 72, 80, 76, 66],
      },
      {
        slug: 'mahrez', name: '리야드 마레즈', pos: 'MF', main: ['RM', 'RW'], ovr: 86,
        nat: '알제리', code: 'DZ', sta: 86, styles: ['inverted_winger', 'playmaker_10'],
        note: 'PFA 올해의 선수, 17골 11도움, 오른쪽에서 접는 왼발',
        f: [86, 86, 87, 93, 60, 48, 62, 82],
      },
      {
        slug: 'okazaki', name: '오카자키 신지', pos: 'FW', main: ['ST', 'CAM'], ovr: 76,
        nat: '일본', code: 'JP', sta: 94, styles: ['box_to_box', 'line_breaker'],
        note: '바디 뒤에서 쉬지 않고 압박해 공간을 만든 투톱 짝',
        f: [79, 75, 68, 80, 76, 64, 76, 72],
      },
      {
        slug: 'vardy', name: '제이미 바디', pos: 'FW', main: ['ST'], ovr: 85,
        nat: '잉글랜드', code: 'GB-ENG', sta: 92, styles: ['line_breaker', 'poacher'],
        note: 'EPL 신기록 11경기 연속골, 24골, 뒷공간만 보고 뛰던 9번',
        f: [90, 76, 72, 83, 79, 52, 78, 92],
      },
    ]),
    bench: buildSquad('hist-1516-leicester', '15-16 레스터 시티', 'epl', [
      {
        slug: 'schwarzer', name: '마크 슈워처', pos: 'GK', main: ['GK'], ovr: 73,
        nat: '호주', code: 'AU', sta: 70, styles: ['shot_stopper'],
        note: '마흔을 넘긴 백업 골키퍼',
        f: [32, 60, 48, 46, 66, 66, 72, 54], gk: [74, 73, 74, 68, 76],
      },
      {
        slug: 'wasilewski', name: '마르친 바실레프스키', pos: 'DF', main: ['CB', 'RB'], ovr: 73,
        nat: '폴란드', code: 'PL', sta: 78, styles: ['stopper_cb'],
        note: '몸싸움으로 버틴 베테랑 수비수',
        f: [44, 63, 54, 54, 82, 78, 82, 58],
      },
      {
        slug: 'schlupp', name: '제프리 슐룹', pos: 'DF', main: ['LB', 'LM'], sec: ['LWB'], ovr: 75,
        nat: '가나', code: 'GH', sta: 87, styles: ['attacking_wingback'],
        note: '왼쪽 풀백과 윙을 오간 발 빠른 교체 자원',
        f: [66, 71, 74, 78, 72, 74, 74, 86],
      },
      {
        slug: 'king', name: '앤디 킹', pos: 'MF', main: ['CM'], sec: ['CAM'], ovr: 74,
        nat: '웨일스', code: 'GB-WLS', sta: 85, styles: ['box_to_box'],
        note: '3부→2부→1부 우승을 모두 함께한 레스터 원클럽맨',
        f: [72, 76, 70, 74, 72, 75, 72, 66],
      },
      {
        slug: 'gray', name: '데마라이 그레이', pos: 'FW', main: ['LW', 'RW'], ovr: 74,
        nat: '잉글랜드', code: 'GB-ENG', sta: 84, styles: ['classic_winger', 'line_breaker'],
        note: '겨울에 합류해 후반 측면에 들어가던 유망주',
        f: [73, 71, 74, 81, 60, 44, 66, 88],
      },
      {
        slug: 'ulloa', name: '레오나르도 우요아', pos: 'FW', main: ['ST'], ovr: 76,
        nat: '아르헨티나', code: 'AR', sta: 82, styles: ['poacher'],
        note: '노리치·웨스트햄전 극장골로 승점을 건진 교체 타겟맨',
        f: [82, 69, 62, 73, 86, 48, 80, 72],
      },
    ]),
  },

  // =========================================================================
  // 15. 71-72 AFC 아약스 (4-3-3 · 점유율 · 슈테판 코바치 · 토탈 풋볼 트레블)
  // Slots: [GK, LB, CB, CB, RB, CDM, CM, CM, LW, ST, RW]
  // =========================================================================
  'hist-7172-ajax': {
    starters: buildSquad('hist-7172-ajax', '71-72 AFC 아약스', 'bundesliga', [
      {
        slug: 'stuy', name: '하인츠 스투이', pos: 'GK', main: ['GK'], ovr: 82,
        nat: '네덜란드', code: 'NL', sta: 80, styles: ['sweeper_keeper', 'shot_stopper'],
        note: '유러피언컵 3년 연속 우승 내내 골문을 지킨 골키퍼',
        f: [36, 76, 60, 58, 72, 74, 76, 58], gk: [84, 83, 85, 84, 85],
      },
      {
        slug: 'krol', name: '루드 크롤', pos: 'DF', main: ['LB', 'CB'], sec: ['LWB'], ovr: 90,
        nat: '네덜란드', code: 'NL', sta: 93, styles: ['ball_playing_cb', 'attacking_wingback'],
        note: '왼쪽에서 수비하다 어느새 공격에 서 있던 풀백',
        f: [74, 90, 89, 87, 84, 94, 84, 82],
        former: ['AFC 아약스', 'SSC 나폴리'],
      },
      {
        slug: 'hulshoff', name: '바리 휠스호프', pos: 'DF', main: ['CB'], sec: ['CDM'], ovr: 86,
        nat: '네덜란드', code: 'NL', sta: 88, styles: ['ball_playing_cb', 'stopper_cb'],
        note: '공중볼을 따내고 공격에도 올라간 센터백',
        f: [72, 83, 72, 76, 91, 92, 86, 70],
      },
      {
        slug: 'blankenburg', name: '호르스트 블랑켄부르크', pos: 'DF', main: ['CB'], sec: ['CDM'], ovr: 85,
        nat: '독일', code: 'DE', sta: 87, styles: ['ball_playing_cb', 'stopper_cb'],
        note: '높은 라인 맨 뒤에서 빈 곳을 메운 리베로',
        f: [64, 86, 74, 80, 86, 90, 80, 74],
      },
      {
        slug: 'suurbier', name: '빔 쉬르비르', pos: 'DF', main: ['RB', 'RWB'], ovr: 85,
        nat: '네덜란드', code: 'NL', sta: 94, styles: ['attacking_wingback', 'box_to_box'],
        note: '스바르트와 자리를 바꿔 가며 올라간 오른쪽 오버래핑',
        f: [70, 84, 88, 85, 76, 88, 82, 84],
      },
      {
        slug: 'haan', name: '아리 한', pos: 'MF', main: ['CDM', 'CM'], sec: ['CB'], ovr: 86,
        nat: '네덜란드', code: 'NL', sta: 92, styles: ['deep_playmaker', 'box_to_box'],
        note: '수비와 중원을 오가며 때리는 중거리 슛',
        f: [85, 89, 82, 83, 83, 89, 82, 76],
      },
      {
        slug: 'neeskens', name: '요한 네스컨스', pos: 'MF', main: ['CM', 'CDM'], sec: ['RB'], ovr: 91,
        nat: '네덜란드', code: 'NL', sta: 96, styles: ['box_to_box', 'ball_winner'],
        note: '달려들어 빼앗고 박스까지 뛰어 골도 넣은 미드필더',
        f: [87, 90, 84, 89, 84, 91, 88, 84],
        former: ['AFC 아약스', 'FC 바르셀로나'],
      },
      {
        slug: 'g_muhren', name: '헤리 뮈런', pos: 'MF', main: ['CM', 'LM'], sec: ['CAM'], ovr: 86,
        nat: '네덜란드', code: 'NL', sta: 90, styles: ['deep_playmaker', 'box_to_box'],
        note: '서두르지 않는 볼 키핑과 패스로 고른 중원의 속도',
        f: [79, 89, 85, 87, 74, 78, 78, 74],
      },
      {
        slug: 'keizer', name: '피트 카이저', pos: 'FW', main: ['LW', 'LM'], sec: ['CAM'], ovr: 88,
        nat: '네덜란드', code: 'NL', sta: 87, styles: ['classic_winger', 'playmaker_10'],
        note: '왼쪽에서 크루이프와 주고받고 크로스를 올린 주장',
        f: [86, 90, 93, 93, 72, 54, 72, 84],
      },
      {
        slug: 'cruyff', name: '요한 크루이프', pos: 'FW', main: ['ST', 'CAM'], sec: ['LW', 'RW'], ovr: 95,
        nat: '네덜란드', code: 'NL', sta: 91, styles: ['complete_forward', 'playmaker_10'],
        note: '인테르 밀란과의 결승 멀티골, 리그 25골, 어디든 나타난 9번',
        f: [94, 96, 90, 98, 78, 58, 72, 92],
      },
      {
        slug: 'swart', name: '샤크 스바르트', pos: 'FW', main: ['RW', 'RM'], ovr: 85,
        nat: '네덜란드', code: 'NL', sta: 86, styles: ['classic_winger', 'line_breaker'],
        note: '‘미스터 아약스’, 오른쪽 끝에서 올리는 크로스',
        f: [83, 85, 88, 89, 72, 56, 74, 86],
      },
    ]),
    bench: buildSquad('hist-7172-ajax', '71-72 AFC 아약스', 'bundesliga', [
      {
        slug: 'wever', name: '시스 베버르', pos: 'GK', main: ['GK'], ovr: 76,
        nat: '네덜란드', code: 'NL', sta: 75, styles: ['shot_stopper'],
        note: '스투이 뒤에 앉은 백업 골키퍼',
        f: [32, 66, 52, 50, 68, 68, 70, 54], gk: [76, 76, 77, 72, 77],
      },
      {
        slug: 'schilcher', name: '하인츠 실허', pos: 'DF', main: ['CB', 'RB'], sec: ['CDM'], ovr: 78,
        nat: '오스트리아', code: 'AT', sta: 84, styles: ['stopper_cb'],
        note: '수비 어느 자리든 들어간 백업',
        f: [54, 74, 70, 70, 78, 81, 78, 70],
      },
      {
        slug: 'suurendonk', name: '뤼트 쉬렌동크', pos: 'MF', main: ['CM', 'CDM'], sec: ['CB'], ovr: 79,
        nat: '네덜란드', code: 'NL', sta: 86, styles: ['box_to_box'],
        note: '‘12번째 사도’로 불리며 빈자리를 채운 선수',
        f: [72, 80, 74, 78, 76, 80, 78, 74],
      },
      {
        slug: 'a_muhren', name: '아르놀트 뮈런', pos: 'MF', main: ['CM', 'LM'], ovr: 82,
        nat: '네덜란드', code: 'NL', sta: 85, styles: ['deep_playmaker', 'playmaker_10'],
        note: '후반에 들어와 왼발 패스를 뿌린 헤리 뮈런의 동생',
        f: [76, 86, 86, 84, 68, 72, 70, 70],
      },
      {
        slug: 'rep', name: '조니 레프', pos: 'FW', main: ['RW', 'ST'], ovr: 84,
        nat: '네덜란드', code: 'NL', sta: 88, styles: ['line_breaker', 'poacher'],
        note: '스바르트의 다음 차례를 기다린 발 빠른 공격수',
        f: [86, 79, 82, 85, 82, 52, 78, 88],
      },
      {
        slug: 'vandijk_d', name: '딕 판 데이크', pos: 'FW', main: ['ST'], ovr: 82,
        nat: '네덜란드', code: 'NL', sta: 83, styles: ['poacher'],
        note: '리그 16골, 공중볼과 문전 마무리의 스트라이커',
        f: [86, 74, 68, 79, 89, 48, 80, 74],
      },
    ]),
  },

  // =========================================================================
  // 16. 10-11 FC 바르셀로나 (4-3-3 · 점유율 · 펩 과르디올라 · 티키타카 완성체)
  // Slots: [GK, LB, CB, CB, RB, CDM, CM, CM, LW, ST, RW]
  // =========================================================================
  'hist-1011-barca': {
    starters: buildSquad('hist-1011-barca', '10-11 FC 바르셀로나', 'laliga', [
      {
        slug: 'valdes', name: '빅토르 발데스', pos: 'GK', main: ['GK'], ovr: 86,
        nat: '스페인', code: 'ES', sta: 82, styles: ['sweeper_keeper', 'shot_stopper'],
        note: '라리가 최소 실점(21실점) 사모라상, 빌드업의 첫 패스',
        f: [40, 85, 68, 66, 74, 80, 70, 64], gk: [88, 86, 90, 89, 88],
      },
      {
        slug: 'abidal', name: '에릭 아비달', pos: 'DF', main: ['LB', 'CB'], ovr: 85,
        nat: '프랑스', code: 'FR', sta: 88, styles: ['stopper_cb', 'ball_playing_cb'],
        note: '투병 뒤 돌아와 웸블리 결승 선발, 빅이어를 든 레프트백',
        f: [62, 83, 81, 82, 84, 92, 82, 82],
      },
      {
        slug: 'pique', name: '제라르 피케', pos: 'DF', main: ['CB'], ovr: 88,
        nat: '스페인', code: 'ES', sta: 86, styles: ['ball_playing_cb', 'stopper_cb'],
        note: '공중볼을 따내고 중원 너머로 찔러 주는 센터백',
        f: [66, 88, 72, 80, 93, 93, 83, 64],
      },
      {
        slug: 'puyol', name: '카를레스 푸욜', pos: 'DF', main: ['CB'], sec: ['RB', 'LB'], ovr: 91,
        nat: '스페인', code: 'ES', sta: 90, styles: ['stopper_cb', 'ball_playing_cb'],
        note: '높은 라인을 끌어올리고 1대1엔 몸을 던진 주장',
        f: [60, 80, 72, 76, 92, 95, 90, 78],
      },
      {
        slug: 'alves', name: '다니 알베스', pos: 'DF', main: ['RB', 'RWB'], ovr: 90,
        nat: '브라질', code: 'BR', sta: 95, styles: ['attacking_wingback', 'playmaker_10'],
        note: '리그 15도움, 메시의 바깥으로 돌아 나간 풀백',
        f: [80, 91, 95, 92, 72, 86, 76, 86],
      },
      {
        slug: 'busquets', name: '세르히오 부스케츠', pos: 'MF', main: ['CDM'], sec: ['CM'], ovr: 90,
        nat: '스페인', code: 'ES', sta: 88, styles: ['deep_playmaker', 'ball_winner'],
        note: '원터치로 압박을 흘리고 빈 곳을 미리 지킨 피보테',
        f: [68, 94, 78, 89, 84, 91, 75, 52],
      },
      {
        slug: 'xavi', name: '사비 에르난데스', pos: 'MF', main: ['CM'], sec: ['CDM', 'CAM'], ovr: 93,
        nat: '스페인', code: 'ES', sta: 91, styles: ['deep_playmaker', 'playmaker_10'],
        note: '발롱도르 3위, 웸블리 결승의 템포를 쥔 패스',
        f: [82, 99, 92, 95, 64, 78, 64, 72],
      },
      {
        slug: 'iniesta', name: '안드레스 이니에스타', pos: 'MF', main: ['CM', 'CAM'], sec: ['LW'], ovr: 93,
        nat: '스페인', code: 'ES', sta: 88, styles: ['playmaker_10', 'inverted_winger'],
        note: '발롱도르 2위, 두 명 사이로 빠져나가는 드리블',
        f: [84, 96, 88, 98, 60, 72, 62, 78],
      },
      {
        slug: 'villa', name: '다비드 비야', pos: 'FW', main: ['LW', 'ST'], ovr: 89,
        nat: '스페인', code: 'ES', sta: 88, styles: ['inverted_winger', 'poacher'],
        note: '웸블리 결승 감아차기 쐐기골, 왼쪽에서 들어온 공격수',
        f: [93, 85, 84, 90, 74, 52, 70, 86],
      },
      {
        slug: 'messi', name: '리오넬 메시', pos: 'FW', main: ['ST', 'RW'], sec: ['CAM'], ovr: 96,
        nat: '아르헨티나', code: 'AR', sta: 88, styles: ['complete_forward', 'playmaker_10'],
        note: '발롱도르, 공식전 53골, UCL 득점왕(12골), 가짜 9번',
        f: [97, 96, 90, 99, 70, 44, 64, 86],
      },
      {
        slug: 'pedro', name: '페드로 로드리게스', pos: 'FW', main: ['RW', 'LW'], ovr: 84,
        nat: '스페인', code: 'ES', sta: 92, styles: ['line_breaker', 'inverted_winger'],
        note: '웸블리 결승 선제골, 앞에서부터 압박한 양발 윙어',
        f: [86, 84, 84, 88, 66, 62, 65, 86],
      },
    ]),
    bench: buildSquad('hist-1011-barca', '10-11 FC 바르셀로나', 'laliga', [
      {
        slug: 'pinto', name: '호세 마누엘 핀토', pos: 'GK', main: ['GK'], ovr: 78,
        nat: '스페인', code: 'ES', sta: 75, styles: ['shot_stopper'],
        note: '코파 델 레이 주전으로 나선 베테랑 백업 골키퍼',
        f: [32, 68, 54, 54, 70, 70, 73, 53], gk: [78, 78, 80, 74, 78],
      },
      {
        slug: 'mascherano', name: '하비에르 마스체라노', pos: 'DF', main: ['CB', 'CDM'], ovr: 86,
        nat: '아르헨티나', code: 'AR', sta: 91, styles: ['ball_winner', 'stopper_cb'],
        note: '웸블리 결승에 센터백으로 선발 출전한 미드필더',
        f: [62, 84, 72, 78, 81, 93, 82, 72],
      },
      {
        slug: 'adriano', name: '아드리아누', pos: 'DF', main: ['LB', 'RB'], sec: ['LWB'], ovr: 82,
        nat: '브라질', code: 'BR', sta: 86, styles: ['attacking_wingback'],
        note: '좌우 풀백에 윙어까지 오간 양발잡이',
        f: [76, 80, 83, 83, 70, 80, 74, 82],
      },
      {
        slug: 'keita', name: '세이두 케이타', pos: 'MF', main: ['CM', 'CDM'], ovr: 83,
        nat: '말리', code: 'ML', sta: 90, styles: ['box_to_box', 'ball_winner'],
        note: '중원에 힘과 압박이 필요할 때 과르디올라가 부른 카드',
        f: [77, 84, 75, 81, 84, 85, 82, 74],
      },
      {
        slug: 'thiago', name: '티아고 알칸타라', pos: 'MF', main: ['CM', 'CAM'], ovr: 81,
        nat: '스페인', code: 'ES', sta: 82, styles: ['deep_playmaker', 'playmaker_10'],
        note: '라 마시아에서 막 올라온 어린 미드필더',
        f: [74, 86, 80, 88, 66, 72, 62, 64],
      },
      {
        slug: 'afellay', name: '이브라힘 아펠라이', pos: 'FW', main: ['LW', 'RW'], sec: ['CAM'], ovr: 81,
        nat: '네덜란드', code: 'NL', sta: 84, styles: ['classic_winger', 'line_breaker'],
        note: 'UCL 4강 레알전에서 메시의 결승골을 도운 조커',
        f: [78, 80, 82, 86, 64, 52, 64, 84],
      },
    ]),
  },

  // =========================================================================
  // 17. 16-17 레알 마드리드 (4-4-2 다이아몬드 · 균형 · 지네딘 지단 · 라리가+UCL 더블)
  // Slots: [GK, LB, CB, CB, RB, CDM, LCM, RCM, CAM, ST, ST]
  // =========================================================================
  'hist-1617-realmadrid': {
    starters: buildSquad('hist-1617-realmadrid', '16-17 레알 마드리드', 'laliga', [
      {
        slug: 'navas', name: '케일러 나바스', pos: 'GK', main: ['GK'], ovr: 86,
        nat: '코스타리카', code: 'CR', sta: 82, styles: ['shot_stopper'],
        note: 'UCL 2년 연속 우승 골문, 코앞 슈팅에도 먼저 뻗는 손',
        f: [36, 76, 62, 60, 74, 78, 68, 60], gk: [90, 85, 93, 80, 88],
      },
      {
        slug: 'marcelo', name: '마르셀루', pos: 'DF', main: ['LB', 'LWB'], ovr: 90,
        nat: '브라질', code: 'BR', sta: 90, styles: ['attacking_wingback', 'playmaker_10'],
        note: '호날두가 안으로 들어가면 왼쪽 공격을 맡은 풀백',
        f: [78, 89, 93, 94, 70, 82, 76, 83],
      },
      {
        slug: 'ramos', name: '세르히오 라모스', pos: 'DF', main: ['CB'], sec: ['RB'], ovr: 91,
        nat: '스페인', code: 'ES', sta: 90, styles: ['stopper_cb', 'ball_playing_cb'],
        note: '엘 클라시코·데포르티보전 막판 헤더를 꽂은 주장',
        f: [74, 84, 76, 80, 96, 94, 87, 80],
      },
      {
        slug: 'varane', name: '라파엘 바란', pos: 'DF', main: ['CB'], ovr: 86,
        nat: '프랑스', code: 'FR', sta: 88, styles: ['stopper_cb', 'ball_playing_cb'],
        note: '라모스가 올라가면 빠른 발로 뒤를 덮은 센터백',
        f: [58, 81, 68, 76, 91, 92, 82, 86],
      },
      {
        slug: 'carvajal', name: '다니 카르바할', pos: 'DF', main: ['RB', 'RWB'], ovr: 87,
        nat: '스페인', code: 'ES', sta: 93, styles: ['attacking_wingback', 'ball_winner'],
        note: '카디프 결승에서 호날두의 선제골을 도운 수비수',
        f: [70, 85, 89, 85, 74, 89, 80, 84],
      },
      {
        slug: 'casemiro', name: '카세미루', pos: 'MF', main: ['CDM'], ovr: 88,
        nat: '브라질', code: 'BR', sta: 92, styles: ['ball_winner', 'stopper_cb'],
        note: '카디프 결승 2-1을 만든 중거리 골, 크카모의 맨 뒤',
        f: [78, 83, 74, 79, 89, 95, 88, 64],
      },
      {
        slug: 'kroos', name: '토니 크로스', pos: 'MF', main: ['CM'], sec: ['CDM'], ovr: 91,
        nat: '독일', code: 'DE', sta: 88, styles: ['deep_playmaker'],
        note: '패스 성공률 93%대, 반대편으로 넘기는 롱패스',
        f: [84, 97, 94, 88, 70, 80, 70, 56],
      },
      {
        slug: 'modric', name: '루카 모드리치', pos: 'MF', main: ['CM'], sec: ['CAM', 'CDM'], ovr: 92,
        nat: '크로아티아', code: 'HR', sta: 92, styles: ['deep_playmaker', 'box_to_box'],
        note: '카디프 결승에서 아웃프런트 패스로 중원을 푼 미드필더',
        f: [82, 96, 91, 95, 66, 82, 69, 78],
      },
      {
        slug: 'isco', name: '이스코', pos: 'MF', main: ['CAM', 'CM'], sec: ['LW'], ovr: 87,
        nat: '스페인', code: 'ES', sta: 87, styles: ['playmaker_10', 'inverted_winger'],
        note: '하반기 다이아몬드 꼭짓점을 맡아 결승 선발까지 간 10번',
        f: [84, 90, 85, 95, 62, 66, 64, 76],
      },
      {
        slug: 'benzema', name: '카림 벤제마', pos: 'FW', main: ['ST'], sec: ['CAM'], ovr: 88,
        nat: '프랑스', code: 'FR', sta: 86, styles: ['complete_forward', 'playmaker_10'],
        note: '칼데론에서 아틀레티코 수비를 제친 드리블, 호날두의 짝',
        f: [89, 89, 80, 91, 84, 48, 80, 80],
      },
      {
        slug: 'ronaldo', name: '크리스티아누 호날두', pos: 'FW', main: ['ST', 'LW'], ovr: 95,
        nat: '포르투갈', code: 'PT', sta: 90, styles: ['complete_forward', 'poacher'],
        note: '발롱도르, UCL 8강부터 결승까지 10골(바이에른·AT·유베전)',
        f: [98, 86, 86, 92, 96, 44, 85, 94],
      },
    ]),
    bench: buildSquad('hist-1617-realmadrid', '16-17 레알 마드리드', 'laliga', [
      {
        slug: 'casilla', name: '키코 카시야', pos: 'GK', main: ['GK'], ovr: 79,
        nat: '스페인', code: 'ES', sta: 76, styles: ['shot_stopper'],
        note: '나바스가 쉬는 경기를 맡은 백업 골키퍼',
        f: [34, 70, 56, 54, 74, 72, 78, 56], gk: [79, 78, 81, 76, 79],
      },
      {
        slug: 'pepe', name: '페페', pos: 'DF', main: ['CB'], ovr: 86,
        nat: '포르투갈', code: 'PT', sta: 84, styles: ['stopper_cb'],
        note: '레알에서의 마지막 시즌, 거칠게 붙던 베테랑',
        f: [58, 76, 66, 72, 90, 91, 87, 78],
      },
      {
        slug: 'nacho', name: '나초 페르난데스', pos: 'DF', main: ['CB', 'RB', 'LB'], ovr: 83,
        nat: '스페인', code: 'ES', sta: 88, styles: ['stopper_cb'],
        note: '센터백도 좌우 풀백도 메운 유스 출신 수비수',
        f: [62, 79, 76, 76, 83, 87, 80, 74],
      },
      {
        slug: 'kovacic', name: '마테오 코바치치', pos: 'MF', main: ['CM', 'CDM'], ovr: 84,
        nat: '크로아티아', code: 'HR', sta: 88, styles: ['box_to_box', 'deep_playmaker'],
        note: '로테이션 경기에서 공을 몰고 전진한 크로아티아 선수',
        f: [74, 85, 76, 90, 68, 80, 76, 76],
      },
      {
        slug: 'bale', name: '가레스 베일', pos: 'FW', main: ['RW', 'LW'], sec: ['ST'], ovr: 88,
        nat: '웨일스', code: 'GB-WLS', sta: 85, styles: ['inverted_winger', 'line_breaker'],
        note: '고향 카디프에서 결승을 치른 왼발 윙어',
        f: [90, 84, 88, 88, 88, 58, 84, 95],
      },
      {
        slug: 'morata', name: '알바로 모라타', pos: 'FW', main: ['ST'], ovr: 84,
        nat: '스페인', code: 'ES', sta: 86, styles: ['poacher', 'line_breaker'],
        note: '라리가 15골, 공식전 20골을 넣은 벤치 공격수',
        f: [86, 76, 72, 82, 88, 48, 80, 80],
      },
    ]),
  },

  // =========================================================================
  // 18. 24-25 파리 생제르맹 (4-3-3 · 게겐프레싱 · 루이스 엔리케 · 프랑스 최초 트레블)
  // Slots: [GK, LB, CB, CB, RB, CDM, CM, CM, LW, ST, RW]
  // =========================================================================
  'hist-2425-psg': {
    starters: buildSquad('hist-2425-psg', '24-25 파리 생제르맹', 'ligue1', [
      {
        slug: 'donnarumma', name: '잔루이지 돈나룸마', pos: 'GK', main: ['GK'], ovr: 89,
        nat: '이탈리아', code: 'IT', sta: 83, styles: ['shot_stopper'],
        note: '리버풀·아스널·인테르를 차례로 막고 든 빅이어',
        f: [36, 75, 62, 60, 80, 82, 86, 60], gk: [93, 89, 95, 78, 91],
      },
      {
        slug: 'nuno_mendes', name: '누누 멘데스', pos: 'DF', main: ['LB', 'LWB'], ovr: 89,
        nat: '포르투갈', code: 'PT', sta: 94, styles: ['attacking_wingback', 'line_breaker'],
        note: '살라와 사카를 막고 그대로 치고 올라간 레프트백',
        f: [76, 85, 89, 90, 76, 89, 78, 92],
      },
      {
        slug: 'pacho', name: '윌리안 파초', pos: 'DF', main: ['CB'], ovr: 85,
        nat: '에콰도르', code: 'EC', sta: 90, styles: ['stopper_cb', 'ball_playing_cb'],
        note: '데뷔 시즌부터 높은 라인의 뒷공간을 맡은 왼발 센터백',
        f: [54, 83, 70, 76, 89, 92, 86, 76],
      },
      {
        slug: 'marquinhos', name: '마르키뉴스', pos: 'DF', main: ['CB'], sec: ['CDM'], ovr: 87,
        nat: '브라질', code: 'BR', sta: 89, styles: ['ball_playing_cb', 'stopper_cb'],
        note: '파리의 첫 트레블, 빅이어를 들어 올린 주장',
        f: [62, 87, 74, 80, 89, 94, 78, 76],
      },
      {
        slug: 'hakimi', name: '아슈라프 하키미', pos: 'DF', main: ['RB', 'RWB'], ovr: 89,
        nat: '모로코', code: 'MA', sta: 96, styles: ['attacking_wingback', 'line_breaker'],
        note: 'UCL 결승 선제골, 박스 안까지 올라간 라이트백',
        f: [82, 88, 91, 91, 76, 87, 78, 94],
      },
      {
        slug: 'vitinha', name: '비티냐', pos: 'MF', main: ['CDM', 'CM'], ovr: 90,
        nat: '포르투갈', code: 'PT', sta: 92, styles: ['deep_playmaker', 'playmaker_10'],
        note: '압박 속에서도 공을 받아 템포를 정한 볼란치',
        f: [82, 95, 86, 94, 62, 82, 70, 74],
      },
      {
        slug: 'joao_neves', name: '주앙 네베스', pos: 'MF', main: ['CM', 'CDM'], ovr: 89,
        nat: '포르투갈', code: 'PT', sta: 96, styles: ['box_to_box', 'ball_winner'],
        note: '스무 살, 먼저 달려들어 빼앗고 빠져나오는 미드필더',
        f: [77, 91, 81, 92, 74, 90, 78, 76],
      },
      {
        slug: 'fabian_ruiz', name: '파비안 루이스', pos: 'MF', main: ['CM'], sec: ['CDM', 'CAM'], ovr: 88,
        nat: '스페인', code: 'ES', sta: 90, styles: ['box_to_box', 'deep_playmaker'],
        note: '아스널과의 4강 선제골, 박스로 올라오는 왼발',
        f: [84, 90, 83, 88, 82, 82, 78, 70],
      },
      {
        slug: 'kvaratskhelia', name: '흐비차 크바라츠헬리아', pos: 'FW', main: ['LW'], sec: ['RW', 'CAM'], ovr: 90,
        nat: '조지아', code: 'GE', sta: 90, styles: ['inverted_winger', 'line_breaker'],
        note: '겨울에 합류해 UCL 결승에서도 골, 압박도 먼저 한 윙어',
        f: [88, 87, 88, 95, 72, 64, 76, 86],
      },
      {
        slug: 'dembele', name: '우스만 뎀벨레', pos: 'FW', main: ['ST', 'RW'], sec: ['LW'], ovr: 91,
        nat: '프랑스', code: 'FR', sta: 89, styles: ['complete_forward', 'inverted_winger'],
        note: '2025 발롱도르, 공식전 35골, 리그 1 득점왕, UCL 최우수 선수',
        f: [93, 90, 90, 97, 67, 56, 68, 92],
      },
      {
        slug: 'doue', name: '데지레 두에', pos: 'FW', main: ['RW', 'LW'], sec: ['CAM'], ovr: 86,
        nat: '프랑스', code: 'FR', sta: 89, styles: ['inverted_winger', 'playmaker_10'],
        note: 'UCL 결승 인테르전 2골 1도움 MOM, 그때 열아홉 살',
        f: [87, 86, 85, 94, 68, 60, 72, 86],
      },
    ]),
    bench: buildSquad('hist-2425-psg', '24-25 파리 생제르맹', 'ligue1', [
      {
        slug: 'safonov', name: '마트베이 사포노프', pos: 'GK', main: ['GK'], ovr: 81,
        nat: '러시아', code: 'RU', sta: 78, styles: ['shot_stopper'],
        note: '쿠프 드 프랑스에서 골문을 맡은 백업 골키퍼',
        f: [34, 72, 58, 56, 74, 74, 78, 56], gk: [82, 80, 83, 76, 81],
      },
      {
        slug: 'l_hernandez', name: '뤼카 에르난데스', pos: 'DF', main: ['LB', 'CB'], ovr: 83,
        nat: '프랑스', code: 'FR', sta: 85, styles: ['stopper_cb'],
        note: '부상에서 돌아와 레프트백과 센터백을 오간 수비수',
        f: [62, 79, 80, 79, 82, 88, 79, 77],
      },
      {
        slug: 'zaire_emery', name: '워렌 자이르에메리', pos: 'MF', main: ['CM', 'CDM'], ovr: 84,
        nat: '프랑스', code: 'FR', sta: 92, styles: ['box_to_box', 'ball_winner'],
        note: '공을 몰고 전진하는 파리 유스 출신 미드필더',
        f: [77, 85, 78, 86, 76, 84, 82, 78],
      },
      {
        slug: 'lee_kangin', name: '이강인', pos: 'MF', main: ['CAM', 'RW', 'CM'], ovr: 83,
        nat: '대한민국', code: 'KR', sta: 84, styles: ['playmaker_10', 'deep_playmaker'],
        note: '오른쪽 윙과 중원을 오가며 왼발 킥을 맡은 로테이션',
        f: [80, 88, 89, 89, 60, 62, 60, 72],
      },
      {
        slug: 'barcola', name: '브래들리 바르콜라', pos: 'FW', main: ['LW', 'RW'], ovr: 85,
        nat: '프랑스', code: 'FR', sta: 91, styles: ['classic_winger', 'line_breaker'],
        note: '리그 1에서 14골 10도움, 전반기를 끌고 간 발 빠른 윙어',
        f: [85, 84, 86, 92, 68, 56, 70, 92],
      },
      {
        slug: 'goncalo_ramos', name: '곤살루 하무스', pos: 'FW', main: ['ST'], ovr: 83,
        nat: '포르투갈', code: 'PT', sta: 87, styles: ['poacher'],
        note: '짧게 뛰어도 골을 챙기던 박스 안 공격수',
        f: [86, 75, 70, 80, 85, 54, 76, 80],
      },
    ]),
  },

  // =========================================================================
  // 19. 88-89 AC 밀란 (4-4-2 · 게겐프레싱 · 아리고 사키 · 불멸의 밀란)
  // Slots: [GK, LB, CB, CB, RB, LM, CM, CM, RM, ST, ST]
  // =========================================================================
  'hist-8889-milan': {
    starters: buildSquad('hist-8889-milan', '88-89 AC 밀란', 'seriea', [
      {
        slug: 'g_galli', name: '조반니 갈리', pos: 'GK', main: ['GK'], ovr: 85,
        nat: '이탈리아', code: 'IT', sta: 80, styles: ['shot_stopper', 'sweeper_keeper'],
        note: '사키의 높은 라인 뒤를 혼자 지킨 골키퍼',
        f: [34, 74, 58, 56, 74, 76, 78, 56], gk: [85, 86, 85, 80, 88],
      },
      {
        slug: 'maldini', name: '파올로 말디니', pos: 'DF', main: ['LB', 'CB'], ovr: 92,
        nat: '이탈리아', code: 'IT', sta: 93, styles: ['stopper_cb', 'attacking_wingback'],
        note: '스무 살에 이미 왼쪽 수비를 책임진 레프트백',
        f: [68, 87, 88, 87, 88, 98, 86, 84],
      },
      {
        slug: 'baresi', name: '프랑코 바레시', pos: 'DF', main: ['CB'], ovr: 94,
        nat: '이탈리아', code: 'IT', sta: 91, styles: ['ball_playing_cb', 'stopper_cb'],
        note: '오프사이드 라인을 올리고 내리던 6번 주장',
        f: [66, 91, 78, 85, 90, 98, 84, 80],
      },
      {
        slug: 'costacurta', name: '알레산드로 코스타쿠르타', pos: 'DF', main: ['CB'], sec: ['RB'], ovr: 88,
        nat: '이탈리아', code: 'IT', sta: 89, styles: ['stopper_cb', 'ball_playing_cb'],
        note: '바레시의 신호에 맞춰 함께 올라간 센터백',
        f: [58, 83, 72, 78, 88, 94, 80, 76],
      },
      {
        slug: 'tassotti', name: '마우로 타소티', pos: 'DF', main: ['RB'], sec: ['CB'], ovr: 86,
        nat: '이탈리아', code: 'IT', sta: 90, styles: ['attacking_wingback', 'stopper_cb'],
        note: '오른쪽 뒤를 지키다 때맞춰 올라가는 오버래핑',
        f: [66, 86, 88, 84, 78, 93, 78, 76],
      },
      {
        slug: 'evani', name: '알베리고 에바니', pos: 'MF', main: ['LM', 'CM'], sec: ['LB'], ovr: 84,
        nat: '이탈리아', code: 'IT', sta: 91, styles: ['classic_winger', 'box_to_box'],
        note: '왼쪽 압박 담당, 왼발 킥도 좋은 미드필더',
        f: [78, 86, 88, 85, 68, 78, 80, 80],
      },
      {
        slug: 'rijkaard', name: '프랑크 레이카르트', pos: 'MF', main: ['CM', 'CDM'], sec: ['CB'], ovr: 92,
        nat: '네덜란드', code: 'NL', sta: 94, styles: ['ball_winner', 'box_to_box'],
        note: '오렌지 삼총사 중 가장 뒤, 힘과 패스로 버틴 홀딩',
        f: [83, 92, 81, 88, 92, 95, 90, 79],
      },
      {
        slug: 'ancelotti', name: '카를로 안첼로티', pos: 'MF', main: ['CM', 'CDM'], ovr: 87,
        nat: '이탈리아', code: 'IT', sta: 88, styles: ['deep_playmaker', 'box_to_box'],
        note: '레알과의 4강 5-0, 선제 중거리골을 넣은 미드필더',
        f: [83, 92, 84, 85, 80, 86, 80, 66],
      },
      {
        slug: 'donadoni', name: '로베르토 도나도니', pos: 'MF', main: ['RM', 'RW'], sec: ['LM'], ovr: 88,
        nat: '이탈리아', code: 'IT', sta: 91, styles: ['classic_winger', 'playmaker_10'],
        note: '오른쪽에서 제치고 크로스를 올린 이탈리아 윙어',
        f: [82, 89, 91, 93, 66, 68, 72, 84],
      },
      {
        slug: 'gullit', name: '뤼트 굴리트', pos: 'FW', main: ['ST', 'CAM'], sec: ['RW', 'CM'], ovr: 93,
        nat: '네덜란드', code: 'NL', sta: 94, styles: ['complete_forward', 'box_to_box'],
        note: '슈테아우아와의 결승 멀티골, 힘과 기술을 다 쓴 공격수',
        f: [93, 92, 87, 94, 94, 76, 93, 88],
      },
      {
        slug: 'van_basten', name: '마르코 판 바스턴', pos: 'FW', main: ['ST'], ovr: 95,
        nat: '네덜란드', code: 'NL', sta: 88, styles: ['complete_forward', 'poacher'],
        note: '1988·1989 발롱도르, 공식전 33골, 결승전 멀티골',
        f: [98, 87, 82, 92, 95, 48, 84, 84],
      },
    ]),
    bench: buildSquad('hist-8889-milan', '88-89 AC 밀란', 'seriea', [
      {
        slug: 'pinato', name: '다비데 피나토', pos: 'GK', main: ['GK'], ovr: 76,
        nat: '이탈리아', code: 'IT', sta: 74, styles: ['shot_stopper'],
        note: '밀란의 두 번째 골키퍼',
        f: [30, 64, 52, 50, 70, 68, 72, 54], gk: [76, 76, 77, 70, 77],
      },
      {
        slug: 'f_galli', name: '필리포 갈리', pos: 'DF', main: ['CB'], ovr: 83,
        nat: '이탈리아', code: 'IT', sta: 85, styles: ['stopper_cb'],
        note: '코스타쿠르타와 번갈아 나온 센터백',
        f: [52, 75, 64, 68, 87, 87, 78, 74],
      },
      {
        slug: 'mussi', name: '로베르토 무시', pos: 'DF', main: ['RB', 'LB'], ovr: 80,
        nat: '이탈리아', code: 'IT', sta: 86, styles: ['attacking_wingback'],
        note: '좌우 풀백 빈자리를 메운 백업 수비수',
        f: [60, 76, 79, 77, 74, 84, 76, 78],
      },
      {
        slug: 'colombo', name: '안젤로 콜롬보', pos: 'MF', main: ['CM', 'RM'], ovr: 82,
        nat: '이탈리아', code: 'IT', sta: 93, styles: ['box_to_box', 'ball_winner'],
        note: '결승전 선발, 사키의 4-4-2에서 쉬지 않고 압박한 일꾼',
        f: [75, 83, 81, 82, 76, 84, 82, 76],
      },
      {
        slug: 'virdis', name: '피에트로 파올로 비르디스', pos: 'FW', main: ['ST'], ovr: 83,
        nat: '이탈리아', code: 'IT', sta: 84, styles: ['poacher'],
        note: '세리에 A 10골, 굴리트와 판 바스턴의 짐을 던 골잡이',
        f: [88, 76, 72, 82, 87, 48, 76, 76],
      },
      {
        slug: 'massaro', name: '다니엘레 마사로', pos: 'FW', main: ['ST', 'LW'], ovr: 82,
        nat: '이탈리아', code: 'IT', sta: 87, styles: ['line_breaker', 'poacher'],
        note: '전방 압박과 문전 침투를 맡은 조커',
        f: [84, 76, 74, 80, 82, 56, 76, 82],
      },
    ]),
  },

  // =========================================================================
  // 20. 07-08 맨체스터 유나이티드 (4-3-3 · 역습 · 알렉스 퍼거슨 · EPL+UCL 더블)
  // Slots: [GK, LB, CB, CB, RB, CDM, CM, CM, LW, ST, RW]
  // =========================================================================
  'hist-0708-manutd': {
    starters: buildSquad('hist-0708-manutd', '07-08 맨체스터 유나이티드', 'epl', [
      {
        slug: 'vandersar', name: '에드윈 판 데르 사르', pos: 'GK', main: ['GK'], ovr: 89,
        nat: '네덜란드', code: 'NL', sta: 82, styles: ['shot_stopper', 'sweeper_keeper'],
        note: '모스크바 승부차기 아넬카 킥 선방, EPL 최소 22실점',
        f: [36, 84, 66, 62, 82, 82, 84, 60], gk: [90, 91, 91, 87, 94],
      },
      {
        slug: 'evra', name: '파트리스 에브라', pos: 'DF', main: ['LB', 'LWB'], ovr: 87,
        nat: '프랑스', code: 'FR', sta: 93, styles: ['attacking_wingback'],
        note: '호날두 뒤를 맡으면서도 계속 올라간 레프트백',
        f: [68, 83, 87, 87, 78, 89, 80, 86],
      },
      {
        slug: 'vidic', name: '네마냐 비디치', pos: 'DF', main: ['CB'], ovr: 90,
        nat: '세르비아', code: 'RS', sta: 90, styles: ['stopper_cb'],
        note: '머리부터 들이밀어 공중볼을 걷어 낸 센터백',
        f: [62, 77, 66, 72, 96, 96, 92, 70],
      },
      {
        slug: 'ferdinand', name: '리오 퍼디난드', pos: 'DF', main: ['CB'], ovr: 91,
        nat: '잉글랜드', code: 'GB-ENG', sta: 89, styles: ['ball_playing_cb', 'stopper_cb'],
        note: '비디치가 부딪치면 뒤에서 읽고 공을 풀어 나간 짝',
        f: [62, 86, 72, 82, 91, 94, 85, 85],
      },
      {
        slug: 'brown', name: '웨스 브라운', pos: 'DF', main: ['RB', 'CB'], ovr: 81,
        nat: '잉글랜드', code: 'GB-ENG', sta: 88, styles: ['stopper_cb'],
        note: '모스크바 결승에서 호날두의 선제 헤더를 도운 크로스',
        f: [58, 77, 83, 75, 84, 88, 82, 76],
      },
      {
        slug: 'carrick', name: '마이클 캐릭', pos: 'MF', main: ['CDM', 'CM'], ovr: 86,
        nat: '잉글랜드', code: 'GB-ENG', sta: 88, styles: ['deep_playmaker'],
        note: '패스 길목을 지키다 앞으로 찔러 역습을 연 미드필더',
        f: [76, 90, 84, 83, 80, 86, 76, 62],
      },
      {
        slug: 'scholes', name: '폴 스콜스', pos: 'MF', main: ['CM'], sec: ['CDM', 'CAM'], ovr: 90,
        nat: '잉글랜드', code: 'GB-ENG', sta: 86, styles: ['deep_playmaker', 'playmaker_10'],
        note: 'UCL 4강 바르사전 중거리 결승골, 멀리 보는 롱패스',
        f: [89, 96, 90, 88, 72, 78, 76, 70],
      },
      {
        slug: 'hargreaves', name: '오언 하그리브스', pos: 'MF', main: ['CM', 'CDM'], sec: ['RM', 'RB'], ovr: 84,
        nat: '잉글랜드', code: 'GB-ENG', sta: 93, styles: ['ball_winner', 'box_to_box'],
        note: '아스널전 프리킥 결승골, 빈 곳마다 뛰어가 메운 일꾼',
        f: [79, 85, 87, 82, 76, 88, 82, 78],
      },
      {
        slug: 'ronaldo', name: '크리스티아누 호날두', pos: 'FW', main: ['LW', 'RW', 'ST'], ovr: 94,
        nat: '포르투갈', code: 'PT', sta: 93, styles: ['complete_forward', 'inverted_winger'],
        note: '2008 발롱도르, 공식전 42골, EPL(31골)·UCL(8골) 득점왕',
        f: [96, 87, 89, 96, 93, 46, 86, 94],
      },
      {
        slug: 'tevez', name: '카를로스 테베스', pos: 'FW', main: ['ST'], sec: ['CAM'], ovr: 87,
        nat: '아르헨티나', code: 'AR', sta: 94, styles: ['complete_forward', 'line_breaker'],
        note: '공식전 19골, 수비수를 끝까지 쫓아다닌 전방 압박',
        f: [91, 86, 80, 91, 77, 62, 85, 80],
      },
      {
        slug: 'rooney', name: '웨인 루니', pos: 'FW', main: ['RW', 'ST'], sec: ['LW', 'CAM'], ovr: 90,
        nat: '잉글랜드', code: 'GB-ENG', sta: 94, styles: ['complete_forward', 'box_to_box'],
        note: '18골 14도움, 측면까지 옮겨 다니며 뛴 공격수',
        f: [92, 90, 86, 90, 84, 68, 88, 84],
      },
    ]),
    bench: buildSquad('hist-0708-manutd', '07-08 맨체스터 유나이티드', 'epl', [
      {
        slug: 'kuszczak', name: '토마시 쿠슈차크', pos: 'GK', main: ['GK'], ovr: 78,
        nat: '폴란드', code: 'PL', sta: 75, styles: ['shot_stopper'],
        note: '리그 9경기에 나온 백업 골키퍼',
        f: [32, 66, 54, 52, 74, 72, 76, 56], gk: [79, 77, 81, 72, 78],
      },
      {
        slug: 'oshea', name: '존 오셰이', pos: 'DF', main: ['RB', 'LB', 'CB'], sec: ['CDM'], ovr: 80,
        nat: '아일랜드', code: 'IE', sta: 86, styles: ['stopper_cb'],
        note: '수비와 미드필드 어느 자리든 메운 수비수',
        f: [62, 78, 78, 76, 82, 86, 80, 68],
      },
      {
        slug: 'anderson', name: '안데르송', pos: 'MF', main: ['CM', 'CAM'], ovr: 82,
        nat: '브라질', code: 'BR', sta: 89, styles: ['box_to_box'],
        note: '결승전 승부차기를 넣은, 공을 몰고 나가는 어린 미드필더',
        f: [75, 83, 76, 87, 70, 79, 78, 74],
      },
      {
        slug: 'park', name: '박지성', pos: 'MF', main: ['LM', 'RM', 'CM'], sec: ['LW'], ovr: 84,
        nat: '대한민국', code: 'KR', sta: 97, styles: ['box_to_box', 'ball_winner'],
        note: 'UCL 8강 로마와 4강 바르사를 상대로 쉬지 않은 산소탱크',
        f: [80, 84, 83, 86, 74, 83, 80, 82],
      },
      {
        slug: 'giggs', name: '라이언 긱스', pos: 'FW', main: ['LW', 'LM'], sec: ['CM'], ovr: 86,
        nat: '웨일스', code: 'GB-WLS', sta: 85, styles: ['classic_winger', 'playmaker_10'],
        note: '최종전 우승 쐐기골, 구단 최다 출전, 결승 승부차기 성공',
        f: [83, 88, 90, 90, 68, 62, 67, 88],
      },
      {
        slug: 'nani', name: '나니', pos: 'FW', main: ['RW', 'LW'], ovr: 83,
        nat: '포르투갈', code: 'PT', sta: 86, styles: ['inverted_winger', 'classic_winger'],
        note: '모스크바 승부차기 5번 키커, 양발로 드리블하는 윙어',
        f: [82, 81, 85, 90, 68, 50, 70, 88],
      },
    ]),
  },

  // =========================================================================
  // 21. 19-20 리버풀 (4-3-3 · 게겐프레싱 · 위르겐 클롭 · 30년 만의 EPL 승점 99 우승)
  // Slots: [GK, LB, CB, CB, RB, CDM, CM, CM, LW, ST, RW]
  // =========================================================================
  'hist-1920-liverpool': {
    starters: buildSquad('hist-1920-liverpool', '19-20 리버풀', 'epl', [
      {
        slug: 'alisson', name: '알리송 베케르', pos: 'GK', main: ['GK'], ovr: 90,
        nat: '브라질', code: 'BR', sta: 83, styles: ['sweeper_keeper', 'shot_stopper'],
        note: '1대1을 막아 내고 긴 킥으로 바로 여는 역습',
        f: [40, 86, 70, 66, 80, 82, 84, 62], gk: [91, 90, 93, 90, 93],
      },
      {
        slug: 'robertson', name: '앤드류 로버트슨', pos: 'DF', main: ['LB', 'LWB'], ovr: 88,
        nat: '스코틀랜드', code: 'GB-SCT', sta: 96, styles: ['attacking_wingback'],
        note: 'EPL 12도움, 왼쪽을 쉬지 않고 오르내린 풀백',
        f: [68, 87, 95, 86, 72, 89, 77, 84],
      },
      {
        slug: 'vandijk', name: '버질 판 다이크', pos: 'DF', main: ['CB'], ovr: 92,
        nat: '네덜란드', code: 'NL', sta: 91, styles: ['ball_playing_cb', 'stopper_cb'],
        note: 'EPL 38경기 풀타임, 공중볼과 대각선 롱패스의 센터백',
        f: [68, 89, 76, 80, 97, 96, 90, 80],
      },
      {
        slug: 'gomez', name: '조 고메스', pos: 'DF', main: ['CB'], sec: ['RB'], ovr: 82,
        nat: '잉글랜드', code: 'GB-ENG', sta: 88, styles: ['ball_playing_cb', 'stopper_cb'],
        note: '판 다이크 옆에서 뒷공간을 쫓아가 덮은 빠른 발',
        f: [52, 81, 72, 76, 84, 88, 80, 82],
      },
      {
        slug: 'trent', name: '트렌트 알렉산더아놀드', pos: 'DF', main: ['RB', 'RWB'], ovr: 90,
        nat: '잉글랜드', code: 'GB-ENG', sta: 90, styles: ['attacking_wingback', 'deep_playmaker'],
        note: 'EPL 4골 13도움, 오른쪽 끝에서 뿌리는 플레이메이커의 패스',
        f: [82, 95, 98, 86, 68, 80, 70, 76],
      },
      {
        slug: 'fabinho', name: '파비뉴', pos: 'MF', main: ['CDM'], sec: ['CB'], ovr: 87,
        nat: '브라질', code: 'BR', sta: 91, styles: ['ball_winner', 'deep_playmaker'],
        note: '맨시티전 중거리 골, 긴 다리로 걷어 내는 태클',
        f: [78, 86, 78, 82, 86, 92, 84, 66],
      },
      {
        slug: 'henderson', name: '조던 헨더슨', pos: 'MF', main: ['CM', 'CDM'], ovr: 86,
        nat: '잉글랜드', code: 'GB-ENG', sta: 95, styles: ['box_to_box', 'deep_playmaker'],
        note: 'FWA 올해의 선수, 30년 만의 리그 트로피를 든 주장',
        f: [79, 92, 88, 84, 80, 88, 80, 66],
      },
      {
        slug: 'wijnaldum', name: '조르지니오 바이날둠', pos: 'MF', main: ['CM'], sec: ['CDM', 'CAM'], ovr: 85,
        nat: '네덜란드', code: 'NL', sta: 94, styles: ['box_to_box', 'ball_winner'],
        note: '등지고 공을 지키며 좀처럼 빠지지 않은 미드필더',
        f: [79, 88, 79, 89, 82, 85, 80, 76],
      },
      {
        slug: 'mane', name: '사디오 마네', pos: 'FW', main: ['LW'], sec: ['RW', 'ST'], ovr: 90,
        nat: '세네갈', code: 'SN', sta: 93, styles: ['inverted_winger', 'line_breaker'],
        note: 'EPL 18골 7도움, 급할 때 골을 넣던 왼쪽 윙어',
        f: [91, 84, 84, 92, 84, 62, 76, 92],
      },
      {
        slug: 'firmino', name: '호베르투 피르미누', pos: 'FW', main: ['ST'], sec: ['CAM'], ovr: 86,
        nat: '브라질', code: 'BR', sta: 92, styles: ['complete_forward', 'playmaker_10'],
        note: '아래로 내려와 살라와 마네에게 공간을 내준 가짜 9번',
        f: [86, 90, 80, 92, 81, 70, 78, 78],
      },
      {
        slug: 'salah', name: '모하메드 살라', pos: 'FW', main: ['RW'], sec: ['ST'], ovr: 91,
        nat: '이집트', code: 'EG', sta: 92, styles: ['inverted_winger', 'line_breaker'],
        note: 'EPL 19골 10도움, 오른쪽에서 뛴 팀 최다 득점자',
        f: [93, 86, 86, 94, 70, 56, 76, 92],
      },
    ]),
    bench: buildSquad('hist-1920-liverpool', '19-20 리버풀', 'epl', [
      {
        slug: 'adrian', name: '아드리안', pos: 'GK', main: ['GK'], ovr: 78,
        nat: '스페인', code: 'ES', sta: 75, styles: ['shot_stopper'],
        note: 'UEFA 슈퍼컵 PK 선방, 리그 초반 연승을 지킨 백업 키퍼',
        f: [32, 68, 56, 54, 74, 72, 76, 56], gk: [79, 77, 81, 74, 78],
      },
      {
        slug: 'matip', name: '조엘 마팁', pos: 'DF', main: ['CB'], ovr: 84,
        nat: '카메룬', code: 'CM', sta: 84, styles: ['ball_playing_cb', 'stopper_cb'],
        note: '공을 몰고 중앙선을 넘던 판 다이크의 파트너',
        f: [58, 81, 68, 80, 88, 86, 84, 66],
      },
      {
        slug: 'milner', name: '제임스 밀너', pos: 'MF', main: ['CM', 'LB'], sec: ['RB', 'CDM'], ovr: 82,
        nat: '잉글랜드', code: 'GB-ENG', sta: 94, styles: ['box_to_box'],
        note: '중원과 레프트백을 오가며 PK도 찬 부주장',
        f: [77, 86, 86, 81, 74, 84, 80, 70],
      },
      {
        slug: 'ox', name: '알렉스 옥슬레이드체임벌린', pos: 'MF', main: ['CM', 'RW'], sec: ['CAM'], ovr: 82,
        nat: '잉글랜드', code: 'GB-ENG', sta: 86, styles: ['box_to_box', 'line_breaker'],
        note: '박스 밖에서 바로 때리는 로테이션 미드필더',
        f: [82, 81, 80, 85, 70, 72, 76, 86],
      },
      {
        slug: 'keita', name: '나비 케이타', pos: 'MF', main: ['CM'], sec: ['CAM'], ovr: 82,
        nat: '기니', code: 'GN', sta: 86, styles: ['box_to_box', 'playmaker_10'],
        note: '앞에서 압박하고 좁은 틈으로 패스를 넣는 8번',
        f: [77, 84, 76, 87, 64, 78, 68, 80],
      },
      {
        slug: 'origi', name: '디보크 오리기', pos: 'FW', main: ['ST', 'LW'], ovr: 80,
        nat: '벨기에', code: 'BE', sta: 84, styles: ['poacher', 'line_breaker'],
        note: '중요한 순간 클롭이 꺼내면 골로 답한 교체 카드',
        f: [83, 73, 70, 80, 84, 48, 78, 82],
      },
    ]),
  },

  // =========================================================================
  // 22. 06-07 AC 밀란 (4-4-2 다이아몬드 · 점유율 · 카를로 안첼로티 · 카카 발롱도르 UCL 우승)
  // Slots: [GK, LB, CB, CB, RB, CDM, LCM, RCM, CAM, ST, ST]
  // =========================================================================
  'hist-0607-milan': {
    starters: buildSquad('hist-0607-milan', '06-07 AC 밀란', 'seriea', [
      {
        slug: 'dida', name: '지다', pos: 'GK', main: ['GK'], ovr: 85,
        nat: '브라질', code: 'BR', sta: 80, styles: ['shot_stopper'],
        note: '아테네 결승을 지키고 두 번째 빅이어를 든 브라질 골키퍼',
        f: [34, 74, 60, 58, 80, 78, 84, 56], gk: [89, 85, 90, 78, 87],
      },
      {
        slug: 'jankulovski', name: '마렉 얀쿨로프스키', pos: 'DF', main: ['LB', 'LWB'], sec: ['LM'], ovr: 83,
        nat: '체코', code: 'CZ', sta: 90, styles: ['attacking_wingback'],
        note: '윙어 없는 다이아몬드 전술에서 왼쪽 폭을 맡은 풀백',
        f: [74, 85, 90, 85, 74, 85, 78, 80],
      },
      {
        slug: 'maldini', name: '파올로 말디니', pos: 'DF', main: ['CB', 'LB'], ovr: 89,
        nat: '이탈리아', code: 'IT', sta: 84, styles: ['stopper_cb', 'ball_playing_cb'],
        note: '38세에 통산 5번째 빅이어를 들어 올린 주장',
        f: [62, 84, 80, 80, 88, 94, 84, 81],
      },
      {
        slug: 'nesta', name: '알레산드로 네스타', pos: 'DF', main: ['CB'], ovr: 92,
        nat: '이탈리아', code: 'IT', sta: 87, styles: ['stopper_cb', 'ball_playing_cb'],
        note: '기다렸다가 한 번에 공만 걷어 내는 태클',
        f: [58, 84, 72, 81, 91, 96, 85, 80],
      },
      {
        slug: 'oddo', name: '마시모 오도', pos: 'DF', main: ['RB', 'RWB'], ovr: 83,
        nat: '이탈리아', code: 'IT', sta: 89, styles: ['attacking_wingback'],
        note: '겨울에 합류해 UCL 우승까지 오른쪽 크로스를 맡은 풀백',
        f: [72, 85, 92, 83, 74, 86, 76, 76],
      },
      {
        slug: 'pirlo', name: '안드레아 피를로', pos: 'MF', main: ['CDM', 'CM'], ovr: 91,
        nat: '이탈리아', code: 'IT', sta: 89, styles: ['deep_playmaker'],
        note: '결승전 선제골로 이어진 프리킥, 포백 앞에서 뿌리는 롱패스',
        f: [84, 98, 95, 92, 66, 78, 66, 62],
      },
      {
        slug: 'seedorf', name: '클라렌스 세이도르프', pos: 'MF', main: ['CM', 'CAM'], sec: ['LM'], ovr: 89,
        nat: '네덜란드', code: 'NL', sta: 90, styles: ['box_to_box', 'playmaker_10'],
        note: '바이에른·맨유전 결승골, UCL 네 번째 우승',
        f: [86, 91, 86, 92, 80, 82, 87, 80],
      },
      {
        slug: 'gattuso', name: '젠나로 가투소', pos: 'MF', main: ['CM', 'CDM'], ovr: 87,
        nat: '이탈리아', code: 'IT', sta: 96, styles: ['ball_winner'],
        note: '피를로 곁에서 맨유·리버풀 중원과 대신 싸운 투견',
        f: [70, 83, 75, 81, 78, 95, 86, 72],
      },
      {
        slug: 'kaka', name: '카카', pos: 'MF', main: ['CAM'], sec: ['ST'], ovr: 94,
        nat: '브라질', code: 'BR', sta: 91, styles: ['playmaker_10', 'line_breaker'],
        note: '2007 발롱도르, UCL 득점왕(10골), 올드 트래포드의 치달',
        f: [93, 94, 88, 97, 78, 56, 80, 92],
      },
      {
        slug: 'inzaghi', name: '필리포 인자기', pos: 'FW', main: ['ST'], ovr: 87,
        nat: '이탈리아', code: 'IT', sta: 86, styles: ['poacher', 'line_breaker'],
        note: '아테네 결승 멀티골 MOM, 오프사이드 라인에 붙어 산 9번',
        f: [95, 76, 70, 83, 87, 42, 64, 78],
      },
      {
        slug: 'gilardino', name: '알베르토 질라르디노', pos: 'FW', main: ['ST'], ovr: 83,
        nat: '이탈리아', code: 'IT', sta: 86, styles: ['poacher', 'complete_forward'],
        note: '세리에 A 팀 최다 12골, 맨유와의 4강 쐐기골',
        f: [88, 77, 72, 81, 88, 48, 80, 76],
      },
    ]),
    bench: buildSquad('hist-0607-milan', '06-07 AC 밀란', 'seriea', [
      {
        slug: 'kalac', name: '젤코 칼라치', pos: 'GK', main: ['GK'], ovr: 78,
        nat: '호주', code: 'AU', sta: 74, styles: ['shot_stopper'],
        note: '202cm 키로 크로스를 걷어 낸 백업 골키퍼',
        f: [30, 64, 52, 50, 82, 72, 84, 52], gk: [78, 78, 79, 72, 80],
      },
      {
        slug: 'cafu', name: '카푸', pos: 'DF', main: ['RB', 'RWB'], ovr: 84,
        nat: '브라질', code: 'BR', sta: 88, styles: ['attacking_wingback'],
        note: '노장이 되어서도 계속 올라간 브라질 라이트백',
        f: [72, 84, 88, 86, 72, 83, 85, 92],
      },
      {
        slug: 'kaladze', name: '카하 칼라제', pos: 'DF', main: ['CB', 'LB'], ovr: 83,
        nat: '조지아', code: 'GE', sta: 86, styles: ['stopper_cb'],
        note: '센터백과 레프트백을 번갈아 맡은 수비수',
        f: [60, 77, 76, 76, 84, 86, 84, 72],
      },
      {
        slug: 'ambrosini', name: '마시모 암브로시니', pos: 'MF', main: ['CM', 'CDM'], ovr: 84,
        nat: '이탈리아', code: 'IT', sta: 92, styles: ['ball_winner', 'box_to_box'],
        note: '크리스마스 트리의 중원으로 결승 선발, 공중볼 담당',
        f: [75, 84, 77, 81, 90, 91, 84, 66],
      },
      {
        slug: 'gourcuff', name: '요안 구르퀴프', pos: 'MF', main: ['CAM', 'CM'], ovr: 80,
        nat: '프랑스', code: 'FR', sta: 83, styles: ['playmaker_10'],
        note: '카카 뒤에서 기회를 기다린 프랑스 신예 플레이메이커',
        f: [76, 84, 82, 85, 72, 64, 70, 76],
      },
      {
        slug: 'brocchi', name: '크리스티안 브로키', pos: 'MF', main: ['CM', 'CDM'], ovr: 80,
        nat: '이탈리아', code: 'IT', sta: 90, styles: ['box_to_box', 'ball_winner'],
        note: '주전 중원이 쉬는 세리에 A 경기를 뛴 살림꾼',
        f: [71, 81, 77, 79, 72, 83, 80, 72],
      },
    ]),
  },

  // =========================================================================
  // 23. 01-02 레알 마드리드 (4-4-2 다이아몬드 · 균형 · 비센테 델 보스케 · 갈락티코스 1기 라 노베나)
  // Slots: [GK, LB, CB, CB, RB, CDM, LCM, RCM, CAM, ST, ST]
  // =========================================================================
  'hist-0102-realmadrid': {
    starters: buildSquad('hist-0102-realmadrid', '01-02 레알 마드리드', 'laliga', [
      {
        slug: 'casillas', name: '이케르 카시야스', pos: 'GK', main: ['GK'], ovr: 88,
        nat: '스페인', code: 'ES', sta: 84, styles: ['shot_stopper'],
        note: '글래스고 결승 후반에 들어가 연달아 막아 낸 선방',
        f: [34, 76, 62, 60, 74, 80, 73, 65], gk: [92, 87, 96, 78, 90],
      },
      {
        slug: 'roberto_carlos', name: '호베르투 카를루스', pos: 'DF', main: ['LB', 'LWB'], ovr: 92,
        nat: '브라질', code: 'BR', sta: 96, styles: ['attacking_wingback', 'line_breaker'],
        note: '글래스고 결승, 지단의 발리로 이어진 왼발 패스',
        f: [86, 85, 94, 89, 72, 86, 86, 95],
      },
      {
        slug: 'hierro', name: '페르난도 이에로', pos: 'DF', main: ['CB'], sec: ['CDM'], ovr: 89,
        nat: '스페인', code: 'ES', sta: 84, styles: ['ball_playing_cb', 'stopper_cb'],
        note: '뒤에서 롱패스로 방향을 바꾸던 주장',
        f: [78, 89, 82, 80, 92, 92, 86, 72],
      },
      {
        slug: 'helguera', name: '이반 엘게라', pos: 'DF', main: ['CB'], sec: ['CDM'], ovr: 84,
        nat: '스페인', code: 'ES', sta: 88, styles: ['ball_playing_cb', 'stopper_cb'],
        note: '이에로 옆에서 사람을 맡은 미드필더 출신 센터백',
        f: [68, 84, 74, 78, 87, 90, 82, 66],
      },
      {
        slug: 'salgado', name: '미첼 살가도', pos: 'DF', main: ['RB'], ovr: 83,
        nat: '스페인', code: 'ES', sta: 92, styles: ['attacking_wingback', 'ball_winner'],
        note: '끈질기게 붙어 막고 피구 바깥으로 올라간 라이트백',
        f: [66, 81, 85, 82, 74, 89, 84, 80],
      },
      {
        slug: 'makelele', name: '클로드 마켈렐레', pos: 'MF', main: ['CDM'], ovr: 90,
        nat: '프랑스', code: 'FR', sta: 96, styles: ['ball_winner'],
        note: '‘벤틀리의 엔진’으로 불린 앵커, 갈락티코스의 뒷일 담당',
        f: [62, 88, 74, 86, 76, 99, 82, 72],
      },
      {
        slug: 'solari', name: '산티아고 솔라리', pos: 'MF', main: ['CM', 'LM'], sec: ['LW'], ovr: 83,
        nat: '아르헨티나', code: 'AR', sta: 88, styles: ['classic_winger', 'box_to_box'],
        note: '결승전에서 카를루스에게 스루패스를 넣은 왼쪽 미드필더',
        f: [78, 85, 86, 87, 70, 74, 72, 80],
      },
      {
        slug: 'figo', name: '루이스 피구', pos: 'MF', main: ['CM', 'RM', 'RW'], sec: ['CAM'], ovr: 91,
        nat: '포르투갈', code: 'PT', sta: 89, styles: ['classic_winger', 'playmaker_10'],
        note: '갈락티코 1호, 오른쪽에서 속이고 올리는 크로스',
        f: [87, 92, 95, 95, 74, 62, 76, 85],
      },
      {
        slug: 'zidane', name: '지네딘 지단', pos: 'MF', main: ['CAM'], sec: ['CM', 'LM'], ovr: 95,
        nat: '프랑스', code: 'FR', sta: 88, styles: ['playmaker_10'],
        note: '글래스고 결승을 끝낸 왼발 발리 결승골',
        f: [91, 97, 91, 99, 86, 70, 83, 78],
      },
      {
        slug: 'raul', name: '라울 곤살레스', pos: 'FW', main: ['ST'], sec: ['CAM'], ovr: 91,
        nat: '스페인', code: 'ES', sta: 92, styles: ['complete_forward', 'poacher'],
        note: '결승전 선제골, 공식전 29골, 칩슛을 즐기던 공격수',
        f: [94, 88, 82, 91, 82, 56, 74, 82],
      },
      {
        slug: 'morientes', name: '페르난도 모리엔테스', pos: 'FW', main: ['ST'], ovr: 86,
        nat: '스페인', code: 'ES', sta: 86, styles: ['poacher'],
        note: '라리가 18골, 라울 옆에서 공중볼을 따내는 9번',
        f: [92, 80, 74, 84, 94, 48, 84, 70],
      },
    ]),
    bench: buildSquad('hist-0102-realmadrid', '01-02 레알 마드리드', 'laliga', [
      {
        slug: 'cesar', name: '세사르 산체스', pos: 'GK', main: ['GK'], ovr: 81,
        nat: '스페인', code: 'ES', sta: 78, styles: ['shot_stopper'],
        note: '글래스고 결승전 선발 출전해 전반을 지킨 베테랑 골키퍼',
        f: [32, 70, 56, 54, 74, 74, 76, 56], gk: [81, 80, 83, 75, 81],
      },
      {
        slug: 'pavon', name: '프란시스코 파본', pos: 'DF', main: ['CB'], ovr: 79,
        nat: '스페인', code: 'ES', sta: 84, styles: ['stopper_cb'],
        note: '‘지단과 파본들’의 그 파본, 카스티야 출신 백업 수비수',
        f: [50, 73, 62, 68, 83, 83, 76, 70],
      },
      {
        slug: 'flavio', name: '플라비우 콘세이상', pos: 'MF', main: ['CDM', 'CM'], ovr: 82,
        nat: '브라질', code: 'BR', sta: 89, styles: ['ball_winner', 'box_to_box'],
        note: '마켈렐레와 중원 수비를 분담한 브라질 국가대표 홀딩',
        f: [72, 83, 74, 80, 77, 86, 84, 70],
      },
      {
        slug: 'guti', name: '구티', pos: 'MF', main: ['CM', 'CAM'], sec: ['ST'], ovr: 84,
        nat: '스페인', code: 'ES', sta: 84, styles: ['playmaker_10', 'deep_playmaker'],
        note: '남들이 못 본 틈으로 찔러 주던 마드리드 유스 출신',
        f: [81, 91, 85, 87, 74, 66, 66, 72],
      },
      {
        slug: 'mcmanaman', name: '스티브 맥마나만', pos: 'MF', main: ['RM', 'CM'], sec: ['LM'], ovr: 83,
        nat: '잉글랜드', code: 'GB-ENG', sta: 90, styles: ['classic_winger', 'box_to_box'],
        note: 'UCL 4강 바르사 원정에서 쐐기골을 넣은 조커',
        f: [80, 85, 86, 88, 70, 68, 74, 82],
      },
      {
        slug: 'savio', name: '사비우', pos: 'FW', main: ['LW', 'LM'], ovr: 81,
        nat: '브라질', code: 'BR', sta: 84, styles: ['classic_winger', 'inverted_winger'],
        note: '왼발 드리블로 측면 흐름을 바꾼 브라질 윙어',
        f: [78, 80, 84, 87, 62, 48, 64, 86],
      },
    ]),
  },

  // =========================================================================
  // 24. 94-95 AFC 아약스 (3-3-3-1 · 점유율 · 루이 판 할 · 리그+UCL 무패 더블)
  // Slots: [GK, LCB, CB, RCB, LWB(LM/LB), CDM(CM), RWB(RM/RB), LAM(CAM/LW/LM), CAM(CM), RAM(CAM/RW/RM), ST]
  // =========================================================================
  'hist-9495-ajax': {
    starters: buildSquad('hist-9495-ajax', '94-95 AFC 아약스', 'bundesliga', [
      {
        slug: 'vandersar', name: '에드윈 판 데르 사르', pos: 'GK', main: ['GK'], ovr: 87,
        nat: '네덜란드', code: 'NL', sta: 84, styles: ['sweeper_keeper', 'shot_stopper'],
        note: 'UCL 11경기 4실점·8클린시트, 패스를 함께 돌린 골키퍼',
        f: [38, 85, 68, 66, 82, 82, 84, 60], gk: [89, 89, 90, 89, 92],
      },
      {
        slug: 'f_deboer', name: '프랑크 더 부르', pos: 'DF', main: ['CB', 'LB'], ovr: 89,
        nat: '네덜란드', code: 'NL', sta: 90, styles: ['ball_playing_cb', 'stopper_cb'],
        note: '스리백 왼쪽에서 멀리 뿌리는 왼발 롱패스',
        f: [76, 92, 88, 82, 88, 92, 80, 66],
      },
      {
        slug: 'blind', name: '다니 블린트', pos: 'DF', main: ['CB'], sec: ['RB', 'CDM'], ovr: 86,
        nat: '네덜란드', code: 'NL', sta: 88, styles: ['ball_playing_cb', 'stopper_cb'],
        note: '어린 팀의 라인을 잡아 준 베테랑 주장',
        f: [66, 88, 78, 81, 87, 93, 80, 66],
      },
      {
        slug: 'reiziger', name: '미하얼 레이지허르', pos: 'DF', main: ['CB', 'RB'], ovr: 83,
        nat: '네덜란드', code: 'NL', sta: 92, styles: ['stopper_cb', 'attacking_wingback'],
        note: '오른쪽 뒷공간에 바짝 붙어 따라간 발 빠른 수비수',
        f: [60, 81, 81, 80, 79, 89, 84, 84],
      },
      {
        slug: 'davids', name: '에드가 다비즈', pos: 'MF', main: ['LM', 'CM', 'LWB'], sec: ['CDM'], ovr: 88,
        nat: '네덜란드', code: 'NL', sta: 96, styles: ['ball_winner', 'box_to_box'],
        note: '왼쪽 중원에서 물고 늘어진 ‘핏불’',
        f: [80, 87, 83, 92, 74, 90, 84, 84],
      },
      {
        slug: 'rijkaard', name: '프랑크 레이카르트', pos: 'MF', main: ['CDM', 'CM'], sec: ['CB'], ovr: 90,
        nat: '네덜란드', code: 'NL', sta: 89, styles: ['deep_playmaker', 'ball_winner'],
        note: '결승전에서 클라위버르트의 결승골을 도운 베테랑',
        f: [80, 91, 80, 86, 90, 92, 88, 77],
      },
      {
        slug: 'seedorf', name: '클라렌스 세이도르프', pos: 'MF', main: ['RM', 'CM', 'RWB'], sec: ['CAM'], ovr: 86,
        nat: '네덜란드', code: 'NL', sta: 92, styles: ['box_to_box', 'deep_playmaker'],
        note: '열아홉에 첫 빅이어를 든, 몸싸움도 되는 미드필더',
        f: [83, 89, 85, 90, 78, 83, 87, 80],
      },
      {
        slug: 'overmars', name: '마르크 오베르마르스', pos: 'FW', main: ['LW', 'LM', 'CAM'], ovr: 87,
        nat: '네덜란드', code: 'NL', sta: 91, styles: ['classic_winger', 'line_breaker'],
        note: '왼쪽에서 양발로 치고 나가 밀란 수비를 흔든 윙어',
        f: [85, 84, 90, 93, 62, 54, 70, 95],
      },
      {
        slug: 'litmanen', name: '야리 리트마넨', pos: 'MF', main: ['CAM'], sec: ['ST'], ovr: 89,
        nat: '핀란드', code: 'FI', sta: 88, styles: ['playmaker_10', 'complete_forward'],
        note: '공식전 27골, UCL 6골, 발롱도르 3위에 오른 10번',
        f: [91, 93, 86, 92, 78, 58, 72, 72],
      },
      {
        slug: 'finidi', name: '피니디 조지', pos: 'FW', main: ['RW', 'RM', 'CAM'], ovr: 84,
        nat: '나이지리아', code: 'NG', sta: 91, styles: ['classic_winger', 'line_breaker'],
        note: '4강 바이에른전 중거리골, 오른쪽 끝에서 올리는 크로스',
        f: [83, 84, 90, 88, 76, 62, 80, 88],
      },
      {
        slug: 'kluivert', name: '파트릭 클라위버르트', pos: 'FW', main: ['ST'], ovr: 86,
        nat: '네덜란드', code: 'NL', sta: 89, styles: ['complete_forward', 'poacher'],
        note: '열여덟에 리그 18골 팀 최다 득점, UCL 결승 85분 결승골',
        f: [90, 83, 76, 88, 91, 48, 84, 80],
      },
    ]),
    bench: buildSquad('hist-9495-ajax', '94-95 AFC 아약스', 'bundesliga', [
      {
        slug: 'grim', name: '프레드 그림', pos: 'GK', main: ['GK'], ovr: 77,
        nat: '네덜란드', code: 'NL', sta: 75, styles: ['shot_stopper'],
        note: '판 데르 사르 뒤에서 기다린 백업 골키퍼',
        f: [30, 66, 54, 52, 70, 70, 74, 54], gk: [77, 77, 78, 72, 78],
      },
      {
        slug: 'bogarde', name: '빈스턴 보가르더', pos: 'DF', main: ['CB', 'LB'], ovr: 81,
        nat: '네덜란드', code: 'NL', sta: 87, styles: ['stopper_cb'],
        note: '센터백과 왼쪽을 번갈아 메운 힘 좋은 수비수',
        f: [58, 75, 74, 76, 84, 86, 86, 68],
      },
      {
        slug: 'r_deboer', name: '로날트 더 부르', pos: 'MF', main: ['CM', 'RW', 'ST'], sec: ['CAM'], ovr: 86,
        nat: '네덜란드', code: 'NL', sta: 90, styles: ['complete_forward', 'box_to_box'],
        note: '결승전 선발, 공격과 중원 어디든 들어간 프랑크의 쌍둥이',
        f: [84, 88, 84, 89, 80, 77, 78, 72],
      },
      {
        slug: 'oulida', name: '타릭 울리다', pos: 'MF', main: ['CM', 'CAM'], ovr: 79,
        nat: '네덜란드', code: 'NL', sta: 84, styles: ['playmaker_10'],
        note: 'AEK 아테네전 멀티골을 넣은 아약스 유스 출신',
        f: [76, 82, 78, 84, 64, 68, 66, 72],
      },
      {
        slug: 'kanu', name: '은완코 카누', pos: 'FW', main: ['ST'], sec: ['CAM'], ovr: 84,
        nat: '나이지리아', code: 'NG', sta: 84, styles: ['complete_forward', 'playmaker_10'],
        note: '197cm에 발재간까지 갖춘 결승전 교체 공격수',
        f: [85, 83, 74, 90, 88, 46, 82, 76],
      },
      {
        slug: 'van_vossen', name: '페테르 판 포선', pos: 'FW', main: ['RW', 'LW', 'ST'], ovr: 80,
        nat: '네덜란드', code: 'NL', sta: 85, styles: ['classic_winger', 'line_breaker'],
        note: '무패 시즌, 측면에 들어가 빠르게 찌른 교체 공격수',
        f: [80, 76, 81, 84, 68, 50, 70, 86],
      },
    ]),
  },
};
