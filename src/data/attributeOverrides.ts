import type { PlayerAttributes } from '../types/player';

/**
 * Curated real-football sub-attribute profiles for 5-league stars and classic icons.
 * - Strongly differentiates real physicality/speed archetypes:
 *   e.g. technical pivots/registas (Busquets, Xavi, Pirlo, Kroos, Pedri, Vitinha, Modric,
 *   David Silva, Scholes, Ozil) excel in PAS/DRI/DEF-IQ with realistic lower PHY,
 *   while physical/athletic titans (Van Dijk, Drogba, Yaya Toure, Vieira, Gullit, Stam,
 *   Vidic, Haaland, Mbappe, Bale, Rice, Caicedo, Valverde) tower in PHY/AER.
 */
export const CURATED_ATTRIBUTE_OVERRIDES: Record<string, PlayerAttributes> = {
  // ============================================================================
  // ACTIVE SUPERSTARS & ARCHETYPE BENCHMARKS
  // ============================================================================
  // 라민 야말 (RW, OVR 92) - 크랙 & 찬스메이커 윙어: 최상위 드리블·패스·크로스 + 정교한 감아차기
  'act-004': { sho: 87, pas: 94, cro: 93, dri: 97, aer: 54, def: 51, pac: 87, phy: 62 },
  // 킬리안 음바페 (ST/LW, OVR 92) - 폭발적 스피드·라인브레이킹·결정력
  'act-001': { sho: 97, pas: 85, cro: 79, dri: 97, aer: 76, def: 46, pac: 96, phy: 78 },
  // 해리 케인 (ST, OVR 91) - 완성형 9번: 최고 결정력·헤더 + 2선급 롱패스·스루패스 연계력 (스피드 현실화)
  'act-002': { sho: 97, pas: 92, cro: 82, dri: 86, aer: 93, def: 56, pac: 62, phy: 85 },
  // 엘링 홀란 (ST, OVR 91) - 괴물 타겟/포처 9번: 압도적 골 결정력·공중볼·피지컬
  'act-006': { sho: 97, pas: 74, cro: 58, dri: 81, aer: 96, def: 50, pac: 87, phy: 90 },
  // 마이클 올리세 (RW/CAM, OVR 91) - 왼발 감아차기 크로스·스루패스·드리블·컷인 슈팅
  'act-017': { sho: 88, pas: 94, cro: 95, dri: 94, aer: 57, def: 55, pac: 84, phy: 65 },
  // 로드리 (CDM/CM, OVR 90) - 중원 지배자: 탈압박·패스·수비 지능·체격
  'act-003': { sho: 82, pas: 95, cro: 81, dri: 87, aer: 87, def: 92, pac: 62, phy: 79 },
  // 페드리 (CDM/CM, OVR 90) - 천재 플레이메이커: 시야·스루패스·탈압박 (피지컬·공중볼 현실화)
  'act-022': { sho: 78, pas: 96, cro: 86, dri: 95, aer: 58, def: 81, pac: 76, phy: 73 },
  // 주드 벨링엄 (CAM/CM, OVR 90) - 박스 침투 클러치 미드필더·강한 피지컬
  'act-008': { sho: 89, pas: 91, cro: 82, dri: 91, aer: 85, def: 80, pac: 79, phy: 82 },
  // 비티냐 (CM/CDM, OVR 90) - 후방 빌드업·전진 드리블·템포 조절 (피지컬 현실화)
  'act-007': { sho: 85, pas: 96, cro: 90, dri: 95, aer: 59, def: 84, pac: 72, phy: 66 },
  // 우스만 뎀벨레 (RW/ST, OVR 90) - 양발 크랙 드리블러 & 크로스·슈팅
  'act-005': { sho: 85, pas: 87, cro: 90, dri: 95, aer: 58, def: 48, pac: 90, phy: 71 },
  // 데클런 라이스 (CDM/CM, OVR 90) - 중원 장악·세트피스 킥·압도적 활동량·피지컬
  'act-011': { sho: 79, pas: 90, cro: 88, dri: 84, aer: 88, def: 94, pac: 73, phy: 80 },
  // 윌리엄 살리바 (CB, OVR 89) - 침착한 대인 수비·스피드·빌드업
  'act-014': { sho: 54, pas: 83, cro: 61, dri: 76, aer: 89, def: 92, pac: 78, phy: 82 },
  // 가브리엘 마갈량이스 (CB, OVR 89) - 세트피스 헤더 폭격기 & 철벽 스토퍼
  'act-015': { sho: 63, pas: 76, cro: 57, dri: 70, aer: 94, def: 92, pac: 64, phy: 84 },
  // 부카요 사카 (RW/CAM, OVR 89) - 정교한 크로스·컷백·인사이드 슛
  'act-027': { sho: 86, pas: 88, cro: 91, dri: 90, aer: 63, def: 63, pac: 80, phy: 73 },
  // 비니시우스 주니오르 (LW/ST, OVR 89) - 폭발적 측면 1대1 돌파·스피드
  'act-016': { sho: 87, pas: 83, cro: 83, dri: 95, aer: 61, def: 46, pac: 93, phy: 70 },
  // 흐비차 크바라츠헬리아 (LW/RW, OVR 89) - 변칙 드리블·컷인 슈팅·창조적 패스
  'act-009': { sho: 86, pas: 87, cro: 87, dri: 94, aer: 65, def: 55, pac: 86, phy: 80 },
  // 아슈라프 하키미 (RB, OVR 89) - 초고속 오버래핑 윙백
  'act-012': { sho: 79, pas: 85, cro: 91, dri: 88, aer: 74, def: 86, pac: 92, phy: 78 },
  // 하피냐 (LW/ST, OVR 89) - 침투·왼발 크로스·중거리·강한 압박 활동량
  'act-028': { sho: 89, pas: 87, cro: 91, dri: 89, aer: 68, def: 64, pac: 92, phy: 73 },
  // 자말 무시알라 (CAM/LW, OVR 88) - 좁은 공간 환상 드리블 & 침투 마무리
  'act-021': { sho: 85, pas: 88, cro: 82, dri: 95, aer: 60, def: 63, pac: 80, phy: 67 },
  // 콜 팔머 (CAM/RW, OVR 88) - 냉철한 피니시·스루패스·PK 스페셜리스트
  'act-0023': { sho: 89, pas: 91, cro: 88, dri: 89, aer: 64, def: 55, pac: 76, phy: 64 },
  // 페데리코 발베르데 (CM/RB/RW, OVR 88) - 대포알 중거리 슛 & 무한 동력 피지컬 엔진
  'act-023': { sho: 87, pas: 88, cro: 85, dri: 85, aer: 79, def: 86, pac: 90, phy: 82 },
  // 훌리안 알바레스 (ST, OVR 88) - 전방위 압박·연계·중거리·세트피스
  'act-037': { sho: 91, pas: 86, cro: 84, dri: 88, aer: 78, def: 64, pac: 87, phy: 78 },
  // 누누 멘데스 (LB, OVR 88) - 폭발적 측면 돌파 & 크로스
  'act-013': { sho: 73, pas: 83, cro: 88, dri: 88, aer: 75, def: 85, pac: 94, phy: 79 },
  // 주앙 네베스 (CM/CDM, OVR 88) - 탈압박·태클·패스·왕성한 활동량
  'act-044': { sho: 77, pas: 91, cro: 83, dri: 89, aer: 74, def: 89, pac: 72, phy: 80 },
  // 라우타로 마르티네스 (ST, OVR 88) - 문전 포처 본능·헤더·전방 압박
  'act-018': { sho: 93, pas: 79, cro: 69, dri: 86, aer: 88, def: 57, pac: 80, phy: 74 },
  // 요슈아 키미히 (CDM/RB, OVR 88) - 정밀한 얼리 크로스·코너킥·롱패스 (스피드/피지컬 현실화)
  'act-0803': { sho: 77, pas: 95, cro: 94, dri: 85, aer: 71, def: 86, pac: 71, phy: 75 },
  // 브루노 페르난데스 (CAM/CDM, OVR 88) - 모험적 킬패스·얼리 크로스·중거리·PK
  'act-0031': { sho: 86, pas: 93, cro: 92, dri: 84, aer: 66, def: 70, pac: 66, phy: 67 },
  // 플로리안 비르츠 (CAM/LW, OVR 87) - 창의적 킬패스·하프스페이스 지배자
  'act-020': { sho: 84, pas: 92, cro: 86, dri: 92, aer: 58, def: 64, pac: 78, phy: 58 },
  // 알렉산데르 이사크 (ST, OVR 87) - 유연한 드리블과 정교한 피니시
  'act-0018': { sho: 91, pas: 80, cro: 72, dri: 89, aer: 84, def: 49, pac: 82, phy: 74 },
  // 버질 판 다이크 (CB, OVR 87) - 공중볼 지배자·대각선 롱패스 (35세 베테랑 피지컬 현실화)
  'act-025': { sho: 62, pas: 83, cro: 64, dri: 74, aer: 92, def: 89, pac: 70, phy: 85 },
  // 모이세스 카이세도 (CDM, OVR 87) - 강력한 대인 압박·태클·피지컬 볼위너
  'act-057': { sho: 71, pas: 85, cro: 76, dri: 80, aer: 83, def: 93, pac: 70, phy: 79 },
  // 알레산드로 바스토니 (CB, OVR 87) - 왼발 전진 빌드업 & 오버래핑 크로스 센터백
  'act-026': { sho: 61, pas: 88, cro: 82, dri: 79, aer: 87, def: 88, pac: 74, phy: 82 },
  // 니콜로 바렐라 (CM/CAM, OVR 87) - 공수 겸비 박스 투 박스 & 중거리 발리
  'act-032': { sho: 82, pas: 90, cro: 85, dri: 88, aer: 70, def: 85, pac: 77, phy: 66 },
  // 알렉산다르 파블로비치 (CDM, OVR 87) - 딥라잉 패스·조율 특화
  'act-109': { sho: 69, pas: 93, cro: 79, dri: 84, aer: 77, def: 86, pac: 68, phy: 78 },
  // 마르틴 외데고르 (CM/CAM, OVR 86) - 하프스페이스 스루패스·찬스메이킹 (피지컬 현실화)
  'act-024': { sho: 82, pas: 93, cro: 91, dri: 89, aer: 56, def: 73, pac: 65, phy: 60 },
  // 알렉시스 맥 알리스터 (CDM/CM, OVR 86) - 탈압박·패스·중거리·수비 지능 (피지컬 현실화)
  'act-042': { sho: 79, pas: 94, cro: 82, dri: 89, aer: 75, def: 88, pac: 62, phy: 73 },
  // 필 포든 (CAM/RW, OVR 86) - 퍼스트 터치·컷인 중거리 슛·하프스페이스 연계
  'act-048': { sho: 86, pas: 87, cro: 83, dri: 90, aer: 56, def: 58, pac: 78, phy: 50 },
  // 케빈 더 브라위너 (CAM/CM, OVR 85) - 패스 마스터: 택배 크로스·킬패스·중거리 (노쇠 스피드 반영)
  'act-050': { sho: 82, pas: 92, cro: 91, dri: 81, aer: 65, def: 64, pac: 59, phy: 68 },
  // 트렌트 알렉산더아놀드 (RB, OVR 85) - 택배 얼리 크로스·대각선 전환·프리킥
  'act-0269': { sho: 79, pas: 93, cro: 95, dri: 81, aer: 68, def: 78, pac: 76, phy: 70 },
  // 페데리코 디마르코 (LM/LW, OVR 86) - 명품 왼발 얼리 크로스 & 세트피스
  'act-047': { sho: 81, pas: 87, cro: 94, dri: 83, aer: 67, def: 79, pac: 81, phy: 72 },
  // 제레미 도쿠 (LW/CAM, OVR 84) - 폭발적 1대1 크랙 드리블러
  'act-120': { sho: 76, pas: 80, cro: 82, dri: 94, aer: 54, def: 47, pac: 91, phy: 75 },
  // 알폰소 데이비스 (LB/LW, OVR 86) - 초음속 오버래핑 & 드리블 돌파
  'act-085': { sho: 72, pas: 81, cro: 85, dri: 89, aer: 74, def: 82, pac: 95, phy: 79 },
  // 도미니크 소보슬라이 (CDM/CAM, OVR 86) - 레이저 중거리 슛·프리킥·강한 활동량
  'act-0013': { sho: 81, pas: 89, cro: 82, dri: 90, aer: 65, def: 78, pac: 82, phy: 71 },
  // 알레한드로 그리말도 (LWB/LB, OVR 85) - 프리킥·크로스·인사이드 연계
  'act-046': { sho: 81, pas: 88, cro: 92, dri: 84, aer: 65, def: 79, pac: 73, phy: 60 },
  // 마르쿠스 튀람 (ST, OVR 86) - 피지컬·스피드·헤더 겸비 스트라이커
  'act-0518': { sho: 87, pas: 78, cro: 73, dri: 84, aer: 87, def: 55, pac: 86, phy: 81 },
  // 세루 기라시 (ST, OVR 86) - 타겟형 피니셔 & 제공권
  'act-102': { sho: 90, pas: 76, cro: 62, dri: 80, aer: 90, def: 50, pac: 72, phy: 84 },

  // 마리오 괴체 (CAM/CM, OVR 76) - 2026-27 프로필 감사·교정 동기화
  'act-735': { sho: 71, pas: 81, cro: 75, dri: 77, aer: 52, def: 52, pac: 52, phy: 64 },
  // 니코 오라일리 (LB/LWB/CDM, OVR 83) - 2026-27 프로필 감사·교정 동기화
  'act-552': { sho: 70, pas: 79, cro: 82, dri: 81, aer: 72, def: 84, pac: 83, phy: 81 },
  // 매트 오라일리 (CM/CAM, OVR 79) - 2026-27 프로필 감사·교정 동기화
  'act-0074': { sho: 76, pas: 83, cro: 77, dri: 79, aer: 66, def: 76, pac: 62, phy: 70 },
  // 하칸 찰하놀루 (CDM/CM, OVR 85) - 2026-27 프로필 감사·교정 동기화
  'act-0516': { sho: 82, pas: 89, cro: 87, dri: 84, aer: 70, def: 81, pac: 68, phy: 64 },

  // Active Elite Goalkeepers
  'act-019': {
    sho: 40, pas: 74, cro: 57, dri: 60, aer: 91, def: 90, pac: 60, phy: 74,
    gk: { div: 91, han: 87, ref: 92, kic: 76, pos: 89 },
  },
  'act-010': {
    sho: 40, pas: 76, cro: 59, dri: 62, aer: 92, def: 90, pac: 61, phy: 69,
    gk: { div: 90, han: 90, ref: 91, kic: 78, pos: 90 },
  },
  'act-072': {
    sho: 40, pas: 86, cro: 73, dri: 72, aer: 87, def: 88, pac: 69, phy: 50,
    gk: { div: 88, han: 87, ref: 89, kic: 90, pos: 88 },
  },
  'act-030': {
    sho: 41, pas: 85, cro: 71, dri: 72, aer: 88, def: 88, pac: 63, phy: 78,
    gk: { div: 88, han: 88, ref: 89, kic: 88, pos: 89 },
  },
  'act-038': {
    sho: 40, pas: 74, cro: 57, dri: 58, aer: 89, def: 88, pac: 62, phy: 76,
    gk: { div: 88, han: 90, ref: 88, kic: 75, pos: 90 },
  },

  // ============================================================================
  // CLASSIC ICONS BY ID (Primary Era Classics)
  // ============================================================================
  'leg-gk-01': { sho: 40, pas: 83, cro: 69, dri: 71, aer: 95, def: 95, pac: 62, phy: 86, gk: { div: 95, han: 93, ref: 95, kic: 86, pos: 94 } }, // 야신
  'leg-gk-02': { sho: 40, pas: 79, cro: 64, dri: 67, aer: 95, def: 95, pac: 62, phy: 86, gk: { div: 93, han: 94, ref: 93, kic: 82, pos: 96 } }, // 부폰
  'leg-gk-03': { sho: 40, pas: 81, cro: 66, dri: 69, aer: 91, def: 93, pac: 66, phy: 74, gk: { div: 94, han: 90, ref: 96, kic: 83, pos: 91 } }, // 카시야스
  'leg-df-01': { sho: 82, pas: 96, cro: 84, dri: 91, aer: 91, def: 97, pac: 82, phy: 84 }, // 프란츠 베켄바워
  'leg-df-02': { sho: 70, pas: 90, cro: 89, dri: 87, aer: 93, def: 98, pac: 84, phy: 86 }, // 파올로 말디니
  'leg-df-03': { sho: 65, pas: 89, cro: 74, dri: 83, aer: 92, def: 98, pac: 80, phy: 84 }, // 프랑코 바레시
  'leg-df-04': { sho: 58, pas: 83, cro: 68, dri: 80, aer: 93, def: 96, pac: 80, phy: 85 }, // 알레산드로 네스타
  'leg-df-05': { sho: 78, pas: 85, cro: 78, dri: 80, aer: 96, def: 93, pac: 81, phy: 87 }, // 세르히오 라모스
  'leg-df-06': { sho: 90, pas: 86, cro: 94, dri: 89, aer: 74, def: 88, pac: 95, phy: 86 }, // 호베르투 카를루스
  'leg-df-07': { sho: 76, pas: 88, cro: 93, dri: 89, aer: 78, def: 90, pac: 92, phy: 85 }, // 카푸
  'leg-df-08': { sho: 70, pas: 93, cro: 92, dri: 89, aer: 66, def: 95, pac: 82, phy: 68 }, // 필립 람
  'leg-df-09': { sho: 60, pas: 78, cro: 70, dri: 74, aer: 93, def: 94, pac: 78, phy: 90 }, // 카를레스 푸욜
  'leg-mf-01': { sho: 95, pas: 97, cro: 91, dri: 99, aer: 66, def: 50, pac: 91, phy: 75 }, // 디에고 마라도나
  'leg-mf-02': { sho: 92, pas: 96, cro: 89, dri: 98, aer: 75, def: 62, pac: 92, phy: 72 }, // 요한 크루이프
  'leg-mf-03': { sho: 89, pas: 97, cro: 90, dri: 98, aer: 83, def: 71, pac: 80, phy: 85 }, // 지네딘 지단
  'leg-mf-04': { sho: 91, pas: 93, cro: 85, dri: 89, aer: 86, def: 94, pac: 84, phy: 88 }, // 로타어 마테우스
  'leg-mf-05': { sho: 78, pas: 99, cro: 93, dri: 96, aer: 60, def: 79, pac: 72, phy: 64 }, // 사비 에르난데스
  'leg-mf-06': { sho: 82, pas: 98, cro: 90, dri: 99, aer: 58, def: 73, pac: 79, phy: 63 }, // 안드레스 이니에스타
  'leg-mf-07': { sho: 80, pas: 88, cro: 76, dri: 86, aer: 93, def: 94, pac: 81, phy: 92 }, // 파트리크 비에이라
  'leg-mf-08': { sho: 85, pas: 99, cro: 98, dri: 92, aer: 64, def: 77, pac: 62, phy: 66 }, // 안드레아 피를로
  'leg-mf-09': { sho: 80, pas: 86, cro: 85, dri: 86, aer: 75, def: 87, pac: 83, phy: 80 }, // 박지성
  'leg-fw-01': { sho: 98, pas: 98, cro: 94, dri: 99, aer: 70, def: 44, pac: 91, phy: 68 }, // 리오넬 메시
  'leg-fw-02': { sho: 99, pas: 88, cro: 89, dri: 96, aer: 98, def: 47, pac: 95, phy: 86 }, // 크리스티아누 호날두
  'leg-fw-03': { sho: 98, pas: 93, cro: 86, dri: 98, aer: 93, def: 56, pac: 95, phy: 77 }, // 펠레
  'leg-fw-04': { sho: 99, pas: 85, cro: 77, dri: 98, aer: 85, def: 45, pac: 97, phy: 82 }, // 호나우두 (R9)
  'leg-fw-05': { sho: 97, pas: 89, cro: 85, dri: 96, aer: 81, def: 49, pac: 96, phy: 81 }, // 티에리 앙리
  'leg-fw-06': { sho: 90, pas: 95, cro: 91, dri: 99, aer: 70, def: 46, pac: 91, phy: 80 }, // 호나우지뉴
  'leg-fw-07': { sho: 88, pas: 86, cro: 93, dri: 98, aer: 65, def: 45, pac: 93, phy: 62 }, // 가린샤
  'leg-fw-08': { sho: 91, pas: 82, cro: 85, dri: 89, aer: 86, def: 56, pac: 93, phy: 88 }, // 차범근
  'leg-fw-09': { sho: 93, pas: 83, cro: 85, dri: 89, aer: 72, def: 50, pac: 91, phy: 72 }, // 손흥민
  'leg-fw-10': { sho: 97, pas: 84, cro: 75, dri: 88, aer: 94, def: 50, pac: 80, phy: 86 }, // 로베르트 레반도프스키
  'leg-fw-11': { sho: 95, pas: 92, cro: 82, dri: 93, aer: 88, def: 50, pac: 80, phy: 80 }, // 카림 벤제마
  'leg-fw-12': { sho: 97, pas: 88, cro: 82, dri: 92, aer: 87, def: 54, pac: 82, phy: 85 }, // 루이스 수아레스
  'cls-10s-cdm-01': { sho: 65, pas: 97, cro: 80, dri: 90, aer: 80, def: 95, pac: 52, phy: 75 }, // 10s 세르히오 부스케츠
  'cls-10s-cb-01': { sho: 64, pas: 86, cro: 70, dri: 76, aer: 96, def: 95, pac: 80, phy: 90 }, // 10s 버질 판 다이크
  'cls-10s-cm-01': { sho: 83, pas: 98, cro: 94, dri: 96, aer: 62, def: 83, pac: 78, phy: 69 }, // 10s 루카 모드리치
  'cls-10s-cm-02': { sho: 85, pas: 99, cro: 97, dri: 89, aer: 68, def: 81, pac: 56, phy: 70 }, // 10s 토니 크로스
  'cls-10s-cam-01': { sho: 89, pas: 98, cro: 97, dri: 88, aer: 68, def: 69, pac: 77, phy: 78 }, // 10s 케빈 더 브라위너
  'cls-10s-cam-02': { sho: 80, pas: 96, cro: 88, dri: 95, aer: 54, def: 58, pac: 70, phy: 58 }, // 10s 다비드 실바
  'cls-10s-cdm-02': { sho: 71, pas: 87, cro: 75, dri: 87, aer: 70, def: 97, pac: 82, phy: 84 }, // 10s 은골로 캉테
  'cls-10s-cb-03': { sho: 64, pas: 88, cro: 70, dri: 76, aer: 92, def: 91, pac: 64, phy: 83 }, // 10s 제라르 피케
  'cls-10s-rw-03': { sho: 92, pas: 83, cro: 89, dri: 90, aer: 87, def: 60, pac: 95, phy: 84 }, // 10s 가레스 베일
  'cls-00s-st-02': { sho: 93, pas: 79, cro: 74, dri: 82, aer: 96, def: 54, pac: 84, phy: 93 }, // 00s 디디에 드로그바
  'cls-00s-cm-03': { sho: 91, pas: 98, cro: 93, dri: 88, aer: 69, def: 77, pac: 70, phy: 76 }, // 00s 폴 스콜스
  'cls-00s-rw-01': { sho: 86, pas: 96, cro: 99, dri: 82, aer: 70, def: 72, pac: 76, phy: 75 }, // 00s 데이비드 베컴
  'cls-00s-cb-03': { sho: 60, pas: 72, cro: 58, dri: 67, aer: 96, def: 94, pac: 70, phy: 92 }, // 00s 네마냐 비디치
  'cls-90s-cb-04': { sho: 58, pas: 75, cro: 60, dri: 70, aer: 94, def: 93, pac: 75, phy: 93 }, // 90s 야프 스탐
  'cls-80s-mf-01': { sho: 91, pas: 91, cro: 86, dri: 92, aer: 95, def: 82, pac: 88, phy: 93 }, // 80s 뤼트 굴리트
};

/**
 * Curated classic profiles keyed by Korean player name so Era Best XI Dream Match
 * squads (which use `era60-*`..`era10-*` IDs) inherit authentic sub-attributes instead
 * of generic position averages (e.g. 10s Busquets PHY 76 vs 10s Van Dijk PHY 95).
 */
export const CURATED_CLASSIC_BY_NAME: Record<string, PlayerAttributes> = {
  // 10s & Shared Icons
  '세르히오 부스케츠': { sho: 65, pas: 97, cro: 80, dri: 90, aer: 80, def: 95, pac: 52, phy: 75 },
  '버질 판 다이크': { sho: 64, pas: 86, cro: 70, dri: 76, aer: 96, def: 95, pac: 80, phy: 90 },
  '야야 투레': { sho: 89, pas: 90, cro: 82, dri: 88, aer: 90, def: 84, pac: 82, phy: 92 },
  '메수트 외질': { sho: 81, pas: 97, cro: 92, dri: 93, aer: 58, def: 48, pac: 74, phy: 57 },
  '뱅상 콤파니': { sho: 64, pas: 82, cro: 66, dri: 74, aer: 93, def: 93, pac: 74, phy: 88 },
  '루카 모드리치': { sho: 83, pas: 98, cro: 94, dri: 96, aer: 62, def: 83, pac: 78, phy: 69 },
  '안드레스 이니에스타': { sho: 82, pas: 98, cro: 90, dri: 99, aer: 58, def: 73, pac: 79, phy: 63 },
  '토니 크로스': { sho: 85, pas: 99, cro: 97, dri: 89, aer: 68, def: 81, pac: 56, phy: 70 },
  '다비드 실바': { sho: 80, pas: 96, cro: 88, dri: 95, aer: 54, def: 58, pac: 70, phy: 58 },
  '케빈 더 브라위너': { sho: 89, pas: 98, cro: 97, dri: 88, aer: 68, def: 69, pac: 77, phy: 78 },
  '은골로 캉테': { sho: 71, pas: 87, cro: 75, dri: 87, aer: 70, def: 97, pac: 82, phy: 84 },
  '세르히오 라모스': { sho: 78, pas: 85, cro: 78, dri: 80, aer: 96, def: 93, pac: 81, phy: 87 },
  '마르셀루': { sho: 79, pas: 91, cro: 94, dri: 95, aer: 70, def: 86, pac: 84, phy: 77 },
  '다니 알베스': { sho: 80, pas: 91, cro: 94, dri: 92, aer: 72, def: 87, pac: 86, phy: 76 },
  '리오넬 메시': { sho: 98, pas: 98, cro: 94, dri: 99, aer: 70, def: 44, pac: 91, phy: 68 },
  '크리스티아누 호날두': { sho: 99, pas: 88, cro: 89, dri: 96, aer: 98, def: 47, pac: 95, phy: 86 },
  '로베르트 레반도프스키': { sho: 97, pas: 84, cro: 75, dri: 88, aer: 94, def: 50, pac: 80, phy: 86 },
  '루이스 수아레스': { sho: 97, pas: 88, cro: 82, dri: 92, aer: 87, def: 54, pac: 82, phy: 85 },
  '마누엘 노이어': { sho: 40, pas: 90, cro: 76, dri: 78, aer: 94, def: 94, pac: 70, phy: 88, gk: { div: 94, han: 92, ref: 95, kic: 95, pos: 94 } },
  '얀 오블락': { sho: 40, pas: 77, cro: 63, dri: 65, aer: 92, def: 93, pac: 60, phy: 82, gk: { div: 91, han: 93, ref: 92, kic: 78, pos: 93 } },

  // 00s Icons
  '사비 에르난데스': { sho: 78, pas: 99, cro: 93, dri: 96, aer: 60, def: 79, pac: 72, phy: 64 },
  '안드레아 피를로': { sho: 85, pas: 99, cro: 98, dri: 92, aer: 64, def: 77, pac: 62, phy: 66 },
  '지네딘 지단': { sho: 89, pas: 97, cro: 90, dri: 98, aer: 83, def: 71, pac: 80, phy: 85 },
  '파트리크 비에이라': { sho: 80, pas: 88, cro: 76, dri: 86, aer: 93, def: 94, pac: 81, phy: 92 },
  '디디에 드로그바': { sho: 93, pas: 79, cro: 74, dri: 82, aer: 96, def: 54, pac: 84, phy: 93 },
  '티에리 앙리': { sho: 97, pas: 89, cro: 85, dri: 96, aer: 81, def: 49, pac: 96, phy: 81 },
  '호나우지뉴': { sho: 90, pas: 95, cro: 91, dri: 99, aer: 70, def: 46, pac: 91, phy: 80 },
  '카카': { sho: 91, pas: 92, cro: 86, dri: 95, aer: 74, def: 54, pac: 92, phy: 80 },
  '필립 람': { sho: 70, pas: 93, cro: 92, dri: 89, aer: 66, def: 95, pac: 82, phy: 68 },
  '알레산드로 네스타': { sho: 58, pas: 83, cro: 68, dri: 80, aer: 93, def: 96, pac: 80, phy: 85 },
  '파비오 칸나바로': { sho: 54, pas: 76, cro: 65, dri: 74, aer: 94, def: 96, pac: 84, phy: 88 },
  '애슐리 콜': { sho: 68, pas: 86, cro: 90, dri: 88, aer: 73, def: 94, pac: 90, phy: 79 },
  '마이콩': { sho: 82, pas: 85, cro: 91, dri: 87, aer: 82, def: 88, pac: 88, phy: 88 },
  '미하엘 발락': { sho: 89, pas: 90, cro: 84, dri: 84, aer: 91, def: 84, pac: 75, phy: 87 },
  '뤼트 판 니스텔로이': { sho: 96, pas: 76, cro: 68, dri: 83, aer: 92, def: 45, pac: 79, phy: 82 },
  '잔루이지 부폰': { sho: 40, pas: 79, cro: 64, dri: 67, aer: 95, def: 95, pac: 62, phy: 86, gk: { div: 93, han: 94, ref: 93, kic: 82, pos: 96 } },
  '이케르 카시야스': { sho: 40, pas: 81, cro: 66, dri: 69, aer: 91, def: 93, pac: 66, phy: 74, gk: { div: 94, han: 90, ref: 96, kic: 83, pos: 91 } },
  '폴 스콜스': { sho: 91, pas: 98, cro: 93, dri: 88, aer: 69, def: 77, pac: 70, phy: 76 },
  '데이비드 베컴': { sho: 86, pas: 96, cro: 99, dri: 82, aer: 70, def: 72, pac: 76, phy: 75 },

  // 90s Icons
  '호나우두 (R9)': { sho: 99, pas: 85, cro: 77, dri: 98, aer: 85, def: 45, pac: 97, phy: 82 },
  '파올로 말디니': { sho: 70, pas: 90, cro: 89, dri: 87, aer: 93, def: 98, pac: 84, phy: 86 },
  '호베르투 카를루스': { sho: 90, pas: 86, cro: 94, dri: 89, aer: 74, def: 88, pac: 95, phy: 86 },
  '카푸': { sho: 76, pas: 88, cro: 93, dri: 89, aer: 78, def: 90, pac: 92, phy: 85 },
  '마티아스 잠머': { sho: 76, pas: 89, cro: 78, dri: 84, aer: 90, def: 94, pac: 76, phy: 82 },
  '페르난도 레돈도': { sho: 74, pas: 94, cro: 82, dri: 92, aer: 82, def: 91, pac: 72, phy: 78 },
  '로이 킨': { sho: 78, pas: 89, cro: 76, dri: 83, aer: 86, def: 94, pac: 77, phy: 90 },
  '라이언 긱스': { sho: 84, pas: 89, cro: 95, dri: 94, aer: 66, def: 58, pac: 92, phy: 70 },
  '로베르토 바조': { sho: 93, pas: 93, cro: 87, dri: 97, aer: 66, def: 46, pac: 84, phy: 66 },
  '루이스 피구': { sho: 88, pas: 92, cro: 95, dri: 95, aer: 73, def: 56, pac: 85, phy: 76 },
  '릴리앙 튀람': { sho: 68, pas: 84, cro: 85, dri: 83, aer: 90, def: 95, pac: 85, phy: 90 },
  '미카엘 라우드루프': { sho: 86, pas: 97, cro: 89, dri: 96, aer: 68, def: 52, pac: 84, phy: 65 },
  '흐리스토 스토이치코프': { sho: 94, pas: 86, cro: 85, dri: 93, aer: 78, def: 50, pac: 88, phy: 77 },
  '호마리우': { sho: 98, pas: 84, cro: 74, dri: 96, aer: 79, def: 43, pac: 90, phy: 70 },
  '페테르 슈마이켈': { sho: 40, pas: 80, cro: 66, dri: 68, aer: 94, def: 93, pac: 64, phy: 92, gk: { div: 93, han: 92, ref: 94, kic: 84, pos: 92 } },
  '에드윈 판 데르 사르': { sho: 40, pas: 84, cro: 70, dri: 72, aer: 92, def: 91, pac: 60, phy: 84, gk: { div: 90, han: 92, ref: 91, kic: 88, pos: 93 } },

  // 80s Icons
  '디에고 마라도나': { sho: 95, pas: 97, cro: 91, dri: 99, aer: 66, def: 50, pac: 91, phy: 75 },
  '프랑코 바레시': { sho: 65, pas: 89, cro: 74, dri: 83, aer: 92, def: 98, pac: 80, phy: 84 },
  '로타어 마테우스': { sho: 91, pas: 93, cro: 85, dri: 89, aer: 86, def: 94, pac: 84, phy: 88 },
  '미셸 플라티니': { sho: 94, pas: 97, cro: 93, dri: 92, aer: 74, def: 58, pac: 78, phy: 72 },
  '마르코 판 바스턴': { sho: 98, pas: 85, cro: 78, dri: 90, aer: 95, def: 48, pac: 84, phy: 84 },
  '뤼트 굴리트': { sho: 91, pas: 91, cro: 86, dri: 92, aer: 95, def: 82, pac: 88, phy: 93 },
  '프랑크 레이카르트': { sho: 78, pas: 90, cro: 78, dri: 84, aer: 93, def: 94, pac: 79, phy: 90 },
  '지쿠': { sho: 93, pas: 96, cro: 94, dri: 95, aer: 70, def: 52, pac: 86, phy: 70 },
  '카를하인츠 루메니게': { sho: 95, pas: 87, cro: 85, dri: 94, aer: 83, def: 52, pac: 90, phy: 80 },
  '로날드 쿠만': { sho: 91, pas: 94, cro: 90, dri: 79, aer: 89, def: 91, pac: 62, phy: 82 },
  '안드레아스 브레메': { sho: 82, pas: 90, cro: 95, dri: 86, aer: 78, def: 91, pac: 82, phy: 80 },
  '주세페 베르고미': { sho: 62, pas: 80, cro: 76, dri: 76, aer: 90, def: 94, pac: 75, phy: 86 },
  '소크라테스': { sho: 85, pas: 96, cro: 86, dri: 92, aer: 82, def: 66, pac: 70, phy: 77 },
  '안토니오 카브리니': { sho: 74, pas: 84, cro: 90, dri: 84, aer: 78, def: 91, pac: 85, phy: 80 },
  '하랄트 슈마허': { sho: 40, pas: 74, cro: 60, dri: 62, aer: 92, def: 91, pac: 60, phy: 86, gk: { div: 91, han: 89, ref: 92, kic: 78, pos: 90 } },

  // 70s & 60s Icons
  '요한 크루이프': { sho: 92, pas: 96, cro: 89, dri: 98, aer: 75, def: 62, pac: 92, phy: 72 },
  '프란츠 베켄바워': { sho: 82, pas: 96, cro: 84, dri: 91, aer: 91, def: 97, pac: 82, phy: 84 },
  '게르트 뮐러': { sho: 99, pas: 78, cro: 66, dri: 88, aer: 95, def: 46, pac: 82, phy: 80 },
  '디노 조프': { sho: 40, pas: 76, cro: 62, dri: 64, aer: 93, def: 93, pac: 58, phy: 82, gk: { div: 91, han: 93, ref: 91, kic: 79, pos: 95 } },
  '제프 마이어': { sho: 40, pas: 78, cro: 64, dri: 66, aer: 93, def: 93, pac: 60, phy: 80, gk: { div: 93, han: 92, ref: 94, kic: 80, pos: 92 } },
  '루드 크롤': { sho: 72, pas: 89, cro: 88, dri: 85, aer: 86, def: 93, pac: 82, phy: 84 },
  '가에타노 시레아': { sho: 64, pas: 90, cro: 74, dri: 83, aer: 89, def: 95, pac: 78, phy: 74 },
  '카를루스 아우베르투': { sho: 80, pas: 88, cro: 92, dri: 87, aer: 82, def: 91, pac: 84, phy: 82 },
  '요한 네스컨스': { sho: 84, pas: 90, cro: 82, dri: 87, aer: 84, def: 90, pac: 84, phy: 88 },
  '파울 브라이트너': { sho: 84, pas: 91, cro: 84, dri: 86, aer: 80, def: 88, pac: 82, phy: 84 },
  '로베르토 히벨리누': { sho: 92, pas: 94, cro: 92, dri: 95, aer: 66, def: 52, pac: 78, phy: 72 },
  '자이르지뉴': { sho: 92, pas: 84, cro: 86, dri: 93, aer: 82, def: 52, pac: 92, phy: 86 },
  '귄터 네처': { sho: 85, pas: 97, cro: 92, dri: 90, aer: 72, def: 62, pac: 76, phy: 70 },
  '베르티 포크츠': { sho: 62, pas: 78, cro: 76, dri: 76, aer: 86, def: 94, pac: 80, phy: 86 },
  '마리오 켐페스': { sho: 94, pas: 84, cro: 78, dri: 91, aer: 86, def: 48, pac: 86, phy: 82 },
  '케빈 키건': { sho: 90, pas: 87, cro: 84, dri: 92, aer: 78, def: 56, pac: 88, phy: 78 },
  '펠레': { sho: 98, pas: 93, cro: 86, dri: 98, aer: 93, def: 56, pac: 95, phy: 77 },
  '레프 야신': { sho: 40, pas: 83, cro: 69, dri: 71, aer: 95, def: 95, pac: 62, phy: 86, gk: { div: 95, han: 93, ref: 95, kic: 86, pos: 94 } },
  '가린샤': { sho: 88, pas: 86, cro: 93, dri: 98, aer: 65, def: 45, pac: 93, phy: 62 },
  '자친토 파케티': { sho: 76, pas: 85, cro: 89, dri: 84, aer: 88, def: 93, pac: 88, phy: 88 },
  '보비 무어': { sho: 62, pas: 90, cro: 76, dri: 82, aer: 90, def: 96, pac: 65, phy: 80 },
  '체사레 말디니': { sho: 56, pas: 82, cro: 70, dri: 76, aer: 91, def: 94, pac: 72, phy: 82 },
  '자우마 산투스': { sho: 72, pas: 85, cro: 89, dri: 84, aer: 84, def: 93, pac: 82, phy: 82 },
  '루이스 수아레스 미라몬테스': { sho: 83, pas: 96, cro: 90, dri: 92, aer: 72, def: 81, pac: 76, phy: 70 },
  '보비 찰턴': { sho: 94, pas: 94, cro: 88, dri: 92, aer: 76, def: 68, pac: 84, phy: 78 },
  '잔니 리베라': { sho: 85, pas: 96, cro: 90, dri: 94, aer: 62, def: 56, pac: 78, phy: 62 },
  '조지 베스트': { sho: 91, pas: 89, cro: 88, dri: 98, aer: 72, def: 48, pac: 92, phy: 70 },
  '에우제비우': { sho: 96, pas: 84, cro: 80, dri: 94, aer: 86, def: 50, pac: 94, phy: 86 },
  '고든 뱅크스': { sho: 40, pas: 75, cro: 60, dri: 62, aer: 92, def: 93, pac: 60, phy: 80, gk: { div: 93, han: 92, ref: 95, kic: 77, pos: 92 } },
  '닐톤 산투스': { sho: 74, pas: 86, cro: 90, dri: 86, aer: 80, def: 91, pac: 84, phy: 80 },
  '산드로 마촐라': { sho: 89, pas: 92, cro: 86, dri: 92, aer: 70, def: 58, pac: 84, phy: 72 },
  '데니스 로': { sho: 95, pas: 79, cro: 72, dri: 89, aer: 91, def: 46, pac: 86, phy: 74 },
};

/**
 * v12.40.0: IQ (판단·침착) 큐레이션 — `derivePlayerIq`보다 우선한다 (선수 ID 기준, 동명 현역/클래식 구분).
 * - 어린 축구 천재: 나이 감점 없이 실제 판단력에 걸맞은 `84..93`.
 * - 축구 도사·노련한 수비/멘탈 아이콘: `90..98`.
 * 7개 기존 능력치(`CURATED_ATTRIBUTE_OVERRIDES` · DB JSON)와 분리해 1:1 동기 규칙을 건드리지 않는다.
 */
export const CURATED_IQ_OVERRIDES: Record<string, number> = {
  // ── 조숙한 축구 천재 (22세 전후) ─────────────────────────────────────────
  'act-004': 90, // 라민 야말 (19) — 10대 최상위 시야·선택지 판단
  'act-008': 91, // 주드 벨링엄 (23) — 박스 침투 타이밍·클러치 판단
  'act-022': 93, // 페드리 (24) — 템포·탈압박 판단
  'act-061': 88, // 파우 쿠바르시 (19) — 침착한 전진 패스·라인 컨트롤
  'act-020': 89, // 플로리안 비르츠 (23) — 하프스페이스 수신·마지막 패스 판단
  'act-021': 88, // 자말 무시알라 (23) — 좁은 공간 선택지 판단
  'act-1128': 85, // 워렌 자이르에메리 (20) — 10대부터 PSG 중원 조율
  'act-105': 85, // 가비 (22) — 압박 타이밍·위치 선점
  'act-044': 88, // 주앙 네베스 (22) — 공수 전환 판단·커버 범위
  'act-260': 85, // 코비 마이누 (21) — 압박 속 침착한 탈압박
  'act-154': 87, // 아르다 귈러 (21) — 왼발 시야·킬패스 판단
  'act-027': 88, // 부카요 사카 (25) — 측면 판단·컷백 선택
  'act-0023': 89, // 콜 팔머 (24) — 냉정한 마무리·PK 침착성
  'act-017': 89, // 마이클 올리세 (24) — 컷인/크로스 선택지 판단
  // ── 현역 축구 도사 · 수비 리더 ────────────────────────────────────────────
  'act-003': 95, // 로드리 — 포지셔닝·템포 조율
  'act-106': 92, // 루카 모드리치 (41) — 노련한 경기 운영 (41세 반영: DB 드리블 80→77 · 피지컬 76→72)
  'act-025': 92, // 버질 판 다이크 (35) — 라인 리딩·커버 판단
  'act-002': 94, // 해리 케인 (33) — 연계·박스 움직임 판단
  'act-0031': 92, // 브루노 페르난데스 — 기회 창출 판단
  'act-050': 93, // 케빈 더 브라위너 (35) — 패스 선택·시야
  'act-043': 92, // 베르나르두 실바 — 압박 회피·공간 인지
  'act-0803': 93, // 요슈아 키미히 — 빌드업 조율
  'act-007': 92, // 비티냐 — 템포 조절
  'act-024': 89, // 마르틴 외데고르 — 압박 트리거·킬패스
  'act-142': 91, // 그라니트 자카 — 후방 조율·위치 선정
  // ── 클래식 아이콘 ───────────────────────────────────────────────────────
  'cls-10s-cdm-01': 98, // 세르히오 부스케츠
  'cls-10s-cm-01': 98, // 루카 모드리치 (10s)
  'cls-10s-cm-02': 97, // 토니 크로스
  'leg-mf-08': 98, // 안드레아 피를로
  'leg-mf-05': 98, // 사비 에르난데스
  'leg-mf-06': 97, // 안드레스 이니에스타
  'cls-10s-cb-01': 95, // 버질 판 다이크 (10s)
  'leg-df-05': 93, // 세르히오 라모스
  'leg-df-02': 98, // 파올로 말디니
  'cls-00s-cb-01': 95, // 파비오 칸나바로
  'leg-df-03': 97, // 프랑코 바레시
  'leg-df-01': 98, // 프란츠 베켄바워
  'leg-fw-11': 95, // 카림 벤제마
  'cls-10s-rw-01': 92, // 모하메드 살라
  'cls-10s-cam-01': 96, // 케빈 더 브라위너 (10s)
  'cls-00s-cm-03': 95, // 폴 스콜스
  'leg-fw-01': 98, // 리오넬 메시
  'leg-mf-03': 97, // 지네딘 지단
  'leg-mf-02': 98, // 요한 크루이프
  'cls-80s-cam-01': 95, // 미셸 플라티니
  'leg-fw-10': 93, // 로베르트 레반도프스키
  'leg-mf-04': 94, // 로타어 마테우스
};
