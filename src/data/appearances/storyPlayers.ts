import type { PlayerAppearance } from '../../types/appearance';

/** Everything but the height: that one also feeds the attributes, so a story player keeps the one he has. */
export type StoryPlayerLook = Omit<PlayerAppearance, 'height'>;

function look(
  skin: PlayerAppearance['skin'],
  hairStyle: PlayerAppearance['hairStyle'],
  hairColor: PlayerAppearance['hairColor'],
  eyeStyle: PlayerAppearance['eyeStyle'] = 'normal',
): StoryPlayerLook {
  return { skin, hairStyle, hairColor, eyeStyle, beardStyle: 'none' };
}

/**
 * The players the story chapters show by name. A string is the same man's entry in the player database;
 * the others carry the look his chapter card always had. Card, match and phone all read it from here.
 */
export const STORY_PLAYER_LOOK_MAP: Readonly<Record<string, string | StoryPlayerLook>> = {
  // 15-16 레스터
  s1516_lei_1516_mahrez: look(3, 'short_neat', 'black'), // 리야드 마레즈
  s1516_lei_1516_vardy: look(1, 'short_neat', 'dark_brown', 'sharp'), // 제이미 바디
  s1516_lei_1516_kante: 'cls-10s-cdm-02', // 은골로 캉테
  s1516_lei_1516_schmeichel: look(1, 'short_neat', 'blonde'), // 카스페르 슈마이켈
  s1516_lei_1516_morgan: look(6, 'buzz', 'black'), // 웨스 모건

  // 07-08 맨유
  s0708_mun_0708_ronaldo: 'leg-fw-02', // 크리스티아누 호날두
  s0708_mun_0708_park: 'leg-mf-09', // 박지성
  s0708_mun_0708_rooney: 'cls-00s-st-03', // 웨인 루니
  s0708_mun_0708_evra: look(6, 'buzz', 'black'), // 파트리스 에브라
  s0708_mun_0708_vandersar: 'cls-90s-gk-02', // 에드윈 판 데르 사르

  // 18-19 토트넘
  s1819_tot_1819_alli: look(4, 'short_neat', 'black'), // 델레 알리
  s1819_tot_1819_eriksen: look(1, 'short_neat', 'blonde'), // 크리스티안 에릭센
  s1819_tot_1819_son: 'leg-fw-09', // 손흥민
  s1819_tot_1819_kane: 'act-002', // 해리 케인
  s1819_tot_1819_lloris: look(1, 'short_neat', 'dark_brown'), // 위고 요리스

  // 03-04 아스널
  s0304_ars_0304_pires: look(2, 'long_flow', 'dark_brown'), // 로베르 피레스
  s0304_ars_0304_henry: 'leg-fw-05', // 티에리 앙리
  s0304_ars_0304_bergkamp: 'cls-90s-cam-02', // 데니스 베르캄프
  s0304_ars_0304_campbell: look(6, 'buzz', 'black'), // 솔 캠벨
  s0304_ars_0304_vieira: 'leg-mf-07', // 패트릭 비에이라
  s0304_ars_0304_cole_a: 'cls-00s-lb-01', // 애슐리 콜

  // 13-14 아틀레티코
  s1314_atm_1314_godin: 'cls-10s-cb-04', // 디에고 고딘
  s1314_atm_1314_koke: 'act-517', // 코케
  s1314_atm_1314_costa: look(3, 'short_neat', 'black', 'sharp'), // 디에고 코스타
  s1314_atm_1314_courtois: 'act-010', // 티보 쿠르투아
  s1314_atm_1314_gabi: look(3, 'short_neat', 'black'), // 가비 (바르셀로나의 가비와 다른 사람)

  // 23-24 레버쿠젠
  s2324_lev_2324_grimaldo: 'act-046', // 알렉스 그리말도
  s2324_lev_2324_wirtz: 'act-020', // 플로리안 비르츠
  s2324_lev_2324_boniface: 'act-252', // 빅터 보니페이스
  s2324_lev_2324_xhaka: 'act-142', // 그라니트 자카
  s2324_lev_2324_tah: 'act-064', // 요나탄 타

  // 09-10 인테르
  s0910_int_0910_sneijder: look(1, 'buzz', 'dark_brown'), // 베슬리 스네이더르
  s0910_int_0910_milito: look(2, 'short_neat', 'dark_brown'), // 디에고 밀리토
  s0910_int_0910_etoo: look(6, 'buzz', 'black'), // 사뮈엘 에투
  s0910_int_0910_juliocesar: look(3, 'short_neat', 'dark_brown'), // 줄리우 세자르
  s0910_int_0910_zanetti: 'cls-00s-rb-01', // 하비에르 사네티
  s0910_int_0910_lucio: look(3, 'buzz', 'dark_brown'), // 루시우
};
