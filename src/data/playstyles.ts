import type { TacticId } from '../types/league';
import type { PlaystyleId } from '../types/player';

export interface PlaystyleMeta {
  id: PlaystyleId;
  name: string;
  shortName: string;
  description: string;
  bestTactics: TacticId[];
  roleGroup: 'finisher' | 'creator' | 'runner' | 'destroyer' | 'defender' | 'keeper';
}

export const PLAYSTYLES: Record<PlaystyleId, PlaystyleMeta> = {
  line_breaker: {
    id: 'line_breaker',
    name: '라인브레이커',
    shortName: '침투형',
    description: '수비수 어깨에 붙어 있다 패스에 맞춰 뛰는 공격수',
    bestTactics: ['counter', 'gegenpressing', 'wingplay'],
    roleGroup: 'runner',
  },
  complete_forward: {
    id: 'complete_forward',
    name: '완성형 스트라이커',
    shortName: '완성형 FW',
    description: '헤더도 연계도 마무리도 되는 9번',
    bestTactics: ['possession', 'wingplay', 'balanced', 'counter'],
    roleGroup: 'finisher',
  },
  poacher: {
    id: 'poacher',
    name: '박스 포처',
    shortName: '포처',
    description: '페널티 박스 안에서 자리를 잡고 한 번에 끝내는 골게터',
    bestTactics: ['wingplay', 'counter', 'balanced'],
    roleGroup: 'finisher',
  },
  inverted_winger: {
    id: 'inverted_winger',
    name: '인버티드 크랙',
    shortName: '크랙',
    description: '주발을 안쪽에 두고 뛰며 슈팅 각을 만드는 윙어',
    bestTactics: ['possession', 'gegenpressing', 'wingplay'],
    roleGroup: 'creator',
  },
  classic_winger: {
    id: 'classic_winger',
    name: '클래식 윙어',
    shortName: '측면돌파',
    description: '터치라인을 타고 달려 일찍 크로스를 올리는 윙어',
    bestTactics: ['wingplay', 'counter'],
    roleGroup: 'runner',
  },
  playmaker_10: {
    id: 'playmaker_10',
    name: '창의적 플레이메이커',
    shortName: '찬스메이커',
    description: '패스 한 번으로 골 기회를 만드는 10번',
    bestTactics: ['possession', 'balanced', 'gegenpressing'],
    roleGroup: 'creator',
  },
  box_to_box: {
    id: 'box_to_box',
    name: '박스투박스',
    shortName: 'B2B',
    description: '많이 뛰어 수비도 공격도 거드는 미드필더',
    bestTactics: ['gegenpressing', 'balanced', 'counter'],
    roleGroup: 'runner',
  },
  deep_playmaker: {
    id: 'deep_playmaker',
    name: '딥라잉 플레이메이커',
    shortName: '후방조율',
    description: '중원 맨 뒤에서 공을 자주 만지며 나눠 주는 선수',
    bestTactics: ['possession', 'balanced'],
    roleGroup: 'creator',
  },
  ball_winner: {
    id: 'ball_winner',
    name: '볼위닝 미드필더',
    shortName: '볼위너',
    description: '빼앗긴 공을 빨리 되찾아 오는 미드필더',
    bestTactics: ['gegenpressing', 'counter', 'balanced'],
    roleGroup: 'destroyer',
  },
  attacking_wingback: {
    id: 'attacking_wingback',
    name: '공격형 윙백',
    shortName: '오버래핑',
    description: '윙어 바깥으로 돌아 뛰며 공격에 한 명을 더하는 풀백·윙백',
    bestTactics: ['wingplay', 'gegenpressing', 'possession'],
    roleGroup: 'runner',
  },
  ball_playing_cb: {
    id: 'ball_playing_cb',
    name: '볼플레잉 수비수',
    shortName: '빌드업 CB',
    description: '골키퍼에게 공을 받아 공격을 시작하는 수비수',
    bestTactics: ['possession', 'gegenpressing', 'balanced'],
    roleGroup: 'defender',
  },
  stopper_cb: {
    id: 'stopper_cb',
    name: '파이터형 수비수',
    shortName: '파이터 CB',
    description: '슈팅 앞에 몸을 던지고 위험하면 일단 걷어 내는 센터백',
    bestTactics: ['counter', 'balanced', 'wingplay'],
    roleGroup: 'defender',
  },
  sweeper_keeper: {
    id: 'sweeper_keeper',
    name: '스위퍼 키퍼',
    shortName: '스위퍼 GK',
    description: '수비 뒤로 넘어온 공을 박스 밖까지 나와 처리하는 골키퍼',
    bestTactics: ['possession', 'gegenpressing'],
    roleGroup: 'keeper',
  },
  shot_stopper: {
    id: 'shot_stopper',
    name: '선방형 키퍼',
    shortName: '슈퍼세이브',
    description: '가까운 거리의 슈팅을 잘 막는 골키퍼',
    bestTactics: ['counter', 'balanced', 'wingplay'],
    roleGroup: 'keeper',
  },
};

export function doesPlaystyleFitTactic(
  playstyles: PlaystyleId[],
  tactic: TacticId,
): boolean {
  if (tactic === 'balanced') {
    return playstyles.some((ps) => PLAYSTYLES[ps]?.bestTactics.includes('balanced'));
  }
  return playstyles.some((ps) => PLAYSTYLES[ps]?.bestTactics.includes(tactic));
}
