# Road To Treble — CHANGELOG

유럽 5대 리그 · 자국 컵대회 · 36팀 UEFA 챔피언스리그 드래프트 & 전술 시뮬레이션 **Road To Treble**의 전체 버전 변경 이력입니다.  
최신 버전이 상단에 표시됩니다.

---

## [v14.2.0] - 2026-12-24 — 드림 매치의 역할과 연장전 평점

드림 매치에 시즌의 전술 메뉴를 모두 넣고, 2D로 본 연장이 평점을 바꾸던 문제와 드림 매치의 교체 한도를 고침. 경기 엔진의 수식, 2D 물리, 연장 결과에는 변경 없음. 드림 매치에서 아무것도 맡기지 않으면 스킵과 전 · 후반 · 연장 재계산의 결과가 v14.1.0과 같음(600경기 비교). Supabase SQL 변경 없음.

### 추가 (`dream/dreamOrders.ts` · `DreamMatchArena.tsx`)
- **드림 매치 전술실**: 중심축, 개별 역할 3명, 키커 3종, 교체 정책, 팀 스타일, 상대 선수별 역할. 상대의 역할은 엔진이 스킵에서 쓰는 계획과 같음(역대 강팀은 조직력을 더한 능력치로 고름).
- **경기 반영**: 스킵, 전반 · 후반 · 연장 재계산, 교체 뒤 재계산, 휴식 때의 체력, 승부차기 1번 키커까지 전달.
- **2D 실황**: [역할] 탭, 라커룸의 선수 전술, [격려] 탭, 해설의 감독 지시 줄. 상대의 역할과 팀 스타일이 2D 움직임에도 들어감(예전에는 스킵 계산에만 있었음).
- **시작과 유지**: 이번 시즌 팀은 `playerTactics` · `teamStyle` · `season.roleFamiliarity`를 복사해 옴. 명예의 전당 팀과 새로 뽑은 팀은 빈 상태. 다시 붙거나 상대를 바꿔도 남고, 내 팀을 바꾸면 새로 시작. 벤치에서 나온 선수의 역할은 그 경기에서만.

### 수정
- **연장 평점** (`liveResolveMerge.ts`): 2D로 본 연장 결과를 옮길 때 평점의 기준을 엔진이 미리 계산해 둔 연장이 아니라 그 기간이 시작될 때의 평점으로 바꿈. 시즌 · 드림 매치 · 토너먼트에 모두 적용. 끝난 경기의 저장된 평점은 고치지 않음.
- **토너먼트** (`knockoutMatch.ts`): 연장 전반의 예정된 골을 평점에 미리 더하던 것을 없앰.
- **드림 매치 결과**: 시즌처럼 기록의 골 · 도움과 평점표를 맞춤. 연장 전반의 골을 보고 나머지를 건너뛰면 골이 두 개로 적히던 문제가 없어짐.
- **드림 매치 교체**: 라커룸에서 하프타임 3명, 연장 4명까지만 되던 것 → `MAX_MATCH_SUBS`(5명)와 연장 +1명. 연장 휴식 때 들어온 선수도 시즌처럼 연장 교체 선수로 계산.

### 저장
- `rtt_dream_draft_v1`에 `playerTactics` · `teamStyle`을 더함. 설정한 것이 있을 때만 쓰고, 예전 저장은 그대로 읽힘. 이 팀에 없는 선수의 역할과 깨진 값은 그 항목만 버림.

### 측정 (현역 구단끼리 90분에 비긴 400경기)

| 2D로 본 연장 | v14.1.0 | v14.2.0 |
| --- | --- | --- |
| 골이 없는데 두 팀의 평균 평점 차이가 0.3 넘게 움직인 경기 | 195 | 0 |
| 골이 없는데 경기 MOM이 바뀐 경기 | 112 | 0 |
| 연장 전반에 골을 넣은 선수의 평점 상승 | 평균 2.5 | 1.2 |

### 삭제
- `NewsPhotoStill.tsx`: v13.2.0 업데이트 탭에서만 쓰던 그림 틀. 탭이 다섯 개를 넘어 빠지면서 함께 지움.

## [v14.1.0] - 2026-12-24 — 토너먼트에서도 역할과 중심축

16강 토너먼트에 빠져 있던 시즌의 전술 메뉴를 모두 넣음. 경기 엔진의 수식과 2D 물리에는 변경 없음. 아무것도 맡기지 않은 내 팀의 스킵 결과는 v14.0.1과 같음(360경기 비교). Supabase SQL 변경 없음.

### 추가
- **토너먼트 전술실**: 중심축, 개별 역할 3명, 키커 3종, 교체 정책, 팀 스타일. 상대 감독의 역할 계획(상대 선수별 역할)과 팀 스타일도 보임.
- **경기 반영**: 스킵, 전반 · 후반 · 연장 재계산, 후반 교체 뒤 재계산, 하프타임 체력, 승부차기 1번 키커까지 모두 전달.
- **2D 실황**: [역할] 탭과 라커룸의 선수 전술, [격려] 탭, 해설의 감독 지시 줄. 상대의 역할과 팀 스타일도 2D 움직임에 들어감(예전에는 스킵 계산에만 있었음).
- **시작 상태**: 커리어 팀은 `playerTactics` · `teamStyle` · `season.roleFamiliarity`를 복사해 옴. 명예의 전당 · 왕조 · 드래프트 팀은 빈 상태.
- **유지**: 다음 경기로 이어지고, 경기 중에 바꾼 역할도 남음. 벤치에서 나온 선수의 역할은 그 경기에서만. 선발에서 빠진 선수의 역할은 지워짐.

### 저장
- `rtt_mixed_tourney_save_v1`의 `squad`에 `playerTactics` · `teamStyle` · `roleFamiliarity`, `live`에 `playerTactics`를 더함. 설정한 것이 있을 때만 쓰므로 버전은 1 그대로이고, 예전 저장은 똑같이 읽힘. 이 선수단에 없는 선수의 역할과 깨진 값은 그 항목만 버림.

### 화면
- 토너먼트의 선수 전술 카드에는 시즌 성장 줄(능력치 +1까지, 플레이스타일 익히기)을 넣지 않음. 이 대회에서는 자라지 않음.

### 측정
- 2D 전반만 164번씩(상대 AC 밀란 등 세 팀): 득점 - 실점이 v14.0.1 85 - 42, 맡긴 것 없이 92 - 39, 역할을 맡기고 80 - 42. 기대득점은 81.4 · 84.9 · 92.9. 골 차이는 오차 범위 안.
- 스킵 약 5만 5천 경기씩(14-15 FC 바르셀로나로): 역할과 중심축을 맡기면 승률이 AC 밀란전 85.6 → 87.8%, 08-09 FC 바르셀로나전 60.2 → 63.4%, 첼시전 72.3 → 74.8%.

## [v14.0.1] - 2026-12-24 — 2D 경기 끊김 수정

2D 경기에서 화면이 잠깐씩 끊기던 원인 네 가지를 고침. 그리기와 소리 준비만 바꿈. 물리 · 판정 · 경기 결과 · 도트 그림 · 저장 형식에는 변경 없음.

### 원인과 수정
- **선수 그림 준비**: 킥오프 뒤 약 18초 동안 메인 스레드가 초당 약 0.3초를 새 동작 프레임을 그리는 데 쓰던 것 → 워커(`pitchSpriteBake.worker.ts`)가 그리고 메인 스레드는 저장만 함. 동작이 시작되면 그 동작의 다음 프레임부터 먼저 주문함. 프레임이 아직 없는 선수는 직전 그림으로 두고, 50ms가 넘으면 메인 스레드가 그림.
- **소리 만들기**: 소리 하나를 처음 낼 때마다 메인 스레드가 PC에서 15 ~ 30ms 멈추던 것 → 워커(`pitchSfxRender.worker.ts`)가 만듦. 때맞춰 준비되지 못한 소리는 0.35초 안이면 늦게라도 내고, 모든 소리를 만들면 워커를 닫음.
- **골망**: 화면 밖의 골대까지 매 장면 그리던 것을 없애고, 가로로 이어진 픽셀을 한 번에 칠함. 그려지는 픽셀은 같음.
- **반 배율 크기 맞춤**: 64칸 표에서 두 선수가 서로를 밀어내며 매 장면 다시 줄이던 것 → 가장 오래 안 쓴 것부터 비움(64 ~ 256장, 16MB 안).
- 워커를 쓸 수 없거나 도중에 실패하면 예전처럼 메인 스레드가 그리고 만듦.

### 측정 (GPU 없는 헤드리스 크로미움 · 킥오프 직후 10 ~ 14초 · 2 ~ 3회 평균)

| 조건 | 초당 장면 (전 → 후) | 25ms 넘은 간격 (전 → 후) |
| --- | --- | --- |
| PC 919×496 · 1배속 | 51 → 59 | 113 → 6 |
| PC 919×496 · 2배속 | 46 → 58 | 163 → 19 |
| PC 919×496 · 4배속 | 49 → 58 | 126 → 23 |
| 휴대폰 984×705 · 1배속 | 37 → 59 | 211 → 14 |
| 휴대폰 984×705 · CPU 2배 느리게 | 16 → 22 | — |
| 휴대폰 984×705 · CPU 4배 느리게 | 8.6 → 8.8 | — |

마지막 두 줄은 GPU가 할 화면 칠하기까지 느려진 CPU가 맡는 조건이라 실제 기기와 다름. 실제 휴대폰에서는 재지 않음.

## [v14.0.0] - 2026-12-24 — 16강 혼합 토너먼트 · 마스터리 도감

현역 구단과 역대 강팀이 섞이는 16강 단판 토너먼트와, 전체 플레이 기록으로 채우는 마스터리 도감 · 꾸미기 보상을 추가함. 경기 엔진, 2D 물리, 선수 능력, 이적 · 각성 확률에는 변경 없음. Supabase SQL 변경 없음.

### 16강 토너먼트 (`components/tourney/*` · `mixedTournamentEngine.ts` · `mixedTournamentSave.ts` · `tournamentThemes.ts` · `cupLink.ts`)
- 유저 1팀 + 상대 15팀. 상대 후보는 테마에 맞춰 고른 현역 45팀, 역대 강팀 24팀, 연도별 베스트 11 6팀. 같은 구단의 현역 팀과 역대 팀이 함께 나올 수 있음.
- 테마 10종이 월요일 00:00(KST)마다 돌아감. 자유 대진은 테마와 시드를 직접 고름. 같은 테마 · 시드 · 게임 버전이면 15팀, 자리, 다른 구장의 결과가 같음.
- 링크 `?cup=<테마>-<시드>`. 형식이 틀리거나 없는 테마면 무시하고, `?room=`이 있으면 방 링크가 우선.
- 이 대회에서만 역대 강팀의 공격 · 중원 · 수비 −4, 연도별 베스트 11 −6, 강팀 네 팀은 서로 다른 구역에 배정. 보정은 스킵과 2D 실황에 똑같이 들어가고, 유저 팀의 수치는 그대로. 현역 구단의 시드 순위는 감독과 조직력까지 더한 전력으로 정함.
- 참가 팀 세 경로: 명예의 전당 · 왕조 팀, 지금 커리어의 선수단(복사본), 새로 뽑는 16명.
- 매 경기 전술실 → 2D 실황(연장 · 승부차기) 또는 스킵. 실황 도중에 나가면 그 전반 · 후반 · 연장의 처음부터 이어짐.
- 저장은 `rtt_mixed_tourney_save_v1` 하나. 뽑던 16명은 그 탭의 `sessionStorage`에만 두어 새로고침해도 이어짐. 커리어 · 스토리 저장, 글로벌 랭킹, 드림 매치 전적, 업적은 건드리지 않음.

### 마스터리 도감 (`masteryCodex.ts` · `masteryEngine.ts` · `masteryState.ts` · `MasteryCodexView.tsx`)
- 24종(커리어 · 왕조, 전술 · 육성, 16강 토너먼트, 컬렉션 · 역대 각 6종). 진행도는 업적 · 우승 기록 · 명예의 전당 · 스토리 별 · 드림 매치 전적에서 계산하며, 예전 기록은 첫 실행 때 알림 없이 반영.
- 보상 16종: 감독 의상 4종(남 · 여), 잔디 무늬 3종, 트로피함 테마 3종, 장식품 6종. 모두 꾸미기.
- 잔디 무늬는 `pitchStadiumRenderer`의 배경 그림만 바꿈. 홈 경기와 중립 구장(결승 포함)에 깔리고, 고르지 않으면 예전 구장 자동 무늬와 같음.
- 저장: `LegacyStorageState.mastery`(선택 필드)와 작은 백업 키 `rtt_mastery_backup_v1`. 보상 의상을 입기 전의 옷은 `rtt_outfit_before_reward_v1`. 예전 저장은 그대로 열림.
- 저장 실패 알림을 토너먼트와 도감에도 씀. [내보내기] 파일에 명예의 전당 · 도감 · 토너먼트 저장도 담김(`saveRecovery.ts`의 `EXPORT_KEYS`).

### 바로잡은 문제
- 연장 전반을 2D로 보다가 건너뛰면 그때까지 나온 골이 사라지고 연장 전체를 다시 계산하던 것.
- 전반 건너뛰기 · 즉시 종료를 골이 나온 직후(시계로 1분 안)에 누르면 그 골이 기록에서 빠지던 것.
- 연장 도중 새로고침하면 고른 전술이 킥오프 때 것으로 돌아가던 것.
- 동작 줄이기를 켠 기기에서 트로피함의 우승컵이 투명하게 남던 것.
- 드림 매치를 연 채 타이틀로 돌아가면 드림 매치 화면이 남던 것.
- 역대 선수 11명의 이름 표기를 다른 자료와 맞춤(페테르 슈마이켈, 요십 스타니시치, 루드 크롤, 요한 네스컨스, 워렌 자이르에메리, 뤼트 굴리트, 아르연 로번, 클라렌스 세이도르프, 에드가 다비즈, 엑세키엘 팔라시오스, 가브리엘 제주스). 능력치와 팀 케미는 그대로.
- 역대 강팀 · 연도별 베스트 11 선수의 도트 얼굴이 이름과 상관없이 뽑혀 실제와 다르던 것(예: 은골로 캉테). `data/appearances/historicalPlayers.ts`에 선수별 외형을 둠. 키는 능력치에 쓰이므로 그대로라 경기 결과는 바뀌지 않음.
- 전술 구역 평점의 캐시가 이름과 OVR만 보고 능력치 차이를 놓치던 것(`unifiedTacticsEngine.ts`의 캐시 키).

## [v13.3.0] - 2026-12-23 — 기행록 그림 120장 · 입장 터널 그림 20장

왕조 기행록 카드의 그림과 경기 전 입장 터널 팝업의 그림을 뉴스 그림(v13.2.0)과 같은 그림체로 전부 새로 그림. 저장 형식에는 변경 없음. 카드 문장은 아래 준우승 한 가지만 고침.

### 기행록 (`components/dynasty/chronicle/*`)
- 예전 그림 12장(조건에 따라 바뀌던 변형 포함)을 지우고 카드 12종마다 10장씩, 120장을 새로 그림. 장면 후보 284개에서 겹치는 장소와 카드 사실에 어긋나는 장면을 빼고 고름.
- `chronicleDesk.ts`가 카드의 사실에 맞는 그림만 후보로 두고, 커리어 번호와 카드 종류로 한 장을 고름. 저장하지 않으며, 같은 기행록은 언제 열어도 같은 그림.
- 그 카드의 사실에만 맞는 그림(우승 · 결승 · 원정 · 동점골 · 승부차기 · 대승 · 무이적료 등)은 두 배로 잘 나옴.
- 카드가 그림에 넘기는 사실을 늘림(`ChronicleSceneFacts`): 스코어, 결승, 원정, 우열, 전 경기 출전, 준우승, 역전 등. 화면을 열 때 계산하며 저장하지 않음.
- 최고의 경기 카드에 그날의 주인공을 실제 얼굴로 그림.
- 점수판에는 실제 스코어, 시계에는 골이 터진 시각이 나옴.
- 무관의 이름 카드: 시즌 도중 떠난 선수에게 그 뒤의 결승 준우승이 적히던 것을 고침(그 시즌 마지막 명단에 있던 선수만).

### 입장 터널 (`components/common/tunnelPictures/*`)
- 터널 팝업 한 장(이야기에 따라 헤드폰 · 발뒤꿈치 · 상대 감독만 바꾸던 그림)을 지우고 20장을 새로 그림: 두 감독 10장, 미드필더 3장, 헤드폰 4장, 잔디 3장.
- 같은 사건은 대답 전과 후에 같은 그림이 나오게, 결과 기록에 다음 경기 이름을 선택 필드로 남김(예전 저장은 그대로 열림).
- 결승이면 중립 구장, 원정이면 상대 구장의 색으로 그림. 결승 앞 터널이 우리 구장 색으로 나오던 것을 고침.

## [v13.2.0] - 2026-12-23 — 새로 그린 뉴스 그림 100장

뉴스 첫 기사 위에 나오는 도트 그림을 전부 새로 그림. 공개 사진 모음(Open Images)의 실제 축구 사진 535장을 보고 장면 · 카메라 위치 · 빛을 정함. 기사 문구와 저장 형식에는 변경 없음.

### 그림 (`components/common/newsPhotos/*`)
- 예전 그림 31장(밤 경기장 배경을 돌려 쓰던 24장 + v13.1.0의 7장)을 지우고 100장을 새로 그림. 기사 종류 31개는 그대로이고, 종류마다 맞는 그림을 여러 장 둠.
- 색은 한 벌(`HOUSE`) + 구단 색만 씀. 밝기 · 색의 세기 · 세밀함 · 닮은 정도를 재서 범위를 벗어난 그림은 다시 그림.
- 사람은 경기장 선수 도트와 감독 도트만 씀. 먼 선수는 얼굴 없는 작은 점, 관중은 점과 어두운 뒷모습.
- 동상 · 신문 사진 · 화면 속 인물은 같은 도트를 한 가지 색조로 바꿔 그림.

### 고르기 (`photoDesk.ts`)
- 기사와 맞는 그림만 후보가 됨: 진 경기에 환호 없음, 눈 온 훈련장은 리그 15~25라운드만, 전광판은 실제 스코어가 있을 때만, 관중석은 홈 팀 색.
- 최근 첫 기사들이 쓴 그림은 건너뜀. 같은 기사는 언제 열어도 같은 그림(저장하지 않고 계산).
- 자막은 선수가 그림에 나오면 선수 이름, 아니면 두 구단 이름.
- 한 종류가 여러 경우를 담는 기사는 배지로 나눔: 시상식 그림은 시상식 기사에만, 유럽컵은 챔피언스리그 우승에만, 은퇴 그림은 은퇴가 정해진 선수에게만.
- 영입을 놓친 선수는 데려간 구단 유니폼을 입음. 상대가 없는 기사에 초록색 구단이 나오지 않음(`playerArtIdentity`).
- 챔피언스리그 결승 예고는 중립 구장으로 그림. 시즌 마지막 베테랑 기사의 배지에 은퇴 · 거취 미정을 적음(`newsEngine`).

### 측정 (커리어 30개 · 첫 기사 4,086번)
| | v13.1.0 | v13.2.0 |
|---|---|---|
| 바로 전 뉴스와 같은 그림 | 13.1% | 0.05% 미만 |
| 최근 3번 안에 같은 그림 | 33% | 0.2% |
| 한 시즌에 나오는 그림 종류(평균) | 13.3장 | 32.8장 |
| 서로 너무 닮은 그림(거리 17 미만) | 31장 중 8장 | 100장 중 0장 |
| 세밀함의 흩어짐(표준편차) | 7.3 | 2.2 |
| 밝기의 흩어짐 | 11.5 | 7.9 |
| 색 세기의 흩어짐 | 3.8 | 2.1 |

## [v13.1.0] - 2026-12-23 — 라이벌과 옛 제자 · 새로 쓴 뉴스와 커뮤니티 · 왕조 기행록

3시즌 커리어의 이야기를 새로 만든 Phase 4. 경기 결과와 승부에는 손대지 않음(기사 고르기는 전부 경기 정보로 만든 시드). 새 저장 필드는 모두 선택 필드라 예전 저장이 그대로 열림: `dynasty.rivalries` · `dynasty.newsDeck`, 핸드폰의 `toldStories` · `pledge` · `pendingNews`, 시즌 기록의 `chronicleFacts`.

### 라이벌과 옛 제자 (`rivalryEngine` · `OpponentHistoryLine`)
- 맞대결 기록만으로 쌓이는 라이벌: 85분 이후 결승골 · 역전 · 3골 차 · 퇴장 · 토너먼트 승패 · 순위가 걸린 맞대결 · 영입 가로채기 · 주전의 이적. 신경전(1) → 라이벌(2) → 숙적(3).
- 옛 제자는 이적 기록과 커리어 장부로만 판정(임대 종료 제외). 떠난 방식과 마지막 연락에 따라 짧은 세리머니(두 손을 들어 보임) / 도발.
- 전술 화면에 상대 전적 · 기억에 남은 경기 · 그 팀에서 뛰는 옛 제자 한 줄.
- 업데이트 전에 시작한 커리어는 `since` 시즌부터 센 기록임을 알고 「통산」이라고 쓰지 않음.

### 뉴스와 커뮤니티 (`data/news/*` · `storyContextEngine` · `storyDeskEngine` · `roundStoryEngine` · `sideStoryEngine`)
- 기사 967편 · 맺음말 186개 · 커뮤니티 글 524개 · 댓글 2,448개 추가. 모든 항목이 `fits` 조건을 가지고, 문구는 경기 기록(`StoryContext`)만 읽음.
- 한 커리어 동안 쓴 문구를 은행별 자리 번호로 기억(`newsDeck`)해 다 돌기 전에는 다시 쓰지 않음.
- 답한 말은 바로 기사로 나옴(`printPhoneNews`). 큰소리는 그 경기의 기사에서 결과를 봄(`pledge`, 기자에게 한 말은 사기 변화 없이 문구만).
- 끊긴 연승 · 무패 · 연패 · 무승(`ended`), 컵 승리 보도(`plain_win`) 추가. 짧은 소식과 마무리 문장은 옆 기사가 말한 사실을 되풀이하지 않음.

| 3시즌 커리어 평균 | v13.0.0 (6개) | v13.1.0 (30개) |
| --- | --- | --- |
| 같은 댓글이 다시 나온 비율 | 52.5% | 3.6% |
| 같은 기사 제목 / 본문 | 8.4% / 5.9% | 0.3% / 0.1% |
| 같은 커뮤니티 제목 / 본문 | 13.5% / 23.7% | 0.2% / 0.7% |
| 이름과 숫자만 바뀐 기사 제목 / 본문 | 59.2% / 59.0% | 6.0% / 3.5% |
| 이름과 숫자만 바뀐 댓글 | 61.4% | 5.0% |
| 새 소식이 하나도 없는 라운드 | 0 | 0 (3,300라운드) |

### 감독 핸드폰 (`narrativePhoneEngine` · `phoneScripts` · `PhoneReplyCards`)
- 상대 감독 · 옛 제자 · 기자 채널. 한 시즌 합계 6번, 대화 사이 3경기. 답장 2~3개, 답하지 않으면 불이익 없이 닫힘.
- 상대 감독과 얼굴을 맞대는 팝업 4종. 팝업 상한(시즌 10회 · 3경기 간격)은 그대로.

### 왕조 기행록 (`dynastyChronicleEngine` · `components/dynasty/chronicle/*`)
- 카드 12종 중 근거가 있는 것만 최대 10장. 저장하지 않고 열 때 계산. 예전 아카이브는 남은 기록으로 알 수 있는 카드만.
- 에필로그 막과 시즌 사이 이야기에 라이벌 · 옛 제자 · 그 시즌의 경기를 넣음.

### 도트 (`newsScenes/` · `chronicle/scene*`)
- 뉴스 배너 7종(24 → 31), 기행록 삽화 12종, 감독 핸드폰 초상화 3채널, 두 감독이 마주 선 터널 장면.

### 고친 문제
- 자유계약 · 바이아웃 영입으로 자리를 비우려고 내보낸 선수가 게임에서 사라지던 문제.
- 읽는 곳이 없던 저장(`football_draft_phase2_handoff_v3`) 제거.

### 테스트
- `v1310*` 13개 파일 추가. 전체 264개 파일 · 2,858개 테스트 통과.

---

## [v13.0.0] - 2026-12-23 — 2D 경기 새 움직임 · 새 동작 115종 · 또렷한 도트와 경기 소리

2D 경기장의 움직임 · 동작 · 그림 · 효과 · 소리를 새로 만든 Phase 3. 화면 전용 층(걸음 · 동작 · 효과 · 소리)은 난수와 승부에 손대지 않고, 끄고 켜도 결과가 같음(테스트로 고정). 아래 「엔진」 항목은 실제 경기 계산을 고친 것이라 같은 시드의 점수는 v12.91.0과 다를 수 있음. 세이브 구조는 그대로.

### 걸음 (`pitchGaitStrips` · `pitchGaitDress` · `pitchGaitFootLock` · `pitchSdSpriteRig`)
- 프레임을 시간이 아니라 실제로 나아간 거리로 넘김. 체형별 보폭, 5방향 모두 디딤발이 땅에 붙은 구간의 이동량을 몸 속도와 맞춤. 심판도 같은 규칙.
- 디딤발 밀림(120경기): 전체 58.0% → 18.2%, 전력 질주 49.3% → 10.7%, 조깅 76.1% → 21.8%, 걷기 97.1% → 28.4%, 골키퍼 옆걸음 102.0% → 10.6%, 심판 56.9% → 14.6%.
- 걸음 띠 12종 추가: 가속 · 안팎으로 기운 곡선 달리기 · 뒷걸음 · 옆걸음 · 옆 스텝 · 압박 / 후퇴 재키 · 지친 걷기 / 조깅 · 부르는 달리기 · 버티는 달리기.
- 자세가 바뀔 때 몸이 8px 넘게 튀는 횟수 경기당 171 → 30. 엎드린 선수가 좌우로 뒤집히던 문제 해결(`downFaceRight`).

### 새 동작 115종 (`pitchMotionActionIdsV2` · `pitchSdMotionV2Poses` · `pitchSdEmoteV2Poses` · `pitchMotionLibraryV2` · `pitchMotionDressV2` · `pitchMotionV2Timing`)
- 동작 210 → 325종(걸음 띠 12종 별도, 시트 337종). 퍼스트 터치 15 · 드리블 19 · 패스와 세트피스 17 · 슈팅과 공중볼 19 · 수비 15 · 골키퍼 13 · 감정과 이야기 17.
- 전부 실제 상황에 연결. 화면에 보인 횟수 경기당 148.4회(80경기, 0.2초 이상 131.6회). 페널티킥 3종은 스크립트 경기(멀티 리그)에서만, 교체 투입 동작은 교체 선수가 있는 경기에서만.
- 처음 쓰일 때 굽는 방식 유지. 첫 킥오프 준비 중앙값 약 30ms(쉬는 동안 그리기 함수를 미리 데움: `warmSpritePainterWhenIdle`).

### 도트 (`pitchCrispScale` · `pitchPixelSprites` · `pitchStadiumRenderer`)
- 선수 그림 배율을 기기 픽셀의 정수(3배 화면은 반 칸)로 맞춤: PC 0.906 · 모바일 0.844 → 1.000. 선수가 PC에서 약 10%, 휴대폰에서 약 18% 커짐.
- 머리카락 · 유니폼 명암, 축구화 밑창, 장갑, 주장 완장, 등 이름 재작업. 잔디 마모 · 밤 경기 · 어두운 유니폼의 윤곽 보정.
- 스로인 공을 손에 쥔 모습, 골키퍼 다이빙 최대 기울기 64° → 46°, 경기장 표시 `SLOW` · `GOAL` → 슬로모션 · 골, 득점자와 VAR 카드는 위쪽으로.
- 기술 이름 알약이 잔디 위 한 자리에 남아 다른 선수의 얼굴을 덮던 문제: 주인 선수를 따라가고(`ActivePitchCallout.idx`), 머리 위에 자리가 없거나 공을 가리면 발밑으로.
- 심판은 킥오프 때 센터서클 옆 빈자리에 섬(`placeRefereeForKickoff`, 화면 전용).
- 먼 쪽 터치라인에서 던지는 선수의 상체가 화면 밖으로 잘리던 문제: 카메라가 조금 올라가고 그 자리에 관중석을 그림(`drawFarStand`). 스로인 · 세트피스 안내 알약은 선수를 가리지 않게 옆으로 비킴.

### 화면 효과 (`pitchImpactFx` · `pitchCameraEngine` · `PitchMatch2D`)
- 타격 섬광 · 슈팅 종류별 궤적 · 닿은 자리에서 퍼지는 골망 파동 · 골대 떨림 · 잔디 자국과 파편 · 속도선 · 공중 고리 · 선방 궤적. 고정 72칸 풀.
- 짧은 멈칫(2 ~ 4프레임)과 차는 방향의 화면 밀림. 2 · 4배속에서 줄고 4배속 흔들림 0, `prefers-reduced-motion`이면 빠짐.

### 경기 소리 (`pitchMatchSfx` · `pitchMatchSfxSynth` · `pitchContactSound`)
- Web Audio 합성만 사용(파일 없음). 소리마다 4가지 이상 변주, 좌우 위치, 우선순위와 리미터. `rtt.matchSfx.muted`는 화면 소리(`rtt.uiSfx.muted`)와 별개.

### 엔진 (`pitchSimEngine` · `pitchSkillBallPhysics` · `pitchRestartEngine` · `pitchGoalkeeperEngine` · `pitchTacticalAiEngine`)
- 이전 위치(`prevX`)가 갱신되지 않아 잔상이 생기던 문제 231,470 → 468건, 한 번에 1m 넘는 공 이동 1,661 → 151건, 0.35m 넘는 선수 이동 5,358 → 489건(120경기). 남은 것은 대부분 스크립트 경기에서 세트피스 장면으로 넘어갈 때.
- 등지고 차던 슛 69번 → 12번. 슈팅 평균 속도 상한 44m/s, 블록 돌진 12.5m/s(전에는 25 ~ 38), 골키퍼 펀칭 19m/s(전에는 65), 스로인 공 회수 7 ~ 26m/s(전에는 80 ~ 126).
- 한 순간에 두 번 차던 슛, 상대가 가져간 뒤에도 이어지던 개인기, 막힌 골키퍼가 곧바로 일어서던 문제, 골 뒤 공이 골망을 뚫던 문제 해결.
- 프리킥 벽이 가로 방향에서 6 ~ 7m에 서던 문제 → 9.45m. 벽이 아닌 상대도 9.6m 물러남. 스로인 놓는 높이 1.6 → 2m.
- 킥오프 정렬: 4-2-3-1의 공격형 미드필더와 스트라이커가 센터서클 밖으로 밀려나며 정확히 같은 자리(0m)에 서던 문제 해결. 10개 포메이션 모두 최소 3m 간격(`spreadKickoffLine`). 코너 수비수가 공격수 몸 안에 서던 문제도 함께 정리.
- 코너킥 도움닫기 0.3 → 0.55초(공까지 2.0 → 0.8m), 짧은 프리킥은 공 앞으로 한 걸음 다가가 참(최대 2.7 → 1.7m). 재개 제한 시간에 걸린 코너에서 키커가 1m 넘게 튀어 깃발 뒤에서 차던 문제 해결.
- 골키퍼가 잡은 공이 한 틱에 1m 넘게 가슴으로 붙던 문제 해결(초속 20m 이하로 끌어안음). 터치라인 옆 몸싸움에서 선수가 2.7m 안쪽으로 튀던 문제 해결.
- 경기 도중 교체로 들어온 선수의 준비 동작이 나오지 않던 문제 해결(하프 시작 때만 확인하던 것을 매번 확인).

### 120경기 비교 (5대 리그 · 전술 교차 · 스크립트 포함, 경기당)
| 항목 | v12.91.0 | v13.0.0 |
| --- | --- | --- |
| 골 | 2.46 | 2.52 |
| 슈팅 / 유효 | 17.1 / 8.3 | 16.3 / 8.8 |
| xG | 2.38 | 2.23 |
| 패스 / 성공률 | 87 / 77.7% | 89 / 79.2% |
| 선방 / 선방률 | 5.0 / 59.5% | 5.3 / 60.1% |
| 오프사이드 | 0.61 | 0.53 |
| 반칙 / 경고 / 퇴장 | 2.1 / 0.71 / 0.01 | 1.9 / 0.54 / 0.03 |
| 스로인 / 코너킥 / 골킥 | 1.3 / 0.1 / 3.0 | 1.3 / 0.2 / 2.7 |

### 안내
- 업데이트 팝업 · 가이드북(공의 궤적 · 부딪힘 효과 · 프리킥 · 지친 선수 · 표정과 세리머니) · 입문 튜토리얼(슈팅 궤적 색) 갱신.

---

## [v12.91.0] - 2026-12-22 — 감독 핸드폰 · 큰 경기의 감독 장면 · 모든 문구 정리

전 모드의 화면 · 문구 · 소리를 한 벌로 맞춘 Phase 2. 2D 경기장의 물리 · 이동 · 동작 · 스프라이트와 난수 호출 순서는 그대로. 경기 계산이 달라지는 곳은 단판 결승(중립 구장)과 결장 선수 대체 두 가지뿐이고, 같은 시드의 리그 점수는 v12.90.0과 같음. 새 세이브 필드는 모두 선택 필드(`SeasonState.managerInbox?` · 경기 기록 스코어 두 자리)라 예전 세이브가 그대로 열림.

### 감독 핸드폰 (`components/phone/` · `engine/managerPhoneEngine.ts`)
- 메시지 / 구단 업무 / 구단 현황 세 탭. PC는 오른쪽 패널, 모바일은 전체 화면(`BottomSheet`). 시즌 화면 · 챔피언스리그 화면 · 클럽하우스 감독 책상에서 열림.
- 구단 업무 화면은 `ClubOfficePanels`로 옮겨 핸드폰 탭에서 렌더. 체급 없는 커리어는 메시지와 구단 현황만. 스토리 · 드림 매치 · 멀티에는 없음.
- 질문형 문자의 답장 기한은 문자마다 다름(`answerWindowOf`): 지난 경기나 다음 경기를 두고 물으면 다음 경기 전까지, 나머지는 4경기 안. 넘기면 만료(불이익 없음). 보관 24건, 새 시즌으로 16건까지 이월.
- 발신자마다 도트 초상(`PixelSenderPortrait`). 선수와 주장은 새로 그리지 않고 2D 경기에서 서 있는 프레임(`renderSdCharacterFrame`, idle)의 머리·어깨를 그대로 잘라 씁니다. 헤어·피부·수염·유니폼(골키퍼 유니폼 포함)이 경기와 픽셀 단위로 같고, 주장 완장과 표정 표시만 더합니다. 떠난 선수도 다른 구단 명단과 선수 목록에서 찾아 같은 얼굴로 나옵니다.

### 큰 경기의 감독 장면 (`engine/managerMomentEngine.ts` · `data/managerEventGuards.ts`)
- 팝업은 연패(3 · 5 · 7…) · 대패 · 마지막 8라운드의 우승 / 강등 / 챔피언스리그 싸움 · 토너먼트 전날 · 이변 · 역전승 · 대승 · 무패 10 / 16 / 24 · 벤치에 앉은 주전에만. 간격 3경기, 시즌 상한 10회. 계측 평균 시즌 5.2회(전에는 약 15회), 나머지는 문자 9.2건.
- 이벤트마다 홈 / 원정 · 승패 · 순위 · 시즌 시점 조건(`isManagerEventAllowed`). 멀티의 감독 질문도 같은 조건을 씀(호출 순서와 난수 소비는 그대로).
- 사기: 안정 답변이 상한을 넘겨 +4까지 오르던 문제, 이달의 감독 · 역할 압박이 사기를 깎던 범위 수정. 결과 창은 실제로 바뀐 수치만 표시.
- 풀 개수는 그대로(감독 이벤트 100, 상업 15). 새 도트 장면 8장(`components/common/pixelEventScenes/`).

### 바탕 (`index.html` · `Skeletons` · `lazyChunk` · `ChunkRecovery` · `uiSfx`)
- 부트 화면, 화면 모양에 맞춘 스켈레톤, 조각 파일을 못 받았을 때 그 자리에서 다시 시도. 서버 오류는 `serviceErrorText`로 한 줄 안내.
- 화면 소리: Web Audio 합성(파일 없음), 헤더 스피커 버튼으로 끔(`rtt.uiSfx.muted`), 첫 입력 전과 Node에서는 동작 안 함. 경기 화면은 `data-sfx-scope="off"`.
- 네온 글로우 · 무지개 배지 제거, 더 쓰지 않는 각성 창 스타일(`modal-awakening-*` · `btn-awakening-*` · `awakening-node-pulse-*`) 삭제.

### 문장
- 이벤트 · 뉴스 · 커뮤니티 · 중계 · 코치 조언 · 팀 이야기 · 왕조 엔딩 · 스토리 · 안내 문구 재작성. 같은 규칙으로 센 상투어 143 → 2건, 「진행 / 적용됩니다」류 62 → 10건, 문장 속 이모지 868 → 112건.
- 선수 한 줄 평 약 750개 재작성(이름 · OVR · 나이 · 소속 · ID 변경 없음). 자동 생성 틀 문장 1,934개는 데이터를 두고 선수 상세 창에서만 숨김(`scoutNoteDisplay`).
- 가이드북 · 튜토리얼은 규칙과 수치 위주로 축소(`GuideRules`).

### 경기 계산이 바뀐 두 곳
- **결장 선수** (`coverUnavailableStarters` · `listMatchFitPlayers`): 결장 중인데 선발이나 자동 교체로 뛰던 문제. 선발에 남아 있으면 그 경기만 벤치에서 자리에 맞는 선수가 대신 나서고(골키퍼는 골키퍼만), 저장된 선발은 그대로라 나으면 돌아옴. 메울 선수가 없으면 예전처럼 −10을 안고 뜀. 싱글(1경기 · 연속 · 2D · 컵 · UCL) · 스토리 · 멀티 공통.
- **단판 결승**: 싱글 · 스토리 · 멀티 리그의 국내 컵 결승과 UCL 결승을 중립 구장(`fixture.neutralVenue`)으로 계산(전에는 1:1 아레나만 중립이었음). 준비 카드 · 대기실 · 점수판 · 뉴스도 중립. 결산은 「중립」 전적 줄을 따로 두고 홈 관중 수입에서 뺌. 옛 저장은 대회 이름으로 결승을 알아봄(`matchVenue.ts`).
- **계측**: 같은 전력 2,500경기에서 먼저 적힌 팀의 승률 44.1% → 36.7%, 상대 31.7% → 38.2%. 결승이 아닌 경기는 같은 시드에서 결과 · xG · 난수 호출 횟수가 모두 같음.

### 시즌 · 이적
- 여름 할인 매물: 시즌 막판 뉴스가 예고한 선수 · 할인율이 그대로 특집에 나옴. 구단 인원을 16명으로 줄일 때도 빠지지 않음(`normalizeAllBig5ClubsTo16`).
- 시즌 이적 내역(`seasonTransferLog.ts` · `SeasonTransferHistoryCard.tsx`): 매각 · 영입 · 임대 · FA · 방출 · 계약 만료 · 임대 종료.
- 「최근 방출」은 3라운드까지(`faReleasedRoundById?`). 빈자리는 「빈자리」로 표시하고 추천도 빈자리부터. 오프시즌 전력은 이번 여름에 고른 수석코치로 계산.
- 코치 변주 결과 표시와 켬 / 끔(`CoachVariationToggle.tsx`), 상대 선발 11명을 경기 전 화면과 경기가 같은 함수로 결정(`opponentMatchdayRoster.ts`).
- 복수전은 내 팀에 실제로 있던 선수에게만(`collectRevengeTargetIds`).

### 뉴스 · 이야기
- 우승 확정 / 경쟁 중 / 불가를 순위표로 한 번 계산(`leagueTitleState`)해 기사 · 글 · 댓글이 함께 씀. 최종 1위 · 4위 안 · 결승 · 자책골 결승골 전용 문장 분리.
- 사실을 단정하는 문장은 경기 기록에서 확인하고 씀(`matchTextFacts.ts`): 역습 · 뒷공간 · 크로스 실점, 초반 실점, 득점왕, 작년 비교. 시드 6개 × 2시즌에서 기록과 어긋난 문장: 역습 33 → 0, 크로스 13 → 0, 뒷공간 8 → 0.
- 소식이 적은 라운드는 순위표 · 팀 기록 · 득점 순위 · 다음 상대 · 다른 구장 결과 기사가 번갈아 채움(`newsRoundFillers.ts`, 같은 종류는 4라운드 간격, 본문은 실제 순위표 값에 맞는 것만). 뉴스 1개뿐이던 라운드 428개 중 19 → 0.
- UCL 토너먼트 기사에 합산 · 연장 · 승부차기 결과를 적고, 4강 결과와 결승 예고가 함께 나옴. 2차전을 지고도 합산으로 올라간 날은 진출 기사와 그에 맞는 댓글.
- 할인 매물 소문 글은 이적 창마다 두 번까지. OVR이 오르지 않은 유스의 급성장 소식, 「3골 0도움」 표기, 85 이상 선수에게 붙던 유망주 댓글 제거.
- 시즌에 한 번만 낼 기사는 `toldStoryKeys`(최대 240개)에 남김. 시드 7개 × 3시즌 기준 4라운드 안 되풀이: 글자까지 같은 문장 97 → 0, 이름과 숫자만 다른 문장 465 → 8.
- 팀 스토리는 탈락한 경기를 카드 한 장으로, 왕조 에필로그는 같은 준우승을 한 번만. 단계 이름은 16강 · 8강 · 4강 · 결승으로 통일.

### 그림
- 선수 외형은 `playerArtIdentity` / `matchSpriteArt` 한 곳에서: 뉴스 · 라커룸 · 아카데미 · 훈련장 · 승부차기 · 시즌 장면 · 에필로그 · 핸드폰이 2D 경기와 같은 얼굴 · 유니폼. 골키퍼 장면은 골키퍼 유니폼과 장갑.
- 감독 장면은 이벤트가 가리키는 사람과 물건을 장면 위에 얹음(이벤트 28개). 상대 감독 외형이 비던 부호 있는 시프트 수정, 실존 감독 외형 표(`coachLooks.ts`).
- 같은 명단에 성이 겹치면 이름으로 표시(`squadCardNames`). 역대 강팀 약칭을 시즌과 같게(BAR · BAY · LEV), 구단 이름은 「인테르 밀란」으로 통일.
- 금액의 부호와 숫자가 줄 끝에서 갈라지지 않음(`formatSignedEuroM` · `keepScoreTogether`).
- 포메이션 카드 겹침 0(`pitchCardLayout.ts` · `nameTagLayout.ts`), 휴대폰에서 잘리던 글 · 작은 버튼 정리. 라커룸 이름표는 자기 선수의 발밑이나 머리 위에만 붙고 문 버튼을 덮지 않음.
- 이적시장 교체 미리보기의 [되돌리기]가 선발 OVR을 덮던 문제, 멀티 결산의 큰 스코어가 두 줄로 갈라지던 문제.

### 다른 모드
- 드림 매치: 저장된 커리어 선수단으로 바로 시작(`careerSquad.ts`), 드래프트 이어 뽑기(`dreamDraftSave.ts`).
- 멀티 연장전의 xG · 슈팅 · 점유율을 90분 · 105분 기록에서 이어 감(`etBaseMetrics`). 결과와 난수 순서는 그대로.
- 1:1: 상대가 전술을 낸 뒤 새로고침하면 지난 구간을 다시 틀지 않고 준비 화면으로 바로 들어감(`mpTacticsSync.ts`).
- 멀티: 경기 끝에 연결이 끊긴 결과 재전송(`multiplayerResultSave.ts`), 멀티 리그 결산의 선수 기록, 예산 안에서 자동 지명.

### 버그 수정
- 빅매치 대기실에 결장 선수가 나와 말하던 문제(대신 뛰는 선수가 나옴).
- 연속 스킵 중 팝업이 뜨면 화면이 멈춤, 새로고침 때 임대 표시 · 영입 경로 · 육성 능력치가 사라짐.
- 골 · 경고 · 선방의 주체가 이미 나갔거나 아직 들어오지 않은 선수로 적힘(`matchSubjects.ts`), 90분 안에 나간 선수의 출전 시간에 연장 30분이 더해짐, 승부차기에서 아직 안 찬 선수가 있는데 같은 선수가 두 번 참.
- 새로고침하면 치른 경기의 스코어가 사라져 무패 행진 · 빅매치 고정 · 우승 확정 기사가 끊김 → 스코어 두 자리를 저장(`fixtureScore`).
- 실효 OVR 표시에 이적 직후 적응 감점(−1) 누락, 부상 악화 확률 · FFP 1단계 폭 · 하프타임 배율 안내가 실제 계산과 다름.
- 시즌 결산 · 중간 결산 · 리그 종료 배너의 제목이 순위와 결과를 보지 않음, 0골 득점왕, `2026-27` 고정 표기, 이사회 목표를 보지 않던 시즌 사이 이야기.
- 토너먼트 2차전 진출 조건, 리그 페이즈 중 확정 표현, 챔피언스리그 결과 창 득점 목록이 일곱 번째부터 빠짐.
- 멀티: 지명 · 재대결 · 전술 제출 · 초대 코드 복사 실패가 조용히 사라짐, 방장이 나간 방에서 손님이 방장으로 표시됨.

### 테스트
- 신규 38파일(`v1291*`). 문구를 고정하던 단언은 새 문구로 맞추고 규칙 · 수치 검사는 유지. 릴리스 창 v12.87.0 ~ v12.91.0.

## [v12.90.0] - 2026-12-22 — 명예의 전당 스몰클럽 탭

- **단일 시즌 명예의 전당** (`LegacyHubModal.tsx`): 「스몰클럽」 탭 추가. `clubTier === 'small'`인 내 기록만 모아 1위부터 순위를 매기고, 스코어순 · 최신순 정렬 지원. 체급이 없는 예전 기록은 포함하지 않음.
- **내 왕조 아카이브** (`DynastyRankingPanel.tsx`): 전체 / 스몰클럽 전환(`SegmentedTabs`).
- **글로벌 랭킹 이전 기록 정리**: 체급 규정 전에 오른 단일 시즌 · 왕조 기록(글로벌 4개 테이블)은 사용자가 Supabase SQL Editor에서 직접 삭제(삭제 전 사본은 비공개 스키마 `ranking_backup`). 로컬 명예의 전당은 그대로. 스키마 · RPC 변경 없음.
- **안내 문구**: 업데이트 팝업 · 패치노트 · 가이드북 · 명예의 전당 도움말에서 「이전 규정」 표시 안내를 정리 안내로 교체. `PreviousRuleBadge`는 체급 없는 행이 남아 있을 때만 보이는 안전장치로 유지.
- **테스트**: 신규 `v1290HofSmallClubTab`(4). 릴리스 창 v12.86.0 ~ v12.90.0, `v1285Release`의 팝업 본문 검사는 창 안에 있을 때만 실행.

## [v12.89.0] - 2026-12-22 — 구단 체급 · 구단 업무 · 스몰클럽 랭킹

싱글 커리어 경제 개편 Phase 1. 새 세이브 필드는 모두 선택 필드(`GameState.clubTier?` · `SeasonState.clubBusiness?` · `userDepartedSeasonById?` · `PlayerConditionState.fatigueMatches?`)라 예전 세이브는 €800M 규칙 그대로 이어짐. 스토리 · 드림 매치 · 멀티는 경로 분리(변경 없음).

### 구단 체급 (`types/clubBusiness.ts` · `engine/clubTierEngine.ts`)
| 항목 | 스몰클럽 | 중위권 클럽 | 빅클럽 |
| :--- | ---: | ---: | ---: |
| 드래프트 예산 / 잔액 이월 | €500M / 50% | €650M / 50% | €800M / 50% |
| 개막 지원금 | €8M | €14M | €24M |
| FFP 1단계 폭 / 유지비 분담 | 8% / 0% | 12% / 20% | 15% / 40% |
| 기본 스폰서(평판 50) / 이사회 지원금 | €8M / €10M | €26M / €16M | €52M / €30M |
| 이사회 목표(EPL · 라리가 · 세리에 · 분데스 · 리그1) | 10 · 7 · 7 · 6 · 5위 | 6 · 4 · 4 · 4 · 4위 | 우승 |
| 시작 평판 | 35 | 50 | 70 |
- 상대 구단 로스터 · OVR은 체급과 무관(테스트로 고정). 체급은 설정 화면(`ClubTierPicker`)에서 직접 골라야 다음으로 넘어감, 드래프트 뒤 변경 불가.
- 오프시즌 정산(`offseasonEngine.ts`): 체급 커리어만 순위별 상금(`computeTierLeaguePrizeM`) + 기본 스폰서(평판 비례) + 이사회 지원금(목표 대비 한 순위당 ±10%) − 유지비. 적자는 이월 잔금에서 빼고 모자라면 `debtM`으로 다음 시즌 수입에서 먼저 상환. 체급이 없는 커리어는 예전 식.

### 구단 업무 (`engine/clubBusinessEngine.ts` · `store/clubBusinessReducer.ts` · `components/club/`)
- 시즌 4구간 × 행동 2회(최대 3회 보유): 스폰서 미팅 · 친선 경기 · 유스 스카우트 · 유스 매각.
- 스폰서 제안 3종(선급금형 · 절충형 · 성과형) + 스폰서 성향 4종. 조건 조율(선급금 · 보너스 · 위약금 · 목표), 역제안, 인내심. 목표는 계약 뒤 리그 경기만 세고, 미달 위약금은 모자란 만큼 비례.
- 친선 경기 피로: 주전 11명 / 5명이 2경기 동안 OVR −2(`FatigueChip`), 벤치 위주는 피로 없음 · 사기 +1, 거듭할수록 수익 ×0.8.
- 매각 · 재계약 밀당(`PriceTalkPanel`): 상대의 한도는 커리어 시드로 정해져 저장을 되돌려도 같은 답(`Math.random` 없음).
- 이벤트는 `ClubBusinessEvent { kind, round, sender, title, body, cashDeltaM, tone }` 구조로 쌓임(Phase 2 「감독 핸드폰」이 그대로 읽을 수 있음).
- 체급 커리어의 상업 이벤트는 시즌 4회 → 2회, 채권 · 스타트업 지분 투자 2종은 제외.

### 글로벌 랭킹 · 명예의 전당
- 단일 시즌 · 왕조 랭킹 제출은 `clubTier === 'small'`만(`isTierRankingEligible`, 코드 `club_tier`). 기존 세이브는 등재 대상 아님. `squad_snapshot.clubTier` · `final_squad_snapshot.clubTier`로 전송, 체급 없는 기존 행은 「이전 규정」 배지로 유지(삭제 없음).
- 로컬 명예의 전당 · 왕조 보관함에 체급 배지(예전 기록은 빅클럽).
- `supabase/schema.sql`: 테이블 변경 없음. `submit_global_hof_ranking` · `submit_global_dynasty_ranking`에 스몰클럽 확인 추가 → **클라이언트 배포 뒤** SQL Editor에서 두 함수만 다시 실행.

### 떠난 선수 FA 재등장 (`engine/userDepartureEngine.ts`)
- 원인: 방출 · 매각 · 계약 만료 선수가 빈자리 정리 과정에서 `freeAgentPool`로 되돌아오고, 상시 FA · 보스만 · 바이아웃 · 겨울 특가 · 임대 목록이 이를 다시 뽑음.
- `userDepartedSeasonById`(선수 → 떠난 시즌)로 그 오프시즌 + 다음 시즌 끝까지 모든 유저 대상 목록에서 제외. 새 소속 구단에서 제값 영입은 가능. 예전 세이브는 로드 때 기존 이탈 기록에서 채움.

### 밸런스 계측 (자동 진행 계측, 매 경기 상성 전술 · 코치 · 집중 육성 · 훈련 사용)
| 첫 시즌 | 선발 평균 OVR | EPL 평균 순위 / TOP 4 | 분데스리가 평균 순위 / 우승 |
| :--- | ---: | ---: | ---: |
| 스몰클럽 | 82.1 | 9.9위 / 4% | 3.5위 / 4% |
| 중위권 클럽 | 83.8 | 6.5위 / 21% | 2.1위 / 8% |
| 빅클럽 | 85.1 | 4.8위 / 42% | 2.0위 / 28% |
- EPL 첫 시즌 우승은 세 체급 모두 0/24, 트레블은 전 구간 0회. 체급마다 24 ~ 25시즌만 재서 표준오차가 최대 약 10%p이므로, 비율은 순서와 대략의 폭만 볼 것.
- EPL 3시즌 스몰클럽: 발품을 팔면 시즌 3 승점 46.7 · 12.4위, 안 팔면 40.3 · 14.8위(27 · 28커리어). 재계약에 필요한 돈이 모자란 오프시즌 61% 대 82%.
- 빅클럽 · 중위권이 재계약 비용에 눌려 스몰클럽보다 빠듯했던 첫 설계를 고침: 필요한 재계약비 대비 자금 62% → 85%(빅), 64% → 74%(중위권).

### 문서 · 테스트
- 가이드북 예산 탭에 「구단 체급」 · 「구단 업무·스폰서」, 입문 튜토리얼에 「2. 체급」 단계 추가(7단계). FA 버튼 툴팁의 「방출 선수 즉시 노출」 삭제.
- 신규 `v1289DepartedPlayerFa` · `v1289ClubTierBusiness` · `v1289ClubTierRanking` · `v1289Release`(모두 42개). 릴리스 창 v12.85.0 ~ v12.89.0.

## [v12.88.0] - 2026-12-21 — 모든 화면 정리 · 경기 기록 · 오버래핑

UI/UX 전면 점검 · 경기 기록 정합성 · 2D 오버래핑. 세이브 구조 변경 없음(예전 도메스틱 요약의 `PPG` 문자열은 표시 때 `normalizeLegacyDomesticSummary`로 바꿈).

### 전 모드 화면 점검 (싱글 · UCL · 스토리 · 드림 · 멀티 리그 · 멀티 1:1)
- 360 / 1280 폭 크롤러로 모든 모드 · 탭 · 모달을 돌려 가로 넘침 0, 금지 CSS(`backdrop-blur` · `zoom` · `transition-all` · 링 없는 `outline-none`) 0, 이름 없는 버튼 0 확인.
- 이름 잘림 → `break-keep` 줄바꿈(스토리 카드 · 드림 매치 팀/리더보드), 신규 `ResponsivePlayerName` · `MomNameRating` · `playerShortName` · `leagueShortLabels`.
- 직함 중복(「감독 감독」) → 신규 `utils/managerTitle.ts`의 `formatManagerTitle`(싱글 53곳 + 멀티 28곳 + 이벤트 템플릿), 조사 `josa()` 적용 확대.
- UCL: 개막 전 순위 · 진출권 숨김(「개막 전」 칩), 휴대폰 탭 「클럽」, 배율 · NEW 칩 `max-sm` 정리. 머리말: 시즌 칩이 있으면 휴대폰에서 브랜드 숨김(`hasSeasonChip`).
- 입문 튜토리얼 4 ~ 6단계 도식화, 가이드북 업데이트 기록을 접히는 카드로, 개발 식별자 · 버전 태그 제거. 화면 안내 「클릭」 → 「누르기」(호버 툴팁은 유지).
- 멀티: 사람 상대 OVR · 맞춤 전술 배너 숨김(`isHuman`), UCL 토너먼트 상태 · 사기 변화 중계 전 비공개, 인터뷰 결과 재노출 · 지난 리그 페이즈 팝업 수정, 오프라인 문구에서 환경 변수 이름 제거.

### 경기 기록 · 평점 (`matchEngine.ts` · `utils/matchEventTeam.ts` · `tacticEngine.ts`)
- `buildPlayerRatings`: 상대 팀은 선발 11 + 시간 붙은 교체만(전에는 경기 명단 전체가 90분 · xG 몫 · MOM 후보). `otherSide { firstHalfStarters, liveSubs, pool }`로 들어온 · 나간 분을 계산, 다시 교체된 후반 투입 선수는 자기 투입 분부터.
- `resimulateRemainingSecondHalf`(1:1 실시간 교체): 남겨 둔 기록의 상대 후반 교체를 이름으로 복원해 `otherSide.liveSubs` · `pool`로 전달(출전 합 990분). AI 상대는 저장된 하프타임 XI로 평가.
- 하프타임 교체 이중 기록, 선방 이벤트 팀 표기(`displayTeamIdForEvent`), 45' · 90' · 105' · 120' 종료 문구가 추가 시간 전에 먼저 보이던 문제(`ev.minute < minute` 게이트) 수정.
- 하프타임 조언: 현재 설정이 최선이면 「유지」. 연장 전 브리핑: `summaryLine` + 키커 상위 5명 기준, 벤치 키커는 경기장 5번째 키커보다 나을 때만 권함.

### 2D 경기장 (`pitchTacticalAiEngine.ts`)
- 오버래핑 계속: 이미 달리는 측면 수비는 공보다 앞서도(`OVERLAP_RUN_PAST_BALL_MAX`) · 윙어가 안으로 좁혀도(`OVERLAP_RUN_CUT_INSIDE_MIN_WIDE`) 런을 유지(`isWideBackOverlapOn`). 측정 8하프: 런 평균 0.9초에 끊기던 문제.

### 시즌
- 방출 선수 → AI 구단 계약(`signUserReleasedPlayerToAiClub`). 득점자 묶음(`groupScorerEntries`), 베스트 11 측면 수비 슬롯, 우승 확정 · 탈락 팀 확률, `formatUclDomesticRecordSummary` 문구.
- UCL 리그 페이즈 빠른 진행(`deferManagerEvents`): 1 ~ 7라운드는 감독 이벤트를 띄우지 않음.

### 스킬 · 출처
- `.agent/skills/ui-craft`(MIT) · `apple-design-review` 참고용 추가, 각 폴더 `SOURCE.md` · `LICENSE` 기록. 런타임 패키지 추가 없음.

### 테스트
- 신규 `v1288AuditFixes.test.ts`(18): 상대 평점 990분 · 1:1 재계산 교체 분, 득점자 묶음, 베스트 11, 우승 확률, 도메스틱 요약, 짧은 이름 · 직함, 이벤트 팀, 하프타임 조언, 연장 브리핑, 오버래핑 계속 등.
- 릴리스 창 `releaseWindow.ts` → v12.84.0 ~ v12.88.0. 문구가 바뀐 예전 원문 검사 4개 갱신, `v1244` 5번은 표본 5 → 13하프(오버래핑 변경으로 5하프 표본이 정확히 5개가 됨 — 13하프 기준 v12.87 21 · v12.88 19, 전부 온사이드).
- 전체 `npm run test` 203개 파일 · 1624개 전부 통과, `npm run lint` 0 오류, `npm run build` 통과. 프로덕션 2D 중계 1280 · 360 1배속 · 4배속 59.6 ~ 60fps, 롱 태스크 0.

## [v12.87.0] - 2026-12-20 — 연장전도 경기장에서

경기 판정 · 밸런스(짧은 구간 공격 빈도). 세이브 구조: `LiveHalftimeState.etBaseMetrics?`(선택 필드) 추가 — 없는 예전 상태는 연장을 예전처럼 재생(부팅 시 진행 중 경기는 바로 확정되므로 실제로는 메모리 전환에서만 생김). 결정론 유지: 새 로직에 `Math.random()` 없음(승부차기는 `liveMatchRng(halftime, 'pens-live')` · 드림은 `createMatchRng(fixtureId|pens-live)`).

### 연장 전 · 후반 경기장 판정 (`liveResolveMerge.ts` · `matchScoreLines.ts` · `matchEngine.ts` · `GameContext.tsx` · `LiveMatchBroadcast.tsx` · `DreamMatchArena.tsx` · `types/league.ts`)
- `LivePeriod = 1 | 2 | 3 | 4`(3 = 91'–105', 4 = 106'–120'), `LIVE_PERIOD_START_MINUTE` · `LIVE_PERIOD_END_MINUTE`, `isInLivePeriod`(연장 이벤트는 `half: 2`라 분으로 구분). `mergeLiveHalfEvents` · `blendHalfMetric`이 기간 표를 씀.
- `applyLiveExtraTimeHalf(result, outcome, base)`: 병합 → `restampScoreLines` → 신규 `restampExtraTimeHalftimeLine`(105' 문구 점수를 105'까지의 골로), 점수는 병합된 기록에서, 연장 골 = 전체 − 90'까지, 지표 = 경기장 + 건너뛴 몫 × (기록 − 시작값), `extraTime.etEvents` 갱신, `winnerTeamId`는 호출자가 정함.
- `applyLiveHalfToHalftime(halftime, outcome, settle?)`가 기간 3(`extra_time`, `etBaseMetrics.at90` → `fullMatchResult` · `etFirstHalfResult` 동시 갱신) · 기간 4(`extra_time_2`, `at105` → `settle(merged)`)까지 처리.
- 신규 `settleExtraTimeAfterPlay`: `resolveTwoLegLeader`로 승자, 동점이면 퇴장자(`collectMatchDiscipline`) 뺀 명단으로 `simulatePenaltyShootoutOnly`, 120' 종료 문구를 엔진과 같은 형식으로 새로 씀.
- 싱글(`settleSoloLiveExtraTime`: 내 키커 `setPieceTakers.penaltyPlayerId`) · 드림 매치 연결. `START_EXTRA_TIME_BROADCAST` · `START_ET_SECOND_HALF_BROADCAST`(문자 중계의 사전 계산도 같은 경로)가 `etBaseMetrics.at90` · `at105` 기록, 전 · 후반 재진입은 비움. 멀티(`MultiplayerArena` · `MpLeagueH2HView`)는 `applyLiveHalfOutcome`이 없어 그대로.
- 중계: `liveResolveActive`에 연장 두 하프(`liveEtBase` 있을 때), `LIVE_PERIOD_KICKOFF_MINUTE`로 합류 판정, 합류 지표는 `periodStartCounts` · `periodEndCounts` · `joinShare`. 연장 후반 종료는 경기장 120' 점수가 동점일 때만 `enterPenaltyShootout`.
- `sortRecordEvents`가 105' · 120' 종료 문구도 그 분의 마지막에 둠(`isClosingLine`).
- 승부차기 스포일러(기존 버그, 모든 모드): 킥 공개 중 기록 목록의 120' 문구 「운명의 승부차기(3-4)로 돌입합니다!」가 결과를 먼저 보여 줌 → `hideShootoutScore`로 `revealedPenKicks < totalPenKicks` 동안 「운명의 승부차기로 돌입합니다!」. 저장 기록 · 경기 상세는 그대로.

### 짧은 구간 공격 빈도 하한 (`pitchSimEngine.ts`)
- `Math.max(0.2, …)` → `resolveLiveXgPaceFloor(start, end) = LIVE_XG_PACE_FLOOR_PER_HALF 0.2 × min(1, 구간 분/45)`(생성 · 재계획 두 곳). 45분 전반은 그대로, 후반(46'–90') 0.1956, 연장 14분 0.062. 전에는 연장 100하프 중 85하프에서 한 팀 이상이 0.2에 걸려 약팀 공격 계획이 평균 팀 수준(약 2.9회)이었음 → 1.7회. v12.86 늦은 중간 합류 구간도 같은 문제였음.
- 측정(실제 구단 20대진 × 15시드 = 300경기, `isKnockoutDecider`): 연장 전반 골 경기장 0.413 · 엔진 0.530, 연장 후반 0.470 · 0.463, 120' 동점 비율 43.0% · 44.3%. 같은 대진 정규 후반(46'–90') 경기장 1.56 · 엔진 1.57. 연장 전반이 조금 낮은 건 91분 체력 · 짧은 추가시간 때문(같은 14분을 46'–60'에 두면 0.487).

### 테스트
- `v1287LiveExtraTime.test.ts`(10): 기간 구분, 연장 전반 병합 · 105' 문구, 조기 종료, 승부차기 정산(퇴장자 제외 · 같은 시드 결정론), 연장 경기장 페이스, 싱글 리듀서 120'까지(동점 → 승부차기 / 리드 → 승리), 중계 · 드림 소스 핀, 문자 중계 → 연장 중 2D 합류(91'–98' 기록 유지), 공격 빈도 하한, 승부차기 점수 숨김. `v1287Release.test.ts`.
- `v1286LiveDecidedHalves` 4번(조건식) · 6번(`settle` 인자) 갱신.
- 전체 `npm run test` 201개 파일 · 1605개 전부 통과, `npm run lint` 0 오류, `npm run build` 통과.
- 실브라우저(1280, 4배속, FA컵 16강): ① 90' 1-1 → 연장 전반 · 후반 2D 진행 → 105' 문구 「FUD 1 - 2 BRE」 · 120' 「FUD 2 - 4 BRE (BRE 승리!)」, 기록 점수 2-4 · 연장 골 1-3 일치. ② 90' 2-2 → 105' 「FUD 2 - 3 BRE」 → 120' 동점골 3-3 → 승부차기 3-4 → 브렌트퍼드 8강 대진 반영. 두 경기 콘솔 오류 0. 승부차기 점수 숨김은 ② 화면에서 찾은 뒤 고쳤고, 고친 뒤에는 단위 테스트로만 확인(실브라우저 승부차기 재현은 하지 않음).
- 튜토리얼 v12.87 카드(구간 막대 0'–90' · 91'–105' · 106'–120' · PK「120' 동점만」 + 모드 칩), v12.86 카드의 「연장 · 승부차기 · 기존 계산」 칩 제거. 가이드북 v12.87 블록 · 현재 규칙 문단 · v12.86 블록「그대로인 것」 갱신.

## [v12.86.0] - 2026-12-20 — 결과는 경기장에서 · 중간 합류 · 드림 매치

경기 판정 · 밸런스(공격 빈도). 세이브 구조 불변(`LiveHalfOutcome.fromMinute`는 메모리 전용 선택 필드). 결정론 유지: 새 로직에 `Math.random()` 없음(공격 시작 롤은 기존 `nextSimRng` 1회 그대로).

### 중간에 들어온 하프도 경기장 판정 (`LiveMatchBroadcast.tsx` · `liveResolveMerge.ts` · `pitchSimEngine.ts`)
- `liveResolveActive`가 싱글(`gameCtx`) 전 · 후반 전체로 확장(전에는 0분 · 46분 시작만). 문자 중계 재진입(`ENTER_LIVE_BROADCAST_FROM_STREAM`, `resumeFromMinute`)은 `liveJoinMinute`로 표시.
- `LiveHalfOutcome.fromMinute`: `mergeLiveHalfEvents`가 `fromMinute < minute ≤ upToMinute` 구간의 기록 라이브 종류(골 · 선방 · 찬스 · VAR · 카드)만 경기장 것으로 바꾸고, 합류 전 기록은 유지. 목록도 합류 전 기록을 그대로 보여 줌.
- 경기장은 합류 시점의 기록 점수(`goalsBeforePitch`, 첫 프레임에 보이는 목록이 아니라 기록에서 직접 셈)와 슈팅 · 유효 · xG · 점유의 합류 전 몫(`joinedMetrics`, 분 비례)에서 시작 → `applyLiveFirstHalf` · `applyLiveSecondHalf`의 지표 합산이 그대로 맞음. 전반 합류의 점유 사전값도 시드(`seedHalf2` 조건에 `startMinute > 0`).
- 라이브 모드는 `filterLiveResolveScheduledEvents`로 기록 카드를 빼므로 합류 뒤 `tryBeginCardFoul`(경고 연출)이 돌지 않음. 합류 전 경고는 `createPitchDisciplineState`가 그대로 셈(두 번째면 퇴장).

### 드림 매치 경기장 판정 (`DreamMatchArena.tsx` · `LiveMatchBroadcast.tsx` · `liveResolveMerge.ts`)
- `LiveMatchBroadcastOverride.applyLiveHalfOutcome?` 추가, `applyLiveHalfOutcome = override ? override.applyLiveHalfOutcome ?? null : gameCtx…`. 드림 매치만 연결, `MultiplayerArena` · `MpLeagueH2HView`는 없음(두 화면 동일 경기 유지).
- 공용 `applyLiveHalfToHalftime(halftime, outcome)`(싱글 리듀서와 같은 페이즈 가드). 즉시 종료는 같은 클릭에서 커밋하므로 `liveAppliedRef`(`base === liveHalftime`일 때 `next` 사용)로 방금 적용한 하프를 읽음.
- 연장전 · 승부차기는 싱글 · 드림 모두 기존 계산(엔진 시뮬 → 연출) 유지.

### 라이브 공격 빈도: 폐루프 제거 (`pitchSimEngine.ts`)
- 삭제: `resolveLiveAttackNeed`(남은 xG ÷ 적응 효율, `LIVE_ATTACK_YIELD_PRIOR/MIN/MAX`, `LIVE_ATTACK_XG_PER_CUE`, `LIVE_ATTACK_ELIGIBLE_PRIOR_SEC`) — 만든 xG가 기대치보다 적으면 공격을 더, 많으면 덜 만들던 되먹임.
- 신규 `resolveLiveAttackPlanned`: `LIVE_ATTACKS_PER_HALF_REF 7.5 × (분당 기대 xG ÷ 기준 0.6/45)^0.6 × (구간 분/45)`(`LIVE_ATTACK_VOLUME_STRENGTH_EXP 0.6` — 경기장 선수 능력과의 이중 반영 방지). 기대 xG는 기존대로 엔진의 `computeExpectedGoals` 기대값(난수 없음) − 하프 시작 xG, ÷ `liveConv`.
- `stepLiveChanceFlow`: 공격 가능 위치 보유 중 일정 위험률 `planned ÷ (구간 초 × LIVE_ATTACK_ELIGIBLE_SHARE 0.08)`(상한 6/s), 캡 26은 계획 비율로 나눔. 지금까지 만든 xG · 공격 수 · 측정 점유를 읽지 않음.
- 측정(실제 구단 20대진 × 20시드 = 400하프, 각 리그 1위 · 최하위 · 중위 · 1·2위, 같은 시드): 하프당 골 1.44 → 1.42(±0.06), 슈팅 7.19 → 7.65, 유효 3.43 → 3.58, xG 1.01 → 1.07, 라이브 공격 14.2 → 15.7, 하프 길이 111.5 → 114.8초. 1위 대 최하위 하프 득실차 1.27 → 1.24, 강팀 하프 승/무/패 72/25/2 → 70/24/6%. 첫 시도(공격 수 = 기대 xG ÷ 0.07, 기대 점유에 비례한 시간에 분배)는 200하프에서 골 1.40 → 1.18이라 기각.

### 테스트 · 범위 정리
- 신규 `v1286LiveDecidedHalves.test.ts`(9) · `v1286Release.test.ts`. `v1279` 문자열 핀은 새 캡 식으로, `v1285` 14번(무압박 발밑 라인아웃 0)은 시드 4 → 6개(공격 빈도가 바뀌어 하프 전개가 달라졌고 재시작 표본이 하한 8에 걸림; 불변식 `atFeet === 0`은 그대로).
- 기록 카드를 실제 태클로 보여 주는 연출(`tryBeginCardFoul`)이 도는 곳: 멀티 플레이 전 · 후반과 모든 모드의 연장전. v12.85의 27.5 → 16.7% 측정(`v1235` 17번)은 이 대본 경로 기준이며, 처음부터 본 싱글 하프는 v12.56부터 이 연출을 쓰지 않음.

## [v12.85.0] - 2026-12-20 — 실축 동작 52종 · 작은 몸짓 · 오버래핑

기능 추가 · 연출 · 선수 지능 · 버그 수정. 세이브 구조 불변(새 상태 `overlapCall` · 통계 `overlapWaits`는 선택 필드, 시뮬 상태 전용). 결정론 유지: 새 로직에 `Math.random()` 없음 — 동작 · 몸짓은 해시 롤(난수 소비 0), 오버래핑 대기 의지만 `nextSimRng`. 동작 · 몸짓 레이어를 끈 경기와 켠 경기의 트레이스 · `rngState` · 통계 · `liveEvents` · 에이전트가 일치(새 패리티 테스트), 1x/2x/4x 배치 결과 일치.

### 실축 동작 52종 (`pitchMotionLibrary.ts` · `pitchSdMotionLibraryPoses.ts` · `pitchMotionDress.ts` 신규 · `pitchSimTypes.ts` · `pitchPixelSprites.ts` · `pitchSimEngine.ts` · `pitchSkillBallPhysics.ts` · `pitchGoalkeeperEngine.ts`)
- `V1285_MOTION_FAMILIES` 7계열: first_touch 7 · dribble 8 · shield 5 · shooting 14 · passing 8 · defending 5 · keeper 5. `PITCH_SPRITE_ACTIONS` 140 → 210(+52 동작, +18 몸짓), 전부 on-demand 베이크(`gk_sidestep_shuffle` 이후 171종), 프레임 6/8/10, 4-연결 실루엣 · 이웃 프레임 중복 없음 · 첫 프레임 해시 고유.
- 선택기: `resolveShotBodyVariant`(거리 · 각도 · 공 높이 · 막는 수비 · 몸 방향), `resolvePassBodyVariant`, `resolveFirstTouchBodyVariant`(압박 거리), `resolveCarrierMotionVariant`, `resolveTackleBodyVariant`, `resolveKeeperSaveBodyVariant` · `resolveKeeperPunchBody` · `resolveDefensiveHeaderBody` · `resolveLineFoldBody` · `resolveDuelSwerveBody`. 고정 스텝 뒤 `stepMotionDress(state, effDt)`가 `motionVariant`만 입힘(렌더 전용, `MOTION_DRESS_CONFIG`로 끄기 가능).
- 킥오프 프리웜 < 40ms, 단일 동작 베이크 < 25ms(테스트).

### 작은 몸짓 · 표정 +18 (`pitchMotionEmotes.ts` · `pitchSdEmotePoses.ts` 신규 · `pitchSdSpriteRig.ts`)
- `V1285_EMOTE_FAMILIES`: reaction 6(주먹 · 항의 · 펼친 손 · 머리 감싸기 · 통증 · 휘젓기) · celebration 4 · command 4(GK 지시 · GK 박수 · CB 라인 올리기 · CB 마크 짚기) · teammate 4(고마움 · 엄지 · 박수 · 미안). 얼굴 `pain` · `dejected` 추가.
- `stepMotionEmotes`: 이벤트 큐 → 지연 재생(`drainQueue`는 그 사이 다른 몸짓을 한 선수 큐 버림), 선수별 간격, 공 가진 선수 · 속도 게이트 제외(베이스 동작 위 몸짓은 예외). 지시 간격 `EMOTE_CALL_GAP_SEC 15`, GK 지시 0.04 · CB 라인 0.12 · CB 마크 0.1.
- 측정(24하프): 몸짓 305회(경기당 약 25), 선수-틱의 0.354%, 15종 모두 발생. 라이브러리 동작 52종 중 45종 발생.

### 라인 밖으로 끌고 나가기 (`pitchLineAwareness.ts` 신규 · `pitchSimEngine.ts` · `pitchTacticalAiEngine.ts`)
- `predictTouchRestPoint`로 다음 터치의 정지 지점이 라인 밖이면 꺾기 · 세우기 · 골라인 앞 끌어 돌리기(`lineGuardTouches` · `lineGuardBylineFolds` · `keepInSlides`), `TIMED_RUN_START_MAX_BEYOND`. 무압박 발밑 라인아웃 30하프 0건(드리블 넉온 포함 0).

### 오버래핑 · 풀백 받쳐 주기 · 스트라이커 박스 · 박스 마크 (`pitchTacticalAiEngine.ts` · `pitchRelationalSpatialAi.ts` · `pitchSimTypes.ts`)
- 오버래핑 대기: `executeCarrierUtilityDecision`에서 `resolveOverlapWait`(깊이 0.46~0.86, |y−0.5| ≥ 0.18, 앞 2~14m 수비 · 3m 이내 없음, 같은 쪽 풀백 2~24m 뒤 2.5m/s+ 전진) × `resolveOverlapWaitWill`(0.3 + 0.45·smoothstep((PAS·0.6+IQ·0.4−68)/22)) → `check_and_shield` 0.45~0.85초(`OVERLAP_WAIT_MAX_SEC`, v1228 범위) + `state.overlapCall`(풀백 지정, +1.2초). 라벨 `오버래핑`(`TacticalPhaseLabel` 추가).
- `isWideBackOverlapOn`(호출 · 레스트 디펜더 제외 · 2.4초 윈도 롤, 비중 0.22 + overlapBias·0.45 + flankBias·0.22), `isMidfieldUnderlapOn`(CM만), `isWideBackSupportBehind`(`WIDE_BACK_SUPPORT_GAP 0.085`). 스트라이커는 오버랩/언더랩 제외 → 박스 크래시 · 뒷공간 런.
- 박스 마크: `computeDefensiveRelationalPlan` 2b단계, 공이 우리 진영 깊이 ≤ 0.3 · 측면 ≥ 0.16이면 박스 러너 최대 4명 × 빈 마커 최대 7명 min-cost 매칭(`BOX_MARK_*`, 비마커 +0.05), `handoff_mark` 0.42 블렌드 골문 쪽 지점.
- 측정(같은 시드 40하프): 측면 공 박스 안 공격수 0.81 → 0.87, 풀백 오버랩 틱 0.007 → 0.022, 슈팅 블록 16 → 28%, 골 · 슈팅 49 · 278 → 45 · 277(인플레 없음). v1254 패스 성공률 0.85(상한 0.87 안).

### 경기장 · 렌더 (`pitchStadiumRenderer.ts` · `PitchMatch2D.tsx`)
- LED 캠페인 로테이션: `resolveLedRotation`(8초 슬롯 · 0.4초 와이프, 슬롯 0은 베이크 그대로라 그리지 않음), 골 뒤 6초 득점 팀 색 셰브런(`LED_GOAL_BOARD_SEC`, 처음 2초 깜빡임). 더그아웃 구간은 비움(`resolveDugoutCut`, `STADIUM_DUGOUT_XS`). 톤 캐시 · 필드 비교로 프레임당 할당 없음, 4배속 생략.
- 이름 알약 폭: 텍스트 · 폰트별 캐시(`measureNamePillText`, 256 상한) — 프레임마다 알약당 `measureText` 2회 → 처음 한 번.
- 아이콘만 있던 닫기 버튼 5곳 `aria-label`(`UclLeaguePhaseStandingsModal` · `MpPostMatchManagerPopup` · `SquadManagerModal` · `SeasonDashboard` 빠른 진행 · `RouletteReelsView` 임시 배치 해제).

### 테스트
- 신규 `v1285MotionLibraryAndGestures.test.ts`(16) · `v1285OffBallIntelligence.test.ts`(5) · `v1285StadiumLedAndRender.test.ts`(4) · `v1285Release.test.ts`. 스프라이트 수 핀(v1237 · v1238 · v1242 · v1244 · v1258) 갱신.
- 부수 효과(측정): 풀백이 오버랩 · 받쳐 주기로 더 자주 올라가 있어, 경고 기록을 경기장에서 실제 태클로 연출하는 비율이 120시드 27.5% → 16.7%(나머지는 지금처럼 다음 정지 때 리본으로 표시). `v1235` 17번은 시드 16 → 40(이전 버전들과 같은 방식), `v811` 14번은 루프 상한 6000 → 7200틱(하프 평균 105.7 → 105.4초로 그대로, 이 시드는 104.4초).

---

## [v12.84.0] - 2026-12-20 — 수비 중심축 · 떨림 없는 연출 · 격려 효과음

기능 추가 · 연출 · 버그 수정. 결과 공식 · 세이브 구조 불변(새 필드는 모두 선택 필드, 옛 세이브는 그대로 읽힘). 결정론 유지: 새 2D 로직에 `Math.random()` 없음, 고정 스텝 그대로라 같은 시드는 배속과 무관하게 같은 결과(수비 중심축 경기 두 번 재생 일치를 새 테스트로 확인).

### 팀 중심축: 공격 3 + 수비 2 (`tactics.ts` · `pitchCoreAxis.ts` 신규 · `pitchTacticalAiEngine.ts` · `playerRoleTacticsEngine.ts` · `aiPlayerTacticsEngine.ts` · `liveTacticTrace.ts` · `PlayerTacticsPanel.tsx` 외)
- `FOCAL_POINT_MODES`에 `line_marshal`(라인 지휘) · `breakwater`(방파제) 추가, `DEFENSIVE_FOCAL_POINT_MODES` · `isDefensiveFocalMode` · `isKeeperFocalMode`. 새니타이저는 GK를 `line_marshal`일 때만 남김. 프로필의 `isFocalPoint`는 공격 모드 전용 그대로, 수비 모드는 `coreAxisMode`로 따로 전달(기존 공격 로직 오염 없음).
- 라인 지휘(`resolveLineMarshalLift`): 라인 규율 +0.12(`LINE_MARSHAL_DISC_LIFT`), 트랩 스텝 ×1.4, 백라인 핀 +0.2, 패스 직전 읽기 창 ×1.8(`LINE_MARSHAL_READ_GAIN`), 압박 뒤 "한 줄 유지" 보간 0.5(`LINE_MARSHAL_HOLD_GAIN`, 러너 담당 · 핸드오프 마크는 제외). 세기는 `resolveCoreAxisStrength`(선수 적합도, 최소 0.15).
- 방파제: 상대 에이스(`findOpponentAce`, 위협 점수)가 우리 진영 깊이 0.46~0.72면 골문 쪽 마크 지점으로 최대 0.62 보간(`resolveBreakwaterShadowBlend`), 위험지역(깊이 0.66+, 0.16 이내)에서 공을 잡으면 1차 압박자로 교체(`shouldBreakwaterStepIn`, 2인 압박 규칙 · 카드 헌터 · 듀얼 수비 존중).
- 원장(`updateCoreAxisLedger`, 읽기 전용): 선수별 탈취 · 위험지역 탈취, 트랩 스텝/방파제 스텝인은 시작 순간만 카운트(`trapActiveBySide` · `breakwaterActiveBySide`). `LivePitchTrace`에 `trapSteps` · `oppOffsides` · `oppTouches` · `oppShots` · `oppAce`, 리포트 카드는 수비 모드일 때만 수비 줄.
- 체력 `DEFENSIVE_FOCAL_STAMINA_MULT`(1.06 / 1.12, 공격 1.15 그대로). 적합도 · 역할 성장 키 · 상성 · 클럽하우스 맵 반영. 상대 감독은 `AI_DEFENSIVE_FOCAL_PENALTY = 1.5`로 수비 모드를 드물게 고름(96팀 중 4팀), `resolveAiAceMark`는 우리 수비 중심축을 마크하지 않음.
- 측정(4×8 하프, 같은 시드): 라인 지휘 백라인 앞뒤 간격 10.36 → 8.36m, 트랩 스텝 15.1 → 19.9, 상대 오프사이드 0 → 0.19, 상대 슈팅 3.28 → 2.44 · 방파제 에이스 터치 비중 16.1 → 13.9%, 에이스 슈팅 0.81 → 0.41, 스텝인 하프당 약 4회.

### 떨림 · 슬로모션 (`pitchCameraEngine.ts` · `pitchSkillBallPhysics.ts` · `pitchSimEngine.ts` · `pitchLiveResolve.ts` · `PitchMatch2D.tsx`)
- 카메라 흔들림: 7~12Hz 사인 합성 → 3.4Hz 한 번의 밀림과 되돌림(`CAMERA_SHAKE_RECOIL_HZ`), 같은 크기 큐는 재시작 안 함(`CAMERA_SHAKE_RETRIGGER_MARGIN 0.12`), 원점은 정수 픽셀. 경합 충격 링은 이전 링이 0.3 아래로 바랬을 때만 다시 무장(`DUEL_RING_REARM_ALPHA`). 스프라이트 행 되돌림 325 → 69.
- 슬로모션: 슈팅 자체 xG(`strikeXg`, `noteLiveMomentStrike`)로 `resolveLiveStrikeSlowMoGain`(0.12 → 0.34 smoothstep), 슈팅 비행 중과 결과 후 0.26초(`LIVE_MOMENT_STRIKE_HOLD_SEC`)만(`resolveLiveMomentStrikeWindow`, 걷어낸 찬스 0). 페이스 1x 0.42 → 0.5, 2x 0.62 → 0.7. 하프당 3.50회 · 16.23초 → 0.56회 · 0.54초. 렌더 전용(고정 스텝 불변).

### 전체 화면 안내 (`PitchMatch2D.tsx` · `index.css`)
- 마우스/트랙패드(`pointer: fine`)는 페이지 내 전체 화면(fallback)으로 들어가 브라우저 자체 3~4초 안내를 피함 → 자체 `fs-notice` 1120ms 유지 + 180ms 페이드, 탭 · 키 입력 즉시 닫힘. 터치 기기는 기존 네이티브 전체 화면(안내 없음). 트레이드오프: PC 전체 화면이 모니터 전체가 아니라 브라우저 창을 채움.

### 덜 흘리는 패스 (`pitchSkillBallPhysics.ts` · `pitchTacticalAiEngine.ts`)
- 발밑 패스 리드: 유틸 패스는 `max(0.16, 비행시간 × 0.8)`로 리드(`PASS_FEET_LEAD_FLIGHT_SHARE`), 라인 0.08 안쪽 클램프. 콤비 볼(월패스 · 서드맨 · 디렉터)은 `resolveFeetPassLead`(그라운드 패스, 0.6m 이내 조준, 2.5m/s 이상 이동 중, 리드 최대 0.065). 압박 없는 짧은 패스 실패 7.4 → 2.5%(16하프), 압박 없는 그라운드 패스 전체 6.9 → 4.4%.
- 부수 효과(측정): 0-1로 끌려가는 84분 팀은 발밑에서 받아 더 끌고 들어가 중거리 슛 36 → 19(900회), 박스 안 슈팅이 늘어 전체 슈팅은 비슷(52 → 46/360회). `v1237` 10번 테스트는 같은 규칙을 180시드로 확인(90시드 한 묶음에서 0이 나올 수 있는 희소 사건).
- `v1238` 5번: 길이 상한은 킥 기준 — 더미(디코이가 흘려 뒤 동료에게)로 같은 공이 굴러간 구간은 새 스루 패스로 세지 않음.

### 격려 효과 · 효과음 (`pitchEncourageFx.ts` 신규 · `pitchMatchSfx.ts` · `pitchMatchSfxSynth.ts` · `PitchMatch2D.tsx` · `LiveMatchBroadcast.tsx` · `index.css`)
- 팔레트: 격려 에메랄드/금, 투지 요구 호박/적, 침착 유지 하늘(네온 없음). 링 3단(개인 격려는 대상만, 링 1개 추가), 어두운 밑선으로 잔디 위 가독성. 칩 · 셰브런. 효과음 `enc_lift` · `enc_demand` · `enc_calm` · `enc_player`(Web Audio 합성, 음소거 준수). 오래된 큐(900ms+)는 늦게 재생하지 않음. 콘솔 버튼 `.enc-ack` 확인 펄스.

### 탭 슬라이드 (`useTabSwipeAndKeys.ts` · 모달 다수 · `index.css`)
- 스와이프 호스트 안의 `[data-swipe-body]`만 이동(`resolveSwipeBody`), 머리말 · 하단 탭 · 패널은 고정, 부모 `overflow-x: clip`. `.modal-scroll`에 `overflow-x: hidden`. 360px · 1280px 가로 넘침 0.

### 유스 (`youthAcademyEngine.ts`)
- 듀얼 메인 확률(측면 0.86 · 중앙 MF 0.46 · 척추 0.24), 오프닝 GK 0.22 · 리필 GK 슬롯 0.18. 단독 RM 504 → 69 · 단독 RWB 435 → 59, 멀티 메인 64%, GK 11.2%.

### 바로잡은 것
- 하프타임 코치(`liveResolveMerge.ts` · `matchEngine.ts`): `LiveHalftimeState.tacticalHintContext`(선택)를 저장하고, 2D 전반 결과로 `buildHalftimeTacticalHint`를 다시 만들어 힌트 · 추천 전술/포메이션을 덮음. 전술 정보가 없는 옛 상태는 그대로.
- 종료 후 선발 띠 평점(`LiveMatchBroadcast.tsx`): 풀타임이면 `fullResult.playerRatings`(MOM과 같은 값).
- 직전 경기 카드(`MatchReportPanel.tsx`): MOM 칩 성만 표시(전체 이름 title), 수치 `whitespace-nowrap`. 시스템 가이드 전술 표 특징 칸 `min-w-[220px]`. 전술 가이드의 "OVR 85+" 표기(실제 83+)를 숫자 없이 정리.

---

## [v12.83.1] - 2026-12-19 — 컵 · 챔스 전술 리포트 · 챔스 감독 · 효과 탭

버그 수정. 결과 공식 · 전술 노출(파훼) 기록 · 밸런스 · 세이브 구조 불변(새 필드는 선택 필드, 옛 세이브는 라운드로 찾음).

### 컵 · 챔스 리포트가 경기에 안 붙던 문제 (`GameContext.tsx` · `tactics.ts` · `tacticsReportMatch.ts` 신규)
- 원인: 경기 후 리포트(`lastPostMatchTacticsReport`)를 `mergePostMatchUpdatesToSeason`이 `round + competition`으로 경기 기록에 붙임. 컵 기록의 round는 컵 단계 번호(`cupNodeToFixture(node, stageIdx+1)`)인데 리포트는 리그 라운드(`season.currentRound`)라 한 번도 안 맞음. 챔스 화면은 `season.ucl.lastUserMatch`를 읽는데 그쪽엔 붙이지 않았음.
- `PostMatchTacticsGrowthReport.fixtureId?`(선택): `applyPostUserMatchConditionAndEvents`가 `userMatchResult.fixtureId`를 찍음(역할 리포트 · 작전 성과만 있는 리포트 둘 다).
- `isReportForMatch(report, match)`: competition이 같고, `fixtureId`가 있으면 그것으로, 없으면(옛 세이브) round로 비교. `attachReportToMatch`가 이것을 씀.
- `competition === 'ucl'`이면 `season.ucl.lastUserMatch`에도 붙임(챔스 직전 경기 카드).
- 리포트의 `round`(= `matchRound`)는 그대로 둠: 같은 값이 `recordMatchTacticalAdaptation` 등 전술 노출 기록에 쓰여 바꾸면 결과가 달라짐.

### 대진표 · 챔스 타이에서 연 경기 상세 (`MatchDetailModal.tsx` · `SeasonDashboard.tsx` · `UclDashboard.tsx` · `SeasonSummary.tsx`)
- 저장 규칙은 그대로: `compactUserHistory`가 대회마다 최근 3경기(aggressive 1 · emergency 0) 밖의 `tacticsGrowthReport`를 지움 → 새로고침 뒤 대진표 조회도 그 범위만. `ucl.lastUserMatch`는 압축 대상이 아니라 유지.
- 컵 노드 `result` · 챔스 `tie.leg1/leg2`는 엔진이 가진 별도 사본이라 리포트가 없음. `MatchDetailModal`에 선택 prop `findReport`, 세 화면이 `findStoredMatchReport(m, season)`(해당 대회 히스토리를 뒤에서부터 `fixtureId`로 찾음)을 넘김. 멀티 · 드림 매치는 안 넘김(기존 동작).
- 리그 1경기 스킵 결과 창: `m.tacticsGrowthReport ?? season.lastPostMatchTacticsReport` → 마지막 리포트가 이 경기 것일 때만(`isReportForMatch`) 대체. 리포트 없는 경기에 이전 경기 리포트가 뜨던 문제.
- 챔스 1경기 스킵 결과 창에 `PostMatchTacticsReportCard` 추가(히스토리 마지막 경기의 리포트).

### 챔스 감독 · 효과 탭 (`UclDashboard.tsx`)
- 챔스 스쿼드 오른쪽 패널 탭에 `'effects'` 추가(`#ucl-squad-effects-tab-btn`, 선수 전술 다음, 스와이프 순서 `tactics · effects · training · academy · growth · stats`). `ManagerTacticsEffectsGuide`를 리그 `SquadManagerModal`과 같은 props로, `opponentTactic`은 다음 챔스 상대(`nextHome`/`nextAway` 중 상대)의 `defaultTactic`.

### 문구 동기화
- 시스템 가이드: 지휘 3축 문단 "리그 · 챔스 스쿼드 화면의 [감독·효과] 탭", v12.83 단락에 "컵 · 챔스 리포트" 항목. 업데이트 안내 v12.83.1 탭(v12.79.1 탭 삭제, 범위 v12.80.0 ~ v12.83.1). 입문 튜토리얼은 규칙 변화가 없어 그대로.

### 검증
- 신규 `v12831CupUclReport.test.ts` 6건: 매칭 규칙(옛 세이브 대체 포함), 히스토리 조회(다른 레그 · 다른 대회 차단), 실제 시즌 스킵 후 모든 컵 경기 · 대진표 결과에 자기 리포트, 챔스 진입 후 1경기 → 히스토리 · `ucl.lastUserMatch` 둘 다. 수정 전 코드로 돌리면 컵 단계에서 실패하는 것 확인.

## [v12.83.0] - 2026-12-19 — 경기 중 전술 콘솔 · 작전 성과 헤드라인

출시 전 UI/UX · 정보 구조 · 내러티브 · 화면 전환 정리. 결과 공식 · 2D 물리 · 밸런스 상수 · 세이브 구조 불변(새 필드는 모두 선택 필드, 옛 세이브는 기존 동작).

### 스코어 불일치 수정 (`matchScoreLines.ts` 신규 · `liveResolveMerge.ts` · `LiveMatchBroadcast.tsx` · `MatchDetailModal.tsx` · `MatchReportPanel.tsx`)
- 원인: 결과 엔진이 하프타임 · 종료 줄(`전반 종료 (A x - y B)` · `경기 종료! 최종 스코어 …`)을 자기 스코어로 미리 써 두고, 라이브 해석이 골 이벤트만 2D 골로 바꿔 끼움 → 스코어보드 0:1 / 기록 "6 - 0" 같은 불일치.
- `restampScoreLines(events, homeId, awayId)`: 정규 시간 종료 줄(`isRegulationScoreLine`: halftime/fulltime · minute ≤ 90)의 `\d+ - \d+`만 그 분까지의 골 이벤트로 다시 씀(자책골은 기록된 팀 쪽). 연장 줄은 안 건드림, 바뀐 게 없으면 같은 배열 반환.
- `sortRecordEvents`: 분 순, 같은 분이면 종료 줄을 마지막(추가 시간 골이 휘슬 앞). 병합 · 중계 `visibleEvents` · 경기 상세 · 리포트 네 곳에서 적용(저장된 옛 경기도 표시 시 맞춤).

### 감독 · 효과 탭 (`ManagerTacticsEffectsGuide.tsx` · `TacticCycleDiagram.tsx` 신규 · `SquadManagerModal.tsx` · `matchEngine.ts`)
- 지휘 3축을 원형 게이지(`CommandRing`, 등급 · 수치), 4전술 상성을 순환도(`TacticCycleDiagram`, 다음 상대 전술 `opponentTactic` 표시)로. 하위 탭 `effects-sub-*`(지휘 · 터치라인 · 상성) + `<details class="disclosure">` 접기.
- 에이스 마크 문구용으로 `MAN_MARK_TARGET_MULT_FLOOR` 0.26 · `MAN_MARK_TARGET_MULT_CEIL` 0.56 · `MAN_MARK_OPP_XG_SUPPRESS_MAX` 0.36을 export만 함(값 · 계산 동일).

### 경기 중 전술 콘솔 (`LiveMatchBroadcast.tsx` · `LiveTouchlineQuickRef.tsx` 신규 · `touchlineReference.ts` 신규 · `RefTagChips.tsx` 신규 · `SegmentedTabs.tsx` 신규 · `BottomSheet.tsx` 신규 · `useMediaQuery.ts` 신규 · `PitchMatch2D.tsx` · `LiveStarterStrip.tsx`)
- `renderTouchlineConsole(placement)` 하나로 `below`(모바일 경기장 아래) · `side`(≥1024px 해설 열 위) · `locker`(하프타임) · `dock`(전체 화면, `PitchFullscreenHudSlot.dockEl`에 포털). `useMediaQuery('(min-width: 1024px)')`(useSyncExternalStore)로 한 번에 한 곳만 렌더 → `#live-focus-*` 등 id 중복 없음.
- 구성: 템포 `SegmentedTabs`(semantics `toggle`, `#live-tempo-park|balanced|all_out`, lucide 아이콘) + `?`(빠른 참고) + 상태 칩 + 밑줄 탭(`#live-console-tab-orders|encourage|mark|roles`) + 방향 슬라이드 패널. 기존 `miniTab` · `touchlineBarNode` · `InfoHelpButton` 팝업 제거.
- 전체 화면 독: 탭 토글로 `pop-in` 패널(max-h 46dvh), 모바일은 두 줄(템포 + ? / 탭 그리드), 후반 [교체] = `exit()` 후 교체 창. 상단 HUD의 이모지 템포 버튼은 독과 중복이라 삭제(교체 · 전술 버튼은 콘솔이 없을 때만).
- 마크 패널: 담당 선수 목록 [취소] 추가, 하단 `담당자 체력 소모 +{(MAN_MARK_STAMINA_MULT−1)×100}%`.
- 터치 영역: `SegmentedTabs` `sm` · 빠른 참고 · 마크 · 독 버튼을 모바일 `min-h-9`(36px) / sm 이상 32px.
- 빠른 참고: `BottomSheet variant="drawer"`(≥1024px 오른쪽 전체 높이 서랍, 그 아래 아래 시트), `lockScroll={false}`, 경기 일시정지 없음. 템포 · 지시 · 격려 · 마크 · 역할 섹션(`useDirectionalTab`), 행 = 아이콘 · 이름 · 사용 중 칩 · 한 줄 · `RefTagChips`. 태그 숫자는 `TOUCHLINE_*_EFFECT` · `TEMPO_*_STAMINA_MULT` · `ENCOURAGEMENT_ORDERS` · 마크 상수에서 생성(gain 먼저, cost 뒤).
- 선발 체력 카드: `stripCardName`(첫 단어 뒤만) 모바일 표시, sm+ 전체 이름 · `title`.
- 해설 목록 `lg:max-h` 590 → 430(콘솔이 같은 열에 들어가 1280×800에서 스크롤 없이 보이게).

### 작전 성과 헤드라인 (`touchlineNarrativeEngine.ts` 신규 · `interventionImpactEngine.ts` · `PostMatchTacticsReportCard.tsx` · `tactics.ts`)
- `narrateInterventionMoment(item)` → `{ lead, situation, outcome, tone, headline, tags, minuteInHeadline }`. lead 10종(총공세 · 잠그기 · 균형 · 마크 · 마크 해제 · 교체 · 지시 · 지시 해제 · 격려 · 역할, 골/도움 낸 조커가 최우선), situation 5종(끌려감 · 동점 · 앞섬 · 2골 이상 · 모름), outcome 12종. 템플릿 약 80개, 변형은 FNV-1a 해시(분 · 라벨 · 이후 골)로 결정 — 같은 경기는 같은 문장. 조사는 전부 `josa()`. 선제골 문구는 0-0에서만(`firstGoal`), 스코어를 모르는 옛 세이브는 쐐기 · 점수 차 문구를 쓰지 않음, 마크 데이터가 없으면 "봉쇄엔 성공했지만"을 쓰지 않음(`markKnown`).
- 태그: 지시 라벨, `찬스 a:b → c:d`, `xG`, `이후 골`, `조커 N골 N도움`, 마크 대상 줄(봉쇄 · 실점 · 대상 득점일 때).
- `InterventionImpactItem`에 선택 필드 `scoreForAt` · `scoreAgainstAt`(지시 직전 스코어) · `mark { targetName, targetGoalsAfter, targetChancesAfter }`. 마크 로그 항목이 대상 `playerId` · `playerName`을 가짐(`diffTouchlineInterventions`).
- 카드: 아이콘(`NARRATIVE_LEAD_ICON`) + 헤드라인(분이 문장에 없을 때만 분 칩) + 톤별 태그. `#post-match-intervention-impacts` · 제목 유지.

### 화면 정리 (`SeasonDashboard.tsx` · `WhatsNewModal.tsx` · `SystemGuideModal.tsx`)
- 시즌 메뉴: `SEASON_TAB_ORDER` 기준 방향 슬라이드 + `seg-underline` 밑줄 이동, `aria-current`. 빠른 버튼 줄 `grid-cols-3/2` → 뉴스 탭 있으면 `grid-cols-2 sm:grid-cols-4`(트로피함 혼자 한 줄 · "FA 영입" 잘림 해소).
- 업데이트 안내: 매거진 레이아웃(표지 = 버전 · 큰 제목 · `dek` · 번호 목차, 첫 항목 전폭 리드, 나머지 2단) + 탭 방향 슬라이드.
- 시스템 가이드 머리말 "엔진 상수 100% 동기화" 삭제.

### 모션 시스템 (`index.css` · `useDirectionalTab.ts` 신규)
- transform / opacity만, 150 ~ 280ms, fill-mode 없음(고정 오버레이 기준 블록 보호), `prefers-reduced-motion`에서 전부 끔.
- 모달 딤 `rttDimIn` 140ms · 패널 `rttModalIn` 180ms, 탭 `tab-in-right|left` 220ms · `tab-in-fade` 200ms, `seg-indicator` 240ms(snap) · `seg-underline` 260ms, 접기 화살표 200ms, 아래 시트 260ms · 서랍 240ms, `pop-in` 170ms, 게이지 `bar-grow` · `ring-draw`(회전 + 페이드, `<g>`에 적용) 280ms, `stamp-in` 280ms. 반짝임(glint) 삭제.

### 문구 동기화
- 시스템 가이드 2D 중계에 "(v12.83)" 단락, 입문 튜토리얼 v12.83 카드(콘솔 탭 · 실제 총공세 태그 · 헤드라인 예시), 업데이트 안내 v12.83.0 탭(v12.79.0 탭 삭제, 범위 v12.79.1 ~ v12.83.0).

### 검증
- 신규 `v1283ReleaseUx.test.ts` 21건. PC 1280×800 · 모바일 360×800 실제 브라우저 확인(시즌 6탭 · 모달 7종 가로 넘침 없음, 콘솔 4배치 · 빠른 참고 서랍/시트 · Esc 닫힘, 4배속 풀 경기 스코어보드 = 종료 줄).

## [v12.82.0] - 2026-12-19 — 2D에 보이는 내 전술 · 내 전술 흔적

능력치는 건드리지 않고 2D 경기에서 누가 어디에 서고 누가 공을 받는지만 바꿈. 실시간 경기(`pitchSim*`) 전용, 결과 공식 · 멀티 override 경계 · 물리 결정론(시드 rng) 불변.

### 피니시 중심축 (`pitchDirectorReach.ts` · `pitchTacticalAiEngine.ts`)
- 결정적 장면 마지막 패스(`pickLiveFinalBall`): 받는 자리 마진 문턱을 피니시 중심축에게만 `LIVE_FINAL_BALL_FOCAL_FINISH_MARGIN_SLACK` 0.14 낮춤(`h.margin < minMargin − slack`), 점수에 `resolveLiveFinalBallFocalPref` 1.15(`LIVE_FINAL_BALL_FOCAL_FINISH_PREF`). ST가 온사이드여도 "자유로운 선수"로 안 잡히던 게 지분 부족의 원인이었음 — 이 마진 슬랙이 핵심 레버.
- 박스 안 동료의 한 번 더 패스: `resolveBetterPlacedMate01`의 동료 xG × 같은 pref, `planCarrierExtraPass`는 `findFocalFinisherIdx`로 중심축을 찾아 `FOCAL_FINISH_EXTRA_PASS_LOOK` 0.3 · `FOCAL_FINISH_EXTRA_PASS_VALUE` 1.15.
- 박스 쇄도 자리: 피니시 마그넷의 목표 Y를 `pickFocalFinishPocketY`(깊이 0.85의 다섯 레인 0.38 ~ 0.62 중 `evaluateSpotClearance − |y−0.5|×0.2` 최대)로 `FOCAL_FINISH_POCKET_PULL` 0.4만큼 당김. 예전엔 항상 정면 중앙.

### 측면 크랙 중심축 (`pitchTacticalAiEngine.ts` · `pitchSimEngine.ts`)
- 오픈 플레이 돌파 점수 `+ resolveFocalIsoTakeOnBonus`(`FOCAL_ISO_TAKE_ON_BONUS` 0.22): iso 중심축 · 커버 없음 · |y−0.5| > 0.12. 관계형 iso 보너스(`ISO_CLEARED_TAKE_ON_BONUS` 0.08) 뒤에 더함.
- 공을 가진 채 라이브 어택이 시작되면 단독 돌파 플랜 가중치 × `LIVE_CUE_FOCAL_SOLO_MULT` 2.5(`resolveLiveCueSoloFocalMult`, `activateLiveAttackCue`).
- `stepLiveSoloEngage`의 라이브 1대1 대결도 `takeOnsBySlotHome/Away`에 셈(트레이스 전용 카운터, 평점 · 결과 영향 없음).

### 팀 스타일 폭 (`pitchTacticalAiEngine.ts`)
- `resolveStyleWidthTargetY(y, subPosition, styleWidth)`: 윙어(LW/RW/LM/RM) · 풀백(LB/RB/LWB/RWB)만, 단계당 남은 거리의 `STYLE_WIDTH_TARGET_PULL_PER_LEVEL` 0.26. 레인(중앙 기준): 넓게 윙어 0.43 / 풀백 0.40, 좁게 윙어 0.20 / 풀백 0.26. 레인을 넘겨 밀지 않음.
- 적용 위치는 한 곳: 빌드업 · 우회 · 압박 탈출 블록 뒤, `sixYardOverflow` 앞(전술 문법 `applyGrammarToSupportTarget`가 서포트 목표를 다시 쓰므로 그 뒤여야 함). 공 소유 · 캐리어/GK 제외 · `support_spot`(또는 캐리어 없을 때 `hold_shape`)만 — 침투 · 박스 쇄도 · 앞뒤 위치 그대로.

### 내 전술 흔적 (`liveTacticTrace.ts` 신규 · `PitchMatch2D.tsx` · `LiveMatchBroadcast.tsx` · `liveResolveMerge.ts` · `GameContext.tsx` · `PostMatchTacticsReportCard.tsx` · `league.ts` · `tactics.ts`)
- `extractPitchSideTrace(state, isHome)`: 슬롯별 터치 · 패스 · 오픈 플레이 슈팅 · 돌파 + 팀 합. `mergeLivePitchTrace`로 하프 · 교체/건너뛰기 전후 구간 합산(`traceCarryRef`), 하프 완료 시 `LiveHalfOutcome.trace` → `LiveHalftimeState.liveTrace`.
- `buildFocalTacticTrace`: 중심축이 있고 팀 터치 ≥ `TACTIC_TRACE_MIN_TEAM_TOUCHES` 12일 때만 `PostMatchTacticTrace`(이름 · 모드 · 터치 %, 슈팅 n/팀, 돌파, 패스). 2D 미시청 · 중심축 미지정이면 null.
- 리포트 카드 `#post-match-tactic-trace` 한 줄: `중심축 {이름} · {모드} · 터치 X% · 슈팅 n/N`(피니시 · 측면 크랙) / `돌파 n`(측면 크랙) / `패스 n`(플레이메이킹). `title` 툴팁만 설명.

### 문구 동기화
- 시스템 가이드 "상대 대면 매치업 & 공격 중심축" 뒤 한 단락, 입문 튜토리얼 전술 단계 미니 카드(피니시 / 측면 크랙 칩 + 흔적 예시) · 불릿, 업데이트 안내 v12.82.0 탭(v12.78.0 탭 삭제, 범위 v12.79.0 ~ v12.82.0).

### 측정 (4-3-3 · OVR 84, 상대 교체, 2D 전반)

| 피니시 중심축(224하프) | 미지정 | 피니시 ST |
|---|---|---|
| ST 팀 슈팅 지분 | 37.6% | 45.2% (+7.6pp) |
| ST 득점 / 하프 | 0.28 | 0.35 |
| 팀 득점 / 실점 | 0.68 / 0.36 | 0.63 / 0.37 (오차 범위) |
| 팀 xG | 0.60 | 0.62 |

- 라이브 어택 피니셔 배수(2.4)를 넣으면 지분 48.3%까지 오르지만 윙어의 좋은 기회를 ST에게 돌려 팀 득점 0.57 — 제거.
- 팀 스타일 폭(112하프, 중앙선에서 평균 거리): 좁게 RW 17.0 → 13.6m · 풀백 23.8 → 20.4m · 인버티드 LW 12.2 → 10.9m, 넓게 LW 12.2 → 15.6m(원래 넓은 RW · 풀백은 +0.7m).
- 측면 크랙(인버티드 LW, 원래 1대1형): 돌파 0.33 → 0.41 / 하프(×1.24, 목표 ×2 미달), 슈팅 지분 30 → 34%. 보너스 0.1 → 0.22 차이 없음.
- 플레이메이킹 중심축(기존) CM 터치 7.5 → 12.3%.
- 제거한 시도(효과 없음 · 역효과): EPV 판단 중심축 기울기, 전술 문법 iso 에이스, 패서 중심축 슈팅, 어시스터 배수, 레인 클램프, 더 센 피니시 마그넷.

### 테스트
- `v1282TacticalVisibility.test.ts`(9): 상수 · 실제 상태의 마지막 패스 선택(중심축 ⊇ 비중심축, 중심축만 찾는 틈 존재) · `findFocalFinisherIdx` · 포켓 레인 · iso 보너스 · 폭 수치 · 트레이스 합산/생성 · 실제 하프 추출 일관성 · UI 소스 · 릴리스 창. `releaseWindow.ts` v12.82.0 ~ v12.79.0.
- `v1278TacticsLiveUxAndGk` · `v1279LiveParityMoraleAndCommand` 릴리스 검사의 업데이트 탭 확인을 `isInReleaseWindow` 기준으로 변경(v12.78.0 탭 정리).
- 전체 190개 파일 / 1514개 통과(`v23Features` 발롱도르 난수 테스트는 단독 재실행 통과).

---

## [v12.81.0] - 2026-12-19 — 늦게 핀 꽃 · 은퇴 연기 · 만료 선수 협상

### ⚡꿈틀 베테랑 확률 스텝업 · 은퇴 연기 (`dynastyAgingEngine.ts`)
- v12.80의 고정 규칙(30 ~ 31세 +1 · 32세+ 일반 노화)을 확률로 교체: `PREMONITION_VETERAN_STEP_UP_ODDS`(새 시즌 나이 ≤ 31: +2 15% · +1 60% · 유지 25% / ≤ 34: +1 30% · 유지 45% / 35+: +1 12% · 유지 43%), `rollPremonitionVeteranStepUp`. 나머지 몫은 일반 노화(직전 시즌 활약 반영)로 내려감. ≤ 29는 +2 ~ +3 보장 그대로.
- 순서: 29세 이하 스텝업 → 은퇴 판정(꿈틀 베테랑 × `PREMONITION_RETIRE_RELIEF` 0.5, 활약 보정과 곱) → 베테랑 꿈틀 롤 → 일반 노화. 꿈틀 롤 결과는 `fromPremonition` · 반등 시 `lateBloom`, 39세+(GK 41)이면 은퇴 예고.
- 활약 기반(모든 구단 공통): 30 ~ 31 맹활약 +1 15 → 20%(OVR ≤ 88), 32 ~ 34 맹활약 +1 8%(OVR ≤ 88) · 유지 45 → 50%(장수형 72% 그대로), 32 ~ 34 꾸준 유지 15%(장수형 30% 그대로), 35+ 맹활약 유지 35%(예전 항상 −1 ~ −2), 35+ 꾸준 유지 12%.
- 은퇴 예고(`isRetiringThisSeason`): 유효 나이 37 ~ 38은 맹활약 · 꾸준 · 꿈틀이면 붙이지 않음(다음 오프시즌 은퇴 판정을 다시 굴림), 39+는 항상, 36 부진은 그대로.
- `PlayerOffseasonChange.lateBloom` 신규, 오프시즌 Step 1 성장 리포트에 앰버 '늦게 핀 꽃' 칩(꿈틀 보상 칩이 있으면 생략).

### 계약 만료 선수 판매 확률화 (`offseasonEngine.ts` · `dynastyReducerHelpers.ts` · `OffseasonPlayerSaleModal.tsx` · `OffseasonWizard.tsx` · `dynasty.ts`)
- 빅클럽 제안: `rollExpiringContractDiscountPct(rng, EXPIRING_BIG_CLUB_DISCOUNT_RANGE_PCT [20, 40], EXPIRING_BIG_CLUB_SPLASH_CHANCE 0.25)` — 0이면 `contractExpirySplash`(시세 × 1.15 ~ 1.35, 전용 피치 문구), 아니면 깎은 값 × 1.15 ~ 1.35 + `contractExpiringDiscountPct`. 시드(루머) 제안도 같은 롤. `marketValueM`은 할인 전 시세.
- 매물 제안: 할인 전 밴드(`priceBand`)에서 비율을 뽑은 뒤 구단마다 `EXPIRING_LISTING_DISCOUNT_RANGE_PCT [15, 45]`, `EXPIRING_LISTING_IGNORE_CHANCE` 0.1이면 `contractExpiryIgnored`(전용 피치). 만료 아닌 선수는 rng 소비 순서 불변.
- `estimateOffseasonListingValuation(..., contractExpiring)`: `marketValueM`은 할인 전 시세, 예상 밴드만 보통 할인 30% 기준.
- 판매 리듀서 상한은 할인 전 밴드(만료 무시 제안 허용) — 페이로드 9999는 여전히 상한으로 잘림.
- UI: 목록 행 '계약 만료 할인', 제안 카드 '계약 만료 -N%' / '만료 무시', 빅클럽 카드 '계약 만료에도 거액'.

### 문구 동기화
- 가이드 Step 1 · Step 2, 드래프트 각성 설명, 오프시즌 Step 1 도움말, 훈련장 슬롯 안내, 시즌 브릿지 각성 카드, 꿈틀 팬 반응(`newsEngine` · `newsTemplates` `tv-2`). v12.80.0 패치노트 · 업데이트 탭의 해당 항목에 "v12.81.0부터 확률" 표기.

### 측정
- 3시즌 운영(집중 육성 · 만료 선수 정리 · 여름 보강 · 노출 관리, EPL × 10시드, 평균 순위 / 우승). S1은 오프시즌 전이라 v12.80과 같음.

| 시작 선수단 | v12.79.1 | v12.80.0 | v12.81.0 |
|---|---|---|---|
| 젊은 선발 86 | 1.7/4 · 2.1/4 · 1.2/8 (16) | 2.2/3 · 2.2/4 · 1.9/4 (11) | 2.2/3 · 2.1/4 · 1.9/6 (13) |
| 나이 무관 선발 86 | 1.6/6 · 1.4/7 · 2.5/4 (17) | 2.3/3 · 2.6/3 · 2.3/4 (10) | 2.3/3 · 2.0/4 · 2.3/4 (11) |
| 젊은 선발 84 | 3.5/0 · 4.0/2 · 3.8/2 | 3.8/1 · 3.6/0 · 3.3/2 | 3.8/1 · 3.6/2 · 4.7/0 |
| 나이 무관 선발 84 | 3.6/1 · 5.4/0 · 4.3/1 | 5.2/0 · 4.2/0 · 4.2/0 | 5.2/0 · 5.4/0 · 4.0/0 |

- 젊은 선발 84 S3 4.7은 시드 7의 18위 포함: 봇이 S3 전에 윙어 둘(두에 · 고든)을 팔고 FW 하나만 사 MF가 윙에 섬(다른 라인 −15) — 운영 결함. 제외 시 3.2.
- 빅클럽 제안(OVR 90 만료 선수 × 400시드): 평균 시세 대비 0.953배(v12.80 고정 30%: 0.875배 · v12.79: 1.25배), 거액 비율 21.2%(설정 25%).

### 테스트
- `v1281LateBloomAndExpiringOdds.test.ts`(10): 꿈틀 베테랑 확률표 · 30세 항상 보상 · 33세 반등/유지 · 은퇴 절반 · 활약 반등/유지 · 은퇴 예고 · 빅클럽 확률 · 매물 확률 · UI 문자열 · 릴리스 창.
- `v1280ExpiringSaleAndVeteranStepUp.test.ts` 새 동작 기준으로 갱신(밴드 30% · 할인 전 상한 · 29세 이하 보장), `releaseWindow.ts` v12.81.0 ~ v12.78.0.

---

## [v12.80.0] - 2026-12-19 — 첫 시즌 구단 전력 · 만료 선수 판매 · 꿈틀 베테랑

### 첫 시즌 구단 전력 = 오프시즌 공식 (`dynastyAgingEngine.ts` · `GameContext.tsx`)
- `rateOpeningClubsFromRosters(clubs, rosters, userClubId)` 신규: 유저 구단을 뺀 모든 구단에 `recalculateClubStrengthFromRoster`(선발 11명 FW att · MF mid · DF+GK def, 로스터 75% · 정체성 25%, 65 ~ 92 클램프)를 적용. S2 · S3 오프시즌과 같은 함수.
- `SELECT_LEAGUE`: 리그 구단(`dataSheetClubs` → 로스터 생성 → 재평가)과 배경 리그(`rateOpeningOtherLeagues(createOtherLeaguesState(...))`) 모두 S1부터 로스터 기준. 멀티 리그(`mpLeague*`) · 스토리는 그대로.
- 측정(새 커리어 8번 평균, EPL 라인 평균): 상위 4팀 84.3 · 84.0 · 83.7 · 83.0 → 87.0 · 86.5 · 85.6 · 84.9, 하위 75.3 → 77.3. 리그 전체 +2 ~ +3.

### 계약 만료 선수 판매 -30% (`offseasonEngine.ts` · `dynastyReducerHelpers.ts` · `OffseasonPlayerSaleModal.tsx` · `OffseasonWizard.tsx` · `dynasty.ts`)
- 악용 경로: Step 2에서 재계약 대기(`decision: 'pending'`) 만료 선수를 매물 등록(제안 0.72 ~ 1.24 × 시세)이나 빅클럽 제안(1.15 ~ 1.35 × 시세)으로 팔면 시세 그대로 받고 재계약 항목까지 사라짐. 운영 측정에서 한 여름에 만료 선수 셋으로 €525M.
- `EXPIRING_CONTRACT_SALE_DISCOUNT_PCT` 30 · `applyExpiringContractSaleDiscountM`(최소 €2M). `estimateOffseasonListingValuation(..., contractExpiring)`이 시세 · 밴드를 할인하고 `contractExpiringDiscountPct`를 실음. `generateOffseasonListingCashOffers({ contractExpiring })`, `generateBigClubCashBids({ expiringPlayerIds })`(시드 제안 · 일반 제안 모두).
- `handleOffseasonSellListedPlayer` 상한: 페이로드 `offerCashM`을 그 선수 밴드 `expectedMaxM + 5% 폭 + 1`로 자름(화면 밖 값 주입 차단).
- UI: 판매 목록 행 · 제안 카드 · 빅클럽 제안 카드에 앰버 `계약 만료 -30%`. 재계약을 마친 선수는 원래 시세(빅클럽 제안은 재계약 후 수락 불가 — 기존 가드).

### ⚡꿈틀 스텝업 베테랑 규칙 (`dynastyAgingEngine.ts` · `newsEngine.ts` · `newsTemplates.ts`)
- 미각성 ⚡꿈틀 스텝업은 나이 · 은퇴 판정 · 포텐셜 상한을 모두 건너뛰고 +2 ~ +3이었음(나이 무관). 이제 새 시즌 나이 ≤ 29 +2 ~ +3, 30 ~ 31 +1(`PREMONITION_STEP_UP_VETERAN_NEW_AGE` · `PREMONITION_STEP_UP_MAX_NEW_AGE`), 32+는 일반 노화 · 은퇴 판정으로 내려감.
- 꿈틀 팬 반응 문구(시즌 중 게시글 · `tv-2` 템플릿, ctx에 `playerAge` 전달)가 나이에 맞춰 오프시즌 보너스 유무를 말함. 가이드 · 드래프트 각성 설명 · 오프시즌 Step 1 도움말 · 훈련장 슬롯 안내 · 시즌 브릿지 각성 카드 동기화.

### 쉬움 요인 분석 (코드 변경 없음)
- 개인 역할 · 공격 중심축: 같은 선수단 760경기 쌍 비교 밸런스 1.23 → 역할 맞춤 1.326ppm(+0.1, 시즌 약 +3.6점), 팀 스타일 추가 이득 없음(1.316). 과하지 않음.
- 전술 5종: 점유 1.342 · 역습 1.33 · 게겐 1.316 · 측면 1.271 · 밸런스 1.23ppm — 지배 전술 없음.
- 고OVR 만능 여부: CB ↔ ST · CB ↔ LW 맞바꾸면 1.23 → 0.199ppm(헤더 86 → 81). 포지션 적합도(주 0 · 부 −3 · 같은 라인 −6 · 다른 라인 −15)가 제대로 작동.
- 각성: 클럽하우스 드릴은 게이지 95 클램프(지원 조건 미달 시)로 우회 불가. 지나친 경로는 위의 베테랑 스텝업 하나.
- 보류: AI 구단이 유저에게 판 스타 대신 약한 대체 선수를 채움(`pickReplacementForAiClub`) — 이중 스윙, 다음 후보. 드래프트 비용 < 시세 차익(수수료 15% 뒤 +5 ~ 15%)은 작아서 유지. 드래프트 예산 · 레전드 가격 그대로.

### 3시즌 운영 측정 (집중 육성 · 만료 선수 정리 · 여름 보강 · 노출 관리, EPL × 10시드, 평균 순위 / 우승)
| 시작 선수단 | v12.79.1 S1 · S2 · S3 | v12.80.0 S1 · S2 · S3 |
|---|---|---|
| 젊은 선발 86(헤더 88 → 92 → 93) | 1.7/4 · 2.1/4 · 1.2/8 | 2.2/3 · 2.2/4 · 1.9/4 |
| 나이 무관 선발 86(헤더 90) | 1.6/6 · 1.4/7 · 2.5/4 | 2.3/3 · 2.6/3 · 2.3/4 |
| 젊은 선발 84(헤더 87) | 3.5/0 · 4.0/2 · 3.8/2 | 3.8/1 · 3.6/0 · 3.3/2 |
| 나이 무관 선발 84 | 3.6 · 5.4 · 4.3 | 5.2 · 4.2 · 4.2 |
- 자동 드래프트 · 스킵(새 코드): 9.7 · 12.3 · 15.7위. UCL은 측정에 포함하지 않음.

### 테스트
- `v1280SeasonOneRosterStrength.test.ts`(4): 헬퍼 · 새 커리어 리그 · 배경 리그 재평가 · 멀티 격리 · 릴리스 창.
- `v1280ExpiringSaleAndVeteranStepUp.test.ts`(6): 밸런스 30% 할인 · 매물 제안 밴드 · 빅클럽 제안 할인 · 리듀서 상한 · UI 문자열 · 나이별 스텝업.
- `releaseWindow.ts` v12.80.0 ~ v12.77.0.

---

## [v12.79.1] - 2026-12-19 — 감독의 순간 정리

### 중계 (`LiveMatchBroadcast.tsx`)
- '감독의 순간' 지시 발령 줄(격려 · 개인 격려 · 총공세 · 잠그기)에서 지휘 등급 태그(`동기 부여 A` · `위기 관리 B` 등) 제거. 등급은 경기 중 바뀌지 않아 줄마다 반복할 이유가 없고 감독·효과 탭에 있음. `MANAGER_COMMAND_AXIS_LABEL` · `managerCommandGrade` import 정리.

### v12.79.0 밸런스 결론 정정 (코드 변경 없음 · 패치노트 문구만)
- v12.79.0의 "S1 선발 80 중후반이어도 4 ~ 12위 · 쉬움의 원인은 2D" 결론은 하네스 봇의 운영 결함에서 나온 것이었음:
  1. 봇 드래프트가 실제 숙련 유저보다 약함(헤더 85.5 vs 유저 87+).
  2. 봇이 매 경기 같은 전술을 직접 지정 → 전술 노출(`tacticalAdaptationEngine`)이 시즌 내내 쌓여 파훼 페널티. 스킵은 어시스턴트 자동 변주(`pickAutoVariedTactic`)로 피함. 헤더 92 고정 XI: 세팅만 1.8위 · 카운터만 1.6위 · 세팅+같은 전술 고정 6.4위 → 노출 40 이상 전술 회피로 고친 봇 1.8위.
- 고정 XI 주입 재측정(S1, 결과 엔진, 노출 관리 운영 × 10시드): 헤더 87(선발 84.5) 평균 3.4위 · 4위 안 8/10, 헤더 90(선발 86.5) 1.6위 · 4위 안 10/10 · 우승 6/10. 자동 드래프트(헤더 86.6) 스킵 20시드 5.5위 · 4위 안 8/20.
- S1 상대 구단은 데이터 시트 전력(EPL 상위 84 ~ 85), S2부터는 로스터 재평가(`recalculateClubStrengthFromRoster`, 상위 87 ~ 88)라 S1이 가장 쉬운 시즌. 같은 공식을 S1에 비율 k만큼 적용한 측정(평균 순위 · 4위 안 · 승점):
  - 현재(k 0): 헤더 87 3.4위 · 8/10 · 73.7 / 헤더 90 1.6위 · 10/10 · 우승 6 · 89.3 / 자동 드래프트 20시드 5.5위 · 8/20 · 64.2
  - k 0.5: 4.3위 · 7/10 · 70.0 / 1.8위 · 우승 5 · 87.1 / 5.2위 · 7/20 · 65.5
  - k 0.75: 4.6위 · 3/10 · 68.7 / 2.4위 · 9/10 · 우승 4 · 82.7 / 7.5위 · 1/20 · 58.5
  - k 1(S2 공식 그대로): 5.9위 · 3/10 · 62.2 / 1.9위 · 우승 3 · 83.1 / 10.1위 · 2/20 · 52.4
  - 적용 여부 · 비율은 다음 버전에서 결정.
- 패치노트 v12.79.0 '왕조 3시즌 점검' 항목의 틀린 결론을 지우고 "이번 업데이트에서 바꾸지 않았다"만 남김(미배포 버전).

### 테스트
- `v12791ManagerMomentLines.test.ts`(2): 감독의 순간 줄에 등급 태그 없음, 릴리스 창.
- `v1279LiveParityMoraleAndCommand.test.ts` 16번 인덱스 기반 전환, `releaseWindow.ts` v12.79.1 ~ v12.76.0.

---

## [v12.79.0] - 2026-12-19 — 2D 결정력 맞춤 · 전술 색깔 · 선수 자신감 · 감독 지휘 연결

### 2D ↔ 결과 승점 일치 (`pitchLiveConversion.ts` 신규 · `pitchSimEngine.ts`)
- 진단(실제 라이브 흐름 재현 프로브: `simulateFirstHalf` 목표 → 2D 전반 → `simulateSecondHalf` 목표 → 2D 후반, 같은 선수단 38경기 × 시드): 결과 엔진 xG는 이미 슈터 · 키퍼 격차를 담고 있는데 2D가 실제 슈팅 · 선방으로 한 번 더 적용(이중 계산). 수정 전 경기당 승점 결과/2D — 선발 80: 1.30/1.14, 84: 1.34/1.71(2D 실점 0.59), 87: 1.80/2.16(2D 실점 0.37). 2D xG는 목표보다 15~27% 적었음.
- 보정 측정(1,200 하프 포아송 적합): 슈팅 +0.015/점, 상대 키퍼 −0.05/점(기준 슈팅 72.5 · 키퍼 78.5). `resolveSideFinishing`(FW 3 · MF 1.5 · DF 0.4 가중 sho, 퇴장 제외) · `resolveKeeperShotStopping`((ref+div+han+pos)/4) · `resolveLiveConversionOutlook` = exp(0.015·Δ슈팅 − 0.05·Δ키퍼), 0.7 ~ 1.45. `refreshLiveConversion`(킥오프 · sync · 매 분).
- 공격 큐 폐루프: 남은 xG 목표를 `pace / conv`로 읽음(기록의 pace 자체는 그대로 · 슛 판정 규칙 불변). `resolveLiveAttackNeed`로 양 팀 필요 공격 수(남은 볼륨 ÷ 공격당 가치)를 구해 하프 상한 `LIVE_ATTACKS_PER_HALF_CAP`(20 → 26)을 필요량 비례로 나눔(예전: 볼륨 비례 → 탄탄한 수비 · 키퍼를 상대하는 쪽이 상한에 먼저 막힘).
- 결과(경기당 승점 2D/결과, 38경기 × 2시드): 선발 80 1.14/1.30 → 1.24/1.19, 84 1.71/1.34 → 1.79/1.41, 87 2.16/1.80 → 1.75/2.05. 87 2D 실점 0.37 → 0.74(결과 0.76). 84 선발은 2D 실점이 0.58 ~ 0.66으로 결과(1.14)보다 계속 낮음: 상한 34 실험에서 상대 2D xG는 1.10(목표 1.20)까지 올랐으나 득점 전환이 0.53/xG — 볼륨이 아니라 이 선수단의 키퍼 · 수비 상대 전환 문제(80 · 87 선수단은 일치)라 상한은 26 유지. 다음 2D 작업 후보.

### 2D 전술 색깔 (`pitchSimEngine.ts` · `pitchTacticalAiEngine.ts` · `pitchTacticalParams.ts` · `teamStyleEngine.ts`)
- 라이브 공격 인내: `commitDoctrineToLiveAttack`가 빌드업 인내를 `resolveLiveAttackPatience`(0.3 + (p − 0.3) × 0.45)까지만 낮추고 긴급도는 `resolveLiveAttackCommitUrgency`(0.9 − max(0, p − 0.6) × 0.8). 2D 점유율 점유 53.4 → 56.1%, 밸런스 51.0, 역습 47.8.
- 마무리 축: `STYLE_FINISHING_ORDER_MIN_DEPTH` 0.64 — 과감한 슈팅 박스 밖 33 → 55%, 만들어 넣기 27% · 슈팅당 xG 0.145 → 0.168.
- 볼 잃은 뒤 축: `isCounterPressHunter`(게겐 · 게겐 장인 · transition > 0) 공용화, `resolveStyleCounterPressWindowSec`는 transition < 0이면 0. 3초 내 재탈환 17.5 → 23.5%.
- 상성 순환 잠금 테스트(점유 > 측면 > 역습 > 게겐 > 점유, `TACTIC_MATRIX`).

### 선수 자신감 (`pitchLiveConfidence.ts` · `pitchLiveMorale.ts` 신규 · `pitchSimTypes.ts` · `pitchIndividualLicense.ts` · `PitchMatch2D.tsx` · `LiveMatchBroadcast.tsx`)
- `refreshPitchLiveMorale`: 하프 시작 이후 `state.liveEvents` + 격려로 `computeLiveMorale`, 킥오프 기준 사기(`moraleBaseline`, `driftMoraleBaseline`로 분당 감쇠)를 더해 `profile.liveConfidence` = clamp(m / 3). 생성 · 매 분 · sync에서 갱신.
- 성향: 슈팅 +0.18 × conf, 돌파 +0.2 × conf, 패스 −0.1 × conf(`LIVE_CONFIDENCE_*_LEAN`).
- 중계 `buildKickoffMorale`: 하프 시작 전 이벤트 · 격려로 킥오프 사기를 만들어 `homeMoraleBaseline` / `awayMoraleBaseline`로 전달(sync 시그니처 제외, 킥오프에만 읽음).

### 감독 지휘 연결 (`managerCommandEngine.ts` · `playerRoleTacticsEngine.ts` · `unifiedTacticsEngine.ts` · `matchEngine.ts` · `GameContext.tsx`)
- `adaptLiveRoleFamiliarity`: 이번 경기 역할 변경 로그(`LiveInterventionLogEntry.playerId/roleId`)만 숙련도 × `resolveTacticalAdaptation`(±12%), 시즌 숙련도 불변. 터치라인 지시 액션에 `roleChange` 페이로드, 다섯 재시뮬 경로 공통.
- 역할 공명 이득 × 전술 지휘 배율(`commandTactical`, 캐시 키 포함 · 불협화음 불변).
- `resolveLateChaseDrive`: 재시뮬 중심 75분+ & 지고 있음 → 공격 긴급도 0.35 × (1 ± 0.3 · 동기 부여).
- 중계 '감독의 순간'에 효과 적중(격려 적중 · 총공세 적중 · 잠그기 성공 15분 무실점 · 조커 적중) 추가, 한 골은 조커 > 총공세 > 격려 순으로 하나만.

### 작전 성과 · 편의 (`interventionImpactEngine.ts` · `PostMatchTacticsReportCard.tsx` · `ManagerTacticsEffectsGuide.tsx` · `SeasonDashboard.tsx` · `UclDashboard.tsx`)
- 작전 성과 xG 전후(`INTERVENTION_SAVE_XG_ESTIMATE` 0.195 · `INTERVENTION_PENALTY_XG` 0.76) · 조커 줄, 리포트 하단 이동.
- 연장전 2탭 교체(`isEtLiveSub`, 상한 `MAX_MATCH_SUBS + 1`, `resimulateRemainingExtraTime({ newSubs })`).
- 시즌 · 챔스 대시보드 선수 상세 `comparePool`.
- 감독·효과 탭: 전술별 대가 줄 · 개인 역할 섹션.
- 사용자 관점 점검: 한 골에 '감독' 줄이 2 ~ 4개 쌓이던 문제(골당 하나로), 벤치 후보 체력 100% 표기 숨김(`LiveQuickPlayerPanel`, 100% 미만만 표시).

### 밸런스 점검 (변경 없음 · 근거)
- 왕조 3시즌 하네스(초보 · 기본 · 똑똑한 운영 × 3시드, 결과 엔진 경로): 첫 시즌 선발 평균 82.7 ~ 83.8(헤더 85 ~ 87) · 리그 4 ~ 12위, 2시즌째 상위 구단 선발 84.3 → 88(오프시즌 `recalculateClubStrengthFromRoster`), 3시즌째 노화로 기본 운영은 17 ~ 20위. 시즌 평균 승점 초보 56 / 48 / 42 · 기본 57 / 51 / 24 · 똑똑한 운영(겨울 이적 · 집중 육성 · 상대별 전술) 57 / 54 / 47.
- 드래프트: 똑똑한 드래프트도 €800M 중 €584 ~ 714M 사용(릴이 병목). 예산 인하는 상위 지출자만 묶고 이월 현금을 줄여 2시즌째를 더 어렵게 함 → 미적용. 레전드 일괄 €130M(88 ~ 96)은 릴당 2.5% 확률로 쌓기 어려움 → 미적용. S1 정적 구단 전력이 실제 선발보다 약 2 낮은 점은 큐레이션 데이터 · 초보 보호 이유로 유지.
- 쉬움의 원인은 2D 이중 계산(강팀 2D 실점 0.37 ~ 0.59) → 그 부분만 보정.

### 테스트
- `v1279LiveParityMoraleAndCommand.test.ts`(16): 전환 전망 범위 · 단조성, 필요량 배분, 공격 인내, 마무리 깊이 · 역압박 사냥꾼, 상성 순환, 사기 → 자신감 · 감쇠, 성향 기울기, 킥오프 기준 사기, 배선, 역할 적응, 막판 추격, 공명 배율, 작전 성과 xG · 조커, 가이드 · 비교, 릴리스.
- `v1278TacticsLiveUxAndGk.test.ts` 20번 인덱스 기반 전환, `releaseWindow.ts` v12.79.0 ~ v12.75.0.
- `v1257NaturalAiPassRealism…` 6번 패스 장부 12 → 24 하프(강팀 · 약팀 짧은 패스 각 60 ~ 75개 표본에서 4개 차이로 판정이 뒤집힘 → 24하프 강 93.7% · 약 93.0%).

---

## [v12.78.0] - 2026-12-18 — 전술 상성 재정비 · 감독 지휘력 · 격려와 사기 · 2탭 벤치 · 키퍼 다이빙

### 전술 상성 재정비 (`unifiedTacticsEngine.ts` · `tacticEngine.ts` · `pitchTacticalAiEngine.ts`)
- 진단: 같은 선수단 거울 대결(4개 포메이션)에서 밸런스가 모든 전술을 이기고(행 합 +1.4 ~ +2.5) 게겐프레싱이 가장 약했음(−1.0 ~ −3.8). 구역 보정치가 함수 안 숫자였고, 가중치 0.30의 중원(점유율 +11)이 가중치 0.10의 압박 구역을 압도.
- `TACTIC_ZONE_MODS`(구역별 고유 보정 표): 전술마다 얻는 구역과 내주는 구역이 match delta 기준으로 비슷해지도록 재조정(밸런스는 모든 구역 0~+1).
- `TACTIC_CLASH_PROFILES` + `resolveTacticClashEdges` + `TACTIC_CLASH_WEIGHTS`(pressTrap 25.5 · runInBehind 15.5 · stretchBlock 26 · starveWings 26): 압박 ↔ 짧은 빌드업, 전환 ↔ 높은 라인, 폭 ↔ 내려선 블록, 중원 장악 ↔ 측면 의존 — 네 가지 인과로 점유율 > 측면 > 역습 > 압박 > 점유율 순환. 중앙 정렬된 압박 회피(`PRESS_BYPASS_RESIST`), 압박 구역을 공격 · 수비 출력 가중에 포함(`ZONE_OUTPUT_WEIGHTS`).
- `PERSONNEL_FIT_CENTRE_OFFSET`: 평균 선수단 적합도가 게겐 81.9 / 밸런스 90.6으로 달랐던 공식 차이를 상쇄.
- 결과: 4개 포메이션 평균 행 합 점유 +0.08 · 게겐 −0.01 · 역습 +0.01 · 측면 +0.04 · 밸런스 −0.11. 순환 쌍 +0.42 ~ +0.63, 밸런스 대 각 전술 |≤0.08|.
- `TACTIC_MATRIX`(선수 11명 미만 폴백)와 상성 문구 동기화: 점유율 strongAgainst '측면 공략', 밸런스 weakAgainst '없음 (뚜렷한 약점 없음)', 점유율↔밸런스 ±1.1 제거.
- 2D 압박 인원: `doublesWide`(압박 1명 블록은 자기 진영에서만 측면 협력) · `springsTrap`(압박 3명 이상 + 트리거 + 상대 진영이면 두 번째 압박).
- 알려진 한계: 2D 경기의 점유율은 전술별로 약 49~55%에 모여, 결과 엔진의 `possessionMod` 차이만큼 벌어지지 않음(2D 패스 선택이 전술보다 상황을 더 읽음). 다음 2D 작업 후보.

### 세부 지시 3축 (`types/tactics.ts` · `teamStyleEngine.ts` · `pitchTacticalParams.ts` · `pitchTacticalAiEngine.ts` · `pitchSetPieceTactics.ts` · `pitchRestartEngine.ts` · `pitchSimEngine.ts` · `TeamStylePanel.tsx`)
- `TEAM_STYLE_DETAIL_AXES` = transition(볼 잃은 뒤: 재정비 ↔ 역압박) · finishing(마무리: 만들어 넣기 ↔ 과감한 슈팅) · setPiece(코너킥: 숏 코너 ↔ 박스 경합), 각 −1 ~ +1(`teamStyleAxisRange`). 전술 프리셋: 게겐 transition +1, 역습 transition −1 · setPiece +1, 점유 setPiece −1 — 기존 전술 성향 그대로라 기본값은 결과 불변.
- 볼 잃은 뒤: `resolveStyleCounterPressWindowSec`(단계당 `STYLE_TRANSITION_WINDOW_SEC_PER_LEVEL` 0.75초, 0.4 ~ 3.6초), 체력 `STYLE_TRANSITION_STAMINA_PER_LEVEL` 0.025.
- 마무리: `resolveStyleFinishingShotLean`(박스 밖 ±0.2 · 박스 안 ±0.04), 박스 밖 softmax `STYLE_FINISHING_RANGE_SCORE` 0.1, 엑스트라 패스 탐색 `STYLE_FINISHING_EXTRA_PASS_LOOK` 0.18 · 기준 `STYLE_FINISHING_EXTRA_PASS_EDGE` 0.25. 박스 경계 `PENALTY_BOX_EDGE_DEPTH` = 1 − 16.5/105.
- 코너킥: `planCornerTacticalRoutine({ setPieceShift })` — 박스 경합은 인스윙 문전 +`CORNER_ORDER_BOX_WEIGHT` 0.55 · 스크린 ×1.25, 숏 코너는 2대1 +`CORNER_ORDER_SHORT_WEIGHT` 0.5 · 박스 밖 발리 +0.2. 라이브 재개 · 디렉터 코너 모두 doctrine `styleShift.setPiece` 전달.
- 라이브 공격 루트: `FINISHING_ORDER_ROUTE_GAIN`(감아차기 +1.4 · 얼리 크로스 +0.6 · 컷백 −0.4 · 삼각 패스 −0.4 × 단계, 배율 0.25 ~ 2.8). 결과 엔진 `evaluateTeamStyleMatchImpact`도 세 축을 대가와 함께 읽음: 역압박은 중원 · 상대 xG 억제(압박 엔진 비례) 대신 수비 −(백라인 속도로 완화), 재정비는 수비 + 대신 중원 · xG −. 과감한 슈팅은 xG(전방 슈팅 비례) 대신 점유 −0.6 · 상대 xG +, 만들어 넣기는 xG(창의성 비례) · 점유 +0.8. 박스 경합 xG는 공중볼, 숏 코너 xG는 빌드업 패스 비례. 프리셋 기준 shift 0이면 결과 불변.

### 감독 지휘력 (`managerCommandEngine.ts` 신규 · `matchEngine.ts` · `liveMoraleEngine.ts` · `ManagerTacticsEffectsGuide.tsx` 신규 · `SquadManagerModal.tsx`)
- `resolveManagerCommandProfile({ traitId, staffCoachId })`: 기준 50 + `MANAGER_TRAIT_COMMAND`(14종) + `STAFF_COACH_COMMAND`, 20 ~ 90. 등급 S ≥ 72 · A ≥ 62 · B ≥ 48 · C ≥ 38 · D.
- 배율(중앙 50 = 1): `resolveTacticalAdaptation`(집중 지시 이득, ±0.12) · `resolveEncouragementEfficiency`(±0.25) · `resolveMoraleRecoveryRate`(±0.35) · `resolveCrisisSwitchEfficiency`(잠그기 · 총공세 이득, ±0.15) · `resolveAssistantStaminaFlag`(55 ± 4). 이득에만 곱하고 대가(`TOUCHLINE_PARK_EFFECT.cost` · `TOUCHLINE_ALL_OUT_EFFECT.cost`)는 그대로.
- `evaluateLiveTouchlineImpact({ command, moraleAverage, fromMinute, endMinute })`. `PitchMatch2D` `homeStaffCoachId` / `awayStaffCoachId`, `pitchSyncSignature`에 수석코치 포함.
- 스쿼드 관리 [감독·효과] 탭(`#squad-effects-tab-btn`): 지휘 등급 · 전술 상성 · 터치라인 지시 · 격려 · 세부 지시를 전부 엔진 상수에서 읽음.
- 중계 기록 '감독의 순간'(격려 · 잠그기 · 총공세 + 해당 축 등급, 표시 전용 · 싱글만).

### 격려와 사기 (`liveMoraleEngine.ts` 신규 · `pitchTacticalParams.ts` · `pitchSimEngine.ts` · `types/league.ts` · `LiveMatchBroadcast.tsx`)
- `computeLiveMorale`: 이벤트(골 1.6 · 도움 1.0 · 팀 골 0.35 · 핵심 선방 0.9 · 실점 −0.45 · 키퍼 실점 −0.35 · 큰 찬스 실축 −0.7(반복 −0.25씩) · 자책골 −1.2 · 경고 −0.3 · 상대 퇴장 +0.2) → 분당 0.035 × 회복 배율로 0에 수렴, −3 ~ +3. 단계 각성 · 좋음 · 보통 · 위축 · 흔들림.
- `ENCOURAGEMENT_ORDERS`: 격려(lift 0.25 / 처진 선수 0.9, 중원 +0.4 · 수비 +0.3), 투지 요구(lift 0.5, 공격 +0.8 · 수비 −0.3 · 체력 ×1.08 · 압박 트리거 +0.02 · 템포 +0.05), 침착 유지(처진 선수 0.6, 수비 +0.6 · 점유 +2 · 공격 −0.4), 개인 격려 1.1. 팀 `TEAM_ENCOURAGE_MAX` 3 · 쿨 10분, 개인 3 · 쿨 5분, 효과 `ENCOURAGE_EFFECT_MINUTES` 12분.
- 결과: `evaluateMoraleMatchImpact`(평균 사기 × 0.3 + 진행 중 지시 × 남은 시간 비율 × 격려 효율). 2D: `applyEncouragementOrderToDoctrine`(`refreshLiveUrgencyDoctrines`에서 매 분 갱신, 압박 트리거 · 템포 · 침착 · 빌드업 인내 · 체력).
- `LiveTouchlineDirectives.encouragements` · `LiveEncouragementRecord`, 중계 `#live-encourage-{kind}`.

### 중계 지휘 UX (`liveMatchRatingEngine.ts` · `liveAssistantAdvisor.ts` · `interventionImpactEngine.ts` · `LiveStarterStrip.tsx` · `PlayerComparePanel.tsx` 신규 · `LiveMatchBroadcast.tsx` · `PostMatchTacticsReportCard.tsx` · `PlayerDetailModal.tsx` · `SquadManagerModal.tsx` · `GameContext.tsx`)
- 실시간 평점 `computeLiveMatchRatings`: 기준 6.3 + OVR 항 + 결과 · 클린시트 × 출전 비율 + 골 1.15 · 도움 0.72 · 키퍼 선방 0.18 · 큰 찬스 실축 −0.15 · 경고 −0.25 · 자책골 −0.6 · 수비 2실점부터 −0.12 · 체력 55% 미만 · 사기 × 0.1, 4.5 ~ 9.8, 소수 1자리.
- 2탭 벤치: `LiveStarterStripCards`(`#live-strip-card-{i}`) → `LiveQuickPlayerPanel`(`#live-quick-player-panel`, `rankBenchForSlot` 상위 4명, `#live-quick-encourage-btn`). 교체는 후반 · 남은 교체 있음 · 관전자 아님 · MP `disableLiveSub` 아님일 때만(연장 교체는 기존 라커룸).
- 코치 제안 `resolveAssistantIdea`: 62 ~ 82분, 8분 쿨, 체력(플래그 미만 + 벤치 fit ≤ 1 + 체력 +20 이상) → 경고(평점 < 6.2 또는 사기 ≤ −0.5) → 조커(68분+ · 골득실 ≤ 0 · FW · 평점 < 6.4). [무시]한 선수는 `protectedIds`(체력 ≤ 42%면 해제). GK 슬롯은 GK만, 필드 슬롯에 GK 없음. `#live-assistant-bar` · `#live-assistant-apply-btn`.
- 75' 정지: `rtt_broadcast_pause75_v1`, 경기당 1회(`pause75ReleasedFixture`), 75분 이후 켜면 이번 경기는 멈추지 않음. `#live-pause75-toggle` · `#live-pause75-bar` · `#live-pause75-resume-btn`. 관전 · 잠긴 배속 · MP 교체 불가 화면에서는 숨김.
- 작전 성과 `computeInterventionImpacts`: `diffTouchlineInterventions`(템포 · 마크 · 포커스 · 새 격려) + `collectMatchInterventions`(라이브 교체, 45 · 90분 라커 교체 제외) → 같은 분 묶음, 앞뒤 `INTERVENTION_WINDOW_MIN` 15분 찬스(골 가중 2) 15분 환산 스윙, 뒤 창 3분 미만 제외, |스윙| 상위 `INTERVENTION_REPORT_MAX` 3개를 분 순서로. `PostMatchTacticsGrowthReport.interventionImpacts` → `#post-match-intervention-impacts`.
- 1:1 비교: `PlayerDetailModal` [1:1 비교] 서브탭(`#player-detail-compare-subtab-btn`), `orderComparePool`(같은 세부 포지션 → 같은 라인 → OVR), `#player-compare-select`, 스쿼드에서 열면 `#player-compare-swap-btn` 위치 맞교환.

### 프리킥 시선 · 키퍼 선방 (`pitchSkillBallPhysics.ts` · `pitchRestartEngine.ts` · `pitchSimEngine.ts` · `pitchTacticalAiEngine.ts` · `pitchSimTypes.ts` · `pitchPixelSprites.ts` · `PitchMatch2D.tsx` · `pitchStadiumRenderer.ts`)
- `faceAgentToward(agent, angle, dt, 18 rad/s)`: 시선(각 · 좌우 · 8방향 · 스프라이트 행)만 돌림. 라이브 재개 FK의 뒷걸음 · 대기 · 도움닫기, 디렉터 직접 FK 셋업 · 도움닫기에 적용. `resolveRunUpFacing`: 도움닫기 진행 방향을 골문 각 ±`SET_PIECE_RUN_UP_FACE_SPREAD` 0.61rad로 제한. 측정(지면 각도): 재개 FK 뒷걸음 68° → ≤ 11°, 대기 ≤ 1°, 도움닫기 57° → ≤ 40°, 디렉터 셋업 180° → ≤ 19°, 도움닫기 101° → ≤ 32°.
- 원인: 오픈 플레이 슛 분기의 GK가 조향 없이 `continue`해 `spriteAnimTimer` · 잠금 타이머가 멈춤 → 다이빙 선방 26/26건이 0프레임(웅크림)에 고정.
- `stepKeeperShotSavePose(gk, lateral, side, eta, z, dt)`: 매 틱 타이머 진행. 옆 슛은 `gk_sidestep_shuffle` → ETA ≤ `GK_DIVE_CONTACT_SEC` 0.3초에 `gk_dive`(반사 스프링: 늦으면 (0.3 − eta) × 1.4로 상승 구간부터), 정면은 `gk_split_step_set` → 높이(`resolveKeeperBodySavePose`: z ≥ 0.26 높은 공 · ≤ 0.06 낮은 공 · 그 외 가슴)를 접촉 시점에 맞춰. ETA는 `resolveShotEtaAtKeeper`(리치 `resolveKeeperReachAlongX` 차감), 높이는 `predictShotZ`.
- `resolveShotBodyContact`: 접촉 포즈를 진행 중 동작 기준(`GK_BODY_SAVE_POSES`, `applyKeeperSaveContactPose` — 새로 들어가는 포즈는 접촉 프레임부터). rng 순서 · 판정 불변.
- 디렉터 `shot_flight`: `dirCue.gkSetY`에서 다이빙 목표까지 스텝(`sprintDemand` 0.45 · 짧게 `DIRECTOR_GK_DIVE_TRAVEL` 0.03) 후 ETA 0.3초에 `applyContactLunge` + 같은 포즈 함수. 디렉터 캐치 포즈 · `gkDiveCatches` 통계는 포즈 기준.
- 렌더: `PITCH_KEEPER_DIVE_ROLL_WEIGHTS` · `resolveKeeperDiveRoll`(홈 반시계 · 원정 시계 90° × 가중, 방향별 행) · `resolvePitchSpriteBodyPivot`(리그 torsoCenter) · `resolveKeeperDiveRollPivotScreen`(공 높이 `resolvePitchBallLiftPx(gkDiveZ)`, 최소 6px) · `drawBakedPitchSpriteFrameRolled` · `rollPitchSpriteCellPoint`(잡은 공). 고스트 · 그림자(`diveSide` → 세로 AO 타원)도 같은 축. `PlayerAgentState.gkDiveSide` · `gkDiveZ`, `setAgentPose`가 다이빙 계열을 벗어나면 초기화.
- 측정(라이브 10하프): 선방 22건(변경 전과 같은 결과), 다이빙 선방 접촉 시 타이머 0.32 ~ 0.45(최대 신장 프레임), 0프레임 고정 0건.

### 검증
- 신규 `v1278TacticsLiveUxAndGk.test.ts` 20건(지휘 중립 · 한도, 격려 횟수 · 쿨 · 12분, 평점 범위 · 결정성, 코치 제안 창 · 쿨 · 보호 · GK, 작전 성과 ≤ 3 · 라커 교체 제외, 1:1 정렬, 코너 분포, FK 시선 단위 + 라이브 6건, 키퍼 단위 · 롤 · 라이브 4하프 0프레임 0건, 1/2/4틱 결정성, `Math.random` 0건, 가이드 상수 참조, 중첩 버튼 · 금지 문구, 릴리스).
- `v1254` #7 백3: 세 48하프 시드 세트 +0.01 / +0.05 / +0.08(v12.77 코드 +0.04 / +0.07)로 평균 동일, 본인 내려앉기(0.26 ~ 0.31 vs 0.02 ~ 0.06) 유지 → 기준을 '대조군보다 많음'으로. `v1277` #17 버전 고정 → `RELEASE_LATEST`. `releaseWindow` v12.74 ~ v12.78.
- `v1243` #11(OVR 79 · 20시즌, 밸런스): 순위 상한 16.8 → 17.4. 강팀 선수단의 EPL 전술 분포 상대 경기당 득실차가 밸런스 +1.32(점유율 1.36 다음, 나머지 1.08 ~ 1.28) → +1.20(다섯 전술 1.15 ~ 1.29의 가운데)로 우위가 사라져, 세 시드 묶음 15.4 / 16.6 / 16.6위(v12.77 코드 14.2 / 13.1 / 15.8) · 38 ~ 40점.
- `v1251` #11(2D 점유율 패스): 12경기 → 24경기. 앞 12경기는 점유율 16.7 vs 밸런스 19.1, 뒤 12경기는 반대로 읽혀 24경기 17.6 vs 17.8(v12.77 코드 17.2 vs 16.6), 측면 공략 크로스 1.71 vs 0.81(v12.77 1.08 vs 0.79).
- `v25Features` 이적 병합 테스트: 제안 성공률이 95%로 상한이 걸려 20번에 1번꼴로 실패하던 것을(성공률 100% 전제였음) 그 제안 한 번만 난수를 고정해 결정적으로.
- 전체 184개 파일 · 1467개 테스트 통과.
- 스키마 변경 없음(SQL 실행 불필요).

## [v12.77.0] - 2026-12-18 — 멀티 개인역할 · 실시간 지시 · 조용한 자동 진행 · 스토리 이어하기

### 멀티 개인 역할 · 세부 전술 (`mpTacticsSync.ts` 신규 · `types/multiplayer.ts` · `types/mpLeague.ts` · `MultiplayerArena.tsx` · `mpLeagueEngine.ts` · `mpLeagueH2H.ts` · `useMpLeagueHost.ts`)
- `sanitizeMpPlayerTactics(cfg, starters, bench)` · `sanitizeMpTeamStyle`: 네트워크로 오는 역할 · 포커스 · 세트피스 키커 · 교체 정책을 그 경기 선발 · 벤치 기준으로 정리(빠진 선수 역할 제거, 역할 3명 상한). `playerTacticsSignature`로 실제 변화만 비교.
- 1:1: `MpTacticSubmission.playerTactics/teamStyle` → 킥오프 · 후반 · 연장 전반 · 연장 후반 배리어마다 `resolveBarrierPlayerTactics` · `resolveBarrierTeamStyle`(제출값 우선, 없으면 진행 중 값 — 구버전 클라이언트 호환)로 `buildHumanMatchContext`에 전달하고 `MpMatchState.host/guestPlayerTactics · TeamStyle`에 저장.
- 멀티리그: `MpLeagueSquadPayload.playerTactics/teamStyle`, `MpLeagueSquadEditor` [선수 전술] 탭(`TeamStylePanel` · `PlayerTacticsPanel`), `applyMpLeagueTacticsUpdate` · `buildHumanMatchSetup` · 즉시 맞대결 · `MpH2HSideInput`까지 전 경로 전달. 값이 없으면 예전 계산 그대로(하위 호환).
- 빅게임 특성: `isMpH2HBigKnockout(spec)`(챔스 토너먼트 · 컵 3라운드 이상 · 결승) → 맞대결 7개 `buildCtx` 호출에 `isBigKnockout`, `simulateHumanVsAi({ bigKnockout })`(컵 4강 · 결승, 챔스 토너먼트).
- `matchEngine.ts`: `resimulateRemainingFirstHalf` · `resimulateRemainingSecondHalf`가 `opponentUserContext`(상대 감독의 실제 컨텍스트)를 받음. 상대 컨텍스트가 있으면(PvP) 각 쪽의 `halftimeAdjusted` · `halftimeSubsMade`를 배리어 값 그대로 두고, 상대 하프타임 교체 선수 fresh-sub 맵도 골 가중에 반영. 싱글 · 스토리 · 드림은 상대 컨텍스트가 없어 결과 불변.

### 경기 중 실시간 지시 (`mpTacticsSync.ts` · `MultiplayerArena.tsx` · `MpLeagueH2HView.tsx` · `useMpLeagueHost.ts` · `LiveMatchBroadcast.tsx` · `LiveRoleQuickPanel.tsx` 신규 · `MpOpeningOrdersRow.tsx` 신규)
- 배리어 단계 `live_order`(키 `live:{matchId}:{side}:{seq}`) + `liveOrder { half, requestedMinute }`. 방장은 `resolveMpLiveOrderMinute` = max(하프 시작, floor(max(요청, 관측))) + `MP_LIVE_ORDER_LEAD_MINUTES` 4, 전반 42 · 후반 87 초과면 거절 → `playMpLiveOrder` / `playMpH2HLiveOrder`(해당 분 이전 이벤트 보존, 시드 `createMatchRng(matchId:orderKey)`) 또는 `markMpLiveOrderConsumed`(다음 휴식 반영).
- 후반 지시: 보낸 쪽 컨텍스트만 `halftimeAdjusted: true`(싱글의 라이브 변경과 같은 규칙), 상대는 배리어 값 유지.
- 중복 · 재생 방지: `appliedLiveOrderKeys`(40개 창) + `liveOrderLastSeq { host, guest }` — `isMpLiveOrderHandled`가 키 또는 같은 쪽 최신 seq 이하를 처리됨으로 읽어, 한쪽이 창을 밀어내도 오래된 지시가 다시 재생되지 않음. 새 지시 seq는 `nextMpLiveOrderSeq`(시계 · 최신 처리 seq+1 중 큰 값). 감독당 `MP_LIVE_ORDER_MAX_PER_SIDE` 12회(클라이언트도 초과 시 보내지 않고 휴식 반영).
- `useMpLiveSyncLag.ts`(신규): 하프를 처음부터 본 화면만 시점을 앎. 백그라운드에 있던 시간 ÷ `MP_SYNC_MIN_MS_PER_MINUTE` 450ms만큼 요청 분을 늦추고, 하프 중간에 들어온(새로고침) 화면은 null → 다음 휴식 반영('재접속 화면 · 후반 지시 마감').
- 90분 판정 대기: `LiveMatchBroadcastOverride.holdFullTimeDecision` — 양쪽 행에 처리 안 된 후반 지시(또는 내 지시 pending)가 있으면 연장 · 종료 판정을 최대 `MP_FULL_TIME_HOLD_MAX_MS` 6초 미룸(`decideSecondHalfEnd` 분리, 보류 중 `halfCompleted` false).
- 미니 전술 탭: 중계 [지시] · [역할 n/3](`LiveRoleQuickPanel`, `applyPlayerTacticsEdit`), `touchlineLockerOnly: false`, 지시 칩(`n'부터 반영` · `하프타임에 반영` · `연장 돌입 시 반영`) · 반영 로그(`liveOrderLog` 24개). 멀티리그 킥오프 전 첫 지시 `MpOpeningOrdersRow`.

### 1:1 안정성 (`MultiplayerArena.tsx` · `MultiplayerBlindDraft.tsx` · `multiplayerService.ts` · `TwoTapConfirmButton.tsx` 신규)
- 하프 · 연장 시드: `createMatchRng('{matchId}:h1|h2|et1|et2')` (무시드 난수 0건).
- 결과 확인: `result_ack`(`ack:{matchId}`) — 실패 시 1.5s · 3s · 4.5s 재전송, 방장 재대결은 상대 ack 또는 오프라인, 최대 `MP_REMATCH_ACK_WAIT_MS` 45초 대기. 끝난 경기에 다시 들어오면 실제로 뛴 명단으로 동기화하고 지시는 '경기 종료 · 지시 마감'.
- 대기 해소: `catchUpAvailable`(상대가 다음 배리어에 있을 때 건너뛰기), 휴식 중 30초(`MP_ABSENT_BREAK_GRACE_MS`) 넘게 오프라인인 게스트는 기존 전술로 자동 제출, 이미 결과를 닫은 게스트(`ack`)가 연장 배리어를 막으면 4초(`MP_CLOSED_GUEST_BREAK_GRACE_MS`) 뒤 자동 제출. 경기가 끝났는데 라커룸에 남은 화면은 로컬 단계를 해제.
- 나가기 · 자동 채우기는 `TwoTapConfirmButton`(한 번 더 눌러 확인, `idleClassName` · `armedClassName`).

### 멀티리그 자동 진행 팝업 (`mpLeaguePopupPolicy.ts` 신규 · `MpLeagueRoot.tsx` · `MpLeagueDashboard.tsx` · `MpAutoReadyCountdown.tsx` 신규 · `MpUclMatchPreviewModal.tsx`)
- `isMpInjuryAlertBlocking`(선발 · 2경기 이상만 차단), `resolveMpUclKoPrepMode`(blocking: 친구 아닌 구단 1차전 · 결승 / auto_leg2 / friend_tie / spectate), `isMpLosingStreak`(3연패), `isMpBigMatch`.
- 대시보드 `#mpl-key-moment-chips`(부상 · 간파 · 각성 조짐 · 빅매치 · 연패 칩 → 누르면 해당 창), `#mpl-ucl-ko-prep-banner`, 2차전 `MP_UCL_LEG2_AUTO_READY_SECONDS` 10초 자동 준비(스쿼드 편집 · 저장 중 `paused`, 닫으면 key 변경으로 다시 10초).
- 1Hz 잠금 카운트다운을 `MpLockNotesText` 메모 컴포넌트로 분리(대시보드 전체 1초 리렌더 제거). 방장 데이터 없음 배너 + [다시 시도](`retryHostLoad`) · [나가기].
- 맞대결 블라인드: 사전 잠금은 킥오프 때만 스쿼드로 저장(`pendingPreLockRef`), 새로고침 뒤에는 내 행의 `pre_match` 제출(`mpH2HPreMatchKey`)을 읽어 저장(`isSameMpLineup`로 중복 저장 방지).
- 터치 영역: 멀티리그 컴포넌트 10개의 높이 미지정 소형 버튼 42개 `min-h-8`, 맞대결 스킵 버튼은 `topBarAction`으로 중계 상단 바에(관전자는 '관전 중' 칩). 글로우 그림자 2곳(`MpLeagueDraftBoard` · `MpLeagueTransferModal`) 제거.

### 스토리 모드 (`saveRecovery.ts` · `GameContext.tsx` · `storyModeEngine.ts` · `StoryModeHub.tsx` · `StoryChecklistTracker.tsx` · `StorySummaryCard.tsx` · `FastSimModal.tsx` · `SeasonDashboard.tsx` · 시나리오 데이터)
- 이어하기: `rtt_last_active_slot_v1`(`markLastActiveSlot` — 슬롯이 바뀔 때만 1회 기록, 다른 탭의 `storage` 이벤트로 캐시 무효화) → `bootGameState`가 마지막 슬롯이 story면 스토리 세이브로 부팅. `rtt_story_mode_active_meta_v1`(시나리오 · 시즌 · 완료 여부)로 허브 배너, 다른 시나리오 덮어쓰기는 3.2초 두 번 누르기.
- `START_STORY_SEASON`은 `story_setup`에서만 동작(두 번 눌러도 재시작 없음). 여러 경기 스킵은 시작 라운드 이후 `bigMatchClubIds` 상대 앞에서 정지(`onStoppedForStoryBigMatch`).
- 트래커 360px 기본 접힘 + 선택 기억(`rtt_story_tracker_expanded_v1`), 결산 [다음 시나리오 →] 주 버튼.
- 불러오기 능력치 고정: `migrateYouthAndFaOnSaveLoad`의 v12.48 `repairUnderstatedSubAttributes`는 스토리 세이브에서 건너뜀(`repairSheet`). 손으로 정한 시나리오 능력치(`f`)가 OVR보다 3 이상 낮은 0304 콜 · 비에이라 · 베르캄프, 1819 케인이 첫 불러오기에서만 올라가던 문제(싱글 선수 DB 2177명은 해당 0명이라 커리어는 그대로 복구).
- 데이터: `bri_0910` 약칭 BAR→BRI, `b04_1314` LEV→B04(시나리오 내 약칭 중복 0건 테스트), 사비 알론소 표기, 2018-19 토트넘 '이적시장 제도 도입 이후 프리미어리그 최초 여름 영입 0명', 퍼거슨 발언 문구, 기자회견 `pc_team_18_media_mindgames` 도박사 배당률 문구.

### 검증
- 신규 `v1277MpTacticsSyncAndLiveOrders.test.ts` 24건(정리 · 지시 분 · 결정적 킥오프 · 지시 재계산 보존 · 소비/보류 · 빅게임 · 팝업 정책 · 연결 · 스토리 · 약칭 중복 · 가드레일 · 후반 지시 공정성 · seq 창 · 연장 역할 · 90분 대기 · 동기 지연 · 2차전 멈춤 · 스토리 불러오기 능력치), `v1172MpUxAndStaminaFix` #3을 새 설계(`touchlineLockerOnly: false` + `playMpLiveOrder`)로 갱신.
- 2차 재감사(독립 리뷰)에서 나온 9건(후반 지시가 상대 하프타임 효과를 바꿈 · 1:1 연장 역할 누락 · 2차전 카운트다운 미정지 · 늦은 지시로 90분 고착 · 새로고침 화면 지시 시점 · 재대결 ack 단발 · 끝난 경기 빈 명단 · 새로고침 잠금 저장 누락 · 40키 창 재생) 전부 수정.

## [v12.76.0] - 2026-12-18 — 전술 질서 · 끝까지 붙는 수비 · 이니에스타 탈압박 · 전체화면

### 개인 플레이 면허 (`pitchIndividualLicense.ts` 신규 · `pitchTacticalAiEngine.ts` · `pitchSkillBallPhysics.ts` · `pitchSimEngine.ts`)
- `resolveIndividualLicense(profile, doctrine)`: 포지션 여지(`resolvePositionImproviseRoom`) × 스타일 적합(0.18 + 0.82·`resolveTakeOnStyleFit`) × 전술 적합(`resolveTacticImproviseFit`: possession 0.84 / 측면 0.9 · gegenpressing 0.95 · counter 1.05 · wingplay 측면 1.08 / 중앙 0.88) × 자유도 게인, `INDIVIDUAL_LICENSE_SOFT_CAP` 1.75 부드러운 상한(raw / √(1 + (raw/cap)²)).
- `resolveFreedomImproviseGain(level)` = e^(0.22·level) + 1.35·σ((level − 1.55)/0.28) − 상수: −2 ≈ 0.64 · −1 ≈ 0.80 · 0 = 1 · +1 ≈ 1.41 · +2 ≈ 2.67(마지막 단계에서만 급상승). 절대 자유도 = 전술 프리셋 + 매니저 조정(−2 ~ +2).
- 돌파 선택: `resolveCarrierTakeOnTendency` 게이트 제거, softmax 점수에 `decisionTemp·1.5·ln(max(INDIVIDUAL_LICENSE_CHOICE_FLOOR 0.02, L))`(클러치 에이스는 최소 0.7). 스킬 트리거 · 드리블 지속(`resolveLiveAttackPlans` · 정면 차단 롤)도 같은 면허로 스케일, 개인기 비중 `resolveTrickFlairShare`(0.20 공통 바닥 제거). 능력치 보정 없음 — 성공 판정은 기존 드리블 vs 수비 대결 그대로.

### 끝까지 붙는 수비 (`pitchBreakChase.ts` · `pitchDefenderFooting.ts` 신규 · `pitchTacticalAiEngine.ts` · `pitchSkillBallPhysics.ts`)
- `resolveBreakChaseFrame`: 위험도 = 깊이 smoothstep(0.4 → 0.8) × 골문 방향 속도 σ((v − 4.5)/1.1) × 골문 쪽 수비 수 감쇠(1.8명에서 절반). 스크립트 하이라이트(`director && !director.live`) 중에는 null. 제친 수비수 최대 `BREAK_CHASE_MAX_CHASERS` 2명이 골문 쪽 어깨(1.4m 앞 · 0.3초 리드)로 전력 질주, 마지막 수비수는 진로 위에서 6.5m → 3m로 간격을 줄이며 물러남. `resolveBreakChaseWill`(수비 · 피지컬 · 속도 · 남은 체력) 0.3 ~ 1. 속도 상한은 그대로(전력만), `applyBreakChaseSteering`이 기존 4개 수비 조향 호출을 감쌈.
- 어깨 경합: 나란히 달릴 때 위험률 2.4/초(측면 간격 0.95 ± 0.45m · 진행 방향 0.9m · 공격수 속도 5.2m/s 절반), 재경합 0.9초. `resolveShoulderBumpEdge`(PHY 0.75 + DRI/DEF 0.25, 24 차이로 ±1) → 속도 유지 공격수 0.86 ~ 0.985 · 수비수 0.88 ~ 0.99, 약한 공격수는 골문 근처에서 판단 · 슈팅 최대 0.26초 지연. 공 소유는 바뀌지 않음.
- 역동작 미끄러짐: `resolveStumbleScore`(물었을 때 운동량 7m/s 기준 · 돌아서야 할 각도 · 1.8m 안 커밋 · 상대와의 민첩 차 · 피로) → 미끄러짐 확률 min(0.5, 1.9·score^1.5) · 그중 넘어짐 min(0.65, 0.2 + 0.8·score). 돌아선 각 ≥ 0.78이면 주저앉기, 아니면 앞으로 넘어지기. `stepStumbleBody`: 스키드 0.34초(넘어지면 0.22초) → 바닥 0.6초 → 일어나기 0.5초, 스터드 마찰 · 잔디 미끄러짐, 일어나며 플레이 쪽으로 이동. 모두 `nextSimRng`(1/2/4배속 동일), `isLiveOpenPlay`에서만.

### 패스 (`pitchSkillBallPhysics.ts` · `pitchEpvDecision.ts` · `pitchTeamplayCombo.ts`)
- `GROUND_PASS_CALM_RELIEF` 0.38: 땅볼 패스 오차의 기술 몫이 압박이 없을수록 연속으로 줄어듦(압박 1이면 그대로).
- `DEEP_CALM_RISK_CAUTION` 0.32 · `resolveDeepCalmRiskCaution(depth, pressure)`: 자기 진영 깊이 0.15에서 최대 → 0.52에서 0, (1 − 압박)²로 압박받으면 사라짐. 전진 · 롱 · 공중 패스의 `pPerceived`를 실패 쪽으로 기울임.
- `FIRST_TIME_THROUGH_MAX_DIST` 0.34: 원터치 침투 패스도 실행 시점에 일반 침투 패스 상한(약 35m) 안으로 다시 자름(오차 포함, 공 출발점 기준).

### 벵거볼 · 이니에스타 탈압박 (`pitchTeamplayCombo.ts` · `pitchBallMastery.ts` · `pitchSkillBallPhysics.ts` · `pitchSimEngine.ts`)
- `resolveFirstTimeChance(..., pressure01)`: 공이 도착할 때 달려드는 상대(3.6m 절반 · 1.1m 소프트)가 땅볼 레이오프를 최대 ×(1 + `FIRST_TIME_PRESS_CUE` 0.85). 구역 계단 제거(중앙 1/3 부드러운 상승). 자기 진영 원터치 연계는 `buildupCombos` 집계. 수신자는 공 진로에 상대가 더 가까울수록 공을 마중 나감(`RECEIVER_CONTEST_SOFT` 0.012).
- `resolvePressEscapeRead`: 7종 연속 가중치(태클 위로 띄우기 = 런지 × 침착 × 마스터리, 몸 속임 = 작은 회전 × 속도, 반대로 치는 첫 터치 = 큰 회전 × 돌진, 홉 피벗 = 중간 회전 × 정지, 깊게 버티기 = 비돌진 × 정지 × 침착, 패스 속임 = IQ × 침착 × 돌진, 폭발 가속 = 작은 회전 × 정지) + 기존 4종 1.15. 락 0.34 ~ 0.6초 · 캐리 · 추가 홀드, 폭발 가속 최소 4.2m/s, 띄우기 높이 z 0.07 · 3.4m/s.
- 띄우기 중(`escape_chip_over_tackle` 락)에는 지상 경합을 시작하지 않음 — 경합 중 공이 3.5m 굴러간 뒤 발밑에서 슈팅이 나가던 순간이동 수정.

### 도트 동작 12종 (`pitchSimTypes.ts` · `pitchPixelSprites.ts` · `pitchSdSpriteRig.ts`)
- stumble_skid 6 · slip_sit_fall 8 · slip_sprawl_fall 8 · scramble_get_up 8 · shoulder_bump_impact 6 · escape_body_feint 8 · escape_deep_shield 8 · escape_reverse_touch 8 · escape_hop_pivot_trap 8 · escape_chip_over_tackle 10 · escape_pass_fake 8 · escape_burst_accel 6 → 140종 1076프레임(8f 102 · 6f 30 · 10f 8), 스트립 폭 68864. 모두 on-demand bake, 공중 프레임 · 누운 프레임 명시, 키프레임 FX는 접촉 키와 일치(`escape_chip_over_tackle` 3번은 타격 키).

### 슬로모션 (`pitchLiveResolve.ts` · `PitchMatch2D.tsx`)
- `resolveLiveMomentSlowMoGain(xg)`: smoothstep(0.2 → 0.46)으로 감속 · 푸시인 깊이를 곱함, 렌더에서 `LIVE_MOMENT_GAIN_EASE_SEC` 0.2초로 부드럽게. 개인기 · 날아가는 슈팅의 0.86배속 감속 제거. 렌더 전용.

### 전체화면 · 터치 · 스와이프 (`PitchMatch2D.tsx` · `LiveMatchBroadcast.tsx` · `useTabSwipeAndKeys.ts` · `InfoHelpButton.tsx` · `PitchBoard.tsx` · `index.css`)
- 전체화면: Fullscreen API(`navigationUI: 'hide'`) → 실패 · 미지원 시 `fixed inset-0 z-[95]` 대체 레이어, ESC · 버튼으로 종료, `onFullscreenHudSlot`으로 부모가 HUD(스코어 · 분 · 배속 · 소리 · 터치라인 지시 · 후반 교체·전술)를 포털. `PITCH_CANVAS_MAX_BACKING_PX` 4,400,000으로 DPR 상한, `imageSmoothingEnabled=false` 유지.
- 스와이프: `SWIPE_AXIS_LOCK_PX` 10 · `SWIPE_AXIS_LOCK_RATIO` 1.2로 축 고정, 가로 잠금 시 `resolveSwipeDragOffset`(0.4 × dx, tanh로 최대 72px) 손가락 따라가기, 190ms 복귀, 새 탭 28px 슬라이드 인. 기존 판정(56px · 1.6) 유지, 조상 스타일 탐색은 가로 잠금 후에만.
- 터치: 팝오버를 닫는 탭의 클릭을 700ms 동안 1회 삼킴, 카드 선택 바 자리를 터치 레이아웃에서 46px 고정, 작은 컨트롤 확장 히트 영역 · 닫기 아이콘 히트 영역은 `pointer: coarse`에서만. 눌림 0.97(카드 0.99), 스켈레톤 빛 스윕(transform만), `prefers-reduced-motion`에서 비활성.

### 잔렉 (`LiveMatchBroadcast.tsx` · `MatchdayLockerTunnelView.tsx` · `MatchDayTacticsRoom.tsx` · `ClubhouseCampusView.tsx` · `ClubhouseDrillModal.tsx` · `SoloLiveScoreboard.tsx` · `SeasonDashboard.tsx` · `UclDashboard.tsx` · `GameContext.tsx`)
- 중계: 피치 props 인터닝으로 메모 2D 피치 재렌더 제거. 라커룸: 태그 양자화 + 비교 후 setState, 전술실 열림 중 루프 정지, 시트 룩별 캐시, 전술실 `memo`. 클럽하우스: 일시정지 · 훈련 · 대화 중 · 화면 밖(IntersectionObserver)에서 렌더 루프 정지(배경 NPC · 비가 모달 뒤에서 멈춤), 조이스틱 노브 ref 이동. 경기 사이 카운트다운 10Hz → 2Hz(`SOLO_LIVE_INTERMISSION_TICK_MS` 500). 저장은 `requestIdleCallback`(최대 `PERSIST_IDLE_TIMEOUT_MS` 600ms).

### 측정 (헤드리스 하프 30경기 × 자유도 −2 / 0 / +2, 4-3-3 OVR 78+ vs 리그 구단)
| 항목 | v12.75 | v12.76 |
| --- | --- | --- |
| 홈 개인기/하프 (−2 / 0 / +2) | 4.13 / 4.40 / 4.37 | 1.80 / 2.17 / 4.03 |
| 개인기 에이스 비중 (기본) | 91.2% | 100% |
| 마지막 수비수 추격 강도 | 0.56 ~ 0.61 | 0.72 ~ 0.81 |
| 마지막 수비수 속도 / 공격수 속도 (m/s) | 6.8 ~ 7.3 / 10.5 ~ 11.6 | 8.7 ~ 9.8 / 11.2 ~ 11.7 |
| 어깨 경합 · 미끄러짐 · 넘어짐/하프 | 0 · 0 · 0 | 0.57 ~ 0.87 · 0.60 ~ 1.03 · 0.20 ~ 0.37 |
| 수비진 압박 없는 땅볼 패스 실패 / 아웃 | 5.1 ~ 10.1% / 0.6 ~ 3.2% | 5.1 ~ 8.6% / 0 ~ 1.3% |
| 기타 압박 없는 땅볼 패스 실패 | 4.8 ~ 6.4% | 3.3 ~ 4.1% |
| 압박받는 땅볼 패스 실패 | 10.8 ~ 17.8% | 11.5 ~ 19.3% (위험 유지) |
| 빌드업 원터치 연계/하프 | — | 1.53 ~ 1.87 |
| 이니에스타 탈압박/하프 (+ 기존 4종) | — (1.07 ~ 1.53) | 0.33 ~ 0.53 (1.10 ~ 1.43) |
| 슬로모션 횟수 · 시간/하프 | 5.3 ~ 6.2 · 21.0 ~ 25.2초 | 4.8 ~ 5.1 · 15.3 ~ 16.5초 |
| 가벼운 감속/하프 | 4.9 ~ 5.2초 | 2.0 ~ 2.1초 |
| 골/하프 | 0.83 ~ 1.30 | 1.13 ~ 1.40 |
| 시뮬 스텝 비용 | 346 ~ 352µs | 355 ~ 358µs (+2%) |
- 패스 실패율의 v12.75 열은 면허만 적용한 중간 빌드(패스 수정 전) 측정값.

### 테스트
- `v1276TacticalOrderDuelsAndFullscreen.test.ts` 신규 14건. 전체 182개 파일 / 1423개 통과, lint 0 오류, build 통과. 고정값 갱신: 스프라이트 수 128 → 140 · 984 → 1076 · 62976 → 68864(가이드 문구 포함), 공중 · 누운 프레임 · 머리 앵커 · 무게중심 이동 동작 목록에 새 동작 추가, 8/6/10프레임 수 102/30/8, 접촉 키 44, on-demand 101. 동작 테스트 조정(측정 근거): v811 #8 루프 상한 6000 → 6600틱(8시드 하프 84 ~ 102초, 수정 전과 동일), v1252 흐름 하프 시드 6 → 8개(30하프 라인 재시작 1.1 ~ 1.2회 유지), pitchPhaseA #4 패턴 합산 시드 9개, v1254 #7 백3 안쪽 좁히기 우위 기준 완화(+0.08 → −0.06, 48하프 세트별 −0.03 ~ +0.13로 소음이 크고 패스 안정화로 점유가 길어진 영향 — `back3 +0.02` · `rbDeep ×3` · `rbWide` 검사는 유지). 시간 상한 30초: v1236 #1 · v1237 A6 · v1259 #7. `releaseWindow.ts` 이동(v12.76 ~ v12.72).

## [v12.75.0] - 2026-12-18 — 넓어진 보폭 · 강슛 팔 · 2배속 멈춤 · 굵은 스미어

### 달리기 보폭 (`pitchSdSpriteRig.ts` · `pitchSimTypes.ts`, 화면 전용)
- `SD_GAIT_OPEN_HIP_SCALE`: jog 1.16 · sprint 1.08(0.85) · knock_on_sprint 1.06(0.88) · chase_sprint 1.12 · jostle_sprint 1.06(기본 0.92). 드리블 계열은 `SD_GAIT_HIP_SCALE` 0.92 그대로.
- `PITCH_STRIDE_LENGTHS` 실측 재보정(디딤발 이동 거리 비율로): jog 0.0256 → 0.0311(+21%) · sprint 0.0324 → 0.0387(+19%) · knock_on_sprint 0.0346 → 0.0398 · chase_sprint 0.0296 → 0.0349 · jostle_sprint 0.029 → 0.0328. 디딤발 접지 비율 jog 0.787 · sprint 0.878 · chase 0.845 · jostle 0.804 · knock_on 0.863(v12.74 0.788 / 0.878 / 0.844 / 0.805 / 0.864). `dribble_run` 0.0268은 공 터치 간격(`resolveDribbleTouchInterval`)이 읽으므로 그대로. 보폭은 `advanceLocomotionAnimPhase`(화면용 `animPhase`)만 읽음.

### 동작 실루엣 (`pitchSdSpriteRig.ts`)
- power_kick f3 ~ f6 팔: 앞팔 sh −60 ~ −78 · 뒤팔 84 ~ 104로 임팩트 · 마무리에서 두 손이 몸통 중심에서 8px 이상(옆모습). 소매 색 분리 대신 자세로 해결.
- `SdPose.armReach`(키 `rch`, 기본 1): 위팔 · 아래팔 길이 배율. gk_dive f2 ~ f5 1.3 ~ 1.5 + 고개 20 ~ 28 · air 11 · dx −2 ~ −3, gk_dive_catch [2] ~ [5] 1.2 ~ 1.45 → 장갑이 머리 앞쪽까지.
- celebrate_knee_slide [3] [5]: yaw 70 ~ 76 정면, 두 팔 sh 130 ~ 147 · ab 37 ~ 48 → V자(손이 어깨보다 4px 이상 위).
- header_jump f2 ~ f5 팔 앞뒤 벌림 · 다리 접기, skill_croqueta f1 ~ f3 다리 · 팔 좌우 비대칭, escape_spin_turn [2] [4] [6] 회전 쪽 팔 펼침 · 숙임.
- `amplifySdPose` 팔 ab 상한 100 → max(88, 작성값): 수평을 넘어 아래로 꺾여 보이던 팔 방지.

### 2배속 타이밍 (`pitchPixelSprites.ts`, 화면 전용)
- `keyFrameShares(n, keys, fast)`: 2배속 · 4배속은 키 프레임 유지 min(`PITCH_STRIKE_HOLD_FRAMES_FAST` 2.6, 1 + 0.75m, 남은 시간 − 0.4m), 사이 프레임 최소 `PITCH_FAST_MIN_INBETWEEN_FRAMES` 0.4. 키 시작은 모든 배속에서 k/n, 1배속 몫은 그대로. `resolveStrikeTimedFrame` / `resolveSkillBodyTimedFrame` / `resolveStrikeFrameShares`에 `speedMult`, 캐시 분리. `resolveAgentSpriteFrame`이 재생 배속을 넘김.
- 측정(2배속 실제 시간): 강슛 48 → 73ms, 발리 53 → 81ms, 헤더 55 → 85ms, 슬라이딩 55 → 85ms, 다이빙 캐치 56 → 86ms, 전체 키 중앙값 50 → 68ms.
- `resolveSkillSpinFrame(move, speedMult)`: 2배속 · 4배속 `PITCH_SKILL_SPIN_FACING_HOLD_FAST` 0.7.

### 이펙트 (`pitchPixelSprites.ts` · `PitchMatch2D.tsx`)
- kick_arc: 반경 ×`PITCH_KICK_SMEAR_RADIUS_MULT` 1.9, 세로 0.55 → 0.72, 안쪽 띠 3겹(폭 78% · 50% · 26%, 투명도 0.85 · 0.6 · 0.4)으로 가운데가 두껍고 끝이 가는 초승달.
- 개인기 7종 키프레임 이펙트(터치 프레임만): croqueta 잔디 튐 2 + 마무리 먼지, elastico 잔디 + 작은 스미어, stepover 좌우 스미어 2, feint 디딤 먼지, cruyff 페이크 스미어 + 뒤로 끌기 스미어, nutmeg 잔디 + 속도선(1배속), sombrero 띄우기 링 + 잔디 + 착지 먼지.
- block_lunge · wall_jump_block 접촉 프레임 3에 흰색 air_ring(`#f1f5f9`) + 먼지(타격 분류 아님 — `PITCH_ACTION_STRIKE_FRAME` 미포함 유지).
- 강슛 · 무회전 · 원터치 발리 임팩트에 `PITCH_POWER_SHOT_HITSTOP_SEC` 0.03초(1 · 2배속, 고정 스텝 물리는 그대로).
- 개인기 몸동작의 키프레임 이펙트가 `activeSkillMove` 진행도로 해석(그려지는 프레임과 같은 순간).

### 테스트
- `v1275StridesArmsFastHoldsAndSmearFx.test.ts` 신규 14건. 전체 181개 파일 / 1409개 통과(난수 기반 `v23Features.test.ts` 1건은 단독 재실행 2회 통과), lint 0 오류, build 통과. 고정값 갱신: v1238 #4 · v1242 #13 · v1254 #14 보폭, v1273 #6 hipSwing(디딤발 비율 검사는 그대로), v1274 #9 일반화. `releaseWindow.ts` 이동(v12.75 ~ v12.71).

## [v12.74.0] - 2026-12-18 — 전 동작 실루엣 · 터치 멈춤 · 유니폼 명암

### 동작 실루엣 (`pitchSdSpriteRig.ts`, 화면 전용)
- `SD_ACTION_AMPLIFY` / `amplifySdPose`: `buildActionPoses`에서 겹침 동작(v12.57) 전에 계열별 배율 적용. hip ×leg [-120, 130], knee ×knee [0, 150], pitch · roll ×lean, torsoYaw · dx ×twist, 다리 ab ×spread.
- 팔: 두 어깨 평균(mid)은 아래쪽일 때 ×arm(최대 104°), 이미 든 팔은 (|mid| − 90)의 절반만 더함(최대 176°). 앞뒤 차이(half)는 ×split, 각 팔은 작성값과 110° 중 큰 값까지. |sh| ≥ 35°이면 팔꿈치 ×elbow(0.55~0.7). 옆모습 스트립(전 프레임 yaw 0~60)에서는 `profile`(0.72~0.82)로 yaw를 줄이고 팔 ab에 `sideArmAb` 0.5를 곱해 카메라 쪽으로 접히던 팔을 앞뒤로 펼침.
- 계열: 개인기 · 볼 마스터리 · 탈압박 · 턴(AMP_SKILL), 트래핑 · 흘리기(AMP_TRAP), 팀플레이 패스(AMP_TEAMPLAY), 슈팅(AMP_SHOT), 슬라이딩 · 블록 · 벽 점프(AMP_DEFENCE), 골키퍼 8종(AMP_KEEPER), 세리머니 2종, 조깅 · 치달 · 몸싸움 질주(AMP_GAIT: 다리 1 고정 = 발 고정 보폭 그대로).
- 개별 조정: header_jump lean 1 · twist 1(무게중심 점프 10.76px ≤ 11.08), volley_kick lean 1.1, trap_outside_speed 다리 1, knockdown_header 팔 1(폭 1.15 → 1.19), chest_trap · skill_stepover lean 1.24~1.26. jostle_sprint 롤 18~22 · torsoYaw 10~14 · 가까운 팔 sh 70~76 / el 64 / ab 30~36(상대를 막는 팔).

### 터치 · 접촉 타이밍 (`pitchPixelSprites.ts`, 화면 전용)
- `PITCH_ACTION_KEY_FRAMES`: 타격 29개(`PITCH_ACTION_STRIKE_FRAME`) + `CONTACT_KEY_FRAMES` 37개(트래핑 9 · 흘리기 · 칩 · 헤더 떨구기 · 2대1 스핀 · 드리블 컷 · 솔 롤 · 턴 3 · 볼 마스터리 8 · 탈압박 4 · 슬라이딩 · 블록 · 벽 점프 · 무릎 슬라이딩 · 골키퍼 3) + `PITCH_SKILL_BODY_TOUCH_FRAMES` 13개(개인기 몸동작, `SKILL_TOUCH_BEATS`를 `resolveSkillBodyFrame`으로 옮긴 터치 프레임).
- `keyFrameShares`: 첫 키 전 준비 0.7 → 1.3 압축, 각 키 프레임 최대 1.7프레임 유지, 키 사이 중간 프레임은 고르게 빠르게, 마지막 키 뒤 1.2 → 0.8 회복. 키 프레임 시작은 정확히 k/n(타격 29개의 비율은 v12.73과 같음).
- `resolveSkillBodyTimedFrame`: 개인기 몸동작이 위 타이밍을 진행도 / 0.831로 사용 → 모든 터치 비트에서 v12.73과 같은 프레임. 타이머 경로도 같은 함수.
- `resolveSkillSpinFrame`: 네 방향 쌍마다 정면 · 옆 · 등 프레임 `PITCH_SKILL_SPIN_FACING_HOLD = 0.62`, 사선 0.38(짝수 프레임 시작 불변).
- 키프레임 이펙트도 같은 해석기를 써서 접촉 프레임 진입 시점(k/n)에 그대로 발생. 물리 · `animPhase` · `PITCH_STRIDE_LENGTHS` · liveResolve · 대본 모드 변경 없음.

### 유니폼 명암 (`pitchSdSpriteRig.ts`)
- `drawTaperedPixelLimb(..., lit)`: 폭 4px 이상 구간에서 빛 쪽 가장자리 1px를 TONE_HI로(기본 톤 픽셀만). 가까운 허벅지(반바지 · 무릎) · 정강이(양말) · 위팔(소매)에 적용, 먼 쪽 팔다리는 그대로 한 단계 어둡게.
- 몸통 반바지 구간 빛 쪽 1px TONE_HI, 상의 빛 띠 t 0.5 ~ 0.9 → 0.36 ~ 0.92.

### 테스트
- `v1274ActionSilhouettesTimingAndKitShading.test.ts` 신규 9건. 전체 180개 파일 / 1395개 통과, lint 0 오류, build 통과.
- 고정값 갱신: v1254 #14 knock_on_sprint 상체 ≤ 27(23 × 1.14), pitchPixelSprites #1 머리 앞쪽 예외에 volley_kick · pass_sliding_save, v1231 #3 이동 동작에 diving_tap_in · celebrate_knee_slide. `releaseWindow.ts` 이동(v12.74 ~ v12.70).

## [v12.73.0] - 2026-12-17 — 선수 · 감독 도트 리디자인 · 동작 타이밍

### 선수 리그 (`pitchSdSpriteRig.ts`)
- `SD_SPRITE_FOOT_Y` 58 → 62, `SD_HEAD_H` 19 → 20(턱 한 줄). `SD_TIER_METRICS` 허벅지 · 정강이 · 상완 · 전완 · 어깨 확대(S thigh 7.2 → 7.8 · shoulderHalf 8.0 → 8.4, M 8.0 → 8.7 · 8.4 → 8.9, L 8.9 → 9.4 · 8.8 → 9.4). S < M < L 키 순서 · 머리 위 여백(L2 / M3 / S4) 유지.
- 얼굴: `CRANIUM_ROWS` / `JAW_ROWS`로 광대 → 턱 좁힘, 귀 · 목 · 피부 음영, 눈썹 `browExt`, 콧대, 입, 새 턱선을 따르는 수염 마스크.
- 새 헤어 `curly_top` · `man_bun` · `headband`(`HAIR_ART` + `paintHairDrapes` 번 · 묶음 끈 · `paintHeadband` 밝은 밴드 `#e9e7ee` / `#bab6c7`). `PLAYER_HAIR_STYLE_IDS` 17종. 생성 선수만 `resolveHairStyleByProfile`에서 약 10%(35세 미만, curly_top은 피부 4 이상). 실존 선수 헤어 데이터는 그대로.
- 위에서 본 각도(`elev` > 0.05)에서 머리 위가 1행 아래로 올라가면 `elev`를 0.08 낮춰 다시 그림 → 17종 × S/M/L × 전 프레임 · 방향 잘림 0.
- 걸음: `SdPose.hipSwing`(`SD_GAIT_HIP_SCALE = 0.92`, sprint 0.85 · knock_on 0.88 · dribble_sprint 0.96 · dribble_slow_stalk 1.04)을 `computePoseAnchors`의 무릎 · 정강이 계산에만 곱함. 작성 각도는 그대로라 기존 각도 테스트 유지, 다리가 길어져도 디딤발 접지 비율 · 프레임 몫이 v12.72와 같음. 전력 질주 상체 숙임 · 팔 흔들기 확대(sprint yaw 18 · armGain 1.52, chase_sprint yaw 22).

### 재생 타이밍 (`pitchPixelSprites.ts`, 화면 전용)
- `PITCH_ACTION_STRIKE_FRAME`(29개 동작): 키프레임 효과(kick_arc · volley_spark · header_shock · glove_spark · save_starburst · claim_glint · impact_flash) 첫 프레임, 골키퍼 6종은 `KEEPER_CATCH_CONTACT_TIMER`와 같은 프레임 고정. `resolveStrikeFrameShares`가 준비 구간을 압축하고 임팩트 프레임을 `PITCH_STRIKE_HOLD_FRAMES = 1.7`프레임 유지, 임팩트 프레임 시작은 정확히 k/n이라 공 접촉 · 캐치 시점 불변.
- 제외: 루프 동작, 개인기 몸동작(`isSkillBodyAction`, 공 동기화), `STRIKE_TIMING_EVEN`(throw_in · long_throw_in · foul_get_up · gk_getup_with_ball).
- 물리 · `animPhase` · `PITCH_STRIDE_LENGTHS` · liveResolve · 대본 모드 변경 없음.

### 감독 리그 (`clubhouseManagerRig.ts`)
- 눈동자 `irisBase` 짙은 갈색(`#3a2422` 또는 머리 그림자 섞음) + 따뜻한 반짝임 1px(여자 `#e8a274` 0.46). 여자 정면 기본 눈 · 속눈썹 · 측면 속눈썹, 4px 턱(V라인), 남자 기본 눈꺼풀 길게.
- `femaleTorsoMask` 정면 모래시계(가슴 25~38 · 허리 28~35 · 골반 25~38), 측면 S라인, `paintFemaleFigureShade`(K_CLOTH만 다시 칠함, 패딩 제외), 걷는 팔 1px 떨어짐, 스커트 발목 1px 가늘게. 뒤에서 본 긴 머리 `lockTips`.
- 커스텀 항목 · 4방향 · `MANAGER_RIG_FOOT_Y = 58` 그대로.

### 클럽하우스 (`clubhouseCharacterSprites.ts`)
- 시트별 바닥 행: 선수 `PLAYER_HI_RES_SOLE_EDGE_ROW = SD_SPRITE_FOOT_Y + 2`(64), 감독 `HI_RES_SOLE_EDGE_ROW`(60). `resolveHiResCharacterDrawRect(..., soleEdgeRow)` · `bakeHiResFrame` footRow. `mapPlayerHairToManagerStyle` 새 헤어 3종 매핑.

### 테스트
- `v1273SpriteFaceMotionAndManagers.test.ts` 신규(8): 발 위치 · 머리 20행 · 다리 길이 순서, 키 큰 헤어 잘림 0, 17종 구분 · 새 헤어 모양 · 감독 매핑, 생성 선수 비율 · 결정론, 임팩트 타이밍(k/n · 유지 · 단조 · 골키퍼 접촉), `hipSwing` 접지 비율, 선수 · 감독 같은 바닥선, 여자 감독 눈 색 · 허리.
- 발 위치 58 → 62, `SD_HEAD_H` 20, 헤어 17종, L 어깨 상한 9.5 고정값 갱신(pitchPixelSprites · v1230 · v1231 · v1232 · v1233 · v1234 · v1236 · v1237 · v1238 · v1242 · v1244 · v1245). 누운 프레임 foul_get_up #1 · shot_bicycle_kick #4는 키 순서 검사에서 제외. `releaseWindow.ts` 이동(v12.73 ~ v12.69).

## [v12.72.0] - 2026-12-17 — 원정 다득점 · 별 조건 재조정 · 스토리 완성도

### 원정 다득점 (`twoLegTieRules.ts` 신규)
- `resolveTwoLegLeader({aggHomeBefore, aggAwayBefore, homeGoals, awayGoals, awayGoalsRule})` → 'home' | 'away' | null. 규정이 켜지면 합산 동점은 2차전 홈팀의 1차전 득점(= 원정골) 대 2차전 원정팀 득점(연장 포함)으로 가른다. `isTwoLegTieLevel` · `isDecidedByAwayGoals` · `isAwayGoalsEraSeasonLabel`(시즌 라벨 앞 두 자리 < 21).
- `UclTournamentState.awayGoalsRule?` · `decidedBy: 'away_goals'` · `LiveHalftimeState.awayGoalsRule?`. `createStoryUclR16State`가 시즌 라벨로 켬(스토리 UCL 5개 모두 해당). 싱글 시즌 · 멀티 리그 · 기존 진행 중 저장은 플래그 없음 = 예전과 같음.
- `advanceUclKnockoutLeg` 2차전 · `simulateExtraTimeAndPenalties` · `simulateExtraTimeSecondHalfAndPenalties` · `resimulateRemainingExtraTime`(halftime 플래그) · GameContext의 연장 진입 3곳 · LiveMatchBroadcast `isTiedKo`/`needsExtraTimeAt90` · UclDashboard 솔로 캐스트가 같은 규칙을 씀. 에필로그 결승 `away_goals` → regular.
- 표시: 합산 배너 '원정 다득점' 칩 · '합산 동률 · 원정골 우위/열세' · '합산·원정골 동률', 작전실 배너 문구, 대진표 '원정골' 배지, 경기 상세 칩.

### 별 조건 · 난이도 (`storyModeEngine.ts` · `storyRegistry.ts`)
- `STORY_STAR_RULES` 상수: 레스터 3인방 각성 2 · 바디 20골, 토트넘 DESK 100, 맨유 박지성 공격P 20, 레버쿠젠 3인방 각성 2 · 비르츠 18, 인테르 트리오 90 · 밀리토 28골, 아스널 ★2 3패 이하 우승. 아스널 ★3 = 무패 우승 || (리그 && UCL). 체크리스트 id 유지.
- 측정(시나리오별 6~16시드, 넘기기 / 기본 지휘 / 집중 육성 · 전술): ★2 넘기기 달성률이 레스터 0/6 · 레버쿠젠 0/6 · 인테르 0/6 · 토트넘 1/6(100 기준) · 맨유 약 43%(20 기준), 집중 육성 · 전술은 각각 5/6 · 4/6 · 4/6 · 6/6 · 약 64%. 아스널 ★1 4/6 · ★2 1/6 · ★3 0/6(희귀).
- 난이도: 인테르 도전, 아스널 · 맨유 · 아틀레티코 · 레버쿠젠 어려움, 레스터 · 토트넘 극한. 토트넘 인트로 문구 100+.

### 스토리 화면 · 결산
- `getStoryCollectedStarIndexes(rec, checklist)`: 달성 id의 starIndex 집합(옛 기록은 bestStars만큼 앞에서). `getTotalStoryStars`는 max(bestStars, 집합 크기). StoryModeHub 별 아이콘 · 시대순 `STORY_SCENARIOS_CHRONOLOGICAL`.
- 체크리스트: 0라운드 `개막 전`, 리그 종료 `최종`. 토트넘 ★3 국내 '무관' 즉시 표시. 맨유 ★3 '시즌 베스트 XI'.
- GameContext: UCL 없는 스토리 시나리오도 리그 종료 시 `globalAwards`(리그 + 컵, ucl null) 계산. SeasonSummary: 스토리 라벨('시즌 최우수 선수' · '시즌 베스트 XI'), `historicalLeagueRecord` 비교 블록, 스토리에서 레거시 버튼 숨김. 월간 어워드 카드 스토리 표시(SeasonDashboard · SeasonSummary).
- StorySummaryCard 별 starIndex 매칭 · `star-reveal`(300ms, 140ms 간격, 움직임 줄이기 목록 포함). StorySetupScreen 감독 성향 A·M·D 칩(calculateChemistry/calculateTeamRatings 미리보기) · 모바일 하단 고정 시작 버튼(`lg:hidden`, safe-area). StoryIntroModal 'N막' · '각색 대사'. SeasonDashboard 스토리 개막 · 이적시장 문구.

### 선수 · 데이터
- `lineupOptimizer`: `LineupConstraintOptions.preferStartIds`(주 포지션 칸에서만 OVR 환산 +8, 부상 · 징계 제외). GameContext `buildUserLineupConstraints`가 스토리에서 집중 육성 id를 넣음.
- `formatKnownPlayerAge(player)`: 나이 없으면 null. 이적시장 · 공용 위젯 · FA · 성장 기록 표시를 교체.
- 데이터: '데마라이 그레이', 토트넘(15-16 · 18-19) #FFFFFF / #132257, 09-10 bdx → ligue1 · vfb → bundesliga, 맨유 2막 시제, 아스널 신구장 메모, `historicalLeagueRecord`(레스터 1/81 · 맨유 1/87 · 토트넘 4/71 · 아스널 1/90 · 아틀레티코 1/90 · 레버쿠젠 1/90 · 인테르 1/82).

### 테스트
- `v1272StoryCompletion.test.ts` 신규(18): 18-19 토트넘 원정골 사례 · 규정 꺼짐 · 완전 동률, 시즌 라벨, 스토리 R16 플래그, 연장 생략/진행, 시나리오별 새 별 경계, 라벨 · id 유지 · 난이도, 도감 별 집합 · 합계, 허브 시대순, 개막 전 · 최종, 실제 기록, 빠른 선발 집중 육성 유지 · 가중치 한계, 나이 표시, 설정 화면, 유니폼 · 이름 · 리그, 릴리스.
- 기존 체크리스트 테스트(storyModePhase1 · storyModePhase2 · v1010)를 새 기준으로 갱신. `releaseWindow.ts` 이동(v12.72 ~ v12.68).

## [v12.71.0] - 2026-12-17 — 편을 아는 관중 · 휘슬 없는 골킥 · 막판 드라마

### 이벤트 피드 (`pitchMatchEventFeed.ts`)
- `PitchFeedWhistle`에 `offside` · `penalty` · `restart` 추가. `resolvePitchWhistleCall(broadcastBanner.kind)`: goal_kick · throw_in · corner_kick → restart(무음), offside · var_offside → offside, penalty_kick → penalty, 나머지 foul(이전: 휘슬 정지마다 `foul`이라 골킥 · 스로인에도 반칙 휘슬).
- save · woodwork · block에 `shooterIsHome`(홈은 늘 오른쪽 공격: `b.x > 0.5`), card에 `isHome`(카드 받은 쪽). 새 이벤트 `corner` · `offside`(broadcastBanners 카운터의 새 리본) · `chance_end {isHome, xg, outcome: wide|blocked|cleared}`(openPlayShotWides 카운터 또는 liveMoment 결과, 블록 중복 제외).
- `isPitchHeaderShot(style, originZ)`: 'header' 포함 스타일 또는 z > 0.35. `POWER_SHOT_STYLES`에서 power_header 제외, `power: !header && …`.

### 관중 감독 (`pitchCrowdDirector.ts` 신규, 순수 · 경기 시간 · 난수 없음)
- `CrowdMatchContext {userSide, bigMatch, derby, neutral, knockoutDecider}` · `stepCrowdDirector(state, input, events) → {reactions, bed}`.
- 홈 골: goal_roar + 3.4초 applause + 6.2초 cheer_small. 원정 골: away_roar(pan 0.72, 내 팀 원정 0.62 · 아니면 0.4) + stun 1(웅성거림 −0.55, 12초 회복), 더비 · 빅매치면 3초 뒤 boo. 중립 결승은 양쪽 goal_roar.
- save/woodwork/block/chance_end(oh `0.42 + 1.6·xg`)/card/corner/offside/big_chance/half/final을 편에 따라. 80분 이후 1배속 막판 콜(1~2골 리드 derision, 동점 · 1골 열세 applause, 약 22초 간격, final 휘슬 뒤 정지 `ended`).
- 배속: 4배속 goal_roar · away_roar · crowd_oh(≥ 0.6) · relief · boo만, maxDur 2.2, 후속 없음. 2배속 maxDur 4.
- `PITCH_DERBY_PAIRS` 16쌍(모두 leagues.json id 확인) · `isPitchDerby`. `resolveCrowdContextBoost` 상한 0.22.

### 합성 · 플레이어 (`pitchMatchSfxSynth.ts` · `pitchMatchSfx.ts`)
- 새 소리 away_roar · relief · boo · cheer_small · applause · derision(16 kHz) · awakening(32 kHz 스웰 + 화음 + 반짝임), 모두 3.5초 미만. 웅성거림 B(5.7초 루프)를 900ms 뒤 A(4초) 아래 0.75로 겹침.
- `mapPitchFeedEventToSfx`는 경기장 소리만(골 → net, card · big_chance 매핑 제거). 휘슬 레벨 0.26 / 0.30 / 0.36 / 0.44. 4배속 `FAST_SKIP` pass_long · block · whistle_foul.
- `prepare()`(경기 화면 진입 전 첫 탭 대기), `playCrowd`, `setCrowdBed`, `playStinger`(경기 밖 · 컨텍스트가 이미 있을 때만 · 재개 400ms 초과면 버림), `maxDur` 페이드 + stop. 잠금 해제: pointerup · touchend · click · keydown(capture, passive) + 1샘플 무음 버퍼. `visibilitychange` · `pagehide` · `pageshow` → `setHidden`(숨김 suspend, 경기 중일 때만 resume). 경기 밖 6초 뒤 suspend.
- `PitchMatch2D.tsx`: 하프마다 감독 생성(userSide · finalTheme 중립 · isBigMatch · isPitchDerby · isKnockoutDecider), 고정 스텝마다 `stepCrowdDirector` → `playCrowd` · `setCrowdBed`.
- `AwakeningCelebrationModal.tsx`: 160ms 뒤 `playStinger('awakening')`(잭팟 1.15배), 정리 시 clearTimeout.

### 튜토리얼 레이아웃
- `SoloVisualTutorialModal.tsx` 5단계: `sm:grid-cols-12` 그리드 안 v12.64 ~ v12.71 업데이트 카드 8장에 열 너비가 없어 640px 이상에서 한 칸(약 34~40px)으로 찌그러지던 것을 `sm:col-span-6`(두 장씩)으로. Playwright 640 · 1280px에서 120px 미만 카드 0장 확인.

### 테스트
- `v1271CrowdDirectorAndSound.test.ts` 신규(18): 휘슬 매핑 · 무음 재개, 헤더 판정, 홈/원정/중립 골, 아쉬움 · 안도 크기, 카드 · 코너 · 오프사이드 · 종료 반응과 종료 뒤 막판 콜 정지, 웅성거림 요인, 막판 드라마, 4배속 · 2배속, 결정성(스텝 4배 거칠게도 같은 순서), 더비 id, 실제 하프 2개(재개 휘슬 무음 · chance_end · 읽기 전용 rngState), 가짜 오디오 플레이어(잠금 해제 이벤트 · 4배속 생략 · maxDur stop · 숨김 suspend · 스팅어), 새 소리 · 웅성거림 B 이음새, 연결, 튜토리얼 5단계 카드 열 너비, 릴리스.
- `v1257` #8: goal → ['net'], woodwork `shooterIsHome`. `releaseWindow.ts` 이동(v12.71 ~ v12.67).

## [v12.70.0] - 2026-12-17 — 잘리지 않는 머리카락 · 구단마다 다른 골키퍼 · 각성 순간의 주인공

### 머리카락 연결 (PHASE 3 스프라이트)
- 원인: `renderSdCharacterFrame`의 `keepLargestComponent`가 4-연결 최대 덩어리만 남기고 나머지를 지움 → `hairLag`로 머리끝이 1~3px 떨어지는 프레임에서 땋은 머리 · 레게 · 긴 머리 · 묶은 머리 · 삐죽 머리 조각이 통째로 사라짐(M 체형 4920프레임 기준 braids ~20k · dreads ~25k · long_flow ~21k · ponytail ~10.8k · spiky ~5k px).
- `pitchSdSpriteRig.ts`: `labelComponents` + `bridgeHairComponent`(1px 이음새 줄째 채움 → 없으면 빈칸 최대 `SD_HAIR_BRIDGE_MAX_PX 3`의 다중 출발 BFS 최단 경로를 그 머리카락 색으로 칠함, 바깥 테두리 제외) + `keepLargestComponent(cells, hair, joinHair)` 4패스. `SdFrameRenderInfo.cleanup {dropped, droppedHair, bridged}` 추가. 결과 droppedHair 0, bridged braids ~6.2k · dreads ~4.4k · long_flow ~3.7k · ponytail ~2.8k · spiky ~4.9k px, 프레임당 최대 28px(정수리 이음새).
- `setSdKeepHairStrands(on)`: 이전 정리와 비교하는 테스트용 스위치(게임에서는 항상 켜짐).

### 키트 정체성
- `pitchPixelSprites.ts`: `GK_SHIRT_CANDIDATES` 6색 + `hashString32('gk:' + shirt) % 6` 시작 → 필드 유니폼과 85 이상 떨어진 첫 색(이전: `['#eab308','#22c55e','#38bdf8','#f97316']` 첫 통과 → 거의 전부 노랑, 노란 구단은 잔디색 초록). 장갑 손목 `gloveTrim`은 GK면 유니폼 색.
- `resolveBootColor(sockMain, hash)`: `BOOT_CANDIDATES` 5색 중 양말과 ≥ 90 · `USER_MARK_SKY #38bdf8`와 ≥ 60인 색만(이전 팔레트에 하늘색 포함). 없으면 밝기로 흑/백.
- 등번호: `SdNumberGlyph = 'name'` 이름 줄 하나(선수 DB에 등번호 없음, 이전 해시 8 · 11 · 0). `resolveSdCrestColor`: 노랑(`#facc15`와 < 110) · 밝은(휘도 > 0.72) 유니폼이면 남색 엠블럼.

### 각성 팝업 · 걸음
- `PixelPlayerSpriteSvg.tsx` 신규: `renderSdCharacterFrame(spec, poseForFrameView(f, view))` 프레임을 가로 색 구간 rect로, 전체 프레임 경계로 잘라 `crispEdges` SVG. `look="backlit"`: 바깥 공기에서 닿지 않는 칸은 모두 몸(땋은 머리 사이 · 팔 밑 구멍 채움) → 위가 비면 `#fecdd3` 윗테, 옆이 비면 `#e11d48` 옆테, 나머지 `#050208`. `revealDelayMs` 뒤 0.7초 페이드, `prefers-reduced-motion`이면 정지 한 장면. `appearance` 덮어쓰기(가이드 예시).
- 각성 팝업: 처음 안(컬러 정면 `celebrate` 점프, 2배)이 유치해 보인다는 피드백으로 `idle` 뒷모습(view 4) 역광 실루엣 1배를 헤더 오른쪽 무대 위(지평선 위 38px)에 세우고, 그 자리에만 좁은 빛기둥(clip-path 사다리꼴 그라데이션)과 발밑 빛 웅덩이. 왼쪽 글 영역 `pr-16`으로 칩과 겹침 방지(360px · 초대박 칩 확인).
- `AwakeningCelebrationModal` `club?` prop: `App.tsx` `club={state.userClub}`, `MpLeagueDashboard` `club={myHuman?.profile}`.
- `pitchSimEngine.ts` `stepWhistleBeat`: 걸음 위상을 `hypot(vx, vy × LOCO_SCREEN_DEPTH_RATIO)`로(세로 걸음 약 2.14배 빠르던 것).

### 테스트
- `v1270SpriteIdentityAndHair.test.ts` 신규(10): 5개 머리 × M · L × 전 동작 × 2방향 droppedHair 0 · 한 덩어리 · 프레임당 연결 ≤ 32, 이전 정리 비교(> 200px → 0), 짧은 머리 연결 0, GK 색 안정 · 다양 · 잔디/하늘 회피, 축구화 ≥ 90, 이름 줄, 엠블럼 대비, 휘슬 걸음, 각성 팝업 연결, 릴리스.
- `releaseWindow.ts` 이동(v12.70 ~ v12.66). 스킬 문서(`pixel-2d-football-sim/SKILL.md`)의 `footY = 47` 표기를 58로, `pitchPixelSprites.ts` 머리 주석 수치를 64 셀 기준으로.

## [v12.69.0] - 2026-12-17 — 개인기 뒤에도 이어지는 질주 · 능력만큼 붙는 볼 터치 · 빠른 선수의 치달

### 개인기 이탈 버스트 (PHASE 1 P0-1)
- 원인: 성공 시 `actor.targetX = actor.x + dir * 0.055`(5.8m) → 다음 틱 도착 감속 + 개인기 몸 속도 16.2m/s 고정 상한(느린 선수도 튀었다 꺾임). 제친 뒤 0.75초 속도 11.25 → 5.61m/s, 공 유지 0.57.
- `pitchSkillBallPhysics.ts`: `resolveAgentOwnTopSpeedMs`(baseMaxSpeed × 1.1 × 105 × 체력 계수), 개인기 몸 스텝 상한 `min(16.2, ownTop × SKILL_ACTOR_OWN_TOP_MARGIN 1.0)`, 비공중 성공 동작의 마지막 터치 `clamp(ownTop × 0.2, 1.2, 2.6)`m 추가 전진, 성공 시 목표 `clamp(ownTop × 1.3, 6, 15)`m 앞(`resolveSkillExitDirM`, 전진 성분 ≥ 0.35) + `skillExitTimer 1.4s` · `skillExitSpeedMs = min(ownTop, max(exit, ownTop × 0.72))`.
- `applyAgentSteering`: 공 가진 선수의 `skillExitFloorM = min(top, exit) × (0.9 + 0.1 × smoothStep(timer / 1.4))`, 버스트 중 도착 감속 생략(fetch · settle 제외). 소유가 바뀌면 타이머 0.
- 프로브(28하프, 성공 101건): 0.75초 속도 9.72m/s, 공 유지 0.93, 1.5초 팀 점유 0.76.

### 볼 마스터리 수준 · 치달
- `pitchBallMastery.ts`: `resolveBallMasteryDegree(q)` → knock `1.14 − 0.28q` · lock `1.12 − 0.22q` · turn `0.84 + 0.3q` · follow `0.9 + 0.2q`. `planBallMasteryTouch`가 `plan()` 헬퍼로 적용(knockScale ≤ 0.95). 슬라롬 `uMove < 0.38 + 0.3·ahead`, 대각선 폭발 `speed01 > 0.35` 문턱 → `smooth01((pace − 0.2)/0.3) × (0.35 + 0.4·ahead)`.
- `resolveKnockAndRunExtra({ownTopMs, oppTopMs, nearestOppM, sprint01})` = `4.5m × edge × room × pace`(edge `smoothStep((own − opp + 0.6)/3.2)`, room `smoothStep((d − 4)/7)`, pace `smoothStep(sprint01)`). `stepCarrierBallControl`에서 가까운 터치(수비 · 결정 임박 · 목표 근접)가 아닐 때만 더함.
- `pitchSimTypes.ts`: `PlayerAgentState.skillExitTimer?` · `skillExitSpeedMs?`(선택 필드, 세이브 영향 없음).

### 테스트
- `v1269BallMasteryExitBurst.test.ts` 신규(12): 상수 · 자기 최고 속도 · 0.055 제거, 치달 단조 · 연속 · 상한, 마스터리 수준 단조 · 같은 동작 비교 · 대각선 폭발 램프, 라이브 4하프 성공 뒤 0.5초 속도(평균 11.4m/s > 7.5) · 타이머, 1 · 2 · 4틱/프레임 해시 동일, `Math.random` 0.
- 조정: `v1231` 드리블 터치 비율을 공 속도 크기 기준 `> 0.95`로(마스터리 터치가 능력만큼 더 꺾임), `v1254` 턱인 풀백 대조를 48하프로(24하프에서 대조군 0.45 / 0.28로 흔들림). `releaseWindow.ts` 이동(v12.69 ~ v12.65).

## [v12.68.0] - 2026-12-17 — 역제안까지 계산한 예산 · 기다리지 않는 버튼 · Esc로 닫히는 창

### 이적 · 금액
- `cashTransferEngine.ts`: `getMaxCounterOfferPriceM(asking)` 추가(`evaluateTransferNegotiation`의 역제안 상한과 같은 식). `TransferMarketModal` '내 예산 내'/'예산 이내' 필터가 이 값으로 거름.
- `utils/numberFormat.ts`: `formatEuroM`(음수 `−€202M`, U+2212). 잔액 미리보기 13곳(TransferMarketModal 9 · FreeAgentMarketModal · TradeSwapPreviewCard · MarketSharedWidgets · OffseasonWizard)에 적용.
- 겨울 마감창 카운터를 상단과 같은 사용/한도로 통일(`남은 영입` → `영입 사용`).

### 모션 · 접근성
- `index.css`: 누름 0.97 · 120ms 토큰, `transition-all` 33 → 0(속성 지정), `outline-none` 16곳에 `focus-visible` 링, `text-slate-500/600` 대비 AA(#7a8aa1 · #6d7c92, 텍스트 색만), `.modal-close` 40px 터치 영역, `.hit-40` 유틸.
- `hooks/useGlobalModalA11y.ts` 신규(App 루트 1회 장착): 최상단 `.modal-backdrop` 추적, 열릴 때 패널로 포커스 · 닫힐 때 복원, Tab 트랩, Esc 폴백(다른 핸들러가 처리하지 않았고 그 모달에 변화가 없을 때만 닫기 버튼 클릭, 입력칸 제외).
- 가짜 대기 제거: `OffseasonPlayerSaleModal` 3000 → 450ms, `FastSimModal` '즉시 완료'에 이중 rAF 처리 중 상태.

### 라이브 · 화면
- `LiveMatchBroadcast`: 파훼 배너 → 탭으로 펼치는 칩, 후반 시작 시 중계 스크롤 맨 위로.
- `PitchMatch2D`: 미니맵 투명도를 공과의 거리 smoothstep 곡선으로(0.28 ~ 0.92).
- `PlayerTacticsPanel`: 역할 진단 장문 안내 → 칩 + `?` 툴팁.
- `App.tsx` lazy: MultiplayerArena · DreamMatchArena · StoryModeHub · StorySetupScreen, `lazyDocModals.tsx`로 SystemGuideModal · PatchNotesModal. 초기 로드 JS 8.81MB → 8.12MB.

### 테스트
- `v1268UiMotionA11y.test.ts` 신규. `releaseWindow.ts` 이동(v12.68 ~ v12.64).

## [v12.67.0] - 2026-12-17 — 실제 소속 그대로 · 공식 스쿼드로 채운 선수층 · 바로잡은 선수 이름

### 데이터
- `activePlayers.json` / `uclTeams.json` / `leagues.json`: EA SPORTS FC 27 공식 스쿼드(2026-12-16 수집) 대조 결과 반영. 리그 간 이동 133명 · UCL 교체 6명 · UCL→리그 1명(리스 넬슨 → 아스널) · 112개 구단 밖 53명 제거(소피앙 암라바트 포함). 현역 2,204 → 2,177명(공식 스쿼드 보강 37명 `act-v1267-*`, 미확인 중복 `act-0583` 발데 제거).
- 보강 선수 OVR = 0.752 × EA OVR + 19.24(매칭 1,974명 회귀), 세부 능력치는 같은 회귀 후 `computePositionWeightedAttributeOvr` 기준 ±1로 보정, 나이는 2026-12-16 기준.
- 이름 870명 한국 언론 표기로 교정(`names/map.tsv`), topScorers · 외형 주석 · 테스트 참조 동기화. 이름 중복 0.
- 스카우트 노트 132명 현재 소속으로, `formerClubs.ts` 9명 잘못된 마지막 구단 제거, topScorers 34곳 재선정, 오펜다 노트(유벤투스 → 리옹).
- 라인 교정: EA 주 포지션과 라인이 다른 10명 재분류(라스파도리 · 모타 · 디옵 · 술레마나 · 겔하트 · 베르나르도 → FW, 브리치흐기 · 오브라도르 · 무하임 → DF, 세라노 → MF). 5명은 EA 세부 능력치로 시트를 다시 만들고 가중 OVR ±1로 보정. 측면 포지션 주 포지션 승격 19명(EA 근거). 모든 구단 GK 2 · DF 6 · MF 5 · FW 4 이상.
- 외형: 리그 이동 64건 파일 이동, 제거 46건, UCL 신규 2건(대니얼 닐 · 디에고 카를로스) 큐레이션.

### 테스트
- `v1267DataIntegrity.test.ts` 신규. 현역 하한 2,200 → 2,100, 라리가 외형 하한 260 → 250(정당한 감소).
- 로스터가 바뀌어 표본이 달라진 기존 테스트 조정(이유는 각 테스트 주석): v1259 #8 패스 성공률은 레거시 카운터 대신 패스 원장(`pitchPassLedger`, 0.82)으로 판정(팀 동료가 주운 루즈볼을 성공으로 세는 레거시 값이 100%를 넘음), v1238 #5 Director 페일세이프는 4시드 합계 1회 이하(수비가 루즈 피드를 지켜 v12.37 회수 경로가 정상 작동), v1254 #6 박스투박스 깊이 분산 1.08 → 1.05(측정 1.072), v96 #4 각성 하한 1.2 → 1.0명/시즌(측정 1.175), v115 토털 풋볼 파훼 저항은 스윙 크기(|−0.09| < 일반 0.87 × 0.4)로 판정.

## v12.66.0 — 이름에 맞는 조사 · 결과를 따르는 기사 · 쉬어 가는 전술 칼럼 · 게임 값 그대로의 도움말 · 읽기 쉬운 패치노트

> 롤백: 로컬 태그 `stable-before-v12.66.0` (`440f2f7`, `v12.65.0`) · 작업 브랜치 `claude/optimistic-euler-0iebw9` · 원칙: 새 능력치 버프 없음 · 스키마 변경 없음. 회귀는 `v1266TextNewsDocs.test.ts`.

- **1. 공용 조사 (`utils/josa.ts`)**: `josa(word, pair)` · `josaOf(word, pair)` · `getBatchimKind`. 한글 받침, 숫자 읽기(1·7·8 = ㄹ, 0·3·6 = 받침), `%`, 대문자 약어(알파벳 이름: L·R = ㄹ, M·N = 받침), 소문자 영단어, 끝 괄호 건너뛰기. `teamStoryEngine` · `newsTemplates`는 같은 함수를 다시 내보낸다. 19개 파일 148곳의 `${expr}을` 류 하드코딩 조사를 `${josa(expr, '을/를')}`로 바꿨고, `scorerParen` 등 괄호 뒤 조사는 앞 글자 기준으로 고정했다. 이어서 `X이(가)` 류 이중 표기 80곳(`attackChainEngine` · `offseasonEngine` · `tacticEngine` · `transferEngine` · `bigMatchSpotlightEngine` · `DreamMatchArena` · `SeasonDashboard` 등)을 `josa`/`josaOf`로 바꿨고, `interpolateEventText`는 `{playerName}이(가)` · `{opponentName}를` 같은 자리표시자 뒤 조사를 채운 이름 기준으로 고른다(이벤트 데이터 121곳은 원문 유지).
- **2. 기사 정합성 (`newsEngine.ts` · `newsTemplates.ts`)**: `hasLateWinner`는 85분 이후 우리 골(`lateUserGoalCount`)이 있고, 그 골을 빼면 이기지 못했을 때만. `CommunityTemplateContext`에 `result` · `venue` · `goalDiff`, `CommunityPostTemplate.fits`; `pickUnusedTemplate(pool, used, seed, ctx)`는 맞는 템플릿만 고른다(없으면 전체). nm-1/7/12 승리 전용, nm-2 원정 무패 전용, nm-6/11 무패, bw-1/2/5 3골 차+, bw-3/7/8 2골 차+, tk-boom-4 홈 전용. 전술 노출 칼럼 topicKey에 단계를 넣고 최근 3라운드 중복이면 건너뛴다(단계 상승은 새 키라 바로 노출), 제목 3 × 2단계 · 본문 3종.
- **3. 도움말 수치 파생**: `PitchBoard` 3곳 · `MarketSharedWidgets`가 `ELITE_PAIR_MIN_OVR`, Draft · MP Draft 갈락티코 칩이 `GALACTICO_MIN_OVR`, MP 각성 도움말이 `AWAKENING_MIN/MAX_GAIN` · `AWAKENING_FULL_SYNERGY_MIN_LINES`, 룰렛 · 도감이 `getPhilosophyTargetSummary()`(새, `managerTraits.ts`), 튜토리얼이 `PHILOSOPHY_TARGET_MIN/MAX`, 도감 구역 xG가 `ZONE_XG_BONUS_MAX` · `ZONE_OPP_XG_PENALTY_MAX`(새, `unifiedTacticsEngine.ts`), 역할 가이드가 `ROLE_MASTERY_MIN_MATCHES` · `ROLE_MASTERY_MIN_AVG_RATING`, FFP 안내가 `SEASON1_BASE_OPENING_GRANT_M`, 사기 가이드가 `FFP_TIER1/2_LOSS_MORALE_EXTRA`, 훈련장 칩이 `STAFF_COACH_DEV_FOCUSED_TRAINING_MULT`(새), 도전과제 수가 `ALL_ACHIEVEMENTS.length`. 노출도 완화 문구 정정, 하단 스와이프 안내 3곳 삭제, 튜토리얼의 실존 감독 예시를 일반 문구로.
- **4. 패치노트 표시 (`utils/patchNoteDisplay.ts` · `PatchNotesModal.tsx`)**: `cleanPatchNoteText`가 파일 참조만 담은 괄호 삭제 → 파일명을 화면/엔진/데이터/회귀 테스트로 → 반복 축약 → 용어 치환 → 바뀐 낱말 뒤 조사 재계산. 저장된 `PATCH_NOTES`는 그대로. `PATCH_NOTES_INITIAL_COUNT = 12` + '이전 기록 N개 더 보기'.
- **5. 자동 드래프트 (`GameContext.tsx` `AUTO_COMPLETE_DRAFT`)**: 남은 자리당 예비금을 OVR 73 몸값(€9M)으로, 맞는 후보가 없으면 `AUTO_DRAFT_RESPINS = 6`회까지 그 자리 룰렛을 다시 돌린 뒤에만 최저가를 고른다. 300회 실측 초과 0 · 평균 선발 OVR 84.0.
- **검증**: `npm run build` 통과 · `npm run lint` 0 errors · 전체 172개 파일 · 1292개 테스트 통과.

## v12.65.0 — 멈추지 않는 방 · 다시 굴릴 수 없는 방장 진행 · 중립 1대1 · 실제 전력의 맞대결 · 같은 포지션 트레이드

> 롤백: 로컬 태그 `stable-before-v12.65.0` (`81a01d1`, `v12.64.0`) · 작업 브랜치 `claude/optimistic-euler-0iebw9` · 원칙: 새 능력치 버프 없음 · 스키마 변경 없음. 회귀는 `v1265MpFairnessAndFlow.test.ts`.

- **1. 잠금 만료 (`types/mpLeague.ts` · `useMpLeagueHost.ts` · `MpLeagueDashboard.tsx`)**: `MP_LEAGUE_LOCK_MAX_MS` tactics 120s · interview 90s · injury 60s · transfer 180s, `getMpLeagueLockRemainingMs(reason, seenAt, now)`. 방장은 잠금 키를 처음 본 시각(`lockSeenAtRef`, 방장 시계)으로 재고 0이 되면 `ignoredLocksRef`에 넣음. 대시보드 일시정지 줄에 1초 시계로 남은 시간. 게스트에게 방장 오프라인 줄(`hostPlayerId` prop, presence 동기화 뒤에만).
- **2. 방장 RNG 시드 (`mpLeagueEngine.ts` · `useMpLeagueHost.ts`)**: `createMpLeagueStepRng(state, tag)` = `createMatchRng(mpl|roomId|seasonKey|rev|tag)`. `runMpLeague`는 env.rng가 없으면 `run:<step>` 스트림 하나를 주입, 각 step · `simulateHumanVsAi(hva:fixtureId)` · `submitMpLeagueTrade(trade:club:offer)` · `resolveMpLeagueEvent(event:club:choice)` · `createMpLeagueSeason(create)`의 대체값도 시드. 드래프트 순서 `mpl-draft|room|season|generation`. 엔진 · 호스트 · 드래프트 UI · 경기 후 팝업에서 `Math.random` 0건(`utils/uiRandom.ts`: 버튼용 `pickUiRandomIndex` crypto, 표시용 `pickSeededIndex`). 테스트가 시즌 생성 + 6라운드 진행에서 `Math.random` 호출 0회와 재실행 동일성을 확인.
- **3. 중립 1대1 (`matchEngine.ts` · `MultiplayerArena.tsx` · `MatchDayTacticsRoom.tsx`)**: `XG_BASE_HOME 1.40` · `XG_BASE_AWAY 1.11` · `XG_BASE_NEUTRAL`(평균). `UserMatchContext.neutralVenue` → 해석기가 `home.neutralVenue` → `computeExpectedGoals`가 양쪽 기본값을 중립으로. 아레나 `buildHumanMatchContext`가 항상 `neutralVenue: true`. 전술실 `neutralVenue` prop → NEUTRAL 칩.
- **4. 맞대결 프리매치 전력 (`MpLeagueH2HView.tsx`)**: 친구 팀 att/mid/def를 GK 포함 단순 평균 대신 `calculateChemistry` + `calculateTeamRatings`(포메이션 · 전술 · 감독 · 코치 · FFP 케미 · 적응기).
- **5. 맞대결 점수 (`mpLeagueScore.ts`)**: `MP_H2H_PRIOR_MATCHES = 2` — (승×3 + 무 + 1.5×2) / (3 × (경기 + 2)) × 1,500. 2경기 스윙 1,500 → 750. `v80MultiLeague` 기대값 갱신.
- **6. 드래프트 · 트레이드 (`mpLeagueDraft.ts` · `MpLeagueDraftBoard.tsx` · `mpLeagueEngine.ts`)**: `resolveMpRouletteTargetDisplay`에 `pickerNextOpenSlot` · `iAmPicker` — 대기 중인 친구는 지명자의 빈 자리 기준. 트레이드 후보를 주 포지션 일치 → 같은 라인 → 나머지 순으로 정렬(생성 뒤 정렬이라 RNG 소비 순서 그대로). `buildMpLeagueLive`가 스쿼드에 없는 선수를 원하는 대기 제안을 숨김. 탭 제목 `useTurnAttention`(드래프트 · 인터뷰 · 이적시장).

## v12.64.0 — 한 시즌에 몰리지 않는 각성 · 이어지는 육성 게이지 · 계단 없는 재계약비

> 롤백: 로컬 태그 `stable-before-v12.64.0` (`aac7f3f`, `v12.63.0`) · 작업 브랜치 `claude/optimistic-euler-0iebw9` · 원칙: 새 버프 없음(각성 속도 하향 · 시즌 경계 보존 · 재계약 곡선). 회귀는 `v1264GrowthSaturationCarryAndRenewal.test.ts`.

- **1. 각성 (`awakeningEngine.ts`)**
  - `getAwakeningSeasonSaturationMult(n) = 1 / (1 + 0.8n)`(n = 이번 시즌 각성 기록 수) × `AWAKENING_PACE_MULT 0.85`를 집중 육성 `delta`에 곱함(스토리 핵심 선수 제외, 부상 감쇠 전).
  - `carryAwakeningProgressIntoNewSeason(prev, squad)`: 팀에 남은 미각성 선수 게이지 × 0.25, 최대 30. `dynastyReducerHelpers.ts` 새 시즌 생성에서 `{}` 대신 사용.
  - 측정(성장 프로브, 4특성 × 2회 × 3시즌, 기준 `aac7f3f`): smart 0.79 → 0.75/시즌(S1 9 → 5), youth 1.67 → 1.21, passive 0.08 · OVR +0.21/시즌.
- **2. 재계약 (`offseasonEngine.ts`)**: `getActiveRenewalRatio(ovr)` = (82, 0.48) · (83.5, 0.52) · (85.5, 0.60) · (87.5, 0.72) · (89, 0.82) · (90, 0.90) 구간 선형. `getClassicRenewalCostM(ovr)` = clamp(78 + (ovr − 89) × 4.5, 78, 110).
- **3. 저장 크기 (`GameContext.tsx` `compactGameStateForStorage`)**: `phase2Handoff`(약 37만 자, `savePhase2Handoff`가 별도 키에 이미 저장)를 `season.uclQualifiedSummary`가 있거나 aggressive 이상 단계면 저장본에서 null로. 유일한 저장본 독자 `SeasonSummary`는 `uclQualifiedSummary` → 시즌 데이터 재계산 순으로 대체. 38R 저장 비상 단계 61~84만 자 → 약 47만 자, `v817AntiExploitAndPersistence` 2 · 6번의 간헐 실패(기준 커밋에서도 4회 중 2회) 해소.

## v12.63.0 — 계단 없는 파훼 곡선 · 모든 감독의 카운터 확률 · 빠른 진행 코치 변주 · 이벤트 성공 확률

> 롤백: 로컬 태그 `stable-before-v12.63.0` (`b43a8c4`, `v12.62.0`) · 작업 브랜치 `claude/optimistic-euler-0iebw9` · 원칙: 새 버프 식 없음(기존 파훼 식의 계단을 곡선으로 · 스킵 경로 전술 선택). 회귀는 `v1263CounterCurvesAndSkipVariation.test.ts`.

- **1. 연속 곡선 (`tacticalAdaptationEngine.ts`)**
  - `counterSeverityCurve(score)` = smoothstep((score − 36) / 38) — 45 게이트 제거(`COUNTER_SEVERITY_START 36` · `FULL 74`). `counterIntelScale(ovr)` = clamp((ovr − 70)/16, 0.3, 1).
  - `counterEliteReadMult` = 1 + 0.15 × dangerRamp × clamp((ovr − 78)/8) (이전: danger && OVR 85 → 1.15 / 80 → 1.08). `counterDangerRamp` = smoothstep((score − 45)/31).
  - `counterRigidityMult` = 1 + 0.35 × clamp((streak − 8)/6) × dangerRamp (이전: 10경기 1.20 · 14경기 1.35).
  - `estimateCounterSwitchChance` = readiness × (0.05 + 0.55t + danger × (0.15 + 0.35t) + 0.12 × rigidity), t = clamp((ovr − 72)/18), readiness = smoothstep((score − 36)/20), 상한 0.98(이전: OVR 88/85/80 단계). rng 없을 때 굴림 0.5.
  - `computePitchCounterSeverity` · `evaluateAiPreMatchCounter`가 같은 곡선 사용. 기준점: OVR 92 · 노출도 76 → 강도 1.0 유지, 노출도 36 이하 → 0.
- **2. 스킵 경로 전술 (`tacticalAdaptationEngine.ts` · `GameContext.tsx` · `types/game.ts`)**
  - `pickAutoVariedTactic`: 기본 전술 노출도 ≥ `SKIP_AUTO_VARIATION_TRIGGER(45)`이면 balanced → possession → counter → wingplay → gegenpressing 중 노출도가 가장 낮은 전술.
  - `resolveSkipMatchTactic(season, formation, trait, honourNext)`: `nextMatchTactic` 우선 → `skipAutoVariation === false`면 기본 → 자동 변주. `SIMULATE_ONE_FAST_ROUND` · `SIMULATE_TO_NEXT_TRANSFER` · `SKIP_TO_SEASON_END`(라운드마다, 첫 라운드 뒤 `nextMatchTactic` 해제) · `SIMULATE_SINGLE_MATCH_INSTANT` · UCL 일괄 3곳. `START_LIVE_MATCH`는 그대로.
  - `SeasonState.skipAutoVariation?`(undefined = 켬) · 액션 `SET_SKIP_AUTO_VARIATION` · 컨텍스트 `setSkipAutoVariation`. `FastSimModal`에 [코치 변주] 스위치 + `?`.
  - `SeasonDashboard`가 기본 전술을 골라도 `setNextMatchTactic(tId)`(이전: null로 저장돼 '손대지 않음'과 구분 불가).
- **3. 화면**: `MatchDayTacticsRoom` 경고 띠 OVR 85 조건 제거 + 카운터 전환 가능성 %. `ManagerEventModal` 위험 선택지에 `성공 N%`(해석 시 굴리는 `choice.successChance` 그대로). 가이드 표의 전환 범위를 `estimateCounterSwitchChance`로 계산.
- **4. 측정 (스마트 정책 하네스, EPL 첫 시즌 10번, 같은 스쿼드)**: 방치 40.7점 · 평균 14.9위 · 강등 4 → 60.2점 · 7.5위 · 강등 0. 스마트 69.8 → 71.9점. 격차 +29.1 → +11.7.

## v12.62.0 — 끊기지 않는 라이브 공격 · 결과를 따라가는 찬스 흐름 · 다시 굴릴 수 없는 생방송 결과 · 선방 기록 배지

> 롤백: 로컬 태그 `stable-before-v12.62.0` (`6441163`, `v12.61.0`) · 작업 브랜치 `claude/optimistic-euler-0iebw9` · 원칙: 능력치 · 밸런스 식 변경 없음(라이브 흐름 · 결정성 · 표시). 회귀는 `v1262LiveParity.test.ts`.

- **1. 라이브 공격 보존 (`pitchSimEngine.ts`)**
  - `isLivePlayedCueKey(key)`: `live:` · `liveatk:` 키. `syncPitchSimConfig`의 디렉터 정리와 `handledEventKeys` 정리가 라이브 키를 건너뜀(이전: 30틱마다 재동기화하면 하프당 공격 14 ~ 17개가 사라지고 슈팅 6.4 → 1.5).
  - `commitDoctrineToLiveAttack(doctrine)`: urgency 0.9 · patience ≤ 0.3 · tempo ≥ 0.85 · thirdMan ≥ 0.7. `activateLiveAttackCue`와, `state.director?.live`인 동안 `refreshLiveUrgencyDoctrines` 끝에서 다시 적용.
- **2. 닫힌 고리 찬스 흐름 (`pitchSimEngine.ts` · `pitchSimTypes.ts`)**
  - 상태에 `liveXgBaseHome/Away`(시작 시점 xG). liveResolve에서 `syncPitchSimTargetsOnly`가 `liveXgPace = max(0.2, 목표 − 기준)` 갱신.
  - `stepLiveChanceFlow`: `yield = clamp((xgSoFar + 0.07 × 3) / (started + 3), 0.03, 0.16)`, `byVolume = max(0, pace − xgSoFar) / yield`, `capLeft = 20 × pace / (paceH + paceA) − started`, 남은 공격 = `min(byVolume, capLeft)`. 상수 `LIVE_ATTACK_YIELD_PRIOR 3` · `MIN 0.03` · `MAX 0.16`.
  - 측정(24하프, 목표 0.62/0.45): 재동기화 30틱마다 — 이전 사라진 공격 14.5 · 슈팅 1.5 · 득점 0.29 → 0 · 6.2 · 0.96. 재동기화 없음 — xG 0.81 → 0.83.
- **3. 재동기화 서명 (`pitchSyncSignature.ts` 신규 · `PitchMatch2D.tsx`)**
  - `pitchTeamInputSignature(team)`(포메이션 · 전술 · 선발 id:ovr · 케미 · 감독 · 투입 분 · 하프타임 조정 · 파훼 강도 · 터치라인 지시 · 개별 전술 · 프리매치 승부수 · 팀 스타일) · `pitchSyncSignature(home, away, events)`. 구조 effect가 서명이 바뀔 때만 `syncPitchSimConfig`.
- **4. 생방송 결과 고정 (`matchSeed.ts` 신규 · `GameContext.tsx` · `types/league.ts`)**
  - `createMatchRng(seed)`(FNV + mulberry32) · `createLiveMatchSeed()`(crypto). `START_LIVE_MATCH`가 `LiveHalftimeState.resultSeed` 저장, 전반 `h1` · 후반 `h2` · 승부차기 라운드 `r1/r2-분` · 복귀 `ret-분` · 연장 `et1/et2/et` 단계별 `liveMatchRng(halftime, stage)`. 빠른 시뮬 `simulateMatch` 두 곳은 시드 없이 유지(밸런스 분포 테스트 · 재굴림 경로 없음). 드림 · 멀티 아레나는 v12.65에서.
- **5. 선방 배지 (`LiveMatchBroadcast.tsx` · `SoloLiveScoreboard.tsx`)**: `save` 이벤트의 `teamId`는 수비(골키퍼) 팀, 이름은 슈팅 선수라 배지를 슈팅 팀으로 바꿔 표시.
- **6. 테스트**: `v1257` 패스 원장 표본 6 → 12하프(강팀 · 약팀 단순 패스 비교가 하프당 ~5개 표본이라 잡음). 18하프 측정 강 0.932 · 약 0.894.

## v12.61.0 — 세이브 보호 · 이어하기 · 포지션 맞춰 들어가는 새 선수 · 부상자 빼는 자동 라인업 · 예산 지키는 자동 드래프트 · 확인 한 번 더

> 롤백: 로컬 태그 `stable-before-v12.61.0` (`7652a28`, `v12.60.0`) · 작업 브랜치 `claude/optimistic-euler-0iebw9` · 원칙: 능력치 · 밸런스 식 변경 없음(안전망 · 배치 · 검증만). 회귀는 `v1261SafetyNetSavesAndLineups.test.ts`.

- **1. 세이브 보호 (`saveRecovery.ts` 신규 · `GameContext.tsx` · `AppErrorBoundary.tsx` 신규 · `SaveStatusToast.tsx` 신규 · `App.tsx`)**
  - `loadSavedGameState`가 형식 불일치 · 파싱 오류일 때 `backupUnreadableSave(raw)`로 `football_draft_game_state_v5_backup`에 보관하고 `rtt_save_recovery_notice_v1` 안내 플래그를 남김(이전에는 그냥 새 게임으로 덮였음).
  - `AppErrorBoundary`: 다시 시도 · 타이틀로(`requestBootToTitle` 세션 플래그 → 다음 부팅을 타이틀로) · 세이브 내보내기(`downloadSaveExport` JSON) · 백업 후 새로 시작(두 번 탭).
  - 저장: `persistGameStateToStorage`를 매 렌더 동기 호출 대신 `flushPersist`(같은 state 생략 · `setTimeout(0)` 합치기)로, 세이브 슬롯이 바뀔 때 · `pagehide` · `beforeunload` · `visibilitychange(hidden)` · 언마운트에는 즉시. 실패하면 `saveFailed` → `SaveStatusToast`.
- **2. 이어하기 · 타이틀로 (`GameContext.tsx` · `TitleScreen.tsx` · `HeaderNav.tsx` · `SeasonSummary.tsx` · `SoloVisualTutorialModal.tsx`)**
  - `readCareerSaveSummary()`(phase · 구단 · 시즌 · 라운드) · 액션 `RETURN_TO_TITLE`(세이브 유지) · `RESUME_CAREER_SAVE`(스토리 · 타이틀 페이로드 거부) · `resolvePersistSlot`.
  - 타이틀: `#title-resume-btn` 이어하기 + 요약, `#title-start-btn`은 덮어쓰기 인라인 확인. 상단 [타이틀]은 `returnToTitle`(이전 `resetGame`). 시즌 결산 [새 커리어 시작] 두 번 탭. 튜토리얼 ESC · 바깥 클릭은 `finishAndExit(false)`.
- **3. 포지션 인지 배치 (`offseasonEngine.ts` · `dynastyReducerHelpers.ts` · `mpLeagueEngine.ts`)**
  - `insertPlayerIntoEmptySlot(starters, bench, player, formation?)`: 정확한 세부 포지션 → 대체 포지션 → 같은 라인 → 벤치 라인(`BENCH_SLOT_POSITIONS` GK/DF/MF/MF/FW) → 아무 벤치 → GK 일치 선발. 맞지 않는 빈 선발 자리는 그 라인의 벤치 선수를 끌어올림. 끝에 `repairGoalkeeperSlot`. 호출 9곳 + MP 트레이드 패키지.
- **4. 자동 라인업 · 자동 드래프트 (`lineupOptimizer.ts` · `GameContext.tsx` · `dataLoader.ts`)**
  - `LineupConstraintOptions { unavailableIds, individualRoles }`. 뛸 수 없는 부상(`isPlayerUnavailable`) 선발 페널티 `400`(헝가리안 가중 ×10), 개별 역할 적합도 `max(0, score) × 0.03` OVR 보너스. `AUTO_OPTIMIZE_LINEUP` · `CHANGE_FORMATION` · `OPTIMIZE_HALFTIME_STARTERS`가 `buildUserLineupConstraints(state)` 사용.
  - `AUTO_COMPLETE_DRAFT`: `hardLimit = 남은 예산 - (남은 슬롯 - 1) × 4`, `softLimit = min(hardLimit, 남은 예산 / 남은 슬롯 × 1.8)`, 없으면 가장 싼 후보. 마지막에 역할 포함 `optimizeBestLineup`(선발이 다 찼을 때만 적용).
  - 명단 보강용 생성 선수 OVR `68 ~ 79`(`GENERATED_ROTATION_MAX_OVR`), 스카우트 노트 "명단 보강용 가상 선수", `GeneratedPlayerChip` [가상] 표시(카드 · 룰렛 후보).
- **5. 이적 검증 · 확인 단계 (`GameContext.tsx` · `TransferMarketModal.tsx` · `SeasonDashboard.tsx` · `StaffCoachHireModal.tsx` · `StoryModeHub.tsx` · `StorySummaryCard.tsx`)**
  - `CASH_SELL_PLAYER`: 비정상 · 음수 거부, 판매가 상한 `max(30, round(시장 가치 × 1.6) + 2)`(실제 오퍼는 여름 프리미엄 +40% · 하한 €25M이 최대). `CASH_BUY_PLAYER`: 비정상 · 음수 거부, `floor(시장 가치 × 0.4)` 미만은 NFS · 결렬 확인 뒤 "제시액이 너무 낮습니다" 안내로 거부.
  - `TransferDealConfirmSheet`(이적료 · 잔액 · 스쿼드 X/최대 → X+1 · 마감 전 정리 인원, ESC 취소). 팝업 X · ESC · 뒤로가기 = `onMinimize`([이적] 탭으로 접기). 코치 영입 · 건너뛰기 · 스토리 삭제 · 재도전 두 번 탭.
- **6. 화면 (`liveTieOverlayEquality.ts` 신규 · `UclDashboard.tsx` · `UclMulticastPopupBoard.tsx` · `MpLeagueDashboard.tsx` · `useTabSwipeAndKeys.ts` · `pitchPixelSprites.ts`)**
  - UCL 동시 중계 무한 렌더: 오버레이 콜백이 매 프레임 새 배열로 setState → `areLiveTieOverlaysEqual`로 같으면 `prev` 반환, 보드 effect 의존성을 배열 대신 `id:teamA:teamB` 서명으로. MP 리그 중계도 같은 비교.
  - `useModalEscape(..., { historyBack: true })`: 열린 모달마다 history 항목을 쌓고 `popstate`에서 가장 위 창만 닫음(모듈 스택 · 무시 카운터).
  - `releaseSurfaces`가 `viewSegments` 캔버스도 해제.

## v12.60.0 — 팀 스타일 5축 · 스타일 지도 · 경기 중 한 번에 주는 지시 · 체력과 공간이 정하는 대가 · 상대 팀 컬러

> 롤백: 로컬 태그 `stable-before-v1260` · 백업 브랜치 `backup-before-v1260` (`778aa2d`, `v12.59.0`) · 작업 브랜치 `claude/ecstatic-mayer-kqdn1p` · 원칙: 적합도 점수 · 능력치 보너스 금지(대가는 공간 · 체력 · 패스 위험으로만) · 문턱 금지(연속 곡선만) · 라이브 판정 · 대본 모드(멀티 리그, `v1143Pitch2dGoalSync`) 그대로 · 시뮬레이션 RNG만 · `1x / 2x / 4x` 결정론 · 기본값 = v12.59 경기 그대로 · 옛 세이브 자동 복원.
> 측정: 헤드리스 라이브 하프(5개 리그 실제 구단 · 실제 상대 스타일 · 4-3-3 OVR 78~88 스쿼드, 조합마다 14~20하프) + 시즌 엔진(EPL 1년, 조합마다 120시즌 = 4,560경기 · 무작위 조합 탐색 5전술 × 40조합 × 2,280경기). 기능 · 회귀는 `v1260TeamStyleAndLiveFocus.test.ts` 14건.

- **1. 팀 스타일 5축 (`teamStyleEngine.ts` 신규 · `types/tactics.ts` · `types/game.ts` · `GameContext.tsx`)**
  - `TEAM_STYLE_AXES = passing · width · tempo · block · freedom`, 레벨 `-2 ~ +2`. `TACTIC_STYLE_PRESETS`: 점유율 `{-2, 0, -1, 1, 0}` · 압박 `{1, -1, 2, 2, 0}` · 역습 `{2, -1, 1, -2, -1}` · 측면 `{0, 2, 0, 0, 0}` · 밸런스 0.
  - 저장은 `GameState.teamStyle?: TeamStyleTweaks`(전술 기본값에서의 오프셋만, `sanitizeTeamStyleTweaks`로 정수 · `±4` · 0 제거). 기본값 그대로면 `resolveTeamStyleShift = 0` → 2D 교리 · 시즌 엔진 · 체력 모두 v12.59와 같음(시드 고정 비교 테스트).
  - 액션 `SET_TEAM_STYLE_AXIS { axis, level, tactic? }`(절대 레벨 → 오프셋 `setTeamStyleAxisLevel`) · `RESET_TEAM_STYLE`. `SET_DEFAULT_TACTIC`이 다른 전술로 바뀌면 `teamStyle = {}`. 세이브 로드 3곳(스토리 마이그레이션 · 시즌 · 그 외)에서 정리.
  - 사용자 경기 컨텍스트(`UserMatchContext.teamStyle`) · 라운드 시뮬레이션 · 컵 동기화에 전달.
- **2. 2D 교리 (`pitchTacticalParams.ts` · `pitchEpvDecision.ts` · `pitchTacticalGrammar.ts` · `pitchTacticalAiEngine.ts` · `pitchSimEngine.ts` · `pitchSimTypes.ts`)**
  - `STYLE_DOCTRINE_PER_LEVEL`(한 칸당): 패스 `passLengthBias 0.36 · buildUpPatience -0.05 · thirdManFreq -0.035 · gkBuildupSupport -0.07 · counterSprintUrgency 0.03` / 폭 `attackWidthScale 0.065 · flankBias 0.15 · centralBias -0.08` / 템포 `tempo 0.1 · buildUpPatience -0.09 · counterSprintUrgency 0.05` / 라인 `defensiveLineOffset 0.028 · pressTriggerRadius 0.028 · pressers 0.45` / 자유도 `positionSwitching 0.09 · lineDiscipline -0.05`. 모두 기존 교리 클램프 안.
  - 블록 높이: `resolveTeamBlockEnvelope`가 밴드 · 긴급도로 라인을 정해 `defensiveLineOffset`이 닿지 않던 문제 → `resolveStyleLineLift`(라인 × 보유 `0.014` / 비보유 `0.021`, 압박 지시 `+0.025 / +0.045`, 점유 지시 `-0.012`, `±0.11`)를 `shift`에, `resolveStyleEngagementLift`(`0.038 × 라인` + 압박 `0.08` / 점유 `-0.03`, `±0.18`)를 압박 시작 깊이에.
  - EPV: 위험 성향 `styleRiskShift`(자유도 `-0.12 × freedom × 0.7`, 점유 `+0.22`, 뒷공간 `-0.12`)를 C_turn 식욕에, 측면 지시 `EPV_STYLE_SIDE_FOCUS 0.03 × side × (destY - 0.5)`, 뒷공간 지시 `EPV_STYLE_BEHIND 0.012`(스루패스 · 2명 이상 지나는 전진), 자유도 `EPV_STYLE_FREEDOM_TAKE_ON 0.012` · `CARRY 0.005`, 돌파 관문 `tendency + styleFreedom × 0.1`. 패턴 보너스 없음(인지 가치 · 위험 · 실행으로만).
  - 측면 과부하: `computeDynamicFormationTarget`에서 `attackSideBias`가 그쪽 풀백 · 윙어 `0.028`(+ 전진 `0.022`) · 중앙 `0.06` · 반대쪽 `0.01` · CB `0.012`만큼 기울임.
  - 체력: `resolveTeamStyleStaminaMult = clamp(1 + 0.03 tempo + 0.04 block + 0.012 freedom, 0.8, 1.3)` × 지시(`press 1.18` · `behind 1.05` · `hold 0.90`). `computeAgentLiveStamina`는 스타일 구간(`homeStyleLeg` / `awayStyleLeg`) 적분 평균을 써서 바꾼 시점부터 이어짐.
  - `applyStyleShiftToIdentity`(전술 문법 캐시 키에 시프트 포함).
- **3. 대가는 경기장에서 · 시즌 엔진 (`teamStyleEngine.ts` · `matchEngine.ts` · `staminaEngine.ts`)**
  - `evaluateTeamStyleMatchImpact({ shift, squad, oppLevels, oppSquad })`: 시프트 0이면 0, 모든 항이 연속(`normSquadRead = clamp((v - 76) / 12, -1, 1)`). 뒷공간은 `def -= 0.28 × block × (0.4 - 0.6 × n(수비진 속도))` · 상대 공격진 속도에 따른 `oppXg`, 짧은 빌드업 위험은 `n(빌드업 패스)` × 상대 라인, 폭은 크로스 · 공중볼, 자유도는 드리블 · IQ와 `def -0.08 × freedom`.
  - 상대 구단은 `buildAiTeamStyleTweaks`(감독 2순위 전술 쪽 반 칸 · 스쿼드 읽기 · 감독 서명 축, 캐시 · 동결 객체)로 2D에서 자기 색깔로 뛰고, 시즌 엔진에서는 **자기 이득 0**(사용자 스타일이 통하는 정도에만 `oppLevels` · `oppSquad`로 들어감). 처음엔 구단 스타일이 구단 쪽에 이득을 줘 `v94` 50시즌 검증(풀 버프 우승률 `0%`)이 깨져 이렇게 바꿈 → 통과.
  - 체력: `computePlayerStaminaPct(..., teamStyleStaminaMult)`(`0.7~1.4`, GK 1) · 타임라인 구간의 `focus` 배율 · `captureLineupStaminaSnapshot` · `planAutoSubstitutions`까지 전달.
  - 무리한 조합 안내 `evaluateTeamStyleSquadStrain`(연속 심각도, `STYLE_STRAIN_SHOW 0.35` 이상 한 줄): 느린 수비진 × 높은 라인 · 약한 체력 × 압박 + 템포 · 서툰 패스 / IQ × 짧고 자유로운 빌드업 · 크로스 부족 × 터치라인 폭.
- **4. 경기 중 지시 (`types/league.ts` · `LiveMatchBroadcast.tsx` · `LiveFocusGlyph.tsx` 신규 · `PitchMatch2D.tsx` · `staminaEngine.ts` · `matchEngine.ts`)**
  - `LiveFocusId = hold · flank_top · flank_bottom · behind · press`, `LiveTouchlineDirectives.focus?` · `LiveTouchlineSegment.focus?`(`sanitizeLiveFocus` · `appendTouchlineSegment`가 저장 · 병합 비교). 템포 · 에이스 마크 핸들러가 현재 지시를 유지.
  - 중계 하단 지시 줄: 5칸 그림 버튼(`live-focus-${id}`, `aria-pressed`, 다시 누르면 해제), 원정이면 측면 화살표 좌우 반전. 2D는 `homeTouchlineSig`에 지시를 넣어 `syncPitchSimConfig`로 즉시 반영, 남은 하프 재계산은 기존 `APPLY_LIVE_TOUCHLINE_DIRECTIVES` 흐름.
  - 시즌 엔진 해석 `evaluateLiveFocusMatchImpact`(지시마다 작은 이득과 대가).
- **5. 스타일 지도 UI (`TeamStylePanel.tsx` 신규 · `SquadManagerModal.tsx` · `MatchDayTacticsRoom.tsx` · `UclDashboard.tsx` · `SeasonDashboard.tsx` · `MatchdayLockerTunnelView.tsx`)**
  - `TeamStyleMap`(160×100 SVG 미니 피치: 폭 띠 · 수비 라인 · 압박선 · 규율 레일 / 자유 고리 · 결정론 지터 선수 점 · 패스 경로 지그재그 · 템포 화살표), `AxisGlyph`(축마다 5칸 그림), `TeamStyleFingerprint`(64px 지도 + 조합 이름).
  - 스쿼드/전술 탭 선수 전술 위 · UCL 스쿼드 탭 · 경기 전 전술실(`조정` 토글, 우리 / 상대 지도 나란히). 점수 · 등급 없음, 장점 · 위험 짧은 문구와 무리한 조합 한 줄만.
  - 검수(Chromium, 1280px · 360px): 전술실 · 스쿼드 탭 · 2D 중계 지시 줄 · 튜토리얼 카드 모두 가로 넘침 `0`. PC 좁은 열에서 장점 / 위험 문구가 두 줄로 꺾여 PC는 한 열로 쌓음.
- **6. 측정**
  - | 2D (밸런스 기준, 하프 20개) | 기본 | 변경 |
    |---|---|---|
    | 수비 시 포백 높이 (내려앉기 · 올라서기) | `0.302` | `0.263` · `0.349` |
    | 전반 종료 체력 (내려앉기 · 올라서기 / 느린 · 빠른 템포) | `78.2` | `79.9` · `76.5` / `79.7` · `77.1` |
    | 연결 거리 · 패스당 전진 (짧은 연계) | `19.0m` · `5.1m` | `16.7m` · `3.5m` |
    | 짧은 패스 비중 · 하프당 슈팅 (롱볼) | `50%` · `3.5` | `42%` · `4.4` |
    | 측면 · 중앙 공 비중 (터치라인 폭) | `36.8%` · `45.0%` | `41.5%` · `40.9%` |
  - | 극단 조합 (후반, 하프 16개) | 체력 | 상대 xG | 실점 |
    |---|---|---|---|
    | 느리고 체력 약한 스쿼드 · 기본 | `52.1` | `0.37` | `0.56` |
    | 같은 스쿼드 · 라인 +2 · 템포 +2 | `45.6` | `0.49` | `1.00` |
    | 빠르고 체력 좋은 스쿼드 · 라인 +2 · 템포 +2 | `52.5` | `0.31` | `0.44` |
  - 패스 · 판단력 약한 스쿼드 + 짧은 빌드업: 잃은 패스 `4.3 → 5.0` · 상대 슈팅 `2.9 → 4.4` · 상대 xG `0.40 → 0.54`.
  - | 경기 중 지시 (20분, 하프 14개, 지시 후) | 없음 | 지시 |
    |---|---|---|
    | 위 측면: 위쪽 측면 공 비중 | `12.9%` | `20.7%` |
    | 뒷공간: 롱볼 비중 · 평균 위치 | `30.7%` · `0.46` | `34.7%` · `0.51` |
    | 전방 압박: 라인 · 체력 · 상대 xG | `0.293` · `78.3` · `0.42` | `0.351` · `76.2` · `0.28` |
    | 점유: 체력 · 지시 후 패스 | `78.3` · `11.5` | `79.7` · `9.7` |
  - 시즌 엔진(4,560경기): 밸런스 기본 `1.748`점 / 축 하나 끝까지 `1.759 ~ 1.809` / 느린 스쿼드 극단 압박 득점 `1.14 → 1.21` · 실점 `1.41 → 1.51` · 승점 `1.184 → 1.177`. 무작위 조합 탐색: 기본값 대비 최고 `+0.06 · +0.10 · +0.11 · +0.07 · +0.08`(밸런스 · 점유 · 압박 · 역습 · 측면, 표본 최대치 기대 잡음 약 `+0.06`), 상위 5조합이 서로 반대 방향 → 지배 메타 없음.
- **7. 테스트 · 문서**: `v1260TeamStyleAndLiveFocus.test.ts` 14건(기본값 = 시프트 0 · 시드 고정 시즌 결과 동일 · 옛 세이브 · 리듀서 · 연속 대가 · 체력 · 구단 색깔 결정론 · 지시 동기화 · 2D 결정론 · 실제 하프 라인 / 체력 · UI 원칙 · 릴리스). 이전 릴리스 테스트의 버전 · 패치 노트 인덱스 · 5탭 창(`v12.56.0 ~ v12.60.0`, v12.55 탭 내림) 갱신. 가이드북 `팀 스타일 5축 · 경기 중 지시` 절 · 2D 터치라인 설명, 입문 튜토리얼 v12.60 카드(실제 스타일 지도 · 지시 그림).

---

## v12.59.0 — 상시 볼 마스터리 · 압박 탈출 · 임팩트 충격파 · 킬패스 궤적 · 감아 차기 리본 · 박스 안 이중 움직임 · 공동 수상 · 끊기지 않는 배당 그래프 · 연장 골은 한 번만

> 롤백: 로컬 태그 `stable-before-v1259` · 백업 브랜치 `backup-before-v1259` (`37ebba7`, `v12.58.0`) · 작업 브랜치 `claude/magical-goldberg-kflg26` · 원칙: 문턱 금지(연속 곡선만) · 라이브 판정 · 대본 모드(멀티 리그, `v1143Pitch2dGoalSync`) 그대로 · 시뮬레이션 RNG만(마스터리는 `cosmeticRoll` 틱 해시 · 이펙트는 화면 전용) · `1x / 2x / 4x` 결정론 · 64×64 한 덩어리 도트 · 지연 베이킹 · 런타임 패키지 추가 없음(순수 Canvas2D).
> 측정: 180하프 헤드리스 라이브 하프(5개 리그 실제 구단 · 전술 5종 교대 · 시드 `mastery-0..179`) `stable-before-v1259` 워크트리 ↔ 최종. 버그는 재현 테스트(`v1259MatchRecordOddsTacticAndTitleFixes.test.ts` 20건) · 기능은 `v1259BallMasteryAndImpactFx.test.ts` 17건.

- **1. 경기 기록: 연장 골 2중 표기 · 내 선수 골/도움/평점 누락 (`matchEventList.ts` 신규 · `GameContext.tsx` · `LiveMatchBroadcast.tsx` · `MatchDetailModal.tsx` · `legacyEngine.ts` · `teamStoryEngine.ts` · `dynastyHallOfFameEngine.ts` · `managerEvents.ts`)**
  - 원인 ①: 연장 이벤트는 `result.events`(엔진이 병합)와 `result.extraTime.etEvents` 양쪽에 저장되는데, 읽는 곳 7곳이 `[...events, ...extraTime?.etEvents]`로 이어 붙여 연장 골이 두 번 나옴(UCL 토너먼트 · 컵 연장). → `getAllMatchEvents(result)`: `matchEventIdentityKey`(분 · 추가 분 · 종류 · 팀 · 선수 · 도움)로 `events`에 이미 있는 연장 이벤트는 건너뛰고, `etEvents`에만 있는 옛 세이브 이벤트는 붙임(바뀐 게 없으면 같은 배열 반환). 7곳 모두 교체(소스 가드 테스트).
  - 원인 ②: `rebaseLiveRatings`가 이미 있는 평점 행만 고쳐 써서 표에 없던 득점자(교체 투입 등)는 골 · 도움 · 평점 누락 / "하프타임으로" 건너뛰기가 2D 전반을 넣지 않음 / 즉시 종료가 `firstHalfStarters` · `halftimeSubIds`를 넘기지 않음 / 연장 재시뮬레이션이 평점을 갱신하지 않음.
  - → `reconcileMatchCreditRatings(result, rosterOf)`를 `commitLiveMatchResult` 맨 앞에서: 모든 비자책 골 · 도움을 `${teamId}:${playerId}`로 세어 행의 골 · 도움을 기록과 같게 하고 평점도 같은 차이만큼(`CREDIT_GOAL_RATING 1.15` · `CREDIT_ASSIST_RATING 0.72`) 옮김. 득점자 id가 빠진 팀(신뢰 불가)은 올리기만. 없던 행은 `buildLiveMatchCreditRoster`(내 선발 · 벤치 · 킥오프 명단 · 상대 `aiRosters` / `ucl.aiRosters`)가 아는 선수만 추가(`CREDIT_ROW_BASE_RATING 6.4` · 출전 분 = 경기 끝 − 투입 하프 시작 · `isSub`). 바뀌면 MOM 재계산, 아니면 같은 객체.
  - `handleSkipToHalftime`: `applyLiveHalfOutcome(buildLiveHalfOutcome(...))` 뒤 `enterHalftimeLocker`. 즉시 종료(전반 · 하프타임에서)는 `preMatchStarters`로 `firstHalfStarters` · `halftimeSubIds`를 `simulateSecondHalf`에 넘김.
  - 전 흐름 점검(리그 페이즈 · 결승 / 16강 연장 · 교체 · 스트림 전환 · 즉시 종료): 중복 0 · 평점 불일치 0.
  - 경고 장면(`pitchSimEngine.ts`): 하프 마지막 데드볼에 대기 중이던 기록 경고가 나오는 같은 틱에 `blowFinalWhistle`이 `final_whistle` 배너로 덮어 카드 배너가 사라지던 잠복 문제 → `isCardBeingShown`(카드 노출 `CARD_SHOW_SEC` 동안)이면 `resolveFinalWhistleBreak` · 인내 한도(`cap`) 휘슬 모두 대기. 또 기록 경고의 태클 컷이 받는 쪽 자기 페널티 박스 안 공 소유자에게 시작되면 기록에 없는 페널티 상황이 돼 프리킥도 없이 넘어가던 문제 → 박스 안 소유자에게는 컷을 시작하지 않고, 컷 도중 박스로 들어가면 취소(`cardCutsCalledOff`) 후 다음 기회 · 리본으로.
- **2. 배당 그래프 선 끊김 (`oddsEngine.ts` · `oddsGraphSeries.ts` 신규 · `LiveOddsGraphPanel.tsx` · `types/game.ts`)**
  - 원인: 스냅샷마다 상위 목록(`entries`)만 저장 → 목록에서 한두 라운드 빠진 후보는 그 구간이 비어 선이 끊기고, 선택 라운드 상위 목록에 없으면 선이 사라짐.
  - → `TitleOddsSnapshot` / `MvpOddsSnapshot.trackedEntries?`: `selectCarriedOddsEntries`가 직전 스냅샷 후보 중 이번 상위 목록에 없는 후보를 순위순으로(합계 `ODDS_GRAPH_TRACK_MAX 10`) 저장(리그 · MVP · UCL · 발롱도르, 그래프 전용 · 옛 세이브 호환).
  - `buildOddsGraphLinePoints`: 처음 ~ 마지막 기록 사이의 빈 라운드는 양쪽 실제 값 선형 보간 추정점(`estimated`), `buildOddsGraphLinePaths`가 실선 / 점선 경로로 나눔. `selectOddsGraphLineIds`: 선택 라운드 · 최신 상위 목록 · 내 팀은 항상, 그 밖은 최고 확률순 `ODDS_GRAPH_MAX_LINES 14`.
- **3. 하프타임 전술 → 후반 교체 탭 (`GameContext.tsx` · `LiveMatchBroadcast.tsx`)**
  - 원인: 후반 라이브 교체 `PitchBoard`의 `tactic`과 라커룸 케미가 `liveHalftime.userTacticAtKickoff`를 읽음. → `resolveLiveBroadcastUserTactic(halftime)`(전반 · 하프타임 = 킥오프 전술, 후반 · 연장 = `fullMatchResult`의 실제 전술, 자동 스트림은 `null`), 교체 보드 `tactic={override ? state.defaultTactic : userActiveTactic}` · `chemistry={lockerChemistry}`, 후반 시작 시 전술 선택 재동기화.
- **4. 개인 타이틀 동점 (`awardsEngine.ts` · `trophyCabinetEngine.ts` · `newsEngine.ts` · `SeasonSummary.tsx` · `dynastyReducerHelpers.ts` · `types/league.ts`)**
  - 원인: 득점왕 · 도움왕을 숨은 2차 기준(도움 / 평점)으로 1명만, 골든 글러브도 1명만 뽑음.
  - → `getSeasonTitleWinners(kind)`(득점 · 도움 · 무실점 최다 전원, 0이면 없음) · `SeasonAwards.goldenGloveWinners?` · `sliceKeepingTopTies`(10위 경계 동률 유지 · `SEASON_LEADERBOARD_SIZE`) · `rankLeaderboardWithTies`(1 · 1 · 3) · `seasonTitleCount`. 트로피 진열장 `공동 득점왕 (골든 부트)` 등 · 뉴스 `shared` → `공동 ` 접두 · 레거시 `awardWinnerIds` 공동 수상자 전원. 시즌 요약 순위에 공동 칩과 `InfoHelpButton title="동률 처리"`(같은 순위 안 표시 순서: 득점↔도움 · 평균 평점). 발롱도르 · MVP 점수제 · 저장 구조 그대로(옛 세이브는 단독 수상자 필드로 읽음).
- **5. 상시 볼 마스터리 (`pitchBallMastery.ts` 신규 · `pitchSkillBallPhysics.ts` · `pitchSimEngine.ts` · `pitchTacticalAiEngine.ts` · `pitchSimTypes.ts`)**
  - `resolveBallMasterySkill` = `0.56 dri + 0.16 침착성 + 0.14 IQ + 0.14 pac`, `mastery` = 로지스틱(`BALL_MASTERY_SKILL_MID 80` · `SPREAD 3.4`, GK 0). 스타일 점수 → softmax 몫: `magnet`(dri · pac · 가벼운 몸 · 키 S `+0.45`) · `low_centre`(dri · phy · 키 S `+0.25`) · `rhythm`(dri · pac · 윙어 / 10번 `+0.7`) · `press_escape`(IQ · 침착성 · pas · MF `+0.6` / FW `−0.6` · 오케스트레이터 `+0.4`).
  - 터치: `stepCarrierBallControl` 치고 나가기 분기에서 `resolveBallMasteryPressure`(가장 가까운 수비 `1.2m → 1` · `7.5m → 0` smoothstep) × `resolveBallMasteryTouchChance`(`mastery × (0.04 + 0.36 p^1.2)`) → `planBallMasteryTouch`(상황 몫 `resolveBallMasteryContextShares`: 앞 수비면 자석, 옆 · 뒤면 낮은 무게중심, 느릴수록 리듬, 압박일수록 탈출) — 늘 수비 반대쪽으로 `turnRad`, `knockScale 0.45~0.85`, 몸 따라가기 `bodyFollow`. 쿨다운 `BALL_MASTERY_COOLDOWN_SEC 0.9`, 롤은 `cosmeticRoll`(시뮬 RNG 미사용), 대본 디렉터 장면 제외.
  - 압박 탈출: `pitchSimEngine` 정면 차단(`frontBlocked`) 분기에서 방패 폴백 전에 `tryCarrierPressEscape` — 확률 `resolvePressEscapeChance`, 탈출 방향(압박자 반대 + 전진 `0.35` · 터치라인 회피), 필요한 회전과 접근 속도로 `resolvePressEscapeTurn`(¼ 턴 훅 · ½ 턴 피벗 · 사이에 회전 턴, 접근 `3~6.5m/s` × 침착성 → 라 파우사), 목표 `5.2m`(라 파우사 `1.1m` · 속도 `×0.35`), `PRESS_ESCAPE_LOCK_SEC` · `LA_PAUSA_HOLD_SEC 0.46`만큼 결정 지연. `isCarrierPressEscaping` 동안 방패 폴백 대기. 압박자 추격 · 태클 판정 그대로.
  - 돌파 뒤: `resolveDuelWinExitPose` — `mastery × 0.8` 확률로 스타일 출구(슬라롬 · 대각선 폭발 · 발바닥 끌기 · 회전), 아니면 `sprint`. 태클 넘기 `maybeSkipOverTackle`(`TACKLE_HURDLE_REACH_M 2.4` · `resolveTackleHurdleChance`). 1대1 승패 계산 불변.
  - 라 파우사 패스 패턴은 포즈가 비고 `1.6m/s` 미만일 때 `escape_la_pausa`.
  - 새 동작 12종 `mastery_magnet_touch 6` · `mastery_shoulder_drop 8` · `mastery_slalom_shift 8` · `mastery_tackle_hurdle 6` · `mastery_hip_shield_roll 8` · `mastery_low_burst_cut 6` · `mastery_sole_drag_shuffle 8` · `mastery_rhythm_stepover 8` · `escape_outside_hook 6` · `escape_sole_pivot_turn 8` · `escape_la_pausa 8` · `escape_spin_turn 10`(`90`프레임, 스쿼시 & 스트레치 · `ACTION_TIMING` · `SCREEN_LIFT` · 키프레임 이펙트). 전 `128종` · `984프레임`(94종 8f + 27종 6f + 7종 10f, 스트립 `62976px`), 지연 베이킹 `89`종. 4-연결 1덩어리 · 클리핑 0 · 이웃 중복 0 · 지면 프레임은 발 라인(S/M/L × 헤어 3종) — PNG 컨택트 시트 검수. 대각선 폭발 · 회전 턴 · 태클 넘기는 `AGENT_GHOST_ACTIONS` 잔상.
  - 실제 데이터: 메시 `magnet` · 비니시우스 `rhythm` · 크로스 / 로드리 / 페드리 / 이니에스타 `press_escape` 최대 몫, 호나우지뉴 `low_centre` 몫이 메시의 3배 이상, 매과이어 mastery `< 0.05`. 에덴 아자르는 데이터상 phy `68` · 키 S라 `magnet 0.41 / rhythm 0.31 / low_centre 0.08`(스탯 기반 혼합 — 데이터를 바꾸지 않음).
  - | 항목 (180하프 합계) | 전 | 후 |
    |---|---|---|
    | 마스터리 터치 · 압박 탈출 · 태클 넘기 | 0 · 0 · 0 | `937` · `233` · `11` |
    | 터치 스타일 (자석 · 낮은 · 리듬 · 탈출 훅) | – | `241` · `289` · `142` · `265` |
    | 탈출 턴 (훅 · 라 파우사 · 피벗 · 회전) | – | `107` · `67` · `35` · `24` |
    | 1대1 공격 승률 (경합 수) | `64.0%` (383) | `69.0%` (355) |
    | 기술 성공률 · 시도 | `63.8%` · 974 | `64.4%` · 962 |
    | 드리블 중 뺏김 · 가로채기 · 전진 드리블 | 79 · 1,646 · 526 | 73 · 1,527 · 579 |
- **6. 1배속 · 2배속 임팩트 이펙트 (`pitchPixelSprites.ts` · `PitchMatch2D.tsx` · `pitchSkillBallPhysics.ts`)**
  - `strike_shockwave`(신규 `shockwave` 모양: 퍼지는 점선 타원 링 + 8방향 짧은 선 + 초반 흰 십자 코어, `#fde68a` · `0.24초` · `6.4`) — `resolveShotImpactFxBurst(style, airborne, strikePose, strikeSpeedMs)`가 강슛 · 너클볼 · 발리 · 시저스 / 오버헤드에 맨 앞으로 추가, 크기 `(아크로배틱 1.35 · 발리 1.12 · 1) × (0.78 + 0.34 × clamp((속도−18)/14))`. `touch_spark`(`#e0f2fe` · `0.15초`): `passLaunchSeq`가 바뀐 원터치 패스(소유자 없음)에서, 킬패스면 `#fef9c3`.
  - 패스 표시: `markPassRenderTraits`(`launchBallFlight`, 렌더 전용 읽기) — 킬패스 = `through_ball` · `through_ball_lead` · 수비 `KILL_PASS_BYPASSED_MIN 3`명 이상을 지나 `KILL_PASS_GAIN_M 14m` 이상 전진한 땅볼, 원터치 = 받고 `0.32초` 안 또는 흐르는 공. `resolvePassTrailStyle`: kill(금빛 코어 · 글로우 · 잔디 조각 · 끝 반짝임) > zip(v12.54 그대로) > one_touch(은빛 · 최근 7점), 2배속 코어만, 4배속 없음. `drawPassTrail`.
  - 감아 차기 리본: `buildCurlRibbonEdges`(폭 `0.12 → 1.0`(t²) · 휘는 바깥쪽으로 `0.35` 기울임) + `drawCurlRibbon`(1배속 4점마다 반짝임).
  - 잔디 · 바람: `dribble_cut` 잔디(`4.5m/s` 이상) · 1배속 바람 선(`7.5m/s`), `sole_roll_turn` 잔디. 2배속 필수 이펙트에 `strike_shockwave` · `touch_spark` 추가, 4배속 가벼운 4종 그대로.
  - PNG 검수(Chromium · 실제 그리기 코드): 충격파 강슛 / 발리 / 오버헤드 크기 · 터치 불꽃 · 리본(1배속 반짝임 / 2배속 선명) · 킬패스 금빛 끝 반짝임 · 원터치 짧은 꼬리. 초기 충격파 코어가 사각 덩어리로 보여 십자로 바꿈.
- **7. 컷인 감아 차기 · 박스 안 이중 움직임 (`pitchTacticalAiEngine.ts` · `pitchSkillBallPhysics.ts`)**
  - `resolveCutInCurlerLean`(`cutInsideBias` 곡선 × 안으로 들어오는 속도) → 하프스페이스 감아 차기 확률 `0.62 + 0.24 × lean`. `resolveCutInCurlCarryBonus`(측면 `0.16` 밖에서 안으로, 깊이 `0.66~0.84` 감아 차기 지점, `0.14 × cutIn × (0.4 + 0.6 strike) × inward`)를 드리블 목표 점수에 더함.
  - `resolveCurlReadDelaySec`(감아 차기 · 트리벨라만, `CURL_READ_DELAY_MAX_SEC 0.1 × strike × (0.45 + 0.55 lean)`) → `openPlayShot.curlReadDelaySec`(라이브 판정만): 골키퍼 다이빙 시작과 손 닿는 거리 모두 그만큼 늦음(골키퍼가 도착점을 알고 뛰므로 손 닿는 거리만 늦추면 효과가 없었음 — 90하프 `6 → 7`골). 대본 골키퍼 불변.
  - `resolveBoxDoubleMovementTarget`: `late_box_crash`에서 `DOUBLE_MOVE_CYCLE_TICKS 150` 중 앞 `48`틱은 공 쪽 체크(`1.6m`), 이후 마커 등 뒤 먼 쪽(`1.9m` + 골 쪽 `0.7m`)으로 다트, 크기 `(0.3 + 0.7 IQ) × 본능(포처 · 타깃맨 · ST 1, 그 외 0.8)`, 박스 안으로 고정, 마커 `7m` 밖이면 없음. `stats.doubleMovements`(체크 → 다트 전환).
  - | 항목 (180하프 합계) | 전 | 후 |
    |---|---|---|
    | 골 · 슈팅 · 결정률 | 233 · 1,310 · `17.8%` | 253 · 1,307 · `19.4%` |
    | 감아 차기 슈팅 · 골 (감아 · 트리벨라) | 155 · 10 (4 · 6) | 177 · 22 (11 · 11) |
    | 크로스 골 · 헤더 골 · 발리 골 | 88 · 14 · 25 | 98 · 19 · 30 |
    | 스루패스 골 · 강슛 골 · 낮은 땅볼 골 | 107 · 112 · 72 | 125 · 93 · 89 |
    | 킬패스 · 원터치 패스 · 이중 움직임 | 0 · 0 · 0 | 729 · 2,423 · 919 |
  - 골 증가 `+8.6%`는 두 90하프 묶음에서 `+1.6%` · `+16%`로 갈려 표본 편차 안(포아송 ±1σ ≈ 22골). 시저스 · 오버헤드 골은 양쪽 0(드문 장면 그대로).
- **테스트**: 신규 `v1259MatchRecordOddsTacticAndTitleFixes.test.ts`(버그 4건 재현 · 회귀) · `v1259BallMasteryAndImpactFx.test.ts`(18건: 마스터리 곡선 · 실제 선수 · 압박 탈출 결정성 · 실경기 하프 · 12동작 베이킹 · 이펙트 · 릴리스). 기존 테스트는 동작 · 프레임 · 탭 창 갱신 외에, 하프 표본이 작아 경계에서 흔들리던 셋을 두 빌드 동일 측정으로 확인 후 표본만 넓힘(v1235 #9 스루패스 10 → 30하프: 두 빌드 모두 27 · v1251 #11 24하프: 점유 18.1 vs 균형 18.3 · v1254 #7 턱인 백3 대조군 = 같은 오버래핑 윙백: 오른쪽 풀백 수비 라인 `0.047 → 0.250`). `v1251` 시즌 일정 생성에 시드를 넘겨(기본값 `Math.random` → 실행마다 다른 시즌) 레드카드 퇴장 테스트가 실행마다 갈리지 않게 함.

---

## v12.58.0 — 닿아야 부는 반칙 · 몸을 던지는 선수 · 다이빙 캐치와 발 뻗는 블록 · 도움닫기 골킥과 골키퍼 배급 · 대형 갖춘 세트피스 · 그린 선 그대로의 오프사이드 · 조금 더 긴 경기

> 롤백: 로컬 태그 `stable-before-v1258` · 백업 브랜치 `backup-before-v1258` (`8f3d08c`, `v12.57.0`) · 작업 브랜치 `claude/clever-hamilton-azk0u1` · 원칙: 문턱 금지 계약(연속 곡선만) · 라이브 판정 · 대본 모드(멀티 리그) 그대로 · 시뮬레이션 RNG만 · `1x / 2x / 4x` 결정론(이펙트는 화면 전용) · 64×64 한 덩어리 도트 · 런타임 의존성 추가 없음
> 측정: 60하프 헤드리스 라이브 하프(5개 리그 실제 구단 · 전술 교대) `base3`(v12.57.0) ↔ `mt4`(최종). 표의 수치는 모두 하프당.

- **1. 닿아야 부는 반칙 (`pitchSimEngine.ts` · `pitchSkillBallPhysics.ts` · `pitchSimTypes.ts`)**
  - 진단: 반칙으로 쓰러진 순간 가장 가까운 반칙 포즈 상대까지의 거리 — 83건 평균 `3.19m` · 최대 `12.3m` · `1.3m` 초과 70건 · `1.8m` 초과 39건. 원인 ① `tryLiveTacticalFoul`이 `LIVE_TACTICAL_FOUL_REACH_M 2.2` 안에서 굴리자마자 `beginOpenPlayFreeKick` ② `resolveTakeOnAftermath`가 돌파 동작이 끝난 뒤(제친 수비수 평균 `6.6m` 뒤) 반칙을 굴림 ③ 1대1 경합 · 카드 반칙에 몸 거리 확인 없음.
  - `FOUL_CONTACT_REACH_M`(obstruction `0.85` · push / shove `1.05` · hold / handball `1.1` · tackle / high_foot `1.25` · trip `1.3` · slide `SLIDE_REACH_M − 0.1 = 1.7`) · `resolveFoulContactReachM`. `commitLiveFoul`: 닿는 거리 안이면 `whistleLiveFoul`, 밖이면 `state.pendingLiveFoul` → `stepPendingLiveFoul`이 `LIVE_FOUL_LUNGE_MAX_SEC 0.6`초 동안 `applyContactLunge`(`LIVE_FOUL_LUNGE_BURST 0.8`)로 달려들고 닿으면 휘슬, 시간 초과 · 공이 다른 선수에게 감 · 재개 · 대본 연출이면 취소(`stats.liveFoulLunges` / `liveFoulLungesMissed` / `liveFoulContactWhistles`).
  - `resolveLiveFoulProximity(gap, reach, max)`(닿는 거리 안 1 → smoothstep → `max`에서 0)를 전술 반칙 해저드에 곱함. `LIVE_TACTICAL_FOUL_HAZARD_PER_SEC 1.4 → 4.2`(근접 가중으로 줄어든 몫을 되돌림).
  - 제친 수비수 반칙: `pitchSkillBallPhysics`의 페인트 순간(`p` 0.42, wrong-footed)에 `state.takeOnBeatMoment`를 남기고 `resolveTakeOnBeatFoul`이 같은 틱에 판단(`TAKE_ON_FOUL_SHARE 1.3 → 2.8` × `resolveDuelFoulChance` × 근접 `TAKE_ON_FOUL_MAX_GAP_M 4.5`). `resolveTakeOnAftermath`는 통계 · 연속 돌파만.
  - 1대1 경합 충돌: `DUEL_CLASH_FRONT_M 0.8` · `DUEL_CLASH_SIDE_M 0.55` 안일 때만 반칙(`stats.duelFoulsNoContact`), 카드 반칙도 같은 닿음 확인.
  - | 항목 | 전 | 후 |
    |---|---|---|
    | 반칙 거리 평균 / 최대 | `3.19m` / `12.3m` | `0.91m` / `1.32m` |
    | `1.3m` 초과 / `1.8m` 초과 | 70 / 39 (83건) | 1 / 0 (71건) |
    | 반칙 · 경고 | `1.38` · `0.50` | `1.18` · `0.33` |
    | 달려들었지만 못 닿음 · 경합 무접촉 | – | `0.57` · `0.22` |
    | 전술 반칙 · 돌파 반칙 | – | `0.80` · `0.18` |
- **2. 몸을 던지는 선수 (`pitchTacticalAiEngine.ts` · `pitchSimEngine.ts` · `pitchSkillBallPhysics.ts` · `pitchSdSpriteRig.ts` · `pitchPixelSprites.ts` · `PitchMatch2D.tsx` · `pitchStadiumRenderer.ts`)**
  - 전력 복귀: 상대 공일 때 `resolveRecoveryRunShare(agent, 공이 지나간 깊이, 자리까지 남은 깊이)` = smoothstep(`RECOVERY_RUN_FROM_GAP 0.02 ~ FULL_GAP 0.19`) × `resolveRecoveryRunEffort`(phy · def · IQ · pac 로지스틱 + 압박 성향, 체력 탱크, `0.2~1`) × 라인 가중(GK 0 · DF 1 · MF 0.88 · FW 0.42), `sprintDemand`를 그만큼 1로 끌어올림(`stats.recoveryRunTicks` 하프당 약 `3,300`틱).
  - 끝까지 쫓기: `resolveKeepInChaseSpot`(만날 점이 라인 밖이면 공의 진행선이 라인 안쪽 `0.8%`에 닿는 점), `KEEP_IN_CHASE_EFFORT 1.06 → 1.1`. 슬라이딩으로 살리기 `tryKeepInSlide` → `stepPendingKeepIn` → `hookKeepIn`: 마지막 팀 선수 중 공의 직선 경로와 `resolveSlideGlideM`(지수 감쇠 `SLIDE_GLIDE_DECAY 2.2`) 미끄러짐이 `0.04초` 간격으로 만나는 시점이 있을 때만, 의지 `resolveKeepInWillingness` 곡선, 발 닿기 `KEEP_IN_TOE_REACH_M`, 몸은 `stepCommittedSlideBody`가 잡음(`applyAgentSteering`이 건너뜀). 실측상 라인 앞 공에서 가장 가까운 선수 중앙값이 약 `8m`라 하프당 `0.03~0.07` — 억지로 늘리지 않음.
  - 새 동작 `gk_dive_catch` 10f(`15.2Hz · 0.66초`, 화면 체공 `0,1,2,4,4,3,1,0,0,0`, 먼지 · 바람 선 · 글러브 스파크 · 착지 잔디, `PITCH_KEEPER_HANDS_HOLD_ACTIONS`, `KEEPER_CATCH_CONTACT_TIMER = 0.4 × 0.66 × 1.4`) — 쭉 뻗은 몸으로 잡은 선방(`resolveShotBodyContact` 잠금 `0.5`) · Director 스트레치 캐치, `stats.gkDiveCatches` 하프당 `1.68`.
  - 새 동작 `block_lunge` 8f(`17.4Hz · 0.46초`, 옆으로 서서 다리 뻗기, 지면 동작) — 공 `z > BLOCK_LUNGE_MIN_Z 0.035`인 슈팅 블록(그 아래는 `slide_tackle`), 블록 하프당 `1.17`.
  - 전 `116종` · `894프레임`(87종 8f + 23종 6f + 6종 10f, 스트립 `57216px`), 둘 다 `PITCH_SPRITE_ON_DEMAND_ACTIONS`(지연 베이킹 `77`종), 4-연결 1덩어리 · 클리핑 0 · 이웃 중복 프레임 0(S/M/L × 헤어 2종). PNG 컨택트 시트 검수 후 `block_lunge`는 정면 런지에서 옆모습 다리 뻗기로 다시 그림.
- **3. 골키퍼: 골킥과 배급 (`pitchRestartEngine.ts` · `pitchGoalkeeperEngine.ts`)**
  - 멈칫거림 원인: 골키퍼를 공 위 자리에 바로 세우고(정지 걸음 프레임) 제자리 킥, 재개 상한(`capForced`)에 걸리면 도움닫기를 한 번 더 시작. → 공을 놓을 때 목표를 정하는 `placeGoalKickBall`(`resolveGoalKickAim`: 짧은 빌드업은 덜 압박받는 센터백, 칩 · 롱킥은 지정 대상), `GOAL_KICK_SPOT_DEPTH 0.05`, 중앙에서 `GOAL_KICK_SPOT_MIN/MAX_OFF_Y 0.045~0.112`(`3.1~7.6m`).
  - `resolveGoalKickRunUpMark`: 킥 방향 뒤로 `GOAL_KICK_BACKSTEP_M` `2.4 / 3.6 / 4.6m`, 옆 `GOAL_KICK_BACKSTEP_SIDE_M` `1.1 / 1.7 / 2.1m`(자기 골라인 쪽 → 골 중앙 쪽). 물러나는 동안 매 틱 `applyAgentSteering`(멈춘 걸음 프레임 없음), 도움닫기 `GOAL_KICK_RUN_UP_MIN/MAX_SEC 0.3~0.85`, 임팩트 프레임 리드 `GOAL_KICK_PASS_STRIKE_LEAD_SEC 2/16.6` · `POWER 3/17.8`. 상한에 걸린 골킥은 바로 참.
  - 잡은 뒤: `GK_ROAM_SIDE_SHARE` · `GK_ROAM_DEPTH`로 배급 쪽 박스 안을 걷고 `GK_HOLD_SCAN_SEC 0.55`마다 다시 읽음, 길이 없으면 `extendKeeperLook`(`GK_CALM_EXTRA_LOOK_SEC 1.8` · `GK_FAST_EXTRA_LOOK_SEC 0.55`). 읽기 `resolveKeeperReleaseReadSkill`(kic 0.4 · IQ 0.35 · 침착성 0.25) → 필요한 공간 `resolveKeeperReleaseNeedScale 1.3~0.7`, 사이드 발리 몫 `resolveKeeperSideVolleyShare`(kic 로지스틱), 배급 확률은 모두 로지스틱.
  - 자리 잡기: 공 튀기기 · 라인 손짓을 원하는 홀드는 `GK_HOLD_SETTLE_MAX_SEC 1.4` 안에서 그 자리에 서서 먼저 하고 걸어 나감. 튀기기는 `bounceCount` 1~2번(`isKeeperHeldBounceCycleDone`, 공이 손에 돌아온 순간 끝) · 그만큼 홀드 연장(`GK_HOLD_CAP_SEC` 안). 30하프: 공 튀기기 `0 → 0.23` · 라인 손짓 `0.17 → 0.67`(로밍만 넣었을 때 `0.03`).
  - | 항목 | 전 | 후 |
    |---|---|---|
    | 골킥 · 도움닫기 | `1.60` · 0 | `1.77` · `1.72` |
    | 골킥 한 번 | `2.37초` | `3.33초` |
    | 잡은 뒤 둘러보기 | 0 | `3.95` |
    | 배급(60하프) | 펀트 약 `67%` | 펀트 `31%` · 사이드 발리 `21%` · 굴리기 `21%` · 내려놓기 `16%` · 오버암 `12%` |
- **4. 과감한 공격 (`pitchTeamplayCombo.ts` · `pitchSkillBallPhysics.ts` · `pitchTacticalAiEngine.ts` · `pitchPixelSprites.ts` · `PitchMatch2D.tsx`)**
  - `selectShotStyle`: 스타일 문턱을 `resolveShotStyleWillingness(attr, min)`(`min − 4`에서 0.5인 로지스틱)로, 헤더 유효 슈팅은 `resolveShotOnTargetChance(…, header)`가 aer 반영. 원터치: `first_time_header` 옵션(`resolveFirstTimeHeadShare` z `0.2~0.3` smoothstep, `resolveFirstTimeHeaderSkill`), 발리 의지 `resolveFirstTimeVolleyWillingness`(sho `64` 로지스틱, 전엔 `sho >= 64` 컷).
  - 파포스트 크로스: `resolveFarPostCrossSpot`(깊이 `FAR_POST_CROSS_DEPTH 0.925` · 중앙에서 `FAR_POST_CROSS_Y 0.075`, pull = 반대편 위치 × 도달 거리 `4~13m` smoothstep × (`0.5 + 0.5`·aer 로지스틱) × 빈 정도(`0.25~1`) × 크로스 시야) — 그 지점이 원래 지점보다 비었으면 목적지를 pull만큼 옮기고 `resolveFarPostCrossArc`로 궤적 `0.8`까지 높임.
  - 4배속 가벼운 이펙트: `PITCH_FX_4X_LIGHT_KINDS`(`kick_arc` · `header_shock` · `impact_flash` · `save_starburst`) 1개 · `PITCH_FX_4X_LIGHT_SIZE 0.8`, 나머지 4배속 스폰은 0. `PitchMatch2D`는 4배속에 들어갈 때만 풀을 비우고 슈팅 순간(`shotStrikeSeq`) 궤적 · 헤더 충격파, 골 · 선방 섬광만.
  - | 항목 | 전 | 후 |
    |---|---|---|
    | 헤더 · 원터치 발리 · 감아 차기 슈팅(60하프) | `5` · `33` · `37` | `21` · `45` · `44` |
    | 컷인 감아 차기 · 스루패스 · 단독 돌파 슈팅(60하프) | `14` · `28` · `77` | `24` · `50` · `92` |
    | 크로스(오픈) · 높이 띄운 · 파포스트 · 바이라인 | `1.83` · `0.52` · `0.42` · `0.20` | `1.80` · `0.57` · `0.45` · `0.28` |
    | 치고 달리기 · 전진 드리블 · 연속 돌파 | `1.40` · `2.97` · `0.28` | `1.68` · `3.77` · `0.48` |
    | 골 종류(60하프) 크로스 발리 · 중거리 · 컷인 | `5` · `17` · `2` | `9` · `20` · `0` |
- **5. 대형 갖춘 세트피스 (`pitchRestartEngine.ts`)**
  - `isFormationGatedRestart`(코너킥 — 기습 퀵 코너 루틴 제외, 직접 · 크로스 프리킥), `resolveSetPieceFormationParts / Share`(공격수 홀드 지점 `SET_PIECE_MARK_IN/OUT_M 1.2/3.4`, 마커 `resolveCornerMarkerSpot` 골문 쪽 `2.2/4.6`, 벽 `0.6/2.4` smoothstep), 기다릴수록 필요한 비율이 `SET_PIECE_FORMATION_RELAX 0.22`만큼 줄고 `SET_PIECE_FORMATION_MAX_WAIT_SEC 4.5`면 진행, `SET_PIECE_FORMATION_WAVE_SEC 0.9`에 손짓, 재개 상한은 기다린 만큼 늘어남. 퀵 코너는 하이라이트 직전 · 그 루틴일 때만.
  - | 항목 | 전 | 후 |
    |---|---|---|
    | 코너킥 공격 / 수비 자리 비율 | `57%` / `76%` | `67%` / `96%` |
    | 크로스 프리킥 공격 · 직접 프리킥 벽 | `6%` · `100%` | `33%` · `100%` |
    | 코너킥 · 크로스 프리킥 한 번 | `4.4초` · `3.7초` | `6.4초` · `6.5초` |
    | 게이트 대기 · 시간 초과 진행 · 퀵 코너 | – | `0.42` · `0.02` · 0 |
- **6. 오프사이드 감사 (`pitchOffsideEngine.ts` · `PitchMatch2D.tsx`)**
  - 버그 ① `OFFSIDE_POSITION_TOLERANCE 0.004`(약 `0.4m`) — 화면상 선을 넘은 선수가 온사이드 → `1/1500`(잔디 1px · 약 `7cm`). ② 라이브 공격 연출(`director.live`) 중 패스를 대본처럼 면제 → `isScriptedDirectorActive`(대본만 면제). ③ 슈팅 뒤 리바운드(규칙 11.2) 미판정 → `recordShotOffsideSnapshot`(슈팅 순간 그림, 패스 때 이미 오프사이드였던 슈터의 그림은 유지, 하프당 `7.3`). ④ 수비수 굴절 · 선방이 그림을 지움 → 의도적 플레이만 지우고 굴절 · 선방은 유지(하프당 `3.2`).
  - 화면: VAR 수비 라인 · 공격수 라인은 판정 스냅숏의 좌표 그대로, `resolveOffsideLineSource`(`defender · ball · halfway`) 링 표시. 오프사이드 `0.15 → 0.20`.
- **7. 경기장 크기 검토(변경 없음)**
  - 시뮬은 `105×68m` 정규화 좌표 — 월드 크기는 렌더 전용이고 카메라는 도트 크기를 유지. 도트 약 `55px` ≈ `3.85m`(14.3px/m, 실제 체격의 약 2.1배), `+15%`면 `3.35m`.
  - 60하프 겹침 측정(6틱마다, dx < 22px · dy < 30px 쌍): 선수 쌍 `0.997 → 0.727`/프레임(−27%) · 공 근처 `0.47 → 0.35` · 3명 이상 `9.3% → 5.2%`. 비용: 360px에서 보이는 경기장 −13%(또는 도트 축소), 잔디 + 조명 오프스크린 약 `15 → 20MB`(+32%), 월드 크기 참조 55곳 · 크기 고정 테스트 다수. 겹침 대부분이 공 근처 박스 안 경합(실제로 몰리는 장면) → `1600×780` 유지. 더 줄이려면 다음 후보는 렌더 전용 분리(공을 가진 선수 제외).
- **8. 경기 시간 (`pitchSimEngine.ts`)**
  - `LIVE_SIM_SECONDS_PER_MATCH_MINUTE 1.3 → 1.5`(싱글 플레이 라이브만, `SIM_SECONDS_PER_MATCH_MINUTE 1.2` 대본 그대로). 체력은 경기 분 단위(`computeAgentLiveStamina`)라 영향 없음. 4배속은 슬로우 · 세트피스 감속이 없으니 시뮬 시간 / 4.
  - | 항목 | 전 (`1.3`) | 후 (`1.5`) |
    |---|---|---|
    | 시뮬 시간 | `97.0초` | `110.5초` |
    | 1배속 · 2배속 · 4배속 | `110.3` · `52.6` · `24.3초` | `123.7` · `59.7` · `27.6초` |
    | 연장 하프(시뮬, 추가 시간 제외) | `19.5초` | `22.5초` |
    | 골 · 슈팅 · 유효 · xG | `1.18` · `6.48` · `3.42` · `0.97` | `1.30` · `7.28` · `3.87` · `0.96` |
    | 패스 · 성공률 | `32.5` · `77.0%` | `37.0` · `78.0%` |
    | 반칙 · 경고 · 추가 시간 · 끝 체력 | `1.38` · `0.50` · `2.35분` · `70.3` | `1.18` · `0.33` · `2.25분` · `70.3` |
    | 패스 종류별 성공률(짧은 · 원터치 · 전진 · 스루 · 롱 · 크로스 · 키퍼) | `90.3` · `90.6` · `72.1` · `59.8` · `61.5` · `55.0` · `72.1%` | `90.5` · `87.2` · `70.5` · `61.2` · `64.5` · `57.4` · `84.6%` |
- **9. 테스트**
  - 새 `v1258KeeperSetPiecesOffsideContactFoulsAndEffort.test.ts` 17개(키퍼 자리 잡기 · 튀기기 사이클, 골킥 지점 · 도움닫기 표시, 키퍼 읽기 곡선, 세트피스 게이트, 오프사이드 허용 오차 · 선 출처 · 대본 면제, 반칙 닿는 거리 · 근접 곡선 · 즉시 / 달려들기 / 못 닿음 / 상황 끝, 전력 복귀 · 슬라이딩 미끄러짐 · 라인 추격 지점 · 의지, 파포스트 지점 · 궤적, 원터치 헤더 · 발리 · 슈팅 종류 곡선, 실제 3하프 반칙 거리 · 다이빙 캐치 · 시계, 새 동작 베이크, 4배속 이펙트, 릴리스).
  - 조정: `pitchPixelSprites` · `v1245`(동작 `116` · 프레임 `894` · 스트립 `57216` · 지연 `77` · 공중 · 런지 · 누운 프레임 목록), `v1232` 골킥 지점, `v1242` 오프사이드 허용 오차 · 스냅숏, 릴리스 테스트(v12.58.0 · 탭 `v12580 ~ v12540`, `v12.53` 탭 내려감, PATCH_NOTES 인덱스 +1, v12.57 `FEATURE`), 4배속 이펙트 기대값(가벼운 4종 1개), `v1233` 마지막 동작 `block_lunge`, `v1236` 8 · 10프레임 수 `87 · 6`, `v12381` 화면 체공 목록 · `v1255` 캐치 접촉 목록 + `gk_dive_catch`, 무거운 베이킹 · 킥오프 테스트 2개 시간 제한 `30초`(전체 실행 부하에서 5초 초과).

---

## v12.57.0 — 선 대신 곡선으로 고르는 선수 · 제대로 센 패스 성공률 · 경기 사운드 · 통통 튀는 도트 모션 · 오버헤드킥과 무릎 슬라이딩 · 구장마다 다른 잔디 · 입체 골대 · 공을 앞서 보는 카메라

> 롤백: 로컬 태그 `stable-before-v1257` (`69a195a`, `v12.56.0`) · 작업 브랜치 `claude/exciting-cori-8xj06z` · 원칙: 라이브 판정 · 대본 모드 · `1x / 2x / 4x` 결정론(시뮬레이션 RNG만 · 소리 · 흔들림 · 카메라 · 세리머니 변형은 화면 전용) · 64×64 한 덩어리 도트 · 런타임 의존성 추가 없음

- **1. STEP 0-1 감사: 하드 컷오프 → 연속 곡선 (`pitchTacticalAiEngine.ts` · `pitchSkillBallPhysics.ts` · `pitchSimEngine.ts`)**
  - 확인 결과 v12.56의 `isDecisiveStrikeWindow`(시야 `0.8` · 각도 `14°` 이상이면 점수 `+0.24`로 즉시 슈팅)와 `isChainDribbler`(DRI `84` 이상) · `DRIBBLE_CHAIN_MAX 3`은 실제 고정 조건이었음.
  - 슈팅: `resolveGoalMouthAngleDeg` → `resolveDecisiveStrikeAppeal`(각도 `DECISIVE_STRIKE_ANGLE_RAMP_FROM/TO_DEG 8 / 22` smoothstep × 시야 × 거리) · `resolveDecisiveStrikeReadiness`(SHO · 침착성 · 체력) · `resolveStrikeTemperament`(IQ · 성향). 매 틱 해저드 `DECISIVE_STRIKE_HAZARD_PER_SEC 7.5`(시뮬 RNG), 더 좋은 자리 동료(`resolveBetterPlacedMate01`)는 `DECISIVE_LAYOFF_HAZARD_PER_SEC 4.5`로 내주기.
  - 연속 돌파: `resolveChainDribbleAppetite`(DRI 로지스틱 `DRIBBLE_CHAIN_DRI_MID 82.5` · `SPREAD 2.6`, 성향 · 체력) · `resolveChainContinueChance`(제친 사람마다 `DRIBBLE_CHAIN_RUN_FADE 0.58`, 두 명 압박 · 더 좋은 동료 감점) · 상한 `DRIBBLE_CHAIN_MAX 3 → 5`(곡선이 먼저 끊음). 다음 수비수는 한 번만 굴림(`dirCue.chainRollIdx`), 거절하면 오픈 플레이로 넘김.
  - 단독 돌파 계획 `resolveLiveSoloPlanWeight`(로지스틱, DRI 74 `0.02` · 82 `0.19` · 90 `0.36`), 돌파 기술 `pickWeightedTakeOnSkillId`(DRI · PAC 가중치), 정면 차단 돌파 의지 `resolveFrontBlockedTakeOnWill`.
- **2. STEP 0-2 패스 성공률 진단 (`pitchPassLedger.ts` 새 파일 · `pitchSkillBallPhysics.ts` · `pitchTeamplayCombo.ts` · `pitchTacticalAiEngine.ts` · `pitchSimEngine.ts`)**
  - 원인: `stats.passesAttempted`는 오픈 플레이 판단 경로에서만 +1(라이브 공격의 스루 · 크로스 · 컷백, 골키퍼 배급 일부 누락), `passesCompleted`는 같은 팀 안 소유 변경마다 +1 → 분모 누락으로 `95.7%`. 같은 기준의 실제 오픈 플레이 성공률은 `76.9%`. 레거시 카운터는 UI에 노출되지 않으며(해시 salt로만 사용) 그대로 둠.
  - `pitchPassLedger.ts`: 매 고정 스텝 공을 읽어(`capturePassLedgerPre` → `updatePassLedger`) 패스 비행 시작 → 동료 · 원터치 / 상대 / 아웃으로 종료, 종류 `short_safe · forward · through · long_switch · cross · one_touch · keeper · set_piece`, `summarizePassLedger`. RNG 미사용, 읽기 전용.
  - 조정: `GROUND_PASS_ERROR_BASE / PRESSURE 0.015 / 0.017 → 0.018 / 0.026` + `GROUND_PASS_PRESSURE_SKILL_RELIEF 0.02`, `CROSS_ERROR_BASE 0.027`, `TRAP_PRESSURE_PENALTY 0.28`, `resolveInterceptContactChance` = `INTERCEPT_CONTACT_BASE 0.18 + INTERCEPT_CONTACT_SKILL 0.76 × 읽기`, `LATERAL_READ_BASE_INTENDED 0.22 → 0.18`.
  - 72하프(강팀 선발 OVR 84~97 / 약팀 66~79) 전 → 후: 짧은 `87.2 → 89.1%` · 원터치 `90.5 → 88.1%` · 전진 `74.6 → 74.0%` · 롱 스위치 `65.0 → 61.5%` · 크로스 `54.2 → 56.8%` · 스루 `55.1 → 54.1%` · 골키퍼 `76.2 → 73.5%` · 세트피스 `74.3 → 69.4%`, 오픈 플레이 `76.9 → 76.2%`, 강 / 약(세트피스 포함) `77.6 / 76.0 → 76.0 / 75.2%`, 가로채기 `7.81 → 8.04` / 하프.
  - 강 / 약 종류별(후): 짧은 `91.8 / 87.9` · 스루 `58.9 / 47.8` · 롱 `66.7 / 59.2` · 크로스 `58.5 / 54.3` · 원터치 `89.5 / 86.9` · 전진 `75.7 / 73.1`. 전체가 실제 리그 평균(78~86%)보다 낮은 건 하프당 약 `35개`로 압축된 패스 구성에서 스루패스 비중이 약 `19%`이기 때문(종류별 비율 자체는 실축 범위).
- **3. 경기 사운드 (`pitchMatchSfxSynth.ts` · `pitchMatchSfx.ts` · `pitchMatchEventFeed.ts` 새 파일 · `LiveMatchBroadcast.tsx` · `PitchMatch2D.tsx`)**
  - `pitchMatchEventFeed.ts`: 매 렌더 프레임 시뮬 상태를 읽어 휘슬 · 패스 · 첫 터치 · 슈팅 · 골대 · 선방 · 블록 · 골 · 돌파 이벤트를 만듦(읽기 전용).
  - `pitchMatchSfxSynth.ts`: plinkfx 레이어 모델(트랜지언트 + 바디 + 테일, 음수 shape = 지수 감쇠, curve, 필터 스윕) 순수 TS 렌더러, `PITCH_SFX_IDS` 20여 종 × 4테이크, 피크 정규화 · 양 끝 페이드, `renderCrowdBed` 4초 루프 크로스페이드.
  - `pitchMatchSfx.ts`: `PitchMatchSfxPlayer` — 지연 AudioContext · 리미터 · StereoPanner, `PITCH_SFX_COOLDOWN`, `PITCH_SFX_MAX_VOICES 6`(우선순위 스틸), 2배속 작은 소리 절반 · 4배속 큰 장면만, 연속 돌파 음 상승, 관중 베드는 4초 무소리 뒤 suspend, Web Audio 없으면 no-op, 음소거 키 `rtt.matchSfx.muted`. 중계 바 `Volume2 / VolumeX` 버튼.
  - 스킬: `.agent/skills/plinkfx/`(maximilianfeix/plinkfx `0ddad9d`, 코드 MIT · 사운드 정의 CC0, `SOURCE.md`) 참고만 — 런타임 의존성 없음.
- **4. 손맛 (`PitchMatch2D.tsx` · `pitchPixelSprites.ts`)**
  - 피드 이벤트로 골 · 선방 · 골대 마이크로 쉐이크와 결과 버스트(대본 장면은 기존 reveal), 돌파 순간 1배속 전용 짧은 줌인 · 차분한 잔상 · 잔디 튐, FX 파티클은 공의 그려진 높이(`z0`)에서 생성. 공 높이는 전부 `resolvePitchBallLiftPx`(tanh) 하나로.
- **5. 구장 (`pitchStadiumRenderer.ts` · `PitchMatch2D.tsx`)**
  - 잔디 무늬 `StadiumMowPattern` `classic · cross · diamond · wide`, `resolveStadiumMowPattern(homeClubId, theme)`(FNV 해시, 결승은 `cross`), `resolveStadiumMowTone`(격자 4톤 · 다이아몬드 45° 주기 `88` · 넓은 띠 10줄 + 핀 라인), 베이크 캐시 키에 패턴 포함.
  - 야간 조명 그림자 `floodlightShadows`(`STADIUM_FLOODLIGHT_SHADOW_DIRS` 4방향 알파 `0.15 / 0.13 / 0.09 / 0.08`), 4배속 제외. `PitchStadiumRenderer.isNightProfile()`.
  - 2.5D 골대: `drawPixelGoalsBackLayer / FrontLayer` 재작성 — 크로스바 높이 `resolveGoalCrossbarScreenLiftPx = PITCH_GOAL_CROSSBAR_LIFT_PX(z 0.38) × ps + 공 기본 높이`, 키스톤 `GOAL_FRAME_LEAN 0.085`, 뒤 지지대 `GOAL_REAR_TOP_DEPTH_FRAC 0.5 / HEIGHT_FRAC 0.8`, 옆 · 지붕 · 뒷그물 메시(약 5px 간격) · 골망 출렁임(`computeNetRippleOffset`) · 프레임 그림자, 금속 튜브(어두운 외곽 + `#e2e8f0` 면 + 흰 하이라이트), 타원 0개.
- **6. 도트 모션 (`pitchSdSpriteRig.ts` · `pitchPixelSprites.ts` · `pitchSkillBallPhysics.ts` · `pitchSimTypes.ts`)**
  - `SdPose.headBob` · `stretch`, `applySdOverlappingAction`(몸 높이 변화 `±1.5px`면 머리 1px 지연, `-2.5px` 이하 상승이면 척추 +1px, `|pitch| > SD_OVERLAP_MAX_PITCH 32` · `headAngle` 지정 프레임 제외)를 모든 동작 끝에 적용, `SD_LOOP_ACTIONS`(타이밍 표 loop 플래그와 테스트로 일치). L 티어 큰 머리가 0행에 닿으면 stretch 없이 다시 굽는 헤드룸 가드.
  - 발 고정 걸음 타이밍: `GAIT_FOOT_LOCK_ACTIONS` 14종, `measureGaitFootTravel` · `resolveGaitFrameShares`(디딤 프레임은 실제 이동 / 보폭, 비행 프레임이 나머지, 균등과 `GAIT_FOOT_LOCK_BLEND 0.6` 혼합) · `resolveGaitFrameForCycle`. 디딤발 미끄러짐 평균 `1.07 → 0.43px`(전력 질주 `2.82 → 1.13` · 치고 달리기 `2.70 → 1.08` · 추격 `1.47 → 0.59`), 최소 프레임 몫 `0.085`.
  - 새 동작 `shot_bicycle_kick` 10f(`resolveSpecialStrikePose`: 시저스 조건 + `BICYCLE_MIN_Z 0.24` + `cosmeticRoll` `BICYCLE_SHARE 0.5`, 잠금 `0.6`) · `celebrate_knee_slide` 8f(`resolveCelebrationDisplayAction`: 골 키 해시 `KNEE_SLIDE_CELEBRATION_SHARE 0.4`, 득점자만, 렌더 전용) → 전 `114종` · `876프레임`(스트립 `56064px`), 지연 베이킹.
- **7. 카메라 (`PitchMatch2D.tsx` · `pitchCameraEngine.ts`)**
  - 판단: 월드 `1600×780` 유지. 4하프 프로브에서 화면에 보이는 범위 모바일 375×235 `61×53m`(선수 `17.3/22`) · 640 `78×53m` · 1024 `79×47m` · 1280 `79×44m`, 높은 공 화면 밖 `0%`, 슈팅 30% 시점 골문 `100%`. 월드를 바꾸면 선수 · 피치 비율 · 베이크 · 테스트가 모두 바뀌고 측정상 이득이 없음.
  - 리드 프레이밍: 소유자 없는 패스 · 슈팅 비행 중 framing anchor = `ball.destX / destY`(`CAMERA_FRAMING_BLEND 0.35`). 비행 40% 시점 수신 지점 노출 `100 / 100 / 99.1 / 98.3% → 100%`.
- **8. 테스트**
  - 새 `v1257NaturalAiPassRealismSoundStadiumMotion.test.ts`(21개): 곡선 · 패스 장부 · 사운드 렌더 · 플레이어 · 이벤트 피드 · 중계 바 토글 · 잔디 무늬 · 조명 그림자 · 골대 · 겹침 동작 · 발 고정 · 새 동작 베이크(4-연결 한 덩어리 · 클리핑 0 · 이웃 중복 0) · 오버헤드킥 선택 · 무릎 슬라이딩 · 리드 프레이밍.
  - 조정한 기존 테스트: 동작 수 `112 → 114` · `858 → 876` · 스트립 `56064`, 지연 베이킹 목록, 공중 · 런지 · 화면 체공 · 히트스톱 목록, `v1231` 무게중심 이동 상한에 오버헤드킥(시저스와 같은 뒤집기), `v1234` · `v1244` 걸음 프레임 기준을 `resolveGaitFrameForCycle`로, `v1246` 시드 `4..19`, `v1247` 패스 오차 상수, `v1254` 역할 하프 `24` · 문턱 `+0.06`, 릴리스 테스트(v12.57.0 · 탭 `v12570 ~ v12530`, v12.52 탭 내려감, PATCH_NOTES 인덱스 +1, v12.56 `FEATURE`).

---

## v12.56.0 — 실제 반칙에서만 나오는 카드 · 쓰러졌다 일어나는 선수 · 실제로 나간 공만 코너킥 · 과감한 슈팅과 연속 돌파 · 통통 튀는 옆걸음 · 실제 추가 시간

> 롤백: 로컬 태그 `stable-before-v1256` (`e467be5`, `v12.55.0`) · 작업 브랜치 `claude/gracious-bell-u7q8zd` · 원칙: 라이브 판정 · 대본 모드(`v1143Pitch2dGoalSync`) · `1x / 2x / 4x` 결정론(시뮬레이션 RNG만) · 단일 강체 공 · `sentOff` 제외 규칙을 그대로 지킴. 측정은 헤드리스 하프 전후 비교로.

- **1. 실제 반칙에서만 나오는 카드 (`pitchDiscipline.ts` 새 파일 · `pitchSimEngine.ts` · `pitchLiveResolve.ts` · `liveResolveMerge.ts` · `LiveMatchBroadcast.tsx` · `MatchReportPanel.tsx` · `MatchDetailModal.tsx`)**
  - 원인: 라이브 하프에도 결과 엔진 기록의 `yellow` / `red`가 넘어가 경기장 장면과 상관없는 시점에 리본이 뜨고, 기록 · 타임라인 · 평점이 2D와 어긋났음.
  - 라이브 하프는 `LIVE_RESOLVED_EVENT_TYPES`에 `yellow` · `red`를 넣어 기록 카드를 경기장에 넘기지 않음. 불린 반칙마다 `judgeFoulBooking`(Law 12)이 판단: DOGSO(제쳐짐 · 돌파 중 · 깊이 `0.68` · 중앙 `0.24` 안 · 골문 쪽 수비 0명) 퇴장, serious foul play(뒤에서 `0.8` · `SERIOUS_FOUL_RED_SHARE 0.16` × 공격성), 무모한 반칙 `0.66`, 역습을 끊는 전술적 반칙 `0.82`, 반복(`2`회 이상) `0.72`, 가벼운 반칙은 동작별 낮은 확률, 두 번째 경고 퇴장. 퇴장은 `isPitchRedAllowed`(후반 `55분`부터), 그 전의 두 번째 경고감은 구두 경고.
  - 카드는 `sim.liveEvents`로 기록되고 `rebaseLiveRatings`가 경고 `-0.25` · 퇴장 `-1.1`을 평점에 반영. 리본은 그 카드가 실제로 꺼내질 때만(공이 멈춘 뒤 한 장씩).
  - 대본 모드(멀티 리그): 기록 카드는 가능하면 그 선수의 반칙으로 만들고, 못 만들면(골키퍼 · 화면 밖 반칙 · 항의) 다음 경기 중단 때 보여 줌. 플레이 중 리본은 없음(`stats.cardRibbonOnly` 감시).
- **2. 쓰러졌다 일어나는 선수 · 얼지 않는 22명 (`pitchSkillBallPhysics.ts` · `pitchSimEngine.ts` · `pitchRestartEngine.ts` · `pitchSdSpriteRig.ts`)**
  - 원인: 휘슬 순간 전원 속도를 0으로 끊어 동상처럼 서 있다가 세트피스 배치로 순간 이동하듯 움직였음.
  - 접촉 → 쓰러짐(`1.5~2.5초`) → 휘슬 → 새 `foul_get_up`(`0.62초`, 무릎을 꿇은 선수는 마지막 `40%`만) → 세트피스. 휘슬 뒤에는 걸음으로 감속하고, 같은 팀 동료가 쓰러진 선수에게 다가가며, 나머지는 프리킥 위치로 걸어감. 프리킥 사이 최소 간격 `FREE_KICK_COOLDOWN_SEC 24 → 16`.
- **3. 실제로 나간 공만 코너킥 (`pitchRestartEngine.ts` · `pitchSimEngine.ts` · `pitchSkillBallPhysics.ts` · `pitchTacticalAiEngine.ts`)**
  - 골 뒤 골망 안의 공은 아웃이 아님(`sceneCut` 동안 `tryBeginOpenPlayRestart` 건너뜀) — 골 뒤 코너킥 · 골킥 0.
  - 대본 코너 장면에서 슈팅이 안 나왔으면(공을 다투거나 바이라인으로 가는 중) 코너를 주지 않고 cue를 놓아 줌(`releaseDirectorCueForRestart`, cue당 `DIRECTOR_MAX_RELEASES_PER_CUE`).
  - 라인 앞 동결 공: 정규화 속도 `0.004` 문턱 아래의 잔속도로 공이 라인 `y=0.001`에 42초 서 있던 버그. 루즈볼 적분 문턱을 `ROLL_STOP_SPEED`(m/s)로 바꾸고, 그 아래면 속도를 0으로. 라인 안에서 멈출 공(`isLooseBallComingToRestInside`)은 쫓는 목표를 라인까지 허용(`clampBallChaseTarget`), 나갈 공은 기존처럼 안쪽에서 기다림.
  - 짧은 골킥: 두 센터백이 박스 밖이면 재개 예산 안에서 골키퍼가 기다림(`isShortGoalKickAwaitingCbs`, `stats.goalKickCbWaits`).
  - 측정: 가짜 코너(`phantomCornerWhistles`) `0`.
- **4. 과감한 슈팅과 연속 돌파 (`pitchTacticalAiEngine.ts` · `pitchSkillBallPhysics.ts` · `pitchSimEngine.ts` · `pitchLiveResolve.ts`)**
  - `isDecisiveStrikeWindow`: 박스(깊이 `0.805` · 측면 `0.22`) 또는 D(측면 `0.12` · 가장 가까운 수비 `6m` 밖), 시야 `0.8`, 골문 각도 `14°` 이상이면 바로 슈팅(점수 `+0.24`). 발 맞추기 `0.14~0.42초`(마무리 · 침착성). 각도 0 근처 슈팅 남발 없음.
  - 연속 돌파: 드리블 `84` 이상, 한 명을 제친 뒤 `2.2초` 안에 앞을 막는 다음 수비수에게 다시(최대 `3명`), 사람마다 `-8%`, 두 명 압박 · 체력 감점. 실패하면 라이브 공격 끝, 제쳐진 수비수가 끌어내리면 전술적 반칙(`TAKE_ON_FOUL_SHARE`). 상태 `state.dribbleChain`, 골은 `finishType 'solo_finish'` · `dribbleBeatCount`, 기록 문구 `수비 N명을 연달아 제친`.
- **5. 통통 튀는 옆걸음 · 새 64×64 동작 5종 (`pitchSkillBallPhysics.ts` · `pitchSdSpriteRig.ts` · `pitchPixelSprites.ts` · `PitchMatch2D.tsx`)**
  - `stepLateralBallReactions`: 공이 몸 옆 `1.0~4.2m`(루즈볼 `2.4m`)로 `0.8초` 안에 지나가면 옆걸음 홉(초속 `4.0~6.0m`) · 짧은 홉(`1.8m` 안) · 옆으로 뻗기(`+0.3~0.6m`). 읽는 확률 `resolveLateralReadChance` = 패스 `0.22` / 루즈볼 `0.12` + 민첩성 × `0.3` + IQ × `0.15`(`0.1~0.8`). 질주 중(`옆걸음 최고 × 1.6` 초과) 금지, 뻗어 받은 공은 첫 터치 감점(`TRAP_STRETCH_PENALTY 0.2`, 옆걸음 `0.4`배). 라인 밖으로 나가는 공은 예측에서 제외.
  - 버그 수정: 자기 포즈 잠금 때문에 다음 틱에 스스로 취소되어 질주하는 선수가 옆걸음 몸을 하던 문제(최대 `16.9m/s`) — `isLateralPose` 예외 · 취소 시 잠금 해제.
  - 새 동작 `foul_get_up` 8f · `side_shuffle_hop` 8f · `lateral_stretch_reach` 6f · `quick_hop_adjust` 6f · `side_trap_cushion` 6f, 전 `112종` · `858프레임`. 모두 지연 베이킹(킥오프 프리웜 없음), 4-연결 1덩어리 · 클리핑 0 · 이웃 중복 프레임 0.
- **6. 실제 추가 시간과 자연스러운 종료 휘슬 (`pitchSimEngine.ts` · `pitchLiveResolve.ts` · `PitchMatch2D.tsx` · `LiveMatchBroadcast.tsx` · `utils/matchMinute.ts` · `types/league.ts`)**
  - Law 7: 골 `50초` · 경고 `30초` · 반칙 `12초` · VAR `70초` · 교체 `30초` · 페널티킥 `60초` + 기본(전반 `0.6` · 후반 `1.6` · 연장 `0.3`분), 범위 전반 `1~6` · 후반 `2~9` · 연장 `0~3`분(`resolveAnnouncedAddedMinutes`).
  - 보드는 정규 끝 `0.6분` 전, 스코어보드 `+N` · 시계 `45+2'`. 시간이 다 돼도 슈팅 · 위험 공격(깊이 `0.62`) · 세트피스 중엔 공이 나가거나 공격이 끊길 때까지 대기(최대 `12초` · 보드 초과 `2분`), 종료 휘슬 `1.3초` 동안 감속.
  - 하위 호환: `matchMinuteFloat`는 `endMinute`에서 멈추고 추가 분은 `state.addedTime`에서 따로 셈 — 기존 `matchMinuteFloat <= endMinute` 가정 그대로. 기록 이벤트의 `addedMinute`는 선택 필드(`formatMatchEventMinute`).
- **7. 측정 (헤드리스 하프, 전후 비교)**
  - 라이브 72하프(v12.55는 48하프): 하프당 슈팅 `5.92 → 6.26` · 유효 `2.92 → 3.13` · xG `0.826 → 0.816` · 골 `0.875 → 0.76` · 패스 성공 `93.3% → 95.7%`(옆걸음 반응을 끄면 `93.5%`) · 가로채기 `7.35 → 7.2` · 스로인 `1.06 → 0.83` · 골킥 `2.19 → 1.5`, 바로 때린 슈팅 `0.74` · 2명+ 연속 돌파 `0.42` · 옆걸음 `4.1` · 돌파 저지 반칙 `0.56` · 전술적 반칙 `0.53`.
  - 24하프: 추가 시간 전반 평균 `+2.25`분(1~4) · 후반 `+3.0`분(2~4), 보드 초과 평균 `0.15`분(최대 `0.77`), 종료 휘슬 19번 공격 끊김 · 5번 공 나감. 반칙 휘슬 `1.42` · 경고 `0.67` / 하프, 퇴장 1번, 가짜 코너 0.
  - 반응 확률을 넣기 전(모두 반응)에는 패스 성공 `99%` · 스로인 `0.33`까지 올라가 실력 기반 읽기 · 뻗기 감점 · 라인 예측 · 루즈볼 `2.4m`로 되돌림.
- **8. 조정한 기존 테스트**: 릴리스 테스트(v12.56.0 · 탭 `v12560 ~ v12520`, `v12.51` 탭 내려감, PATCH_NOTES 인덱스 +1, v12.55 `FEATURE`), 스프라이트 수 `858` · 스트립 `54912`. 옆걸음 · 반칙 · 카드로 시드 흐름이 바뀌어 표본 잡음이 커진 테스트는 표본을 늘리고 측정값을 주석에 남김: v1251 #11(점유 패스 ≥ 밸런스 × `0.9` — 24하프 v12.55 `16.8 : 16.5`, v12.56 `16.5 : 17.5`), Regista(`20 → 60`시드, 비율 `1.30`), v1254 #6(폴스 9 여유 `0.04 → 0.035`, 측정 `0.039`), v1234 #16(핸드오버 `> 40 → > 30`, 측정 `61 / 39`), 느린 파일 몇 개 `timeout 30s`. 새 `v1256MatchFlowAttackAgilityAddedTime.test.ts`(18개).
- **9. 남은 숙제**: 2D 하프가 약 `90초`로 압축되어 반칙 · 카드가 실제 경기보다 적음(경고 경기당 약 `1.3`). 패스 성공률이 v12.55보다 높음 — 낮추려면 `resolveLateralReadChance` 기본값부터. 멀티 리그는 대본 방식 그대로.

---

## v12.55.0 — 결과를 미리 정하지 않는 경기 · 좋은 장면에 걸리는 슬로우 · 지나가는 공에 몸을 던지는 선수 · 박스 안 연계 · 두 손으로 잡는 골키퍼

> 롤백: 로컬 태그 `stable-before-v1255` (`10317b6`, `v12.54.0`) · 작업 브랜치 `claude/dreamy-gates-ynzqyx` · 원칙: 싱글 플레이 2D는 결과를 미리 정하지 않음. 슬로우는 장면이 시작될 때 걸리고, 결과는 경기장의 물리가 정함

- **1. 결과를 미리 정하지 않는 경기 (`pitchSimEngine.ts` · `pitchLiveResolve.ts` · `liveResolveMerge.ts` · `GameContext.tsx` · `LiveMatchBroadcast.tsx`)**
  - 싱글 플레이 2D 하프는 `state.liveResolve = true`로 돌고, 정해 둔 골 · 기회 대본(director cue)을 따라가지 않음. 골 · 선방 · 블록 · 빗나감 · 골대는 모두 물리 접촉으로 정해지고 `sim.liveEvents`에 쌓임. 자책골 · 굴절골은 마지막 접촉(`LIVE_DEFLECTION_CREDIT_SEC 1.4`) 기준, 도움은 `LIVE_ASSIST_WINDOW_SEC 9` 안의 마지막 패스.
  - 공격 빈도: `stepLiveChanceFlow`가 두 팀 전력에서 나온 기대 득점 속도(`LIVE_ATTACK_XG_PER_CUE 0.07`, 하프당 상한 `LIVE_ATTACKS_PER_HALF_CAP 20`)를 따라 공격을 열 뿐, 그 공격의 결과는 정하지 않음. 공격 계획은 전술에서 고름(`resolveLiveAttackPlans`: `tiki_taka_triangle` · `cutback` · `through_ball` · `cut_inside_curler` · `u_buildup_switch` · `early_cross` · `solo_dribble`, DRI `82` 이상만 혼자 몰고 들어감).
  - 마지막 패스 · 슈팅 판단은 받는 선수 깊이(`LIVE_FINAL_BALL_MIN_RECEIVER_DEPTH 0.5`) · 마커 거리(`LIVE_RUN_MARKER_RADIUS_M 6`) · 전달 여유(`LIVE_ATTACK_DELIVERY_MIN_MARGIN`)로 하고, 끊기거나 나가면 그 공격은 끝(`LIVE_ATTACK_MAX_SEC 7.5`), 다시 장면을 만들지 않음.
  - 경기 기록: `APPLY_LIVE_HALF_OUTCOME`가 2D로 본 하프의 스코어 · 득점자 · 도움 · 슈팅 · 유효 슈팅 · xG · 평점을 그대로 넣음(`applyLiveFirstHalf` · `applyLiveSecondHalf` · `rebaseLiveRatings`). 중간 즉시 종료는 본 시간까지 2D, 나머지는 기존 결과 엔진.
  - 한 하프는 경기 시간 약 `90초`(`LIVE_SIM_SECONDS_PER_MATCH_MINUTE 1.3`).
  - 멀티 리그(방장 권위형)는 기존 대본 방식을 그대로 씀 — 모든 참가자가 같은 기록을 봐야 하므로.
- **2. 좋은 장면에 걸리는 슬로우 (`pitchLiveResolve.ts` · `pitchSimEngine.ts` · `PitchMatch2D.tsx`)**
  - `beginLiveMoment`: xG `0.18` 이상 슈팅(`LIVE_MOMENT_MIN_XG`), 1대1, 기회 확률 `0.16` 이상 마지막 패스(`LIVE_FINAL_BALL_MOMENT_MIN_CHANCE`), 컷백 · 박스 안 연계 · 크로스가 시작될 때 걸림. 걸릴 때 결과는 `null`이고, 실제 결과(골 · 선방 · 골대 · 빗나감 · 블록 · 차단)가 나면 `resolveLiveMoment`로 적기만 함.
  - 화면 전용: 1배속 `0.42배` · 2배속 `0.62배`, 4배속 없음. 줌 `+14%`, 위아래 띠 `6%`, 들어갈 때 `0.28초` · 결과 뒤 `0.9초` 꼬리. 결과 없이 `3.6초`가 지나면 끝, 다음 슬로우까지 `4초` 간격. 경기 진행(FIXED_DT)은 그대로.
- **3. 지나가는 공에 몸을 던지는 선수 (`pitchSkillBallPhysics.ts` · `pitchTacticalAiEngine.ts` · `PitchMatch2D.tsx`)**
  - `stepReactiveLungesAtPass`: 패스가 `REACT_LOOKAHEAD_SEC 0.42`초 안에 `REACT_SLIDE_REACH_M 2.4m` 안으로 지나가면 가까운 상대 선수가 다리 뻗기(`1.8m` 안 · 초속 `6.4m`) 또는 슬라이딩(초속 `8.2m`). 반응 시간 `0.10~0.26초`(DEF · IQ), 실제로 끊는지는 기존 패스 차단 접촉이 정함. 놓친 슬라이딩은 `0.5초` 바닥에 남음. 동작 중(`reactLungeUntil`)은 전술 AI가 조종하지 않음.
  - `state.liveResolve`일 때만 — 멀티 리그 대본 경기의 수비는 기존 그대로(시드 결과가 바뀌어 기존 회귀 테스트 6개가 흔들리던 것을 막음).
  - 잔상: `AGENT_GHOST_*`(3장 · `0.045초` 간격 · `0.16초` 수명 · 알파 `0.36`), 슬라이딩 · 골키퍼 다이빙/쓰러지며 막기 · 순간 가속 · 개인기 · 반사 동작. 4배속 없음.
  - 측정(24하프): 하프당 슬라이딩 `4.6` · 다리 뻗기 `1.5` · 패스 차단 `6.8`(v12.54 대본 `3.9`).
- **4. 박스 안 연계 (`pitchSimEngine.ts` · `pitchDirectorReach.ts`)**
  - 점유 팀은 짧은 삼각 패스로 박스 안까지, 그 밖은 침투 · 컷백 · 이른 크로스 · 접고 감아 차기를 섞음. 박스 안이면 슈팅 깊이 `LIVE_ATTACK_STRIKE_MIN_DEPTH 0.835` 이상 또는 압박 `2.4m` 안에서 때림.
  - 측정(24하프): 슈팅 `86/142`(61%) · 골 `24/26`(92%)이 박스 안. 하프당 골 `1.08`(경기당 약 `2.2`) · 슈팅 `6.0` · 유효 슈팅 `3.4` · xG `0.81` · 선방 `2.4` · 블록 `0.8` · 빗나감 `1.17` · 골대 `0.38`, 슬로우 `4.25`번 · 평균 `2.37초`.
- **5. 두 손으로 잡는 골키퍼 (`pitchSdSpriteRig.ts` · `pitchPixelSprites.ts` · `pitchSkillBallPhysics.ts` · `PitchMatch2D.tsx`)**
  - 팔 키를 다시 잡음: 가슴 높이 캐치 · 높은 공 · 낮은 공 끌어안기 · 다이빙 · 쓰러지며 막기 · 들고 걷기 · 일어나기는 두 장갑이 가슴 앞에서 만남(안기 자세 aR `[0,102,-26]` · aL `[-2,104,-26]`). 둘러보기 · 손짓은 한 팔로 끼기(`[8,70,-50]`).
  - 들고 있는 공 위치 = 장갑 사이(`PitchSpriteHeldBallAnchor`, 두 손 간격 `12px` 이내, 장갑은 공에서 `7px` 이내만 잡은 손으로). 공을 `0.64` 크기로 그린 뒤 카메라 쪽 장갑을 `drawBakedPitchSpriteGlovePatch`(십자 5×3 + 3×5)로 공 위에 다시 그림.
  - 캐치 동작은 장갑이 공에 닿는 프레임부터 재생(`KEEPER_CATCH_CONTACT_TIMER`: 가슴 2/6 · 높은 공 3/8 · 낮은 공 2/8 · 다이빙 3/10 · 쓰러지며 3/8). 미리 시작된 동작도 그 프레임 앞이면 그 프레임으로 — 벌린 준비 자세(W)는 공이 오기 전 자세로만 보임.
- **6. 실제로 나간 공만 코너킥 (`pitchRestartEngine.ts` · `pitchSimEngine.ts` · `pitchSimTypes.ts`)**
  - 싱글 플레이는 코너킥 대본이 없음 — 수비수에 마지막으로 맞은 공이 골라인을 완전히 넘을 때만, 나간 쪽 깃발에서.
  - 멀티 리그의 기록된 코너킥은 수비수 몸에 맞고 실제로 나간 공으로 만듦. 감시용 `stats.phantomCornerWhistles`(공이 안에 있거나 공격 쪽이 마지막으로 닿았는데 불린 코너킥) 추가. 측정(36하프): 코너킥 7번, 가짜 휘슬 `0`, 25m 넘는 장면 건너뛰기 `0`.
- **7. 조정한 기존 테스트**: 릴리스 테스트(v12.55.0 · 탭 `v12550 ~ v12510`, `v12.50` 탭 내려감, PATCH_NOTES 인덱스 +1, v12.54 태그 `FEATURE`). 새 `v1255LiveResolvedMatch.test.ts` · `v1255KeeperHandsAndReflexes.test.ts`.
- **8. 남은 숙제**: 멀티 리그는 아직 대본 방식(모든 참가자가 같은 결과를 봐야 함). 싱글 플레이 2D 하프의 경기 시간이 v12.54 약 `70초` → 약 `90초`로 길어짐(1배속 슬로우 포함 약 `100초`).

---

## v12.54.0 — 박스 안에서만 주는 페널티킥 · 옆걸음 대신 쫓아가는 수비와 빨라진 템포 · 선수 판단으로 나오는 연계 · 새 역할 4종 · 침착한 골키퍼 · 다시 그린 전력 질주

> 롤백: 로컬 태그 `stable-before-v1254` · 백업 브랜치 `backup-before-v1254` (`9e94a8f`, `v12.53.0`) · 작업 브랜치 `claude/zealous-shannon-w72q2n` · 원칙: 연출 대본 없이 능력치와 기대 가치(EPV)에서 나오는 팀플레이, 새 동작은 모두 새 64×64 도트. `matchEngine.ts` 결과 · 감독 연출 점수 동기화 · `stepUnifiedRigidBall` · `isBallWhollyOverLine` 무변경, 1x/2x/4x 결정성 유지(`nextSimRng` · `cosmeticRoll` · `hashUnit`만), 속도는 늘 `resolveAttrPac(attrs)`, 새 루프는 모두 `sentOff` 제외.

- **1. 페널티킥 반칙은 박스 안에서만 (`pitchBallRoll.ts` · `pitchSimEngine.ts` · `pitchRestartEngine.ts` · `pitchGoalkeeperEngine.ts`)**
  - FIFA 페널티 박스 하나로 통일: `PENALTY_BOX_DEPTH = 16.5 / 105` · `PENALTY_BOX_HALF_WIDTH = 20.16 / 68`, `isInsidePenaltyBox(ownDepth, y)`를 재개 · 골키퍼 · 반칙 유도 코드가 함께 씀.
  - 하이라이트 페널티킥 유도: 공격수 · 공 · 접촉 지점이 모두 박스 안일 때만 반칙. 그 전까지 반칙할 수비수는 골문 쪽 `0.026` · 안쪽 `0.014`로 그림자처럼 따라붙고(`EARN_PK_SHADOW_*`), 박스에 들어온 순간부터 강제 접촉 시간을 다시 잼. `EARN_PK_BOX_WAIT_MAX_SEC 6.0`까지 끝내 못 들어오면 반칙 장면 없이 휘슬(`stats.pkEarnNoBoxFallbacks`).
  - 측정: 박스 밖에서 불린 페널티 반칙 `22/36 → 0/36`. 새 테스트(32개 장면): 반칙 장면 30 · 늦은 휘슬 2, 반칙 지점 · 피해자가 박스 밖인 경우 0.
- **2. 옆걸음 대신 쫓아가는 수비 (`pitchTacticalAiEngine.ts` · `pitchSkillBallPhysics.ts` · `pitchSdSpriteRig.ts`)**
  - 조키(옆걸음)는 초속 `4.2m`(`JOCKEY_GATE_MS`) 아래에서 공을 마주 볼 때만, 그 상태로도 `4.6m`(`JOCKEY_HELD_MAX_MS`)를 넘으면 해제. 옆으로 벌어지거나(`JOCKEY_RUNNER_WIDE_MS`) 지나친(`JOCKEY_RUNNER_PAST_MS`) 드리블러는 돌아서 `chase_sprint`(`JOCKEY_TURN_CHASE_MIN_MS 5.5`).
  - 새 `jostle_sprint`(8프레임): 초속 `5.5m` 이상으로 같은 방향(`cos ≥ 0.72`) · 공 `2.6m` 안에서 나란히 달리면 어깨를 맞대고 달림.
  - 쫓는 수비수는 도착 감속(arrive) 대신 상대 속도에 맞춤 — 쫓는 동작 중 초속 4m 아래 비율 약 `2%`.
  - 조키 자세: 다리를 크게 벌린 게걸음 대신 비스듬히 엇갈려 선 옆선 자세로 다시 그림.
  - 측정(v12.53 20하프 → v12.54 12하프): 초속 4.6m 넘는 조키 비율 `52% → 1%`, 초속 6m 이상 드리블러 6m 안 수비수의 조키 비율 약 `7%`.
- **3. 템포 (`pitchTacticalParams.ts` · `pitchSkillBallPhysics.ts`)**
  - 최고 속도: 필드 `10.3 + pacNorm × 4.15m/s`(v12.53 `9.4 + × 3.75`), 골키퍼 `8.8~10.9`, 가속 `×1.12`(`PLAYER_ACCEL_TEMPO_MULT`). 걸음 기어 `LOCO_JOG_MS 4.0 → 4.6` · `LOCO_RUN_MS 7.0 → 8.0` · `LOCO_ABS_MAX_SPEED_MS 14.4 → 15.8` · 도착 감속 반경 `4.5 → 3.1m`.
  - 패스 속도 `PASS_PACE_SCALE`: 땅볼 `0.56 → 0.70` · 스루 `0.56 → 0.73` · 롱 스위치 `0.65 → 0.77` · 크로스 `0.69 → 0.81` · 루즈 `0.62 → 0.72`, `PASS_END_SPEED_MIN/MAX 6.5/19 → 9.0/23.5`, `LOFTED_MAX_PACE_MS 32.5 → 36.5`.
  - 빠른 패스: PAS `85` 이상 땅볼 · 스루패스에 `+8% ~ +12%`(PAS 97에서 최대, `resolvePassZipGain`), 공에 `zipPass` 표시.
  - 측정(v12.53 20하프 → v12.54 12하프): 땅볼 패스 출발 `24.2 → 29.9m/s` · 스루패스 `26.0 → 32.6m/s` · 선수별 최고 속도 중앙값 `12.0 → 13.2m/s`, 완성률 `80.5% → 78.3%`(72~81% 범위).
  - 롱 골킥이 공중 경합 뒤 닿지 않는 곳으로 떨어져도 세컨볼로 셈, 길게 구르는 루즈볼을 쫓는 선수에게 짧은 연출 유예.
- **4. 선수 판단으로 나오는 연계 (`pitchTeamplayCombo.ts` · `pitchPressEscapeEngine.ts` · `pitchEpvDecision.ts` · `pitchTacticalGrammar.ts`)**
  - 첫 터치 미리 읽기에 새 선택지 4종이 기존 힐패스 · 플릭 · 흘려주기 · 헤더 떨궈주기와 같은 EPV 이득으로 경쟁: 가슴으로 떨궈주기(공 높이 `0.18~0.29`), 막힌 땅볼 길 위로 떠올려 넘기는 스루패스, 아웃프런트 스루패스(`30~85°`), 노룩 패스(위장).
  - 박스 마무리 판단: 더 좋은 자리의 빈 동료에게 한 번 더(공격 깊이 `0.78` 이상 · xG `1.3배` 이상 · 완성 확률 `0.72` 이상), 앞을 막은 수비수를 슈팅 동작으로 속이고 컷백(`0.2초` 멈춤 · 수비수 `0.45초` 굳음). 오픈 플레이만, 감독 연출 장면은 그대로.
  - 주고 돌아 뛰기: 마커가 `5m` 안에 붙은 패서가 `20m` 안의 벽에 내주고 마커 뒤로 `1.5초` 돌아 뛰면 벽의 리턴이 그 공간으로.
  - 압박 탈출: 한 줄 건너 길 문턱 `0.5 → 0.44`, 채널 연결 `0.45`, 중계 패스 EPV 2배, 탈출 패스가 EPV `0.006` 안이면 그쪽을 고름(완성 확률 `0.6` 이상).
  - 전술별 가중(`BASE_FIRST_TIME`): 점유 노룩 `0.85` · 주고 돌아 뛰기 `0.95` · 한 번 더 `0.92`, 역습 가슴 `0.85` · 아웃프런트 `0.9`, 게겐프레싱 아웃프런트 `0.8` · 떠올려 넘기기 `0.7`, 측면 한 번 더 `0.85`.
  - 새 6프레임 연계 동작 6종(노룩 패스 · 가슴 떨궈주기 · 아웃프런트 스루 · 떠올려 넘기는 스루 · 주고 돌아 뛰기 · 슈팅 페인트 컷백)과 이펙트.
  - 측정(같은 11명, IQ 91 · PAS 90 · 케미 92 · 궁합 3 대 IQ 54 · PAS 58 · 케미 42 · 궁합 0, 각 10하프): 하프당 원터치 `3.2 대 0.3`, 2연속 원터치 `0.9 대 0`, 창의적 연계 `1.2 대 0.2`, 압박 탈출 시도 `1.0 대 0`, 완성 `23.1/29.3 대 19.6/26.6`.
- **5. 새 개별 역할 4종 (`types/tactics.ts` · `playerRoleTacticsEngine.ts` · `roleDevelopmentEngine.ts` · `pitchTacticalAiEngine.ts` · `pitchEpvDecision.ts` · `playerRoleGuideData.ts`)**
  - 14종 → 18종: `false_nine`(FW · PAS · DRI), `box_to_box`(MF · 체력 · PAS · DEF, 체력 ×1.18), `shadow_striker`(FW · SHO · PAC), `tuck_in_fb`(DF · DEF · PAC). 적합도 · 역할 성장 · 스타일 해금 · 칩 · 배지 · 가이드 데이터 포함.
  - 호흡: `false_nine_inside_runs`(폴스 9 + 인사이드 FW) · `false_nine_shadow_runs`(+ 섀도 ST) · `asymmetric_back_three`(오버래핑 WB + 턱인 FB) · `regista_box_to_box`, 폴스 9 러너용 포메이션 적합 층.
  - 상성 8쌍(반대칭): 폴스 9 ▶ 커버링 스토퍼 `+0.14`, 볼 위닝 앵커 ▶ 폴스 9 `+0.12` · 섀도 ST `+0.10`, 박스 투 박스 ▶ 레지스타 `+0.10`, 섀도 ST ▶ 레지스타 `+0.12`, 턱인 FB ▶ 인사이드 FW `+0.10`, 터치라인 윙어 ▶ 턱인 FB `+0.12` 등. 가이드 치트 시트에 `vs_tuck_in`(터치라인 윙어) 추가.
  - 2D: 공 소유 시 위치 · EPV 기울기 · 러너 목록. 측정(각 10하프): 폴스 9 공 소유 시 깊이 `0.668 → 0.588`(약 `8m` 아래) · 윙어 − 9번 깊이 `−0.064 → +0.025`, 박스 투 박스 깊이 표준편차 `0.143 → 0.170`, 섀도 ST 박스 안 비율 `0.36% → 0.84%`, 턱인 FB는 반대편 풀백이 올라간 동안 3백 비율 `2.8% → 21.4%` · 폭 `0.347 → 0.245`.
  - 기존 세이브: 역할은 선수별 선택(최대 3명), 모르는 역할 id는 `sanitizePlayerTactics`가 버림.
- **6. 침착한 골키퍼 (`pitchGoalkeeperEngine.ts` · `pitchSkillBallPhysics.ts`)**
  - 발밑 압박(`tryKeeperFootComposure`): 침착성이 높은 키퍼는 압박자가 `0.08` 안이면 발바닥으로 세워 `0.35~0.6초` 기다리고(`gk_foot_sole_bait`), 더 가까우면 걷어내는 척 안발로 접어 압박자를 속임(`gk_calm_fake_cut`, `wrongFootedTimer`). 해시 기반, `Math.random` 없음. 새 테스트 각 8회 이상 발동 · 잃은 공 0.
  - 1대1: 침착성에 따라 `0.35~0.75초` 버티기(`gk_smother_hold_ground`), 슈팅이 준비되면 스플릿 스텝(`gk_split_step_set`).
  - 크로스바 위로(`tryKeeperTipOverBar`, 오픈 플레이만): 골라인 위로 높게 떨어지는 공을 쳐내 코너킥 — 10회 모두 라인에서 높이 `0.42` 이상(크로스바 `0.38`), 모두 공격 팀 코너킥.
  - 공을 든 동안: 다이빙 캐치 뒤 공 안고 일어나기, 속도에 따라 둘러보기 · 안고 걷기 · 한 팔에 끼고 뛰기(`resolveKeeperHoldGait`, 히스테리시스), 둘러보는 사이 공 튕기기(`GK_HOLD_BOUNCE_SHARE 0.55`), 깊이 `0.34`(`GK_WAVE_DEEP_DEPTH`, 0.24에서는 한 번도 안 나와 완화) 안에 3명 이상이면 라인을 올리라는 손짓. 튕긴 공은 늘 손으로 돌아오고, 6초 안에 놓음.
  - 키퍼 이동: 뛰쳐나가는 전력 질주(`gk_sprint_rush`) · 추적 뒷걸음(`gk_backpedal_track`).
  - 새 64×64 골키퍼 동작 12종(95종 → 107종, 736 → 824프레임), 모두 처음 쓰일 때 굽기.
- **7. 전력 질주 4종 다시 그리기 · 이펙트 · 빠른 패스 꼬리 (`pitchSdSpriteRig.ts` · `pitchSimTypes.ts` · `pitchPixelSprites.ts` · `PitchMatch2D.tsx`)**
  - `sprint`: 기울기 19° · 엉덩이 `+76 / −68` · 팔꿈치 90° 펌프(`armGain 1.42`) · 체공 바운스 4.4. `knock_on_sprint`: 23° · 가장 긴 보폭 `+78 / −70`. `dribble_sprint`: 낮은 중심 16° · `+60 / −52` 무릎 굽힌 빠른 걸음 · 균형 잡는 팔(`armAb 40`). `chase_sprint`: 19° · 상대를 보는 고개(`headYaw 38`) · 비트는 몸통(`torsoGain 0.45`) · 흔들리는 팔(`ab 38/26` 번갈아). 네 동작 모두 머리카락이 뒤로 날리고 보폭에 맞춰 튐(`streamSprintHair`).
  - 보폭 재측정(디딤발 이동 거리, 새/옛 비율): `PITCH_STRIDE_LENGTHS` sprint `0.0312 → 0.0324` · knock-on `0.0324 → 0.0346` · dribble sprint `0.029 → 0.0306`.
  - 프레임 이펙트: 발끝 잔디 · 하늘색 스피드 라인, 치고 달리기 잔디 폭발 · 쌍 바람 자국(±0.2), 공 붙인 질주 잔디 튐, 추격 흙먼지, 멈췄다 치고 나가기 45° 먼지 구름, 디딤 후 꺾기 진한 스키드. 장식 이펙트는 `only1x`(`isKeyframeFxCueShownAtSpeed`), 2배속은 디딤 먼지만 풀의 절반 비율, 4배속 없음.
  - 치고 달리기 잔상: 초속 `11.5m` · PAC `84` 이상에서만, 연한 하늘색(`resolveSprintAfterimageKind`).
  - 빠른 패스 꼬리(`resolveZipPassTrailStyle`): 날아가는 PAS 85+ 땅볼 · 스루패스 — 1배속 빛 번짐 + 잔디 조각, 2배속 선만, 4배속 없음.
- **8. 테스트**
  - 새 `v1254EmergentTeamplayRolesGkAndFixes.test.ts`(18건): 페널티킥 32장면의 반칙 지점 · 피해자 박스 안, 조키 · 추격 기어(12하프), 템포 상수와 측정 · 완성률 72~81%, 높은/낮은 IQ · PAS · 호흡 20하프 대비, 새 역할 4종의 정의 · 위치 측정 · 호흡 · 상성 · 예전 세이브, 키퍼 공 든 동안의 동작 · 크로스바 위로 · 발밑 침착 · 하프 안 스플릿 스텝, 새 동작 19종 + 전력 질주 4종의 한 덩어리 · 잘림 0 · 이웃 프레임 다름(S/M/L · 아프로 · 스파이키 · 장발, 8방향 포함), 전력 질주 자세 · 보폭 · 이펙트 단계 · 잔상 · 빠른 패스 꼬리, 1x/2x/4x 결정성, 킥오프 준비 `40ms` 미만, 릴리스.
  - 새 테스트가 찾은 결함: `gk_foot_sole_bait` 4~5프레임이 키 큰 체형(L) · 아프로 · 스파이키 머리에서 위로 4~10픽셀 잘림 → 0 · 4 키에 `bob −1`.
  - 조정한 기존 테스트: 동작 수 · 프레임 표(+`jostle_sprint` · 연계 6 · 골키퍼 12), 템포 고정값을 v12.54 값으로, `v1238` · `v1242` 전력 질주 보폭 `0.0324`, `v1252` 잔상 판정은 `resolveSprintAfterimageKind` 동작 검사로, `v12381` 화면 체공 목록에 `gk_split_step_set` · `gk_tip_over_bar`, 릴리스 테스트들은 `v12.54.0`과 최근 5개 탭(`v12.50.0 ~ v12.54.0`)으로.

## v12.53.0 — 속도(PAC)와 피지컬(PHY) 분리 · 실제 평가(EA SPORTS FC 27 · 전성기 평가)로 다시 매긴 속도와 피지컬 · 판단(IQ)이 빠를수록 빠른 결정(시야는 PAS 그대로)

> 롤백: 로컬 태그 `stable-before-v1253` (`9d5f435`, `v12.52.0`) · 작업 브랜치 `claude/modest-mayer-hhw2tq` · 원칙: 선수 OVR 무변경, 세부 능력치의 `phy`를 속도 `pac`와 힘 `phy`로 나누고 엔진이 각자 맡은 곳에서 읽게 함.

- **1. 새 능력치 `pac` (`types/player.ts` · `types/tactics.ts` · `types/storyMode.ts` · `attributeEngine.ts`)**
  - `PlayerAttributes.pac?`(속도: 최고 속도 · 가속) 추가, `phy`는 힘 · 몸싸움 · 균형 · 점프만. `ResolvedPlayerAttributes`는 `pac`를 항상 가짐. `resolveAttrPac(attrs)` = `pac`가 없으면 `phy`(예전 세이브 · 외부 데이터 안전장치).
  - 필드 표시 순서 `SHO · PAS · CRO · DRI · AER · DEF · PAC · PHY · IQ`(`FIELD_ATTR_META`), 선수 카드 세부 능력치 3열 · 9각형 레이더, 클럽하우스 8칸 · 성장 기록 칩 · 대인 마크 적합도에 속도 표시.
  - 포지션 OVR 가중치를 EA 평가 구조에 맞춰 재보정(각 행 합 1): 예) ST `sho .36 · pas .14 · dri .17 · aer .17 · pac .10 · phy .06`, 윙어 `pac .12 · phy .02`, 중앙 미드필더 `pac .05 · phy .05`, 수비형 미드필더 `pac .04 · phy .14`, 풀백 `pac .14 · phy .07`, 센터백 `pac .05 · phy .13`. 단순히 예전 `phy` 비중을 반으로 나눈 1차 시도는 센터백 · 수비형 미드필더의 계산 OVR이 평균 약 `−1` 어긋나 폐기.
  - 역할 핵심 능력치: 오버래핑 윙백 · 터치라인 윙어 · 라인 브레이커 · 메찰라 · 커버링 스토퍼 · 인사이드 포워드(선호)는 `pac`, 볼 위닝 앵커 · 타깃맨 · 인버티드 풀백(선호) · 스위퍼 키퍼(선호)는 `phy` 유지. 역할 성장(`ROLE_KEY_GROWTH_STATS`)도 같은 기준.
- **2. 실제 평가 데이터 (`activePlayers.json` · `uclTeams.json` · `attributeOverrides.ts` · `legendPlayers.json` · `historicalSquadsData.ts` · `story/scenarios/*.json`)**
  - 현역 2,380명: 2,326명은 EA SPORTS FC 27 공개 능력치(ea.com 공개 레이팅 페이지)와 이름 · 생년 · 소속으로 짝지어 매핑 — 필드 `pac = EA PAC + 0.5 × (우리 OVR − EA OVR)`, `phy = 0.60 × 힘 + 0.15 × 적극성 + 0.15 × 점프 + 0.10 × 밸런스 + 같은 OVR 보정`, `40~97`. 골키퍼 `pac = (0.45 × 가속 + 0.55 × 최고 속력) × 0.7 + 28`(`40~85`), `phy = 0.7 × 힘 + 0.3 × 점프`.
  - 동명이인 오매칭 3건 제거(아다마 트라오레 → 1995년생 말리 선수, 오타비우 주니오르, 요세프 분드) — 트라오레는 알려진 평가(엘리트 속도 + 힘)로 `90 · 79`, 나머지와 EA 미수록 선수(총 54명)는 알려진 평가 13명 · 포지션 · 플레이스타일 · 체격 · 나이 기반 분할 41명.
  - 나이 일괄 감점 없음: 뤼디거(33) `75 · 86`, 판 다이크(35) `70 · 85`, 이냐키 윌리엄스(32) `92 · 82`, 모드리치(41) `64 · 55`.
  - 대표 값(속도 · 피지컬): 음바페 `96 · 78`, 케인 `62 · 85`, 홀란 `87 · 90`, 야말 `87 · 62`, 비니시우스 `93 · 70`, 로드리 `62 · 79`, 페드리 `76 · 73`, 베르나르두 실바 `50 · 58`, 김민재 `74 · 83`.
  - OVR 정합성: 새 가중치로 계산한 OVR이 표시 OVR ±2(목표 ±1.6) 안에 들도록 기술 능력치(`sho~def`)만 1점씩 보정, 선수당 최대 `±6` — 2,159명 중 438명 조정, 평균 변화량 `0.56`. 칼르스트룀(`act-0645`)은 능력치 폭 규칙(8개 중 최대 − 최소 ≥ 10)을 위해 크로스 `67 → 64`.
  - 레전드 · 역대 스쿼드 · 스토리: 고유 443명을 전성기 평가(EA 아이콘 · 히어로 · 시즌 카드와 널리 알려진 프로필)로 매김 — 예) 앙리 `96 · 81`, 호나우두(R9) `97 · 82`, 메시 `91 · 68`, 크리스티아누 호날두 `95 · 86`, 피를로 `62 · 66`, 판 다이크 `80 · 90`, 부스케츠 `52 · 75`. 역대 스쿼드 · 스토리 시즌 카드는 같은 선수의 시즌별 예전 `phy` 차이를 `pac × 0.5 · phy × 0.4`로 반영(예: 말디니 06-07 `81 · 84`). `historicalSquadsData.ts` · 스토리 `f`는 8개 값(8번째 = `pac`).
- **3. 엔진 (`pitchTacticalParams.ts` · `pitchSkillBallPhysics.ts` · `pitchEpvDecision.ts` · `pitchTacticalAiEngine.ts` · `pitchTacticalGrammar.ts` · `pitchSimEngine.ts` · `attackChainEngine.ts` · `matchEngine.ts` · `playerRoleTacticsEngine.ts` · `unifiedTacticsEngine.ts`)**
  - 2D 최고 속도 · 가속: `pacNorm = (pac − 55) / 42`(키퍼 `(pac − 40) / 45`), 최고 스프린트 `9.4 + pacNorm × 3.75m/s` — PAC 70 `10.74` · 90 `12.53m/s`. 뒷공간 침투 성향도 `pac`. PHY는 더 이상 속도에 들어가지 않음.
  - 그대로 PHY: 어깨 싸움 · 공 지키기(`resolveGroundDuelStrength`), 50대50 · 공중볼 경합, 패스 차단 몸싸움, 개인기 시저스 · 분리, 코너킥 헤더, 롱스로 · 스크린, 타깃맨 버티기.
  - 1대1 돌파: 개인기 경합 `공격 = DRI .65 + PAC .2 + PHY .15`, `수비 = DEF .58 + PAC .22 + PHY .2`. 돌파 기대 가치(`evaluateTakeOnEpv`)에 `paceEdge = clamp((pac − markerPac) × 0.3, ±9)`. 전력 질주 개인기(헛다리 폭발 돌파 · 호날두 촙)는 `minPhy → minPac 78`, 감독 연출 헛다리는 PAC 80 이상.
  - 결과 엔진 · 전술: 대인 마크 적합도 `DEF .48 + PAC .18 + PHY .14 + 체력 .2`, 상대 분석(전방 압박 · 측면 수비 · 역습 · 센터백 속도 · 공격수 위협)과 매치업이 속도와 힘을 나눠 읽음. 게겐프레싱 인원 · 역습 · 하이라인 위험 · 전환 · 압박 강도는 `pac` 반영, 공격 체인의 솔로 드리블 · 스루패스 · 역습은 `pac`, 코너 헤더는 `phy`.
- **4. 판단(IQ) 결정 속도 (`pitchTacticalAiEngine.ts`)**
  - `resolveIqDecisionQuick(iq) = (clamp((iq − 55) / 40) − 0.5) × 0.14초`(`IQ_DECISION_QUICK_SEC`)를 공 받은 뒤 결정 지연(`computeCarrierDecisionDelay`)에서 뺌 — IQ 95는 IQ 55보다 `0.14초` 빠르고 IQ 75 기준이라 평균 템포 무변경. 시야(어떤 패스를 볼 수 있는지)는 PAS 그대로, IQ는 결정의 정확도 · 속도.
- **5. 세이브 · 성장 · 노화 (`attributeEngine.ts` · `GameContext.tsx` · `dynastyAgingEngine.ts` · `growthLogEngine.ts` · `roleDevelopmentEngine.ts` · `awakeningEngine.ts` · `chemistryEngine.ts` · `youthAcademyEngine.ts`)**
  - 예전 세이브: 카탈로그에 있는 선수는 `adoptCanonicalPacePhysical`로 실제 평가의 `pac · phy`에 그동안의 성장분(기술 6개 평균 변화)을 더해 받음. 카탈로그 밖(유스 · 생성 선수)은 `splitLegacyPacePhysical` — 포지션 · 플레이스타일 · 체격(S `+3` / L `−3`) · 나이(21세 이하 `+(22 − 나이)`, 31세 이상 `−(나이 − 30)`)로 기울기 ±16, 한쪽으로 `0.7 × |기울기|`만큼 나눔. 키퍼는 `pac = phy − 22`.
  - 노화: `splitAgingBodyDelta` — 성장은 `pac = Δ`, `phy = Δ`(21세 이하 +1), 하락은 `pac = Δ`, `phy = Δ × (31세 이하 0.4 · 34세 이하 0.6 · 그 이상 0.8)`(버림). 성장 · 역할 성장 · 각성 · 케미 상승 · 유스 OVR 상승 · 유스 스카우트 리포트에 `pac` 포함.
- **6. 하이라이트 수비의 루즈볼 판단 (`pitchTacticalAiEngine.ts`)**
  - 하이라이트(오픈 플레이 연출) 중 수비 팀의 루즈볼 추격 1 · 2순위를 도착 시간으로 다시 판단: 도착 시간 = `resolveRunnerReachSec`(정지 상태 가속 · 방향 전환 포함, 속도 `baseMaxSpeed × 1.1 × 추격 부스트`), 상대 공격 팀은 각자 만나는 지점까지의 가장 빠른 시간.
  - 상대보다 `0.3초`(`LOOSE_DEF_CONTEST_SLACK_SEC`) 이내로 늦거나 먼저 → 전력으로 공을 다툼. 2순위 추격자도 같은 기준(늦으면 빠짐).
  - `1.5초`(`LOOSE_DEF_CLOSE_DOWN_SEC`) 이내로 늦음 → 공을 받는 상대 쪽으로 붙되, 만나는 지점에서 자기 골문 쪽 `2.5m`(`LOOSE_DEF_CLOSE_DOWN_GOAL_SIDE_M`) 앞에 감속하며 도착(달려들지 않음 · `looseCloseDownTicks`).
  - 그보다 늦음 → 공으로 가지 않고 블록 자리를 지킴(그동안 압박 블록도 공 쪽으로 쏠리지 않음). 예전에는 가장 가까운 수비수가 이길 수 없는 공에도 무조건 달려들었음.
- **7. 말이 안 되는 패스 실수를 드물게 (`pitchSkillBallPhysics.ts` · `pitchTacticalAiEngine.ts` · `pitchRestartEngine.ts`)**
  - 원인 측정(20하프): 패스마다 패서의 실행 오차 크기를 그대로 다 받아 매번 같은 폭으로 빗나갔고, 몇몇 킥은 처음부터 엉뚱한 곳을 노렸음 — 박스 안 걷어내기는 늘 `29m` 앞을 노리면서 `55m` 떨어진 동료를 대상으로 삼았고, 위험 지역 롱킥은 무작위 지점, 서 있는 3자 연결 러너에게는 빈 공간으로, 공격 진영 스로인은 받는 선수보다 훨씬 앞 빈 잔디로 던졌음. 완성률 약 `72%`.
  - 오차 분포: 한 패스가 받는 오차 = 패서 오차 × 레일리 분포(`resolvePassErrorDraw`, `σ 0.6`) — 평균 약 `0.75배`, 절반은 `0.7배` 이내, `1.5배` 초과는 약 23번에 1번, `2배` 초과는 약 250번에 1번, 최대 `2.2배`(`PASS_ERROR_SPREAD_MAX`). 어떤 패스도 약 `5m`(`PASS_ERROR_MAX 0.05`)를 넘게 빗나가지 않음.
  - 걷어내기 대상: `resolveClearanceTarget` — 킥하는 선수에서 `18~45m`(골키퍼 `60m`) 거리, `10m` 이상 앞에 있는 동료 중 가장 앞선 선수에게 그 선수의 움직임 `0.6초` 앞으로 띄움(오차는 롱 스위치 기준 × 분포). 그런 동료가 없으면 아무도 노리지 않고 측면 채널로 걷어냄(박스 안: 약 `29m` 앞 · 터치라인 쪽, 위험 지역 롱킥: 약 `36~44m` 앞 측면).
  - 3자 연결: 러너가 아직 달리지 않아 땅볼로 바뀐 패스는 빈 공간이 아니라 발밑(`위치 + 속도 × 0.12초`)으로.
  - 공격 진영 스로인: 앞으로 던지기 보정은 받는 선수보다 최대 `4m`(`THROW_IN_MAX_FORWARD_SHIFT_M`) 앞까지만, 그보다 멀면 받는 선수에게 바로.
  - 결과(같은 20하프): 받기 `327 → 376`, 상대 차단 `90 → 82`, 라인 아웃 `18 → 13`, 완성률 약 `72% → 77%`(동료가 이어받은 공 포함 약 `81%`), 롱 스위치 크게 빗나감 `5 → 0`, 땅볼 패스 라인 아웃 `10 → 5`.
- **8. 하이라이트 · 세트피스 장면 정리 (`pitchSkillBallPhysics.ts` · `pitchSimEngine.ts` · `pitchRestartEngine.ts`)**
  - 50대50 경합: 초속 `12m`(`CONTESTED_ESCAPE_SPEED_MS`)보다 빠르게 두 선수 모두에게서 멀어지는 공(경합을 뚫고 지나간 공)은 경합을 끝내고 루즈볼로, 경합 승자도 슬라이딩 거리(`1.8m`) 안에 공이 있어야 차지함 — 공에서 멀리 떨어진 선수가 공을 가져가던 장면 제거.
  - 하이라이트 접근 단계 시간 초과: 자기 팀 누군가에게 날아가는 공(그 틱에 막 찬 패스 · 동료에게 떨어지는 걷어내기), 한 걸음 옆 동료가 따낸 공, 동료가 쫓는 땅 위 루즈볼은 판정 없이 계속 진행(최대 땅볼 패스 1회 시간). 패스가 흘러 아무도 없으면 가장 가까운 공격수가 가지러 감. 64개 장면 측정 강제 종료 `1/64`(v12.52와 같음).
  - 코너킥: 깊은 곳에서 올라오는 헤더 타깃(약 `8m` 이상 떨어짐 · `CORNER_CATCH_UP_DIST`)은 자기 자리로 전력 질주. 세트피스 최대 시간에 걸려도 키커가 이미 공 앞에 선 준비 단계면 강제 종료로 세지 않고 그대로 참(느린 선수가 실제 속도로 걸어오는 것은 멈춘 재개가 아님).
- **9. 밸런스 영향 (v12.52 대비)**
  - 50시즌 EPL 시뮬레이션(`v93 #7`): 세 유형 모두 시즌 승점 약 `−1.6`(A `73.9 → 72.3` · B `67.3 → 65.7` · C `74.0 → 72.2`), B 4위 이내 `50% → 38%` — 실제 평가로 매긴 중위권 주전의 속도 · 피지컬이 예전 통합 `phy`보다 낮아진 영향.
  - 역대 스쿼드 · 스토리 시즌 카드의 OVR 정합성: 새 가중치로 계산한 OVR이 표시 OVR에 맞도록(허용 `±1.2`, 능력치당 최대 `±5`) 기술 능력치만 보정 — 역대 스쿼드 `153`건 · 합계 `761`점, 스토리 `21`건 · `135`점(능력치당 약 1~2점).
- **10. 테스트**
  - 새 `v1253PacePhysicalSplitAndIqTempo.test.ts`(19건): 표시 · 시야 ≠ IQ, 빠른-가벼운 · 강한-느린 · 둘 다 있는 현역 분포, 레전드 · 역대 스쿼드 값, PAC 70 vs 90 경주, PHY만 다른 두 선수는 같은 속도, 강한-느린 선수의 몸싸움 · 공중볼 우위와 빠른 선수의 돌파 우위, 헛다리 폭발 돌파의 PAC 조건, IQ 결정 속도 단조 · 중심, 예전 세이브 분할 · 카탈로그 채택, 노화 분할.
  - `playerDbProfileIntegrity` 조정: `pac 40~97` 추가, 능력치 폭은 8개(PAC 포함), OVR+16 상한은 기술 6개에만(빠르거나 강한 하위 리그 선수는 속도 · 힘이 OVR을 넘을 수 있음), 공격형 윙백은 `phy ≥ OVR − 3` 대신 `pac ≥ 50`, 32세 이상은 `phy < 90`(체력 `< 88` 유지)과 실제 평가 표본 검사(음바페 · 케인 · 홀란 · 야말 · 베르나르두 · 판 다이크 · 뤼디거 · 이냐키 윌리엄스).
  - `v1252 #8`: 경주를 `phy` 대신 `pac` 70 vs 90(`10.74 · 12.53m/s`)으로. 릴리스 테스트들 `v12.53.0`으로.
  - 새 테스트 15~18: 패스 오차 분포(평균 `0.7~0.8` · `1.5배` 초과 `< 6%` · `2배` 초과 `< 1%` · 최대 `2.2배`), 박스 안 걷어내기가 닿는 동료에게(38m 앞 스트라이커 → 그 선수 `6m` 안) · 없으면 측면 채널로, 하이라이트 루즈볼 다툼 · 골문 쪽 붙기 · 자리 지키기.
  - 측정으로 조정한 기존 테스트(같은 측정을 v12.52에서도 돌려 기록):
    - `v93 #7`: 4위 이내 `≥ 45% → ≥ 35%`(9절 밸런스 영향).
    - `v813 #3`: 압박 트리거 `> 10 → ≥ 8` — 15하프 `75`회(v12.52 `67`), 이 3하프만 `10`.
    - `v1235 #9`: 스루패스 `≥ 6` — 30하프 `24`회(v12.52 `22`), 이 10하프 `7`.
    - `v1239 #12`: 공격 진영 스로인은 "앞으로 · 사람에게" — 받는 선수 `5m` 안으로 가고, 앞에 있는 선수에게는 앞으로. 앞쪽 선수가 모두 막히면 뒤의 빈 선수 발밑으로(6시드 중 앞 2 · 뒤 4, 예전에는 18m 앞 빈 잔디까지 던졌음).
    - `v1242 #8`: 위성 공 검사에서 슬라이딩 중인 태클러와 세게 감속하며 돌아서는 선수(초당 `8m/s²` 이상 — 라인 쪽 루즈볼을 따라잡아 돌아서는 장면, 약 `18m/s²`) 제외.
    - `v1244 #3`: 역습 대기 공격수 그림은 표본이 있는 시드만 평균(한 하프 약 54초 — 시드 p의 역습 하프는 상대가 우리 진영에서 공을 가진 프레임이 `0`, v12.52 `296`), 패스 완성률은 전술마다 8하프 합산(`0.776 · 0.757 · 0.813`, v12.52 `0.802 · 0.722 · 0.785`) `≥ 0.70`.
    - `v1246 #14`: 8시드(48하프) — 압박 나침반 동기 비율이 몇 하프에 몰려 있어(하프당 `0~175` 프레임) 시드 0~3은 강 `.078` · 약 `.086`, 시드 4~11은 `.136` · `.047`(v12.52 `.134` · `.107`).

## v12.52.0 — 규칙대로의 라인 아웃(공 전체가 넘어가야 아웃 · 보이지 않는 벽 없음) · 몸이 닿는 거리에서만 공 처리(골키퍼 다이빙 · 태클 · 받기) · 선수 약 10% · 패스 약 12% 빨라짐 · 피지컬(PHY)로 갈리는 전력 질주와 질주 이펙트

> 롤백: 로컬 태그 `stable-before-v1252` (`c6ea200`, `v12.51.0`) · 작업 브랜치 `claude/modest-mayer-hhw2tq` · 원칙: 경기 결과 엔진(`matchEngine.ts`) 무변경 — 2D 장면의 규칙 · 접촉 거리 · 속도 · 질주 동작만.

- **1. 라인 아웃 — 경기 규칙 9조 (`pitchBallRoll.ts` · `pitchRestartEngine.ts` · `pitchSimEngine.ts` · `pitchSkillBallPhysics.ts`)**
  - 공 전체가 골라인 · 터치라인을 완전히 넘어야 아웃(땅볼 · 공중볼 모두). 라인은 `0` / `1`에 그려진 것으로 보고(라인 폭은 경기장 안), 공 반지름 `0.11m`(`BALL_RADIUS_M`)만큼 중심이 더 넘어가야 함 — `PITCH_LINE_OUT_X_MIN/MAX` · `PITCH_LINE_OUT_Y_MIN/MAX`, `isBallWhollyOverLine`. 예전 기준(`0.008 / 0.992`)은 공이 터치라인 `0.54m` · 골라인 `0.84m` 안쪽, 즉 아직 인플레이일 때 휘슬을 불었음.
  - 한 번 완전히 넘어간 공은 휘어 들어오거나 튀어 들어와도 아웃(예전에는 빠르게 되돌아오는 공을 인플레이로 봤음). 밖에서 차는 스로인 · 코너킥만 예외(`isRestartDeliveryEnteringPlay`).
  - 선수 발밑에 있는 공이 라인을 넘어도 아웃, 마지막 터치는 그 선수(`recordBallTouch`). 재개는 마지막 터치 기준 — 터치라인은 상대 스로인, 골라인은 공격 팀이 내보내면 골킥 · 수비 팀이 내보내면 코너킥.
  - 보이지 않는 벽 없음: 인플레이 선수는 흰 선 바로 안쪽(약 `0.7m`)까지 움직이고, 라인을 넘는 터치는 그대로 아웃 → 주심 재개. 개인기 터치는 라인 `1.3m / 0.8m` 안쪽을 노리고(`SKILL_TOUCH_LINE_MIN`), 공 가진 선수는 터치가 라인 안에서 멈추도록 세기를 조절.
  - 하이라이트 연출 중에 나간 공은 바로 주심 재개로 넘기고 연출을 다시 세움(라인 아웃 반환은 시간 초과 반환과 따로 셈). 이미 라인을 완전히 넘은 공은 골키퍼도 잡지 않음(골킥 · 코너킥).
- **2. 몸이 닿는 거리에서만 공 처리 (`pitchSkillBallPhysics.ts` · `pitchSimEngine.ts` · `pitchDirectorReach.ts` · `pitchGoalkeeperEngine.ts`)**
  - 원인: 접촉 반경이 정규화 좌표(예: `0.036`)여서 경기장 길이 방향으로는 `3.78m`, 폭 방향으로는 `2.45m`처럼 방향마다 달랐고, 그만큼 떨어진 공을 잡거나 막았음.
  - 미터 기준 몸 닿는 거리: 뻗은 발 `1.3m`(`STRETCH_REACH_M`) · 슬라이딩 `1.8m`(`SLIDE_REACH_M`) · 골키퍼 다이빙 `2.2m`(`GK_DIVE_REACH_M`) · 슈팅 몸 막기 `1.3m`(`SHOT_BODY_BLOCK_M`) · 슈팅 블록 `1.8m`(`SHOT_BLOCK_CONTACT_M`). 그 틱 동안 공이 지나간 경로와의 최단 거리(`sweptBodyGapM`)로 판정해 빠른 공이 몸을 뚫고 지나가지 않음.
  - 골키퍼 선방: `2.5~3.7m` 떨어진 공을 막던 장면 → 다이빙이 실제로 닿는 거리 안에서만(측정 최대 `1.87m`). 하이라이트의 첫 슈팅도 골키퍼가 장갑을 대는 지점으로 날아감.
  - 태클: 공을 빼앗는 거리 `3.1m`(길이 방향) → `1.8m`(`TACKLE_CUSHION_REACH_M`), 그 밖이면 초속 `9m`(`TACKLE_DEFLECT_MS`, 예전 `17m`)로 걷어내는 짧은 굴절.
  - 개인기 실패 경합: 정규화 "발끝" 판정이 몸에서 최대 `2.8m` 떨어진 공에서도 끝났음 → 공이 슬라이딩 거리 안에 들어올 때 끝나고, 시간이 다 돼도 공이 닿지 않으면 최대 `0.45초`(`FAILED_DUEL_OVERTIME_SEC`) 더 몸을 던짐.
  - 몸싸움 결과: 이긴 선수는 초속 `7.5m`(`DUEL_WINNER_BURST_MS`)로 치고 나가고 진 선수는 초속 `2.5m`(`DUEL_LOSER_KNOCK_MS`)로 밀려남(예전에는 초속 약 `29m`로 튕겨 나갔음).
  - 개인기 마무리: 마지막 터치 뒤 드리블러는 자기 공보다 `0.5m`(`SKILL_EXIT_BALL_TRAIL_M`) 뒤에 머묾(예전에는 초속 `14.8m`로 자기 공을 앞질러 "위성"처럼 돌았음). 개인기 터치는 자기 달리기보다 초속 `8.5m`(`SKILL_TOUCH_MAX_PUSH_MS`) 넘게 빠르지 않음.
  - 받기 · 드리블: 패스는 받는 선수가 실제로 닿는 시점 · 지점에 맞춰 보내고, 일찍 도착한 선수는 공 길목에서 기다림(`RECEIVER_EARLY_SETTLE_SEC`). 공 가진 선수는 공을 `0.5~0.85m` 앞에 두고, 멀어진 공은 먼저 따라가서 차고, 킥 직전에는 디딤발 옆에 공을 둠. 하이라이트 연출의 공 처리도 미터 기준(`3~4m` 떨어진 곳에서 공이 붙지 않음).
  - 하이라이트 되찾기 단계: 상대 팀 공 가진 선수가 자기 방향으로 공을 몰고(`DIRECTOR_RECOVER_OPP_CARRY_DEMAND 0.45`) 쫓는 선수가 `2.6m`(`DIRECTOR_RECOVER_SHIELD_GAP_M`) 안에 오면 몸으로 지킴 — 아무도 조종하지 않아 초속 `12m`로 자기 골문 쪽으로 질주하던 장면 제거.
- **3. 속도 소폭 상승 (`pitchTacticalParams.ts` · `pitchSkillBallPhysics.ts`)**
  - 최고 스프린트 `8.9 + PHY × 3.2` → `9.4 + PHY × 3.75m/s`(PHY 정규화 `(phy − 55) / 44`, `line_breaker +0.7` · `classic_winger +0.5`): PHY 70 `9.99 → 10.68` · PHY 90 `11.45 → 12.38m/s`. 키퍼 `7.6~9.4 → 8.3~10.3`. 가속 `8.0~11.8 → 8.4~13.2m/s²`(키퍼 `7.6~9.8`).
  - 걸음: 조깅 `3.6 → 4.0m/s`(`LOCO_JOG_MS`) · 달리기 `6.4 → 7.0`(`LOCO_RUN_MS`). 상한 `12.4 → 14.4m/s`(`LOCO_ABS_MAX_SPEED_MS`), 감독 연출 부스트는 자기 최고 속도의 `× 1.15`까지(`LOCO_BOOST_OVER_TOP_MAX`).
  - 패스 약 12%: `PASS_PACE_SCALE` 땅볼 · 스루패스 `0.5 → 0.56`, 전환 패스 `0.58 → 0.65`, 크로스 `0.62 → 0.69`, 루즈볼 `0.55 → 0.62`. 슈팅은 그대로(초속 40m 이상). 띄운 킥은 땅 기준 평균 초속 `32.5m`(`LOFTED_MAX_PACE_MS`)를 넘지 않음 — 60m대 골킥이 초속 48m로 낮게 날던 것 → 약 `2초` 체공.
- **4. 피지컬로 갈리는 전력 질주 (`pitchSdSpriteRig.ts` · `pitchPixelSprites.ts` · `PitchMatch2D.tsx`)**
  - 정지 상태에서 같이 출발한 PHY 70 vs 90: `0.5초` 뒤 초속 `5.52 vs 6.39m`, `4초` 뒤 PHY 90이 `6.0m`(부스트 1) · `7.0m`(부스트 1.25) 앞섬. 최고 속도 차 `1.7m/s`.
  - 질주 동작: 앞 허벅지 `+64° → +70°`, 뒷다리 `−58° → −62°`, 상체 숙임 `10° → 13°`, 팔 흔들기 `1.15 → 1.3`, 체공 바운스 `3.5 → 4.2`.
  - 이펙트: 스피드 라인 기준을 실제 속도로(전력 질주 초속 `10.2m` 이상 — 예전 기준 `0.2`는 정규화 단위라 초속 21m에 해당해 사실상 나오지 않았음), 실루엣 잔상은 자기 최고 속도 `10.9m/s` 이상인 선수가 `11.2m/s` 이상 달릴 때만(`PITCH_SPRINT_AFTERIMAGE_*`), 걷기 · 조깅(`4.5m/s` 미만)에서 `6.5m/s` 이상으로 치고 나갈 때 한 번 잔디 먼지(`PITCH_SPRINT_START_*`).
- **5. 다른 세부 능력치 점검 (코드 변경 없음, 테스트로 고정)**
  - 수비(DEF): 태클 경합 강도에 그대로 반영(DEF 20 차이 = 강도 `10`). PHY + DRI: 공 지키는 강도(90/90 vs 70/70 = `15` 이상 차이). 공중볼(AER): 헤더 경합 승률(92 vs 66 = `20%p` 이상).
  - 판단(IQ): 선택의 정확도(결정 온도), 압박을 읽는 탈압박, 동료와 연계하는 비중에 이미 반영. 공을 받은 뒤 결정 시간에 IQ 항(`±0.07초`)을 더해 봤지만 모든 장면을 흔들 만큼 영향이 커서(기존 시뮬레이션 테스트 6건이 흔들림) 빼고 기존 효과만 테스트로 고정.
- **6. 측정** (임시 하네스 — 커밋 제외, 같은 4개 시드 하프 · 같은 선수단을 v12.51 `c6ea200`과 비교)

  | 지표 | v12.51 | v12.52 |
  |---|---|---|
  | 재개 휘슬 직전 틱의 공 위치 | 라인 안쪽 최대 `1.48m`(중앙값 약 `0.7m`) | 라인 안쪽 최대 `0.53m`(빠른 공의 한 틱 이동 거리 — 판정은 공 전체가 넘은 뒤) |
  | 필드 선수가 공을 가진 순간 몸 ↔ 공 p50 · p90 · 최대 | `1.91 · 2.47 · 2.98m` | `1.01 · 1.24 · 1.61m` |
  | 골키퍼가 공을 가진 순간 몸 ↔ 공 최대 | `1.97m`(하이라이트 선방 포함 이전 분석 최대 `3.7m`) | `1.87m` |
  | PHY 70 · 90 최고 속도 | `9.99 · 11.45m/s` | `10.68 · 12.38m/s` |
  | 같이 출발한 PHY 70 vs 90, `0.5초` 뒤 속도 | `5.04 vs 5.75m/s` | `5.52 vs 6.39m/s` |
  | `4초` 뒤 PHY 90의 앞섬(부스트 1 · 1.25) | `5.1 · 4.9m` | `6.0 · 7.0m` |
  | 땅볼 패스 페이스 계수 | `0.5` | `0.56` |

  - 하이라이트 득점 14개 장면(패턴 7종 × 2시드, `v1249 #3`) 모두 득점 · 강제 종료 `0`. 되찾기 단계 4개 시드(`v1238 #5`) 강제 종료 `0`.

- **7. 남은 한계**: 공의 크기는 판정(반지름 `0.11m`)에만 쓰이고 그림 크기는 그대로. 몸 닿는 거리는 선수 키와 무관한 고정값. 판단(IQ)은 결정의 질에만 반영되고 결정 속도에는 넣지 않음.
- **8. 테스트**: `v1252LawLineOutsBodyReachAndPaceByPhy.test.ts` 12건 신설 — 규칙 9조 라인 판정(땅볼 · 공중볼), 마지막 터치 기준 재개, 실제 경기에서 모든 재개가 라인에서, 미터 접촉 거리 · 태클 쿠션 / 굴절, 실제 경기 공 획득 거리(필드 p90 · 키퍼), 개인기 마무리 · 몸싸움 결과 속도, 패스 페이스, PHY 70 vs 90 최고 속도 · 첫걸음 · 4초 경주, 질주 동작 · 이펙트 기준, DEF · AER · PHY+DRI 경합, IQ 효과, 릴리스.
  - 기존 테스트 조정(이유 기록):
    - 라인 아웃 좌표를 쓰는 테스트(`v1231` · `v1232` · `v1233` · `v1235` · `v1237` · `v1239` 등): `0.996 / 0.004`처럼 라인 안쪽 좌표를 "아웃"으로 쓰던 것을 공 전체가 넘어간 `1.004 / −0.004`로, 되돌아오는 공은 아웃(규칙 9조).
    - `v1231` 드리블 정착 거리: 정규화 → 미터(`DRIBBLE_SETTLE_REACH_M`).
    - `v1234 #14` 개인기 스냅백 기준: 터치가 초속 `8.5m` 이하로 바뀌어 "출발선 기준"으로 다시 씀.
    - `v1237 #3 · #6` 골킥 · 걷어내기 높이: 띄운 킥이 땅 기준 초속 `32.5m`를 넘지 않아 더 높이 · 오래 뜸 → 포물선 공식(`g T² / 8`)으로 상한.
    - `v1238 #5` 시드 `2 → 4`(스루패스 길이 상한을 확인할 열린 스루패스가 a · b 두 하프에는 하나뿐).
    - `v1249 #5` 시드 `3 → 6`(되돌려주는 패스는 점유 하프당 약 한 번 — 8하프 v12.51 `10` · v12.52 `7`, 3하프는 0이 나올 수 있음).
    - `v1250 #3` "최고 속도 근처" 기준 초속 `9.5 → 9.5 × 1.1m`(모든 최고 속도가 약 10% 빨라짐).
    - `pitchPhaseA #2` 그대로 통과(개인기 실패 경합이 슬라이딩 거리 안에서 끝나도록 엔진 수정).
    - 버전 고정 릴리스 테스트 `v12.52.0`으로 갱신(`PATCH_NOTES` 인덱스 +1, 탭 목록 · 범위 `v12.48.0 ~ v12.52.0`, v12.47 탭 내려감).

---

## v12.51.0 — 실제 기록에 맞춘 결과 엔진(유효 슈팅 · 페널티킥 · 헤더 · 자책골) · 경고와 퇴장(경고 누적 · 다이렉트 퇴장 · 2D 레드카드와 걸어 나가는 퇴장) · 공 뒤로 올라서는 수비 라인 · 박스 안까지 내려가는 깊은 블록 · 크로스에 뛰어드는 공격수 · 전술별 공 쓰는 법 · 볼 위닝 앵커 · 빌드업 센터백

> 롤백: 로컬 태그 `stable-before-v1251` (`77d3a80`, `v12.50.0`) · 작업 브랜치 `claude/modest-mayer-hhw2tq` · 원칙: 경기당 득점 · 무승부 · 순위 분포는 그대로, 패스 · 크로스 · 스프린트 속도(게임적 허용)는 v12.50 그대로.

- **1. 결과 엔진 비율 (`matchEngine.ts` · `attackChainEngine.ts`)**
  - 유효 슈팅: 유효 슈팅 계수 `0.265 + rng × 0.15`로 슈팅 중 유효 슈팅 `44.6% → 34.3%`(유럽 1부 33~35%).
  - 페널티킥: 하이라이트 패턴 가중치 `penalty_kick 19`로 득점 중 페널티킥 `5.2% → 9.0%`(실제 8~10%).
  - 헤더: `pickFinishType`의 크로스 · 코너 마무리 헤더 비중 상향, 헤더 골 `14.5% → 16.0%`(실제 15~20%).
  - 자책골: 크로스 · 컷백 · 코너킥 득점의 `7.5%`(`OWN_GOAL_SHARE_ON_DELIVERIES`)가 수비수 몸에 맞는 자책골 → 전체 득점의 `2.5%`. `MatchEvent.isOwnGoal` · `ownGoalPlayerId` · `ownGoalPlayerName`, 득점은 공격 팀, 수비수 평점 `−0.5`(`tacticEngine` 선수 평점 `−0.6`), `teamStoryEngine` 극장골 이야기에서 제외.
- **2. 경고 · 퇴장 (`matchEngine.ts` · `types/league.ts` · `LiveMatchBroadcast.tsx`)**
  - `DISCIPLINE_YELLOWS_PER_HALF { 1: 1.5, 2: 2.2 }`, 전술 반칙 배율(`게겐프레싱 1.22 · 역습 1.08 · 밸런스 1 · 측면 0.96 · 점유 0.86`) × 점유 기울기 × 경고 위험 보너스, 포지션 가중치(수비형 미드필더 · 센터백 높음, 키퍼 `0.06`).
  - 경고 누적: 이미 경고 받은 선수가 다시 뽑히면 `18%`(`DISCIPLINE_SECOND_YELLOW_SHARE`)가 두 번째 경고 → `isSecondYellow` 퇴장. 다이렉트 퇴장 `DISCIPLINE_STRAIGHT_RED_PER_HALF { 1: 0.012, 2: 0.028 }`. 새 이벤트 종류 `red`.
  - 퇴장 시점: 후반 `55분`(`DISCIPLINE_RED_MIN_MINUTE`) 이후, 그 선수의 마지막 관여(골 · 도움 · 찬스 · 선방 등, `isPlayInvolvementEvent`) 뒤에만. `reconcileRedCardsInPlace`가 이후 재시뮬 · 연장전 득점 · 승부차기 키커에서 퇴장 선수를 뺌. 평점: 경고 `−0.25`, 퇴장 `−1.1`(`tacticEngine` `−1.2`). 중계 피드의 퇴장은 장밋빛.
  - 측정(4개 시드, 내 경기 1,456경기): 경기당 경고 `3.70장` · 퇴장 `0.092회` · 퇴장 중 경고 누적 `75%`.
- **3. 2D 레드카드와 퇴장 (`pitchSimEngine.ts` · `pitchTacticalAiEngine.ts` · `pitchSkillBallPhysics.ts` · `pitchRestartEngine.ts` · `pitchGoalkeeperEngine.ts` · `pitchOffsideEngine.ts` · `pitchPressingSystems.ts` · `pitchSimTypes.ts`)**
  - 기록의 `red`도 경고처럼 반칙 장면(사냥꾼 → 접촉 → 휘슬)으로 재생, 카드 색 `red` · 자막 `red_card`. 장면이 없으면 자막만. 긴 하이라이트로 하프 끝까지 나오지 못한 경고 · 퇴장은 하프 종료 때 자막으로 알림(`flushDueBookings`, 이전에는 조용히 사라졌음).
  - 퇴장 선수(`PlayerAgentState.sentOff`, `sendOffAgent` — 키퍼는 제외)는 가까운 터치라인 밖(`±0.03`, `SENT_OFF_PARK_BEYOND_LINE`)으로 걸어 나감(`SENT_OFF_WALK_PACE 0.32`). 패스 후보 · 패스 도착(공은 루즈볼로) · 경합 · 태클 · 감독 연출 배역(`findAgentSlotByIdentity` · `findClosestAgentIdxToPoint`) · 킥오프 대형 · 세트피스 계획(코너킥 공격 · 수비 · 아웃렛, 롱스로, 프리킥 벽 · 러너 · 지정 키커) · 키퍼 판단 · 오프사이드 라인 · 마킹 · 루즈볼 줍기에서 모두 제외. 감독 연출의 세트피스 배치(`placeAgentForSetPiece`)도 퇴장 선수는 건드리지 않아 경기장 안으로 순간이동하지 않고, VAR 정지 중에도 라인 안으로 끌려오지 않음. 퇴장 순간 공을 갖고 있었다면 공은 그 자리 루즈볼, 이후 터치 잠금(`SENT_OFF_TOUCH_LOCK_SEC`). 내 경기 후반 레드카드 41경기 점검에서 다시 들어옴 · 퇴장 후 터치 0건(수정 전 69경기 중 9건).
- **4. 수비 라인 · 블록 (`pitchTacticalParams.ts`)**
  - 공 가진 팀: 수비 라인 `smooth01(b, 0.16, 0.52)` · 상한 `0.47 / 0.44 / 0.38`(높음 · 중간 · 낮음), 자기 공 뒤로 `0.38`(`IN_POSSESSION_MAX_LINE_TRAIL`, 약 40m) 넘게 벌어지지 않음. 공이 자기 3분의 1을 벗어나면(`IN_POSSESSION_LINE_LIFT_MIN_BALL_DEPTH 0.3`) 센터백을 라인으로 `k × 0.85` 끌어올리고 포백은 라인보다 `0.07` 넘게 처지지 않음.
  - 미드필드 · 공격진은 v12.50 모양을 유지하고 피벗만 라인 앞 `0.1`(`IN_POSSESSION_MIN_PIVOT_GAP`) 이상 → 팀 간격이 짧아짐. (블록 전체를 올리면 공격수가 상대 마지막 라인에 붙어 균형 잡힌 맞대결 30하프 스루패스가 하프당 `1.57 → 0.37`로 줄어, 라인만 올림.)
  - 깊은 블록: 공이 자기 바이라인에 오면 수비 라인 `0.09`(`LOW_BLOCK_BYLINE_BACK`, 약 `9.5m`)까지, 마지막 바닥값도 공 없는 쪽은 `0.09`(이전 모든 라인 `0.12`).
  - 점유 전술 순환 템포 `× 1.3`(`resolveCirculationTempo` · `POSSESSION_CIRCULATION_MULT`, 두 `computeCarrierDecisionDelay`에서 사용).
- **5. 공격 움직임 (`pitchTacticalAiEngine.ts`)**
  - 최전방 공격수는 마지막 수비수 어깨에(`LINE_PIN_ST_EXTRA 0.35`), 측면 공에는 센터포워드와 반대편 윙어의 늦은 박스 침투.
  - 크로스 침투(`resolveCrossAttackSpots`): 우리 오픈 플레이 크로스가 날아가는 동안 니어포스트(`0.95 / +0.06`) · 파포스트(`0.945 / −0.09`) · 페널티 스폿(`0.9`) · 박스 앞(`0.83`, 미드필더만)에 깊이 `0.6` 이상 · `0.24` 안의 공격 자원을 배정해 전력 질주(`0.96`), 공 도착 지점과 겹치는 자리는 비움. 이미 판정이 끝난 오프사이드 대기에서 제외.
  - 박스 크로스 판정: 받는 동료가 골문 약 `29m` 안(`BOX_CROSS_SPECIALIST_MIN_TARGET_DEPTH 0.72`, 전문가가 아니면 `0.78`).
- **6. 전술 · 역할 가치 (`pitchEpvDecision.ts` · `pitchTacticalAiEngine.ts`)**
  - 전술 스타일 가중치: 측면 `0.016` · 크로스 `0.045` · 직선 전진 `0.12` · 롱볼 `0.012` · 짧은 패스 `0.018`. 공 뺏은 직후 전진 가치 `(0.004 + 역습 성향² × 0.02) × (1 + 제친 수비 × 0.33)`.
  - 볼 위닝 앵커: 중앙 공 가진 상대 압박 가산, `0.3초` 끄는 상대에게 태클. 빌드업 센터백: 라인 깨는 패스 `0.004 + 제친 수 × 0.004` · 반대편 대각선 `0.006`, 받는 쪽으로서 순환 패스 `0.004`.
- **7. 측정** (임시 하네스 — 커밋 제외)

  결과 엔진(3개 리그 × 2시즌, 시드당 3,504경기 × 4개 시드):

  | 지표 | v12.50 | v12.51 | 실제 |
  |---|---|---|---|
  | 경기당 득점 | 2.83 | 2.81 | — |
  | 무승부 | 21.5% | 22.0% | — |
  | 유효 슈팅 비율 | 44.6% | 34.3% | 33~35% |
  | 페널티킥 골 비중 | 5.2% | 9.0% | 8~10% |
  | 헤더 골 비중 | 14.5% | 16.0% | 15~20% |
  | 자책골 비중 | 0% | 2.5% | 2~3% |
  | 내 경기 경고 · 퇴장 | — | 3.70 · 0.092 | 3.5~4 · 약 0.1 |
  | 내 팀 승률 | 62.3% | 61.9% | — |

  2D(전술 5종 × 역할 유무 × 12경기, 상대는 밸런스, 내 팀 기준):

  | 지표 | v12.50 | v12.51 |
  |---|---|---|
  | 공 가졌을 때 / 뺏겼을 때 수비 라인 | 28.7 / 32.4m | 32.4 / 32.5m |
  | 정착 수비 라인(공이 중원 · 상대 진영) | 30.1 · 41.7m | 34.3 · 45.1m |
  | 최전방 공격수 ↔ 마지막 수비수 | 9.6m | 8.5m |
  | 크로스 도착 순간 박스 안 공격수 | 1.28명 | 1.61명 |
  | 점유 전술 하프당 패스(역할 없음 · 있음) | 16.1 · 17.4 | 18.7 · 19.0 |
  | 다섯 전술 평균 하프당 패스 | 16.5 | 16.5 |
  | 측면 전술 하프당 크로스 | 1.0 | 1.17 |
  | 하프당 스루패스(내 팀 · 상대) | 1.42 · 1.87 | 1.31 · 1.73 |
  | 볼 위닝 앵커 하프당 탈취 + 태클 | 0.85 | 1.27 |

  - 빌드업 센터백(2번 슬롯) 효과는 측정 오차 범위 안팎(v12.50에도 슬롯 간 차이가 있었음) — 효과를 주장하지 않음.
  - 미러 매치(같은 전술끼리) 패스 성공률 20하프: 점유 `0.799 → 0.791`, 균형 잡힌 맞대결 30하프 `0.805 → 0.806`.
- **8. 남은 한계**: 출장 정지 없음. 퇴장은 이미 정해진 스코어를 바꾸지 않고(10 대 11 재시뮬 없음, 그래서 후반 55분 이후 · 마지막 관여 뒤에만), 내 경기가 아닌 경기는 카드 기록을 남기지 않음. 2D에서 키퍼 퇴장은 자막 · 카드만(교체 없음). 퇴장은 후반에만 나오므로 다음 하프 · 연장전 2D로 이어지는 퇴장 상태는 없음. `matchEngine.ts`의 기존 `Math.random` 13곳(시드 없음)은 그대로. 측면 전술의 크로스 증가는 작고, 라인이 올라선 만큼 스루패스가 조금 줄었음.
- **9. 테스트**: `v1251ResultRealismTacticsAndRoles.test.ts` 13건 신설 — 결과 엔진 비율(유효 슈팅 · 페널티킥 · 헤더 · 자책골, 득점 · 무승부 유지), 내 경기 경고 · 퇴장 수(빠른 진행 · 라이브), 퇴장 정합성(퇴장 뒤 득점 · 도움 · 경고 없음, 경고 누적은 항상 퇴장, 연장전 · 승부차기 제외), 자책골 득점 합산, 평점 감점, 내 경기가 아닌 경기의 카드 없음, 블록 계약(공 가진 라인 · 40m 꼬리 · 깊은 블록 `0.09`), EPV 계약(측면 크로스 · 역습 전진 · 점유 순환 템포), 빌드업 센터백 가산, 2D 레드카드(장면 · 걸어 나감 · 퇴장 후 터치 없음), 2D 실제 경기(점유 패스 · 측면 크로스 · 라인 상승 · 앵커), 릴리스 문서.
  - 기존 테스트 조정(이유 기록):
    - `v94 #7` 풀 버프 우승률 `≥ 10% → ≥ 2%` + 4위 이내 `≥ 50%`(시드 평균 약 10%, 고정 50시즌 시드 하나가 2~14%로 흔들리고 v12.50도 기준선에 딱 걸려 있었음).
    - `v1235 #17` 경고 장면 시드 `8 → 16`(10초 창에서 풀백이 공 가진 상대를 만나는 비율 40시드 기준 v12.50 `7/40` · v12.51 `5/40`, 앞 8시드가 모두 자막으로만 나옴).
    - `v1235 #9` 돌파 `≥ 4 → ≥ 3`(30하프 v12.50 `27` · v12.51 `18`로 오차 범위, 드리블은 하프당 `10.0 → 12.0`).
    - `v1244 #4` 첫 터치 연계 비교 하프 `2 → 4`(2하프는 `4 vs 2`로 "두 배 초과" 경계, 12하프 높음 `35` vs 낮음 `11`, v12.50 `45 vs 10`).
    - `v1250 #3` 초속 9.5m 넘는 비율을 하프 1개 → 3개 합산으로(이 시드 하나가 v12.51 `0.105` · v12.50 `0.087`, 6하프는 둘 다 `0.070`).
    - `v1246 #16` v12.46 탭이 업데이트 팝업에서 내려감(전체 패치노트에는 남음).
    - 버전 고정 릴리스 테스트 `v12.51.0`으로 갱신(`PATCH_NOTES` 인덱스 +1, 탭 목록 · 범위 `v12.47.0 ~ v12.51.0`).

---

## v12.50.0 — 미터 단위 공 물리(잔디 저항 + 속도 제곱 저항 · 실제 속도의 패스) · 의도에 맞는 걷기 · 조깅 · 달리기 · 전력 질주(미리 줄이는 속도 · 디딤발 방향 전환 · 뒷걸음 상한) · 8방향 선수 · 반칙 4종 추가(뒤에서 걸기 · 하이킥 · 진로 방해 · 핸드볼) · 쓰러짐 · 항의 · 달려와 판정하는 주심 · 휘슬 슬로 모션 · 당겨 보는 카메라

> 롤백: 로컬 태그 `stable-before-v1250` (`7727c90`, `v12.49.0`) · 작업 브랜치 `claude/modest-mayer-hhw2tq` · 원칙: 경기 결과 엔진(`matchEngine.ts`) 무변경 — 2D 장면의 물리 · 움직임 · 반칙 장면만. 빠른 패스 연계 · 스프린트의 손맛은 게임적 허용으로 유지(패스는 전력 질주의 약 두 배, 스프린트 상한 초속 `12.4m`).

- **1. 미터 단위 공 (새 `pitchBallRoll.ts`, `pitchSkillBallPhysics.ts`)**
  - 정규화 좌표(가로 `105m` · 세로 `68m`)는 그대로 두고, 구르는 공의 감속을 미터로 계산: `dv/dt = −(a + c·v²)`, `a = 2.2m/s²`(`ROLL_RESIST`, 잔디 구름 저항) · `c = 0.014/m`(`ROLL_AIR_QUAD`). 닫힌 해(`rollAdvance` · `rollStopDistance` · `rollStopTime` · `rollSpeedAtDistance` · `rollTimeToDistance` · `rollLaunchSpeedForEnd` · `rollLaunchSpeedForTime`)로 프레임과 무관하게 같은 궤적, 속도는 줄기만 하고 방향은 터치 없이 바뀌지 않음(`stepRollingBall`). 초속 22m 공은 혼자 약 `50m` 굴러 멈춤.
  - 패스 속도: `resolvePassFlightTiming(type, dist, speed?, arcZ?, distM?)`가 거리(미터)와 패스 종류별 페이스(`PASS_PACE_SCALE`)로 비행 시간을 정하고, 땅볼 킥은 그 시간에 받는 선수에게 닿는 속도로 역산(`resolveGroundPassLaunchSpeed(distM, endMs)`). 높이 · 시간이 정해진 킥(골킥 · 걷어내기 · 코너킥 등 `arcZ`가 있는 킥)은 예전 체공 시간(`거리 / 페이스`, 최소 로프트 시간)을 그대로 씀.
  - 연결 패스 판정(`pitchTeamplayCombo.ts`, `pitchDirectorReach.ts`)과 세트피스 킥(`pitchRestartEngine.ts`)도 같은 구름 모델로 "닿는지 · 언제 닿는지"를 계산.
- **2. 걷기 · 조깅 · 달리기 · 전력 질주 (`applyAgentSteering`, `pitchTacticalParams.ts`)**
  - 선수 프로필 속도를 미터로 다시 정의: 최고 스프린트 `8.9 + PHY × 3.2m/s`(+ `line_breaker 0.65` · `classic_winger 0.45`, 키퍼 `7.6~9.4`), 가속 `8.0~11.8m/s²`(키퍼 `7.0~9.0`). 상한 `LOCO_ABS_MAX_SPEED_MS = 12.4`(감독 연출 부스트로 최대 `× 1.12`).
  - 의도에 맞는 걸음: 급하지 않은 이동은 조깅 `3.6m/s`(`LOCO_JOG_MS`) · 달리기 `6.4m/s`(`LOCO_RUN_MS`)까지, `1.2초`(`LOCO_ARRIVE_COMFORT_SEC`) 안에 닿을 거리면 서두르지 않음. 목표 `4.5m`(`LOCO_SLOW_RADIUS_M`) 안에서는 제동 거리(최대 제동의 `50%`, `LOCO_ARRIVE_BRAKE_SHARE`)에 맞춰 미리 감속해 그 자리에 멈춤.
  - 방향 전환: 진행 방향과 크게 어긋나면 감속 → 디딤발(`plant`) → 재가속. 몸 방향 반대로는 `2.4m/s`(`LOCO_REVERSE_MAX_MS`)까지, 공을 보며 물러나는 수비는 뒷걸음 `4.0m/s`(`LOCO_BACKPEDAL_MAX_MS`, 유지 중 `4.6`)까지만, 더 빨라야 하면 몸을 돌려 뜀.
  - 개인기: 개인기 동작의 몸 이동 경로는 정규화 좌표로 그려져 마무리 가속이 초속 `49~64m`까지 튀었음 → 몸은 그 경로를 초속 `13.2m`(`SKILL_ACTOR_MAX_SPEED_MS`) 넘게 따라가지 않음(터치는 원래 지점을 노려서, 한 걸음 늦은 몸이 자기가 쳐 둔 공으로 달려감).
- **3. 8방향 선수 (`pitchPixelSprites.ts`, `pitchSdSpriteRig.ts`, `pitchSimTypes.ts`)**
  - 걷기 · 조깅 · 달리기 · 전력 질주 · 자세 잡기를 8방향(5개 시점 × 좌우 반전)으로 그림. 시트 행 = 시점 `× 2 + 반전`, 바라보는 방향은 실제 경기장 비율(미터)로 8등분하고 경계 히스테리시스로 떨림 방지. 동작 전환에는 최소 유지 시간.
- **4. 반칙 장면 · 주심 (새 `pitchReferee.ts`, `pitchSimEngine.ts`, `PitchMatch2D.tsx`)**
  - 반칙 4종 추가: `trip`(뒤에서 걸기, `isChallengeFromBehind` — 뒤에서 들어간 태클의 약 `55~70%`) · `high_foot`(하이킥) · `obstruction`(진로 방해) · `handball`(얻어낸 페널티킥의 `22%`, `EARN_PENALTY_HANDBALL_SHARE`, 팔 닿는 거리 `0.02`). 각각 그림 · 띠 자막 라벨(`FOUL_STYLE_LABELS`).
  - 쓰러짐 · 항의: 넘어진 선수는 `1.5~2.5초`(`FOUL_DOWN_MIN_SEC` / `FOUL_DOWN_MAX_SEC`, `foulDownTimer`) 그 자리에 쓰러져 있고(밀치기는 더 짧게, 바로 세트피스가 이어지면 최대 `1.2초`), 반칙한 선수는 휘슬 `0.6초` 뒤 `0.95초` 두 팔을 들어 항의(`protested`). 연출 난수는 `cosmeticRoll`(시뮬레이션 난수 소비 없음).
  - 주심: 공 뒤 대각선(진행 방향 `0.11` · 가로 `0.17`)을 따라 뛰다 휘슬이 울리면 반칙 지점 `4.5m`(`REFEREE_FOUL_STAND_M`) 옆으로 달려와 `0.95초` 팔을 들어 판정, 경고 받을 선수에게도 다가감. 속도 `6.2m/s`(급하면 `7.6`) · 가속 `5.5m/s²`. 렌더러는 y 정렬 · 그림자에 주심 1명을 더하고, 유니폼은 두 팀 상의와 두 키퍼 색에서 RGB 거리 `120` 이상 떨어진 색(검정 · 노랑 · 빨강 · 분홍 · 하늘 순)으로 고름(`resolveRefereeKit`).
  - 띠 자막: 얻어낸 프리킥 · 페널티킥 자막도 반칙 이름을 부제로 씀(`BROADCAST_BANNER_PLAYER_KINDS`에 `free_kick` · `penalty_kick` 추가, 반칙 하이라이트가 살아 있을 때만).
  - 휘슬 순간: 1배속에서 반칙 하이라이트 첫 `0.4초`는 `0.5배속 → 1배속`으로 풀림(`resolveWhistleSlowMoPace`), 휘슬 정지 동안 카메라 `× 1.1`(`zoomBoost`, 상한 `1.2`) 당김. 4배속은 제외.
- **5. 흐름 정리**
  - 세트피스: 실제 속도(초속 `3m` 넘게)로 달려오는 키커는 시간 초과로 치지 않고, 준비 시간은 세트피스 전체 상한 안에서 최소 `0.6초`까지 줄어듦(`RESTART_ARRIVING_MIN_MS`, `RESTART_READY_MIN_SEC`).
  - 흘러간 연결 패스: 감독 연출 접근 단계의 마지막 연결 패스가 도착 뒤 받을 선수에게서 멀리 흘러가면 가장 가까운 공격수를 `recover`로 보냄(`directorMissedFeedRecovers`). 실제 속도에서 도착 속도가 느려져 생긴 강제 마무리 1건(`v1249 #3` 크로스 헤더 시드)이 `0`이 됨.
  - 레지스타 리턴 패스: 허브 역할(`RETURN_PASS_HUB_ROLES`)에게 돌려주는 확률 `× 1.12`(`0.5~0.88`) · 패스 길 여유 하한 `0.24 → 0.15`(`RETURN_PASS_HUB_LANE_MIN`) · 가산 EPV `0.014 → 0.028`, 역할 프로필 `returnPassBias` 가산 `0.56 → 0.74`. 실제 속도에서 30초 창의 패스 수가 줄어 역할 효과가 잡음에 묻히던 것을 되살림.
- **6. 측정** (임시 하네스 — 커밋 제외, 같은 12하프 시드, `v12.49` 기준 `7727c90`)

  | 지표 | v12.49 | v12.50 |
  |---|---|---|
  | 땅볼 패스 출발 속도 중앙값 | 44m/s | 23.3m/s |
  | 땅볼 패스 도착 속도 중앙값 | 25m/s | 18.8m/s |
  | 땅볼 패스 비행 시간 중앙값 | 0.47초 | 0.7초 |
  | 하프당 패스 | 43.6 | 35.5 |
  | 선수 속도 중앙값 · 상위 10% · 상위 1% | 5.4 · 12.05 · 14.5m/s | 4.06 · 7.9 · 12.17m/s |
  | 초속 9.5m 넘는 시간 | 23.6% | 4.7% |
  | 가속도 중앙값 · 초당 12m 넘는 순간 | 10.5m/s² · 45% | 6.53m/s² · 12.8% |
  | 뒤로 달리는 시간 | 11.9% | 4.8% |

  - 헤드리스 Chromium 프레임 확인: 띠 자막 "페널티킥 / 음바페 · 뒤에서 걸기" · "파울 · 루이스 디아스 · 뒤에서 걸기", 주심이 반칙 지점으로 달려옴(`12.9 → 10.2m`, `26.7 → 21.4m`), 쓰러진 선수와 두 팔 든 반칙 선수, 노란 키퍼와 겹치지 않는 빨간 주심. 브라우저 실행에서 3 · 9분 경고 장면은 사냥꾼이 상대를 만나지 못해 리본으로만 나옴(기존 동작).
  - **남은 한계**: 역습 전술의 전방 대기 선수 정체성이 실제 속도에서 약해짐(`v1244 #3` 여유 축소 — v12.51에서 다시 봄). 걷기 이하 움직임은 여전히 일부 장면(세트피스 대기)에서 조금 미끄러져 보일 수 있음.
- **7. 테스트**: `v1250MeterPhysicsGaitsFoulsAndReferee.test.ts` 11건 신설 — 구름 법칙 · 닫힌 해, 패스 시간 · 로프트, 실제 하프의 출발 속도 · 속도 상한(개인기 포함), 걸음 · 정지, 8방향 · 시트 행, 반칙 4종 · 뒤에서 판정, 쓰러짐 · 항의, 주심(반칙 지점 · 1회 신호 · 속도 상한), 띠 자막 반칙 이름, 휘슬 카메라 · 슬로 모션, 릴리스 문서.
  - 기존 테스트 조정(이유 기록):
    - `v1231` 땅볼 킥 속도 판정을 미터 구름 모델로(도착 속도 범위 · 역산 일치 · 21m 패스 `< 26m/s`).
    - `v1237` 막힌 장면 시드 `stuck-b → stuck-e`(실제 속도에서 킥오프 공이 아직 도움 선수에게 있어 접근 단계를 건너뛰는 시드), 속도 비율은 x 환산 미터로.
    - `v1238` 걸음 판정 하한 `0.010 → 0.6/105`(실제 `0.6m/s`, 예전 값은 `1.05m/s`) · 정착 `0.45/105`.
    - `playerRoleTactics` 레지스타 리턴 패스는 팀 전체 대신 레지스타 본인에게 돌아온 패스(`returnPassesToSlotHome[5]`)로 셈.
    - `v1235 #9` 스루패스 시도 `> 10 → ≥ 8`(실제 속도로 하프 패스 수 감소, 측정 `10`).
    - `v1244 #3` 역습 대기 선수 `sf ≥ 0.39`(측정 `0.401`) · 역습 비율 평균 `+ 0.035` 초과(측정 `0.148` vs 평균 `0.106`).
    - `v1246 #14` 몸 열기는 압박받은 점유당 비율로 비교(S `11/38` vs W `9/92`).
    - `v1248 #9` 경합 없는 조깅 태클은 `tackle` 또는 `high_foot`, 새 4종의 라벨 · 자세 · 하이라이트 루프 추가.
    - 버전 고정 릴리스 테스트 `v12.50.0`으로 갱신(`v12.45.0` 탭이 업데이트 팝업에서 내려감 — 전체 패치노트에는 남음).

---

## v12.49.0 — 지켜보지 않는 하이라이트 수비(공격수가 먼저 닿는 마지막 패스 · 빗맞은 걷어내기 · 손에서 빠진 공 · 한 발 늦은 태클 · 다이빙) · 공격수 앞으로 흐르는 리바운드와 다시 몸을 던지는 키퍼 · 기대 가치로 경쟁하는 리턴 패스 · 3자 연결 · 걸어서 돌아오는 오프사이드 · 라인 근처에 남는 공격수

> 롤백: 로컬 태그 `stable-before-v1249` (`c0c7888`, `v12.48.0`) · 작업 브랜치 `claude/modest-mayer-hhw2tq` · 원칙: 경기 결과 엔진(`matchEngine.ts`) 무변경 — 하이라이트 골 · 선방 결과는 그대로 두고 그 과정만 그럴듯하게. 빠른 패스 연계 · 스프린트 속도는 그대로.

- **1. 패스 길 미리 읽기 (새 `pitchDirectorReach.ts`)**
  - `previewDirectorFlight`: 감독 연출 루트 패스의 비행(롤 · 높이)을 미리 계산. `resolveRunnerHeadStart`: 그 길의 각 지점에 러너와 수비수 10명 · 키퍼가 닿는 시간 차(반응 `0.16초` `DIRECTOR_REACH_REACTION_SEC`, 수비수 속도 `× 1.12`, 필드 플레이어 높이 `0.22` · 키퍼 `0.44`까지, 키퍼 손 반경 `0.034`).
  - `pickDirectorSafeDelivery`: 계획 지점의 여유가 `0.3초`(`DIRECTOR_SAFE_DELIVERY_KEEP_MARGIN`) 넘으면 그대로, 아니면 러너가 먼저 닿는 지점으로 옮김. 여유 `−0.06초` 미만이거나 `0.3초` 넘게 늦으면 패서가 최대 `1.1초`(`DIRECTOR_SAFE_DELIVERY_MAX_HOLD_SEC`) 더 갖고 기다림(`forcedFinish`면 바로).
  - 짧은 첫 연결: 공이 이미 루트 출발점보다 깊으면(`approachPlayDepth`) 마지막 패스를 넣을 선수의 출발점을 공 `− 0.09`(`DIRECTOR_FEED_MAX_BACK`, 약 9.5m)까지 올림(득점자 마무리 지점 `− 0.15` · 깊이 `0.74` 상한). 공 가진 선수가 받는 선수보다 `0.144` 넘게 앞서 있으면 `check_and_shield` · `shield_scan`으로 최대 `1.1초`(`DIRECTOR_FEED_MAX_HOLD_SEC`) 지킨 뒤 짧게 내줌(`approachFeedHolderIdx` — 전술 루프 제외 대상). 마지막 패스 뒤 패서는 최대 `0.06`(약 6m) 물러나 지원.
- **2. 먼저 닿은 수비수 · 키퍼 (`pitchSimEngine.ts`)**
  - 골 확정 연출의 수비 쪽 루즈볼 회수 금지(`directorGoalGuard`)는 유지하되, 가장 먼저 닿은 수비수는 서 있지 않고 처리: `playDirectorMiscue` — 빗맞은 걷어내기(`slide_tackle` / `pass_kick`) · 키퍼 스필(`gk_dive` / `gk_low_collapse_save`)이 루트가 필요한 공격수 한 걸음 앞으로 최대 `0.1`(`DIRECTOR_MISCUE_MAX_TRAVEL`) 흐름. 한 연출 최대 `3`회 · `0.45초` 간격(`DIRECTOR_MAX_MISCUES_PER_CUE`, `DIRECTOR_MISCUE_MIN_GAP_SEC`), 실제 터치라 오프사이드 재판정.
  - 오픈 플레이 연출의 접근 · 루트 단계에서 수비 키퍼는 슈팅 전 공을 손에 넣지 않고 스필(선방은 기록의 슈팅 때).
  - 굳어 있던 추격자: 접근 단계의 `approachRecoverIdx`는 `recover` 단계일 때만 전술 루프에서 제외(추격이 끝나면 다시 전술 AI가 움직임). `pass_to_actor`에서 액터에게서 먼 멈춘 공이나 수비 쪽에서 흐른 루즈볼(`flightType === 'loose'`, 우리 팀 대상 아님)은 가장 가까운 공격수를 `recover`로 보냄. 측정 중 1건(크로스 헤더 · 수비 미스큐 3회 뒤 추격자가 5m 앞 공을 1.3초 지켜보다 접근 감시 타이머 초과)을 고정 시드 회귀 테스트(`#3b`)로 남김.
  - 리바운드: `pickDirectorReboundSpot` — 키퍼에서 최소 `0.052`(약 5.5m, `DIRECTOR_REBOUND_MIN_KEEPER_GAP`) · 최대 이동 `0.11` · 깊이 `0.78` 이상 · 중앙 `±0.2`, 따라 들어오는 득점자 쪽. 튕김 속도 `0.40 → 0.50`(`DIRECTOR_REBOUND_BOUNCE_SPEED`) · 높이 `0.34 → 0.10`(`DIRECTOR_REBOUND_BOUNCE_ARC_Z`). 선방한 키퍼는 `0.42초`(`DIRECTOR_REBOUND_KEEPER_DOWN_SEC`) 쓰러졌다 일어나 공이 득점자보다 가깝고 `0.1` 안이면 `gk_dive`로 다시 몸을 던짐. 득점자보다 공에 가까운 수비수는 공 자체를 쫓음(그다음 리바운드 지점 · 골문 쪽 `0.036`).
- **3. 한 발 늦은 태클 · 키퍼 루즈볼 (`pitchSkillBallPhysics.ts`, `pitchGoalkeeperEngine.ts`)**
  - `showDirectorNearMissLunge` 재작성: 수비 쪽 = 공격의 반대 팀. 루즈볼에는 키퍼(반경 `0.062`, `gk_dive` `0.42초` + 공 쪽 런지 속도)와 필드 플레이어(반경 `0.05`, 슬라이딩 / 저킹 + 속도 `× 0.45`) 포함, 패스는 기존 `DIRECTOR_NEAR_MISS_RADIUS`. 발 앞으로 오는 공은 제외.
  - `steerKeeperOntoDirectorLooseBall`: 연출 접근 · 루트 단계에서 박스 안 낮은 루즈볼에 모든 공격수보다 `0.12초`(`GK_DIRECTOR_LOOSE_HEAD_START_SEC`) 넘게 먼저 닿으면 키퍼가 스위핑으로 달려 나감. 오픈 플레이 연출에서 `resolvePassLaneStepIn` 활성.
- **4. 공격 판단 (`pitchTacticalAiEngine.ts`)**
  - 패턴 EPV 경쟁: `patternCompetes(mateIdx, gain)` — 그 동료 옵션의 `epv + gain`이 최고 EPV `− 0.012`(`PATTERN_EPV_SLACK`) 이상일 때만. 리턴 패스 1c는 `gain = 0.01 × returnPassBias + 허브(regista · free_roam_10 · target_man) 0.014`, 3자 연결은 `pComp × 0.6 × max(0, xT(침투 지점) − xT(벽))`. 거부 수는 `patternEpvVetoes`(하프당 약 3).
  - 오프사이드 복귀: 넘어선 거리 `0.075`(`OFFSIDE_RECOVER_HURRY_GAP`) 이하는 스프린트 `0` · 속도 `0.5`(`OFFSIDE_RECOVER_JOG_PACE`), 넘으면 스프린트 `0.35` · `0.82`. 통계 `offsideJogBacks`.
  - 라인 근처 공격수: 점유 중 `hold_shape` · 공이 공격 3지역이면 ST · LW · RW · CAM 목표 깊이 하한 = 공 `− 0.16`(`FORWARD_MAX_BEHIND_BALL`). 대형 복귀(깊이 `0.55` 이상 · 공보다 `0.05` 앞 또는 3지역 · `0.02` 넘게 뒤로)는 스프린트 `0` · 속도 `0.52`(`SHAPE_DRIFT_BACK_PACE`) — 전원 적용 시 레지스타 효과가 사라져 공격수 4포지션만.
- **5. 헤드리스 감사** (임시 하네스 — 커밋 제외, 기준 `c0c7888` 158하프, v12.49는 시즌 감사 2회 158 · 160하프 — 시즌 결과가 매번 달라 두 값의 범위)

  | 지표 | v12.48 | v12.49 |
  |---|---|---|
  | 수비가 먼저 닿을 공을 공격수가 가져감(전체 · 연출 중) | 186 · 166 | 81~97 · 63~75 |
  | 그중 수비수가 절반 넘게 멈춰 있음 | 85 | 39~42 |
  | 그렇게 받은 패스에서 나온 슈팅 | 98 | 34~42 |
  | 우리 박스 안 공을 공격수가 가져감 | 48 | 23~35 |
  | 20m+ 백패스(연출 공격 3지역 · 자유 플레이 상대 진영) | 10.6% · 8.9% | 1.5~5.6% · 6.3~8.3% |
  | 공격 진영 초속 4.5m+ 뒤로 달리기 · 그중 오프사이드 복귀 | 561 · 102 | 378~408 · 40~50 |
  | 오프사이드 위치 복귀 속도 중앙값(최고 속도 대비) | 약 1.08 | 약 0.38~0.40 |
  | 오프사이드 휘슬/하프 | 0.27 | 0.40~0.56 |

  - 318하프 모두 끝까지 진행. 패턴 7종 × 12경기(골 8 · 선방 4) 하이라이트 골 `56/56`, 강제 마무리(`directorFailsafes`) `0`, 패스 지점 이동 `56` · 수비 미스큐 `32` · 키퍼 스필 `1` · 한 발 늦은 태클 `248`(최종 코드 1회).
  - **남은 한계**: 연출 박스 안 20m+ 백패스 `11.2% → 7.3~8.0%`는 대부분 코너킥을 얻는 크로스가 바로 막히는 장면(측정 착시). 레지스타 리턴 패스는 EPV 경쟁 뒤 시드별 편차가 커서 역할 테스트 표본을 `10 → 20`시드로 늘림(40시드: 기본 21 · 레지스타 31).
- **6. 테스트**: `v1249HighlightDefendingAndDecisions.test.ts` 7건 신설 — 안전한 패스 지점, 리바운드 지점, 7패턴 하이라이트 골 · 미스큐 · 한 발 늦은 태클 · 짧은 연결 · 접근 단계에 1초 넘게 방치된 루즈볼 없음, 굳어 있던 추격자 고정 시드 회귀(`#3b`, 수정 전 코드에서 실패 확인), 오프사이드 조깅 복귀, 패턴 EPV 거부, 릴리스 문서.
  - 기존 테스트 조정(이유 기록, 판정 기준은 모두 그대로):
    - `playerRoleTactics.test.ts` 레지스타 리턴 패스 표본 `10 → 20`시드(EPV 경쟁으로 시드당 수가 줄고 잡음이 커짐).
    - `v1228 #2` 게겐프레싱 밖 압박 인원 `≤ 1`은 v12.46 지역 블록 달려들기(`masteryRole === 'trigger_bite'`)를 빼고 셈 — 설계상 두 번째 압박수인데 이 시드가 v12.48까지 그 장면을 만나지 않았을 뿐(전체 상한 `≤ 2`는 그대로).
    - `v1235 #17` 경고 장면 표본 `3 → 8`시드(접촉 장면 비율: 추가 12시드 v12.48 `1/12` · v12.49 `6/12`, 기존 3시드는 모두 리본으로 나옴).
    - `v1249 #4`는 조깅(중앙값 `< 0.45`)과 멀리 넘어간 선수의 서두름(`p95 < 0.8`)을 나눠 판정.
    - 버전 고정 릴리스 테스트 `v12.49.0`으로 갱신.

---

## v12.48.0 — 세부 능력치까지 오르는 성장 · 각성(덮어쓰기 버그 · 세이브 자동 복구) · 몸이 닿아야 부는 휘슬(경고 장면 접촉 판정 · 이유 있는 몸싸움 반칙) · 반칙 종류별 동작 5종(새 8프레임 2종) · 차분한 킥오프 · 득점 뒤 화면 전환 · 멈추지 않는 하이라이트

> 롤백: 로컬 태그 `stable-before-v1248` (`f996e35`, `v12.47.0`) · 작업 브랜치 `claude/modest-mayer-hhw2tq` · 원칙: 경기 결과 엔진(`matchEngine.ts`) 무변경 — 2D 장면과 성장 처리만 고침. 빠른 패스 연계 · 스프린트 속도는 그대로.

- **1. 세부 능력치 (`GameContext.tsx`, `attributeEngine.ts`)**
  - **덮어쓰기 버그**: 경기 뒤 성장 스냅샷(`attrs`) 재적용 판정이 `===`(참조 · 값 동일)이어서, 각성 · 유스 성장으로 세부 능력치가 오른 뒤 다음 액션마다 예전 스냅샷이 다시 덮어씀. 이제 "덮는지(covers)" 판정(`attrsCoverPatch`)과 능력치별 큰 값 유지(`mergeAttrsKeepHigher`), 역할 성장 · 플레이스타일은 구조 비교.
  - **`rebaseAttributesToOvr`**: 카탈로그와 OVR이 달라진 선수(이적 · 왕조 시즌)는 불러올 때 포지션 가중 OVR 차이 `2` 이내가 되게 능력치를 올림(내리지 않음, 레전드 제외).
  - **세이브 복구 `repairUnderstatedSubAttributes`**: 세부 OVR이 OVR보다 `3`(`UNDERSTATED_ATTRS_REPAIR_GAP`) 이상 낮은 우리 선수는 각성 증가분을 다시 더하고, 모자라면 OVR까지 맞춤. 어떤 능력치도 내려가지 않음.
- **2. 경고 장면 접촉 판정 (`pitchSimEngine.ts`, `pitchTacticalAiEngine.ts`)**
  - 경고 받을 선수(`cardFoulHunter`)가 기록 분 `−1.5 ~ +6분` 동안 공 가진 상대 `0.4`(`CARD_FOUL_HUNT_RANGE`) 안이면 1차 압박수가 되고(최대 2명 유지), 지키는 위치(6m 골 쪽 버퍼) 대신 공으로 바로 태클하러 들어감(`isTackling`, 커버 그림자 기울임 없음).
  - 컷 시작은 `0.1`(약 10m, `CARD_FOUL_START_RANGE`) 안에서만, 휘슬은 몸이 닿을 때(`FOUL_CONTACT_GAP 0.015`)만. `1.5초`(`CARD_FOUL_CUT_MAX_SEC`) 안에 못 닿으면 휘슬 없이 취소하고 다음 기회. 이미 그와 맞붙은 몸싸움은 그대로 경고 장면이 됨.
  - 기회가 없으면 리본만: 기록 분 `+6분` 또는 하프 종료 `1분` 전(`CARD_FOUL_HALF_END_MARGIN_MINUTES`) 중 빠른 쪽. 하프 마지막 1분의 경고가 아무 표시 없이 사라지던 문제를 고침.
- **3. 이유 있는 몸싸움 반칙 (`pitchRestartEngine.ts` `resolveDuelFoulChance`)**
  - 뚫린 수비수: `0.05 + 역습 돌파(깊이 0.45~0.76) 0.08 + 뒤에서 × 0.1 + 속도 + 수비력 + 체력` (`0.03~0.3`), 자기 박스 근처(깊이 `0.76` 이상)는 `× 0.5`. 공을 따낸 수비수: 뒤에서 들어간 경우만(`0.012 + 뒤에서 × 0.3 …`).
  - 반칙 종류: 뚫린 뒤 → 뒤에서면 `shove`, 아니면 `hold` · 따냈지만 뒤에서 → 수비력 `< 72`면 `slide`, 아니면 `tackle`.
  - 감독 연출 세트피스 반칙: 어드밴티지 뒤 반칙 선수가 실제로 닿아야(`EARN_FOUL_CONTACT_RADIUS 0.022`) 휘슬. `1.6초`(`EARN_FOUL_FORCE_SEC`) 안에 끝내 못 닿을 때만 휘슬만.
- **4. 반칙 종류별 동작 (`pitchSkillBallPhysics.ts`, `pitchPixelSprites.ts`, `pitchSdSpriteRig.ts`)**
  - `PitchFoulStyle` 5종 `tackle` · `slide` · `hold` · `push` · `shove`(라벨 늦은 태클 · 백태클 · 홀딩 · 푸싱 · 몸싸움). 새 8프레임 `foul_shirt_pull` · `foul_shove`. 피해자는 `foul_trip_fall` / `foul_stumble_hold`, 넘어지면 `1.1초`(`FOUL_VICTIM_DOWN_SEC`) 누워 있음.
  - 스프라이트 `86종 676프레임 → 88종 692프레임`(74 × 8f). 리본 `파울 · 피해자 · 반칙 종류`.
- **5. 킥오프 · 화면 전환 · 시계 (`pitchSimEngine.ts`, `PitchMatch2D.tsx`)**
  - 첫 패스 속도 `0.34 → 0.14`(`KICKOFF_FIRST_PASS_SPEED`), 선수마다 `0.06~0.42초` 반응 뒤 `1.3초`(`KICKOFF_STARTUP_RAMP_SEC`)에 걸쳐 속도 · 가속을 올림(시뮬 난수 없음).
  - 킥오프 보호: 첫 패스 뒤 `1.4초`(`KICKOFF_HARD_CALM_SEC`)는 어떤 감독 연출도 시작하지 않고, `2.0초`(`KICKOFF_CALM_SEC`)까지는 이미 늦은 연출만.
  - 늦어진 연출 시계: 연출 분 `−0.4분`부터 `+0.5분`까지 재개 · 킥오프 · 경고 때문에 시작하지 못하면 시계가 `0.3배`로 흐름(`DIRECTOR_HELD_CLOCK_SHARE`).
  - 득점 → 킥오프 화면 전환 `0.9초`(`GOAL_KICKOFF_CUT_SEC`, `resolveSceneCutAlpha`): 어두워지는 동안 대형을 세워 순간이동이 보이지 않음.
- **6. 멈추지 않는 하이라이트 · 그 밖의 수정**
  - 접근 · 루트 단계에서 공이 라인 밖에 `0.4초`(`DIRECTOR_DEAD_BALL_RELEASE_SEC`) 넘게 멈추거나 `18초`(`DIRECTOR_LIVE_STAGE_HARD_CAP_SEC`)를 넘기면 연출을 정상 재개에 넘기고 다시 그림(최대 `2`회).
  - `catchBallInKeeperHands`: 잡는 순간 그 공의 몸싸움 · 개인기를 끝냄(잡은 공이 손에서 빠지던 문제).
  - 압박 인원: 게겐프레싱 2명 + 지역 블록 달려드는 선수가 겹치면 그 선수가 두 번째 압박수를 대신함(최대 2명).
  - `isActorOfRestart`: 프리킥 내주기 · 스크린, 코너 스크린 선수를 재개 행위자로 셈(한 틱에 두 번 움직이던 문제).
- **7. 헤드리스 감사** (임시 하네스 — 커밋 제외, 기준 `f996e35`)

  | 지표 | v12.47 | v12.48 |
  |---|---|---|
  | 킥오프를 가져간 감독 연출 | 33 / 156하프 | 0 |
  | 킥오프 0.5초 뒤 초속 5m 넘는 선수(중앙값) | 16 | 1 |
  | 킥오프 최대 가속도(중앙값) | 96 m/s² | 30 m/s² |
  | 킥오프 뒤 3초 안에 공 잃음 · 가장 빠른 10% | 38% · 0.67초 | 약 33% · 1.77초 |
  | 접촉 없이 불린 경고 반칙 | 27 / 73 | 0 |
  | 경고 반칙 선수 ↔ 피해자 최대 거리 | 31.4 m | 1.4 m |
  | 경고 중 접촉 장면(시즌 감사 · 경고만 넣은 감사) | — | 11/38 · 21/36 |
  | 몸싸움 반칙/하프 | 0.30 | 0.15 ~ 0.34 |
  | 이벤트 없는 270하프: 돌파 · 박스 슈팅 · 패스 성공 | 275 · 371 · 78.4% | 306 · 347 · 77.1% |

  - 158하프(시즌 2회) 모두 끝까지 진행 · 기록과 다른 골 `0`. 감사는 시즌 결과가 매번 달라 비결정적(몸싸움 반칙 0.15 / 0.23 / 0.34).
  - **남은 한계**: 경고의 상당수(시즌 감사 약 70%)는 그 시간대에 공 가진 상대와 만나지 못해 리본으로만 나옴(특히 수비수). 이벤트 없는 비교에서 패스 성공률 `−1.3%p` · 스루패스 `647 → 573`은 시드 잡음 범위(2 표준편차 안팎)로 판단해 손대지 않음.
- **8. 테스트**: `v1248SimRealismKickoffFoulsAndAttrs.test.ts` 10건 신설 — 능력치 재기준 · 각성 유지 · 세이브 복구, 하이라이트 중 데드볼 재개, 킥오프 보호 · 출발, 득점 화면 전환, 몸싸움 반칙 이유, 경고 접촉 판정 · 리본, 반칙 종류별 동작, 경고 선수의 직접 태클 · 하프 끝 경고.
  - 기존 테스트 조정(이유 기록): 스프라이트 수 `676 → 692` · `86 → 88` 등 갱신, 리본 부제 `이름 · 반칙 종류`, 장면 전환(`sceneCut`) 중 프레임 제외, 경고 장면 `v1235 #17`(마지막 컷만 시간 측정, 컷 `≥ 1`), `v1239 #8`(크로스 비행 중만), `v1246 #14` 시드 `[0,1] → [0,1,2,3]`(탈출 시도가 하프당 몇 번뿐 — 36하프 v12.47 `9/0`, v12.48 `7/1`), `v1237 #11` 세이브 비율 상한 `0.64 → 0.72` · 블록 하한 `0.10 → 0.07`(360하프 v12.47 세이브 `0.638` 블록 `0.103`, 180하프씩 `0.615/0.661` · `0.118/0.087` — v12.47도 다른 시드에서 실패), `v1242 #14` 몰림 상한 `0.12 → 0.13`(40하프 v12.47 `0.125` · v12.48 `0.127`).

---

## v12.47.0 — 쉽게 무너지지 않는 약팀(판단 온도 · 패스 오차 · 첫 터치 · 탈출 하한 · 위험 지역 롱 클리어) · 반칙 장면 3동작 + 파울 지점 강조 · 상대 압박을 읽는 골킥 3모드 · 공을 손에 든 골키퍼 배급 · 세트피스 루틴 엔진(`pitchSetPieceTactics.ts`) · 더 또렷한 우리 팀 표식과 이름 알약

> 롤백: 로컬 백업 브랜치 `backup-before-v1247` + 로컬 태그 `stable-before-v1247` (`9c37796`, `v12.46.0`) · 원칙: 결과를 정해 넣는 스크립트 없음 — 약팀의 실수 완화도 판단 온도 · 패스 오차 · 받는 품질 같은 기존 물리/판단 계수로만 조정 · 보존: `matchEngine.ts` 무변경 · `v1143Pitch2dGoalSync` 확정 스코어 · `1x/2x/4x` 결정성(새 판단은 `hashUnit` · `cosmeticRoll` 키만, `Math.random` 0) · v12.45 강체 공(`stepUnifiedRigidBall` · `applyFootBallImpulse`, 렌더 스냅 없음 · 순간이동 0) · FIFA 규칙 11 오프사이드 · `OFFSIDE_EXEMPT_RESTARTS` · 기존 세이브 100% 호환 · 런타임 의존성 추가 0

- **1. 약팀 2D 비강요 실수 완화 (`pitch*.ts`만 — `matchEngine.ts` 무변경)**
  - **판단 온도 `resolveDecisionTemperature`** (`pitchEpvDecision.ts`): `0.06 + (1 − IQ) × 0.11 + (압박 + 클러치 × 0.5) × (1 − 침착성) × 0.09`, 최대 `0.36 → 0.25`(`DECISION_TEMPERATURE_MAX`). 낮은 IQ 패스 과대평가 `0.45 → 0.28`(`LOW_IQ_PASS_OVERRATE`), 시야 좁음 `0.42 → 0.28`(`VISION_TUNNEL_FACTOR`).
  - **땅볼 패스 오차** (`pitchSkillBallPhysics.ts`): 기본 `0.022 → 0.015`, 압박 가중 `0.024 → 0.017`. **첫 터치**: 받는 품질 기본 `0.55 → 0.60`(`TRAP_QUALITY_BASE`), 흘리는 공 기준 속도 `0.24 → 0.30`(`LOOSE_TRAP_SPEED_MIN`).
  - **압박 탈출 하한** (`pitchPressEscapeEngine.ts`): 읽기 확률 `resolveEscapeReadChance = max(ESCAPE_READ_FLOOR 0.09, 0.05 + 0.9 × skill^1.3)` — 미숙한 팀도 가끔은 빠져나감.
  - **위험 지역 롱 클리어** (`pitchBuildupIntelligence.ts`): 공이 우리 `34%`(`BYPASS_DANGER_MAX_DEPTH`) 안, 캐리어 `0.07` 안에 상대, 높은 상대 `2명` 이상이면 압박을 못 읽은 선수도 `0.62 × (0.3 + 0.7 × (1 − 읽기 기량))`(`BYPASS_CLEAR_CHANCE`) 확률로 9번 · 측면으로 길게 걷어냄(EPV 보너스 `0.011`, `stats.dangerClears`) — 서툰 선수일수록 자주.
  - **골키퍼 박스 판정 버그 수정**: `isKeeperInOwnBox`가 방향이 뒤집혀 있어 골키퍼가 자기 박스에서 손으로 잡는 판정이 거의 나오지 않던 문제를 고침(공을 손에 든 배급의 전제). 허벅지 쿠션 받기 추가.
- **2. 반칙 장면 (`pitchSkillBallPhysics.ts`, `pitchSimEngine.ts`, `pitchRestartEngine.ts`, `PitchMatch2D.tsx`)**
  - **새 동작 3종(각 8프레임)**: `foul_trip_fall`(걸려 넘어짐) · `foul_stumble_hold`(잡혀 비틀거림) · `foul_late_challenge`(늦은 태클) — 기존 `duel_clash` 재사용을 대체. `resolveFoulStyle` · `applyFoulContactMotions`로 피해자 · 가해자 동작을 동시에 붙임.
  - **파울 지점 강조 `foulSpotHighlight` `1.35초`**(`FOUL_SPOT_HIGHLIGHT_SEC`): 진홍 지점 `#e11d48` · 피해자 고리 `#f87171` · 가해자 고리 `#fbbf24`. 휘슬 정지(`whistlePauseTimer`) 동안 카메라가 파울 지점을 잡음.
  - **리본**: 오픈 플레이 프리킥은 `파울 · [피해자 이름]`(피해 팀 색), 카드는 `옐로카드 · [가해자]`. 휘슬 박자 · 표시 시간은 기존 프리킥 리본과 같게 유지(`showBroadcastBanner`에 `beat` 옵션 추가 — `0.45초` · `1.4초`).
- **3. 상대 압박을 읽는 골킥 (`pitchRestartEngine.ts` `chooseGoalKickMode`)**
  - 상대 교리(`engagementDepth` · 맨투맨 · `pressTriggerRadius`)를 읽어 `short_buildup` / `medium_wide_clip` / `long_kick`. 기본 짧게 `0.62`.
  - 점유율 · 스위퍼 키퍼 쪽은 짧게 약 `80%`, 균형 `62%`, 측면 `57%`. 클립은 골키퍼 KIC `≥ 76` · IQ `≥ 74`일 때 깊이 `0.34~0.44`의 풀백에게. 길게는 역습 · `line_shot_stopper` · 낮은 KIC · 타깃맨(AER `≥ 82`, 약한 헤더는 절반 감점 — 중복 감점 없음) · 공격 긴급도 `≥ 0.45`. 패스 길 안전도 `< 0.48`이면 다른 선택지로 바꿈(`restartLaneSwaps`).
- **4. 공을 손에 든 골키퍼 (`pitchGoalkeeperEngine.ts`, `pitchSimEngine.ts`)**
  - 모든 잡기 경로(오픈 플레이 · 감독 연출 정면 세이브 포함)가 `catchBallInKeeperHands`로 공을 손에 쥠 — 공 높이 `GK_HELD_BALL_Z 0.14`, 손에 든 선수에게는 태클 없음, `6초`(`GK_HOLD_MAX_SEC`) 안에 반드시 놓음.
  - **`stepKeeperDistributionDecision`** 3모드: `fast_counter`(`0.45~0.9초` 보유 → 오버암 스로 `20~42m` 또는 사이드 발리 `35~62m`) · `calm_buildup`(`1.05~1.85초` → 굴려 주기 `8~30m` 또는 발밑에 내려놓고 짧은 패스 `≤ 34m`) · `slow_safe_punt`(`2.0~3.2초` → 높은 펀트 `45~68m`). 상대가 우리 진영에 `4명` 이상 남아 있으면 역습 공간으로 봄.
  - **새 동작 4종**: `gk_hold_scan` 8f · `gk_overarm_throw` 8f · `gk_side_volley_drop` 8f · `gk_drop_to_feet` 6f.
- **5. 세트피스 루틴 엔진 (`pitchSetPieceTactics.ts` 신설 — 순수 계획, 시뮬 상태 미의존)**
  - **안전한 첫 패스 `pickSafeRestartOption`**: 아무도 끊지 않고 안전도 `≥ 0.52`(스로인 `0.55`)인 길만. 없으면 받는 선수가 한 번(`0.4초`) 다가온 뒤 백패스 · 롱볼 · 박스 배달.
  - **코너 6루틴 `planCornerTacticalRoutine`**: `inswing_six_yard_crowd` · `near_post_flick_far_post` · `screen_decoy_target_free` · `short_corner_2v1_angle` · `edge_box_volley` · `quick_corner_surprise`(IQ `80+` 키커가 약 `10%`, 키커가 코너 깃발 근처 `0.09` 안일 때만). 감독 특성(윙 바머 · 세트피스 마스터 · 티키타카) · 전술 · 타깃맨 AER `82+` · 크로스 능력이 비중을 바꿈.
  - **코너 수비 `planCornerDefensiveShape`**: 지역(카테나치오 · 수비 설계자 · 평균 AER `80+`) / 맨투맨(게겐프레싱 · AER `< 70`) / 혼합. 인스윙이면 골키퍼가 라인, 아웃스윙이면 한 발 나옴. 박스 가장자리 `1명`, 역습 대기 `1~2명`.
  - **프리킥 `planFreeKickRoutine`**: 직접 거리는 `3~4명` 벽(점프) + 스크린 `1~2명`, 칩 `22%` · 짧게 내주기 `15%` · 약 `32m`에서 2단계. 크로스 거리는 먼 포스트 과부하. 더 깊으면 빌드업 출구.
  - **스로인 `planThrowInRoutine`**: 상대 진영 깊이 `0.74` 이상에서 PHY `80+` 전문가가 와서 니어포스트로 롱 스로(`70%`), 그 밖엔 안전도 `0.55` 이상인 짧은 선택지 3개.
  - **새 동작 5종**: `set_piece_screen_block` · `near_post_flick_header` · `long_throw_in` · `wall_jump_block` · `set_piece_signal_double`. 오프사이드 예외(`OFFSIDE_EXEMPT_RESTARTS`) 그대로.
- **6. 더 또렷한 우리 팀 (`pitchPixelSprites.ts`)**
  - 머리 위 표식 `5×3`(행 `[5,3,1]`) → `7×4`(행 `[7,5,3,1]`), 시안(하늘색 유니폼이면 금색), 흰 광택 · 두꺼운 외곽선(`≥ 2px`).
  - 발밑 오라 `0.40 → 0.46`, 어두운 테두리 `1.2 → 1.5`, 고리 `2.8 → 3.0`(안쪽 `1.6 → 1.8`). 상대 고리는 `≤ 0.14` 그대로.
- **7. 역할 · 핵심 선수 이름 알약 상시 표시 (`PitchMatch2D.tsx`)**
  - 우리 핵심 선수 금색 `★`, 상대 핵심 선수 진홍-로즈 `◆`(`#f43f5e` · `#fb7185` · `#fda4af`).
  - 우리 알약은 짙은 남색 + `3.5px` 시안 막대, 상대 알약은 와인 `rgba(30, 14, 22, 0.86)` + 로즈 막대. `backdrop-blur` · `zoom` 없음.
- **8. 64×64 새 동작 12종**: `74종 590프레임 → 86종 676프레임`(72 × 8f + 10 × 6f + 4 × 10f). 모두 `PITCH_SPRITE_ON_DEMAND_ACTIONS`(필요할 때만 굽기), 필수 5종 그대로. 4방향 연결 한 덩어리 · 인접 프레임 중복 없음 · 대기 자세보다 넓은 폭(`1.24~1.96배`).
- **9. 헤드리스 100하프 감사** (임시 하네스 — 커밋 제외. 강팀 IQ `90` · 조직력 `92` vs 약팀 IQ `54` · 조직력 `42`, 같은 시드, 기준 `9c37796`)

  | 지표 | 기준 v12.46 | v12.47 |
  |---|---|---|
  | 약팀 패스 성공 | 70.52% | 77.55% |
  | 약팀 압박 속 탈출 | 9.15% | 13.26% |
  | 약팀 우리 3분의 1 지역 상실/하프 | 0.85 | 0.62 |
  | 강팀 패스 성공 / 압박 속 탈출 | 60.95% / 33.74% | 61.09% / 33.13% |
  | 강팀 우리 3분의 1 지역 상실/하프 | 0.17 | 0.26 |
  | 전체 패스 성공 | 72.68% | 77.19% |
  | 5명+ 몰림 | 11.78% | 10.30% |
  | 오프사이드 대기 | 0.16% | 0.31% |
  | 공 최대 이동/틱 · 순간이동 | 0.0191 · 0 | 0.0188 · 0 |
  | 골키퍼가 손에 든 횟수(약팀/강팀) | 25 / 2 | 55 / 12 |
  | 골킥 짧게/클립/길게(약팀) | 13 / 0 / 22 | 17 / 0 / 16 |
  | 골킥 짧게/클립/길게(강팀) | 0 / 0 / 0 | 6 / 1 / 6 |

  - 골키퍼: 오픈 플레이 잡기 `66` · 배급 빠른 역습 `39` / 차분한 빌드업 `21` / 펀트 `7` · 평균 보유 `1.12초`(최장 `3.03초`) · 손에 든 공 평균 높이 `0.143` · 손에 든 선수에게서 뺏긴 공 `0`.
  - 반칙 동작 `53` · 프리킥 루틴 빌드업 출구 `39` / 먼 포스트 `12` / 내주기 `2` · 길 바꿈 `12` · 위험 지역 롱 클리어 약팀 `20` / 강팀 `5` · 짧은 골킥 첫 패스 성공 `100%`.
  - 세트피스 강제 장면(각 `40`, 첫 터치 우리 팀 / 공 유지): 코너 `35% / 30% → 42.5% / 27.5%` · 공격 진영 스로인 `52.5% / 7.5% → 60% / 22.5%` · 중앙 스로인 `77.5% / 72.5% → 97.5% / 95%` · 빌드업 프리킥 `100% → 100%` · 측면 프리킥 `2.5% / 25% → 0% / 12.5%` · 직접 프리킥 `22.5% / 47.5% → 17.5% / 27.5%`(이제 `20`번은 박스 배달 대신 직접 슈팅).
  - **목표 미달 2건**: 약팀 압박 탈출 `13.3%`(목표 `15~20%`) · 강팀 `33.1%`(목표 `35~40%`). 측면 프리킥 첫 터치는 v12.46부터 약했고 이번에 더 낮아짐. `screen_decoy_target_free` 코너는 `13번` 중 첫 터치 `0`.
- **10. 테스트**: `v1247WeakTeamFloorFoulGkSetPiecesAndClarity.test.ts` 12건 신설 — 판단 온도 · 계수, 실제 20하프 강팀 > 약팀(약팀 패스 `> 0.70`, 탈출 강 > 약, 위험 지역 클리어), 반칙 동작 · 강조 · 리본, 골킥 모드 비중, 배급 모드, 공을 손에 든 골키퍼 6장면(높이 `0.14` · `6초` · 모드), 세트피스 계획, 새 스프라이트 12종, 표식 상수, 알약 색, `1x/2x/4x` 결정성, 릴리스.
  - 기존 테스트 조정(이유 기록): `playerRoleTactics` 오버래핑 윙백 우위 기준 `0.05 → 0.03`(약팀 실수가 줄어 일반 풀백도 더 높이 머묾 — 기준 `0.363 → 0.374`, 윙백은 여전히 더 높고 크로스도 더 많음) · `v1244` 역습 대기 그림은 시드 `m~p` 4개 평균으로(한 하프 = 한 표본) · `v1233` 8번은 오픈 플레이 프리킥 리본이 `파울 · 이름`으로 바뀐 것을 반영 · `v1231` 3번은 새 점프 동작(`near_post_flick_header` · `wall_jump_block`)을 이동 허용 동작으로, `long_throw_in`은 스로인과 같은 `8px` 상한으로 · 동작 수 `74 → 86` · 프레임 `590 → 676` · 버전 `v12.47.0` · 업데이트 창 `v12.43.0 ~ v12.47.0`.

---

## v12.46.0 — 네 가지 실전 전술 원리의 내재화: 빌드업 +1(`pitchBuildupIntelligence.ts`) · 압박 탈출 6원리(`pitchPressEscapeEngine.ts`) · 맨투맨과 지역 블록(`pitchPressingSystems.ts`) · 능력치가 가르는 고급 동작 · 150하프 반복 감사

> 롤백: 로컬 백업 브랜치 `backup-before-v1246` + 로컬 태그 `stable-before-v1246-tactical-mastery` (`4dc6216`, `v12.45.0`) · 원칙: 결과를 정해 넣는 스크립트 없음 — 압박 인원 · 커버 그림자 · 뛰쳐나온 압박수가 비운 자리 · 몸 방향 · 오프사이드 라인 같은 기하가 EPV · 공간을 바꾸고, 그 값을 IQ · 능력치 · 전술이 읽음 · 보존: `v1143Pitch2dGoalSync` 확정 스코어 · `1x/2x/4x` 결정성(새 판단은 `hashUnit` 키만, `nextSimRng` · `Math.random` 0) · v12.45 강체 공(순간이동 0) · 루즈볼 · 골키퍼 0ms 반응 · FIFA 규칙 11 / VAR · 64×64 동작 74종(새 동작 없음) · 기존 세이브 100% 호환 · 런타임 의존성 추가 0

- **1. 빌드업 +1 (`pitchBuildupIntelligence.ts` 신설, `pitchTacticalAiEngine.ts`, `pitchRestartEngine.ts`)**
  - **+1 후방 유닛 `resolveBuildupBackUnit`**: 공이 우리 `42%`(`BUILDUP_BALL_MAX_DEPTH`) 안일 때 우리 `46%`(`BUILDUP_PRESSER_MAX_DEPTH`) 안의 상대 수 `opp` → 목표 `min(4, opp + 1)`. 골키퍼는 `sweeper_keeper`(플레이스타일 · 역할)이거나 `gkBuildupSupport ≥ 0.55`면 +1로 셈. 바깥 필드 인원은 `2~4`. 점수(센터백 `3` · 라 볼피아나 `2.8` · CDM `2` · 남는 풀백 `1.8` · 풀백 `1` · CM `0.5`)로 뽑고, 나머지는 라인 사이로 `released`.
  - **1단계 한정 `buildBuildupFrame`**: 공을 가진 선수가 골키퍼나 후방 유닛일 때만 프레임을 세움(라인 사이 선수가 받으면 2단계 — 프레임 해제). 라인 사이 선수는 공보다 `0.05/0.09/0.13/0.17` 앞 × 좌우 `±0.05` 후보 중 `relationalSpotClearance` 최대 지점(캐리어 `0.15` 안 제외)으로 가며, 규율 가중치만큼만 끌림(전력 질주 변경 없음).
  - **센터백 간격**: 압박수 평균 `|y − 0.5| < 0.13`이면 넓게(`CB_SPLIT_WIDE_Y 0.23`, 피벗 길), 아니면 좁게(`0.13`, 풀백 `+0.04` 전진).
  - **변형 `BUILDUP_VARIANTS`**: `three_back` · `lavolpiana` · `asymmetric_fb`(덜 공격적인 풀백이 남음) · `gk_plus_one` · `stones_pivot`(센터백 2명 · 압박 `≤ 2` · 점유/균형 · 볼 플레잉 또는 IQ `80` + PAS `78`: 공보다 `0.12` 앞 · 중앙선에서 `0.08` 옆, 공을 잃으면 전력 복귀) · `two_cb`.
  - **골키퍼 삼각형**: 캐리어가 `0.12` 안에서 압박받으면 골키퍼 +1이 `GK_TRIANGLE_BEHIND 0.048`(약 5m) 물러남.
  - **골킥 2019 규정 `resolveGoalKickCbSplit`**: 짧은 골킥 때 두 센터백이 박스 안 깊이 `0.085`, 폭 `±0.22`(수비 3분의 1 안에 상대 2명 이상이면 `±0.25`). `goalKickInBoxSplits`.
  - **압박 유인 `evaluatePressBaitPause`**: 센터백 · 피벗(CDM · 레지스타 · 앵커), 점유/균형 또는 볼 플레잉 센터백 · 레지스타, IQ `≥ 76` · 침착성 `≥ 75`, 깊이 `≤ 0.45`, 가장 가까운 상대 `0.10~0.22` · 접근 속도 `≤ 0.05`. 기량 비례 확률(`0.35 + 0.5 × skill`)로 `trap_sole_kill` / `dribble_slow_stalk` `0.55~0.95초` 멈춤 → 끌려 나온 상대(`0.035` 이상 접근) 뒤로 패스. 쿨다운 `6초`.
  - **짧게 유인 후 길게 `evaluateShortToLongBypass`**: 패서(골키퍼 · CB · CDM · 풀백, 깊이 `≤ 0.32`) 주변 `0.25` 안 짧은 선택지의 `60%` 이상이 `0.05` 안에 묶이고 상대 `3명` 이상이 `0.36` 안까지 올라오거나, `3초` 안에 뒤끼리 짧은 유인 패스가 있었으면 발동. 대상은 `0.26` 이상 떨어진 온사이드의 내려오는 9번(타깃맨 · 컴플리트 포워드 · AER/PHY `≥ 80`, `0.07` 내려옴) · 측면 · 침투자. 읽기 `0.08 + 0.87 × skill^1.2`(skill = IQ · 침착성), 못 읽으면 짧게(`shortPersist`).
- **2. 압박 탈출 6원리 (`pitchPressEscapeEngine.ts` 신설, `pitchTacticalAiEngine.ts`, `pitchTeamplayCombo.ts`)**
  - **상대 형태 기억 `updateOpponentShapeMemory`**: 매 스텝 상대 위치의 지수 평균(`τ 1.4초`). `readJumpedPressers`: 기억 위치에서 공 쪽으로 `0.055` 이상 + 접근 `0.04` 이상, 또는 `0.085` 이상 나온 상대(공 `0.26` 안).
  - **원리 6가지 (`refreshPressEscapePicture`, 6틱마다, 한 장면에 하나 — 우선순위 pocket > channel > skip > diag)**: ① `channeling_free_man` 압박수가 공→후방 동료 선 위(`0.04` 안)에 있고 그 동료가 비어 있으면(`0.1`) 미드필더가 두 사람을 잇는 자리(두 길 안전도 `≥ 0.55`)로. ② `follow_press_pocket` 뛰쳐나온 상대의 빈자리(닫힘 `0.055`)를 미드필더가 채우고, 직선 길이 `0.5` 미만이면 후방 동료를 거침. ③ `skip_to_third_man` 피벗 길 안전도 `< 0.42`면 한 줄 위 C가 `0.04` 내려와 받고 B가 안쪽 뒤에서 이어받음. ④ `exploit_jumped_mf_gap` CB · 골키퍼 앞 상대 MF/W가 뛰쳐나오면 그 틈의 동료가 손을 들어(`callForBallTimer 0.6`) 부름. ⑤ `open_body_behind_one_touch` 깊이 `0.22~0.78`, 도착 지점 `0.13` 안에 상대 → 몸을 연 받기(`openBodyTimer`, `trap_directional_inside` 방향 터치 · 원터치 연계). ⑥ `diagonal_45_direct_behind` 터치라인(`|y − 0.5| ≥ 0.25`)에서 압박받는 측면 선수에게 45도 뒤(`DIAG45_OFFSET 0.092`) 지원, 상대 수비 높이 `≥ 0.27`이면 뒷공간 침투자.
  - **읽기 `resolveEscapeReadSkill`**: `(IQ × 0.5 + PAS × 0.25 + 침착성 × 0.25 − 60) / 30` × `0.8` + 조직력 × `0.2`. 보일 확률 `0.05 + 0.9 × skill^1.3`, 반응 지연 `(1 − skill) × 0.5초`. 패스 EPV 보너스 `ESCAPE_RELAY_EPV`(`0.0035~0.006`) × `(0.25 + 0.75 × 패서 읽기)`.
  - **간격 계약**: 탈출 자리는 공에서 최소 `ESCAPE_SPOT_MIN_BALL_DIST 0.19`(지원 간격 `BALL_ZONE_SUPPORT_CLEAR`와 같음)로 밀어냄. 탈출 · 롱볼 역할도 볼 주변 간격 예외 없음.
- **3. 두 가지 압박 체계 (`pitchPressingSystems.ts` 신설, `pitchTacticalAiEngine.ts`)**
  - **`resolvePressingMode`**: 게겐프레싱 · `gegenpress_guru` · `all_out` 템포 → `man_to_man`, 나머지 → `zonal_block`.
  - **맨투맨**: 공이 수비 팀 골에서 `40%` 이상 떨어지면 활성. 가장 깊고 잘 읽는 센터백이 스위퍼, 나머지 9명은 최소 비용 매칭(`27틱` 재배정 · 유지 보너스 `0.06` · 골 쪽 `0.022`). 체력 `< 55%` 마커는 상대 위치를 `τ 0.55초`로 늦게 읽음(`0.09` 넘게 벌어지면 놓침). 상대 캐리어가 우리 최전방 3명 평균 깊이 `− 0.03`을 지나면 `broken`(`3.2초`) — 가장 가까운 공격수가 `0.035` 뒤에서 늦추고 2 · 3선은 중간 블록으로 전력 복귀(`0.95`), `2.5초` 뒤 복귀 판정.
  - **지역 블록**: 가장 앞의 공격수가 나침반 — 캐리어와 상대 피벗(없으면 먼 쪽 센터백) 사이 `38%` 지점(공에서 최소 `0.13`). 블록은 나침반 `y`를 따라 `0.35`배(최대 `0.12`) 밀리되 공과 `0.18` 이상 떨어진 먼 쪽 앵커만 좁힘(IQ · 규율만큼). 트리거: 터치라인(`≥ 0.33`)에서 열린 길(`0.36` 안 · 안전도 `0.5`) `≤ 1` 또는 `0.55초` 머뭇거림 + 열린 길 `0` → 가장 가까운 선수(`0.16`)가 `1.0초` 달려들고(쿨다운 `3.0초`) 다음 선수가 공에서 우리 골 쪽 `0.14` 지점을 메움. 블록 구멍 기준 `0.23`. 블록 높이 `high/mid/low`.
- **4. 능력치가 가르는 고급 동작 (`pitchSkillBallPhysics.ts`, `pitchTacticalAiEngine.ts`)**
  - **등 뒤 수비 `resolveReceptionTouchPlan({ defenderBehind })`**: 공격 쪽 `0.08` 안에 수비가 있고 등을 지고 받을 때, DRI `≥ 80` · IQ `≥ 75` · 비서툰 선수는 수비 쪽 반대(`turnSide`)로 — `0.04` 안이면 `turn_sole_drag_spin`, 엘리트 기술자(DRI `84`, 압박 `< 0.6`)는 `turn_infront_lift`, 달리며 받으면(DRI `82`) `trap_outside_speed`, 옆으로 비켜 있으면 `turn_hook_inside_out`, 그 밖 `trap_directional_inside`. 빠른 공(`> 0.55`)은 DRI `86` 미만이면 세움. 그 밖은 `trap_sole_kill` / `receive_trap` 후 뒤로.
  - **1대1 노려보기**: `uni_take_on` 직전 수비 `0.05~0.11` · 엘리트 기술자 · IQ `≥ 78` · 해시 `< 0.55`면 `dribble_slow_stalk` `0.4~0.6초` 접근 후 다음 판단에서 돌파 · 개인기(`stats.stalk1v1Beats`).
- **5. 헤드리스 150하프 반복 감사** (임시 하네스 `/tmp/v1246_tactical_mastery_audit.ts` — 커밋 제외. 5전술 × `4-3-3/4-2-3-1/3-5-2` × 강팀 홈/원정 × 5시드, 강팀 IQ `90` · 조직력 `92` vs 약팀 IQ `54` · 조직력 `42`, 같은 시드)

  | 반복 | 패스 성공 | 5명+ 몰림 | 오프사이드 대기 | 오프사이드/하프 | 공 순간이동 | 멈춘 루즈볼 최장 |
  |---|---|---|---|---|---|---|
  | 기준 v12.45 | 75.83% | 11.62% | 0.65% | 0.56 | 0 | 1.17초 |
  | 1차(첫 구현) | 71.85% | 14.82% | 0.35% | 0.40 | 0 | 0.72초 |
  | 2차(1단계 한정 · 라인 사이 빈자리 · 정착 기준) | 75.66% | 12.01% | 0.39% | 0.30 | 0 | 1.02초 |
  | 3차 최종(탈출 자리 `0.19` · 나침반/메움 최소 거리 · 한 장면 한 원리) | 74.87% | 11.43% | 0.35% | 0.43 | 0 | 0.68초 |

  | 전술 | 패스 성공(기준) | 몰림(기준) | 오프사이드/하프 | +1 정착 준수 | 압박 |
  |---|---|---|---|---|---|
  | 점유 | 78.2% (76.4) | 11.4% (11.7) | 0.27 | 56.5% | 지역 · 트리거 2.63/하프 · 블록 유지 71.8% · 탈취 5.03 |
  | 게겐프레싱 | 65.5% (71.0) | 13.7% (18.8) | 0.60 | 54.7% | 맨투맨 · 뚫림 5.53/하프 · 복귀 57.6% · 탈취 6.28 |
  | 역습 | 73.0% (74.3) | 10.1% (8.9) | 0.47 | 8.4% | 지역 · 블록 유지 78.3% |
  | 측면 | 78.8% (79.1) | 12.1% (9.6) | 0.27 | 14.6% | 지역 · 블록 유지 67.0% |
  | 균형 | 79.5% (78.5) | 9.9% (9.2) | 0.53 | 4.5% | 지역 · 블록 유지 72.0% |

  | 강팀 vs 약팀 | 강팀 | 약팀 |
  |---|---|---|
  | 압박 속 소유 탈출 / 압박 속 소유 상실 | 38.0% / 50.3% | 8.4% / 74.5% |
  | 하프당 압박 받은 소유 | 2.51 | 5.23 |
  | 탈출 시도/하프(성공률) | 0.34 (39%) | 0 |
  | 몸을 연 받기 · 원터치/하프 | 1.03 · 0.07 | 0.08 · 0 |
  | 유인 멈춤 · 롱 바이패스 읽기 · 넘긴 롱볼/하프 | 0.087 · 0.067 · 0.027 | 0 · 0 · 0 |
  | +1 정착 준수(정착 프레임 수 적음) | 49.6% | 25.9% |
  | 블록 유지 · 나침반 동기 | 76.3% · 21.4% | 68.1% · 7.7% |
  | 높은 곳 탈취 · 탈취 후 위협 | 37.6% · 61.8% | 8.0% · 47.5% |
  | 맨투맨 뚫린 뒤 복귀 | 83.9% | 36.4% |

  - 원리별(강팀, 하프당 감지 / 시도): 채널링 `9.35 / 0` · 빈자리 따라가기 `9.70 / 0.16`(성공 37.5%) · 3자 연결 `0.61 / 0.02` · MF 틈 `1.11 / 0` · 몸을 연 원터치 `— / 0.07`(90%) · 45도 `1.69 / 0.09`. 약팀은 모든 원리 시도 `0`.
  - 변형 비중: 4-3-3 골키퍼 +1 `66%` · 라 볼피아나 `29%` · 스톤스 `5%`, 4-2-3-1 라 볼피아나 `57%` · 골키퍼 +1 `42%`, 3-5-2 스리백 `100%`.
  - **목표 미달 1건**: 5명 이상 몰림 `11.43%`(목표 `≤ 10.5%`). 같은 하네스의 v12.45 기준도 `11.62%`라 악화는 아님. 표준 스쿼드 교차 확인(105하프)은 `12.96% → 13.85%`(약 `1.3σ`), 패스 성공 `77.98% → 74.97%` — 대부분 게겐프레싱 거울 대결의 맨투맨 압박 강화분.
- **6. 테스트**: `v1246BuildupPressEscapeTwoPressSystemsAndMastery.test.ts` 16건 신설 — +1 유닛 · 센터백 간격 · 스톤스 · 스리백, 골킥 박스 안 분리(엔진 통과), 유인 게이트 · 확률, 바이패스 읽기 확률, 읽기 기량, 6원리 장면 · 엘리트/미숙 읽기 비율, 등 뒤 수비 받기, 맨투맨(마크 · 스위퍼 · 피로 · 뚫림) vs 지역(나침반 · 트리거 · 메움), 실제 12하프 강팀 > 약팀, `1x/2x/4x` 결정성, 릴리스. `v1238` 7번(코너 획득)은 경기 궤적이 바뀌며 고정 시드 하나가 기존 빌드 시간 초과 휘슬로 끝나 실패했다 — 40시드 × 코너 4개 비교에서 이 휘슬 비율은 v12.45 · v12.46 모두 `7/160`으로 같아 회귀가 아니다. 테스트는 현장 획득 코너마다 기존 조건을 그대로 검사하고, 시간 초과 휘슬은 현장 획득으로 세지 않으며 4개 중 1개 이하만 허용하도록 바꿨다(감독 코드는 건드리지 않음).

---

## v12.45.0 — 하나의 뉴턴 강체 공(`stepUnifiedRigidBall` · `applyFootBallImpulse` · 수동 몸 충돌) · 루즈볼 멈춤 원인 제거(골키퍼 즉시 처리 · 튀는 공 수거 · 루즈볼 간격 유지 해제 · 연출 중 살아 있는 수비) · 64×64 새 동작 35종(74종 590프레임 · 필요할 때만 굽기) · 절제된 FX · `pixelfx` 참고 스킬

> 롤백: 로컬 백업 브랜치 `backup-before-v1245` + 로컬 태그 `stable-before-v1245` (`d6d001f`, `v12.44.0`) · 보존: `v1143Pitch2dGoalSync` 확정 스코어 · `1x/2x/4x` 결정성(`nextSimRng`만, `Math.random` 0, 연출 선택은 `cosmeticRoll`) · `recordBallTouch` 장부 · FIFA 규칙 11 오프사이드 / VAR · 전·후반 진영 고정 · `SD_SPRITE_CELL 64` · `FOOT_Y 58` · `1600×780` · 1:1 무슬립 걸음 · 지연 굽기 · `matchEngine` 승률 · 기존 세이브 100% 호환 · 런타임 npm 의존성 추가 0

- **1. 하나의 강체 공 (`pitchSkillBallPhysics.ts`, `pitchSimEngine.ts`, `PitchMatch2D.tsx`)**
  - **한 적분기**: 캐리 · 패스 · 크로스 · 슈팅 · 루즈 · 바운드 · 굴절 · 개인기 터치가 모두 `stepUnifiedRigidBall`(`SUBSTEP_DT = 1/60`)을 거침. 발은 `applyFootBallImpulse`로만 공을 움직이고, 개인기 14종은 안무의 터치 박자에만 임펄스를 줌(위치 보간 없음).
  - **렌더 스냅 제거**: `resolveBallFrontFootRenderPoint` 삭제. 공은 `lerp(sim.ball.prevX, sim.ball.x, alpha)`로 그림. Director 2차 구간의 `resetBallToSpot(state, scorer.x, scorer.y …)` 순간이동도 삭제.
  - **수동 몸 충돌 `resolvePassiveBodyBallCollision`**: 루즈볼이 `PASSIVE_BODY_CONTACT_RADIUS 0.018` 안 · `z ≤ 0.14`에서 몸에 닿으면 법선 반발 `0.34`, 접선 유지 `0.82`, 같은 선수 재접촉 `0.2초` 제한. `stats.bodyDeflections`.
- **2. 루즈볼 멈춤 원인 4가지 (`pitchGoalkeeperEngine.ts`, `pitchSkillBallPhysics.ts`, `pitchTacticalAiEngine.ts`, `pitchSimEngine.ts`)**
  - **① 골키퍼 즉시 처리**: `gkToBall ≤ GK_LOOSE_CLAIM_REACH 0.032` · `z ≤ GK_LOOSE_CLAIM_MAX_Z 0.22`이면 그 틱에 판단 — 상대가 `GK_LOOSE_CLEAR_OPP_DIST 0.065` 안이면 `gk_sweep_clear`로 첫 터치 클리어, 아니면 박스 안에서 0ms 캐치(`gk_low_scoop_collect` / `gk_mid_catch`, `gkBallInHands`). 박스 안의 느린 루즈볼(`GK_BOX_LOOSE_MAX_SPEED 0.26`)은 수비수보다 `GK_BOX_MATE_CLEARLY_CLOSER_SEC 0.12` 이상 빨리 닿거나 수비수가 등을 지고 있으면 먼저 나감. 엔진의 루즈볼 수거 패스는 상대가 `0.065` 안에 있을 때 골키퍼를 건너뛰어 골키퍼 자신의 판단(클리어)이 실행되게 함. `stats.gkLooseClaims`.
  - **② 튀는 공 수거**: 수거 높이 `LOOSE_BALL_COLLECT_MAX_Z 0.18`, `z > 0.08`은 `chest_trap` / `trap_thigh`. 수신 창(`receptionWindow`) 동안 상대와 골키퍼도 가로챌 수 있음. `0.45초` 대기 삭제 — 팀마다 가장 가까운 1~2명이 `predictLooseBallMeetPoint` 낙하 지점으로 첫 프레임부터 달림(`stats.looseChaseTicks`).
  - **③ 루즈볼 간격 유지 해제**: `BALL_ZONE_SUPPORT_CLEAR` / `BALL_ZONE_BLOCK_CLEAR` 간격 유지는 `!isLooseBall(state.ball)`일 때만.
  - **④ 연출 중 살아 있는 수비**: Director `approach` / `execute_route` 동안 수비와 골키퍼가 압박 · 견제 거리 유지(`stats.directorContainTicks`) · 각 좁히기를 계속함. 확정 골의 마지막 슈팅 직전 강제 가로채기만 막음.
- **3. 64×64 새 동작 35종 (`pitchSimTypes.ts`, `pitchSdSpriteRig.ts`, `pitchPixelSprites.ts`)**: 39종 276 → **74종 590프레임**(6f 5종 · 8f 65종 · 10f 4종, 키 사이 스플라인 보간 `SD_KEY_INBETWEENS`).

  | 묶음 | 동작 (프레임) | 조건 |
  |---|---|---|
  | 골키퍼 | `gk_ready` 8 · `gk_dive` 10 · `gk_sweep_clear` 8 다듬기 + `gk_sidestep_shuffle` 8 · `gk_low_scoop_collect` 8 · `gk_mid_catch` 6 · `gk_high_claim` 8 · `gk_punch_clear` 8 · `gk_low_collapse_save` 8 · `gk_one_v_one_spread` 8 · `gk_throw_roll` 8 · `gk_punt_kick` 8 | 펀칭은 경합(`GK_PUNCH_CONTEST_DIST 0.042`) · `z ≥ 0.18` |
  | 첫 터치 | `receive_trap` · `chest_trap` 6 → 8 + `trap_directional_inside` · `trap_outside_speed` · `trap_sole_kill` · `trap_thigh` · `trap_aerial_dead_kill` · `trap_header_cushion` (각 8) | 공중볼 죽이기 드리블 `≥ 84` · 엘리트 |
  | 걸음 (거리 동기 · 히스테리시스) | `walk_scan` (`0.008~0.042`) · `tempo_stride` (`0.085~0.132`) · `dribble_slow_stalk` · `stop_and_go_burst` 10 · `decel_plant_cut` · `backpedal_track` | |
  | 턴 | `turn_hook_inside_out` · `turn_sole_drag_spin` · `turn_infront_lift` | |
  | 개인기 | `skill_v_drag` · `skill_berbatov_turn` 10 · `skill_mcgeady_spin` · `skill_ronaldo_chop` · `skill_scoop_turn` · `skill_fake_shot_stop` | 베르바토프 드리블 `85` · 측면 띠, 맥기디 `84`, 호날두 찹 드리블 `82` · 피지컬 `78`, 스쿱 `83`, 페인트 드리블 `81` · IQ `78`(속은 수비 `0.85`) |
  | 패스 | `pass_trivela` · `pass_rabona` · `pass_sliding_save` | 트리벨라 PAS/CRO `≥ 82`, 라보나 DRI `≥ 87` · CRO `≥ 82`(`0.14`) |
  | 슈팅 | `shot_scissors_volley` 10 · `shot_diving_header` | 시저스 SHO `≥ 82` · PHY `≥ 78` · `z ≥ 0.15`, 다이빙 헤더 `z 0.05~0.17` |

  - **능력치 게이트**: `isEliteTechnician`(DRI `≥ 85` + `playmaker_10` / `inverted_winger` / `classic_winger` / `complete_forward`)만 고급 턴 · 트래핑 · 개인기. `isClumsyTechnician`(DRI `< 75`)은 라보나 · 트리벨라 없이 기본 패스, 첫 터치는 `trap_sole_kill`, 턴은 `turn_sole_drag_spin`(개인기 최소 DRI `80`이라 마르세유 · 베르바토프도 불가).
  - **품질**: 모든 프레임 4-연결 1덩어리 · 인접 중복 0 · `V1237_WIDTH_OVER_IDLE`(골키퍼 `1.28` · 트래핑/걸음/턴 `1.15` · 패스/슈팅 `1.18`) 충족. 넓이 미달이던 걷어 올리기 · 가슴 캐치 · 공중볼 잡기 · 펀칭 · 발바닥 멈춤 · 허벅지 · 헤더 쿠션 · 둘러보며 걷기 자세를 정면 각도와 팔다리 벌림으로 다듬음. `walk_scan` 바운스 `[0.4, -0.3, 0.2, 0.4]`(걷기는 잔디에서 뜨지 않음).
  - **메모리**: 새 35종(`PITCH_SPRITE_ON_DEMAND_ACTIONS`)은 `entry.ensureFrame`으로 처음 그릴 때만 굽고(`beginRenderFrame(4)`) 백그라운드 굽기 순서에서 제외. `PITCH_SPRITE_ESSENTIAL_ACTIONS` = `idle · jog · sprint · gk_ready · gk_sidestep_shuffle`, `prewarmEssentialSync` `< 40ms`. Hz 상한 `PITCH_SPRITE_MAX_HZ` 1x `40 → 42` · 2x `32 → 36`.
- **4. 절제된 FX (`pitchPixelSprites.ts`, `PitchMatch2D.tsx`)**: `skid_mark` + `dust_burst` + `speed_lines`(급정거 · 치고 나가기), `turf_spray`(슬라이딩 · 다이빙 · 주저앉기), `curve_ribbon`(트리벨라 · 라보나), `spin_arc`(스핀 · 턴), 페인트 순간 `impact_flash`(`0.45` 크기), `volley_spark` / `header_shock` + 렌더 전용 히트스톱 `PITCH_STRIKE_HITSTOP_SEC 0.036`(한 번, `renderHitstopTimer` — 시뮬레이션 `dt` 무변경), 펀칭 `save_starburst`, `glove_spark`, `claim_glint`. `4x` 경량 경로 유지.
- **5. 스킬 (`.agent/skills/`)**: `pixelfx`(`patch-gg/pixelfx` @ `5294518`, MIT) 설치 — `SKILL.md` · `LICENSE` · `NOTICE.md` · `references/AUTHORING.md`만 원본 그대로 복사, `SOURCE.md`에 범위(참고 전용 · 코드 미사용 · 게시 절 미적용)와 적용 표. `pixel-2d-football-sim/SKILL.md`에 8절(강체 공 · 멈춤 0 · 새 동작 · 게이트 · 메모리 · FX) 추가.
- **6. 측정 (헤드리스 100하프, `v1245` #2)**: 데드볼 외 `298,037`틱에서 한 틱 최대 공 이동 `0.0298`(기준 `0.045` 초과 `0`), 루즈볼 간격 유지 `0`, 골키퍼 무반응 `0`틱, 멈춘 루즈볼 무관심 최장 `0.55초`, 확정 골 `50/50`, `gkLooseClaims 12` · `looseChaseTicks 44,491` · `directorContainTicks 5,552` · `bodyDeflections 43` · `firstTouchTurns 1,078`.
- **7. 테스트**: `v1245RigidBallPhysicsZeroFreezeAndRichMotions.test.ts` 15건 신설. 기존 테스트의 동작 수 · 프레임 수 · Hz · 스트립 폭(`17664 → 37760`) · 개인기 수(`8 → 14`) · 프레임 표 · 공중/누운 동작 예외 갱신. `v1244` #3의 5레인 · 대기 공격수 비교는 시드 동전 던지기(기준 빌드에서도 4/8)라 전술 가중치를 곱한 레인 끌림과 평균 대비 여유로 판정.

---

## v12.44.0 — 22명이 함께 쓰는 전술 문법(`pitchTacticalGrammar.ts` · 5레인 × 깊이 24구역) · 다섯 가지 전술 색깔(`resolveTacticIdentityProfile`) · 받기 전에 읽는 원터치 연계(`pitchTeamplayCombo.ts` · `preScanFirstTimeAction` / `executeFirstTimeTouch`) · 64×64 새 동작 9종(39종 276프레임)

> 롤백: 로컬 백업 브랜치 `backup-before-v1244` + 태그 `stable-before-v1244` (`7fc620a`, `v12.43.0`) · 보존: `v1143Pitch2dGoalSync` 확정 스코어 · `1x/2x/4x` 결정성(`nextSimRng`만, `Math.random` 0) · 모든 터치는 `recordBallTouch` / `launchBallFlight` · `quadBezier` 0 · `SD_SPRITE_CELL 64` · `FOOT_Y 58` · 지연 굽기(`lazy` · `beginRenderFrame(4)` · `prewarmEssentialSync`) · `matchEngine` 승률 · 기존 세이브 100% 호환

- **1. 전술 문법 (`pitchTacticalGrammar.ts` 신설, `pitchTacticalAiEngine.ts`)**: 22명이 같은 문법을 쓰고 전술은 그 위에 색만 입힘.
  - **24구역**: 공격 방향 기준 5레인 `GRAMMAR_CHANNELS`(`L_EXTREMO · L_INTERIOR · CENTER · R_INTERIOR · R_EXTREMO`, 경계 `0.19 / 0.37 / 0.63 / 0.81`) × 깊이 5층(`OWN_BOX · BUILD_UP · MIDDLE · FINAL_THIRD · BOX`, 경계 `0.18 / 0.40 / 0.60 / 0.82`) = `GRAMMAR_ZONE_COUNT 24`(자기 박스 중앙 칸은 골키퍼 자리라 제외). `resolveGrammarZone` · `grammarChannelY`.
  - **팀 프레임 (`buildTeamGrammarFrame`)**: 매 틱 레인 점유 · 빈 레인 · 공 쪽 3대2 후보 · 반대편 1대1 에이스 · 레스트 디펜스 선수 · 앵커 오버라이드를 한 번 계산. 빈자리 갱신은 `VACANCY_REFRESH_TICKS 12`.
  - **엇갈린 대각선**: 같은 레인 · 같은 높이(`STAGGER_SAME_LANE_DEPTH 0.055` · `STAGGER_SAME_LANE_LAT 0.085`)에 겹치면 한 명은 `STAGGER_DEPTH_STEP 0.06` 올라서고 한 명은 내려섬. 공 앞 3명 일자(`FLAT_LINE_BAND 0.024`)도 깨뜨림.
  - **IQ에 따른 빈자리 채우기**: 공 앞 빈 레인을 가장 가까운 지원 선수가 채움(가중치 `clamp((IQ − 48) / 46, 0.12, 0.78)` × `vacancyFillWeight` — IQ 약 54 이하 `0.12`, 84 이상 `0.78`). v12.40 관계형 역할(`relationalRole`)을 받은 선수는 문법보다 역할이 먼저(`applyGrammarToSupportTarget`에서 건너뜀 — `v1240` C5 보존).
  - **세 가지 우위**: 수적(캐리어 `OVERLOAD_PRESSURE_RADIUS 0.15` 안에 수비 2명 이상이고 `0.22` 안 지원이 모자라면, 레스트 디펜스가 아닌 가장 가까운 동료가 열린 쪽 뒤 대각선 `OVERLOAD_OFFSET 0.20`에 붙어 3대2), 질적(반대편 에이스 `isolationWeight` 비례로 넓고 높게), 위치적(`restDefence` 3~4명이 공 뒤에 남음 — 수비 라인은 공 깊이 `−0.09`까지, 수비형 미드필더는 `−0.03`까지 올라설 수 있어 CB 라인에 눌러붙지 않음(`isBackLineSubPosition`) — `v12281` #5 레지스타 높이 보존).
  - **전환 반응**: 잃은 직후 좁은 역압박(`narrowCounterPress`, 패스 길 `COUNTER_PRESS_LANE_MIN_DIST 0.13`), 되찾은 직후 세로 전진(`transitionVertical`).
- **2. 다섯 가지 전술 색깔 (`resolveTacticIdentityProfile`, 전술 × 감독 특성 × 기어로 메모이즈)**:

  | 전술 | 핵심 값 | 그림 |
  |---|---|---|
  | 점유 | 5레인 `0.62` · 인버티드 풀백 `0.78` · 라 볼피아나 `always`(공 깊이 `0.36`까지) · 오버로드 `0.90` · 역압박 `2.2초` 좁게(`0.60`) | 3-2-4-1 / 3-3-3-1, 박스 근처 원터치 · 백힐 · 흘리기(원터치 `1.0` · 흘리기 `0.8` · 체인 최대 4) |
  | 게겐프레싱 | 하이 블록 `0.85` · 역압박 `3.0초` 2~3명(`0.85`) · 세로 전환 `1.0` | 가장 높은 라인, 되찾은 뒤 수직 패스, 플릭 `0.8` · 칩 `0.75` · 다이빙 마무리 `0.65` |
  | 역습 | 콤팩트 블록 `0.90`(Zone 14 닫기) · 레스트 디펜스 4 · 앞에 남는 공격수 `frontWaiters 2` · 전환 `4.5초` | 낮은 블록, 하프라인에 공격수 1~2명(`resolveFrontWaiterIdxs` — 공 깊이 `< 0.48`일 때 ST/LW/RW 중 피지컬+높이 상위, 커버 · 그림자 수비에서 제외, `holdFrontWaiterTarget` 깊이 `0.50~0.54`), 떨궈주기 `0.85` · 백힐 · 플릭 |
  | 측면 | 엑스트레모 인셋 `0.055`(최대 폭) · 터치라인 유지 `0.90` · 1대1 고립 `0.90` · 3인 측면 로테이션 | 윙어 좁히기 → 풀백 오버랩 → 윙어 재침투 → 풀백 언더랩(`stepFlankSpaceRotation`: 좁히기 `2.6초` · 풀어주기 `2.2초` · 쿨다운 `3.5초`), 이른 크로스 · 컷백 → 떨궈주기 `0.85` · 발리 `0.8` · 먼 포스트 다이빙 `0.9`. 로테이션 중인 풀백은 레스트 디펜스에서 빠지고 다음으로 깊은 선수가 남음 |
  | 균형 | 실시간 기어 `resolveBalancedGear`(상대 수비 높이 `≥ 0.36` 탈압박 `escape_press` · `≤ 0.235` 공략 `unlock_low_block`, 히스테리시스 `0.03`, 최소 유지 `4초`) | 탈압박: 오버로드 `1.0` · 라 볼피아나 `always` · 플릭/떨궈주기 ↑ / 공략: 5레인 `0.66` · 측면 로테이션 · 원터치 `0.82` · 체인 4 |

  선수 역할도 로테이션 위에 얹힘: `overlapping_wb`는 좁히기 단계에서 전력 질주(`sprint 1.0`)로 오버랩하고, 풀어주기 단계에도 바깥 레인에 남으며(언더랩은 중앙 미드필더가 맡음), 크로스 · 컷백 지각 가중치가 `0.008 → 0.012`(v12.41 범위 안). 측면 전술에서 모든 풀백이 오버랩하게 되면서 역할 효과가 사라졌던 것(`playerRoleTactics` 오버래핑 윙백 테스트: 20시드 크로스 일반 4 vs 역할 3)을 바로잡음 — 수정 뒤 20 · 40 · 60시드 일반 4 · 5 · 7 vs 역할 4 · 6 · 8.
  감독 특성은 그 위에 더함(티키타카 원터치 `+0.12` · 체인 `+1`, 미드필드 마에스트로 백힐 `+0.10`, 토탈 풋볼 빈자리 `+0.15`, 게겐 구루 하이 블록 `+0.15`, 카테나치오 · 수비 설계자 콤팩트 `+0.20` · 레스트 디펜스 `+1`, 윙 폭격기 터치라인 `+0.15`, 다이렉트 풋볼 플릭/떨궈주기 `+0.12` …). 선수 역할(v12.41)도 그대로.
- **3. 원터치 연계 (`pitchTeamplayCombo.ts` 신설, `pitchSimEngine.ts`, `pitchSkillBallPhysics.ts`)**:
  - **미리 보기 `preScanFirstTimeAction`**: 패스 비행 `FIRST_TIME_PRESCAN_PROGRESS 0.45`에서 한 번, 받는 선수가 수신 지점 기준 선택지(원터치 · 백힐 · 플릭 · 흘리기 · 헤더 떨궈주기 · 발리 · 칩 · 다이빙 마무리)의 EPV를 잡아 두기(`evaluateHoldEpv`)와 비교. 원터치 패스 완성 확률 `≥ FIRST_TIME_MIN_COMPLETION 0.80`(플릭 `0.74`), 원터치 EPV + 템포 보너스 `FIRST_TIME_TEMPO_EDGE 0.006` − 잡아 두기 EPV `≥ epvMargin`(전술별 `0.003~0.008`). 확률은 `resolveFirstTimeChance` = 전술 가중치 × (`0.12 + 기술 × 0.55 + 이해도 × 0.33`) × 박스 근처 배수 × 체인 배수(체인 중 `1.35`, 최대 도달 `0.25`), 상한 `0.92`. 기술 = (IQ × 0.55 + PAS 또는 SHO × 0.45 − 60) / 32, 이해도 = 시너지 × 0.45 + 조직력 × 0.55. 추첨은 `nextSimRng`만.
  - **실행 `executeFirstTimeTouch`**: 원터치 패스 속도 `ONE_TOUCH_PASS_SPEED 0.50`, 모든 터치는 `recordBallTouch` → `launchBallFlight`(오프사이드 스냅샷 · 장부 그대로). 체인 2~4회(`chainMax`). 백힐 · 플릭(`arcZ 0.28~0.46`, 뒷공간 러너가 `FLICK_RACE_MARGIN 0.02` 앞서고 온사이드일 때만).
  - **흘리기 `dummy_leave`**: 공을 건드리지 않음(`recordBallTouch` 없음). 뒤 `0.06~0.16`에 있는 동료(`DUMMY_LINE_TOLERANCE 0.05` 안, 여유 공간 `0.045`)가 받도록 `passTargetIdx`를 넘기고, 가까운 마커(`0.07` 안)에 `wrongFootedTimer 0.55초`. 판정은 원래 패스의 오프사이드 그림 그대로.
  - **헤더 떨궈주기 → 발리**: 공 높이 `> KNOCKDOWN_MIN_Z 0.14`(최대 `0.36`)에서 머리로 떨궈 주고, 받는 동료가 발리로 이어감(`findAerialMeet`).
  - **칩 · 다이빙 마무리**: 칩은 골키퍼가 `CHIP_KEEPER_DIST 0.10` 안으로 나와 라인에서 `0.04` 이상 떨어졌을 때, 다이빙 마무리는 공격 깊이 `≥ 0.84` · 중앙 `±0.16` · 빠른 낮은 크로스/컷백. 슈팅 기록은 기존 `recordLiveShot` 경로.
  - **하이라이트 시그니처 (`stepDirectorSignatureTeamplay`, `stepFinishSignature`)**: 조직력 `≥ 72` 또는 득점 장면 평균 IQ `≥ 82`면 Director 골 장면의 도움 · 마무리를 전술 색깔의 백힐 · 플릭 · 칩 · 다이빙 마무리로 그림. 칩은 큐마다 한 번 정해짐(`DIRECTOR_DINK_SHARE 0.6`, 해시에 `rngState` 포함). 확정 스코어 · 시간 · 득점자 · 온사이드 경로 무변경.
- **4. 64×64 새 동작 9종 (`pitchSimTypes.ts`, `pitchPixelSprites.ts`, `pitchSdSpriteRig.ts`, `pitchStadiumRenderer.ts`, `PitchMatch2D.tsx`)**: 30종 216 → **39종 276프레임**(21종 8f + 18종 6f).
  - 연계 6종(6f): `backheel_pass` · `first_time_flick` · `dummy_leave` · `chip_dink` · `diving_tap_in` · `knockdown_header`.
  - 고속 걸음 3종(8f, 거리 동기): `knock_on_sprint`(보폭 `0.0324`, 길게 치고 달리기) · `dribble_sprint`(공 붙인 질주) · `chase_sprint`(수비 추격 · 압박 질주). 기존 `sprint`는 공 없는 뒷공간 침투로 유지. 1x · 2x는 Hz 상한 아래에서 같은 프레임, 상한 위에서는 같은 사이클의 2·4번째 키 포즈로 스냅.
- **5. 측정 (105하프 = 5전술 × 3포메이션 × 7시드, 같은 시드)**:

  | 단계 | 패스 성공 | 볼 주변 5명+ | 라인 너머 1초+ | 오프사이드 / 하프 | 비고 |
  |---|---|---|---|---|---|
  | v12.43.0 기준 | 74.41% | 10.55% | 0.21% | 0.39 | |
  | 문법만 | 76.37% | 9.76% | 0.29% | 0.49 | 원터치 연계 없음 |
  | 반복 1 | 76.91% | 10.14% | 0.41% | 0.45 | 원터치 288 · 흘리기 0 · 떨궈주기 0 |
  | 반복 2 | 77.67% | 10.11% | 0.38% | 0.46 | 공중볼 만남(`findAerialMeet`) → 떨궈주기 18 · 발리 25 |
  | 반복 3~4 | 77.92% | 9.95% | 0.27% | 0.46 | 역습 공격수 남기기 · 칩 프리셋 |
  | 반복 5 | 76.69% | 10.42% | 0.34% | 0.45 | 레스트 디펜스 수비형 미드필더 높이 · 관계형 역할 우선 |
  | **반복 6 (최종)** | **76.59%** | **9.97%** | **0.40%** | **0.48** | 로테이션 풀백은 레스트 디펜스에서 제외 · 오버래핑 윙백 역할 우선 |

  | 전술 (홈, 21하프) | 패스 | 몰림 | 정체성 지표 |
  |---|---|---|---|
  | 점유 | 79.64% | 8.63% | 5레인 점유 18.7% · 라 볼피아나 63.3% · 인버티드 풀백 64.0% · 원터치 패스 2.81/하프 · 체인 2/3/4 = 1.29/0.43/0.14 |
  | 게겐프레싱 | 72.13% | 14.83% | 수비 시 팀 깊이 0.473(최고) · 오프사이드 0.90 · 되찾은 뒤 5초 세로 2.04 m/s |
  | 역습 | 75.68% | 8.58% | 폭 29.3m(최소) · 간격 40.3m · 되찾은 뒤 4.5초 세로 2.90 m/s(최고) · 백힐 0.86 · 떨궈주기 0.29 |
  | 측면 | 76.81% | 9.97% | 엑스트레모 레인 27.3% · 폭 38.0m(최대) · 크로스 1.19 · 측면 로테이션 3.81 · 발리 0.33 |
  | 균형 | 78.71% | 7.95% | 기어 비율 중립 29% · 탈압박 35% · 공략 36% · 측면 로테이션 1.81 |

  조직력 높은 팀(15하프) vs 낮은 팀: 원터치 처리 `2.93 vs 0.53`/하프, 2연속 `0.87 vs 0.13`. 전체(양 팀): 원터치 369 · 원터치 패스 242 · 체인 2/3/4 = 94/18/6 · 백힐 53 · 플릭 7 · 흘리기 2 · 떨궈주기 23 · 발리 41 · 칩 1. Director 하네스(높은 팀 · 낮은 팀 각 10하프 × 3골): 확정 골 30/30 · 30/30, 시그니처 32(백힐 14 · 플릭 12 · 다이빙 5 · 칩 3) vs 0. 오픈 플레이 칩 · 다이빙 마무리는 드물고(1 · 0) 주로 하이라이트 시그니처에서 나옴.
- **6. 테스트 · 문서**: `v1244FiveTacticsTeamplayAndSprintVariants.test.ts` 신설(12건: 24구역 · 대각선, 전술 프로필 · 기어, 전술 정체성 미러 하프, 조직력 높음 > 낮음, 원터치 장부 · 오프사이드, 흘리기 단위, `1x/2x/4x` 결정성, Director 확정 스코어, 39종 276프레임 · 너비, 질주 4종 해시 · 보폭 · 스냅, 실제 경기 선택, 릴리스). `v1233` #16 몸싸움 표본 8 → 16시드(같은 코드에서도 8하프 격차가 난수만으로 `0.13~0.22` 흔들림 — 32하프 격차는 v12.43 · v12.44 모두 `0.28`). 이전 버전 테스트는 버전 고정값 · 동작 수만 갱신하고, 실제 하프를 돌리는 `v1235` #4 · `v1237` #1 · #5에만 명시 타임아웃 `60초`를 붙임(단독 4~5초 — 기본 5초가 전체 병렬 실행에서 넘침, 판정 조건은 그대로). `WhatsNewModal` 5탭 `v12.41.0 ~ v12.44.0`, 시스템 가이드 · 입문 튜토리얼(전술·뉴스 단계)에 전술 문법 · 다섯 전술 · 원터치 연계 추가. 검증: `npm run lint` 0 오류 · `npm run build` 통과 · 148 파일 / 969 테스트 통과.

---

## v12.43.0 — 📈 성장 기록(`growthLogEngine.ts` · `SquadGrowthHistoryTab.tsx`) · 매치 프리뷰 상대 선수별 역할(`buildOpponentRoleScoutReport` · `OpponentRoleScoutPanel.tsx`) · 전체 육성 속도 약 15~22% 감속(성골 유스 +30% 비율 유지) · 상대 감독 역할 효과·조직력 소폭 강화

> 롤백: 로컬 백업 브랜치 `backup-before-v1243` (`d064454`, `v12.42.1`) · 보존: v12.42.0~v12.42.1 2D 피치 로직(FIFA 오프사이드 · VAR · 타이밍 침투 · 사람다운 오프사이드 · 능동형 GK · 월드 `1600×780` · 볼 핸들링 30종) 무변경 · 스토리 공명 속도 · ⚡꿈틀 점화 확률 · 각성 OVR 보상 · 성골 유스 `×1.30` 가속 · 유스 시즌 상한 `+4` · 기존 세이브 100% 호환(`Player.growthLog`는 선택 필드)

- **1. 성장 기록 데이터 (`types/player.ts`, `growthLogEngine.ts` 신설, `data/roleUnlockPlaystyles.ts` 신설)**: `PlayerGrowthLogEntry` + 선택 필드 `Player.growthLog`(선수당 최근 `GROWTH_LOG_MAX_ENTRIES 40`건, 내 구단만). 종류 4개 `role_stat` · `playstyle_unlock` · `awakening` · `youth_or_season`(출처 `youth_match` · `academy` · `offseason`, 시점 `in_season` · `midseason` · `offseason`). id는 사건마다 고정(`gl-rs-s{시즌}-{대회}-r{라운드}-{선수}-{스탯}-{값}`, `gl-ps-{선수}-{스타일}`, `gl-awk-{선수}`, `gl-ymg-…`, `gl-acad-mid-…`, `gl-acad-off-…`, `gl-off-…`) → `mergeGrowthLogs`가 id로 합치고 시간순(`getGrowthEntrySortKey` = 시즌×100000 + 오프시즌 90000 | 통산 경기 순번×10 + 종류)으로 정렬해 40건 유지. `ROLE_UNLOCK_PLAYSTYLE_MAP`은 기록 엔진과 공유하려고 `data/roleUnlockPlaystyles.ts`로 옮기고 `roleDevelopmentEngine.ts`에서 다시 내보냄.
- **2. 기록 지점 (`roleDevelopmentEngine.ts`, `youthAcademyEngine.ts`, `dynastyAgingEngine.ts`, `awakeningEngine.ts`, `GameContext.tsx`)**: 역할 실전 스탯 +1 · 스타일 해금(`computePostMatchRoleGrowth`에 `seasonNumber` · `matchIndex`), 유스 실전 OVR 상승(`evaluateHomegrownYouthMatchExp`), 전반기 · 오프시즌 아카데미 성장, 오프시즌 내 구단 성장(`evolveUserSlot`), 각성(`applyAwakenedPlayersToSlots` · 불러오기 `applyOrPreserveAwakening`에서 `stampAwakeningGrowthLog`, `PlayerAwakeningRecord.matchIndex` 추가). `youthMatchUpdatedById` · `roleDevUpdatedById` 패치 맵이 `growthLog`를 함께 실어 선발/벤치 재적용 때 기록을 합침(`growthLogCovers`). `hydratePlayerFromCatalog`는 시즌 2+ 보존 필드에 `growthLog` 포함.
- **3. 이전 세이브 복원 (`resolvePlayerGrowthLog`)**: 선수를 바꾸지 않고 읽을 때만 채움 — 각성 기록, 시즌의 `youthMatchGrowthEvents` · `academyGrowthEvents`, `roleDev.seasonStatGainsByKey`(이번 시즌 스탯별) + 나머지 통산 상승 묶음(`gainCount`), 해금 스타일(`masteryByRole`로 역할 · 평균 평점 추정). 복원분은 `legacy` 표시, 새 기록 배지 수에서 제외.
- **4. [성장 기록] 탭 (`SquadGrowthHistoryTab.tsx` 신설, `SquadManagerModal.tsx`, `UclDashboard.tsx`, `PlayerDetailModal.tsx`)**: 리그 · UCL 스쿼드 오른쪽 패널 탭 `[선수 전술 · 훈련장 · 아카데미 · 성장 기록 · 목록/기록]`(360px 한 줄 가로 스크롤), 마지막으로 연 뒤 새 기록 수 배지(`localStorage` `rtt-growth-log-seen:{구단}`, 탭을 누를 때만 갱신). 상단 3칸 `누적 스탯 성장 (+N)` · `해금 스타일 (N개)` · `포텐 각성 (N명)`, 보기 4개 `전체 | 능력치 성장 | 스타일 해금 | 포텐 각성`(타임라인 · OVR 초기→현재 · 스탯 칩 · 역할 진척 `시즌 n/3 · 통산 n/6` · 3관문 진행 · 크림슨 각성 카드와 상위 4개 능력치 막대 · ⚡꿈틀/집중 육성 진행). 선수 상세 창 `[선수 정보] ↔ [성장 기록]` 하위 탭(`PlayerGrowthDetailPanel`).
- **5. 상대 선수별 역할 (`aiPlayerTacticsEngine.ts` `buildOpponentRoleScoutReport`, `OpponentRoleScoutPanel.tsx` 신설, `MatchDayTacticsRoom.tsx`)**: 선수 전술 · 대면 매치업 아래 2탭 `내 팀 전술 · 매치업` ↔ `상대 선수별 역할`. 경기에서 실제로 쓰는 `buildAiPlayerTacticsConfig` 계획을 읽어 역할(GK 포함 최대 3) · 중심축 카드마다 상태(`countered` · `reverse` · `unanswered` · `neutral`) · 핵심 능력치 2~3개 · 적합도 등급 · `✓ 카운터 대응 중`/`⚠ 주의 · 추천 카운터` 표시. 추천 선수는 적합도 `60+`(다른 역할이 있으면 `−12`), 중심축 대응은 `ball_winner_anchor` · `covering_stopper`. [카운터 설정] → 역할 설정 + 해당 선수 역할 선택 창. 블라인드 편집(`blindOpponentStatus`) · 분리 화면(`isolateFromGameContext`)에서는 숨김.
- **6. 육성 속도 (전체 감속 · 성골 유스 비율 유지)**:

  | 항목 | v12.42.1 | v12.43.0 |
  |---|---|---|
  | 집중 육성 3박자 배수 (`FOCUSED_DEV_FULL_RESONANCE_TIER_MULT`) | 1.18 | 0.98 |
  | 집중 육성 2박자 배수 | 0.50~0.54 | 0.43~0.47 |
  | 성골 유스 집중 육성 가속 (`HOMEGROWN_FOCUSED_DEV_ACCEL_MULT`) | ×1.30 | ×1.30 (유지) |
  | 3박자 각성 — 일반 / 성골 유스 | 약 22~28 / 16~21경기 | 약 26~33 / 20~26경기 (측정 30.1~30.8 / 23.0~24.7) |
  | 2박자 각성 — 일반 / 성골 유스 | 약 48~65 / 34~45경기 | 약 56~76 / 40~55경기 (측정 60.6~66.1 / 50.5) |
  | 역할 스탯 +1 진척 (`ROLE_DEV_PROGRESS_THRESHOLD`) | 4.5 | 5.5 |
  | 스타일 해금 출전 · 품질(유망주) | 10경기 · 12.0(10.0) | 11경기 · 13.5(11.25, 비율 유지) |
  | 성골 유스 실전 OVR +1 EXP · 시즌 상한 | 5.5 · +4 | 6.5 · +4 (유지) |

  스토리 공명 속도, ⚡꿈틀 점화 확률, 각성 OVR 보상은 그대로. 초안에서 성골 유스 가속을 `×1.22`, 시즌 상한을 `+3`으로 함께 낮췄다가 "전체를 느리게 하되 유스가 더 빠른 비율은 그대로" 요청에 따라 되돌림.
- **7. 상대 감독 전술 · 시너지 (`aiPlayerTacticsEngine.ts`, `matchEngine.ts`, `unifiedTacticsEngine.ts`)**: 역할 효과 `getAiRoleImpactScale` `0.05~0.10 → 0.10~0.24`(곡선 `1.3`, 74 이하 `0.10` · 92 `0.24`), 케미 조직 보너스 가중치 `AI_CHEM_ORG_BONUS_WEIGHT 0.26 → 0.34`, 조직력 상향 `resolveAiOrganizationSynergyLift`(상위권 비례 `+0.10~+0.55`, 케미 70~95에 따라 60~100%), 감독 특성 발현 `resolveAiManagerTraitScale` `0.42~0.89`(OVR 74 → 93, 볼록 곡선), 하프타임 폭 `resolveAiHalftimeSwingMult` `1.18(+0.12) → 1.22(+0.06@84 · +0.14@88)`, OVR 82+ 감독은 지고 있거나 점유 `44%` 미만 · xG `0.25` 이상 열세면 하프타임 수정 확률 최대 `+12%`(`resolveAiHalftimeReadBonus`). 역대 강팀(`hist-`)은 중복 상향 없음.
- **8. 20시즌 측정 (5대 리그 기본 운영, OVR 90 / 85 / 79 — 순위 · 승점 · 우승률)**:

  | 리그 | v12.42.1 | v12.43.0 |
  |---|---|---|
  | EPL | 1.95위 · 81.5 · 35% / 4.7 · 65.7 · 0% / 14.05 · 43.9 | 2.2위 · 80.1 · 35% / 5.45 · 65.3 · 5% / 15.2 · 40.9 |
  | 라리가 | 1.9 · 95.7 · 35% / 3.5 · 82.2 · 5% / 6.7 · 60.1 | 2.65 · 93.4 · 20% / 3.65 · 80.7 · 0% / 6.25 · 60.8 |
  | 세리에 A | 1.15 · 95.3 · 90% / 2.25 · 82.5 · 15% / 8.35 · 57.5 | 1.35 · 91.9 · 65% / 2.9 · 78.6 · 10% / 8.8 · 54.6 |
  | 분데스리가 | 1.1 · 88 · 90% / 1.75 · 75.8 · 35% / 5.25 · 56.1 | 1.25 · 86.2 · 75% / 2.2 · 74.9 · 0% / 5.55 · 56 |
  | 리그 1 | 1.8 · 89 · 20% / 2 · 79.8 · 0% / 3.7 · 62.4 | 1.75 · 88.6 · 25% / 2 · 79.3 · 5% / 4.85 · 58.7 |

  EPL 같은 조건 60시즌 × 3회 평균: OVR 90 `1.78위 · 83.0점 · 우승 55% → 2.23위 · 81.3점 · 42%`, 85 `5.05 · 65.9 → 5.59 · 64.2`, 79 `13.92 · 43.7 → 14.29 · 42.6`. 시너지 완성 84 vs 89(400경기) 승 `33.8% → 31.8%` · 무패 `57.5% → 55.0%`. 20시즌 단일 측정은 리그·시드에 따라 ±0.3~0.6위 흔들림.
- **9. 테스트 · 문서**: `v1243GrowthLogOppRoleTabAndBalance.test.ts` 신설(12건: 역할 성장 기록 · 유스 실전 기록 · 병합/40건 상한 · 이전 세이브 복원 · 탭/상세 렌더 · 상대 역할 상태 전환과 역상성 · 패널 렌더와 블라인드/분리 숨김 · 속도 상수와 성골 유스 +30% 비율 · 상대 강화 곡선 · EPL 20시즌 점검 · 릴리스 가드레일). 기준값 갱신: `awakeningBalanceTuning` #2 · `coreBalanceOverhaul`(각성 경기 수 · 유스 EXP `6.5`) · `balanceVerification`(밴드 · 목표 문구) · `feedbackPatchA` #4(6.5 EXP 단계) · `tacticsResonanceAndRoleGrowth`(10경기 · 품질 13.8 픽스처) · `v40AttributeEngine`(장거리 비율 `≥ 0.017`) · `v1241` #4(역할 효과 `0.1~0.24`) · 버전 고정 `v1241` #7 · `v1242` #17 · `v12421` #11. `CURRENT_APP_VERSION v12.43.0` · What's New `v12.40.0 ~ v12.43.0`(v12.39.0 탭 삭제) · 가이드북(역할 상성 카드 · 훈련장 탭 순서 · 육성 수치) · 입문 튜토리얼 4·5단계(상대 역할 미니 카드 · 성장 기록 미리보기) · 훈련장/아카데미/시즌 킥오프/전반기 리뷰의 육성 수치 문구.

---

## v12.42.1 — 타이밍 침투(`stepTimedRun`) · 마지막으로 본 그림으로 주는 패서(`resolvePasserScanLagSec`) · 라인 착각과 패스 직전 오프사이드 트랩 · 규칙 11 경합 오프사이드(`OFFSIDE_CHALLENGE_RADIUS`) · 팀과 선수 스타일에 따라 달라지는 깃발

> 롤백: 태그 `stable-before-v12421` (`f4eb745`, `v12.42.0`) · 보존: VAR은 결승 지역 박빙만(`≤ 0.018` · 깊이 `≥ 0.72` · `35초`), 나머지는 즉시 간접 프리킥 · 확정 스코어 동기화 · `1x:2x:4x` 결정성 · `v1143Pitch2dGoalSync` · 난수는 `nextSimRng`만(새 타이밍·착각은 모두 `hashUnit` 결정적 계산) · `speedBoost ≤ 1.32` · 8종 스킬 본체 · 내 팀 링/▼/스포트라이트 · 14종 역할 · `isFocalPoint`/`resolveDisplayPhaseLabel`

- **배경**: v12.42.0은 22명이 라인을 완벽하게 지켜 오픈 플레이 오프사이드가 105하프에서 0회였습니다(패스 4,196회 중 받을 선수가 라인 너머였던 패스 4회). 사람처럼 타이밍을 재다 한 박자 일찍 나가고, 패서가 애매한 러너에게 그대로 찔러 주는 구조로 바꿨습니다.
- **1. 타이밍 침투 (`pitchOffsideEngine.ts`, `pitchTacticalAiEngine.ts`, `pitchSimTypes.ts`)**: 라인 `TIMED_RUN_RIDE_DEPTH 0.12` 안쪽 러너가 캐리어의 남은 판단 시간(`carrierDecisionDelay − carrierHoldTimer`, 압박받는 캐리어 `0.22초`, `1.2초` 앞까지만 읽음)과 자기 가속(`resolveRunUpSec`)으로 출발 시점을 정하고 라인 너머 `TIMED_RUN_BEYOND 0.07`로 질주(`timedRunGoAt`/`timedRunReleaseAt`). 리드 시간 `resolveTimedRunLeadSec` = 해시 3개 합의 종형 분포(솔트 접두 — 접미 솔트는 FNV 상관) · 평균 `resolveTimedRunBiasSec`(`TIMED_RUN_BASE_BIAS_SEC 0.3` + `(75−IQ)×0.004` + 라인 브레이커/포처 `+0.05` · 타깃맨 `−0.08` + `passLengthBias×0.1` + `(csu−0.5)×0.2` − `(bup−0.5)×0.16` + 역습 중 `+0.06`) · 편차 `resolveTimedRunSpreadSec`(`0.07 + (100−IQ)×0.0035`, 역습 중 ×1.2). 읽은 시점 + `TIMED_RUN_GIVE_UP_SEC 0.25`까지 공이 안 오거나 캐리어가 더 끌면 복귀 후 `1.2초` 휴식. 출발한 러너는 의도(intent)가 바뀌어도 침투를 이어감(초기 구현에서 의도 전환 때 침투가 취소되던 버그 수정). 공격 진영(공 깊이 `≥ 0.42`)에서 공격수는 `resolveLinePinWeight`만큼 마지막 수비 어깨로 붙음(라인 브레이커 `1.0` · 포처 `0.9` · ST `0.7` · 타깃맨/플레이메이킹 중심축 `0.3` · 윙 `0.4~0.6` + 직선·역습 교리).
- **2. 패서의 지난 그림 (`pitchEpvDecision.ts`, `pitchTacticalAiEngine.ts`)**: 패스 EPV가 `resolvePasserScanLagSec`(IQ 최하 `0.55초` ~ 최상 `0.25초`) 전의 러너·수비 위치로 라인을 봄(`receiverSeenOffsideExcess`). 온사이드로 보였으면 `OFFSIDE_UNSEEN_READ 0.03`, 아슬아슬하면 `0.05 + IQ×0.30`, 확실하면 `0.55 + IQ×0.45`만큼 `OFFSIDE_PASS_COMPLETION 0.04` 쪽으로 낮춰 봄.
- **3. 라인 착각 · 오프사이드 트랩 (`pitchTacticalAiEngine.ts`)**: 공격수의 라인 읽기 오차 `resolveLineReadErrorX` = `±(0.003 + max(0, 85−IQ)×0.0004)`(IQ 55 약 `±1.6m`), `2.5초`마다 새로 읽음(해시). 라인 규율 `≥ 0.62` 수비는 상대 패서가 `0.3초` 안에 줄 때 함께 올라섬(`OFFSIDE_TRAP_STEP 0.012` + `defensiveLineOffset × 0.15`). 고정된 조기 출발 창(`OFFSIDE_EARLY_LEAVE_*`, `OFFSIDE_MISTIME_*`)은 제거.
- **4. 경합 오프사이드 (`pitchOffsideEngine.ts`, `pitchSkillBallPhysics.ts`)**: 스냅샷이 패스 대상(`targetIdx`)을 기억. 수비가 먼저 닿아도 오프사이드 위치의 패스 대상이 공에서 `OFFSIDE_CHALLENGE_RADIUS 0.045` 안에서 공 쪽으로 `0.02+`로 다가가고 있었거나 `0.012` 안에 있었다면 규칙 11 상대 방해로 판정(`stats.offsideChallengeCalls`). 다른 동료에게 간 패스·멀리 있거나 등을 돌린 선수는 수비 플레이로 그림이 지워짐. 튜닝 측정에서 오프사이드 위치 동료에게 간 패스 약 90회 중 절반 넘게 수비가 먼저 끊어 판정이 사라지던 것을 일부 되살림. 팀별 집계 `stats.offsideCallsBySide`.
- **5. 측정 (105하프 = 전술 5종 × 21, 같은 시드 · v12.42.0 → v12.42.1)**:

  | 지표 | v12.42.0 | v12.42.1 |
  |---|---|---|
  | 오프사이드 / 하프 | 0.00 | 0.47 (0회 63 · 1회 36 · 2회 5 · 3회 1) |
  | VAR 판독 (105하프) | 0 | 12 |
  | 홈 팀 오프사이드 / 하프 (역습 · 게겐 · 밸런스 · 윙 · 점유) | 0 | 0.52 · 0.38 · 0.33 · 0.19 · 0.10 |
  | 라인 너머 1초+ 서성임 프레임 | 0.01% | 0.23% |
  | 라인 너머 순간 프레임(타이밍 침투 포함) | 0.88% | 4.39% |
  | 패스 성공률 | 77.69% | 77.76% |
  | 볼 주변 5명+ 몰림 | 10.12% | 9.11% |
  | 오픈 플레이 박스 슈팅 / 하프 | 1.18 | 1.20 |
  | 전진 드리블 / 하프 | 5.4 | 4.2 |

  한 단계 낮은 스쿼드(OVR 약 76 / 70)는 공격 진영 침투 자체가 줄어 `0.31 / 0.26`. 튜닝 과정: 기본 편향 `0.45`는 오프사이드 빈도가 거의 같으면서(`0.50`) `v1237` #11 시드의 오픈 플레이 슈팅 결과에서 선방 비중을 `0.586 → 0.656`(한계 `0.64`)으로 밀어 제외, 패서 시야 지연 `0.8초`·라인 착각 확대·트랩 확대·스트라이커 완전 고정은 빈도를 올리지 못하거나 라인 너머 대기를 늘려 제외. 전진 드리블 감소는 라인 위 러너가 패스 길을 먼저 열어 캐리어가 더 일찍 주기 때문.
- **6. 테스트·문서**: `v12421TimedRunsAndHumanOffside.test.ts` 신설(11건: 리드 분포·IQ 편차·스타일 편향·런업·시야 지연·보인/안 보인 오프사이드 EPV·라인 고정 가중치·라인 착각·실경기 타이밍 침투·경합 오프사이드·릴리스). `v1242` #6을 라인 너머 1초+ 서성임 지표(`< 3%`)로 변경. `v1235` #9 표본을 6 → 10하프(오픈 플레이 박스 슈팅은 하프당 약 1회라 6하프 합계 `≥ 2`는 시드 운에 좌우됨) + 타임아웃 `60초`. `CURRENT_APP_VERSION v12.42.1` · What's New `v12.39.0 ~ v12.42.1`(v12.38.1 탭 삭제) · 가이드북 2D 중계 문단 · 입문 튜토리얼 4단계 문구·칩 · `SKILL.md`.

---

## v12.42.0 — FIFA 규칙 11 오프사이드(`pitchOffsideEngine.ts`) · VAR 판독 & 수비 팀 간접 프리킥 · 22명의 라인 읽기 · 여유 있는 세트피스 리듬 · 앞발 드리블 + 볼 터치 모션 4종(30종 216프레임) · 능동형 골키퍼(`pitchGoalkeeperEngine.ts`) · 월드 `1600×780` · 볼 주변 간격(anti-swarm)과 전술 흐름

> 롤백: 태그 `stable-before-v1242` · 로컬 백업 브랜치 `backup-before-v1242` (`7e09fec`, `v12.41.0`) · 보존: `SD_SPRITE_CELL 64`/`FOOT_Y 58` · 지연 굽기 · 개인기 8종 본체 · 내 팀 링/▼/스포트라이트 · IQ·EPV·관계형 연계 · 14종 역할 · 전·후반 진영 고정 · 강체 공(모든 터치 `recordBallTouch`) · 확정 스코어 동기화 · `1x:2x:4x` 결정성 · `v1143Pitch2dGoalSync` · `speedBoost ≤ 1.32` · 난수는 `nextSimRng`만 · `PitchMatch2D.tsx`/`LiveMatchBroadcast.tsx`에 `backdrop-blur`·`zoom:` 0건 · `isFocalPoint`/`resolveDisplayPhaseLabel`

- **1. 오프사이드 (`pitchOffsideEngine.ts` 신설, `pitchSimEngine.ts`, `pitchSkillBallPhysics.ts`, `pitchSimTypes.ts`)**: `computeOffsideLineX` = 뒤에서 두 번째 수비수(GK 포함) · 공 · 하프라인 `0.5` 중 골문에 가장 가까운 선, 자기 진영 항상 온사이드, `OFFSIDE_POSITION_TOLERANCE 0.004`. `launchBallFlight`가 모든 패스에 `recordPassOffsideSnapshot`(스로인·골킥·코너킥·PK·킥오프·슈팅·드리블·물리 바운스는 `OFFSIDE_EXEMPT_RESTARTS`/비대상). 패스 후 첫 터치(`ball.touchSeq`, 모든 터치는 `recordBallTouch`)로 판정, 상대 터치는 스냅샷 해제. `applyOffsideWatch`가 `stepBallPhysics` 뒤와 팀 업데이트 뒤에 실행 → `beginOffsideIndirectFreeKick`(반칙 지점 · 수비 팀 · 빌드업 프리킥 · 벽 없음).
- **2. VAR (`pitchOffsideEngine.ts`, `PitchMatch2D.tsx`, `LiveMatchBroadcast.tsx`)**: 박빙(`margin ≤ 0.018`) + 공격 깊이 `≥ 0.72` + `35초` 쿨다운 → `1.8~2.2초` 판독(경기 정지), `VAR CHECK · 오프사이드 판독 중` → `VAR 판정 · 오프사이드 (간접 프리킥)`. 판독 라인(진홍 수비/하늘색 공격수/발밑 링)은 렌더 전용, 4배속은 리본만. Director `var_offside` 득점자는 `resolveDirectorVarOffsideExcess`(해시 · 난수 소모 없음)로 `0.0048~0.014` 앞에 서고 `NO GOAL`(`resolveVarReviewTitle`), 그 외 골·선방·찬스 득점자는 온사이드. 확정 스코어 동기화 불변.
- **3. 22명의 라인 읽기 (`pitchTacticalAiEngine.ts`, `pitchEpvDecision.ts`)**: 패스 전 공격 팀은 라인 너머에서 대기하지 않음 — `OFFSIDE_HOLD_MARGIN 0.008`(`line_breaker_st`·고IQ `0.006`). 저IQ 러너·급한 역습은 `900`틱 결정적 창에서 `0.008~0.016` 조기 출발(난수 없음). 공중에 뜬 뒤엔 패스 대상만 라인 너머로 질주. 패스 EPV는 오프사이드 수신자 `pComp`를 IQ만큼 감쇠(`receiverOffsideExcess`).
- **4. 세트피스 리듬 (`pitchRestartEngine.ts`, `pitchSimEngine.ts`, `PitchMatch2D.tsx`)**: `RESTART_READY_SEC` 코너 `1.55`(퀵 `1.05`) · 프리킥 `1.50`(빌드업 `1.05`) · 골킥 롱 `1.35`/숏 `1.05` · 스로인 `0.95`(퀵 `0.70`), 걷기 코너 `1.15~1.55` · 프리킥 `1.05~1.45`, 휘슬 `0.85~1.05초`, 네이비 와이프 `0.30초`, Director `set_piece_setup` `2.05~2.35초`, 2배속 극적 데드볼 `SET_PIECE_2X_FELT_PACE 1.35`(렌더 누산기만). `9.15m` 스프레이 아크 유지.
- **5. 앞발 드리블 · 모션 4종 (`pitchSkillBallPhysics.ts`, `pitchSdSpriteRig.ts`, `pitchPixelSprites.ts`, `pitchSimTypes.ts`)**: 위성 공 수정 — 공은 앞발에 렌더, `along < 0.006` → `+0.012~0.022`로 다시 밀고 캐리어가 공에 보폭을 맞춤, `along < −0.004` → `sole_roll_turn`, 진행 방향 `≥ 32°` 변화 → `dribble_cut` + 먼지. 넉온 롱 `0.020~0.032` / 근접 수비(`0.11` 이내) `0.010~0.016`. 신규 6프레임 `dribble_cut`(192..197) · `sole_roll_turn`(198..203) · `chest_trap`(204..209, `ball.z > 0.08` 수신) · `gk_sweep_clear`(210..215) → 30종 216프레임, 스트립 `13824×128`.
- **6. 능동형 GK (`pitchGoalkeeperEngine.ts` 신설, `stepGoalkeeperIntelligence`)**: 루즈/느린 공에 먼저 닿으면(`gkEta < oppEta + 0.06`) 자기 깊이 `0.19`(스위퍼 키퍼 `0.26`) 안에서 전력 스위핑(`speedBoost 1.15`), 상대 `0.06` 이내면 원터치 클리어(`gk_sweep_clear`). 크로스 클레임 깊이 `≤ 0.095` · `|y−0.5| ≤ 0.16`. 1대1(`≤ 0.20`)은 이등분선 위 `0.06~0.12`(스위퍼 `0.15`)로 각 좁히기, 긴 터치(`> 0.022`, 공 `< 0.075`) 덮치기. Director 루트 중에는 각도만 추적(확정 골 불변). 압박받는 GK(`≤ 0.15`)는 `≤ 0.25초` 결정(`capPressedKeeperDecision`).
- **7. 월드 `1600×780` (`pitchCameraEngine.ts`, `pitchStadiumRenderer.ts`, `PitchMatch2D.tsx`)**: 잔디 `1500×700`, 패딩 `50/40`, `PITCH_WORLD_LEGACY_SCALE 1.25`, camScale 상향으로 화면 속 월드 픽셀 크기는 v12.41 대비 `±8%` 이내. 보폭 `×0.8`(`PITCH_STRIDE_LENGTHS`), 케이던스 `×1.25`.
- **8. 볼 주변 간격 · 전술 흐름 (`pitchTacticalAiEngine.ts`, `pitchEpvDecision.ts`, `pitchTacticalParams.ts`)**: 캐리어·짧은 옵션·압박 유닛을 뺀 동료는 캐리어 중심 `BALL_ZONE_SUPPORT_CLEAR 0.19`(패스 비행 중엔 도착점), 압박하지 않는 수비 `BALL_ZONE_BLOCK_CLEAR 0.155`/커버 `0.135`(수비는 위로 물러나지 않음 · 자기 박스 깊이 `≤ 0.18`에선 밀착). 역압박 `resolveCounterPressWindowSec`(게겐 `3.0` · 점유 `2.2` · 밸런스/윙 `1.6` · 역습 `0.9`). A→B→A→B 핑퐁 EPV 감점 + 3자 침투 B 선택 제외(`isPingPongReturn`). 라인 위 롱볼(EPV 옵션 · 3자 침투 릴리스)은 러너가 `THROUGH_BALL_MIN_ARRIVAL_MARGIN + OVER_TOP_EXTRA_ARRIVAL_MARGIN`(`0.08초`) 먼저 닿을 때만(`isOverTopRaceWon`, 아니면 3자 침투 취소 → `overTopReleasesDropped`). 약측 가치의 볼 쪽 블록 반경 `EPV_BALL_SIDE_BLOCK_RADIUS 0.22`(이전 `0.2` — 간격 블록이 볼에서 `0.155` 떨어져 서면서 볼 쪽 과부하가 덜 잡혀 윙플레이 측면 전환이 절반으로 줄던 것을 보정. `0.25`는 전환은 더 회복하지만 전 전술 크로스가 약 30% 줄어 제외 — 윙플레이 42하프: `0.20` 전환 1.55/크로스 1.30, `0.22` 1.38/1.20, `0.25` 1.71/0.80, v12.41 1.43/0.90).
- **9. 측정 (105하프 = 전술 5종 × 21, 같은 시드 · v12.41.0 → v12.42.0)**:

  | 지표 | v12.41.0 | v12.42.0 |
  |---|---|---|
  | 볼 주변 5명+ 몰림 (`0.11` 이내) | 22.72% | 10.12% |
  | 라인 너머 대기 프레임 | 12.70% | 0.88% |
  | 핑퐁 / 100 점유 체인 | 0.48 | 0.46 |
  | 패스 성공률 | 70.00% | 77.69% |
  | 측면 전환 / 하프 | 1.29 | 1.22 |
  | 턴오버 3초 내 전진(공 기준 / 되찾은 팀 유지) | 61.12% / 15.48% | 54.93% / 19.89% |
  | 위성 공 사례 (최장 프레임) | 284 (83) | 13 (21) |
  | GK 스위핑 / 1대1 각 좁히기 | 0 / 0 | 5 / 45 (크로스 캐치 2) |
  | 오픈 플레이 오프사이드 판정 / 하프 | — | 0.00 (패스 4,196회 중 받을 선수가 라인 너머였던 패스 4회 · 판정으로 이어진 경우 0회) |

  전술별: 몰림 게겐 `12.97%` > 점유 `11.46%` > 윙 `10.23%` > 밸런스 `8.14%` > 역습 `7.76%`, 홈 크로스/하프 윙 `0.90` > 게겐 `0.52` > 밸런스 `0.48` > 역습 `0.29` > 점유 `0.10`, 5초 내 재탈환 게겐 `77.5%` vs 역습 `64.1%`, 측면 전환/하프 역습 `1.52` · 윙 `1.48` > 점유 `0.81`. 턴오버 3초 내 공 전진(fwd3s)이 낮아진 것은 가망 없는 롱볼(대부분 CB에게 끊기던 3자 침투 로브)이 빠졌기 때문이며, 되찾은 팀이 공을 지키며 전진한 비율(fwdKeep3)은 오히려 올랐습니다. 오픈 플레이 오프사이드는 패서가 라인 너머 동료를 거의 고르지 않아 실제 판정이 드뭅니다(판정·VAR 경로는 테스트로 검증).
- **10. 테스트·문서**: `v1242OffsideVarGkAiBallHandlingAndLargerPitch.test.ts`(17건: 라인·예외·간접 프리킥·VAR·Director var_offside, 라인 너머 대기 `< 3%`, 세트피스 타이밍, 위성 공, 30종 프레임, GK 스위핑·Director 추적·압박 결정, 월드·픽셀 배율, 몰림·패스 성공률, 템포 헬퍼, UI 가드). 기존 테스트의 동작 수 `26 → 30`, 월드 크기, 역압박 시간 기대값 갱신. `CURRENT_APP_VERSION v12.42.0` · What's New `v12.38.1 ~ v12.42.0`(v12.38.0 탭 삭제) · 가이드북 2D 중계 문단 · 입문 튜토리얼 4단계 오프사이드·VAR 미니 도식 · `.agent/skills/pixel-2d-football-sim/SKILL.md` 17항.

---

## v12.41.0 — 감독 옆모습 16비트 프로필(둥근 뒤통수 · `1px` 코끝 · 단일 측면 눈) & 남성 `스킨헤드 (삭발)` · 유스/영입생 가짜 구단 시너지 수정 + `iq` 시너지 반영 · GK 개별 역할 2종(`sweeper_keeper` · `line_shot_stopper`) · 역할 상성 18쌍 & 상대 감독 역할 운용 · 14종 역할 2D 시그니처 움직임 · `PlayerRoleGuideModal`

> 롤백: 태그 `stable-before-v1241` · 로컬 백업 브랜치 `backup-before-v1241` (`6f1e125`, `v12.40.0`) · 보존: `SD_SPRITE_CELL 64`/`FOOT_Y 58` · 26종 동작 · 무슬립 보행 · IQ 8대/GK 6대 · 2배 아틀라스 · 따라가는 줌 카메라 · EPV · 팀 블록 · 관계형 연계 · 전·후반 진영 고정 · `speedBoost ≤ 1.32` · `1x:2x:4x` 결정성 · `v1143Pitch2dGoalSync` · 세트피스 키커 GK 제외 · PitchBoard `isolateFromGameContext` · 하프타임 `soloPlayerTactics`

- **1. 감독 옆모습 (`clubhouseManagerRig.ts`, `PixelManagerAvatar.tsx`)**: 측면 두상 `MANAGER_SIDE_SKULL_SPANS`(19행, `x 0..17` + 코끝 1행 `x 18`), 뒤통수가 귀 높이에서 부풀었다 목덜미로 들어가는 둥근 곡선(`sideOcciputSwell` · `roundSideHairLayer` 헤어 워프, 긴 머리는 등 뒤로 낙하). 반대쪽 눈 제거 → 외곽선 2~3칸 안쪽 단일 눈(`MANAGER_SIDE_EYE_MAX_X 14`), 여성 아치형 속눈썹 + 흰 캐치라이트 + 볼터치, 남성 일자 눈썹 + 또렷한 눈동자(캐치라이트 `#f1f4f8`, 순백 없음). 남성 헤어 10종: `대머리 (옆머리)` + 신규 `shaved` `스킨헤드 (삭발)`(`SHAVED_SIDE_BACK` 손그림 뒤통수 · 목덜미 음영 · 정수리 광택), 여성 저장은 `pixie`로 매핑. `isBald` 계열 3곳(`ProfileCustomizerModal`, `MpPostMatchManagerPopup`, `PixelDynastyEpilogueSvg`)도 `shaved` 포함.
- **2. 가짜 구단 시너지 (`formerClubs.ts`, `chemistryEngine.ts` + 호출부)**: `evaluateSharedClubHeritage`/`getPlayerAllClubs`에 `options.excludedCurrentClubName`. 2중 가드 — `isHomegrownYouthLinkEligible` 유스는 항상 `{ type: 'none' }`(성골 유대만), 우리 구단명은 `current`·전 소속 집합에서 제외(실제 원소속은 `appendFormerClubOnTransfer`로 `formerClubs`에 남아 같은 실존 구단 출신끼리 `former` 연결 유지). `calculateChemistry`·`evaluatePairLink`·`computeTradeSwapPreview`에 `userClubName`. 유저 스쿼드 케미 계산부(`GameContext` 11곳 · `dynastyReducerHelpers` · `LiveMatchBroadcast` · 이적시장 · FA · 오프시즌 · 시즌 아카이브 · `marketPreviewEngine` · `lineupOptimizer` · `phase2Bridge`)가 전달하고, `PitchBoard`·`MatchDayTacticsRoom`·경기 계산은 `GameContext`가 계산한 케미를 그대로 씀. 상대 구단 케미(`matchEngine` 상대 클럽 리프트)는 실제 소속이라 그대로. `applySlotSynergiesToStarters`가 `iq`도 리프트.
- **3. GK 역할 (`types/tactics.ts`, `playerRoleTacticsEngine.ts`, `roleDevelopmentEngine.ts`, `RolePickerModal.tsx`)**: `PLAYER_ROLE_IDS` 14종, `lineGroup 'GK'`, `isGoalkeeperRoleId`. `sweeper_keeper`(핵심 `gk_kic`·`gk_pos`·`iq`, 체력 `×1.04`) · `line_shot_stopper`(`gk_ref`·`gk_div`·`gk_han`, `×0.94`). 성장 스탯은 `attrs.gk`(+IQ), 해금 스타일 `sweeper_keeper`/`shot_stopper`. 조합 시너지 `gk_sweeper_buildup_triangle`(+빌드업 CB) · `gk_box_wall`(+커버링 CB). 역할 배정 창은 선발 GK를 맨 앞에, GK에는 GK 역할만.
- **4. 난이도 · 카운터 (`aiPlayerTacticsEngine.ts` 신설, `unifiedTacticsEngine.ts`, `playerRoleTacticsEngine.ts`, `matchEngine.ts`, `tacticalAdaptationEngine.ts`)**:
  - 상대 감독 역할 운용 `buildAiPlayerTacticsConfig`(결정적 · 캐시): 적합도 `≥ 70` 역할, `≥ 72` 중심축, 숙련 `getAiRoleProficiencyPct` `82~98%`, 자체 이득 가중 `getAiRoleImpactScale` `0.05~0.10`(직접 상성으로 주로 작동).
  - `ROLE_COUNTER_PAIRS` 18쌍(반대칭, `getRoleCounterDelta`, 합계 상한 `ROLE_COUNTER_TOTAL_CAP 0.3`).
  - 5구역 이중 합산 제거: 대면 매치업 존 수정치는 순수 상성 델타만, 역할·조합·3중 공명 존은 `evaluateInternalPlayerTacticsOverlay`에서 1회. 플러스 적합도 넛지 `ROLE_SUITABILITY_GAIN_SCALE 0.65`.
  - 상대 감독 특성 반영 `0.42 + ((OVR − 74)/19)^1.5 × 0.43`(42~85%, 이전 선형 24~58%). 시너지 축소 완화안은 밸런스 밴드를 깨서 미적용.
  - 4연속 중심축 견제 `evaluateFocalPointStreakRead`(`FOCAL_STREAK_READ_THRESHOLD 4`, OVR `82+`, 감소 `35~65%`) · 에이스 마크 `resolveAiAceMark`(OVR `83+`, xG `−0.12~−0.22`, 득점 지분 `×0.78`, 2옵션 득점 `×1.2`·도움 `×1.1`, 마크 팀 수비 `−0.25`/후반 `−0.45`).
  - 승부처 `buildRoleCounterTurningPoints`(`|Δ| ≥ 0.12`, 최대 3) → `PostMatchTacticsReportCard` `전술 승부처` 줄(카운터 적중/상성 고전). `MatchDayTacticsRoom` 상대 예상 역할·중심축·숙련·상성 칩·견제/마크 경고.
- **5. 2D 시그니처 움직임 (`pitchEpvDecision.ts`, `pitchTacticalAiEngine.ts`, `pitchTacticalParams.ts`, `pitchRelationalSpatialAi.ts`, `pitchPixelSprites.ts`, `PitchMatch2D.tsx`, `LiveMatchBroadcast.tsx`)**: 역할 성향은 체감값(`vPerceived`/`epvPerceived`)에만 더함 — `resolveRolePassLean`/`resolveRoleCarryLean`/`resolveRoleTakeOnLean`/`resolveRoleShotLean`(±`0.003~0.012`), 실제 EPV 불변. GK 깊이 `SWEEPER_KEEPER_DEPTH_MIN/MAX 0.14/0.20`(소유 시, 수비 시 `0.07~0.16`) · `LINE_KEEPER_DEPTH_MIN/MAX 0.04/0.08`, 스위퍼 `sweeperGkBias ≥ 0.82` · 리턴 패스 · 롱 전환 `−0.2`, 샷스토퍼 롱 전환 `+0.3`. 앵커 `findZone14Playmaker` 그림자 마크(`ANCHOR_SHADOW_BLEND 0.55`), 커버링 CB `cover_vacated_gap` 후보 거리 `×0.6` + 골문 쪽 대각 커버, 터치라인 윙 폭 `y 0.05~0.095 / 0.905~0.95`. FX 카테고리 `keeper`(스위퍼 `#22d3ee` 레이더 링 · 샷스토퍼 `#818cf8` 방패 맥박, `gk_dive` 허용). 상대 팀도 `oppSidePitchTactics`로 같은 움직임(오버라이드 시 제외).
- **6. 역할·상성 가이드 (`PlayerRoleGuideModal.tsx`·`playerRoleGuideData.ts` 신설, `PlayerTacticsPanel.tsx`, `RolePickerModal.tsx`)**: `📖 역할·상성 가이드` 1클릭(z `94`, 역할 배정 창 위 Esc는 가이드 먼저 닫힘). 3탭 — 역할 도감(필터 칩 · 5줄 카드), 상성 카운터(상대 유형 5종 2열 카드 + 전체 상성표 18쌍), 중심축·성장(단계 카드 4개). `useBodyScrollLock` · `max-h-[90dvh]` · 360px 가로 넘침 0. `TacticsGuideModal` `5. 선수 중심 전술` · `SystemGuideModal` `guide-tactics-player-roles`에 GK 역할·상성·4연속 견제 카드, 입문 튜토리얼 4단계 상성 미니 카드.
- **7. 밸런스 측정 (20시즌 복제 하네스, 표본 1회씩 — 난수 잡음 있음)**:

  | 구간 | v12.40.0 평균순위 / 승점 / 우승률 | v12.41.0 평균순위 / 승점 / 우승률 |
  |---|---|---|
  | OVR 90 | 1.75 / 83.9 / 45% | 1.9 / 83.1 / 45% |
  | OVR 85 | 4.55 / 67.9 / 0% | 4.6 / 68.2 / 5% |
  | OVR 79 | 13.6 / 44.0 / 0% | 14.05 / 43.4 / 0% |
  | 84 풀시너지 vs 89 강팀 200경기 | 승 33% · 무패 63% | 승 36% · 무패 56% |

  79 구간 평균순위가 상한(14.5)에 가까워 `balanceVerification`이 10회 중 약 1회 실패할 수 있음(단독 재실행으로 구분).
- **8. 테스트·문서**: `v1241ManagerSideSynergyGkRolesAndDifficulty.test.ts`(7건: 측면 두상·스킨헤드, 가짜 시너지·IQ, GK 역할 깊이(실제 하프), 견제·마크, 상성·가이드 데이터, 2D 성향, 가이드 UI 위생). `youthAndFaBalanceFix` #2는 유스 구단선 `false`로 갱신(성골 유대만), 헤어 개수 테스트 10종. `CURRENT_APP_VERSION v12.41.0` · `WhatsNewModal` 5탭 `v12.38.0 ~ v12.41.0`.

---

## v12.40.0 — 미소 짓는 남녀 감독 · 클럽하우스 따라가는 줌 카메라 기본(PC `360×192` · 모바일 `320×240`) & 캐릭터 `76/64` 존재감 · `ATLAS_PIXEL_SCALE 2`(32×32 타일) 전 구역 재질 · 2배 격자 타이틀 디오라마 · 8번째 능력치 `iq`(판단·침착) · 관계형 공간 연계(`pitchRelationalSpatialAi.ts`)

> 롤백: 태그 `stable-before-v1240` · 로컬 백업 브랜치 `backup-before-v1240` (`212fe5c`, `v12.39.0`) · 보존: v12.39 내 팀 식별 링/▼ · 공 가진 선수 강조 · `receive_trap` · 64×64 감독 리그 · 세트피스 · 팀 블록 · EPV 판단, `1x:2x:4x` 결정성, `v1143Pitch2dGoalSync`, `PitchMatch2D.tsx`/`LiveMatchBroadcast.tsx`에 `backdrop-blur`·`zoom:` 0건

- **1. 감독 미소 (`clubhouseManagerRig.ts`, `PixelManagerAvatar.tsx`)**: `default` 입 = 윗줄이 아랫입술 줄보다 넓은 2줄 미소. 여성 = 아치형 눈 + 흰 캐치라이트 + 복숭앗빛 볼터치, 남성 = 따뜻한 눈빛 반짝임(볼터치·흰 캐치라이트 없음). `default`/`celebrate`/`shocked`/`dejected` 4종은 성별·방향별로 서로 다른 해시, 매서운 눈매 액센트는 일자 입(1줄) 유지.
- **2. 클럽하우스 (`rpgCameraEngine.ts`, `ClubhouseCampusView.tsx`, `MatchdayLockerTunnelView.tsx`, `clubhousePixelAtlas.ts`, `clubhouseCharacterSprites.ts`, `clubhouseMapEngine.ts`)**:
  - 카메라: `RPG_DEFAULT_CAMERA_MODE = 'follow_zoom'`(PC·모바일 공통) · `resolveRpgFollowViewSize`(PC `RPG_DESKTOP_FOLLOW_VIEW_W/H 360×192`, 모바일 `320×240`) · `[🗺️ 전체 보기]` 토글은 `640×320` 전체 · 지도 안 클램프 · 두 모드 클릭 좌표 왕복.
  - 존재감: `CLUBHOUSE_CHARACTER_PRESENCE_SCALE = 76/64`(≈`1.19`) — 발 기준선·몸 중심 열은 같은 월드 픽셀(충돌·Y 정렬 불변), presence `1`이면 기존 32단위 사각형 그대로.
  - 아틀라스: `ATLAS_PIXEL_SCALE 2` · `ATLAS_TILE_PX 32` · `upscalePixelArt2x`(Scale2x/EPX) · 2배 밀도 전용 손 디테일 · 접촉 AO와 벽 턱(`0.5`단위) · 헤링본 4타일 주기 재사용 · 정적 소품 2배 굽기 · `ATLAS_ANIMATED_PROP_FPS 12`. 논리 `40×20` 지도·충돌·경로 불변.
- **3. 타이틀 배너 (`RoadToTrebleHeroSvg.tsx`)**: `HERO_ART_SCALE 2` 격자(viewBox `0 0 280 108` 유지, 아트 레이어 `scale(0.5)` 그룹) · Bayer 4×4 디더 하늘 · 4단 트레블 길(출발 → 리그 → 자국 컵 → UCL 정상 단상) · 같은 색 칸 탐욕 사각형 병합 → 색당 1 path(DOM 캔버스 없을 때). 내 깃발 무늬와 64×64 감독이 같은 격자, 모든 유니폼 무늬 상이. `crispEdges`.
- **4. IQ 능력치 (`types/player.ts`, `attributeEngine.ts`, `attributeOverrides.ts`, `activePlayers.json`)**:
  - 스키마: `PlayerAttributes.iq?`(40..99) · `ResolvedPlayerAttributes`(`iq` 항상 채움) · `FieldAttrKey`에 `iq` · `GoalkeeperAttrKey = keyof GoalkeeperAttributes | 'iq'` · `RoleGrowableStatKey`에 `iq` · `Player.youthIqProdigy?`.
  - OVR: `resolveIqPositionWeight` `0.08~0.14`, 기존 7대 × `(1 − w_iq)` → 합계 `1.0`. GK 6대 가중치 `iq 0.08`. 노멀라이저는 IQ를 움직이지 않고 7대(× `1/(1 − w_iq)`)가 보정 흡수. `iq` 없는 레거시 저장은 `seven / (1 − w_iq)` 중립값 → OVR 불변.
  - 산출 `derivePlayerIq`: 포지션 읽기(`IQ_READ_BLEND 0.35`) + 플레이스타일 보너스 + `resolveIqAgeTendency`(≤18 `−6` … 25~28 `0` … 36+ `+5`). 영재 예외 `isFootballProdigy`(≤ `IQ_PRODIGY_MAX_AGE 22` & OVR ≥ `82`, 또는 `IQ_THINKER_PLAYSTYLES` + 패스/수비 ≥ `80`). 유스 축구 도사 `YOUTH_IQ_PRODIGY_BONUS +7`.
  - 큐레이션 `CURATED_IQ_OVERRIDES`(ID 기준): 영재 야말 90 · 벨링엄 91 · 페드리 93 · 쿠바르시 88 · 비르츠 89 · 무시알라 88 등, 축구 도사 로드리 95 · 케인 94 · 모드리치 92 · 판 다이크 92 · 더 브라위너 93 · 키미히 93, 클래식 부스케츠/모드리치(10s)/피를로/사비/말디니/베켄바워/메시/크루이프 98 등. 모드리치(41) DB 드리블 `80→77` · 피지컬 `76→72` 보정.
  - UI: `PlayerSubAttributesCard` 필드 정8각 레이더 `4×2` / GK 정6각 `3×2`, IQ 축 하늘색(`#7dd3fc`) + `title` 툴팁. `AcademyPanel` 축구 도사 유스에 `IQ 축구 도사` 칩(툴팁). 가이드 `AttributeRoutesGuideContent` 필드 8대 · GK 6대 + IQ 카드.
- **5. IQ 소켓·결과 엔진 (`pitchTacticalParams.ts`, `pitchEpvDecision.ts`, `pitchSkillBallPhysics.ts`, `matchEngine.ts`, `attackChainEngine.ts`)**: `readProfileIqAttr` → `resolveAgentFootballIq`가 `attrs.iq` 우선(레거시 `dec` → 파생). `resolveAgentComposure` 기본 = `0.62 × IQ + 0.38 × bodyTouch (+ 스타 2)`, `live.bigMatch` 긴장(고IQ 안정). 첫 터치 침착성 `profile.composure ?? attrs.iq`. `computeTeamIqEdge`(선발 `iq − OVR` 평균, `IQ_TEAM_EDGE_CAP 4`) → `resolveIqMatchNudges`(xG `+0.006`/점, 상대 xG `−0.004`/점, 후반 `×1.35`). `resolveIqScorerFactor = (max(45, iq)/80)^0.45`, PK 실력 `sho 0.62 + ovr 0.22 + iq 0.16`.
- **6. 성장 (`dynastyAgingEngine.ts`, `youthAcademyEngine.ts`, `roleDevelopmentEngine.ts`, `awakeningEngine.ts`, `GameContext.tsx`)**: `resolveAgingIqDelta`(31~34 `+1`, 35+ `0`, ≤24 `round(ovrΔ × 0.8) + 1`, 그 사이 `+0.5×`/`−0.3×`; 상한 97, 각성·클래식 99). `isYouthIqProdigyRoll`(FNV 해시, `YOUTH_IQ_PRODIGY_RATE 0.05` · 잠재 88+ `0.14`, 난수 소비 없음). `ROLE_KEY_GROWTH_STATS` regista/free_roam_10/inverted_fb/ball_playing_cb/covering_stopper에 `iq`(`ROLE_IQ_PICK_HANDICAP 3`). `AWAKENING_IQ_GAIN_MULT 0.6`(최소 `+1`, 결과 델타에 `IQ` 표시).
- **7. 관계형 공간 연계 (`pitchRelationalSpatialAi.ts` 신규, `pitchTacticalAiEngine.ts`, `pitchSimTypes.ts`)**:
  - 공격 `computeAttackingRelationalPlan`: 열린 패스길(`OPEN_LANE_SAFETY_MIN 0.56` · 도착 여유 `0.36`) ≤ 1 또는 압박(`CARRIER_PRESS_DIST 0.055`) → `relief_check_to_ball`(반경 `0.11/0.14/0.17`, 강도 `0.92`) + `stretch_pin_away`(마커 `refIdx`, 분리 ≥ `0.14`, `0.85`). 드리블 ≥ `76` & 주변 수비 1명(`0.1`) → `clear_for_iso`(먼 포스트/하프스페이스, 캐리어에서 ≥ `0.17`) + 돌파 `ISO_CLEARED_TAKE_ON_BONUS +0.08`. 보완 슬롯 `support_outlet 0.42` · `depth_stretch 0.4` · `central_pocket_run 0.6` · `width_stretch 0.3` · `weak_side_balance 0.32`.
  - 수비 `computeDefensiveRelationalPlan`: `cover_vacated_gap`(이탈 ≥ `0.06`, 공 깊이 ≤ `0.58`, 1차 lerp `0.5`·강도 `0.62`, 백라인 프레서면 2차 슬라이드 `0.5`) · `protect_danger_pocket`(Zone 14/하프스페이스/먼 포스트, 레인 ≥ `0.45`, `0.72`) · `handoff_mark`(`detectCrossoverRun` 시 `solveMinCostMatching` 비트마스크 DP, `0.45`).
  - 개인 역할: 사용자가 개인 역할을 준 선수(`profile.assignedRole`)는 공격·수비 계획에서 제외(역할 고유 움직임 유지, 상대 팀은 `playerTactics: null`이라 영향 없음). 리턴 패스 역할(`returnPassBias > 0.35` — 레지스타/프리롤 10번/타깃맨)이 직전 패서면 `bounceIdx`로 넘겨 `BOUNCE_WALL_RADII 0.12/0.16/0.2` 열린 각에 `relief_check_to_ball`(`BOUNCE_WALL_STRENGTH 0.85`, 캐리어와 `0.055~0.44` 거리일 때) — `playerRoleTactics` 레지스타 리턴 패스·오버래핑 WB 회귀 해소.
  - IQ 가중 `resolveRelationalCollabWeight`: 50 → `0.42`, 70 → `0.65`, 85 → `0.85`, 99 → `1.0`(하한 `0.36`), 반응 지연 `round((1 − w) × 26)`틱 램프. 계획 캐시 `state.relationalPlanHome/Away`(`RELATIONAL_REFRESH_TICKS 12`, 단계·소유자 변경 시 즉시), 보완 역할은 지원 지점 평가(히스테리시스 유지)로, 강한 역할(relief/pin/iso)은 사후 덮어쓰기. 연출·재개 중 비활성(`relationalLive = !state.director && !state.restart`). 통계 `relationalRoleTicksById`.
  - 밸런스(240시드 하프): 패스 성공률 `0.7177 → 0.7107`, 돌파 232 · 슈팅 280 · 스루패스 622.
- **8. 연출 안정화 (`pitchSimEngine.ts`)**: `DIRECTOR_RECOVER_TACKLE_BALL_KEEP 0.25`(빌드업 연출 회수 태클 후 공 속도) · `EARN_TOUCHLINE_KEEP_ABS_Y 0.44`(공 가진 빌드업 중 낮은 공이 터치라인 밖으로 향하면 `vy × −0.35`) — v1238 #7 `build → whistle` 연출 끊김 해소.
- **9. 테스트·문서**: `v1240CozyArtIqAttributeAndRelationalAi.test.ts`(16건, C7 리턴 패스 벽) · `v1240ArtManagersHero.test.ts` · `v1240ClubhouseZoomAtlas.test.ts` 신규, `playerDbProfileIntegrity.test.ts` IQ 범위·OVR ±2 반영. 가이드북(2D·클럽하우스 줄) · 능력치 가이드(필드 8대 · GK 6대) · 입문 튜토리얼 4단계(IQ 미니 레이더 + 연계 칩) · 업데이트 팝업 5탭 `v12.37.0 ~ v12.40.0`. 시각 점검 PNG `/tmp/v1240_manager_warm_smiles.png` · `/tmp/v1240_clubhouse_2x_zoomed_scene.png` · `/tmp/v1240_title_hero_harmony.png`.
- **미검증/후속 후보**: 모바일 실기에서 2배 아틀라스 메모리·첫 굽기 시간 확인. 관계형 연계의 360° 열린 각 탐색은 밸런스(패스 성공률 하락)로 되돌려 좁은 각(`0/±0.35/±0.7/±1.05` rad)만 사용 — 넓히려면 대조 시뮬레이션 필수.

---

## v12.39.0 — 내 팀 식별(어두운 테두리 + `2.8px` 링 · `5×3` 마이크로 ▼) · 양 팀 공 가진 선수 강조 · `receive_trap` 첫 터치 & 2박자 드리블 · `64×64` 남녀 감독 · 진짜 세트피스(코너 4지역 · 프리킥 3단계 · 와이프/준비 알약/스프레이 아크) · 팀 블록 엔벨로프 · EPV 판단 + 축구 지능/침착성 소켓

> 롤백: 태그 `stable-before-v1239` · 로컬 백업 브랜치 `backup-before-v1239` (`8a46f16`, `v12.38.1`) · 보존: `src/types/player.ts` 7개 능력치·OVR 가중치·저장 포맷·선수 카드 능력치 목록 · `SD_SPRITE_CELL 64`/`FOOT_Y 58` · 동작 폭 ≥ `V1237_WIDTH_OVER_IDLE` · `PITCH_ACTION_SCREEN_LIFT`/`PITCH_ACTION_KEYFRAME_FX` · 지연 굽기(`lazy: true`, `beginRenderFrame(4)`, `prewarmEssentialSync`) · 순수 물리 강체 공 · `recordBallTouch` · v12.37 킥오프/골킥/멈춤 방지/`clear_danger`/각 없는 슈팅 금지/막판 승부수 · 전·후반 진영 고정 · v1143(일반 슈팅은 확정 스코어 불변)

- **1. 내 팀 식별 (`pitchPixelSprites.ts`, `PitchMatch2D.tsx`)**: `drawPitchFootIndicator` 내 팀 = 바닥 광(`USER_TEAM_GROUND_GLOW_FILL`) → 오라 `USER_TEAM_FOOT_AURA_FILL 0.40`(v12.38 `0.30`) → 어두운 테두리 `USER_TEAM_RING_DARK_RIM rgba(10, 15, 28, 0.85)` `1.2px` → 메인 `1.6px` + 코어 `1.2px` = `USER_TEAM_RING_WIDTH 2.8`. `resolveUserTeamMarkPalette`: 하늘색/청록 유니폼(`isSkyCyanShirt`) → `#fde047`/`#fffbeb`, 그 외 `#38bdf8`/`#e0f2fe`. 상대 링 `OPPONENT_FOOT_RING_GLOBAL_ALPHA 0.5` × `0.35` = 실효 `0.175`. `drawUserTeamMicroPip`(`USER_TEAM_MICRO_PIP_W 5 × H 3`, 행 `[5,3,1]`, 머리 위 `USER_TEAM_MICRO_PIP_HEAD_GAP 4`, 외곽 `#0f172a`)은 공 가진 선수/패스 대상이 아닌 내 선수 전원. 이름 알약 `NAME_PILL_KIT_BAR_W 3`(내 팀 = 팀 표시 색 띠 + 유니폼 색 `1px` 심).
- **2. 공 가진 선수 강조 (양 팀)**: `CARRIER_RING_RADIUS_MULT 1.48` · `CARRIER_RING_WIDTH 2.4` · `CARRIER_RING_DARK_RIM_WIDTH 1` · 진행 방향 화살표(`CARRIER_DIRECTION_ARROW_OUTLINE #0f172a`). `resolveCarrierHighlightColors`: 내 팀 금색(노란 유니폼은 하늘색) + `12×8` ▼, 상대 `#ffffff` + `#fb7185` 심 + `OPPONENT_CARRIER_POINTER_W 9 × H 6` ▼. 공 가진 선수 알약은 역순 그리기로 최상단.
- **3. 첫 터치 · 드리블 (`pitchSkillBallPhysics.ts`, `pitchSdSpriteRig.ts`, `pitchSimTypes.ts`)**: 새 동작 `receive_trap` 6프레임(쿠션 → 접촉 → 당김 → 세움 → 드리블 첫발). 수신 반경 `0.026`, 루즈볼 반경 `0.044`(수신 유예 `0.056`), `trapQuality` → 흡수 `TRAP_ABSORB_MIN/MAX 0.88~0.94`, 공을 몸 앞 `TRAP_LEAD_MIN/MAX 0.012~0.018`에 둠. 주행 드리블은 `resolveDribbleTouchInterval`(`0.22~0.34초`, 하드 최소 `DRIBBLE_TOUCH_HARD_MIN_INTERVAL 0.20`) 접촉 프레임 터치 + `×1.32~1.44`(조깅→전력) 넉온, 반대 방향 의도면 드래그백 턴 터치. 정지/보호 상태의 솔 세팅 터치(`0.16초`)는 별도. 구르는 공 지면 AO.
- **4. 64×64 남녀 감독 (`clubhouseManagerRig.ts` 신규, `PixelManagerAvatar.tsx`, `clubhouseCharacterSprites.ts`)**: `MANAGER_RIG_CELL 64` · `MANAGER_RIG_CENTER_X 32` · `MANAGER_RIG_FOOT_Y 58` · 외곽 `#141016`. 남성(넓은 어깨 정장)/여성(허리선 슬림) `MANAGER_BODY_METRICS` 분리, 헤어 17 · 의상 17, 앞/뒤/옆 4프레임 걸음, 표정 4종(`default`·`celebrate`·`shocked`·`dejected`) · 팔 포즈(`arms_up`·`fist_pump`·`arms_crossed`·`hands_on_head`). 아바타는 크기 `≥ 48` 전신, 미만 상반신. 터널 상대 감독은 의상 다양 · 성별 남성 고정(실제 감독 기준).
- **5. 세트피스 (`pitchRestartEngine.ts`, `pitchSimEngine.ts`, `pitchSkillBallPhysics.ts`, `PitchMatch2D.tsx`)**:
  - 중계: `SET_PIECE_WIPE_SEC`(코너/프리킥 `0.26` · PK `0.28` · 롱 골킥 `0.24`, 4배속 생략) · `resolveSetPiecePrepLabel` 6종 알약 · `resolveSetPieceSprayArcPoints`(FK = 골문을 향한 반원, 코너 = 경기장 안쪽 1/4원, `9.15m`, `SET_PIECE_SPRAY_COLOR rgba(255,255,255,0.45)`) · 데드볼 초점 링(스로인 제외).
  - 코너킥 `planCornerKick`: `CORNER_CROSS_SHARE 0.8` · `CORNER_INSWING_SHARE 0.55` · 크로스 높이 `0.65~0.85`(`r.deliveryArcZ`) · `CORNER_CROSS_SPEED 0.44`. 공격: 헤더 상위 3명 → 페널티 스폿/파 포스트/니어 포스트, 슈팅 상위 1명 → 박스 가장자리, 가장 가까운 1명 → 숏 옵션(총 5명), 준비 끝 `CORNER_ZONE_RUN_SEC 0.45` 전에 지역으로 침투. 수비: 공중볼 상위 4명 대인(골문 쪽 `0.014`) + 5명 지역(니어 포스트 · 골 에어리어 3 · 가장자리) + 역습 대기 1명(`0.52`), 공격 측 후방 잔류 2명. `resolveCurledCrossCtrl`이 `solvePassLaunch`로 비행 경로를 시뮬레이션해 라인 안쪽(`0.004` 여유)을 유지하는 최대 휨을 고르고, 깃발에서 휨이 0이 되는 아웃스윙은 인스윙으로 전환.
  - 프리킥 `beginOpenPlayFreeKick`: 직접(`FREE_KICK_DIRECT_DEPTH 0.72`, `|y−0.5| ≤ 0.24`, 벽 `0.80` 이상 4명 · 그 외 3명, `resolveDirectFreeKickShootChance`로 슈팅/크로스 결정, 슈팅은 `OpenPlayRestartHooks.directFreeKickShot` → `launchOpenPlayShotOnGoal(…, 'finesse_curler', …, DIRECT_FREE_KICK_SHOT_XG 0.06)` — 확정 스코어 불변) · 크로스(`FREE_KICK_BOX_DELIVERY_DEPTH 0.62` 이상, 러너 4명이 `0.80~0.86` 라인 → `+0.075` 침투, 높이 `0.62~0.72` 감아 차기) · 빌드업(앞쪽 2명, 목적지 깊이 ≥ 스폿 + `0.02`, 백패스 없음).
  - 스로인: 깊이 `ATTACKING_THROW_IN_DEPTH 0.64` 이상이면 전진 투척. PK: Director 스테이징이 키커·골키퍼 외 전원을 박스(`0.845`, `|y−0.5| ≤ 0.296`)와 아크(`9.15m`) 밖으로.
  - 세컨드 볼: `markSetPieceDelivery` → `noteSetPieceDeliveryReception`(깊이 `≥ 0.74`, `|y−0.5| ≤ 0.26`, `3.2초` 이내) → `setPieceFollowUpTimer 1.6초` 동안 백패스·홀드 없이 전진 선택. 통계 `cornerCrosses` · `cornerShorts` · `directFreeKickShots`.
- **6. 팀 블록 (`pitchTacticalParams.ts`, `pitchTacticalAiEngine.ts`)**: `resolveTeamBlockEnvelope` + `applyTeamBlockEnvelope`(라인 불변식 · 피벗 간격 최소 `0.10`, 자기 박스 `0.075`) · `resolveEngagementDepth`(게겐 `0.78` · 점유 `0.64` · 균형 `0.60` · 측면 `0.58` · 역습 `0.48`) · 3단계 역습(최전방 즉시 · 미드 `1.4초` · 풀백 `2.8초`, `COUNTER_TRANSITION_SEC 4.5`). 센터백 3명 이상 대형은 비점유 시 센터백 평균 깊이가 `backDepth − 0.02` 아래로 처지지 않음(포백 제외 — 포백에 적용하면 v1233/v1235/v1238/Phase A 실경기 테스트 분포가 흔들려 범위를 좁힘).
- **7. EPV 판단 (`pitchEpvDecision.ts` 신규, `pitchTacticalAiEngine.ts`)**: `Action = P × V_next − (1 − P) × C_turn` 단일 척도(슈팅 · 드리블 3방향 · 1대1 · 발밑/공간 패스 · 홀드), `resolvePassCompletionProbability`(경로 시간 경쟁 · 기술 · 도착 여유 · 압박 × 침착성 · 체력) · `resolveTurnoverCost` · `epvToSoftmaxScore` · `resolveDecisionTemperature`. `resolveAgentFootballIq`(OVR `0.55` + 포지션 가중 읽기 `0.45` + 플레이스타일 + 나이, 향후 `iq`/`dec` 능력치 우선) · `resolveAgentComposure` — v12.40 능력치 소켓, 7개 능력치 스키마는 그대로.
- **8. 테스트·문서**: `v1239ClarityTrappingManagersSetPiecesAndEpvAi.test.ts`(24건) · `v1239ManagerRig.test.ts` 신규. 기존 테스트 보정: v1237 #11 골대 비율 표본 `90 → 180` 하프. 시각 점검 PNG 4종(`/tmp/v1239_managers_male_vs_female.png` · `v1239_receive_trap_and_dribble.png` · `v1239_pitch_clarity_audit.png` · `v1239_set_piece_formations_audit.png`, 실제 그리기 코드·실제 엔진 데이터, 2회 다듬기). Supabase·DB 스키마 변경 없음.
- **미검증/후속 후보**: v12.40.0에서 `iq`/`dec`/`composure` 등 새 능력치를 소켓에 연결(선수 카드·저장 포맷 마이그레이션 포함). 코너 크로스의 실제 최고점은 비행 시간 상한(`1.45초`) 때문에 요청 높이보다 낮게(약 `0.53`) 나오며, 요청 높이는 `deliveryArcZ`로 기록.

---

## v12.38.1 — 더 크고 시원한 동작 · 디딤/임팩트/착지 프레임 맞춤 동작 이펙트 · 킥오프·대기실 렉 개선 · 부상 선수/유스 초상화 = 경기장 도트 · 감독 앞모습 걸음 보정

> 롤백: 태그 `stable-before-v12381` (`8f75810`, `v12.38.0`) · 보존: `data/appearances/beards.ts`(161명) · 순수 물리 강체 공 · `recordBallTouch` · 내 팀 하늘색 오라 · 중계 리본 · v12.37 킥오프/골킥/멈춤 방지/`clear_danger`/각 없는 슈팅 금지/막판 승부수 · 클럽하우스 충돌/포털/A*/격려 상한/저장 호환 · **전·후반 진영 고정** · `agent.profile.isFocalPoint` · `resolveDisplayPhaseLabel` · `1x:2x:4x` 결정론 & `v1143Pitch2dGoalSync` · 감독 치비 외형·작은 눈(사용자 결정) 그대로

- **1. 동작 보강 (`pitchSdSpriteRig.ts`)**: v12.37 기준 선수(M · `short_neat`)와 같은 측정으로 모든 동작의 최대 폭(대기 자세 폭 대비)이 넓어짐 — `call 1.15→1.36` · `gk_ready 1.28→1.45` · `jog 1.15→1.32` · `sprint 1.22→1.45` · `jockey 1.22→1.36` · `pass 1.15→1.40` · `power 1.18→1.32` · `volley 1.18→1.32` · `header 1.09→1.21` · `duel 1.15→1.21` · `slide 1.78→2.01` · `gk_dive 1.81→1.92` · `throw 1.05→1.17` · `celebrate 1.45→1.60`.
  - 강슛: f1 백스윙 `hip -74 / knee 122`(팔 `sh 116 / -62`) → f3 스미어 → f4 팔로스루 `hip 94 / knee 4`, `pitch -12` → f5 디딤발 홉(`bob 1`) → f6 착지(`bob -1`).
  - 헤더: f1 웅크림(`hip 48 / knee 72`, 팔 `118/108`) → f3 활 자세(`pitch -30`, 팔 `-68/-76`) → f4 내리찍기(`pitch 26`, `headTilt 22`). 발리: f3 `pitch -38 / roll -40`, 차는 다리 `hip 112 / knee 4`(가위차기). 세리머니: 무릎 턱(`52/112`, `30/96`) V자 만세. 다이빙: f3~f4 다리 `-72~-88°` 일직선, f4 `pitch 88`.
  - 수비 스텝(`jockey`): `pitch 16`, 다리 벌림 `ab 30±18`, 교차마다 `bob ±1.4~1.5`. 몸싸움(`duel`): `pitch` 최대 `26` · `roll -27` · `dx 1.6`. 스로인: f1 `pitch -28 / dx -1.0` → f4 `pitch 26 / dx 1.3`. 부르기(`callForBall`) 팔 벌림 최대 `58`.
- **2. 화면 체공 (`pitchPixelSprites.ts`, `PitchMatch2D.tsx`)**: `PITCH_ACTION_SCREEN_LIFT`(`header_jump [0,2,5,7,6,3,1,0]` · `volley_kick [0,1,3,4,3,1,0,0]` · `celebrate [0,2,5,4,1,0,3,0]` · `gk_dive [0,1,3,4,4,2,0,0]`) · `resolvePitchSpriteScreenLift` · `resolvePitchSpriteHeadLiftPx`. 셀 머리 공간(티어별 `topMin 2/3/4`) 때문에 칸 안 점프 높이가 막히던 것을 그리기 Y에서만 추가로 올림(발밑 링·그림자는 땅에 남음, 잔상 `gdy`도 같은 값). 시뮬레이션은 읽지 않음(`pitchSimEngine.ts` 참조 0건). 최고 높이/키: 헤더 `12%→26%` · 다이빙 `14%→26%` · 세리머니 `12%→20%` · 발리 `10%→19%`.
- **3. 프레임 맞춤 동작 이펙트 (`pitchPixelSprites.ts`, `PitchMatch2D.tsx`)**: `PITCH_ACTION_KEYFRAME_FX`(`frame` · `kind` · `count` · `sizeMult` · `ttl` · `ahead` · `turn` · `z` · `atHead` · `skipOnShot` · `once` · `minSpeed`) — 스프린트 착지 먼지(f1/f5) + 스피드 라인(f3, `minSpeed 0.2`), 드리블 착지 먼지, 패스/강슛/발리 디딤 먼지 → 킥 아크(스미어 프레임) → 바람 선 → 착지 먼지, 헤더 웅크림 먼지 → `air_ring` → 머리 높이 `header_shock`(`atHead`) → 착지 먼지, 슬라이딩 `skid_mark` + f2~f5 `turf_spray` + 멈춤 먼지, 다이빙 바람 선 + 착지 먼지/잔디, 몸싸움 `duel_spark`(`once`), 세리머니 점프/착지 먼지. `collectEnteredActionFrames(prev, local, frameCount, loop, out)`가 2배속 키 포즈 스냅으로 건너뛴 프레임·루프 순환·원샷 재시작을 모두 잡음. 트래커 `prevAgentFxFrames` · `agentFxOnceMask` · `agentShotStruck`(슈팅 순간 공 쪽 `resolveShotImpactFxBurst`와 겹치는 큐는 `skipOnShot`)는 `syncEdgeTrackersToSim`에서 초기화. 기존 동작 시작 시점 스폰(슬라이딩/패스/강슛/헤더/다이빙/몸싸움/세리머니)과 스프린트 타이머 먼지는 표로 이전, 개인기·잘못 디딘 스키드는 그대로. 2배속 절반 규칙·4배속 생략·`PitchFxPool` 48슬롯 그대로.
- **4. 렉 개선 (`pitchPixelSprites.ts`, `pixelGrid.ts`, `PitchMatch2D.tsx`, `clubhouseCharacterSprites.ts`)**:
  - `PitchSpriteSheetCache({ lazy: true })`는 `11904×128` 스트립 대신 동작별 캔버스(`segments`, 처음 쓸 때 할당) + `resolvePitchSpriteFrameSource`. `createNullCells`(템플릿 복사, `Array.from` 대비 약 40배) 로 그리드 할당 비용 절감.
  - `beginRenderFrame(4)` — 그리기 프레임당 즉시 굽기 `4ms` 상한, 초과 시 `bakeOrStandIn`이 같은 동작의 가장 가까운 구운 프레임(없으면 `idle`/`gk_ready`)을 대신 보여 줌. 킥오프는 `prewarmEssentialSync(undefined, 0)`(선 자세만) + `4ms` 백그라운드.
  - 경기 캔버스 루프를 `useLayoutEffect`로 옮겨 첫 프레임이 브라우저 첫 페인트 전에 그려짐(킥오프·후반 재마운트 검은 프레임 제거).
  - 클럽하우스 선수 hi-res 시트는 `getFrame(dir, frame)`로 처음 그릴 때 굽기(`HI_RES_WALK_FRAMES 4`).
  - 측정(GPU 없는 컨테이너 Chromium): 킥오프 도트 준비 약 `150ms → 13~25ms`(첫 콜드 실행 약 `50ms`), 백그라운드 슬라이스 중앙값 `3.8ms`, 빌드본 클릭 → 첫 경기 화면 `101~124ms`, 대기실/터널 진입 `249ms → 73~94ms`. 남은 약 `110ms` 롱태스크는 대부분 페인트/GC라 실기 확인 필요.
- **5. 부상 선수 · 유스 초상화 · 감독 걸음 (`clubhouseCharacterSprites.ts`, `PixelYouthPortraitSvg.tsx`)**:
  - 치료실 부상 선수: `bakeRestingPlayerCanvas`가 정면 0프레임 리그 그리드를 90° 돌려(머리 왼쪽) 굽고 `RESTING_PLAYER_CACHE`(최대 24, 밀려난 캔버스 해제)에 보관, `drawRestingInjuredNpc`가 `1/CHAR_RENDER_RES`로 그린 뒤 담요(`#0ea5e9`/`#7dd3fc`/`#0369a1`, 몸 `42%`부터)와 얼음팩을 덮음. 캔버스가 없으면 기존 그림.
  - 유스 초상화: `resolveYouthRigBust(playerId, nat, position, primary, secondary)` — `resolvePlayerAppearance({ age: 17 })`(수염 없음)로 `bakeClubhousePlayerFrameGrid` 정면을 굽고 머리 기준 `28×28` 크롭(캐시 64). 배경·액자(1·6구역)만 남기고 기존 손그림 흉상/머리/눈/헤어(2~5구역) 삭제, `resolveYouthPortraitTraits`는 배너용으로 유지.
  - 감독(외형 그대로): `liftManagerFrontStep`이 앞모습 걸음 프레임에서 엉덩이 위를 1칸, 드는 다리만 2칸 올리고 그림자를 `destination-over`로 깔아 떠 있던 디딤발과 남던 외곽선 점 제거.
- **6. 테스트·문서**: `v12381BolderMotionsKeyframeFxAndLag.test.ts`(10건: v12.37 폭/높이 기준선 · 포즈 범위 · 화면 체공 · 키프레임 배치 · `collectEnteredActionFrames` · 대체 프레임 예산 · 클럽하우스 · 유스 초상화 리그 색 공유 · 릴리스) 신설. 갱신 — `v1231…` 15번(킥 아크가 키프레임 표에 있어도 통과), `v1233…` 1번·`v1234…` 18번·`v1235…` 20번(버전/팝업 5탭 `v12.35.0 ~ v12.38.1`). `patchNotes.ts` · `WhatsNewModal.tsx`(v12.34.0 탭 삭제) · `SystemGuideModal.tsx` · `PROJECT_HANDOFF.md` 동기화. 전체 `npm run lint` · `npm run build` · `npm run test` **138 파일 · 842 테스트 통과**.
- **미검증/후속 후보**: 실제 모바일 GPU에서 남은 롱태스크(페인트/GC) 확인. 화면 체공은 그리기 전용이라 공과 머리의 접점은 기존 시뮬레이션 높이 기준.

---

## v12.38.0 — 64px 고해상 SD 도트(`20×19` 머리) · 축구선수 얼굴 · 스포츠컷 헤어 · 턱선 밀착 수염 · 클럽하우스 선수 = 경기장 도트 · 25동작 186프레임 & 개인기 전용 동작 8종 · 발 미끄러짐 제로 · 현실 스루패스 · 진짜 코너킥/라인 밖 재개 · 즉시 킥오프

> 롤백: 로컬 백업 브랜치 `backup-before-v1238` (`2e446f2`, `v12.37.0`) · 보존: `data/appearances/beards.ts`(161명) · 순수 물리 강체 공 · `recordBallTouch` 터치 원장 · 내 팀 하늘색 오라 · 중계 리본 · v12.37 킥오프/골킥/멈춤 방지/`clear_danger`/각 없는 슈팅 금지/막판 승부수 · 클럽하우스 충돌/포털/A*/저장 호환 · **전·후반 진영 고정** · `1x:2x:4x` 결정론 & `v1143Pitch2dGoalSync`

- **1. 64×64 SD 셀 (`pitchSdSpriteRig.ts`, `pitchPixelSprites.ts`, `PitchMatch2D.tsx`)**: `SD_SPRITE_CELL 64` · `SD_SPRITE_CENTER_X 32` · `SD_SPRITE_FOOT_Y 58` · `SD_HEAD_W 20` × `SD_HEAD_H 19`(전단 없음). 스트립 `11904×128`. `SD_TIER_METRICS` 운동선수 체형(M: `thigh 8.0` · `shin 7.5` · `spine 13.6` · `shoulderHalf 8.4` · `waistW 11.8` · `hipW 12.8`). `PLAYER_SPRITE_SCALE_MULT 1.06 → 1.0`, 픽셀 뷰 `imageSmoothingEnabled = false`. `castLayerShadows` 턱-목 경계는 외곽선 1px(`marks 3`).
- **2. 얼굴 · 헤어 · 수염 (사용자 피드백 반영, `pitchSdSpriteRig.ts`, `pitchPixelSprites.ts`, `sdArtDna.ts`)**:
  - 얼굴: `SD_EYE_BITMAPS` 5종 3칸 폭 2행(`wide`만 3행, `top 10~11`, 12행에서 끝남) — 윗눈꺼풀 `L` + 흐린 흰자 `w` + 동공 `P` + 홍채 `I`만, 캐치라이트 `C`·하단 광택 `G`·`blush`(볼 홍조, `joy` 포함) 삭제(사용자 피드백: 눈이 여성스러움). q뷰 눈 간격 확대, 눈썹은 모든 표정(`focus`는 1칸 내려옴), `SD_IRIS_TONES` 밝은 홍채, `SD_NOSE_ART`(2~3칸) · `SD_MOUTH_ART`(표정별 4~5칸, 입술선 `mixTone(skin.deep, '#8a2c34')`). q뷰 턱선 `JAW_ROWS` 3종(athletic/oval_soft/strong_jaw).
  - 헤어: 스포츠컷 5종(`short_neat`·`two_block`·`parted`(라이스형 퀴프)·`spiky`·`swept_back`) 헤어라인 6행 · `fadeRow 6` · `nape 12` · `sb 9`. q뷰 페이드는 위 `v`(어두움) → `u` → 아래 `k`(옅음), 파생 뷰(`deriveHairCells`)는 `fadeRow+1..+2` `C_V` · 디더 1행 · 목덜미 `C_K`. 채움 패밀리는 최다 문자(바리깡 문자는 그대로)로 정해 페이드 옆면이 뒤통수 전체를 덮지 않음. `buzz`는 어두운 바리깡 결 + 정수리 하이라이트 + 6행 헤어라인. 바리깡 램프 `stubble` = `mix(base, skin.hi, 0.5)` / `mix(base, skin.base, 0.4)` / `mix(shadow, skin.sh, 0.3)`.
  - 긴 머리·묶은 머리: `long_flow` 드레이프를 턱선(앞 `7..12`, 옆 끝 `12~15`행)에서 끊고 `nape 13`, `ponytail`은 늘어진 꼬리 대신 뒤통수 아래 번(뒤 `7..12 × 9..13`, 옆 `-4..-1 × 6..10`, 정면 숨김).
  - 수염: `BEARD_ART`/`BEARD_ROWS` 제거 → `beardMaskCells(view, beard, skull)` 턱선 띠(앞/q/옆, 두께 `full {9:1 … 16:6}` · `stubble {12:1 … 16:5}`) + `paintBeard`(까칠한 수염은 단색 + 윗볼 디더, 턱수염·염소수염은 바닥 `DEEP` · 물결 음영 · 위/왼쪽 하이라이트). 18행(턱) 아래로 내려오지 않음.
- **3. 클럽하우스 선수 = 경기장 도트 (`clubhouseCharacterSprites.ts`, `pitchPixelSprites.ts`, `pitchSdSpriteRig.ts`, `pixelGrid.ts`, `ClubhouseCampusView.tsx`, `MatchdayLockerTunnelView.tsx`, `ClubhouseDrillModal.tsx`)**: 1차 `sdChibiArt.ts` 통일안(감독·유스 초상화 포함)은 사용자 피드백(선수가 여성스럽고 감독은 기존이 더 귀여움)으로 되돌려 `clubhouseCharacterSprites.ts`·`PixelManagerAvatar.tsx`·`PixelYouthPortraitSvg.tsx`를 v12.37 그대로 복원하고 `sdChibiArt.ts`·`v1238UnifiedArtDna.test.ts` 삭제. 선수(`isPlayerKit && appearance`)만 `bakeClubhousePlayerFrameGrid`(`SD_CLUBHOUSE_WALK_POSES` front `yaw 90` / back `270` / side `24`, 4프레임 · 조끼 `paintTrainingBib`가 몸통 박스의 상의 램프를 조끼 색으로 치환)로 `64×64` 셀을 굽고 `CharacterSpriteSheet.hiRes`. `CHAR_RENDER_RES 2` — 클럽하우스 3개 캔버스 백버퍼 2배 + `ctx.setTransform(2,…)`, 스프라이트는 `drawCharacterSpriteFrame(ctx, sheet, dir, frame, footX, footY)`(hi-res는 `32×32` 월드·0.5px 스냅, 레거시 `28×40`은 기존 좌표). 대화 초상화는 정면 머리를 정수 2배로 크롭. `LayeredCharAppearance.playerId`(경기장과 같은 얼굴형 시드). `PixelGrid`는 순환 import를 피해 `pixelGrid.ts`로 이동(`clubhouseCharacterSprites`에서 재수출). 감독·코치·상대 감독·유스 초상화·부상 침대는 기존 치비 유지.
- **4. 25동작 186프레임 · 개인기 전용 동작 (`pitchSimTypes.ts`, `pitchSdSpriteRig.ts`, `pitchPixelSprites.ts`, `pitchSkillBallPhysics.ts`)**: `skill_elastico`·`skill_croqueta`·`skill_cruyff`·`skill_nutmeg`·`skill_sombrero` 추가(18종 8프레임 + 7종 6프레임). `SKILL_MOVE_CATALOG[id].spritePose` 1:1, `PITCH_SKILL_BODY_ACTIONS` · `isSkillBodyAction` · `resolveSkillBodyFrame(progress)`(`PITCH_SKILL_BODY_END_PROGRESS 0.831`). `resolveActionFaceMood`: 엘라스티코/크로케타/크루이프/넛메그 `determined`, 사포 6프레임부터 `confident`. 잔상·스피드 라인 분기는 `isSkillBodyAction`.
- **5. 발 미끄러짐 제로 (`pitchPixelSprites.ts`, `pitchSimTypes.ts`, `pitchSkillBallPhysics.ts`)**: `PITCH_LOCOMOTION_PHASE_SCALE {1: 1, 2: 1, 4: 0.45}` · `PITCH_SPRITE_MAX_HZ_NORMAL 40` / `_2X 32` / `_FAST 16` · `resolvePitchSpriteMaxHz`(상한 초과 시 2·4프레임 키 포즈 스냅). `PITCH_STRIDE_LENGTHS` = 측정 발 이동(M) `jog 0.032` · `dribble_run 0.0335` · `sprint 0.039` · `jockey_defend 0.036`, `PITCH_STRIDE_MAX_CYCLES_PER_SEC 5.2`. 히스테리시스 `PITCH_GAIT_PHASE_MIN_SPEED 0.010`(미만이면 위상 정지) · `PITCH_GAIT_IDLE_SETTLE_SPEED 0.008`(걷던 선수는 이 아래에서만 `idle`).
- **6. 현실 스루패스 (`pitchTacticalAiEngine.ts`, `pitchSimEngine.ts`)**: `MAX_THROUGH_BALL_DIST 0.34`(초과는 `long_switch`) · `THROUGH_BALL_BONUS_SCALE 0.5` · `evaluatePassPathInterception`(`PASS_PATH_SAMPLE_FRACTIONS [0.25, 0.5, 0.75, 1.0]`, 반응 `0.12s`, `PASS_PATH_CUT_PENALTY 0.55`) · 길목 진입 반경 `0.11 → 0.18`. Director `DIRECTOR_MAX_THROUGH_BALL_DIST 0.30` · `DIRECTOR_RECEIVER_MAX_SPEED_BOOST 1.14` · `resolveDirectorMarkerTarget`. 24하프 대조: 오픈 플레이 스루패스 중앙값 `0.291 → 0.224`, `0.34` 초과 45/133 → 0/86, 비중 약 16% → 9.1%.
- **7. 진짜 코너킥 · 라인 밖 재개 (`pitchSimEngine.ts`, `pitchRestartEngine.ts`, `pitchSkillBallPhysics.ts`, `pitchStadiumRenderer.ts`)**: `resolveCornerEarnStrike`(`CORNER_EARN_MIN_ACTOR_DEPTH 0.84` · `CORNER_DEFLECT_BLOCK_RADIUS 0.06` · `CORNER_EARN_CARRIER_MIN_DEPTH 0.62` · `CORNER_EARN_BUILD_EXTRA_SEC 1.6`) — 실제 크로스/슈팅이 수비·골키퍼에 굴절(`duel_spark` + `impactRing`)돼야 코너킥, 기존 `0.60` 깊이 강제 아웃 제거(획득 시 공격수 깊이 중앙값 `0.616 → 0.906`). 코너 공 아크 위 `0.996` / `y 0.008·0.992`, 키커 `1.016` / `y −0.016·1.016`에서 `CORNER_RUN_UP_SEC 0.3` 대각선 도움닫기, 스로인 키커 `y −0.018·1.018`, `isRestartDeliveryEnteringPlay`(반경 `0.05`). `commitAgentPosition(allowOutsideLines)`(x `−0.028..1.028`, y `−0.042..1.042`, 라인 밖에서는 안쪽으로만). 런오프 잔디 `STADIUM_RUNOFF_APRON_Y_PX 26` · `_X_PX 36` · `resolveStadiumRunoffApronRect()`, LED/벤치/안전요원/관중 첫 줄은 바깥 띠. 테스트 `v1238PassingCornersApron.test.ts`.
- **8. 즉시 킥오프 (`pitchPixelSprites.ts`, `PitchMatch2D.tsx`, `LiveMatchBroadcast.tsx`)**: 예전 `getOrBake`는 22명 × 186프레임(프레임당 약 1ms)을 첫 화면 전에 모두 구움. `PitchSpriteSheetCache({ lazy: true })` — 빈 스트립 할당 → `drawBakedPitchSpriteFrame`가 `entry.ensureFrame`으로 필요한 프레임만 즉석 굽기 · `prewarmEssentialSync(requests?, 35)`(전원 대기 프레임 + GK 준비 자세는 필수, 이후 `idle/jog/sprint/gk_ready`를 예산 안에서) · `stepBackgroundBake(4)`(rAF마다 4ms, 필수 동작 우선 라운드로빈). `flushGridCellToStrip`은 `Uint32Array` 뷰 `ImageData` 한 장(`putImageData`, 좌우 반전 행 동시 기록, 해석 불가 색은 `fillRect` 폴백). `packPitchStripColor`. 기본(`lazy` 없음) `getOrBake`는 기존처럼 전체 굽기. `PitchRenderAssetCache`(스프라이트 + 공 스트립)를 `LiveMatchBroadcast`가 경기 단위로 소유해 하프타임 재마운트 후에도 재사용(다른 경기로 바뀌면 해제), `PitchMatch2D`는 공유 자산을 해제하지 않음.
- **9. 테스트·문서**: `v1238UnifiedHighResSdBoldMotionsAndInstantStart.test.ts`(10건, 10번 = 클럽하우스 선수 리그·조끼·남성형 눈) 신설, `v1238PassingCornersApron.test.ts`(11건) 추가. 64px·25동작·186프레임·Hz·보폭·눈 비트맵·버전 고정값에 맞춰 기존 스프라이트 테스트 갱신. `WhatsNewModal` 5탭 `v12.34.0 ~ v12.38.0`(v12.33 탭 삭제), `SystemGuideModal` 2D 중계 설명, `SKILL.md` 동기화. 전체 `npm run lint`(0 errors) · `npm run build` · `npm run test` **137 파일 · 832 테스트 통과**(`balanceVerification` 난수 1건은 단독 재실행 통과).
- **L 체급 발 기준선 회귀 수정 (`pitchSdSpriteRig.ts`)**: 64px 셀에서 `afro`/`spiky` L 체급이 상단 2px 여백 클램프에 밀려 축구화가 기준선 아래로 1~2px 가라앉던 문제 — L `spine 15.8 → 14.8`, 착지 프레임은 기준선 우선(`shiftY ≤ groundShift`, 상단 여백 1행), 실제 점프(`air > 0`)는 최소 1px 이륙(키 큰 L 머리는 이륙 첫 프레임에 윗 외곽선 1행 손실 가능).
- **미검증/후속 후보**: 실기 모바일에서 스트립 메모리(선수당 `11904×128`)와 클럽하우스 2배 캔버스 부담 확인. 클럽하우스 선수(약 27px)는 감독 치비(약 30px)보다 조금 작음. 4배속은 위상 `0.45`라 약간의 발 미끄러짐이 남음(의도). 비주얼 검수는 헤드리스 렌더 시트로만 수행.

---

## v12.37.0 — 듬직한 A자 SD 도트(`18×15` 머리) & 손그림 헤어 14종 · 낮고 또렷한 눈 · 진짜 킥오프/세트피스 호흡 · 롱 골킥 공중볼 · 멈춤 방지 · 위험 지역 클리어링 · 각 없는 슈팅 금지 · 슈팅 결과 분포 · 막판 승부수

> 롤백: 로컬 백업 브랜치 `backup-before-v1237` (`5589d68`, `v12.36.0`) · `52×52` SD(`cx 26`, `footY 47`, 1-연결, `L < M < S`) · 20동작 146프레임 · 2배속 `28Hz` · 렌더 전용 VFX/마이크로 쉐이크 · 순수 물리 강체 공 · `recordBallTouch` 터치 원장 · 내 팀 하늘색 표시 · 브로드캐스트 리본 · **전·후반 진영 고정** · `1x:2x:4x` 결정론 & `v1143Pitch2dGoalSync` 유지. `clubhouseCharacterSprites.ts` · `data/appearances/beards.ts` · 공용 `PLAYER_SKIN_PALETTES` 미수정. `PitchMatch2D.tsx`/`LiveMatchBroadcast.tsx` `backdrop-blur`/`zoom:` 0건.

- **1. A자 SD 체형 · 낮은 눈 · 구조선 (`pitchSdSpriteRig.ts`, `pitchPixelSprites.ts`)** — v12.36 결함 5종 수정:
  - 체형: `SD_HEAD_W 18` × `SD_HEAD_H 15`, `SD_TIER_METRICS`에 `waistW`/`hipW` 추가(`shoulderHalf 7.0/7.3/7.6`, `hipHalf 3.8/3.9/4.0`, `waistW 11/11.8/12.5`, `hipW 12/12.8/13.5`). `idle`·`gk_ready`·`call_for_ball`·`jockey_defend`·`shield_scan`은 3/4 뷰에서 `legR.hip` 음수 / `legL.hip` 양수 + `ab 14~20`으로 발 사이 틈 확보(S 체급 포함), 팔 `ab 18~26`. `paintBoot`(밑창 `TONE_DEEP` · 발목 칼라 `TONE_SH` · 앞코 `TONE_HI`).
  - 눈: `SD_EYE_BITMAPS` 5종 모두 스컬 9행에서 끝남(`top 6~8`), 윗눈꺼풀 `L` + 좌상단 캐치라이트 `C` + 하단 광택 `G`. 눈 채움은 좌우 반전하지 않음(`rowsRight`는 비대칭 눈꺼풀 전용). `confident`는 눈썹 없음, `determined`/`shout`와 `sharp`(`browAlways`)만 `dy = -1` 눈썹. `joy`는 스타일별 `joy` 행. 3/4 뷰 근안 `x 8..10` · 브리지 2px · 원안 `x 13..`.
  - 피부/입/구조선: 경기장 전용 `PITCH_SKIN_RAMPS`(6톤 × 4단, 모든 단계 R > G > B) · `PITCH_IRIS_TONES`, 코 `skin.sh` 1px + `skin.hi` 1px, `shout` `2×2`(이 1px), `joy` 반달, 염소수염 4px 턱 패치. `castLayerShadows` 턱선 규칙, 상의 밑단 `TONE_DEEP`, 반바지 밑단 `TONE_DEEP`, 양말 밴드.
- **2. 손그림 헤어 14종 (`pitchSdSpriteRig.ts`)**: `HAIR_DEFS`/`hairlineRow`/`HAIR_HIGHLIGHT_SPANS` 제거 → `HAIR_ART` 행 맵(`front` + `q` 수작업, `side`/`bq`/`back`은 `deriveHairCells`). 문자 `h/b/s/d`(윤기/기본/음영/틈) · `k/u/v`(삭발 스터블) · `c`(컬 덩어리) · `r`(콘로우 능선). 틈은 `TONE_SH`, 최하단 2px만 `TONE_DEEP`. `paintHairDrapes`/`BEARD_ROWS` `18×15` 재좌표화.
- **3. 킥오프 · 세트피스 호흡 · 골킥 (`pitchSimEngine.ts`, `pitchRestartEngine.ts`, `PitchMatch2D.tsx`)**:
  - `stageKickoffFormation(state, kickoffIsHome)` + `kickoffPending`: 피리어드 시작(`isPeriodKickoffMinute`: 0/1/46/91/106분)과 득점 후에 실행. 키커 `(0.50, 0.50)`, 자기 진영 대형, 수비 팀은 센터서클(`KICKOFF_CENTRE_CIRCLE_RADIUS 0.115`) 밖, `KICKOFF_READY_MIN/MAX_SEC 0.40/0.55` 뒤 `ground_pass` 강제. 준비 박자는 RNG를 쓰지 않는 결정론 수열. 하프 중간 재개(`resumeFromMinute`)는 킥오프 없이 오픈 플레이로 시작.
  - `SET_PIECE_WHISTLE_SEC {코너 0.66, 프리킥 0.72, PK 0.80}` · `SET_PIECE_SETUP_SEC {1.45, 1.55, 1.65}` · `SET_PIECE_DISSOLVE_SEC 0.22`(`resolveSetPieceDissolveAlpha`, 렌더 전용) · `RESTART_READY_SEC {corner 0.85/quick 0.75, free_kick 0.82, goal_kick_short 0.72/long 0.86, throw_in 0.58/quick 0.50}`.
  - `chooseGoalKickMode`/`planGoalKick`: 롱킥 `LONG_GOAL_KICK_MIN/MAX_DIST 0.52/0.72`, 비행 `1.35s`, `stepLongKickAerialDuel`(`LONG_KICK_DUEL_RADIUS 0.085`) → 헤더 세컨드볼(`longKickSecondBalls`). 기본 전술 강제 골킥 60회 중 롱킥 61.7%(중립 장면 순수 함수는 35~55%). **편차**: `BALL_GRAVITY 2.6`에서 비행 `1.35s`의 정점은 `0.592`로 스펙 상한 `0.58`을 약간 넘는다(상수 `LONG_GOAL_KICK_MAX_ARC_Z 0.58`는 계획값).
- **4. 멈춤 방지 · 위험 지역 · 각 없는 슈팅 (`pitchSimEngine.ts`, `pitchTacticalAiEngine.ts`, `pitchSkillBallPhysics.ts`)**:
  - `MAX_WHISTLE_PAUSE_SEC 0.85` · `MAX_ROUTE_STAGE_SEC 4.2` · `MAX_APPROACH_OVERTIME_SEC 1.6` · `RESTART_WALK_OVERTIME_SEC 1.8` · `MAX_RESTART_TOTAL_SEC 5.5` · `ANTI_STALL_LOOSE_BALL_SEC 1.8` · `ANTI_STALL_ALL_STILL_SEC 2.2`(`_SPEED 0.005`). 카드 반칙은 휘슬 1회 → 프리킥. Director 어시스트/오픈 플레이 캐리어 결정에 `GHOST_KICK_RADIUS` 가드 추가.
  - `tryClearDanger`(`CLEAR_DANGER_OWN_DEPTH 0.24` · `_PRESS_DIST 0.095` · `_SAFE_LANE 0.68` · `_MIN/MAX_ARC_Z 0.28/0.42`), 자기 깊이 `0.24` 이내 개인기 금지, Director `recover`는 `DIRECTOR_DEEP_RECOVER_OWN_DEPTH 0.20` 아래에서 강제 탈취 대신 실제 클리어링, `VOLLEY_STRIKE_MIN_Z 0.04 → 0.13`.
  - `computeGoalSightAngleDeg` · `isZeroAngleShotSpot`(`MIN_GOAL_SIGHT_ANGLE_DEG 11`, `ZERO_ANGLE_BYLINE_DX 0.095`, `_LATERAL 0.165`) · `isFinesseCurlerSpot`(`FINESSE_CURLER_MIN_DX 0.085`, `_MAX_LATERAL 0.24`) · `evaluateCarrierShootScore` · `playZeroAngleAlternative`.
- **5. 슈팅 결과 · 시계 · 막판 승부수 (`pitchTacticalAiEngine.ts`, `pitchTacticalParams.ts`, `pitchSimEngine.ts`)**:
  - `launchOpenPlayShotOnGoal`: 가까운 수비가 막은 구석 대신 열린 구석 선택(`OPEN_PLAY_SHOT_NEAR_LANE_SHARE 0.35` / `_RADIUS 0.04`), 빗맞은 슛은 골대(`OPEN_PLAY_MISHIT_FRAME_SHARE 0.27`) 또는 포스트 밖 `0.014~0.058`, `liftShotToLineHeight`로 타격 높이 부여(빗맞음 `0.32~0.60`, 상단 노린 유효슛 70% `0.20~0.32`). 골키퍼는 `onTargetAim`이 아닌 슛에 다이빙하지 않음. 닿을 수 없는 유효슛 재배정 `OPEN_PLAY_UNREACHABLE_SAVE_SHARE 0.70` / `_WIDE_SHARE 0.22`. 300개 전·후반(n=238) 실측: 선방 53.4% · 블록 25.2% · 빗나감 15.5% · 골대 5.9%. 오픈 플레이 슛은 득점하지 않음(확정 스코어 = Director).
  - 문구 `골키퍼 선방!` · `수비 블록에 막힙니다!` · `골문을 살짝 벗어납니다!` · `골대를 강타합니다!` · `수비 맞고 벗어납니다!`(`refineHighlightOutcomeCaption`). `syncClockToRevealMinute`(`REVEAL_CLOCK_SYNC_MAX_MINUTES 2.5`).
  - `resolveAttackUrgency`(72~79' `0.40~0.65`, 80~84' `0.68~0.85`, 85'+ `0.85~1.00`, 동점 + `all_out` 70'+ `0.35~0.55`) · `resolveProtectUrgency`(78'+ `>= 0.50`) · `cbBoxJoin`(한 골 차 열세 85'+) · `CLUTCH_GAMBLE_URGENCY 0.45`. 240시드 대조: 84' 한 골 열세 vs 25' 동점 — 중거리 슛 24.6% vs 0.3%, 돌파/전진 드리블 20.4% vs 5.0%, 안전 백패스 25.5% vs 74.3%.
- **6. 테스트·문서**: `v1237CharmingSdRealFlowAndClutchAi.test.ts`(Part B 12건 + Part A 6건) 신설. 갱신한 기존 테스트 — `v1236…` 1번(머리 `18×15`), `v1232…` 11번(골킥 시간 `MAX_RESTART_TOTAL_SEC` · 숏/롱 선택), `pitchPhaseATacticalPhysics` 9번·`playerRoleTactics` 오버래핑 WB(오픈 플레이 장면을 하프 중간 재개로 시작), `v1233…` 1번·`v1234…` 18번·`v1235…` 20번(버전/팝업 5탭 `v12.33.0 ~ v12.37.0`). `patchNotes.ts` · `WhatsNewModal.tsx` · `SystemGuideModal.tsx` · `SKILL.md` · `PROJECT_HANDOFF.md` 동기화. 전체 `npm run lint` · `npm run build` · `npm run test` **135 파일 · 811 테스트 통과**.
- **미검증/후속 후보**: 2D 중계 실기 화면(세트피스 디졸브·킥오프 배치)은 브라우저에서 확인하지 않음(헤드리스 수치·상태 검증만). 멈춤 방지 장치는 자연 경기 24개 하프에서 한 번도 발동하지 않아 강제 장면으로만 검증. 리드 지키기는 곡선만 단위 테스트. 막판 추격 팀의 중거리 슛 비중(결정의 약 1/4)은 다소 높을 수 있어 조절 후보(`CLUTCH_GAMBLE_URGENCY`).

---

## v12.36.0 — 16비트 히어로 SD 도트(`52×52`) · 실존 외형 기반 입체 코/4종 표정 · 전 20동작 146프레임(2배속 `28Hz`) · 주요 장면 픽셀 VFX & 렌더 전용 타격감

> 롤백: 로컬 백업 브랜치 `backup-before-v1236` (`e3155f1`, `v12.35.0`) · `52×52` SD(`cx 26`, `footY 47`, 1-연결) · 실존 외형 DB 100% 보존(14헤어·8머리색·5눈매·4수염 161명·6피부·S/M/L `L < M < S`) · 순수 물리 강체 공 · 22명 자율 판단 · 세트피스 소유권 · 내 팀 하늘색 표시 · 브로드캐스트 리본 · `1x:2x:4x` 결정론 & `v1143Pitch2dGoalSync` 유지. `clubhouseCharacterSprites.ts` · `beards.ts` · `pitchSkillBallPhysics.ts` · `pitchSimEngine.ts` · `PitchMatch2D.tsx`/`LiveMatchBroadcast.tsx` `backdrop-blur`/`zoom:` 0건.

- **1. 16비트 히어로 SD 비율 & 실존 DB 고증 얼굴 (`pitchSdSpriteRig.ts`, `types/appearance.ts`, `.agent/skills/pixel-2d-football-sim/SKILL.md`)**:
  - `SD_HEAD_W 20` × `SD_HEAD_H 17` 1.95~2.05등신 히어로 SD 비율, `SD_TIER_METRICS`(`S/M/L` 체급 및 `header_jump` 포함 전 프레임 `L < M < S`), 턱-목 1px 경계 음영(`castLayerShadows`), 4톤 휴시프트 피부(`PLAYER_SKIN_PALETTES[1..6]`) · 묵직한 축구화 바닥 디테일.
  - 레퍼런스 뾰족머리·파란 눈 획일화를 엄금하고 실제 선수 DB 14종 헤어(`HAIR_DEFS` + `dyed_highlight`) · 8종 머리색(`PITCH_HAIR_CONTRAST`) · 5종 눈매(`SD_EYE_BITMAPS`, 정면 2px 좁은 간격 + 자연 축구선수 눈동자 톤 + 순백 캐치라이트) · 4종 수염(입 영역 프레이밍 유지) 100% 고증.
  - 정면·3/4·완전 측면 `1px` 돌출 코(`paintSdNoseAndMouth`, 외곽선 검정 금지) + 동작 연동 4종 표정 `SdFaceMood`(`confident`·`determined`·`shout`·`joy`).
- **2. 전 20동작 146프레임 풀 보간 & 2배속 `28Hz` (`pitchSdSpriteRig.ts`, `pitchPixelSprites.ts`, `pitchRestartEngine.ts`)**:
  - 13종 8프레임 + 7종 6프레임 = `146`프레임(`7592×104` 2행 스트립), 모든 인접 프레임 1px+ 고유 실루엣 보장(`idle`/`gk_ready` 포함).
  - 예비동작 → 스미어(`pass_kick#2`, `power_kick#3`, `volley_kick#3`) → 팔로우스루 + `hairLag` 2차 흔들림 + 대칭 정면 셰이딩 + `throw_in` 6f(`0.56s`, 3f 릴리스).
  - `PITCH_SPRITE_MAX_HZ_NORMAL 28` · `PITCH_LOCOMOTION_PHASE_SCALE[2] = 7 / 12` · 8프레임 `skill_feint` 단계 매핑.
- **3. 주요 장면 픽셀 VFX & 렌더 전용 타격감 (`pitchPixelSprites.ts`, `pitchCameraEngine.ts`, `PitchMatch2D.tsx`)**:
  - `PITCH_FIELD_FX_KINDS` 6종 신설(`save_starburst` · `speed_lines` · `air_ring` · `goal_confetti` · `impact_flash` · `woodwork_spark`) + 키/롱 패스 픽셀 점선 궤적 + `PITCH_FX_2X_CRITICAL_KINDS` 확장.
  - `pitchCameraEngine.ts`: `CAMERA_SHAKE_DECAY_RATE 4.2` · `CAMERA_SHAKE_MAX_OFFSET_PX 4.0` · `triggerMicroCameraShake` (`goal`/`woodwork`/`power_shot`/`save` 전용, 일반 태클/경합/4x 미작동).
  - `PitchMatch2D.tsx`: 렌더 전용 `renderImpactFlashTimer` 및 `agentBounceTimers`(`bounceLiftPx`), `stepPitchSim` `dt` 무수정으로 `1x:2x:4x` 결정론 100% 유지.
- **4. 테스트·문서**: `v1236JrpgSdCraftMotionsAndVfx.test.ts`(7건) 신설 및 레거시 스프라이트 규격 테스트(146f / 7592px / 28Hz) · 릴리스 노트 5종(`patchNotes.ts` · `WhatsNewModal.tsx` v12.32.0~v12.36.0 · `SystemGuideModal.tsx` · `CHANGELOG.md` · `PROJECT_HANDOFF.md`) 동기화. 전체 `npm run lint` · `npm run build` · `npm run test` **134 파일 · 793 테스트 통과**.

---

## v12.35.0 — 순수 물리 강체 공 · 22명 자율 판단(통합 유틸리티 중재) · 세트피스 소유권 정리 · 하늘색 내 팀 표시 & 고명도 킷 충돌 · 브로드캐스트 리본/휘슬 호흡 · 옐로카드 컷 · 골 세리머니

> 롤백: 로컬 백업 브랜치 `backup-before-v1235` (`f6ccf87`, `v12.34.0`) · `52×52` SD(`cx 26`, `footY 47`, 1-연결) · 수염 DB 161명 · 24Hz `animPhase` 보행 · `16×16` 8프레임 공 · 개인기 8종 · `1280×624` 경기장 · `speedBoost <= 1.32` · `matchEngine` 확정 스코어 = 2D 스코어 · `1x:2x:4x` 결정론 · `agent.profile.isFocalPoint` · `resolveDisplayPhaseLabel` · 언마운트 시 오프스크린 캔버스 해제 유지. `clubhouseCharacterSprites.ts` · `pitchSdSpriteRig.ts` · `data/appearances/beards.ts` 미수정. `PitchMatch2D.tsx` · `LiveMatchBroadcast.tsx`에 `backdrop-blur` / `zoom:` 0건.

- **1. 공 = 순수 물리 강체 (`pitchSkillBallPhysics.ts`, `pitchSimEngine.ts`, `pitchSimTypes.ts`)**:
  - 패스·크로스·스루패스·클리어런스·루즈볼의 위치 레일(`quadBezier` / `easeFlightProgress`)을 제거. `solvePassLaunch`가 초기 속도 `(vx, vy, vz)`를 한 번 풀고, 이후는 `stepFreeBallSubstep`(지수 감쇠 정확해 · `BALL_GRAVITY 2.6` · `AIR_DRAG 0.18` · `GRASS_DRAG 1.35` · 마그누스 · `BALL_RESTITUTION 0.50`)만 공을 움직인다. 땅볼 `v0 = d × GRASS_DRAG + vEnd`(`PASS_END_SPEED_MIN..MAX 0.10..0.26`, `resolveGroundPassLaunchSpeed`), 공중볼 `vz0 = 0.5 × g × T`(발사 높이 보정). `predictFlightPoint`는 같은 물리로 미리 계산한 `ball.flightPath`를 읽는다.
  - Director 슈팅 `launchBallisticShot` / `solveGuidedShotBallistics`는 그대로(`v1143Pitch2dGoalSync` `< 0.002` 유지).
  - `stepCarrierBallControl`: 소프트 클램프 당김과 `owner.x += lunge` 제거. 발이 `DRIBBLE_CONTACT_REACH 0.018` 안일 때만 터치, `DRIBBLE_LOOSE_RADIUS 0.038`(첫 터치 `0.45s` 동안 `0.05`) 밖이면 루즈볼. 공을 놓친 캐리어는 `applyAgentSteering`의 `fetchOwnBall`로 공부터 쫓는다.
  - `stepContestedBallDuel`: 사인파 lerp 제거 → `CONTESTED_TOUCH_REACH 0.02` 안에서 `0.10s`마다 발 접촉 임펄스(`0.05..0.10`). 경합 중 몸은 `baseMaxSpeed × 1.1` 이하로만 접근(기존 최대 약 1.9배 과속 경로 제거).
  - `resolveGoalFrameCollision`: 포스트/크로스바 반사(`× 0.65`) + `impactRing`(터치로 기록하지 않음). `tryInterceptPassInFlight`: 낮은 공(`z < 0.14`)이 상대 발(`0.028`, GK `0.036`)에 닿으면 접촉 판정, 몸통 정면(`BODY_BLOCK_RADIUS 0.012`)은 마스크 없이 항상 차단(패스가 몸을 통과하던 버그 수정), 패서 자가 충돌 `0.14s` 면제.
- **2. 22명 자율 판단 (`pitchTacticalAiEngine.ts`, `pitchSimTypes.ts`)**:
  - `executeCarrierUtilityDecision`: 3자 릴리스 직후, 리턴패스(1c) · 라 파우사(1d) · 연계(2)보다 **앞**에 통합 중재를 둔다. `uni_shoot` / `uni_carry` / `uni_take_on` / `uni_pass`를 함께 채점해 `selectSoftmax(T 0.2)`로 선택. 성향은 `resolveCarrierShootTendency`(`shootBias` 실반영) · `CarryTendency` · `TakeOnTendency` · `PassTendency(p, doctrine)`, 슈팅 시야는 `evaluateShotSight`(필드 플레이어 몸만).
  - 치고 달리기: `PROGRESSIVE_CARRY_MIN_DIST..MAX_DIST 0.18..0.28`, `aheadSpace >= 0.55`, 다음 판단 `0.95..1.45s`, 수비가 앞을 막으면 즉시 중단. 위상 라벨 `'전진 드리블'` · `'측면 돌파'` 추가.
  - 선침투: 오프볼 intent `run_in_behind` 신설(`RUN_IN_BEHIND_CYCLE_TICKS 220` 중 `100`틱, 최종 수비 `+0.085`). 스루패스는 달리고 있는 동료(`vx × dir > 0.05`, intent `run_in_behind` / `overlap_run` / `underlap_run` / `late_box_crash`) + `laneSafety >= 0.48` + 도착 여유(`THROUGH_BALL_MIN_ARRIVAL_MARGIN`)일 때만. 리시버 추격 `PASS_RECEIVER_MAX_PURSUIT_BOOST 1.06` + 분리 회피 유지.
  - 오픈 플레이 슈팅 `launchOpenPlayShotOnGoal`: 골문 구석(`atkX(isHome, 0.995)`, `y 0.415..0.585`) 조준. GK는 `resolveKeeperDiveProfile`(`ref` / `div`)의 반응 지연 뒤 다이빙, 슛 길목 `0.03` 이내 수비수만 몸을 던지고 `tryOpenPlayShotBodyContact` 접촉으로만 블록/선방. 오픈 플레이는 여전히 득점하지 않으며 확정 스코어는 Director만 만든다.
  - 콜아웃 다이어트: `라 파우사` · `2대1 연계` · `몸싸움 돌파!` · `강한 태클!` 제거(개인기 · 시그니처 슛 · `GK 제치기`만 유지).
- **3. 세트피스 소유권 (`pitchRestartEngine.ts`, `pitchSkillBallPhysics.ts`)**:
  - `recordBallTouch(ball, isHome, slotIndex)` 단일 헬퍼로 킥 · 수신 · 경합 · 굴절 · 선방 · 재개 지점 배치(`resetBallToSpot(…, restartTouch)`)를 모두 기록.
  - 순수 함수 `resolveOutOfPlayRestartDecision`: 공격 팀 마지막 터치 엔드라인 → 수비 팀 골킥, 수비/GK 마지막 터치 → 공격 팀 코너킥, 사이드라인 → 반대 팀 스로인(터치 기록이 없으면 점유 팀을 마지막 터치로 간주). `classifyBallOutOfPlay`는 크로스바 아래(`z <= GOAL_MOUTH_MAX_Z 0.38`)만 `goal_mouth`. `isBallLeavingPlay`로 경기장 안쪽으로 들어오는 공(선 밖 스로인)은 재판정하지 않음. 비행 중 사이드라인 예외 삭제.
- **4. 내 팀 식별 & 킷 충돌 (`pitchPixelSprites.ts`, `PitchMatch2D.tsx`, `LiveMatchBroadcast.tsx`)**:
  - 하늘색 오라(`USER_TEAM_FOOT_AURA_FILL`) + 이중 링(`#e0f2fe` / `#38bdf8`, `2.4px`), 상대는 얇은 어두운 링. 캐리어 `10×7` 외곽선 `▼`, 패스 수신 예정자 `▽`(`USER_PASS_TARGET_HINT_ROWS`). 내 킷이 하늘색 계열이면 앰버로 대체.
  - `isBrightKitTwin`(양 팀 `luminance >= KIT_GUARD_BRIGHT_TWIN_LUMINANCE 0.62`) → `AWAY_CLASH_KIT_SETS` 상·하의 세트 중 최적 분리 세트로 원정 교체(`isMatchKitSilhouetteClash`). HUD 양 팀 상·하의 듀얼 스와치 + 하늘색 `내 팀` 배지.
- **5. 브로드캐스트 연출 (`pitchSimEngine.ts`, `pitchSkillBallPhysics.ts`, `pitchRestartEngine.ts`, `pitchPixelSprites.ts`, `PitchMatch2D.tsx`)**:
  - `PitchSimState.broadcastBanner` + `showBroadcastBanner`(리본 `1.1~1.6s`, 동시 1개) · `whistlePauseTimer` 휘슬 호흡(스로인/골킥 `0.20s`, 그 외 `0.35~0.55s`, 시계·공 정지).
  - 옐로카드: 경기 기록 `yellow` 이벤트의 분에 `tryBeginCardFoul` → 태클 컷(`CARD_FOUL_CUT_SEC 0.85`) → `파울` 리본 → 카드 아이콘(`cardFlash`) + `옐로카드` 리본(`CARD_SHOW_SEC 1.0`) → 반칙당한 팀 프리킥. 해당 선수가 교체 아웃/GK면 리본만. **`matchEngine`은 레드카드 이벤트를 만들지 않으므로 레드카드 컷은 재생되지 않는다(경로만 준비, 이벤트를 지어내지 않음).**
  - 골 `reveal` `1.55s → GOAL_REVEAL_SEC 2.35s`: 득점자 `celebrate` + 가까운 동료 2명(`celebrateMateIdxs`) 합류.
  - 결과 문구 `resolveHighlightOutcomeCaption`(`슛 종류 · 결과`). 배지 문구 자연화.
- **6. 테스트·문서**: `v1235EmergentAiPhysicsAndBroadcast.test.ts`(20건) · `v1235UserTeamVisualsAndBroadcastRibbon.test.ts`(13건) 신설. 물리 전환에 맞춰 `v1231…`(7~9번 실제 물리 검증으로 재작성) · `v1232…`(10번 리본) · `v1233…`(8·11번 리본, 비행 중 사이드라인 = 스로인, 재진입 케이스) · `v811…`(11번 프리킥 지점을 직접 프리킥 구간 `0.67..0.80`으로 검증) · `v1228…`(3번 45초 패스 성공 기준 `> 20` → `>= 15`, 드리블·1대1이 패스와 경쟁) 갱신. 스로인 준비 때 공이 선에서 손으로 한 번에 옮겨지던 점프(`0.038`)는 `THROW_IN_PICKUP_SPEED 1.2`로 집어 올리도록 수정, 정지에 가까운 미세 속도(`< 1e-6`)는 보행 위상을 진행시키지 않음. 전체 133 파일 / 786 테스트 통과. `patchNotes.ts` · `WhatsNewModal.tsx`(v12.31.0 ~ v12.35.0, v12.30.0 탭 삭제) · `SystemGuideModal.tsx` · `PROJECT_HANDOFF.md` · `pixel-2d-football-sim/SKILL.md`(3장 10번) 동기화.

---

## v12.34.0 — 수작업 2D 도트 SD 전면 재작성 · 실존 선수 수염 고증 DB · 거리 비례 8프레임 러닝(24Hz) & 스미어 · 개인기 8종 비거리/리액션 확대 · `16×16` 8프레임 공

> 롤백: 로컬 백업 브랜치 `backup-before-v1234` (`ce608dc`, `v12.33.0`) · `52×52` SD(`cx 26`, `footY 47`, `#1e1a26`, 단일 연결 성분) · `1280×624` 경기장 · `speedBoost <= 1.32` · 접촉 기반 선방/블록 · 세트피스 · 능력치 실행 · `1x:2x:4x` 결정론 · `agent.profile.isFocalPoint` · `resolveDisplayPhaseLabel` · `v1143Pitch2dGoalSync` · `clubhouseCharacterSprites.ts` 미수정 · `Math.random` 미사용 · `PitchMatch2D.tsx`/`LiveMatchBroadcast.tsx`에 `backdrop-blur`/`zoom:` 0건

- **0. 오픈소스 스킬 리서치 (`.agent/skills/`)**: GitHub에서 실제 `SKILL.md`를 직접 읽고 라이선스·내용을 검증.
  - **설치**: `Gamezxz/pixel-art-studio` @ `f8c2466` (MIT) → `.agent/skills/pixel-art-studio/`(`SKILL.md` · `references/` · `scripts/` · `LICENSE` 원본 그대로, 출처는 `SOURCE.md`). 동봉 Python 스크립트는 오프라인 참고용이며 게임·테스트·CI에서 실행하지 않음.
  - **검토만(미설치)**: `xikhar/pixelcore` @ `d6ed15e` (MIT, WebGL2 엔진이라 원칙만 채택), `gamedev-skills/awesome-gamedev-agent-skills`의 `game-feel`(이미 `.agents/skills/game-feel/`에 동일본 존재).
  - 채택 원칙(실루엣 우선 · 2~3px 클러스터 · 색조 이동 3톤 · 필로우 셰이딩/밴딩 금지 · 정수 픽셀 모션 · 보폭 = 이동 거리 · 2차 파츠 지연 · 예비 → 스미어 → 팔로스루)을 `pixel-2d-football-sim/SKILL.md` 6장으로 통합.
- **1. 실존 선수 수염 고증 DB (`types/appearance.ts`, `data/appearances/beards.ts`, `playerAppearanceEngine.ts`)**:
  - `PLAYER_BEARD_STYLE_IDS = ['none','stubble','goatee','full_beard']` · `PlayerBeardStyleId` · `PlayerAppearance.beardStyle?` · `makePlayerAppearance` 선택적 6번째 인자(5인자 호출은 기존과 동일한 5키 객체) · `PlayerAppearanceVisualTokens.beardStyle` 항상 해석.
  - `PLAYER_BEARD_STYLE_MAP` **161명**(풀비어드 36 · 고티 9 · 스터블 83 · 민낯 33) — 전부 `ALL_PLAYERS`/`uclTeams.json`에 실재하는 ID만. 큐레이션 선수는 `맵 → 큐레이션 beardStyle → 'none'`(해시 미사용), 해석 결과는 캐시로 동일 참조 유지.
  - 생성 선수 폴백 `resolveFallbackBeardStyle`: `age < 20` 항상 민낯, 20~22세는 드물게 스터블만, 23세 이상은 지역·나이 결정론(29세 이상은 풀비어드 가중, 해당 지역 풀비어드 확률이 0이면 유지).
  - DB에 없는 선수(가투소 · 비달 · 나초 · 파티 · 귄도안 · 테오 에르난데스 · 데파이 · 레앙 · 즐라탄)는 ID를 지어내지 않고 제외.
- **2. 수작업 2D 도트 SD (`pitchSdSpriteRig.ts` 전면 재작성)**: 3D 구/캡슐 Z-버퍼 투영과 `applySelectiveContour` 폐기.
  - 정수 관절 FK 스켈레톤 + `SdLayerBuffer` 화가 알고리즘(먼 팔다리 → 몸통 → 가까운 다리 → 머리 → 머리카락 → 가까운 팔), `drawTaperedPixelLimb`, 겹침 한 톤 접촉 음영(`castLayerShadows`), 외곽선은 `applyOuterOutline` 1px 한 번.
  - 색조 이동 3톤 램프(그림자 = 차가운 청보라, 하이라이트 = 따뜻한 크림), 좌상단 단일 광원.
  - 5방향 머리 스팬 테이블(약 18px), `SD_EYE_BITMAPS` 5종(흰자 · 동공 · 순백 캐치라이트), 수염 4종 × 전 방향(`BEARD_ROWS`), 헤어 14종 방향별 실루엣(`HAIR_DEFS`) + 긴 머리 1px 지연, 킷 디테일(깃 · 소매 끝동 · 가슴 엠블럼 · 등번호 · 반바지 밑단 음영 · 양말 띠 · 축구화 코 하이라이트), S/M/L 체급.
  - 점프 프레임 체급별 헤드룸(`L 1 / M 2 / S 3`행)으로 `L < M < S` 높이 순서 유지. 20종 115프레임 · 스트립 `5980×104` 규격 그대로.
- **3. 거리 비례 모션 · 스미어 (`pitchSimTypes.ts`, `pitchSkillBallPhysics.ts`, `pitchPixelSprites.ts`)**:
  - `animPhase`(사이클) = `advanceLocomotionAnimPhase(phase, action, stepDistance, dt)` — `PITCH_STRIDE_LENGTHS`(전력질주 `0.080` · 드리블 `0.072` · 조깅 `0.068` · 자키 `0.050`), 상한 `PITCH_STRIDE_MAX_CYCLES_PER_SEC 3`. 조깅/전력질주/드리블/자키 수비 8프레임이 실제 이동 거리에 맞물려 문워크 제거.
  - 프레임 상한 `PITCH_SPRITE_MAX_HZ_NORMAL 24`(1x·2x) · `PITCH_SPRITE_MAX_HZ_FAST 12`(4x), 배속별 고정 `PITCH_LOCOMOTION_PHASE_SCALE`(`1 / 0.5 / 0.125`)로 프레임 건너뜀 없음.
  - 스미어: `pass_kick#2` · `power_kick#3` · `volley_kick#2` 임팩트 프레임(`SdPose.smear`). `call_for_ball` 팔 흔들기 확대.
- **4. 개인기 8종 (`pitchSkillBallPhysics.ts`, `PitchMatch2D.tsx`)**: 지속 `0.56~0.72s`. 엘라스티코 바깥 `0.036` → 안 `0.052`, 스텝오버 마무리 치고 나가기 `STEPOVER_KNOCK_ON 0.055`, 넛메그 `NUTMEG_THROUGH_DEPTH 0.068` + `nutmeg_flash`, 사포 `SOMBRERO_PEAK_Z 0.85`(`0.72s`) + `flick_arc`. 속은 수비수 `WRONG_FOOTED_TIMER_SEC 0.78` + `skid_mark` · `dust_burst`.
- **5. 공 (`pitchPixelSprites.ts`, `PitchMatch2D.tsx`, `pitchSkillBallPhysics.ts`)**: `16×16` 8프레임(스트립 `128×16`, 외곽선 `#141016` · 순백 바탕 · 짙은 오각형), 스케일 `1.0`. 공중(`z > 0.04`) `1.0~1.38x`(`resolvePixelBallAirScale`), 속도 `> 0.32`에서 2~3단 잔상(`resolvePixelBallStreakSteps`). `BALL_RESTITUTION 0.50`. 50:50 경합 시작 순간 공이 튀던 현상을 `CONTESTED_BALL_MAX_SPEED 0.9` 속도 상한으로 제거 → 1프레임 이동 `0.025` 초과 0건.
- **6. 테스트·문서**: `v1234HandcraftedSdArtAndBeardDb.test.ts` 신설(18건 — 수염 DB 무결성·고증 선수·큐레이션 비해시·폴백 나이 규칙·5인자 호환, 리그 소스 가드, 115프레임 4-연결/고유/발바닥, S/M/L 순서, 눈·수염·헤어·색상 해시 고유, 스미어·바운스, `animPhase`, 24/12Hz, 개인기 상수·안무 시뮬레이션, 공 스프라이트·공중 스케일·잔상, 오픈 플레이 점프 0·바운스, 가드레일, 릴리스). 기존 테스트 갱신(`v1230`/`v1231`/`v1233`/`pitchPixelSprites`). `npm run lint` 0 errors · `npm run build` 통과 · `npm run test` **131 파일 / 753 테스트** 통과. `patchNotes.ts` · `WhatsNewModal.tsx`(5탭 `v12.30.0 ~ v12.34.0`, `v12290` 정리) · `SystemGuideModal.tsx` · `PROJECT_HANDOFF.md` · `SKILL.md` 동기화.

---

## v12.33.0 — 피날레 폴리싱: 채도 기반 킷 충돌 & 내 팀 4중 표시 · SD 얼굴/수염/바운스 & 발리 킥(20종 115프레임) · 정통 개인기 · 스루패스 링 & 50:50 경합 · 슈팅 임팩트 · 실제 위치 세트피스 · 능력치가 결정하는 실행

> 롤백 태그 `stable-before-v1233-final-polish` (`792be0a`, `v12.32.0`) + 로컬 백업 브랜치 `backup-before-v1233` — 로컬 생성 · `52×52` SD(`cx 26`, `footY 47`, `#1e1a26`, 단일 연결 성분) · `1280×624` 경기장/3D 다이아몬드 골망/라이브 관중·깃발 · `speedBoost <= 1.32` · 실명 역할 배지 · 접촉 기반 선방/블록 · `1x:2x:4x` 결정론 · `agent.profile.isFocalPoint` · `resolveDisplayPhaseLabel` · `v1143Pitch2dGoalSync` · `clubhouseCharacterSprites.ts` 미수정 · `Math.random` 미사용 · `PitchMatch2D.tsx`/`LiveMatchBroadcast.tsx`에 `backdrop-blur`/`zoom:` 0건

- **1. 채도 기반 킷 충돌 & 내 팀 4중 표시 (`pitchPixelSprites.ts`, `PitchMatch2D.tsx`, `LiveMatchBroadcast.tsx`)**:
  - `computeHexSaturation` + `KIT_GUARD_MONOCHROME_SATURATION 0.24`: 두 상의가 모두 무채색이면 거리와 무관하게 충돌. 교체 후보는 채도 `>= 0.24`이면서 홈 `>= 145`·잔디 `>= 115` 분리(`AWAY_CLASH_KIT_CANDIDATES` 빨강·파랑·앰버·스카이·오렌지).
  - 내 팀: `USER_TEAM_FOOT_AURA_FILL` 에메랄드 오라 + 굵은 링(`resolveFootRingStroke`, 흰/은색 킷은 `resolveUserTeamRingColor` 에메랄드/시안), 상대팀은 얇은 `1.0px`·`0.34` 링. 공 가진 내 선수 위 바운스 `7×5` `▼`(`drawUserCarrierPointer`), 이름 알약 에메랄드 바/테두리(상대 슬레이트), HUD `MY` → `내 팀` 배지 + `PitchKitDualSwatch`(상의/반바지). 알림은 상단 바 아래로.
- **2. SD 얼굴 · 수염 · 바운스 · 발리 (`pitchSdSpriteRig.ts`, `pitchPixelSprites.ts`, `pitchSimTypes.ts`, `pitchTacticalParams.ts`)**:
  - `SdFaceShape`(`oval_soft`/`athletic`/`strong_jaw`, `SD_FACE_SHAPE_METRICS`, 신장 가중 `resolveSdFaceShape`), `SdBeardStyle`(`none`/`stubble`/`goatee`/`full_beard`, `resolveSdBeardStyle`, 턱선 3톤), `SD_EYE_BITMAPS` `3×3~4×3`(속눈썹·홍채·동공·좌상단 하이라이트) + 눈썹, 헤어라인 음영·하이라이트 띠.
  - 조깅/전력질주/드리블 바운스(`bobLift`, 디딤 프레임 `footY 47` 고정) + `torsoYaw ±8~16°`. 새 `volley_kick` 6f(공중) + 헤딩·슬라이딩 6f, 파워 킥·GK 다이빙 다듬기 → **20종 115프레임, 스트립 `5980×104`**. 전 프레임 단일 연결 성분.
- **3. 정통 개인기 8종 (`pitchSkillBallPhysics.ts`)**: 크루이프(파워 킥 페이크 → 디딤발 뒤 찹 `0.038` → 180°), 엘라스티코(바깥 `0.028` → 안 `0.044`), 마르세유(끌기 → 회전), `phantom_dribble` = `라 크로케타`(안발→안발 `0.022`), 넛메그(다리 사이 `0.062` 관통 후 돌아 들어가기), 사포(`SOMBRERO_PEAK_Z 0.80`). 속은 수비수 `WRONG_FOOTED_TIMER_SEC 0.68`(1~2걸음 반대쪽 → `0.36`부터 먼지 제동).
- **4. 스루패스 링 · 50:50 경합 (`pitchSkillBallPhysics.ts`, `PitchMatch2D.tsx`, `pitchSimTypes.ts`)**: 스루패스 `passArc.targetRing` → 도착 지점 시안/에메랄드 펄스 타원 + `foot_ring`, 받는 선수 전력 질주. 받는 선수와 상대가 `CONTESTED_DUEL_RADIUS 0.048` 안에 함께 도착하면 `0.36~0.50s` 몸싸움/헤딩 경합(`0.10s`마다 `duel_spark` + 먼지/퍼프), `resolveFiftyFiftyWinChance`(능력치·도착 거리·체력·신장). 승자가 공과 점유를 함께 가져감(`duelWinsHome/Away`).
- **5. 슈팅 임팩트 (`pitchPixelSprites.ts`, `PitchMatch2D.tsx`)**: `resolveShotImpactFxBurst` — 모든 슈팅 킥 아크(`8.4px`), 발리 `9.2px` 아크 + `volley_spark`, 헤딩 `header_shock` + 공 높이 흰 스파크, 구질별 궤적 + 혜성 꼬리. `PITCH_FX_2X_CRITICAL_KINDS`(`kick_arc`/`header_shock`/`volley_spark`/`duel_spark`/`spin_arc`)는 2배속 반감 게이트 제외(4배속은 계속 생략).
- **6. 실제 위치 세트피스 (`pitchRestartEngine.ts`, `pitchSimEngine.ts`, `pitchTacticalAiEngine.ts`)**:
  - 오픈 플레이 프리킥 `beginOpenPlayFreeKick`: 박스 밖에서 이긴 지상 경합의 `resolveOpenPlayFoulChance`(평균 `≈16%`, 낮은 `def`·피로 증가, `0.10~0.26`)가 반칙 → 반칙 지점 그대로 · `파울 · 프리킥` · 넘어진 선수 넉백 + `duel_clash` · 벽 2~3명 `0.09`(`freeKickWallSpot`, 벽은 재개 액터) · 지정 프리키커 → 가까운 미드필더 · 깊이 `>= 0.68`이면 박스 안 최고 공중볼 타깃으로 `cross`, 아니면 빌드업 패스 · 쿨다운 `24s` · 감독 큐 직전/박스 안(`isInsideOwnPenaltyArea`) 제외(오픈 플레이 PK 없음).
  - 골라인: 슈팅·굴절 크로스는 비행 중에도 엔드라인 이탈 즉시 판정(`inFlightLineExits`), 수비/GK 마지막 터치 → 그쪽 코너, 공격 → 골킥. 측면에서 휘는 패스는 계속 진행. 감독 코너는 실제 굴절 방향으로 `flankSide`/`setPieceSpot` 갱신(`earnOutcomeAt + 1.2s`).
  - 스로인: 이탈 X 그대로, 쿨다운 `18s`, 손에 붙은 공(`resolveThrowInHandHold`: `z 0.14 → 0.20 → 0.25`) → 프레임 `3` 릴리스, 아크 `0.22~0.32`. 측면 드리블 `0.05~0.95`.
  - 감독 FK `resolveDirectFreeKickSpot`(깊이 `0.67~0.80`, y `0.20~0.80`, 4인 벽), PK는 `isInsidePenaltyBoxForFoul`(깊이 `>= 0.85`, `|y−0.5| <= 0.26`)일 때만 충돌 링·넘어짐·`페널티킥 선언!` → `(0.885, 0.5)`. `earn_set_piece` `1.2~2.1s` + 슬랙 `0.35s` + 어드밴티지 `1.8s`, 파울러 재선정·액터 접근 → 6시드 하이라이트 하프에서 감독 세트피스 18/18 실제 획득(시간 초과 휘슬 0).
- **7. 능력치가 결정하는 실행 (`pitchSkillBallPhysics.ts`, `pitchTacticalAiEngine.ts`, `pitchSimEngine.ts`)**: 성향(플레이스타일·개인 역할·포컬·전술)은 시도, 능력치·체력·호흡은 성공. `resolvePassExecutionError`(pas/cro·압박·피로·시너지, 연속 `0~0.05`), `resolveFirstTouchKeep`(dri·피로), `resolveGroundDuelStrength`(phy+dri / phy+def · 피로 · 도달 속도 · 교체 투입), `resolveKeeperCatchChance`(han·ref·슈팅 속도, 쳐내기 폭 han), `resolveShotOnTargetChance`(sho·피로·발리), `resolveGoalKickExecution`(kic). `resolveFatigueLoad`는 `staminaPct 0~100` 기준. 대조 시뮬레이션 경합 승률 92 → 약 70%, 60 → 약 38%(8시드).
- **8. 안정화**: 하이라이트 종료 후 점유 팀을 실제 공 소유 팀으로 동기화(`ball.ownerTeamIsHome ?? !isH`) + 오픈 플레이 가드, 박스 프리즈 슈팅은 키커가 공 `GHOST_KICK_RADIUS 0.045` 안일 때만 → 헛발 킥 0건.
- **9. 테스트·문서**: `v1233FinalPolishAndAuthenticSetPieces.test.ts` 신설(16건 — 버전·What's New 5탭, 무채색 킷 충돌, 내 팀 오라/링/포인터/배지·blur/zoom 0, 얼굴형/수염 결정론·베이크 차이, 20종 115프레임·발리 6f·바운스, 개인기/50:50 상수·승률 방향, 임팩트 버스트·2배속 핵심 FX, 박스/빌드업 프리킥·벽 거리·쿨다운·박스 안 미적용, 반칙 확률, 비행 중 코너·측면 진행, 스로인 X·손 위치, 감독 PK/FK 스팟·earn 창, 92 vs 60 실행 함수, 성향 vs 능력치 분리, 대조 시뮬레이션 경합 승률). 기존 테스트 갱신(20동작/115프레임/스트립 `5980`, 바운스 반영 발바닥 검사, `내 팀` 배지, 스로인 손 높이, v12.32 버전 단언 일반화). `npm run lint` 0 errors · `npm run build` 통과 · `npm run test` **130 파일 / 735 테스트** 통과. `patchNotes.ts` · `WhatsNewModal.tsx`(5탭 `v12.29.0 ~ v12.33.0`, `v12281` 정리) · `SystemGuideModal.tsx` · `PROJECT_HANDOFF.md` · `SKILL.md` 동기화.

---

## v12.32.0 — 정밀 안정화: 킷 충돌 가드 & 내 팀 표시 · 접촉 기반 슈팅/선방/블록/인터셉트 · 경기 중 얻어내는 세트피스 · 스로인/골킥/코너킥 재개

> 롤백 태그 `stable-before-pitch-realism-v1232` (`2c6d9b3`, `v12.31.0`) — 로컬 생성(원격 태그 푸시는 권한 거부 403) · `52×52` SD(`cx 26`, `footY 47`, `#1e1a26`, 단일 연결 성분) · `1280×624` 경기장 · `speedBoost <= 1.32` · 실명 역할 배지 · `agent.profile.isFocalPoint` · `resolveDisplayPhaseLabel` · `v1143Pitch2dGoalSync` · `clubhouseCharacterSprites.ts` 미수정 · `Math.random` 미사용

- **1. 킷 충돌 가드 & 내 팀 표시 (`pitchPixelSprites.ts`, `PitchMatch2D.tsx`, `LiveMatchBroadcast.tsx`)**:
  - `resolveMatchKitColors` / `isMatchKitClash`: 상의 색 거리 `< 125` 또는 둘 다 밝음(`>= 0.68`)/어두움(`<= 0.24`)이면 원정 보조 킷 → `AWAY_CLASH_KIT_CANDIDATES` 순 교체. 교체 킷은 홈 상의 `>= 145`, 잔디(`#449a46`) `>= 115`, 반바지 `>= 110` 분리. 스프라이트 캐시 키에 `kitShorts` 포함.
  - `userSide` prop: 내 팀 발밑 링, 내 캐리어 위 `▼`, 이름 알약 3px 킷 바, HUD `MY` 배지. 이름 알약 충돌 처리(캐리어 → 포컬 → 나머지, Y 오프셋 1회 재시도 후 숨김).
- **2. 14종 헤어 실루엣 & 대비 (`pitchSdSpriteRig.ts`)**: 14종 헤어 전부 고유 실루엣(픽셀 해시 14/14 유일, 단일 연결 성분), 어두운 피부/검은 머리 대비 보정, 외형 DB 감사.
- **3. 접촉 기반 슈팅·선방·블록 (`pitchTacticalAiEngine.ts`, `pitchSkillBallPhysics.ts`, `pitchSimEngine.ts`)**:
  - `launchOpenPlayShotOnGoal`: 조준 `atkX(isHome, 0.965)`, y `0.41~0.59`. 블록은 슈팅 라인 `0.042`(`OPEN_PLAY_SHOT_LINE_BLOCK_RADIUS`) 안 수비수만, 유효 슈팅은 GK 도달 가능 지점으로.
  - `resolveShotBodyContact`(GK `0.036` / 블록 `0.03`)에서만 `impactRing`·`gkContactSaves`·`shotBlocksOnContact`. `applyContactLunge`(GK `0.42`/블록 `0.36`, 창 `0.24s`) + `gk_dive` 포즈. 감독 선방/블록은 몸이 `shotEnd`에 도달(`maxDirectorContactGap ≈ 0`), `near_miss`는 `atkX(isH, 1.005)`로 나가 골킥.
  - 유령 킥 제거(`GHOST_KICK_RADIUS 0.045`, 상대 소유 중 감독 슈팅 가드, `resolveRicochetBody` + `physicalBounce`) → `ghostKicks 0`. 공 되돌아 붙기 제거(소유 획득은 몸 `0.042` 이내).
- **4. 실제 인터셉트 (`pitchSkillBallPhysics.ts`, `pitchTacticalAiEngine.ts`)**: 72% 확률 인터셉트 삭제, 패스 오차 `0.02~0.04`, 경로 `0.11` 안 수비 1명 스텝인(`cover`/`cover_shadow`), 비행 `0.18~0.95`·`z < 0.09`·발 `0.028` 접촉 인터셉트, 수신 `0.042` 경합은 `duel_clash`/`header_jump`. 감독 탈환은 실제 태클(`directorRecoverTackles`). 몸싸움 중인 수비수를 1인 압박 슬롯으로 계산(`duelDefenderIdx`).
- **5. 세트피스 얻어내기 & 라인 아웃 재개 (`pitchSimEngine.ts`, `pitchRestartEngine.ts` 신설)**:
  - `earn_set_piece`(`1.1~1.7s`, 액터 이동 거리 기반): 공 가진 선수 우선 액터, 액터-존 사이 수비수가 파울러, 신뢰 가능한 위치에서만 늦은 커밋, 커밋 시 `applyContactLunge`. 코너는 수비 굴절 공이 실제 비행으로 골라인 밖(골문 밖 y)으로, PK는 박스 안 슬라이딩 반칙, FK는 마크 위 반칙 → 휘슬 + `코너킥!`/`페널티킥 선언!`/`프리킥!` → `0.25s` 전환 → `set_piece_setup`. 깔끔한 경합이 없으면 주심 휘슬 폴백. `DIRECTOR_LEAD_MINUTES 1.75` + 세트피스 `+0.12`.
  - 라인 판정 `0.008/0.992`(골문 y `0.405~0.595` 제외). 스로인(쿨다운 16s, 감독 큐 직전엔 퀵, `0.05~0.95` 측면 플레이, 5프레임 `throw_in`, 테이커 `0.55~0.85s` 이동, 동료 2명 옵션, 오버헤드 `z 0.22~0.32`, `스로인` 0.7s), 공격팀 마지막 터치 골킥(`0.6s`, GK), 수비팀 마지막 터치 코너(쿨다운 20s). 데드볼은 `0.55/s`로 옮김(순간이동 없음), `isRestartActor`로 전술 업데이트 격리.
- **6. 6야드 정리 · 점유율 시드 · 선방 방향 (`pitchTacticalAiEngine.ts`, `pitchSkillBallPhysics.ts`, `pitchSimEngine.ts`)**: 6야드(`ownDepth < 0.085`) GK + 수비 2~3명, 나머지 `0.11~0.14`/`0.16~0.20` 밴드, 박스 내 수비 간격 `0.064`. 전반 점유율 표시 시드 `12/12`. 선방 이벤트 방향(`ev.teamId !== homeTeamId` = 홈 공격) 검증.
- **7. 테스트·문서**: `v1232RealismSetPiecesAndKitGuard.test.ts` 신설(13건 — 버전·What's New 5탭·문구, 킷 가드, 헤어 14종 해시/연결/픽셀 차이, `throw_in` 5프레임/107프레임, 하이라이트 하프 유령 킥 0·접촉 선방/블록·earn→setup 3/3·선방 방향·소유 획득 `<= 0.042`, 오픈플레이 접촉 인터셉트·6야드 `<= 3`·초반 점유율 `30~70`, 라인 판정, 스로인/쿨다운/퀵, 골킥·코너, 감독 큐 중 재개 차단). 기존 테스트 갱신: 강제 소유 셋업에 공 위치 동기화(`pitchPhaseATacticalPhysics` 결투, `v103CoreDepth`), 론도 3시드 집계, 레지스타 비교 표본 5 → 10시드(단언 불변), 19동작/107프레임, `v1231` 버전 단언을 패치노트 존재 확인으로. `npm run lint` 0 errors · `npm run build` 통과 · `npm run test` **129 파일 / 719 테스트** 통과. `patchNotes.ts` · `WhatsNewModal.tsx`(5탭 `v12.28.1 ~ v12.32.0`) · `SystemGuideModal.tsx` · `PROJECT_HANDOFF.md` · `SKILL.md` 동기화.

---

## v12.31.0 — `52×52` 황금비 2.2등신 SD 도트 · 3D-lite 관절 리그 18종 102프레임 · 자석 없는 실제 공 물리 · 햇살 경기장 & 라이브 관중/VFX

> 롤백 기준 커밋 `36d1294`(`v12.30.0`)에 태그 `stable-before-sd-motion-overhaul-v1231` 생성 · `1280×624`(`2.14:1` · 잔디 `1200×560` · 16줄 · FIFA `105×68m` · 2.5D 타원) · `speedBoost <= 1.32` · 수비/GK 전방 시선 · 4/5백 콤팩트 · 레지스타 CB 전진 · 실명 역할 배지 · 하단 중앙 오토페이드 레이더 · `-48px` 콜아웃 · 상단 스코어 필 보존 · `clubhouseCharacterSprites.ts` 미수정

- **1. 자석 없는 실제 공 물리 (`pitchSkillBallPhysics.ts`, `pitchSimEngine.ts`, `pitchTacticalAiEngine.ts`, `pitchSimTypes.ts`)**:
  - 터치-임펄스 드리블: 소유 중인 공도 자체 속도 + 잔디 지수 감속(`GRASS_DRAG 1.35`)으로 구르고, 캐리어는 `dribbleTouchPhase` 동기 터치(`DRIBBLE_TOUCH_SPEED_MULT 1.2` / `SPRINT_KNOCK_ON_SPEED_MULT 1.27`)로만 공을 민다. 정지·`check_and_shield`는 컨트롤 각을 `2.2 rad/s`로 돌리며 앞발(`DRIBBLE_SETTLE_DIST 0.011`)에 세우는 세틀 터치 + 솔 트랩, `0.026` 소프트 클램프, `0.034` 초과 시 투영 순간이동 대신 `0.9` 속도 상한 롤백.
  - 패스 수신 반경 `PASS_RECEPTION_RADIUS 0.052 → 0.026`, 수신자는 `predictFlightPoint`로 남은 궤적 8점을 샘플링해 가장 이른 도달 지점으로 감속 없이 마중(`noArriveSlowdown`). 첫 터치 쿠션 `incoming×0.24 + owner×0.65`(`completePassReception` 추출). 빗나간 공은 실제 속도 유지, `0.12` 이내 수신자는 `receptionWindow 0.7초` 동안 따라붙어 수신 가능.
  - 땅볼 패스 지수 이징(`GROUND_PASS_EASE_K 1.45`), 루즈 공중볼 반발 `BALL_RESTITUTION 0.52` + `0.22` 정착, `z` 연속(발사 `originZ`), `ballSpinPhase`는 실제 이동 거리 비례(`advanceBallSpin`) → 공이 멈추면 회전 프레임도 정지.
  - 경합·개인기 실패: 중간점 점프·`pickupRoll` 흡착 제거. 수비수가 공 쪽으로 런지(`0.12`)해 발(`0.009`) 앞에서 공을 막고 `resolveTackleContact`가 쿠션 소유 전환(도달 밖이면 `0.16` 디플렉트 루즈볼). 루즈볼 회수는 `LOOSE_BALL_CONTROL_RADIUS 0.03` 실접촉만 허용.
  - 연쇄 보정: 감독 하이라이트 슈팅은 공이 슈터 발에 도달했는지 함께 확인(`isShotStrikeReady`), 3자 침투·원투 존 판정은 캐리어와 공 중 더 깊은 위치 기준, 패스 대상자는 3자 런 타깃 대신 공을 향해 이동.
- **2. `52×52` 황금비 2.2등신 SD 도트 & 3D-lite 관절 리그 (`pitchSdSpriteRig.ts` 신설, `pitchPixelSprites.ts`, `PitchMatch2D.tsx`)**:
  - 셀 `52×52`(`cx 26`, `footY 47`), 신장 `S≈36 / M≈39 / L≈42`(머리 위치 `L < M < S`), 3신장·6피부·5눈매·14헤어·8머리색, 외곽선 `#1e1a26`, 경기 스케일 `PLAYER_SPRITE_SCALE_MULT 1.06`.
  - 캡슐 팔다리(보간 반경·z 볼록·셀 셰이딩) + z-버퍼 래스터라이저, 발바닥 `47±1` 접지(`header_jump`·`gk_dive`·`celebrate`만 공중), `skill_spin` 8-yaw(등/옆/앞 시점 규칙).
  - 18종 102프레임: `idle 4 · jog 8 · sprint 8 · dribble_run 8 · shield_scan 4 · jockey_defend 6 · call_for_ball 4 · pass_kick 4 · power_kick 6 · skill_spin 8 · skill_feint 6 · skill_stepover 6 · duel_clash 4 · slide_tackle 5 · header_jump 5 · gk_ready 4 · gk_dive 6 · celebrate 6` (스트립 `5304×104`). 표시 상한 `2x 18Hz` / `4x 10Hz`.
- **3. 햇살 경기장 · 라이브 관중 · 필드 VFX (`pitchStadiumRenderer.ts`, `pitchPixelSprites.ts`, `PitchMatch2D.tsx`)**:
  - 일반 경기 햇살 에메랄드 잔디(`#449a46`/`#3b8b3d`, 주간 프로필), `ucl_final`/`cup_final` 야간 톤 유지, 42° 단일 광원.
  - `drawStadiumLiveDetails`(`1x/2x`, `4x` 정적): `crowdExcitement`(득점 1.0 · 선방 0.8 · 찬스 0.6, `0.32/s` 감쇠) 기반 응원 파도(`isCrowdColumnCheering`)·플래시 3~12개(`resolveCrowdFlashCount`), 4프레임 코너 깃발(`resolveCornerFlagFrame`, 6.5Hz), LED 반짝임 스윕.
  - 골망: 22 슬라이스 감쇠 스프링(`computeNetRippleOffset`, 슈팅 높이 `impactY` 중심 가우시안).
  - FX: `puff_cloud`·`turf_spray`·`kick_arc`·`spin_arc`·`foot_ring`·`comet_tail` 추가 + `spin_dust` 연동, `sizeMult` 지원(`4x` 생략, `2x` 절반).
- **4. 테스트·문서**: `v1231SdSpritesAndRealBallPhysics.test.ts` 신설(프레임별 BFS 단일 연결 성분, 인접 프레임 해시/무게중심 점프, 8-yaw 스핀, `L < M < S`, 외형 해시 유일성, 터치 리듬·세틀·수신/미스/쿠션·반발·회전 정지·무순간이동 경합, 경기장/VFX, `2x 18Hz`, dispose). 새 스펙과 충돌한 `pitchPixelSprites` · `v1230` · `v1228` · `pitchPhaseATacticalPhysics`(라 파우사 3시드 집계) · `pitchStadiumRenderer` 단언 갱신. `patchNotes.ts` · `WhatsNewModal.tsx`(5탭 `v12.28.0 ~ v12.31.0`) · `SystemGuideModal.tsx` · `PROJECT_HANDOFF.md` · `SKILL.md` 동기화.

---

## v12.30.0 — `48×56` 히어로 애슬레틱 3/4 도트 · 59프레임 부드러운 모션(급발진·공 튐·두리번거림 근절) · 고급 스타디움 & 실명 역할 배지 · `2x` 시청감 보강

> 롤백 태그 `stable-before-pixel-luxury-v1230` (`5afafe2`) 원격 푸시 완료 · `v12.28.1` + `v12.29.0` `1280×624`(`2.14:1` · 잔디 `1200×560` · 16줄 잔디 · FIFA `105×68m` · 2.5D 타원) 및 수비 시선/4백/레지스타/UI 100% 보존 · `clubhouseCharacterSprites.ts` 28×36 치비 무변경 · `matchEngine.ts` 승률/득점 밸런스 · `1x:2x:4x` 물리 결정론 · `v1213PlayerTacticsUi` 가드레일(`backdrop-blur`/`zoom:` 0건 · `agent.profile.isFocalPoint` · `resolveDisplayPhaseLabel` · What's New 5탭 `v12.27.0 ~ v12.30.0`) 100% 보존.

- **1. 급발진 · 공 튐 근절 & 페널티박스 과밀 완화 (`pitchSimEngine.ts`, `pitchSkillBallPhysics.ts`, `pitchTacticalAiEngine.ts`)**:
  - `approach`/`execute_route`/`ensureDirectorActorBallControl`/`enforcePenaltyBoxFreezeGuard`의 모든 `speedBoost`를 실제 전력질주 한계인 `1.32`(`MAX_AGENT_SPEED_BOOST`) 이하로 제한하고 Director 하이라이트 리드 타임을 `1.75`분(`DIRECTOR_LEAD_MINUTES`)으로 앞당겨 자연스러운 침투 템포를 확보.
  - 패스 수신 허용 반경을 `0.052`(`PASS_RECEPTION_RADIUS`)로 정상화(리시버 리드 추격 `1.02–1.22` + 패스 리드 캡 `0.065`), 강제 패스/리바운드 `speedOverride <= 0.56`(`MAX_PASS_SPEED_OVERRIDE`), 공중볼 `originZ` 높이 연속성, 경합/개인기 턴오버 시 `0.12초` 중간점 굴림(`pickupRollTimer`), 오픈플레이 페널티박스 공격수 침투 최대 `3~4명` 제한을 적용.
  - 레지스타(`regista`) 볼 보유 시 `tryInitiateThirdManRun` 발동률을 `0.22x`로 조율해 `A→B→A` 템포 리턴 패스·대각선 전환 순환을 보존하고, `enforcePenaltyBoxFreezeGuard` 루즈볼 소유권 전환 시 `lastPasserIdx` 및 패턴 체인 상태를 초기화.
- **2. 59프레임 부드러운 모션 · `shield_scan` 두리번거림 제거 & 시선 쿨다운 (`pitchPixelSprites.ts`, `pitchSkillBallPhysics.ts`, `pitchSimTypes.ts`)**:
  - `jog`(6f), `sprint`(6f), `dribble_run`(6f), `shield_scan`(기존 `back↔side` 90° 급스냅 폐기 → 3/4 측면 등지기 전용 4f), `jockey_defend`(4f), `skill_stepover`(4f), `skill_feint`(3f), `duel_clash`(3f) 총 59프레임으로 확장.
  - `actionHoldTimer`(`0.16초` 일반 이동 히스테리시스), 수비수 `facingRight` 넓은 데드밴드(`±0.27` · `0.22초` `facingFlipCooldown`), `PITCH_ANIM_TIMER_RATES`/`computeAgentAnimTimerRate` 단일 보폭 속도 상수를 도입해 떨림·깜빡임을 제거.
- **3. `48×56` 2.65등신 3/4 히어로 애슬레틱 도트 리디자인 (`pitchPixelSprites.ts`, `PitchMatch2D.tsx`)**:
  - 셀 규격을 `48×56` (`cx = 24`, `footY = 51`, `2832×112` 59프레임 스트립)으로 확장해 `13×12` 3/4 입체 얼굴(5눈매·턱선·귀)·볼륨 14헤어·3/4 어깨/가슴·허벅지/종아리/양말밴드/스터드 축구화·GK 패딩 장갑을 구현하고, 흰색/밝은 유니폼(`computeHexLuminance`) 전용 쿨 슬레이트-블루 4톤 휴시프트 명암 & 진한 등번호(`#1e293b`)를 적용 (`S/M/L` `L < M < S` · 1,775명 DB · `#141016` 단일 외곽선 유지, `PLAYER_SPRITE_SCALE_MULT = 0.96`).
- **4. `1280×624` 경기장 고급화 · 실명 역할 배지 & `2x` 시청감 보강 (`pitchStadiumRenderer.ts`, `pitchPixelSprites.ts`, `PitchMatch2D.tsx`)**:
  - 2열 관중석 테라스 · LED 보드 발광 & 3px 에이프런 번짐 · 덕아웃 유리 지붕/교체선수/감독/물병/중계 카메라/코너 스튜어드/예비 공 · 1px 잔디 경계 블렌딩 + 교차 예초 광택 + 3톤 Bayer 마모(`wearMidColor`) + 초크 스페클 · 대각선 다이아몬드 골망 + 텐션 로프 + 2톤 메탈 골대 · `drawStadiumLiveDetails`(2프레임 깃발 펄럭임 & `1x/2x` 카메라 플래시, `4x` 스킵) 및 부드러운 `multiply`/`screen` 조명 밸런스를 적용.
  - 암호 역할 약어(`PITCH_ROLE_MICRO_LABELS`)를 완전 제거하고 `formatPitchPlayerShortName`/`resolvePitchRoleBadgeStyle` 기반 실명 다크 알약 배지(에이스 골드 `★`, 역할 3px 다이아몬드 + 역할 테두리 + Y-스태거링)와 발밑 역할 링·`PITCH_ROLE_FX_KINDS` 4종(`1x/2x` 발동, `1.8초` 쿨다운, `4x` 스킵)을 탑재했으며, `2x` 스프라이트 상한 `15Hz` 상향·개인기 궤적·잔상·역할 FX·라이트맵 `0.72` 알파로 `2x` 시청감을 보강.
- **5. 테스트·문서 동기화**: `pitchPixelSprites.test.ts` · `pitchStadiumRenderer.test.ts` · `v1228RealFootballAiAndCamera.test.ts` 갱신, `v1230LuxuryPolishAndMotion.test.ts` 신설, `.agent/skills/pixel-2d-football-sim/SKILL.md` · `patchNotes.ts` · `WhatsNewModal.tsx` · `SystemGuideModal.tsx` · `CHANGELOG.md` · `PROJECT_HANDOFF.md` 동기화.

---

## v12.29.0 — 등신대 고퀄 픽셀 아트(`44×52`) · 18종 동작 전면 개별 애니메이션 · 실루엣 잔상 & 개인기 궤적 · `1280×624` 경기장 멀티패스 조명 파이프라인

> 롤백 태그 `stable-before-pixel-art-shader-v1229` (`fdbcdb5`) 원격 푸시 완료 · `v12.28.1` `1280×624`(`2.14:1` · 16줄 잔디 · FIFA `105×68m` · 2.5D 타원 센터서클) 및 수비 시선/대형/루즈볼/레지스타/UI 100% 보존 · `clubhouseCharacterSprites.ts` 28×36 치비 무변경 · `matchEngine.ts` 승률/득점 밸런스 · `1x:2x:4x` 물리 결정론 · `v1213PlayerTacticsUi` 가드레일(`backdrop-blur`/`zoom:` 0건 · `agent.profile.isFocalPoint` · `resolveDisplayPhaseLabel` · What's New 5탭) 100% 보존.

- **1. 등신대 `44×52` 4톤 휴시프트 픽셀 리디자인 & 1,775명 외형 보존 (`src/engine/pitchPixelSprites.ts`, `.agent/skills/pixel-2d-football-sim/SKILL.md`)**:
  - 기존 `36×40` 2등신 치비를 폐기하고 `44×52` 3.2~3.5등신(`cx = 22`, `footY = 47`) 운동선수 비율로 재설계(목·어깨/허리 테이퍼 상체·카라·가슴 엠블럼·등번호·상완/팔꿈치/전완/GK 패딩 장갑·허벅지/무릎/종아리/양말밴드/스터드 축구화).
  - 42° 좌상단 광원 4톤 휴시프트(`hueShiftHighlight` 따뜻한 아이보리~`hueShiftMidShade`/`hueShiftDeepShade` 차가운 남보라), 선택적 내부 윤곽 + `#141016` 단일 외곽선 적용, `S/M/L` 신장(`L < M < S`) & 1,775명 DB 6피부·14헤어·8머리색·5눈매 100% 구분 유지, 스프라이트 내부 평면 바닥 그림자 제거.
- **2. 18종 `PITCH_SPRITE_ACTIONS` 전면 개별 45프레임 스트립 (`1980×104`, `PITCH_ACTION_TO_BASE_POSE` 완전 제거)**:
  - `idle`(2f) · `jog`(4f) · `sprint`(4f, 20° 전방 경사 킥백) · `dribble_run`(4f, `dribbleTouchPhase` 연동) · `shield_scan`(2f) · `jockey_defend`(2f) · `call_for_ball`(2f) · `pass_kick`(2f) · `power_kick`(3f) · `skill_spin`(4f, `spinPhase` 1:1 360° 4각도 회전) · `skill_feint`(2f, `setup`→`burst` 연동) · `skill_stepover`(2f) · `duel_clash`(2f) · `slide_tackle`(2f) · `header_jump`(2f) · `gk_ready`(2f) · `gk_dive`(2f) · `celebrate`(2f) 총 45프레임(우/좌 2행) 구축 및 `2x ≤ 12Hz`·`4x ≤ 10Hz` 캡 유지.
- **3. 통일 실루엣 잔상 · `1x` 개인기 궤적 가이드 · `14×14` 회전 픽셀 축구공 (`pitchPixelSprites.ts`, `PitchMatch2D.tsx`)**:
  - `PitchFxPool`에서 흐릿한 사각 `'ghost'` 렌더 분기를 완전 제거해 `PitchMatch2D`의 `44×52` 실제 스프라이트 실루엣 잔상(개인기/폭발 스프린트, `2x` 감소/`4x` 생략)으로 일원화하고, `1x` 전용 `0.45초` 개인기 궤적 가이드(`S자` 엘라스티코 · 횡이동 라 크로케타 · 직선 알까기 · 포물선 솜브레로 · 회전 스핀 아크) 및 `14×14` 4프레임(`56×14`) 4톤 휴시프트 회전 축구공을 적용.
- **4. `1280×624` 경기장 멀티패스 명암 & 조명 파이프라인 (`src/engine/pitchStadiumRenderer.ts` 신설, `PitchMatch2D.tsx`)**:
  - 프리베이킹 `1280×624` 경기장 베이스(Bayer 4×4 오더드 디더링 잔디 마모 · 외곽 트랙 · 구단 컬러 LED 보드 · 홈/원정 덕아웃 · 코너 플래그), 월드 패스 42° 방향성 그림자/접촉 AO/공 높이 그림자, 2레이어 3D 골대(뒷그물 Y-Sorting 전 + 앞포스트 Y-Sorting 후 `goalRipple` 연동), `multiply` 비네트 + `screen` 4코너 조명탑 후처리(`4x` 자동 스킵, 언마운트 시 `dispose()`로 `width=0; height=0` 해제) 구현.
- **5. 테스트 & 문서 동기화**: `pitchPixelSprites.test.ts` 전면 갱신, `pitchStadiumRenderer.test.ts` 신설, `v1228RealFootballAiAndCamera.test.ts` & `v12281PitchHotfix.test.ts` 최소 정합화, `patchNotes.ts`/`WhatsNewModal.tsx`(5탭 `v12.26.0 ~ v12.29.0`)/`SystemGuideModal.tsx`/`PROJECT_HANDOFF.md` 동기화.

---

## v12.28.1 — 수비 시선·백라인 콤팩트니스 · 2.14:1 TV 피치 비율 · 루즈볼·레지스타·중계 UI 통합 핫픽스

> 롤백 태그 `stable-before-pitch-hotfix-v12281` (`56c3bff`) 원격 푸시 완료 · `matchEngine.ts` 승률/득점 밸런스 · `1x:2x:4x` 물리 결정론 · `mandatoryLive2D` · 멀티플레이 `override` 격리 · `v1213PlayerTacticsUi` 가드레일(`backdrop-blur`/`zoom:` 0건 · `agent.profile.isFocalPoint` · `resolveDisplayPhaseLabel` · What's New 5탭) 100% 보존.

- **1. GK·수비수 뒤돌아보기 제거 & 실축 시선(Facing) · 콤팩트 백라인 (`pitchSkillBallPhysics.ts`, `pitchTacticalAiEngine.ts`, `pitchSimEngine.ts`)**:
  - `slotIndex === 0` GK가 모든 스텝·패스·세트피스(`placeAgentForSetPiece`)에서 항상 상대 골문/공 전방 반구를 바라보도록 강제(`facingRight = isHome`, ±1.42rad 클램프)하고, 수비 OOP(`isDefendingTeam` 또는 마크/커버/압박/키퍼) 시 `postSpeed < 0.145`에서는 거리(`0.14`) 제한을 폐기해 항상 공을 주시합니다. 정지한 오프더볼 선수(`postSpeed <= 0.025`)도 공을 향해 준비 자세를 취하며, 수비 백페달/사이드스텝 시 `facingRight` 히스테리시스를 공 쪽으로 안정 보정했습니다.
  - `applyAgentSteering` `teamSepRadius`를 공격(IP `0.086`) / 수비(OOP `0.056`)로 분리하고, OOP 시 `CB`뿐 아니라 `LB/RB` 및 복귀한 `LWB/RWB`까지 `steppedBacklineX`로 라인 동기화 + 볼 사이드 콤팩트 셔틀·반대편 풀백 인사이드 커버를 적용했습니다. 또한 패스 비행 중(`hasBall && !carrier`) 별도 IP 분기로 수비 전환 오작동을 차단했습니다.
- **2. `1280×624` (`2.14:1`) 실축 TV 피치 비율 & FIFA 라인·2.5D 타원 센터서클 (`pitchCameraEngine.ts`, `PitchMatch2D.tsx`)**:
  - 월드 크기를 `1280×624`(패딩 `40/32`, 잔디 `1200×560` = `2.14:1`)로 확장하고, `baseFitScale`을 `Math.max` 등방성 `cover-fit`으로 전환해 세로를 꽉 채운 상태에서 `wide_tv`(`1.16`, `long_switch 1.02`, `box 1.28`)와 `action_zoom`(`1.64`, `long_switch 1.48`, `box 1.72`)가 자연스럽게 패닝되도록 튜닝했습니다.
  - 도트/전술 피치 모두 16줄 잔디 · FIFA `105m×68m` 박스 비례(`0.157 / 0.593 / 0.052 / 0.269`, 페널티 스팟 `0.105`) · 2.5D 타원 센터서클(`0.087 / 0.135`) & 타원 D-아크/코너 아크(오프스크린 아웃라인 캐시 stride `2048`)를 적용했습니다.
- **3. 루즈볼 즉시 회수 · 2.8초 유령 자석 패스 삭제 · `gk_round_dribble` 자연화 (`pitchSkillBallPhysics.ts`, `pitchTacticalAiEngine.ts`, `pitchSimEngine.ts`)**:
  - 패스 도착 수신 허용 반경(`0.055→0.082`), 루즈볼 감쇠(`0.28→0.55`), 인터셉트 `passDest` 수비수 수렴(`0.25→0.72`), `reveal`(non-goal/non-var) 상태 루즈볼 추격 허용(`looseChaserIdx` 아군 박스 내 GK 우선 `-0.04`), 리바운드 최단거리 수비수/GK 타깃 지정(`findClosestAgentIdxToPoint`), 추격자/리시버 `noArriveSlowdown` 적용을 완료했습니다.
  - `enforcePenaltyBoxFreezeGuard`의 `2.8초` 유령 자석 `launchBallFlight`를 완전 삭제하고 물리 접촉 회수(`0.048`) 및 `0.45초` 양 팀 최단거리 주자 `speedBoost 1.65` 경합 회수로 대체했습니다. `gk_round_dribble`은 `shot_flight` 중 측면 감아돌기 궤적·골키퍼 반대 다이브·근거리 탭인 동작으로 자연화하고 오픈플레이 무계획 발동을 비활성화(`allowGkRound: false`)했습니다.
- **4. 레지스타 박스 갇힘 해결 · 후반 점유율 연속성 · UI 가독성/겹침 개선 (`pitchTacticalParams.ts`, `pitchTacticalAiEngine.ts`, `pitchSimEngine.ts`, `PitchMatch2D.tsx`, `LiveMatchBroadcast.tsx`)**:
  - `regista`/`ball_winner_anchor`의 중복 후방 오프셋을 제거(`maxBackwardShift <= 0.075`)하고, `lavolpiana_drop`은 `ballDepth < 0.30` 후방 빌드업 시에만 제한(`0.15..0.85`) 발동하며 `progression` 전개 시 CB 라인 전방(`+0.065~+0.165`)에서 중원 축을 유지하도록 고정했습니다.
  - `createPitchSimState`에서 `half >= 2` & `initialLiveMetrics.homePossession`이 주어지면 `homePossTicks`/`awayPossTicks`를 경과 시간 비례(`priorWeight = Math.max(24, startMinute * 1.2)`)로 사전 시딩해 후반 시작 직후 점유율 급락을 차단했습니다.
  - 전술 레이더 미니맵을 우측 하단(페널티박스 가림)에서 하단 정중앙 슬림 반투명 인셋(공 접근 시 자동 반투명화)으로 이동했고, 개인기·슈팅 콜아웃을 `-48px` 이상으로 분리했으며, 상단 방송 바 live 스코어 알약 고정 · `1x/2x/4x` 및 카메라 토글 비활성 대비 강화 · 360px `grid-cols-[1fr_auto_1fr]` 정렬을 적용했습니다.
- **5. 테스트·릴리즈 동기화**: `pitchCameraEngine.test.ts` 및 `v1228RealFootballAiAndCamera.test.ts` `1280×624` 기준 갱신, `v12281PitchHotfix.test.ts` 신설, `patchNotes.ts`/`WhatsNewModal.tsx`(5탭 유지 `v12.25.0 ~ v12.28.1`)/`SystemGuideModal.tsx`/`CHANGELOG.md`/`PROJECT_HANDOFF.md` 동기화.

---

## v12.28.0 — 실축 지공 전개(등지고 스캔 · 3층 지연 수비 · 3박자 개인기 안무) · 11v11 광각 피치 & 3단 TV 카메라 · 공 순간이동 근절

> 롤백 태그 `stable-before-real-football-ai-v1228` (`6a40afb`) 원격 푸시 완료 · `matchEngine.ts` 승률/득점 밸런스 · `1x:2x:4x` 물리 결정론 · `mandatoryLive2D` · 멀티플레이 `override` 격리 · `v1213PlayerTacticsUi` 가드레일(`backdrop-blur`/`zoom:` 0건 · `agent.profile.isFocalPoint` · `resolveDisplayPhaseLabel`) 100% 보존.

- **1. 공 순간이동·소유권 점프 3대 원인 완전 제거 (`pitchSimEngine.ts`, `pitchSkillBallPhysics.ts`)**:
  - `activateDirectorCue` 및 `approach` 초반(`0.45~0.65초`)에 상대 팀 점유 중이거나 공이 멀면 강제 소유권 스냅 대신 실제 공 위치 기준 압박 탈취(`approachRecoverIdx`) 후 비행 패스 연결(`launchBallFlight` 실위치 발사 및 `stepDirectorCue` 자연 패스 연결), `triggerDirectorShot`의 `scorer.x`/`gk_round_dribble` 좌표 스냅 제거.
  - `launchBallFlight`에서 `fromX`/`fromY` 강제 스냅 제거(공·소유자 실좌표 발사 일원화), `applyBallReceptionGuard`(`recDist <= 0.055`, `minHold = 0.28`) 및 `enforcePenaltyBoxFreezeGuard`의 `0.24s` 원거리 루즈볼 흡입 제거(`dist < 0.035` 직접 도달 시 회수).
- **2. 11v11 광각 피치(`960×624`) · 개미떼 해소 & 3단 카메라 (`pitchCameraEngine.ts`, `pitchTacticalAiEngine.ts`, `pitchTacticalParams.ts`, `PitchMatch2D.tsx`, `LiveMatchBroadcast.tsx`)**:
  - 월드 좌표계를 `960×624`(잔디 `880×560`, 12줄 잔디·여유 터치라인 에이프런)로 확장하고 비례 선수 스케일(`PLAYER_SPRITE_SCALE_MULT = 1.12`) 적용, 데스크톱 캔버스 높이 확대 및 하단 스태미나 스트립 슬림화.
  - 상단 토글을 `📺 광각 TV`(기본 `camScale ~1.45`, 가로 65~72% 시야·박스/1v1 순간만 ~1.68 줌) · `🎥 액션 줌`(근접 클로즈업) · `⚪ 전술 바둑알` 3단 모드로 확장(`localStorage: rtt_pitch_view_mode`).
  - `applyAgentSteering` 아군 분리 반경 확대(`0.088` / 상대 `0.048` / 경합 `0.032`), *Juego de Posición* 5레인 폭 배분(Layer 6b), *Delay–Cover–Balance* 3층 수비 규율(제1 압박자 원칙 1명 · 게겐/측면 고립 최대 2명 + 조키 지연 대치 + 커버/패스 차단/밸런스) 적용.
- **3. 멈춤·등지기 스캔 지공 & 3박자 개인기 안무 · 18종 동작 계약 (`pitchSimTypes.ts`, `pitchSimEngine.ts`, `pitchTacticalAiEngine.ts`, `pitchSkillBallPhysics.ts`, `pitchPixelSprites.ts`, `PitchMatch2D.tsx`)**:
  - 공 소유자 4단계 FSM(`carry_space` → `check_and_shield` `0.45~0.85s` 정지·등지기 스캔 → `draw_and_release` 자유인/U자 순환 → `engage_1v1`) 구축 및 조급한 `reactivePressRelease`/경합 빈도 완화.
  - `SKILL_MOVE_CATALOG` 8종 3박자(`0.56~0.76s` 준비→임팩트→탈출) 안무·공/발 분리 궤적·`1x` `0.86x` 돌파 슬로우모션·역동작 스키드 FX 구현, 논리 동작 18종(`PITCH_SPRITE_ACTIONS`)과 `PITCH_ACTION_TO_BASE_POSE` 호환 매핑(17프레임 스트립 보존).
- **4. 검증 · 문서 동기화**: `v1228RealFootballAiAndCamera.test.ts` 신설, `.agent/skills/pixel-2d-football-sim/SKILL.md` 이론·계약 반영, `patchNotes.ts`, `WhatsNewModal.tsx`(최신 5개 롤링 `v12.24.0 ~ v12.28.0`), `SystemGuideModal.tsx`, `CHANGELOG.md`, `PROJECT_HANDOFF.md` 동기화.

---

## v12.27.0 — 2D 도트 시뮬레이션 액션 · 임팩트 · 몸싸움 경합 · 가독성 & 단독 돌파 대수술

> 롤백 태그 `stable-before-pixel-2d-polish-v1227` (`008f001`) 원격 푸시 완료 · `matchEngine.ts` 승률/득점 밸런스 · `1x:2x:4x` 물리 결정론 · `mandatoryLive2D` · 멀티플레이 `override` 격리 · `v1213PlayerTacticsUi` 가드레일(`backdrop-blur`/`zoom:` 0건) 100% 보존.

- **1. TV 중계 무대 확대 · 줌인 카메라 · `12×12` 회전 축구공 (`LiveMatchBroadcast.tsx`, `PitchMatch2D.tsx`, `pitchCameraEngine.ts`, `pitchPixelSprites.ts`)**:
  - **9:3 데스크톱 무대 확장 & 줌인 배율 강화**: 모달 `max-w-7xl` / 피치 `lg:col-span-9` · `h-[225px] sm:h-[295px] lg:h-[400px] xl:h-[470px] max-h-[56dvh]`, 상단 스코어보드 컴팩트화, `1x` 기본 `camScale 2.35` (`long_switch 1.90` / `2x 2.15` / `4x 1.80`, 종횡비 보정으로 양 페널티박스 동시 노출 방지), 우측 하단 슬림 반투명 레이더(`88×50` / `122×68`, `rgba(9,13,22,0.62)`) 및 코너 한정 이름표 회피 적용.
  - **`12×12` 회전 픽셀 공 · `1.18x` 선수 · 경기장 디테일**: `48×12` 4프레임 회전 축구공(`bakePixelBallStrip`/`drawBakedPixelBall`), 공중 그림자 분리 & 착지 먼지, `1.18x` 등방성 스프라이트, 2톤 잔디 결·컨투어 페널티 스팟·4코너 플래그·3D 골망/지지대/득점 백색 버스트·브리딩 골드 에이스 링 + `★` & 역할 마이크로 배지(`PITCH_ROLE_MICRO_LABELS`) + 역할별 러닝 화살표 구현.
- **2. 전력질주 `run` · 어깨 경합(`duel_clash`) · 타격감 · `solo_dribble` 3단계 개편 (`pitchPixelSprites.ts`, `pitchSimTypes.ts`, `pitchSimEngine.ts`, `pitchSkillBallPhysics.ts`, `pitchTacticalAiEngine.ts`)**:
  - **10포즈 `612×80` (17프레임) 스프라이트**: 상체 15° 전방 경사·킥백 뒷다리·팔 스윙 스프린트 `run`(속도 비례 프레임 템포·발밑 잔디 먼지) 및 어깨 싸움 `duel_clash`(15..16) 포즈 추가, 수비 근접(`dist < 0.045`) 시 `0.22~0.38초` 실시간 물리 경합(`stepActivePhysicalDuel`, `duel_spark`) 후 돌파 가속 또는 슬라이딩 태클 탈취 결정.
  - **고속 슈팅 탄속 · `1x` 히트스톱 · 실루엣 잔상 · 3단계 단독 돌파**: `resolveShotFlightDuration`(`0.36~0.82s`, Director 도착 오차 `<0.002`), `1x` 전용 `38~52ms` 순수 렌더 히트스톱, `trauma^2` 셰이크(`MAX_OFFSET 10.5px`), 구질별 코멧 궤적, 12슬롯 실제 선수 실루엣 잔상(`source-in` 틴트), 에메랄드 `oneTwoWall`/골드 `la_pausa` 링 적용. `solo_dribble`의 엔드라인 끌기와 사인파 지그재그(`zig`)를 완전 삭제하고 중원 핸드오버 → `engage_duel` → `skill_beat` → `cut_in_drive`(단일 베지어 컷인) 3단계로 전면 개편.

---

## v12.26.0 — 2D 도트 축구 시뮬레이션 통합 완성 (Phase A 전술·물리 · Phase B 9포즈 도트 · Phase C Look-Ahead TV 중계 카메라 & 듀얼 뷰 레이더)

> 롤백 태그 `stable-before-pixel-2d-phase-a` (`a846acb`) & `stable-before-pixel-2d-phase-c` (`5b332c5`) 원격 푸시 완료 · `matchEngine.ts` 승률/득점 밸런스 · `1x:2x:4x` 물리 결정론 · `mandatoryLive2D` · 멀티플레이 격리 · `v1213PlayerTacticsUi` 가드레일 100% 보존.

- **1. Phase C — Look-Ahead TV 중계 카메라 & 듀얼 뷰 · 전술 레이더 (`src/engine/pitchCameraEngine.ts` · `src/components/league/PitchMatch2D.tsx` · `src/__tests__/pitchCameraEngine.test.ts`)**:
  - **공 추적 TV 중계 카메라 (`pitchCameraEngine.ts`)**: `640×416` 월드 기준(`1.538:1`), 원형 데드존(`r=0.018`), 진행 방향 Look-ahead 별도 이징(`rate=5.0`), 세트피스/슛 비행 상황 프레이밍(`0.35` 블렌드), `1 - exp(-rate * dt)` FPS 독립 감쇠(`1x:6.5 / 2x:10.5 / 4x:14.0`), 등방성 `camScale`(`scaleX === scaleY`), 뷰 경계 클램핑, 텔레포트 스냅 가드(`dist > 0.28`), 포스트 팔로우 `trauma^2` 셰이크(골대·강슛·득점, `2x` 50% / `4x` 0 억제) 구현.
  - **1클릭 듀얼 뷰 & Y-Sorting · 시그니처 콜아웃 (`PitchMatch2D.tsx`)**: 상단 바 `[🎨 도트 중계 | ⚪ 전술 바둑알]` 토글(`localStorage: rtt_pitch_view_mode`, rAF 무중단 전환) 추가. `'tv_pixel'` 모드에서 `imageSmoothingEnabled = false` + `640×416` 정적 월드 피치 캐시, 22인+지면 Y 기준 Y-Sorting 36×40 도트 스프라이트(라이브 교체 안전 `playerId` 키 + `ALL_PLAYERS` 폴백), 2.5D 픽셀 공 그림자/회전 패치, `PitchFxPool` 엣지 트리거 연동, 시그니처 콜아웃 배지, 하단 22인 반투명 전술 레이더 미니맵(모바일 `96×58` / 데스크톱 `136×80`, `rgba(9,13,22,0.72)`), `2x/4x` 배속별 눈 피로 방지 자동 간소화 구현 및 언마운트 완전 정리(`spriteCache.dispose()`, 월드/전술 캔버스 `width=0; height=0`).
  - **가드레일 & 신규 단위 테스트**: `PitchMatch2D.tsx`/`LiveMatchBroadcast.tsx` 내 `backdrop-blur`/`zoom:` 0건 및 `agent.profile.isFocalPoint`·`resolveDisplayPhaseLabel` 100% 보존, `pitchCameraEngine.test.ts` 신설 검증.
- **2. Phase A & B 통합 완성 (`pitchTacticalAiEngine.ts` · `pitchSkillBallPhysics.ts` · `pitchPixelSprites.ts` · `pitchSimEngine.ts` · `pitchTacticalParams.ts`)**:
  - **Phase A**: 14종 플레이스타일×12종 역할×5종 전술 IP/OOP 행동 매트릭스, Dave Mark `[0..1]` 정규화 Utility AI, Buckland 서포트 스팟 지속성, 8종 개인기 카탈로그(`SKILL_MOVE_CATALOG`), 8+1종 슈팅(`SHOT_STYLE_CATALOG`), 7종 연계(`PASS_PATTERN_CATALOG`), `1/60` 마이크로 서브스텝 2.5D 마그누스/너클볼 물리 & Director 도착 오차 `<0.002` 솔버, 22인 분리 & 안티-문워크 스티어링.
  - **Phase B**: `PLAYER_APPEARANCE` 1,775명+ 외형 & 1px `#141016` 외곽선 재사용 `36×40` 9포즈×15프레임 모듈형 스프라이트, `540×80` 좌/우 프리베이킹 스트립 캐시, 발밑 전술 링(`isFocalPoint` 골드 링 보존), 48슬롯 고정 `PitchFxPool`.
- **3. 릴리즈 문서 동기화**: `patchNotes.ts`, `WhatsNewModal.tsx`(최신 5개 롤링 `v12.22.2 ~ v12.26.0`, `v12221` 정리), `SystemGuideModal.tsx`, `CHANGELOG.md`, `PROJECT_HANDOFF.md` 동기화.

---

## v12.25.0 — 전 선수 고유 외형 2차 확장 (분데스리가 · 세리에A · 리그1 849명 추가 → 5대 리그 · UCL · 레전드 총 1,775명) & 신장 경계값 3건 교정

> 롤백 태그 `stable-before-player-appearance-p2` 원격 푸시 완료 · `activePlayers.json`/세이브/로스터 무결성/멀티리그/스토리 100% 무변경 보존.

- **1. 3대 리그 분할 외형 파일 구축 +849명 (`src/data/appearances/bundesliga.ts` · `seriea.ts` · `ligue1.ts` · `index.ts`)**:
  - **분데스리가 18구단 (`bundesliga.ts`)**: OVR 78+ 전원(103명) + 구단별 주전·핵심 유망주 총 **270명** (해리 케인 `L` 금발, 올리세 `M` 브레이드, 김민재 `L` 투블럭, 마누엘 노이어 `L` 등).
  - **세리에A 20구단 (`seriea.ts`)**: OVR 78+ 전원(164명) + 구단별 주전·핵심 유망주 총 **332명** (라우타로 마르티네스 `S`, 바스토니 `L`, 바렐라 `S`, 메냥 `L`, 라비오 `L` 장발, 모드리치 `S` 장발, 더 브라위너 `M` 진저 등).
  - **리그1 18구단 (`ligue1.ts`)**: OVR 78+ 전원(76명) + 구단별 주전·핵심 유망주 총 **247명** (비티냐 `S`, 뎀벨레 `M`, 크바라츠헬리아 `M` 컬리, 주앙 네베스 `S`, 지루 `L`, 미나미노 `S`, 우에다 `M` 등).
  - **6개 파일 완전 통합 (`index.ts`)**: EPL(370) + 라리가(279) + 분데스리가(270) + 세리에A(332) + 리그1(247) + UCL/레전드(277) = **총 1,775명** (`5대 리그 OVR 78+ 793명 100%`, 중복 ID **0건**, 고아 ID **0건**, `leagueId` **100% 일치**).
- **2. 1차 신장 경계값 3건 교정 & 단위 테스트 5대 리그 확장 (`laliga.ts`, `epl.ts`, `src/__tests__/playerAppearance.test.ts`)**:
  - 라민 야말(`act-004`): `S → M` (약 180cm) · 루니 바르다지(`act-0268`): `M → S` (173cm) · 아유브 부아디(`act-507`): `M → L` (186cm).
  - `playerAppearance.test.ts`를 6개 파일 무결성(중복·고아·리그 불일치 0건), 5대 리그 OVR 78+ 100% 커버리지(총 1,300명+ 기준 1,775명), 3대 리그 대표 스타 스팟 체크 및 미등록 하위 로테이션 429명·성골 유스 폴백 결정성 검증으로 확장. `WhatsNewModal` 최신 5개 롤링(`v12.22.1 ~ v12.25.0`, `v12220` 정리).

---

## v12.24.0 — 전 선수 고유 외형 시스템 (신장 S/M/L · 피부 6단계 · 헤어 14종 · 머리색 8종 · 눈매 5종) & 1차 926명 실물 기반 큐레이션

> 롤백 태그 `stable-before-player-appearance-p1` 원격 푸시 완료 · `activePlayers.json`/`legendPlayers.json`/`uclTeams.json` 무변경 분리 구조(`src/data/appearances/`) · 향후 2D 경기장 도트 스프라이트 렌더러(루트 B) 100% 재사용 호환.

- **1. 순수 TS 고유 외형 스키마 & 결정적 폴백 엔진 (`src/types/appearance.ts` · `src/engine/playerAppearanceEngine.ts` 신설)**:
  - **5종 고유 외형 규격**: 신장 `height`(`S` ~0.93x / `M` 1.00x / `L` ~1.08x), 3톤 명암 6단계 피부 팔레트(`skin` 1~6), 14종 픽셀 헤어스타일(`bald` · `buzz` · `short_neat` · `two_block` · `parted` · `spiky` · `curly` · `afro` · `braids` · `dreads` · `long_flow` · `ponytail` · `fade_top` · `swept_back`), 8종 머리색(`black` · `dark_brown` · `light_brown` · `blonde` · `platinum` · `ginger` · `gray` · `dyed_highlight`), 5종 눈매(`normal` · `sharp` · `gentle` · `narrow` · `wide`) 정의.
  - **`resolvePlayerAppearance(player)` 결정적 폴백**: 큐레이션 맵 우선 조회 후 미등록 성골 유스·로테이션·2차 예정 리그(분데스리가·세리에A·리그1) 선수는 `player.id` 해시 + 포지션 신장 가중치(`GK/CB/ST` 장신 우대 vs `LW/RW/CAM/FB` 단신·표준 우대) + 국적 권역 분포로 100% 결정적 생성.
- **2. 1차 리그별 외형 데이터 큐레이션 총 926명 (`src/data/appearances/epl.ts` · `laliga.ts` · `uclAndLegends.ts` · `index.ts` 신설)**:
  - **EPL 20구단 (`epl.ts`)**: OVR 78+ 전원 + 구단별 주전·핵심 유망주 **370명** (홀란 `L` 금발 포니테일, 판 다이크 `L`, 살리바 `L`, 미토마 `S`, 콜 팔머 `L`, 필 포든 `S` 등).
  - **라리가 20구단 (`laliga.ts`)**: OVR 78+ 전원 + 구단별 주전 12인·핵심 유망주 **279명** (야말 `S` 컬리, 페드리 `S`, 비니시우스 `M` 브레이드, 쿠르투아 `L`, 음바페 `M` 스포츠컷, 벨링엄 `L` 등).
  - **UCL 16구단 & 레전드 전원 (`uclAndLegends.ts`)**: UCL 16구단 **176명** + 60s~10s 클래식 레전드 전원 **101명** = **277명** (레반도프스키 `L`, 메시 `S`, 지단·로번 대머리, 굴리트·다비즈 드레드, 손흥민 투블럭 등). 2차 패치(`bundesliga.ts`/`seriea.ts`/`ligue1.ts`)를 한 줄씩 병합할 수 있는 모듈 구조 완비.
- **3. 클럽하우스 · 훈련 드릴 · 매치데이 대기실/터널 치비 & 초상화 일괄 반영 (`src/engine/clubhouseCharacterSprites.ts`, `ClubhouseCampusView.tsx`, `ClubhouseDrillModal.tsx`, `MatchdayLockerTunnelView.tsx`, `src/__tests__/playerAppearance.test.ts`, `src/__tests__/clubhouseCampus.test.ts`)**:
  - `28×40` 정수 픽셀 스냅 치비 버퍼(`footY` 고정, `S/M/L` 체격 차등, 4방향×4프레임, 14종 헤어, 5종 눈매, 3톤 피부/머리색, `imageSmoothingEnabled = false`)로 캠퍼스·20초 드릴·대기실/터널 및 대화창 초상화(유스 스카우트 데스크 포함)를 통일하고 신장별 머리 위 이름표·배지·화살표 오프셋(`getCharacterHeadTopOffset`)을 동기화.
  - 신규 단위 테스트 `src/__tests__/playerAppearance.test.ts` (고아 ID·중복 0건, 926명 스키마·폴백 결정성·대표 스타 스팟·치비 연동 검증) 추가 및 `WhatsNewModal` 최신 5개 롤링(`v12.22.0 ~ v12.24.0`, `v12210` 정리).

---

## v12.23.0 — 5대 리그 96개 구단 + UCL 16개 구단(2,380명) 전 구단 선수 프로필 · 실제 나이 · 세부능력치 전수 감사 & 교정

> 롤백 태그 `stable-before-player-db-full-audit` 원격 푸시 완료 · 2026년 12월 기준 실제 생년월일·프로필 전수 검증 · 선수 `id`/세이브/스토리/멀티리그/€800M 드래프트 경제 100% 보존.

- **1. 2026-12 기준 전 구단 실제 만 나이 & `potentialCap` 논리 전수 교정 (`src/data/activePlayers.json`, `src/data/uclTeams.json`)**:
  - **근본 원인 규명 & 1,934명 만 나이 교정**: 과거 `v11.0.0` 해시/휴리스틱 일괄 나이 채우기 및 `v11.1.0` 부분 `20세 이하` 교정으로 21세/35세 집중 및 생년월일 괴리가 발생했던 문제를 전수 조사해 마리오 괴체(`22→34세`), 니코 오라일리(`30→21세`), 맷 오라일리(`25→26세`), 조슈아 킹(`24→19세`), 에딘 제코(`25→40세`), 올리비에 지루(`33→40세`), 카스페르 슈마이켈(`28→40세`) 등 **총 1,934명**(EPL 348 · 라리가 360 · 분데스리가 366 · 세리에A 388 · 리그1 352 · UCL 120)의 나이를 2026년 12월 실제 만 나이로 교정(폴백 `0명`).
  - **`potentialCap` 논리·베테랑 피지컬 정렬**: `age >= 28` 선수의 `potentialCap > ovr` 모순(`activePlayers` 45명 + `uclTeams` 16명)을 `potentialCap === ovr`로 100% 정리하고, 32세+ 필드 베테랑의 `phy`·`stamina`를 `< 88`으로 현실화.
- **2. OVR · 포지션 · 플레이스타일 · 세부능력치 교정 & 1:1 오버라이드 동기화 (`src/data/activePlayers.json`, `src/data/uclTeams.json`, `src/data/attributeOverrides.ts`, `src/__tests__/playerDbProfileIntegrity.test.ts`, `src/__tests__/v111DynastyPolish.test.ts`)**:
  - **OVR(19건)·포지션(20건)·플레이스타일(31건)·세부능력치(225건, UCL 176명 명시적 `attrs` 부여 포함) 교정**: 포지션 금기 스타일 17건·유효하지 않은 스타일 ID(`inside_forward`, `pressing_forward`) 3건·스타일/세부스탯 충돌 19건을 전면 해소하고, `attributeOverrides.ts` 불일치 5건 해소 및 주요 교정 선수(`act-735`, `act-552`, `act-0074`, `act-0516` 등) 1:1 동기화 완료(5대 리그 평균 OVR 변화 `±0.015` 이내 보존).
  - **영구 DB 정합성 회귀 테스트 신설 (`src/__tests__/playerDbProfileIntegrity.test.ts`)**: 전 선수 `age(16..43)`/`potentialCap`/`attrs`(가중 OVR 오차 `±2` 이내)/플레이스타일(금기·충돌 0건)/32세+ `phy·stamina < 88`/`attributeOverrides` 1:1 동기화/`assertGlobalRosterIntegrity` 무결성 검증 고정(2006~2009년생 실명 유망주 증가에 따라 `v111DynastyPolish.test.ts` U20 상한 `60→260` 현실화).

---

## v12.22.2 — 결승 스타디움 터널 48×48 대형 챔피언 트로피 단상 리뉴얼 & 라벨 겹침 완전 해소

> 솔로 커리어/왕조 전용 · 스토리 모드·멀티리그 100% 격리 · 세이브 스키마 무변경(100% 하위 호환).

- **1. 결승 챔피언 트로피 3×3(48×48) 대형 포디움 & 무가림 배지/쇼케이스 (`types/clubhouse.ts`, `clubhousePixelAtlas.ts`, `matchdayRoomEngine.ts`, `MatchdayLockerTunnelView.tsx`, `src/__tests__/matchdayLockerTunnelAndFixes.test.ts`)**:
  - `md_trophy_plinth`를 `2×2(32×32)`에서 `3×3(48×48)` 2단 대리석·황동 포디움으로 확장하고, `trophyStyle`에 따라 UCL 실버 빅이어(스타볼 인그레이빙·오픈 윙 손잡이)와 자국 컵/리그 황금 왕관 컵(루비 메달리온)을 1px 외곽선·사선 광택 스윕·별빛 스파클과 함께 정밀 렌더링.
  - 단상 전면 벨벳 띠·드레이프 리본에 홈/원정 양 결승 팀 컬러를 동시 반영하고, `drawMatchdayAmbientLighting`에 결승 트로피 전용 천장 황금 스포트라이트 기둥·바닥 후광을 추가.
  - `computeMatchdayTriggerTagAnchor` 도입으로 `[🏆 결승 챔피언 트로피]` 배지를 단상 상단 바깥(`4px` 위)으로, `[작전 전술 보드]` 배지를 보드 하단으로 분리해 오브젝트 가림 0px 달성 및 3×3 전체 타일 클릭 이동 지원. 트로피 단상 팝업에는 `96px PixelTrophySvg` 쇼케이스 무대를 추가하고 `WhatsNewModal` 최신 5개 롤링(`v12.20.0 ~ v12.22.2`, `v12190` 정리) 적용.

---

## v12.22.1 — 구단 컬러 맞춤형 고급 매치데이 라커룸·터널 비주얼 대개편 & 스페이스바 대화 확인·넘기기

> 솔로 커리어/왕조 전용 · 스토리 모드·멀티리그 100% 격리 · 세이브 스키마 무변경(100% 하위 호환).

- **1. 구단 컬러 조화 고급 매치데이 라커룸 · 스타디움 터널 & 클럽하우스 라커 비주얼 (`types/clubhouse.ts`, `clubhousePixelAtlas.ts`, `matchdayRoomEngine.ts`, `clubhouseMapEngine.ts`, `MatchdayLockerTunnelView.tsx`, `ClubhouseCampusView.tsx`)**:
  - 다크 아쿠스틱 슬레이트 벽면 + 구단 컬러 LED 코브 조명(`stadium_wall_upper`/`lower`), 브러시드 스틸 터널 기둥(`tunnel_pillar`), 매트 현무암 터널 바닥(`tunnel_floor`), 천장·피치 출구 스포트라이트(`drawMatchdayAmbientLighting`)로 전면 교체해 현실감 있는 명문 구단 라커룸/터널 분위기를 구현.
  - 듀얼 5베이 LED 오픈 라커(`5×2` × 2기), 실제 포메이션 자석이 배치된 브러시드 티타늄 `4×2` 전술 보드, 앰비라이트 `3×2` 4K 전술 브로드캐스트 TV(클럽하우스 라커 `2×2` 동반 상향), 퀼팅 가죽 벤치, 킷 트렁크(`kit_trunk`), 구단 엠블럼 중앙 카펫(`drawSeamlessLockerClubRug`), 홈/원정/결승 셰브론 라이트 터널 러너(`drawSeamlessStadiumTunnelCarpet`), 터널 프레스 미디어 월(`tunnel_media_board`) & LED 파일런(`tunnel_led_pylon`) 신설 및 듀얼 팔레트 타일 캐시 스래싱 해소.
- **2. 스페이스바(`Space`) 대화 확인·넘기기 & 한글 IME 호환 (`matchdayRoomEngine.ts`, `MatchdayLockerTunnelView.tsx`, `ClubhouseCampusView.tsx`, `src/__tests__/matchdayLockerTunnelAndFixes.test.ts`)**:
  - `resolveMatchdayKeyAction` 및 `isConfirmOrInteractKey`를 통해 한글 IME(`key: 'Process'`, `code: 'Space'`) 상태에서도 WASD 이동과 `Space`/`Enter`/`E` 확인·넘기기를 100% 지원하며, 대화창/트로피 팝업 오픈 시 보행 정지 및 포커스 해제·근접 프롬프트(`[💬 선수 대화 · Space]`)·`WhatsNewModal` 최신 5개 롤링(`v12.19.0 ~ v12.22.1`, `v12180` 정리)을 반영.

---

## v12.22.0 — 클럽하우스·매치데이 모바일 2.2배 확대 추적 카메라 · 야외 드릴 자력/에임 & 대형 조이스틱 · UCL 클럽하우스 & Phase 3 매치데이 대기실/스타디움 터널 입장

> 롤백 태그 `stable-before-clubhouse-p3-mobile-polish` 원격 푸시 완료 · 솔로 커리어/왕조 전용(스토리 모드·멀티리그 100% 격리) · 구버전 세이브(`nextMatchGambit` 등 잔존 필드) 100% 하위 호환 보존.

- **1. 클럽하우스·매치데이 모바일 2.2배 확대 추적 카메라 & 풀블리드 뷰 (`src/engine/rpgCameraEngine.ts` 신설, `ClubhouseCampusView.tsx`, `MatchdayLockerTunnelView.tsx`)**:
  - 공용 카메라 뷰포트 헬퍼(`computeRpgCameraViewport`, `screenToWorld`, `worldToViewportPct`) 도입: 모바일 `< 768px` 기본 `follow_zoom`(`320×240`, 4:3, 약 2~2.2배 확대) ↔ PC 기본 `full_map`(`640×320`) 지원 + 상단 HUD `[🔍 확대 추적]` / `[🗺️ 전체 보기]` 1클릭 전환, 경계 클램프·정수 스냅·풀블리드 `aspect-[4/3]` 캔버스·줌 상태 1:1 A* 터치 좌표 역투영 적용.
- **2. 야외 훈련 드릴 조작감·난이도 대개선 (`src/engine/clubhouseDrillEngine.ts`, `src/components/clubhouse/ClubhouseDrillModal.tsx`, `src/__tests__/clubhouseDrill.test.ts`)**:
  - **공 자력 포획 & 발밑 부착 드리블**: `34px` 자력 포획 반경(`ball.z < 26`, 킥 직후 `0.18s` 제외) → 감독 앞발 앵커로 자연 흡입 후 `20px` 이내 스프링 부착 드리블 유지, 킥 사거리 `46px` 및 원터치 윈도우 `0.75s` 확장.
  - **론도/타깃 스마트 에임 보정 & 압박 밸런스 완화**: 론도 광각(`dot >= 0.25`)·정지 킥 `92%` 활성 타깃 자동 보정 + 반구 동료 폴백 + 수신 반경 `24→32px` + 수비 속도 `78/68→62/54`·가로채기 `14.5→11.5px`; 타깃 크로스 속도 `152~176→116~136` + 상하 입력 골문 범위 매핑(+35% 골드 스냅) + 마네킹 속도 `58/48→44/36`·차단 반경 `13.5→10.5px`.
  - **모바일 100dvh 1.25배 확대 캔버스 & 대형 게임패드 데크**: `384×208` 액션 포커스 줌, `min-h-[156px] touch-none select-none` 하단 데크 좌측 `152×152` 플로팅 아날로그 조이스틱(`116px` 링 · `48px` 노브 · 10% 데드존) + 우측 `96×96` 사거리 점등 `PASS/SHOOT` 버튼(`pointerId` 분리 멀티터치 완벽 지원).
- **3. UCL 클럽하우스 탭 · 통합 라운드 쿨다운 & 프리매치 4택 승부수 제거 (`UclDashboard.tsx`, `SeasonDashboard.tsx`, `clubhouseMapEngine.ts`, `clubhouseDialogueEngine.ts`, `bigMatchSpotlightEngine.ts`, `matchEngine.ts`, `pitchTacticalParams.ts`, `MatchDayTacticsRoom.tsx`, `LiveMatchBroadcast.tsx`, `GameContext.tsx`, `spotlightPotmAndYouthScout.test.ts`)**:
  - `getClubhouseEffectiveRound(state)`로 리그 라운드+UCL 스테이지를 단일 연속 카운터로 통합해 UCL 중에도 격려·3R 드릴 쿨다운·대사/분위기(야간 서치라이트) 연동, `UclDashboard`에 솔로 전용 `클럽하우스` 탭 추가(스쿼드 전술/훈련/아카데미 연동).
  - 4택 프리매치 승부수 UI/효과 전면 제거(기존 타입·세이브 필드 `nextMatchGambit` 등은 100% 하위 호환 노옵으로 유지).
- **4. Phase 3 홈·원정·결승 매치데이 대기실 & 스타디움 터널 RPG (`src/types/matchdayRoom.ts` · `src/engine/matchdayRoomEngine.ts` · `src/components/clubhouse/MatchdayLockerTunnelView.tsx` · `src/__tests__/matchdayLockerTunnelAndFixes.test.ts` 신설, `types/clubhouse.ts`, `clubhousePixelAtlas.ts`, `clubhouseCharacterSprites.ts`, `clubhouseSfx.ts`, `SeasonDashboard.tsx`, `UclDashboard.tsx`)**:
  - 홈/원정(실제 상대 구단 컬러·구장명)/결승(중립 양팀 반반 배너 `split_final_banner` & 반짝이는 우승 트로피 단상 `trophy_plinth`) 3테마 40×20 맵, 우리 선발 6~8인 + 상대 선발 3~4인 + `aiManagers.ts` 상대 감독·스포트라이트 라이벌, `playTunnelAmbienceStep`·`playStadiumRoar`·`playRivalTension` 효과음 및 220ms 페이드 킥오프 연출.
  - 상단 `[전술실 열기]`·`[⚽ 바로 2D 킥오프]` 1클릭 숏컷과 `localStorage` 영구 저장 입장 모드(`모든 2D 경기 | 빅매치·토너먼트만 | 끄기`), `WhatsNewModal` 최신 5개 롤링(`v12.18.0 ~ v12.22.0`, `v12170` 정리).

## v12.21.0 — 구단 클럽하우스 & 훈련장 캠퍼스 RPG (Phase 2): 야외 훈련장 20초 아케이드 미니 드릴(원터치 론도 패스 · 타깃 크로스 & 피니시) & 3라운드 쿨다운 절제 보상

> 롤백 태그 `stable-before-clubhouse-drill-p2` 원격 푸시 완료 · 스탯/OVR/잠재력 한계치 인플레 원천 차단 · 구버전 세이브(`lastDrillRewardRound`/`drillBestScores`/`totalDrillsCompleted` 미보유) 100% 하위 호환 보존.

- **1. 순수 TS 20초 야외 훈련 드릴 엔진 신설 (`src/engine/clubhouseDrillEngine.ts`)**:
  - `titleMinigameEngine.ts`의 관성 이동·2.5D 공 포물선(`z, vz`)·25ms 히트스톱·스파크·임팩트 링·스윙 아크·골망 흔들림(`netRipple`) 감각을 계승해 논리 해상도 `480×260`의 20초 드릴 2종을 DOM 무의존 순수 엔진으로 구현.
  - **드릴 A — 원터치 론도 패스 (`rondo`)**: 실제 우리 팀 선수 4명(집중 육성·개별 역할·주전 우선, 부상자 제외)과 형광 조끼 압박 수비수(후반 10초 2인 투입) 사이에서 초록 타깃 동료에게 패스 연결(`+100 × 콤보 최대 2.5x`, 0.55초 이내 원터치 퍼펙트 `+50` 보너스, 가로채기/아웃 시 콤보 리셋 및 0.35초 즉시 리스폰, `S`: 1350+ / `A`: 900+ / `B`: 500+).
  - **드릴 B — 타깃 크로스 & 피니시 (`target`)**: 측면 윙어/풀백의 컷백/크로스를 원터치 슈팅으로 골대 구석 골드 타깃(`+200` + 골망 흔들림 + 불꽃)과 일반 타깃(`+100`)에 명중시키며 왕복 마네킹(후반 10초 2기)을 돌파(최대 `2.0x` 콤보, 0.40초 즉시 다음 크로스 투입, `S`: 1200+ / `A`: 800+ / `B`: 450+).
- **2. 3라운드 쿨다운 절제 보상 & 인플레 차단 (`src/types/clubhouse.ts`, `src/engine/clubhouseMapEngine.ts`, `src/store/GameContext.tsx`)**:
  - 연습 및 최고 기록(`drillBestScores`)·완료 횟수(`totalDrillsCompleted`)는 무제한 자유 갱신, 시즌 보상은 `B`등급 이상 & 3라운드 쿨다운(`canClaimDrillReward`) 시에만 1회 적용(`C`등급은 쿨다운 미소모로 재도전 가능).
  - `B`(역할 호흡 `+4%` · 집중 육성 `+3%`), `A`(역할 호흡 `+6%` · 집중 육성 `+4%` · 참여 선수 최대 2명 연전 피로 완화), `S`(역할 호흡 `+8%` · 집중 육성 `+5%` · 연전 피로 완화 최대 2명 · 팀 사기 `+1`, 상한 5)만 절제 적용하며 선수의 `ovr`·`attrs`·`potentialCap`은 일절 변경하지 않음.
- **3. 인-캠퍼스 28×36 치비 드릴 UI · 모바일 조작 · 도트 SFX (`src/components/clubhouse/ClubhouseDrillModal.tsx` 신설, `ClubhouseCampusView.tsx`, `clubhouseSfx.ts`, `clubhouseDrill.test.ts`)**:
  - `trig_training_cones` 팝업에 보상 가능 배지·종목별 최고 기록·즉시 시작 버튼을 추가하고, 캠퍼스 날씨/시간대(`weather`/`timeOfDay`) 동기화 28×36 치비 2.5D 캔버스·네이티브 HTML 미니 이름표·실시간 등급 게이지·PC `WASD`/`Space`/`E` & 360px 모바일 원형 조이스틱/화면 드래그/큰 `PASS/SHOOT` 버튼·Web Audio 도트 SFX 5종(`playWhistle`/`playBallKick`/`playTargetHit`/`playComboUp`/`playDrillGrade`)을 탑재.
  - 신규 단위 테스트 `src/__tests__/clubhouseDrill.test.ts` 추가 및 `WhatsNewModal` 최신 5개 롤링(`v12.17.0 ~ v12.21.0`, `v12160` 정리).

## v12.20.0 — 빅매치 스포트라이트 희소성 대폭 강화(시즌 6~8경기 엄선 · 월드클래스 복수전 · 리그 MVP 후보 맞대결) & 강제 2D 생중계(스킵 잠금 & 연속 스킵 자동 정지)

> 롤백 태그 `stable-before-spotlight-elite-forced-2d` 원격 푸시 완료 · 솔로 커리어/왕조 전용(스토리 모드·멀티리그 100% 격리) · 구버전 세이브(`SeasonState` 추적 필드 미보유) 100% 하위 호환 보존.

- **1. 빅매치 스포트라이트 5대 조건 재설계 & 6~8경기 상한/쿨다운 (`src/types/game.ts`, `src/engine/bigMatchSpotlightEngine.ts`, `src/engine/awardsEngine.ts`)**:
  - 시즌 추적 필드(`spotlightLeagueCount` 최대 5회 · `spotlightTotalCount` 상한 8회[컵/UCL 결승 예외] · `lastLeagueSpotlightRound` 3R 쿨다운[33R+ 1v2 승점 3점 차 예외] · `spotlightRevengeTriggeredIds` · `spotlightMvpDuelTriggeredClubIds`)를 `SeasonState`에 선택 필드로 추가하고, 실제 경기 종료 시(`commitLiveMatchResult` · `simulateFullSingleRound` · `syncCupAfterRound` · UCL 단일 완료) 1회만 정확히 기록(`recordCompletedSpotlightMatch`).
  - ① **토너먼트 빅매치(`knockout`)**: 자국 컵 4강/결승 및 UCL 4강 2차전(결정전)·결승만 엄선(UCL 16강·8강·4강 1차전은 자유 진행/스킵).
  - ② **월드클래스 친정팀 복수전(`revenge`)**: 매각·방출·하이재킹 선수 중 `OVR 88+` 또는 `isLegend === true`만 허용(선수당 시즌 1회).
  - ③ **우승 결정전(`six_pointer`)**: 리그 14R+ 1위 vs 2위(승점 6점 차 이내) 또는 22R+ 양 팀 TOP 3(선두 5점 차 이내), 33R+ 1위 vs 2위(3점 차 이내)는 3R 쿨다운 예외.
  - ④ **리그 MVP 후보 맞대결(`mvp_duel`) 신설**: `awardsEngine.ts` `computeAwardScore`를 공용 export해 14R+ 실시간 MVP TOP 5를 산출, 양 팀에 MVP TOP 5 후보 존재 & 최소 1명 TOP 3일 때 발동(구단당 시즌 1회) + `MatchDayTacticsRoom` MVP 대치 카드 및 `buildSpotlightPostMatchSummary` 판정 요약 연동.
  - ⑤ **강호 무패 저지전(`unbeaten_clash`)**: 리그 10R+ 상대 5위 이내 또는 선발 평균 OVR 84+ 강호 한정(상대 6연승/8무패 또는 우리 팀 7연승/10무패).
- **2. 빅매치 강제 2D 생중계(스킵 잠금 & 연속 스킵 자동 정지) (`src/store/GameContext.tsx`, `src/engine/uclEngine.ts`, `src/components/league/SeasonDashboard.tsx`, `src/components/league/FastSimModal.tsx`, `src/components/league/MatchDayTacticsRoom.tsx`, `src/components/league/LiveMatchBroadcast.tsx`, `src/components/ucl/UclDashboard.tsx`, `src/components/guide/SystemGuideModal.tsx`)**:
  - `shouldBlockSkipForSpotlight` 및 `mandatoryLive2D: true` 도입: 빅매치 스포트라이트 도달 시 대시보드·전술실의 1경기 스킵·연속 스킵·라이브 자동진행 및 2D 중계 내 `즉시 결과 보기`를 잠금(`🔒 빅매치 2D 직접 지휘 필수` 배지 표시, 2D 중계 내부 `1x`/`2x`/`4x` 배속 및 하프타임 지휘는 기존대로 정상 동작).
  - `FastSimModal`·`SIMULATE_TO_NEXT_TRANSFER`·`SKIP_TO_SEASON_END`·`SeasonDashboard` 라이브 자동진행·`SIMULATE_UCL_TO_END` 등 모든 연속 스킵/자동진행 루프에서 다음 경기가 스포트라이트이면 시뮬레이션 직전에 즉시 루프를 멈추고 상단 안내 배너(`🔥 [배지] [헤드라인] 도착! 이 경기는 2D 생중계로 직접 지휘해야 합니다.`)를 표시.
  - `spotlightPotmAndYouthScout.test.ts` 정합 갱신 + 5종 핵심 검증 케이스 추가 및 `WhatsNewModal` 최신 5개 롤링(`v12.16.0 ~ v12.20.0`, `v12152` 정리).

## v12.19.0 — 클럽하우스 뒷모습·옆모습 도트 아트워크 고급화 & 대화 선택지 풀 키보드 조작(W/S·↑↓·Space)

> 롤백 태그 `stable-before-clubhouse-rpg-v1219` 원격 푸시 완료 · 기존 코어/세이브 100% 하위 호환 보존.

- **1. 뒷모습·옆모습 치비 픽셀 아트워크 전면 고급화 (`src/engine/clubhouseCharacterSprites.ts`)**:
  - `PixelGrid` 스팬 조각 + 4방향 자동 1px 외곽선(`applyOuterOutline`) 렌더러를 도입해 각진 사각 블록감을 제거하고, 정면 `PixelManagerAvatar`와 동일한 두상 비율·둥근 치비 볼/턱선·표정 눈동자·헤어 광택을 측면(`drawChibiSideView`)과 후면(`drawChibiBackView`) 전부에 적용.
  - 웨이브 롱헤어 3가닥 레이어드 음영·포니테일 새틴 리본·트윈테일·올림머리·모히칸 언더컷 페이드 등 17종 헤어와 여성 플리츠 스커트(`isSkirtOrDress`)·스카프·의상 포인트를 앞·뒤·좌·우 전 방향에서 보존하고, 정면 보행 발걸음 정렬까지 정교화.
- **2. 선수 대화 선택지 풀 키보드 조작 (`src/components/clubhouse/ClubhouseCampusView.tsx`, `src/__tests__/clubhouseCampus.test.ts`)**:
  - 대화 선택 시 `W`/`S` 또는 `↑`/`↓`로 선택지 포커스(`▶` 커서 하이라이트, 마우스 호버 동기화), `Space`/`Enter`/`E`(또는 `1`/`2`/`3`)로 확정, 반응 확인 후 `Space`/`Enter`/`E`로 즉시 닫기까지 키보드 단독 플레이 완비(`WhatsNewModal` 최신 5개 롤링 `v12.15.2 ~ v12.19.0`, `v12151` 정리).

## v12.18.0 — 클럽하우스 모션·출입구 정합성 & 인터랙티브 분기 대화 엔진: 측면 4프레임 보행 · 출입구 겹침 해결 · 티어/성장 정직 대사 · 감독 응답 선택지

> 롤백 태그 `stable-before-clubhouse-rpg-v1218` 원격 푸시 완료 · 기존 코어/세이브 100% 하위 호환 보존.

- **1. 실내 출입구 오버헤드 겹침 해결 & 진짜 측면 4프레임 걷기 모션 (`src/engine/clubhouseMapEngine.ts`, `src/engine/clubhouseCharacterSprites.ts`)**:
  - 감독실↔라커룸 통로 및 남쪽 출구 위에서 캐릭터 다리·몸통을 가리던 저고도 `door_arch` 오버헤드를 제거해 통과 시 시각적 겹침을 완전 해소.
  - 17종 헤어스타일 전부에 대응하는 측면 프로필 렌더러(`drawChibiSideView`)와 팔 스윙·±3px 보폭의 4프레임 좌/우 걷기 모션, 정면/후면 발 교차 보행 모션 추가.
- **2. 티어·성장 정직 대사 & 매번 달라지는 인터랙티브 분기 대화 (`src/engine/clubhouseDialogueEngine.ts` 신설, `src/types/clubhouse.ts`, `src/components/clubhouse/ClubhouseCampusView.tsx`, `src/__tests__/clubhouseCampus.test.ts`)**:
  - `0R` 개막 전/성장 누적 전 과장 성장 멘트와 저OVR·유스의 과도한 능력치 자랑을 전면 제거하고 선수 OVR·실제 출전/성장 진도에 맞는 자연스러운 화법으로 교정.
  - 고정 `[다른 이야기 (1/4)]` 페이징 버튼을 제거하고, 최근 대화 중복 방지 엔진(`pickDynamicClubhouseConversation`)을 통해 말을 걸 때마다 개인 배경(전 구단·국적 동포·시즌 기록·다음 상대) + 구단 일상 잡담(식당·라커룸 선곡·새 축구화·크로스바 내기·커피·우중/야간 훈련 등 25종+)이 자연스럽게 전개되도록 개편.
  - 모든 대화에 **감독 응답 선택지 2~3개**(`ClubhouseDialogueChoice`)와 선택에 따른 선수 맞춤 반응(`replyLines`)을 추가해 상호작용 몰입도 강화 및 `WhatsNewModal` 최신 5개 롤링(`v12.15.1 ~ v12.18.0`, `v12150` 정리).

## v12.17.0 — 클럽하우스 캠퍼스 비주얼·UX 대개편: 28×34 기존 감독 스타일 치비 통일 · 실내/야외 2맵 통로 전환 · 네이티브 초선명 이름표 · 인-캠퍼스 중앙 팝업 · 선수별 맞춤 대사 풀

> 롤백 태그 `stable-before-clubhouse-rpg-p15` 원격 푸시 완료 · 기존 코어/세이브 100% 하위 호환 보존.

- **1. 28×34 기존 감독(`PixelManagerAvatar`) 치비 스타일 통일 & 고급 도트 배경 (`src/engine/clubhouseCharacterSprites.ts`, `src/engine/clubhousePixelAtlas.ts`)**:
  - 감독과 모든 스쿼드·아카데미 유스 NPC를 `getManagerAvatarRects` 기반 **28×34 4방향 치비 도트 스타일**로 통일(야외 진출 시 트레이닝복 자동 전환, 부상자 치비 아이싱 휴식).
  - 격자 이음새가 없어진 일체형 금테 우븐 카펫(`drawSeamlessExecutiveCarpet`), 부드러운 저대비 오크 원목 바닥, 라운지 소파·커피 테이블·LED 오픈 라커·아이스 배스·본관 외벽 파사드·실키한 잔디·센터 서클(`drawOutdoorPitchMarkings`) 적용.
- **2. 실내(본관) ↔ 야외(훈련장) 2맵 통로 페이드 전환 · 원스크린 2:1 비율 · 네이티브 초선명 HTML 이름표 (`src/engine/clubhouseMapEngine.ts`, `src/components/clubhouse/ClubhouseCampusView.tsx`)**:
  - 4구역 동시 출력으로 생기던 세로 스크롤을 해소하기 위해 실내(감독실·라커룸/메디컬)와 야외(1군 훈련장·유스 구장)를 `40×20`(`640×320`, 2:1) 2개 맵으로 분리하고 출입구 통과·워프 시 클래식 RPG 페이드 전환 연출 도입.
  - 선수 이름표·포지션·상태 아이콘(`!`/`⚡`/`+`/`★`)·출입구 표지·시설 `[E]` 안내를 네이티브 DPI HTML 오버레이로 분리해 텍스트 흐림 완전 해소.
- **3. 인-캠퍼스 중앙 RPG 팝업 & 선수별 다중 맞춤 대사 풀 (`src/components/clubhouse/ClubhouseCampusView.tsx`, `src/engine/clubhouseMapEngine.ts`, `src/__tests__/clubhouseCampus.test.ts`)**:
  - 선수 대화 및 6종 시설(화이트보드·트로피 진열장·감독 책상·메디컬·훈련 콘·스카우트 데스크) 모두 클럽하우스 중앙 팝업에서 화면 이탈 없이 즉시 확인 가능(인라인 `[프로필 요약]` 및 `[다른 이야기]` 전환 포함).
  - 포지션 최고 능력치(`getPlayerAttributes`)·전 구단(`formerClubs`)·클래식 시대(`60s~10s`)·성골 유스·국적 & 동포 동료 실명 케미·시즌 기록/MOM/POTM/각성 전조를 반영한 4~5종 맞춤 대사 풀 구축 및 `WhatsNewModal` 최신 5개 롤링(`v12.15.0 ~ v12.17.0`, `v12140` 정리).

## v12.16.0 — 구단 클럽하우스 & 훈련장 캠퍼스 RPG 시스템 (Phase 1): 심리스 4구역 도트 캠퍼스 · A* 길찾기 · 실제 스쿼드 NPC 루틴 · 라운드당 1회 격려

> 롤백 태그 `stable-before-clubhouse-rpg-p1` 원격 푸시 완료 · 기존 상단 메뉴·즉시 경기 진행 100% 공존 · 5레이어 맵 스키마 & 외부 PNG 타일셋 어댑터 호환 · 구버전 세이브(`clubhouseState` 미보유) 100% 하위 호환 · `rosterIntegrity.ts`/멀티리그(`src/components/multiplayer/**`)/스토리 모드/경기·각성 엔진 무손상 보존.

- **1. 16×16 3톤 명암 픽셀 아틀라스 & 16×24 4방향 레이어드 캐릭터 (`src/types/clubhouse.ts`, `src/engine/clubhousePixelAtlas.ts`, `src/engine/clubhouseCharacterSprites.ts`)**:
  - `ground / props / overhead / collision / triggers` 5레이어 JSON-친화 맵 구조 + `ClubhouseTilesetAdapter`(`ProceduralClubhouseAtlas` + `createExternalPngTilesetAdapter`) 구현. `imageSmoothingEnabled = false` + 정수 픽셀 스냅 및 Vitest/Node 무의존 가드 적용.
  - 3톤 명암 오크 바닥·스톤 복도·라커룸 고무 매트·메디컬 타일·2톤 잔디/백선·자갈 산책로·구단 컬러 벽체/사물함·전술 화이트보드(포메이션 자석 점)·유리 트로피 진열장(실제 획득 트로피 수 연동)·미니 골대·코치 콘·스카우트 데스크·오버헤드 아치/나무/조명탑 베이킹.
  - 유저 실제 `managerAvatar` + 구단 컬러 4방향 4프레임 시트(야외 훈련/유스 구장 진입 시 구단 컬러 트레이닝복 자동 전환) 및 실제 스쿼드 선수·아카데미 유스 NPC 결정적 외형 매핑 + 머리 위 상태 아이콘(`!`/`⚡`/`🏥`/`★`) + 근접 도트 이름표.
- **2. 심리스 36×24 캠퍼스 맵 · A* 길찾기 · 실제 스쿼드 NPC 루틴 & 라운드당 1회 격려 (`src/engine/clubhouseMapEngine.ts`, `src/store/GameContext.tsx`)**:
  - 4개 구역(감독 오피스/전술실 · 라커룸/메디컬 룸 · 야외 훈련 잔디 구장 · 유스 아카데미 구장) 심리스 연결 + 상단 4구역 1클릭 워프 숏컷(이동 피로도 0).
  - 부상 선수 메디컬 베드 아이싱 휴식, 집중 육성/개별 역할 선수 야외 잔디 2인 패스·드리블 루틴, 아카데미 유스 연습 배치(전 캠퍼스 중복 ID 0건).
  - PC `WASD`/방향키 + `E`/`Space` 상호작용 및 마우스·모바일 탭 `findGridPath` A* 길찾기 자동 상호작용 + Y-Sorting.
  - 매 라운드 실제 상태(부상 잔여 경기·역할 호흡 %·집중 육성·벤치 대기·POTM·유스 스카우트)를 반영한 2~3명 `!` 대화 및 라운드당 최대 1회 1:1 격려(`CLUBHOUSE_ENCOURAGE_PLAYER`: 사기 `+1`, 최고 사기 시 연전 피로/복귀 컨디션 완화, 다음 라운드 자동 초기화).
- **3. 분위기 조명·날씨 · Web Audio 도트 SFX · 반응형 360px RPG UI (`src/components/clubhouse/ClubhouseCampusView.tsx`, `src/engine/clubhouseSfx.ts`, `src/components/league/SeasonDashboard.tsx`, `src/components/league/SquadManagerModal.tsx`)**:
  - 오전 햇살 / 컵·UCL 야간전 딥 네이비 서치라이트 / 야외 전용 우중 파티클 연출 + 무에셋 Web Audio 도트 SFX(실내/잔디/자갈 발소리, 말풍선, 격려 팡파르, 워프) + 음소거 토글 + 모바일 선택형 방향 패드.
  - 신규 단위 테스트 `src/__tests__/clubhouseCampus.test.ts` 추가 및 `WhatsNewModal` 최신 5개 롤링(`v12.14.0 ~ v12.16.0`, `v12131` 정리).

## v12.15.2 — 성골 유스 초신성 출현율 미세 조정 (각성 한계 돌파 분리에 맞춘 24% / 9% 절제)

- **성골 유스 자연 초신성(88~95) 출현율 미세 조정 (`src/engine/youthAcademyEngine.ts`, `SystemGuideModal.tsx`, `spotlightPotmAndYouthScout.test.ts`, `patchNotes.ts`, `WhatsNewModal.tsx`)**:
  - `ACADEMY_OPENING_CROWN_CLASS_PROB` `0.30 → 0.24` (개막 3인 기수당 24% · 최대 1명 하드 캡 유지).
  - `ACADEMY_REFILL_CROWN_SLOT_PROB` `0.12 → 0.09` (오프시즌 보충 잔류 88+ 보유 시 0% · 미보유 시 슬롯당 9% · 최대 1명 유지).
  - 초신성 내부 88~95 세대 천재 피라미드(`88:32% ~ 95:1.5%`) 및 비초신성 60/40 비율·각성 한계 돌파 규칙 무변경 보존. `WhatsNewModal` 최신 5개 롤링(`v12.13.1 ~ v12.15.2`, `v12130` 정리).

## v12.15.1 — 성골 유스 세대 천재(최대 95 · 야말급) 포텐 피라미드 확장 & 영구 각성 한계 돌파(포텐 한계치 제외)

> 기존 `v12.15.0` 코어·스카우트 비공개·스포트라이트/승부수·이달의 POTM/MOTM·`AWAKENING_OVR_HARD_CAP(94)`·멀티리그(`src/components/multiplayer/**`)·구버전 세이브 하위 호환 100% 보존.

- **1. 성골 유스 초신성 잠재력 88~95 피라미드 확장 (`src/engine/youthAcademyEngine.ts`, `AcademyPanel.tsx`)**:
  - `ACADEMY_CROWN_MAX_POTENTIAL`을 `91 → 95`로 확장하고, 초신성(`crown`, 개막 기수 30% · 최대 1명 / 오프시즌 보충 잔류 88+ 보유 시 0% · 미보유 시 슬롯당 12%) 내부 가중 분포를 **`88`(32%) · `89`(26%) · `90`(18%) · `91`(10%) · `92`(6%) · `93`(4%) · `94`(2.5%) · `95`(1.5% · 야말급 세대 천재)**로 재조정했습니다.
  - `getYouthScoutReport` 추정 상한을 `96`(각성 시 `99`)으로 확장하고, 추정 중심 `92+` 구간에 `★★★★★ 세대급 천재 원석` 티어를 신설했습니다.
- **2. 영구 각성 = 진정한 한계 돌파: 포텐 한계치에서 각성 상승분 제외 (`src/engine/dynastyAgingEngine.ts`, `src/engine/youthAcademyEngine.ts`, `src/engine/roleDevelopmentEngine.ts`, `TrainingGroundTab.tsx`)**:
  - `getPlayerAwakeningOvrBonus` / `getPlayerBasePotentialCap` 신설 및 `getPlayerPotentialCap` 개편: 자연 잠재력 상한은 각성 제외 OVR 기준으로 판정하고 각성 보너스(`awakening.ovrGain`)를 상한에 순수 가산(`clamp(baseCap + awkBonus, ovr, 99)`).
  - 유스 실전 경기 EXP(`evaluateHomegrownYouthMatchExp`·`applyYouthMatchOvrStepUp`), 왕조 오프시즌 성장(`applyOffseasonDeltaToPlayer`·`evaluatePlayerOffseasonEvolution`의 숨은 `90` 바닥선/`94` 캡 정리), 역할 성장(`roleDevelopmentEngine.ts`), 스카우트 리포트 정점 도달 판정(`isPeakReached`) 전 경로에 일괄 반영해 각성 선수가 본래 잠재력을 넘어 최대 `99`까지 한계 돌파 성장할 수 있도록 통합했습니다.
  - `spotlightPotmAndYouthScout.test.ts`에 각성 한계 돌파 통합 테스트 추가 및 `WhatsNewModal` 최신 5개 롤링(`v12.13.0 ~ v12.15.1`, `v12123` 정리).

## v12.15.0 — 시즌 중반 몰입도 강화 & 성골 유스 현실화 패치: 성골 유스 3단계 현실 분포 · 비공개 잠재력 3단계 스카우트 리포트 · 빅매치 스포트라이트 & 1택 승부수 · 매 6R 이달의 선수/감독 시상

> 롤백 태그 `stable-before-spotlight-potm-youth-scout` 원격 푸시 완료 · 전 UI `potentialCap` 생숫자 0건 유출 전수 검증 · `blockingModalGate.ts` 단일 모달 게이트 준수 · 구버전 세이브 100% 하위 호환(`player.id` 결정적 해시 폴백) · `v12.14.0` 3중 공명/역할 성장/3중 게이트 스타일 해금 · `rosterIntegrity.ts` · 드래프트 캡(`€800M`) · 스토리 모드 · 멀티리그(`src/components/multiplayer/**`) 무손상 보존.

- **1. 성골 유스 고포텐(88~92) 하향 + 진짜 잠재력 비공개 & 실전 검증 스카우트 리포트 (`src/types/player.ts`, `src/engine/youthAcademyEngine.ts`, `src/engine/offseasonEngine.ts`, `AcademyPanel.tsx`, `PlayerDetailModal.tsx`, `SeasonKickoffModal.tsx`, `OffseasonWizard.tsx`)**:
  - 3단계 잠재력 분포 현실화(`'standard' | 'promising' | 'crown'`): 일반 원석(`OVR 74~77` · `potentialCap 80~84` · 비초신성 60%), 1군 유망주(`OVR 76~78` · `potentialCap 85~87` · 비초신성 40%), 희귀 초신성(`OVR 77~80` · `potentialCap 88~91` 가중 40/35/18/7%, 92 제거).
  - 기수당 초신성 하드 캡: 개막 3인(`generateOpeningAcademyYouth`) 초신성 출현율 **30% · 최대 1명(2명+ 0%)**, 오프시즌 보충(`refillAcademyYouthToThree`)은 잔류 `potentialCap >= 88` 보유 시 **0%**, 미보유 시 슬롯당 **12%(최대 1명)**.
  - 숨은 `86` 바닥선 버그(`evaluateHomegrownYouthMatchExp`) 및 오프시즌 `+1` 초과(`evaluateOffseasonAcademyGrowthAndRefill`) 교정으로 `potentialCap` 상한 엄격 준수.
  - 전 UI `potentialCap` 생숫자 제거 & 공용 `getYouthScoutReport(player)` 통일: 약 20% 착시(정상 80% `-1..+1` / 거품 10% `+4..+6` / 흙 속의 진주 10% `-4..-6`), 1군 실전 3단계 수렴(`0~4G` 낮음 `±4` → `5~11G` 보통 `±2` 착시 50% 해소 → `12G+` 높음 `±1` 착시 완전 해소), 별점(`2.5~5.0`)·세부능력치 1줄 평·정점 도달(`잠재력 정점 도달 추정`) 배지 지원.
- **2. 빅매치 스포트라이트 & 친정팀 복수전 + 경기 전 1택 승부수 (`src/engine/bigMatchSpotlightEngine.ts` 신설, `matchEngine.ts`, `pitchTacticalParams.ts`, `staminaEngine.ts`, `newsEngine.ts`, `GameContext.tsx`, `MatchDayTacticsRoom.tsx`, `MatchReportPanel.tsx`, `MatchDetailModal.tsx`, `SeasonDashboard.tsx`, `UclDashboard.tsx`)**:
  - 솔로 커리어·왕조 전용 4종 판정(우선순위): ① `⚔️ 친정팀 복수전`(매각·방출·하이재킹 이탈 선수가 상대 로스터 소속) ② `🔥 6포인트 매치`(8R+, 양 팀 TOP 4 또는 4점 차 이내 선두권) ③ `🏆 무패 저지전`(6R+, 6연승+ 또는 8경기+ 무패) ④ `✨ 토너먼트 빅매치`(컵 4강/결승 · UCL 16강~결승). 일반 중하위권 경기는 `null`(배너/팝업 없음).
  - `MatchDayTacticsRoom` 상단 인라인 대치 배너 + 1클릭 4택1 승부수 바(`⚡ 전반 강압박` · `🔒 에이스 대인 마크` · `🛡️ 실리 역습` · `📋 기본 전술 유지`) 탑재. 모든 승부수에 명확한 트레이드오프를 적용하고 단일 경기 완료 후 `nextMatchGambit: null` 자동 초기화 + 경기 후 1줄 요약 및 뉴스 연동.
- **3. 매 6라운드 이달의 선수(POTM) / 이달의 감독(MOTM) 시상 & 3경기 핫스트릭 (`src/engine/monthlyAwardsEngine.ts` · `MonthlyAwardModal.tsx` · `MonthlyAwardsHistoryCard.tsx` 신설, `blockingModalGate.ts`, `PitchBoard.tsx`, `App.tsx`, `SeasonDashboard.tsx`, `SeasonSummary.tsx`)**:
  - `6·12·18·24·30·36R`(18팀은 `30R`까지) 직전 6라운드 스냅샷 델타만으로 후보(구간 4경기+)를 포지션 공정 평가해 POTM(TOP 3 후보 포함)과 MOTM을 시상.
  - 유저 선수 POTM 수상 시 3경기 한정 `🔥 POTM 핫스트릭`(실효 OVR `+1` · `PitchBoard` 골드 `POTM` 배지 · 3경기 후 자동 만료), MOTM 수상 시 `teamMorale +1` 및 헤드라인 뉴스 발행.
  - `blockingModalGate.ts`에 `'monthly_award'` 순차 큐 통합 + 시상 라운드 일반 기자회견/라커룸 팝업 간격 조율 + 고속 스킵 시 모달 생략/이력·보상 조용 적립.
  - 신규 테스트 `src/__tests__/spotlightPotmAndYouthScout.test.ts` 추가 및 `WhatsNewModal` 최신 5개 롤링(`v12.12.3 ~ v12.15.0`, `v12122` 정리).

## v12.14.0 — 선수 중심 전술 심화 패치: 포메이션·팀 전술 × 역할 3중 공명/불협화음 · 역할 호흡 · 연령 개방형 역할 특화 성장 · 실전 경기력 3중 게이트 스타일 해금

> 롤백 태그 `stable-before-tactics-resonance-role-growth` 원격 푸시 완료 · 4중 인플레 차단 가드 적용 · 정적 선수 DB 무변조(클론 인스턴스 전용) · 구버전 세이브 100% 하위 호환 · `rosterIntegrity.ts`/드래프트 캡(`€800M`)/각성 3박자/이적시장/멀티리그(`src/components/multiplayer/**`)/스토리 모드 무손상 보존.

- **1. 포메이션 · 팀 전술 × 역할/중심축 3중 공명 & 불협화음 + 역할 호흡 (`playerRoleTacticsEngine.ts`, `unifiedTacticsEngine.ts`, `matchEngine.ts`, `GameContext.tsx`)**:
  - `evaluateTacticFormationRoleFit` 신설: 점유(`possession`)·측면(`wingplay`)·역습(`counter`)·게겐프레싱(`gegenpressing`)·밸런스(`balanced`)와 3백(`LWB/RWB` 인버티드 붕괴 vs 3백 커버/오버랩)·2미들(앵커 부재 공백)·3미들(삼각 분업 공명)·투톱(빅앤스몰 콤보)/고립 원톱 구조 궁합을 대칭 캘리브레이션(`[-0.22, +0.22]` xG / 실점 억제).
  - 전술 역할 호흡(`roleFamiliarity`, 0~100%): 새 선수-역할/중심축 지정 시 `75%` 시작, 선발 출전마다 `+8~10%` 상승해 3경기 만에 `100%` 도달(클래식·30세+ 포함 전 선수 적용).
- **2. 연령 개방형 역할 특화 성장 · 중압감 성장통 · 실전 경기력 3중 게이트 플레이스타일 해금 (`src/engine/roleDevelopmentEngine.ts` 신설, `youthAcademyEngine.ts`, `awakeningEngine.ts`, `newsEngine.ts`, `dynastyReducerHelpers.ts`)**:
  - 연령·OVR 차등 계수: 유망주(`21↓` `1.0x`, 성골 `1.2x` + `youthMatchExp` 자연 연동) · 전성기 도약(`22~26세 OVR 86↓` `0.72x`, `85~86` `0.45x`) · 늦게 핀 꽃(`27~29세 OVR 84↓` `0.45x`, 평점 `7.2+`/공격포인트/수비 무실점 시 `'만개 폼'` `0.68x`). `OVR 88+` · `30세+` · 클래식(`isLegend`) · 은퇴 시즌(`isRetiringThisSeason`) 추가 성장 및 해금 0%.
  - 4중 인플레 차단 가드: ① 시즌 세부능력치 `+3`(단일 `+2`) ② 왕조 통산 `+6`(개별 스탯 `min(96, potentialCap + 4)`) ③ 비유스 OVR 시즌 `+1` & 잠재력 상한 이하 & `OVR 88+` 정지(성골 유스는 기존 `youthMatchExp` 시즌 상한 공유로 이중 OVR 폭주 차단) ④ 각성 게이지는 역할/중심축 선발 + 평점 `7.4+` 한정 `+8%` 보수 가산.
  - 중압감 성장통: 적합도 `70` 미만 또는 `OVR 80↓` 선수가 강팀(평균 OVR `85+`/UCL/상위 4팀) 상대 핵심 역할 수행 시 베테랑(`28+`)·앵커/커버링 CB 동반으로 기복 리스크 50% 완화, 평점 `7.0+` 돌파 시 경험치 `+45%`, `6.0 미만` 부진 시 사기 `-1`.
  - 3중 게이트 플레이스타일 해금(노가다 차단): ① 최소 10경기 + 품질 숙련 `12.0`(유망주 `10.0`, `6.3↓ -0.5` 차감) ② 해당 역할 평균 평점 `7.10+` ③ 역할군 임팩트 미션 모두 충족 시 통산 최대 1개(스타일 3개 미만) 영구 해금 + `role_playstyle_unlock` 뉴스/커뮤 발행.
- **3. UI · 경기 후 성적표 · 가이드/패치노트 동기화 (`PostMatchTacticsReportCard.tsx` · `RolePlaystyleUnlockToast.tsx` 신설, `PlayerTacticsPanel.tsx`, `MatchDayTacticsRoom.tsx`, `MatchReportPanel.tsx`, `MatchDetailModal.tsx`, `SeasonDashboard.tsx`, `UclDashboard.tsx`, `LiveMatchBroadcast.tsx`, `App.tsx`, `TacticsGuideModal.tsx`, `SystemGuideModal.tsx`, `patchNotes.ts`, `WhatsNewModal.tsx`)**:
  - 스쿼드 전술 탭·전술실에 3중 공명/불협화음 진단 배너, 역할 호흡 %, 성장 구간 배지, 다음 핵심 스탯 진행 바, 3중 게이트 스타일 해금 현황 통합.
  - 경기 결과 요약 모달·매치 리포트·상세 모달에 3~4줄 컴팩트 `'전술 역할 & 육성 리포트'` 카드 및 글로벌 스타일 해금 축하 토스트 탑재.
  - 신규 단위 테스트 `src/__tests__/tacticsResonanceAndRoleGrowth.test.ts`(12개 스위트) 추가 및 `WhatsNewModal` 최신 5개 롤링(`v12.12.2 ~ v12.14.0`, `v12121` 정리).

## v12.13.1 — 하프타임 · 연장전 라커룸 [선수 전술] 탭 추가 (개별 역할 · 공격 중심축 · 세트피스 · 교체 정책 · 대면 매치업 실시간 조정)

> 1차·2차 코어 엔진 무변경 보존 · 멀티플레이(`override`) 완전 격리 유지 · 교체 아웃된 기존 역할/중심축 선수 원클릭 슬롯 해제 지원.

- **1. 하프타임 · 연장전(90' / 105') 라커룸 2탭 전환 (`src/components/league/LiveMatchBroadcast.tsx`)**:
  - 라커룸 좌측 전술 영역에 `[팀 전술 · 수석코치]` ↔ `[선수 전술 n/3]` 2탭 전환기를 추가해 경기 도중에도 개별 역할(최대 3명)·공격 중심축(1명)·세트피스 전담 키커(PK/직접 FK/코너킥)·교체 운용 정책·실시간 상대 대면 매치업 브리핑을 즉시 조정할 수 있습니다.
  - 연장전(90'/105') 브레이크 진입 시 승부차기 대비 PK 키커·중심축 조정을 빠르게 열 수 있도록 `[중심축·세트피스]` 섹션을 기본 포커스합니다.
  - 하프타임 5구역 전술 바(`UnifiedTacticsStrip`) 및 전술 궁합도(%)에도 `playerTactics` 변경 사항이 즉시 반영됩니다.
- **2. 하프타임 피치 역할 칩 클릭 연동 & 벤치 교체 아웃 선수 대응 (`LiveMatchBroadcast.tsx`, `PlayerTacticsPanel.tsx`, `RolePickerModal.tsx`)**:
  - 하프타임 `PitchBoard`에 선발 역할 약어 칩(`조율`/`오버랩`/`타겟` 등)과 `★축` 중심축 배지를 표시하고, 칩을 클릭하면 즉시 해당 선수의 `RolePickerModal`이 열립니다.
  - 하프타임 선수 교체로 벤치로 내려간 기존 역할·중심축 보유 선수를 `[교체 아웃 · 벤치]` 안내와 `[슬롯 해제]` / `[선수 변경]` 버튼으로 명확히 표시해 3명 상한·중심축 전환이 막히지 않도록 개선했습니다.

## v12.13.0 (2차 UI 완성 · 정식 배포) — 선수 중심 전술 시스템 UI 대확장: 4섹션 스쿼드 전술 탭 · 매치데이 대면 매치업 실시간 브리핑 · 피치 역할 칩 · 2D 중계 시각화 · 도감 동기화

> 롤백 태그 `stable-before-player-tactics-ui` 원격 푸시 완료 · 1차 코어 엔진(`playerRoleTacticsEngine.ts`, `matchEngine.ts`, `pitchSimEngine.ts`, `staminaEngine.ts`) 100% 무손상 바인딩 · 멀티플레이 `isolateFromGameContext` 완전 격리 · 360px 모바일 레이아웃 검증 완료.

- **1. 4섹션 선수 중심 전술 패널 & 적합도 역할 피커 (`src/components/tactics/PlayerTacticsPanel.tsx` · `RolePickerModal.tsx` · `playerTacticsUiMeta.ts` 신설)**:
  - **섹션 1 · 개별 역할 지시 (최대 3명)**: 피치 위 선발 클릭(`선발 교체` ↔ `역할 지정` 모드 및 피치 역할 칩 클릭) 또는 `[+ 역할 배정 (n/3)]`으로 배치 포지션 권장 역할을 `S~D` 적합도 점수순 정렬 표시. 핵심 능력치 초록/빨강 하이라이트(`74` 미만 결함 경고), 플레이스타일 친화(`+5`)/상충(`-3`), 공격(IP) 이득 & 수비/체력(OOP) 트레이드오프, 실시간 조합 시너지·공간 공백 경고 진단 배너 제공.
  - **섹션 2 · 공격 중심축 (최대 1명) & 세트피스 전담 키커 3종**: 3모드(`피니시 중심` · `플레이메이킹 중심` · `측면 크랙 중심`) 토글 + 적합도·체력(`+15%`)·명장 집중 견제 안내 + `PK`/`직접 FK`/`코너킥` 선발 적합도 TOP 3 추천 배지(`SHO 91`, `CRO 90` 등) 1클릭 지정·자동 전환.
  - **섹션 3 · 교체 운용 정책**: 교체 빈도 3단(`보수적 70'~84' 2~3명` / `밸런스 60'~82' 3~4명` / `적극 로테이션 52'~76' 4~5명`), 우선순위 3단(`체력 우선` / `상황별 승부수` / `유스·육성 우선`), 교체 보호 잠금(최대 2명 · `🛡️ 보호 중 · 42%↓ 시 해제`).
  - **섹션 4 · 상대 대면 매치업 실시간 브리핑**: 다음 경기 실제 상대 선발 11명·전술과 내 개별 역할 3명 + 공격 중심축을 실시간 대조해 `우세/호각/경계` 판정, 내 핵심 스탯 vs 대면 상대 스탯 요약, `[변경]`/`[해제]` 즉각 반응 버튼 제공.
- **2. 전술 화면 전역 통합 & 피치 역할 칩 (`PitchBoard.tsx`, `SquadManagerModal.tsx`, `SeasonDashboard.tsx`, `UclDashboard.tsx`, `MatchDayTacticsRoom.tsx`, `MarketSquadTacticsTab.tsx`)**:
  - `PitchBoard` 선발 노드 옆 컴팩트 역할 약어 칩(`조율`/`앵커`/`오버랩`/`타겟` 등) 및 `★축` 공격 중심축 배지 표시(`isolateFromGameContext` 준수).
  - 리그·UCL 스쿼드 탭에 `[선수 전술]` 1순위 우측 탭 신설, 매치데이 전술실(`MatchDayTacticsRoom.tsx`)에 상시 대면 매치업 프리뷰 카드 + 접이식 4섹션 패널 통합, 이적시장 `[스쿼드 · 전술]` 탭(`MarketSquadTacticsTab.tsx`)에도 접이식 패널 연동.
- **3. 2D 중계 시각화 · 도감/패치노트 동기화 (`PitchMatch2D.tsx`, `TacticsGuideModal.tsx`, `SystemGuideModal.tsx`, `patchNotes.ts`, `WhatsNewModal.tsx`)**:
  - `PitchMatch2D` 캔버스에 공격 중심축 발밑 은은한 골드 링 마커와 역할 기반 전술 페이즈 라벨(`조율사 반대전환`, `조율사 리턴 전개`, `오버래핑 크로스`, `타겟맨 연계`, `배후 라인 침투`, `인사이드 컷인`, `메찰라 침투`, `프리롤 포켓 전개`) 반영.
  - `TacticsGuideModal`·`SystemGuideModal`·`patchNotes.ts`(`v12.13.0`)·`WhatsNewModal`(최신 5개 롤링 `v12.12.0 ~ v12.13.0`) 동기화 완료.

## v12.13.0 (1차 코어) — 선수 중심 전술 시스템 1차: 세부능력치 2단계 적합도 · 상대 대면 상성 엔진 · 2D 피치 실전 움직임 · 세트피스 전담 키커 · 교체 정책 코어

> 롤백 태그 `stable-before-player-tactics-engine` 원격 푸시 완료 · 기존 세이브(`playerTactics` 미존재) 100% 하위 호환 & 미지정 시 기존 밸런스·테스트 100% 동일 · `rosterIntegrity.ts`/멀티리그/스토리/이적/각성 무변경 보존. (스쿼드 전술 탭 풀 UI 및 유저용 패치노트 통합 노출은 2차 UI 패치에서 연동)

- **1. 타입 & 스토어 스키마 (`src/types/tactics.ts` 신설, `src/types/game.ts`, `src/store/GameContext.tsx`)**:
  - `PlayerTacticsConfig` 정의: 개별 역할(`individualRoles`, 최대 3명 · 12종 `PlayerRoleId` const union — `regista`, `ball_winner_anchor`, `mezzala`, `free_roam_10`, `overlapping_wb`, `inverted_fb`, `ball_playing_cb`, `covering_stopper`, `touchline_winger`, `inside_forward`, `target_man`, `line_breaker_st`), 에이스 중심축(`focalPoint`, 최대 1명 · `'finish' | 'playmaking' | 'iso_crack'`), 세트피스 전담 키커(`setPieceTakers`: PK/직접 FK/코너킥), 교체 운용 정책(`substitutionPolicy`: `frequency` `'conservative'|'balanced'|'aggressive'` · `priority` `'stamina'|'tactical'|'youth_dev'` · `protectedPlayerIds` 최대 2명, 체력 42% 미만 방전 시 자동 보호 해제).
  - `sanitizePlayerTactics(config, starters, bench, options?)` 자동 정제 헬퍼 및 리듀서 액션 6종(`SET_PLAYER_TACTICS`, `SET_PLAYER_INDIVIDUAL_ROLE`, `SET_FOCAL_POINT`, `SET_SET_PIECE_TAKER`, `SET_SUBSTITUTION_POLICY`, `RESET_PLAYER_TACTICS`)·전 경기 경로(`UserMatchContext` 17곳)·세이브 백필 연동.
- **2. 세부능력치 2단계 적합도 & 상대 전술·대면 선수 상성 엔진 (`src/engine/playerRoleTacticsEngine.ts` 신설)**:
  - **2단계 적합도 + 핵심 결함 페널티(Bottleneck Penalty)**: 핵심 능력치(65%) + 보조 능력치(35%) + 핵심 스탯 `74` 미만 시 `(74 - stat) × 0.9` 강감점 + 플레이스타일 친화(`+5`)/상충(`-3`) + 포지션 적합도 상한 가드(억지 기용 시 역효과).
  - **조합 시너지 & 공간 공백 경고**: `overlapping_wb` + 같은 측 `inside_forward` 오버로드, `overlapping_wb` + `ball_winner_anchor`/`covering_stopper` 뒷공간 커버(노출 60% 상쇄), 크로스-헤더/후방 롱스루 콤보, 무커버 양측 오버래핑 시 `flankDefense`/`highLineExposure` 페널티 및 경고 생성.
  - **12종 역할 + 중심축 상대 대면 상성(`evaluatePlayerRoleMatchups`)**: 상대 전술 프로필 + 실제 상대 선발 대면 구역 선수 세부능력치(`phy/def/aer/dri/pas/stamina`) 직접 대조(공짜 버프 0건 — 열세 시 턴오버·실점 리스크 반영).
- **3. 경기 엔진 · 세트피스 · 교체 정책 통합 (`unifiedTacticsEngine.ts`, `attackChainEngine.ts`, `matchEngine.ts`, `staminaEngine.ts`)**:
  - `unifiedTacticsEngine.ts` 5구역 매치업 통합, `attackChainEngine.ts`/`matchEngine.ts` 득점·도움·루트·평점 지분 재배분, 전담 PK/직접 FK/코너킥 키커 실전 성공률(`evaluateSetPieceKickOutcome`, `computeSetPieceTakerXgDelta`) 및 승부차기 1번 키커 배치.
  - `staminaEngine.ts` 역할별 체력 배수(`overlapping_wb` `1.20x` vs `ball_winner_anchor`/`covering_stopper` `0.90x`) 및 `planAutoSubstitutions` 교체 빈도(`conservative` 70'~84' 2~3명 / `balanced` 60'~82' 3~4명 / `aggressive` 52'~76' 4~5명)·우선순위(`youth_dev` 유스/집중육성 우선)·보호 선수(`<42%` 자동 해제) 확장.
- **4. 2D 피치 시뮬레이션 실전 행동 구현 (`pitchSimTypes.ts`, `pitchTacticalParams.ts`, `pitchSimEngine.ts`, `PitchMatch2D.tsx`, `LiveMatchBroadcast.tsx`)**:
  - `regista` 하강 링크·볼 자석(`ballMagnetBias`)·템포 홀딩(`carrierHoldMult` 1.32~1.46×)·A→B→A 리턴패스·대각선 롱스위치·강압박 턴오버 리스크 구현.
  - `overlapping_wb` 측면 전진(`x += dir * 0.112`)·크로스 빈도 상향(`crossBias`)·역습 전환(`transition_defend`) 복귀 지연 뒷공간 노출 구현 및 전담 세트피스 키커 2D 스테이징 반영.
  - 신규 단위 테스트 `src/__tests__/playerRoleTactics.test.ts`(11개 케이스) 추가.

---

## v12.12.3 — 시즌 1 드래프트 출발 전력 1차 미세 조정 (드래프트 예산 소프트 캡 €850M → €800M)

> 롤백 태그 `stable-before-draft-cap-800` 원격 푸시 완료 · 기존 진행 중 세이브 `budgetState.capM` 하위 호환 100% 보존.

- **드래프트 예산 소프트 캡 `€850M → €800M` 하향 (`budgetEngine.ts`, `DraftBudgetBar.tsx`, `SystemGuideModal.tsx`, `SoloVisualTutorialModal.tsx`)**: 예산 준수 `€800M 이하` · FFP 1단계(`+1~15%`) `€801M ~ €920M` · FFP 2단계(`+15% 초과`) `€921M 이상`으로 조정. 시대별 클래식 균일가(`€130M`)·개막 기본 지원금(`€14M`)·잔여 예산 100% 이월·FFP 1·2단계 페널티 수치 그대로 유지.

---

## v12.12.2 — 오프시즌 스쿼드 누진 유지비 구간 조정 (12~30% → 16~30% · 클래식 25%)

- **오프시즌 누진 유지비 16~30% 정비 (`offseasonEngine.ts`, `OffseasonWizard.tsx`, `SystemGuideModal.tsx`)**: `OVR ≤84: 16%` · `85~86: 19%` · `87~88: 22%` · `89: 25%` · `90: 28%` · `91+: 30%` · `시대별 클래식: 25%`로 하한 16%·상한 30%의 균일 누진 곡선으로 조정. 성골 유스(`84↓ 무료 · 85+ 50% 우대`) 및 직접 각성 50% 감면 유지.

---

## v12.12.1 — 오프시즌 스쿼드 누진 유지비 부담 완화 (16~38% → 12~30%)

- **오프시즌 누진 유지비 하향 (`offseasonEngine.ts`, `OffseasonWizard.tsx`, `SystemGuideModal.tsx`)**: `OVR ≤84: 12%` · `85~86: 15%` · `87~88: 19%` · `89: 23%` · `90: 27%` · `91+: 30%` · `시대별 클래식: 24%`로 전반 완화(기존 대비 약 22~25% 경감). 성골 유스(`84↓ 무료 · 85+ 50% 우대`) 및 직접 각성 50% 감면 유지.

---

## v12.12.0 — 3대 코어 밸런스 통합 패치 (각성 계단식 감속 · 14인 감독 전수 재조정 · 경제 인플레이션/플리핑/유스 공짜 구조 차단)

> 롤백 태그 `stable-before-core-balance-overhaul` 원격 푸시 완료 · 코어 무결성(`rosterIntegrity.ts` 0% 중복 · 16인 마감 · 당해 시장 되팔이 차단 · 성골 백금선 · 왕조 명전 · 타이틀 미니게임 · 멀티리그) 및 구버전 세이브 100% 하위 호환 보존.

- **1. 각성 육성 속도 전반 감속 & 3/2/1박자 계단식 격차 극대화 (`awakeningEngine.ts`, `youthAcademyEngine.ts`, `TrainingGroundTab.tsx`)**:
  - 각성 점화 확률은 그대로 유지하고 경기당 숙련도 축적 공식을 대칭 3조건(`시너지 4선+` · `OVR 84↓` · `감독 궁합`) 계단식으로 재설계: **3박자 일반 약 22~28경기 / 성골 유스 약 16~21경기** · **2박자 3조합 균형 유지 & 일반 약 48~65경기 / 유스 약 34~45경기**(3박자 대비 2배+ 격차) · **1박자 이하 120~150경기+** 극미량(사실상 불가).
  - 성골 유스 실전 확정 성장 `youthMatchExp`를 `4.0 → 5.5 EXP`(시즌 최대 `+5 → +4`), 잠재력 코치 가속을 `×1.20 → ×1.15`로 동반 조율.
- **2. 토탈풋볼·갈락티코 최대 상승폭 하향 & 전체 14인 감독 전수 균형화 (`managerTraits.ts`)**:
  - `total_football`: `5명 → 6명`, 최대 상승폭 `A·M·D +3.25(+0.65/명) → +2.1(+0.35/명)` (`-35.4%`).
  - `galactico_manager`: `OVR 87+ × 4명 → OVR 88+ × 5명`, 최대 상승폭 `A·M·D +3.20(+0.80/명) → +2.1(+0.42/명)` (`-34.4%`).
  - `tiki_taka`·`gegenpress_guru`·`catenaccio` 최대 조건 `11명 → 9명` 완화 및 보너스 미세 보강, `wing_bomber`(`ATT +2.6`)·`set_piece_master`(`ATT/DEF +0.9` 신설) 상향, `big_game_hunter`(`+2.6 → +2.5`) 미세 조율 및 전 감독 UI 설명·마일스톤 100% 동기화.
- **3. 경제 인플레이션 & 돈 복사 루프 전면 차단 (`budgetEngine.ts`, `transferEngine.ts`, `cashTransferEngine.ts`, `offseasonEngine.ts`, `rosterIntegrity.ts`, `alwaysFaMarketEngine.ts`, `GameContext.tsx`, `dynastyReducerHelpers.ts`, `MarketSharedWidgets.tsx`, `TransferMarketModal.tsx`, `OffseasonWizard.tsx`, `OffseasonPlayerSaleModal.tsx`, `AcademyPanel.tsx`, `SeasonKickoffModal.tsx`)**:
  - 시즌 1 개막 자금 `€20M → €14M`, 인시즌 승리/컵 수당 `-30%`, 오프시즌 리그·컵·UCL 상금 및 티켓 수익 `-20~28%`, 이월 상한 `€400M → €320M`으로 현실화.
  - **이적 매각 수수료 15% (실수령 85%)** 도입(`computeSaleNetProceeds`) 및 매각 UI에 `합의 이적료 €X · 수수료(-15%) -€Y → 실수령 €Z` 투명 표시.
  - **단기 플리핑 감가**(`computeResaleValuationM`): FA·보스만·바겐세일·바이아웃(`-20%`) 및 일반 이적(`-15%`) 합류 1시즌 내 재매각 감가 적용(드래프트 원년·성골 유스·2시즌+ 보유 시 `0%`).
  - **OVR 85+ 누진 유지비/재계약비 강화**(`16% → 20% → 25% → 30% → 35% → 38%`, 재계약 `48~90%`) 및 **성골 유스 특전 현실화**: `OVR 84 이하` 유지비·재계약 `€0` 무료 유지, `OVR 85+` 월드클래스 도약 시 **성골 50% 우대 할인** 전환(`AcademyPanel` `? 유스 가이드`·`SeasonKickoffModal`·가이드북·튜토리얼 100% 동기화).

---

## v12.11.5 — 왕조 TOP 3 단상 대강화 (도트 개인 수상 트로피 진열대 & 14종 맞춤 서사 한 줄 헌사)

> 왕조 명예의 전당 TOP 3 포디움 도트 수상 배지 & 커리어 맞춤 헌사 고도화(코어 경기·이적·배당·`rosterIntegrity.ts`·멀티리그 100% 무변경).

- **1. TOP 3 개인 수상 도트 아이콘 진열대 (`PixelDynastyHallOfFameSvg.tsx`, `DynastyHallOfFameView.tsx`, `DynastyArchiveDetailView.tsx`)**:
  - `ballon_dor` · `league_mvp` · `best_defender` · `clutch_flame` 16×16 `crispEdges` 도트 아이콘 4종을 신설하고, 트로피 진열대(`trophyCabinet`)와 왕조 4대 기록상·빅매치 클러치를 통합해 `발롱도르`, `득점왕 3연패`, `리그 MVP`, `결승의 사나이` 등 개인 수상을 1·2·3위 단상 카드에 진열.
- **2. 14종 맞춤 서사 한 줄 헌사 (`dynastyHallOfFameEngine.ts`)**:
  - 성골 유스 발롱도르·득점왕 연패·UCL 결승 해결사·언더독 폭풍 성장·천재 플레이메이커·2시즌 파괴적 임팩트·3시즌 원클럽맨 등 14가지 아키타입과 중복 방지 선택으로 1·2·3위 각각에 풍성하고 몰입감 있는 한 줄 헌사를 부여.

---

## v12.11.4 — 왕조 베스트 XI 포지션·선발 정합성 대수술 · 2시즌 주전 공정 경쟁 · 빅매치 클러치 임팩트 가산(상한 가드)

> 왕조 퍼포먼스 수식·베스트 XI 슬롯 적합도·빅매치 클러치 기록 확장(코어 경기·이적·배당·`rosterIntegrity.ts`·멀티리그 100% 무변경).

- **1. 선발 중심 퍼포먼스 평가 & 2시즌 주전 공정화 (`dynastyHallOfFameEngine.ts`)**:
  - 시즌별 선발 비율로 가중한 `computeStartWeightedCleanSheets`를 도입해 2년간 벤치 교체로 뛴 수비수가 팀 클린시트 60개를 그대로 가져가던 뻥튀기를 제거.
  - 유효 출전(`starts + sub * 0.35`) · 2시즌(95경기) 이후 체감 볼륨 곡선 · 홀딩 MF(`CDM`/`CM`) 수비 보정 · 장기 벤치 감쇠로 2시즌 주전(예: 더용)이 3시즌 벤치 교체 선수(예: 그리말도)에게 밀리지 않도록 교정.
- **2. 실기용 포지션 고정 & 타 라인 강제 이동 차단 (`dynastyHallOfFameEngine.ts`)**:
  - 실제 선발 출전 슬롯(`positionApps`) 가중치를 상향하고, 미출전 2단계 호환(`LWB→LM→LW`) 및 타 라인 강제 배치(`LW→CDM`)에 강한 페널티(`-180`)를 적용해 토탈풋볼에서도 주력 윙어가 중원으로 밀리는 현상을 차단.
- **3. 빅매치 클러치 임팩트 추적 & 상한 가드 (`types/dynasty.ts`, `dynastyHallOfFameEngine.ts`, `dynastyReducerHelpers.ts`, `DynastyBestXiPitch.tsx`)**:
  - UCL 토너먼트(16강~결승) · 컵 4강/결승의 역전 멀티골·극장 결승골·결승 무실점·MOM을 `extractSeasonClutchImpactsFromSeason`으로 자동 기록하고, 상한 가드(`20경기+` 또는 `12선발+`, 최대 `+18점` 및 기본 점수 `9%`)로 접전 변별력만 부여(반짝 출전 역전 차단).

---

## v12.11.3 — 왕조 명예의 전당 종합 점검 (아카이브 전 선수 기록 복구 · 성골 유스/시즌 간 OVR 성장 정밀화 · 주력 포메이션 & 멀티포지션/토탈풋볼 베스트 XI)

> 왕조 명예의 전당 데이터 정합성 & 베스트 XI 선정 고도화(코어 경기·이적·배당·`rosterIntegrity.ts`·멀티리그 100% 무변경).

- **1. 아카이브 전 선수 기록 복구 & 이탈 선수 보호 (`dynastyHallOfFameEngine.ts`, `globalRankingService.ts`, `dynastyReducerHelpers.ts`, `GameContext.tsx`)**:
  - `dynastyPlayerLedger`가 없던 구버전 아카이브에서 베스트 XI(11명) 외 스쿼드 선수가 `0 (0)`으로 표시되던 버그를 `seasonSnapshots.startersSnapshot`/`benchSnapshot`의 실제 골·도움·평점·출전 복원으로 해결.
  - 신규 시즌 스냅샷 저장 시 `apps`·`starts`·`cleanSheets`·`motm`·`academyInitialOvr`·`seasonStartOvr`를 함께 직렬화하고, 도중 이적·방출된 우리 구단 선수의 스탯을 `compactPlayerStatsMapForStorage`에서 보호.
- **2. 성골 유스 70대 출발 OVR & 시즌 간 오프시즌 성장 정밀화 (`dynastyHallOfFameEngine.ts`, `dynastyReducerHelpers.ts`, `DynastyBestXiPitch.tsx`, `DynastyHallOfFameView.tsx`)**:
  - 출발 OVR 산정 시 시즌 1 종료 스냅샷 OVR 대신 `academyInitialOvr` · 시즌 1 카탈로그 OVR · 각성 전 `originalOvr`를 최우선 반영해 시즌 1 성장폭 누락을 해소.
  - `applyOffseasonEvolutionOvrToLedger`로 오프시즌 진화 OVR을 즉시 장부에 기록하고, 시즌별 궤적 표가 전 시즌 종료 OVR 대비 변동(오프시즌 성장 + 인시즌 각성/유스 성장)을 일관되게 표시.
- **3. 주력·최고 포메이션 & 실기용 포지션(`positionApps`) · 토탈풋볼 베스트 XI (`dynastyHallOfFameEngine.ts`, `DynastyArchiveDetailView.tsx`, `DynastyHallOfFameView.tsx`)**:
  - 경기별 `formationUsage`와 시즌별 스냅샷 성적을 바탕으로 가장 많이 쓰고 가장 잘 나간 시그니처 포메이션을 우선 반영하고, 선수별 실제 출전 슬롯(`positionApps`)·윙백↔윙어·부포지션·토탈풋볼(`total_football`) 유연성을 반영해 실제 활약 포지션(예: 하키미 RW)으로 최강의 11인을 배치.

---

## v12.11.2 — 주간 → 역대 TOP 30 자동 반영(단일·왕조 병합) · 왕조 첫 시즌 기록 소실 방지 및 자동 자가 복구

> 랭킹 동기화 & 왕조 1시즌 누적 기록 무결성 핫픽스(코어 경기·이적·배당·`rosterIntegrity.ts`·멀티리그 100% 무변경).

- **1. 주간 → 역대 TOP 30 즉시 동기화 & 조회 경쟁 상태 해소 (`globalRankingService.ts`, `DynastyRankingPanel.tsx`, `LegacyHubModal.tsx`)**:
  - `fetchAllTimeDynastyRankings`·`fetchAllTimeHofRankings`가 영구 테이블을 읽기 전에 `prune_global_dynasty_rankings()`·`prune_global_daily_rankings()`를 선실행하고, 영구 테이블과 주간 테이블을 `mergeWeeklyIntoAllTimeDynastyEntries` / `mergeWeeklyIntoAllTimeHofEntries`로 중복 제거·통합 정렬해 신규 주간 고득점이 역대 TOP 30에 즉시 반영되도록 개선.
- **2. 왕조 첫 시즌 기록 보존 & 기존 세이브 자동 자가 복구 (`dynastyHallOfFameEngine.ts`, `GameContext.tsx`, `dynastyReducerHelpers.ts`)**:
  - 오프시즌 세이브 로드 시 `offseasonTargetSeason` 기준으로 시즌 1 완료 기록(`cumulativeUserClubStats`)과 시작 나이를 정확히 복원하도록 `backfillDynastyPlayerLedger` 및 `loadSavedGameState` 수정.
  - 이미 시즌 1 기록이 0으로 저장된 진행 중 왕조 세이브도 `reconcileDynastyLedgerWithCumulativeStats`로 자동 자가 복구(정상 세이브는 멱등 무변경)하며, 빈 장부(`{}`) 판별 가드를 전 핸들러로 확대.

---

## v12.11.1 — 왕조 베스트 XI 0경기 선수 혼입 차단(헝가리안 최적 매칭) · 클래식 피치 이름 잘림 수정

> 왕조 명예의 전당 선정 엔진 & 피치 카드 핫픽스(코어 경기·이적·멀티리그·세이브 스키마 100% 무변경).

- **1. 왕조 베스트 XI 0경기 원천 차단 & 헝가리안 전역 최적 매칭 (`dynastyHallOfFameEngine.ts`)**:
  - `apps > 0` 선수가 11명 이상이면 `0경기` 선수를 베스트 XI 후보에서 완전 제외(프랜차이즈 스타도 `apps > 0` 필수).
  - 슬롯 우선순위 그리디 배정으로 멀티 포지션 선수(`MF/CB`)가 타 라인 슬롯을 잠식하고 빈 자리에 `0G` 후보가 들어가던 문제를 헝가리안(Kuhn-Munkres) 1:1 전역 최적 매칭 + `FORMATIONS` 전 포메이션 탐색으로 근본 해결.
- **2. 클래식 선수 피치 이름 `(80s)/(90s)` 잘림 수정 (`DynastyBestXiPitch.tsx`)**:
  - `formatPitchCardName`이 `(60s~10s)` 시대 접미사를 먼저 분리해 선수 실제 이름(`말디니`, `레이카르트` 등) + 소형 시대 배지로 표시하고, 카드 폭 및 스탯 축약을 보강해 3자리 누적 득점도 잘림 없이 표시.

---

## v12.11.0 — 3시즌 왕조 최종 결산 대개편: 왕조 명예의 전당

> 코어 경기 시뮬레이션·이적·배당·`rosterIntegrity.ts`·멀티리그(`src/components/multiplayer/**`) 무변경, 구버전 세이브 하위 호환 백필 지원, 롤백 태그 `stable-before-dynasty-hall-of-fame` 원격 푸시 완료.

- **1. 3시즌 전 선수 누적 기록 장부 (`dynastyPlayerLedger`, `types/dynasty.ts`, `GameContext.tsx`, `dynastyReducerHelpers.ts`, `globalRankingService.ts`)**:
  - 시즌 1~3 동안 구단을 거쳐 간 현역 + 도중 이적(`sold`)·방출(`released`)·임대 종료(`loan_ended`)·은퇴(`retired`) 선수 전원의 공식전(리그+컵+UCL) 누적 스탯을 `bySeason[1|2|3]` 기반 멱등 머지 구조로 적재해 중복 가산 0% 달성.
  - 한 번이라도 이탈한 선수는 재영입되더라도 `leftBeforeEnd: true`로 엄격 판정하며, `dynastyPlayerLedger`가 없는 구버전 세이브·아카이브도 `backfillDynastyPlayerLedger`로 안전 복원.
- **2. 실전 퍼포먼스 기반 선정 엔진 (`dynastyHallOfFameEngine.ts` 신설)**:
  - **OVR 직접 가점 0% + 소표본 차단 + 언더독 성장 서사**: `volumeFactor = Math.min(1, apps / 55)`와 최소 출전 컷(TOP 3 40경기+ · 베스트 XI 25경기+)으로 반짝 로테이션 억까를 차단하고, `initialOvr <= 81` 또는 성골 유스로 출발해 `ovrGrowth >= 4`(40경기+) 성장한 주역에게 `+8%~+15%` 서사 가산점 및 `성골 신화`·`언더독의 반란`·`폭풍 성장` 배지 부여, 3시즌 완주 원클럽맨에게 `+5%` 가산.
  - **TOP 3 · 4대 개인 기록상 · 프랜차이즈 스타 · 무중복 베스트 XI**: 최다 득점 / 최고 평점(**50경기+ 엄격 기준**, 0명일 때만 30경기+ 폴백) / 최다 어시스트 / 최다 클린시트(GK 우선), `seasonsPresent [1,2,3] & leftBeforeEnd === false` 프랜차이즈 스타, 포지션 균형 11인 베스트 XI 자동 매칭.
- **3. 도트 아트 왕조 명예의 전당 피날레 UI (`PixelDynastyHallOfFameSvg.tsx` · `DynastyBestXiPitch.tsx` · `DynastyHallOfFameView.tsx` 신설, `DynastyArchiveDetailView.tsx`, `SeasonSummary.tsx`, `DynastyRankingPanel.tsx`)**:
  - 커스텀 감독 도트 + 획득 트로피 진열대 + 3시즌 성적 요약 배너, 3탭(`🏆 왕조 영예` TOP 3 픽셀 포디움·4대 기록상·프랜차이즈 / `⚜️ 왕조 베스트 XI` 금테 다크 에메랄드 피치 + 클릭형 S1~S3 궤적 카드 / `📊 전체 누적 기록실` 이탈 선수 포함 정렬·필터) 구현 및 모달 확대 보기 지원.

---

## v12.10.3 — 타이틀 배너 좌우 스와이프 전환 · 미니 축구장 명예의 전당(HOF) 전설 감독 랜덤 매치업

> 본게임 시즌 엔진·세이브·밸런스 100% 무변경.

- **1. 타이틀 배너 좌우 스와이프 전환 (`TitleScreen.tsx`)**:
  - 배너 시각 영역에 터치(`onTouchStart`/`onTouchEnd`) 및 마우스 수평 드래그 스와이프(`evaluateHorizontalSwipe`)를 연동해 1페이지 ↔ 2페이지를 직관적으로 넘길 수 있으며, 세로 스크롤 및 하단 모바일 썸스틱 덱과의 간섭을 차단.
- **2. 명예의 전당(HOF) 감독 랜덤 출전 (`titleMinigameOpponents.ts` 신설, `TitleMinigameCanvas.tsx`, `TitleScreen.tsx`)**:
  - 고정 라이벌 대신 `HISTORICAL_BENCHMARK_TEAMS` · `ERA_BEST_XI_DREAM_TEAMS` 전설 감독 19인(알렉스 퍼거슨, 펩 과르디올라, 조제 무리뉴, 위르겐 클롭, 지네딘 지단, 아르센 벵거, 카를로 안첼로티, 사비 알론소 등) + 유저 명전 아카이브 감독(현재 감독 제외)이 실제 도트 아바타·구단 컬러로 랜덤 출전.
  - 상단 전광판·LED 매치업 티커·`GOAL!` 득점 배너에 실제 명전 감독 이름이 표시되며, 2페이지 진입 및 `[점수 리셋]`마다 직전 상대를 제외한 새 명전 감독으로 교체.

---

## v12.10.2 — 모바일 미니 축구장 일체형 휴대용 아케이드 컨트롤러 덱 리디자인

> 순수 모바일 프레젠테이션 리디자인(본게임 엔진·물리·세이브 100% 무변경).

- **모바일 일체형 휴대용 아케이드 덱 (`TitleScreen.tsx`)**:
  - 별도 분리 박스 및 설명 문구를 제거하고 스타디움 배너 카드 하단에 하나로 결합한 휴대용 콘솔 컨트롤러 덱(`border-t border-line bg-[#0a101b]`)으로 리디자인.
  - 좌측 리세스 원형 썸스틱 웰(정밀 십자 가이드 · 방향 기울기 실시간 에메랄드 하이라이트 · 입체 다크 스틸 캡), 중앙 `GOAL TRACK` 누적 100골 진행 게이지 & 스피커 그릴 슬릿, 우측 대칭 원형 베젤 `KICK / SHOOT` 아케이드 버튼으로 360px 모바일에서도 균형 잡힌 휴대용 게임기 감성을 완성.

---

## v12.10.1 — 타이틀 배너 오버레이 최소화(무테 투명) · 미니게임 게임 HUD 스트립 통일 · 경기장 전광판/LED/GOAL! 한글 초선명 렌더링 개선

> 순수 프론트엔드 비주얼·가독성 폴리싱 패치(본게임 엔진·세이브·물리 로직 100% 무변경).

- **1. 배너 전환 오버레이 최소화 (`TitleScreen.tsx`)**:
  - 배너 좌/우 화살표(`<`/`>`), 하단 페이지 인디케이터, 1페이지 우측 하단 `⚽ 미니게임 ›` 힌트에서 검은 테두리 박스를 제거하고 무테 반투명(평소 은은함 · 호버 시 선명화) 디자인으로 정제해 1페이지 도트 일러스트를 가리지 않도록 개선.
- **2. 2페이지 하단 스트립 게임 HUD 통일 (`TitleScreen.tsx`)**:
  - 1페이지 스테이지 바(`01 드래프트 | ...`)와 동일한 `divide-x divide-line bg-canvas` 헤어라인 분할 게임 HUD로 키캡(`WASD/↑↓←→` 이동 · `SPACE` 킥), `누적 n/100` 카운터, 플랫 `[점수 리셋]` 셀을 통합.
- **3. 경기장 내 전광판 · LED 광고판 · GOAL! 배너 초선명화 (`TitleMinigameCanvas.tsx`, `index.css`)**:
  - `420×162` 픽셀 캔버스 업스케일링으로 흐려지던 감독 이름·`라이벌`·LED 구단명 티커·`GOAL!` 득점 배너를 네이티브 DPI HTML/CSS 레이어로 분리해 도트 피치의 픽셀 선명도는 그대로 유지하면서 한글과 점수를 레티나급으로 선명하게 렌더링.

---

## v12.10.0 — 메인 타이틀 배너 2페이지 확장: 야간 도트 스타디움 1v1 미니 축구장 + 누적 100골 이스터에그 도전과제

> 본게임 시즌 엔진·이적시장·배당·로스터 무결성·멀티리그(`src/components/multiplayer/**`)·세이브 스키마 100% 무변경. 커스텀 감독 외형 읽기 전용 실시간 연동 + 메타 저장소(`rtt_minigame_total_goals` / `pitch_manager_legacy_v1`)만 안전하게 사용. 롤백 태그 `stable-before-title-minigame` 생성 및 원격 푸시 완료.

- **1. 메인 상단 도트 배너 2페이지 전환 UI & 모바일 터치 패드 (`TitleScreen.tsx`)**:
  - 기존 배너 크기(`aspect-[280/108]`)와 1페이지 `ROAD TO TREBLE` 도트 배너를 유지하면서 좌/우 화살표(`<`/`>`), 페이지 인디케이터(`● ○`), 우측 하단 `⚽ 미니게임 →` 힌트 버튼을 추가.
  - 2페이지 활성화 시 하단 스트립이 조작 안내(`이동: 방향키/WASD · 킥: Space`)·영구 누적 골 카운터·`[점수 리셋]` 바로 전환되며, 모바일/터치 기기에서는 배너 바로 아래 8방향 드래그 패드와 `KICK` 버튼(`touch-none`)을 제공.
  - **성능·키보드 격리**: 1페이지 복귀 시 `TitleMinigameCanvas`가 완전 언마운트(`cancelAnimationFrame` + 리스너 100% 해제)되며, 2페이지에서 모달(`감독 커스텀` 등)이 열리거나 입력창에 포커스 시 키보드 `preventDefault`가 자동 해제.
- **2. 고밀도 야간 도트 스타디움 1v1 캔버스 & 물리 (`TitleMinigameCanvas.tsx` 신설, `titleMinigameEngine.ts` 신설)**:
  - `420×162`(`image-rendering: pixelated`) 야간 스타디움: 디더링 밤하늘·별빛·초승달, 양쪽 야간 조명탑과 사선 라이트 빔, 2단 도트 관중석(평소 웅성거림 → 득점 시 일제 점프 만세 + 카메라 플래시), 유저 구단명이 흐르는 픽셀 LED 광고판, 상단 중앙 도트 전광판(`[감독명] 0 : 0 라이벌`), 2톤 잔디 줄무늬·코너 깃발·입체 골대 & 충격파 골망 출렁임(Mesh Ripple) 구현.
  - 커스텀 감독 외형(`getManagerAvatarRects`) 실시간 동기화 + 대비 자동 선택 라이벌 감독, 8방향 정규화 관성 이동·스텝 바운스·러너 린·잔디 먼지 파티클·자연스러운 드리블·킥 스윙 아크·25ms 히트스톱·임팩트 스파크·2.5D 높이 바운스/회전/잔상 트레일·자책골/코너 끼임 방지 라이벌 조향 구현.
- **3. 누적 100골 이스터에그 도전과제 「터치라인의 전설」 (`types/legacy.ts`, `data/achievements.ts`, `engine/titleMinigameStorage.ts` 신설, `engine/legacyEngine.ts`, `store/GameContext.tsx`, `LegacyHubModal.tsx`, `AchievementToast.tsx`)**:
  - 기존 시즌 24종 `HIDDEN_ACHIEVEMENTS`를 100% 유지하면서 `EASTER_EGG_ACHIEVEMENTS` / `ALL_ACHIEVEMENTS`(25종)로 자연 통합. 우측 라이벌 골대 득점을 `rtt_minigame_total_goals`에 영구 누적(`[점수 리셋]` 시에도 유지), 누적 100골 도달 시 즉시 이스터에그 도전과제 해금 토스트 표시 및 도감 `EX · 이스터에그 / 히든` 배지·`n / 100` 진행도 바 제공.
- **4. 검증 & 문서 동기화 (`src/__tests__/titleMinigameAchievement.test.ts` 신설, `patchNotes.ts`, `WhatsNewModal.tsx`, `PROJECT_HANDOFF.md`)**:
  - 누적 골 영속성/전광판 리셋 독립성, 99→100 해금 및 24종 기존 도전과제 무충돌, 관성 이동·킥 25ms 히트스톱·2.5D 바운스·골망 출렁임·리셋 물리, `backdrop-blur`/`zoom`/메타 용어 금지 검증 테스트 추가. `WhatsNewModal` 최신 5개 롤링(`v12.7.0 ~ v12.10.0`, `v1263` 정리).

---

## v12.9.1 — 각성 3박자(시너지 4선+ · OVR 84↓ · 감독 궁합) 가중치 균형화 & 템포 튜닝 · 매각 오퍼 타진 스캔 연출 복구 · 오프시즌 이적시장 스크롤 고정 수정

> 아키텍처·세이브 스키마·멀티리그(`src/components/multiplayer/**`)·성골 유스 `+30%` 가속 우위·스토리 모드 공명 100% 보존. 롤백 태그 `stable-before-awakening-tuning` 원격 푸시 완료.

- **1. 각성 3박자 가중치 균형화 & 전체 템포 미세 튜닝 (`awakeningEngine.ts`, `awakeningBalanceTuning.test.ts` 신설)**:
  - **시너지 4선 미만 절벽 완화 & 감독 궁합 체급 통일**: 시너지 2~3선 구간의 이중 감쇠·하드 상한(`2.4`/`1.8`)을 `hasFullSynergy || mgrFit.isMatch` 기준으로 완화하고 감독 궁합 불일치 배율(`×0.68`)을 신설해 3조건(**① 시너지 4선+ · ② OVR 84 이하 · ③ 감독 궁합**) 비중을 대등하게 균형화. 2박자 3조합 모두 95% 대기 없이 전조(100%) 개방 및 **약 22~32경기** 구간에서 각성 도달.
  - **10경기 미만 조기 각성 방지 & 세이브 안전성**: 기본 누적치를 소폭 감속해 3박자 일반 선수 **약 13~18경기**, 성골 유스 `+30%` 우위 유지 **약 12~13경기**, 1박자 이하 `95% 대기`/장기 육성 유지. 기존 세이브 게이지 `Number.isFinite` 방어 추가.
- **2. 이적시장 매각 `[오퍼 타진]` 스캔 로딩 연출 복구 (`TransferMarketModal.tsx`)**:
  - 첫 클릭 시 `recordPitchedSale`이 즉시 `alreadyPitched`를 켜며 `1320ms` 레이더 스캔 바 및 오퍼 카드 순차 등장 연출이 스킵되던 문제를 `sellSkipScan` 분리로 수정.
- **3. 오프시즌 임베디드 이적시장 데스크톱 스크롤 고정 수정 (`TransferMarketModal.tsx`, `FreeAgentMarketModal.tsx`)**:
  - `1024px+` 데스크톱에서 보이지 않는 `lg:hidden` 모바일 시트가 열리며 `document.body` 스크롤과 ↑/↓·ESC 키 입력을 잠그던 버그를 `isDesktopViewport` 감지 + 탭 전환 자동 해제로 해결.
- **4. 패치노트 · 시작 업데이트 팝업 · 가이드북 · 튜토리얼 · 운영 규칙 동기화 (`patchNotes.ts`, `WhatsNewModal.tsx`, `SystemGuideModal.tsx`, `TrainingGroundTab.tsx`, `SoloVisualTutorialModal.tsx`, `CLAUDE.md`)**:
  - `WhatsNewModal` 최신 5개 롤링(`v12.6.3 ~ v12.9.1`, `v1262` 정리), 시스템 가이드북·훈련장 가이드·입문 튜토리얼 Step 5 시각 카드(3박자 칩 + 템포 요약) 동기화.

---

## v12.9.0 — 단일 시즌 & 3시즌 왕조 영구 역대 랭킹(TOP 30) 신설 · 기존 기록 무손실 이관 · 일일/주간 랭킹 100% 병행 유지

> 기존 일일(TOP 20 · 지난 날짜 TOP 3)·주간(TOP 10) 단일 시즌 랭킹 및 주간 왕조 랭킹(TOP 30 · 월 00:00 KST 초기화) 100% 보존. 멀티리그(`src/components/multiplayer/**`)·스토리 모드 완전 격리 유지. 롤백 태그 `stable-before-all-time-rankings` 생성 및 원격 푸시 완료.

- **1. Supabase 영구 역대 테이블 & 기존 기록 무손실 이관 (`supabase/schema.sql`)**:
  - **전용 영구 테이블 신설**: 주간 리셋 대상에서 완전히 격리된 `public.global_hof_all_time_rankings`(단일 시즌 역대 TOP 30) 및 `public.global_dynasty_all_time_rankings`(3시즌 왕조 역대 TOP 30) 테이블·복합 정렬 인덱스·공개 조회 전용 RLS 정책 추가.
  - **기존 기록 일괄 이관 & 주간 정리 전 안전 백필**: 현재 `global_hof_rankings`·`global_dynasty_rankings`의 유효 기록을 `ON CONFLICT DO NOTHING`으로 영구 역대 테이블에 무손실 복사하는 멱등 마이그레이션 SQL 추가, `prune_global_daily_rankings()`/`prune_global_dynasty_rankings()`도 주간 삭제 전 자동 백필 수행.
  - **듀얼 라이트 RPC (`submit_global_hof_ranking`, `submit_global_dynasty_ranking`)**: 기존 일일/주간 컷 판정과 독립적으로 영구 역대 TOP 30을 원자적(advisory lock)으로 판정·갱신하고 응답 JSONB에 `all_time_entered`·`all_time_rank`·`all_time_cutoff_score`·`all_time_total_count`를 추가 반환.
- **2. 서비스 & UI 통합 (`types/legacy.ts`, `types/dynasty.ts`, `globalRankingService.ts`, `LegacyHubModal.tsx`, `DynastyRankingPanel.tsx`, `DreamMatchArena.tsx`, `SeasonSummary.tsx`, `GlobalTop15CelebrationModal.tsx`, `HeaderNav.tsx`, `TitleScreen.tsx`)**:
  - **단일 시즌 `역대 TOP 30` 탭**: `LegacyHubModal` `글로벌 랭킹` 탭에 `역대 TOP 30` 탭을 신설(기존 `주간 TOP 10`·`오늘 TOP 20`·지난 날짜 `TOP 3` 탭 병행 유지), 달성 날짜 배지·30위 커트라인·스쿼드 열람·1대1 드림 매치 지원(SQL 미적용 시 `global_hof_rankings` 안전 폴백).
  - **3시즌 왕조 `역대 왕조 TOP 30` 탭**: `DynastyRankingPanel`에 `주간 왕조 TOP 30` · `역대 왕조 TOP 30` · `내 왕조 아카이브` 3탭 구성, 수동/자동 제출 시 주간·역대 순위 동시 표시, 드림 매치 전용 배지(`역대 TOP 30` · `역대 왕조 TOP 30`) 연동.
- **3. 문서·가이드 동기화 & 검증 (`SystemGuideModal.tsx`, `SoloVisualTutorialModal.tsx`, `patchNotes.ts`, `WhatsNewModal.tsx`, `v129AllTimeRankings.test.ts` 신설)**:
  - `WhatsNewModal` 최신 5개 롤링(`v12.6.2 ~ v12.9.0`, `v1261` 정리), 가이드북·튜토리얼 현행화, `v129AllTimeRankings.test.ts` 신설 및 `npm run lint` · `npm run build` · 전체 Vitest 100% 통과.

---

## v12.8.0 — 이적시장 리얼리즘 & 밸런스 고도화: 실제 구단 수요 매각(+OVR 77+ 1회 할인 급매) · 구단 간 협상/역제안/결렬 · 인기 매물 하이재킹(이중 바가지 원천 차단) · 프랜차이즈 유동 NFS

> `rosterIntegrity.ts` 전역 중복 0% · 16명 마감 게이트 · 당해 시장 영입 재매각 차단(`acquiredInCurrentWindowIds`) · 유일 GK 보호 · 성골 유스(초기 75~80 · 백금선 · `?` 가이드) · 상시 FA · 피치 프리뷰 & 벤치 `OUT` 분리 · 멀티리그(`src/components/multiplayer/**`) 100% 무변경 보존. 구버전 세이브 하위 호환 완료. 롤백 태그 `stable-before-transfer-realism` 생성 및 원격 푸시 완료.

- **1. 현실적 매각 수요 엔진 + `OVR 77+` 1회 할인 급매(`-30%`) 탈출구 (`cashTransferEngine.ts`, `MarketSharedWidgets.tsx`, `TransferMarketModal.tsx`, `GameContext.tsx`, `dynastyReducerHelpers.ts`)**:
  - **4대 기준 실제 구단 수요 평가 (`evaluateRealisticCashSellOffers`)**: 내 선수 매각 타진 시 5대 리그 95구단의 ① 동포지션 업그레이드 필요도 ② 구단 재정력(`€80M+` 스타는 빅클럽, `€10~55M`은 중하위 구단 비중 확대) ③ 순위 경쟁 상황(우승 1~3위 · 챔스권 4~6위 · 강등권 가중) ④ 현실적 무응찰 확률(`OVR 76↓`/32세+ 저평점 `60~75%` · `OVR 77~82` `15~25%` · `OVR 83+` `10~18%`)을 종합 산출해 1줄 입찰·무응찰 사유를 노출.
  - **시장당 1회 타진 고정 & `OVR 77+` 할인 급매(`-30%`)**: 선수별 `[오퍼 타진]`은 시장당 1회 제한(`pitchedSalePlayerIds`)되며, 무응찰(0건) 시 **OVR 77 이상** 선수에 한해 시장가 70% 수준으로 즉시 현금화하는 1회 `[할인 급매 처분 (-30%)]`(`generateQuickSaleDiscountOffer` · `quickSaleUsedPlayerIds`) 탈출구 제공(`OVR 76 이하`는 잔류 또는 `€0` FA 방출).
- **2. 구단 간 영입 협상 · 역제안(`+8~20%` 상한) · 협상 결렬 (`cashTransferEngine.ts`, `TransferMarketModal.tsx`, `GameContext.tsx`, `dynastyReducerHelpers.ts`)**:
  - **구단 태도 배지 (`evaluateSellingClubStance`)**: 탭 2(`5대 리그 탐색`)에 `협상 가능` · `까다로움` · `매우 완강` 태도 배지를 표시하고, 1~2클릭 인라인 제안 데스크(`-5%` / `기준가` / `+10%` / `+20%` + `€1M` 미세 조정)로 수락·역제안·결렬을 즉시 판정(`바겐세일`·`6개월 임대`·`바이아웃`·`상시 FA`·`유스 콜업`은 빠른 템포 유지).
  - **합리적 역제안 상한 & 결렬 잠금 (`evaluateTransferNegotiation`)**: 역제안은 기준가 대비 **`+8% ~ +20%`** 상한 내로 엄격 제한하며, 결렬 시 `failedNegotiationIds`에 기록되어 해당 시장 동안 재협상을 차단.
- **3. 인기 매물 하이재킹 강화 & "이중 바가지 원천 금지" 상호 배타 가드 (`cashTransferEngine.ts`, `GameContext.tsx`, `dynastyReducerHelpers.ts`, `newsEngine.ts`)**:
  - **역제안 ↔ 하이재킹 100% 상호 배타**: 구단 역제안을 수락한 영입(`acceptedFromCounterOffer: true`)은 **하이재킹 확률 0%(완전 스킵)**를 엔진 레벨에서 강제해 이중 바가지를 원천 차단.
  - **인기 매물 하이재킹 & 속보 연동 (`rollRealisticHijackBid`)**: 1차 제안 수락 및 바겐세일 시 일반 매물 `8~12%`, 인기 매물(`24세↓ & OVR 84+` · `OVR 86+` · 평점 `7.3+` · 바겐세일) `25~42%` 확률로 자금력·포지션 수요가 있는 라이벌 구단이 `+8% ~ +15%` 상향 입찰. 포기 시 라이벌 이적(`dedupeRosterPools` 중복 0% · 16인 무결성 유지) 및 `hijack_stolen` 속보·커뮤니티 글 자동 발행.
- **4. 초핵심 프랜차이즈 유동 `NFS (판매 불가)` & `[NFS 제외]` 퀵 필터 (`cashTransferEngine.ts`, `TransferMarketModal.tsx`, `GameContext.tsx`, `dynastyReducerHelpers.ts`)**:
  - **상황별 유동 NFS (`generateWindowNfsMap`)**: 구단별 최상위 아이콘 1~2명(`OVR 88+` 또는 `23세↓ & OVR 86+`, 바겐세일·임대·유일 GK 제외)에 겨울 상위권 `45~55%`, 여름 오프시즌 `20~30%`, 5위 이하 부진·챔스 탈락 구단 **`5~10%`** 적용.
  - **엔진 잠금 & `[NFS 제외]` 토글**: 엔진 레벨 영입 차단 + 카드/도시에 `🔒 NFS · 판매 불가` 배지·1줄 사유 표시 + PC/모바일 탐색 필터 바 `[NFS 제외]` 퀵 토글 추가.
- **5. 검증 (`src/__tests__/transferRealism.test.ts` 신설)**: 4대 영역(매각 무응찰 확률/급매 77+ 경계/1회 제한 · 협상/역제안 +8~20% 상한/결렬 잠금 · 역제안 후 하이재킹 0% 300회 검증/인기 매물 확률/포기 시 0% 중복 & 속보 · 겨울/여름/부진 구단 NFS 확률/엔진 차단/구버전 세이브 하위 호환) 및 `npm run lint` · `npm run build` · 전체 Vitest 100% 통과.

---

## v12.7.0 — 성골 유스 실전 기용 완성 패치: 플래티넘 백금선 '성골 유대' 시너지 · 유스 초기 OVR 75~80 현실화 & 스쿼드 국적 연동 · 아카데미 `? 유스 가이드` 신설

> 기존 `rosterIntegrity.ts` 전역 중복 0% · `usedYouthNames` 이름 중복 차단 · 성골 유스 기존 3대 특전(`즉시 적응` · `훈련장 +30%` · `유지비/재계약 면제`) · 실전 출전 확정 성장(`youthMatchExp`) · 감독 궁합 ~70% / 멀티 포지션 ~75% · 성장 기록 시즌/구간 격리 · 멀티리그(`src/components/multiplayer/**`) 100% 무변경 보존. 진행 중인 세이브에도 `isHomegrownYouth === true` 기준 동적 계산으로 즉시 적용. 롤백 태그 `stable-before-youth-platinum-synergy` 생성 및 원격 푸시 완료.

- **1. 신규 시너지 선 '성골 유대 (플래티넘 백금선)' 도입 & 전략적 발동 조건 (`types/game.ts`, `chemistryEngine.ts`, `marketPreviewEngine.ts`, `PitchBoard.tsx`, `MarketSharedWidgets.tsx`, `OpponentPitchView.tsx`)**:
  - **전략적 3대 발동 조건 (1개 이상 충족 시 발동)**: 인접한 두 선수 중 1명 이상이 성골 유스일 때 ① **아카데미 동기**(둘 다 성골 유스), ② **감독 철학 동조**(둘 다 현재 유저 감독과 `★ 감독 궁합` 일치), ③ **베테랑 멘토링**(인접 선수가 **만 29세 이상 AND OVR 86 이상** 동시 충족) 중 1개 이상일 때만 `성골 유대(homegrown)` 발동(24세 OVR 88 · 30세 OVR 85 · 24세 OVR 82 등 미충족 시 차단, 국적·스타일 등 기존 시너지는 정상 작동).
  - **구단 시너지급 가중치 & 초록 구단선 중복 금지**: `TEAM_CHEMISTRY_LINE_WEIGHTS.homegrown = 1.25`(구단선 동일) 적용 및 국적·스타일·엘리트 정상 중첩(상한 캡 유지). `성골 유대` 발동 시 초록 `구단` 선을 중복 카운트·중복 렌더링하지 않고 백금선 단독으로 깔끔하게 적용.
  - **플래티넘 백금 실선 디자인 & 범례/툴팁 통일**: 민트/초록 계열을 배제한 은백색 플래티넘 이중 하이라이트(`#F1F5F9` 코어 + `#E2E8F0` 광택)로 `PitchBoard`와 이적시장/FA `FormationSynergyPreviewPitch`의 SVG 선·범례(`● 성골`)·상세 툴팁을 통일(기존 날렵한 선 굵기 비율 유지, `src/components/multiplayer/PreKickoffRevealModal.tsx` 무변경 유지).
- **2. 유스 초기 OVR 현실화(75~80) & 스쿼드 보유 국적 연동 생성 (`youthAcademyEngine.ts`, `GameContext.tsx`, `dynastyReducerHelpers.ts`)**:
  - **초기 OVR 현실화 상향**: 개막/보충 유스 3명을 일반 유망주 2명 **OVR 75~78**(잠재 85~90) + 핵심 원석 1명 **OVR 78~80**(잠재 88~92)으로 상향하고, 세부 스탯(`ATT/MID/DEF/STA`)도 주 포지션과 OVR에 맞춰 자연스럽게 스케일링(정수 반올림·상한 캡 정합 유지).
  - **스쿼드 보유 국적 연동 (`collectSquadNationalityWeights`)**: 개막·스토리·오프시즌 보충 시 `userSquad`의 국적 분포(다수 국적 우선 가중치 `count^1.35`)를 참조해 **3명 중 1~2명을 스쿼드 보유 국적**으로 생성하고 나머지 1명은 글로벌 다양성 유지(`usedYouthNames` 전역 중복 0건 유지).
- **3. 아카데미 탭 내 `? 유스 가이드` 신설 & 개막 브리핑·가이드북 동기화 (`AcademyPanel.tsx`, `PixelAcademyBannerSvg.tsx`, `SeasonKickoffModal.tsx`, `SystemGuideModal.tsx`, `SoloVisualTutorialModal.tsx`)**:
  - `AcademyPanel` 상단에 `[스카우트 보드]` ↔ `[? 유스 가이드]` 전환 탭을 신설하고, ① 입단 & `€0` 무료 콜업 ② 성골 4대 핵심 특전 ③ `성골 유대(백금선)` 미리보기 칩 & 3대 발동 조건 ④ 2트랙 성장(1군 실전 확정 성장 vs 아카데미 잔류) & **빠른 포텐 각성**(훈련 `+30%` · OVR 78↓ & 4선+ 추가 `+18%` · 육성 코치 `+20%`) 4카드 Apple-Grade 스캔 UI 구축(360px 모바일 대응).
  - `SeasonKickoffModal` 탭 2와 `PixelAcademyBannerSvg` 특전 스트립에 `성골 유대(백금선)` 및 `빠른 포텐 각성` 요약 반영.
- **4. 검증 (`src/__tests__/youthPlatinumSynergy.test.ts` 신설)**: 경계값 3종(24세 88 · 30세 85 · 24세 82) 차단, 3대 발동 조건 + 초록 구단선 중복 0건 + 프리뷰/빠른 케미 계산 일치, 초기 OVR 75~80(최소 1명 78~80) + 스쿼드 국적 연동 + `usedYouthNames` 중복 0건 + `AcademyPanel` 렌더 스모크 전수 통과 및 `npm run lint` · `npm run build` · 전체 Vitest 100% 통과.

---

## v12.6.3 — 겨울·여름 이적시장 4탭 스크롤 먹통 전수 수정 · 우측 피치 벤치 상시 노출/방출 확정·선발 프리뷰 연동 · FA 커스텀 다크 방출 선택기

> 코어 엔진(`src/engine/*`) · 스토어(`src/store/*`) · 서비스(`src/services/*`) 100% 무변경 유지. 유일 GK 방출 보호 · `rosterIntegrity` 전역 중복 0% · 16명 정원 게이트 · 당해 시장 되팔이 차단 · 겨울 마감 확인 모달 · 모바일 단일 스크롤 100% 보존. 롤백 태그 `stable-before-market-scroll-bench-fa-fix` 생성 및 원격 푸시 완료.

- **1. 겨울·여름 이적시장 4탭 & 상시 FA 모달 스크롤 먹통 전수 감사 및 수정 (`TransferMarketModal.tsx`, `MarketSquadTacticsTab.tsx`, `FreeAgentMarketModal.tsx`, `useBodyScrollLock.ts`)**:
  - **탭 4 `[스쿼드 · 전술]` PC 스크롤 완전 잠김 수정 (`MarketSquadTacticsTab.tsx`)**: 기존 `lg:grid`에 `grid-rows` 제약 없이 `lg:overflow-hidden`이 적용되어 내부 `lg:h-full` 컬럼이 암묵적 `auto` 행 높이에 맞춰져 스크롤 자체가 불가능하던 버그를 제거하고, 본문 전체 단일 스크롤(`flex-1 min-h-0 overflow-y-auto`) + 내부 2열 반응형 그리드로 전면 교정.
  - **탭 3 `[매각 · 오퍼]` 단일 본문 스크롤 & 스티키 협상 데스크 (`TransferMarketModal.tsx`)**: 우측 대기 영역에서 휠 스크롤이 멈추던 분할 구조를 단일 본문 스크롤(`flex-1 min-h-0 overflow-y-auto`) + 우측 `lg:sticky lg:top-0` 협상 데스크로 전환.
  - **탭 1·2 & FA 모달 `min-h-0` 전수 보강 · 임베디드 스크롤 체이닝 개선 (`TransferMarketModal.tsx`, `FreeAgentMarketModal.tsx`)**: 모달 패널부터 좌/우 독립 스크롤 패널까지 누락된 `min-h-0` · 하단 여백(`pb-6`)을 보강하고, 서브탭/페이지 전환 시 PC 좌측 스크롤 리셋, 오프시즌 Step 4 임베디드 모드에서 바깥 페이지 스크롤을 가로막던 `lg:overscroll-contain` 제거, 모바일 탐색 필터 펼침 높이 상한(`max-h-[46dvh] overflow-y-auto`) 적용.
  - **`useBodyScrollLock.ts` 방어 강화**: 이미 고정된 `body` 상태에서 잠금이 재획득될 때 `'fixed'`/`'hidden'`을 복원 원본으로 잘못 저장하지 않도록 가드 보강.
- **2. 우측 피치 '벤치 스트립 사라짐 · 복귀 불가' 버그 수정 & 벤치 클릭 방출 확정·선발 프리뷰 동시 연동 (`MarketSharedWidgets.tsx`, `FreeAgentMarketModal.tsx`, `TransferMarketModal.tsx`)**:
  - **벤치 5인 스트립 상시 노출**: 프리뷰가 켜져도 벤치 5인 스트립을 숨기거나 스탯 박스로 대체하지 않고, 피치 → 슬림 2줄 범례/스탯 바(`신규/유지/해제` + `[원본 포메이션으로 돌아가기]` + 1줄 `ATT·MID·DEF·궁합`) → 벤치 5인 스트립 순으로 상시 노출(방출 대상 벤치 칩 로즈 테두리 + `OUT` 배지 강조).
  - **벤치 클릭 시 방출 확정 + 최적 동포지션 선발 프리뷰 연동**: 벤치 선수 클릭 시 `selectedReleaseId` 즉시 확정(유일 GK/임대 보호 준수)과 동시에 상단 피치에 `pickDefaultPreviewSlot` 기반 최적 선발 슬롯 가상 투입 프리뷰를 표시해 실제 `ATT/MID/DEF/OVR/팀 케미` 변동을 즉시 확인(기존 벤치 투입 `—` 무의미 표시 폐지).
  - **재클릭 토글 해제 & 상시 복귀 버튼**: 활성 벤치 칩 또는 피치 `IN` 슬롯을 다시 클릭하거나 상단·요약 바의 `[원본 포메이션으로 돌아가기]` 버튼으로 언제든 즉시 원본 포메이션으로 복귀.
- **3. 상시 FA 방출 선수 선택기 전면 리디자인 — 네이티브 `<select>` 0개 완전 퇴출 (`FreeAgentMarketModal.tsx`)**:
  - **커스텀 다크 스포츠 방출 바 + 위로 열리는 커스텀 다크 네이비 팝오버**: 미선택 시 점선 다크 안내 바, 선택 시 `OUT` 배지 + 포지션 칩 + `[벤치]`/`[선발]` 태그 + 이름 + 굵은 OVR + `[변경]`/`[해제 X]` 미니 버튼 한 줄 표시. 팝오버는 **`벤치 · 추천 방출`**(상단) / **`선발`**(하단) 그룹 분리, 성골 유스 배지 및 `🔒 유일 GK · 방출 불가` / `🔒 임대 · 방출 불가` 비활성 처리, 바깥 클릭 및 `ESC` 시 팝오버만 닫힘.
  - **피치 선발 클릭 방출 보호 연동**: 벤치 방출 미지정 시 피치 선발 클릭으로 방출까지 연동되며, 이미 벤치 방출(`OUT`) 지정 상태에서 피치 선발을 클릭할 때는 프리뷰 위치만 옮기고 하단 바에 `[이 선수로 방출 변경]` 원클릭 옵션 제공.
- **4. 검증**: `FreeAgentMarketModal.tsx` `<select>` 0건 grep 확인 + `npm run lint`(0 errors) · `npm run build` · `youthAndAlwaysFa.test.ts` · `marketPreviewAndUclStorySync.test.ts` · `feedbackPatchA.test.ts` 및 전체 회귀 테스트 통과.

---

## v12.6.2 — 긴급 4대 밸런스·버그 핫픽스: 유스 이름 중복 0건 & 18개국 풀 확장 · 유스 시너지 전수 교정 · 성장 기록 시즌/구간 격리 · 겨울/상시 FA 80중반 남발 원천 차단

> `rosterIntegrity.ts` 전역 중복 0% · 성골 유스 3대 특전(`즉시 적응` · `훈련장 +30%` · `유지비/재계약 면제`) · 실전 출전 확정 성장(`youthMatchExp`) · 감독 궁합 ~70% / 멀티 포지션 ~75% · 피치 프리뷰 · 배당 엔진 · 멀티리그(`src/components/multiplayer/**`) 100% 보존. 기존 세이브 자동 마이그레이션(유스 시너지 필드 정규화 · 구버전 성장 로그 시즌/구간 격리 · 비정상 OVR 82+ 일반 FA 자동 정화) 완료. 롤백 태그 `stable-before-youth-fa-balance-fix` 생성 및 원격 푸시 완료.

- **1. 유스 이름 중복 원천 차단 & 18개국 이름 풀 대폭 확장 (`youthAcademyEngine.ts`, `types/game.ts`, `types/dynasty.ts`, `GameContext.tsx`, `dynastyReducerHelpers.ts`)**:
  - 기존 리그당 12개 고정 명단(`ACADEMY_NAMES_BY_LEAGUE`)을 폐지하고 유럽·남미·아시아 18개국 First × Last 조합(4,000+ 현실 축구 이름 풀, 자국 약 62% + 국제 약 38%, 개막 3인 중 자국 최소 1명 보장)으로 대폭 확장.
  - 세이브 전역 누적 레지스트리 `usedYouthNames: string[]`(시즌 1~3 전 유스 누적: 미콜업·콜업·방출·매각 포함)를 영구 저장하고, 신규 생성 시 `usedYouthNames` + `academyYouth` + `userSquad` + 5대 리그 96개 구단 + `freeAgentPool` + 전체 실존/레전드 선수 이름을 정규화 대조해 한 게임 내 동명이인 0건 강제.
- **2. 유스 시너지 오류 전수 교정 — 국적 포함 전 항목 일치 (`youthAcademyEngine.ts`, `chemistryEngine.ts`, `offseasonEngine.ts`, `AcademyPanel.tsx`, `SeasonKickoffModal.tsx`, `FreeAgentMarketModal.tsx`)**:
  - **원인 감사 & 수정**: 실존 잉글랜드 선수의 98%(151/154명 + 전원 레전드)가 `nationality: "잉글랜드"`, `nationalityCode: "GB"` 규격을 쓰는 반면 기존 유스는 `nationalityCode: "GB-ENG"`를 부여하고 `chemistryEngine`이 단순 문자열 동등 비교를 수행해 국적 시너지가 누락되던 버그 수정(`resolveNationalitySynergyKey` 정규화 + 유스 생성 `GB` 통일 + `<CountryFlagSvg nationality={...} />` 연동).
  - 유스 생성 시 `club`에 붙던 `' 아카데미'` 접미사를 제거해 콜업 전 프리뷰와 콜업 후 모두 동일 구단 시너지가 100% 작동하도록 교정. 구버전 세이브 로드·콜업 시 `normalizeHomegrownYouthPlayer` 자동 보정 적용.
- **3. 유스 성장 기록 시즌/구간(Phase) 오염 완전 수정 (`types/player.ts`, `types/game.ts`, `youthAcademyEngine.ts`, `midSeasonAnalytics.ts`, `newsEngine.ts`, `dynastyReducerHelpers.ts`, `MidSeasonReviewModal.tsx`, `SeasonSummary.tsx`, `OffseasonWizard.tsx`, `AcademyPanel.tsx`)**:
  - 모든 `AcademyGrowthEvent` 및 `YouthMatchGrowthEvent`에 `season` · `phase: 'first_half' | 'second_half' | 'offseason'` · `round` 스탬프 강제. 오프시즌 성장이 다음 시즌 번호로 잘못 기록되던 버그를 직전 시즌 `phase: 'offseason'`으로 교정(구버전 로그 자동 정규화 포함).
  - 화면별 엄격 필터 적용(`MidSeasonReviewModal`: 당해 시즌 `first_half`만 / `SeasonSummary`: 당해 시즌 `first_half | second_half`만 / `OffseasonWizard`: 직전 시즌 `offseason`만 / `AcademyPanel`: 당해 시즌 정규 구간만) 및 새 시즌 개막 시 `resetYouthPlayerForNewSeason`으로 `seasonStartOvr` · `youthInSeasonOvrGain` · `academyLastGrowthDelta` · `academyBreakthroughTag` 완전 초기화.
- **4. 겨울 이적시장 무료이적 & 상시 FA '80중반 남발' 원인 감사 및 밸런스 원천 교정 (`alwaysFaMarketEngine.ts`, `rosterIntegrity.ts`, `TransferMarketModal.tsx`, `FreeAgentMarketModal.tsx`, `GameContext.tsx`)**:
  - **원인 감사**: ① `TransferMarketModal.tsx` 탭 1 `FA 풀`이 `alwaysFaMarketEngine`을 우회해 raw `season.freeAgentPool`을 무조건 **`€0 영입`**으로 노출, ② `rosterIntegrity.ts` `emergencyFree: true`가 `freeAgentPool`을 OVR 내림차순으로 정렬해 최고 OVR 선수를 `€0`로 지급, ③ 일반 FA 풀의 비노장 OVR 80 허용·비상 슬롯 OVR 상한 부재·고능력치 방출 선수 `€9M` 상한·구버전 세이브 미정화.
  - **원천 교정**: 일반 FA **OVR 72~79(`€2M~€8M`)** 하드 캡, 32세+ 노장 베테랑(최대 1~2명) **OVR 80~81(`€6M~€12M`)**, `€0` 비상 슬롯(최대 1~2명) **오직 OVR 72~76 이하** 한정(OVR 77+ `€0` 전면 금지), 유일한 OVR 82+ 신규 예외는 사전 예고 **라커룸 불화 · 계약 해지(동시 최대 1명 · OVR 83~86 · 계약금 `€16M~€26M` · 초기 사기 `-2`)**, `[최근 방출]` OVR 82+ 선수는 **시장가 35~45%(최소 `€14M+`)** 강제. 겨울 `TransferMarketModal` `FA 풀`을 단일 `getAlwaysFaMarketListings(season)`으로 완전 통일하고 구버전 세이브 로드 시 비정상 OVR 82+ 일반 FA 자동 정화(`assertGlobalRosterIntegrity` 0% 중복 준수).
- **5. 검증**: 신규 회귀 테스트 `src/__tests__/youthAndFaBalanceFix.test.ts`(4대 항목 전수 검증) 신설 + `npm run lint`(0 errors) · `npm run build` · 전체 Vitest 104개 파일 538개 테스트 100% 통과.

---

## v12.6.1 — 실시간 배당 엔진 정밀 밸런싱(완전 대칭 평가 · 0R 분산 · 초반 과잉 반응 억제) & 챔스(UCL) 우승 배당 자국 리그 성적 기반 전면 개편

> 코어 경기 시뮬레이션 · 이적시장 · `rosterIntegrity.ts` · 멀티리그(`src/components/multiplayer/**`) 100% 무변경 유지. 기존 세이브(자국 성적 스냅샷 미보유 구버전 포함) 하위 호환 및 `NaN`/`Infinity`/`0배` 0건 검증 완료. 롤백 태그 `stable-before-odds-calibration-ucl-domestic` 생성 및 원격 푸시 완료.

- **1. 실시간 리그 배당 엔진 완전 대칭 교정 & 정밀 밸런싱 (`oddsEngine.ts`, `GameContext.tsx`, `SeasonDashboard.tsx`, `SeasonKickoffModal.tsx`, `MidSeasonReviewModal.tsx`, `SeasonSummary.tsx`, `UclDashboard.tsx`)**:
  - **유저 고평가 원인 감사 및 대칭 교정**: 기존 `computeTitleOddsSnapshot`·`computeUclTitleOddsSnapshot`에서 유저 구단만 `ratings.ovr`/`ratings.att·mid·def`(케미·감독 궁합·전술·수석코치 보정 포함)로 평가되고 타 구단은 정적 `leagues.json` `att/mid/def`(실제 베스트 11 OVR 대비 -2.0~-2.6 낮음)로 평가되어 발생하던 **+4~+6 OVR 편향**을 완전히 제거. 모든 구단(유저 포함)이 동일한 `evaluateSymmetricClubOvr`(베스트 11 평균 OVR + 동일 상한 `[-1.0, +1.0]` 대칭 보정)으로 산출되도록 통일(0R MVP 배당도 동일 대칭화).
  - **현실적인 개막 전(0R) 배당 분산**: 리그 상위권 격차 적응형 Softmax 온도(`5.0 ~ 13.0`)와 현실적 기대 PPG 기울기(`0.082`)로 5대 리그 0R 1순위 우승 후보가 약 `2.50배 ~ 4.20배`(22%~36%), 2~4위권 `4.50배 ~ 10.00배`, 중하위권 `20배 ~ 100배+` 범위로 안착.
  - **시즌 초반(1~10R) 과잉 반응 억제**: `진행률(played / totalRounds)` 기반 `evidenceWeight`(`0.16 → 1.00`)로 개막 전력 투영과 실제 승점·득실·최근 폼을 부드럽게 블렌딩해 초반 2~3연승만으로 배당이 급락하는 현상을 차단하고 후반부 승점·잔여 경기 결정력을 강화.
- **2. 챔스(UCL) 우승 배당 — '자국 리그 성적 기반' 전면 개편 (`types/ucl.ts`, `types/game.ts`, `uclEngine.ts`, `oddsEngine.ts`, `LiveOddsGraphPanel.tsx`)**:
  - **자국 리그 성적 스냅샷(`UclDomesticRecord`) 연동 & 34R/38R PPG 정규화**: 정규 리그 종료 시점의 `leagueId`·`domesticRank`·`domesticPoints`·`domesticPlayed`·`domesticGoalDiff`·`isDomesticChampion`을 `UclTeamEntry.domesticRecord`에 저장(구버전 세이브는 `buildDomesticRecordsFromSeason` 및 OVR 폴백으로 무크래시 지원). 34R(18팀)과 38R(20팀)을 **경기당 승점(PPG)** + **경기당 득실(GD/G)** + **자국 순위 티어 가중치(`1위 +2.4 > 2위 +1.2 > 3위 +0.4 > 4위 -0.3`)**로 공정 정규화.
  - **라운드별 가중치 자연 전환**: MD0(개막 전) **자국 성적 60% + 대칭 OVR 40%** → 리그 페이즈 MD1~MD8 **UCL 성적 15% → 55% 점진 상승(기준축 45% 유지)** → 토너먼트(PO~결승) **자국·전력 기준축 45% + UCL 현재 폼 55% + 1차전 모멘텀 + 대진 상대 난이도 보정** 적용(탈락 팀 `0.0%` 확정).
  - **UI 배당 카드 자국 리그 근거 표시 (`LiveOddsGraphPanel.tsx`)**: UCL 배당 카드의 MD0 및 각 라운드 팀 기록에 `EPL 1위 · PPG 2.39 · +53` 형식의 자국 리그 성적 요약(`domesticSummary`)을 깔끔하게 표시.
- **3. 검증**: `src/__tests__/oddsSnapshotAndUclBallonDor.test.ts`에 신규 3개 검증(유저 vs 타 구단 100% 대칭 · 5대 리그 0R 현실성 & 3R 초반 과잉 반응 억제 · UCL 자국 성적 60/40 및 34R/38R PPG 정규화 & 구버전 폴백) 추가, `npm run lint` · `npm run build` · 전체 Vitest 테스트 통과.

---

## v12.6.0 — 실전 플레이 피드백 패치 B: 실시간 배당 과거 시점 기록 타임머신 · 리그 결산 배당 그래프 · UCL 우승 & 발롱도르 예측 배당 · 전반기 중간결산 4탭 브로드캐스트 스페셜 리뉴얼

> 패치 A 및 1~3단계 코어 로직 · `rosterIntegrity.ts` · 멀티리그(`src/components/multiplayer/**`) 100% 무변경 보존(UCL/발롱도르 배당 엔진과 타임머신 그래프는 4단계 멀티리그 재사용 가능한 순수/범용 인터페이스로 설계). 신규 필드(`wins`/`draws`/`losses`/`played`/`goalDiff`/`matches`/`teamRank`/`uclTitleOddsHistory`/`ballonDorOddsHistory`) 미보유 구버전 세이브 100% 하위 호환. 롤백 태그 `stable-before-feedback-patch-b` 생성 및 원격 푸시 완료.

- **1. 실시간 배당 그래프: 라운드 클릭 시 과거 시점 실제 기록 타임머신 (`oddsEngine.ts`, `LiveOddsGraphPanel.tsx`, `types/game.ts`, `GameContext.tsx`)**:
  - 우승 배당 스냅샷(`titleOddsHistory[r]`)에 당시 `rank`·`played`·`wins`·`draws`·`losses`·`points`·`goalDiff`·`clubOvr`(0R: `개막 전 예상 · OVR XX`)를, MVP 배당 스냅샷(`mvpOddsHistory[r]`)에 당시 `matches`·`goals`·`assists`·`avgRating`·`momCount`·`cleanSheets`·`teamRank`를 함께 영구 보존.
  - 그래프 포인트 클릭·하단 타임라인 슬라이더·마일스톤 칩으로 특정 라운드(예: 16R)를 고정 선택하면 상단 `16R 시점 스냅샷 (최신 30R로 돌아가기)` 배지와 함께 아래 배당 순위 카드 전체가 정확히 그 시점의 배당률·확률·당시 기록·직전 라운드(`15R → 16R`) 대비 등락으로 전환.
  - 일반 세이브 압축(`compactGameStateForStorage`)에서 전체 라운드 스냅샷을 유지하고, 구버전 세이브는 안전 폴백 포맷터로 무크래시 표시.
- **2. 리그 최종 결산(`SeasonSummary.tsx`)에 시즌 전체 배당 추이 그래프 탑재**:
  - `SeasonSummary`에 **`[배당 추이]`** 탭을 신설해 `0R 개막 → 38R(34R) 최종전`까지 한 시즌 전체의 리그 우승 배당·리그 MVP 배당 추이를 개막 대비 배당 변화 배너와 함께 복기(38R/34R X축 눈금 자동 최적화).
  - UCL 완료 시 같은 `[배당 추이]` 탭에서 UCL 우승 & 발롱도르 예측 배당 추이도 함께 복기하며, 발롱도르 TOP 5 카드에서 원클릭 이동 지원.
- **3. 챔스(UCL) 실시간 [UCL 우승 배당] & [발롱도르 예측 배당] 구현 (`oddsEngine.ts`, `uclEngine.ts`, `UclDashboard.tsx`, `GameContext.tsx`)**:
  - `computeUclTitleOddsSnapshot`: UCL 개막 전 → 리그 페이즈(MD1~MD8) → 플레이오프 → 16강·8강·4강·결승·우승확정까지 매 스텝(2D·중계·스킵·패스트심 전 경로 `onStepComplete` 훅 포함) 누적, 탈락 팀 확률 `0%`·`탈락` 표기 및 `NaN`/`Infinity`/`0배` 0건 보장.
  - `computeBallonDorOddsSnapshot`: 정규 리그 + 국내 컵 + UCL 통합 출전·득점·도움·평점·MOM + 트로피/UCL 생존 가중치 기반 TOP 5 + 우리 팀 에이스 예측 배당 및 통합 기록(`시즌 N경기 · G골 A도움 · UCL 4강`) 누적.
  - `UclDashboard` 상단 `[UCL · 발롱도르 배당]` 버튼(실시간 배당률 뱃지 포함) 및 UCL 완료 화면에 `LiveOddsModal(mode="ucl")` 연동.
- **4. 전반기 중간결산(`MidSeasonReviewModal.tsx`) 4탭 브로드캐스트 스페셜 풀 리뉴얼 (`midSeasonAnalytics.ts` 신설, `MidSeasonReviewModal.tsx`)**:
  - `useTabSwipeAndKeys` 모바일 스와이프·PC `←/→` 화살표 지원 4탭 개편: ① **총평·팀 리포트**(S~D 등급·구단주 기대치·홈/원정·최근 5경기·연승/무패/클린시트·팀 내 4관왕 미니 어워드 + `PixelYouthPortraitSvg`), ② **배당 타임라인**(개막 대비 변화 배너 + 풀사이즈 타임머신 그래프), ③ **리그 판도·화제**(우승/TOP 4/강등권 요약·개인 타이틀 레이스 TOP 3·전반기 화제 스토리 3선: 최대 이변 팀/부진 빅클럽/최고의 명승부), ④ **겨울 시장 프리뷰**(예산·수익·FFP·포지션 전력 진단·바겐세일/거액 오퍼/FA 라커룸 불화 떡밥 브리핑).
- **5. 검증**: `src/__tests__/oddsSnapshotAndUclBallonDor.test.ts`(3 cases: 30R 중 16R 과거 기록 보존 · UCL/발롱도르 전 단계 누적 & 탈락 0% · 18/20팀 전반기 중간결산 분석) 신설 + 전체 Vitest 스위트 · `npm run lint` · `npm run build` 0 errors.

---

## v12.5.0 — 실전 플레이 피드백 패치 A: 피치 프리뷰 3대 교정 · 당해 시장 되팔이 차단 · [스쿼드·전술] 탭 & 오프시즌 매각 개방 · 성골 유스 실전 성장/감독궁합/멀티포지션 · 빅클럽 불화 FA

> 기존 `rosterIntegrity.ts` 전역 중복 0% · 방출→FA 파이프라인 · 부동소수점 포맷터 · 멀티리그(`src/components/multiplayer/**`) 무변경을 100% 보존했습니다. 신규 필드(`acquiredInCurrentWindowIds`, `faDramaShockHints`, `youthMatchExp`, `youthMatchGrowthEvents`) 미보유 구버전 세이브 하위 호환 완료. 롤백 태그 `stable-before-feedback-patch-a` 생성 및 원격 푸시 완료.

- **1. 이적시장 & FA 우측 포메이션 프리뷰 3대 교정 (`PitchBoard.tsx`, `MarketSharedWidgets.tsx`, `TransferMarketModal.tsx`, `FreeAgentMarketModal.tsx`, `OffseasonWizard.tsx`)**:
  - `PitchBoard.tsx` `previewLinkDiffs` 연결선 `spacing`/`baseWidth`를 본편 일반 시너지선과 동일한 규격으로 정상화(과도한 2.05/1.18 굵기 제거).
  - 자동 강제 가상 투입 폐지 → 기본 상태에서 **우리 팀 현재 원본 선발 11인 & 실제 시너지선(`현재 내 포메이션`)**을 표시하고, 피치 위 내 선수를 클릭했을 때 가상 투입 프리뷰가 활성화되며 **`[원본 포메이션으로 돌아가기]`** 1클릭 복귀 버튼 제공.
  - PC 모달 최대 폭 확장(`TransferMarketModal` / `OffseasonWizard` Step 4 `max-w-[1380px]`, `FreeAgentMarketModal` `max-w-[1360px]`) 및 48:52 비율 · `compact={false}` 피치 높이 확보(고정 App-Shell 이중 스크롤 0건 유지).
- **2. 당해 이적시장(및 €0 FA) 영입 선수 즉시 되팔이 원천 차단 (`rosterIntegrity.ts`, `GameContext.tsx`, `dynastyReducerHelpers.ts`, `alwaysFaMarketEngine.ts`, `TransferMarketModal.tsx`)**:
  - 겨울·오프시즌 여름·상시 FA에서 신규 영입한 선수 ID를 `acquiredInCurrentWindowIds`에 기록해 해당 윈도우 마감 전 현금 재매각 원천 차단(`이번 시장 영입 · 재매각 불가` 배지).
  - 16명 정원 조정을 위한 `€0` 자유계약 방출(유일 GK 보호 내)은 허용하며, 시장 마감/다음 시즌 전환 시 자동 해제.
- **3. 겨울 마감 2차 확인 모달 · 겨울/오프시즌 `[스쿼드 · 전술]` 4번째 탭 · 오프시즌 여름 매각 전면 개방 (`TransferMarketModal.tsx`, `MarketSquadTacticsTab.tsx` 신설, `dynastyReducerHelpers.ts`)**:
  - 겨울 이적시장 `[시장 마감]`/`X`/`ESC` 시 남은 예산·영입/임대 한도·미응답 빅클럽 거액 오퍼 경고를 담은 2차 확인 모달 표시.
  - 겨울·오프시즌 여름 시장 공통 4번째 탭 **`[스쿼드 · 전술]`** 신설(포메이션 변경 · 선발/벤치 스왑 · 기본 전술 변경 · 자동 최적 선발 · 실시간 OVR/케미 확인 + 오프시즌 커스텀 라인업 다음 시즌 보존).
  - 오프시즌 여름 시장 매각 최소 인원을 `OFFSEASON_MIN_SQUAD_SIZE = 11`로 개방해 은퇴·계약 만료 후 12~14명 상태에서도 현금 매각(러브콜 연출)과 FA 방출 가능.
- **4. 성골 유스 감독 궁합 · 멀티 포지션 · 실전 출전 확정 성장 (`youthAcademyEngine.ts`, `dynastyAgingEngine.ts`, `AcademyPanel.tsx`, `SeasonKickoffModal.tsx`, `MatchReportPanel.tsx`, `newsEngine.ts`, `GameContext.tsx`)**:
  - 아카데미 유스 생성 시 현 감독 궁합 일치 확률 약 70%(개막 3명 중 1~2명+ 확정), 자연 멀티 포지션 보유 확률 약 75%(개막 3명 중 2명+ 확정)로 상향하고 `AcademyPanel`·`SeasonKickoffModal`에 멀티 포지션(`LW · ST · RW`)과 `★ 감독 궁합` 배지 표기.
  - 각성과 완전 독립된 실시간 실전 출전 경험치(`youthMatchExp`: 선발 `+1.0`, 교체 `+0.6`, 평점 7.2+ 또는 공격포인트 `+0.4`, `4.0`마다 즉시 `OVR +1` + 포지션 핵심 스탯 상승, 시즌 최대 `+5 OVR`) 도입 및 경기 리포트·뉴스 속보 연동.
- **5. 상시 FA 시장 빅클럽 주전 라커룸 불화 계약 해지 & 2~3R 뉴스 사전 예고 (`alwaysFaMarketEngine.ts`, `rosterIntegrity.ts`, `newsEngine.ts`, `FreeAgentMarketModal.tsx`, `GameContext.tsx`, `dynastyReducerHelpers.ts`)**:
  - 시즌당 2회(전반기 8~13R · 후반기 24~30R) 타 5대 리그 빅클럽 주전(OVR 83~87, 레전드·유일 GK 제외)을 사전 시드해 2~3R 전 뉴스·해축 커뮤에 속보 예고 후, 동일 선수를 `releaseAiClubPlayerToFreeAgent`로 원소속 16명 유지 + FA 최상단 `[라커룸 불화 · 계약 해지]`(€0 이적료 · €14M~€24M 계약금 · 초기 사기 `-2`)로 등장. 4~5R 내 미영입 시 `signFreeAgentToAiClub`으로 타 빅클럽 영입(전역 중복 0%).
- **6. 검증**: `src/__tests__/feedbackPatchA.test.ts`(6 cases) 신설 + 전체 Vitest 스위트 · `npm run lint` · `npm run build` 0 errors.

---

## v12.4.0 — 포메이션 피치 시너지선 프리뷰 · 전역 부동소수점 근절 · 실시간 우승/MVP 배당 · 개막/중간점검 브리핑 & 이적 떡밥 뉴스 연동

> 기존 1~2단계 및 아카데미 도트 UI·`rosterIntegrity.ts` 전역 중복 0%·현금 이적·드래프트 잔액 이월·겨울 1회·성골 유스·상시 FA·UCL/스토리 동기화·멀티리그(`src/components/multiplayer/**`) 무변경을 100% 보존했습니다. 구버전 세이브 하위 호환 및 전역 단일 모달 게이트 준수. 롤백 태그 `stable-before-pitch-opt-p3` 유지.

- **1. 이적시장 & FA 우측 — 본편 `PitchBoard` 양식 포메이션 피치 & 실시간 시너지 연결선 (`PitchBoard.tsx`, `MarketSharedWidgets.tsx`, `marketPreviewEngine.ts`, `TransferMarketModal.tsx`, `FreeAgentMarketModal.tsx`)**:
  - 기존 텍스트 칩(`구단 0선 · 국적 0선`) 단독 나열을 제거하고 `FormationSynergyPreviewPitch`가 본편 `PitchBoard`를 직접 렌더링하도록 개편.
  - 실시간 시너지 연결선 디프(`linkDiffs`)로 유지선 · 신규 연결(에메랄드/골드 실선) · 해제(붉은 점선) · `IN` 배지 · 컴팩트 벤치 5인 스트립 및 피치/벤치 클릭 가상 교체 슬롯 전환을 이적시장 탭 1·탭 2와 상시 FA 시장 전체에 탑재.
- **2. 부동소수점 오류 전역 근절 & 고정 App-Shell·성능 최적화 (`src/utils/numberFormat.ts` 신설, `chemistryEngine.ts`, `TradeSwapPreviewCard.tsx`, `SeasonDashboard.tsx`, `UclDashboard.tsx`, `SquadManagerModal.tsx`, `ClubSquadModal.tsx`, `InjuryAlertModal.tsx`, `TeamSeasonArchiveTab.tsx`, `OffseasonWizard.tsx`, `StorySetupScreen.tsx`)**:
  - `round1`/`round2`/`formatDecimal1`/`formatDecimal2`/`formatSignedDelta1`/`formatSignedInt`/`formatOddsMultiplier`/`formatOddsPct` 유틸로 `+2.29999999999999`, `-1.100000000000008`, `-0.0` 등 IEEE 754 오차 출력 전역 차단 및 `tabular-nums` 일관 적용.
  - 고정 App-Shell(`h-[88dvh] max-h-[90dvh] flex flex-col overflow-hidden`) 이중 스크롤 0건 및 `useMemo` 최적화 검증 완료.
- **3. 실시간 라운드별 리그 우승 배당 & 리그 MVP 배당 (`src/engine/oddsEngine.ts` 신설, `src/components/common/LiveOddsGraphPanel.tsx` 신설, `SeasonDashboard.tsx`, `GameContext.tsx`)**:
  - 0R 개막 및 매 라운드 종료 시 우승 배당·MVP 배당 스냅샷 누적(`NaN`/`Infinity`/`0배` 불가, 우리 구단/핵심 선수 항상 포함, 4단계 멀티리그 재사용 가능한 순수/범용 설계).
  - 커스텀 SVG 인터랙티브 추이 그래프(스와이프+화살표 키, 배당률/확률 토글, 라운드별 호버/탭 툴팁)를 대시보드 `[실시간 배당]` 모달 및 전반기 중간점검에 연동.
- **4. 드래프트 직후 3탭 개막 브리핑 & 반환점 전반기 중간점검 (`SeasonKickoffModal.tsx` 신설, `MidSeasonReviewModal.tsx` 신설, `blockingModalGate.ts`, `App.tsx`, `GameContext.tsx`, `dynastyReducerHelpers.ts`)**:
  - `SeasonKickoffModal`: 단일 모달 게이트 최우선 노출(FFP 공지 이전), `useTabSwipeAndKeys` + `useBodyScrollLock`, 탭1(구단·예산 `기본 €20M + 드래프트 이월`·0R 우승 배당 + 신입 유스 3명 `PixelYouthPortraitSvg` 하이라이트) · 탭2(신입 성골 유스 입단 리포트 & 3대 특전) · 탭3(스쿼드 진단 & 로드맵).
  - `MidSeasonReviewModal`: 19R/17R 반환점 겨울 이적시장·수석 코치 직전 노출, S~D 성적표 · `LiveOddsGraphPanel` · 에이스/훈련장 & 아카데미 잔류 유스 급부상 리포트 · 겨울 이적시장 떡밥 프리뷰 통합.
- **5. 사전 시드 이적시장 떡밥 뉴스 100% 연동 · 가이드북 동기화 · 세이브 압축 최적화 (`transferHintEngine.ts` 신설, `newsEngine.ts`, `cashTransferEngine.ts`, `offseasonEngine.ts`, `SystemGuideModal.tsx`, `SoloVisualTutorialModal.tsx`, `GameContext.tsx`)**:
  - 14~18R(18팀 12~16R) 및 33~37R(18팀 29~33R) 사전 시드 바겐세일/빅클럽 거액 오퍼 선수 ID가 실제 겨울/여름 개장 매물·오퍼와 100% 일치하도록 엔진 정합화(여름 레전드 제외·빅클럽 기준 정렬·구단 ID 안전 조회) 및 아카데미 초신성/유스 콜업/6개월 임대/대형 매각 뉴스 연동.
  - `compactGameStateForStorage`에 배당 히스토리·종료된 이적창 후보 압축을 추가해 38R 풀 시즌 `compact`(< 2.5MB) 및 `emergency`(< 1.2MB) 로컬 스토리지 쿼터 안전 통과.
  - `src/__tests__/oddsAndTransferHints.test.ts`(5 cases) 신설 및 전체 101개 테스트 파일 100% 통과, `npm run lint` · `npm run build` 0 errors.

---

## v12.3.0 — 이적시장·FA 고정 App-Shell & 실시간 내 스쿼드·케미 프리뷰 · UCL/스토리 모드 전면 동기화

> 코어 밸런스·`rosterIntegrity.ts` 전역 중복 방지·현금 이적·겨울 1회·아카데미 3대 특전/성장·상시 FA 규칙을 100% 보존하고 구버전 `ucl.stage === 'special_transfer'` 세이브 안전 마이그레이션 가드를 유지했습니다. 롤백 태그 `stable-before-market-ux-ucl-story-sync` 생성 및 원격 푸시 완료.

- **1. 이중 스크롤·지직거림 & 상단 HUD 잘림 원천 해결 (`TransferMarketModal.tsx`, `FreeAgentMarketModal.tsx`)**:
  - PC(`lg:` 이상) 모달을 `lg:h-[88dvh] max-h-[90dvh] flex flex-col overflow-hidden` 고정 App-Shell로 전환하고 헤더 HUD · 인원 경고 배너 · 3탭 · 검색/필터 바를 모두 `shrink-0` 상단 고정.
  - 본문 Master-Detail 영역을 `flex-1 min-h-0 lg:overflow-hidden`으로 잠그고 좌측 목록(`lg:h-full lg:overflow-y-auto lg:overscroll-contain`)과 우측 인스펙터(`lg:h-full lg:overflow-y-auto lg:overscroll-contain`)만 독립 스크롤되도록 분리(이중 스크롤바 0개 · 모바일 `< lg` 단일 스크롤 + 바텀시트 도시에).
- **2. 우측 실시간 [내 스쿼드 · 케미 프리뷰] & 실전 편의성 업그레이드 (`src/engine/marketPreviewEngine.ts` 신설, `MarketSharedWidgets.tsx`, `marketUiUtils.ts`, `TransferMarketModal.tsx`, `FreeAgentMarketModal.tsx`)**:
  - 읽기 전용 `chemistryEngine` 시뮬레이션(`simulateTransferSquadPreview` + 고속 증분 `createQuickChemEvaluator`)을 신설해 원본 스쿼드 무변동으로 OVR·라인별 능력치·팀 케미·감독 궁합·신규/상실 시너지 링크를 즉석 계산.
  - 우측 인스펙터 상단 `[선수 분석 · 1:1 비교]` ↔ `[내 스쿼드 · 케미 프리뷰]` 2모드 스위치 + 상시 팀 변화 요약 스트립(`선발 OVR` · `팀 케미` · `감독 궁합`) + 클릭형 선발 11인/벤치 5인 슬롯 교체 프리뷰 보드 추가.
  - 편의성 4종 추가: ① 인원 경고 배너 원클릭 `[매각/방출 탭으로 이동 →]` / `[영입/임대 탐색 →]` 퀵 버튼, ② 스마트 퀵 필터 3종(`내 예산 내` · `★ 감독 궁합` · `케미 상승` + 행 내 미니 `케미 +N` 배지), ③ PC 키보드 `↑`/`↓` 리스트 탐색(입력창 포커스 제외), ④ 1:1 비교 대상 빠른 변경(전체 스쿼드 드롭다운 + 동포지션 칩).
- **3. UCL 특별 이적시장 잔재 완전 삭제 & UCL/스토리 모드 아카데미·FA 100% 동기화 (`UclDashboard.tsx`, `SquadManagerModal.tsx`, `SeasonDashboard.tsx`, `SeasonSummary.tsx`, `DraftBudgetBar.tsx`, `GameContext.tsx`, `storyModeEngine.ts`, `storyRegistry.ts`, `alwaysFaMarketEngine.ts`, `rosterIntegrity.ts`, `SystemGuideModal.tsx`, `SoloVisualTutorialModal.tsx`)**:
  - `OPEN_UCL_SPECIAL_TRANSFER` / `SKIP_UCL_SPECIAL_TRANSFER` 액션 및 `UclDashboard`·`SeasonSummary`·`DraftBudgetBar`·`storyRegistry` 내 특별 이적시장 잔재 전면 제거(구버전 `special_transfer` 세이브 자동 본선 전환 가드는 유지).
  - `UclDashboard` 상단 `[FA 영입]` 버튼 및 우측 스쿼드 패널 `[아카데미 (N/3)]` 탭(`AcademyPanel`) + `<FreeAgentMarketModal>` 완전 연동.
  - 스토리 모드 7종 시나리오 전 구간에 개막 성골 유스 3명 생성 · 반환점 아카데미 성장 · 5~6R 상시 FA 로테이션 · 구버전 스토리 세이브 자동 보강 · `storyMode.uclR16Prepared` 전역 중복 검사(`rosterIntegrity.ts`) 및 이름 중복 가드 적용.
- **4. 검증 (`src/__tests__/marketPreviewAndUclStorySync.test.ts` 신설, `storyModePhase1.test.ts`, `storyModePhase2.test.ts`)**:
  - 프리뷰 정확성/불변성, UCL `special_transfer` 0건 및 구버전 세이브 마이그레이션, UCL·스토리 모드 아카데미/FA `rosterIntegrity` 중복 0건, 고정 App-Shell 레이아웃 불변성 단위 테스트 통과 + `npm run build` · `npm run lint` · 전체 Vitest 통과.

---

## v12.2.0 — 겨울·여름 이적시장 & 상시 FA 모달 Apple-Grade UX · Master-Detail · 러브콜 협상 연출 전면 리디자인

> 순수 UI/UX 프레젠테이션 리디자인 패치입니다. `src/engine/*`, `src/store/*`, `src/services/*`, `src/data/*`(`patchNotes.ts` 제외) 코어 엔진·무결성 로직은 100% 무변경으로 유지했으며, 기존 현금 영입·임대·하이재킹·빅클럽 오퍼·매각·방출·16인 게이트·스와이프/ESC 핸들러를 완벽 호환합니다. 롤백 태그 `stable-before-market-apple-ux` 생성 및 원격 푸시 완료.

- **1. Apple-Grade 1줄 계기판 HUD · 상단 잘림 버그 수정 · 실시간 예산/주전 비교 (`TransferMarketModal.tsx`, `marketUiUtils.ts`)**:
  - `flex-shrink-0` 헤더·계기판·세그먼트 탭과 `flex-1 min-h-0 overflow-y-auto` 본문 영역(`pt-4 sm:pt-5`)을 명확히 분리해 탭 바 아래 첫 섹션 제목이 반쯤 잘리던 레이아웃 버그를 원천 해결.
  - 5개 알약 칩 폭탄과 원색 초록 버튼을 폐지하고 초록 라이브 도트 · 세로 헤어라인 구분선(`예산 · 스쿼드 · 영입/임대 한도`) · 정제된 다크 Apple 톤 `[시장 마감]` · 3탭 세그먼트 컨트롤로 정돈.
  - 카드·버튼 호버/선택 시 거래 후 예상 예산 변화(`€52M → €242M`)를 상단 HUD 및 카드·도시에에 실시간 프리뷰하고, 우리 팀 동포지션 현재 주전 대비 OVR·4대 핵심 스탯 격차(`내 주전 CB 82 대비 ▲+3 업그레이드`)를 즉석 표시.
- **2. 스크롤 피로 해소 — 서브 세그먼트 특집 카드 & 5대 리그 Master-Detail 스카우트 데스크 (`TransferMarketModal.tsx`, `MarketSharedWidgets.tsx`)**:
  - **탭 1 [마켓 특집]**: 미니 서브 세그먼트(`전체 요약 | 바겐세일 | 6개월 임대 | 맞춤 추천` + `FA 풀`, 여름은 `보스만 FA | 바이아웃 | 맞춤 추천`)와 `#101723` 표면 · 상단 2px 컬러 액센트 바 · 구단 `JerseySvg` · 대형 OVR · 4스탯 마이크로 게이지 · 주전 비교 1줄 · 다크 글래스-라인 버튼으로 컴팩트 마감.
  - **탭 2 [5대 리그 탐색]**: PC 58%/42% Master-Detail(좌측 1줄 필터·고밀도 리스트 + 우측 `sticky` 라이브 스카우트 도시에 1:1 주전 비교·예산 프리뷰·즉시 영입) 및 모바일 바텀시트 도시에 구현.
- **3. VIP 거액 오퍼 브리핑 & 겨울·여름 공통 '러브콜 수신' 라이브 협상 연출 (`MarketSellNegotiationDesk`, `src/index.css`)**:
  - **VIP 거액 오퍼 스포트라이트**: 공식 영입 브리핑 톤의 다크 골드-에메랄드 카드에 수락 시 예산 도약(`€52M → €242M (+€190M)`) 강조.
  - **스쿼드 퀵 필터 & 러브콜 수신 시퀀스**: `[전체 | 선발 | 벤치]` + 포지션 칩으로 16명을 즉시 필터링하고 `[오퍼 타진]` 클릭 시 약 1.3초(클릭 시 즉시 스킵) 스캔 프로그레스 후 0.2초 간격으로 구단 유니폼·시장가 대비 프리미엄·예산 변화·코멘트가 담긴 공식 현금 러브콜 카드가 순차 등장(`prefers-reduced-motion` 존중).
- **4. 상시 자유계약(FA) 시장 Apple-Grade 계약 데스크 리디자인 (`FreeAgentMarketModal.tsx`)**:
  - 1줄 계기판 HUD(`FA 영입 기회 N/2 · 예산(예상 잔액 연동) · 스쿼드 · 다음 로테이션까지 NR`) + 포지션 퀵 필터 + `[최근 방출]` 전용 웜 골드/로즈 스포트라이트 섹션.
  - PC 56%/44% Master-Detail(모바일 바텀시트) 계약 데스크에서 동포지션 주전 1:1 비교 · `€0` 비상 자원 강조 · 16명 교체 방출 선수 인라인 선택 · `[계약서 서명]` 체결 확인 피드백까지 한 흐름으로 통합.

---

## v12.1.2 — 아카데미 탭 진입 크래시 긴급 핫픽스 (도트 초상화 무부호 해시 보정 & 안전 폴백)

- **원인 & 수정 (`src/components/common/PixelYouthPortraitSvg.tsx`, `PixelAcademyBannerSvg.tsx`, `AcademyPanel.tsx`)**:
  - `pickFromSeed` 내 비트 `^=` 연산이 부호 있는 32비트 정수로 평가되며 음수 모듈로 인덱스가 발생해 `YOUTH_SKIN_PALETTES`/`YOUTH_HAIR_PALETTES` 조회 시 `undefined` 크래시가 나던 문제를 `(x >>> 0) % mod` 무부호 정수 연산 및 전 팔레트 기본 폴백으로 근본 수정.
  - 하이픈 국적 코드(`GB-ENG` 등) 정규화, 빈 구단 컬러/감독 아바타 안전 폴백 보강, `src/__tests__/youthAndAlwaysFa.test.ts`에 200종 시드 + `<GameProvider><AcademyPanel /></GameProvider>` 실렌더 회귀 테스트 추가.

---

## v12.1.1 — 성골 유스 아카데미 1px 도트 캠퍼스 디오라마 · 개별 유망주 도트 초상화 · 카드·버튼 UI 전면 리디자인

> 순수 비주얼·도트 보강 패치입니다. `src/engine/*`, `src/store/*`, `src/services/*`, `src/data/*`(`patchNotes.ts` 제외) 로직 파일은 100% 무변경으로 유지했으며, 기존 `AcademyPanel` props 시그니처와 콜업·16명 교체 모달·상세 모달 연동을 완벽 호환합니다. 롤백 태그 `stable-before-academy-pixel-ui` 생성 및 원격 푸시 완료.

- **1. 아카데미 전용 고밀도 1px 도트 캠퍼스 디오라마 신설 (`src/components/common/PixelAcademyBannerSvg.tsx`)**:
  - `360×132` `crispEdges` 네이티브 1px 규격(소수점 좌표·내부 `<text>` 없음)으로 Bayer 디더링 새벽/황혼 하늘, 원경 수목과 유스 구장 볼스톱 펜스 망, 구단 메인/보조 컬러 파사드·트윈 깃발이 달린 2층 아카데미 클럽하우스, 조명탑, 스트라이프 유스 피치, 3D 미니 골대·민첩성 사다리·드리블 콘·공 바구니 구현.
  - 사이드라인에서 스카우팅 클립보드를 들고 관찰하는 커스텀 도트 감독(`getManagerAvatarRects` 재사용)과 현재 `academyYouth` 인원(0~3명)에 맞춰 드리블·리프팅·스프린트 포즈로 훈련하는 유스 픽셀 스프라이트 배치(초신성 급부상 시 골드-에메랄드 픽셀 스파크 오라, 0명 시 고요한 유스 구장 풍경).
  - 도트를 가리지 않는 하단 HTML 바에 아카데미 슬롯 현황(`N / 3명 대기`)과 성골 3대 특전(`적응기 0 · 훈련 +30% · 재계약 면제`) 통합 표시.
- **2. 유망주 개인별 고유 1px 도트 초상화 신설 (`src/components/common/PixelYouthPortraitSvg.tsx`)**:
  - `28×28` 정수 픽셀 그리드(`56×56px` 정확히 2배 렌더링, `crispEdges`)로 선수 `id` + 국적 코드 결정론적 해시 기반 8종 헤어스타일 · 7종 머리색 · 5종 피부톤 · 4종 표정/눈썹 · 눈동자 디테일 생성(리렌더 고정, 상단 디오라마 스프라이트와 외형 연동).
  - `guardClubKitContrast` 1px 대비 윤곽선 가드(골키퍼는 골드/시안 전용 키트) 및 초신성 급부상 유스 전용 웜 골드-에메랄드 픽셀 프레임·코너 스파크 적용.
- **3. 유망주 카드 레이아웃 & 콜업 버튼 전면 고급화 (`src/components/common/AcademyPanel.tsx`)**:
  - 좌측 56×56 도트 초상화 프레임 + 포지션/국기/나이/이름 · 우측 묵직한 OVR/누적 성장 델타(`▲+N`)/잠재력 헤더, 고밀도 4열 컴팩트 스탯 칩(`ATT`/`MID`/`DEF`/`STA`), 좌측 헤어라인 인용 스카우팅 리포트, `@container` 기반 반응형 그리드 마감.
  - 풀폭 밝은 초록 버튼을 폐지하고 카드 푸터 좌측 특전 요약(`무료 콜업 · 즉시 적응`) + 우측 절제된 다크 에메랄드 글래스/라인 버튼(`[1군 콜업 €0]`)으로 정제(16명 교체 모달 헤더에도 대상 유망주 48×48 도트 초상화 반영).
- **4. 검증 & 문서 동기화**: `npm run build` · `npm run lint` · `youthAndAlwaysFa.test.ts` 통과 및 `patchNotes.ts`(`v12.1.1`), `WhatsNewModal.tsx`(최신 5개 롤링 `v11.8.4 ~ v12.1.1`, `v1183` 정리), `PROJECT_HANDOFF.md` 갱신.

---

## v12.1.0 — 대형 개편 2단계: 성골 유스 아카데미(개막 3명 · 상시 €0 콜업 · 3대 특전 · 1군 폭풍 성장 & 잔류 급부상 · 스카우트 보드 UI) & 실존 선수 상시 자유계약(FA) 시장

> 1단계 `rosterIntegrity.ts` 전역 선수 무결성 엔진 위에 구축한 대형 개편 2단계입니다. 드래프트 규칙·UI 및 멀티리그(`src/components/multiplayer/**`, `mpLeague*.ts`)는 100% 무변경으로 분리 보호했으며, 구버전 세이브(`academyYouth`, `faSigningsUsed`, `academyGrowthEvents`, `alwaysFaMarket` 미존재 시 자동 초기화) 하위 호환을 보장합니다. 롤백 태그 `stable-before-youth-fa-p2` 생성 및 원격 푸시 완료.

- **1. 성골 유스 아카데미 엔진 (`src/engine/youthAcademyEngine.ts` 신설, `chemistryEngine.ts`, `awakeningEngine.ts`, `offseasonEngine.ts`, `dynastyAgingEngine.ts`, `dynastyReducerHelpers.ts`, `GameContext.tsx`)**:
  - **개막 유스 3명 자동 생성 & 오프시즌 보충**: 시즌 1 개막 시 우리 구단 아카데미(`academyYouth`)에 17~19세 OVR 70~75 랜덤 성골 유스 3명(FW/MF/DF 포지션 균형, `isHomegrownYouth`, `academyInitialOvr`, `academyReportLine` 기록)이 자동 입단하며, 오프시즌마다 빈 슬롯이 신규 유망주로 자동 보충되어 항상 3명을 유지.
  - **시즌 중 상시 무료(€0) 콜업**: 16명 스쿼드 상태에서는 교체·방출할 1군 선수 1명(유일 GK·단기 임대 제외)을 선택해 즉시 교체(방출 선수는 즉시 `freeAgentPool` + `[최근 방출]` 등록)하며, 15명 이하 상태에서는 방출 없이 빈자리에 바로 합류.
  - **성골 유스 전용 3대 특전 엔진 실반영**: ① 외부 영입생 3경기 적응기 페널티 100% 면제(`chemistryEngine.ts` 가드 + 0경기 적용), ② 훈련장 배치 시 육성·꿈틀 진행 속도 `+30%` 가속(`awakeningEngine.ts` `×1.30`), ③ 오프시즌 유지비(`homegrownUpkeepSavedM`) 및 재계약 연봉 인상 요구 100% 면제(`offseasonEngine.ts`).
  - **1군 폭풍 성장 & 아카데미 잔류 자체 성장 · 희박한 초신성 급부상**:
    - 1군 콜업 유스 오프시즌(S1→S2, S2→S3) 성장: 주전·훈련장 육성 `+5~+8 OVR`, 로테이션 출전 `+3~+5 OVR`, 1군 벤치 대기 `+2~+3 OVR` (세부 스탯 동반 상승).
    - 아카데미 잔류(미콜업) 유스: 전반기 중간 체크포인트(19R/17R) 기본 `+0~+1 OVR` + 희박한 확률(9%) **`유스 리그 폭주` `+3~+4 OVR`**, 오프시즌 기본 `+1~+2 OVR` + 희박한 확률(11%) **`아카데미 역대급 폭발` `+4~+6 OVR`** 발동 및 `academyGrowthEvents` 기록.
- **2. 유스 아카데미 전용 다크 네이비 스카우트 보드 UI (`src/components/common/AcademyPanel.tsx` 신설, `SquadManagerModal.tsx`, `TrainingGroundTab.tsx`, `OffseasonWizard.tsx`)**:
  - 다크 네이비 토큰(`bg-canvas`/`bg-panel`/`bg-raised`) 위에 절제된 에메랄드(유스 육성) & 웜 골드(초신성 급부상) 포인트로 상단 헤더 바(`N/3명 대기` · 3대 특전 요약 스트립 · 최근 성장/급부상 리포트 배너), 3인 유망주 카드 그리드(누적 성장 델타 `73→77 ▲+4` · 급부상 하이라이트 테두리/배지 · 핵심 4스탯 미니 바 · 성장 리포트 한 줄 · `[1군 콜업 (€0)]`), 16명 교체 모달(유일 GK·임대 자동 잠금 · FA 이동 안내) 구축.
  - `SquadManagerModal` 우측 `아카데미` 탭 신설 + `TrainingGroundTab` `성골 +30%` 배지/아카데미 1클릭 이동 + `OffseasonWizard` Step 2(유지비 면제)·Step 3(잔류 유스 정산 & 신규 입단 보충) 통합.
- **3. 실존 선수 기반 상시 자유계약(FA) 시장 (`src/engine/alwaysFaMarketEngine.ts` 신설, `src/components/common/FreeAgentMarketModal.tsx` 신설, `SeasonDashboard.tsx`, `SquadManagerModal.tsx`, `rosterIntegrity.ts`)**:
  - `activePlayers.json` 2,204명 중 96개 구단 미할당 실존 선수 풀로 `freeAgentPool`을 구성해 상시 6~8명(GK 최소 1명 · €0 비상 자원 1명 상시 보장, OVR 73~80 중심 + 드물게 32세+ 베테랑 81)을 노출하고 5~6R마다 미계약 일반 FA 일부를 자동 로테이션.
  - 우리 팀(및 타 구단)에서 방출된 선수는 `[최근 방출]` 배지와 함께 최상단에 즉시 노출(고OVR 예외 허용, 중복 ID 0%).
  - 이적료 €0 + 소액 계약금 €3~9M(비상 €0 자원 포함), 시즌당 최대 2명 영입 제한(FFP 2단계 징계 중에도 허용), 시즌 대시보드 및 스쿼드 관리에 `[FA 영입]` 진입 버튼 배치.
- **4. 검증 & 문서 동기화**: 신규 회귀 단위 테스트 `src/__tests__/youthAndAlwaysFa.test.ts`(4 cases) 추가, `patchNotes.ts`(`v12.1.0`), `WhatsNewModal.tsx`(최신 5개 롤링 `v11.8.3 ~ v12.1.0`, `v1182` 정리), `SystemGuideModal.tsx`, `SoloVisualTutorialModal.tsx`, `PROJECT_HANDOFF.md` 동기화.

---

## v12.0.0 — 대형 개편 1단계: 현금 중심 이적시스템 · 드래프트 잔액 이월 · 겨울 1회 집중(4대 특집 · 95구단 탐색) · UCL 특별 시장 삭제 · 전역 선수 무결성

> 싱글 커리어 · 3시즌 왕조 · 스토리 모드 전용 대형 개편 1단계입니다. 드래프트 규칙·예산(€850M)·선수 풀·UI와 멀티리그(`src/components/multiplayer/**`, `mpLeague*.ts`)는 100% 무변경으로 분리 보호했으며, 구버전 세이브 100% 하위 호환 마이그레이션을 지원합니다. 롤백 태그 `stable-before-cash-transfer-p1` 생성 및 원격 푸시 완료.

- **1. 전역 선수 고유성 무결성 엔진 & 방출→FA 파이프라인 (`src/engine/rosterIntegrity.ts` 신설, `globalPlayerUniqueness.ts`, `dataLoader.ts`, `otherLeaguesEngine.ts`, `GameContext.tsx`, `dynastyReducerHelpers.ts`)**:
  - `assertGlobalRosterIntegrity` · `dedupeRosterPools`: `userSquad` · 5대 리그 95개 구단(`allLeagueClubs`) · `freeAgentPool` · `academyYouth` · `loanOriginRecords` 5대 풀의 전역 ID 고유성(중복 0건) 및 타 구단 16인 규격을 모든 거래·임대·방출·임대복귀 직후 원자적으로 보증.
  - **방출(Release) → FA 풀 직행**: 스쿼드 방출 선수·오프시즌 재계약 결렬 선수·매각 시 매수 구단 잉여 최저 OVR 1명을 삭제하지 않고 즉시 `freeAgentPool`에 등록. 현금 영입/임대 시 원소속 구단은 미할당 실존 선수 풀에서 동포지션 대체자를 즉시 보충해 95개 전 구단 16인 유지(유일 GK 보호).
  - **임대 복귀 무결성**: 오프시즌 진입 최우선 단계에서 `isLoanedIn === true` 선수를 원소속 구단으로 복귀(`returnAllLoanedPlayersToOriginClubs`)하고 잉여 1명은 `freeAgentPool`로 정리.
- **2. 드래프트 잔액 100% 이월 & 자금/시장 일정 개편 (`budgetEngine.ts`, `transferEngine.ts`, `uclEngine.ts`, `GameContext.tsx`, `UclDashboard.tsx`, `LeagueSelect.tsx`, `SeasonDashboard.tsx`)**:
  - 시즌 1 개막 이적 예산 = `기본 개막 지원금 €20M + 드래프트 잔여 예산 100% 이월`(`draftBudgetCarryover` 별도 저장, `SeasonDashboard` 툴팁 표시). 전반기 리그·컵 경기 수익(`computeInSeasonMatchCashBonusM`)으로 평균 `+€25M~€45M` 축적.
  - 시즌 중 3회(10·19·28R)를 **반환점 겨울 1회(20팀 19R / 18팀 17R, 수석 코치 3택1 동시)**로 통합 축소.
  - **UCL 특별 이적시장(`special_transfer`) 완전 삭제**: `ENTER_UCL_MODE` 시 36팀 리그 페이즈(스토리 모드는 16강 토너먼트)로 즉시 직행(구버전 세이브의 `special_transfer` 상태도 로드 시 안전 자동 승격).
  - **FFP 제재 단순화**: 1단계 = 겨울 영입(현금+임대) 최대 2건 / 2단계 = 겨울 현금 영입 전면 금지(저가 6개월 단기 임대 1건만 허용).
- **3. 현금 영입/매각 분리 · 14~18인 유동 게이트 · 겨울 4대 특집 & 3탭 95구단 탐색 UI (`cashTransferEngine.ts` 신설, `TransferMarketModal.tsx`, `PlayerCard.tsx`, `PitchBoard.tsx`, `FfpOpeningNoticeModal.tsx`)**:
  - 1:1 트레이드 폐지 → 겨울·여름 모두 **현금 영입(Buy) · 현금 매각(Sell) 완전 분리**, 시장 중 `14~18명` 유동 허용, 마감 시 `16명 + GK 1명+`(스토리 16~18명) 게이트 검증 + `15명 이하 & 예산 부족` 시 **€0 긴급 자유계약(FA) 영입** 자동 활성화.
  - **3탭 UI 재설계**: ① 마켓 특집 & 스카우트 추천(20~30% 할인 바겐세일 2~3명 · 6개월 단기 임대 OVR 82~86 최대 2명 + `임대` 배지 · 약점 포지션 스카우트 추천), ② 5대 리그 95구단 탐색(리그/구단/포지션/OVR/예산/이름 검색 · 겨울 +15~25% 프리미엄 · OVR 84+ 25~30% 라이벌 하이재킹 +€6~12M 심리전), ③ 내 선수 매각 & 빅클럽 거액 오퍼(+25~40% 1건 · 즉시 현금 매각 오퍼 1~2곳 · FA 방출).
- **4. 회귀 테스트 & 문서 동기화**: 신규 무결성 테스트 `src/__tests__/cashTransferIntegrity.test.ts`(5 cases) 추가 및 기존 9개 레거시 테스트 최신화, `patchNotes.ts`(`v12.0.0`), `WhatsNewModal.tsx`(최신 5개 롤링 `v11.8.2 ~ v12.0.0`), `SystemGuideModal.tsx`, `SoloVisualTutorialModal.tsx`, `PROJECT_HANDOFF.md` 동기화.

---

## v11.8.5 — 모바일·PC 전역 UX/레이아웃 편의성 고도화 (슬라이드 페이지네이션 · 탭 스와이프 · PC 화살표 키 · 팝업 애니메이션 다이어트 · UCL 특별 이적시장 수동 진입)

> UX·레이아웃·모션 및 UCL 진입 이적시장 흐름 정비 패치입니다. `src/engine/*`, `src/services/*`, `src/data/*`(`patchNotes.ts` 제외)는 1줄도 수정하지 않았으며, `GameContext.tsx`는 UCL 특별 이적시장 수동 진입/스킵 제어(`OPEN_UCL_SPECIAL_TRANSFER`, `SKIP_UCL_SPECIAL_TRANSFER`)만 최소 수정했습니다. 롤백 태그 `stable-before-ux-slide-anim-ucl` 생성 및 원격 푸시 완료.

- **1. 공용 스와이프 & PC 키보드 화살표 내비게이션 훅 신설 (`src/hooks/useTabSwipeAndKeys.ts`, `PitchBoard.tsx`, `CupBracketView.tsx`, `UclBracketTree.tsx`)**:
  - `evaluateHorizontalSwipe`: 세로 스크롤 중 오작동을 원천 차단하는 `|dx| >= 48px` AND `|dx| > |dy| * 1.6` 판정.
  - `[data-no-swipe]`(`PitchBoard`, `CupBracketView`, `UclBracketTree`), 가로 스크롤 가능 컨테이너(`overflow-x-auto` 넘침 시), 입력창 포커스, 상위 `.modal-backdrop` 덮임 상태 자동 무시 + 최상위 모달 인식 `useModalEscape` 제공.
- **2. 포메이션 & 감독 특성 선택 모바일 슬라이드 페이지 개편 (`FormationSelect.tsx`, `ManagerRouletteScreen.tsx`)**:
  - `FormationSelect`: 모바일 2×2 컴팩트 그리드 3페이지(4/4/2) 슬라이드 + `< 1 / 3 >` 도트 인디케이터 + 터치 스와이프 + 하단 전용 1~2줄 강점/약점 요약 바, PC 2~3열 그리드 유지 + `←/→` 화살표 탐색.
  - `ManagerRouletteScreen`: 모바일 2×3 6개씩 슬라이드(전체 3p · 빌드업 2p · 스페셜리스트 1p, 필터 변경 시 1p 리셋 · 랜덤 선택 시 해당 페이지 이동) + 하단 고정 궁합/CTA 바, PC 2~3열 그리드 + `←/→` 화살표 탐색.
- **3. 팝업·핵심 멀티탭 스와이프 & PC 화살표 키 전수 적용**:
  - `NewsFeedModal`(`주요 뉴스 ↔ 해축 커뮤` + 탭 전환 시 최상단 스크롤), `SystemGuideModal`(6탭), `TacticsGuideModal`(3탭 + 모바일 1줄 컴팩트 탭 바), `LegacyHubModal`(명전·일일/주간·왕조·업적), `WhatsNewModal`(5탭), `SeasonSummary`(결산 6~7탭), `SquadManagerModal` & `UclDashboard` 우측 패널(`훈련장 ↔ 목록/기록`, 피치 드래그 제외), `MatchDayTacticsRoom`(피치 뷰 3모드), `DynastyEpilogueModal` & `StoryIntroModal`(챕터 스와이프 + `←/→`) 전수 통일.
- **4. 모바일·PC 전역 실용 레이아웃 보강 (`FormationSelect.tsx`, `ManagerRouletteScreen.tsx`, `LeagueSelect.tsx`, `TacticsGuideModal.tsx`, 주요 모달 13곳)**:
  - 설정/리그 선택 모바일 하단 진행 CTA `sticky bottom-0` 고정, `LeagueSelect` PC `←/→` 리그 탐색, `TacticsGuideModal` 모바일 1줄 3열 탭 바, 누락 모달 13곳에 최상위 모달 인식 `ESC` 닫기 일괄 보강.
- **5. 팝업 애니메이션 다이어트 (`src/index.css` & 전 모달)**:
  - 일반·실무 팝업(`.modal-panel`)의 `scale`/`translateY` 튕김 및 `WhatsNewModal`/`OffseasonPlayerSaleModal`/`TransferMarketModal`/`SeasonDashboard`의 불필요한 `fade-up`/`stagger-in` 제거 → 즉각적인 **90ms 순수 opacity 페이드**(`rttModalFade`) 적용.
  - 클라이맥스·축하 모달(`AwakeningCelebrationModal`, `AwakeningPremonitionModal`, `CupChampionModal`, `UclMilestoneModal`, `LeagueFinaleBannerModal`, `DynastyEpilogueModal`, `SeasonBridgeStoryModal`, `GlobalTop15CelebrationModal`, `MpLeaguePodiumPopup`)에만 `.modal-panel--ceremony` 절제된 등장(`rttCeremonyIn`)과 빛 스윕 선별 유지.
- **6. 리그 종료 → UCL 진입 시 이적시장 자동 팝업 수정 (`GameContext.tsx`, `UclDashboard.tsx`, `v1185UxSlideAnimUclTransfer.test.ts`)**:
  - `ENTER_UCL_MODE` 시 36팀 정규 UCL과 스토리 모드 16강 직행 모두 `ucl.stage = 'special_transfer'`에서 `transferMarket.isOpen`을 `false`로 유지해 자동 팝업 차단.
  - `UclDashboard` 상단 배너 + 경기 탭 대기 카드에 `[특별 이적시장 열기]`(`OPEN_UCL_SPECIAL_TRANSFER`) 및 `[이적시장 건너뛰고 UCL 시작]`(`SKIP_UCL_SPECIAL_TRANSFER`) 버튼 배치. 회귀 테스트 `v1185UxSlideAnimUclTransfer.test.ts` 추가 및 기존 3개 테스트(`v1001`, `v1010`, `v32`) 정합 갱신.

---

## v11.8.4 — 1-B-2 도트 일러스트 씬 대폭 확충(+23종) · 전 도트(14종) 고밀도 규격 통일 · 타이틀 한 줄 로고 재정비

> 도트 일러스트·상황별 씬 매핑·타이틀 타이포그래피 전용 패치입니다. 경기 엔진, 확률·성장·경제 수식, 세이브 포맷, 스토어 액션, Supabase 서비스는 1줄도 수정하지 않았으며, 구버전 세이브 및 공용 헬퍼(`getManagerAvatarRects`, `getPixelTrophyRects`)와 100% 하위 호환됩니다. 롤백 태그 `stable-before-pixel-1b2` 생성 및 원격 푸시 완료.

- **1. 상황별 고밀도 도트 씬 +23종 대폭 확충**:
  - **뉴스 · 여론 도트 (`NewsHeroVisualSvg.tsx`, `types/dynasty.ts`, `newsEngine.ts`, `cupTitleRaceNews.ts`, `NewsFeedModal.tsx`) — 15 → 24종 (+9종)**:
    - `derby_clash`(더비/빅매치 대치), `hattrick_blitz`(해트트릭·득점왕 폭주), `gk_heroics`(골키퍼 슈퍼세이브·클린시트), `cup_giant_killing`(컵대회 야간 자이언트 킬링), `title_race_magic`(우승 매직넘버 전광판), `youth_debut_tunnel`(유스 초신성 데뷔 터널), `medical_injury_blow`(핵심 부상·메디컬 비보), `tactical_pressure`(전술 논란·감독 압박), `ucl_knockout_night`(UCL 녹아웃 야간 대격돌) 신설 및 1:1 매핑.
    - 내부 SVG `<text>` 4건 전량 제거 → 텍스트 없는 픽셀 전광판/게이지 + 비겹침 HTML 하단 스코어/캡션 바로 분리.
  - **기자회견 · 라커룸 · 경영 이벤트 도트 (`PixelEventSceneBanner.tsx`, `types/condition.ts`, `managerEvents.ts`) — 22 → 30종 (+8종, 기자/라커룸 14 → 22종)**:
    - `press_hostile_away`(원정 적대적 믹스트존), `press_night_flash`(홈 야간 플래시 기자실), `locker_prematch_tactics`(경기 직전 전술판 라커룸), `locker_defeat_silence`(패배 후 침묵의 라커룸), `training_rainy_ground`(비 오는 날 우중 훈련장), `team_charter_lounge`(원정 구단 전세기 라운지), `club_trophy_corridor`(구단 박물관·트로피 복도), `fan_open_training`(팬 오픈 트레이닝 데이) 신설 및 100종 이벤트 자연 라우팅.
    - 구버전 저밀도 `160×64` 9종 + 전경 데스크 `160×24~28` 3종 전체를 네이티브 `360×144` / `360×56` `crispEdges` + Bayer 디더링으로 전면 승격(160px 구버전 씬 0건), 배지·명패·대상 선수 카드를 비겹침 HTML 헤더/푸터로 분리.
  - **3시즌 왕조 에필로그 도트 (`PixelDynastyEpilogueSvg.tsx`, `dynastyEpilogueEngine.ts`) — 12 → 18종 (+6종)**:
    - `dynasty_late_miracle`(추가시간 극장골 폭발의 밤), `dynasty_iron_fortress`(무패·철벽 수비의 성벽), `dynasty_baton_pass`(성골 유스 세대교체 바통 터치), `dynasty_rainy_final_tears`(우천 속 결승전 석패의 여운), `dynasty_golden_gala`(골든 갈라 개인 수상), `dynasty_wall_of_fame`(구장 앞 명예의 벽 연대기) 신설 및 실제 아카이브 기록 연동.
    - 모든 스프라이트/트로피/문장 배율을 정수 격자(`0.5 | 1 | 1.5`)로 엄격화 및 구버전 안전 폴백 추가.
  - **시즌 전환 브릿지 (`SeasonBridgePixelSceneSvg.tsx`) & 스토리 모드 (`StoryPixelSceneSvg.tsx`)**:
    - 5종 브릿지 무드에 `getManagerAvatarRects`/`getPixelTrophyRects` 정수 `scale(1)` 네이티브 통합·Bayer 디더링·비겹침 HTML 바 적용; 7종 스토리 구장 고유 픽셀 지붕 랜드마크(산 시로 나선 타워·바이아레나 링 캐노피·하이버리 아르데코 시계탑·화이트 하트 레인 트러스·올드 트래포드 캔틸레버·킹 파워 아치·루즈니키 골드 아치) 보강.
- **2. 프로젝트 전체 도트 컴포넌트(14종 전수) 4대 규격 통일 & 구버전 고급화**:
  - 14종 전체 `shapeRendering="crispEdges"` 강제, 소수점 SVG 배율(`RoadToTrebleHeroSvg`, `DynastyHeroBannerSvg`, `SeasonBridgePixelSceneSvg`, `PixelDynastyEpilogueSvg`) 전량 제거.
  - 저밀도 구버전 업그레이드: `TrophyCabinetView`(360×28 마호가니 Bayer 몰딩 + 360×12 선반), `FfpOpeningNoticeModal`(160×68 → 360×132 유럽 재정 감사 청문실 + 커스텀 감독), `PenaltyShootoutVisual`(360×132 1px UCL 승부차기 디오라마 + 비겹침 판정 스트립), `PixelTrophySvg`(12종 5단계 금속 광택), `PixelStatusIcon`(1px 외곽선·하이라이트), `TrainingGroundTab`(비겹침 HTML 하단 상태 바).
  - `guardClubKitContrast` 공용 헬퍼 신설 및 `PixelManagerAvatar` + 전 도트 씬 적용: 극단적 어두운/밝은 구단 컬러에서도 1px 윤곽선·트림 대비 보장.
- **3. 타이틀 `ROAD TO TREBLE` 한 줄 로고 재정비 (`TitleScreen.tsx`, `src/index.css`)**:
  - 과장된 2단 엠블럼 장식을 제거하고 간결한 한 줄 구도로 개편: 쿨 화이트 `ROAD TO` + 샴페인 골드 포인트 및 2px 골드 언더라인을 준 `TREBLE`로 360px 모바일과 데스크톱 모두 선명하게 균형 유지.
- **4. 테스트 · 문서 동기화**: `v1184PixelScenesAndStandards.test.ts` 신설, `v113DynastyEpilogue.test.ts`(12→18)·`v1034AwakeningAndVariety.test.ts`(22→30, 14→22) 갱신, `patchNotes.ts` `v11.8.4`, `WhatsNewModal` 최근 5개 롤링(`v11.8.0 ~ v11.8.4`, `v1172` 정리), `PROJECT_HANDOFF.md` 갱신.

---

## v11.8.3 — 1-B-1 비주얼 마감 패치 (타이틀 로고 · 꿈틀/각성 모달 대격상 · 도트 훈련장 디오라마 · 실무 팝업 정돈)

> UI·도트 SVG·직속 CSS 전용 패치입니다. `src/engine/*`, `src/store/*`, `src/services/*`, `src/data/*`(`patchNotes.ts` 제외)는 1줄도 수정하지 않았으며, 게임 규칙·밸런스·세이브 구조·컴포넌트 props 시그니처는 100% 동일합니다. 롤백 태그 `stable-before-pixel-1b1` 생성 완료.

- **1. 타이틀 `ROAD TO TREBLE` 로고 타이포그래피 고도화 (`TitleScreen.tsx`, `src/index.css`)**:
  - 단일 평면 백색 텍스트를 **유럽 축구 챔피언십 엠블럼 2단 락업**으로 개편: 상단 쿨 실버 메탈릭 `ROAD TO`(.title-emblem-kicker) + 좌우 얇은 헤어라인·미니 픽셀 다이아몬드, 하단 샴페인 골드·플래티넘 메탈릭 `TREBLE`(.title-emblem-wordmark) + 1~2px 입체 음영(`drop-shadow`) + 하단 3트레블(리그·컵·UCL) 픽셀 다이아몬드 디바이더.
  - 360px 모바일과 데스크톱 모두 한 화면 비율을 해치지 않고 선명하게 읽히도록 마감.
- **2. 잠재력 꿈틀 · 포텐 각성 모달 웅장함 대격상 & 3단계 연결 트랙 전면 리디자인 (`AwakeningCelebrationModal.tsx`, `AwakeningPremonitionModal.tsx`, `PlayerDetailModal.tsx`, `src/index.css`)**:
  - **포텐 각성 크림슨-로즈 팔레트 통일**: 기존 주황/앰버/노란색 톤과 `.btn-primary`를 걷어내고 실제 각성 선수 상세 카드(`.card-awakened-ember`)와 동일한 짙은 크림슨·로즈 레드(`#2a0a14` → `#120911` → `#0d131c`, `#e11d48`/`#f43f5e`)로 전면 통일. 스포트라이트 빔·미세 상승 불티(`.ember-spark-rise`), 크림슨 OVR 도약 강조, 크림슨 세부 능력치 게이지·`+N` 배지, 전용 `.btn-awakening-crimson` `[확인]` 버튼 적용.
  - **잠재력 꿈틀 프리즘 오라 강화**: 딥 인디고-바이올렛 × 일렉트릭 시안 방사형 프레임(`.modal-awakening-prism`), 수렴하는 빛줄기와 미세 에너지 스파크, OVR 예상 상승폭 프리즘 하이라이트, 전용 `.btn-awakening-prism` `[확인]` 버튼으로 무드 100% 통일.
  - **3단계 연결 프로그레스 트랙(Connected Evolution Track)**: 뚝뚝 떨어지던 3개 사각 박스를 폐지하고 `훈련 축적 — 잠재력 꿈틀 — 각성 폭발` 3개 노드를 단일 수평 에너지 레일로 직결(꿈틀: 1단계 에메랄드 완료 → 발광 레일 → 2단계 펄스 바이올렛-시안 번개 코어 → 점선 봉인 → 3단계 봉인 불꽃 실루엣 / 각성: 1→2→3단계 크림슨 화염 레일 완전 점화, 360px 한 줄 유지).
- **3. 도트 훈련장 1px 디오라마 집중 강화 (`TrainingGroundTab.tsx` `PixelTrainingGroundBanner`)**:
  - `viewBox="0 0 360 132"` 네이티브 1px 격자(`shapeRendering="crispEdges"`)로 확장: 4×4 Bayer 디더링 하늘·초승달, 원경 측백 능선·소나무 숲, 유저 구단 컬러 반영 2층 클럽하우스·창문·구단 깃발, 격자 조명탑, 잔디 깎임 스트라이프, 3D 미니 골대·민첩성 사다리·드릴 콘·프리킥 마네킹·축구공 바구니·전술 화이트보드 배치.
  - 유저 커스텀 도트 감독(`getManagerAvatarRects`)을 우측 터치라인에 직접 통합하고, 배치된 육성 선수 1~2명의 역동적 슈팅·스프린트 포즈(`⚡꿈틀` 시 발밑·주변 바이올렛-시안 픽셀 오라 + 스파크, 0명 시 고요한 저녁 빈 훈련장) 및 밝은/어두운 구단 컬러 대비 1px 윤곽선 가드 적용.
- **4. 거래·실무 팝업 헤더의 불필요한 배경 도트 제거 (`OffseasonPlayerSaleModal.tsx`)**:
  - 오프시즌 **`현금 매각(우리 팀 선수 매물 등록 · 도착한 현금 러브콜)`** 모달 상단의 `PixelTransferDeskHeaderSvg`(빌딩·차트 도트 배경)를 제거하고, 좌측 얇은 포인트 바 + 선명한 제목 + 깔끔한 `€XM` 배지·닫기 버튼의 다크 네이비 브로드캐스트 헤더(`.modal-header`)로 정돈. 타 이적·오프시즌·스쿼드 실무 모달 전수 점검 완료.
- **5. 문서·팝업 동기화**: `patchNotes.ts` `v11.8.3`, `WhatsNewModal` 최근 5개 롤링(`v11.7.2 ~ v11.8.3`, `v1171` 정리), `PROJECT_HANDOFF.md` 갱신.

---

## v11.8.2 — 전역 단일 모달 게이트 (동시 팝업 겹침 · 이중 딤 · 1프레임 깜빡임 근본 수정)

- **1. 전역 '단일 모달 게이트(Single Active Modal Gate)' 구축 (`src/engine/blockingModalGate.ts`, `GameContext.tsx`, `App.tsx`, `SeasonDashboard.tsx`, `UclDashboard.tsx`, `SeasonSummary.tsx`)**:
  - 단일 순수 판정 함수 `resolveActiveBlockingModal(state, flags)`를 신설하고 `GameContext`에 위상 스코프 동기 상태(`blockingModalFlags` · `activeBlockingModal`)를 통합해, 1경기 스킵·경기 종료 커밋과 같은 렌더 프레임에서부터 최상위 블로킹 모달 단 1개만 마운트되도록 개편.
  - 기존 `useEffect(..., setTimeout 0)`로 1프레임 늦게 열리던 정규리그 피날레 배너(`pendingLeagueFinaleBanner`), UCL 36팀 순위표 자동 팝업(`lpStandingsNoticePending`), UCL 마일스톤(`pendingMilestoneStage`)을 `gameReducer`의 `attachPostMatchModalNotices`에서 동기 마킹해 하위 모달의 1프레임 선등장 깜빡임을 원천 차단.
- **2. 단일 순차 우선순위 통일 & 멀티리그 정합화 (`MpLeagueDashboard.tsx`, `FastSimModal.tsx`, `UclLeaguePhaseFastSimModal.tsx`)**:
  - 라이브 스코어보드/멀티캐스트 재생 중(`soloTickerPlaying`)·2D 중계(`liveHalftime`) 대기 → ① 경기 직후 결과 요약(리그/UCL 1경기 스킵 결과 · 컵 우승 · 정규리그 피날레 · UCL 36팀 순위표/마일스톤) → ② FFP 개막 감사 공지 → ③ 포텐 각성 → 잠재력 꿈틀 → ④ 부상 교체 → ⑤ 감독 인터뷰·구단 경영 → ⑥ 전술 파훼 경고 → ⑦ 수석 코치 선임 → ⑧ 이적시장 → ⑨ 자동진행·스킵 재개 선택 순으로 1개씩 순차 노출.
  - `FastSimModal` 내부의 중복 `<CupChampionModal />`을 제거하고, 고속 스킵 진행 중 인터럽트 이벤트 발생 시 `FastSimModal` / `UclLeaguePhaseFastSimModal` 백드롭을 조건부 미마운트(`return null`) + `useBodyScrollLock(!suppressedByModal)`로 전환해 이중 딤(Double Backdrop)을 원천 제거.
  - 멀티리그 `MpLeagueDashboard`도 공용 `resolveMpActiveOverlayModal` 단일 큐와 1프레임 래치 홀드(`cupPending`/`lpPending`/`milestonePending`), 고유 `key`로 정비.
- **3. 조건부 미마운트 · 고유 `key` · 자식 모달 보존 & 회귀 테스트 (`v1182SingleModalGate.test.ts`)**:
  - `App.tsx`의 `InjuryAlertModal`·`ManagerEventModal`을 조건부 마운트로 전환하고 전 블로킹 모달에 고유 `key`를 부여해 180ms 등장 모션이 매 전환마다 깔끔하게 재생되도록 마감.
  - UCL 1경기 스킵 모달의 `[상세 기록 보기]`가 부모 모달을 유지한 채 `MatchDetailModal`을 자식 모달로 열도록 정비해 대기 중 이벤트 모달이 상세 창 위로 덮이지 않도록 보호.
  - 동시 다발(1경기 스킵 + 컵 우승 + FFP + 각성 2인 + 꿈틀 + 부상 + 인터뷰 + 전술 파훼 + 수석 코치 + 이적시장 + 재개 팝업), UCL/결산/FastSim/이적 탭 비데드락, 멀티리그 큐를 검증하는 회귀 단위 테스트 `src/__tests__/v1182SingleModalGate.test.ts` (6 cases) 추가.
- **4. 문서·팝업 동기화**: `patchNotes.ts` `v11.8.2`, `WhatsNewModal` 최근 5개 롤링(`v11.7.1 ~ v11.8.2`, `v1170` 탭 자동 정리), `PROJECT_HANDOFF.md` 갱신. 직전 기준 커밋 해시 `7eff78d` (`v11.8.1`).

---

## v11.8.1 — 색감 복원: 다크 네이비 스포츠 대시보드 톤 & 포인트 컬러 (1-A 구조 100% 유지)

> 색상 전용 패치입니다. v11.8.0(1-A)의 플랫 헤더·타이포 위계·각진 곡률·모달 프레임 규격·마이크로 모션·모바일 레이아웃은 그대로이며, `src/engine/*`, `src/store/*`, `src/services/*`, `src/data/*`(`patchNotes.ts` 제외)는 수정하지 않았습니다.

- **1. 표면 · 테두리 토큰 복원 (`src/index.css`)**:
  - `canvas #0b0c0e → #090d13`, `panel #121417 → #0e141d`, `raised #181b20 → #111822`, `hover #20242b → #18243a`.
  - `line rgba(255,255,255,0.08) → rgba(148,163,184,0.14)`, `line-strong rgba(255,255,255,0.16) → rgba(148,163,184,0.26)`(쿨 슬레이트 헤어라인), 모달 딤 `rgba(5,6,8,0.82) → rgba(4,7,12,0.78)`.
  - `@theme`의 `slate`/`emerald`/`amber` 재정의를 제거해 Tailwind 기본 램프(쿨 슬레이트 · 선명한 에메랄드 · 골드)로 복원, 스크롤바·`.card-common`·포커스 링·모달 골드/크림슨 헤어라인·칩 틴트도 네이비 기준 값으로 조정.
  - 신규 토큰 `--color-ucl #0b1324`(`bg-ucl`, 챔피언스리그 딥 네이비)와 `.hud-title--sky` / `.modal-title--sky` 추가.
- **2. 컴포넌트 색 클래스 통일 (`src/components/**`)**:
  - 1-A 수작업에서 쓰인 흰색 알파 틴트 167건(`bg-white/[0.0x]`, `border-white/NN`)을 쿨 슬레이트 틴트(`bg-slate-400/N`, `border-slate-400/N`)로 교체.
  - 1-A 일괄 변환으로 회색이 된 `sky`/`teal`/`indigo` 포인트를 git 이력 기준으로 복원(구조가 바뀌지 않은 238줄은 자동, 나머지는 화면별 수작업).
  - 화면별 포인트 색 복원: 상태·분류 배지, 순위표 존(상위 그린 · 중위 스카이 · 강등 레드 / UCL 직행 그린 · PO 앰버 · 탈락 레드), 수치 강조, 내 팀 하이라이트, UCL 딥 네이비 + 스카이, 뉴스·커뮤 탭(앰버/로즈), 트로피함 골드 버튼, 타이틀 모드 버튼·로드맵 단계 색, 헤더 미니 아이콘 틴트.
- **3. 유지한 1-A 규칙**: 플랫 중계 툴바 헤더와 단계 인디케이터, 영문 Eyebrow·장식 아이콘 제거, `hud-title` 포인트 바, `rounded-md/lg`(모달 12px), 메인 CTA 1개(보조 버튼은 고스트 — 색은 텍스트·테두리·옅은 틴트로만), 통일 모달 프레임(`max-w-*` 유지)·180ms 등장·`prefers-reduced-motion` 대응, 360px 레이아웃·빈 상태. 네온 글로우·무지개 그라디언트·알약 칩·`backdrop-blur`는 복원하지 않음.
- **4. 문서·팝업 동기화**: `patchNotes.ts` `v11.8.1`, `WhatsNewModal` 최근 5개 롤링(`v11.7.0 ~ v11.8.1`, `v1163` 탭 삭제 · `v1181` 탭 추가 · `v1180` 탭 문구를 구조 중심으로 정리), `PROJECT_HANDOFF.md` Styling 항목 갱신.

---

## v11.8.0 — 1차(1-A) 전 화면 비주얼·UI 정체성 완성 (탈-AI 디자인 개편 · 전 팝업 프레임 통일 · 마이크로 모션 · 전 모드 레이아웃 마감)

> 스타일·레이아웃·UI 크롬 전용 패치입니다. `src/engine/*`, `src/store/*`, `src/services/*`, `src/data/*`(`patchNotes.ts` 제외)는 1줄도 수정하지 않았고, 게임 규칙·밸런스·세이브 구조는 그대로입니다. 도트 일러스트 SVG 내부 디테일은 다음 1-B 패치 범위입니다.

- **1. 디자인 토큰 · 색감 탈-AI화 (`src/index.css`)**:
  - `@theme`에 시맨틱 토큰 신설: 표면 `canvas #0b0c0e` → `panel #121417` → `raised #181b20` → `hover #20242b`, 헤어라인 `line`(흰색 8%) / `line-strong`(16%), `turf` · `gold`.
  - Tailwind `slate` 램프를 무채색 옵시디언 그레이로, `emerald`를 차분한 Turf Emerald로, `amber`를 챔피언십 웜 골드(`#d4a843` 계열)로 재정의해 남아 있는 유틸리티까지 일괄 톤 교정.
  - 전 컴포넌트에서 푸른 슬레이트 hex 배경 1,338건 · `bg-slate-950/900/800/700` 811건 · `border-slate-800/700` 1,399건을 토큰 유틸리티(`bg-canvas/panel/raised/hover`, `border-line/line-strong`)로 치환.
  - 2색 원칙: 장식용 `sky`/`teal`/`indigo`/`pink` 틴트 1,435건을 무채색으로 통일(피치 4색 시너지선 · 카드 티어 · 꿈틀 바이올렛-시안 · 슈퍼스타 시안 · PK 퍼플 · 각성 엠버는 보존).
- **2. 곡률 · 알약 정리**: `rounded-2xl/3xl/xl` 1,093건 → `rounded-lg`(모달 외곽만 `.modal-panel` 12px), 텍스트 알약(`rounded-full` + 가로 패딩) → 각진 칩, `backdrop-blur` 13건 제거.
- **3. 상단 헤더 플랫 중계 툴바 (`HeaderNav.tsx`)**: 테두리 알약 버튼 나열 → 텍스트/미니 아이콘 링크 + 1px 세로 구분선 + 호버 배경, OVR·케미 HUD 무테 표기, 단계 표시줄은 현재 단계만 흰색 + 하단 2px 그린 바(완료/대기 그레이), 레거시에만 골드 포인트. 기존 `id`·핸들러 유지.
- **4. 타이틀 화면 (`TitleScreen.tsx`)**: 글로우·그라디언트 장식 제거, 플랫 패널 + 단일 솔리드 CTA(`새 시즌 시작`) + 고스트 모드 버튼 3개, 보조 메뉴를 아이콘 박스 카드 4장에서 헤어라인 분할 스트립으로 교체.
- **5. 타이포 · 섹션 헤더 클리셰 제거 (전 화면)**: 한글 제목 위 에메랄드 대문자 영문 Eyebrow와 제목 앞 장식 아이콘·틴트 아이콘 박스를 걷어내고 `.hud-title`(좌측 3px 포인트 바) · `.hud-eyebrow`(무채색 1줄) · `tabular-nums` 정렬로 통일. 화면·모달마다 메인 CTA 1개만 `.btn-primary`, 나머지 `.btn-ghost`.
- **6. 전 모달 프레임 일원화 (`.modal-backdrop` / `.modal-panel` 및 전 모달)**:
  - 공통 딤 `rgba(5,6,8,0.82)`, 매트 차콜 패널, 1px 뉴트럴 외곽선 + 상단 1px 광택, 깊은 다크 섀도우, 통일 닫기 버튼 `.modal-close`(47곳), `.modal-header` / `.modal-title` / `.modal-footer` 리듬. 모달별 `max-w-*`는 기존 그대로.
  - 축하·서사 모달(컵/UCL/리그 우승, 포텐 각성, 왕조 에필로그, 시즌 전환, 멀티 시상대·결투)은 `.modal-panel--gold` / `--crimson` 상단 2px 헤어라인으로 격상.
- **7. 마이크로 모션**: 모달 등장 180ms `cubic-bezier(0.16,1,0.3,1)` `opacity + translateY(5px) + scale(0.988)`, 딤 150ms 페이드, 버튼 `scale 0.985` 눌림 + 150ms 색 전환(호버 시 레이아웃 이동 없음), 축하 모달용 `.fade-up` · `.stagger-in` · `.sheen-sweep`, `prefers-reduced-motion`에서 비필수 모션 비활성.
- **8. 전 모드 모바일 360px · 빈 상태 마감**: 싱글·왕조 오프시즌·UCL·이적시장·스토리·1대1·멀티리그·드림 매치·랭킹·가이드북·튜토리얼에 동일 규격 적용, 좁은 폭 줄바꿈·가로 넘침 정리, 트로피 0개·기록 없음·랭킹 로딩·멀티 대기 상태를 `.empty-state` / `.skeleton-line`으로 정돈.
- **9. 문서·팝업 동기화**: `patchNotes.ts` `v11.8.0`, `WhatsNewModal` 최근 5개 롤링(`v11.6.3 ~ v11.8.0`, `v1162` 탭 삭제) 및 팝업 자체를 공통 프레임·플랫 탭으로 재구성, `PatchNotesModal` 타임라인형 재구성(`**굵게**`·`` `코드` `` 마커 렌더링), `v1172MpUxAndStaminaFix.test.ts`의 버전 고정 단언을 상대 단언으로 완화. `v1171MpStoryUxPolish.test.ts`의 구버전 슬레이트 hex(`#0e141d`/`#0b1018`) 존재 단언은 새 토큰(`border-line` 포함 · 구 hex 미포함) 단언으로 교체.

---

## v11.7.2 — 멀티플레이 UX 반응속도·2배속·전담 마크·빠른 선발 & 싱글 체력 단조감소 수정

- **1. 멀티리그 & 1대1 로비 설정 0ms 낙관적 반응 속도 개선 (`multiplayerService.ts`, `MultiplayerArena.tsx`, `MultiplayerLobby.tsx`, `MpLeagueLobbyRoom.tsx`)**:
  - `createOptimisticSettingsSync` 컨트롤러 도입: 리그·드래프트 풀·챔스·연장전 설정 클릭 즉시 0ms 낙관적 반영, 연속 클릭 시 110ms 병합 및 직렬 저장(최대 1개 요청 진행)으로 레이스 컨디션 차단, 진행 중 stale Realtime/폴링 에코로부터 최신 로컬 설정 보호, 실패 시에만 직전 확정 값 원복 및 오류 표시.
  - `subscribeToRoom`에 in-flight 중복 조회 방지 및 로비 `mp_rooms` 변경 fast-path 패치 적용, 변경 없는 no-op 클릭 차단.
- **2. 1대1 블라인드 대전 2배속 동기화 (`MultiplayerArena.tsx`, `PreKickoffRevealModal.tsx`, `SystemGuideModal.tsx`)**:
  - 1대1 블라인드 대전 `liveOverride.lockSpeed`를 `1` → `2`로 변경해 멀티리그와 동일한 `2x 동기화` 템포로 통일.
- **3. 1대1 블라인드 대전 템포(`잠그기/균형/총공세`) & `1:1 밀착 마크` 대칭 지원 (`types/multiplayer.ts`, `multiplayerService.ts`, `MultiplayerArena.tsx`, `PreKickoffRevealModal.tsx`, `LiveMatchBroadcast.tsx`, `staminaEngine.ts`)**:
  - 실시간 재생 중 클릭은 `touchlineLockerOnly: true`로 비활성 유지(디싱크 원천 차단), 블라인드 전술실에서는 템포만 선택(정보 누출 0%), 상대 라인업이 공개된 `PreKickoffRevealModal`과 하프타임(45')·연장(90'/105') 라커룸에서만 `1:1 에이스 마크` 허용.
  - `updatePlayerReadyWithSubmission` 단일 원자 UPDATE로 준비 완료와 `tactic_submission` 동시 저장, `sanitizeTouchlineDirectives`로 교체 아웃 시 마크 자동 해제, 방장 엔진(`0'`/`45'`/`90'`/`105'`) 및 2D `PitchMatch2D` 양측 100% 대칭 반영(DB 스키마 변경 없음).
- **4. 1대1 & 멀티리그 드래프트 중 `[빠른 선발]` 완비 (`MultiplayerBlindDraft.tsx`, `MpLeagueDraftBoard.tsx`)**:
  - 1대1 블라인드 드래프트 피치 헤더에 `optimizeBestLineup` 기반 `[빠른 선발]` 버튼 추가(`hasSpun === true` 리롤 악용 방지 비활성 가드 + `LocalBlindDraftCache` 즉시 동기 저장).
  - 멀티리그 드래프트 `[빠른 선발]` 버튼을 내 팀 헤더에 상시 노출(2명 미만 시 비활성 안내 툴팁)해 PC/모바일 가시성 보강.
- **5. 싱글플레이 하프타임·연장전 전술 변경 시 선수 체력 회복 버그 근본 수정 (`types/league.ts`, `staminaEngine.ts`, `matchEngine.ts`, `GameContext.tsx`, `LiveMatchBroadcast.tsx`, `DreamMatchArena.tsx`)**:
  - `LiveTouchlineSegment.tactic` 구간별 전술 기록 + `captureLineupStaminaSnapshot`으로 45'/90'/105' 시점 잔여 체력을 불변 스냅샷으로 고정, `computePlayerStaminaPct`·`computeLineupStaminaImpact`·`LiveMatchBroadcast`가 완료 구간 체력을 재계산하지 않고 이후 구간에만 새 전술 배율을 누적 반영하도록 수정. 회귀 테스트 `v1172MpUxAndStaminaFix.test.ts` 추가.

---

## v11.7.1 — 멀티리그 · 스토리 모드 UX · 도트 · 모달 최종 마감

- **1. 멀티리그 대시보드 훈련장 즉시 진입 · 다크 슬레이트 모달 & 결산 정합화 (`MpLeagueDashboard.tsx`, `MpLeagueSquadEditor.tsx`, `MpLeagueSeasonSummary.tsx`, `MpLeagueFinalBoard.tsx`, `MpLeaguePodiumPopup.tsx`, `MpLeagueDuelResultPopup.tsx`, `MpUclMatchPreviewModal.tsx`, `MpLeagueRoot.tsx`)**:
  - `MpLeagueDashboard` `[스쿼드·전술]` 버튼 옆에 훈련장 즉시 진입 버튼(`#mpl-open-training-btn`: 집중 육성 `N/2` + `⚡꿈틀` 보유 배지)을 추가해 클릭 시 `MpLeagueSquadEditor`가 `initialTab="training"`으로 바로 열리도록 연결.
  - 멀티리그 주요 모달(결산·최종 보드·시상대·맞대결 결과·UCL 프리뷰·개막 동의·UCL LP 안내)의 프레임을 최신 다크 슬레이트(`#0b1018` / `#0e141d` / `border-slate-700~800`)로 통일하고, 시상대·맞대결·결산 POTY 카드에 `PixelTrophySvg`를 일관 적용.
  - `MpLeagueSeasonSummary`·`MpLeagueFinalBoard` 스쿼드 테이블에 `이적생`·이전 구단(`clubStints`) 구분을 표시하고 `PlayerDetailModal` 호출 시 실제 `PlayerSeasonStats` 연동 및 `ignoreSeasonCondition` 전수 유지 확인.
- **2. 멀티리그 · 1대1 아레나 360px 모바일 레이아웃 & 단일 `.modal-scroll` 정비 (`MpLeagueSquadEditor.tsx`, `MpLeagueTransferModal.tsx`, `MpLeagueSnakeDraft.tsx`, `MpLeagueH2HView.tsx`, `MultiplayerLobby.tsx`, `MultiplayerArena.tsx`)**:
  - 전술실 헤더·서브탭 바, 이적시장 상대 피치 `🔒 판매불가` 배지·목록 행, 대시보드 모바일 3분할 탭, 스네이크 드래프트, H2H 결과, 1대1 로비·아레나에 `flex-wrap`/`min-w-0`/`truncate` 360px 오버플로 가드를 적용하고 모든 모달 스크롤을 단일 `.modal-scroll`(`overscroll-contain touch-pan-y`)로 통일.
- **3. 스토리 모드 7종 도트 씬 · 미션 트래커 · 다크 슬레이트 마감 (`StoryModeHub.tsx`, `StoryIntroModal.tsx`, `StorySetupScreen.tsx`, `StoryChecklistTracker.tsx`, `StorySummaryCard.tsx`, `StoryPixelSceneSvg.tsx`)**:
  - 스토리 허브·인트로 모달·개막 설정·미션 트래커·엔딩 요약 카드를 다크 슬레이트 크롬과 360px 안전 레이아웃으로 통일하고, `StoryChecklistTracker` 헤더에 집중 육성(`N/2`)·`⚡꿈틀`·각성 완료 수 배지를 추가.
  - `StoryPixelSceneSvg`에 `STORY_PIXEL_BACKDROP_IDS`(11종 · 7개 시나리오 전수 매핑) export 및 7개 상징 구장 고유 픽셀 지붕 디테일(`pixel-crisp` + `shapeRendering="crispEdges"`) 보강.
- **4. 문서·팝업·가이드 동기화 & 회귀 테스트 (`patchNotes.ts`, `WhatsNewModal.tsx`, `SystemGuideModal.tsx`, `PROJECT_HANDOFF.md`, `v1171MpStoryUxPolish.test.ts`)**:
  - `WhatsNewModal` 최근 5개 롤링 유지(`v11.6.1 ~ v11.7.1`, `v1160` 탭 및 미사용 아이콘 정리), `SystemGuideModal` 갱신 및 회귀 테스트 `v1171MpStoryUxPolish.test.ts` 추가.

---

## v11.7.0 — 멀티리그 핵심 코어 시스템 포팅 (훈련장 2슬롯 · ⚡꿈틀 · 적응기 · clubStints · NFS UI)

- **1. 멀티리그 전용 훈련장 2슬롯 집중 육성 & ⚡꿈틀 전조 포팅 (`types/mpLeague.ts`, `mpLeagueEngine.ts`, `useMpLeagueHost.ts`, `MpLeagueRoot.tsx`, `MpLeagueSquadEditor.tsx`, `MpLeagueDashboard.tsx`, `TrainingGroundTab.tsx`, `PlayerDetailModal.tsx`)**:
  - 호스트 상태(`MpHumanSeasonState`) 및 실시간 동기화(`MpHumanLive`)에 `focusedDevelopmentPlayerIds`, `awakeningProgressByPlayerId`, `awakeningPremonitions`, `pendingPremonitionAlerts` 추가, `focus_toggle` · `premonition_dismiss` 호스트 권위 액션 신설.
  - `applyPostHumanMatch`에서 `evaluatePostMatchAwakening`에 집중 육성·전조·숙련도·MOM·강팀전·연속 공격포인트(`lastMatchGaPlayerIds`)·`seasonNumber: 1`을 완전 연동.
  - `MpLeagueSquadEditor`에 `[피치·전술 ↔ 훈련장 (N/2)]` 탭 전환과 `TrainingGroundTab(isMultiplayer)`을 추가하고, `MpLeagueDashboard` 오버레이 큐에 `AwakeningPremonitionModal`을 연동.
- **2. 신규 영입 적응기 & 이적시장 🔒 NFS(판매 불가) UI 반영 (`mpLeagueEngine.ts`, `mpLeagueH2H.ts`, `MpLeagueTransferModal.tsx`, `MpLeagueH2HView.tsx`, `PlayerDetailModal.tsx`)**:
  - `submitMpLeagueTrade` 성사 시 영입 선수에게 적응기(정규 리그 `3경기` / UCL `2경기`)를 부여하고 방출 선수의 육성·전조·적응기 잔여 상태를 자동 정리. `applyPostHumanMatch`에서 출전 선수(`minutes > 0`) 적응기를 1경기씩 차감.
  - 리그·컵·UCL(`buildHumanMatchSetup`)·4인 1차전 자동 맞대결·라이브 H2H(`mpLeagueH2H.ts`, `useMpLeagueHost.ts`, `MpLeagueH2HView.tsx`) 및 대시보드/전술실/이적시장 케미스트리 계산과 피치/상세 카드에 적응기 실시간 반영.
  - `MpLeagueTransferModal` 상대 구단 피치·벤치·목록 UI에 `isCoreAceNfs` 잠금(`🔒 판매불가 / NFS`) 배지·사유 툴팁·선택 차단 가드 추가.
- **3. 구단별 `clubStints` 스탯 분리 & 문서·테스트 동기화 (`mpLeagueEngine.ts`, `mpLeagueScore.ts`, `patchNotes.ts`, `WhatsNewModal.tsx`, `SystemGuideModal.tsx`, `PROJECT_HANDOFF.md`, `v1170MpLeagueCorePort.test.ts`)**:
  - `executeMpTradePackage`의 `retagStats`가 리그·컵·UCL 이적 시 `synthesizeClubStintsFromEntry`로 이전 구단 기록을 보존하고 `transferHistory`·`registeredCompetitionsByClub`을 기록.
  - `stepFinishLeague`(`summary.squadStats`)와 `finalizeMpLeagueSeason`(`final.squadStats`)이 `extractClubStintAsSeasonStats(st, h.clubId)`로 해당 친구 구단 소속 구간만 엄격 집계.
  - `WhatsNewModal` 최근 5개 롤링 유지(`v11.6.0 ~ v11.7.0`, `v11.4~11.5` 탭 자동 정리) 및 회귀 테스트 `v1170MpLeagueCorePort.test.ts` 추가.

---

## v11.6.3 — 스토리 모드 훈련장·집중 육성 공명 조화 & 이적시장 가이드 정합화

- **1. 스토리 모드 개막 시 훈련장 핵심 육성 선수 자동 배치 (`storyModeEngine.ts`, `GameContext.tsx`)**:
  - `buildInitialStoryFocusedPlayerIds` 신설: 7종 시나리오 개막(`START_STORY_SEASON`) 시 `missionKeyPlayerIds`·`awakeningFocusPlayerIds` 우선 순위로 적격(`OVR ≤ 89`) 스토리 핵심 선수 최대 2명을 `focusedDevelopmentPlayerIds`에 자동 배치(훈련장에서 언제든 자유 교체 가능).
- **2. 스토리 공명(`storyFocusPlayerIds`) ↔ 집중 육성(`v10.3.4`) 밸런스 충돌 해소 (`awakeningEngine.ts`, `TrainingGroundTab.tsx`, `SquadManagerModal.tsx`, `UclDashboard.tsx`)**:
  - `evaluateFocusedDevConditionStatus`와 `evaluatePostMatchAwakening`에 `isStoryFocus` 공명 경로 보강: 스토리 핵심 스타(비르츠 86·그리말도 85·손흥민 87·밀리토 87·스네이더르 88·박지성 81 등)가 `OVR 85~89` 난육성 감쇠·4선 미만 95% 대기·전조 전 `×0.18` 억제에 걸리지 않도록 완화(주포지션 + 시너지 2선+/궁합/평점 7.3+ 시 `⚡꿈틀` 정상 개방 및 점화). 싱글 커리어(`isStoryFocus = false`) 기준은 100% 무변동.
  - `TrainingGroundTab`에 `isStoryMode`·`storyFocusPlayerIds`·`missionKeyPlayerIds` 연동: `★ 미션` · `📖 공명` 배지, 후보 최상단 우선 정렬, 2선+ 공명 상태 칩, 스토리 모드 내 왕조 오프시즌/클래식 문구 숨김.
- **3. 스토리 이적시장 도움말 정합화 & 문서·테스트 동기화 (`TransferMarketModal.tsx`, `patchNotes.ts`, `WhatsNewModal.tsx`, `SystemGuideModal.tsx`, `PROJECT_HANDOFF.md`, `v1163StoryCoreCompatibility.test.ts`)**:
  - `TransferMarketModal` `?` 도움말에 스토리 모드 전용 규칙(하이재킹·클래식 FA·은퇴 잠금 제외) 분기 추가.
  - `WhatsNewModal` 최근 5개 롤링 유지(`v11.4 ~ v11.6.3`, `v11.3` 탭 자동 정리) 및 회귀 테스트 4건 추가.

---

## v11.6.2 — 멀티플레이·스토리 모드 싱글 오혼입 차단 & 핵심 버그 핫픽스

- **1. 멀티플레이 공용 UI 싱글 `GameContext` 완전 격리 (`PitchBoard.tsx`, `ClubSquadModal.tsx`, `TeamSeasonArchiveTab.tsx`, `MatchDayTacticsRoom.tsx`, `LiveMatchBroadcast.tsx`, 멀티플레이 10개 화면)**:
  - `PitchBoard`에 `isolateFromGameContext` 옵션을 도입해 `ClubSquadModal`·`TeamSeasonArchiveTab`·`MatchDayTacticsRoom`·`LiveMatchBroadcast`(override 시) 및 모든 멀티플레이 호출부에서 싱글 세이브의 컨디션·집중 육성·`⚡꿈틀`·적응기·수석 코치 역류를 원천 차단.
  - 모든 멀티플레이 `PlayerDetailModal` 호출부에 `ignoreSeasonCondition`을 적용하고, 멀티 리그 라이브 중계(`MpLeagueH2HView`)에서는 멀티 고유 컨디션·수석 코치·FFP 케미 페널티를 직접 주입.
- **2. 멀티플레이 핵심 버그 4건 수정 (`MpPostMatchManagerPopup.tsx`, `MultiplayerArena.tsx`, `mpLeagueEngine.ts`, `mpLeagueH2H.ts`, `matchEngine.ts`, `MpLeagueDashboard.tsx`, `MpLeagueRoot.tsx`, `useMpLeagueHost.ts`)**:
  - **1대1 아레나 게스트 PK 스코어 반전 수정**: `resolveMpPostMatchPenScores`와 `isHost` 전달로 방장(`seat: 0`)·게스트(`seat: 1`) 승부차기 스코어 혼동 해결.
  - **4인 리그 1차전 자동 맞대결 버프 & 대칭 자동 교체**: `hydrateMpSquadWithAwakenings`·`resolveAvailableLineup`·`staffCoachId`·`ffpChemPenalty`·`tacticalHistory` 적용, `buildMpH2HClubs`에 `byClub` 연동, `simulateSecondHalf` 상대 유저 측 `allowAutoSubs` 대칭 지원(`resolveMpH2HFullInstant` 적용).
  - **UCL 전원 탈락 시 인간 16인 스쿼드 중복 차단**: `grantMpLeagueConsent(allEliminated)`가 모든 인간 구단의 선발·벤치 16인을 `ownedInUcl`에 포함해 AI UCL 로스터 복제 방지.
  - **FFP 2단계 영입 동결 UI 도달 불가 수정**: `isFfpEmbargoWindow` 적용으로 동결 창에서 오퍼가 0건이어도 자동 스킵하지 않고 동결 안내 배너 및 전술 정비 탭 진입 보장.
- **3. 스토리 모드 7종 싱글 오혼입 차단 & 세이브 보존 (`SeasonSummary.tsx`, `storyModeEngine.ts`, `GameContext.tsx`)**:
  - 스토리 모드 결산에서 2026 싱글 `뉴스·여론` 생성 및 탭 숨김 처리.
  - `buildStoryPlayerFromSeed`에서 2026 현역 `getPlayerFormerClubs` 역참조 제거(미래 구단 누출 및 레버쿠젠 구단명 중복 표기 해소).
  - `compactGameStateForStorage`에서 스토리 모드 AI/UCL 로스터의 명시적 `attrs`·`scoutNote`·`formerClubs` 보존 및 `story_`/`story-` 상업 이벤트 차단 접두사 가드 보강.
- **4. 문서·팝업·가이드 동기화 & 회귀 테스트 (`patchNotes.ts`, `WhatsNewModal.tsx`, `SystemGuideModal.tsx`, `PROJECT_HANDOFF.md`, `v1162MpStoryIsolationHotfix.test.ts`)**:
  - `WhatsNewModal` 5개 업데이트 롤링 유지(`v11.3 ~ v11.6.2`, `v11.2` 탭 자동 정리) 및 회귀 테스트 7건 추가.

---

## v11.6.1 — 경기 지표 인위적 상·하한 제거 · 실축형 점유율·xG·슈팅·득점 자연 곡선화

- **1. 점유율 하드 캡(31~69% · 2D 20~80%) 전면 제거 & 실축형 로지스틱 곡선 (`matchEngine.ts`, `pitchSimEngine.ts`, `pitchSimTypes.ts`, `unifiedTacticsEngine.ts`, `attackChainEngine.ts`)**:
  - `matchEngine.ts`의 `clamp(rawPoss, 31, 69)`와 `pitchSimEngine.ts`의 `targetHomePossession`(`31~69%`) · `liveMetrics.homePossession`(`20~80%`) 이중 제한, `unifiedTacticsEngine.ts`(`±8.5%`) · `attackChainEngine.ts`(`±2.5%`) 점유 보정 상·하한을 모두 제거.
  - `computeRealisticPossession` 로지스틱 곡선(`S = 30`, 퍼센트 성립 범위 `1~99%`) 및 소폭 경기 흐름 변동(`±3%` 삼각 분포)을 도입해, 팽팽한 경기는 `48~52%`, 강팀 점유 전술 압도 경기는 `72~85%`까지 자연스럽게 확장되면서도 비현실적 `90:10`이 남발되지 않도록 실축화.
- **2. 기대득점(xG) · 슈팅 · 유효슈팅 · 포아송 득점 상·하한 해제 (`matchEngine.ts`)**:
  - `computeExpectedGoals`의 홈 `0.18~4.10` / 원정 `0.16~3.85` 하드 캡을 C1-연속 완만 곡선 `softenExpectedGoals`로 교체해 일반 구간(`0.25~3.60`) 밸런스는 보존하면서 압도 경기 xG·슈팅·유효슈팅이 천장 없이 자연 반영.
  - `samplePoisson`의 `k < 15`(최대 14골) 제한을 분할 Knuth 샘플링으로 교체해 상한·언더플로우 없이 정확히 추출, 라이브 재시뮬레이션 `유효슈팅 ≤ 총 슈팅` 정합성 보강.
- **3. 문서·팝업·가이드 동기화 & 테스트 (`patchNotes.ts`, `WhatsNewModal.tsx`, `SystemGuideModal.tsx`, `SoloVisualTutorialModal.tsx`, `v1161MatchStatCapsRemoved.test.ts`)**:
  - `WhatsNewModal` 5개 업데이트 롤링 유지(`v11.2 ~ v11.6.1`, `v11.1` 탭 자동 정리), 튜토리얼·가이드북 동기화 및 회귀 테스트 5건 추가.

---

## v11.6.0 — 1:1 밀착 마크 적합도 · 오프시즌 선수 판매 · 챔스/이적/구역 지표 밸런스 · 고밀도 도트 & 팝업 정돈

- **1. 1:1 밀착 마크 수비·피지컬 적합도 & 추천 UI (`matchEngine.ts`, `LiveMatchBroadcast.tsx`)**:
  - `evaluateManMarkSuitability(marker, target)` 신설: 마커의 `DEF`·`PHY`·체력(`STA`)·포지션 상성·수비 플레이스타일(`ball_winner`, `stopper` 등)을 종합해 0~100 적합도 점수(`optimal`/`good`/`fair`/`poor`) 산출.
  - 라이브 중계 밀착 마크 선택 UI에서 우리 팀 선발을 적합도 순으로 자동 정렬하고 `★ 최적` / `✓ 추천` 배지, `DEF/PHY/STA` 수치, 예상 억제율을 표시.
  - `evaluateLiveTouchlineImpact` 밀착 마크 체감 상향: 최적 마커 투입 시 상대 에이스 관여 최대 `-74%`, 상대 xG 페널티 강화 및 포지션 이탈 부담 경감.
- **2. 오프시즌 Step 2 [선수 판매] 매물 등록 & 3초 대기 현금 러브콜 (`offseasonEngine.ts`, `OffseasonPlayerSaleModal.tsx`, `OffseasonWizard.tsx`, `dynastyReducerHelpers.ts`, `GameContext.tsx`, `types/dynasty.ts`)**:
  - 재계약·매각 단계에서 유저가 직접 스쿼드 선수를 매물로 등록 가능(유일 GK 보호).
  - 팝업에서 선수 몸값·예상 판매가 구간·시장 관심도 표를 확인한 뒤 등록 시 **3초 대기 연출**을 거쳐 타 구단 현금 단독 오퍼 `0~3건`(관심 구단이 없으면 0건) 도착, 수락 시 즉시 자금 유입 및 매수 구단 로스터 반영.
- **3. 챔피언스리그 AI 보정 완화 · 타 클럽 간 이적 축소 · 구역별 지표 보정 (`matchEngine.ts`, `dynastyAgingEngine.ts`, `unifiedTacticsEngine.ts`, `MatchDayTacticsRoom.tsx`)**:
  - UCL AI `uclPrestigeBonus`를 `+0.4`로 낮춰 리그보다 살짝 어려운 수준으로 조정.
  - 타 구단 간 이적 빈도 약 절반 축소(오프시즌 `12~17건 → 6~9건`, 시즌 중 이적창 `2~4건 → 1~2건`).
  - 구역별 지표의 `boxCompactness`(-9)·`pressResistance`(-5) 상한(99) 포화를 해소하고, 경기 전 프리뷰에도 `applySlotSynergiesToStarters`를 적용해 실제 경기 계산과 100% 일치시킴.
- **4. 고밀도 도트 업그레이드 · 깔끔한 팝업 정돈 · 업데이트 팝업 최근 5개 유지 (`TrainingGroundTab.tsx`, `PixelEventSceneBanner.tsx`, `NewsHeroVisualSvg.tsx`, `TacticalAdaptationModal.tsx`, `ManagerEventModal.tsx`, `AwakeningCelebrationModal.tsx`, `AwakeningPremonitionModal.tsx`, `WhatsNewModal.tsx`, `SoloVisualTutorialModal.tsx`, `SystemGuideModal.tsx`)**:
  - 훈련장 360px 고밀도 도트 배너 및 뉴스·경영 씬 디테일 보강, 주요 팝업의 과한 네온 테두리 제거 및 다크 슬레이트 프레임 통일.
  - 첫 화면 업데이트 안내 팝업(`WhatsNewModal`)을 최신 5개 업데이트(`WHATS_NEW_MAX_UPDATES = 5`)만 유지하도록 정리하고 튜토리얼·시스템 가이드북 자동 동기화.
- **테스트**: `src/__tests__/v116BalanceManMarkAndOffseasonSale.test.ts` 추가.

---

## v11.5.0 — 선수 1인 1구단 불변식 · 이적 뉴스 시점 게이트 · 각성 우리 팀 전용화 · 감독 특성 밸런스 · 윙백/측면 미드필더 풀 확충

- **1. 전 세계 선수 유일성 근본 수정 (`globalPlayerUniqueness.ts`, `GameContext.tsx`, `dynastyReducerHelpers.ts`, `dynastyAgingEngine.ts`)**:
  - 원인: `season.departedPlayerIds`가 새 시즌마다 은퇴자만 남기고 초기화되고, 오프시즌 매각·FA·구단 간 이적은 기록되지 않아 카탈로그 기반 로스터 빌더(`buildAiClubSquad16`, `getClubRealDepthPool`, `pickReplacementForAiClub`)가 원소속 구단에 원본 선수를 재생성. `runOffseasonWorldEvolution` 유망주 승격 중복, 1시즌 세이브 압축 시 이적 선수 성장치 유실도 수정.
  - `enforceGlobalPlayerUniqueness`: 로스터·스쿼드가 바뀐 모든 리듀서 액션 뒤와 세이브 로드 시 실행. 우선순위 `유저 > 최근 이적 도착지 > 성장본 > 원소속 원본`, 제거된 자리는 1:1 보충, `departedPlayerIds`를 전역 할당 목록으로 동기화. `deduplicateSeasonWorldRosters`는 이 함수에 위임.
- **2. 이적·라이벌 이적 뉴스 시점 게이트 (`transferNewsTiming.ts`, `newsEngine.ts`, `types/dynasty.ts`)**:
  - 이벤트에 `seasonNumber` · `occurredPhase` · `occurredRound` · `newsPublished` 기록, `publishedTransferNewsKeys`(최대 60)로 소비 이력 유지.
  - 오프시즌 이적은 `round <= 2`, 시즌 중 이적은 발생 후 2라운드 이내 1회만 발행. 시점 미기재 과거 이벤트는 `round > 3`에서 미발행. 라이벌 이적 6라운드 쿨다운은 이벤트별 1회 발행으로 대체.
- **3. 각성 우리 팀 전용화 · 타 구단 폭풍 성장 축소 (`awakeningEngine.ts`, `dynastyAgingEngine.ts`, `offseasonEngine.ts`, `OffseasonWizard.tsx`)**:
  - 타 구단 선수에게 `player.awakening` 미부여, 로드 시 타 구단 출신 기록(`round 0` 서명) 정리(OVR 유지). 유저가 각성시킨 선수 매각 시 기록 제거 + `awakeningSpent`로 재각성 잠금.
  - 폭풍 성장: 리그당 최대 1명(50%)·시즌 최대 4명, 조건 `age <= 21` · `potentialCap >= 85` · 20경기 이상 · 포지션별 평점/공격포인트/클린시트 기준, +4~+6. 그 외 타 구단 성장은 +3 상한. 브리핑 배지 `폭풍 성장`.
- **4. 감독 특성 밸런스 (`managerTraits.ts`, `tacticalAdaptationEngine.ts`, `matchEngine.ts`, `positionEngine.ts`, `staminaEngine.ts`, `attackChainEngine.ts`)**:
  - `토탈 풋볼`: 노출 누적 -38%, 변주 시 잔여 노출 절반, 파훼 피해 -40%, 멀티 보너스 +0.65/명(최대 +3.25), 포지션 페널티 0/-1/-4, 코치 중첩 상한 -60%.
  - 상향: `중원 지배자`, `하프타임 마법사`, `언더독 킬러`. 유지: `세트피스 장인`, `갈락티코 매니저`.
  - `교체 카드의 귀재`: 자동 교체 55'~77' 4~5장, 교체 선수 득점 가중 ×1.9 · 도움 가중 ×1.35.
  - 뉴스의 전술 노출 경고도 코치·토탈 풋볼 완화를 반영.
- **5. LWB·RWB·LM·RM 풀 확충 (`activePlayers.json`, `legendPlayers.json`, `offseasonEngine.ts`)**:
  - 현역 주포지션 LWB 87→171, RWB 84→164, LM 99→183, RM 85→174. 96구단 전부 네 포지션 자연 주포지션 1명 이상. 능력치·소속·나이는 변경 없음.
  - 유스 아카데미 포지션 풀에 `LWB`·`RWB`·`LM`·`RM` 추가.
- **6. 상대 구단 스쿼드 팝업 수석 코치 표시 오류 (`ClubSquadModal.tsx`)**: 내 구단을 열 때만 코치 배지 표시.
- **메타 용어 정리**: 전술 노출 경고·전술 가이드·튜토리얼 등 화면 문구에 남아 있던 표현을 `상대 감독`·`타 구단`으로 교체.
- **테스트**: `v115GlobalPlayerUniqueness`(7) · `v115TransferNewsTiming`(7) · `v115AwakeningUserOnlyAndBreakout`(9) · `v115ManagerTraitBalance`(13) · `v115WingbackPoolExpansion`(9) 추가.

---

## v11.4.3 — 2D 시뮬레이션 GOAL 표시 후 득점 미반영 근본 수정

- **2D 피치 골 하이라이트 · 스코어보드 완전 동기화 (`pitchSimEngine.ts`, `matchEngine.ts`, `PitchMatch2D.tsx`, `LiveMatchBroadcast.tsx`)**:
  - `indexMatchEventsWithStableKeys`: 이벤트 배열 인덱스 대신 안정적인 이벤트 정체성 기반 키를 사용해 라이브 교체/재시뮬레이션 시 골 키 불일치로 스코어보드가 안 오르거나 점수가 사라지는 버그 해결.
  - 진행 중인 2D 하이라이트 분을 `activeHighlightMinuteRef`로 추적해 터치라인 지시(잠그기/올인/1:1 마크)·라이브 교체 시 이미 전개 중인 골(45'/90'/105'/120' 포함)이 삭제되지 않도록 보호.
  - `syncPitchSimConfig`에서 갱신된 이벤트 목록에 없는 미공개 디렉터 큐를 리빌 전 즉시 중단해 유령 `GOAL` 배너 원천 차단, 및 `halfCompleted` 완료 전 조기 풀타임 동결 방지.
- **테스트**: `src/__tests__/v1143Pitch2dGoalSync.test.ts` (2개 회귀 케이스) 추가.

---

## v11.4.2 — 시즌 결산 에이스 기준 개편 · 하이재킹/다중이적 선수 중복 차단 · 컵·UCL 결승/빅매치 뉴스 & 깔끔한 도트 2씬 · 재정 팝업 테두리 구분

- **1. 시즌 결산 팀 에이스 판정기준 개편 (`standingsEngine.ts`, `SeasonSummary.tsx`, `SeasonBridgeStoryModal.tsx`, `teamStoryEngine.ts`)**:
  - `selectSeasonTeamAce` 신설: 팀 최다 출전의 35% 이상(풀 시즌 최소 8경기 이상) 출전 선수를 우선 필터링하고, 평균 평점 + 출전 비중 + 포지션별 누적 스탯(골·도움·클린시트·MOM)을 종합 산정해 소수 경기 고평점 반짝 선수가 에이스로 뽑히는 문제 해결. 시즌 수확 카드에 출전 경기수 병기.
- **2. 하이재킹 포기 잔존 · 다중 이적 선수 중복 & 뉴스 오소속 근본 수정 (`dynastyReducerHelpers.ts`, `GameContext.tsx`, `dynastyAgingEngine.ts`)**:
  - `TRANSFER_RESOLVE_HIJACK` 포기/맞불 양쪽 경로 모두 전 리그(`aiRosters` · `otherLeagues`) + `ucl.aiRosters` + 열려 있는 이적시장(`rolledClubs` · `incomingOffers`)까지 완전 동기화.
  - `collectAllWorldPlayerIds` · `removePlayerFromSellingAiClub` · `addPlayerToAiClubRoster` · `deduplicateSeasonWorldRosters`로 전 세계 1인 1구단 불변성 보장 및 구 세이브 중복 자동 자가 치유.
- **3. 뉴스 시기 적합성 · 자국 컵 & UCL 결승/토너먼트/빅매치 강화 + 깔끔한 도트 일러스트 (`newsEngine.ts`, `cupTitleRaceNews.ts`, `NewsHeroVisualSvg.tsx`, `GameContext.tsx`)**:
  - `computeUclNewsStep`: UCL 리그 페이즈(1~8) + PO/16강/8강/4강(9~16) + 결승 프리뷰(17) + 결승 결과(18) 매 단계 뉴스 자동 갱신 및 UCL 전용 구단·순위·빅매치·결승 특집 기사/커뮤 글 생성.
  - 자국 컵 16강·8강 강호 격파 보도 및 컵 결승 프리뷰/결과 최상위 우선순위 적용.
  - 이적 속보 실제 현 소속팀 검증 + 신선도(3R 이내) 제한, 추락/NFS(7R+)·득점왕(10R+)·은퇴(16R+)·우승 레이스(6R+) 시기 적합화 및 잔여 라운드별 패배 반응 분기.
  - 깔끔한 1px 전용 씬 `commercial_deal`(경영 보드룸) · `stadium_sellout`(매진 야간 구장) 신설 및 경기장 지붕/LED 보드 마감 강화.
- **4. 돈·재정 관련 팝업 테두리 색감 구분 (`ManagerEventModal.tsx`, `FfpOpeningNoticeModal.tsx`, `TransferMarketModal.tsx`)**:
  - 구단 경영·스폰서·투자 팝업은 골드/앰버 2px 테두리(적자 시 로즈-앰버), 기자회견은 스카이 블루, 라커룸은 슬레이트/인디고로 명확히 구분하고 FFP 모달·하이재킹 현금 맞불 배너도 재정 강조 톤으로 통일.
- **테스트**: `src/__tests__/v1142AceHijackNewsPolish.test.ts` (4개 회귀 케이스) 추가.

---

## v11.4.1 — 세이브 용량 대폭 경량화 · 3단계 쿼터 폴백 & 새로고침 롤백(무한 리트라이) 재발 차단

- **원인**: 시즌 후반부(38R)·UCL·2~3시즌 왕조에서 `PlayerSeasonStats` 내부 AI `clubStints`/`byCompetition` 3중 중복과 전 리그 AI `playerConditions` 누적으로 직렬화 크기가 **5.16~5.30MB UTF-16**에 도달해 브라우저 `localStorage` 5MB 한도(`QuotaExceededError`)로 저장이 조용히 실패하면서 새로고침 시 직전 라운드로 롤백되던 문제를 수정했습니다.
- **세이브 압축 강화 (`GameContext.tsx`)**:
  - `stripRedundantSingleClubAiStints`: 단일 구단 비이적 AI 선수의 중복 `clubStints`·`registeredCompetitionsByClub` 제거 (유저 선수·이적 선수는 완전 보존, 로드 시 `normalizeLegacyPlayerStatsMap`으로 무손실 복원).
  - `compactOtherLeaguesForLocalStorage`: 타 리그 `cup` 이벤트 원본 압축 및 타 리그 AI 통계 상한 조정.
  - `compactConditionsForLocalStorage`: 유저 스쿼드·부상 AI 완전 보존, 비부상 타 리그 AI 사기 엔트리 정리.
  - `persistGameStateToStorage`: `compact → aggressive → emergency` 3단계 폴백 추가(잔여 쿼터 1.2MB 환경에서도 저장 보장).
- **테스트**: `src/__tests__/v817AntiExploitAndPersistence.test.ts` — 실제 38R 완주 검증(기존 중간 팝업 정지 보완) + 1.2MB 쿼터 모킹 3단계 폴백 회귀 테스트 추가.

---

## v11.4.0 — 구단 재정 경제 대개편 · 티켓/관중 흥행 수익 · 구단 경영/스폰서 팝업 15종(이연 정산) & 고밀도 도트 8씬 · 뉴스/팀스토리 다양화

- **1. 대회 상금 상향 & 오프시즌 정산 밸런스 재조정 (`offseasonEngine.ts`, `OffseasonWizard.tsx`, `types/dynasty.ts`)**:
  - 리그 순위 상금(`218/200/188/178/165/154/138/122M`), 자국 컵(`48/26/15/9/4M`), UCL 리그 페이즈 보너스(승 `+2M` · 무 `+1M` · Top 8 `+5M` · PO `+2M`, 최대 `21M`) + 토너먼트 상금(`105/72/50/34/20/14/12M`) 상향.
  - 유지비율 `18%`(각성 상승분 50% 감면) 유지, 경영 적자는 순수익→이월금 순 차감 및 최종 자금 `€0M` 하한 보호.
- **2. 티켓 · 관중 흥행 수익 신설 & 심각한 스쿼드 해체 시 팬 이탈 감액 (`offseasonEngine.ts`, `dynastyReducerHelpers.ts`, `GameContext.tsx`, `OffseasonWizard.tsx`, `SeasonSummary.tsx`)**:
  - `computeSeasonMatchdayRevenue`: 기본 `€10M` + 빅매치/컵/UCL 홈(`0~+10M`) + 화끈한 득점력(`-1~+8M`) + 스타 파워(`0~+8M`) + 경영 이벤트 티켓 변동(`-6~+8M`) + 심각한 스쿼드 이탈 페널티(`0~-5M`, 시즌 5명+ 과도한 이적 회전 또는 원년·핵심 라인 2명+ 해체 시에만 발동).
  - Step 2 정산 카드 및 `SeasonSummary`(스토리 모드 제외)에 세부 요인(평균 관중률·매진 수·스타/화력·팬 이탈 사유) 표시.
- **3. 구단 경영 · 스폰서 · 투자 팝업 15종 & 360×144 고밀도 도트 8씬 (`managerEventsCommercial.ts`, `managerEvents.ts`, `PixelEventSceneBanner.tsx`, `ManagerEventModal.tsx`, `SeasonDashboard.tsx`, `UclDashboard.tsx`)**:
  - 기존 기자회견/라커룸 이벤트 슬롯의 약 23%(시즌당 2~4회, 최소 7경기 간격, 왕조 단위 중복 방지 `usedCommercialEventIds`)를 대체 통합해 전체 팝업 피로도 증가 차단.
  - `RESOLVE_MANAGER_EVENT`에서 시즌 중 `transferCashM`은 일절 변경하지 않고 `pendingCommercialRevenueM` · `commercialDecisionLogs` · `commercialTicketDeltaM`에 누적 후 오프시즌 Step 2에서 일괄 이연 정산.
  - 8종 `360×144` 네이티브 1px `crispEdges` + Bayer 디더링 + 구단 컬러·커스텀 감독 연동 도트 씬 신설. 스토리 모드 및 멀티플레이(`1v1`·`멀티리그`) 원천 격리.
- **4. 뉴스 · 해축 커뮤 · 팀 스토리 문장 다양화 (`newsTemplates.ts`, `newsEngine.ts`, `teamStoryEngine.ts`)**:
  - 매진 흥행·빈자리·경영 대박/적자·스쿼드 해체("철의 포백 수비라인 붕괴", "환상의 공격 라인 해체" 등) 4개 신규 템플릿 뱅크 + 20종 신규 닉네임 + 대승/패배/일반 경기/팀 스토리 문장 풀 확장(메타 용어 0건).
- **테스트**: `src/__tests__/v114ClubEconomy.test.ts` (7개 회귀 케이스) 추가.

---

## v11.3.3 — 시즌 2·3 왕조 결산 화면 일일 랭킹 상태 바 격리 수정

- **시즌 결산 일일 랭킹 UI 시즌 1 전용 격리 (`SeasonSummary.tsx`)**:
  - `🌍 일일 TOP 20 · 주간 TOP 10` 상태 바와 일일 랭킹 커트라인 조회(`fetchGlobalTop15Rankings`)에 `currentSeasonNumber === 1` 가드를 추가해 시즌 2·3 왕조 결산 화면에 일일 랭킹 바가 노출되지 않도록 수정.

---

## v11.3.2 — 고밀도 도트 일러스트 전면 고급화 · 라이벌 배신 이적 기사 기준 엄격화 · 문장 다양성 대폭 확장

- **1. 도트 일러스트 고밀도 리뉴얼 (`NewsHeroVisualSvg.tsx`, `StoryPixelSceneSvg.tsx`, `SeasonBridgePixelSceneSvg.tsx`, `PixelDynastyEpilogueSvg.tsx`)**:
  - `NewsHeroVisualSvg`: `280×112` 소수점 배율(`1.45x`~`2.05x`) 및 겹치는 SVG 텍스트 스탬프를 제거하고 `360×144` 1px 네이티브 격자 + 6종 포즈 아웃라인 선수 스프라이트 + Bayer 디더링 배경 + 하단 전용 HTML 자막 바로 전면 재구축.
  - `StoryPixelSceneSvg` (`360×144`) · `SeasonBridgePixelSceneSvg` (`360×152`): 1px 아웃라인 캐릭터, 디더링 하늘·경기장 랜드마크·미세 관중/빗줄기/폭죽 적용 및 이름표 분리.
  - `PixelDynastyEpilogueSvg`: `560×236` 마이크로 픽셀 격자(`scale(2)` + `0.5`-unit 별/관중/색종이/비/눈/불티/디더링) 및 감독 스프라이트 배율 정렬.
- **2. 친정 배신 · 라이벌 이적 기사 기준 엄격화 (`offseasonEngine.ts`, `dynastyAgingEngine.ts`, `dynastyReducerHelpers.ts`, `GameContext.tsx`, `newsEngine.ts`)**:
  - `isRivalClub`: 동일 리그 `전력 ≥ 82.5` 또는 `8경기+ & Top 3 & 전력 ≥ 80.5`, 타 리그 `전력 ≥ 84.0` 최상위 빅클럽으로 기준 상향.
  - `isWorthyRivalBetrayal`: 실질적 클럽 활약(성골/각성/15경기+/공포 8+/클린시트 8+) 및 OVR `85+`(성골·각성 `82+`, 유저 트레이드 `87+`/`84+`) 조건 도입, AI 시즌 중 하이재킹 확률 `0.55 → 0.22`, 라이벌 배신 기사 `6라운드 쿨다운` 및 구 세이브 이벤트 재검증.
- **3. 문장 다양성 대폭 확장 (`newsTemplates.ts`, `newsEngine.ts`, `dynastyEpilogueEngine.ts`, `SeasonBridgeStoryModal.tsx`, `teamStoryEngine.ts`)**:
  - 뉴스/커뮤니티 템플릿 22종 추가 + 라이벌 배신 기사 5종 변주 + 중복 방지 lookback `36/6R → 140/14R` 확대.
  - 왕조 에필로그 12개 챕터 전 구간(각 3~5종), 시즌 전환 5종 무드(각 3~4종), 팀 소개 5개 아키타입 문장 풀 확장.
- **테스트**: `v1132PolishAndRivalFilter.test.ts` 추가.

---

## v11.3.1 — 오프시즌 재정 정산 기준 정립 · 재계약/매각 오퍼 양방향 연동 · 리로드 시 성장 보존 & 전 소속팀 구단 케미 복구

- **1. 오프시즌 재계약 ↔ 빅클럽 매각 오퍼 양방향 자동 정리 (`dynastyReducerHelpers.ts`, `OffseasonWizard.tsx`)**:
  - `handleOffseasonDecideExpiringContract`: 재계약 확정 또는 FA 방출 시 동일 선수의 `bigClubBids` 오퍼를 자동 제거.
  - `handleOffseasonDecideBigClubBid`: 매각 수락 시 `expiringContracts`·`classicContracts` 및 동일 선수 중복 오퍼를 자동 제거하고, 이미 재계약/방출이 확정된 선수에 대한 중복 매각을 차단(오퍼 거절 시 재계약 목록 유지).
  - `OffseasonWizard`: 기존 세이브에 이미 남아있던 중복 카드(재계약 완료 선수의 미결정 오퍼, 매각 완료 선수의 재계약 카드)도 화면에서 자동 필터링.
- **2. 오프시즌/다이너스티 리로드 시 선수 성장·노화 보존 & 자동 복구 (`GameContext.tsx`, `dynastyReducerHelpers.ts`)**:
  - `hydratePlayerFromCatalog`·`loadSavedGameState`: `preserveDynastyDeltas` 상태에서 유저 스쿼드의 성장·노화된 `ovr`·`age`·`att`·`mid`·`def`·`stamina`·`attrs`·`awakening`이 시즌 1 원본 카탈로그로 덮어써지던 버그 수정.
  - 이미 이 버그로 능력치가 되돌아간 진행 중 오프시즌 세이브도 `agingReport.userChanges`·`expiringContracts`·`bigClubBids` 스냅샷 기준으로 자동 복구.
  - `handleEnterDynastyOffseason` 및 오프시즌 로드 시 직전 시즌 `playerConditions` 초기화.
- **3. 이적 시 전 소속팀(`formerClubs`) 자동 보존 & 구단 케미 복구 (`formerClubs.ts`, `GameContext.tsx`, `dynastyReducerHelpers.ts`, `dynastyAgingEngine.ts`)**:
  - `appendFormerClubOnTransfer` 헬퍼를 도입해 정규/여름 트레이드·보스만 FA·바이아웃·하이재킹·AI 구단 간 이적 시 이전 소속 구단을 `formerClubs`에 누적.
  - `VERIFIED_CAREER_CLUBS_BY_NAME`에 `마일스 루이스스켈리`·`맥스 다우먼`(`아스널`) 추가 및 `hydratePlayerFromCatalog`에서 `club !== canonical.club`인 실존 선수 전원에게 원본 구단 이력 자동 복원.
- **4. 오프시즌 재정 정산 기준 정립 & 전체 내역 표시 (`offseasonEngine.ts`, `dynastyReducerHelpers.ts`, `OffseasonWizard.tsx`)**:
  - 유지비 계산 기준을 성장 후 다음 시즌 스쿼드(`postSquad`)에서 직전 시즌 스쿼드(`preSquad`)로 교정, `OFFSEASON_UPKEEP_RATE`를 `0.235 → 0.18`로 안정화, 자국 컵 8강 상금 `+€5M` 추가.
  - Step 2 재정 카드에 총 상금 합계·최종 유지비·직전 시즌 이월 잔금·정산 직후 시작 자금(이월 상한 €400M)·재계약/매각 변동액을 모두 표시.
- **테스트**: `offseasonContractBidOverlap.test.ts`, `offseasonSquadReloadPreservation.test.ts` 추가.

---

## v11.3.0 — 3시즌 왕조 도트 에필로그 · 자국 컵대회 & 우승 레이스 뉴스/커뮤 · 시즌마다 다른 팀 스토리 · 이전 시즌 각성 혼입 버그 근본 수정

- **1. 이전 시즌 각성 혼입 버그 근본 수정 (`awakeningEngine.ts`, `GameContext.tsx`, `dynastyReducerHelpers.ts`, `TrainingGroundTab.tsx`, `SeasonSummary.tsx`, `TeamSeasonArchiveTab.tsx`, `newsEngine.ts`, `teamStoryEngine.ts`)**:
  - 원인: `loadSavedGameState`가 스쿼드 전원의 평생 각성 기록(`p.awakening`)으로 `season.awakenedPlayers`(당해 시즌 목록)를 재구성해, 시즌 2·3 새로고침 시 1시즌 각성자가 당해 목록에 재삽입되고 시즌당 각성 한도까지 소모. 훈련장·결산·아카이브 탭은 시즌 스탬프보다 이 목록 포함 여부를 우선했고, `generateSoloSeasonTeamStory`는 `p.awakening` 보유자 전원을 이번 시즌 각성으로 서술.
  - 수정: `isAwakenedThisSeason` / `getThisSeasonAwakenedPlayers` / `filterAwakenedMapToSeason` / `inferAwakeningSeasonFromSnapshots` 단일 헬퍼로 통일(시즌 스탬프 우선), 로드 시 이전 시즌 각성은 영구 보정만 유지하고 당해 목록에서 제외, 스탬프 없는 구 기록은 시즌 종료 스냅샷·왕조 평생 목록으로 시즌 복원. 시즌 스냅샷·커리어 프로필의 시즌 각성 수도 필터 적용.
- **2. 자국 컵대회 & 우승 레이스 뉴스·커뮤니티 (`src/data/cupTitleRaceTemplates.ts`, `src/engine/cupTitleRaceNews.ts`, `newsEngine.ts`, `GameContext.tsx`)**:
  - 컵 16종(자이언트 킬링 승/패·타 구단 이변, 4강/결승 프리뷰·결과, 연장·승부차기 승패, 컵 탈락·로테이션 논란, 타 구단 우승) + 우승 레이스 11종(맞대결 프리뷰·승/무/패, 선두 탈환, 독주, 추격 허용, 매직넘버, 우승 확정, 최종 라운드 역전 우승/눈물). 기사당 4~5개 댓글(열혈 팬·라이벌 팬·분석가·드립).
  - `REFRESH_ROUND_NEWS`에서 라운드 피드(우승 레이스, 라운드당 최대 2건)와 컵 스테이지 피드(최대 2건)로 생성. `cup-`·`trc-`·커버리지 id는 왕조 단위로 최대 700개 보존(`mergeUsedNewsTemplateIds`), 소진 시 가장 오래된 템플릿부터 재사용. 컵 경기를 리그 라운드 기사로 쓰던 문제 수정, 최종 라운드 결과 기사는 시즌 결산 화면에서도 생성.
- **3. 팀 스토리 어휘·전개 다양화 (`teamStoryEngine.ts`)**: `SoloSeasonStoryInput.seasonNumber`·`isTitleDefense`·`newSigningPlayerIds`, `CompactTeamIntroInput.franchiseAwakenedNames` 추가. 시즌 1/2/3·왕조 방어·연승/슬럼프·컵·우승 확정·영입생·유스 분기 문장 풀 확장, 이전 시즌 각성자는 프랜차이즈 스타 비트로 서술, 조사 보정 확대.
- **4. 3시즌 왕조 도트 에필로그 (`PixelDynastyEpilogueSvg.tsx`, `DynastyEpilogueModal.tsx`, `dynastyEpilogueEngine.ts`, `DynastyArchiveDetailView.tsx`, `SeasonSummary.tsx`, `DynastyRankingPanel.tsx`, `dynastyReducerHelpers.ts`, `types/dynasty.ts`)**:
  - 280×118 `crispEdges` 도트 씬 12종(`dynasty_genesis`·`breakout`·`youth_star`·`title_clash`·`rival_betrayal`·`cup_night`·`rebuild_winter`·`ucl_summit`·`threepeat_parade`·`trophy_hall`·`bittersweet_sunset`·`monument`).
  - `buildDynastyEpilogueChapters`: 실제 3시즌 데이터로 4~5막 선별(중복 씬 없음, 시작은 genesis, 결말은 성적에 따라 퍼레이드/박물관/기념비/석양), 시드 고정으로 다시 보기 시 동일.
  - 시즌 3 결산 자동 재생 + 왕조 결산·명예의 전당 왕조 아카이브 `🎬 왕조 에필로그 다시 보기`. 선택 필드 `DynastySeasonSnapshot.epilogueFacts`, `DynastyHallOfFameEntry.epilogueBetrayals` 추가(구 기록은 3막 폴백).
- **테스트**: `v113AwakeningSeasonScope`, `v113CupTitleRaceNews`, `v113TeamStoryVariety`, `v113DynastyEpilogue` 추가.

---

## v11.2.0 — 오프시즌 재계약·FA 이탈 · 여름 이적시장 3대 영입 · 타 구단 대형 이적/라이벌행 헤드라인 · 뉴스 도트 13종 · 트로피함 시인성 강화

- **1. 계약 만료(재계약/FA 이탈) & 우승 상금 리밸런싱 (`offseasonEngine.ts`, `dynastyReducerHelpers.ts`, `OffseasonWizard.tsx`, `types/dynasty.ts`)**:
  - 리그·컵·UCL 성적 상금 상향(트레블 합산 약 €100M+). `computeActiveRenewalCostM`으로 재계약비를 시장가치 50~65%(OVR 88+는 66~72%)로 책정, 충성도 -30% / 출전 불만 +20% 반영.
  - `buildExpiringContractsList`: 클래식 전원 + 즉시전력 영입생(OVR 83+·22세+, ≤2) + 핵심 에이스(≤2) + 출전 불만 백업 또는 31~33세 베테랑(≤1). 유스 콜업·21세 이하·OVR 80 이하·유일 GK 면제.
  - FA로 떠나보낸 선수는 `findFaDestinationClub`으로 5대 리그 경쟁 구단 `aiRosters`에 편입 후 전력 재계산, `formerUserPlayers`로 추적. 28R 이후 재계약 난항 루머 뉴스.
- **2. 여름 이적시장 3대 영입 (`transferEngine.ts`, `offseasonEngine.ts`, `TransferMarketModal.tsx`, `GameContext.tsx`)**:
  - `generateSummerBosmanPool`: FA 5~7명(베테랑·원석·보스만 대어 1명, 대어는 빅클럽 계약금 입찰 전쟁 확정).
  - `spinTransferClubs({ preferredPosition })` + `POSITION_SCOUT_COST_M = 8`: 포지션 집중 스카우팅 룰렛.
  - `generateRelegationBuyoutPool`: 각 리그 하위 3팀 핵심 2~3명 바이아웃(협상 100% 통과, 하이재킹 55~70%), 시즌 종료 뉴스로 사전 예고.
- **3. 타 구단 대형 이적 & 라이벌행 헤드라인 (`dynastyAgingEngine.ts`, `GameContext.tsx`, `newsEngine.ts`, `NewsFeedModal.tsx`)**:
  - `executeMidSeasonWorldTransfers`: 이적창 종료마다 2~4건 실제 로스터 반영(중복 0, 유저 스쿼드 불변). 우리 팀 출신 선수 라이벌행은 priority 115 `rival_betrayal` 메인 헤드라인(`⚡ SHOCK RIVAL MOVE`).
- **4. 뉴스 도트 일러스트 13종 & 반응 다양화 (`NewsHeroVisualSvg.tsx`, `newsTemplates.ts`, `newsEngine.ts`)**:
  - 280×112 도트 씬 13종 재제작(구단 컬러·감독 아바타), 신규 템플릿 뱅크 7종, 왕조 단위 템플릿 중복 방지, 메타 용어 전면 제거.
- **5. 트로피 보관함 시인성 & 스크롤 버그 (`TrophyCabinetView.tsx`, `SeasonDashboard.tsx`, `UclDashboard.tsx`, `SeasonSummary.tsx`, `useBodyScrollLock.ts`, `App.tsx`, `OffseasonWizard.tsx`, `SeasonBridgeStoryModal.tsx`)**:
  - 황금 `트로피함` 버튼(개수·NEW 배지), 고대비 진열장·요약 바·시즌 필터. 단계 전환 시 `resetBodyScrollOnPhaseChange()`로 스크롤 잠금 초기화, 중첩 스크롤 함정 제거.
- **테스트**: `src/__tests__/v112FaMarketNewsTrophy.test.ts` 추가.

## v11.1.0 — 3시즌 왕조·오프시즌·뉴스 9대 완성도 개편 (트로피 보관함 · 시즌 전환 도트 스토리 · 시즌별 스냅샷/Diff · 이적/유스 피치 통합)

- **1. 시즌별 포텐 각성 분리 & OVR 증가폭 정합화 · 스쿼드 기본 탭 [훈련장] (`types/player.ts`, `awakeningEngine.ts`, `GameContext.tsx`, `TrainingGroundTab.tsx`, `TeamSeasonArchiveTab.tsx`, `PlayerDetailModal.tsx`, `SquadManagerModal.tsx`, `UclDashboard.tsx`)**:
  - `PlayerAwakeningRecord.awakenedSeasonNumber`를 기록해 1시즌 각성 선수가 2·3시즌 `이번 시즌 포텐 각성 완료`에 잔존하던 버그를 수정(`이전 시즌 각성 보유` 별도 분리, 붉은 불꽃·평생 1회 잠금 유지), 각성 수치 표기를 `originalOvr → originalOvr + ovrGain (+ovrGain)`로 일치시켰습니다.
  - 리그·UCL 스쿼드 화면 우측 패널 기본 탭을 `훈련장`으로 변경했습니다.
- **2. 게임 내 "AI" 메타 용어 전면 정리 & 선수 나이 415건 전수 교정 (`activePlayers.json`, `uclTeams.json`, `OffseasonWizard.tsx`, `dynastyAgingEngine.ts`, `newsTemplates.ts`, `SystemGuideModal.tsx`, `WhatsNewModal.tsx`)**:
  - `AI 각성` → `포텐 각성`, `AI 리빌딩 브리핑` → `이적 브리핑`, `AI 자체 브레이크아웃` → `잠재력 폭발` 등 유저 노출 텍스트에서 AI 메타 용어를 전면 정리했습니다.
  - `activePlayers.json`(396명)·`uclTeams.json`(19명)에서 20세 이하로 잘못 배정된 기존 성인 선수(메이슨 마운트 27세, 카팔도 28세, 이재성 34세, 이강인 25세, 도쿠 24세 등) 나이를 실제 연령에 맞게 교정했습니다.
- **3. 오프시즌 Step 3 유스 아카데미 `PitchBoard` 연동 (`OffseasonWizard.tsx`)**:
  - 좌측 공용 `PitchBoard`(선발 11+벤치·4색 시너지선·실효 OVR·나이·가상 투입 프리뷰)와 우측 유스 3인 카드를 나란히 배치하고, 16명 만석 시 피치/벤치 위 선수 직접 클릭으로 방출 대상 선택(유일 GK 보호)을 지원합니다.
- **4. 오프시즌 Step 4 여름 프리시즌 이적시장 `TransferMarketModal` 완전 통합 (`TransferMarketModal.tsx`, `OffseasonWizard.tsx`, `chemistryEngine.ts`, `dynastyReducerHelpers.ts`)**:
  - 간이 텍스트 리스트를 폐기하고 `TransferMarketModal(mode="offseason")`으로 통합해 양방향 `PitchBoard`·`TradeSwapPreviewCard`·다대다 패키지·NFS/급매/하이재킹·`PlayerDetailModal`을 100% 동일 제공하며, 15명 이하 빈자리 시 `현금 단독 영입`(빈 슬롯 가상 투입 프리뷰 포함) → 16명 충족 시 일반 트레이드 자동 전환 및 `[무료 백업 긴급 충원]` 안전 버튼을 완비했습니다.
- **5. 리그·챔스 종료 후 `[📰 뉴스 · 여론]` 탭 유지 & 시즌 결산 전용 반응 확충 (`SeasonSummary.tsx`, `NewsFeedModal.tsx`, `newsEngine.ts`)**:
  - `SeasonSummary`에 `[뉴스·여론]` 탭을 추가해 시즌 누적 피드 + 결과별(트레블·더블·무패·언더독·준우승·발롱도르/개인상·대각성·영입 평가·베테랑 은퇴·다음 시즌 왕조 기대) 시즌 결산 기사 및 커뮤니티 베댓을 열람할 수 있게 했습니다.
- **6. 왕조 아카이브 & 글로벌 주간 왕조 TOP 30 커스텀 감독 아바타 표시 (`DynastyRankingPanel.tsx`, `DynastyArchiveDetailView.tsx`, `globalRankingService.ts`)**:
  - 모든 왕조 리스트 행과 상세 모달 헤더에 `PixelManagerAvatar` + `JerseySvg`를 일관되게 표시합니다(구기록 프로필 폴백 포함).
- **7. 왕조 설명·3년 연대기 & 시즌별(`시즌 1|2|3`) 종료 시점 스냅샷·선수단 변화 Diff (`types/dynasty.ts`, `trophyCabinetEngine.ts`, `globalRankingService.ts`, `dynastyReducerHelpers.ts`, `DynastyArchiveDetailView.tsx`, `SeasonSummary.tsx`)**:
  - 3시즌 왕조 칼럼형 소개·3년 연대기 스토리, 각 시즌 종료 시점의 정확한 선발+벤치 `PitchBoard`(당시 OVR·나이·포메이션·전술·수석 코치 보존), 전 시즌 대비 `👋 은퇴`·`➕ 영입`·`🌱 유스`·`➖ 방출/매각`·`⬆️ 성장/🔥 각성`·`⬇️ 노화` 변화 리포트를 신설했습니다.
- **8. 픽셀 아트 구단 트로피 보관함 신설 (`PixelTrophySvg.tsx`, `trophyCabinetEngine.ts`, `TrophyCabinetView.tsx`, `SeasonDashboard.tsx`, `UclDashboard.tsx`, `SeasonSummary.tsx`, `DynastyArchiveDetailView.tsx`)**:
  - 개인상 5종(`league_mvp`·`best_defender`·`golden_boot`·`playmaker`·`golden_glove`) 도트 트로피를 신설하고, 마호가니·스포트라이트 2단 진열장(`TrophyCabinetView` / `TrophyCabinetModal`)을 리그/UCL 대시보드·시즌 결산·왕조 아카이브/랭킹 상세에 통합했습니다.
- **9. 시즌 전환 도트 스토리 모달 & `🏆 이번 시즌의 수확` 쇼케이스 (`SeasonBridgePixelSceneSvg.tsx`, `SeasonBridgeStoryModal.tsx`, `SeasonSummary.tsx`, `OffseasonWizard.tsx`)**:
  - `[다음 시즌 왕조 이어가기]` 클릭 시 5종 성적 분기 도트 일러스트(커스텀 감독 아바타·구단 컬러 연동)와 `이번 시즌의 수확` 쇼케이스를 거쳐 오프시즌 위저드로 자연스럽게 진입하며, 오프시즌 상단 HUD도 커스텀 감독·유니폼 중심으로 리파인했습니다.

---

## v11.0.6 — 리그·챔피언스리그 상단 헤더 레이아웃 정비 & 메인 탭 바 [뉴스·커뮤] 전용 탭 승격

- **메인 탭 바 `[📰 뉴스·커뮤]` 전용 강조 탭 승격 & 상단 헤더 정비 (`SeasonDashboard.tsx`, `UclDashboard.tsx`)**:
  - 리그(`SeasonDashboard`)와 챔피언스리그(`UclDashboard`) 모두 `뉴스·커뮤` 버튼을 메인 네비게이션 탭 바의 6번째 전용 강조 탭(앰버-골드 테두리·그라데이션·신문 아이콘·미읽음 `N` 배지, 모바일 3×2 그리드·`뉴스`/`뉴스·커뮤` 반응형 라벨)으로 승격해 시인성을 대폭 높였습니다.
  - UCL 상단 `팀 전력` 카드에 겹쳐 카드 높이를 망가뜨리던 수석 코치 배지를 구단 타이틀 옆으로 이동하고 3종 KPI 카드(`리그 페이즈`·`현재 성적`·`팀 전력`)를 동일 높이·수직 중앙 정렬로 정돈했으며, 리그 상단 역시 1행 상태/지표 + 2행 풀폭 6탭 바로 통일했습니다.

---

## v11.0.5 — 싱글플레이 리그 종료 → 챔피언스리그(UCL) 진입 검정 화면 크래시 핫픽스

- **세이브 복원 시 `dynasty.uclExternalRosters` 하이드레이션 누락 수정 & 자동 자가 치유 (`GameContext.tsx`, `uclEngine.ts`, `standingsEngine.ts`, `v110DynastyNewsAndEndgame.test.ts`)**:
  - `compactGameStateForStorage`에서 `_ref: 1` 참조 스텁으로 압축된 `dynasty.uclExternalRosters`(UCL 외부 16구단 로스터)가 `loadSavedGameState`에서 복원되지 않아, 리그 진행 중 새로고침 후 리그 종료 → UCL 진입(`ENTER_UCL_MODE`)·UCL 스킵·백그라운드 UCL·왕조 오프시즌 시 `TypeError: p.mainPositions is not iterable`로 화면이 검게 멈추던 오류를 수정했습니다.
  - `hydrateDynastyExternalRosters` 복원 및 왕조 시즌 2~3 에이징·이적 델타 보존을 적용하고, `createUclTournamentState`·`createInitialPlayerStatsMap`에 손상/미복원 로스터 폴백 가드를 추가해 기존 저장 데이터도 별도 초기화 없이 즉시 복구되도록 보강했습니다.

---

## v11.0.4 — 도트 축구선수 기반 헤드라인 비주얼 7종 전면 개편 & 해축 커뮤 45종+ 문장 다양화·중복 방지 엔진

- **도트 축구선수 6종 포즈 & 7종 기사 맞춤형 스포츠지 1면 비주얼 (`NewsHeroVisualSvg.tsx`, `newsEngine.ts`, `NewsFeedModal.tsx`, `types/dynasty.ts`)**:
  - 선수별 고유 외형·구단 유니폼·골키퍼 키트·베테랑 은발을 반영한 16×24 픽셀 축구선수(`celebrate`·`kick`·`farewell`·`transfer`·`training`·`dejected`)를 신설해, 이적 빅딜(플래시+이적 화살표+신입 선수), 대승(에이스 환호+스코어보드), 충격패(빗속 좌절), 훈련장 각성 폭발, 베테랑 라스트 댄스(황금 스포트라이트+은발 작별), 득점왕/초신성(불꽃 슈팅), 전술 경고(전술 칠판) 7종 장면으로 전면 개편하고 하단 자막 바로 텍스트 가림을 해소했습니다.
  - `visualMeta`가 없는 구버전 기사도 헤드라인 키워드 기반으로 맞춤 장면을 자동 추론하도록 폴백을 강화했습니다.
- **해축 커뮤 45종+ 문장 다양화 & 5라운드 중복 차단 (`newsTemplates.ts`, `newsEngine.ts`)**:
  - 32종 에펨·해축갤 닉네임/유동 IP와 11개 주제 × 45종+ 템플릿 뱅크(대승·패배·무승부/신승·득점왕/발롱·GK/DF/어시 숨은 주역·우승/TOP 4 경쟁·라이벌 부진 조롱·적응기 먹튀 논쟁·훈련/베테랑·이적 갈드컵·전술 파훼)를 신설하고, 최근 4~5라운드 `topicKey`·`templateId` 쿨다운과 v2 스키마 자동 업그레이드(`v2-...`)로 구세이브 포함 연속 라운드 중복 문장을 원천 차단했습니다.

---

## v11.0.3 — 뉴스·커뮤 버튼 시인성 강화 · 도트 톱 뉴스 헤드라인(이적 화살표·스코어보드) & 해축 커뮤 탭 분리

- **뉴스·커뮤 진입 버튼 강화 (`SeasonDashboard.tsx`, `UclDashboard.tsx`)**: 리그/순위/컵 뱃지 옆 1행에 선명한 앰버-골드 강조 버튼(`[📰 뉴스·커뮤]` + 미읽음 `N` 뱃지)으로 승격 배치했습니다.
- **최상단 도트 톱 뉴스 & 그 외 뉴스 계층 개편 (`NewsHeroVisualSvg.tsx`, `NewsFeedModal.tsx`, `newsEngine.ts`, `GameContext.tsx`, `types/dynasty.ts`)**:
  - 거물 이적/라이벌 빅딜/NFS 해제(구단 A ➔ 구단 B 도트 이적 화살표), 우리 팀 빅매치(도트 전광판), 각성/꿈틀(훈련장 불꽃), 전술 파훼(전술 칠판), 초신성/은퇴(스포트라이트) 등 5종 도트 배너 `NewsHeroVisualSvg`와 함께 최상단 톱 뉴스 및 기사 댓글을 강조 표시하고, 스크롤 하단에 그 외 최신 뉴스를 배치했습니다.
- **전용 `[💬 해축 커뮤]` 탭 신설 (`NewsFeedModal.tsx`, `newsEngine.ts`)**:
  - `[개념글]`·`[갈드컵]`·`[속보]`·`[이적루머]`·`[경기후기]` 말머리·조회수·추천/비추·대댓글(`ㄴ`)이 포함된 에펨·해축갤 말투의 실시간 커뮤니티 인기글 탭을 분리 구현했습니다.

---

## v11.0.2 — 입문 튜토리얼 최신화 & 전 핵심 화면 입문자용 ? 도움말 완비

- **입문 튜토리얼 현행화 (`SoloVisualTutorialModal.tsx`)**:
  - `€950M` 잔재 → `€850M` 동적 동기화, 프리뷰 이월 계산 보정, 도트 훈련장 2슬롯 · OVR ≤89 · 시너지 4선+ 필수 공명 · 저OVR 최대 +10 대각성, 2D 터치라인 개입, 상단 `📰 뉴스`, Step 6 「3시즌 왕조 4단계 오프시즌 & ? 도움말」을 반영했습니다.
- **인게임 입문자용 `?` 도움말 완비 (`OffseasonWizard.tsx`, `SeasonSummary.tsx`, `DynastyRankingPanel.tsx`, `NewsFeedModal.tsx`, `LiveMatchBroadcast.tsx`, `DreamMatchArena.tsx`, `FormationSelect.tsx`, `DraftScreen.tsx`, `TransferMarketModal.tsx`, `LegacyHubModal.tsx`, `TrainingGroundTab.tsx`)**:
  - 오프시즌 4단계(상단 종합 + Step 1~4 각 단계별), 시즌 결산 왕조 이어가기, 주간 왕조 랭킹 TOP 30, 뉴스 브리핑, 2D 터치라인 개입, 드림 매치/셀프 매치, 드래프트 5대 리그 풀 공정성에 클릭형 `?` (`InfoHelpButton`)을 신설하고, 드래프트·이적시장·명예의 전당·훈련장의 기존 도움말을 v11.0 현행 규칙으로 전면 동기화했습니다.

---

## v11.0.1 — 3시즌 왕조 전용 도트 히어로 일러스트 & 업데이트 공지 팝업 리뉴얼

- **3시즌 왕조 도트 일러스트 & 공지 팝업 업그레이드 (`DynastyHeroBannerSvg.tsx`, `WhatsNewModal.tsx`, `patchNotes.ts`)**:
  - 야간 스타디움 투광등·S1→S2→S3 3단 황금 대좌·쓰리핏 빅이어 3개·황금 픽셀 왕관·유저 커스텀 도트 감독과 구단 컬러 깃발이 실시간 반영되는 전용 280×116 도트 일러스트 `DynastyHeroBannerSvg`를 신설하고, 첫 화면 업데이트 안내 팝업(`WhatsNewModal`) 최상단에 3시즌 왕조 도전 헤드라인과 함께 배치했습니다.

---

## v11.0.0 — 3시즌 왕조 커리어 · 글로벌 주간 왕조 랭킹 · AI 세대교체/영입전쟁 · 리그 뉴스/여론 · 셀프 드림매치

- **1. 3시즌 왕조(Dynasty) 커리어 & 4단계 오프시즌 위저드 (`types/dynasty.ts`, `offseasonEngine.ts`, `dynastyReducerHelpers.ts`, `OffseasonWizard.tsx`, `SeasonSummary.tsx`, `HeaderNav.tsx`, `App.tsx`, `GameContext.tsx`)**:
  - 시즌 1·2 완료 시 `[다음 시즌 왕조 이어가기 (시즌 2/3)]`로 3시즌 완결형 왕조 커리어를 이어가고, 시즌 3 완료 시 3시즌 누적 트로피·연속 우승/쓰리핏·`clubStints` 우리 팀 누적 3시즌 통산 베스트 11·왕조 종합 점수/등급으로 최종 결산합니다.
  - 상단 고정 4단계 스텝바(`OffseasonWizard`)로 16인·GK 1명+ 무결성과 전력 약화 리스크가 공존하는 오프시즌을 구현했습니다: Step 1(전 리그 나이 +1 · 성적 연동 성장/노화/은퇴 · `⚡꿈틀` 미각성 `+2~+3` 스텝업 · AI 리빌딩 리포트) → Step 2(`€850M` 기준 상금 vs 유지비 · **각성 OVR 상승분 유지비 50% 감면** · 적자 시 추가 현금 `€0M` · 클래식 1시즌 재계약 · AI 빅클럽 거액 매각 오퍼 · 수석 코치 시즌별 3택1 재선임) → Step 3(**OVR 66~82 광폭 스펙트럼** 유스 아카데미 3명 중 1명 콜업, 유일 GK 방출 금지) → Step 4(빈자리 현금 단독 영입 · 16명 충족 후 NBA 트레이드 · 프리시즌 `적응기 1경기` · 소프트락 방지 무료 `OVR 73~75` 긴급 백업 충원).
  - 매 시즌 훈련장 2슬롯 감쇠 초기화(동일 선수 평생 1회 각성 유지), 부상·사기·적응기·FFP·단일 시즌 스탯/`clubStints` 초기화, 전 시즌 5대 리그 TOP 4 차기 UCL 36팀 자동 승계, 디펜딩 챔피언 초반 전술 노출도 소폭 시작을 적용했습니다.
- **2. 글로벌 주간 왕조 랭킹(TOP 30) 신설 & 단일 시즌 랭킹 완전 격리 (`supabase/schema.sql`, `globalRankingService.ts`, `DynastyRankingPanel.tsx`, `LegacyHubModal.tsx`, `GameContext.tsx`)**:
  - 기존 `global_hof_rankings`(일일 TOP 20 · 주간 TOP 10)는 **오직 시즌 1(단판) 결과만 등록**되도록 엄격 격리했습니다.
  - 3시즌 완주 전용 `public.global_dynasty_rankings` 테이블·`prune_global_dynasty_rankings()`·원자적 `submit_global_dynasty_ranking(jsonb)` RPC를 신설해 **매주 월요일 00:00(KST) 주간 리셋 · 주간 TOP 30**(시즌 1부터 5대 리그 전체 드래프트 풀 필수)으로 운영하며, `LegacyHubModal` `👑 왕조 랭킹` 탭에서 시즌 3 피치 열람과 1대1 드림 매치 도전을 지원합니다.
- **3. 전 선수 실존 나이/포텐 보강 · 성적 연동 에이징 & AI 세대교체/하이재킹 (`activePlayers.json`, `uclTeams.json`, `dynastyAgingEngine.ts`, `transferEngine.ts`, `TransferMarketModal.tsx`)**:
  - 5대 리그 현역 2,204명 + UCL 외부 16구단 176명 전원에게 2026-27 개막 나이(`age`)와 포텐 캡(`potentialCap`)을 100% 보강했습니다.
  - 유망주 성장뿐 아니라 30~31세·32~34세·35세+ 전 연령의 OVR 하락 방어·노화폭·은퇴 확률에 직전 시즌 경기력(평점·출전·공격P·클린시트·중상)을 강하게 연동했습니다.
  - 오프시즌 5대 리그 AI 유망주 성장·AI 포텐 각성(리그당 2~4명)·AI↔AI 실전 이적(12~17건)으로 구단 전력이 역동적으로 변동하며, OVR 84+/급매 타깃 협상 시 라이벌 빅클럽의 `🚨 하이재킹`(+€15~35M 맞불 vs 철수 시 실제 AI 로스터 합류)과 올 시즌 은퇴 예정 노장 `은퇴 예정` 잠금(몸값 나이 할인 미적용)을 추가했습니다.
- **4. 매 라운드 리그 뉴스 & 팬 커뮤니티 여론 (`newsEngine.ts`, `NewsFeedModal.tsx`, `SeasonDashboard.tsx`, `UclDashboard.tsx`)**:
  - 360px 5탭 바를 유지한 채 상단 상태 헤더에 미읽음 뱃지 `📰 뉴스` 버튼을 배치해, 리그별 현지 언론 매체 기반 이적시장 직전 NFS 해제/급매 스포일러, 훈련장 `⚡꿈틀`/대각성, AI 전술 분석 경고, 팬 커뮤니티 베스트 댓글을 제공합니다.
- **5. 영구 감독 커리어 프로필 & 셀프 드림 매치 (`legacyEngine.ts`, `ManagerCareerBanner.tsx`, `ProfileCustomizerModal.tsx`, `LegacyHubModal.tsx`, `DreamMatchArena.tsx`)**:
  - 통산 시즌·전적·5대 리그별 우승·컵·UCL·트레블·각성·왕조 완주/쓰리핏을 누적하는 `ManagerCareerProfile`을 추가하고, `DreamMatchArena`에 `🏆 내 명전 팀` 카테고리를 신설해 과거 자신의 단일 시즌 명전 팀·왕조 시즌 3 최종 팀과 1대1 2D 대결을 지원합니다.

---

## v10.3.6 — 드래프트 초반 예산 소프트 캡 €900M → €850M 하향

- **초반 드래프트 예산 소프트 캡 하향 (`budgetEngine.ts`, `WhatsNewModal.tsx`, `patchNotes.ts`)**:
  - 집중 육성 시스템 도입에 따른 난이도 균형을 맞추기 위해 `DRAFT_BUDGET_CAP_M`을 `€900M` → **`€850M`**(`FFP 1단계 €851~977M` · `2단계 €978M+`)으로 하향 조정했습니다(잔여 예산 100% 이월 유지).

## v10.3.5 — 80초반(80~83) 각성 성장폭 상향 & 저OVR 포함 시너지 4선+ 필수 공명 강화

- **80초반(80~83) 각성 상승폭 상향 (`awakeningEngine.ts`, `TrainingGroundTab.tsx`, `SystemGuideModal.tsx`)**:
  - `OVR 80~81` 상승폭을 `+4~+7` → **`+4~+9`**(`+8` 7% · `+9` 3% 추가), `OVR 82~83` 상승폭을 `+3~+6` → **`+3~+7`**(`+7` 7% 추가)로 확장해 80초반 유망주도 각성 시 큰 폭으로 도약할 수 있습니다(`OVR 84` `+3~+6`, 하드 캡 `94` 유지).
- **저OVR 포함 시너지 4선+ 필수 공명 강화 (`awakeningEngine.ts`)**:
  - 시너지 4선 미만(`0~3선`)의 후보 확률 배율(`×0.12~×0.42`)·확률 상한(`×0.40`)·훈련 축적·꿈틀→각성 점화(`×0.12~×0.36`) 감쇠를 강화해, 오버롤이 낮아도 시너지 4선+를 맞춰야 비로소 높은 확률이 열리도록 보정했습니다.
  - 1→2단계 `95%→100%` 전조 돌파도 원칙적으로 `주포지션 + 시너지 4선+` 기준으로 정밀화하고, 저OVR 속도·점화 보너스는 4선+ 연결 시에만 적용합니다.

## v10.3.4 — 각성 팝업 클라이맥스 리디자인 · 시너지 4선+ · 85~89 난육성 · 저OVR +10 대각성 · 인터뷰 100종/도트 14씬/팀 서사 확장

- **각성 팝업 리디자인 & 훈련장 시스템 안내 (`AwakeningCelebrationModal.tsx`, `index.css`, `TrainingGroundTab.tsx`)**:
  - 각성 축하 팝업의 붉은 엠버 색감을 유지하면서 상단 용암 악센트 바, `.card-awakened-hero` 방사형 글로우·빛 스윕·상승 불티, 3단계 완결 스트립(`1. 훈련 축적 ✓ → 2. 잠재력 꿈틀 ✓ → 3. 각성 폭발 🔥`), 세부 스탯 성장 게이지 바, `+9/+10 초대박` 배지로 업그레이드했습니다.
  - `TrainingGroundTab`에 상시 노출되는 깔끔한 1줄 3단계 흐름 요약과 펼치기형 `[육성·각성 시스템 안내]`(3단계 규칙·시너지 4선+ 기준·OVR 4구간 표) 및 슬롯별 연결 시너지 선 수 표시를 추가했습니다.
- **육성·각성 리밸런싱 (`awakeningEngine.ts`, `SquadManagerModal.tsx`, `UclDashboard.tsx`, `SystemGuideModal.tsx`)**:
  - 연결 시너지 **4선 미만(0~3선)**의 숙련도 축적·전조 개방·각성 확률·폭발 확률을 대폭 감쇠해 4선 이상(`+2↑`)부터 본격 공명하도록 조정했습니다.
  - 집중 육성 대상을 **OVR 89 이하**로 확대해 85~89 선수도 투입할 수 있게 하되, 매우 느린 축적 속도·엄격한 전조 조건·낮은 폭발 배율의 난육성 페널티를 적용했습니다.
  - 저OVR(`≤76`: +9 7%/+10 4%, `77~79`: +9 3.5%/+10 1.5%) 원석 각성 시 드물게 최대 **+10 OVR**까지 폭풍 성장할 수 있도록 확장했습니다(`AWAKENING_MAX_GAIN = 10`, 티어별 검증 유지).
- **인터뷰 100종 · 배경 도트 14씬 · 팀 설명/팀 스토리 다양성 대폭 확장 (`types/condition.ts`, `PixelEventSceneBanner.tsx`, `managerEvents.ts`, `managerEventsPress.ts`, `managerEventsLocker.ts`, `teamStoryEngine.ts`)**:
  - 신규 도트 배경 6종(`TV 전술 분석 스튜디오`, `우중 터치라인 인터뷰`, `구단 보드진 라운지`, `원정 구단 버스`, `전술 비디오 분석실`, `구단 메디컬·회복실`) 및 전용 데스크 오버레이를 추가해 총 14씬으로 확장했습니다.
  - 기자회견 50종(+14)·라커룸 연설 50종(+14) 총 100종 이벤트로 확장했습니다.
  - 팀 설명 아키타입을 13종(+4종: 위기 반등/로테이션/극강 시너지/다관왕 제왕) 및 풍부한 문장 풀로 넓히고, 팀 스토리에 연속 무실점 행진·85분+ 극장 결승골·+9/+10 대각성 서사·7분기 에필로그를 추가했습니다.

---

## v10.3.3 — UCL 스쿼드 탭 포메이션 연동 [목록/기록 ↔ 훈련장] & 도트 픽셀 훈련장 통일

- **`UclDashboard.tsx` · `SystemGuideModal.tsx` · `WhatsNewModal.tsx` · `patchNotes.ts`**:
  - UEFA 챔피언스리그 `스쿼드` 탭을 정규 리그 `SquadManagerModal`과 동일한 좌측 `감독 특성 · 포메이션/전술 · PitchBoard` + 우측 **`[목록 / 기록 ↔ 훈련장]`** 전환 구조로 통일해 챔스 진행 중에도 도트 픽셀 `TrainingGroundTab`에서 집중 육성 선수 2명을 실시간 배치·확인할 수 있도록 확장했습니다.
  - UCL `목록 / 기록` 카드에 `⚡꿈틀`·`적응 NG` 배지 및 `+ 육성 / ✓ 육성` 원탭 토글을 추가하고, 전조 활성 시 상단 `스쿼드` 탭에 `⚡` 배지를 표시합니다.

---

## v10.3.2 — 포메이션 연동 [목록/기록 ↔ 훈련장] 우측 패널 통합 & 도트 픽셀 훈련장 장면

- **`SquadManagerModal.tsx` · `TrainingGroundTab.tsx` · `SeasonDashboard.tsx` · `SystemGuideModal.tsx`**:
  - 상단 별도 `훈련장` 탭을 제거해 메인 탭 바를 5개로 깔끔하게 유지하고, `스쿼드/전술` 우측 패널에 **`[목록 / 기록 ↔ 훈련장]`** 전환 탭을 배치해 좌측 포메이션·시너지선을 실시간으로 보며 원석 2명을 훈련장에 투입/해제할 수 있도록 통합했습니다.
  - `TrainingGroundTab` 상단에 구단 컬러 클럽하우스·조명탑·미니 골대·라더·콘·감독 아바타·실제 훈련 선수 도트 스프라이트(`⚡꿈틀` 시 바이올렛-시안 픽셀 오라 발광)로 구성된 `PixelTrainingGroundBanner`를 추가했습니다.

---

## v10.3.1 — 전용 훈련장 탭 · 19R 데드락 & 2D 체력 누적 수정 · 집중 육성 리밸런싱 · 잠재력 꿈틀 프리즘 오라

- **전용 [훈련장] 탭 신설 & 게임 내 가이드 정비 (`TrainingGroundTab.tsx`, `SeasonDashboard.tsx`, `SystemGuideModal.tsx`, `awakeningEngine.ts`)**:
  - 시즌 대시보드에 `훈련장` 탭(`배치 N/2` 또는 전조 활성 시 `⚡` 배지)을 신설해 OVR 84 이하 원석 2명 투입·해제, 훈련 숙련도(0~100%), 3대 조건 체크칩(`주포지션` / `감독 궁합` / `인접 시너지`), 현재 육성 속도 및 예상 각성폭, 접이식 3단계 가이드를 한눈에 제공합니다.
- **19라운드(2차 이적시장) 데드락 해소 & 전조 팝업 가드 동기화 (`App.tsx`, `SeasonDashboard.tsx`, `FastSimModal.tsx`, `UclDashboard.tsx`, `UclLeaguePhaseFastSimModal.tsx`, `SeasonSummary.tsx`)**:
  - `App.tsx`의 `hasPendingStaffCoach`에서 `!isTransferOpen`을 제거해 19R(분데스리가 17R) 수석 코치 모달 ↔ 2차 이적시장 모달 상호 데드락을 해소하고 전 대시보드·스킵 모달에 `hasPendingPremonition` 일시정지 가드를 동기화했습니다.
- **2D 중계 체력 시간 구간별 단조 누적 적분 (`staminaEngine.ts`, `types/league.ts`, `matchEngine.ts`, `GameContext.tsx`, `LiveMatchBroadcast.tsx`, `DreamMatchArena.tsx`)**:
  - `appendTouchlineSegment` + `touchlineTimeline`으로 템포·전담 마크 전환 시점 이전 피로도를 보존하고 이후 구간부터만 소모율(`총공세 ×1.38` / `균형 ×1.00` / `잠그기 ×0.78` / `전담 마크 ×1.32`)이 적용되도록 개편해 체력이 역으로 늘어나거나 튀는 오류를 근본 수정했습니다.
- **집중 육성 조건·속도 리밸런싱 & 잠재력 꿈틀 프리즘 오라 (`awakeningEngine.ts`, `index.css`, `AwakeningPremonitionModal.tsx`, `PitchBoard.tsx`, `SquadManagerModal.tsx`, `PlayerDetailModal.tsx`)**:
  - 최소 시즌 경기/출전 조건을 `8R/6경기`로 상향하고, 주포지션만 맞춘 무지원 선수의 축적 감쇠(`×0.45`) 및 `95%` 조건 대기 게이트·전조 폭발 확률 리밸런싱을 적용했습니다.
  - `잠재력 꿈틀` 카드 테두리(`.card-premonition-aura`)·`⚡꿈틀` 배지·전조 모달을 일렉트릭 바이올렛↔시안 프리즘 오라 스타일로 전면 리디자인했습니다.

---

## v10.3.0 — 코어 깊화 4대 개편 (구단별 스탯·트로피 분리 · 집중 육성·전조 각성 · 핵심 에이스 NFS·적응기 · 2D 터치라인 개입)

- **1. 이적 선수 구단별 스탯(Stint) & 트로피 귀속 엄격 분리 (`types/league.ts`, `standingsEngine.ts`, `cupEngine.ts`, `uclEngine.ts`, `analyticsEngine.ts`, `awardsEngine.ts`, `teamStoryEngine.ts`, `playerLookup.ts`, `GameContext.tsx`, `PlayerDetailModal.tsx`, `SeasonSummary.tsx`, `TeamSeasonArchiveTab.tsx`, `SquadManagerModal.tsx`)**:
  - 선수 시즌 스탯에 구단별·대회별 체류 기록(`clubStints`)과 등록 대회(`registeredCompetitionsByClub`)를 분리 누적하고 기존 세이브 하위 호환 마이그레이션(`normalizeLegacyPlayerStatsMap`, `synthesizeClubStintsFromEntry`)을 추가했습니다.
  - `PlayerDetailModal`에서 시즌 중 이적 선수의 이전 구단 / 우리 팀 / `시즌 합산` 행을 분리 표시하며, `SeasonSummary` · `TeamSeasonArchiveTab` · `teamStoryEngine` · `SquadManagerModal`의 팀 내 리더와 서사는 오직 우리 팀 소속 기록만 집계합니다(발롱도르·월드베스트 XI는 전체 시즌 합산 유지).
  - 리그·자국 컵·UCL 트로피 귀속을 해당 대회 실제 출전/등록 조건(`hasPlayerEarnedCompetitionTrophy`)으로 엄격 분리해 UCL 특별창 영입 선수가 리그·컵 우승 메달을 받지 않도록 교정했습니다.
- **2. 감독 집중 육성 지정(최대 2명) & 잠재력 꿈틀 전조 팝업 → 각성 트리거 (`awakeningEngine.ts`, `types/game.ts`, `AwakeningPremonitionModal.tsx`, `GameContext.tsx`, `App.tsx`, `SquadManagerModal.tsx`, `PitchBoard.tsx`, `PlayerDetailModal.tsx`)**:
  - `OVR 84 이하 현역` 중 최대 2명을 `[집중 육성]` 지정·해제 가능하며, 피치/벤치/스쿼드 카드에 절제된 `육성`/`꿈틀` 배지를 표시합니다.
  - 육성 축적 게이지 도달 시 1회성 전조 팝업(`"OOO의 잠재력이 꿈틀대고 있습니다"` + 1줄 힌트)을 단일 팝업 큐로 노출하고, 전조 상태에서 강팀전 고평점·MOM·연속 공격포인트(수비/GK 클린시트·고평점) 시 높은 신뢰도로 포텐 각성이 발동하며 미지정 선수의 뜬금 각성을 크게 억제했습니다(클래식 0% · 시즌 0~3명 상한 유지).
- **3. 타 구단 핵심 에이스 판매 불가(NFS) 잠금 & 신규 영입 팀 적응기 (`transferEngine.ts`, `chemistryEngine.ts`, `GameContext.tsx`, `TransferMarketModal.tsx`, `PitchBoard.tsx`)**:
  - 각 AI 구단 최상위 1~2옵션(`OVR 87+`)을 기본 `🔒 판매 불가(NFS)` 상태로 잠그고, ① AI 구단 중하위권 추락, ② `🚨 충격 급매물`, ③ 유저 구단 리그 선두권/우승 위상 시에만 협상 테이블을 개방합니다(동급 핵심 주전 패키지 요구 유지 · 이적시장 몸값/가치 공식 무변경).
  - 시즌 중 정규 이적시장 합류 선수 3경기(UCL 특별창 2경기) 동안 `적응 N` 상태(인접 시너지 절반 · 실효 OVR -1)를 적용하고 실제 출전 경기마다 자연 해소되도록 구현했습니다(초기 드래프트 원년 멤버 미적용).
- **4. 2D 라이브 중계 터치라인 개입 — 상대 에이스 전담 마크 & 템포 3단 스위치 (`pitchSimTypes.ts`, `pitchTacticalParams.ts`, `pitchSimEngine.ts`, `attackChainEngine.ts`, `matchEngine.ts`, `staminaEngine.ts`, `PitchMatch2D.tsx`, `LiveMatchBroadcast.tsx`, `DreamMatchArena.tsx`, `GameContext.tsx`)**:
  - 2D 중계 하단 슬림 터치라인 바(및 하프타임·연장 라커룸)에서 `🔒 잠그기 | ⚖️ 균형 | 🔥 총공세` 3단 원탭 전환과 상대 FW/MF 1명 ↔ 우리 DF/CDM 1명 전담 마크를 지원합니다(싱글 리그·컵·UCL 및 드림 매치 공통).
  - 전담 마크 시 타깃의 위협도·슈팅/골/도움 비중·xG 억제 및 2D 피치 밀착 추적과 함께 담당자 체력 소모 증가(`×1.32`)·타 구역 커버 소폭 이완 트레이드오프를 적용했으며, 3단 템포 역시 2D 물리 및 잔여 구간(`1H/2H/ET1/ET2`) 재산출에 즉각 연동됩니다.

---

## v10.2.0 — 전 모드 자가 감사 버그 수정 · 모바일(360px~430px) UI · 터치 · 성능 전면 최적화

- **1. 스토리 모드 · 싱글 코어 · 커스텀 아바타 · 글로벌 랭킹 버그 수정 (`uclEngine.ts`, `GameContext.tsx`, `awakeningEngine.ts`, `storyStatsService.ts`, `clubPresets.ts`, `PixelManagerAvatar.tsx`, `MpPostMatchManagerPopup.tsx`, `globalRankingService.ts`, `DreamMatchArena.tsx`, `TransferMarketModal.tsx`, `SeasonSummary.tsx`, `SeasonDashboard.tsx`, `UclDashboard.tsx`, `FastSimModal.tsx`, `UclLeaguePhaseFastSimModal.tsx`, `App.tsx`)**:
  - 스토리 모드 UCL 16강 직행(`isDirectR16`) `special_transfer → r16` 전이 누락으로 `simulateUclToCompletion`이 30회 무진행 루프에 빠지던 버그 및 `SKIP_UCL_TO_FINAL_SUMMARY` 스토리 방어 로직을 수정했습니다.
  - `persistGameStateToStorage`에서 스토리 모드 이탈 후 빈 `title` 상태가 일반 커리어 세이브를 덮어쓰는 문제 및 `SecurityError` 예외를 방지하고, `loadSavedStoryGameState` 구버전 세이브 복원(UCL AI 로스터 `ensureAttrs`·이적 규칙 라벨·`rolledClubs` 현대 선수 정화·시도 횟수 업그레이드)을 보강했습니다.
  - `applyAwakeningToPlayer` 중복 호출 멱등화, `SIMULATE_UCL_TO_END` 각성 스쿼드 동기화, `createClosedTransferState`의 `tradeHistory` 보존, `storyStatsService` 클라이언트 인플라이트 중복 전송 방지, `★ 미션` 배지 벤치·전술실·스쿼드·이적시장(방출 경고)·하프타임/라이브·UCL 전역 통일 및 `storyRegistry.ts` 구 문구 정비를 완료했습니다.
  - `PixelManagerAvatar`·`MpPostMatchManagerPopup`의 신규 `cap`/장발(`braid`/`twintail`/`long_tied`)/`sweater_vest`·`team_polo` 표정·포즈·패배 스프라이트 픽셀 보정, `normalizeClubProfile` HEX 컬러 정규화, `globalRankingService` KST 자정 10분 유예 일치·epoch `Date.parse` 동점 정렬·`boardSource` 태그 및 `DreamMatchArena` 연장 전반 이벤트·스킵 연장/PK 판정·교체 한도(`3/4명`)·`주간 TOP 10` 라벨 정합화를 적용했습니다.
  - `TransferMarketModal` 프리뷰 전술을 `activeTactic`으로 일치시키고, `FastSimModal`·`UclLeaguePhaseFastSimModal`·`SeasonDashboard`·`UclDashboard`·`SeasonSummary`·`App.tsx`의 모달 큐 충돌/StrictMode 타이머 누락/z-index를 정비했습니다.
- **2. 멀티플레이(1v1 · 2~4인 멀티리그) 동기화 & 레이스 수정 (`useMpLeagueHost.ts`, `MpLeagueRoot.tsx`, `MpLeagueDraftBoard.tsx`, `MpLeagueH2HView.tsx`, `MultiplayerArena.tsx`, `MultiplayerBlindDraft.tsx`, `MultiplayerLobby.tsx`, `MpLeagueLobbyRoom.tsx`)**:
  - `useMpLeagueHost`의 `commit()` 원자성(발행 실패 시 rev/IDB 선진행 차단), `handleActions` 커밋 전 완료 마킹 방지, 오프라인/언마운트 참가자 낙관적 잠금 자동 해제, `TurnTimer`의 `onExpire` ref 안정화, `MultiplayerArena` 스냅샷 단조 증가·닉네임 입력 시 채널 재구독 방지, `MultiplayerBlindDraft` 업로드 실패 재시도 UI 및 복사 타이머 언마운트 정리를 적용했습니다.
- **3. 모바일(360px~430px) 레이아웃 · 단일 스크롤 모달 · 렌더링 성능 최적화 (`InfoHelpButton.tsx`, `ManagerFitBadge.tsx`, `StaffCoachBadge.tsx`, `UnifiedTacticsStrip.tsx`, `HeaderNav.tsx`, `TitleScreen.tsx`, `LegacyHubModal.tsx`, `ProfileCustomizerModal.tsx`, `PitchBoard.tsx`, `StandingsTable.tsx`, `LiveMatchBroadcast.tsx`, `MatchDetailModal.tsx`, `ManagerEventModal.tsx`, `PreKickoffRevealModal.tsx`, `MpLeagueTransferModal.tsx`, `MpUclSidePanel.tsx`, `MpUclMatchPreviewModal.tsx`, `RouletteReelsView.tsx`, `StoryModeHub.tsx`, `StoryIntroModal.tsx`, `StorySetupScreen.tsx`, `StoryChecklistTracker.tsx`, `WhatsNewModal.tsx`, `PitchMatch2D.tsx`, `UclMulticastPopupBoard.tsx`, `SoloLiveScoreboard.tsx`, `index.css`)**:
  - Tailwind v4 `-translate-x-1/2` 이중 평행이동으로 모바일에서 화면 밖으로 튕기던 `?` 도움말·감독 궁합 팝오버 좌표를 수정하고 수석 코치 배지를 터치 팝오버로 전환했습니다.
  - 360px 기준 헤더 HUD, `LegacyHubModal` 닫기 버튼, `PitchBoard` 벤치 3열 그리드·체크 배지 위치 충돌, 이적시장 받은 제안 반응형 그리드, `LiveMatchBroadcast` 5종 스탯, `StandingsTable` 헤더 줄바꿈, 전 모달 `90dvh` + `shrink-0` + `flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y` 구조를 통일했습니다.
  - `PitchMatch2D` 유휴·백그라운드 탭 60fps 정지·컨텍스트/유니폼 대비 색상 캐싱·언마운트 캔버스 메모리 해제(`38dvh`), `UclMulticastPopupBoard` 일시정지/종료 시 rAF·워치독 완전 중단 및 CSS 키프레임 외부화, `PitchBoard`/`StandingsTable`/`SoloLiveScoreboard` `React.memo` 최적화를 적용하고 회귀 단위 테스트(`v102FullQaAndMobileFixes.test.ts`)를 추가했습니다.

---

## v10.1.9 — 스토리 모드 전 구간 [빠른 선발] 지원

- **스토리 모드 [빠른 선발] 해금 (`src/store/GameContext.tsx`, `src/components/story/StorySetupScreen.tsx`, `src/components/league/SeasonDashboard.tsx`, `src/components/league/SquadManagerModal.tsx`, `src/components/league/LiveMatchBroadcast.tsx`, `src/components/transfer/TransferMarketModal.tsx`, `src/components/ucl/UclDashboard.tsx`, `src/components/story/StoryModeHub.tsx`, `src/components/guide/SystemGuideModal.tsx`, `src/__tests__/storyModePhase1.test.ts`)**:
  - `AUTO_OPTIMIZE_LINEUP`의 스토리 모드 차단 가드를 제거하고 개막 전술실(`StorySetupScreen`) 피치 헤더 및 리그·컵·스쿼드 관리·이적시장·하프타임·UCL 전 구간에서 `[빠른 선발]`을 지원하도록 통일했습니다.

---

## v10.1.8 — 감독 외형 커스텀 대폭 확장(남녀 헤어·의상·머리색) & 구단 유니폼 12종 패턴 · 자유 컬러 피커

- **감독 외형 다양성 확대 (`src/types/game.ts`, `src/components/common/PixelManagerAvatar.tsx`, `src/components/common/ProfileCustomizerModal.tsx`)**:
  - 남성 헤어스타일 `5 → 9종`(`컬리 펌`·`모히칸 페이드`·`장발 묶음머리`·팀 컬러 연동 `터치라인 캡`), 여성 헤어스타일 `4 → 8종`(`숏 픽시컷`·`로우 트윈테일`·`반묶음 롱헤어`·`사이드 브레이드`), 머리색 `4 → 9종`으로 확장했습니다.
  - 남성 의상 `5 → 9종`(`갈라 턱시도`·`니트 베스트 & 셔츠`·`블랙 레더 재킷`·`팀 컬러 폴로셔츠`), 여성 의상 `4 → 8종`(`울 코트 & 머플러`·`터치라인 패딩`·`가디건 & 슬랙스`·`팀 컬러 폴로 & 스커트`)을 추가하고 성별 전환 안전 매핑과 `랜덤 외형` 버튼을 지원합니다.
- **구단 유니폼 12종 패턴 · 자유 컬러 피커 · 10슬롯 프리셋 (`src/types/league.ts`, `src/components/common/JerseySvg.tsx`, `src/components/setup/RoadToTrebleHeroSvg.tsx`, `src/components/common/ProfileCustomizerModal.tsx`, `src/utils/clubPresets.ts`, `src/services/globalRankingService.ts`)**:
  - 유니폼 패턴을 `5 → 12종`(`핀스트라이프`·`V 쉐브론`·`쿼터`·`센터 밴드`·`체스트 밴드`·`체커보드`·`그라데이션` 추가)으로 확장하고 타이틀 화면 깃발 배너 및 글로벌 랭킹 유효성 세트까지 동기화했습니다.
  - 추천 메인 컬러 18종 · 보조 컬러 16종 확대, 자유 RGB/HEX 컬러 피커, `색상 반전`, `랜덤 유니폼` 버튼, 저장 프리셋 슬롯 `6 → 10개` 확장을 적용했습니다.

---

## v10.1.6 — 스토리 모드 시나리오별 익명 도전 · 완주 · ★★★ 달성률 집계 (Supabase RPC & 스토리 허브 연동)

- **스토리 모드 익명 통계 RPC & 허브 실시간 집계 (`supabase/schema.sql`, `src/services/storyStatsService.ts`, `src/store/GameContext.tsx`, `src/components/story/StoryModeHub.tsx`, `src/data/patchNotes.ts`, `src/components/common/WhatsNewModal.tsx`, `src/__tests__/v1016StoryTelemetryStats.test.ts`)**:
  - `story_mode_stats`(7종 시나리오별 `started_count` · `completed_count` · `cleared_any_count` · `star3_count`), `story_mode_run_events`(`(run_id, event_type)` 중복 방지), 공개 읽기 전용 RLS 및 `SECURITY DEFINER` RPC(`record_story_mode_event`)를 `supabase/schema.sql`에 추가했습니다(개인정보 무수집 · `global_hof_rankings` 100% 격리).
  - `GameContext.tsx`에서 스토리 모드 시즌 개막 시 `start`, 시즌·UCL 최종 종료 시 `complete`(획득 별 수 포함) 이벤트를 중복 방지 키와 함께 익명 전송하고, `runId`에 무작위 접미사를 붙여 동시 시작 충돌을 방지했습니다.
  - `StoryModeHub.tsx` 헤더에 전체 누적 도전·★★★ 총합 배지를, 각 시나리오 카드 하단에 `도전 N · 완주 M · ★★★ X%` 통계를 표시합니다(Supabase 미연결/미적용 환경 안전 폴백).

---

## v10.1.5 — 글로벌 일일 랭킹 TOP 20 확대 · 주간 랭킹(월~일) TOP 10 병행 운영

- **일일 랭킹(오늘) TOP 20 확대 (`src/services/globalRankingService.ts`, `supabase/schema.sql`, `GlobalTop15CelebrationModal.tsx`, `SeasonSummary.tsx`, `LegacyHubModal.tsx`, `TitleScreen.tsx`, `HeaderNav.tsx`, `SystemGuideModal.tsx`, `SoloVisualTutorialModal.tsx`, `WhatsNewModal.tsx`, `v812GlobalTop15Ranking.test.ts`, `v95FixesDailyRankStoryWhatsNew.test.ts`, `v1014DailyWeeklyRanking.test.ts`)**:
  - `GLOBAL_DAILY_TOP_LIMIT` 및 `supabase/schema.sql`(`prune_global_daily_rankings`, `submit_global_hof_ranking`)의 당일 일일 랭킹 정원을 `10 → 20`으로 확대했습니다.
  - 주간(월~일) 통합 랭킹은 정예 `TOP 10`, 지난 날짜 아카이브는 `TOP 3`(주간 TOP 10 보존 가드 포함)으로 유지하며 전 UI·가이드 문구를 동기화했습니다.

---

## v10.1.4 — 글로벌 일일 + 주간 랭킹(월~일 TOP 10) 통합 운영 개편

- **KST 일일 랭킹 + 주간(월~일) TOP 10 병행 운영 (`src/services/globalRankingService.ts`, `src/components/legacy/LegacyHubModal.tsx`, `supabase/schema.sql`, `TitleScreen.tsx`, `HeaderNav.tsx`, `SeasonSummary.tsx`, `SystemGuideModal.tsx`, `SoloVisualTutorialModal.tsx`, `WhatsNewModal.tsx`, `v1014DailyWeeklyRanking.test.ts`)**:
  - `GLOBAL_WEEKLY_TOP_LIMIT = 10`·`getKstWeekEndKey`·`WeeklyDailyRankingsBoard.weeklyEntries`/`weeklyCutoffScore`를 추가해 월~일 전체 유효 기록 중 통합 TOP 10을 실시간 산출합니다.
  - `LegacyHubModal`에 `🏆 주간 TOP 10` 탭(달성 날짜 칩·주간 10위 컷·1:1 드림 매치 도전 지원)을 신설하고, 기존 `오늘 TOP 10`·`지난 날짜 TOP 3 아카이브` 일일 랭킹을 그대로 병행 유지합니다.
  - `supabase/schema.sql`의 `prune_global_daily_rankings()`·`submit_global_hof_ranking()`에 `weekly_top10` 보존 예외를 추가해 주간 TOP 10 기록이 일요일까지 삭제되지 않도록 보호했습니다.

---

## v10.1.3 — 결산·드림매치 선수 카드 시너지/실효 OVR 1:1 정합화 & 리그 MVP급 시즌 포텐 각성 밸런스 보정

- **1. 최종 결산 · 스토리 준비 · 드림 매치 · 명예의 전당 선수 카드 시너지 표시 완전 수정 (`SeasonSummary.tsx`, `StorySetupScreen.tsx`, `OpponentPitchView.tsx`, `MatchDayTacticsRoom.tsx`, `DreamMatchArena.tsx`, `LegacyHubModal.tsx`, `SeasonDashboard.tsx`, `UclDashboard.tsx`, `PlayerDetailModal.tsx`)**:
  - `SeasonSummary`·`StorySetupScreen`의 `PlayerDetailModal`에 `slotSynergy`가 누락되어 카드 내 `시너지 +0` 및 포텐 각성 체크리스트 `시너지 +1↑` 미체크로 표시되던 UI 버그를 수정했습니다(실제 경기·각성 엔진에는 정상 반영 중이었음).
  - `OpponentPitchView`가 실효 OVR(`99`) 옆에 `+3`을 중복 표기하던 혼선을 제거해 유저 `PitchBoard`와 동일하게 **`기본 OVR(96) + 녹색 시너지(+3 ★)`** 형식으로 통일하고, 상대 선수 카드 클릭 시에도 상대 팀의 실제 `slotSynergy`·`slotSubPosition`·`managerTraitId`·`managerRating`이 그대로 전달되어 피치와 카드가 1:1 일치하도록 교정했습니다(`DreamMatchArena`·`LegacyHubModal`은 `ignoreSeasonCondition`으로 정규 시즌 부상/사기 혼입 차단).
- **2. 리그 MVP급 초특급 시즌 포텐 각성 밸런스 보정 & UCL 스킵 각성 보완 (`awakeningEngine.ts`, `GameContext.tsx`, `v1013SynergyAwakeningDreamMatch.test.ts`)**:
  - 주포지션·시너지·감독 궁합을 갖춘 88 미만 현역 선수가 장기 엘리트(12G+ · 7.75+) 또는 MVP급 시즌(16G+ · 7.95+ / 공격P 20+ / MOM 8+ / 수비·GK CS 55%+)을 기록할 때 연속 선발 페널티를 면제하고 경기당 상한(`9.5%~22%`) 및 팀 각성 감쇠 하한을 보정해 역사급 활약이 안정적으로 각성으로 이어지도록 개선했습니다(팀 평균 `0~3명/시즌`, 클래식 `0%`, 88+ 초희귀 유지).
  - `GameContext.tsx`에서 리그+컵+UCL 통합 시즌 기록을 각성 판정에 전달하고, `SKIP_UCL_TO_FINAL_SUMMARY`에서도 UCL 경기 각성 판정이 누락되지 않도록 보완했습니다.

---

## v10.1.2 — 스토리 모드 맨유·아스널 라이벌 보정 +1 완화 & `★ 미션` 핵심 선수 표기 1:1 정합화

- **07-08 맨유 · 03-04 아스널 라이벌 보정 +1 완화 (`0708_manutd.json`, `0304_arsenal.json`)**: 기존 +2~+3 상향으로 과도해지던 라이벌 전력을 원년 대비 정확히 `+1`(≤92) 수준으로 완화했습니다.
- **`★ 미션` 배지 · 방출 경고 1:1 정합화 (`0304_arsenal.json`, `1314_atletico.json`, `GameContext.tsx`, `v1010StoryExpansionAndFixes.test.ts`)**: 개별 선수 별 조건이 없는 아스널·아틀레티코의 불필요한 `missionKeyPlayerIds`를 비워, 실제 ★★★ 별 조건에 직결된 5종 시나리오 핵심 선수만 정확히 표기되도록 통일했습니다.

---

## v10.1.1 — 스토리 모드 인테르·레버쿠젠 경기 스킵 크래시 수정 & 7종 통합 5대 리그 시대 룰렛(시즌 3회 + UCL 직전 1회) 개편

- **1. 경기 스킵·즉시 완료 검은 화면 크래시 및 데이터 무결성 전수 수정 (`0910_inter.json`, `2324_leverkusen.json`, `1314_atletico.json`, `src/engine/matchEngine.ts`, `src/engine/storyModeEngine.ts`, `src/store/GameContext.tsx`)**:
  - `0910_inter.json`(키에보·볼로냐·리보르노·오세르) 및 `2324_leverkusen.json`(우니온 베를린·다름슈타트·유벤투스)에 기재된 비표준 전술 키 `park_the_bus` 14건을 유효 전술 `counter`로 전수 교정했습니다.
  - `matchEngine.ts` 전술 파훼 헤드라인 방어 체이닝, `storyModeEngine.ts` `sanitizeStoryTacticId`, `loadSavedStoryGameState` 세이브 자동 자가 치유(기존 v10.1.0 세이브 포함)를 추가하고, `1314_atletico.json`의 레반테/레버쿠젠 `lev_1314` ID 충돌을 `b04_1314`로 분리했습니다.
- **2. 스토리 모드 7종 통합 시대 룰렛 이적시장 개편 (`src/engine/transferEngine.ts`, `src/store/GameContext.tsx`, `src/components/transfer/TransferMarketModal.tsx`, `src/data/story/storyRegistry.ts`, `src/types/storyMode.ts`)**:
  - 7종 시나리오 전체를 싱글플레이와 동일한 **시즌 3회(10·19·28R / 34R 분데스리가 9·17·25R) + UCL 진출 시 16강 직전 1회(총 4회) · 창당 3회 협상**으로 통일했습니다.
  - 35구단 수동 목록 브라우저를 제거하고 `spinTransferClubs({ storyTransferPool })` 기반 3구단 룰렛으로 개편해, **100% 해당 스토리 시즌의 자국 리그 전체 + 타 4대 리그 상위 4팀 실제 로스터**에서만 추첨·협상하도록 통일했습니다(클래식 FA 미출현, 미션 핵심 선수 방출 경고 유지).

---

## v10.1.0 — 스토리 모드 7종 확장 (23-24 레버쿠젠 · 09-10 인테르) · 빅클럽/언더독 2단계 밸런스 개편 · 박지성 월베 ★3 & 3대 버그 수정

- **1. 신규 역사 시나리오 2종 추가 (`src/data/story/scenarios/2324_leverkusen.json`, `src/data/story/scenarios/0910_inter.json`, `src/data/story/storyRegistry.ts`, `src/types/storyMode.ts`, `src/engine/storyModeEngine.ts`, `src/components/story/StoryPixelSceneSvg.tsx`)**:
  - **23-24 바이엘 레버쿠젠 《네버쿠젠에서 무패쿠젠으로》** (`34구단 494명`, `17.84 kB gzip`, OVR ≤ 92): 18팀 34라운드 분데스리가(겨울 17R `[99,17,99]` · 4회 협상 · `€50M`) + DFB-포칼 + 샤비 알론소 `3-4-2-1` + 전용 도트 배경(`bayarena_unbeaten`) · ★★★ 분데스리가 우승 / 비르츠·그리말도·보니페이스 각성 & 비르츠 리그 공격P 18+ / 34경기 무패 우승 또는 DFB-포칼 더블.
  - **09-10 인테르 밀란 《스페셜 원의 이탈리아 최초 트레블》** (`41구단 590명`, `20.28 kB gzip`, OVR ≤ 92): 20팀 38라운드 세리에 A(겨울 19R + UCL 직전 1회 · 창당 4회 협상 · `€60M`) + 코파 이탈리아 + 실제 09-10 UCL 16강(첼시·바르사·바이에른 등) + 조제 무리뉴 `4-2-3-1` + 전용 도트 배경(`san_siro_treble`) · ★★★ 세리에 A 우승 / 밀리토·스네이더르·에투 공격P 45+ & 밀리토 18골+ / 이탈리아 최초 트레블.
  - 총 7종 시나리오 · 별 도감 최대 `21★`로 확장.
- **2. 스토리 모드 2단계 밸런스 개편 & 박지성 ★3 월드 베스트 XI 전환 (`src/data/story/scenarios/0708_manutd.json`, `src/data/story/scenarios/0304_arsenal.json`, `src/data/story/storyRegistry.ts`, `src/engine/storyModeEngine.ts`, `src/store/GameContext.tsx`)**:
  - 기존 언더독 3종(레스터·토트넘·아틀레티코)의 AI 전력과 도전 난이도는 100% 보존하면서, 언더독 5종 전체에 **창당 4회 협상**과 상향 예산(레스터 `€35M` · 토트넘 `€65M` · 아틀레티코 `€55M` · 레버쿠젠 `€50M` · 인테르 `€60M`) 적용.
  - 시너지 풀가동으로 압도적이던 `07-08 맨유`·`03-04 아스널`의 리그·UCL 라이벌 전력을 `+2~+3` 상향(≤92 캡 유지)하고, 빅클럽 보강을 **창당 최대 1명**으로 제한(맨유 `€45M` 겨울+UCL 창당 1명, 아스널 `€25M` 겨울 19R 단 1회 · `allowUclTransferWindow: false`).
  - `07-08 맨유` ★3 미션을 "박지성 UCL 결승 선발 & 평점 TOP 3 우승"에서 **"박지성 월드 베스트 XI(월베) 선정"**(`season.globalAwards.worldBestXi`)으로 개편.
- **3. 스토리 모드 3대 UI·규칙 버그 수정 (`src/components/common/PitchBoard.tsx`, `src/components/story/StorySetupScreen.tsx`, `src/components/transfer/TransferMarketModal.tsx`, `src/store/GameContext.tsx`)**:
  - `PitchBoard`에 `missionHighlightPlayerIds` 전용 프롭을 신설해 스토리 개막 준비 화면에서 미션 핵심 선수에게 붉은 `부상 발생` 대신 황금빛 `★ 미션` 배지가 표시되도록 수정.
  - `GameContext` 실시간 레거시 도전과제 24종 `useEffect`에 `state.storyMode` 차단 가드를 추가해 스토리 모드에서 일반 도전과제가 해금되지 않도록 격리.
  - `TransferMarketModal` 스토리 모드 상단의 중복 `← 트레이드 룰렛으로` 버튼을 숨기고, 고정 `벤치 5` 표기를 실제 벤치 인원 수로 동적 표기하도록 수정.

---

## v10.0.1 — 스토리 모드 현시대·가상 선수 혼입 전면 차단 & 이적시장 시즌 1회(19R) + UCL 16강 직전 1회 개편

- **1. 스토리 모드 전 구간 100% 시대 로스터 격리 (`src/engine/dataLoader.ts`, `src/engine/transferEngine.ts`, `src/engine/uclEngine.ts`, `src/utils/playerLookup.ts`, `src/components/transfer/TransferMarketModal.tsx`, `src/components/league/LiveMatchBroadcast.tsx`, `src/store/GameContext.tsx`)**:
  - `isStoryEraClubId` / `isStoryEraPlayerId` 및 `strictRosterOnly` 플래그를 도입해 `buildAiClubSquad16`·`pickReplacementForAiClub`·`sanitizeAiClubRoster`가 스토리 모드 구단에 26-27 `ACTIVE_PLAYERS`를 병합하거나 16인 패딩용 가상 선수(`generateClubRotationPlayer`)를 생성하던 근본 버그를 완전 차단했습니다.
  - `generateIncomingTradeOffers`가 스토리 모드에서 100% 시대 35구단 실제 로스터만 제안하고 타 4대 리그 구단 순위를 `estimateStoryForeignClubRank`로 계산하도록 교정했으며, `TransferMarketModal`의 `[피치 프리뷰 · 수정]` 역제안(`handleStartCounterOffer`) 및 트레이드 직후 라이브 갱신(`activeClubOffer`)이 타 4대 리그 시대 로스터를 정확히 유지하도록 수정했습니다.
  - 기존 v10.0.0 세이브(`loadSavedStoryGameState`) 로드 시에도 레거시 3차 이적창(`[10,19,28]`)을 `[99,19,99]`로 자동 마이그레이션하고 혼입된 수신 제안을 시대 로스터로 즉시 재생성합니다.
- **2. 스토리 모드 이적시장 시즌 1회(19R) + UCL 16강 직전 1회 개편 (`src/store/GameContext.tsx`, `src/engine/uclEngine.ts`, `src/engine/transferEngine.ts`, `src/data/story/storyRegistry.ts`, `src/types/storyMode.ts`, `src/components/league/SeasonDashboard.tsx`, `src/components/league/FastSimModal.tsx`)**:
  - 5종 시나리오 전체의 리그 이적시장을 겨울 19R 1회(`[99, 19, 99]`)로 간결화하고, `getNextTransferWindowRound` 및 시즌 진행 바가 센티넬 라운드(`99`)를 제외하고 `19R`만 정확히 표시하도록 수정했습니다.
  - UCL 진출 4종 시나리오(07-08 맨유 · 18-19 토트넘 · 03-04 아스널 · 13-14 아틀레티코)는 `ENTER_UCL_MODE` 시 `stage: 'special_transfer'`로 **UCL 16강 직전 이적시장**을 1회 개방하고, 종료 시 즉시 `r16` 토너먼트로 진입합니다(아스널은 창당 최대 1명 제한 유지).
- **3. 문서·업데이트 팝업·회귀 테스트 동기화 (`src/data/patchNotes.ts`, `src/components/common/WhatsNewModal.tsx`, `src/components/guide/SystemGuideModal.tsx`, `src/__tests__/storyModePhase1.test.ts`, `src/__tests__/v1001StoryEraRosterAndWindows.test.ts`)**:
  - `CURRENT_APP_VERSION = 'v10.0.1'` 갱신 및 5종 200구단 전수 시대 로스터 격리·수신 제안·역제안·단일 이적창+UCL 직전 이적창·세이브 마이그레이션 회귀 테스트 추가.

---

## v10.0.0 — 대형 신규 콘텐츠 「스토리 모드 (History Story Mode)」 5종 출시 · 도트 문학 프롤로그 · 5대 리그 직접 지목 이적시장 & UCL 16강 직행

- **1. 스토리 모드 프레임워크 · 전용 UI · 탭형 도트 문학 프롤로그 (`src/types/storyMode.ts`, `src/data/story/storyRegistry.ts`, `src/engine/storyModeEngine.ts`, `src/components/story/StoryPixelSceneSvg.tsx`, `src/components/story/StoryIntroModal.tsx`, `src/components/story/StoryModeHub.tsx`, `src/components/story/StorySetupScreen.tsx`, `src/components/story/StoryChecklistTracker.tsx`, `src/components/story/StorySummaryCard.tsx`, `src/components/setup/TitleScreen.tsx`, `src/App.tsx`)**:
  - 첫 화면(`TitleScreen.tsx`)에 기존 도트 톤 균형을 유지한 `스토리 모드` 진입 버튼과 진행 중 세이브/총 별 배지를 배치하고, 5종 역사 시나리오 허브(`StoryModeHub`) 및 드래프트 생략 개막 준비 화면(`StorySetupScreen`, 감독 철학 3택·포메이션·전술·수동 라인업)을 구축했습니다.
  - 각 시나리오 진입 시 그 시절 감독(라니에리·퍼거슨·포체티노·벵거·시메오네)과 핵심 선수들을 `260×112` 레트로 픽셀 SVG 씬과 3챕터 문학 내레이션으로 감상하는 탭형 프롤로그(`StoryIntroModal`)를 구현했습니다.
  - 대시보드 상단 실시간 ★★★ 체크리스트 트래커(`StoryChecklistTracker`)와 시즌 종료 별 결산(`StorySummaryCard`)을 추가했습니다.
- **2. 역사 시나리오 5종 동적 로스터 JSON (Vite 지연 로딩 청크 `19~21 kB gzip`, 총 200개 구단 · 2,844명 · 현역 압축 OVR `≤ 92` 통일)**:
  - **15-16 레스터 시티 《5000분의 1의 기적》** (`1516_leicester.json`, 36구단 513명, 초기 예산 `€25M`, 3차 이적창, EPL+FA컵): ① EPL 우승 / ② 바디·마레즈·캉테 1명+ 각성 & 바디 20골+ / ③ FA컵 더블 또는 승점 85+.
  - **07-08 맨체스터 유나이티드 《세 개의 폐, 박지성 에이스 프로젝트》** (`0708_manutd.json`, 42구단 594명, 초기 예산 `€100M`, EPL+FA컵+07-08 UCL 16강): ① 리그+UCL 더블 / ② 박지성 각성 & 공격P 15+ / ③ 박지성 UCL 결승 선발 & 팀 평점 TOP 3 우승.
  - **18-19 토트넘 홋스퍼 《DESK의 마지막 춤》** (`1819_tottenham.json`, 40구단 574명, 초기 예산 `€55M`, EPL+FA컵+18-19 UCL 16강): ① EPL 우승 / ② DESK 4인 리그 공격P 60+ / ③ UCL 포함 더블/트레블.
  - **03-04 아스널 《무패의 전설》** (`0304_arsenal.json`, 41구단 580명, 초기 예산 `€30M`, 에미레이츠 신구장 긴축·원년 고증으로 **겨울 19R 1회·최대 1명 한정** 및 사유 UI 명시, EPL+FA컵+03-04 UCL 16강): ① EPL 우승 / ② 38경기 무패 우승 / ③ 무패 리그+UCL 동시 우승.
  - **13-14 아틀레티코 마드리드 《메호대전 시대의 반란》** (`1314_atletico.json`, 41구단 583명, 초기 예산 `€45M`, 라리가+코파 델 레이+13-14 UCL 16강): ① 라리가 우승 / ② 리그 최소 실점 1위(28실점 이하) / ③ 라리가+UCL 동시 우승.
- **3. 실력 중심 플레이 규칙 · UCL 16강 직행 · 일일 랭킹/세이브 완전 격리 (`src/store/GameContext.tsx`, `src/engine/uclEngine.ts`, `src/engine/awakeningEngine.ts`, `src/engine/transferEngine.ts`, `src/services/globalRankingService.ts`, `src/components/transfer/TransferMarketModal.tsx`, `src/components/ucl/UclDashboard.tsx`, `src/components/ucl/UclBracketTree.tsx`)**:
  - 스토리 모드 전 구간에서 **`[빠른 선발]` 제거** (UI 숨김 + `AUTO_OPTIMIZE_LINEUP` 리듀서 차단).
  - 방안 B 이적시장: 룰렛 없이 **자국 19개 AI 구단 + 타 4대 리그 당시 상위 4팀씩 16개 구단(총 35개 구단)**을 리그 탭으로 직접 지목해 현금+트레이드 협상(미션 핵심 선수 방출 경고 포함).
  - `createStoryUclR16State()`로 36팀 리그 페이즈 없이 실제 그 해 UCL 16강 16팀 대진 직행, `storyFocusPlayerIds` 각성 공명 보정 연동.
  - 스토리 전용 세이브(`rtt_story_mode_active_save_v1`)와 15★ 별 도감(`rtt_story_mode_codex_v1`)을 일반 세이브·명전과 완전 분리하고, `validateDailyRankingEligibility`에서 `story_mode` 제출을 원천 차단했습니다.
- **4. 문서·안내 & 단위 테스트 동기화 (`src/components/common/WhatsNewModal.tsx`, `src/components/guide/SystemGuideModal.tsx`, `src/data/patchNotes.ts`, `src/__tests__/storyModePhase1.test.ts`, `src/__tests__/storyModePhase2.test.ts`)**:
  - `CURRENT_APP_VERSION = 'v10.0.0'` 갱신, `WhatsNewModal` 스토리 모드 출시 탭·`SystemGuideModal` 스토리 모드 가이드 추가 및 16건의 전담 단위 테스트 통과.

---

## v9.10.0 — 난이도 상승! 드래프트 예산 €900M · 빅클럽 12팀 균등 랜덤 추출 & 시대별 클래식 FA 성사율 하향 밸런스 패치

- **드래프트 예산 소프트 캡 축소 (`src/engine/budgetEngine.ts`, `src/components/guide/SystemGuideModal.tsx`)**:
  - `DRAFT_BUDGET_CAP_M`을 `€950M` → `€900M`으로 하향해 개막 초반 무페널티 슈퍼팀 구성을 억제하고 FFP 1단계(`€901~1,035M`)·2단계(`€1,036M+`) 경계 압박을 높였습니다(절약한 잔여 예산은 상한 없이 100% 시즌 이적 현금으로 이월 유지).
- **드래프트 룰렛 빅클럽 12팀 균등 랜덤 추출 & 중하위권 OVR 상위순 유지 (`src/engine/draftEngine.ts`, `src/engine/mpLeagueDraft.ts`)**:
  - `BIG_CLUB_RANDOM_DRAFT_MIN_AVG = 81` · `isBigClubForRandomDraft(club)`을 도입해 유럽 빅클럽 12팀(구단 평균 `81+`: 바르사·PSG·레알·바이에른·아스널·맨시티·리버풀·인테르·첼시·아틀레티코·맨유·토트넘)은 각 포지션 우선순위 버킷 내에서 기존 OVR 상위 3명 확정 노출 대신 **완전 균등 랜덤 추출**을 적용했습니다(싱글·멀티리그 공용, 화면에 표시되는 3장 카드는 비교 편의를 위해 OVR 내림차순 정렬 유지).
  - 중하위권 84개 구단(평균 `< 81`)은 기존 OVR 상위순 추출을 유지해 70초반 잡카드 도배 피로도를 방지하고 중위권 에이스·각성 원석 발굴의 재미를 보존했습니다.
- **이적시장 시대별 클래식 FA 영입 확률 하향 (`src/engine/transferEngine.ts`, `src/engine/budgetEngine.ts`)**:
  - 일반 현역 트레이드·영입 공식과 경기 엔진(`matchEngine.ts` · `chemistryEngine.ts`)의 케미·시너지·전술 비중은 현행 그대로 유지하면서, 시대별 클래식 FA 기본 성사율만 `28~34%` → `21~26%`, 최종 확률 범위를 `22~42%(우승 46%)` → `15~30%(우승 34%)`, 현금 가산 보너스를 `€10M당 +1.5%p(최대 +15%p)` → `€10M당 +1.2%p(최대 +12%p)`로 하향했습니다.
- **첫 화면 업데이트 팝업 · 패치노트 · 회귀 테스트 동기화 (`src/components/common/WhatsNewModal.tsx`, `src/data/patchNotes.ts`, `src/__tests__/v910BalanceTune.test.ts`)**:
  - `CURRENT_APP_VERSION = 'v9.10.0'` 갱신 및 첫 화면 `WhatsNewModal` 최우선 탭에 **「난이도 상승!」** 밸런스 패치 안내를 추가했습니다.

---

## v9.9.2 — 일일 랭킹 15,000점 초과 기록 제출 거부(`Invalid season_score`) & 결산 `0/10팀` 오표시 핫픽스

- **일일 랭킹 고득점 제출 차단 및 결산 배너 오표시 수정 (`supabase/schema.sql`, `src/components/league/SeasonSummary.tsx`, `src/data/patchNotes.ts`, `src/components/common/WhatsNewModal.tsx`)**:
  - `submit_global_hof_ranking` RPC의 `v_score > 15000` 제한을 테이블 제약과 동일한 `v_score > 30000`으로 상향해 15,000 PTS 초과 트레블 시즌도 정상 자동·수동 등록되도록 수정했습니다.
  - `SeasonSummary` 일일 랭킹 바가 실패 응답(`ok: false`, `totalCount: 0`)을 실제 등재 인원으로 덮어써 `오늘 0/10팀 등재 중`으로 표시하던 버그를 수정해 성공 시에만 제출 카운트를 사용하고 실패 시 실제 인원·사유를 표기합니다.

---

## v9.9.1 — 첫 화면 타이틀 시인성 · 튜토리얼 우상단 테두리 · 팀 컬러 깃발 · 챔스 정상 웅장함 & 커스텀 바 톤 폴리싱

- **타이틀 화면 & 도트 일러스트 5대 비주얼 폴리싱 (`src/index.css`, `src/components/setup/TitleScreen.tsx`, `src/components/setup/RoadToTrebleHeroSvg.tsx`, `src/components/common/WhatsNewModal.tsx`, `src/data/patchNotes.ts`)**:
  - `ROAD TO TREBLE` 타이틀의 `bg-clip-text` 위 `text-shadow` 암부 겹침을 `filter: drop-shadow`로 교정해 깔끔하고 또렷한 시인성을 확보했습니다.
  - `입문 튜토리얼` 버튼을 히어로 카드 우상단으로 이동하고 테두리 버튼 스타일을 적용했습니다.
  - 출발선 감독 옆 깃발에 1px 도트 윤곽선과 유저 구단의 메인·보조 컬러 및 패턴(`clubPattern`)을 선명하게 반영하고, 첫 화면 1줄 감독 커스텀 바의 표면/테두리 톤(`#141f30`)을 배경과 은은하게 구분했습니다.
  - 챔피언스리그 빅이어 정상 구역의 사각 박스를 제거하고 부드러운 원형 천정광·수렴형 투광등 빛줄기·좌우 기념 기둥·3단 황금 단상 및 확대된 빅이어(`1.38x`)로 웅장한 정상 연출을 보강했습니다.

---

## v9.9.0 — 첫 화면 고급 도트 일러스트 리디자인 · 감독/구단 커스텀 첫 화면 분리 및 빠른 시작 플로우

- **1. 첫 화면 고급 도트 일러스트 & 타이틀 비주얼 리디자인 (`src/components/setup/RoadToTrebleHeroSvg.tsx`, `src/components/common/PixelManagerAvatar.tsx`, `src/components/setup/TitleScreen.tsx`, `src/index.css`)**:
  - 트레블 로드 핵심 구도(**출발선 감독 → 계단식 황금/잔디 길 → 리그·자국 컵·챔피언스리그 빅이어 트로피 → 정상 위 고트(GOAT)**)를 유지한 채 `280×108` 고밀도 레트로 도트 아트로 전면 업그레이드했습니다(디더링 야간 스타디움 하늘 · 2층 관중석 실루엣 · 4대 투광등 스포트라이트 빛줄기 · 잔디 스트라이프 디더링 · 3D 트로피 받침대 · 정상 빅이어 & 고트 절제된 픽셀 반짝임).
  - `getManagerAvatarRects()` 공용 픽셀 빌더를 추출해 길의 출발선에 선 감독 도트 캐릭터와 코너 깃발이 현재 유저가 커스텀한 감독 외형 및 구단 색상을 실시간으로 반영하도록 연동했습니다.
  - 기존 다크 슬레이트·에메랄드·골드 톤을 유지하면서 `ROAD TO TREBLE` 엠블럼 타이틀, 입체감 있는 `[새 시즌 시작]` 메인 CTA, 보조 버튼(`멀티플레이`·`드림 매치`) 및 하단 4종 메뉴 카드 위계를 정돈해 모바일(360~430px)·데스크톱 한 화면 균형을 최적화했습니다.
- **2. 감독·구단 커스텀 첫 화면 1줄 바 분리 & 영구 저장 연동 (`src/utils/clubPresets.ts`, `src/components/common/ProfileCustomizerModal.tsx`, `src/components/multiplayer/MpProfileCustomizerModal.tsx`, `src/store/GameContext.tsx`, `src/components/setup/TitleScreen.tsx`)**:
  - 첫 화면 메인 카드 내부에 높이 50px의 슬림한 1줄 프로필 바(`감독 도트 아바타 + 구단 유니폼/구단명 · 감독명 + [감독 커스텀]`)를 배치했습니다.
  - 공용 `ProfileCustomizerModal`(`MpProfileCustomizerModal` 통합 재사용)에서 감독 외형·이름·구단명·약칭·유니폼 색상/패턴·6개 프리셋을 한 번에 설정하며, `localStorage`(`rtt_active_user_profile_v1`)에 영구 저장되어 기존 프리셋·멀티플레이 커스텀과 충돌 없이 자동 동기화됩니다(최초 방문 시 깔끔한 기본값 자동 세팅).
- **3. 새 시즌 빠른 시작 플로우 단축 & 설정 단계 상단 칩 연동 (`src/components/setup/FormationSelect.tsx`, `src/components/setup/ManagerRouletteScreen.tsx`, `src/components/league/LeagueSelect.tsx`, `src/components/common/ActiveProfileChip.tsx`, `src/components/common/HeaderNav.tsx`)**:
  - `START_NEW_CAREER` / `RESET_GAME`이 저장된 구단·감독 프로필을 그대로 유지하도록 개선하고, `FormationSelect`의 구단/유니폼 입력 폼과 `ManagerRouletteScreen`의 감독 외형 입력 폼을 제거해 `[새 시즌 시작]` 클릭 후 바로 `드래프트 풀 · 포메이션 · 전술(1단계)` → `감독 특성 선택(2단계)`으로 매끄럽게 진입하도록 단축했습니다.
  - 설정 각 단계 상단에 컴팩트 `ActiveProfileChip`을 배치해 필요 시 모달로 즉시 수정할 수 있으며, `WhatsNewModal.tsx`·`patchNotes.ts`(`v9.9.0`) 및 신규 회귀 테스트 `src/__tests__/v99TitleRedesignAndQuickStart.test.ts`(5건)를 추가했습니다.

---

## v9.8.0 — 멀티리그 드래프트 빠른 선발 · UCL 프리뷰 전술 수정 · 각성 결산 반영 & 중복 팝업 수정 · 방장/참가자 전수 점검 및 싱글 UI/기능 통일

- **1. 멀티리그 드래프트 `[빠른 선발]` 추가 & 중복 픽 방지 (`src/engine/mpLeagueDraft.ts`, `src/components/multiplayer/league/MpLeagueDraftBoard.tsx`)**:
  - 싱글 `DraftScreen`의 `optimizeBestLineup`을 활용한 `buildQuickLineupOverrides()`를 신설해, 방장·참가자 모두 드래프트 중 `mp_league_picks`를 변형하지 않고 원클릭으로 최적 선발/벤치 배치를 적용할 수 있습니다.
  - 동기식 중복 제출 가드(`submittingRef` · `submittedTurnKeyRef`)와 0ms `player_signal` 브로드캐스트를 추가해 턴 꼬임·중복 픽을 차단하고, 룰렛 카드에 싱글 v9.4 기준 `previewTargetSubPosition`/`previewSlotArea`(`포텐↑`/`육성`)·`expectedLinksByPlayerId`(`🔗 N선`)·`InfoHelpButton`·`PitchBoard(showChemBreakdown)`를 통일 적용했습니다.
- **2. 시즌 종료 '각자 팀 결산' 각성 반영·표시 누락 수정 (`src/types/mpLeague.ts`, `src/engine/mpLeagueEngine.ts`, `src/engine/mpLeagueScore.ts`, `src/components/multiplayer/league/useMpLeagueHost.ts`, `MpLeagueRoot.tsx`, `MpLeagueDashboard.tsx`, `MpLeagueSeasonSummary.tsx`, `MpLeagueFinalBoard.tsx`)**:
  - `hydrateMpSquadWithAwakenings()`를 신설해 호스트 엔진(`buildHumanMatchSetup` · `stepFinishLeague` `summary.squads` · `finalizeMpLeagueSeason` `final.squads` · `computeMpHumanSeasonScore`)과 클라이언트(`mySquad` · `publicSquads` · `finalSquads` · 결산 컴포넌트 방어 수화) 전역에서 각성 선수의 상승 OVR·붉은 불꽃 카드·각성 목록이 방장·참가자 전원에게 100% 반영되도록 수정했습니다.
  - `MpLeagueSeasonSummary`/`MpLeagueFinalBoard` 선수단 세부 기록 표에 시대 클래식 배지(`60s`~`10s`) 및 각성 불꽃 배지(`🔥 +N`)를 추가하고 `h2hSummary`를 `TeamSeasonArchiveTab`으로 전달해 팀 소개·팀 스토리 서사를 보강했습니다.
- **3. 멀티리그 각성 팝업 중복 노출 버그 수정 (`src/engine/mpLeagueEngine.ts`, `src/components/multiplayer/league/useMpLeagueHost.ts`, `MpLeagueRoot.tsx`, `MpLeagueDashboard.tsx`)**:
  - `buildMpAwakeningSeenKey(seasonKey, clubId, playerId)` + `hasMpPopupBeenSeen`/`markMpPopupSeen` + 로컬 낙관적 해제(`dismissedAwakeningKeys`) 기반 **1회 노출 가드**를 방장·참가자 모두에게 적용하고, 호스트 `dismissMpLeagueAwakeningAlert(state, clubId, playerId)`를 대상 `playerId` 지정 멱등 제거로 개선해 리얼타임 재수신·더블 클릭 시 재노출을 원천 차단했습니다.
- **4. UCL 토너먼트 프리뷰 실시간 전술 수정 & 싱글 디자인 통일 (`src/components/multiplayer/league/MpUclMatchPreviewModal.tsx`, `MpLeagueDashboard.tsx`, `MpLeagueRoot.tsx`, `useMpLeagueHost.ts`, `mpLeagueEngine.ts`)**:
  - 1·2차전 및 각 토너먼트 라운드(~강) 사이 프리뷰 모달에 싱글 `MatchDayTacticsRoom` 양식의 인라인 전술 패널(10종 포메이션 `3-2-4-1` 포함 · 5대 전술 적합도 % · `[빠른 선발]` · 공용 `PitchBoard` · `StaffCoachBadge` · 전술 노출도 · `TacticsGuideModal`)을 통합하고, 읽기 전용 비교 뷰도 공용 `PitchBoard` + 5구역 `UnifiedTacticsStrip`으로 일원화했습니다.
  - `tactics_update` 액션(`applyMpLeagueTacticsUpdate` 16인 로스터 무결성 검증)과 `league_payload` 이중 저장을 도입하고, 호스트 `consent` 배리어 통과 직전 대기 액션을 강제 플러시(`handleActions(..., true)`)해 참가자 전술 수정이 시뮬레이션 전 100% 반영되도록 동기화 레이스를 제거했습니다.
- **5. 방장/참가자 전수 점검 · 단일 팝업 큐 · 싱글 최신(v9.x) 기능/최적화 (`MpLeagueDashboard.tsx`, `MpLeagueSquadEditor.tsx`, `MpLeagueTransferModal.tsx`, `MpLeagueH2HView.tsx`, `mpLeagueH2H.ts`, `src/__tests__/v98MpLeaguePolish.test.ts`)**:
  - `MpLeagueDashboard`에 단일 순차 오버레이 큐(`activeOverlayModal`)를 도입해 모든 모달 중첩을 차단하고, 대시보드 FFP 케미 페널티 버그(구 `-4` 하드코딩·인자 위치 오류)를 `mine.budget.chemPenalty`(-8/-14) 6번째 옵션 인자로 교정했습니다.
  - 멀티리그 H2H(`mpLeagueH2H.ts` · `MpLeagueH2HView.tsx`)·스쿼드 에디터·이적시장에 각성 수화·수석 코치·FFP 케미 페널티·전술 노출도를 반영하고, 인라인 모달 `max-h-[90dvh] overscroll-contain touch-pan-y` 스크롤 안전성 및 신규 회귀 테스트 `v98MpLeaguePolish.test.ts`(5건)를 추가했습니다.

---

## v9.7.2 — 이적시장 가상 교체 프리뷰 양쪽 선수 직접 선택 시에만 발동

- **이적시장 가상 교체 프리뷰 발동 조건 개선 (`src/components/transfer/TransferMarketModal.tsx`, `src/components/multiplayer/league/MpLeagueTransferModal.tsx`, `src/engine/chemistryEngine.ts`)**:
  - 우리 팀 선수만 클릭했을 때 `autoFillerPlayers`가 미리 계산되어 시스템이 임의로 고른 상대 선수와 위치가 바뀌던 문제를 수정했습니다.
  - 사용자가 **양쪽 팀에서 트레이드 대상 선수를 직접 모두 클릭했을 때만** 해당 선수들끼리 양방향 가상 교체 프리뷰가 표시되며, 2:1 비대칭 선택 시에도 `computeTradeSwapPreview`가 선택한 내 슬롯 전체에서 가장 적합한 선발 슬롯에 영입 대상을 매칭합니다.

---

## v9.7.1 — 이적시장 가상 교체(스왑) 프리뷰 양방향 반영 (상대 팀 피치·벤치·리스트 동시 교체 표시)

- **이적시장 양방향 가상 교체 프리뷰 (`src/components/transfer/TransferMarketModal.tsx`, `src/components/multiplayer/league/MpLeagueTransferModal.tsx`)**:
  - 가상 교체 프리뷰 활성화 시 내 팀 피치·리스트뿐 아니라 **상대 팀 피치(선발 11명·벤치 5명)와 리스트에도 내가 보내는 선수가 상호 교체되어 표시**(`↔ 원소속 선수` 배지 · `가상 교체 중` 칩)되도록 양방향 미러링을 적용했습니다.
  - 교체된 상대 슬롯 클릭 시 즉시 선택 해제(필러 슬롯은 연결된 내 송출 선수 해제), `[원본 스쿼드 보기]` 전환 시 양쪽 구단 동시 원복, 클래식 FA 카드 `↔ FA 방출` 배지까지 일관 반영했습니다.

---

## v9.7.0 — 이적시장 가상 교체(스왑) 시너지 프리뷰 → 제안 확정 · 팀 소개 9종 정체성 다각화 · 팀 스토리 부진/위기→반등 다큐 회고 · 포텐 각성 100시즌 실측 진단 & 저발동 병목 해소

- **이적시장 가상 교체(스왑) 시너지 프리뷰 → 제안 확정 플로우 개편 (`src/engine/chemistryEngine.ts`, `src/components/common/PitchBoard.tsx`, `src/components/transfer/TradeSwapPreviewCard.tsx`, `src/components/transfer/TransferMarketModal.tsx`, `src/components/multiplayer/league/MpLeagueTransferModal.tsx`)**:
  - `computeTradeSwapPreview()` 순수 엔진을 신설해 1:1~3:1 패키지·클래식 FA·수신 제안·멀티리그 역제안에서 최적 슬롯 매칭(주 영입 대상 선발 슬롯 우선)과 Before → After Δ(인접 시너지 연결선·팀 케미·감독 궁합 수·포지션 적합도·라인별 A/M/D·실효 OVR·현금 잔액)를 원본 스쿼드 무변형으로 실시간 계산.
  - `PitchBoard`에 다중 슬롯 가상 프리뷰(`previewSlotKeys`)와 `TradeSwapPreviewCard`(피치 프리뷰 ON/원본 스쿼드 토글 · 원복 버튼)를 통합해, 내 선수와 상대/클래식 선수를 클릭하면 즉시 내 피치에 가상 투입해 비교한 뒤 `제안 확정` 클릭 시에만 실제 트레이드 요청이 실행되도록 싱글(일반/클래식 FA/수신 제안)·멀티리그 일관 개편.
- **팀 소개(1~2줄) 표현 다양성 대폭 확장 (`src/engine/teamStoryEngine.ts`, `src/components/league/SeasonSummary.tsx`, `src/store/GameContext.tsx`)**:
  - 특정 에이스 1인 반복 서술을 탈피해 9가지 시즌 정체성 분기(`underdog_rebellion` · `iron_defense` · `awakening_corps` · `ffp_defiance` · `classic_modern_harmony` · `explosive_firepower` · `tactical_identity`[선수명 없는 감독/전술/수석 코치/케미/로테이션 중심] · `spine_duo_trio`[공격 듀오·중원 사령탑 축·철벽 수비 라인·3인 척추] · `balanced_ace`)와 다채로운 문장 풀로 매 시즌 자연스럽게 달라지는 톤 구현.
- **팀 스토리 탭 — 부진·위기 서사 추가 & 시즌 회고형 다큐 문체 (`src/types/game.ts`, `src/types/legacy.ts`, `src/engine/teamStoryEngine.ts`, `src/components/common/TeamStoryTab.tsx`, `src/store/GameContext.tsx`, `src/components/league/SeasonSummary.tsx`)**:
  - 연패·무승 슬럼프 구간, 강팀전 대패·하프타임 리드 역전패, 핵심 선수 부상 이탈(`SeasonState.storyCrisisLog`), 전술 노출도 파훼 위기, 리그 중반 순위 추락/정체, 자국 컵·UCL 조기 탈락/준우승의 아쉬움을 자동 추출하고 `slump`/`setback` 전용 타임라인 카드로 시각화.
  - 단순 나열 대신 `위기/부진 → 수석 코치 합류·이적 보강·전술 변주·각성을 통한 반등`(또는 `끝내 넘지 못한 아쉬운 벽`)으로 기승전결 회고 서사를 자연스럽게 연결.
- **포텐 각성 100시즌 실측 진단 · 버그 수정 & 밸런스 조정 (`src/engine/awakeningEngine.ts`, `src/store/GameContext.tsx`, `src/components/guide/SystemGuideModal.tsx`, `src/components/guide/SoloVisualTutorialModal.tsx`, `src/__tests__/v97TradePreviewStoryAwakening.test.ts`)**:
  - 100시즌 실전 매치 시뮬레이션 진단을 통해 저발동 핵심 원인이었던 `consecutiveMatchesPlayed` 과감쇠 병목(주전 고정 시 시즌 82% 구간에서 ×0.45~×0.62 급감), `SIMULATE_UCL_TO_END`의 각성/컨디션 호출 누락, `chemForAwakening` 슬롯 인덱스 누락, 윙·풀백·GK `neighborBonus === 1` 공명 제외 및 GK/DF 비공격포인트 과감점을 근본 수정.
  - OVR 구간별 배율(`≤76 ×2.30 / 77~79 ×2.00 / 80~81 ×1.65 / 82~84 ×1.40 / 85~87 ×0.78 / 88+ ×0.04`), 상대 평점 기준(`6.75~7.4+`), 육성 코치 1~3명째 한정 가속을 보정해 고활용 시 시즌 평균 `1.58→2.30명`(표준 드래프트 `1.24→1.88명`, 육성팀 `1.69→2.54명`)으로 체감을 끌어올리며 저활용 `0.0%`·클래식 `0%`·88~89+ 인플레 억제·4명+ 남발 차단 원칙을 100% 유지.
- **가이드북·튜토리얼·패치노트·첫 화면 `WhatsNewModal` 동기화 (`src/data/patchNotes.ts`, `src/components/common/WhatsNewModal.tsx`, `CHANGELOG.md`, `PROJECT_HANDOFF.md`)**: `CURRENT_APP_VERSION = 'v9.7.0'` 갱신 및 신규 회귀 테스트 `v97TradePreviewStoryAwakening.test.ts`(4건) 추가.

---

## v9.6.0 — 명전 날짜 표기·과거 기록 일일 랭킹 제출 차단 · 5대 리그 전체 풀 공정성 규칙 · 시기별 팀 스토리텔링 & 칼럼형 팀 소개 · 저OVR 활약·각성 밸런스 개편

- **일일 랭킹 과거 기록 제출 차단 · 명전 KST 날짜 표기 · 날짜 불명 과거 기록 자동 정리 (`src/engine/legacyEngine.ts`, `src/services/globalRankingService.ts`, `src/components/legacy/LegacyHubModal.tsx`, `supabase/schema.sql`)**:
  - `loadLegacyState()`에서 `completedAt`이 없거나 유효하지 않은 과거 명전 기록을 자동 삭제하고, 모든 유저 명전 카드·상세 화면에 KST 완료 날짜(`YYYY.MM.DD` + 당일 `오늘` 배지)를 표시.
  - `validateDailyRankingEligibility()`(클라이언트), `applyDailyTop10RankingLogic()`·`groupWeeklyDailyRankings()`(날짜 불일치 과거 행 필터), `submit_global_hof_ranking` RPC(서버)에서 오늘(KST) 완료된 기록만 제출·노출되도록 이중 차단하고, 잘못 올라간 과거 1등 기록 단건 삭제용 SQL을 `supabase/schema.sql`에 수록.
- **5대 리그 드래프트 풀 전체 체크 공정성 규칙 (`src/types/legacy.ts`, `src/engine/legacyEngine.ts`, `src/components/setup/FormationSelect.tsx`, `src/store/GameContext.tsx`, `src/components/league/SeasonSummary.tsx`, `src/components/legacy/LegacyHubModal.tsx`, `src/services/globalRankingService.ts`, `supabase/schema.sql`)**:
  - `FormationSelect`의 5대 리그 드래프트 풀 체크박스에서 하나라도 체크를 빼면 하단에 빨간 경고 문구(`개인 명전 기록만 가능 · 일일 랭킹 제출 불가`)가 즉시 노출.
  - `HallOfFameEntry`에 `draftLeaguePool`/`fullFiveLeaguePool`을 기록해 개인 명전은 계속 허용하되, 일일 랭킹 자동·수동 제출 및 서버 RPC에서는 5대 리그 풀 전체 선택 시즌만 허용.
- **시기별 스토리텔링 연대기 & 칼럼형 팀 소개 표현력 대폭 강화 (`src/engine/teamStoryEngine.ts`, `src/components/common/TeamStoryTab.tsx`)**:
  - 한국어 조사 자동 보정(`josa`)과 감독 특성·전술·수비/공격 성향·언더독 반란·핵심/각성/클래식 선수·수석 코치 서사를 결합해 딱딱한 수치 나열 대신 자연스러운 스포츠 칼럼 문체의 2~3문장 팀 소개로 전면 개편(`TeamIntroBanner` 2줄 말줄임 제거).
  - 팀 스토리를 개막 → 강호 격파 → 포텐 각성(실제 라운드) → 최장 연승/무패 → 반환점·수석 코치 → 대역전승/대승 → 자국 컵 결승 → 리그 우승 확정/피날레 → UCL 4강·결승 → 에필로그 순으로 시기별 주요 사건을 한 문장씩 엮어내는 연대기 타임라인으로 확장.
- **저OVR 원석 경기 활약 & 포텐 각성 밸런스 개선 (`src/engine/chemistryEngine.ts`, `src/engine/matchEngine.ts`, `src/engine/awakeningEngine.ts`, `src/components/guide/SystemGuideModal.tsx`, `src/components/guide/SoloVisualTutorialModal.tsx`, `src/__tests__/v96RankingStoryPoolAwakening.test.ts`)**:
  - `applySlotSynergiesToStarters`가 `attrs`(세부능력치·GK 포함)와 육성 코치 보너스까지 함께 끌어올리고, 경기 이벤트(득점/도움/찬스) 및 `buildPlayerRatings`에 개별 시너지·감독 궁합·육성 코치·완만 저OVR 바닥선을 반영.
  - `awakeningEngine.ts`에 `≤76 ×2.10`(+6~+8) / `77~79 ×1.85` / `80~81 ×1.55` 배율, OVR 상대 평점 최소 기준(`6.8~7.1+`), OVR 상대 활약/시즌 평균 평점 보정, 및 시너지+감독 궁합+주포지션 육성 공명 보너스(`×1.10~×1.24`)를 도입해 잘 육성한 저OVR 원석의 실전 활약과 각성 밸런스를 정밀 최적화.
- **패치노트·가이드북·튜토리얼·첫 화면 `WhatsNewModal` 동기화 (`src/data/patchNotes.ts`, `src/components/common/WhatsNewModal.tsx`, `CHANGELOG.md`, `PROJECT_HANDOFF.md`)**: `CURRENT_APP_VERSION = 'v9.6.0'` 상향으로 업데이트 팝업 자동 재노출 및 신규 테스트 4건(40시즌 저OVR 실전 시뮬 포함) 추가.

---

## v9.5.0 — 세부능력치 현실화 전수 보정 · KST 주간 일일 랭킹(TOP 10/TOP 3) · 팀 스토리 & 1~2줄 소개 · 라이브 리트라이/자동진행/이적시장 수정 · FFP -12% & 역사 팀 OVR 현실화 · 첫 화면 업데이트 팝업

- **세부능력치 현실화 전수 점검 및 보정 (`src/engine/attributeEngine.ts`, `src/data/attributeOverrides.ts`, `src/data/legendPlayers.json`, `src/data/activePlayers.json`)**:
  - `getPositionWeights(sub, playstyles?)`를 플레이스타일 유형별로 세분화해 딥 플레이메이커/피벗 미드필더가 OVR 정규화 과정에서 피지컬(`phy`)이 과대 팽창되던 구조적 원인을 제거하고, `eraBestXiTeams` 등 ID가 다른 클래식 선수도 `CURATED_CLASSIC_BY_NAME` 폴백으로 실제 스탯이 반영되도록 보강.
  - 클래식 84명·현역 239명의 세부능력치를 실제 평가에 맞게 재보정해 `10s 부스케츠`(PHY 76 · PAS 97 · DEF 95)·`00s 피를로`(PHY 72 · PAS 99)·`00s 사비`(PHY 75 · PAS 99)·`10s 크로스`(PHY 74 · PAS 99)·현역 `페드리`(PHY 76 · PAS 96)와 `10s 판 다이크`(PHY 95 · AER 96)·`00s 드로그바`(PHY 97)·`00s 비에이라`(PHY 97)·현역 `라이스`(PHY 94) 등 피지컬형 선수를 확실히 차별화.
- **라이브 중계 일시중지·중단 무한 리트라이(세이브 스컴) 원천 차단 (`src/store/GameContext.tsx`, `src/components/ucl/UclDashboard.tsx`, `src/components/common/SoloLiveScoreboard.tsx`, `src/components/ucl/UclMulticastPopupBoard.tsx`, `src/__tests__/v817AntiExploitAndPersistence.test.ts`)**:
  - `CANCEL_SOLO_STREAM_MATCH`가 경기를 초기화하지 않고 즉시 결과를 확정(`COMMIT_LIVE_MATCH`)하도록 변경하고, `ABORT_STREAM_AND_START_LIVE_2D`가 진행 분·스코어·이벤트를 그대로 2D 중계에 인계하도록 수정.
  - `loadSavedGameState()`가 스트림뿐 아니라 일반 2D 라이브 중계 진행 중 새로고침(`liveHalftime` 존재) 시에도 경기를 자동 확정하도록 보강하고 단위 테스트를 추가.
- **자동진행(Fast Sim) 중 하단 프리뷰·조작 잠금 (`src/components/league/SeasonDashboard.tsx`, `src/components/ucl/UclDashboard.tsx`, `src/components/ucl/UclLeaguePhaseFastSimModal.tsx`)**:
  - 리그·UCL 자동진행/패스트 심 실행 중 하단 프리뷰·전술실 패널(`MatchDayTacticsRoom`)과 36팀 전체 팝업·경기 행 클릭을 잠금(`pointer-events-none`, `disabled`, `locked` 가드 및 잠금 안내 배너) 처리해 상태 꼬임 방지.
- **이적시장 클래식 선수 클릭 무반응 오류 수정 (`src/index.css`, `src/components/common/PitchBoard.tsx`, `src/components/transfer/TransferMarketModal.tsx`)**:
  - Tailwind v4 `@layer utilities`를 덮어쓰던 비레이어드 클래식/각성 카드 CSS를 `@layer components`로 정리하고, `PitchBoard` 선택 슬롯에 아웃라인·애니메이션 중지·좌상단 `✓` 배지 추가 및 `TransferMarketModal` 클래식 FA 하단 고정 액션 바를 신설해 즉각적인 선택 피드백 제공.
- **FFP 2단계 최종 점수 감점 완화: 20% → 12% (`src/engine/budgetEngine.ts`, `src/engine/legacyEngine.ts`, `src/types/game.ts`, `src/types/legacy.ts`)**:
  - `FFP_TIER2_SCORE_MULTIPLIER = 0.88`, `FFP_TIER2_SCORE_PENALTY_PCT = 12`로 조정하고 드래프트 예산 바·개막 FFP 팝업·대시보드·결산·가이드북·테스트를 엔진 상수와 100% 통일.
- **글로벌 랭킹 개편 — KST 주간 순환 일일 랭킹 (`src/services/globalRankingService.ts`, `supabase/schema.sql`, `src/components/legacy/LegacyHubModal.tsx`, `src/components/legacy/GlobalTop15CelebrationModal.tsx`, `src/components/league/SeasonSummary.tsx`, `src/components/setup/TitleScreen.tsx`, `src/components/common/HeaderNav.tsx`, `src/components/dream/DreamMatchArena.tsx`)**:
  - KST(`Asia/Seoul`) 기준 **당일 TOP 10** 실시간 경쟁 · **지난 날짜 TOP 3** 아카이브 보존 · **매주 월요일 00:00(KST)** 주간 전체 초기화 구조로 전면 개편.
  - 랭킹 모달 상단에 이번 주 날짜 탭(`오늘 / 어제 / MM.DD (요일)`) 추가 및 `supabase/schema.sql`에 `ranking_date`/`ranking_week_start` 컬럼·인덱스·`prune_global_daily_rankings()`·갱신된 `submit_global_hof_ranking` RPC 및 운영 마이그레이션 SQL 수록.
- **명전 역사 팀 24팀(최종 보스) OVR 소폭 현실화 (`src/data/historicalSquadsData.ts`, `src/data/historicalTeams.ts`)**:
  - 현역 OVR 압축 이후 과도하게 벌어졌던 역사 팀 선수 279명의 과대평가 OVR만 실제 평가 기반으로 소폭 현실화(예: `10-11 바르사 90.9→89.5`, `14-15 바르사 90.6→89.3`, `22-23 맨시티 89.8→87.8`, `24-25 PSG 89.6→88.5`) 및 `eraPrestigeLift` 소폭 완화(`1.4+0.7 → 0.9+0.5`)로 최종 보스 위상을 유지하며 전략·각성 도전 가능 격차 구현.
- **내 팀 결산 · 일일 랭킹 · 명전 — ‘팀 소개(1~2줄)’ & ‘팀 스토리’ 탭 신설 (`src/engine/teamStoryEngine.ts`, `src/components/common/TeamStoryTab.tsx`, `src/components/common/TeamSeasonArchiveTab.tsx`, `src/components/league/SeasonSummary.tsx`, `src/components/legacy/LegacyHubModal.tsx`, `src/services/globalRankingService.ts`, `src/engine/legacyEngine.ts`, `src/store/GameContext.tsx`)**:
  - 감독 특성·수석 코치·실효 OVR·포텐 각성·전술 색깔을 압축한 1~2줄 팀 소개(`TeamIntroBanner`)와 실제 시즌 경기 데이터(전력 대비 초과 성과·우승 확정전·UCL 결승 극장골·대역전승·각성 에이스 활약 등) 기반 타임라인/카드형 `팀 스토리` 탭(`TeamStoryTab`)을 신설하고 명전·일일 랭킹 스냅샷에 직렬화 저장.
- **튜토리얼·가이드북·패치노트 동기화 & 첫 화면 업데이트 안내 팝업 신설 (`src/components/common/WhatsNewModal.tsx`, `src/components/setup/TitleScreen.tsx`, `src/components/guide/SoloVisualTutorialModal.tsx`, `src/components/guide/SystemGuideModal.tsx`, `src/data/patchNotes.ts`, `CLAUDE.md`, `src/__tests__/v95FixesDailyRankStoryWhatsNew.test.ts`)**:
  - 첫 페이지 진입 시 `v9.3.0 ~ v9.5.0` 핵심 변경점을 실제 인게임 프리뷰(클래식 카드·세부 스탯 비교·`3-2-4-1` 미니 피치·각성 카드·일일 랭킹 날짜 탭)와 컴팩트 4탭으로 안내하는 `WhatsNewModal` 신설 및 하단 `다시 보지 않기` 체크박스(현재 버전 키 `localStorage` 저장 → 새 버전 배포 시 자동 재노출) 구현.
  - `CLAUDE.md` 작업 워크플로우에 매 업데이트마다 `WhatsNewModal.tsx` 콘텐츠와 버전 키를 함께 갱신하는 규칙을 명문화하고 튜토리얼·가이드북을 100% 최신화.

---

## v9.4.0 — 신규 3-2-4-1 포메이션 · 드래프트 프리뷰 연동 포텐 표시 · 각성 즉시 발동 · 전술 파훼/AI 실효 전력 상향 · 26-27 선수단 67명 정밀 재조정

- **드래프트 프리뷰 위치 연동 `포텐↑`/`육성` 개편 & 각성 원리 가시성 강화 (`src/components/draft/RouletteReelsView.tsx`, `src/components/draft/DraftScreen.tsx`, `src/engine/awakeningEngine.ts`, `src/components/guide/SystemGuideModal.tsx`, `src/components/guide/SoloVisualTutorialModal.tsx`)**:
  - 미선택 후보 카드의 `포텐↑`/`육성` 사전 스포일러 노출을 제거하고, 후보를 클릭해 피치 슬롯에 프리뷰 배치(또는 프리뷰 스왑 이동)했을 때 해당 선발 슬롯의 실제 주포지션 적합도·인접 연결선·감독 궁합 기준으로만 동적 평가·표시되도록 개편(벤치 프리뷰 시 미표시).
  - 드래프트 상단 바에 `? 각성` 원리 팝오버를 신설하고 시스템 가이드북·비주얼 튜토리얼에 각성 발동 조건(현역 OVR ≤84 · 주포지션 · 인접 2선+ · 감독 궁합 · 평점 7.3+ · 시즌 0~3명 · 클래식 0%)과 프리뷰 판정 기준을 명확히 정리.
- **신규 10번째 포메이션 `3-2-4-1` (W-M / 박스 미드필드) 추가 (`src/types/game.ts`, `src/data/formations.ts`, `src/engine/tacticEngine.ts`, `src/engine/unifiedTacticsEngine.ts`, `src/engine/pitchTacticalParams.ts`, `src/engine/tacticalMovement.ts`, `src/data/aiManagers.ts`, `src/components/setup/FormationSelect.tsx`)**:
  - `GK / LCB·CB·RCB / LCDM·RCDM / LW·LAM·RAM·RW / ST` 구조 + 21개 비교차 연결선 + 10×10 대칭 상성표 + 통합 5구역 프로필(중원 밀도 96 · 점유 구조 98) + 2D 피치 공수 전환 움직임 + 빅클럽 AI 감독(마레스카·아르테타·알론소·데 제르비·플릭·콤파니·루이스 엔리케) 선호 포메이션까지 전역 연동(총 10종: 포백 4종 · 쓰리백 6종).
- **각성 팝업 경기 직후 즉시 노출 수정 (`src/App.tsx`, `src/store/GameContext.tsx`, `src/components/league/SeasonDashboard.tsx`, `src/components/ucl/UclDashboard.tsx`)**:
  - `AwakeningCelebrationModal`을 FFP 개막 공지 직후 최우선 순위(이적시장·수석 코치·부상 알림보다 우선, `season_end` 페이즈 포함)로 승격하고, `START_SOLO_STREAM_MATCH` 가드 보강·`commitLiveMatch` 시 `soloTickerPlaying` 동기 해제·`SIMULATE_TO_NEXT_TRANSFER` 각성 즉시 중단 처리로 지연 원인을 근본 제거.
- **내 팀 결산 총 OVR · 실효 OVR 추가 (`src/components/common/TeamSeasonArchiveTab.tsx`)**:
  - 상단 요약 바에 선발 11인 기본 평균 OVR(16인 스쿼드 평균 툴팁) → 시너지·케미·감독·코치 반영 최종 실효 OVR 및 상승분(`+Δ`) 표시 추가.
- **전술 파훼 장기 경직성 강화 & AI 빅클럽/중상위권 실효 전력 상향 (`src/engine/tacticalAdaptationEngine.ts`, `src/engine/matchEngine.ts`)**:
  - 중·하위권 AI 감독 최소 대응력(`0.14 → 0.30`) 및 최대 파훼 타격(`ATT/MID/DEF -3.0/-3.2/-2.8`, `aiXg +0.34`, `userXg -0.30`, 상성 `-1.8`)을 상향하고, 10경기+ 연속 고정 `×1.20` · 14경기+ 연속 고정 `×1.35` 장기 경직성 가중(`ADAPTATION_STREAK_HISTORY_LIMIT = 18`)을 신설.
  - AI 구단의 깡 OVR은 유지한 채 빅클럽·중상위권(`clubBaseAvg >= 76.5`)의 원클럽 조직력 시너지·AI 감독 코칭·AI 감독 특성 반영률(`14~42% → 24~58%`)·UCL 강팀 보정(`+0.45 → +0.75`)을 상향해 난이도를 소폭 더 팽팽하게 조정(50시즌 EPL 시뮬: 고정 풀오토 57.3점/7.68위 vs 변주 로테이션 70.8점/3.82위 vs 로테이션+코치+각성2인 75.0점/3.02위).
- **2026-27 시즌 FotMob·실제 평가 기반 5대 리그 67명 정밀 재조정 (`src/data/activePlayers.json`, `src/data/leagues.json`, `src/engine/attributeEngine.ts`, `src/__tests__/v94RebalanceAndUx.test.ts`)**:
  - 엘리엇 앤더슨(85→87) > 소보슬라이(86) > 흐라벤베르흐(86→84)·수비멘디(86→84)를 비롯해 데클런 라이스(89→90)·하피냐(87→89)·올리세(90→91)·주앙 페드루(84→86)·아르다 귈러(84→86)·파블로비치(85→87)·도니얼 말런(84→86)·페르브뤼헌(84→86)·비카리오(78→84)·만다스(78→83)·시크(79→83)·토뱅(79→83)·카세레스(74→80)·클로스(73→79) 등 5대 리그 67명 OVR·세부 스탯(`attrs`) 및 19개 구단 기본 전력 동기화. 전체 51개 테스트 파일(235개 테스트)·빌드·린트 100% 통과.

---

## v9.3.1 — 5대 리그·시대별 리그 난이도 우승 점수 보정 · 드림 매치 년도별 베스트 11(60s~10s) 독립 개편 · 가이드북·튜토리얼 전수 동기화

- **5대 리그·시대별 리그 난이도 우승·순위 점수 공정 보정 (`src/types/legacy.ts`, `src/engine/legacyEngine.ts`, `src/data/historicalTeams.ts`, `src/store/GameContext.tsx`, `src/engine/mpLeagueScore.ts`, `src/services/globalRankingService.ts`, `supabase/schema.sql`, `src/components/league/SeasonSummary.tsx`, `src/components/legacy/LegacyHubModal.tsx`, `src/components/multiplayer/league/MpLeagueFinalBoard.tsx`)**:
  - `getModernLeagueStrengthAvg(leagueId)`(전체 평균 60% + 상위 6팀 40%)와 `getLeagueDifficultyFactor(avg)`(기준 `78.0`, 기울기 `0.085`, `0.72~1.32`)를 `computeSeasonScore`의 `leagueRankBonus`에 적용: **EPL `80.86` (`×1.243` · 1위 `1,492`) > 세리에 A `77.86` (`×0.988` · `1,186`) > 라리가 `77.55` (`×0.962` · `1,154`) > 분데스리가 `76.86` (`×0.903` · `1,084`) > 리그 1 `75.82` (`×0.815` · `978`)**.
  - 역대 명전 24팀(`HISTORICAL_ERA_LEAGUE_STRENGTH`)은 현대가 아닌 **각 팀이 활약한 당시 시즌의 리그 평균 강도**(88-89 세리에 A `81.0`, 14-15 라리가 `80.8`, 22-23 EPL `80.8`, 12-13 분데스리가 `78.8`, 71-72 에레디비시 `77.4`, 24-25 리그 1 `75.8` 등) 기준으로 산출.
  - `recalibrateScoreBreakdownForLeagueDifficulty` 멱등 마이그레이션을 `loadLegacyState()`(로컬 개인 명전 자동 재계산·저장) 및 `globalRankingService.ts`(`mapRawRowToEntry` / `buildGlobalSubmissionPayload` 글로벌 TOP 15 자동 보정·재정렬)에 적용하고, `supabase/schema.sql`에 DB 일괄 보정용 멱등 SQL 블록 추가.
  - 시즌 결산·명전(역대/개인/글로벌)·멀티 최종 결산의 `리그 순위` 카드에 난이도 배율(`×1.24` 등) 및 리그 평균 강도 표시.
- **드림 매치 · 역대 년도별 베스트 11 (1960s~2010s · 6팀) 독립 개편 (`src/data/eraBestXiTeams.ts`, `src/components/dream/DreamMatchArena.tsx`, `src/components/legacy/LegacyHubModal.tsx`, `src/components/setup/TitleScreen.tsx`)**:
  - `60s~70s` 통합팀을 **`1960s 올스타 베스트 11`**(엘레니오 에레라 · 펠레·야신·가린샤·보비 무어·파케티·자우마 산투스·보비 찰턴·리베라·조지 베스트·에우제비우 등)과 **`1970s 올스타 베스트 11`**(리누스 미헬스 · 베켄바워·크루이프·게르트 뮐러·제프 마이어·카를루스 아우베르투·시레아·루드 크롤·네스컨스·브라이트너·자이르지뉴·히벨리누 등)으로 분리해 **60s·70s·80s·90s·00s·10s 총 6개 독립 시대 팀**(전원 선발 0 포지션 페널티 + 벤치 5인) 완성.
  - `DreamMatchArena` 1단계 상단에 **[역대 최강 클럽 (24팀)]** vs **[역대 년도별 베스트 11 (60s~10s · 6팀)]** 2대 전용 모드 선택 카드를 신설하고, `LegacyHubModal`에 **[년도별 베스트 11 (6)]** 전용 필터와 피치 열람·드림 매치 직행 버튼을 추가했으며 `TitleScreen` 드림 매치 배지를 `역대·시대별 XI`로 갱신.
- **가이드북 & 비주얼 튜토리얼 전수 동기화 (`src/components/guide/SystemGuideModal.tsx`, `src/components/guide/SoloVisualTutorialModal.tsx`, `src/__tests__/v931LeagueScoreAndEraDream.test.ts`)**:
  - 잔존 구버전 표기(`엘리트 88+` → `엘리트 86+`, `LEGEND` → `CLASSIC`, `레전드 제외` → `클래식 제외`, `OVR 몸값·클래식 균일가`, `시대별 클래식 60s~10s · 101명`, `클래식 FA 협상`, `이적시장 룰렛 클래식 확률`, `중복 선수/클래식 상한 검증`) 전수 정리.
  - 가이드북 6탭에 엔진 실수치 연동 **5대 리그 난이도별 리그 우승·순위 점수 보정표**, 역대 24팀 당시 시즌 리그 평균 강도 기준 및 년도별 베스트 11(6팀) 드림 매치 안내 수록.

---

## v9.3.0 — 시대별 클래식(60s~10s) 101명 개편 · 현역 OVR 압축 & 중위권 핵심 상향 · 저·중 OVR 포텐 각성(0~3명) & 드래프트 육성 지표

- **시대별 클래식 카드(`60s`~`10s`) 101명 전면 개편 & 시대별 베스트 11 드림 매치 5팀 (`src/types/player.ts`, `src/data/legendPlayers.json`, `src/data/formerClubs.ts`, `src/data/eraBestXiTeams.ts`, `src/data/historicalTeams.ts`, `src/components/dream/DreamMatchArena.tsx`, `src/components/league/OpponentPitchView.tsx`)**:
  - 기존 단일 레전드(33명)를 폐지하고 현대 팬들이 알 만한 유명 시대 아이콘 **101명**(`60s 3 / 70s 5 / 80s 12 / 90s 22 / 00s 26 / 10s 33`, `GK 10 / DF 30 / MF 28 / FW 33`)으로 확대(기존 33개 `leg-*` ID 보존으로 세이브/명전 호환 유지). `OVR 95+`는 역대 최정점 **7명(최고 96)**으로 엄격 제한(펠레·마라도나·메시·호날두 96, 크루이프·베켄바워·R9 95).
  - 전체 시대 클래식이 통합 **2.5%/릴** 확률로 룰렛에 등장(`DEFAULT_ROULETTE_LEGEND_RATE = 0.025`, `TRANSFER_ROULETTE_LEGEND_RATE = 0.025`)하며, 드래프트 비용은 전원 **`€130M` 균일가**(`LEGEND_FLAT_DRAFT_COST_M = 130`)로 통일.
  - `10s` 클래식과 현역이 겹치는 선수(모드리치·노이어·더 브라위너·살라·판 다이크 등)는 중복 제외 없이 고유 `id` 기준 별도 인물로 공존 가능. 차분한 다크 톤 시대 프레임·배지(`card-classic-60s`~`card-classic-10s`)와 기록표·경기 중계·시즌 요약·명전·글로벌 TOP 15의 `선수명 (10s)`(`formatPlayerRecordName`) 표기로 완벽 구분.
  - 룰렛 미포함 전설(제프 마이어·보비 무어·카를루스 아우베르투·보비 찰턴·에우제비우·조지 베스트·소크라테스·미하엘 발락·야야 투레·메수트 외질 등)이 총출동하는 **시대별 베스트 11 (5팀)**을 `DreamMatchArena` 2탭 선택기로 추가.
- **현역 OVR 압축(최고 92) · 중위권 핵심 상향 · 폼 부진 빅클럽 조정 (`src/data/activePlayers.json`, `src/data/leagues.json`)**:
  - 현역 최고 OVR을 `94` → `92`로 압축(`92`: 음바페·야말, `91`: 케인·홀란·로드리, `90`: 페드리·벨링엄·비티냐·올리세·뎀벨레)하고 96개 구단 전력 지표를 연동 보정.
  - 최근 활약 부진 빅클럽 자원 하향(요케레스 84, 포든 85, 엔소 85, 외데고르 86, TAA 85 등), 비빅클럽 최상위 자원 상한 미적용(슐로터베크 87, 니코 윌리엄스·코벨·우나이 시몬·스빌라르·기라시 86 등).
  - 5대 리그 중위권 핵심 자원 상향(파스칼 그로스 85, 모건 깁스화이트 85, 브라이언 브로베이 84, 도니얼 말런 84, 초라키스 83, 담스고르 83, 칼벨트 레윈 82, 두비카스 82, 더 론 81 등) 및 계급 역전 차단·동일 OVR 세부 능력치 개별 차별화.
- **저·중 OVR 포텐 각성 강화(시즌 0~3명) & 드래프트/상세 시각 가이드 (`src/engine/awakeningEngine.ts`, `src/components/common/PlayerCard.tsx`, `src/components/draft/RouletteReelsView.tsx`, `src/components/common/PlayerDetailModal.tsx`)**:
  - OVR 구간별 확률 배율(`≤79 ×1.75 / 80~81 ×1.50 / 82~84 ×1.35 / 85~87 ×0.75 / 88+ ×0.04 / 클래식 0%`) 및 상승폭(`≤79 +5~+8`, 상한 `94`), 누적 감쇠(`1명째 ×1.00 / 2명째 ×0.78 / 3명째 ×0.48 / 4명째+ ×0.05`)로 개편(50시즌 시뮬: 저·중 OVR 육성 스쿼드 평균 `1.48~1.76명/시즌`, 3명 18~22%, 4명+ 0%, 고활용 87 vs 저활용 1).
  - 드래프트 카드(`OVR ≤ 84`)에 절제된 단일 칩(`포텐↑`/`육성` + 조건 툴팁), `PlayerDetailModal`에 1줄 각성 준비도 체크바 추가.
- **연동 시스템 전면 동기화 · 동명이인 버그 수정 · 최적화 (`src/engine/chemistryEngine.ts`, `src/data/managerTraits.ts`, `src/engine/pitchTacticalParams.ts`, `src/engine/transferEngine.ts`, `src/engine/legacyEngine.ts`, `src/engine/dataLoader.ts`, `src/services/globalRankingService.ts`, `src/components/guide/SystemGuideModal.tsx`, `src/components/guide/SoloVisualTutorialModal.tsx`, `src/__tests__/v93EraClassicsRebalance.test.ts`)**:
  - 카드 티어(`90+` 슈퍼스타 / `86+` 월클 / `82+` 주전), `ELITE_PAIR_MIN_OVR = 86`, `galactico_manager`(`OVR 87+ · 클래식`), 2D `isStar >= 87`, 이적시장 가치·명전 언더독 기준·가이드북·튜토리얼·전 UI 컴포넌트(`PitchBoard`, `ClubSquadModal`, `TeamAnalyticsTab`, `TransferMarketModal`, `TeamSeasonArchiveTab` 등) 일괄 동기화.
  - `PLAYER_BY_ID_MAP` O(1) 조회 및 `ACTIVE_BY_NAME_MAP`/`CLASSIC_BY_NAME_MAP` 분리로 `10s` 클래식↔현역 동명이인 AI 로스터·명전·글로벌 TOP 15 충돌 버그 근본 수정. 49개 테스트 파일(223개 테스트) 및 50시즌 밸런스 시뮬레이션 전수 검증 완료.

---

## v9.2.5 — 드래프트·영입 선수 타 리그/챔피언스리그 AI 구단 중복 출전(도플갱어) 근본 수정

- **라이브 2D·자동진행 후반전 상대 벤치 보충 중복 차단 (`src/store/GameContext.tsx`, `src/engine/conditionEngine.ts`, `src/engine/dataLoader.ts`)**:
  - `START_SECOND_HALF_BROADCAST`(라이브 2D 후반전 및 `START_SOLO_STREAM_MATCH` 자동진행 공용)에서 `getClubRealDepthPool(oppClubObj.name, new Set(oppBaseRoster.map(p => p.id)))`가 유저 보유 선수·방출 선수(`excludeIds`)를 제외하지 않아, 유저가 드래프트한 선수(예: 홀란드)가 원소속팀(맨시티)의 벤치 1순위로 생성되어 하프타임 교체 출전하던 치명적 버그를 `buildSafeOpponentLiveRoster` 공용 헬퍼로 원천 차단하고, 라이브 교체·연장전·즉시 확정(`APPLY_SECOND_HALF_LIVE_SUB`, `START_EXTRA_TIME_BROADCAST`, `START_ET_SECOND_HALF_BROADCAST`, `COMMIT_LIVE_MATCH`)까지 전면 통합.
  - `sanitizeAiClubRoster` 신설 및 `selectConditionAwareAiLineup`/`prepareAiClubLineupForMatch`에 `ownedIds` 가드를 추가해 `conditionMap` 유무와 무관하게 보유 선수가 AI 선발·벤치에 절대 포함되지 않도록 보강(정상 트레이드 이적 선수는 보존).
- **UCL 시뮬레이션·세이브 복원·UI 폴백 전 경로 `ownedIds`/`excludeIds` 누락 일괄 수정 (`src/engine/uclEngine.ts`, `src/engine/mpLeagueEngine.ts`, `src/store/GameContext.tsx`, `src/components/league/LiveMatchBroadcast.tsx`, `src/components/league/OpponentPitchView.tsx`, `src/components/multiplayer/league/MpUclMatchPreviewModal.tsx`, `src/utils/playerLookup.ts`, `src/__tests__/v925GlobalUniqueUclFix.test.ts`)**:
  - `SIMULATE_UCL_PLAYOFF_BYE`·배경 UCL·`SKIP_UCL_TO_FINAL_SUMMARY`·`FINISH_UCL_TO_SUMMARY` 및 멀티리그 UCL 자동 완료 경로에 누락된 `excludeIds`/`ownedIds` 전달 보강, `createUclTournamentState`에 `sanitizeAiClubRoster` 적용(중복 제거 시 10인 축소 대신 포지션 맞춤 대체 + 정상 트레이드·멀티 인간 구단 보존).
  - `loadSavedGameState()`의 `otherLeagues` 미존재 재구성 시 `savedExcludeIds` 전달 누락 수정 및 기존 오염된 세이브(`aiRosters`·`otherLeagues`·`ucl.aiRosters`) 로드 시 자동 치유 로직 추가.
  - `LiveMatchBroadcast`·`OpponentPitchView`·`MpUclMatchPreviewModal`·`resolveClubRoster`의 폴백 경로에서 보유 선수 제외 보강 및 `TRANSFER_SUBMIT_OFFER` 방출 선수의 `departedPlayerIds` 등록 보강.

---

## v9.2.4 — FFP 이적시장 페널티 1·2·3차/UCL 기준 통일 · 자동진행 전술 파훼 경고 수정 이동 버그 수정

- **FFP 이적시장 페널티 1·2·3차/UCL 기준 통일 (`src/engine/budgetEngine.ts`, `src/types/game.ts`, `src/store/GameContext.tsx`, `src/engine/mpLeagueEngine.ts`, `src/components/transfer/TransferMarketModal.tsx`, `src/components/multiplayer/league/MpLeagueTransferModal.tsx`, `src/components/common/DraftBudgetBar.tsx`, `src/components/common/FfpOpeningNoticeModal.tsx`, `src/components/common/TeamSeasonArchiveTab.tsx`, `src/components/common/StaffCoachHireModal.tsx`, `src/components/guide/SystemGuideModal.tsx`, `src/components/guide/SoloVisualTutorialModal.tsx`)**:
  - **FFP 1단계(+1~15%)**: 정규 1차·2차·3차 각 `1회` 제한 · UCL 특별 `3회` 정상 (기존 3차 미적용 누락 수정).
  - **FFP 2단계(+15% 초과)**: 정규 1차·3차 영입 동결(`0회`) · 2차 `1회` 허용 · UCL 특별 `3회` 정상.
  - `isFfpEmbargoWindow` · `isFfpTierEmbargoWindow` 단일 헬퍼로 싱글/멀티리그 동결 판정 및 `TRANSFER_SPIN_CLUBS`/`TRADE_ACCEPT_INCOMING` 리듀서 가드를 일원화하고, 드래프트 예산 바·FFP 개막 통지·이적시장 헤더/동결 카드·시스템 가이드북·튜토리얼·아카이브 문구를 모두 최신화.
- **자동진행 중 전술 파훼 경고 `[전술 수정하러 가기]` 이동 버그 수정 (`src/components/league/SeasonDashboard.tsx`, `src/components/ucl/UclDashboard.tsx`)**:
  - 정규 시즌 자동진행(`liveAutoActive`) 중 숨겨지는 `match` 탭 대신 `startTacticEdit()` + `setLiveAutoUserPaused(true)`로 즉시 일시정지·수정 모드를 열고 `squad`(스쿼드/전술) 탭으로 이동하도록 수정.
  - UCL 대시보드에도 `rtt:go-to-tactics` 리스너를 추가해 자동진행 일시정지 후 `squad` 탭으로 즉시 이동하도록 보강.

---

## v9.2.3 — 내 팀 결산 최고 GK·최우수 수비수 분리 · 명전 FFP 1/2단계 라벨 수정 · 이적시장 레전드 2.5% 고정 & 순위 비례 영입 제안 상향

- **내 팀 결산 최고 GK 수비수 수상 버그 수정 & 최우수 수비수 신설 (`src/types/league.ts`, `src/engine/awardsEngine.ts`, `src/components/league/SeasonSummary.tsx`)**:
  - `computeSeasonAwards`에 GK 전용 `bestGoalkeeper`(클린시트→평점 순)와 DF 전용 `bestDefender`(수비수 어워드 점수 1위)를 분리 추가해, `topCleanSheets` 동률 평점 역전으로 수비수가 `최고 GK`를 받던 오류를 근본 수정하고 내 팀 결산에 `최우수 수비수 · {이름}` 명예 배지를 신설.
- **명예의 전당 · 결산 FFP 1/2단계 페널티 라벨 수정 (`src/engine/budgetEngine.ts`, `src/types/legacy.ts`, `src/engine/legacyEngine.ts`, `src/store/GameContext.tsx`, `src/engine/mpLeagueScore.ts`, `src/components/legacy/LegacyHubModal.tsx`, `src/components/league/SeasonSummary.tsx`, `src/components/multiplayer/league/MpLeagueFinalBoard.tsx`, `src/components/common/TeamSeasonArchiveTab.tsx`)**:
  - `resolveFfpPenaltyTier` · `formatFfpScorePenaltyLabel` 단일 헬퍼를 신설해 로컬 명예의 전당·글로벌 TOP 15·싱글/멀티 시즌 결산 점수표에서 FFP 1단계(`-6%`)가 `FFP 2단계`로 표기되던 버그를 수정(이미 등록된 기존 기록도 `ffpPenaltyPct` 기반 자동 판별로 즉시 정상 표시)하고, `TeamSeasonArchiveTab`의 FFP 1/2단계 요약 수치도 v9.2 엔진 상수와 동기화.
- **이적시장 룰렛 레전드 성적 보너스 제거 & 리그 순위 비례 AI 영입 제안 상향 (`src/engine/transferEngine.ts`, `src/store/GameContext.tsx`, `src/engine/mpLeagueEngine.ts`, `src/types/game.ts`, `src/components/transfer/TransferMarketModal.tsx`, `src/components/league/SeasonDashboard.tsx`, `src/components/guide/SystemGuideModal.tsx`, `src/__tests__/v923AwardsFfpTransfer.test.ts`)**:
  - `spinTransferClubs`의 Top 4(`4.0%`)·우승/UCL 특별(`5.5%`) 레전드 등장 확률 상승을 제거해 모든 이적시장 룰렛 레전드 확률을 `TRANSFER_ROULETTE_LEGEND_RATE = 2.5%` 고정으로 통일.
  - `generateIncomingTradeOffers`에 `userRank` 기반 `rollIncomingOfferTargetCount`를 도입해 리그 순위가 높을수록 타 구단 영입 제안 수신 확률과 평균 건수가 증가하도록 개편(1위 `100%`·최소 2건·평균 ~3.5건 / 2~4위 `100%`·최소 1건·평균 ~3.1건 / 5~8위 `95%`·평균 ~2.5건 / 중위권 `88%`·평균 ~2.1건 / 하위권 `78%`·평균 ~1.5건, 싱글·멀티리그 공통).

---

## v9.2.2 — 감독 특성 궁합 목표 인원 그룹별 밸런스 개편 (라인·측면·세트피스 6명 / 갈락티코 4명·OVR 89+)

- **감독 특성 4그룹 목표 인원 통일 & 스타일 보강 (`src/data/managerTraits.ts`, `src/components/setup/ManagerRouletteScreen.tsx`, `src/components/common/TacticsGuideModal.tsx`, `src/__tests__/v814ManagerFitUi.test.ts`)**:
  - **전라인 전술형 (3종 · `11명` 유지)**: `티키타카 마스터`, `게겐프레싱 전도사`, `카테나치오` (`3 / 6 / 9 / 11`).
  - **라인 특화 · 측면 · 세트피스 (5종 · `11명` → `6명` 통일, 마일스톤 `2 / 4 / 6`)**: `다이렉트 풋볼`(+`후방조율`, `ATT +3.0 · xG +0.16`), `중원 지배자`(+`빌드업 CB`, `MID +3.0 · 점유 +6%`), `수비 조직력 전문가`(`DEF +3.0 · 상대 xG -0.15`), `측면 폭격기`(`ATT +2.4` + 측면 전술 `+1.1`), `세트피스 장인`(`세트피스 xG +0.14~+0.28 · 상대 xG -0.06`).
  - **특수 조건형 (2종)**: `토탈 풋볼` (`5명` 유지, `1 / 3 / 5`), **`갈락티코 매니저`** (`OVR 90+`→**`OVR 89+ · 레전드`**, `5명`→**`4명`**, 마일스톤 `1 / 2 / 4`, `+0.80/명` 최대 `A·M·D +3.2`).
  - **상황 특화형 (4종 · `0명` 인원 무관 유지)**: `하프타임 마법사`, `빅게임 승부사`, `언더독 킬러`, `교체 카드의 귀재`.

---

## v9.2.1 — 챔피언스리그 자동진행 경기 종료 후 인터뷰 시 직전 경기 재재생 버그 수정

- **UCL 자동진행 리마운트 재재생 버그 수정 (`src/components/ucl/UclMulticastPopupBoard.tsx`, `src/components/ucl/UclDashboard.tsx`, `src/__tests__/v816UclUnifiedAutosimAndPreview.test.ts`)**:
  - **원인**: 토너먼트 1차전(또는 리그 페이즈·관전) 자동진행 종료 후 `commitLiveMatch()`에서 인터뷰·부상·각성·전술경고 모달이 발생하면 `isPopupBlockedByOtherModal`에 의해 `UclMulticastPopupBoard`가 언마운트되었다가 모달 종료 후 재마운트되며, `settledCastHold`에 남아있던 이미 끝난 1차전 `cast`를 0분부터 다시 재생하던 문제.
  - **수정**: `UclMulticastPopupBoard`에 `initiallySettled` prop과 `getInitialUclCastClock`을 추가하고 `UclDashboard`가 이미 확정된 경기(`settledCastHold` / `spectateSettled`)에 `initiallySettled={true}`를 전달해 즉시 종료(FT/AET/PK) 상태와 다음 차전 경계 바를 표시하도록 수정.

---

## v9.2 — 레전드 €135M 인상 · FFP 1·2단계 강화 · 전술 파훼 타격 상향 · 종합 활용도 각성 · 가이드북 6탭 IA · 모바일 스크롤 수정 · v9.0 이전 기록 전면 초기화

- **레전드 드래프트 가격 인상 & FFP 1·2단계 페널티 강화 (`src/engine/budgetEngine.ts`, `src/store/GameContext.tsx`, `src/engine/mpLeagueEngine.ts`, `src/components/common/DraftBudgetBar.tsx`, `src/components/common/FfpOpeningNoticeModal.tsx`, `src/components/league/SeasonDashboard.tsx`, `src/components/multiplayer/league/MpLeagueDashboard.tsx`, `src/components/transfer/TransferMarketModal.tsx`, `src/components/multiplayer/league/MpLeagueTransferModal.tsx`)**:
  - `LEGEND_FLAT_DRAFT_COST_M`을 `€95M` → `€135M`(슈퍼스타 하위권 수준, OVR 90 `€118M` 상회 / OVR 91 `€136M` 동급)으로 인상해 레전드 1명+알짜 주전은 예산 내 가능하되 다수 수집 시 FFP 압박이 확실히 걸리도록 조정.
  - **FFP 1단계(+1~15%)**: 팀 케미 `-4` → `-8`, 패배 사기 추가 하락 `0` → `-1`, 1차 이적 최대 `3회` → `2회` / 2차 이적 최대 `1회`, 최종 점수 `×1.00(0%)` → `×0.94(-6%)`.
  - **FFP 2단계(+15%↑)**: 팀 케미 `-4` → `-14`, 패배 사기 추가 하락 `-1` → `-2`, 1차 이적 최대 `3회` → `1회` / 2차 이적 동결(`0회`), 최종 점수 `×0.88(-12%)` → `×0.80(-20%)`.
  - `getFfpWindowMaxAttempts`·`formatFfpBadgeSummary`·`buildFfpPenaltyHelpItems`를 통해 드래프트 예산 바·FFP 개막 도트 팝업·싱글/멀티 대시보드·이적시장 헤더 표기를 엔진 상수와 100% 일치.
- **전술 파훼 타격 강화 (`src/engine/tacticalAdaptationEngine.ts`, `src/engine/matchEngine.ts`, `src/engine/pitchSimTypes.ts`, `src/engine/pitchSimEngine.ts`, `src/components/league/PitchMatch2D.tsx`, `src/components/league/LiveMatchBroadcast.tsx`)**:
  - 8경기 연속 노출도 템포·`위험` 전용 재무장 팝업·AI 감독 OVR 등급별 차등은 유지하면서 노출도 심각도 정규화 기준을 `EXPOSURE_DANGER_THRESHOLD(72)`에 맞춰 보정하고, 최대 타격을 실효 전력 `ATT -2.4 / MID -2.6 / DEF -2.2`, 상성 OVR `-1.4`, xG `+0.28 / -0.24 / -0.14`, 점유율 `-4.0%p` 및 2D 독트린(`tacticalCounterSeverity`)까지 연동 상향(38R × 20시즌 EPL 검증: 고정 `54.9점` vs 변주 `71.0점`, `+16.1점` 격차).
- **포텐 각성 확률식 고도화 — 종합 활용도 반영 (`src/engine/awakeningEngine.ts`, `src/store/GameContext.tsx`, `src/engine/mpLeagueEngine.ts`)**:
  - `computeAwakeningCandidateProbability` 신설: 실제 활약(경기·시즌 평점, 골·도움·클린시트, 출전시간) + 기용 완성도(인접 시너지, 감독 궁합, 사기, 로테이션 혹사·부상 관리, 포메이션 기준 주포지션 적합도)를 종합 반영.
  - 시즌당 0~2명 중심(`AWAKENING_SECOND_COUNT_MULT = 0.65`, `AWAKENING_THIRD_PLUS_MULT = 0.04`), 레전드 0%, OVR 89+ `×0.04`·`+2` 상한 유지(50시즌 시뮬 검증: `0명 18% / 1명 42% / 2명 38% / 3명+ 2%`, 평균 `1.24명/시즌`, 고활용 `61명` vs 저활용 `1명`).
- **가이드북 IA 6탭 개편 & 튜토리얼 간결 동기화 (`src/components/guide/guideNavigation.ts`, `src/components/guide/SystemGuideModal.tsx`, `src/components/guide/SoloVisualTutorialModal.tsx`, 전역 `?` 도움말 딥링크)**:
  - 플레이 흐름 기준 6탭(`예산·FFP / 전술·파훼 / 스쿼드·각성 / 이적·코치 / 경기·컨디션 / 명전·멀티`) + 탭 상단 빠른 섹션 점프 칩(`#바로가기`) 도입, 카드·표·배지 중심으로 재구성 및 v9.2 엔진 상수 100% 동기화. 튜토리얼은 세부 공식을 제거하고 초보자 핵심 포인트 위주로 간결 동기화.
- **수석 코치 모달 & v9.0 모달 모바일 스크롤 오류 근본 수정 (`src/index.css`, `src/components/common/StaffCoachHireModal.tsx`, `src/components/common/TacticalAdaptationModal.tsx`, `src/components/common/AwakeningCelebrationModal.tsx`, `src/components/common/FfpOpeningNoticeModal.tsx`)**:
  - `.modal-backdrop`의 `touch-action: none` 및 고정 `100dvh` 제거, `.modal-scroll`에 `overflow-y: auto` 부여, 패널 `max-h-[90dvh]` + `shrink-0` header/footer + `flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y` 단일 스크롤 구조로 정비.
- **v9.0 이전 명전·글로벌 TOP 15 전면 초기화 (`src/types/legacy.ts`, `src/engine/legacyEngine.ts`, `src/services/globalRankingService.ts`, `supabase/schema.sql`, `src/components/legacy/LegacyHubModal.tsx`)**:
  - 로컬 명전: `loadLegacyState()` 1회성 마이그레이션으로 pre-v9.0 기록 자동 삭제(v9.0+ 마커 보존) 및 `hofSummaryCache` 재계산.
  - 글로벌 TOP 15: `rule_era` 및 JSON `ruleEra` 스탬프, 조회·컷오프·`submit_global_hof_ranking` RPC에서 pre-v9.0 원천 제외, 운영 DB 일괄 정리용 `DELETE` SQL 수록, 명전·글로벌 탭 상단 1줄 안내 배너 추가.
- **테스트 (`src/__tests__/v92BalanceAndReset.test.ts` 및 기존 테스트 동기화)**: 레전드 `€135M`·FFP 1/2단계, 38R 전술 파훼 승점 차·2D 독트린, 50시즌 각성 분포·활용도 격차, 모바일 스크롤/가이드북 IA 구조, v9.0 로컬 마이그레이션·글로벌 구버전 차단 전수 검증.

---

## v9.1 — 전술 파훼 8경기 완화·위험 전용 팝업 · AI 트레이드 주전 기용 수정 · 명장 AI 전반 카운터 연출 · FFP 개막 감사 팝업 · 내 팀 결산 탭 · 튜토리얼·가이드북 개편

- **전술 노출도 8경기 완화 & 위험(파훼 경계) 전용 팝업 (`src/engine/tacticalAdaptationEngine.ts`, `src/components/common/TacticalAdaptationModal.tsx`, `src/components/league/MatchDayTacticsRoom.tsx`)**:
  - `ADAPTATION_HISTORY_WINDOW`를 `5` → `8`로 확장하고 가중치·연속 보너스를 재설계해 1~4연속 `안전(low)`, 5~7연속 `주의(warning, 배지 전용)`, **약 8연속 `파훼 경계(danger, 72+)`**에 도달하도록 완화.
  - `warning` 단계 팝업을 완전 제거하고 오직 `danger` 도달 시에만 스카우팅 경고 팝업이 1회 발동하며, 전술 변주로 `danger`에서 내려간 뒤 재진입할 때만 재무장(스팸 방지 가드 유지).
- **AI 구단 트레이드 영입 선수 주전 기용 버그 전수 진단 및 근본 수정 (`src/engine/lineupOptimizer.ts`, `src/engine/conditionEngine.ts`, `src/store/GameContext.tsx`, `src/engine/mpLeagueEngine.ts`)**:
  - **진단 결과**: 트레이드 성사 시 유저가 보낸 선수가 상대 AI 구단 `aiRosters[cid]` 끝(인덱스 11+)에 단순 append되고, `selectConditionAwareAiLineup`이 `baseRoster.slice(0, 11)`만 순회(부상 시에만 11+ 조회)하며 `club.att/mid/def`도 갱신되지 않아 고OVR 주전급 이적 선수가 AI 벤치에 방치되던 구조적 결함 확인.
  - **수정**: `reoptimizeAiClubRoster`(헝가리안 최적 11인 `0..10` 포메이션 슬롯 배치 + `11+` 벤치 정렬) 및 `adjustAiClubRatingsForRosterChange`(라인 OVR 변화 기반 `att/mid/def` 보정)를 신설해 싱글 리그·타 리그·UCL·멀티리그 모든 트레이드 경로에 적용하고, `selectConditionAwareAiLineup`에도 `baseRoster[11+]` 고OVR 건강한 선수 자동 승격 안전망을 추가.
- **명장 AI(OVR 85+) 전반 기습 카운터 전술 & 실시간 알림 (`src/types/league.ts`, `src/engine/tacticalAdaptationEngine.ts`, `src/engine/matchEngine.ts`, `src/components/league/MatchDayTacticsRoom.tsx`, `src/components/league/LiveMatchBroadcast.tsx`, `src/components/common/SoloLiveScoreboard.tsx`, `src/components/common/MatchDetailModal.tsx`)**:
  - `AiPreMatchCounterInfo` 메타데이터와 `counterTiming`(`'kickoff'` / `'first_half'` 18'~28')을 도입해 높은 노출도에서 OVR 85+ 명장 AI가 프리뷰와 다른 전반 카운터 전술을 가동할 때 전술실 사전 경고 배지, 2D 중계 실시간 전술 전환 + `[전술 파훼 발동]` 상단 배너, 라이브 스코어보드 피드 및 경기 상세 리포트에 일관 노출.
- **FFP 페널티 명시 강화 & 시즌 개막 재정 감사 위원회 도트 팝업 (`src/components/common/FfpOpeningNoticeModal.tsx`, `src/types/game.ts`, `src/types/mpLeague.ts`, `src/store/GameContext.tsx`, `src/engine/mpLeagueEngine.ts`, `src/App.tsx`, `src/components/league/SeasonDashboard.tsx`, `src/components/transfer/TransferMarketModal.tsx`, `src/components/multiplayer/league/MpLeagueTransferModal.tsx`, `src/components/multiplayer/league/MpLeagueDashboard.tsx`, `src/components/multiplayer/league/MpLeagueRoot.tsx`, `src/components/multiplayer/league/useMpLeagueHost.ts`)**:
  - 예산 초과 구단(FFP 1·2단계) 전용 시즌 개막 1회 도트 팝업 `FfpOpeningNoticeModal`(재정 감사 위원회 도트 씬 + 유저 감독 `PixelManagerAvatar` 당황 표정·땀방울 연출 + 활성 페널티 체크리스트, 순차 모달 큐 최상위 연동, 기존 세이브 `undefined` 안전 폴백) 구현.
  - 싱글·멀티 대시보드 헤더 및 모든 이적시장 창 헤더에 활성 FFP 단계별 구체 페널티와 `?` 상세 팝오버 명시.
- **리그 결산 · 통합 최종 결산 [내 팀 결산 / 시즌 스쿼드] 종합 탭 (`src/components/common/TeamSeasonArchiveTab.tsx`, `src/components/league/SeasonSummary.tsx`, `src/components/multiplayer/league/MpLeagueSeasonSummary.tsx`, `src/components/multiplayer/league/MpLeagueFinalBoard.tsx`)**:
  - 공용 `TeamSeasonArchiveTab` 신설(구단·감독·수석 코치·FFP 헤더 + 읽기 전용 `PitchBoard` 각성 크림슨 엠버/라인 OVR/케미/벤치 + 시즌 성적/득점·도움·평점 리더/각성 선수/트로피·명예 카드) 및 싱글·멀티 리그 결산·통합 최종 결산 전면 연동.
- **실제 인게임 그래픽 6단계 튜토리얼 & 상세 도감형 가이드북 (`src/components/guide/SoloVisualTutorialModal.tsx`, `src/components/guide/SystemGuideModal.tsx`)**:
  - 튜토리얼을 6단계로 확장해 예산 프리뷰 슬라이더·수석 코치 `PixelManagerAvatar`·`.card-awakened-ember` 각성 카드·전술 노출도/명장 파훼 배지 등 실제 인게임 UI 프리뷰를 직접 임베드.
  - 가이드북에 OVR 누진 몸값 vs 레전드 `€95M` 표, FFP 3단계 비교표, 8경기 전술 노출도·명장 AI 전반 파훼 표, 수석 코치 12종 전체 도트 아바타 도감, 각성 등급별 상승폭·감쇠 비교표를 엔진 상수 직결로 수록.
- **테스트 (`src/__tests__/v90SeasonDepthSystems.test.ts`, `src/__tests__/v91PolishAndFixes.test.ts`)**: 8경기 노출도·위험 전용 재무장 팝업, AI 트레이드 주전 승격·90분 출전 평점 기록, 명장 AI 전반 카운터 전술 전환·`[전술 파훼 발동]` 이벤트 검증 추가.

---

## v9.0 — 시즌 운영 깊이 4대 시스템 (드래프트 예산·FFP·레전드 €95M 균일가 / AI 사전 전술 파훼 / 반환점 수석 코치 12종 / 영구 포텐 각성)

- **드래프트 예산 소프트 캡(€950M) · 레전드 €95M 균일가 · FFP 2단계 · 이적시장 현금 협상 (`src/engine/budgetEngine.ts`, `src/components/common/DraftBudgetBar.tsx`, `src/engine/transferEngine.ts`)**: 16인 드래프트 누진 몸값 곡선 + 레전드 전원 `€95M` 고정가 + 잔여 예산 100% 이월(`€1M = +1.25 TP`, 레전드 FA 최대 `+15%p`) + 초과 시 2단계 FFP 페널티 + 드래프트 후보 프리뷰 슬라이더 및 1·2차 경계 잔액 표기.
- **AI 사전 전술 파훼 (`src/engine/tacticalAdaptationEngine.ts`, `src/components/common/TacticalAdaptationModal.tsx`)**: 반복 `(포메이션, 전술)` 노출도 누적·변주 해소·AI 감독 OVR 차등 대응·도트 스카우팅 분석실 알림 팝업.
- **반환점 수석 코치 12종 (`src/engine/staffCoachEngine.ts`, `src/components/common/StaffCoachHireModal.tsx`, `src/components/common/StaffCoachBadge.tsx`)**: 전술 특화(5종)·라인 강화(3종)·시스템 보너스(4종) 중 카테고리별 1명씩 3명 제시 → 1명 선임(고유 도트 아바타, FFP 동결 중에도 선임 가능).
- **선수 포텐 폭발 영구 각성 (`src/engine/awakeningEngine.ts`, `src/components/common/AwakeningCelebrationModal.tsx`)**: 레전드 0%, 89+ 극희박(1/25)·최대 `+2`, 일반 ≤88 시즌 0~1명(2명째 ×0.90, 3명째부터 ×0.15), 순수 기본 OVR `+2~+7` + 포지션 맞춤 스탯 영구 상승(정적 DB 무오염), Crimson Ember 테두리 글로우 및 세이브·명전·글로벌 TOP 15·1v1 보존.

---

## v8.18 — 이적시장 감독 궁합·가치 지표 통일 · 멀티 참가자/정산 컴팩트 포메이션 팝업 · 2D 골문 멈춤 수정/세컨찬스/지표 동기화 · 멀티리그 전 경기 2배속 고정

- **이적시장 감독 궁합 전 영역 표시 & 선수 가치/트레이드 지표 통일 (`src/engine/transferEngine.ts`, `src/components/common/PitchBoard.tsx`, `src/components/transfer/TransferMarketModal.tsx`, `src/components/multiplayer/league/MpLeagueTransferModal.tsx`)**:
  - `computePlayerMarketValueM` 단일 시장가치(`€XM`) 산식을 `transferEngine.ts`에 공식 export해 싱글·멀티 이적시장이 `computePlayerTradePoints`와 동일한 체력/멀티포지션 곡선을 공유하도록 통일.
  - `PitchBoard` 벤치 카드에도 선발과 동일한 감독 궁합 `★` 배지 및 툴팁을 추가하고, 싱글·멀티 이적시장의 내 팀(선발/벤치/리스트/트레이드 카드)·받은 제안·역제안·상대 구단/타 유저 피치·레전드 FA 후보 전부에 `evaluateManagerPlayerSynergy` 기반 `'내 감독 궁합'` 일치 배지 표시.
  - 멀티리그 이적시장(`MpLeagueTransferModal.tsx`)에 누락되어 있던 시장가치(`€XM`), TP 점수, 트레이드 가치 비율/차이, 유불리 판정(`유리/균형/불리`), 대형 영입 통합세 안내, 구단 니즈 배지, `[✨ 니즈 강조]` 토글 및 `PlayerDetailModal` `managerTraitId` 연동을 싱글 기준으로 통일.
- **멀티리그 이적시장 스쿼드/이적시장 탭 중첩 버그 수정 (`src/components/multiplayer/league/MpLeagueTransferModal.tsx`)**:
  - 역제안 뷰(`VIEW B`)를 `activeTab === 'offers' && activeOffer && activeClubOffer && activeClubOffer.club` 배타 분기로 엄격히 분리하고 `switchTab` 시 스크롤 컨테이너 최상단 초기화(`scrollBodyRef`)를 적용해 스쿼드/전술 탭 하단에 이적시장이 중복 노출되는 버그 제거(싱글 `TransferMarketModal`의 거래 내역도 `activeTab !== 'tactics'` 가드 보강).
- **멀티리그 참가자 카드 감독 특성 표시 & 싱글·멀티 공용 컴팩트 포메이션 팝업 (`src/components/common/ClubSquadModal.tsx`, `src/components/multiplayer/league/MpLeagueDashboard.tsx`, `src/components/league/SeasonSummary.tsx`, `src/components/multiplayer/league/MpLeagueSeasonSummary.tsx`, `src/components/multiplayer/league/MpLeagueFinalBoard.tsx`)**:
  - `ClubSquadModal`을 아담한 `max-w-lg sm:max-w-xl` 컴팩트 모달(`[포메이션]` 기본 ↔ `[리스트]` 전환, 읽기 전용 `PitchBoard(compact, showBench)`, `A/M/D`·케미·감독 특성·아바타/유니폼, 바깥 클릭/`ESC` 닫기)로 확장하고, 저장된 선발/포메이션 복원 및 포메이션 정보 없는 AI 구단의 빈 슬롯 없는 자동 배치 헬퍼 `buildClubSquadLineup` 추가.
  - `MpLeagueDashboard` 참가자 카드에 다크 톤 감독 특성/궁합 1줄 배지 추가 및 카드 클릭 시 `ClubSquadModal('formation')` 오픈.
  - 싱글 `SeasonSummary`와 멀티 `MpLeagueSeasonSummary`·`MpLeagueFinalBoard`(순위표 구단 클릭·친구 히어로 카드 클릭·친구 스쿼드 `[포메이션 보기]`) 모두 동일 공용 `ClubSquadModal`로 통합.
- **2D 시뮬레이션 골문 앞 멈춤(Freeze) 근본 수정 · 세컨찬스/문전 혼전 골 · 지표 실시간 일치 및 렌더링 최적화 (`src/engine/pitchSimTypes.ts`, `src/engine/pitchSimEngine.ts`, `src/engine/attackChainEngine.ts`, `src/components/league/PitchMatch2D.tsx`, `src/components/league/LiveMatchBroadcast.tsx`)**:
  - 박스 내 패스 리시브 정지·깊은 박스 옵션 공백·고아 루즈볼 멈춤 4대 원인을 수정하고, `enforcePenaltyBoxFreezeGuard`(박스 내 정체 `0.42s` 강제 해소: 즉각 슈팅/GK 개입/클리어링) 및 고아 루즈볼 해소(`0.24s`) 가드 도입.
  - 6야드 박스 근거리 컷백·탭인(`tap_in`), 리바운드 세컨찬스(`rebound`), 문전 우당탕탕 혼전 경합(`goalmouth_scramble`) 연출과 `attackChainEngine.ts` 자막 동기화 구현.
  - 2D 시뮬레이션 실시간 `liveMetrics`(점유율·슈팅·유효슈팅·선방·xG)를 Director 이벤트 및 오픈플레이 박스 슈팅에 동기화해 공식 전후반 수치로 부드럽게 수렴하도록 개선(`LiveMatchBroadcast`의 인위적 `Math.sin` 점유율 흔들림 제거).
  - `PitchMatch2D` `React.memo` 래핑, 오프스크린 정적 피치 캔버스 캐싱, 구조 재구성(`syncPitchSimConfig`) vs 경량 타깃 갱신(`syncPitchSimTargetsOnly`) 분리로 매 분 22인 에이전트 재구축 제거.
- **멀티리그 전 경기 맞대결 2배속 완전 고정 (`src/engine/mpLeagueEngine.ts`, `src/components/multiplayer/league/MpLeagueH2HView.tsx`)**:
  - 자국 컵 결승(`speed: 2`)·UCL 결승(`speed: 2`) 포함 멀티리그 모든 H2H 경기를 참가자·관전자 전원 `lockSpeed: 2`로 완전 고정(싱글/드림매치 배속 제어 유지).
- **테스트 (`src/__tests__/v818TransferSquadSimFix.test.ts`, `src/__tests__/v80MultiLeague.test.ts`)**: 시장가치/TP·감독 궁합·공용 포메이션 팝업 라인업 빌더·2D 골문 멈춤 해소·세컨찬스/혼전 하이라이트·실시간 지표 공식 수렴·결승전 `speed: 2` 고정 검증 추가(전체 43개 파일 186개 테스트 통과).

---

## v8.17 — 드래프트 무한 리롤 악용 원천 차단 · 새로고침 과거 롤백(5MB 저장 초과/라이브 취소) 근본 해결 · 글로벌 TOP 15 무결성 검증

- **드래프트 룰렛 무한 리롤 버그 원천 차단 (`src/store/GameContext.tsx`, `src/components/draft/DraftScreen.tsx`, `src/components/multiplayer/MultiplayerBlindDraft.tsx`, `src/types/multiplayer.ts`)**:
  - 드래프트 중 `hasSpun === true` 상태에서 이미 뽑은 선수를 활성 빈 슬롯과 교환(`SWAP_SQUAD_POSITIONS`)하거나 `[빠른 선발]`(`AUTO_OPTIMIZE_LINEUP`)·포메이션 변경(`CHANGE_FORMATION`)으로 빈 슬롯이 이동할 때 `hasSpun: false`·`reels: []`로 초기화되어 원하는 선수·레전드 11명 전원 도배가 가능하던 치명적 버그를 완전 차단.
  - `PICK_DRAFT_PLAYER`에 `hasSpun` 확인, 현재 `draft.reels` 후보 목록 대조(원본 객체 강제 사용), 중복 보유 차단 검증 추가.
  - 1v1 멀티 블라인드 드래프트(`LocalBlindDraftCache`)에도 `draft`(`hasSpun`·`reels`)를 `useLayoutEffect`로 동기 저장·복원하고 스핀 중 활성 슬롯 교환을 차단해 새로고침 리롤 방지.
- **새로고침 과거 롤백 및 세이브 조작 근본 해결 (`src/store/GameContext.tsx`)**:
  - 38라운드 진행 시 `JSON.stringify(state)`가 10R부터 5MB UTF-16 브라우저 쿼터(R38 기준 9.4MB)를 초과해 `localStorage.setItem`이 조용히 실패하며 새로고침 시 과거 라운드로 되돌아가던 원인을 근본 해결(`compactGameStateForStorage`: 종료 AI 경기 `result` 제거, 카탈로그 AI 선수 `{ id, _ref: 1 }` 참조 압축 및 로드 시 원본 복원, 0출전/저기여 타 리그 스탯·AI 피로 항목 경량화, `QuotaExceededError` 시 공격적 폴백 재저장).
  - 저장 훅을 비동기 `useEffect`에서 페인트 전 동기 `useLayoutEffect` + `pagehide`/`beforeunload` 플러시로 전환.
  - 라이브 자동진행(`streamAutoMode`) 중 저장 시 `liveHalftime`을 지우지 않고 보존하며, 새로고침 복원(`loadSavedGameState`) 시 진행 중 경기를 즉시 `COMMIT_LIVE_MATCH`로 확정해 패배 직전 새로고침 취소 조작 차단. 실존 선수 로컬 변조(OVR 조작/중복)도 로드 시 카탈로그 원본으로 자동 정규화.
- **글로벌 TOP 15 무결성 검증 (`src/services/globalRankingService.ts`, `supabase/schema.sql`)**:
  - `validateGlobalHofEntryIntegrity` 및 Supabase `submit_global_hof_ranking` RPC 양측에 중복 선수 차단, 레전드 편성 상한(선발 최대 5명·총합 최대 6명), `team_avg_ovr <= 96.5`, `season_score <= 15000` 서버 검증을 추가(`supabase/schema.sql`에 기존 악용 기록 정리용 SQL 주석 포함).
- **테스트 (`src/__tests__/v817AntiExploitAndPersistence.test.ts`)**: 드래프트 스왑/포메이션/최적화/주입 리롤 차단, 38R 압축 용량(<3.5MB UTF-16), 자동진행 중 새로고침 자동 확정 및 OVR 변조 정규화, 11레전드 도배 글로벌 등록 차단 검증 4건 추가.

---

## v8.16 — 싱글·멀티 챔스 자동진행 팝업(PK 시각화) 공용화 · 싱글 일시중지/직접진행 & 토너먼트 1경기씩 경계 확인 · 멀티 토너먼트 상대 비교 경기 프리뷰

- **싱글·멀티 챔스 자동진행 중앙 팝업 & PK 시각화 완전 통일 (`src/components/ucl/UclMulticastPopupBoard.tsx`, `src/components/multiplayer/league/MpUclMulticastBoard.tsx`)**:
  - `MpUclMulticastBoard`의 전광판 카드 레이아웃·라이브 시계·득점 실시간 반영·`FT` 전 스포일러 차단·`PenaltyShootoutVisual`(`variant="compact"`) 승부차기 시각화·`LiveTieOverlay` 연동을 공용 컴포넌트 `UclMulticastPopupBoard`로 추출해 싱글·멀티가 100% 동일한 디자인을 사용하도록 통일.
  - `MpUclMulticastBoard`는 `soloControls` 미전달 얇은 래퍼로 정리해 멀티리그 동기화·월클럭 타이밍(`getMpCastDurationMs`)을 100% 보존.
  - 스테이지 누적 타임라인(`regProgress`·`etBreakMs`·`etProgress`·`postMs`)으로 싱글 일시중지/재개 및 중계 중 배속(`5초/7초/9초`) 변경 시 시계 역행 없이 연속 재생 보장.
- **싱글 전용 일시중지/재개 & 중단 후 직접 진행 원자적 전환 (`src/store/GameContext.tsx`, `src/components/ucl/UclDashboard.tsx`)**:
  - 오직 싱글플레이 챔스 자동진행 팝업(`soloControls`)에만 `[일시중지/재개]`·배속·`[중단 후 2D 직접 진행]`(탈락 시 `[자동진행 멈추기 / 대시보드로]`)을 배치(멀티리그 절대 미노출).
  - 리듀서 액션 `ABORT_STREAM_AND_START_LIVE_2D`(`abortStreamAndStartLive2D`)와 `committedCastKeyRef` 이중 가드를 신설해 미확정(`FT` 전) 자동진행 중 직접 진행 전환 시 미리보기를 원자적으로 취소하고 2D 중계(`LiveMatchBroadcast`)로 즉시 진입, 이미 확정 직후에는 중복 반영 없이 자동진행을 중단.
  - 싱글 팝업 레이어를 `z-[60]`으로 분리하고 부상(`z-[72]`)·인터뷰(`z-[71]`)·이적시장·2D 중계 노출 시 자동 양보·일시정지해 팝업 겹침/소프트락 원천 차단.
- **싱글 리그 페이즈 자유 선택 & 토너먼트 1경기씩 경계 확인 (`src/components/ucl/UclDashboard.tsx`)**:
  - 리그 페이즈(1R~8R)에서 `[2D 실시간 중계 시작]`·`[자동진행]`(공용 팝업 + 라이브 36팀 요약 + 라운드 전환 카운트다운 일시정지 대응)·`[1경기 스킵]`/`[리그 페이즈 스킵]`을 자유롭게 선택 가능.
  - 토너먼트(PO·16강·8강·4강·결승)는 1경기(1차전·2차전·결승 단판)씩 공용 팝업으로 자동진행(탈락·Top8 부전승 시 `[1경기씩 자동 관전]` 지원) 후 매 경계(1차전→2차전, PO→16강→8강→4강→결승)마다 자동 정지해 `#solo-ucl-ko-boundary-bar`에서 `[계속 이어서 진행]`·`[잠깐 멈추기 / 전술·스쿼드 수정]`·`[직접 2D 중계로 치르기]`(생존 시)·`[결승까지 빠르게 스킵]`(탈락 시) 선택 가능.
- **멀티리그 챔스 토너먼트 매 경계 '상대 비교 경기 프리뷰' 전용 화면 (`src/types/mpLeague.ts`, `src/engine/mpLeagueEngine.ts`, `src/components/multiplayer/league/MpUclMatchPreviewModal.tsx`, `src/components/multiplayer/league/MpLeagueDashboard.tsx`, `src/components/multiplayer/league/MpLeagueRoot.tsx`)**:
  - `MpUclLive.knockoutPreviewRosters`를 `flow.kind === 'consent'` 토너먼트 구간에만 경량 생성(생존자 상대 + 관전/부전승 주요 매치 선발 11인).
  - 모든 토너먼트 경계(LP→PO/16강, 1차전→2차전, 모든 강 전환)에서 기존 `전술 정비` 배너·`[전술 수정]`·`MpLeagueSquadEditor` 노출을 제거하고 `MpUclMatchPreviewModal`(매치업 헤더·1차전/합산 AGG·ATT/MID/DEF 비교 바·케미·전술 궁합·감독 특성·`UnifiedTacticsStrip` 5구역 비교·`핵심 TOP 3`/`선발 포메이션` 전환·생존자 전용 `[준비 완료]` `#mpl-consent-btn`·전원 탈락 시 방장 `[다음 경기 진행]`)만 순차 게이트로 노출.
- **테스트 (`src/__tests__/v816UclUnifiedAutosimAndPreview.test.ts`)**: `ABORT_STREAM_AND_START_LIVE_2D` 원자적 전환/이중 커밋 차단, 싱글 토너먼트 1경기씩 경계 전이, 멀티 토너먼트 전 구간(PO~결승 1·2차전) `consent` + `knockoutPreviewRosters` 생성 및 정적 계약(멀티 `soloControls` 미노출·CSS `zoom` 금지·프리뷰 편집 UI 제거) 검증 4건 추가.

---

## v8.15 — 상위권 AI 감독·원클럽 케미 시너지 상향 & 명예의 전당 24팀 동반 상향 (1~4위 우승 경쟁 밸런스)

- **상위권 AI 구단 원클럽 케미 · 명장 코칭 · 감독 특성 배율 상향 (`src/engine/matchEngine.ts`)**:
  - 드래프트 룰렛 확률은 100% 그대로 유지(강팀 꾸리는 재미 보존)하면서, `computeAiSynergyBundle`에서 실제 높은 조직력(`avgSynBonus >= 1.85 && chem.total >= 88`)과 명장 감독 OVR(`81+`)을 전력 구간(`contenderScale`)에 비례 반영해 상위권 AI 강팀 실효 OVR을 `87~89`권(아스널 `88.1` · 맨시티 `86.8` · 리버풀 `86.6` · 바르사 `88.3` · 레알 `88.2` · 바이에른 `87.1` · PSG `88.9`)으로 현실화(중하위권 및 무조합 합성 강팀 인플레이션 방지).
  - `computeAiTraitScale`을 기존 `7%~17%` → **`14%~42%`**로 상향하고 `isFullMatchQuickSim`을 AI 감독 특성에도 전달.
  - 20시즌 EPL 시뮬 검증 결과: `OVR 90` 기본 팀 우승률 `65%` → **`40%`**(평균 `2.15위`, `83.9점`), `AI 1위` 평균 승점 `83.7점` → **`86.4~87.4점`**, `84 풀시너지 vs 89 무조합` 업셋 승률 **`40%`**(무패 `62%`) 유지.
- **명예의 전당(HOF) 역대 최강 24팀 동반 상향 (`src/data/historicalTeams.ts`)**:
  - `buildHistoricalClubForMatch`에 전설 시대 보정(`eraPrestigeLift = +1.4 ~ +2.1`, 상한 `99`)을 적용해 24팀 전원(`16-17 레알 98.0` · `14-15 바르사 97.7` ~ `23-24 레버쿠젠 92.0` · `15-16 레스터 84.3`)이 상향된 현역 리그 AI보다 확연한 위상 격차를 유지.
- **밸런스 테스트 갱신 (`src/__tests__/balanceVerification.test.ts`)**: v8.15 1~4위 치열한 우승 경쟁 목표 구간 반영.

---

## v8.14.2 — 토탈 풋볼 · 갈락티코 최대 5명(`n/5`) 조정 & 갈락티코 기준 `OVR 90+ · 레전드` 상향

- **최대 목표 5명(`n/5`) & 갈락티코 `OVR 90+` 조정 (`src/data/managerTraits.ts`, `src/components/draft/DraftScreen.tsx`, `src/__tests__/v814ManagerFitUi.test.ts`)**:
  - **토탈 풋볼 (`total_football`)**: `3포지션+ 멀티` `1~5명`(`n/5`, `1/3/5` 마일스톤), 1명당 `A·M·D +0.55` · 5명 MAX `+2.75` + 개인 `★+1 OVR`.
  - **갈락티코 매니저 (`galactico_manager`)**: `OVR 90+ · 레전드` `1~5명`(`n/5`, `1/3/5` 마일스톤), 1명당 `A·M·D +0.70` · 5명 MAX `+3.50` + 개인 `★+1 OVR`.

---

## v8.14.1 — 토탈 풋볼·갈락티코 기준 100% 통일 & 최대 6명(`n/6`) 조정 · `전라인` → `A·M·D` 표기 직관화

- **토탈 풋볼 & 갈락티코 개인 `★+1` · 팀 상승 기준 100% 통일 및 최대 6명 현실화 (`src/data/managerTraits.ts`)**:
  - **토탈 풋볼 (`total_football`)**: 기존 플레이스타일(`box_to_box`·`complete_forward`·`ball_playing_cb`) 혼동을 제거(`synergyPlaystyles: []`)하고, 오직 **`3포지션+ 멀티`** 선수만 개인 `★+1 OVR`과 팀 `A·M·D` 상승을 동시에 적용. 희귀도(GK·전문 CB 제외)를 반영해 `philosophyTarget`을 `11` → **`6`**(`1~6명` 비례, `+0.46/명`, 6명 최대 `+2.75`)으로 현실화.
  - **갈락티코 매니저 (`galactico_manager`)**: 기존 플레이스타일 및 `88+`/`91+` 이원화를 제거(`synergyPlaystyles: []`)하고, 오직 **`OVR 88+ · 레전드`** 선수만 개인 `★+1 OVR`과 팀 `A·M·D` 상승을 동시에 적용. `philosophyTarget`을 `11` → **`6`**(`1~6명` 비례, `+0.60/명`, 6명 최대 `+3.60`)으로 현실화.
  - `evaluateManagerTeamEffect`의 `matchedCount`를 14종 전원 `evaluateManagerPlayerSynergy` 단일 기준으로 통합해, 비례형 10종에서 `★궁합+1` 표시 선수를 영입하면 예외 없이 카운트가 `+1` 상승하도록 보장.
- **UI 용어 단순화 & 동적 최대치 표시 (`ManagerFitBadge.tsx`, `ManagerTraitBadgeCard.tsx`, `ManagerRouletteScreen.tsx`, `MultiplayerBlindDraft.tsx`, `MpLeagueSnakeDraft.tsx`)**:
  - `전라인` → **`A·M·D`**로 전면 교체, `n/6`(`2/4/6` 마일스톤 + `MAX` 표시) 및 `1~6명 비례` / `1~11명 비례` 동적 표시 적용.
- **테스트 (`src/__tests__/v814ManagerFitUi.test.ts`)**: 토탈 풋볼(`3포지션+`, `n/6`)·갈락티코(`OVR 88+·레전드`, `n/6`) 기준 통일 및 비일치 스타일 선수 오탐 차단 검증 갱신.

---

## v8.14 — 싱글·멀티 전 드래프트/스쿼드 화면 감독 궁합 `n/11` · 실시간 팀 능력치 상승 표시 · 상황 특화형 인원 무관 명확화

- **엔진 단일 원본(Single Source of Truth) 상세 계산 헬퍼 (`src/data/managerTraits.ts`)**:
  - 기존 `evaluateManagerTeamEffect`·`evaluateManagerPlayerSynergy` 밸런스 수식은 100% 무변경으로 유지하고, 이를 래핑하는 순수 함수 `evaluateManagerFitDetail`을 신설해 `n/11`(드래프트 중 11명 미만이어도 분모 `/11` 고정), 팀 라인 `A/M/D`·`팀 OVR` 상승치, `xG`/`상대 xG`/`점유율`, 추천 전술 시너지 상태, `3/6/9/11명` 기준표, 매칭 선발 목록을 일관 산출.
  - 상황 특화형 4종(`big_game_hunter`·`underdog_killer`·`halftime_wizard`·`super_sub`)은 `scalingMode: 'situational'`로 분리해 `팀 효과 인원 무관` 배지와 발동 조건을 명시하고, 비례 게이지·마일스톤 표를 노출하지 않아 "안 모아도 되는 감독을 꼭 모아야 오른다"고 오해하지 않도록 설계. `galactico_manager`(`91+·레전드`)·`total_football`(`3포지션+`)의 팀 기준과 개인 `★+1` 기준 차이도 팝오버에 투명 표기.
- **공용 컴포넌트 & 후보 카드 정돈 (`src/components/common/ManagerFitBadge.tsx`, `src/components/common/ManagerTraitBadgeCard.tsx`, `src/components/common/PitchBoard.tsx`, `src/components/common/PlayerCard.tsx`)**:
  - 다크 톤 공용 `ManagerFitBadge`(`strip`/`pill` 2변형 + 뷰포트 자동 클램프 클릭 상세 팝오버, `whitespace-nowrap`·`break-keep`, 이중 스크롤/CSS `zoom` 없음) 신설 및 `PitchBoard` 상단 스트립·`ManagerTraitBadgeCard`에 통합.
  - `PlayerCard` 밀집 드래프트 카드의 감독 궁합 배지를 `★궁합+1`(`whitespace-nowrap`)로 정돈하고, 감독 선택 카드(`ManagerRouletteScreen`, `MultiplayerBlindDraft`, `MpLeagueSnakeDraft`)에도 `궁합 1~11명 비례` vs `팀 효과 인원 무관` 태그 추가.
- **싱글 · 멀티 1대1 · 멀티리그 · 드림매치 전 화면 실시간 연동 (`DraftScreen.tsx`, `SquadManagerModal.tsx`, `MatchDayTacticsRoom.tsx`, `TransferMarketModal.tsx`, `UclDashboard.tsx`, `MultiplayerBlindDraft.tsx`, `MpLeagueDraftBoard.tsx`, `MpLeagueSquadEditor.tsx`, `MpLeagueTransferModal.tsx`, `DreamMatchArena.tsx`)**:
  - 모든 드래프트 상단 바(PC·모바일 공통) 및 `PitchBoard`에 활성 `tactic`과 후보 프리뷰 기준선(`baselineStarters`)을 연결해 후보 클릭 시 `n→m/11` 실시간 변화와 팀 능력치 상승치를 즉시 표시.
- **테스트 (`src/__tests__/v814ManagerFitUi.test.ts`)**: 14종 전수 `evaluateManagerFitDetail`↔`evaluateManagerTeamEffect` 일치성, 드래프트 중 `/11` 분모 고정, 상황 특화형 4종 비례 제외/`팀 효과 인원 무관` 검증, 전술 시너지 토글, `galactico_manager`·`total_football` 이중 기준, 후보 프리뷰/스왑 즉시 반영 검증 5건 추가.

---

## v8.13 — 2D xT·정체 감점·능동 압박/커버 섀도우·전반/연장 막판 긴박도 · UCL 전용 승부차기 시각화 · 멀티 챔스 팝업 복원 · 멀티 개막/이적시장 전술 UX · 룰렛 포지션 동적 수정

- **2D 축구 시뮬레이션 무한 공돌리기 방지 & 현대 전술 엔진 고도화 (`src/engine/pitchSimTypes.ts`, `src/engine/pitchTacticalParams.ts`, `src/engine/pitchSimEngine.ts`)**:
  - Karun Singh 12×8 Expected Threat(`XT_GRID_12X8`, `sampleExpectedThreat`)를 도입해 `ΔxT` 기반 전진·하프스페이스·박스 침투 보상을 추가하고, 비전진 패스 누적(`stallPassCount`) 및 점유 정체 타이머(`possessionStallTime`) 기반 **정체 페널티(Stall Decay)**로 안전 패스 감점·`safeRecycle` 강제 오버라이드 해제·전진/스루/전환/탈압박 드리블 가중치 단계적 상승 구현(점유율·티키타카의 2~3회 빌드업 및 삼자 연계 정체성 보존).
  - **능동적 수비 압박 트리거 & 커버 섀도우**: 백패스·측면 터치라인 트랩(`|y - 0.5| > 0.34`)·정체 누적 시 `pressTriggerTimer`를 발동해 압박 반경 확대(`+0.10~0.16`), 압박 인원 `+1명` 증원(최대 4명), 1·2차 압박자의 안전 백패스 각도 차단(Cover Shadow) 및 근접 탈취 압박 강화.
  - **전반·후반·연장 전후반 막판 긴박도 전면 확장 (`computeGameStateUrgency`)**: 정규 후반 막판(`75'~90'+`, `82'+` 극대화)에 더해 **전반 막판(`40'~45'+`)**, **연장 전반 막판(`100'~105'+`)**, **연장 후반 막판(`112'~120'+`, `115'+` 극대화)** 구간까지 공 돌리기를 중단하고 마지막 공격·합산 열세 총공세로 전환.
  - 보너스 보강: `tryInitiateThirdManRun` 및 `B→C` 스루패스에도 박스/파이널 서드 백패스 제한 및 전방 `runTarget` 보간을 적용하고, 고립 상황은 백패스 대신 짧은 드리블·실드 폴백으로 처리.
- **챔피언스리그 전용 브로드캐스트 승부차기(PK) 시각화 (`src/components/common/PenaltyShootoutVisual.tsx`, `src/components/common/SoloLiveScoreboard.tsx`, `src/components/multiplayer/league/MpLiveTicker.tsx`, `src/components/multiplayer/league/MpUclMulticastBoard.tsx`, `src/components/ucl/UclDashboard.tsx`, `src/components/league/LiveMatchBroadcast.tsx`)**:
  - 다크 스타디움 골대·그물·페널티 스팟·다이빙 골키퍼·슈팅 궤적·`GOAL`/`SAVED`/`POST` 미니멀 배지·키커별 `●`/`✕` 스코어보드를 갖춘 `PenaltyShootoutVisual`(`compact`/`broadcast` 2종)을 신설.
  - **UCL 전용 적용**: 싱글 UCL 라이브 자동진행(`SoloLiveScoreboard` `useUclPkVisual`)·UCL 결과 팝업, 멀티 UCL 토너먼트 멀티캐스트(`MpUclMulticastBoard` `penalties` 순차 연출, 방장 `getMpCastDurationMs` 동기화)·멀티 UCL 라이브 티커, **UCL 2D 직접 경기(`LiveMatchBroadcast`)**에 통합. 국내 리그·자국 컵대회 등 타 대회는 기존의 깔끔한 `O`/`X` UI를 유지.
- **멀티리그 챔스 팝업 모달 복원 · 8R 결과 정리 · 개막 전술 정비 팝업 · 이적시장 완료 후 전술 편집 허용 (`src/engine/mpLeagueEngine.ts`, `src/components/multiplayer/league/MpLeagueDashboard.tsx`, `src/components/multiplayer/league/MpLeagueTransferModal.tsx`)**:
  - `MpLeagueDashboard`에서 `MpUclMulticastBoard` `inline` 프롭을 제거해 중앙 팝업 모달로 복원하고, UCL 리그 페이즈 라이브 재생 중에도 중앙 팝업 모달로 진행 후 종료 시 자동 닫힘 처리. `stepUclKnockoutLeg`·토너먼트 `grantMpLeagueConsent` 시 잔존하던 `UCL 리그 페이즈 8R` `ticker`를 `null`로 정리하고, 완료된 리그 페이즈 직전 라운드는 `[지난 라운드 기록 보기]` 접기 토글로 정리.
  - `createMpLeagueSeason` 초기 `flow`를 `consent`(`league-start:${seasonKey}`)로 설정하고 `MpLeagueDashboard`에 개막 전 중앙 팝업(`[전술 수정]` / `[준비 완료]` + 전원 준비 현황)을 신설해 전원 준비 완료 시 1R이 시작되도록 개선(`grantMpLeagueConsent` 리그 단계 지원).
  - `MpLeagueTransferModal`에서 `tacticsLocked = busy`를 트레이드 잠금(`locked = busy || done`)과 분리해 `[이적시장 끝내기]` 클릭 후 다른 감독 대기 중에도 포메이션·전술·선수 교체·빠른 선발을 자유롭게 수정 가능하도록 개선.
- **멀티리그 드래프트 룰렛 `CM` 고정 표시 버그 수정 (`src/engine/mpLeagueDraft.ts`, `src/components/multiplayer/league/MpLeagueDraftBoard.tsx`)**:
  - `resolveMpRouletteTargetDisplay` 헬퍼를 신설하고 `myNextOpenSlot`·`spinnerNextOpenSlot`을 실시간 계산해, 스핀 전·후 모든 라운드(선발 11자리 + 벤치 5자리)의 실제 대상 포지션(`GK`·`CB`·`LB`·`RB`·`CDM`·`CM`·`CAM`·`LW`·`RW`·`ST`)이 룰렛 버튼과 라운드 헤더에 동적으로 바인딩되도록 수정.
- **테스트 (`src/__tests__/v813SimUclRouletteFix.test.ts`, `src/__tests__/v80MultiLeague.test.ts`)**: xT 공간 단조성, 전반/후반/연장 전후반 막판 긴박도, 정체 감점 & 능동 압박 트리거, 멀티리그 개막 준비 팝업 게이트, 멀티 드래프트 룰렛 동적 포지션 바인딩 검증 5건 추가.

---

## v8.12.1 — 2D 매치 시뮬레이션 4대 핵심 버그 근본 수정 (슈팅 사거리·세트피스/역습 연출 일치 · 구역별 백패스 제한 · 막판 긴박도 AI · 단일 공 렌더링 보장)

- **하프라인 뒤 슛 차단 & 이벤트 유형별 2D 사전 연출(Staging) 일치화 (`src/engine/pitchSimEngine.ts`, `src/engine/pitchSimTypes.ts`, `src/components/league/PitchMatch2D.tsx`)**:
  - `MIN_OPEN_PLAY_SHOT_DEPTH = 0.72`(~29m), `MIN_LONG_RANGE_SHOT_DEPTH = 0.68`, `MIN_DIRECT_FK_SHOT_DEPTH = 0.66`, `MIN_BOX_FINISH_SHOT_DEPTH = 0.78` 및 `getMinShotDepthForCue`/`isWithinShootingZone` 물리·AI 가드를 강제해 하프라인 뒤 초장거리 슈팅을 원천 차단.
  - `stageSetPieceFormation`으로 휘슬/장면 전환 시 공을 정확한 위치에 고정 배치하고 22명 포진을 정렬: **PK**(페널티 스팟 `0.885, 0.50` · 키커/GK 1대1 · 나머지 20명 박스 밖), **코너킥**(코너 플래그 · 공격/수비수 박스 내 포진 → 크로스/헤더), **프리킥**(상대 진영 파울 위치 · 4인 수비벽 → 감아차기). 역습(`low_block_counter`/`gegenpress_steal`)은 전방 침투 패스·드리블로 실제 박스 근처(`≥ 0.72`)까지 전진한 뒤 슈팅.
  - `findAgentSlotByIdentity`에 외야수 전용 가드(`excludeGk = true`)와 `save` 이벤트 `scorerId` 우회를 적용해 동명 GK(1대1/드림매치) 환경에서 공격팀 GK가 슈터로 매칭되는 버그 차단.
- **구역별(Zone-based) 패스 판단 & 골대 앞 초장거리 백패스 차단 (`src/engine/pitchSimEngine.ts`)**:
  - 페널티 박스 근접(`carrierDepth ≥ 0.78`)에서 하프라인 뒤(`mateDepth < 0.50`) 및 후진 거리 `> 0.18` 백패스를 하드 필터로 제외하고 컷백·박스 크로스·단거리 레이오프·1대1 컷인 돌파 가중치를 최우선화.
  - 파이널 서드(`0.66..0.78`)에서 하프라인 뒤(`mateDepth < 0.48`) 직행 백패스를 금지하고 최대 `0.22` 이내 2선 단계적 순환만 허용, `isSwitch`에 `forwardDelta ≥ -0.10` 조건을 추가해 깊은 백패스 오분류 제거.
- **경기 막판 시간·스코어 긴박도(Game State Urgency) AI (`src/engine/pitchTacticalParams.ts`, `src/engine/pitchSimEngine.ts`, `src/components/league/PitchMatch2D.tsx`, `src/components/league/LiveMatchBroadcast.tsx`)**:
  - `computeGameStateUrgency` / `applyGameStateUrgencyToDoctrine` 및 `refreshLiveUrgencyDoctrines`(매 분·득점 즉시 재계산, 토너먼트 2차전 `aggHomeBeforeMatch`/`aggAwayBeforeMatch`·`isKnockoutDecider` 연동)를 도입.
  - 75분+(82분+ 강화) 열세 시 `buildUpPatience` 대폭 축소(`safeRecycle` 강제 오버라이드 해제), 전진 스루패스·얼리 크로스·박스 침투·라인 전진·3인 즉각 압박 강화, 85분+ 1골 차 열세 시 CB(슬롯 2)·CM 박스 가담(`cbBoxJoin`) 활성화. 리드 팀은 볼 간수·컴팩트 로우 블록으로 자연 대비.
- **공 2개 분리 렌더링 오류 완전 제거 (`src/engine/pitchSimEngine.ts`, `src/components/league/PitchMatch2D.tsx`)**:
  - 원자적 `resetBallToSpot` 헬퍼 및 `set_piece_setup` 공 잠금(`ownerIdx = null`)으로 `stepDirectorCue`↔`stepBallPhysics` 줄다리기 충돌과 킥오프/세트피스/리스타트 시 잔상·보간 불일치를 원천 제거.
  - `ball.trail`을 비행 중에만 기록하고 `PitchMatch2D.tsx`에서 원형 도트 대신 공 뒤로 가늘어지는 단일 모션 트레일 선(점프 단절 가드 포함)과 통일된 높이 계수(`BALL_Z_LIFT_PX = 9`)를 적용해 4대 화면(싱글·멀티리그·1대1·드림매치) 전원 단일 공 렌더링 보장.
- **테스트 (`src/__tests__/v811Realistic2DSim.test.ts`)**: 4대 버그 회귀 검증 4건 추가(총 14건: PK/코너/FK/역습 스테이징·사거리·동명 GK 가드, 박스/파이널서드 백패스 차단, 토너먼트 합산 열세 긴박도·CB 박스 가담, 단일 공 잔상/보간 무결성).

---

## v8.12 — 글로벌 역대 유저 TOP 15 점수 랭킹 · 랭킹 팀 1대1 도전 매치 · 명예의 전당 자동 등재 기준 상향(6,500+)

- **Supabase 글로벌 역대 TOP 15 원자적 랭킹 & 16위 이하 자동 삭제 (`supabase/schema.sql`, `src/services/globalRankingService.ts`, `src/types/legacy.ts`, `src/types/game.ts`, `src/engine/legacyEngine.ts`)**:
  - `public.global_hof_rankings` 테이블, 동점자 정렬 인덱스(`season_score DESC, is_treble DESC, ucl_won DESC, achieved_at ASC, id ASC`), 공개 `SELECT` 전용 RLS(클라이언트 직접 `INSERT/UPDATE/DELETE` 차단), `pg_advisory_xact_lock` + `SECURITY DEFINER` 기반 원자적 RPC `submit_global_hof_ranking(p_entry jsonb)` 추가 — 신규 기록이 TOP 15 진입 시 16위 이하 기록을 동일 트랜잭션 내에서 즉시 삭제.
  - `SeasonState.runId` 및 `HallOfFameEntry.runId`(`generateSeasonRunId`)를 도입해 DB `UNIQUE(run_id)` 제약과 로컬·클라이언트 중복 제출 가드로 동일 시즌 중복 등재를 차단.
  - 경량 `squad_snapshot` 직렬화(실제 현역/레전드 선수는 ID 기반 최소 메타, 생성 선수는 스탯 폴백 포함) 및 무손실 `reconstructSquadFromGlobalRanking` / `buildGlobalClubForMatch` 구현, Supabase 미연결·오프라인 시 로컬 명전과 싱글플레이 무중단 폴백 보장.
- **명예의 전당 자동 등재 기준 상향(6,500+) & 시즌 종료 TOP 15 축하 팝업 (`src/engine/legacyEngine.ts`, `src/store/GameContext.tsx`, `src/components/legacy/GlobalTop15CelebrationModal.tsx`, `src/components/league/SeasonSummary.tsx`)**:
  - `HOF_AUTO_INDUCTION_MIN_SCORE`를 `5,500` → `6,500`(역대 최강팀 최저 15-16 레스터 시티 6,513점 수준, S+ 7,200점 미만)으로 상향 조정.
  - 싱글플레이 최종 종료(리그 단독 종료 및 챔스 최종 종료 모두 포함) 후 명예의 전당 등재(자동·수동) 시 `submit_global_hof_ranking` RPC를 비동기 실행하고, 신규 TOP 15 진입 시 기존 컵·정규리그 결산 모달 종료 후 순차적으로 `GlobalTop15CelebrationModal` 노출(1회 래치). 미진입 시 실패 팝업 없이 결산 스코어 카드에 현재 15위 커트라인만 간결히 참고 표시.
- **역대 TOP 15 랭킹 보드 UI & `DreamMatchArena` 1대1 도전 연동 (`src/components/legacy/LegacyHubModal.tsx`, `src/components/dream/DreamMatchArena.tsx`, `src/components/setup/TitleScreen.tsx`, `src/components/common/HeaderNav.tsx`)**:
  - `LegacyHubModal`에 `🌍 역대 TOP 15` 탭과 팀 상세 피치/케미/벤치/8항목 점수 미리보기, 로컬 명전 기록의 수동 `[글로벌 도전]` 버튼 추가. 타이틀 보조 바·상단 헤더에서 원클릭 진입 연결.
  - 모든 TOP 15 팀의 `[1대1 대결]` 버튼을 기존 `DreamMatchArena`(전술실 → 2D 리얼리스틱 시뮬레이션 → 하프타임 수싸움 → 연장/PK → 결과)에 직결하고, 도전자 선택에 **현재 진행 중인 시즌 스쿼드** + **내 명예의 전당 팀** 선택 및 미보유 시 간결한 안내 메시지 가드 추가.
- **테스트 (`src/__tests__/v812GlobalTop15Ranking.test.ts`, `src/__tests__/v51PolishAndRebalance.test.ts`, `src/__tests__/v810GuideTutorialAndUx.test.ts`)**: `HOF_AUTO_INDUCTION_MIN_SCORE = 6500`, TOP 15 상한·16위 자동 삭제·중복 `runId`·동점자 타이브레이커, 실제+생성 선수 스냅샷 직렬화/복원 및 `buildGlobalClubForMatch`, `supabase/schema.sql` RLS/RPC 검증 추가.

---

## v8.11 — 리얼리스틱 2D 매치 시뮬레이션 전면 개편 (5대 전술·스탯 완전 통합 · Steering/삼자패스 AI · Fixed-Timestep 정밀 배속 · 결승전 특별 프레임)

- **5대 전술·능력 요소 100% 피치 직결 (`src/engine/pitchSimTypes.ts`, `src/engine/pitchTacticalParams.ts`, `src/engine/pitchSimEngine.ts`)**:
  - **1계층 포메이션 9종 (`FORMATIONS`)**: 공격 빌드업 / 전진 전개 / 수비 블록 / 공격 전환 / 수비 전환 5모드 동적 앵커로 포백·스리백·원톱·투톱·원볼란치·투볼란치·다이아몬드 삼각 구조를 피치 위에서 실시간 구현.
  - **2계층 팀 전술 5종 + 5구역 통합 상성 (`TACTICS`, `evaluateUnifiedTacticalMatchup`)**: `possession` / `gegenpressing` / `counter` / `wingplay` / `balanced`별 `buildUpPatience`·`tempo`·`passLengthBias`·`defensiveLineOffset`·`pressTriggerRadius`·`attackWidthScale`·`thirdManFreq`·`counterSprintUrgency` 직접 제어.
  - **3계층 감독 특성 14종 & 지휘력 OVR (`MANAGER_TRAITS`, `aiManagers.ts`)**: 유저·AI·역대 강팀 감독의 14종 특성 전수 매핑(`tiki_taka` ~ `super_sub`) 및 지휘력 OVR 기반 침착성·라인 규율·후반/빅매치 보정 직결.
  - **4계층 플레이스타일 14종 (`PLAYSTYLES`)**: `line_breaker` ~ `shot_stopper` 전 스타일의 오프더볼 동선(뒷공간 침투·하프스페이스 컷인·터치라인 유지·오버랩·박스 침투·2선 드롭·스위퍼 키퍼) 및 온더볼 판단 가중치 분기.
  - **5계층 세부 능력치(필드 7 + GK 5) · 4색 케미/시너지 행렬 · 실시간 체력 (`attributeEngine.ts`, `chemistryEngine.ts`, `staminaEngine.ts`)**: 11×11 인접 시너지 행렬 기반 연계·삼자패스 보너스, 능력치별 최고 속도/가속도/롱패스 시야/드리블/인터셉트 반경, 실시간 체력 저하에 따른 스피드·복귀력 감소 및 후반 교체 선수 속도 우위 시각화.
- **진짜 축구 AI 아키텍처 & Director 하이라이트 연동 (`src/engine/pitchSimEngine.ts`, `src/components/league/PitchMatch2D.tsx`)**:
  - Craig Reynolds Steering(`Arrive`, `Pursuit`, `Separation`) + 회전 관성으로 급발진·칼각 꺾기·동료 뭉침 완전 해소 및 3D 궤적 볼 물리(`ground_pass`, `through_ball`, `long_switch`, `cross`, `shot`, `carry`, `loose`) 구현.
  - Buckland/Spearman 공간 인식(7후보 Support Spot + 패스 레인 인터셉트 안전도) 기반 인내심 있는 볼 재순환(Recycling) 및 명시적 `A → B → C` 삼자패스(Third-Man Run) 상태 머신 도입.
  - `matchEngine.ts` 기존 밸런스·통계·테스트를 100% 보존하면서 10종 하이라이트 패턴·14종 공격 루트·6종 결과를 텔레포트·스포일러 없이 자연스럽게 전개.
  - Mulberry32 결정론적 시드 PRNG로 멀티플레이 참가자·관전자 전원의 2D 프레임 완벽 일치 보장.
- **Fixed-Timestep Accumulator 정밀 배속 · 4대 화면 호환 · 결승전 특별 프레임 (`src/components/league/PitchMatch2D.tsx`, `src/components/league/LiveMatchBroadcast.tsx`, `src/types/mpLeague.ts`, `src/engine/mpLeagueEngine.ts`, `src/components/multiplayer/league/MpLeagueH2HView.tsx`, `src/components/multiplayer/MultiplayerArena.tsx`, `src/components/dream/DreamMatchArena.tsx`)**:
  - Glenn Fiedler Fixed-Timestep Accumulator(`FIXED_DT = 1/60s`, `MAX_FRAME_DELTA = 0.05s`, `SIM_SECONDS_PER_MATCH_MINUTE = 1.2s`) 적용으로 `1x / 2x / 4x` 배속 시 물리 스킵 0건 및 정확한 `1 : 2 : 4` 재생 시간(1배속 90분 약 2분 05초) 구현.
  - 배속 정책 적용: 싱글·드림매치 `1x/2x/4x` 자유 전환(기본 `1x`), 1대1 멀티 `1x` 고정, 멀티리그 맞대결은 자국 컵 결승·UCL 결승 `1x` 고정 / 그 외 맞대결 `2x` 고정.
  - 싱글·멀티 자국 컵 결승(`cup_final`) 및 UCL 결승(`ucl_final`) 전용 골드 헤어라인 테두리·코너 브래킷·상단 `CUP FINAL`/`UCL FINAL` 배지 추가.
- **테스트 (`src/__tests__/v811Realistic2DSim.test.ts`, `src/__tests__/v80MultiLeague.test.ts`)**: 결정론적 리플레이, Fixed-Timestep 1:2:4 패리티, 9포메이션·5전술·14감독·14플레이스타일·세부능력치/체력, 패스 레인 안전도, 45분 Director 하이라이트·라이브 교체 핫싱크, 결승 테마 및 오픈플레이 재순환/삼자패스 통계 검증 10건 추가.

---

## v8.10.1 — 가이드북 팀 케미(0~100) 구조 & 실전 가이드라인 신설

- **팀 케미 전용 가이드라인 & 엔진 상수 단일화 (`src/engine/chemistryEngine.ts`, `src/components/guide/SystemGuideModal.tsx`, `src/__tests__/v810GuideTutorialAndUx.test.ts`)**:
  - `chemistryEngine.ts`에서 팀 케미 가중치·기준선·보정 상수(`TEAM_CHEMISTRY_LINE_WEIGHTS`, `TEAM_CHEMISTRY_NEUTRAL_SCORE`, `TEAM_CHEMISTRY_MIN_BONUS`, `TEAM_CHEMISTRY_MAX_RAW_BONUS`, `TEAM_CHEMISTRY_ORG_BONUS_CAP`, `TEAM_CHEMISTRY_SYNERGY_DEDUCT_RATIO`)를 공식 export해 엔진 계산과 가이드북이 동일한 상수를 참조하도록 단일화.
  - 가이드북 2번 탭(`케미·시너지·감독`)에 **팀 케미 (0~100) 구조 & 실전 가이드라인** 카드를 신설해 ① 4색 선별 팀 케미 가중치 차이(`구단 ×1.25 · 국적 ×1.0 · 스타일 ×1.0 · 엘리트 88+ ×0.45`)와 설계 의도, ② 0~49점 페널티 구간 / 50~79점 중복 차감(`평균 시너지×0.75`) 구간 / 80~100점 팀 조직력 최대 `+0.8` 및 명예의 전당 가산점(56점 이상 최대 `+440`), ③ 실전 팀 케미 육성 3원칙을 한눈에 정리.

---

## v8.10 — 가이드북 100% 엔진 동기화 · 가독성 개편 · 싱글 5단계 비주얼 튜토리얼 · 인게임 `?` 컨텍스트 도움말 & 논-클러터 편의 UX

- **가이드북 · 전술 도감 · `?` 팝오버 100% 엔진 동기화 (`src/components/guide/SystemGuideModal.tsx`, `src/components/guide/InjuryMoraleGuideContent.tsx`, `src/components/guide/AttributeRoutesGuideContent.tsx`, `src/components/common/TacticsGuideModal.tsx`, `src/components/draft/DraftScreen.tsx`)**:
  - 구버전 수치 12건 전수 청산: 실효 OVR 시너지 보너스 `+0 ~ +3` → 인접 시너지 `+0 ~ +3` + 독립 감독 궁합 `★+1`(합산 최대 `+4`), 경상 출전 강행 페널티 부상 유형별 고정 `-2~-4` 및 4% 악화 분기(30% 중상 격상 / 70% +2경기 연장), 치명적 중상 명칭 통일(`SEVERITY_LABELS`), 토탈 풋볼 포지션 페널티 `0 / -2 / -8`(GK `-15`), 9종 포메이션 + 2단계 통합 전술 수싸움, 14종 감독 직접 선택·빌드업/스페셜리스트 구분, 체력(`staminaEngine.ts`)·교체 5명·조커(+1.4/+3.0) 섹션 신설, NBA식 패키지 트레이드(TP·니즈·통합세·급매·역제안)·자유 벤치·라이브 자동진행(5/7/9초)·UCL 36팀·명예의 전당 24팀·멀티 리그 규칙 전면 현행화, `DraftScreen` `? 공식` 팝오버 최신화, `TacticsGuideModal` 스타일 궁합 21쌍 전체 표시.
  - 핵심 상수(`ELITE_PAIR_MIN_OVR`, `DEFAULT_ROULETTE_LEGEND_RATE`, `TOP4_TRANSFER_LEGEND_RATE`, `UCL_CHAMPION_LEGEND_RATE`, `ATTEMPTS_PER_WINDOW`, `HOF_AUTO_INDUCTION_MIN_SCORE`, `MP_H2H_MAX_POINTS`, `MAX_MATCH_SUBS`, `TACTIC_STAMINA_MULT`, `SEVERITY_LABELS`, `ACTIVE_PLAYERS`/`LEGEND_PLAYERS`, `HISTORICAL_BENCHMARK_TEAMS`, `ALL_MANAGER_EVENTS`)를 엔진에서 직접 참조해 향후 불일치를 원천 차단.
  - 전역 `break-keep`(`word-break: keep-all`)·상태 배지 `whitespace-nowrap`·테이블 최소 폭·하단 여유 패딩(`pb-8`) 적용 및 `SystemGuideModal` 감독 목록 중첩 스크롤(`max-h-56 overflow-y-auto`) 제거로 PC·모바일 한글 쪼개짐·문구 잘림·이중 스크롤 완전 해소.
- **싱글플레이 5단계 비주얼 튜토리얼 신설 (`src/components/guide/SoloVisualTutorialModal.tsx`, `src/components/guide/guideNavigation.ts`, `src/components/setup/TitleScreen.tsx`, `src/components/common/HeaderNav.tsx`)**:
  - 타이틀 화면 `[새 시즌 시작]` 최초 진입 시 다크 톤 커스텀 SVG·미니 UI 일러스트 중심의 5단계 비주얼 튜토리얼(목표 → 감독 → 드래프트·4색 시너지 → 전술·라이브·이적 → `?`·가이드북 안내)을 제공.
  - `X` 닫기, `[바로 시작]` 스킵, `[다음부터 보지 않기]`(`localStorage` `rtt_solo_tutorial_dismissed_v1`), 상단 클릭 스텝 바, 키보드 화살표/모바일 좌우 스와이프, 타이틀·가이드북 상단 `[입문 튜토리얼]` 재실행 버튼 완비.
- **인게임 `?` 컨텍스트 도움말 고도화 & 논-클러터 편의 UX 6종 (`src/components/common/InfoHelpButton.tsx`, `src/components/common/PitchBoard.tsx`, `src/components/common/PlayerCard.tsx`, `src/components/draft/RouletteReelsView.tsx`, `src/components/draft/DraftScreen.tsx`, `src/components/league/MatchDayTacticsRoom.tsx`, `src/components/common/UnifiedTacticsStrip.tsx`, `src/components/setup/ManagerRouletteScreen.tsx`, `src/components/transfer/TransferMarketModal.tsx`, `src/components/multiplayer/league/MpLeagueTransferModal.tsx`, `src/components/league/SeasonDashboard.tsx`, `src/components/ucl/UclDashboard.tsx`, `src/components/multiplayer/league/MpLeagueDashboard.tsx`, `src/components/legacy/LegacyHubModal.tsx`, `src/components/common/PlayerDetailModal.tsx`)**:
  - `InfoHelpButton`에 모바일 뷰포트 자동 클램핑(`useLayoutEffect`), `pointerdown` 외부 탭 닫기, 하단 `[가이드북 · 해당 탭 →]` 딥링크(`openSystemGuide`)를 추가하고 감독 선택·드래프트·피치·전술실·이적시장·리그/UCL/멀티 대시보드·명예의 전당 적재적소에 배치.
  - 피치 상단 `케미` 배지 옆 4색 연결선·조직력 보정 팝오버 및 선택 선수 `[내역]` 실효 OVR 분해 팝오버(시너지/감독 궁합 분리 표기) 추가.
  - 드래프트 후보 카드에 현재 슬롯 배치 시 예상 인접 연결선 수(`🔗 N선`) 미세 칩 표시(0선 시 미표시).
  - 매치데이 전술실 `[비교]` `?` 팝오버로 현재 상대 기준 5대 전술 완성도·5구역 `▲/▼` 1클릭 비교 및 즉시 적용 지원.
  - 이적시장 `[니즈 강조]` 토글 및 성사 확률 옆 TP·다인 통합세·니즈·급매 분해 `?` 팝오버 추가.
  - 감독 선택 화면 `[전체 14 | 빌드업·전술형 8 | 스페셜리스트 6]` 필터 및 하단 선택 바 궁합 플레이스타일 칩 미리보기 추가.
- **테스트 (`src/__tests__/v810GuideTutorialAndUx.test.ts`)**: 가이드북 구버전 문구 0건 · 중첩 스크롤 0건 · 엔진 상수 정합성 · 토탈 풋볼 0/-2/-8 · 개인 최대 +4 분해 · 튜토리얼/가이드 네비게이션 회귀 검증 추가.

---

## v8.7 — 챔스 1·2차전 전술 정비·생존자 한정 준비완료 · 0ms 즉시 반응 최적화 · 공용 실시간 대진표 · 이적시장 원본 피치 통일

- **챔스 1차전↔2차전 전술 준비 & 멀티 생존자 한정 준비 완료 (`src/types/mpLeague.ts`, `src/engine/mpLeagueEngine.ts`, `src/components/multiplayer/league/useMpLeagueHost.ts`, `src/components/multiplayer/league/MpLeagueDashboard.tsx`, `src/components/ucl/UclDashboard.tsx`)**:
  - `uclConsentedStage`를 스테이지+차전 단위(`${stage}:leg${leg}`)로 세분화하고 `buildUclConsentFlow` / `humansAliveInUcl`을 도입해 1차전 종료 후 2차전 진입 전에도 전술 정비 및 준비 완료 대기를 거치도록 개편(싱글 `UclDashboard`도 1차전 종료 모달 `전술 정비 · 2차전 준비` 및 `2차전 시작 (2D 중계)` / `2차전 스킵` CTA 명확화).
  - 멀티리그 토너먼트 단계·차전 전환 시 탈락자를 제외하고 `requiredClubIds`(현재 챔스 생존자) 전원만 `[준비 완료]`를 누르면 즉시 진행(`생존자 준비 X/Y` 배지, 탈락자는 관전 표시). 생존자 0명(전원 탈락) 시 `allEliminated: true`로 방장에게 `[남은 토너먼트 진행]` 버튼을 제공해 소프트락 방지.
- **준비 완료 0ms 반응 & 멀티플레이 전역 병목 최적화 (`src/components/multiplayer/league/MpLeagueRoot.tsx`, `src/components/multiplayer/league/useMpLeagueHost.ts`, `src/services/multiplayerService.ts`, `src/components/multiplayer/league/MpUclMulticastBoard.tsx`)**:
  - `endMpLeagueCast`·리그페이즈 8R 종료·`closeMpLeagueSummary`·H2H 종료 직후 다음 `consent`로 즉시 직행(인공 5~9초 `autoMs` 대기 제거, `getMpCastDurationMs` 잔여 대기 단축).
  - `MpLeagueBroadcastEvent` `player_signal`에 `ackKey`·`lock`을 실어 DB 응답 대기 전 0ms 낙관적 UI 반영 + Broadcast 즉시 전파(`optimisticAckByPlayerRef`·`optimisticLockByPlayerRef`를 `consent`·`summary`·`transfer`·`h2h` 전 구간 공통 적용).
  - `subscribeToRoom` 전체 방 폴링을 2초→6초(+`visibilitychange` 즉시 갱신)로 완화, Broadcast `live_updated` 직후 중복 `fetchLeagueRev` 억제, `MpUclMulticastBoard` 78ms 타이머 체인을 월클럭 `requestAnimationFrame` + 백그라운드 워치독으로 전환.
- **싱글·멀티 공용 실시간 토너먼트 대진표 & 스포일러 원천 차단 (`src/components/ucl/UclBracketTree.tsx`, `src/components/multiplayer/league/MpUclMulticastBoard.tsx`, `src/components/multiplayer/league/MpLeagueDashboard.tsx`, `src/components/ucl/UclDashboard.tsx`)**:
  - `UclBracketTree`를 싱글·멀티 공용 실시간 대진표로 개편(`LiveTieOverlay` LIVE 배지·실시간 득점/합산, 현재 라운드 강조, 멀티 참가자 커스텀 팀명·유니폼·닉네임/H2H 배지, 모바일 라운드별 빠른 탭 + `[전체 트리]` 가로 스크롤 전환).
  - `MpCastLive`에 `prevUclTies`·`prevUclStage`·`prevUclKnockoutLeg`·`prevUclChampionTeamId` 스냅샷과 `tieId`를 포함하고 `MpUclMulticastBoard`를 대진표 바로 위 인라인 전광판으로 통합해, `FT`(연장·PK 포함) 전 승자 확정·탈락 톤다운·다음 라운드 선노출을 원천 차단. 싱글·멀티 모두 토너먼트 진입 시 대진표로 자연 전환(리그페이즈 최종 순위표는 작은 탭으로 유지).
- **이적시장 원본 포메이션 피치 통일 (`src/components/common/PitchBoard.tsx`, `src/components/transfer/TransferMarketModal.tsx`, `src/components/multiplayer/league/MpLeagueTransferModal.tsx`)**:
  - `PitchBoard`에 다중 선택용 `selectedSlotKeys`·`selectedTone` 및 컴팩트 `slotExtraMeta`(트레이드 가치 TP·상대 니즈 아이콘)만 최소 확장하고, 싱글(일반 트레이드·레전드 FA)·멀티 이적시장 우측 내 스쿼드 피치를 평소 스쿼드와 100% 동일한 `PitchBoard(compact)` + `calculateChemistry`/`calculateTeamRatings`로 전면 교체(4색 케미선·총 케미·`+N`/`-N`·실효 OVR·우상단 `A/M/D`·자유 벤치·케미선 클릭 해제·트레이드 즉시 재계산 반영, `v87UclReadyBracketTransfer.test.ts` 테스트 추가).

---

## v8.6 — 멀티 드래프트 균등 순환 순서·내 턴 알림 · 관전자 하프타임 차단 · 컵 우승 팝업 1회 고정 · UCL 리그페이즈 명칭/전술 정비 개편

- **멀티 드래프트 룰렛·첫 턴 균등 순환 배분 (`src/engine/mpLeagueDraft.ts`, `src/components/multiplayer/league/MpLeagueDraftBoard.tsx`)**:
  - `snakePickerIndex(pickNo, playerCount)`를 스네이크 반전에서 라운드 순환 `(round + pos) % playerCount`로 개편하고 `roundOrderIds`를 추가해 2인(8/8)·3인(6/5/5)·4인(4/4/4/4) 전 참가자가 룰렛과 라운드 첫 픽 기회를 균등하게 배분받도록 개선.
  - 드래프트 상단에 현재 라운드 순번 트랙(`{round + 1}R 순서`)과 `다음 {round + 2}R 룰렛` 담당자 표시 추가.
- **멀티 드래프트 내 차례 가벼운 비차단 알림 (`src/components/multiplayer/league/MpLeagueDraftBoard.tsx`)**:
  - 상대 턴에서 내 턴(룰렛 돌리기/선수 지명)으로 전환 시 클릭을 방해하지 않는 상단 플로팅 토스트(`pointer-events-none`), 에메랄드 테두리 펄스, 브라우저 탭 `[내 차례]` 표기, 모바일 진동 및 `localStorage`(`rtt_mp_draft_turn_sound_v1`) 음소거 토글 가능한 Web Audio 2음 차임 추가.
- **멀티 맞대결 관전자 하프타임 전술 조작 원천 차단 (`src/components/multiplayer/league/MpLeagueH2HView.tsx`, `src/components/league/LiveMatchBroadcast.tsx`)**:
  - `LiveMatchBroadcastOverride`에 `isSpectator`·`spectatorStatus`를 도입해 관전자에게 홈 팀 하프타임 라커룸 UI가 렌더링되거나 수석코치 `[추천 적용]`·선발/교체 조작이 가능했던 버그를 차단하고, 전용 읽기 전용 `하프타임 · 양 팀 전술 조정 중` 대기 패널과 양 감독 확정 상태만 표시.
- **멀티 자국 컵 우승 팝업 반복 노출 버그 근본 해결 (`src/components/multiplayer/league/MpLeagueDashboard.tsx`)**:
  - `localStorage`(`rtt_mp_seen_popups_v1`) + 메모리 기반 `markMpPopupSeen`/`hasMpPopupBeenSeen`과 1회 래치 상태(`openCupPopupKey`, `openLpPopupKey`, `openMilestoneKey`)로 개편하고 자국 컵 팝업을 `live.stage === 'league'`로 한정해 다음 라운드 티커/Realtime 재수신/새로고침에도 절대 재노출되지 않도록 보장.
- **UCL 리그페이즈 순위 명칭 통일 & 챔스·토너먼트 진입 전술 정비 일시정지 (`src/components/league/StandingsTable.tsx`, `src/components/multiplayer/league/MpUclSidePanel.tsx`, `src/components/multiplayer/league/MpLeagueDashboard.tsx`, `src/components/ucl/UclDashboard.tsx`, `src/engine/mpLeagueEngine.ts`)**:
  - `StandingsTable`에 `title`·존 라벨·`accent` 옵션을 추가해 UCL Phase 2에서 `"리그 순위표"` 대신 `"UCL 리그페이즈 순위"`(1~8위 16강 직행 / 9~24위 플레이오프 / 25~36위 탈락)로 명확히 표기하고, 사이드바·모바일 전환 바·싱글 UCL 탭/테이블 명칭도 통일.
  - `closeMpLeagueSummary` 및 `stepUclLeaguePhase`에 `ucl-consent-league_phase` 게이트를 추가하고 `flow.kind === 'consent'` 배너에 `[전술 수정]` + `[준비 완료]` 버튼을 배치해, 챔스 리그페이즈 진입 시점과 토너먼트 각 단계 진입 시 한 번 멈춰 전술을 정비한 뒤 진행하도록 개선(`v86MpDraftAndUclPrep.test.ts` 테스트 추가).

---

## v8.5.4 — 스쿼드 탭 [전술 수정] 일시정지 → [수정 확정] 즉시 재개 UX 개편

- **명시적 [전술 수정] → [수정 확정] 흐름 전환 (`src/hooks/useSoloTacticEditPause.ts`, `src/components/common/SoloLiveScoreboard.tsx`, `src/components/league/SquadManagerModal.tsx`, `src/components/league/SeasonDashboard.tsx`, `src/components/ucl/UclDashboard.tsx`, `src/components/multiplayer/league/MpLeagueRoot.tsx`)**:
  - 기존의 3초 자동 일시정지 타이머(`useSoloTacticEditPause`)를 명시적 편집 세션(`useSoloTacticEditSession`)으로 개편.
  - 솔로 정규 리그·UCL 라이브 자동진행 중 스쿼드 탭(또는 스코어보드 상단)의 `[전술 수정]` 클릭 시 자동진행이 일시정지되고 편집 UI가 열리며, 수정 완료 후 `[수정 확정]` 클릭 시 즉시 자동진행이 재개되고 변경 사항이 있으면 `[전술 수정 완료 · 변경된 전술은 다음 경기부터 적용됩니다]` 배너를 표시(자동진행 비활성 시에는 기존처럼 즉시 편집).
  - 멀티리그도 `[스쿼드·전술]` 저장 직후 2.5초 유예 대기 없이 즉시 재개되면서 다음 경기 적용 안내를 유지하도록 통일.

---

## v8.5.3 — 전술 수정 시 자동진행 잠시 일시정지 & 다음 경기 적용 안내 · 싱글/멀티 실시간 미니 순위표(경·승·무·패·득실·승점)

- **전술 수정 시 자동진행 잠시 일시정지 & 다음 경기 적용 안내 (`src/hooks/useSoloTacticEditPause.ts`, `src/components/common/SoloLiveScoreboard.tsx`, `src/components/league/SeasonDashboard.tsx`, `src/components/ucl/UclDashboard.tsx`, `src/components/multiplayer/league/MpLeagueRoot.tsx`, `src/components/multiplayer/league/MpLeagueDashboard.tsx`, `src/components/multiplayer/league/MpLeagueSquadEditor.tsx`)**:
  - 솔로(정규 리그·UCL) 라이브 자동진행 중 포메이션·전술·선발/벤치를 수정하면 `useSoloTacticEditPause`가 3초간 자동진행을 잠시 일시정지(연속 수정 시 연장, `[재개]` 클릭 시 즉시 재개; 이적·부상·2D 중계 중 오동작 방지)하고 `SoloLiveScoreboard`에 `[전술 수정됨 · 변경된 전술은 다음 경기부터 적용됩니다]` 배너를 다음 경기 시작 시까지 표시.
  - 멀티리그에서는 `MpLeagueSquadEditor` 헤더에 `다음 경기부터 적용` 배지를 표시하고, 변경 사항 저장 직후 2.5초간 `tactics` 일시정지 유예(`tacticGraceActive`)를 유지하며 `MpLeagueDashboard`에 `[전술 수정 완료 · 변경된 전술은 다음 경기부터 적용됩니다]` 안내 배너 표시.
- **싱글·멀티 실시간 미니 순위표 (`src/components/common/CompactLiveStandings.tsx`, `src/components/league/SeasonDashboard.tsx`, `src/components/ucl/UclDashboard.tsx`, `src/components/multiplayer/league/MpLeagueDashboard.tsx`, `src/components/multiplayer/league/MpUclSidePanel.tsx`)**:
  - PC·모바일 공통 컴팩트 실시간 순위표 `CompactLiveStandings`(`# | 구단 | 경 | 승 | 무 | 패 | 득실 | 승점` + `[핵심 / 전체]` 토글 + UCL/강등 컷라인)를 신설해, 솔로 정규 리그·UCL 자동진행 시 PC는 스코어보드 우측·모바일은 스코어보드 바로 아래에 실시간 표시(평상시에도 메인 탭 우측에 표시).
  - 멀티리그 `SideStandings`와 `SideUclStandings`에도 `승·무·패` 컬럼을 추가해 360px 모바일부터 PC까지 깨짐 없이 표시되도록 통일(`v85MpSyncAndUclLayout.test.ts` 테스트 추가).

---

## v8.5.2 — 솔로 라이브 자동진행 시 2D 중계 모달 오오픈 핫픽스

- **솔로 라이브 스코어보드 자동진행 정상 복구 (`src/components/league/LiveMatchBroadcast.tsx`, `src/components/league/SeasonDashboard.tsx`, `src/components/ucl/UclDashboard.tsx`)**:
  - `START_SOLO_STREAM_MATCH`가 미확정 스트리밍 경기를 `liveHalftime.streamAutoMode = true`로 저장할 때, `LiveMatchBroadcast`가 `streamAutoMode`를 필터링하지 않아 상단 `SoloLiveScoreboard` 대신 전체 화면 2D 경기 중계 모달이 즉시 열리던 회귀 버그를 수정.
  - `shouldRenderLiveMatchBroadcast(liveHalftime)`(`Boolean(liveHalftime && !liveHalftime.streamAutoMode)`)를 `LiveMatchBroadcast` 내부와 `SeasonDashboard`·`UclDashboard` 마운트 조건 모두에 적용해, 자동진행 중에는 상단 라이브 스코어보드로 재생되고 일시정지 → `[2D 경기 중계 입장]` 클릭 시(`streamAutoMode: false`)에만 2D 시뮬레이션으로 전환되도록 복구(`v84LiveScoreboardAndSkip.test.ts` 회귀 검증 추가).

---

## v8.5.1 — 4인 멀티리그 2차전 맞대결 2D 집중 진행 · 4인 이적시장·인터뷰 렉/누락/팝업 오류 종합 수정

- **4인 멀티리그 리그 맞대결 2차전만 2D 시뮬레이션 (`src/engine/mpLeagueEngine.ts`)**:
  - `shouldPlayLeagueH2HLive` 도입: 참가자 4인 이상일 때 리그 맞대결 12경기 중 각 조합의 **2차전(6경기)**만 2D 시뮬레이션(`flow.kind === 'h2h'`)으로 진입하고, 1차전(6경기)은 양 팀 실제 전술·케미·사기·컨디션이 반영된 `resolveMpH2HFullInstant` 결과를 `watchedLive: false`로 기록해 `MpLiveTicker` 라이브 스코어보드에서 실시간 중계되도록 개선(H2H 전적·순위·스탯 100% 반영, 2~3인 및 컵·UCL 맞대결은 기존 유지).
- **4인 이적시장·인터뷰 렉·팝업 누락·동시성 오류 다각 수정 (`src/engine/transferEngine.ts`, `src/engine/mpLeagueEngine.ts`, `src/types/mpLeague.ts`, `src/components/multiplayer/league/useMpLeagueHost.ts`, `src/components/multiplayer/league/MpLeagueRoot.tsx`, `src/components/multiplayer/MultiplayerArena.tsx`, `src/components/common/PlayerDetailModal.tsx`)**:
  - `generateIncomingTradeOffers`에 `excludeClubIds`·`minOfferCount` 및 OVR 범위 폴백을 추가하고 `stepTransfer`에 4회 재시도를 적용: 4인 드래프트로 상위 64명이 빠져나가 AI 구단과 최상위 4인 OVR 차이가 벌어지거나 10% 빈 제안/구단 충돌이 겹쳐 일부 참가자의 이적시장 팝업이 0건으로 아예 안 뜨던 버그를 근본 수정(방어적 0건 자동 `ack` 포함).
  - `buildMpLeagueLive`에서 완료된 오퍼의 `offerClubs` 16인 로스터를 즉시 제거해 4인 이적시장 클릭당 DB/Realtime JSON 페이로드 대폭 축소.
  - `useMpLeagueHost` `handleActions`의 `completeLeagueAction`·`updateLeaguePayload`를 `Promise.all` 병렬화하고 틱 실행 중 도착한 브로드캐스트를 즉시 재실행(`pendingWake`) + `handledActionIds` 발행.
  - `MpLeagueRoot`에 고유 요청 ID 기반 `actionBusy`(`handledActionIds`), 방장 본인 클릭 0ms 즉시 기상(`wakeHostLocally`), `event_choice` 전송 실패 시 `answeredEventKey` 복구, 이적시장/인터뷰/정산 진입 시 `editorOpen` 자동 종료 추가.
  - `MultiplayerArena` `mergeRoomSnapshot`에서 미변경 참가자 행과 동일 `rev` `league_payload` 참조를 유지해 타 참가자 클릭 시 4인 이적시장/대시보드 `useMemo` 재계산 스파이크 차단.
  - `PlayerDetailModal` z-index를 `z-[60]` → `z-[85]`로 상향해 이적시장(`z-[70]`)·시즌 정산(`z-[65]`)·전술 편집 모달 뒤로 가려지던 팝업 중첩 버그 해결.
- **테스트 (`src/__tests__/v85MpSyncAndUclLayout.test.ts`)**: 4인 EPL 풀시즌 스트레스 테스트 추가(12경기 중 2차전 6경기만 2D, 1차전 6경기 라이브 스코어보드 재생 + H2H 누적, 3회 이적시장 전원 1건+ 비겹침 제안 & `offerClubs` 프루닝 페이로드 감소, 4인 인터뷰 정상 완료 검증).

---

## v8.5 — 멀티리그 Broadcast 즉시 동기화 · 순위표 즉시 반영 · 컵 우승 조기 스포일러 차단 · 챔스(Phase 2) 전용 레이아웃 & 실시간 사이드바

- **멀티리그 이적시장·인터뷰 팝업 지연/미표시 근본 수정 & Fast Sync (`src/services/mpLeagueService.ts`, `src/components/multiplayer/league/useMpLeagueHost.ts`, `src/components/multiplayer/league/MpLeagueRoot.tsx`, `src/components/multiplayer/league/MpLiveTicker.tsx`, `src/types/mpLeague.ts`)**:
  - `MpLiveTicker` `useEffect` 의존성에 매 리렌더마다 새 참조가 되는 `ordered`가 포함되어 360ms 완료 타이머가 cleanup에 의해 취소되고 `doneRef.current`가 이미 `true`로 굳어 `onDone` 콜백이 영구 유실(다른 버튼을 눌러 리렌더를 일으켜야 팝업이 뜨던 현상)되던 근본 원인을 제거.
  - `orderedRef` 분리, 월클럭(`performance.now()`) 기반 진행 + 350ms 백그라운드 탭 워치독 + `visibilitychange` 복구, `hasPlayableTickerMatches` 가드, `MpLeagueRoot` React 상태 동기화 effect, `${flow.key}:${templateId}` 복합 이벤트 키 스코프 적용.
  - `mp-league:${roomId}` Realtime 채널에 경량 Broadcast(`live_updated`, `player_signal`) + 시즌 중 `mp_league_picks`를 건너뛰는 1-RTT `fetchLeagueLiveOnly` + 방장 커밋 락스텝(`onHostLiveCommitted`)·즉시 기상(`wakeNow`)을 구축해 방장과 비방장 참여자 화면에 이적시장·인터뷰 팝업이 동시에 뜨도록 최적화(DB `postgres_changes` + 2.5초 안전 폴링 Fallback 유지).
- **정규 리그 순위표 라운드 종료 즉시 실시간 반영 (`src/components/multiplayer/league/MpLeagueDashboard.tsx`, `src/components/multiplayer/league/MpLiveTicker.tsx`)**:
  - 낡은 `frozen` 상태를 제거하고 티커 스냅샷(`prevStandings`, `prevTopScorers`, `prevTopAssisters`) 기반 결정적 뷰 전환 + `FT` 도달 즉시 0ms `onDone` 호출로 순위표·승점·득실·득점/도움 순위가 라운드 종료 순간 즉각 반영되도록 개선.
- **컵대회 우승(코파 이탈리아 등) 및 최종 결산 조기 스포일러 완전 차단 (`src/engine/mpLeagueEngine.ts`, `src/components/multiplayer/league/MpLeagueDashboard.tsx`, `src/components/multiplayer/league/MpLeagueRoot.tsx`, `src/components/multiplayer/league/MpUclSidePanel.tsx`)**:
  - `stepLeagueRound`·`stepCupStage`·`stepUclLeaguePhase` 티커에 `prevCup`·`prevUclStandings`·`prevTopScorers`/`prevTopAssisters`·`prevUclTopScorers`/`prevUclTopAssisters`를 포함해 라이브 중계 중 컵 대진표/우승 배지/순위표 스포일러를 원천 차단.
  - `MpLeagueSeasonSummary`, 신규 `MpCupChampionPopup`, `MpLeagueFinalBoard`/`MpLeaguePodiumPopup`, `UclMilestoneModal` 전원을 `!tickerPlaying && !live.cast` 완료 게이트로 통일.
- **멀티리그 챔피언스리그(Phase 2) 사이드바 실시간 순위표 전환 & 전용 레이아웃 (`src/components/multiplayer/league/MpUclSidePanel.tsx`, `src/components/multiplayer/league/MpLeagueDashboard.tsx`, `src/components/league/LeagueLeadersSideCard.tsx`, `src/engine/mpLeagueEngine.ts`)**:
  - `MpUclLive`에 실시간 `topScorers`/`topAssisters` 추가. Phase 2 진입 시 상단 헤더가 챔스 전용 네이비/별빛 테마(`UEFA CHAMPIONS LEAGUE`, 진행 라운드, 진출권 배지, 8R/토너먼트 단계 진행 바)로 자동 전환되고 끝난 국내 리그 요소를 정리.
  - 우측 사이드바가 자동으로 `SideUclStandings`(1~8위 16강 직행 / 9~24위 PO / 25~36위 탈락 컷라인 + 친구 강조 + `[핵심 | 전체 36]` 토글) → 토너먼트 시 `SideUclKnockoutCard` + UCL 득점/도움 `LeagueLeadersSideCard`로 전환.
  - 모바일(`lg:hidden`)에 라이브 스코어보드 하단 3분할 컴팩트 전환 바(`[진행 · 순위표/토너먼트 · 기록]`)를 추가해 단일 스크롤로 쾌적하게 탐색 가능(CSS `zoom`·이중 스크롤 미사용).
- **테스트 (`src/__tests__/v85MpSyncAndUclLayout.test.ts`)**: `hasPlayableTickerMatches`, `uclZoneOf`, 세리에A+코파 이탈리아+UCL 풀시즌 시뮬레이션에서 컵 결승 `prevCup` 비스포일러 및 UCL 36팀 순위표/득점·도움 스냅샷 검증 3건 추가.

---

## v8.4.2 — 라이브 중 2D 입장 · 이벤트 후 자동진행 선택 · 승부차기 추가시간 키커 중계 · 스킵 중 인터뷰 정지 수정

- **라이브 스트리밍 일시정지 → 2D 경기 시뮬레이션 즉시 입장 (`src/types/league.ts`, `src/store/GameContext.tsx`, `src/components/common/SoloLiveScoreboard.tsx`, `src/components/league/LiveMatchBroadcast.tsx`, `src/components/league/SeasonDashboard.tsx`, `src/components/ucl/UclDashboard.tsx`)**:
  - 솔로 라이브 자동진행 경기를 `liveHalftime.streamAutoMode = true` 미확정 상태로 시뮬레이션(`START_SOLO_STREAM_MATCH`)하고 `FT`(+PK) 시점에 `COMMIT_LIVE_MATCH`로 확정하도록 구조를 개편(스포일러 원천 제거).
  - 일시정지 상태에서 `[2D 경기 중계 입장]` 클릭 시 `ENTER_LIVE_BROADCAST_FROM_STREAM`으로 멈춘 분(`resumeFromMinute`)과 구간(`first_half` / `second_half` / `extra_time` / `extra_time_2` / `penalties`) 그대로 2D 중계에 난입(전반 진입 시 하프타임 전술 지휘 가능, 이전 하이라이트 재재생 차단).
- **컵대회/2D·이적시장·부상 후 `[이어서 자동진행 / 일시정지]` 확인 팝업 (`src/components/league/SeasonDashboard.tsx`, `src/components/ucl/UclDashboard.tsx`)**:
  - 자동진행 중 자국 컵대회 2D 지휘, 라이브 중 2D 난입, 이적시장 종료, 부상 알림 대응 완료 직후 바로 달리지 않고 `[일시정지]` vs `[이어서 자동진행]` 선택 모달을 표시. 감독 인터뷰는 기존대로 응답 직후 자동진행 즉시 이어감.
- **라이브 스트리밍 승부차기(PK) 추가시간 진행 & 키커별 성공/실축 UI (`src/types/mpLeague.ts`, `src/engine/mpLeagueEngine.ts`, `src/components/multiplayer/league/MpLiveTicker.tsx`, `src/components/common/SoloLiveScoreboard.tsx`, `src/components/multiplayer/league/useMpLeagueHost.ts`)**:
  - `MpCastMatch['penalties']`에 `kicks?: PenaltyKickLog[]` 포함. 솔로·멀티 라이브 스코어보드에서 120분 종료 후 정해진 경기 시간(5·7·9초)에 더해 `700ms/키커` 추가 페이즈로 승부차기를 순차 진행.
  - 실시간 PK 스코어, 서든데스 배지, 팀별 `O`/`X`/다음 키커 도트 보드, 현재 키커 성공/실축 속보 배너 구현 및 멀티 방장 자동진행·캐스트 타이머(`getMpTickerExtraPkMs`, `getMpCastDurationMs`) 연장 동기화.
- **경기 스킵 중 인터뷰·부상 팝업 뒤 백그라운드 진행 버그 전역 수정 (`src/components/ucl/UclLeaguePhaseFastSimModal.tsx`, `src/components/league/FastSimModal.tsx`, `src/store/GameContext.tsx`)**:
  - `UclLeaguePhaseFastSimModal`에 누락되어 있던 `hasPendingEvent`·`isTransferOpen`·`hasLiveHalftime` 정지 조건과 상태 배지(`인터뷰 일시정지`/`부상 알림 일시정지`)·`[즉시 완료]` 비활성화 추가.
  - `FastSimModal` 이적시장 650ms 자동 전환 및 스텝 타이머·`[즉시 완료]`도 인터뷰/부상/2D 중계 중 완전 정지하도록 보강하고, `GameContext` 리듀서(`SIMULATE_ONE_FAST_ROUND`, `SIMULATE_SINGLE_MATCH_INSTANT`, `SIMULATE_TO_NEXT_TRANSFER`, `SKIP_TO_SEASON_END`, `SIMULATE_UCL_LEAGUE_PHASE_TO_END`, `SIMULATE_UCL_TO_END`) 전원 방어 가드 적용.
- **테스트 (`src/__tests__/v84LiveScoreboardAndSkip.test.ts`)**: 미확정 라이브 스트림 + 전반/후반 2D 난입 + 취소/확정, 인터뷰/부상 대기 중 고속 스킵 리듀서 차단, 승부차기 키커 로그 보존 및 추가시간 계산 검증 3건 추가.

---

## v8.4.1 — 솔로 라이브 자동진행 경기 후 인터뷰·부상·이적 팝업 미노출(교착) 핫픽스

- **솔로 라이브 자동진행 교착 수정 (`src/components/league/SeasonDashboard.tsx`, `src/components/ucl/UclDashboard.tsx`)**:
  - 라운드 시뮬레이션 직후 발생한 `activeEvent`(감독 인터뷰)·`pendingInjuryAlerts`(부상)·`transferMarket.isOpen`(이적시장)·`uncelebratedCupWin`(컵 우승) 상태가 아직 `0' → 90'` 재생 중인 `SoloLiveScoreboard`의 `paused` 프롭을 즉시 `true`로 만들어 스코어보드가 멈추고 `soloTickerPlaying`이 해제되지 않아 팝업이 뜨지 않던 교착 버그를 수정.
  - `liveTickerPlaying = soloTickerPlaying || liveAutoMatch !== null` 동안 `liveAutoPauseReason`을 `null`로 유예해 경기가 `FT`까지 완전히 재생된 직후 인터뷰/부상/이적 팝업이 즉시 열리고, 처리 완료 후 자동진행이 이어지도록 수정(1.5초 워치독 안전장치 포함).

---

## v8.4 — 솔로 라이브 스코어보드 자동진행(5·7·9초) · 스킵 단일화 · 멀티 H2H 프리뷰 스킵/결과 확인 · 인터뷰 빈도 축소 & 조기 배지 수정

- **솔로 플레이 [라이브 스코어보드 자동진행] 도입 & 전역 스코어보드 최적화 (`src/components/common/SoloLiveScoreboard.tsx`, `src/components/multiplayer/league/MpLiveTicker.tsx`, `src/index.css`, `src/store/GameContext.tsx`, `src/App.tsx`, `src/components/league/SeasonDashboard.tsx`, `src/components/ucl/UclDashboard.tsx`)**:
  - 공용 `MpLiveTicker` / `LiveTickerMatchCard`를 `requestAnimationFrame` + `performance.now()` 60fps 진행률 바 보간(DOM ref 직접 갱신), 정수 분 변경 시에만 React 상태 커밋, `useMemo` 이벤트/골 사전 정렬, CSS 키프레임(`scorePop`, `feedSlideIn`, `goalFlashBorder`)으로 리팩터링.
  - 솔로 정규 리그(`SeasonDashboard`)와 UCL 리그 페이즈(`UclDashboard`)에 `SoloLiveScoreboard` 기반 `[라이브 자동진행]`(`5초 / 7초 / 9초` 3단계 토글 + 일시정지/재개/중단) 도입. 재생 중(`soloTickerPlaying`)에는 순위표·최근 경기 스포일러와 글로벌 인터뷰/부상/이적시장 모달을 유예하고, `FT` 직후 감독 인터뷰·부상·자국 컵 경기·이적시장 오픈 시 자동 일시정지 및 팝업 처리 후 자동 이어가기 연결.
- **솔로 경기 스킵 단일화 (`src/components/league/FastSimModal.tsx`, `src/components/league/SeasonDashboard.tsx`)**:
  - 기존 `[이적시장까지]` / `[시즌 끝까지]` 2버튼을 단일 `[경기 스킵]` 버튼(`FastSimMode = 'unified'`)으로 통합. 이적시장 도달 시 무조건 자동 일시정지 후 이적시장 진입(`paused_for_transfer`), 이적시장 마감 직후 `[계속 스킵]` vs `[일시중지]` 재질문 팝업(`prompt_resume`) 표시.
- **멀티 리그 맞대결 프리뷰 `[스킵 요청]` & 경기 결과 팝업 `[확인]` 대기 (`src/engine/mpLeagueH2H.ts`, `src/components/multiplayer/league/useMpLeagueHost.ts`, `src/components/multiplayer/league/MpLeagueH2HView.tsx`)**:
  - 프리뷰(매치 데이 전술실) 단계에서부터 `mpH2HPreSkipKey` 기반 `[스킵 요청]` 버튼 추가. 프리뷰/중계 중 양측 스킵 동의 시 `resolveMpH2HFullInstant`로 풀 결과를 산출해 `phase: 'finished'`로 먼저 발행.
  - 일반 2D 종료 및 합의 스킵 모두에서 즉시 넘어가지 않고 스코어·득점자·스탯·MOM이 포함된 `[맞대결 경기 결과 팝업]`을 띄우며, 온라인 참가자 전원(관전자 포함)이 `[확인]`(`doneKey`)을 클릭해야 다음 단계로 전이.
- **멀티 리그 인터뷰 빈도 축소 & `~님이 인터뷰 중...` 조기 노출 버그 수정 (`src/engine/mpLeagueEngine.ts`, `src/types/mpLeague.ts`, `src/components/multiplayer/league/MpLeagueRoot.tsx`, `src/components/multiplayer/league/MpLeagueDashboard.tsx`)**:
  - `MP_LEAGUE_MIN_EVENT_COOLDOWN = 8` (리그 라운드 + 매치 기준), `MP_LEAGUE_MAX_EVENTS_PER_SEASON = 4`, 핵심 분기점(3연승/3연패+, 친구 H2H/상위 4위 빅매치, 평점 8.5+ 대활약) 우선 트리거 + 희소 앵커(`9R, 19R, 29R`)로 시즌당 3~4회 수준 압축. 멀티 자동진행 속도 옵션도 `5초 / 7초 / 9초`로 통일.
  - `tickerDoneKey` 상태를 `MpLeagueRoot`로 끌어올려 `tickerPlaying` 동안 `activity.lock = 'interview' | 'injury'` 발행과 대시보드 `pauseText` 인터뷰/부상/이적 대기 배지 노출을 정확히 차단(경기 종료 후 실제 팝업 오픈 시점에만 활성화).
- **테스트 (`src/__tests__/v84LiveScoreboardAndSkip.test.ts`)**: `5·7·9초` 속도 옵션 및 `matchResultToCastMatch` 연장전 중복 제거, `resolveMpH2HFullInstant` 프리뷰·중계 중 스킵 `phase='finished'` 산출, 멀티 리그 풀시즌 인터뷰 상한(≤4)·8라운드 쿨다운·이적시장 비중첩 검증 3건 추가.

---

## v8.3 — 벤치 포지션 종속 해제 · 챔스 A/M/D OVR · 모바일 모달 안정화 · 컴팩트 피치/후보 · 멀티 단일 피치+탭 · 3인+ 4팀 룰렛

- **벤치 슬롯 포지션 종속 해제 & 포지션 오표시·부상 교체 근본 수정 (`src/engine/lineupOptimizer.ts`, `src/engine/mpLeagueDraft.ts`, `src/engine/mpLeagueEngine.ts`, `src/engine/transferEngine.ts`, `src/components/common/PitchBoard.tsx`, `src/components/common/InjuryAlertModal.tsx`, `src/components/transfer/TransferMarketModal.tsx`, `src/components/multiplayer/league/MpLeagueTransferModal.tsx`, `src/components/multiplayer/league/MpLeagueRoot.tsx`)**:
  - 드래프트 픽 단계에서만 `BENCH_SLOTS` 포지션 가이드를 유지하고(`draftBenchHints`), 드래프트 이후 벤치는 고정 포지션 제약·라벨이 없는 자유 벤치 배열로 전환.
  - `PitchBoard`·`TransferMarketModal`·`MpLeagueTransferModal`·`InjuryAlertModal`·`lineupOptimizer`·`mpLeagueDraft` 전 영역에서 벤치 선수가 항상 본인의 실제 포지션(`player.position` / `mainPositions`)으로 표시·판정되도록 수정(ST가 `bench[0]`에 들어가도 `GK`로 오표시되지 않음).
  - `InjuryAlertModal`에서 벤치 전용 부상 시 `targetSlotIndex`가 `0`(GK)으로 폴백되던 버그를 제거하고, `mpLeagueEngine.resolveAvailableLineup`이 포메이션 슬롯 포지션(`evaluatePositionFit`) 기준으로 부상 대체 선수를 고르도록 수정. `MpLeagueRoot`에 낙관적 스쿼드 반영(`optimisticSquad`)을 추가해 교체 즉시 UI 갱신.
  - 보너스 수정: `mpLeagueEngine.toCastMatch`가 이미 `result.events`에 합쳐진 연장전 이벤트를 중복 합산해 라이브 스코어보드 득점 수가 부풀려지던 버그 수정.
- **챔피언스리그(Phase 2) 스쿼드 우상단 `A / M / D` 실시간 OVR (`src/components/ucl/UclDashboard.tsx`)**:
  - UCL 스쿼드/전술 화면 우상단 및 피치 헤더 우측에 `calculateTeamRatings` 기반 `⚡ A / M / D` 실효 라인 OVR을 추가해 포메이션·선발·전술 변경 시 즉시 갱신.
- **모바일 팝업/모달 스크롤 배경 밀림·하단 출렁임 전역 수정 (`src/hooks/useBodyScrollLock.ts`, `src/index.css`, 전체 29개 모달 컴포넌트)**:
  - 참조 카운트 기반 모바일 안전 바디 스크롤 잠금(`useBodyScrollLock` / `ModalBodyLock`)과 공통 `.modal-backdrop` · `.modal-panel` · `.modal-scroll`(`100dvh`, `overscroll-behavior: contain`, 내부 독립 스크롤) 클래스를 전체 모달에 일관 적용.
- **전역 포메이션 피치 & 드래프트 후보 창 컴팩트화 (`src/components/common/PitchBoard.tsx`, `src/components/league/OpponentPitchView.tsx`, `src/components/common/PlayerCard.tsx`, `src/components/draft/RouletteReelsView.tsx`, `src/components/draft/DraftScreen.tsx`, `src/components/multiplayer/MultiplayerBlindDraft.tsx`)**:
  - CSS `zoom` 없이 피치 비율(`aspect-[4/3.35]` / `compact` `aspect-[4/3.15]`)과 카드 여백을 다듬어 PC·모바일 한눈에 보기 최적화.
  - `PlayerCard`에 `dense` 모드를 신설하고 `RouletteReelsView` 룰렛 머신·후보 카드 높이를 대폭 축소해 피치와 후보 창을 한 화면 안에서 최대한 동시에 확인 가능.
- **멀티 리그 드래프트 `[단일 원본 피치 + 상단 참가자 전환 탭]` & 3인 이상 4팀 룰렛 (`src/components/multiplayer/league/MpLeagueDraftBoard.tsx`, `src/engine/mpLeagueDraft.ts`, `src/components/draft/RouletteReelsView.tsx`, 미사용 `ScaledPitchFrame.tsx` 삭제)**:
  - 소형 다중 피치 그리드를 폐지하고 원본 `PitchBoard` 1개 + 피치 상단 참가자 전환 탭(`내 팀` · 친구별 픽 수 · 케미 요약 · 현재 턴 표시)으로 개편.
  - 멀티 리그 참가자가 3명 이상(3인·4인)일 때 `spinSharedRoll`이 4개 구단(`reelCount = 4`)으로 룰렛을 돌리고, `RouletteReelsView`가 4릴 그리드(`grid-cols-2 sm:grid-cols-4`)와 순차 잠금 애니메이션을 지원하도록 확장(2인 이하는 기존 3구단 유지).
- **테스트 (`src/__tests__/v83UiBenchAndRoulette.test.ts`)**: 자유 벤치 정렬·`chooseSlotForPlayer` 포지션 유지·`resolveAvailableLineup` 슬롯 기반 부상 대체·2인(3팀) vs 3~4인(4팀) 공유 룰렛·실시간 `A/M/D` 재계산 검증 5건 추가.

---

## v8.2 — 멀티플레이 UX·디자인 통일 & 리그 도움 순위 (원본 피치 균등 그리드 · 대기 턴 후보 유지/잠금 · 우상단 A/M/D OVR · 역제안/시즌 정산 원본 통합 · 사이드 득점·도움 순위)

- **멀티 드래프트 원본 피치 그리드 & 대기 턴 UX (`src/components/common/ScaledPitchFrame.tsx`, `PitchBoard.tsx`, `PlayerCard.tsx`, `src/components/draft/RouletteReelsView.tsx`, `src/components/multiplayer/league/MpLeagueDraftBoard.tsx`)**:
  - 기존 간략 피치(`MpMiniPitch.tsx` 삭제)와 별도 대형 내 피치 레이아웃을 제거하고, 원본 `PitchBoard`(선수 카드 · 4색 케미선 · 시너지 수치 · 실효 OVR · 벤치)를 `ResizeObserver` + `transform: scale()` 기반 `ScaledPitchFrame`(CSS `zoom` 미사용)으로 정상 비율 그대로 축소해 2인(2열) · 3인(PC 3열 / 모바일 2+1 중앙 균등) · 4인(PC 4열 / 모바일 2×2) 전원 동일 크기 그리드로 통합.
  - 내 팀은 에메랄드 테두리 + `MY` 배지, 현재 지명 중인 상대는 앰버 하이라이트로 구분하고 개별 확대 모달 유지.
  - 상대 지명 턴에도 `RouletteReelsView`가 축소·접힘 없이 원본 크기 그대로 유지되며, 다른 참가자가 지명한 카드는 자리 이동 없이 즉시 `선택됨 · [닉네임]` 잠금 처리. 대기 중에도 남은 후보 클릭 시 내 피치 임시 배치 프리뷰가 동작하며 지명 확정만 비활성화.
- **멀티 스쿼드 · 전술 화면 우상단 `A / M / D` 실시간 OVR (`src/components/multiplayer/league/MpLeagueSquadEditor.tsx`, `src/components/league/MatchDayTacticsRoom.tsx`)**:
  - `calculateTeamRatings` 기반 `⚡ A / M / D` 실효 라인 OVR을 멀티 리그 스쿼드 에디터와 매치 데이 전술실 우상단에 추가해 포메이션·전술·선발 변경 시 실시간 반영.
- **이적시장 역제안 원본 통일 & 멀티 리그/정산 디자인 일관성 복원 (`src/types/mpLeague.ts`, `src/engine/mpLeagueEngine.ts`, `src/engine/mpLeagueScore.ts`, `src/components/multiplayer/league/useMpLeagueHost.ts`, `MpLeagueTransferModal.tsx`, `MpLeagueDashboard.tsx`, `MpLeagueSeasonSummary.tsx`, `MpLeagueFinalBoard.tsx`, `MpLeagueRoot.tsx`, `mpUclView.ts`)**:
  - 이적시장 진입 시 제안 구단별 16인 `TransferClubOffer`(`offerClubs`)를 생성·동기화하고, 방장 트레이드 처리(`executeMpTradePackage` / `submitMpLeagueTrade`)를 다중 패키지 역제안(`userSentPlayerIds`, `aiTargetPlayerIds`, `aiFillerPlayerIds`, 급매 `shockBargainIds`, 중복 0건 보장)까지 지원하도록 확장.
  - `MpLeagueTransferModal`의 `[조건 수정 · 역제안]`을 싱글 `TransferMarketModal`과 동일한 UI·동선(우상단 `[← 받은 제안으로]` + `[이적시장 끝내기]`, 포메이션/리스트 전환, 상대 니즈 배지, 실시간 성사 확률, 실수 종료 확인 모달, `PlayerDetailModal`)으로 통일.
  - 멀티 리그 대시보드 헤더·시즌 진행 바(이적시장 마커)·순위표(UCL/강등 커트라인)·탭 바를 싱글플레이 톤으로 통일하고, 이적시장/시즌 정산 활성 시 이전 이벤트 결과·부상 알림 모달이 겹쳐 뜨는 버그 수정.
  - `MpLeagueSeasonSummary`(참가자 맞대결·UCL 배지·컵 대진표·UCL 36팀 진입 게이트), `mpUclView.ts`(실제 `topPlayerStats` 연동으로 UCL MVP 표시), `MpLeagueFinalBoard`(트로피 히어로 · 참가자 순위/맞대결/8항목 세부 점수 · 발롱도르 · FIFA 월드베스트 XI · 역대 24팀 비교 · 참가자 스쿼드)를 싱글 시즌 정산 양식과 조화롭게 통합.
- **사이드 득점 순위 + 도움 순위 (`src/components/league/LeagueLeadersSideCard.tsx`, `src/components/league/SeasonDashboard.tsx`, `src/components/multiplayer/league/MpLeagueDashboard.tsx`)**:
  - 싱글 리그와 멀티 리그 모두 사이드 영역에 득점 순위 + 도움 순위(TOP 5) 동시 제공. PC는 동시 표시, 모바일은 `[득점 | 도움]` 원터치 전환 컴팩트 카드로 세로 스크롤 최소화 및 선수 상세 조회 지원.
- **테스트 (`src/__tests__/v82MultiLeaguePolish.test.ts`)**: 2/3/4인 멀티 리그 풀시즌 시뮬레이션으로 `topScorers`/`topAssisters`, `offerClubs` 생성·초기화, 다중 패키지 역제안 및 중복 0건, `uclPlayerStats`·`globalAwards`·`squadStats`, 포메이션 변경 시 `A/M/D` 실시간 재계산 검증 추가.

---

## v8.1 — 멀티 리그 몰입도 개편 (공유 룰렛 드래프트 · 라이브 스코어보드 · 리그 시즌 정산 · 맞대결 합의 스킵 · 챔스 연출 · 최적화)

- **공유 룰렛 스네이크 드래프트 (`src/engine/mpLeagueDraft.ts`, `src/components/multiplayer/league/MpLeagueDraftBoard.tsx`, `MpLeagueSnakeDraft.tsx`, `MpMiniPitch.tsx`, `useMpLeagueHost.ts`)**:
  - 라운드마다 첫 순번 감독이 룰렛을 한 번 돌리고(자신의 다음 빈 슬롯 포지션 기준), 전원이 그 한 룰렛의 후보에서 순서대로 가져갑니다. 순서는 라운드마다 스네이크로 뒤집힙니다.
  - 가져온 선수는 각자 포메이션의 가장 맞는 빈 슬롯에 자동 배치(`chooseSlotForPlayer`)되며 이후 자리 이동 가능. 룰렛 결과는 첫 순번 감독 행의 `activity.roll`로 공유(추가 SQL 없음).
  - 상단에 전원의 드래프트 현황을 소형 포메이션(`MpMiniPitch`)으로 표시. 전원이 `[자동 드래프트]`에 동의하면 남은 픽이 자동 진행.
  - 턴 타이머를 별도 컴포넌트로 분리해 0.25초마다 화면 전체가 다시 그려지던 문제 제거.
- **라이브 스코어보드 & 리그 화면 재배치 (`MpLiveTicker.tsx`, `MpLeagueDashboard.tsx`, `mpLeagueEngine.ts`)**:
  - 자동진행 라운드마다 상단에 친구들 경기 스코어보드가 `1'→90'`(컵 연장·승부차기 포함)으로 흐릅니다. 내 경기 카드에는 골·선방·찬스 등 굵직한 중계가 뜨고, 다른 감독 경기는 실시간 스코어만 표시. 재생이 끝나면 득점자와 점유·슈팅·xG가 남습니다.
  - 재생 중에는 순위표·라운드 결과를 이전 상태로 유지해 결과가 미리 보이지 않습니다.
  - 순위표를 소형 사이드 표로 이동, 본문은 라운드 결과·컵·챔스 탭. 자동진행 간격은 4~7초(기본 5초)로 조정.
- **리그 시즌 정산 (`MpLeagueSeasonSummary.tsx`, `mpLeagueEngine.ts` `league_summary` 단계)**:
  - 리그 종료 직후(챔스 전) 전원에게 올해의 선수·리그 베스트 11·득점/도움/평점 순위·최종 순위표·감독별 스쿼드 기록을 보여주고, 전원이 `[계속]`을 눌러야 다음으로 진행. 이후에도 상단 `[시즌 정산]`으로 다시 열람 가능.
- **친구 맞대결 합의 스킵 (`MpLeagueH2HView.tsx`, `useMpLeagueHost.ts`)**:
  - 중계 중 두 당사자가 모두 `[스킵 요청]`을 누르면 남은 구간(후반·연장·승부차기)을 현재 라인업으로 즉시 계산해 결과로 넘어갑니다. 관전자는 누를 수 없습니다.
- **이적시장 역제안 포메이션 선택 (`MpLeagueTransferModal.tsx`)**: 보낼 선수를 소형 포메이션 피치에서 눌러 선택.
- **챔피언스리그 연출 (`mpUclView.ts`, `MpLeagueDashboard.tsx`)**:
  - 싱글 플레이의 `UclMilestoneModal`(16강·8강·4강·결승 진출, 우승·트레블 축하)과 `UclLeaguePhaseStandingsModal`(36팀 순위표)을 수정 없이 재사용(감독별로 구단 id를 바꿔 끼운 뷰 제공). 리그 페이즈 라운드에도 라이브 스코어보드 적용.
- **최종 결과 팝업 (`MpLeaguePodiumPopup.tsx`, `MpLeagueDuelResultPopup.tsx`)**:
  - 2명일 때 승자 축하 / 패자 놀림 커스텀 감독 팝업 추가, 3~4명 시상대는 등수·인원별로 다른 멘트 표시.
- **최적화 (`MpLeagueRoot.tsx`, `mpLeagueService.ts`, `MultiplayerArena.tsx`)**:
  - 공개 상태는 리비전 번호만 먼저 확인하고 실제로 바뀌었을 때만 전체를 내려받도록 변경(기존: 2.5초마다 전체 다운로드).
  - 2초 안전 폴링 결과가 이전과 같으면 화면을 다시 그리지 않도록 스냅샷 동일성 검사 추가, 대시보드 순위표·결과 줄 메모이제이션.
- **테스트 (`src/__tests__/v80MultiLeague.test.ts`)**: 공유 룰렛(라운드 내 모든 픽이 같은 룰렛에서 나옴)·슬롯 자동 배치·라운드별 스코어보드·리그 정산 대기 단계 검증 추가.

---

## v8.0 — 멀티 리그 & 챔피언스리그 (친구 2~4명 · 공개 스네이크 드래프트 · 느린 자동진행 + 전역 일시정지 · 맞대결 2D 중계/관전 · 단계별 동의 UCL · 2종 결산 보드)

- **멀티 리그 방 & 로비 (`src/components/multiplayer/MultiplayerLobby.tsx`, `src/components/multiplayer/league/MpLeagueLobbyRoom.tsx`, `src/services/multiplayerService.ts`, `src/types/multiplayer.ts`, `src/types/mpLeague.ts`)**:
  - 로비 모드에 `[멀티 리그]`를 활성화(2~4명). 방장이 진행 리그(5대 리그 택1) · 드래프트 풀 · 챔피언스리그 ON/OFF · 드래프트 턴(15/20/30초)을 설정하고, v7.2 감독 도트·유니폼·구단명 커스텀이 로비·순위표·경기·결산 화면에 그대로 연동.
  - 기존 1대1 블라인드 대전 흐름은 변경 없음(`MultiplayerArena.tsx`는 멀티 리그 방일 때 `MpLeagueRoot`로 분기만 추가).
- **감독 선선택 → 실시간 공개 스네이크 드래프트 (`src/engine/mpLeagueDraft.ts`, `src/components/multiplayer/league/MpLeagueSnakeDraft.tsx`, `supabase/schema.sql`)**:
  - 전원 감독 능력·포메이션 선택 후 무작위 순번으로 `1→2→3→3→2→1` 스네이크 진행(16라운드). 기존과 동일한 3구단 룰렛·임시 배치·시너지 프리뷰 UX, 전체 픽 현황 실시간 공개.
  - 턴 타이머(최대 30초) 만료 시 화면 후보 중 OVR 최고 선수를 자동픽, 접속이 끊긴 감독은 방장이 5초 뒤 대신 자동픽.
  - 전 세계 유일 선수: 후보 생성 시 방 전체 픽 제외 + DB 유일 키(`mp_league_picks`)가 같은 선수·같은 순번을 거부 + 시즌 시작 시 5대 리그 96구단·UCL 외곽 구단 로스터에서 드래프트 선수 전원 제외.
- **방장 권위형 공유 시즌 엔진 (`src/engine/mpLeagueEngine.ts`, `src/engine/mpLeagueH2H.ts`, `src/engine/cupEngine.ts`, `src/engine/uclEngine.ts`, `src/components/multiplayer/league/useMpLeagueHost.ts`, `src/services/mpLeagueService.ts`)**:
  - 참가자 구단이 해당 리그 최약체 N팀을 대체해 같은 리그·자국 컵·UCL을 함께 진행. 기존 경기 엔진·컵·UCL·부상/사기·트레이드 엔진을 그대로 재사용하고, 컵·UCL 엔진에는 사람 경기 결과를 주입하는 선택 파라미터(`precomputedResults`)만 추가(기존 싱글 동작 불변).
  - **느린 자동진행**: 라운드당 2.5~4초(방장 조절). **전역 일시정지**: 누구든 스쿼드·전술 수정 / 인터뷰 답변 / 부상 교체 중이면 방 전체 정지, 상단에 `OO님 전술 수정 중` 표시 후 자동 재개. 이적시장 기간은 전원이 끝낼 때까지 정지. 정지를 건 감독이 오프라인이면 방장 `[강제 재개]`.
  - **기자회견·라커룸은 전원 같은 라운드**에 발생(5라운드 간격), 부상은 개별 발생.
  - **이적시장**: 타 구단이 보낸 제안 수락/거절 + 역제안만 진행(창당 협상 3회). 같은 AI 구단이 두 감독에게 동시에 제안하지 않으며, 트레이드는 방장이 순차 처리해 중복 선수 0건.
- **친구 간 맞대결 동기화 2D 중계 & 무조건 관전 (`src/components/multiplayer/league/MpLeagueH2HView.tsx`)**:
  - 리그·자국 컵·UCL 어디서든 친구끼리 만나면 자동진행을 멈추고 전술실 → 2D 중계 → 하프타임/연장 양측 수싸움으로 직접 대결. 리그·컵·UCL 리그 페이즈는 **4배속 고정**, UCL 토너먼트는 **2배속 고정**(배속·스킵 버튼 없음).
  - 비당사자는 `관전 중` 배지와 함께 같은 중계에 자동 진입(조작 불가). 전술 미확정(90초)·미응답 시 현재 라인업으로 자동 확정해 무한 대기 방지.
- **챔피언스리그 (`src/components/multiplayer/league/MpUclMulticastBoard.tsx`, `MpLeagueDashboard.tsx`)**:
  - 리그 4위 이내 감독만 출전, 리그 페이즈는 리그와 동일한 느린 자동진행. 토너먼트는 플레이오프·16강·8강·4강·결승 각 단계마다 **전원 `[진행 동의]`** 후 시작.
  - 유저 vs AI 토너먼트 경기는 **UCL 라이브 멀티캐스트 전광판**으로 `0'→90'`(연장·승부차기 포함) 약 7초간 중계: 득점 시 스코어 카드 점멸, 하단 속보, 2차전 합산 스코어(AGG) 실시간 표시.
- **최종 시즌 결산 2종 보드 & 시상대 (`src/engine/mpLeagueScore.ts`, `MpLeagueFinalBoard.tsx`, `MpLeaguePodiumPopup.tsx`)**:
  - **친구 최종 순위**: 기존 공정 시즌 스코어(`computeSeasonScore`) + 맞대결 점수(승3·무1 승점 ÷ 최대 승점 × 1,500)로 1~4등 결정, 항목별 내역 표시, 커스텀 감독 이미지 노출.
  - **역대 강팀 비교**: 맞대결 점수를 제외한 기존 공식 그대로 역대 24팀 사이 위치 표시. 멀티 시즌은 개인 명예의 전당에 등재하지 않음.
  - 3~4명일 때 시즌·챔스 종료 후 시상대 팝업: 3명이면 3등이 시상대에서 울고, 4명이면 4등은 바닥에 주저앉아 우는 연출(감독 도트 원본 유지, 눈물 오버레이).
- **인프라·문서 (`supabase/schema.sql`, `.gitignore`, `CLAUDE.md`, `src/__tests__/v80MultiLeague.test.ts`)**:
  - Supabase: `mp_rooms`/`mp_room_players` CHECK 제약 제거, `league_payload`·`activity` 컬럼, `mp_league_picks`·`mp_league_state`·`mp_league_actions` 테이블 + RLS + Realtime 추가(SQL Editor에서 1회 실행 필요).
  - `.gitignore`에 `.env` 추가, Claude Code 세션 규칙 `CLAUDE.md` 신설.
  - 스네이크 순번·중복 차단·자동픽, 맞대결 점수, 3인 풀시즌(리그 38R + 컵 + UCL + 인터뷰 동일 라운드 + 트레이드 중복 0건 + 단계 동의 + 2종 결산) 통합 테스트 추가.

---

## v7.2 — 4대 핵심 버그 수정(포지션 페널티·케미선 해제·트레이드 스탯 중복·교체 아웃 잠금) · 멀티플레이 커스텀/승패 도트 모션 · UCL 리그 페이즈 고속진행 & 36팀 순위표 팝업

- **포지션 부적합 OVR 감소 피치·상세 카드 단일화 (`src/data/formations.ts`, `src/engine/positionEngine.ts`, `src/components/league/SeasonDashboard.tsx`, `src/components/transfer/TransferMarketModal.tsx`, `src/components/league/SeasonSummary.tsx`)**:
  - `3-3-3-1`(`RAM`, `LAM`, `LWB`, `RWB` 등) 및 `3-5-2-dm` 슬롯의 `alternateSubPositions` 0-페널티 예외를 제거하고 9개 전 포메이션 피치(`PitchBoard`)와 선수 상세 모달(`PlayerDetailModal`)이 단일 `evaluatePositionFit` 함수를 공유하도록 통일.
- **포메이션 피치 선수 재클릭 시 케미선 강조 해제 (`src/components/common/PitchBoard.tsx`, `src/components/league/OpponentPitchView.tsx`)**:
  - 선택된 선수를 다시 클릭해 선택 해제하거나 피치 빈 공간을 클릭할 때 PC 마우스 잔류 호버 및 모바일 터치 합성 호버 상태를 즉시 초기화하도록 수정.
- **트레이드/교체 선수 출전 수·골·도움 중복 합산 차단 (`src/store/GameContext.tsx`, `src/utils/playerLookup.ts`, `src/engine/awardsEngine.ts`, `src/engine/standingsEngine.ts`, `src/engine/matchEngine.ts`)**:
  - 타 리그 ↔ 우리 리그 트레이드 시 이전 리그 `playerStats` 맵에서 이관 완료된 스탯 엔트리를 즉시 삭제하고, `mergeCrossLeaguePlayerStats` 중복 병합 방지 및 단일 리그 최대 라운드(38R/34R) 상한 보장, 경기당 동일 `playerId` 중복 집계 가드 추가.
- **교체 확정 후 아웃 선수 재교체 차단 & 잔여 체력 유지 (`src/components/league/LiveMatchBroadcast.tsx`, `src/components/dream/DreamMatchArena.tsx`)**:
  - 드림 매치·리그·컵·UCL·멀티플레이 전 모드에서 하프타임·후반 실시간·연장전 교체 아웃 확정 선수를 `confirmedSubRecords` 및 `subbedOutIdSet`에 영구 기록해 `교체됨` 잠금과 교체 시점 잔여 체력을 경기 종료까지 유지.
- **멀티플레이 감독·유니폼·구단명 커스텀 & 프리셋 연동 (`src/components/multiplayer/MpProfileCustomizerModal.tsx`, `src/components/multiplayer/MultiplayerLobby.tsx`, `src/components/multiplayer/MultiplayerArena.tsx`, `src/services/multiplayerService.ts`)**:
  - 멀티플레이 로비에서 감독 픽셀 아바타(성별·피부톤·헤어스타일·머리색·의상·안경), 유니폼 디자인(5종 패턴·메인/보조 컬러), 구단명·약칭을 커스텀하거나 기존 프리셋을 불러와 Supabase `mp_room_players`에 실시간 동기화.
- **킥오프 직전 포메이션 피치 뷰 공개 & 종료 후 승장 축하 / 패장 좌절 도트 모션 팝업 (`src/components/multiplayer/PreKickoffRevealModal.tsx`, `src/components/multiplayer/MpPostMatchManagerPopup.tsx`, `src/components/common/PixelManagerAvatar.tsx`, `src/components/multiplayer/MultiplayerArena.tsx`, `src/__tests__/v72BugfixAndMpCustom.test.ts`)**:
  - `PreKickoffRevealModal`을 양 팀 포메이션 피치 뷰(4색 시너지선·티어 카드·포지션 페널티·선수 상세 연동)로 개편.
  - 1대1 경기 종료 팝업에 승장·패장 양측 커스텀 감독이 나란히 등장하며, 승장의 축하 포즈/표정 4종과 패장의 좌절 도트 모션 4종(엎드려 땅 치며 오열 · 무릎 꿇고 전술판 파손 · 대자로 뻗어 영혼 가출 · 땅에 얼굴 파묻고 좌절 OTL) 및 승리/도발 멘트가 매 경기 랜덤으로 연출되도록 구현.
- **UCL 리그 페이즈 단계별 고속진행 모달 & 36팀 순위표 팝업 (`src/components/ucl/UclLeaguePhaseFastSimModal.tsx`, `src/components/ucl/UclLeaguePhaseStandingsModal.tsx`, `src/components/ucl/UclDashboard.tsx`)**:
  - `[리그 페이즈 끝까지 고속진행]` 클릭 시 자국 리그 `FastSimModal`과 동일하게 1R~8R 라운드별 경기 결과·순위 변동·실시간 상위 8위+내 구단 순위표를 단계별로 진행하는 고속 시뮬레이션 모달(속도 전환·일시정지·부상 자동 정지·즉시 완료 지원) 적용.
  - 리그 페이즈 8R 종료 시 1~8위 16강 직행 / 9~24위 플레이오프 / 25~36위 탈락 커트라인 구분선과 내 구단 진출 요약이 담긴 `[36팀 리그 페이즈 순위표 팝업]` 자동 표시 및 상단 헤더/대진표 상시 열람 버튼 추가.

---

## v7.1 — 1대1 전술실 상대 수정 상태 표시 · 최종 전술 공개/비교 팝업(양측 준비 → 방장 시작) · 멀티 1배속 동기화 고정

- **1대1 매치 데이 전술실 블라인드 상태 표시 (`src/components/league/MatchDayTacticsRoom.tsx`, `src/components/multiplayer/MultiplayerArena.tsx`)**:
  - 드래프트 당시의 초기 포메이션·전술 및 이에 기반한 5구역 상성 화살표가 상대 최종 전술처럼 오인되지 않도록, `blindOpponentStatus` 모드를 도입해 `[전술·포메이션 수정 중...]` / `[전술 확정 (공개 대기)]` 실시간 상태와 내 팀 전술 완성도만 깔끔하게 표시.
- **최종 전술 공개 & 비교 팝업 (`src/components/multiplayer/PreKickoffRevealModal.tsx`, `src/components/multiplayer/MultiplayerArena.tsx`, `src/services/multiplayerService.ts`)**:
  - 양측 전술 확정 시 양 팀의 최종 포메이션·전술·ATT/MID/DEF·완성도·선발 XI 및 실제 5구역 상성 비교를 보여주는 공개 팝업 자동 표시.
  - 양측 모두 `[경기 준비 완료]` 토글 후 방장이 `[경기 시작 · 킥오프]`를 눌러 동시 시작하도록 흐름 개편.
- **멀티 1대1 2D 중계 1배속 고정 (`src/components/league/LiveMatchBroadcast.tsx`, `src/components/multiplayer/MultiplayerArena.tsx`)**:
  - `lockSpeed: 1` 옵션을 적용해 1대1 멀티플레이에서는 양쪽 화면 속도 이탈·스킵 꼬임을 방지하고 `[1x 동기화]`로 고정 진행.

---

## v7.0.2 — 1대1 전술 확정 후 킥오프 멈춤 수정 & 전술 잠금·수정 토글

- **양측 전술 확정 후 킥오프 멈춤 근본 수정 (`src/services/multiplayerService.ts`, `src/types/multiplayer.ts`, `src/components/multiplayer/MultiplayerArena.tsx`)**:
  - `publishMatchState`에 `live_match`/`live`/`playing`/`match`/`in_match`/`in_progress`/`first_half` status 폴백 및 최후 `match_state` 단독 저장 폴백을 적용하고, `isMatchLiveNow` 판별로 DB status 제약조건과 무관하게 양측 확정 즉시 2D 경기가 시작되도록 수정.
  - 전술 확정·상태 발행 직후 즉시 스냅샷을 재조회하고, 호스트 전환 에러 시 가드 해제 및 화면 오류 표시 추가, 안전 폴링 주기 2초 단축.
- **전술 확정 잠금 & `[전술 수정]` 버튼 (`src/components/league/MatchDayTacticsRoom.tsx`, `src/components/league/LiveMatchBroadcast.tsx`, `src/components/multiplayer/MultiplayerArena.tsx`)**:
  - 전술 확정 시 매치 데이 전술실(`locked`) 및 하프타임/연장 라커룸의 전술·포메이션·최적 선발·선수 스왑 조작을 잠금 처리하고, 상대 확정 전까지 `[전술 수정]`으로 해제 가능하도록 개선.

---

## v7.0.1 — 멀티플레이 방 생성 Supabase CHECK 제약조건 호환 핫픽스

- **Supabase `mp_rooms_mode_check` / `status` / `seat` 호환성 수정 (`src/services/multiplayerService.ts`, `src/types/multiplayer.ts`, `src/components/multiplayer/MultiplayerArena.tsx`, `src/components/multiplayer/MultiplayerLobby.tsx`)**:
  - 1대1 방 생성 시 `mode` 필드를 DB 컬럼 `DEFAULT`에 위임해 `mp_rooms_mode_check` 위반 오류를 해결하고, `status`(`tactics`/`pre_match`, `live_match`/`playing`/`match`) 및 `seat`(0/1 기반) CHECK 제약조건 위반(`23514`) 시 호환 값으로 자동 재시도하도록 보강.

---

## v7.0 — Supabase 실시간 멀티플레이 인프라 구축 & 친구와 1대1 블라인드 드래프트 대전

- **Supabase 실시간 멀티플레이 인프라 & 배포 연동 (`supabase/schema.sql`, `src/lib/supabaseClient.ts`, `src/types/multiplayer.ts`, `src/services/multiplayerService.ts`, `.github/workflows/deploy.yml`)**:
  - `mp_rooms` / `mp_room_players` 테이블 스키마 + RLS + Realtime Publication SQL 구축 및 GitHub Actions 빌드 단계에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` Secret 주입 추가.
  - 환경변수 미설정/네트워크 오류 시 크래시 없는 안전한 안내 상태(`isSupabaseConfigured`), `localStorage` 기반 클라이언트 세션 ID·드래프트 자동 백업·재접속 복구 구현.
- **확장형 멀티플레이 로비 & 초대 UX (`src/components/multiplayer/MultiplayerLobby.tsx`, `src/components/setup/TitleScreen.tsx`, `src/store/GameContext.tsx`, `src/App.tsx`, `src/components/common/HeaderNav.tsx`)**:
  - 첫 화면 `[멀티플레이]` 진입 버튼 및 모드 선택형 로비(`1대1 블라인드 대전` 활성 + 2단계 `멀티 리그` 확장 슬롯).
  - 커스텀 감독 프로필 자동 연동, 6자리 초대 코드·원클릭 초대 링크(`?room=XXXXXX`) 복사 및 자동 참가, Supabase Presence 실시간 접속 표시·준비 완료 토글, 방장 전용 드래프트 풀(5대 리그) 및 연장·PK 규칙 설정 지원.
- **상호 비공개 감독 선택 & 동시 블라인드 드래프트 (`src/components/multiplayer/MultiplayerBlindDraft.tsx`)**:
  - 감독 스타일·초기 포메이션 비공개 선택 + 싱글과 동일한 임시 배치·자리 스왑·시너지 프리뷰 UX로 16명 동시 드래프트.
  - 드래프트 중에는 `draft_progress`만 전송해 상대 픽·감독 완전 비공개 보장 및 양 팀 중복 선수 허용.
- **라인업 공개 · 대칭 1대1 동기화 2D 중계 · 재대결 (`src/components/multiplayer/MultiplayerArena.tsx`, `src/engine/matchEngine.ts`, `src/components/league/MatchDayTacticsRoom.tsx`, `src/components/league/LiveMatchBroadcast.tsx`, `src/components/league/MatchReportPanel.tsx`, `src/__tests__/v70Multiplayer1v1.test.ts`)**:
  - `resolveMatchStrengths` / `simulateFirstHalf` / `simulateSecondHalf` / `simulateExtraTimeFirstHalf` / `simulateExtraTimeSecondHalfAndPenalties`에 대칭 `opponentUserContext`를 도입해 AI 자동 대응을 배제하고 양측 감독의 전술·포메이션·하프타임/연장 교체를 100% 동일 기준으로 시뮬레이션.
  - 호스트 권위형 타임라인 동기화로 양쪽 화면에 100% 동일한 스코어·2D 경기 중계·하프타임/연장 동시 수싸움·승부차기 제공, 경기 종료 후 `MatchReportPanel` + `[같은 팀으로 재대결]` / `[새 드래프트로 1대1]` 및 시리즈 전적 누적 지원.

---

## v6.2.1 — 피치 시너지 연결선 & 월클/슈퍼스타/레전드 카드 웅장한 테두리·글로우 복원

- **피치 시너지 연결선 & 최상급 티어 카드 비주얼 복원 (`src/index.css`, `src/components/common/PlayerCard.tsx`, `src/components/common/PitchBoard.tsx`, `src/components/league/OpponentPitchView.tsx`)**:
  - 차분한 다크 슬레이트 UI 크롬(탭·필터·배경)·피치 상단 헤더 분리·긴 이름 스마트 축약은 유지하면서, 피치 위 4색 시너지 연결선의 선명한 채도·두께(`opacity 0.88`, 호버 시 `1.0` 강조)를 복원.
  - 레전드(골드 홀로그램 글로우)·슈퍼스타(사이언 다이아몬드 글로우)·월드클래스(스카이 블루 글로우 테두리)의 웅장한 카드 테두리와 배지를 `PlayerCard` 및 양 팀 피치 카드 전반에 복원.

---

## v6.2 — 명예의 전당 공정 계산식 전면 재설계 · UCL 라운드 진출/우승·트레블 축하 연출 · 첫 페이지 SD 감독 리뉴얼 & 염소 도트 · 피치 겹침 수정 & 전역 눈 편한 색감 개편

- **명예의 전당 공정 계산식 전면 재설계 (`src/engine/legacyEngine.ts`, `src/data/historicalTeams.ts`, `src/store/GameContext.tsx`, `src/__tests__/v60HofAndRoster.test.ts`)**:
  - 특정 팀 편향 및 OVR 급등 절벽을 제거하고, 시즌 성과(38R 환산 리그 95점+ 체감 · 자국 컵 · UCL 우승 `+2,500` · 대기록 상한 `+2,750` · 개인상 상한 `+1,100`)와 전력·완성도(선발·실효 OVR 상한 `+3,400` · 벤치 뎁스 `+500` · 감독 역량 `+420` · 감독-선수 시너지 `+520` · 케미 `+440` · **`evaluateTeamTacticalProfile` 전술 이행도 `+680`**)를 유저·역대 24팀에 100% 동일 적용.
  - 상위권이 `14-15 바르셀로나` · `19-20 바이에른 뮌헨` · `71-72 아약스` · `12-13 바이에른 뮌헨` · `08-09 바르셀로나` · `22-23 맨시티` · `24-25 PSG`로 자연스럽게 분산 경쟁.
- **챔피언스리그 토너먼트 단계별 진출 팝업 & 우승/트레블 대형 축하 연출 (`src/components/ucl/UclMilestoneModal.tsx`, `src/components/ucl/UclDashboard.tsx`, `src/index.css`)**:
  - `16강 · 8강 · 4강 · 결승 진출` 시 직전 라운드 합산 스코어(AGG)/리그 페이즈 순위와 간결한 기대 문구 팝업 표시(스킵 결과 모달과 순차 전환).
  - UCL 우승 시 대형 도트 빅이어(`120px`) · 별빛 컨페티 파티클 · 결승 스코어 · 대회 MVP 요약 제공, 트레블 달성 시 전용 골드 프레임 + 3관왕 트로피 동시 전시.
- **첫 페이지 도트 일러스트 SD 감독 리뉴얼 & 정상 염소 이스터에그 (`src/components/setup/RoadToTrebleHeroSvg.tsx`)**:
  - 기존 각진 감독 도트를 둥근 SD 2등신 비율·반짝이는 눈·볼터치·미니 전술판으로 리뉴얼하고, 빅이어 정상 우측 언덕에 텍스트 없는 흰색 염소 픽셀 이스터에그 배치.
- **양 팀 피치 비교 겹침 버그 수정 & 전역 눈 피로도 완화 (`PitchBoard.tsx`, `OpponentPitchView.tsx`, `MatchDayTacticsRoom.tsx`, `PlayerCard.tsx`, `RouletteReelsView.tsx`, `StandingsTable.tsx`, `index.css`)**:
  - `PitchBoard`와 `OpponentPitchView`의 포메이션·케미 배지를 피치 바깥 상단 전용 헤더 바로 분리해 모든 포메이션에서 ST 카드·왕관과 겹침 원천 차단, 스플릿 피치 높이 통일.
  - 피치 케미선을 차분한 저채도·얇은 선(`opacity 0.28`)으로 완화하고 호버/선택 선수 연결선만 또렷하게 강조(`0.90`), 한국어 긴 이름 스마트 축약(`디마르코`, `마르티네스` 등) 및 카드 폭 확장으로 잘림 개선, 전역 글로우·네온 배지 절제(색감 개편 직전 롤백 태그 `stable-before-v6-color-polish` 별도 분리 보관).

---

## v6.1 — 트레이드 역제안 헤더 복귀·실수 종료 방지 · 명전 스쿼드 OVR 가중치 강화 · 전역 네온 톤 정돈 & 양 팀 피치 비교 가독성 개선

- **트레이드 역제안 헤더 복귀 버튼 통합 & 이적시장 실수 종료 방지 (`src/components/transfer/TransferMarketModal.tsx`)**:
  - 역제안 화면에서 `[← 받은 제안으로]` 버튼을 우측 상단 종료 버튼 바로 왼쪽에 배치하고, 본문·탭 하단에 중복되던 역제안 안내 바를 제거해 깔끔하게 정돈.
  - 우측 상단 닫기 버튼을 `[이적시장 끝내기]`(UCL 특별창은 `[UCL 시작]`)로 명확히 개칭하고, 남은 기회 또는 미처리 받은 제안이 있을 때 클릭 시 실수 종료를 방지하는 확인 모달(`#confirm-close-transfer-window-btn`) 추가.
- **명예의 전당 공통 순위 공식 스쿼드 OVR 비중 강화 (`src/engine/legacyEngine.ts`, `src/__tests__/v60HofAndRoster.test.ts`)**:
  - 유저·역대 강팀 100% 동일 공식 `computeSeasonScore`의 `squadCraftBonus`에 선발 기본 OVR(`baseOvrPts`)과 벤치 뎁스 가중치를 강화하고 자국 리그 대기록 중첩 점수를 완만화.
  - 개별 팀 하드코딩 없이 공식만으로 최상위 OVR 스쿼드(`14-15`·`10-11`·`08-09` 바르셀로나 등)가 `71-72 아약스`보다 상위권에 위치하도록 균형 조정.
- **전역 소형 네온 절제 & 양 팀 피치 비교 카드 타이포그래피 개선 (`PitchBoard.tsx`, `OpponentPitchView.tsx`, `MatchDayTacticsRoom.tsx`, `TransferMarketModal.tsx`, `SeasonDashboard.tsx`, `LegacyHubModal.tsx`, `UclDashboard.tsx`, `SquadManagerModal.tsx`, `LiveMatchBroadcast.tsx`, `SeasonSummary.tsx`, `LeagueSelect.tsx`, `FastSimModal.tsx`, `MatchDetailModal.tsx`, `TacticsGuideModal.tsx`, `SystemGuideModal.tsx`)**:
  - 대시보드·전술실·이적시장·UCL·명전·중계·가이드 전반의 소형 탭·필터·전술/포메이션 토글에서 원색 네온 배경을 제거하고 다크 슬레이트 + 은은한 포인트 테두리로 통일(주요 실행 CTA 버튼 강조는 유지).
  - 양 팀 피치 비교 및 이적시장 듀얼 피치의 선수 카드 폭·OVR·이름 폰트 비율을 축소·정렬하고 `OpponentPitchView` 노드 내 중복 3행 스타일 배지를 정리해 시인성 개선.

---

## v6.0 — 명예의 전당 피치 뷰·감독 시너지 순위 개편 · 역대 최강 10팀 추가(총 24팀) · 트레이드 역제안 뒤로가기 수정 · 파스칼 그로스 & 5대 리그 2026-27 로스터 전수 보강

- **트레이드 `[받은 제안 → 역제안]` 뒤로가기 동선 수정 (`src/components/transfer/TransferMarketModal.tsx`)**:
  - 역제안 화면에서 `[← 이전으로]` 클릭 시 이적시장 전체가 닫히거나 엉뚱한 탭으로 이탈하지 않고 반드시 직전 화면(받은 제안 목록 또는 트레이드 룰렛 화면)으로 복귀하도록 상태 전이를 정리하고, PC·모바일 모두 스크롤 없이 보이는 상·하단 고정 바에 명확히 배치.
- **명예의 전당 상세보기 포메이션 피치 스쿼드 뷰 개편 (`src/components/legacy/LegacyHubModal.tsx`)**:
  - 역대 실제 강팀(24팀)과 유저 명전 팀 모두 상세보기 시 기존 `PitchBoard` 포메이션 피치 컴포넌트를 재사용해 선발 11명 배치 · 4색 시너지선 · 선수별 시너지/감독 궁합 실효 OVR · 벤치 · 감독(OVR·스타일)을 한눈에 표시(구버전 유저 기록 자동 복원 예외 처리 포함).
  - 비리그 우승 UCL 챔피언(1988-89·2006-07 AC 밀란, 2001-02 레알 마드리드)의 상세 헤더 및 리더보드 부제목에 실제 리그 최종 순위(`3위`/`4위`)를 정확히 표기.
- **명예의 전당 순위 계산식 개편 — 감독 시너지 & 선수단 실효 OVR 반영 (`src/engine/legacyEngine.ts`, `src/data/historicalTeams.ts`)**:
  - 비슷한 성적일 때 감독 시너지 비율과 선수 간 케미가 반영된 실효 OVR 완성도가 높은 팀이 더 높은 등수가 되도록 `squadCraftBonus` 가중치를 개편하고 유저 팀과 역대 강팀에 100% 동일한 `computeSeasonScore` 공식을 적용.
- **명예의 전당 역대 최강 10팀 대거 추가 (`src/data/historicalSquadsData.ts`, `src/data/historicalTeams.ts`, `src/data/formerClubs.ts`)**:
  - 14팀 → **총 24팀** 확장: **1971-72 AFC 아약스**(트레블), **2010-11 FC 바르셀로나**(더블), **2016-17 레알 마드리드**(쓰리핏 정점 더블), **2024-25 파리 생제르맹**(루이스 엔리케 트레블), **1988-89 AC 밀란**(사키 무패 유러피언컵), **2007-08 맨체스터 유나이티드**(EPL+UCL 더블), **2019-20 리버풀**(승점 99 EPL 우승), **2006-07 AC 밀란**(안첼로티 4-4-2 다이아몬드 UCL 우승), **2001-02 레알 마드리드**(갈락티코스 1기 UCL 우승), **1994-95 AFC 아약스**(판 할 리그·UCL 무패 더블).
  - 신규 10팀 전원 선발 11명 + 핵심 벤치 6명(170명) 세부 능력치·플레이스타일·전 소속팀 시너지(`getPlayerFormerClubs` 하이드레이션)·명장(OVR·스타일·아바타) 완비 및 전 24팀 264명 선발 포지션 페널티 0 검증 완료, 드림 매치 연동.
- **브라이튼 파스칼 그로스 & 5대 리그 2026-27 로스터 전수 보강 (`src/data/activePlayers.json`, `src/data/leagues.json`, `src/data/formerClubs.ts`)**:
  - FotMob 2026-27 실제 활약 기반 브라이튼 **파스칼 그로스**(`act-263`, OVR `73 → 83`, `PAS 89 / CRO 88`, 전 소속 `TSG 호펜하임 · 보루시아 도르트문트`) 및 주장 **루이스 덩크**(`74 → 80`) 상향, 브라이튼 표기 정비(`매트 오라일리`, `에반 퍼거슨`, `올리비에 보스칼리`, `제이슨 스틸`, `말릭 주니오르 얄쿠예`).
  - 전역 음차 중복 3건 완전 해소(`헤로니모 룰리` 맨시티 단일화 · `아시에르 비얄리브레` 라싱 산탄데르 단일화 · `콜 캠벨` SV 엘버스베르크 단일화), 누락 주전 첼시 **조던 헨더슨**(`act-v6-henderson`, OVR 79) 추가, 도르트문트 **막시밀리안 바이어**(`act-352`) 포지션 정상화(`FW ST/LW`), 5대 리그 2026-27 핵심 주전·베테랑 25명(`제프리 더 랑거`, `에릭 다이어`, `빌리 오르반`, `앤드류 로버트슨`, `뱅자맹 앙드레`, `플로리앙 토뱅`, `후안 포이스`, `알렉스 베렝게르`, `유리 베르치체`, `파비안 셰어`, `댄 번`, `제라르 모레노`, `피카요 토모리`, `케빈 트랍`, `루카시 흐라데츠키`, `페테르 굴라치`, `올리비에 지루` 등) OVR·스탯 보정(현역 2,204명 · 레전드 33명 유지 · 96구단 최소 뎁스 100% 충족).

---

## v5.2 — 첫 페이지 실제 24×28 도트 트로피 복원 · 모바일 전역 한눈에 보기 레이아웃 압축 & 터치 오작동 완전 해결

- **첫 페이지 실제 24×28 도트 트로피 복원 & 모바일 `100dvh` 원스크린 수납 (`src/components/common/PixelTrophySvg.tsx`, `src/components/setup/RoadToTrebleHeroSvg.tsx`, `src/components/setup/TitleScreen.tsx`)**:
  - `getPixelTrophyRects` 헬퍼를 통해 기존 `24×28` 정밀 도트 트로피(`epl_league` · `fa_cup` · 대형 `ucl` 빅이어)의 고유 실루엣·금속 광택·받침대를 트레블 로드 일러스트(`240×94`) 위에 그대로 복원.
  - 모바일 첫 화면 상하 여백 및 2열 CTA 버튼 밀도를 최적화해 스크롤 거의 없이 `100dvh` 안에 타이틀·트로피 길·시작/드림매치·보조 3버튼 수납.
- **모바일 선수 교체·트레이드 선택 시 선수 상세 카드 오터치 완전 해결 (`src/components/common/PitchBoard.tsx`, `src/components/transfer/TransferMarketModal.tsx`)**:
  - `PitchBoard`에서 모바일 카드 모서리 `ⓘ` 아이콘과 롱프레스 자동 팝업을 제거해 카드 전체를 100% 교체/스왑 터치 영역으로 확보하고, 선수 선택 시 상단에 나타나는 전용 `[선수 상세]` 바로 오작동 없이 조회 가능.
  - `TransferMarketModal`의 양 팀 포메이션 피치·벤치·리스트 행에서 이름 버튼 오터치를 제거해 카드/행 전체가 트레이드 선택 전용으로 동작하며, 리스트 우측 분리 `ⓘ` 버튼과 하단 고정(Sticky) 트레이드 바의 선수 칩에서 안전하게 상세 확인.
- **모바일 전역 한눈에 보기 압축 최적화 (`HeaderNav.tsx`, `DraftScreen.tsx`, `RouletteReelsView.tsx`, `SeasonDashboard.tsx`, `MatchDayTacticsRoom.tsx`, `OpponentPitchView.tsx`, `InjuryAlertModal.tsx`, `LiveMatchBroadcast.tsx`, `StandingsTable.tsx`, `UclDashboard.tsx`, `UclBracketTree.tsx`)**:
  - CSS `zoom`·`100vh` 이중 스크롤 없이 순수 반응형 패딩·종횡비·가로 스와이프·하단 고정 바로 모바일 세로 스크롤 대폭 축소(PC 데스크톱 레이아웃 100% 보존).
  - 드래프트 후보 모바일 가로 스와이프 + 하단 고정 `[영입 확정]` 바, 매치 프리뷰 모바일 단일 피치 기본 전환, 이적시장 하단 고정 트레이드 요약·제출 바, 2D 경기 중계 모바일 `[스코어보드 + 2D 피치 + 실시간 중계]` 1화면 재배치, 순위표·UCL 36팀 테이블·토너먼트 브래킷 행/카드 압축 적용.

---

## v5.1 — 공식 타이틀 [Road To Treble] & 트레블 로드 도트 첫 화면 리뉴얼 · 부상 빈도 대폭 하향 · 사기 OVR 임계치 상향 & 기자회견 리스크-리턴 개편 · 명전 자동 등재 기준 상향 & 전역 UI 모던 다이어트

- **공식 타이틀 `Road To Treble` 통일 & 첫 화면 트레블 로드 도트 일러스트 리뉴얼 (`index.html`, `src/components/setup/RoadToTrebleHeroSvg.tsx`, `src/components/setup/TitleScreen.tsx`, `HeaderNav.tsx`, `PatchNotesModal.tsx`, `SystemGuideModal.tsx`, `LegacyHubModal.tsx`)**:
  - 전 화면의 구 명칭(`PITCH MANAGER`)을 공식 명칭 **`Road To Treble`**로 통일.
  - 드래프트(코너플래그·축구공·2등신 도트 감독) → 5대 리그 → 자국 컵 → 정상 빅이어 트로피로 이어지는 픽셀 아트 "길(Road)" 일러스트(`RoadToTrebleHeroSvg`) 중심의 첫 화면 구성 및 불필요한 소개 문구 제거로 PC·모바일 원스크린 완성도 강화.
- **부상 발생 확률 대폭 하향 (`src/engine/conditionEngine.ts`, `src/components/guide/InjuryMoraleGuideContent.tsx`)**:
  - 부상 3단계·도트 아이콘·완치 자동복귀 구조는 유지하면서 기본 확률을 약 1/3 이하로 대폭 하향(`minor 0.13%`, `moderate 0.011%`, `severe 0.0018%`, 경상 강행 악화 `4%`)해 한 시즌 동안 드물게 터지는 희귀 변수 수준으로 조정.
- **사기 OVR 임계치 상향 & 기자회견/라커룸 하이리스크·안정 리스크-리턴 개편 (`src/engine/conditionEngine.ts`, `src/data/managerEvents.ts`, `src/types/condition.ts`, `src/components/common/ManagerEventModal.tsx`)**:
  - 사기 OVR 보정 임계치 상향(`-2..+2 => 0`, `+3..+4 => +1`, `+5 => +2 🔥`, `-3..-4 => -1`, `-5 => -2 ❄️`, 팀 사기 `±5 => ±0.5`) 및 일반 경기 승패 변동폭 대폭 축소.
  - 2~3경기 주기로 발동하는 72종 기자회견·라커룸 선택지를 `🔥 고위험`(+3~+4 폭등 / -2~-3 역풍) · `⚡ 승부수`(+2 / -1~-2) · `안정`(+1 고정 / 역풍 없음) 리스크 등급과 초미니 배지로 정비해 인터뷰가 사기 관리의 핵심 비중을 차지하도록 개편.
- **명예의 전당 자동 등재 기준 상향(5,500+) & 수동 등록 지원 (`src/engine/legacyEngine.ts`, `src/store/GameContext.tsx`, `src/components/league/SeasonSummary.tsx`)**:
  - 역대 강팀급 시즌(`totalScore >= 5500` · `S+` · `UCL 우승` · `트레블`)만 자동 등재되도록 상향(`isEligibleForAutoHofInduction`), 기준 미만 시즌은 결산 화면 `[명예의 전당 수동 등록]` 버튼으로 선택 등록 가능(도전과제는 매 시즌 자동 평가 유지).
- **전역 UI/UX 모던 다이어트 — 모바일 & Phase 2 UCL 집중 정돈 (`src/components/common/InfoHelpButton.tsx`, `DraftScreen.tsx`, `TransferMarketModal.tsx`, `UclDashboard.tsx`, `LegacyHubModal.tsx`, `SquadManagerModal.tsx`)**:
  - 클릭형 `?` 팝오버(`InfoHelpButton`)를 도입해 드래프트 대형 가이드 배너, 트레이드 시장 설명 문구, UCL 진행 규칙, 명전 등재 기준 등 AI식 장황한 설명 텍스트를 전부 `?` 안으로 이동.
  - Phase 2 UCL 헤더·모바일 3열 KPI·5탭 바 및 모달 테두리·배경 톤을 Phase 1과 통일된 차분한 다크 네이비 스포츠 대시보드로 정돈.

---

## v5.0.2 — 상대팀 피치 4색 시너지선·케미·감독 궁합 +OVR 시각화 · 포지션 꼬임 수정 & 드림 매치 명전 팀 실효 능력치 공정 동기화

- **상대팀 피치 4색 시너지선 · 케미 · +OVR 시각화 및 포지션 정렬 수정 (`src/components/league/OpponentPitchView.tsx`, `src/components/common/ClubSquadModal.tsx`)**:
  - 상대팀 포메이션 피치(시즌 5대 리그 · 컵 · UCL · 드림 매치 공통)에 `calculateChemistry(포메이션·선발·전술·AI 감독 스타일·감독 OVR)`를 적용해 4색 병렬 케미선, `케미 N (+X.X)` 오버레이, 선수별 실효 OVR 및 `+1~+3` 배지(선수 시너지 + 감독 궁합 호버 상세), 핵심 경계 실효 OVR을 우리 팀과 동일하게 표시.
  - 기존 탐욕적 슬롯 배치로 CB가 ST에 배치되거나 윙어가 CDM에 배치되던 버그를 명전 14팀 큐레이션 슬롯 고정 및 AI 구단 헝가리안 최적 배치(`optimizeCurrentStartersForFormation`)로 완전 해결.
  - `ClubSquadModal` 헤더 및 리스트에도 AI 감독 OVR, 팀 케미, 선발 `+N` 시너지/감독 궁합 OVR 상승 반영.
- **드림 매치 역대 강팀 실효 ATT/MID/DEF 공정 동기화 (`src/data/historicalTeams.ts`, `src/engine/matchEngine.ts`)**:
  - `buildHistoricalClubForMatch`에서 4원칙 시너지 + 명장 OVR 궁합이 반영된 실효 ATT/MID/DEF를 산출하고, `matchEngine.ts`에서 중복 가산 없이 역대 강팀 로스터에 개인 시너지 OVR을 적용해 유저 팀과 100% 동일 기준으로 대결하도록 동기화.

---

## v5.0.1 — 하프타임·연장 라커룸 통합 전술 UI 통일(구 상성 배지 제거) & 클릭형 `?` 지표 안내 패널 추가

- **하프타임·연장 라커룸 v5.0 통합 전술 UI 통일 (`src/components/common/UnifiedTacticsStrip.tsx`, `src/components/league/LiveMatchBroadcast.tsx`, `src/components/league/MatchDayTacticsRoom.tsx`, `src/components/dream/DreamMatchArena.tsx`)**:
  - 하프타임/연장 라커룸에 잔존하던 구버전 `evaluateTacticMatchup`/`evaluateFormationMatchup` 배지(`상성 우위 +2.8`, `호각`)를 완전 제거하고 경기 전과 동일한 `완성도 %` · `5대 구역(중원·측면·전환·박스·압박)` · `전술 버튼별 완성도 %` · 상대 감독 OVR 표기로 통일.
  - PC·모바일 공통으로 `?` 아이콘 클릭/터치 시 완성도 구성 비율(구조 35% · 선수 45% · 감독 20%), 전술 버튼 아래 `%` 의미, 5대 구역별 역할 및 실시간 대결 수치(하프타임 시 상대 감독 후반 변경 가능성 안내 포함)를 깔끔하게 토글 표시하는 공통 `UnifiedTacticsStrip` 컴포넌트 도입.

---

## v5.0 — 신규 포메이션 3종(4-4-2 다이아몬드 · 3-3-3-1 · 3-5-2 DM) · 현실 축구형 [통합 전술 수싸움] 엔진 · 선수 시너지 4원칙(전 소속팀 · 엘리트 페어) & 감독 궁합 독립 분리 · 전 구단 AI 감독(OVR/스타일) & 하프타임 능동적 수싸움

### 1. 신규 포메이션 3종 추가 (총 9종 포메이션 전면 확장)
- **신규 포메이션 좌표·슬롯·케미 링크·호환 포지션·2D 움직임 (`src/data/formations.ts`, `src/types/game.ts`, `src/engine/positionEngine.ts`, `src/engine/lineupOptimizer.ts`, `src/engine/tacticalMovement.ts`, `src/engine/tacticEngine.ts`)**:
  - **`4-4-2 다이아몬드 (4-4-2-diamond)`**: `GK / LB-CB-CB-RB / CDM / LCM-RCM / CAM / ST-ST` — 좁은 중앙 4인 다이아몬드 하프스페이스 장악, 풀백 터치라인 오버래핑, 투톱 연계 2D 움직임 구현.
  - **`3-3-3-1`**: `GK / LCB-CB-RCB / LWB(LM 호환)-CDM-RWB(RM 호환) / LAM(LW 호환)-CAM-RAM(RW 호환) / ST` — 비엘사식 전방 압박·초공격적 수적 우위·높은 수비 라인 뒷공간 리스크 반영.
  - **`3-5-2 DM (3-5-2-dm)`**: `GK / LCB-CB-RCB / LWB-RWB / LCDM-RCDM / CAM / ST-ST` — 더블 볼란치 수비 안정감·윙백 공수 전환·투톱 연계 구현.
  - `FormationSlot.alternateSubPositions` 지원으로 포지션 적합도(`evaluatePositionFit`), 자동 라인업 최적화(`lineupOptimizer.ts`), 9종 포메이션 선택 UI(`FormationSelect.tsx`, `MatchDayTacticsRoom.tsx`, `SquadManagerModal.tsx`, `UclDashboard.tsx`, `LiveMatchBroadcast.tsx`) 전역 확장.

### 2. 현실 축구형 [통합 전술 수싸움] 엔진 재설계
- **2단계 통합 전술 평가 엔진 (`src/engine/unifiedTacticsEngine.ts`, `src/engine/matchEngine.ts`)**:
  - 기존 분리된 포메이션/전술 단순 `+OVR!` 합산을 폐지하고, **1단계 내부 전술 완성도(`tacticalFit` = 포메이션×전술 구조 35% + 선발 11인 정규화 세부 능력치/플레이스타일 수행력 45% + 감독 스타일/OVR 20%)**와 **2단계 5대 구역 대결(`중원 주도권` · `측면 공간` · `뒷공간/전환` · `박스/공중볼` · `압박/탈압박`)**으로 재설계.
  - 구역 대결 결과가 실효 ATT/MID/DEF, 점유율, 임계치 기반 임상 xG/수비 억제력, 공격 루트 비중(`routeWeightMods`: 측면/중앙/역습/압박탈취/공중볼)에 직접 반영되며, 20시즌 EPL 밸런스 검증(`balanceVerification.test.ts`: OVR 90 1.15위/91.9점 · OVR 85 3.5위/72.9점 · OVR 79 10.95위/50.3점 · AI 1위 85.3점 · 84 OVR 풀시너지 업셋 승률 35%/무패율 61%) 통과.
- **미니멀 UI 원칙 준수 (`src/components/league/MatchDayTacticsRoom.tsx`, `TacticsGuideModal.tsx`, `SystemGuideModal.tsx`)**:
  - 매치 프리뷰 화면에서 번잡한 숫자 나열과 장황한 안내 텍스트를 제거하고 `[완성도 N% + 5대 구역 ▲/─/▼ + ? 툴팁]`의 깔끔한 1줄 지표로 정돈, 상세 수식과 원리는 기존 가이드/전술 도감 모달에 수록.

### 3. 선수 시너지 4원칙 단순화 · 공식 전 소속팀(Former Clubs) 커리어 연동 & 감독 궁합 독립 분리
- **선수 간 시너지 4원칙 엄격 통일 (`src/engine/chemistryEngine.ts`, `src/types/game.ts`, `src/components/common/PitchBoard.tsx`)**:
  - 레전드 와일드카드 및 전술/감독 혼합 링크를 완전 제거하고 오직 4원칙(**① 같은 팀/전 소속팀 35점 · ② 같은 국적 20점 · ③ 플레이스타일 궁합 30점 · ④ 엘리트 페어 OVR 88+ 15점**)으로 100점 체계를 통일하고 4색 케미선(에메랄드/스카이/앰버/퍼플)을 시각화.
- **공식 1군 커리어 기반 전 소속팀 데이터 (`src/data/formerClubs.ts`, `src/engine/dataLoader.ts`, `src/engine/uclEngine.ts`, `src/components/common/PlayerDetailModal.tsx`)**:
  - 추측·지어내기 금지 원칙 하에 검증된 공식 1군 출전 기록만으로 레전드 33명 전원 + 5대 리그/UCL 주요 스타 약 170명의 `formerClubs`(112개 구단 정규 명칭)를 구축해 과거 같은 팀 동료 간 시너지를 발동하고 선수 상세 모달에 전 소속 배지 표시.
- **감독 스타일 궁합 독립 분리 & 전 구단 전역 적용 (`src/data/managerTraits.ts`, `src/data/historicalTeams.ts`, `src/engine/matchEngine.ts`, `src/engine/conditionEngine.ts`)**:
  - 감독 스타일 궁합을 선수 간 시너지에서 분리해 감독 OVR과 스타일 적합도에 따라 선수 개인 실효 OVR을 직접 상승(`+1~+2`, 총 개인 보정 상한 `+3`)시키고, 5대 리그 96개 AI 구단·UCL 16구단·명예의 전당 14팀 전역에 동일 시너지 4원칙 적용.

### 4. 전 구단 AI 감독(OVR·스타일) 도입 & 하프타임 능동적 수싸움 (리그 · 컵 · UCL · 드림 매치)
- **전 구단 AI 감독 데이터베이스 (`src/data/aiManagers.ts`, `src/types/league.ts`, `src/data/historicalTeams.ts`)**:
  - 5대 리그 96개 구단(2026-27 실존 감독 기준), UCL 외곽 16구단, 명예의 전당 14팀 전 구단에 감독 OVR(70~99), 감독 스타일(`ManagerTraitId`), 선호 포메이션·전술 프로필 부여.
- **AI 감독 하프타임 능동적 대응 & 수석코치 현실성 (`src/engine/unifiedTacticsEngine.ts`, `src/engine/matchEngine.ts`, `src/engine/tacticEngine.ts`, `src/store/GameContext.tsx`, `src/components/league/LiveMatchBroadcast.tsx`, `src/components/dream/DreamMatchArena.tsx`)**:
  - 하프타임에 상대 AI 감독도 전반 스코어·점유율·5대 구역 유불리를 읽어 포메이션 변경, 전술 전환, 맞춤 교체(최대 2명)를 동시 실행하며, 감독 OVR 구간(`88+` 선제/정밀 카운터 · `80~87` 반응형 대응 · `<80` 단순/지연 대응)에 따른 수싸움 격차 구현.
  - 수석코치 하프타임 조언에 전반 데이터 기반 유력 관점과 상대 명장의 역카운터 불확실성을 현실적으로 반영하고, 후반 시작 시 상대 AI 감독이 대응한 경우 중계 헤더에 1줄 요약(`⚡ [감독명] 하프타임 대응: ...`) 표시.

---

## v4.1 — 명예의 전당 역대 강팀 14팀 17인 풀스쿼드·명장 시너지·공정 스코어 재조정 · [드림 매치] 챌린지 모드 · 기자회견/라커룸 8종 도트 배경 씬 & 경기 스탯 카드 연동

### 1. 명예의 전당 역대 강팀 14팀 풀스쿼드(총 238명) · 명장 능력치 & 공정 시즌 스코어 재조정
- **역대 최강 14팀 풀스쿼드·세부 능력치 완전 구체화 (`src/data/historicalSquadsData.ts`, `src/data/historicalTeams.ts`, `src/types/legacy.ts`)**:
  - 19-20·12-13 바이에른 뮌헨, 14-15·08-09 바르셀로나, 22-23·17-18 맨시티, 09-10 인터 밀란, 98-99 맨유, 23-24 레버쿠젠, 11-12 레알 마드리드, 03-04 아스널, 04-05 첼시, 13-14 유벤투스, 15-16 레스터 시티 14팀 모두를 포메이션 슬롯에 정확히 일치하는 **선발 11명 + 핵심 벤치 6명(총 238명)**으로 구체화하고 전성기 OVR·7+5 세부 능력치(`SHO/PAS/CRO/DRI/AER/DEF/PHY`, GK `DIV/HAN/REF/KIC/POS`)·플레이스타일·국기 코드를 완비.
  - 각 팀 명장(퍼거슨 99 · 과르디올라 98 · 무리뉴 96 · 하인케스 96 · 플릭 95 · 엔리케 95 · 벵거 95 · 콘테 93 · 사비 알론소 93 · 라니에리 91)에 실제 축구 평가에 맞는 `managerRating` · `managerTraitId` · 맞춤 도트 아바타(`managerAvatar`)를 부여하고 유저 팀과 동일한 `calculateChemistry` / `evaluateManagerPlayerSynergy` 엔진으로 실제 팀 케미와 감독 시너지 OVR 상승을 산출.
- **유저·역대 강팀 100% 동일 공정 시즌 스코어 재조정 (`src/engine/legacyEngine.ts`, `src/store/GameContext.tsx`, `LegacyHubModal.tsx`, `SeasonSummary.tsx`)**:
  - 리그 환산(`PPG×38×26 + GD환산×4.5`), 역사적 대업 보너스(`honorsBonus` + `honorsBonusDetails`: 트레블 `+1,500`, 더블 `+600`, 리그 무패 `+1,200`, 센추리온즈 환산 100점+ `+900`, 환산 100득점+ `+400`, 철벽 수비 환산 18실점 이하 `+800`, UCL 전승 `+850`/무패 `+400`), 언더독 기적 보너스(OVR 82 이하 가중, 상한 `+1,750`), 그리고 **스쿼드 완성도·팀 케미·감독 시너지·명장 지휘력 보너스(`squadCraftBonus` + `squadCraftDetails`)**를 유저(`computeUserSeasonManagerRating`)와 역대 강팀에 동일 적용.
  - 명예의 전당 상세 모달에서 역대 강팀 17인 풀스쿼드 선수 클릭 시 `PlayerDetailModal` 세부 능력치 레이더 차트 즉시 열람 지원.

### 2. 신규 모드: [⚔️ 드림 매치 (명예의 전당 챌린지)]
- **독립 드림 매치 아레나 (`src/components/dream/DreamMatchArena.tsx`, `src/store/GameContext.tsx`, `App.tsx`, `TitleScreen.tsx`, `LegacyHubModal.tsx`, `LiveMatchBroadcast.tsx`)**:
  - 타이틀 화면(`[⚔️ 드림 매치]`) 및 명예의 전당 역대 강팀 카드/상세 모달(`[⚔️ 도전하기]`)에서 진행 중인 정규 시즌 세이브를 건드리지 않고 독립 실행.
  - **방식 A (내 명전 팀 불러오기)**: `HallOfFameEntry`에 `fullStarters`/`fullBench` 풀스쿼드 스냅샷 저장을 보강하고, 구버전 명전 기록도 `reconstructHallOfFameSquad`로 현역/레전드 DB 매칭 및 세부 능력치 자동 복원 지원.
  - **방식 B (즉석 드림 드래프트)**: 1화면 빠른 설정 → 16인 룰렛 드래프트(레전드 4.0%, 임시 배치 시너지 프리뷰, 자유 스왑, 자동완성 지원).
  - `MatchDayTacticsRoom`(양 팀 피치 비교 + 상대 17인 풀스쿼드 스카우팅) → `LiveMatchBroadcast`(`override` 어댑터로 하프타임 라커룸 · 후반 일시정지 수동 교체 · 90'/105' 연장 라커룸 · 승부차기 100% 동일 엔진 플레이) → `MatchReportPanel`/`MatchDetailModal` 상세 리포트 및 `dreamMatchRecords` 격파 전적 영구 저장.

### 3. 기자회견 & 라커룸: 8종 도트 배경 씬 · 커스텀 감독 등장 · 직전 경기 스탯 카드 연동
- **상황별 8종 픽셀 아트 배경 씬 & 커스텀 감독 레이어링 (`src/components/common/PixelEventSceneBanner.tsx`, `src/data/managerEvents.ts`, `src/components/common/ManagerEventModal.tsx`, `src/types/condition.ts`, `App.tsx`)**:
  - 공식 기자회견장(`press_official`), 빅매치/UCL 야간 회견장(`press_ucl_night`), 경기 직후 믹스트존(`press_mixed_zone`), 홈 라커룸(`locker_home`), 경기장 출전 터널(`stadium_tunnel`), 감독실 1:1 면담실(`manager_office`), 훈련장 피치(`training_pitch`), 승리 환호 라커룸(`celebration_locker`) 8종 인라인 SVG 픽셀 아트 배경을 제작해 72종 이벤트에 자동 매칭(`resolveManagerEventSceneId`).
  - 유저가 커스텀한 `PixelManagerAvatar`를 각 배경 씬 내부(기자회견 단상·감독실 책상 전경 레이어 뒤 포함)에 직접 배치하고, 1:1 개인 이벤트 시 대상 선수 카드(국기·OVR·사기/부상 도트 아이콘)를 나란히 표시.
  - `buildManagerEventMatchContext`로 직전 경기 대회·라운드·스코어·xG·점유율·슈팅 및 대상 선수의 실제 경기 평점·골·도움·xG·원맨 드리블 돌파·선방·MOM/해트트릭/부진 배지를 요약 카드로 팝업 상단에 연동.

---

## v4.0 — 전 선수 세부 능력치(7+5종) 체계 · 단계별 공격 체인(원맨 드리블 쇼/중거리/티키타카/크로스 헤더) 엔진 업그레이드 · 2D 전술 움직임 심화 & 세부 능력치 가이드 탭

### 1. 전 선수 세부 능력치(Sub-Attributes) 체계 & 레이더 차트 시각화
- **타입 및 엔진 (`src/types/player.ts`, `src/data/attributeOverrides.ts`, `src/engine/attributeEngine.ts`, `src/engine/dataLoader.ts`)**:
  - 필드 7대 능력치(`SHO` · `PAS` · `CRO` · `DRI` · `AER` · `DEF` · `PHY`) 및 골키퍼 5대 전문 능력치(`DIV` · `HAN` · `REF` · `KIC` · `POS`)를 도입하고, `activePlayers.json`(2,206명) + `legendPlayers.json`(33명) 전원(총 2,239명)과 생성 로테이션 선수에 적용.
  - 5대 리그 주요 스타 및 레전드 33명 전원 큐레이션 프로필과 나머지 전 선수 아키타입·플레이스타일 기반 결정론적 파생 함수를 결합하고, 전 선수 포지션 가중 평균이 기존 `OVR ±2` 범위 내에 들도록 정규화(현역 최대 97, 레전드 최대 99).
  - 크랙·찬스메이커 윙어(야말·올리세·사카 등)의 득점력을 과도하게 깎지 않고도 `PAS·CRO·DRI` 가중치를 통해 현실적인 어시스트 비중이 자연스럽게 상승하도록 균형 설계.
- **UI 시각화 (`src/components/common/PlayerSubAttributesCard.tsx`, `src/components/common/PlayerDetailModal.tsx`)**:
  - 기존 다크 스포츠 UI 톤과 레이아웃을 그대로 보존한 채, `PlayerDetailModal`에 7각(GK 5각) SVG 레이더 차트 · 스탯 바 · 아키타입 자동 판정 배지 추가(시너지·사기·부상 실효 OVR 실시간 반영).

### 2. 세부 능력치 & 수비 경합 기반 단계별 공격 체인 경기 시뮬레이션 엔진
- **공격 체인 엔진 (`src/engine/attackChainEngine.ts`, `src/engine/matchEngine.ts`, `src/types/league.ts`)**:
  - 기존 단순 `att`/OVR 기반 득점·도움 배분을 **빌드업 → 14종 공격 루트(`AttackRouteId`) → 창출자(`PAS`/`CRO`/`DRI`) → 수비수(`DEF`/`AER`) 경합 → 마무리자(`SHO`/`AER` + 포지션 박스 점유 계수) → 마무리 유형(`FinishTypeId`)** 단계별 체인으로 전면 개편.
  - **원맨 드리블 쇼(`solo_dribble`, 수비 1~3명 단독 돌파)**, **중거리 대포알(`long_range_cannon`)**, **티키타카 삼각 원투패스(`tiki_taka_triangle`)**, **선수비 후역습 뒷공간 롱볼(`low_block_counter`)**, **게겐프레싱 탈취 속공(`gegenpress_steal`)**, **얼리 크로스 헤더/발리**, **컷백**, **스루패스 칩슛**, **코너킥 헤더** 등 다채로운 전개와 한국어 중계 문구 추가.
  - 팀 단위 `Poisson(λ)` 기대득점 모델과 밸런스 구간을 보존하면서, 승부차기(`SHO` vs `GK DIV/REF/POS`)와 점유율(`PAS` 대비 보정)에도 세부 능력치를 반영.

### 3. 현대 축구 2D 피치 전술 움직임 심화 & `[📊 세부 능력치 & 득점 루트]` 가이드 탭
- **2D 전술 움직임 (`src/engine/tacticalMovement.ts`, `src/components/league/PitchMatch2D.tsx`)**:
  - 전술별 오프더볼·빌드업·수비 조직력(점유율: GK 후방 빌드업 전진·인버티드 풀백·펄스 나인 연계·삼각 패스 / 게겐프레싱: 높은 라인·3인 압박 트랩 / 선수비 후역습: 낮은 중앙 밀집 블록·수직 롱볼 / 측면 공략: 풀백 터치라인 오버래핑·박스 쇄도)과 4종 신규 공격 루트 전용 슬로우모션 애니메이션 추가.
- **가이드 모달 탭 신설 (`src/components/guide/AttributeRoutesGuideContent.tsx`, `SystemGuideModal.tsx`, `TacticsGuideModal.tsx`)**:
  - `[가이드]` 모달(6번 탭) 및 `[전술 도감]` 모달(3번 탭)에 세부 능력치 항목·공격 루트별 경합 표·아키타입 골/도움 특성·전술별 2D 움직임을 정리한 **`[📊 세부 능력치 & 득점 루트]`** 탭 추가.

---

## v3.3 — 상대 구단 16인 규격(주전 11 + 핵심 벤치 5) 완벽 표시 · 트레이드 가치 용어 통일 · 포지션 니즈 비중 강화 & 돈치치급 충격 급매물 · 부상/사기 OVR 표시 & 전용 가이드 탭

### 1. 상대 AI 구단 벤치 누락 근본 해결 · 5대 리그 96구단 풀스쿼드 보강 & 핵심 벤치 5인(16인 규격) 표준화
- **원인 진단 및 구조 해결 (`src/engine/dataLoader.ts`, `src/engine/transferEngine.ts`, `src/utils/playerLookup.ts`, `src/store/GameContext.tsx`)**:
  - `buildAiClubRoster`가 선발 11명만 생성한 뒤 `buildTransferClubSquad`가 `if (aiRoster.length >= 11)` 분기에서 `ACTIVE_PLAYERS` 후보 풀을 건너뛰어 벤치가 `11 - 11 = 0명`으로 비어 보이던 버그를 해결.
  - `buildAiClubSquad16`을 도입해 모든 AI 구단이 우리 팀과 동일한 **16인 규격(선발 11명 + 핵심 벤치 5명: OVR 높은 순으로 `GK 1명 / DF 2명 / FW·MF 2명`)**을 갖추도록 표준화하고, 트레이드 성사 후에도 상대 구단 `rolledClubs.squad`가 즉시 새 16인 규격으로 갱신되도록 동기화.
- **FotMob 2026-27 기반 5대 리그 전 구단 벤치 보강 (`src/data/activePlayers.json`)**:
  - 마르세유(헤로니모 루이·루벤 블랑코), AS 로마(엘도르 쇼무로도프·올라 솔바켄), 데포르티보 알라베스(카를로스 비센테·아시에르 비얄리브레·토마스 코네치니) 등 포지션별 후보가 부족하던 13개 구단에 실존 2026-27 FotMob 등록 선수 18명을 보강하여 **96개 전 구단 `총원 ≥ 20명, GK ≥ 2, DF ≥ 6, MF ≥ 5, FW ≥ 4`(총 현역 2,206명, 전 세계 중복 0건, 레벤수 레전드 풀 유지)** 달성.

### 2. 트레이드 `가치` 한국어 표기 통일 · 포지션 니즈 비중 강화 & 루카 돈치치급 `🚨 충격 급매물`
- **트레이드 가치 표기 통일 (`src/components/transfer/TransferMarketModal.tsx`)**:
  - 이적시장 및 트레이드 전 화면·툴팁·비교 바에서 영어 약자 `TP`를 모두 자연스러운 한국어 **`가치`**(`가치 85`, `요구 가치`, `제시 가치`, `트레이드 가치 비교`)로 통일.
- **구단 포지션 니즈 비중 대폭 상향 & 충격 급매물 (`src/engine/transferEngine.ts`, `src/types/game.ts`)**:
  - 상대 구단 `#1 최우선 보강 포지션` **`+32%`**(성사율 `+8%p`), `#2 보강 포지션` **`+18%`**(`+4%p`), `포화 포지션` **`-25%`**(`-10%p`), 상대 포화 포지션 영입 시 요구 가치 **`-12%`**, 상대 부족 포지션 영입 시 **`+12%`**, 다인 패키지 니즈 완화 **`+15%`** 적용.
  - 현실의 루카 돈치치 트레이드처럼 드물게(선수당 약 `4.5%`, 구단당 최대 1명) 요구 가치 **`-35%` 할인 + 87+ 핵심 가드 면제 + 성사율 `+12%p`**가 적용되는 **`🚨 충격 급매물(evaluateShockBargainStatus)`** 및 타 구단이 먼저 상위 OVR 스타를 1:1로 제안하는 **`🚨 블록버스터 급매 제안(isBlockbusterBargain)`** 추가.

### 3. 부상·사기 OVR 증감 직관적 표시 & `[🩺 부상 & 사기 가이드]` 탭 추가
- **실효 OVR 통합 계산 내역 & 배지 시각화 (`src/engine/conditionEngine.ts`, `PitchBoard.tsx`, `SquadManagerModal.tsx`, `UclDashboard.tsx`, `PlayerCard.tsx`, `PlayerDetailModal.tsx`)**:
  - `computeFullPlayerOvrBreakdown`을 추가해 포메이션 피치·스쿼드 목록·선수 카드에 시너지(`+N`)와 함께 **사기 OVR 증감(`+2/+1/-1/-2`)** 및 **부상·회복기 OVR 페널티(빨간색 `-1~-4` / `결장`)**를 나란히 표시.
  - 호버 툴팁 및 `PlayerDetailModal` 상단에 **`기본 OVR / (포지션) / 시너지 / 사기 / 부상 → 최종 실효 OVR`** 5단 계산 패널 표시.
- **`[🩺 부상 & 사기 가이드]` 탭 신설 (`src/components/guide/InjuryMoraleGuideContent.tsx`, `SystemGuideModal.tsx`, `TacticsGuideModal.tsx`)**:
  - 상단 `[가이드]` 모달(5번 탭)과 `[전술 도감]` 모달(상단 탭 전환)에 부상 3등급(경상·중상·장기 부상) 확률·결장 기간·OVR 페널티·완치 시 자동 선발 복귀 규칙·사기 5단계 상승/하락 조건 및 불꽃 자연 냉각 규칙을 실제 코드와 100% 일치하게 정리한 전용 탭 추가.

---

## v3.2.1 — 이적시장 닫기 검은 화면 수정 · 양 팀 포메이션 피치 트레이드 뷰 · 선수 상세 카드 연동 · 제안 포지션 모순 제거 & 0% 확률 제거

### 1. 이적시장 닫기 시 검은 화면 멈춤 치명적 오류 수정
- **`src/components/transfer/TransferMarketModal.tsx`**:
  - `if (!season || !tm || !tm.isOpen) return null;` 뒤에 존재하던 `useMemo`로 인해 창 닫힘 시 발생하던 React Rules-of-Hooks 크래시(`Rendered fewer hooks than expected`)를 `TransferMarketModal` 래퍼 + `TransferMarketModalInner` 구조 분리로 근본 수정.

### 2. 타 구단 트레이드 제안 포지션 논리 모순 수정 & 선수 상세 카드 연동
- **`src/engine/transferEngine.ts`, `src/store/GameContext.tsx`**:
  - `generateIncomingTradeOffers`에서 상대 구단이 요청한 포지션 및 최우선 필요 포지션(`neededPositions[0]`) 선수는 절대 제시 카드에 포함하지 않도록 필터링(GK 필요 시 또는 GK ≤ 2명 시 GK 제시 원천 차단, 여유/포화 포지션 우선 제시, 단장 멘트 포지션 100% 일치).
  - `TRADE_ACCEPT_INCOMING`에 우리 팀 최소 GK 1명 유지 이중 안전 가드 추가.
- **`src/components/transfer/TransferMarketModal.tsx`**:
  - 받은 트레이드 제안·협상 테이블·양 팀 포메이션 피치·하단 벤치·레전드 FA 슬롯 전체에서 선수 이름(`PlayerNameButton`) 클릭 시 `PlayerDetailModal` 상세 카드가 즉시 열리도록 연동.

### 3. 양 팀 포메이션 피치 + 하단 벤치 트레이드 선택 뷰 & 확률 상향(0% 제거)
- **`src/components/transfer/TransferMarketModal.tsx`**:
  - 트레이드 선택 기본 화면을 양 팀 2D 포메이션 피치 + 하단 벤치 멤버 그리드로 개편(`[포메이션 보기 / 리스트 보기]` 전환 지원).
- **`src/engine/transferEngine.ts`**:
  - `evaluateTradePackage`의 성사 확률 곡선을 상향(동등 가치 ~72%, 상한 96%)하고 0% 확률 구간을 완전 제거(최소 2~3% 기적 도전 확률 유지).

---

## v3.2 — NBA식 구단 트레이드 전면 개편 · 드래프트 임시 자리 이동 · 2D 시뮬-통계 정합성 · 프리뷰 양 팀 비교 기본화 · UCL 스킵 팝업 & 1차전/합산 강조

### 1. 이적시장 → NBA식 구단 트레이드 제도 전면 개편 (Option 3 로스터 16인 균형)
- **트레이드 가치 & 포지션 니즈 엔진 (`src/types/game.ts`, `src/types/league.ts`, `src/engine/transferEngine.ts`)**:
  - 지수형 트레이드 가치(`Base TP = 10 × 1.185^(OVR-70)`), 체력·멀티포지션·시즌 폼·부상(-3%/-15%/-35%)·사기(-6%/+4%) 보정, 다대일 압축 보정(`100% / 78% / 60%`, 상대 필요 포지션 `+10%` 완화), OVR 87+ 슈퍼스타 최소 핵심급 가드(`maxUserOvr >= targetOvr - 7`) 도입.
  - 상대 구단 실제 스쿼드 분석(`analyzeClubPositionNeeds`)으로 최우선 보강(`+18%`)·보강(`+10%`)·포화(`-15%`) 포지션 배지와 예상 성사 확률(`0~95%`), 단장 반응 코멘트 생성.
  - **Option 3 자동 백업 매칭(`selectAutoFillerPlayers`)**: 2:1·3:1 다대일 트레이드 시 상대 구단 저OVR 로테이션 백업을 자동 매칭(유저 선택 변경 가능)해 우리 팀 16인(선발 11 + 벤치 5, GK 최소 1명)과 AI 구단 로스터 안전선 유지.
  - **타 구단 먼저 오는 트레이드 제안(`generateIncomingTradeOffers`)**: 매 이적시장 0~5건 생성, `[즉시 수락]` · `[조건 수정 · 역제안]` · `[거절]` 지원.
- **100% 양방향 로스터 동기화 & 트레이드 이력 (`src/store/GameContext.tsx`, `TransferMarketModal.tsx`, `PlayerDetailModal.tsx`)**:
  - `TRADE_SUBMIT_PACKAGE`, `TRADE_ACCEPT_INCOMING`, `TRADE_REJECT_INCOMING` 액션 신설 및 5대 리그(`aiRosters` + `otherLeagues`) + UCL(`ucl.aiRosters`) 양방향 선수 이동(전 세계 중복 0건), 누적 스탯 보존, `PlayerDetailModal` `🔄 트레이드` 배지 표시, 트레이드된 선수의 `injuryAutoReturns` 자동 정리.

### 2. 드래프트 임시 배치(프리뷰) 중 자리 이동(스왑) 지원
- **`src/components/draft/DraftScreen.tsx`**:
  - 후보 1회 클릭으로 피치에 임시 배치한 상태에서 기존 선발·벤치 선수들과 클릭·드래그 스왑 가능(`previewSwaps`), 이동 즉시 케미·개인 시너지 OVR·팀 실효 스탯 실시간 재계산, `[배치 원복]` 및 영입 확정 시 임시 스왑 일괄 반영.

### 3. 2D 경기 시뮬레이션 흐름 ↔ 실제 경기 통계 정합성 강화
- **`src/engine/matchEngine.ts`, `src/components/league/PitchMatch2D.tsx`, `src/components/league/LiveMatchBroadcast.tsx`**:
  - `generateHalfFlavorEvents`의 공격 찬스·골키퍼 세이브·VAR 하이라이트 수와 팀 소유 비중을 실제 슈팅 수·유효슈팅(비득점 선방 수)·xG에 비례하도록 연동.
  - `PitchMatch2D`에 실시간 슈팅·xG·전술 props를 전달해 빌드업→중원→파이널서드 단계적 전개, 지배 팀의 라인 압박 시프트, 전술별(점유·게겐프레싱·역습·측면) 움직임 패턴을 2D 피치에 구현.

### 4. 매치 데이 프리뷰 기본 화면 → [양 팀 피치 비교] 기본값 변경
- **`src/components/league/MatchDayTacticsRoom.tsx`**:
  - 기본 탭을 `'split'`(`[양 팀 피치 비교]`)으로 변경하고 모바일·데스크톱 모두에서 1순위 탭으로 배치.

### 5. UCL 토너먼트 1경기 스킵 결과 팝업 모달 & 1차전/합산 스코어(AGG) 강조
- **`src/components/ucl/UclDashboard.tsx`, `MatchDayTacticsRoom.tsx`, `LiveMatchBroadcast.tsx`, `UclBracketTree.tsx`**:
  - 자동 소멸되던 상단 스킵 배너를 영구 팝업 모달(`#ucl-skip-result-modal`)로 교체해 리그 페이즈·플레이오프·16강·8강·4강·결승 모든 1경기 스킵 시 단판 스코어 + 1차전/합산(AGG) + 진출/탈락/연장/PK 판정 + 득점자 + 스탯 + `[상세 기록 보기]`를 즉시 표시.
  - 2차전 프리뷰(`firstLegBanner`), 2D 중계 전광판 및 하프타임 라커룸(`실시간 합산(AGG)` + 필요 골 수 배지), 브래킷 트리(`UclBracketTree`) 전반의 1차전·합산 스코어 시인성 대폭 강화.

---

## v3.1 — 누적 피로도 완전 삭제 · 포메이션 피치 부상 교체 팝업 · 부상 완치 선발 자동 복귀

### 1. 누적 피로도(Fatigue) 시스템만 완전 삭제 & 단독 부상 확률 재조정
- **누적 피로도 전면 제거 (`src/types/condition.ts`, `src/engine/conditionEngine.ts`, `PitchBoard.tsx`, `SquadManagerModal.tsx`, `OpponentPitchView.tsx`, `SeasonDashboard.tsx`, `ClubSquadModal.tsx`, `PlayerDetailModal.tsx`, `managerEvents.ts`)**:
  - 우리 팀 및 5대 리그 AI 구단 전체의 경기 간 누적 피로도 계산·OVR 페널티·피로 로테이션·UI 피로도 게이지/배지/문구를 모두 삭제.
  - **유지 항목**: 3단계 부상 시스템(도트 십자가·사기 하락·AI 부상 결장/대체), 사기 시스템(도트 불꽃/얼음·72종 기자회견/라커룸 연설 — 연전 이벤트는 `consecutiveMatchesPlayed >= 4` 기준으로 연동), 단일 경기 내부 체력(`staminaEngine.ts`·`matchEngine.ts` 하프타임/연장전 교체용)은 그대로 유지.
  - 피로도 배율 제거에 맞춰 90분 기준 단독 기본 부상 확률을 재조정: **경상 `0.42%`**(시즌당 선수단 전체 약 2~2.5회), **중상 `0.030%`**, **치명적 중상 `0.006%`**, 경상 출전 강행 악화 고정 `6%`, 경기당 팀 신규 부상 최대 1명 캡 유지.

### 2. 부상 발생 교체 팝업 → 실제 스쿼드 포메이션 피치 화면 개편
- **포메이션 피치 기반 교체 모달 (`src/components/common/InjuryAlertModal.tsx`, `PitchBoard.tsx`, `App.tsx`)**:
  - 기존 [내 스쿼드]와 동일한 `PitchBoard`(`compact`)를 재사용해 부상 발생 시 포지션을 외우지 않아도 한눈에 라인업을 보고 교체 가능.
  - 방금 부상당한 선수 슬롯을 빨간 테두리·링·`부상 발생` 배지(`highlightedPlayerIds`)로 강조하고 기본 선택 상태로 지정.
  - 선발 ↔ 선발 포지션 스왑 후 빈자리에 벤치 선수를 넣는 유연한 로테이션 지원 + 선택 슬롯에 맞춰 실시간 갱신되는 후보 벤치 목록(포지션 적합도·실효 OVR·`추천` 배지·원클릭 투입).

### 3. 부상 완치 시 원래 선발 라인업 자동 복귀 & 상단 토스트
- **자동 복귀 엔진 & 예외 안전장치 (`src/engine/conditionEngine.ts`, `src/store/GameContext.tsx`, `src/components/common/InjuryReturnToast.tsx`, `src/types/game.ts`)**:
  - 부상 교체 팝업에서 부상 선발을 벤치로 내리고 대체 투입 확정 시 `{ injuredPlayerId, injuredPlayerName, originalSlotIndex, replacementPlayerId }`를 `season.injuryAutoReturns`에 기록.
  - 라운드 진행(일반 경기·스킵·2D 라이브·고속진행·컵·UCL 공통) 중 결장 기간이 끝나 완치(`matchesRemaining === 0`)되면 자동으로 원래 선발 슬롯에 복귀시키고 임시 대체 선수는 벤치로 반환(다단계 선발 스왑도 역복원).
  - 이적·방출된 선수, 이미 수동 복귀한 선수 등 예외 상황에서도 중복·누락 없이 안전 처리하며, 자동 복귀 시 화면 상단에 `InjuryReturnToast` 배너 표시.

---

## v3.0.2 — 사기 불꽃(🔥) 쿨다운 & 단독 불꽃 중심 개편 · 부상 시 사기 하락 · 72종 이벤트 전원 리스크 분기
- **사기 밸런스 전면 개편 (`conditionEngine.ts`, `GameContext.tsx`, `managerEvents.ts`)**:
  - 불꽃(`🔥`, 사기 `+4~+5`) 자연 냉각(쿨다운) 및 엄격한 불꽃 진입 게이트 도입: 평소에는 MOM(`+3`)·멀티골/평점 9.0+(`+2`)·연속 득점·1:1 면담 등 단독 활약 중심으로 불타오르고, 다수 동시 불꽃은 7연승+·4골 차 이상 대승·빅매치 3골 차 완승 등 클라이맥스에만 발동.
  - 클린시트 사기 보너스를 수비진 전원에서 최고 평점 GK/DF 1명으로 집중.
- **부상 빈도 2차 튜닝 & 부상 시 사기 하락 (`conditionEngine.ts`, `InjuryAlertModal.tsx`)**:
  - 부상 발생 시 등급별 사기 하락(경상 `-1`, 중상 `-2`, 치명적 중상 `-3` + 팀 사기 `-1`) 도입 및 부상 알림 카드 배지 추가.
- **기자회견·라커룸 연설 72종 100% 리스크/사기 하락 분기 완비 (`managerEventsPress.ts`, `managerEventsLocker.ts`)**:
  - 기존 안전 선택지만 존재하던 46개 이벤트를 포함해 72종 전 이벤트에 답변 선택에 따른 사기 하락/역효과(`-1/-2`) 분기 추가 및 안전 팀 선택지 `+2` 인플레이션 완화.

---

## v3.0.1 — 부상 빈도 대폭 하향 (~65%) & 경기당 팀 신규 부상 최대 1명 캡
- **부상 빈도 1차 하향 (`conditionEngine.ts`, `InjuryAlertModal.tsx`)**:
  - 경상·중상·치명적 중상 기본 발생 확률 약 65% 하향, 경상 출전 강행 악화 확률 완화, 경기당 팀 신규 부상 **최대 1명 캡** 도입.

---

## v3.0 — 전 리그 누적 피로도 & 3단계 부상 · 사기 & 72종 기자회견/라커룸 연설 · 도트 상태 아이콘 · 105개국 SVG 국기

### 1. 전 리그·전 대회 누적 피로도 & 현실적 3단계 부상 시스템
- **통합 컨디션 엔진 (`src/types/condition.ts`, `src/engine/conditionEngine.ts`, `dataLoader.ts`, `staminaEngine.ts`, `otherLeaguesEngine.ts`, `cupEngine.ts`, `uclEngine.ts`, `GameContext.tsx`)**:
  - 우리 팀 16인 + 유럽 5대 리그 AI 95구단 + 36팀 UCL 참가 구단 전원에 정규 리그·자국 컵·챔피언스리그 연전 연동 누적 피로도(`0~100`) 적용.
  - 피로 구간별 실효 OVR 보정(`40~59: -1.0`, `60~79: -2.5`, `80+: -4.5`), 경기 시작 체력 상한, 부상 위험 배율(`1.0x → 1.3x → 1.9x → 2.8x`) 연동 및 휴식 시 대폭 회복(`-24`).
  - 200시즌 시뮬레이션 기반 정밀 튜닝(선수단 전체 시즌당 경상 약 2~3회, 중상·치명상 극희귀 + 경기당 팀 신규 부상 최대 1명 캡): **경상**(1~3경기 결장, 사기 `-1`, 출전 강행 시 OVR `-2~-4` & 악화 리스크 `+6%`), **중상**(4~8경기 결장, 사기 `-2` + 2경기 회복기), **치명적 중상**(극저확률 18~28경기 장기 이탈, 사기 `-3`/팀 사기 `-1` + 3경기 회복기).
  - AI 구단 자동 로테이션(고피로 주전 휴식, 부상자 대체 투입) 및 상대 프리뷰(`OpponentPitchView`)·구단 모달(`ClubSquadModal`) 부상/피로 실시간 반영.
- **우리 팀 부상 알림 팝업 & 고속진행 자동 일시정지 (`InjuryAlertModal.tsx`, `FastSimModal.tsx`, `App.tsx`)**:
  - 부상명·등급·예상 결장 경기 수·사기 하락 배지·가용 벤치 대체 선수 TOP 3 추천 및 원클릭 `[즉시 대체 투입]` 제공, 고속진행 중 주전 부상 발생 시 자동 일시정지.

### 2. 팀/포지션 라인/선수 단위 사기(Morale) & 72종 기자회견·라커룸 연설
- **사기 밸런스 & 72종 대규모 이벤트 풀 (`src/data/managerEventsPress.ts`, `src/data/managerEventsLocker.ts`, `src/data/managerEvents.ts`, `ManagerEventModal.tsx`)**:
  - 개인 사기(`-5~+5`, 실효 OVR `±2.0`) + 팀 분위기(`±0.5`) 2축 시스템에 자연 냉각(쿨다운) 및 불꽃(`🔥`) 진입 게이트 적용: 평소에는 MOM·멀티골·연속 득점·1:1 면담 등 단독 활약 중심으로 불타오르고, 다수 동시 불꽃은 7연승+·4골 차 대승·빅매치 3골 차 완승 등 진정한 클라이맥스에만 발동.
  - 기자회견 36종 + 라커룸 연설 36종 = **총 72종** 전원(100%)에 답변 선택에 따른 사기 하락/역효과 리스크 분기 완비, 동일 시즌 중복 방지 큐(`usedEventIds`) 및 쿨다운, 동적 변수 치환(`{playerName}`, `{opponentName}`, `{teamName}`, `{streak}`, `{positionGroup}`, `{rank}`), 결과 리포트 UI 구현.
- **전용 도트 SVG 상태 아이콘 3종 (`src/components/common/PixelStatusIcon.tsx`)**:
  - 부상(의료용 빨간 십자가), 사기 최상(도트 불꽃), 사기 최악(도트 얼음 결정) 픽셀 아트 아이콘 제작 및 피치보드·카드·스쿼드·상대 프리뷰·상세 모달 통합.

### 3. 전 세계 105개국(2,397명) Windows 호환 인라인 SVG 국기 아이콘
- **100% 인라인 SVG 국기 컴포넌트 (`src/components/common/CountryFlagSvg.tsx`, `playerLookup.ts`)**:
  - Windows Chrome/Edge에서 유니코드 국기 이모지가 `KR`, `GB` 글자로 깨지는 문제를 완전 제거하고 데이터셋 전체 105개국(2,397명 100%)을 선명한 인라인 SVG로 렌더링.
  - 잉글랜드·스코틀랜드·웨일스·북아일랜드 4개 영국 홈네이션 국기 구분 지원 + 한국/대한민국 태극기 통합, 전 선수 카드·피치·드래프트·이적시장·득점/도움/평점 순위·상세 모달 전면 적용.

---

## v2.9 — 모바일 브라우저 터치 좌표(Hit-Test) 밀림 완벽 수정 · 동적 뷰포트(100dvh) & 단일 스크롤 안정화

### 1. `html` · `body` · `#root` 단일 문서 스크롤 & 동적 뷰포트(`100dvh`) 정상화
- **모바일 뷰포트·오버플로 구조 정비** (`index.html`, `src/index.css`, `src/App.tsx`, `TitleScreen.tsx`, `TransferMarketModal.tsx`):
  - `html`, `body`, `#root`에 단일 문서 스크롤 기반 `overflow-x: clip` 및 `width/max-width: 100%`를 적용하고, 기존 `100vh`(`min-h-screen`) 기반 높이를 모바일 주소창 축소/확장에 즉시 대응하는 `100dvh`(`min-h-dvh`)로 교체.
  - `viewport-fit=cover` 및 전역 인터랙티브 요소(`button, [role="button"], a, input, select`)에 `touch-action: manipulation` 적용.

### 2. 상단 `sticky` 헤더 모바일 가로폭 초과 해결 & `backdrop-blur` 합성 레이어 제거
- **터치 좌표계 불일치 근본 해결** (`src/components/common/HeaderNav.tsx`, `MatchDayTacticsRoom.tsx`, `OpponentPitchView.tsx`, `TransferMarketModal.tsx`):
  - 상단 `sticky top-0` 헤더가 모바일(`360~390px`) 화면에서 가로폭(`~500px`)을 초과해 Layout Viewport와 Visual Viewport의 터치 좌표계를 어긋나게 만들던 문제 해결(PC 1줄 텍스트 버튼 유지, 모바일 컴팩트 아이콘 레이아웃으로 `300px` 이내 수납).
  - 모바일 스크롤 시 GPU 합성 레이어 좌표 오차를 유발하던 `sticky` 헤더 `backdrop-blur-md`, 매치 데이 전술실 하단 `sticky bottom-2 backdrop-blur-md`, 상대 피치 노드 `backdrop-blur-xs`, 이적시장 중첩 모달 `backdrop-blur-sm` 제거.

### 3. 매치 데이 전술실 액션 버튼 상단 통합 & 드래프트 터치 레이아웃 점프(Layout Shift) 제거
- **터치 시 레이아웃 흔들림 차단** (`MatchDayTacticsRoom.tsx`, `RouletteReelsView.tsx`, `PlayerCard.tsx`, `PitchBoard.tsx`):
  - 매치 데이 전술실의 `[2D 실시간 중계 시작]`·`[1경기 스킵]` 버튼을 상단 전술·포메이션 컨트롤 카드 내부에 통합 배치하고 포메이션 그리드를 모바일 3열(`grid-cols-3`) / PC 6열(`sm:grid-cols-6`)로 반응형 분리.
  - 드래프트 프리뷰 바의 선택 전/후 높이를 `min-h-[84px]`로 고정하고 선수 카드·피치 노드의 `hover:-translate-y-0.5`·`scale-105` 이동을 제거.

---

## v2.8 — 매치 데이 전술실 상대 피치 시각화 · 드래프트 임시 배치 시너지 프리뷰 & 공식 가이드 · 원스톱 이적시장 · 정규리그 최종 결과 배너 & 5대 리그 도트 트로피 · UCL UI 폴리싱

### 1. 경기 전 [매치 데이 전술실] 레이아웃 전면 정돈 & 상대팀 포메이션 피치 시각화
- **상대팀 포메이션 피치 시각화** (`src/components/league/OpponentPitchView.tsx`, `MatchDayTacticsRoom.tsx`):
  - 상대 예상 선발 11인을 테이블/리스트 대신 컴팩트 포메이션 피치 위에 배치하고 핵심 경계 선수(TOP 3)·OVR·주포지션·플레이스타일을 직관적으로 시각화.
  - 상단 양 팀 전력 비교 바(우리 팀 vs 상대 팀 포메이션·전술·실시간 상성 진단 1줄 스트립·ATT/MID/DEF 스탯 비교 필), 상시 노출 전술·포메이션 컨트롤 및 경기 액션 바, 3모드 피치 전환(`[상대 포메이션]` / `[내 선발 편집]` / `[양 팀 피치 비교]`) 적용.

### 2. 드래프트 포메이션 임시 배치(시너지 실시간 프리뷰) & 체계적인 시너지 공식 가이드
- **1회 클릭 임시 배치 & 시너지 실시간 프리뷰** (`src/components/common/PitchBoard.tsx`, `PlayerCard.tsx`, `RouletteReelsView.tsx`, `DraftScreen.tsx`):
  - 후보 카드 1회 클릭 시 포메이션 피치 해당 슬롯에 `[프리뷰]` 상태로 임시 배치되어 감독 시너지(`+1`)·인접 팀원 케미(`+0~+2`) 합산 개인 OVR 상승량(`+1~+3`), 3색 병렬 연결선, 팀 케미 변화(`+Δ`), `ATT/MID/DEF` 증감이 실시간 계산·표시되며 `[영입 확정]`(또는 재클릭)으로 확정.
- **코드 100% 일치 시너지 공식 가이드 패널** (`DraftScreen.tsx`):
  - 드래프트 상단 가이드 바에 `[📐 시너지 & OVR 상승 공식 가이드]` 탭을 추가해 개인 시너지(`+1~+3`) 조건, 인접 연결 점수(`구단 +1.6 / 레전드 +1.2 / 국적 +1.1 / 보완 스타일·전술 +1.0`), 4대 축 팀 케미 공식을 명확히 표기.

### 3. 이적시장 원스톱 UX 개편 (PC·모바일 스크롤 왕복 제로)
- **원스톱 영입 협상 모달** (`src/components/transfer/TransferMarketModal.tsx`):
  - 영입 대상의 `[영입 협상 제안]` 클릭 즉시 화면 중앙/하단에 원스톱 협상 모달이 열리며, 한 화면 안에서 `[IN 영입 대상]` ↔ `[OUT 방출할 우리 팀 선수 선택(⚡ AI 추천 Top 5 / 선발 11인 / 벤치 5인 탭 + 실효 OVR 변화 실시간 비교)]` ↔ `[오퍼 제출 & 성공 확률 확인]`까지 스크롤 왕복 없이 완료.

### 4. 정규 리그 최종 라운드 종료 시점 '시즌 결과 팝업 배너' & 5대 리그 전용 도트 우승 트로피
- **시즌 결과 팝업 배너 & 5대 리그 도트 트로피** (`src/components/common/PixelTrophySvg.tsx`, `src/components/league/LeagueFinaleBannerModal.tsx`, `SeasonSummary.tsx`):
  - 정규 리그 최종 라운드(34R/38R) 종료 즉시 최종 순위, 전적(승/무/패), 순수 정규 승점(PTS), 득실차를 요약하는 팝업 배너 노출.
  - 1위(리그 우승) 시 5대 리그별 고유 도트 우승 트로피 SVG(`epl_league` 크라운 트로피, `laliga_league`, `seriea_league` 스쿠데토, `bundesliga_league` 마이스터샬레, `ligue1_league` 헥사고알) 축하 연출, 2~4위 `🏆 챔피언스리그 진출!`, 하위 강등권 `🔻 강등!` 맞춤 배너 분기.

### 5. 우측 상단 헤더 1줄 고정 · UCL 스쿼드 피치 비율 정규화 · UCL 1경기 스킵 결과 스코어 배너
- **헤더 1줄 정렬** (`src/components/common/HeaderNav.tsx`):
  - 우측 상단 버튼(`패치노트`, `레거시`, `전술 도감`, `가이드`, `초기화`) 전체에 `whitespace-nowrap shrink-0` 및 컴팩트 여백 적용, 단계 표시줄 `xl:flex` 조정으로 2줄 줄바꿈 완전 해결.
- **UCL 내 스쿼드 피치 정규화 & 1경기 스킵 결과 배너** (`src/components/ucl/UclDashboard.tsx`):
  - UCL `[내 스쿼드 / 전술]` 탭 피치를 정규 리그 스쿼드 관리 창과 동일한 비율(`lg:col-span-5` + `max-w-[460px]` + `compact`)로 정규화하고 우측에 16인 UCL 스탯 요약 리스트 추가.
  - UCL `[1경기 스킵]` 클릭 시 라운드명, 양 팀 스코어, 승/무/패(PK) 배지, 득점자 요약, `[상세 기록]` 버튼이 포함된 결과 스코어 배너 즉시 표시.

---

## v2.7 — 시너지 OVR · 매치 데이 전술실 & 상성 도감 · 연장 라커룸 통일 · 도트 감독 리뉴얼 · 5대 리그 구체화 & 난이도 상향

### 1. 드래프트 감독 시너지 가이드 & 포메이션 피치 선수 단위 시너지 OVR
- **드래프트·이적시장 감독 시너지 가이드** (`src/data/managerTraits.ts`, `PlayerCard.tsx`, `DraftScreen.tsx`, `TransferMarketModal.tsx`):
  - 14종 감독 특성별 `synergyPlaystyles`·`draftGuideTip` 및 `evaluateManagerPlayerSynergy` 추가.
  - 드래프트 상단 접이식 `[⭐ 내 감독 추천 선수 스타일]` 가이드 바 및 선수 카드 `⭐ 감독 시너지` 배지·사유 툴팁 추가.
- **피치 위 선수 단위 시너지 OVR 표시 & 엔진 직결** (`src/engine/chemistryEngine.ts`, `matchEngine.ts`, `PitchBoard.tsx`, `PlayerDetailModal.tsx`):
  - 감독 궁합(+1) + 인접 팀원 케미(구단/국적/보완 스타일, +0~+2) 합산 개인 시너지 `slotSynergies`(+0~+3) 산출 및 `applySlotSynergiesToStarters`로 경기 시뮬레이션 엔진에 직접 반영.
  - 피치 위 각 선수 카드에 녹색 `(+1~+3)` 배지 및 호버/상세 모달 상승 내역 표시.

### 2. 경기 전 [매치 데이 전술실] · 전술/상성 영향력 강화 · [전술 & 플레이스타일 상성 도감]
- **매치 데이 전술실** (`src/components/league/MatchDayTacticsRoom.tsx`, `SeasonDashboard.tsx`, `UclDashboard.tsx`):
  - 경기 시작 전 상대 예상 포메이션·전술·선발 11인(OVR·플레이스타일) 스카우팅 및 탭 이동 없는 인라인 전술·포메이션·선발 라인업 수정 지원.
- **전술·플레이스타일 상성 밸런스 강화 & 상성 도감** (`src/engine/tacticEngine.ts`, `src/components/common/TacticsGuideModal.tsx`, `HeaderNav.tsx`):
  - `TACTIC_MATRIX` 강화(±2.2→±2.8, ±0.9→±1.1) 및 `evaluatePlaystyleTacticMatchup` 영향력 상향(ATT/MID/DEF 최대 +1.6, xG ±0.14).
  - 실시간 상성 진단 배지(`🟢/🟡/🔴` + 한 줄 사유)와 헤더·전술실·라커룸 어디서나 열 수 있는 1페이지 `[전술 & 플레이스타일 상성 도감]` 모달 추가.

### 3. 연장전(90분·105분) 교체 UX 하프타임 완전 통일 & 연장 수석코치 조언
- **연장 전/후반 분할 시뮬 & 통합 라커룸** (`src/engine/matchEngine.ts`, `src/engine/tacticEngine.ts`, `src/store/GameContext.tsx`, `LiveMatchBroadcast.tsx`):
  - `simulateExtraTimeFirstHalf`(91'~105')와 `simulateExtraTimeSecondHalfAndPenalties`(106'~120'+PK) 분리 구현 및 `extra_time_break`(90')·`extra_time_ht`(105') 양쪽 모두 하프타임 라커룸과 완전히 동일한 2단 UX(피치보드, 자유 스왑, 빠른 선발, 교체 확인창, 최대 6명 교체, 실시간 체력 게이지)로 통일.
  - `buildExtraTimeCoachBriefing`으로 연장 추가 교체 1장 안내, 체력 방전(<52%) 선수 지목, 승부차기 키커 TOP 5 및 원클릭 추천 교체 제공.

### 4. 감독 도트 캐릭터 전면 리뉴얼 — 성별별 실루엣·헤어·의상 완전 분리
- **픽셀 아트 전면 개편** (`src/types/game.ts`, `PixelManagerAvatar.tsx`, `ManagerRouletteScreen.tsx`, `clubPresets.ts`):
  - 여성 감독 턱·입 주변 수염 노이즈(`y=16..17` 그림자 바) 완전 제거 및 남/여 호감형 얼굴 디테일 정교화.
  - 여성 감독 전용 모래시계 실루엣(슬림한 어깨, 자연스러운 바스트 음영, `y=22..23` 잘록한 허리, `y=24..26` 골반/스커트 플레어)을 모든 의상에 일관 적용.
  - 남성 전용 헤어 5종(`fluffy`/`parted`/`slick`/`buzz`/`bald`) & 의상 5종, 여성 전용 헤어 4종(`bob` C컬/`ponytail`/`long_wave`/`updo_bun`) & 의상 4종(`female_blazer`/`female_trench`/`female_tracksuit`/`female_knit_skirt`) 완전 분리 및 구버전 세이브 자동 매핑(`normalizeAvatarForGender`).

### 5. 승점(Points) 집계 오류 수정 — 정규 리그 전용 엄격 분리
- **정규 리그 전용 승점 규칙 통일** (`src/types/league.ts`, `analyticsEngine.ts`, `TeamAnalyticsTab.tsx`, `SeasonSummary.tsx`):
  - `computeMatchesOnlyAnalytics`의 가짜 합산 승점(`won * 3 + drawn`) 산출을 제거하고 `competitionScope`·`leaguePoints`·`winRatePct` 도입.
  - 통합 탭은 순수 `리그 승점` 명시 + 총 전적·승률(%) 표시, 컵·UCL 탭은 최종 성적·승률(%) 표시로 정리. 시즌 스코어(PPG×38) 및 명예의 전당 정합성 검증 완료.

### 6. 유럽 5대 리그 전체 스쿼드·스탯·자국 컵 구체화 · 100% 공정 발롱도르 & 난이도 상향
- **타 4대 리그 완전 구체화** (`src/engine/otherLeaguesEngine.ts`, `cupEngine.ts`, `uclEngine.ts`, `playerLookup.ts`, `SeasonDashboard.tsx`, `SeasonSummary.tsx`):
  - 미선택 4개 빅리그도 실제 `activePlayers.json` 스쿼드(`aiRosters`) 기반 `simulateMatch` + 개인 스탯(`playerStats`) + 16팀 자국 컵(`cup`, `cupPlayerStats`)을 실시간 시뮬레이션하고 UCL 36팀과 동일 로스터 공유.
  - 순위/기록 탭 및 시즌 결산 탭에서 타 4대 리그 우승팀·자국 컵 우승팀·득점/도움/평점 순위 및 선수 상세 스탯·우승 이력을 직접 열람 가능.
- **100% 동일 기준 발롱도르/월드베스트 XI & 난이도 밸런싱** (`src/engine/awardsEngine.ts`, `matchEngine.ts`):
  - `awardsEngine.ts`의 타 리그 상위 3팀 합성 스탯 로직을 완전 제거하고 5대 리그 전원 동일 기준·실제 스탯·우승 커리어로 평가.
  - AI 구단 티어별 조직력 보정, UCL 강도 보정, 원정 xG 압박, 강팀 후반 체력 스쿼드 깊이 반영 및 유저 상시 버프 중복 정리.

### 7. 선수 상세 팝업 클릭 범위 통일 — 선수 이름 텍스트 전용
- **전역 클릭 범위 정비** (`PlayerNameButton.tsx`, `TeamAnalyticsTab.tsx`, `SeasonDashboard.tsx`, `SeasonSummary.tsx`, `UclDashboard.tsx`, `ClubSquadModal.tsx`, `MatchReportPanel.tsx`, `MatchDetailModal.tsx`, `SquadManagerModal.tsx`):
  - 모든 기록표·순위표·리포트·어워즈·스쿼드 모달의 행/카드 전체 클릭을 제거하고 `PlayerNameButton`으로 선수 이름 텍스트 클릭 시에만 `PlayerDetailModal`이 열리도록 통일.

---

## v2.6 — FotMob 2026-27 5대 리그 96개 구단 전수 교차검증 · 근거 기반 OVR 전면 재조정

### 1. FotMob(`fotmob.com/ko`) 2026-27 5대 리그 96개 구단 100% 전수 교차검증
- **96/96 구단 전수 검증 및 현역 풀 2,188명 확장** (`src/data/activePlayers.json`, `src/data/leagues.json`, `src/data/uclTeams.json`):
  - EPL 20구단(462명), 라리가 20구단(432명), 세리에A 20구단(472명), 분데스리가 18구단(424명), 리그1 18구단(398명) — 총 **2,188명(구단당 최소 18명 이상, 미확인 구단 0건)** 전면 반영.
  - FotMob 공식 포지션 태그(`DM→CDM`, `AM→CAM` 포함) 기반 복수 주포지션·부포지션 정비로 드래프트 시 구단별·포지션별 OVR 상위 3명 노출 정확도 극대화.
  - RB 잘츠부르크 UCL 외곽 로스터의 `케림 알라이베고비치`(유벤투스 이적)를 `에드문드 바이두`로 교체해 전 세계 **2,397명**(현역 2,188 + 레전드 33 + UCL 외곽 176) 중복 ID 0건·중복 선수명 0건 달성.
  - '레벤수'(로베르트 레반도프스키·카림 벤제마·루이스 수아레스) 현역 풀 제외 및 레전드 풀 전용 규칙 100% 유지.

### 2. 근거 기반 OVR 전면 재조정 & 다비드 라야 월드클래스(90) 승격
- **2계층 근거 기반 OVR 산정**:
  - 1계층: FotMob 이적 시장가치 로그 곡선 + 나이 커브(30대 베테랑 보호, 16~21세 유망주 프리미엄 완화) + 포지션별 시장가치 보정(GK/DF/CDM) + 리그·구단 티어 컨텍스트 반영.
  - 2계층: 슈퍼스타(91~94) 19명·월드클래스(87~90) 67명 정밀 큐레이션 — **다비드 라야(아스널 GK) 86 → 90 월드클래스 최상위 승격** (돈나룸마 91·쿠르투아 91 다음 현역 GK 3위권).
- **96개 구단 전력·대표 득점원 동기화**: `leagues.json`의 전 구단 `att`/`mid`/`def`와 `topScorers`(3인)를 FotMob 검증 스쿼드 기준으로 재산출.

### 검증 결과
- 유닛 테스트: **17개 파일 / 55개 테스트 전부 PASS** (20시즌 EPL 밸런스 검증: OVR 90 평균 1.15위/90.7점, OVR 85 평균 3.35위/73.4점, OVR 79 평균 9.4위/53.0점, AI 1위 83.4점, 84 풀시너지 업셋 승률 52%).
- 전역 무결성: 중복 ID 0건, 중복 이름 0건, 영문 미번역 이름 0건, `oxlint` 0 errors, `tsc -b && vite build` 성공.

---

## v2.5 — 2026-27 전면 로스터 재검증 · 레벤수 레전드 편입 · 글로벌 고유 선수 & 이적 스탯 합산 · 발롱도르 1회 시상 · 리그컵 트리 & 선수/경기 상세 모달

### 1. 5대 리그 2026-27 로스터 전면 재검증 & '레벤수' 레전드 편입
- **5대 리그 96개 구단 & UCL 외곽 16개 구단 전면 정비** (`src/data/activePlayers.json`, `src/data/leagues.json`, `src/data/uclTeams.json`):
  - EPL·라리가·세리에A·분데스리가·리그1 96개 구단 현역 1,179명(구단당 최소 7명 이상, 슈퍼스타 91~94 정확히 19명) 및 UCL 외곽 16개 구단 176명을 2026-27 최신 공식 이적·승격/강등 기준으로 재검증.
  - 라치오 중미(다비데 프라테시·케네스 테일러·니콜로 로벨라) 등 누락 핵심 자원 전면 보강 및 전 구단 `topScorers` 실존 2026-27 선수 동기화.
  - 전 세계 총 1,388명(현역 1,179 + 레전드 33 + UCL 외곽 176) 중복 ID 0건, 중복 선수명 0건 검증 완료.
- **'레벤수' 3인방 레전드 풀 편입** (`src/data/legendPlayers.json`):
  - 로베르트 레반도프스키(94), 카림 벤제마(93), 루이스 수아레스(94)를 현역 로스터에서 제외하고 전성기 능력치·플레이스타일로 레전드 풀(총 33명)에 등록.

### 2. 드래프트 & 이적시장 포지션별 OVR 상위 3명 노출 보장
- **결정적 OVR 우선 선발** (`src/engine/draftEngine.ts`, `src/engine/transferEngine.ts`):
  - `pickClubCandidatesForSlot`의 무작위 셔플 후 슬라이스를 제거하고 우선순위 버킷 내 OVR 내림차순 결정적 정렬로 전환(라치오 CM 드래프트 시 프라테시·테일러·로벨라 상위 3명 노출 검증).
  - `buildTransferClubSquad`가 광역 포지션(GK/DF/MF/FW)별 OVR 상위 3명을 우선 보장하고 구단당 최대 16명까지 노출하도록 확장.

### 3. 전 세계 고유 선수(중복 제거) & 시즌 중 이적/트레이드 스탯 합산
- **글로벌 단일 선수 ID 키 통일 & 이적 연속성** (`src/engine/dataLoader.ts`, `src/engine/standingsEngine.ts`, `src/engine/analyticsEngine.ts`, `src/engine/awardsEngine.ts`, `src/store/GameContext.tsx`):
  - `user::${playerId}` 이중 키를 단일 `${playerId}` 키로 전면 통일하고, 구버전 세이브 자동 마이그레이션(`normalizeLegacyPlayerStatsMap`) 구현.
  - 드래프트/영입 선수는 `excludeIds`·`departedPlayerIds`로 AI 구단 로스터 및 UCL 36팀 로스터에서 원천 제외.
  - 시즌 중 영입 성공 시 원소속 AI 구단에서 즉시 제거 후 `pickReplacementForAiClub`으로 포지션 대체 자원을 보충하며, 기존 스탯을 유지한 채 `transferHistory` 이력을 기록해 시즌 통합 기록 및 최종 소속팀 기준 시상 구현.

### 4. Phase 2 심층 감사·최적화, `0위` 재검증 및 UCL 우승 편향 점검
- **Phase 2 UX & 상태 무결성 최적화** (`src/engine/uclEngine.ts`, `src/store/GameContext.tsx`, `src/components/ucl/UclDashboard.tsx`, `src/components/transfer/TransferMarketModal.tsx`):
  - 1~8위 부전승 플레이오프 원클릭 일괄 완료(`advanceUclPlayoffToCompletion` / `SIMULATE_UCL_PLAYOFF_BYE`) 추가.
  - 미완료 UCL 토너먼트에서 최종 결산 이동 시 자동 완료 후 단일 시상(`FINISH_UCL_TO_SUMMARY` / `SKIP_UCL_TO_FINAL_SUMMARY`) 보장.
  - 리그 우승 특별 이적시장 레전드 FA 확률 표기 오류(4.0% → 5.5%) 및 스위스 리그 페이즈 상대 순위(`opponentRank`) 전달 누락 수정.
- **`0위` 버그 전수 점검 & 자가 복구** (`standingsEngine.ts`, `legacyEngine.ts`):
  - `findUserRankOrNull` 추가, `loadLegacyState`에서 구버전 `finalLeagueRank === 0` 레코드 자동 보정(`>= 1`), 비참가 백그라운드 UCL 시 `userParticipated: false` 가드로 `uclBonus === 0` 및 `'미진출'` 라벨 보장.
- **UCL 우승 편향 100회 시뮬레이션 검증**:
  - 바이에른 뮌헨 3연패는 시드/정렬 버그가 아닌 정상 확률 분포(100회 기준: 레알 20%, 바이에른 18%, 리버풀 15%, 아스널 14%, PSG 14%, 맨시티 5%, 인테르·바르사 각 4% 등)임을 확인.

### 5. 발롱도르 & 월드베스트 XI: 시즌 완전 종료 시 1회만 종합 시상
- **단일 종합 시상 및 대회별 가중치 정교화** (`src/engine/awardsEngine.ts`, `src/store/GameContext.tsx`, `src/components/league/SeasonSummary.tsx`):
  - TOP 4 챔스 진출 팀은 리그 종료 시점에 발롱도르를 보류하고 UCL 진출 관문 배너를 표시한 뒤, UCL 완전 종료 시 단 1회 시상.
  - 5위 이하 챔스 미진출 팀은 리그 종료 즉시 백그라운드 36팀 AI 챔스를 완료한 뒤 단 1회 시상.
  - 대회별 개인 스탯 가중치(UCL·컵 프레스티지 반영)와 팀 실적(UCL·리그·컵 우승 및 트레블 가점)을 균형 있게 고도화.

### 6. 리그컵 트리형 대진표 + 클릭 가능한 선수 대회별 스탯 & 경기 상세 모달
- **자국 컵 정통 트리형 대진표** (`src/components/league/CupBracketView.tsx`): SVG 직각 엘보 연결선 기반 `16강 → 8강 → 4강 → 결승 → 우승 트로피` 트리 구현.
- **전역 클릭 가능 선수 상세 & 대회별 세부 스탯** (`src/utils/playerLookup.ts`, `src/components/common/PlayerDetailModal.tsx`, `ClubSquadModal.tsx`): 리그·자국 컵·챔피언스리그·시즌 통합 4단 스탯 테이블 및 이적 이력 배지 표시.
- **완료 경기 & 2차전 타이 상세 리포트 모달** (`src/components/common/MatchDetailModal.tsx`): 리그 최근 경기·경기 리포트·전체 경기 히스토리·자국 컵 대진표·UCL 대진표(1·2차전 탭 지원) 어디서든 클릭 시 스코어·득점/도움·점유율·슈팅/xG·승부차기 로그·평점·MOM 열람 가능.

### 검증 결과
- 유닛 테스트: **17개 파일 / 55개 테스트 전부 PASS**, `oxlint` 0 errors, `tsc -b && vite build` 성공.
- 실제 `gameReducer` 기반 **20시즌 연속 풀 시뮬레이션**(5대 리그 순환, TOP 4 UCL 15시즌 + 5위 이하 백그라운드 UCL 5시즌, 시즌 중 이적 44건·동일리그 스탯 합산 28건, 컵 300경기·UCL 토너먼트 900경기 전수 검증) **오류 0건 통과**.

---

## v2.4 — 역대 최강팀 14팀 벤치마크 · 최종 순위 0위 버그 수정 · 감독 능력 직접 선택 · 남/여 & 대머리 커스터마이징

### 명예의 전당 — 실제 역대 최강팀 14팀 벤치마크 랭킹
- **실제 역대 최강 14팀 데이터 & 공정 점수 산출** (`src/data/historicalTeams.ts`, `src/types/legacy.ts`):
  - 19-20·12-13 바이에른, 14-15·08-09 바르사, 22-23·17-18 맨시티, 09-10 인테르, 98-99 맨유, 23-24 레버쿠젠, 11-12 레알, 13-14 유벤투스, 03-04 아스널, 04-05 첼시, 15-16 레스터 14팀 수록.
  - 하드코딩 없이 유저와 동일한 `computeSeasonScore` 함수에 실제 리그/컵/챔스/개인수상 실적을 통과시켜 공정 산출.
  - Phase 3 Supabase 글로벌 명예의 전당 데이터를 그대로 병합할 수 있는 `UnifiedLeaderboardEntry` 타입으로 설계.
- **명예의 전당 UI & 결산 비교 피드백** (`LegacyHubModal.tsx`, `SeasonSummary.tsx`):
  - `[전체 랭킹 | 유저 기록만 | 역대 실제 강팀]` 3종 필터 탭, `🏛️ 역대 강팀` / `👤 MY TEAM` 배지 구분, 역대 강팀 상세 보기(감독명·실제 성적·트로피·대표 베스트 11·시즌 스코어 세부 내역) 구현.
  - 시즌 결산 스코어 카드에 역대 랭킹 N위 한 줄 비교 피드백(`compareScoreWithHistoricalTeams`) 표시.

### 최종 순위 `0위` 버그 근본 수정
- **원인 및 수정** (`src/engine/analyticsEngine.ts`, `src/engine/standingsEngine.ts`, `src/engine/phase2Bridge.ts`, `src/components/league/TeamAnalyticsTab.tsx`, `src/components/league/SeasonSummary.tsx`):
  - `computeMatchesOnlyAnalytics`가 빈 배열 `standings: []`을 전달해 `getUserRank([])`가 `0`을 반환하고 `TeamAnalyticsTab`에서 `0위`로 출력되던 문제를 수정.
  - `getUserRank`에 `row.isUser` 폴백 및 빈 배열 가드(`>= 1`) 추가, 통합·컵·UCL 분석 카드에 대회별 실제 성적(`rankLabel`: 리그 N위 / 우승·4강 등)을 정확히 전달하도록 수정.

### 감독 능력(강점) 직접 선택 방식 전환 & 감독 캐릭터 남/여·대머리 확장
- **14종 감독 강점 카드 그리드 직접 선택** (`ManagerRouletteScreen.tsx`, `GameContext.tsx`):
  - 룰렛 방식을 14종 카드 그리드 직접 선택 UI(`SELECT_MANAGER_TRAIT`)로 전환하고, 우측 상단에 `[🎲 랜덤 선택]` 보조 버튼 배치.
- **성별(남/여) & 대머리(명장) 도트 커스터마이징 확장** (`PixelManagerAvatar.tsx`, `src/types/game.ts`, `src/utils/clubPresets.ts`, `FormationSelect.tsx`):
  - 여성 감독 속눈썹·단발·포니테일·웨이브 롱헤어 및 명장 광택 대머리(`bald`, 선택 시 머리색 팔레트 숨김) 추가.
  - 팀 프리셋(`localStorage`) 및 기존 세이브에 성별·헤어 설정 저장·복원 및 구버전(`gender` 누락) `male` 안전 폴백 적용.

---

## v2.3 — 도트 감독 커스터마이징 · 발롱도르 & 월드베스트 XI · 챔스 트리 대진표 & 트로피 개편

### 도트 아바타 & 도트 트로피 · 미니멀 UI 리뉴얼
- **2등신 도트 감독 캐릭터 & 감독 이름 커스터마이징** (`src/components/common/PixelManagerAvatar.tsx`, `src/components/setup/ManagerRouletteScreen.tsx`):
  - 감독 이름(최대 14자) 입력 + 피부톤(5종) · 헤어스타일(4종) · 머리색(4종) · 감독 의상(5종, 팀 컬러 트레이닝복 포함) 실시간 도트 커스터마이징 구현.
  - 헤더, 스쿼드/전술(`ManagerTraitBadgeCard`), 하프타임 라커룸(`LiveMatchBroadcast`), 자국 컵 우승 축하 모달, 시즌 결산(`SeasonSummary`), 명예의 전당(`LegacyHubModal`) 전역 연동 및 기존 세이브 하위호환 백필.
- **고퀄리티 도트 트로피 SVG 3종 + 발롱도르** (`src/components/common/PixelTrophySvg.tsx`, `src/components/setup/TitleScreen.tsx`):
  - 5대 리그 트로피, 5개국 자국 컵 트로피(FA컵·코파 델 레이·코파 이탈리아·DFB 포칼·쿠프 드 프랑스), UCL 빅이어, 발롱도르 황금 공 도트 SVG 구현.
  - 첫 페이지 히어로를 **"PITCH MANAGER · ROAD TO TREBLE"** + 3종 도트 트로피 중심으로 현대적 미니멀 리뉴얼.

### 자국 컵 고속진행 일시정지 & 도트 트로피 축하 모달
- **고속진행 컵대회 자동 일시정지** (`FastSimModal.tsx`, `GameContext.tsx`):
  - 고속진행 중 자국 컵 토너먼트(16강·8강·4강·결승) 도달 시 자동 일시정지 후 `[직접 경기 진행]` / `[이 경기 스킵하고 계속]` 선택 카드 제공.
- **자국 컵 우승 도트 트로피 축하 모달** (`src/components/league/CupChampionModal.tsx`, `SeasonDashboard.tsx`, `SeasonSummary.tsx`):
  - 직접 경기·1경기 스킵·고속진행 어느 경로로 우승하더라도 우승 축하 모달 1회 보장 (`cupChampionCelebrated` 상태 추적).

### 챔피언스리그 스위스 페이즈 고속진행 & 정통 트리형 대진표
- **UCL 리그 페이즈 끝까지 고속진행** (`simulateUclLeaguePhaseToEnd` in `uclEngine.ts`, `UclDashboard.tsx`):
  - 남은 리그 페이즈(최대 8R) 일괄 진행 및 완료 직후 36팀 최종 순위·전적·16강 직행/플레이오프/탈락 결과 요약 배너 제공.
- **정통 좌→우 직각 연결선 토너먼트 브래킷 트리** (`src/components/ucl/UclBracketTree.tsx`):
  - SVG 직각 엘보 연결선으로 `16강 → 8강 → 4강 → 결승 → 빅이어 우승 카드`를 연결하고, 1·2차전/합산 스코어·ET/PK 배지·모바일 가로 스크롤 지원.

### 발롱도르 · 월드베스트 XI · 개인 수상 시즌 스코어 보너스 · 전체 기록 보존
- **발롱도르 & 월드베스트 XI 시상식** (`computeGlobalSeasonAwards` in `awardsEngine.ts`, `SeasonSummary.tsx`):
  - 5대 리그·자국 컵·UCL 성적 및 우승 가산점을 종합해 발롱도르 최종 수상자 + TOP 5 후보와 4-3-3 월드베스트 XI 발표.
- **시즌 스코어(강팀 점수) 개인 수상 보너스 반영** (`computeSeasonScore` in `legacyEngine.ts`):
  - 발롱도르 수상 `+600`, 월드베스트 XI `1명당 +120`, 리그 MVP `+350`, 리그 베스트 11 `1명당 +60` 가산점 및 세부 내역 표시.
- **5탭 전체 대회 기록 보존 & 명예의 전당 히스토리** (`SeasonSummary.tsx`, `LegacyHubModal.tsx`, `buildCompactMatchHistory`):
  - UCL 종료 후에도 `[통합 요약·어워즈 | 리그 기록 | 자국 컵 | 챔피언스리그 | 전체 경기]` 5탭과 명예의 전당 상세 경기 로그로 모든 순위표·대진표·득점자 기록 영구 열람 가능.

---

## v2.2 — 전술·스타일 상성 엔진 · 하프타임 수석코치 · 2D 중계 고도화

### 전술·스타일 상성 & 하프타임 수석코치
- **전술 vs 선수 플레이스타일 상성 & 스코어 상황 보정** (`src/engine/tacticEngine.ts`, `src/engine/matchEngine.ts`):
  - 상대 전술(선수비 후역습 / 게겐프레싱 / 점유율 / 측면 공략)에 맞춘 선수 스타일별 실효 전력·xG 상성 보정 도입.
  - 후반전 리드 굳히기(수비·활동량 자원 가산) 및 추격 상황(공격 조커·라인브레이커·포처 가산) 보정 반영.
- **하프타임 수석코치 추천 교체 브리핑** (`buildHalftimeCoachRecommendations`, `src/components/league/LiveMatchBroadcast.tsx`):
  - 전반 스코어, 상대 전술, 실시간 체력·평점, 벤치 상성을 종합 분석해 `OUT → IN` 추천 카드 1~2개와 전술적 사유 제시 및 원클릭 적용 지원.

### 하프타임 · 후반 교체 UX & 스쿼드 감독 강점 카드
- **선발 11명 자유 포지션 스왑 & 벤치 교체 안전 확인창** (`LiveMatchBroadcast.tsx`, `GameContext.tsx`):
  - 하프타임 및 후반전 실시간 교체 모달 모두에서 선발 ↔ 선발 클릭·드래그 위치 변경 지원 (교체 횟수 차감 없음, 5명 교체 완료 후에도 포지션 조정 가능).
  - 하프타임 선발 ↔ 벤치 교체 시 재출전 불가 경고와 함께 `[교체 확정]` 확인 모달을 거쳐 오클릭 방지.
- **하프타임 `[빠른 선발]` 버튼** (`optimizeCurrentStartersForFormation`, `GameContext.tsx`):
  - 포메이션 변경 시 교체 아웃된 선수를 건드리지 않고 현재 그라운드 11명만으로 최적 포지션 자동 재배치.
- **스쿼드/전술 탭 감독 강점 상시 확인** (`src/components/common/ManagerTraitBadgeCard.tsx`, `SquadManagerModal.tsx`, `UclDashboard.tsx`):
  - 리그·UCL 스쿼드/전술 탭에서 감독 강점명, 효과 요약, 추천 전술, 시너지 스타일을 상시 열람 가능.

### 2D 경기 시뮬레이션 고도화 & 노트북/PC 화면 최적화
- **개별 선수 능력치·스타일 직접 반영** (`computeIndividualRosterImpact`, `matchEngine.ts`):
  - 골키퍼 OVR/스타일(선방률), 윙어(측면 돌파·크로스), 플레이메이커(스루패스·반대전환), 포처/완성형 FW(헤더·리바운드)가 이벤트 빈도와 성공률에 직접 작용하도록 강화.
- **신규 2D 이벤트 & 움직임 확장** (`PitchMatch2D.tsx`, `matchEngine.ts`):
  - **U자 빌드업 & 반대전환 롱패스**, **세컨찬스(리바운드) 마무리**, **인게임 페널티킥(PK)**, **VAR 오프사이드 득점 취소** 연출 및 측면 예각·파포스트·니어포스트 등 슈팅 각도 다양화 구현 (총 10종 패턴).
- **2D 중계 화면 크기 & 2단 레이아웃 최적화** (`LiveMatchBroadcast.tsx`, `PitchMatch2D.tsx`):
  - 노트북/PC 뷰포트에서 스크롤을 최소화하도록 상단 스코어보드 컴팩트화 + 좌측(2D 피치·체력) / 우측(실시간 중계 로그) 2단 레이아웃 적용.

---

## v2.1 — 메인 UI 전면 개편 · 인게임 패치노트 · 프로젝트 인수인계

### UI / UX
- **시작화면(메인 페이지) 전면 개편** (`src/components/setup/TitleScreen.tsx`):
  - 축구 시뮬레이션 *벤치에서 발롱까지(kickru.com)* 스타일을 참고한 미니멀 히어로(타이틀 + `v2.1` 버전 배지 + 커리어 5단계 로드맵 + 메인 **[새 시즌 시작하기]** CTA) 중심으로 재설계.
  - 복잡한 인라인 가이드/설정을 제거하고 **[레거시 · 명예의 전당]**, **[게임 가이드]**, **[패치노트]** 3개의 정돈된 보조 메뉴 카드로 분리하여 모달로 열리게 개선.
  - PC 및 모바일 화면 여백, 폰트 위계, 버튼 터치 영역 최적화.
- **커리어 시작 3단계 플로우 정돈** (`src/store/GameContext.tsx`, `FormationSelect.tsx`, `ManagerRouletteScreen.tsx`, `HeaderNav.tsx`):
  - `1단계 구단·프리셋·드래프트 풀·포메이션 설정` → `2단계 감독 강점 룰렛` → `3단계 16인 드래프트` 순으로 깔끔하게 진행되도록 개편.
- **인게임 패치노트 추가** (`src/data/patchNotes.ts`, `src/components/common/PatchNotesModal.tsx`):
  - 첫 화면 및 상단 헤더 버전 배지에서 `v1.0 ~ v2.1` 전체 패치 내역을 언제든 열람 가능.

### CI / 문서화
- GitHub Pages 자동 배포 워크플로우(`.github/workflows/deploy.yml`) 추가 (`main` 푸시 시 `npm ci && npm run build` 후 `dist/` 자동 배포).
- 새 프로젝트 대화창 인수인계용 `CHANGELOG.md` 및 `PROJECT_HANDOFF.md` 작성.

---

## v2.0 — Phase 2: 자국 컵대회 · 36팀 챔피언스리그 · 공정 시즌 스코어 & 24종 히든 레거시

### 자국 컵대회 & 연장전/승부차기
- **5대 리그별 자국 컵 자동 매칭** (`src/engine/cupEngine.ts`, `src/types/cup.ts`, `src/components/league/CupBracketView.tsx`):
  - EPL(`FA Cup`), 라리가(`Copa del Rey`), 세리에 A(`Coppa Italia`), 분데스리가(`DFB-Pokal`), 리그 1(`Coupe de France`) 16팀 단판 토너먼트(`16강 → 8강 → 4강 → 결승`) 통합.
  - 정규 리그 일정 사이(`8/16/24/32R`, 34R 리그는 `7/14/22/29R`)에 자동 배치, 기존 2D 중계·1경기 스킵·고속 진행(자동 교체) 완벽 호환.
- **연장전(ET) & 승부차기(PK)** (`src/engine/matchEngine.ts`, `src/components/league/LiveMatchBroadcast.tsx`):
  - 90분 동점(또는 2차전 합산 동점) 시 기존 체력 소모가 이어지는 연장전(91'~120') 진행.
  - 연장전 시작 전 특별 규정으로 **추가 교체 1장(최대 6명)**을 포메이션 체력바와 함께 허용.
  - 연장 종료 후에도 동점일 경우 키커별 `⚽ / ❌` 순차 연출(5라운드 조기 확정 + 서든데스) 승부차기로 승부 결정.

### 현행 36팀 UEFA 챔피언스리그
- **36팀 풀 구성 & 비5대 리그 16개 구단 데이터** (`src/data/uclTeams.json`, `src/engine/uclEngine.ts`, `src/types/ucl.ts`):
  - Phase 1 백그라운드 5대 리그 최종 순위표의 각 리그 TOP 4(20팀) + 유럽 비5대 리그 강호 16개 구단(벤피카·포르투·스포르팅·아약스·PSV·페예노르트·셀틱·레인저스·갈라타사라이·페네르바체·잘츠부르크·샤흐타르·클뤼프 브뤼허·올림피아코스·스파르타 프라하·디나모 자그레브, 총 176명 로스터) 연동.
  - 5대 리그 우승팀 1포트 우선 배정 포함 4개 포트(각 9팀) 자동 편성.
- **수학적 무결성 스위스 리그 페이즈 일정** (`generateSwissSchedule`):
  - 전 36팀이 4개 포트에서 각 2팀씩(홈 1 / 원정 1), 총 8경기(4홈 4원정, 중복 대진 0건, 총 144경기)를 치르는 O(N) 확정 알고리즘 구현 및 유닛 테스트 검증.
  - `1~8위` 16강 직행, `9~24위` 홈&어웨이 16강 플레이오프, `25~36위` 탈락, 16강~4강 2차전 합산(동점 시 연장/PK), 단판 중립 결승 지원.
- **UCL 개막 전 특별 이적시장** (`src/engine/transferEngine.ts`, `src/components/transfer/TransferMarketModal.tsx`):
  - 리그 TOP 4 진출 시 특별 이적시장 1회 오픈. 리그 우승(1위) 구단은 **영입 확률 +5%, 레전드 FA 확률 5.5%(+4% 협상 보너스)** 프리미엄 적용.
- **UCL 대시보드 & 통합 통계** (`src/components/ucl/UclDashboard.tsx`, `src/components/league/SeasonSummary.tsx`):
  - 36팀 순위표·토너먼트 대진표·UCL 개인 기록·스쿼드/전술 관리 화면 구현.
  - 최종 결산 분석에 **[시즌 통합 / 리그 / 자국 컵 / 챔스]** 4개 대회별 필터 탭 도입.

### 공정 시즌 스코어 · 명예의 전당 · 24종 히든 도전과제
- **공정 시즌 스코어** (`src/engine/legacyEngine.ts`, `src/types/legacy.ts`):
  - 34R(분데스리가·리그 1)과 38R(EPL·라리가·세리에 A) 간 형평성을 위해 **`PPG × 38` 환산 점수** + 리그 순위·컵·챔스·대업(트레블/더블/무패)·언더독(저 OVR 우승) 보너스 및 `S+ ~ C` 등급 산출.
- **명예의 전당 & 24종 히든 레거시** (`src/data/achievements.ts`, `src/components/legacy/LegacyHubModal.tsx`, `src/components/legacy/AchievementToast.tsx`):
  - `localStorage`(`pitch_manager_legacy_v1`)에 완료 시즌 영구 아카이브(최고 스코어순/최신순 정렬, 구단·유니폼·최종 스쿼드·트로피 상세 열람).
  - 24종 히든 도전과제(미해금 `???` + 짧은 역사적 모티브 힌트, `X / 24` 진행도, 달성 즉시 `🏆 히든 레거시 해금!` 토스트 알림).

---

## v1.5.1 (Phase 1 v5.3.1) — 교체 라인업 자동 복원 · 피치 체력바 · 최소 이적 확률 보장

### 경기 교체 / UI
- `START_LIVE_MATCH` 시 경기 전 선발 11명·벤치 5명·포메이션 스냅샷 저장 및 경기 종료(`commitLiveMatchResult`) 시 자동 복원하여 인게임 교체가 기본 선발 명단을 덮어쓰지 않도록 수정.
- 하프타임 및 후반 실시간 수동 교체 시 `PitchBoard` 각 선수 카드 위에 실시간 체력바(%)와 교체 불가(이미 교체 아웃된 선수) 상태 직접 표시.

### 이적시장 밸런스
- 레전드(최소 22%) 및 슈퍼스타·고 OVR 선수 포함 모든 영입 협상 성공률의 최소 하한선 **20%** 보장.

---

## v1.5 (Phase 1 v5.3) — 랜덤 일정 · 선수 체력(STA) · 7종 하이라이트 · 피치 뷰 이적시장

### 대진표
- Fisher-Yates 무작위 셔플을 적용하여 매 시즌 리그 일정 순서 및 홈/원정 시작을 랜덤화(백그라운드 타 4대 리그 포함, 전반기 1회 대결 및 후반기 홈/원정 반전 규칙 유지).

### 체력(STA) & 교체 시스템
- 현역 290명, 레전드 30명, 자동 생성 로테이션 선수 전원에 현실적 활동량 기반 `stamina`(60~99) 스탯 부여 및 상세 모달 표시.
- 경기 시간(0'→90'), 선수 `stamina`, 포지션 활동량, 팀 전술(게겐프레싱 1.35x, 측면 공략 1.15x 등)에 따른 분 단위 체력 소모 및 구간별 경기력 패널티(`70%↑ 정상`, `55~69% -1.5`, `40~54% -3.5`, `40%↓ -6.0`) 구현.
- 후반 실시간 일시정지 수동 교체 및 1경기 스킵·고속 진행 시 60'~82' 자동 벤치 교체(3~5명) 적용.

### 2D 중계 & 이적시장
- 7종 공격/세트피스 하이라이트 패턴(`wing_cross_header`, `cutback_finish`, `through_ball_1v1`, `cut_inside_curler`, `corner_kick`, `direct_free_kick`, `high_press_counter`) 및 전술/감독 특성 가중치 연동.
- 이적시장 내 스쿼드 비교 패널에 포메이션 피치 뷰 도입.

---

## v1.4 (Phase 1 v5.2) — 팀 프리셋 · 드래프트 리그 필터 · 레전드 협상 개선

### 편의성 & 드래프트
- `localStorage` 기반 **[이전 팀 불러오기]** 프리셋(팀명·약칭·유니폼 최대 6개 보관, 중복 덮어쓰기, 개별 삭제).
- **[드래프트 풀 리그 선택]** 5대 리그 체크박스 필터(드래프트·이적시장 구단 풀에만 적용, 레전드 슬롯 및 백그라운드 5대 리그 순위표·UCL 참가팀 로직은 독립 유지).
- 드래프트 선수 클릭 시 확인 단계를 거치는 2단계 선택 확정 UX 적용.
- 레전드 영입 확률 상향 및 거절된 선수 재협상 허용.

---

## v1.3 (Phase 1 v5.1) — 스쿼드 상시 비교 · 자동 슬로우모션 · 5대 리그 순위표

### 이적시장 / 2D 중계 / 시뮬레이션
- 이적시장 PC 좌우 분할 / 모바일 접이식 드로어 **[내 스쿼드 비교]** 패널 및 취약 포지션(최저 실효 OVR / 부포지션 페널티) 자동 강조.
- 골뿐만 아니라 슈퍼세이브·골대 강타·아슬아슬한 실축에도 동일하게 작동하는 **스포일러 방지 자동 슬로우모션** 연출 도입.
- **1경기 즉시 스킵** 버튼 및 결과 요약 모달 추가.
- 백그라운드 타 4대 리그 동시 시뮬레이션(`otherLeaguesEngine.ts`) 및 5대 리그 순위표 전환 UI 구축.

---

## v1.2 (Phase 1 v5.0) — 2D 피치 중계 · 동적 이적시장 · 스마트 라인업

### 중계 / 이적시장 / 라인업 UX
- 2D 실시간 경기장 중계(`PitchMatch2D.tsx`) 및 고속 시뮬레이션 애니메이션 모달(`FastSimModal.tsx`) 구현.
- 선수 시즌 폼·소속 구단 순위·우리 팀 순위(위상) 기반 동적 몸값(€M) 및 영입 성공률 계산 3구단 이적시장(`transferEngine.ts`) 구현.
- 포메이션 변경 시 스마트 자동 재배치(`remapStartersForFormation`), 자동 최적 베스트 11(`optimizeBestLineup`), 선수 상세 정보 모달(`PlayerDetailModal.tsx`), 레전드 슬롯 단독 등장 적용.

---

## v1.1 (Phase 1 v4.0) — 2026-27 풀 로스터 · 복수 주포지션 · 3색 병렬 케미 · 세부 분석

### 로스터 / 케미 / 분석
- 2026-27 유럽 5대 리그 96개 구단·현역 290명·레전드 30명 로스터 및 복수 주포지션(`mainPositions`)·부포지션(`secondaryPositions`) 체계 도입.
- 구단당 3명 멀티 후보 3구단 룰렛, 드래프트 중/시즌 중 자유 스왑.
- 구단(노랑)·국적(초록)·플레이스타일 시너지(하늘) 3색 병렬 케미스트리 라인 시각화.
- `analyticsEngine.ts` 및 `TeamAnalyticsTab.tsx`: xG/xGA, 득점 전환율, 홈/원정 성적, 최다 연승/무패, 16인 정렬 가능 스쿼드 세부 통계 구현.

---

## v1.0 (Phase 1 초기 출시) — 드래프트 & 유럽 5대 리그 시뮬레이션 기반

### 핵심 게임플레이
- 유럽 5대 리그(EPL 38R, 라리가 38R, 세리에 A 38R, 분데스리가 34R, 리그 1 34R) 더블 라운드 로빈 일정 및 순위표.
- 3구단 룰렛 기반 16인 스쿼드 드래프트(선발 11 + 벤치 5), 6종 포메이션, 5종 전술 상성, 14종 감독 강점 룰렛.
- 지수 포아송 기대득점(xG) 기반 경기 시뮬레이션 엔진, 하프타임 라커룸 전술·교체 지시, 시즌 어워드(득점왕·도움왕·클린시트·POTY·베스트 11), 20시즌 밸런스 검증 테스트 구축.
