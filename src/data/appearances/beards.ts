import type { PlayerBeardStyleId } from '../../types/appearance';

/**
 * v12.34 real-player facial hair, keyed by exact `player.id`.
 * Only players whose usual match-day look is well documented are listed; everyone else falls back
 * to their curated appearance (or 'none'). Never add an id that is not in the player database.
 */
export const PLAYER_BEARD_STYLE_MAP: Readonly<Record<string, PlayerBeardStyleId>> = {
  // 풍성한 턱수염
  'cls-10s-rw-01': 'full_beard', // 모하메드 살라
  'act-030': 'full_beard', // 알리송 베케르
  'act-492': 'full_beard', // 올리비에 지루
  'leg-df-05': 'full_beard', // 세르히오 라모스
  'act-280': 'full_beard', // 다니 카르바할
  'cls-10s-rb-02': 'full_beard', // 다니 카르바할
  'leg-fw-11': 'full_beard', // 카림 벤제마
  'act-025': 'full_beard', // 버질 판 다이크
  'cls-10s-cb-01': 'full_beard', // 버질 판 다이크
  'ucl-benfica-p4': 'full_beard', // 니콜라스 오타멘디
  'leg-mf-08': 'full_beard', // 안드레아 피를로
  'cls-90s-cdm-01': 'full_beard', // 로이 킨
  'cls-10s-cb-02': 'full_beard', // 조르조 키엘리니
  'act-216': 'full_beard', // 이스코
  'cls-10s-lb-01': 'full_beard', // 마르셀루
  'cls-10s-cam-02': 'full_beard', // 다비드 실바
  'act-0008': 'full_beard', // 브루노 기마랑이스
  'act-0516': 'full_beard', // 하칸 찰하놀루
  'act-454': 'full_beard', // 다비드 알라바
  'cls-10s-lb-02': 'full_beard', // 다비드 알라바
  'act-0473': 'full_beard', // 피에르에메릭 오바메양
  'act-113': 'full_beard', // 파비안 루이스
  'act-0819': 'full_beard', // 루카스 바스케스
  'act-484': 'full_beard', // 제라르 모레노
  'act-638': 'full_beard', // 이아고 아스파스
  'act-517': 'full_beard', // 코케
  'act-349': 'full_beard', // 미켈 오야르사발
  'act-184': 'full_beard', // 미켈 메리노
  'act-0282': 'full_beard', // 이냐키 윌리엄스
  'act-103': 'full_beard', // 우나이 시몬
  'act-358': 'full_beard', // 다비드 데 헤아
  'cls-10s-cb-03': 'full_beard', // 제라르 피케
  'act-042': 'full_beard', // 알렉시스 맥 알리스터
  'act-390': 'full_beard', // 로베르트 안드리히
  'act-019': 'full_beard', // 잔루이지 돈나룸마
  'act-0537': 'full_beard', // 아드리앵 라비오
  // 염소수염 (콧수염 + 턱수염)
  'leg-fw-01': 'goatee', // 리오넬 메시
  'act-0031': 'goatee', // 브루노 페르난데스
  'act-043': 'goatee', // 베르나르두 실바
  'act-035': 'goatee', // 후벵 디아스
  'act-073': 'goatee', // 에밀리아노 마르티네스
  'act-462': 'goatee', // 잭 그릴리시
  'act-058': 'goatee', // 쥘 쿤데
  'cls-00s-rw-01': 'goatee', // 데이비드 베컴
  'leg-fw-05': 'goatee', // 티에리 앙리
  // 짧은 수염 자국
  'act-002': 'stubble', // 해리 케인
  'act-003': 'stubble', // 로드리
  'act-011': 'stubble', // 데클런 라이스
  'act-023': 'stubble', // 페데리코 발베르데
  'act-018': 'stubble', // 라우타로 마르티네스
  'act-032': 'stubble', // 니콜로 바렐라
  'act-038': 'stubble', // 얀 오블락
  'cls-10s-gk-02': 'stubble', // 얀 오블락
  'act-010': 'stubble', // 티보 쿠르투아
  'act-036': 'stubble', // 안토니오 뤼디거
  'act-014': 'stubble', // 윌리엄 살리바
  'act-062': 'stubble', // 크리스티안 로메로
  'leg-fw-10': 'stubble', // 로베르트 레반도프스키
  'act-134': 'stubble', // 마누엘 노이어
  'cls-10s-gk-01': 'stubble', // 마누엘 노이어
  'act-0803': 'stubble', // 요슈아 키미히
  'act-024': 'stubble', // 마르틴 외데고르
  'act-007': 'stubble', // 비티냐
  'act-012': 'stubble', // 아슈라프 하키미
  'act-059': 'stubble', // 다니 올모
  'act-142': 'stubble', // 그라니트 자카
  'act-0034': 'stubble', // 앤드류 로버트슨
  'cls-10s-lb-03': 'stubble', // 앤드류 로버트슨
  'act-0013': 'stubble', // 도미니크 소보슬라이
  'act-426': 'stubble', // 해리 매과이어
  'act-0018': 'stubble', // 알렉산데르 이사크
  'act-119': 'stubble', // 마누엘 아칸지
  'act-648': 'stubble', // 니클라스 퓔크루크
  'act-064': 'stubble', // 요나탄 타
  'act-261': 'stubble', // 레온 고레츠카
  'act-005': 'stubble', // 우스만 뎀벨레
  'act-009': 'stubble', // 흐비차 크바라츠헬리아
  'act-026': 'stubble', // 알레산드로 바스토니
  'act-047': 'stubble', // 페데리코 디마르코
  'act-074': 'stubble', // 마이크 메냥
  'act-071': 'stubble', // 곤살루 하무스
  'act-078': 'stubble', // 오렐리앵 추아메니
  'act-092': 'stubble', // 에데르 밀리탕
  'act-091': 'stubble', // 로날드 아라우호
  'act-028': 'stubble', // 하피냐
  'act-176': 'stubble', // 페란 토레스
  'act-206': 'stubble', // 마르코스 요렌테
  'act-0459': 'stubble', // 호세 히메네스
  'act-055': 'stubble', // 마르틴 수비멘디
  'act-046': 'stubble', // 알레한드로 그리말도
  'act-254': 'stubble', // 조던 픽포드
  'act-150': 'stubble', // 제임스 매디슨
  'act-576': 'stubble', // 메이슨 마운트
  'act-115': 'stubble', // 리스 제임스
  'act-084': 'stubble', // 마르크 쿠쿠레야
  'act-015': 'stubble', // 가브리엘 마갈량이스
  'act-149': 'stubble', // 벤 화이트
  'act-093': 'stubble', // 존 스톤스
  'act-0553': 'stubble', // 에데르송
  'act-262': 'stubble', // 존 맥긴
  'act-136': 'stubble', // 유리 틸레만스
  'act-133': 'stubble', // 굴리엘모 비카리오
  'act-117': 'stubble', // 데얀 쿨루셉스키
  'act-0269': 'stubble', // 트렌트 알렉산더아놀드
  'act-053': 'stubble', // 루이스 디아스
  'act-095': 'stubble', // 다요 우파메카노
  'act-337': 'stubble', // 세르주 그나브리
  'act-159': 'stubble', // 마테이스 더 리흐트
  'act-065': 'stubble', // 니코 슐로터베크
  'act-075': 'stubble', // 그레고어 코벨
  'act-327': 'stubble', // 빌리 오르반
  'act-132': 'stubble', // 로이스 오펜다
  'act-0824': 'stubble', // 요나스 호프만
  'act-252': 'stubble', // 빅터 보니페이스
  'act-101': 'stubble', // 크리스천 풀리식
  'act-0540': 'stubble', // 루번 로프터스치크
  'act-226': 'stubble', // 피카요 토모리
  'act-147': 'stubble', // 주앙 칸셀루
  'act-523': 'stubble', // 헨리크 미키타리안
  'act-072': 'stubble', // 다비드 라야
  'act-050': 'stubble', // 케빈 더 브라위너
  'cls-10s-cam-01': 'stubble', // 케빈 더 브라위너
  'cls-10s-cdm-01': 'stubble', // 세르히오 부스케츠
  'cls-10s-gk-03': 'stubble', // 다비드 데 헤아
  'cls-10s-cb-04': 'stubble', // 디에고 고딘
  'leg-fw-12': 'stubble', // 루이스 수아레스
  'leg-mf-05': 'stubble', // 사비 에르난데스
  'leg-gk-02': 'stubble', // 잔루이지 부폰
  // 깔끔한 면도 · 젊은 선수 (해시 수염 금지)
  'leg-fw-09': 'none', // 손흥민
  'act-155': 'none', // 이강인
  'act-096': 'none', // 김민재
  'act-004': 'none', // 라민 야말
  'act-022': 'none', // 페드리
  'act-105': 'none', // 가비
  'act-008': 'none', // 주드 벨링엄
  'act-027': 'none', // 부카요 사카
  'act-048': 'none', // 필 포든
  'act-0023': 'none', // 콜 팔머
  'act-020': 'none', // 플로리안 비르츠
  'act-021': 'none', // 자말 무시알라
  'act-006': 'none', // 엘링 홀란
  'act-001': 'none', // 킬리안 음바페
  'act-016': 'none', // 비니시우스 주니오르
  'leg-mf-09': 'none', // 박지성
  'leg-fw-08': 'none', // 차범근
  'act-061': 'none', // 파우 쿠바르시
  'act-154': 'none', // 아르다 귈러
  'act-044': 'none', // 주앙 네베스
  'act-069': 'none', // 데지레 두에
  'act-066': 'none', // 브래들리 바르콜라
  'act-244': 'none', // 쿠보 다케후사
  'leg-fw-02': 'none', // 크리스티아누 호날두
  'cls-00s-cam-01': 'none', // 카카
  'leg-mf-06': 'none', // 안드레스 이니에스타
  'act-106': 'none', // 루카 모드리치
  'cls-10s-cm-01': 'none', // 루카 모드리치
  'act-127': 'none', // 카이 하베르츠
  'act-1128': 'none', // 워렌 자이르에메리
  'act-089': 'none', // 사비 시몬스
  'act-067': 'none', // 호드리구
  'act-108': 'none', // 에두아르도 카마빙가
};
