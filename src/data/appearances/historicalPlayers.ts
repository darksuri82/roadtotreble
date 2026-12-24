import type { PlayerAppearance } from '../../types/appearance';

/** The height feeds the attributes and the eyes are only variety: both stay as the generator has them. */
type HistoricalLook = Omit<PlayerAppearance, 'height' | 'eyeStyle'>;

const man = (
  skin: PlayerAppearance['skin'],
  hairStyle: PlayerAppearance['hairStyle'],
  hairColor: PlayerAppearance['hairColor'],
  beardStyle: PlayerAppearance['beardStyle'] = 'none',
): HistoricalLook => ({ skin, hairStyle, hairColor, beardStyle });

/**
 * The men of the historical teams and the decade elevens. A string is the same man's id in the player
 * database or in the story looks; the others are drawn here. Who is not listed gets a generated face.
 */
export const HISTORICAL_PLAYER_LOOK_MAP: Readonly<Record<string, string | HistoricalLook>> = {
  'hist-1415-barca__pique': 'cls-10s-cb-03',
  'hist-1415-barca__alves': 'cls-10s-rb-01',
  'hist-1415-barca__busquets': 'cls-10s-cdm-01',
  'hist-1415-barca__iniesta': 'leg-mf-06',
  'hist-1415-barca__neymar': 'cls-10s-lw-01',
  'hist-1415-barca__suarez': 'leg-fw-12',
  'hist-1415-barca__messi': 'leg-fw-01',
  'hist-1415-barca__xavi': 'leg-mf-05',
  'hist-1920-bayern__neuer': 'act-134',
  'hist-1920-bayern__davies': 'act-085',
  'hist-1920-bayern__alaba': 'act-454',
  'hist-1920-bayern__goretzka': 'act-261',
  'hist-1920-bayern__lewandowski': 'leg-fw-10',
  'hist-1920-bayern__pavard': 'act-163',
  'hist-1920-bayern__hernandez': 'act-321',
  'hist-0809-barca__puyol': 'leg-df-09',
  'hist-0809-barca__pique': 'cls-10s-cb-03',
  'hist-0809-barca__alves': 'cls-10s-rb-01',
  'hist-0809-barca__busquets': 'cls-10s-cdm-01',
  'hist-0809-barca__xavi': 'leg-mf-05',
  'hist-0809-barca__iniesta': 'leg-mf-06',
  'hist-0809-barca__henry': 'leg-fw-05',
  'hist-0809-barca__messi': 'leg-fw-01',
  'hist-1213-bayern__neuer': 'act-134',
  'hist-1213-bayern__alaba': 'act-454',
  'hist-1213-bayern__lahm': 'leg-df-08',
  'hist-1213-bayern__ribery': 'cls-10s-lw-02',
  'hist-1213-bayern__robben': 'cls-10s-rw-02',
  'hist-1213-bayern__kroos': 'cls-10s-cm-02',
  'hist-2223-mancity__akanji': 'act-119',
  'hist-2223-mancity__dias': 'act-035',
  'hist-2223-mancity__rodri': 'act-003',
  'hist-2223-mancity__kdb': 'act-050',
  'hist-2223-mancity__haaland': 'act-006',
  'hist-2223-mancity__laporte': 'act-225',
  'hist-2223-mancity__foden': 'act-048',
  'hist-2223-mancity__alvarez': 'act-037',
  'hist-2425-psg__donnarumma': 'act-019',
  'hist-2425-psg__nuno_mendes': 'act-013',
  'hist-2425-psg__pacho': 'act-097',
  'hist-2425-psg__marquinhos': 'act-1127',
  'hist-2425-psg__hakimi': 'act-012',
  'hist-2425-psg__vitinha': 'act-007',
  'hist-2425-psg__joao_neves': 'act-044',
  'hist-2425-psg__fabian_ruiz': 'act-113',
  'hist-2425-psg__kvaratskhelia': 'act-009',
  'hist-2425-psg__dembele': 'act-005',
  'hist-2425-psg__doue': 'act-069',
  'hist-2425-psg__safonov': 'act-505',
  'hist-2425-psg__l_hernandez': 'act-321',
  'hist-2425-psg__zaire_emery': 'act-1128',
  'hist-2425-psg__barcola': 'act-066',
  'hist-2425-psg__goncalo_ramos': 'act-071',
  'hist-1011-barca__pique': 'cls-10s-cb-03',
  'hist-1011-barca__puyol': 'leg-df-09',
  'hist-1011-barca__alves': 'cls-10s-rb-01',
  'hist-1011-barca__busquets': 'cls-10s-cdm-01',
  'hist-1011-barca__xavi': 'leg-mf-05',
  'hist-1011-barca__iniesta': 'leg-mf-06',
  'hist-1011-barca__messi': 'leg-fw-01',
  'hist-9899-manutd__schmeichel': 'cls-90s-gk-01',
  'hist-9899-manutd__stam': 'cls-90s-cb-04',
  'hist-9899-manutd__keane': 'cls-90s-cdm-01',
  'hist-9899-manutd__scholes': 'cls-00s-cm-03',
  'hist-9495-ajax__vandersar': 'cls-90s-gk-02',
  'hist-9495-ajax__davids': 'cls-90s-cdm-02',
  'hist-9495-ajax__rijkaard': 'cls-80s-mf-02',
  'hist-9495-ajax__seedorf': 'cls-90s-cm-01',
  'hist-0910-inter__zanetti': 'cls-00s-rb-01',
  'hist-1617-realmadrid__marcelo': 'cls-10s-lb-01',
  'hist-1617-realmadrid__ramos': 'leg-df-05',
  'hist-1617-realmadrid__carvajal': 'act-280',
  'hist-1617-realmadrid__kroos': 'cls-10s-cm-02',
  'hist-1617-realmadrid__modric': 'act-106',
  'hist-1617-realmadrid__benzema': 'leg-fw-11',
  'hist-1617-realmadrid__ronaldo': 'leg-fw-02',
  'hist-1617-realmadrid__kovacic': 'act-183',
  'hist-1617-realmadrid__bale': 'cls-10s-rw-03',
  'hist-0708-manutd__vandersar': 'cls-90s-gk-02',
  'hist-0708-manutd__vidic': 'cls-00s-cb-03',
  'hist-0708-manutd__ferdinand': 'cls-00s-cb-02',
  'hist-0708-manutd__scholes': 'cls-00s-cm-03',
  'hist-0708-manutd__ronaldo': 'leg-fw-02',
  'hist-0708-manutd__rooney': 'cls-00s-st-03',
  'hist-0708-manutd__park': 'leg-mf-09',
  'hist-0708-manutd__giggs': 'cls-90s-lw-01',
  'hist-8889-milan__maldini': 'leg-df-02',
  'hist-8889-milan__baresi': 'leg-df-03',
  'hist-8889-milan__rijkaard': 'cls-80s-mf-02',
  'hist-8889-milan__van_basten': 'cls-80s-st-01',
  'hist-1112-realmadrid__casillas': 'leg-gk-03',
  'hist-1112-realmadrid__marcelo': 'cls-10s-lb-01',
  'hist-1112-realmadrid__ramos': 'leg-df-05',
  'hist-1112-realmadrid__ronaldo': 'leg-fw-02',
  'hist-1112-realmadrid__benzema': 'leg-fw-11',
  'hist-1112-realmadrid__kaka': 'cls-00s-cam-01',
  'hist-0102-realmadrid__casillas': 'leg-gk-03',
  'hist-0102-realmadrid__roberto_carlos': 'leg-df-06',
  'hist-0102-realmadrid__hierro': 'cls-90s-cb-02',
  'hist-0102-realmadrid__zidane': 'leg-mf-03',
  'hist-0405-chelsea__lampard': 'cls-00s-cm-02',
  'hist-0405-chelsea__drogba': 'cls-00s-st-02',
  'hist-0405-chelsea__robben': 'cls-10s-rw-02',
  'hist-2324-leverkusen__hradecky': 'act-1153',
  'hist-2324-leverkusen__hincapie': 'act-217',
  'hist-2324-leverkusen__tah': 'act-064',
  'hist-2324-leverkusen__tapsoba': 'act-168',
  'hist-2324-leverkusen__grimaldo': 'act-046',
  'hist-2324-leverkusen__xhaka': 'act-142',
  'hist-2324-leverkusen__palacios': 'act-0208',
  'hist-2324-leverkusen__frimpong': 'act-081',
  'hist-2324-leverkusen__wirtz': 'act-020',
  'hist-2324-leverkusen__hofmann': 'act-0824',
  'hist-2324-leverkusen__boniface': 'act-252',
  'hist-2324-leverkusen__kossounou': 'act-316',
  'hist-2324-leverkusen__stanisic': 'act-0800',
  'hist-2324-leverkusen__adli': 'act-0108',
  'hist-2324-leverkusen__schick': 'act-180',
  'hist-0304-arsenal__acole': 'cls-00s-lb-01',
  'hist-0304-arsenal__vieira': 'leg-mf-07',
  'hist-0304-arsenal__henry': 'leg-fw-05',
  'hist-1718-mancity__dsilva': 'cls-10s-cam-02',
  'hist-1718-mancity__kdb': 'act-050',
  'hist-1718-mancity__aguero': 'cls-10s-st-01',
  'hist-1718-mancity__stones': 'act-093',
  'hist-1718-mancity__laporte': 'act-225',
  'hist-1718-mancity__bernardo': 'act-043',
  'hist-1718-mancity__jesus': 'act-178',
  'hist-0607-milan__maldini': 'leg-df-02',
  'hist-0607-milan__nesta': 'leg-df-04',
  'hist-0607-milan__pirlo': 'leg-mf-08',
  'hist-0607-milan__seedorf': 'cls-90s-cm-01',
  'hist-0607-milan__kaka': 'cls-00s-cam-01',
  'hist-0607-milan__cafu': 'leg-df-07',
  'hist-1920-liverpool__alisson': 'act-030',
  'hist-1920-liverpool__robertson': 'act-0034',
  'hist-1920-liverpool__vandijk': 'act-025',
  'hist-1920-liverpool__trent': 'act-0269',
  'hist-1920-liverpool__henderson': 'act-v6-henderson',
  'hist-1920-liverpool__salah': 'cls-10s-rw-01',
  'hist-1314-juventus__buffon': 'leg-gk-02',
  'hist-1314-juventus__chiellini': 'cls-10s-cb-02',
  'hist-1314-juventus__pirlo': 'leg-mf-08',
  'hist-1516-leicester__kante': 'cls-10s-cdm-02',
  'hist-1920-bayern__kimmich': 'act-0803',
  'hist-1920-bayern__gnabry': 'act-337',
  'hist-7172-ajax__cruyff': 'leg-mf-02',
  'hist-2223-mancity__grealish': 'act-462',
  'hist-2223-mancity__stones': 'act-093',
  'hist-2223-mancity__bernardo': 'act-043',
  'hist-2425-psg__lee_kangin': 'act-155',
  'hist-9899-manutd__giggs': 'cls-90s-lw-01',
  'hist-9899-manutd__beckham': 'cls-00s-rw-01',
  'hist-8889-milan__gullit': 'cls-80s-mf-01',
  'hist-0102-realmadrid__figo': 'cls-90s-rw-01',
  'hist-2324-leverkusen__andrich': 'act-390',
  'hist-0304-arsenal__bergkamp': 'cls-90s-cam-02',
  'era60-gk-1': 'leg-gk-01',
  'era60-st-1': 'leg-fw-03',
  'era60-rw-1': 'leg-fw-07',
  'era70-cb-1': 'leg-df-01',
  'era70-cm-2': 'leg-mf-02',
  'era70-st-1': 'cls-70s-st-01',
  'era70-b-1': 'cls-70s-gk-01',
  'era80-gk-1': 'cls-70s-gk-01',
  'era80-lb-1': 'cls-80s-lb-01',
  'era80-cb-1': 'leg-df-03',
  'era80-cb-2': 'cls-80s-cb-01',
  'era80-cdm-1': 'cls-80s-mf-02',
  'era80-cm-1': 'leg-mf-04',
  'era80-cm-2': 'cls-80s-cam-01',
  'era80-cam-1': 'leg-mf-01',
  'era80-st-1': 'cls-80s-st-01',
  'era80-st-2': 'cls-80s-rw-01',
  'era80-b-4': 'cls-80s-mf-01',
  'era80-b-5': 'cls-80s-cam-02',
  'era90-gk-1': 'cls-90s-gk-01',
  'era90-lb-1': 'leg-df-06',
  'era90-cb-1': 'leg-df-02',
  'era90-rb-1': 'leg-df-07',
  'era90-cdm-2': 'cls-90s-cdm-01',
  'era90-lw-1': 'cls-90s-lw-01',
  'era90-cam-1': 'cls-90s-cam-01',
  'era90-rw-1': 'cls-90s-rw-01',
  'era90-st-1': 'leg-fw-04',
  'era90-b-1': 'cls-90s-gk-02',
  'era90-b-2': 'cls-90s-rb-01',
  'era90-b-5': 'cls-90s-st-01',
  'era00-gk-1': 'leg-gk-02',
  'era00-lb-1': 'cls-00s-lb-01',
  'era00-cb-1': 'leg-df-04',
  'era00-cb-2': 'cls-00s-cb-01',
  'era00-rb-1': 'leg-df-08',
  'era00-mf-1': 'leg-mf-08',
  'era00-mf-2': 'leg-mf-05',
  'era00-mf-3': 'leg-mf-03',
  'era00-lw-1': 'leg-fw-06',
  'era00-st-1': 'leg-fw-05',
  'era00-rw-1': 'cls-00s-cam-01',
  'era00-b-1': 'leg-gk-03',
  'era00-b-4': 'leg-mf-07',
  'era10-gk-1': 'act-134',
  'era10-lb-1': 'cls-10s-lb-01',
  'era10-cb-1': 'leg-df-05',
  'era10-cb-2': 'act-025',
  'era10-rb-1': 'cls-10s-rb-01',
  'era10-mf-1': 'cls-10s-cdm-01',
  'era10-mf-2': 'act-106',
  'era10-mf-3': 'leg-mf-06',
  'era10-lw-1': 'leg-fw-02',
  'era10-st-1': 'leg-fw-10',
  'era10-rw-1': 'leg-fw-01',
  'era10-b-1': 'act-038',
  'era10-b-5': 'leg-fw-12',
  'hist-1516-leicester__schmeichel': 's1516_lei_1516_schmeichel',
  'hist-1516-leicester__morgan': 's1516_lei_1516_morgan',
  'hist-1516-leicester__mahrez': 's1516_lei_1516_mahrez',
  'hist-2223-mancity__mahrez': 's1516_lei_1516_mahrez',
  'hist-1516-leicester__vardy': 's1516_lei_1516_vardy',
  'hist-0708-manutd__evra': 's0708_mun_0708_evra',
  'hist-0304-arsenal__campbell': 's0304_ars_0304_campbell',
  'hist-0304-arsenal__pires': 's0304_ars_0304_pires',
  'hist-0910-inter__sneijder': 's0910_int_0910_sneijder',
  'hist-0910-inter__milito': 's0910_int_0910_milito',
  'hist-0910-inter__etoo': 's0910_int_0910_etoo',
  'hist-0809-barca__etoo': 's0910_int_0910_etoo',
  'hist-0910-inter__cesar': 's0910_int_0910_juliocesar',
  'hist-0910-inter__lucio': 's0910_int_0910_lucio',

  // not in the player database
  'hist-1920-bayern__boateng': man(4, 'buzz', 'black', 'stubble'), // 제롬 보아텡
  'hist-1213-bayern__boateng': man(4, 'buzz', 'black', 'stubble'), // 제롬 보아텡
  'hist-1920-bayern__muller': man(1, 'short_neat', 'light_brown'), // 토마스 뮐러
  'hist-1213-bayern__muller': man(1, 'short_neat', 'light_brown'), // 토마스 뮐러
  'hist-1920-bayern__sule': man(1, 'short_neat', 'light_brown', 'stubble'), // 니클라스 쥘레
  'hist-1920-bayern__perisic': man(1, 'short_neat', 'dark_brown', 'stubble'), // 이반 페리시치
  'hist-1920-bayern__thiago': man(3, 'short_neat', 'black'), // 티아고 알칸타라
  'hist-1011-barca__thiago': man(3, 'short_neat', 'black'), // 티아고 알칸타라
  'hist-1213-bayern__dante': man(4, 'afro', 'black', 'goatee'), // 단테
  'hist-1213-bayern__schweinsteiger': man(1, 'short_neat', 'light_brown'), // 바스티안 슈바인슈타이거
  'hist-1213-bayern__mandzukic': man(1, 'short_neat', 'dark_brown'), // 마리오 만주키치
  'hist-1213-bayern__vanbuyten': man(1, 'swept_back', 'dark_brown', 'goatee'), // 다니엘 판 바위턴
  'hist-1213-bayern__gustavo': man(4, 'buzz', 'black'), // 루이스 구스타부
  'hist-1213-bayern__gomez': man(2, 'swept_back', 'black'), // 마리오 고메스
  'hist-1415-barca__mascherano': man(2, 'buzz', 'dark_brown', 'stubble'), // 하비에르 마스체라노
  'hist-1011-barca__mascherano': man(2, 'buzz', 'dark_brown', 'stubble'), // 하비에르 마스체라노
  'hist-1415-barca__rakitic': man(1, 'swept_back', 'blonde', 'stubble'), // 이반 라키티치
  'hist-1415-barca__mathieu': man(1, 'buzz', 'ginger'), // 제레미 마티외
  'hist-1415-barca__pedro': man(2, 'short_neat', 'dark_brown'), // 페드로 로드리게스
  'hist-1011-barca__pedro': man(2, 'short_neat', 'dark_brown'), // 페드로 로드리게스
  'hist-1415-barca__bravo': man(2, 'short_neat', 'black'), // 클라우디오 브라보
  'hist-1718-mancity__bravo': man(2, 'short_neat', 'black'), // 클라우디오 브라보
  'hist-0809-barca__valdes': man(2, 'buzz', 'dark_brown'), // 빅토르 발데스
  'hist-1011-barca__valdes': man(2, 'buzz', 'dark_brown'), // 빅토르 발데스
  'hist-0809-barca__abidal': man(5, 'buzz', 'black'), // 에릭 아비달
  'hist-1011-barca__abidal': man(5, 'buzz', 'black'), // 에릭 아비달
  'hist-0809-barca__pinto': man(2, 'braids', 'dark_brown'), // 호세 마누엘 핀토
  'hist-1011-barca__pinto': man(2, 'braids', 'dark_brown'), // 호세 마누엘 핀토
  'hist-0809-barca__marquez': man(3, 'swept_back', 'black', 'stubble'), // 라파엘 마르케스
  'hist-0809-barca__toure': man(6, 'buzz', 'black'), // 야야 투레
  'era10-b-3': man(6, 'buzz', 'black'), // 야야 투레
  'hist-0809-barca__keita': man(6, 'buzz', 'black'), // 세이두 케이타
  'hist-1011-barca__keita': man(6, 'buzz', 'black'), // 세이두 케이타
  'hist-0809-barca__gudjohnsen': man(1, 'short_neat', 'blonde'), // 아이두르 구드욘센
  'hist-0405-chelsea__gudjohnsen': man(1, 'short_neat', 'blonde'), // 아이두르 구드욘센
  'hist-0809-barca__bojan': man(2, 'two_block', 'dark_brown'), // 보얀 크르키치
  'hist-2223-mancity__ederson': man(2, 'short_neat', 'dark_brown', 'stubble'), // 에데르송 (골키퍼)
  'hist-1718-mancity__ederson': man(2, 'short_neat', 'dark_brown', 'stubble'), // 에데르송 (골키퍼)
  'hist-2223-mancity__walker': man(3, 'buzz', 'black', 'stubble'), // 카일 워커
  'hist-1718-mancity__walker': man(3, 'buzz', 'black', 'stubble'), // 카일 워커
  'hist-2223-mancity__gundogan': man(2, 'short_neat', 'black', 'full_beard'), // 일카이 귄도안
  'hist-1718-mancity__gundogan': man(2, 'short_neat', 'black', 'full_beard'), // 일카이 귄도안
  'hist-2223-mancity__ortega': man(1, 'short_neat', 'dark_brown', 'stubble'), // 슈테판 오르테가
  'hist-2223-mancity__ake': man(4, 'dreads', 'black'), // 네이선 아케
  'hist-0910-inter__samuel': man(2, 'short_neat', 'dark_brown'), // 발테르 사무엘
  'hist-0910-inter__maicon': man(5, 'buzz', 'black'), // 마이콩
  'era00-b-2': man(5, 'buzz', 'black'), // 마이콩
  'hist-0910-inter__cambiasso': man(2, 'bald', 'dark_brown'), // 에스테반 캄비아소
  'hist-0910-inter__pandev': man(2, 'short_neat', 'black'), // 고란 판데프
  'hist-0910-inter__chivu': man(2, 'short_neat', 'black'), // 크리스티안 키부
  'hist-0910-inter__cordoba': man(3, 'buzz', 'black'), // 이반 코르도바
  'hist-0910-inter__materazzi': man(2, 'short_neat', 'dark_brown'), // 마르코 마테라치
  'hist-0910-inter__stankovic': man(2, 'short_neat', 'black'), // 데얀 스탄코비치
  'hist-0910-inter__balotelli': man(6, 'fade_top', 'black'), // 마리오 발로텔리
  'hist-9899-manutd__irwin': man(1, 'short_neat', 'dark_brown'), // 데니스 어윈
  'hist-9899-manutd__johnsen': man(1, 'short_neat', 'dark_brown'), // 로니 욘센
  'hist-9899-manutd__gneville': man(1, 'short_neat', 'dark_brown'), // 게리 네빌
  'hist-9899-manutd__yorke': man(5, 'buzz', 'black'), // 드와이트 요크
  'hist-9899-manutd__cole': man(5, 'buzz', 'black'), // 앤디 콜
  'hist-9899-manutd__vandergouw': man(1, 'short_neat', 'dark_brown'), // 라이몬트 판 데르 하우
  'hist-9899-manutd__butt': man(1, 'short_neat', 'light_brown'), // 니키 버트
  'hist-9899-manutd__sheringham': man(1, 'short_neat', 'dark_brown'), // 테디 셰링엄
  'hist-9899-manutd__solskjaer': man(1, 'short_neat', 'blonde'), // 올레 군나르 솔샤르
  'hist-2324-leverkusen__kovar': man(1, 'short_neat', 'dark_brown'), // 마테이 코바르
  'hist-1718-mancity__delph': man(4, 'bald', 'black', 'full_beard'), // 파비안 델프
  'hist-1718-mancity__kompany': man(4, 'bald', 'black', 'full_beard'), // 뱅상 콤파니
  'era10-b-2': man(4, 'bald', 'black', 'full_beard'), // 뱅상 콤파니
  'hist-1718-mancity__otamendi': man(2, 'short_neat', 'dark_brown', 'full_beard'), // 니콜라스 오타멘디
  'hist-1718-mancity__fernandinho': man(5, 'buzz', 'black'), // 페르난지뉴
  'hist-1718-mancity__sane': man(4, 'afro', 'dark_brown'), // 르로이 자네
  'hist-1112-realmadrid__pepe': man(3, 'buzz', 'black'), // 페페
  'hist-1617-realmadrid__pepe': man(3, 'buzz', 'black'), // 페페
  'hist-1112-realmadrid__arbeloa': man(2, 'short_neat', 'dark_brown', 'stubble'), // 알바로 아르벨로아
  'hist-1112-realmadrid__alonso': man(1, 'short_neat', 'light_brown', 'full_beard'), // 사비 알론소
  'hist-1112-realmadrid__khedira': man(3, 'long_flow', 'black', 'stubble'), // 사미 케디라
  'hist-1112-realmadrid__ozil': man(2, 'short_neat', 'black'), // 메수트 외질
  'era10-b-4': man(2, 'short_neat', 'black'), // 메수트 외질
  'hist-1112-realmadrid__dimaria': man(2, 'short_neat', 'black'), // 앙헬 디 마리아
  'hist-1112-realmadrid__varane': man(4, 'buzz', 'black'), // 라파엘 바란
  'hist-1617-realmadrid__varane': man(4, 'buzz', 'black'), // 라파엘 바란
  'hist-1112-realmadrid__callejon': man(2, 'short_neat', 'dark_brown'), // 호세 카예혼
  'hist-1112-realmadrid__higuain': man(2, 'short_neat', 'dark_brown', 'stubble'), // 곤살로 이과인
  'hist-1314-juventus__asamoah': man(6, 'buzz', 'black'), // 콰드워 아사모아
  'hist-1314-juventus__vidal': man(3, 'fade_top', 'black'), // 아르투로 비달
  'hist-1314-juventus__pogba': man(5, 'fade_top', 'dyed_highlight'), // 폴 포그바
  'hist-1314-juventus__lichtsteiner': man(1, 'short_neat', 'light_brown', 'stubble'), // 슈테판 리히트슈타이너
  'hist-1314-juventus__tevez': man(3, 'short_neat', 'black', 'stubble'), // 카를로스 테베스
  'hist-0708-manutd__tevez': man(3, 'long_flow', 'black'), // 카를로스 테베스
  'hist-1314-juventus__llorente': man(1, 'short_neat', 'light_brown', 'stubble'), // 페르난도 요렌테
  'hist-1314-juventus__caceres': man(3, 'man_bun', 'black', 'stubble'), // 마르틴 카세레스
  'hist-1314-juventus__ogbonna': man(5, 'buzz', 'black'), // 안젤로 오그본나
  'hist-1314-juventus__marchisio': man(2, 'short_neat', 'light_brown'), // 클라우디오 마르키시오
  'hist-1314-juventus__giovinco': man(2, 'short_neat', 'dark_brown'), // 세바스티안 조빈코
  'hist-1314-juventus__vucinic': man(2, 'short_neat', 'black', 'full_beard'), // 미르코 부치니치
  'hist-0304-arsenal__lehmann': man(1, 'curly', 'light_brown'), // 옌스 레만
  'hist-0304-arsenal__toure': man(6, 'buzz', 'black'), // 콜로 투레
  'hist-0304-arsenal__gilberto': man(4, 'buzz', 'black'), // 질베르투 실바
  'hist-0304-arsenal__taylor': man(1, 'short_neat', 'light_brown'), // 스튜어트 테일러
  'hist-0304-arsenal__keown': man(1, 'short_neat', 'dark_brown'), // 마틴 키언
  'hist-0304-arsenal__clichy': man(5, 'buzz', 'black'), // 가엘 클리시
  'hist-0304-arsenal__edu': man(3, 'swept_back', 'black'), // 에두 가스파르
  'hist-0304-arsenal__parlour': man(1, 'curly', 'ginger'), // 레이 팔러
  'hist-0304-arsenal__reyes': man(2, 'swept_back', 'dark_brown'), // 호세 안토니오 레예스
  'hist-0405-chelsea__cech': man(1, 'short_neat', 'dark_brown'), // 페트르 체흐
  'hist-0405-chelsea__gallas': man(5, 'buzz', 'black'), // 윌리암 갈라스
  'hist-0405-chelsea__terry': man(1, 'short_neat', 'light_brown'), // 존 테리
  'hist-0405-chelsea__carvalho': man(2, 'short_neat', 'dark_brown'), // 히카르두 카르발류
  'hist-0405-chelsea__ferreira': man(2, 'short_neat', 'black'), // 파울루 페헤이라
  'hist-0405-chelsea__makelele': man(6, 'buzz', 'black'), // 클로드 마켈렐레
  'hist-0102-realmadrid__makelele': man(6, 'buzz', 'black'), // 클로드 마켈렐레
  'hist-0405-chelsea__tiago': man(2, 'long_flow', 'black'), // 티아구 멘데스
  'hist-0405-chelsea__duff': man(1, 'short_neat', 'dark_brown'), // 데미안 더프
  'hist-0405-chelsea__cudicini': man(2, 'short_neat', 'black', 'stubble'), // 카를로 쿠디치니
  'hist-0405-chelsea__bridge': man(1, 'short_neat', 'dark_brown'), // 웨인 브리지
  'hist-0405-chelsea__huth': man(1, 'short_neat', 'light_brown'), // 로베르트 후트
  'hist-1516-leicester__huth': man(1, 'buzz', 'light_brown'), // 로베르트 후트
  'hist-0405-chelsea__jcole': man(1, 'short_neat', 'dark_brown'), // 조 콜
  'hist-1516-leicester__fuchs': man(1, 'short_neat', 'dark_brown', 'stubble'), // 크리스티안 푸흐스
  'hist-1516-leicester__simpson': man(4, 'buzz', 'black'), // 대니 심슨
  'hist-1516-leicester__albrighton': man(1, 'short_neat', 'light_brown'), // 마크 올브라이턴
  'hist-1516-leicester__drinkwater': man(1, 'short_neat', 'dark_brown', 'stubble'), // 대니 드링크워터
  'hist-1516-leicester__okazaki': man(2, 'short_neat', 'black'), // 오카자키 신지
  'hist-1516-leicester__schwarzer': man(1, 'short_neat', 'dark_brown'), // 마크 슈워처
  'hist-1516-leicester__wasilewski': man(1, 'bald', 'light_brown'), // 마르친 바실레프스키
  'hist-1516-leicester__schlupp': man(5, 'buzz', 'black'), // 제프리 슐룹
  'hist-1516-leicester__king': man(1, 'short_neat', 'dark_brown'), // 앤디 킹
  'hist-1516-leicester__gray': man(5, 'fade_top', 'black'), // 데마라이 그레이
  'hist-7172-ajax__krol': man(1, 'long_flow', 'light_brown'), // 루드 크롤
  'era70-lb-1': man(1, 'long_flow', 'light_brown'), // 루드 크롤
  'hist-7172-ajax__hulshoff': man(1, 'long_flow', 'dark_brown', 'full_beard'), // 바리 휠스호프
  'hist-7172-ajax__suurbier': man(1, 'long_flow', 'dark_brown'), // 빔 쉬르비르
  'hist-7172-ajax__haan': man(1, 'long_flow', 'light_brown'), // 아리 한
  'hist-7172-ajax__neeskens': man(1, 'long_flow', 'light_brown'), // 요한 네스컨스
  'era70-cdm-1': man(1, 'long_flow', 'light_brown'), // 요한 네스컨스
  'hist-7172-ajax__keizer': man(1, 'long_flow', 'light_brown'), // 피트 카이저
  'hist-7172-ajax__suurendonk': man(1, 'short_neat', 'dark_brown'), // 뤼트 쉬렌동크
  'hist-7172-ajax__rep': man(1, 'long_flow', 'blonde'), // 조니 레프
  'hist-7172-ajax__vandijk_d': man(1, 'swept_back', 'dark_brown'), // 딕 판 데이크
  'hist-1011-barca__villa': man(2, 'short_neat', 'black', 'goatee'), // 다비드 비야
  'hist-1011-barca__adriano': man(3, 'short_neat', 'black'), // 아드리아누
  'hist-1011-barca__afellay': man(3, 'short_neat', 'black'), // 이브라힘 아펠라이
  'hist-1617-realmadrid__navas': man(3, 'short_neat', 'black'), // 케일러 나바스
  'hist-1617-realmadrid__casemiro': man(4, 'short_neat', 'black'), // 카세미루
  'hist-1617-realmadrid__isco': man(2, 'short_neat', 'dark_brown', 'full_beard'), // 이스코
  'hist-1617-realmadrid__nacho': man(2, 'swept_back', 'dark_brown', 'full_beard'), // 나초 페르난데스
  'hist-1617-realmadrid__morata': man(2, 'short_neat', 'dark_brown'), // 알바로 모라타
  'hist-8889-milan__tassotti': man(2, 'curly', 'black'), // 마우로 타소티
  'hist-8889-milan__ancelotti': man(2, 'short_neat', 'dark_brown'), // 카를로 안첼로티
  'hist-8889-milan__donadoni': man(2, 'curly', 'black'), // 로베르토 도나도니
  'hist-8889-milan__f_galli': man(2, 'short_neat', 'dark_brown'), // 필리포 갈리
  'hist-8889-milan__virdis': man(2, 'short_neat', 'gray', 'goatee'), // 피에트로 파올로 비르디스
  'hist-0708-manutd__brown': man(2, 'buzz', 'ginger'), // 웨스 브라운
  'hist-0708-manutd__carrick': man(1, 'short_neat', 'dark_brown'), // 마이클 캐릭
  'hist-0708-manutd__hargreaves': man(1, 'curly', 'dark_brown'), // 오언 하그리브스
  'hist-0708-manutd__anderson': man(4, 'dreads', 'black'), // 안데르송
  'hist-0708-manutd__nani': man(5, 'buzz', 'black'), // 나니
  'hist-1920-liverpool__gomez': man(5, 'short_neat', 'black'), // 조 고메스
  'hist-1920-liverpool__fabinho': man(4, 'buzz', 'black'), // 파비뉴
  'hist-1920-liverpool__wijnaldum': man(5, 'buzz', 'black'), // 조르지니오 바이날둠
  'hist-1920-liverpool__mane': man(6, 'fade_top', 'black'), // 사디오 마네
  'hist-1920-liverpool__matip': man(5, 'buzz', 'black', 'stubble'), // 조엘 마팁
  'hist-1920-liverpool__ox': man(4, 'curly_top', 'black', 'stubble'), // 알렉스 옥슬레이드체임벌린
  'hist-1920-liverpool__keita': man(6, 'buzz', 'black'), // 나비 케이타
  'hist-1920-liverpool__origi': man(5, 'dreads', 'black'), // 디보크 오리기
  'hist-0607-milan__dida': man(4, 'buzz', 'black'), // 지다
  'hist-0607-milan__oddo': man(2, 'short_neat', 'dark_brown'), // 마시모 오도
  'hist-0607-milan__gattuso': man(2, 'short_neat', 'dark_brown', 'full_beard'), // 젠나로 가투소
  'hist-0607-milan__gilardino': man(2, 'short_neat', 'light_brown'), // 알베르토 질라르디노
  'hist-0607-milan__kaladze': man(2, 'short_neat', 'black'), // 카하 칼라제
  'hist-0607-milan__gourcuff': man(2, 'short_neat', 'dark_brown'), // 요안 구르퀴프
  'hist-0102-realmadrid__helguera': man(2, 'short_neat', 'dark_brown'), // 이반 엘게라
  'hist-0102-realmadrid__salgado': man(2, 'long_flow', 'light_brown'), // 미첼 살가도
  'hist-0102-realmadrid__solari': man(2, 'long_flow', 'dark_brown'), // 산티아고 솔라리
  'hist-0102-realmadrid__raul': man(2, 'short_neat', 'black'), // 라울 곤살레스
  'hist-0102-realmadrid__morientes': man(2, 'short_neat', 'black'), // 페르난도 모리엔테스
  'hist-0102-realmadrid__cesar': man(2, 'short_neat', 'black'), // 세사르 산체스
  'hist-0102-realmadrid__flavio': man(5, 'buzz', 'black'), // 플라비우 콘세이상
  'hist-0102-realmadrid__guti': man(2, 'long_flow', 'blonde'), // 구티
  'hist-0102-realmadrid__mcmanaman': man(1, 'curly', 'light_brown'), // 스티브 맥마나만
  'hist-0102-realmadrid__savio': man(2, 'short_neat', 'dark_brown'), // 사비우
  'hist-9495-ajax__f_deboer': man(1, 'short_neat', 'dark_brown'), // 프랑크 더 부르, 로날트 더 부르
  'hist-9495-ajax__r_deboer': man(1, 'short_neat', 'dark_brown'), // 프랑크 더 부르, 로날트 더 부르
  'hist-9495-ajax__blind': man(1, 'short_neat', 'light_brown'), // 다니 블린트
  'hist-9495-ajax__reiziger': man(4, 'buzz', 'black'), // 미하얼 레이지허르
  'hist-9495-ajax__overmars': man(1, 'short_neat', 'light_brown'), // 마르크 오베르마르스
  'hist-9495-ajax__litmanen': man(1, 'long_flow', 'dark_brown'), // 야리 리트마넨
  'hist-9495-ajax__finidi': man(6, 'buzz', 'black'), // 피니디 조지
  'hist-9495-ajax__kluivert': man(5, 'buzz', 'black'), // 파트릭 클라위버르트
  'hist-9495-ajax__bogarde': man(5, 'buzz', 'black'), // 빈스턴 보가르더
  'hist-9495-ajax__oulida': man(3, 'short_neat', 'black'), // 타릭 울리다
  'hist-9495-ajax__kanu': man(6, 'buzz', 'black'), // 은완코 카누
  'hist-9495-ajax__van_vossen': man(1, 'short_neat', 'light_brown'), // 페테르 판 포선
  'era60-lb-1': man(2, 'short_neat', 'dark_brown'), // 자친토 파케티
  'era60-cb-1': man(1, 'short_neat', 'blonde'), // 보비 무어
  'era60-cb-2': man(2, 'swept_back', 'black'), // 체사레 말디니
  'era60-rb-1': man(6, 'buzz', 'black'), // 자우마 산투스
  'era60-cdm-1': man(2, 'swept_back', 'black'), // 루이스 수아레스 미라몬테스
  'era60-cm-1': man(1, 'swept_back', 'blonde'), // 보비 찰턴
  'era60-cm-2': man(2, 'short_neat', 'dark_brown'), // 잔니 리베라
  'era60-lw-1': man(1, 'long_flow', 'dark_brown'), // 조지 베스트
  'era60-b-1': man(1, 'short_neat', 'dark_brown'), // 고든 뱅크스
  'era60-b-2': man(3, 'short_neat', 'black'), // 닐톤 산투스
  'era60-b-3': man(2, 'short_neat', 'black'), // 산드로 마촐라
  'era60-b-5': man(5, 'buzz', 'black'), // 에우제비우
  'era70-gk-1': man(1, 'curly', 'dark_brown'), // 제프 마이어
  'era70-cb-2': man(2, 'short_neat', 'dark_brown'), // 가에타노 시레아
  'era70-rb-1': man(3, 'short_neat', 'black'), // 카를루스 아우베르투
  'era70-cm-1': man(1, 'afro', 'dark_brown', 'full_beard'), // 파울 브라이트너
  'era70-lw-1': man(2, 'swept_back', 'black', 'goatee'), // 로베르토 히벨리누
  'era70-rw-1': man(5, 'afro', 'black'), // 자이르지뉴
  'era70-b-2': man(1, 'short_neat', 'blonde'), // 베르티 포크츠
  'era70-b-3': man(1, 'long_flow', 'blonde'), // 귄터 네처
  'era70-b-4': man(2, 'long_flow', 'dark_brown'), // 마리오 켐페스
  'era70-b-5': man(1, 'curly', 'dark_brown'), // 케빈 키건
  'era80-b-1': man(1, 'curly', 'light_brown'), // 하랄트 슈마허
  'era80-b-2': man(2, 'long_flow', 'dark_brown'), // 안토니오 카브리니
  'era80-b-3': man(3, 'curly', 'black', 'full_beard'), // 소크라테스
  'era90-cb-2': man(1, 'short_neat', 'ginger'), // 마티아스 잠머
  'era90-cdm-1': man(2, 'long_flow', 'dark_brown'), // 페르난도 레돈도
  'era90-b-3': man(1, 'short_neat', 'dark_brown'), // 미카엘 라우드루프
  'era90-b-4': man(2, 'short_neat', 'black', 'stubble'), // 흐리스토 스토이치코프
  'era00-b-5': man(1, 'short_neat', 'dark_brown'), // 뤼트 판 니스텔로이
};
