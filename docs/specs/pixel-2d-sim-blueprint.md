# Road To Treble — 고퀄리티 2D 도트 축구 시뮬레이션 아키텍처 청사진

> **작성 기준일:** 2026-12-07 (`origin/main` @ `a846acb`, v12.25.0 직후)  
> **문서 성격:** 설계·청사진 전용 (본 단계에서는 `src/**` 프로덕션 코드 무변경)  
> **대상 시스템:** 2D 매치 시뮬레이션 엔진(`pitchSimEngine.ts`) · 전술 AI · 2.5D 공 물리 · 모듈형 도트 렌더러(`PitchMatch2D.tsx` / `LiveMatchBroadcast.tsx`)

---

## 1. 검증된 리서치 · 설치된 스킬 · 오픈소스 레퍼런스 목록

### 1.1 설치 완료된 외부 에이전트 스킬 (GitHub 실존 검증 완료)

| 스킬명 | 출처 저장소 | 검증 지표 / 라이선스 | 설치 경로 (워크스페이스) | 본 프로젝트 적용 핵심 원리 |
|---|---|---|---|---|
| `camera-systems` | [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) | ★13,806 · Apache-2.0 (`38c4a026`) | `.agents/skills/camera-systems/SKILL.md` | `1 - exp(-rate * dt)` FPS 독립 감쇠, Look-ahead 별도 이징, 데드존, 뷰 사각형 경계 클램핑, 텔레포트 스냅 |
| `ai-behavior-trees-utility-ai` | 동일 저장소 | ★13,806 · Apache-2.0 (`38c4a026`) | `.agents/skills/ai-behavior-trees-utility-ai/SKILL.md` | Dave Mark `[0..1]` 정규화 응답 곡선, `Compensate(prod, n)` 0-거부권 보존, 양수 스코어 전용 히스테리시스, 오버플로 방지 Softmax |
| `game-ai` | 동일 저장소 | ★13,806 · Apache-2.0 (`38c4a026`) | `.agents/skills/game-ai/SKILL.md` | `Perceive → Decide → Steer → Animate` 4계층 분리, 우선순위 절삭 스티어링, FSM 상태 전이 히스테리시스 |
| `physics-tuning` | 동일 저장소 | ★13,806 · Apache-2.0 (`38c4a026`) | `.agents/skills/physics-tuning/SKILL.md` | 고정 타임스텝(`FIXED_DT`) + 렌더 보간 `alpha` 분리, 터널링 방지 속도 상한, 반발 계수/감쇠 튜닝 |
| `game-feel` *(기존 전역 탑재)* | 동일 저장소 | ★13,806 · Apache-2.0 | `~/.gemini/skills/game-feel/SKILL.md` | 감쇠 `trauma^2` 카메라 셰이크(팔로우 후 최종 오프셋 합산), 실세계 시간 감쇠, 과잉 연출 방지 |

- **프로젝트 전용 신규 스킬 생성 완료:** [`.agent/skills/pixel-2d-football-sim/SKILL.md`](file:///home/antigravity/darksuri82/roadtotreble/.agent/skills/pixel-2d-football-sim/SKILL.md) (Antigravity 로컬 레지스트리 동시 등록 완료)

### 1.2 검토 후 의도적으로 미설치(제외)한 GitHub 스킬 목록

| 저장소 / 스킬 | 검증 지표 / 라이선스 | 제외 사유 |
|---|---|---|
| [`mankidev/codixel`](https://github.com/mankidev/codixel) | ★417 · MIT | 자체 Node PNG 생성 CLI(`P.solid`/`P.Rig`) 전용으로 HTML5 Canvas 2D 런타임 동적 베이킹과 맞지 않음 |
| [`crsolver/claude-pxl`](https://github.com/crsolver/claude-pxl) | ★771 · MIT | `.px.js` DSL 정적 PNG 익스포트 도구이며 실시간 매치 스프라이트 아키텍처에 부적합 |
| [`willibrandon/pixel-plugin`](https://github.com/willibrandon/pixel-plugin) | ★447 · MIT | 외부 Aseprite MCP 런타임을 전제하므로 브라우저 기반 절차적 스프라이트 생성에 불필요 |
| [`omer-metin/skills-for-antigravity`](https://github.com/omer-metin/skills-for-antigravity) (`pixel-art-sprites`) | ★254 | 페르소나 보일러플레이트 비중이 큼. 유효한 정수 배율 스케일링·4프레임 보행 사이클·실루엣 테스트 원칙만 추출하여 프로젝트 전용 스킬에 통합 |
| [`NousResearch/hermes-agent`](https://github.com/NousResearch/hermes-agent) (`optional-skills/creative/pixel-art`) | ★268,987 · MIT | Python 이미지 파일 Floyd-Steinberg 디더링 변환 스크립트(코드 기반 캐릭터 생성과 무관) |
| `awesome-gamedev-agent-skills` (`performance-optimization`) | ★13,806 · Apache-2.0 | Godot/Unity/Unreal/Roblox 엔진 프로파일러 명령 위주이므로 Canvas 2D 캐싱 원칙만 전용 스킬에 내재화 |

### 1.3 핵심 알고리즘 · 오픈소스 2D 축구 레퍼런스

1. **2D 픽셀아트 & Canvas 2D 파이프라인**
   - **MDN Web Docs** ([`imageSmoothingEnabled`](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/imageSmoothingEnabled), [`Optimizing canvas`](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas), [`Pixel manipulation`](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Pixel_manipulation_with_canvas)) 및 **WHATWG [`OffscreenCanvas`](https://html.spec.whatwg.org/multipage/canvas.html)**: 오프스크린 프리베이킹 스트립, `ctx.imageSmoothingEnabled = false`, 정수 좌표 스냅(`Math.round`), 단일 `drawImage` 블리팅, `ImageData` / RLE `fillRect` 최적화, Y-Sorting(발끝 Y 오름차순 정렬).
   - **Pedro Medeiros (`saint11`)** ([Pixel Art Articles](https://saint11.art/pixel_articles/)): 실루엣 우선 가독성, 일관된 픽셀 밀도(Mixel 금지), 아웃라인·선택적 윤곽선(Selout), 4~6프레임 보행/질주 극값 포즈(Contact–Down–Passing–High Point).
2. **2D 축구 전술 AI · 스티어링 · Utility AI**
   - **Mat Buckland — *Programming Game AI by Example* (Ch.4 Simple Soccer)**: 검증 C++ 저장소 [`HEP85/game-ai`](https://github.com/HEP85/game-ai) (★43) 및 JS/Phaser 포팅 [`eric-therond/simplesoccer`](https://github.com/eric-therond/simplesoccer) (★10)의 `SupportSpotCalculator.cpp/.js` — 패스 안전성(`isPassSafeFromAllOpponents`), 슈팅 가능성(`CanShoot`), 이상적 거리(`OptimalDistance`)를 스태거드 주기(`Regulator`)로 점수화.
   - **Craig Reynolds — *Steering Behaviors for Autonomous Characters* (GDC 1999)** ([원문](https://www.red3d.com/cwr/papers/1999/gdc99steer.html)) 및 JS 검증 구현 [`Mugen87/yuka`](https://github.com/Mugen87/yuka) (★1,468 · MIT): `ArriveBehavior.js`(감속 반경), `PursuitBehavior.js`(선제 예측 시간 $T = d / (v_{\max} + v_{\text{evader}})$), `InterposeBehavior.js`(두 대상 예측 위치 중간점 차단), `SeparationBehavior.js`(거리 역비례 반발).
   - **Dave Mark — *Behavioral Mathematics for Game AI* (2009) & GDC IAUS**: 모든 고려요소(Consideration)의 `[0..1]` 정규화 응답 곡선(`Linear`, `Quadratic`, `Sigmoid`, `Smoothstep`), `Compensate(prod, n)` 결합, 양수 원점수 전용 히스테리시스(`+0.05`), 오버플로 방지 온도 Softmax.
3. **2.5D 축구공 마그누스 물리 & 오픈소스 2D 축구 엔진**
   - **[`ZOXEXIVO/open-football`](https://github.com/ZOXEXIVO/open-football)** (★276 · Rust):
     - `src/core/src/match/engine/ball/ball/flight/motion.rs`의 `SpinModel::clamped`, `SpinModel::magnus_accel` ($\mathbf{a}_M = k_M (\boldsymbol{\omega} \times \mathbf{v})$), `SpinModel::from_strike` (수직축 `side_spin` 횡커브와 수평직교축 `top/backspin` 드롭·체공 분리로 고포물선 폭주 방지).
     - `ballistics.rs` & `roll.rs`: `GROUND_FRICTION`(초당 15% 감속) 및 지면 구름 거리 폐쇄형 공식 `BallRoll::range(speed)`.
     - `openspec/specs/core/match/engine/teamplay/spec.md`: 클로저(Closer)의 크로스/골라인 차단 위치 선정 및 백패스 중 점유권 일관성 규칙.
   - **기타 검증 2D 축구 프로젝트**: [`GallagherAiden/footballSimulationEngine`](https://github.com/GallagherAiden/footballSimulationEngine) (★186 · JS) 및 TypeScript 현대화 포크 [`eozgit/footballsim`](https://github.com/eozgit/footballsim) (★5 · MIT), HTML5 Canvas 2D 렌더러 구조 [`cyntler/football2d`](https://github.com/cyntler/football2d) (★6 · MIT), Sensible World of Soccer 계승 오픈소스 [`YSoccer`](https://ysoccer.sourceforge.io/) (GPL-2.0 — 2D 탑뷰 공 추적 카메라, 피부/헤어 모듈 스프라이트, 하단 전술 레이더) 및 [`zlatkok/swos-port`](https://github.com/zlatkok/swos-port) (★40) · [`yonureker/sensibleJS`](https://github.com/yonureker/sensibleJS) (★5).

---

## 2. 현재 2D 엔진 정밀 해부 및 진단

### 2.1 현행 파일 아키텍처 현황

| 파일 | 규모 | 실제 역할 | 핵심 진단 |
|---|---|---|---|
| [`src/engine/pitchSimEngine.ts`](file:///home/antigravity/darksuri82/roadtotreble/src/engine/pitchSimEngine.ts) | 163KB (4,785줄) | 60Hz 틱 루프, 스티어링, 공 물리, 오프더볼, 캐리어 AI, Director 연출 | **단일 거대 파일 병목.** AI·물리·Director가 한 파일에 혼재하여 확장이 어려움 |
| [`src/engine/pitchTacticalParams.ts`](file:///home/antigravity/darksuri82/roadtotreble/src/engine/pitchTacticalParams.ts) | 55KB (1,523줄) | 5계층 전술 교리(`TeamTacticalDoctrine`), 14종 스타일·12종 역할 바이어스, 10종 포메이션 3단계 앵커 | 매우 체계적이나 생성한 바이어스 중 다수가 `pitchSimEngine.ts`에서 미사용 |
| [`src/components/league/LiveMatchBroadcast.tsx`](file:///home/antigravity/darksuri82/roadtotreble/src/components/league/LiveMatchBroadcast.tsx) | 151KB (3,570줄) | 중계 모달 셸, 스코어보드, 배속(`1x/2x/4x`), 터치라인 명령, 하프타임 라커룸, 라이브 교체 | **캔버스 렌더링은 직접 하지 않음.** `L2517-2605`에서 `PitchMatch2D`를 마운트해 중계 상태만 동기화 |
| [`src/components/league/PitchMatch2D.tsx`](file:///home/antigravity/darksuri82/roadtotreble/src/components/league/PitchMatch2D.tsx) | 52KB (1,578줄) | **실제 Canvas 2D 렌더러**, DPR 처리, `rAF` 루프, Glenn Fiedler 고정 타임스텝, 정적 피치 캐시, 바둑알/공/배너 드로잉 | 카메라 변환·Y-Sorting·스프라이트 블리팅·레이더·배속별 FX 절감 레이어가 아직 없음 |
| [`src/engine/tacticalMovement.ts`](file:///home/antigravity/darksuri82/roadtotreble/src/engine/tacticalMovement.ts) | 15KB (415줄) | 구버전 `computeTacticalPlayerOffset`, `pickTacticalPassNext` (`Math.random()` 사용) | **프로덕션 미사용(레거시 테스트 전용).** 실전 이동은 `pitchTacticalParams.ts`가 담당 |
| [`src/engine/matchEngine.ts`](file:///home/antigravity/darksuri82/roadtotreble/src/engine/matchEngine.ts) | 199KB | 공식 승패, 득점, 점유율/슈팅/xG 목표 및 `MatchEvent[]` 타임라인 산출 | **`pitchSimEngine`과 결합도 0.** 단방향 목표/이벤트 공급으로 승률·득점 밸런스 완벽 격리 |
| [`src/types/appearance.ts`](file:///home/antigravity/darksuri82/roadtotreble/src/types/appearance.ts) · [`playerAppearanceEngine.ts`](file:///home/antigravity/darksuri82/roadtotreble/src/engine/playerAppearanceEngine.ts) · [`clubhouseCharacterSprites.ts`](file:///home/antigravity/darksuri82/roadtotreble/src/engine/clubhouseCharacterSprites.ts) | 4KB + 10KB + 76KB | 1,775명 큐레이션 + 결정적 폴백 외형 DB, 28×40 `PixelGrid`, `#141016` 외곽선, 3톤 음영, 14헤어×8색×6피부×5눈×`S/M/L` | `getPlayerAppearanceVisualTokens`가 이미 공용 계약으로 준비됨. `PixelGrid`와 `OUTLINE = '#141016'`는 현재 내부 비공개 |

### 2.2 정밀 코드 감사에서 확인된 구체적 병목 · 버그 9건

1. **서포트 스팟 목표 조기 붕괴 (`pitchSimEngine.ts:4684-4702`):** `pickBestSupportSpot`을 16틱마다 1회 갱신하지만, 나머지 15틱 동안 `targetX = lerp(agent.targetX, anchor.x, 0.14)`를 실행해 약 `0.25초` 만에(`0.86^15 ≈ 0.10`) 어렵게 찾은 빈 공간 목표가 정적 포메이션 앵커로 빨려 들어가 오프더볼 침투 폭이 축소됩니다.
2. **CB `lineDiscipline` 라인 정렬 무효화 버그 (`pitchSimEngine.ts:4721-4724`):** `L4675`에서 `targetX = anchor.x`로 초기화한 뒤 `const lineX = anchor.x; targetX = lerp(targetX, lineX, ...)`를 호출해 실제 4백/3백 일자 수비라인 정렬이 **완전한 no-op**으로 작동합니다.
3. **문워크(Moonwalking) 및 `heading`–속도 불일치 (`pitchSimEngine.ts:320-336`):** `(vx, vy)`는 목표 방향으로 자유롭게 가속한 뒤 `heading`만 `baseTurnRate`로 회전하며 속도 크기만 `turnPenalty >= 0.84`로 감쇄합니다. 180° 급반전 시 캐릭터 방향(`heading`)과 이동 벡터(`vx, vy`)가 반대가 되어 최대 84% 속도로 뒷걸음질치며, `stepBallPhysics:4055`의 공 선행 좌표(`heading` 기준)가 몸 뒤로 처집니다.
4. **아군 전용 Separation (`pitchSimEngine.ts:288-306`):** 같은 팀 필드플레이어(`teammates[1..10]`)만 밀어내고 **상대 선수 간 충돌·몸싸움 분리가 전혀 없어** 공격수와 수비수가 서로 통과·중첩됩니다. `touchCooldown`(`L344-346`)은 감산만 되고 전혀 쓰이지 않습니다.
5. **단순 2차 베지어 기반 공 물리 (`pitchSimEngine.ts:4022-4181`):** `BallState`에 `vz`, 중력, 바운드, 공기 저항, 회전(`spin`), 마그누스 힘이 없고 `z = sin(progress * π) * maxArcZ`로만 계산됩니다. 모든 횡커브(`cut_inside_curler` 등)는 발사 시점 `ctrlY` 고정 굽힘이며, 도착 시 물리 접촉 여부와 무관하게 `passTargetIdx`에게 소유권이 순간 스냅됩니다.
6. **원터치 티키타카 & 압박 대처 부재 (`pitchSimEngine.ts:4140-4166, 1856-1919`):**
   - 일반 리셉션 최소 홀딩 하한 `minHold = 0.34s`(긴급 시 `0.24s`)가 삼자 연계 월 패스(`0.18s`) 외 모든 원터치 전개를 막습니다.
   - `possession` 전술의 `tempo = 0.88`이 `rawDelay` 분모에 들어가 오히려 **볼 소유 지연 시간(`~0.86s`)을 늘리는** 역효과가 발생합니다.
   - `carrierHoldTimer >= carrierDecisionDelay` 만료 전에는 상대가 태클 거리(`< 0.065`)까지 접근해도 즉시 패스/제치기로 전환하지 못합니다.
   - `A -> B -> A` 리턴 패스가 `returnPassBias > 0.35`(레지스타·프리롤10·타겟맨 등)에게만 허용되어 일반 `possession` 미드필더 삼각형 연계가 약합니다.
7. **개인기 부재 및 슈팅 능력치/역할 바이어스 단절 (`pitchSimEngine.ts:1968-2021, 1245-1366`):**
   - 드리블은 고정 `aheadSpot` 전진뿐이며 1v1 개인기·역동작 시스템이 전무합니다.
   - `attrs.sho`는 `pitchSimEngine.ts` 내 **참조 0회**, `shootBias`는 **L1991 박스 드리블 점수 `+0.16 * shootBias` 단 1회만 사용**됩니다.
   - `sweeperGkBias`(0회), `managerSynergy`(0회), `focalMode`(직접 분기 0회), `zone{Mid,Flank,Transition,Box}Edge`(0회), `setPieceFocus`(0회), `gk.{div,han,ref,pos}`(0회)가 실전 심 루프에서 사실상 놀고 있으며, `boxCrashBias`(`pitchTacticalParams.ts:1329`)에서 `inverted_winger`가 누락되어 있습니다.
8. **렌더러 구조 한계 & 테스트 가드레일 (`PitchMatch2D.tsx`, `v1213PlayerTacticsUi.test.ts`):**
   - 플레이어 루프(`PitchMatch2D.tsx:1222-1225`)가 Y-Sorting 없이 홈/원정 순으로 교차 렌더링됩니다.
   - `pitchCacheCanvas`가 화면 해상도로 베이킹되고 데스크톱 `lg+`에서 `pw/ph ≈ 2.64:1` 비균일 비율로 투영되어, 단순 줌 시 잔디·도트가 뭉개지거나 가로로 찌그러집니다.
   - 라이브 교체(`syncPitchSimConfig` `pitchSimEngine.ts:1075-1088`)가 `simSessionKey` 유지 상태로 `agent.profile.playerId`를 제자리 교체하므로 스프라이트 캐시는 **반드시 `playerId` 키**를 써야 합니다.
   - **테스트 가드레일 (`src/__tests__/v1213PlayerTacticsUi.test.ts:302-305`):** `PitchMatch2D.tsx`와 `LiveMatchBroadcast.tsx` 원문에 **`backdrop-blur` 및 `zoom:` 문자열이 주석·JS 키 포함 단 1건도 들어가면 테스트가 즉시 실패**합니다. 또한 `agent.profile.isFocalPoint`와 `resolveDisplayPhaseLabel` 존재가 필수 검증됩니다.
9. **매 틱 불필요한 배열 할당 (`pitchSimEngine.ts:4385-4386`):** 60Hz마다 `buildBaseFormationCoords`를 양 팀에 대해 매번 재생성합니다.

---

## 3. 목표 모듈 분리 아키텍처 (파일 비대화 방지 구조)

```mermaid
flowchart LR
  ME["matchEngine.ts\n(공식 승패·목표·MatchEvent)"] -->|"단방향 Targets + Events"| SIM["pitchSimEngine.ts\n(~85KB 오케스트레이터·Director·메트릭)"]
  TP["pitchTacticalParams.ts\n(5계층 교리·프로필·10포메이션)"] --> SIM
  APP["appearance.ts + playerAppearanceEngine.ts\n(1,775+ 외형 DB & 팔레트)"] --> SPR["pitchPixelSprites.ts (신설)\n(36x40 모듈 바디+헤드 앵커\n504x80 프리베이킹·FX 풀)"]

  SIM <-->|"오프더볼·서포트·티키타카·Utility"| AI["pitchTacticalAiEngine.ts (신설)\n(14x12x5 매트릭스·Buckland v2)"]
  SIM <-->|"2.5D 마그누스/포물선·개인기·스티어링"| PHY["pitchSkillBallPhysics.ts (신설)\n(3종 슛·개인기 2종·22인 분리)"]

  SIM -->|"읽기 전용 PitchSimState + alpha"| PM["PitchMatch2D.tsx\n(듀얼 뷰 토글·World/HUD 패스\n22인 레이더 미니맵)"]
  CAM["pitchCameraEngine.ts (신설)\n(Look-ahead·데드존·셰이크)"] --> PM
  SPR --> PM
  LMB["LiveMatchBroadcast.tsx\n(기존 중계 모달 셸 < +15줄)"] --> PM
```

| 모듈 | 소유 책임 | 예상 파일 크기 목표 |
|---|---|---|
| `src/engine/pitchSimEngine.ts` *(슬림화)* | Mulberry32 PRNG, `createPitchSimState`/`syncPitchSimConfig`, `stepPitchSim` 틱 오케스트레이터, `enforcePenaltyBoxFreezeGuard`, `stepDirectorCue`, `updateLiveMetrics` | `163KB → ~85KB` |
| `src/engine/pitchTacticalAiEngine.ts` *(신설 · Phase A)* | 14×12×5 IP/OOP 행동 매트릭스, Buckland Support Spot v2 + `Interpose`, CB `lineDiscipline`, 압박 단계별 홀딩/스캔, 원터치 티키타카, Dave Mark Utility AI 의사결정 | `~35–42KB` |
| `src/engine/pitchSkillBallPhysics.ts` *(신설 · Phase A)* | `BallState` 2.5D 물리(`vz`·중력·바운드·마찰·마그누스 `spinZ/spinY`), 슈팅 3종 궤적 + Director 도착점 역산 솔버, 1v1 개인기(`marseille_turn` / `phantom_dribble`), 22인 분리 + 안티-문워크 스티어링 | `~26–32KB` |
| `src/engine/pitchPixelSprites.ts` *(신설 · Phase B)* | `36×40` 8포즈 14프레임 바디 시트 + `headAnchor(x, y)` 합성, `#141016` 1px 외곽선, `504×80` 오프스크린 스트립 캐시(`playerId` 키), 발밑 전술 링, 고정 크기 FX 링 버퍼 | `~28–36KB` |
| `src/engine/pitchCameraEngine.ts` *(신설 · Phase C)* | Look-ahead 이징 추적, `1 - exp(-rate * dt)` 스무딩, 데드존, 뷰 경계 클램핑, 등방성 `camScale`, 텔레포트 리셋, 포스트 팔로우 `trauma^2` 셰이크 | `~8–12KB` |
| `src/components/league/PitchMatch2D.tsx` *(확장)* | `TV 줌인 도트 뷰` ↔ `전체 전술 뷰` 토글, 월드 피치 고해상도 캐시, Y-Sorting 스프라이트 렌더, 하단 반투명 전술 레이더, 배속별(`1x/2x/4x`) FX 절감 | `52KB → ~65KB` |
| `src/components/league/LiveMatchBroadcast.tsx` *(최소 접촉)* | 캔버스 래퍼 안정화 외 무변경 (기존 배속·터치라인·하프타임·교체·가드레일 100% 유지) | `151KB` (변동 <15줄) |

---

## 4. Phase A — 전술·역할·세부능력치 다면적 AI & 개인기/슈팅 물리 (`pitchTacticalAiEngine.ts` · `pitchSkillBallPhysics.ts`)

### A.1 14종 플레이스타일 × 12종 개별 역할 × 5종 전술 IP/OOP 매트릭스

기존 `TeamTacticalDoctrine` + `PlayerAgentProfile`의 미활용 바이어스(`shootBias`, `attrs.sho`, `sweeperGkBias`, `holdPositionBias`, `focalMode`, `zone*Edge`, `gk.*`)를 전부 실전 로직에 연결하고, 각 선수에게 매 틱 명시적 **오프더볼 의도 벡터**와 **적극성 계수**를 부여합니다.

#### ① 14종 플레이스타일 행동 매트릭스

| 플레이스타일 (`PlaystyleId`) | 공격 시(IP) 오프더볼·전개 행동 | 수비 시(OOP) 압박·위치 규율 | 핵심 세부능력치 가중 & 시그니처 발동 |
|---|---|---|---|
| `line_breaker` | 최종 수비라인 어깨선(`oppBacklineX`) 대기 후 사선 뒷공간(`sprint=0.98`) 침투 | 전방 압박 시 패스 길목 각도 차단; 블록 형성 시 역습 아웃렛 유지 | `phy`, `sho` — 스루패스 우선 수신, 1v1 `power_drive`/`chip` 선호 |
| `complete_forward` | 빌드업 시 하강 벽 패스(`dropToLink`), 파이널 서드 박스 중앙 침투 전환 | 1선 압박 참여도 균형(중간), 전환 시 중앙 CB 견제 | `sho`, `aer`, `pas`, `phy` — 상황에 따라 감아차기/헤더/벽패스 전천후 선택 |
| `poacher` | 6야드/페널티 스팟 주변 오프사이드 라인 포켓 유영, 크로스 니어·파포스트 어택 | 압박 가담 최소(`pressEagerness` 낮음), 체력 보존 후 리바운드 집중 | `sho`, `aer` — 원터치 박스 마무리, 리바운드 반응 반경 `+25%` |
| `inverted_winger` | 측면 수신 후 하프스페이스로 대각 컷인(`cutInside`), 반대편 윙백 오버랩 공간 개방 | 하프스페이스 전환 압박 후 측면 복귀는 중위 수준 | `dri`, `sho`, `pas` — 1v1 `phantom_dribble` + 존14 감아차기(`curler`) 최우선 |
| `classic_winger` | 터치라인 폭(`y` 극단) 유지, 수비 풀백 바깥쪽 직선 가속 돌파 후 얼리/바이라인 크로스 | 터치라인 트랩 유도(`Math.abs(ball.y - 0.5) > 0.34` 시 윙백과 협공) | `cro`, `dri`, `phy` — 바이라인 컷백 & 정밀 횡스핀 크로스(높은 `cro` 휘어짐) |
| `playmaker_10` | 볼 사이드 라인 사이 포켓(`zone14`/하프스페이스) 유영, 3자 연계 벽 패스 허브 | 중앙 패스 레인 `Interpose` 차단 우선, 무리한 추격 자제 | `pas`, `dri` — 원터치 스루/리턴 패스 가중치 최상, `marseille_turn` 탈압박 |
| `box_to_box` | 2선에서 박스 페널티 아크까지 늦은 침투(`boxCrashBias` + 늦은 쇄도 타이밍) | 아군 진영~상대 진영 광역 추격(`pressEagerness` 최상, 높은 활동량) | `stamina`, `phy`, `sho` — 미드필드 2차 볼 경합·아크 정면 `power_drive` |
| `deep_playmaker` | 6번 포켓 정위치에서 압박을 끌어낸 뒤 대각선 롱스위치/전진 종패스 | 포백 앞 중앙 존 `Interpose` 커버, 무리한 돌출 억제(`holdPositionBias`) | `pas`, `cro` — 리셉션 시 스캔 여유 전개(`+0.12s` draw-and-split) & `long_switch` 정확도 보너스 |
| `ball_winner` | 후방 안전 밸브 지원(`dropToLink` 보조), 전방 패스 후 즉시 재정렬 | 볼 캐리어 최우선 적극 태클·세컨볼 저지(`tackleReach +15%`) | `def`, `phy`, `stamina` — 인터셉트 그림자 반경 확대 & 압박 성공률 보너스 |
| `attacking_wingback` | 같은 측 윙어 컷인 시 터치라인 바깥 고속 오버래핑(`overlapBias`), 바이라인 컷백 | 전환 직후 복귀 지연 리스크 반영(스프린트 복귀) | `cro`, `phy`, `stamina` — 오버래핑 크로스 빈도·스피드 극대화 |
| `ball_playing_cb` | 빌드업 시 측면 분할 후 1선 압박 깨는 라인 브레이킹 종패스/반대전환 | 라인 규율(`lineDiscipline`) 유지하되 전방 드리블 운반 시 후방 커버 연동 | `pas`, `def`, `dri` — `pressing` 상황에도 패닉 롱볼 대신 안전 전진 패스 |
| `stopper_cb` | 후방 잔류 안전 수비(코너킥/85분+ 추격전 제외) | 뒷공간 침투 스트라이커 밀착 대인 & 대인 태클(`holdPositionBias`로 무분별한 중원 돌출 억제) | `def`, `aer`, `phy` — 박스 내 슛 블록·헤더 경합 우위 |
| `sweeper_keeper` | 빌드업 시 페널티 아크 부근까지 전진해 3번째 CB 패스 옵션 수행 | 높은 수비라인 배후 스루패스 차단 뛰어나감(`sweeperGkBias > 0.65` 활성) | `gk.kic`, `gk.pos` — 빌드업 탈압박 킥 정확도 & 배후 인터셉트 |
| `shot_stopper` | 골라인 근접 유지(`holdPositionBias`), 안전한 측면 풀백/롱킥 배급 | 슈팅 각도 좁히기 & 1v1 반응 세이브 극대화 | `gk.div`, `gk.han`, `gk.ref` — Director/오픈플레이 세이브 연출 보정 |

#### ② 12종 개별 역할 & 3종 공격 중심축(`focalMode`) 전용 엔진 훅 확장
기존 7개 역할(`target_man`, `free_roam_10`, `regista`, `line_breaker_st`, `mezzala`, `overlapping_wb`, `inside_forward`) 외에 **미분기 5개 역할 + `focalMode` 3종**을 `pitchTacticalAiEngine.ts`에 명시적 분기로 추가합니다:
- `ball_winner_anchor`: OOP 시 `Interpose` 패스 길목 차단 우선, 볼 소유 시 전진 드리블 억제 + 가장 가까운 조율사에게 원터치 연결.
- `inverted_fb`: IP 시 하프스페이스 중원 삼각형 형성해 `A -> B -> C` 삼자 연계 `wall` 또는 1터치 탈압박 수행.
- `ball_playing_cb`: 상대 압박이 `nearestDefDist > 0.09`일 때 10m 전진 운반(`carry`)으로 상대 1선을 끌어낸 뒤 라인 브레이킹 패스 선택.
- `covering_stopper`: 파트너 CB가 압박 돌출 시 자동으로 후방 대각선 커버(`+0.045` 깊이 보정) 이동.
- `touchline_winger`: 반대편 측면 전환(`long_switch`) 수신 1순위 타깃 + 1v1 `phantom_dribble` 후 직선 컷백/크로스.
- `focalMode` 3종: `finish`(박스 내 슛 유틸리티 `+0.22`), `playmaking`(주변 아군 서포트 스팟 거리 축소로 1터치 삼각형 밀집), `iso_crack`(측면/하프스페이스 1v1 개인기 쿨다운 `-20%` & 고립 유도).

#### ③ 5종 전술별 템포 · 공간 배치 · 압박 매트릭스

| 전술 (`TacticId`) | 공격 전개 철학 (`buildUp` / `1-Touch`) | 서포트 스팟 가중 | 수비 블록 & 압박 트리거 | 슈팅/침투 성향 |
|---|---|---|---|---|
| `possession` | 여유 스캔 + **고속 1~2터치 삼각 순환** (`pas>=80` 시 `0.12~0.22s` 원터치 허용!) | `idealDist` 축소(`0.13`), 안전도(`laneSafety`)·삼각 각도 최우선 | 중~고라인 카운터프레스(`transition` 2.5초 즉시 압박) | 박스 침투/컷백 위주, `curler` 정밀 마무리 |
| `gegenpressing` | 탈취 직후 `3.2초` 전원 수직 쇄도 & 2선 박스 쇄도 | 볼 사이드 밀집(`crowdPen` 완화), 세컨볼 포켓 점유 | 극단적 하이 라인 + `pressersCount=3`, 백패스/터치라인 즉시 트랩 | 박스 외곽 압박 스틸 후 즉시 `power_drive` |
| `counter` | 로우블록 흡수 → 탈취 즉시 최전방 직선 스루패스 | `runBehindBias` 최우선, 1~2명 전방 아웃렛 잔류 | 콤팩트 로우블록(`defensiveCompactness=0.72`), 중앙 밀집 | `through_ball` 1v1 시 **`chip` 슛 가중 상향** |
| `wingplay` | 좌우 윙어+윙백 터치라인 폭 확장, 반대편 전환(`long_switch`) 빈번 | 측면(`c=4`)·파포스트 박스 쇄도 점수 `+0.30` | 측면 유도 후 더블팀 트랩 | 얼리 크로스 헤더 & 바이라인 컷백 |
| `balanced` | 국면(후방/중원/파이널서드)에 맞춘 적응형 전개 | 균형 가중치 | 표준 미드블록(`0.88`) | 선수 개인 성향(`playstyles`·`attrs`)이 주도 |

#### ④ Buckland Support Spot v2 + `Interpose` + 실축 IP/OOP 오프더볼 확장
- **서포트 스팟 지속성 보장:** `PlayerAgentState`에 `supportSpotX`, `supportSpotY`, `supportSpotScore`를 추가해, 16틱 간격 재평가 시 새 스팟이 기존 스팟보다 **`+0.08` 이상 우수할 때만 교체**하고 비평가 틱에서는 정적 `anchor`로 붕괴(`lerp`)시키지 않습니다.
- **실축 공격(IP) 오프더볼 4종 분기 (`offBallIntent`):**
  1. `overlap_run` vs `underlap_run` 자동 분기: 같은 측 윙어가 터치라인에 넓게 서면 풀백/메찰라가 하프스페이스 안쪽으로 `underlap_run`, 반대로 윙어가 컷인(`cutInsideBias`/하프스페이스 위치)하면 풀백이 터치라인 바깥으로 `overlap_run` 질주.
  2. `dummy_run` (미끼 움직임): 파이널서드에서 패스 타깃이 아닌 전방 공격수/윙어가 대각 반대 채널로 스프린트해 마커를 끌고 빠져 중심 슈팅/침투 공간을 개방.
  3. `late_box_crash` (미드필더 늦은 박스 쇄도): `box_to_box`/`mezzala`/CM이 볼 깊이 `0.78` 도달 직전까지 페널티 아크 밖(`0.71~0.75`)에서 템포를 늦추다 컷백·크로스 순간 페널티 스팟으로 폭발 쇄도.
  4. `lavolpiana_drop` (`3-2 / 2-3` 라볼피아나 빌드업): `buildup` 국면에서 `regista`/`ball_winner_anchor`/CDM이 양 CB 사이(`x - dir * 0.05`)로 하강해 3백 축을 형성하고 양 풀백을 중원/측면 2선으로 전진시킴.
- **실축 수비(OOP) 조직 4종 확장 (`offBallIntent`):**
  1. `gegenpress_swarm`: 공 상실 직후 `3.0초` 동안(`transitionTimer > 0`) 게겐프레싱/강압박 팀의 볼 반경 `0.26` 내 최대 3~4인이 즉시 역압박 포위망 형성.
  2. `cover_shadow` & `interpose_lane`: Reynolds `Interpose`로 1차 압박자 뒤 홀딩 미드필더가 `(캐리어 예측 위치 + 위험 공격수 예측 위치) / 2`로 이동해 패스 길목 차단(`holdPositionBias`로 `stopper_cb`/`ball_winner_anchor` 돌출 억제).
  3. `flank_double_team` (측면 `2:1` 고립): 볼이 터치라인 구역(`|ball.y - 0.5| > 0.34`)에 갇히면 볼 사이드 풀백+윙어/메찰라가 동시에 크로스/리턴 길목 2:1 더블팀 압축.
  4. `offside_trap_step` (최종 라인 통일 전진): 비압박 CB들을 공통 기준선 `teamBacklineX`로 정렬(기존 `lineDiscipline` no-op 버그 해소)하고, 상대가 백패스하거나 후방에서 공을 멈출 때 CB 라인 전체가 `+0.032` 동기 전진해 오프사이드 트랩 가동.

---

### A.2 티키타카 · 패스 · 실축 연계 패턴 7종 (`PASS_PATTERN_CATALOG`) & 여유 전개

하드코딩 분기 대신 **패턴 카탈로그(`PASS_PATTERN_CATALOG`)**로 7종 연계의 발동 조건·홀딩 리듬·연계 궤적·Phase B/C 콜아웃 라벨을 통합 관리합니다.

| 패턴 ID (`PitchPassPatternId`) | 발동 게이트 (능력치 · 역할 · 전술 · 상황) | 홀딩/릴리스 리듬 | 공간·패스 기하학 & 전술 배지 |
|---|---|---|---|
| `one_two_wall` | `pas >= 78 && dri >= 75` 또는 `synergy >= 2`, 근거리에 리턴 가능 벽 파트너 B 존재 | **A 패스 → `0.22~0.28s` B 원터치 리턴** | A가 B에게 패스 직후 마커 뒷공간으로 침투(`OneTwoWallState`)하고 B가 전방 리드 리턴 |
| `third_man_run` | `thirdManFreq` 가중 + 벽 선수 B(`target_man`/`free_roam_10`/`regista`) + 주자 C(`line_breaker_st`/`mezzala`) | `0.18~0.24s` B 원터치 레이오프 | A → 하강한 B → 뒷공간 쇄도 C 삼각 침투 (`삼자 연계`) |
| `la_pausa` | **`attrs.pas >= 85`** OR `regista`/`deep_playmaker`/`playmaker_10`, 압박자 `0.075..0.16` 유인 구간 | **`0.50 ~ 0.90s` 템포 정지 유인** *(턴당 1회 제한)* | 속도를 죽여 수비수를 끌어낸 뒤 등 뒤 빈 공간으로 스루/전진 패스 (`라 파우사`) |
| `rondo_triangle` | `possession` 전술 OR `tiki_taka` 특성 OR `synergy >= 2` (`pas >= 78 && dri >= 76`), 안전 삼각 레인 존재 | **`0.22 ~ 0.38s` 리드미컬 원투터치** *(1x 핑퐁 방지 하한 `0.22s` 보장)* | 과밀 압박 존에서 짧고 안전한 삼각 순환으로 압박 무력화 (`삼각 원터치`) |
| `diagonal_switch` | 볼 사이드 반경 `0.20` 내 상대 `>= 3명` 과밀 & 반대 측면 `<= 1명` 고립 | 표준 스캔(`0.35~0.55s`) | 반대편 `touchline_winger`/`overlapping_wb`로 고포물선(`maxArcZ 0.65~0.95`) 전환 (`측면 전환`) |
| `through_ball_lead` | 주자 `runBehindBias > 0.50` 또는 역습 전환(`transitionTimer > 0`), 뒷공간 오픈 | `0.22~0.38s` | 수비 라인 뒤 예상 지점(`mate.pos + mate.vel * 0.42 + dir * 0.035`) 공간 패스 (`스루패스`) |
| `cutback_and_early_cross` | 파이널서드 측면(`|y-0.5| > 0.22`), 박스 내 `target_man`/`poacher`/`late_box_crash` 존재 | `0.22~0.34s` | 바이라인 컷백(페널티 스팟) 또는 얼리 횡스핀 크로스 (`컷백 / 크로스`) |

- **고압박 조기 인터럽트 안전장치:** 캐리어가 여유 구간(`carrierDecisionDelay < 2.5`)에서 볼을 끌던 중 상대 수비수가 `nearestDefDist < 0.068`까지 육박하면(`carrierHoldTimer >= 0.14s`) 즉시 Utility AI를 조기 재호출해 패닉 방출이나 개인기 돌파를 수행합니다(박스 스톨 테스트용 인공 지연 `>= 2.5s`는 건드리지 않음).
- **Dave Mark Utility AI 스코어링:** 모든 고려요소 $c_k \in [0, 1]$ (`Sigmoid`, `Smoothstep`, `InverseLerp01`)를 `Compensate(prod, n)`으로 결합하며, 0점 거부권 · 양수 원점수 전용 `+0.05` 히스테리시스 · `T = 0.16` 오버플로 방지 Softmax를 `nextSimRng(state)` 결정론으로 수행합니다.

---

### A.3 개인기 카탈로그 8종 (`SKILL_MOVE_CATALOG`) & 엄격한 게이트/대결 체계

아케이드식 남발을 원천 차단하기 위해 모든 개인기는 **데이터 카탈로그(`SKILL_MOVE_CATALOG`)**의 능력치 하한 · 구역/각도 조건 · 희귀 가중치 · **개인/팀 이중 쿨다운**을 통과한 경우에만 발동하며, 실패 시 수비수 `def`/`phy`에 의해 즉시 태클·탈취당합니다.

| ID (`PitchSkillMoveId`) | 한글명 / 시그니처 | 능력치 · 역할 · 스타일 게이트 | 발동 구역 / 수비 접근 | 쿨다운 (개인 / 팀) · 희귀도 | Phase B 포즈 / FX / 공 궤적 시그니처 |
|---|---|---|---|---|---|
| `marseille_turn` | 마르세유 턴 (360° 스핀) | `dri >= 84` | 중앙·하프스페이스 · 정면(`\|Δθ\| < 42°`) | `5.0s / 2.0s` · 가중 `1.00` | `skill_spin` (2f) · `spin_ring` · 0.42s 360° 회전 탈압박 |
| `phantom_dribble` | 팬텀/라 크로케타 | `dri >= 83` | 전 구역 · 사선/측면 대치 | `4.8s / 2.0s` · 가중 `1.05` | `skill_feint` · `feint_afterimage` · 횡슬라이드 + 순간 가속 |
| `elastico` | 엘라스티코 (S자 급꺾기) | **`dri >= 87`** (또는 `iso_crack` + `dri >= 85`) | 파이널서드 (`depth >= 0.58`) | `6.2s / 2.3s` · 가중 `0.58` | `skill_feint` · `feint_afterimage` · 바깥→안쪽 S자 2단 꺾기 |
| `stepover_burst` | 스텝오버 폭발 가속 | `dri >= 80 && phy >= 78` | 측면·박스 외곽 모서리 | `4.8s / 2.0s` · 가중 `0.95` | `skill_feint` · `dust_burst` · 0.14s 정지 페이크 후 외측 폭발 돌파 |
| `body_feint_drop` | 바디 페인트 (어깨 꺾기) | `dri >= 82 && pas >= 80` | 전 구역 (중앙/하프스페이스 우대) | `4.8s / 2.0s` · 가중 `0.92` | `skill_feint` · `feint_afterimage` · 역방향 흔든 뒤 반대편 전진 |
| `cruyff_turn` | 크루이프 턴 (180° 접기) | `dri >= 82` | 측면 바이라인·박스 모서리 | `5.4s / 2.1s` · 가중 `0.85` | `skill_spin` · `skid_mark` · 킥/크로스 모션 직후 뒤꿈치 180° 접기 |
| `nutmeg_poke` | 알까기 (넛메그 돌파) | **`dri >= 85`** | 정면 1v1 대치 (`\|Δθ\| < 26°`) | `6.8s / 2.4s` · 희귀 **`0.36`** | `skill_feint` · `feint_afterimage` · 공을 수비수 사이 정면 선행 찔러넣기 |
| `sombrero_flick` | 솜브레로/힐플릭 | **`dri >= 88`** | 파이널서드 정면 압박 | `8.2s / 2.8s` · 초희귀 **`0.22`** | `skill_spin` · `chip_arc` · **공 `z_peak = 0.58` 포물선**으로 수비 머리 위 넘김 |

- **스태미나 & 대결 판정:** `staminaPct < 38` 시 개인기 금지(`staminaPct < 55` 시 쿨다운 `+1.5s`). 성공 확률은 로지스틱 대결:
  $$z = 0.048(\text{atk.dri} - \text{def.def}) + 0.018(\text{atk.phy} - \text{def.phy}) + \text{traitBonus} - 0.35\max(0, \text{nearbyDefs} - 1) - \text{fatiguePen}$$
  $$P_{\text{success}} = \text{clamp}\!\left(\frac{1}{1 + e^{-z}},\, 0.22,\, 0.84\right)$$
  성공 시 수비수 `wrongFootedTimer = 0.44~0.58s`(이동속도 `×0.42`, 태클 불가), 실패 시 수비수 `slide_tackle` 포즈 전환 + `skid_mark` + 소유권 탈취.

---

### A.4 슈팅 & 피니시 카탈로그 8+1종 (`SHOT_STYLE_CATALOG`) & 2.5D 마그누스/너클 물리

#### ① 9종 슈팅/피니시 카탈로그 (`SHOT_STYLE_CATALOG`)

| ID (`PitchShotStyleId`) | 발동 게이트 (능력치 · 스타일/역할 · 상황) | 2.5D 물리 파라미터 (`v`, `vz0`, `spinZ`, `spinY`, `wobble`) | Phase B 포즈 / FX / 콜아웃 |
|---|---|---|---|
| `finesse_curler` | `cut_inside_curler` / `direct_free_kick` OR 하프스페이스 각도 + `sho >= 79 && pas >= 76` | 중속 `0.58~0.68`, `vz0 = 0.52`, 강한 안쪽 `spinZ = ±14`, `spinY = -4` | `kick` · `curler_trail` · `감아차기` |
| `trivela_curler` | **`sho >= 82 && pas >= 82`**, 동측면 외곽/하프스페이스 역각도 | 중속 `0.60~0.70`, `vz0 = 0.48`, **역방향 바깥 `spinZ = ∓15`** | `kick` · `trivela_trail` · `트리벨라` |
| `power_drive` | `long_range_cannon` OR 박스 정면 + `sho >= 82 && phy >= 76` | 최고속 `0.78~0.92`, 저탄도 `vz0 = 0.28`, 탑스핀 `spinY = -9` | `kick` · `power_streak` · `강슛` |
| `knuckleball` | **`sho >= 85` & 거리 `>= 0.21` (22m+ 중거리/직접FK)** | 고속 `0.74~0.86`, `vz0 = 0.58`, **`spinZ = 0`**, 후반 급낙하 `spinY = -12` + 횡와블 `wobbleAmp = 0.013` | `kick` · `knuckle_wobble` · `무회전 너클` |
| `chip_lob` | 1v1 찬스(`through_ball`/`counter`)에서 **GK 전진 `>= 0.042`** + `sho >= 80 && pas >= 77` | 저속 `0.38~0.46`, **고포물선 `vz0 = 1.28` (`z_peak ~ 0.95`)**, 백스핀 `spinY = +9` | `kick` · `chip_arc` · `칩슛` |
| `low_driven` | 박스 내/에지 + `sho >= 78` (`poacher` / `line_breaker_st` 가중 `×1.6`) | 고속 `0.74~0.84`, **`vz0 = 0.08` (`z <= 0.06` 지면 밀착)**, 저마찰 구석 쇄도 | `kick` · `low_driven_zip` · `낮은 깔아차기` |
| `first_time_volley` | 공중볼 도착(`ball.z >= 0.16`) 또는 `cutback` 원터치 즉시 타격 | 고속 `0.72~0.84`, `vz0 = 0.34`, 강한 탑스핀 `spinY = -10` | `kick` · `volley_flash` · `논스톱 발리` |
| `power_header` | 크로스/코너킥 공중볼(`ball.z >= 0.22` 또는 `wing_cross_header`/`corner_kick`) + **`aer >= 82`** | 중속 `0.56~0.66`, 하향/수평 `vz0 = 0.20`, 바운드 연출 | `header_jump` · `header_impact` · `파워 헤더` |
| `gk_round_dribble` *(1v1 돌파)* | **`dri >= 85`** 1v1 단독 돌파(`through_ball_1v1`/`counter`/`solo_dribble`, `goal`/`save` 시) | `execute_route` 중 1차로 GK 옆 횡돌파(`0.055`) 후 빈 골대 `low_driven` 슬롯인 | `skill_feint` → `kick` · `gk_round_dash` · `GK 제치기` |

#### ② 2.5D 탄도·마그누스·너클볼 적분 및 Director 도착 오차 `< 0.002` 솔버
- **마이크로 서브스텝 (`SUBSTEP = 1/60`):** `v94RebalanceAndUx` / `v1161MatchStatCapsRemoved` 등에서 `dt = 0.05` 또는 `0.25`로 호출될 때도 수치 발산이 없도록 탄도 모드는 내부적으로 `1/60` 이하 마이크로 스텝으로 적분합니다.
- **물리 방정식:**
  - 마그누스: $a_{M,x} = -k_M \omega_z v_y$, $a_{M,y} = +k_M \omega_z v_x$, $a_{M,z} = k_L \omega_y |\mathbf{v}_{xy}|$ (클램핑 $|\omega_z| \le 18$, $|\omega_y| \le 14$).
  - 너클볼 횡요동(`wobbleAmp > 0`): 비행 진행률 $p > 0.38$ 후반부에 속도 직교 방향 $\mathbf{n}_\perp$으로 `sin(wobblePhase) * wobbleAmp` 급변위/드롭 부여.
  - 공기 저항 $e^{-0.32 \Delta t}$ · 잔디 마찰 $e^{-1.45 \Delta t}$ · 중력 $v_z -= G\Delta t$ · 잔디 바운드($e = 0.52$, 수평 감쇠 `0.86`, 스핀 감쇠 `0.72`).
- **Director 도착 정합성 솔버 (`solveGuidedShotBallistics`):** `stepBallisticMicroStep`과 동일한 적분 루프를 발사 전 최대 3회 시뮬레이션-잔차 보정($\mathbf{v}_0 \leftarrow \mathbf{v}_0 + (\mathbf{p}_{\text{target}} - \mathbf{p}_{\text{sim}}(T)) / T$)해 **`curler`/`trivela`/`knuckleball`/`chip` 전 종에서 `shotEnd` 오차 `< 0.002` 보장**(`v1143Pitch2dGoalSync` 100% 보존).

---

### A.5 22인 충돌 분리(Separation) & 안티-문워크 스티어링

1. **22인 분리(Separation):** 아군 분리 반경 `0.062`, 상대 소프트 분리 반경 `0.036`(`attrs.phy` 비례 밀림 차등, 활성 태클/개인기 접촉 중 완화).
2. **안티-문워크 & 시선 분리:** 달리기 시 `(vx, vy)`를 `heading` 방향으로 정렬 보간하고, 저속 수비 조키(`distToBall < 0.14 && !sprinting`) 중에는 `facingAngle`을 공 방향으로 유지하며, `|cos(facingAngle)| > 0.30`(수직 ±18° 데드밴드)일 때만 `facingRight`를 전환합니다.

---

## 5. Phase B — 모듈형 액션 도트 스프라이트 엔진 (`src/engine/pitchPixelSprites.ts`)

### B.1 규격 통일 & 기존 외형 DB 100% 재사용

- **논리 셀 규격:** **`36×40` px** (`cx = 18`, 발 접지 기준선 **`footY = 36`**, 그림자 `rows 36..38`).
- **재사용 모듈:** `PLAYER_HEIGHT_PIXEL_METRICS` (`S: 31px / M: 34px / L: 36px`), `PLAYER_SKIN_PALETTES` (6톤), `PLAYER_HAIR_COLOR_PALETTES` (8색), `PLAYER_HAIR_STYLE_IDS` (14종), `PLAYER_EYE_STYLE_IDS` (5종), `resolvePlayerAppearance` / `getPlayerAppearanceVisualTokens`, `shadeHex`, `guardClubKitContrast`, `OUTLINE = '#141016'`.
- **단일 윤곽선 합성 규칙:** 바디 액션 프레임 + `headAnchor(x, y)` 머리를 단일 `PixelGrid(36, 40)`에 그린 뒤 **마지막에 4방향 이웃 `applyOuterOutline('#141016')`을 1회만 실행**해 목 경계선 절단·이중 외곽선을 방지합니다.

### B.2 9종 액션 포즈(15프레임) & `headAnchor(x, y)` · `fxCue` 호환 규격표

*(기본 기준은 `M` 티어 `headTopY = 7`; `S`는 `dy + 2`, `L`은 `dy - 2` 자동 보정. 8종 개인기·8+1종 슈팅 모두 이 9개 포즈 + `fxCue` + 공 궤적으로 표현해 아트 폭증을 방지함)*

| 액션 포즈 (`PitchSpriteAction`) | 프레임 (`0..14`) | 수 | 루프 / 지속 | `headAnchor (dx, dy)` *(기준 `M`)* | 머리뷰 | 대응 레퍼토리 (Phase A 출력 매핑) |
|---|---|---|---|---|---|---|
| `idle` | `0, 1` | 2f | 루프 (2.2Hz) | `(0, 0)`, `(0, 1)` | `side` | 정지 / `la_pausa` 스캔 대기 |
| `run` | `2, 3, 4, 5` | 4f | 루프 (7~12Hz) | `(1, -1)`, `(1, 0)`, `(1, -1)`, `(1, 0)` | `side` | 일반 주행 · 오버래핑 · 역습 질주 |
| `kick` | `6, 7` | 2f | 원샷 (`0.26s`) | `(-1, 0)`, `(2, 1)` | `side` | 패스 7종 · 슈팅 7종(`curler/trivela/power/knuckle/chip/low/volley`) |
| `slide_tackle` | `8` | 1f | 원샷 (`0.34s`) | `(-5, 9)` | `side` | 태클 차단 / 개인기 저지 슬라이딩 |
| `header_jump` | `9` | 1f | 원샷 (`0.38s`) | `(1, -5)` | `side` | `power_header` / 크로스·코너 공중볼 경합 |
| `gk_dive` | `10` | 1f | 원샷 (`0.46s`) | `(6, 8)` | `side` | GK 다이빙 선방 (`shot_flight` 중) |
| `skill_spin` | `11, 12` | 2f | 원샷 (`0.42s`) | `(0, 0)`, `(0, -1)` | `f11: back`, `f12: front` | `marseille_turn` · `cruyff_turn` · `sombrero_flick` |
| `skill_feint` | `13` | 1f | 원샷 (`0.36s`) | `(2, 2)` *(낮춘 상체 페인트)* | `side` | `phantom_dribble` · `elastico` · `stepover_burst` · `body_feint_drop` · `nutmeg_poke` · `gk_round_dribble` |
| `celebrate` | `14` | 1f | 홀드 (`1.5s`) | `(0, -3)` | `front` | 득점 리빌(`outcome === 'goal'`) 세리머니 |

### B.3 오프스크린 프리베이킹 스트립 (`540×80`) & 60fps 캐시 전략

- **단일 스트립 규격:** 가로 `15 frames × 36px = 540px`, 세로 `2 rows × 40px = 80px` (`Row 0`: 우측, `Row 1`: 사전 좌우반전 좌측).
- **메모리·성능:** 27명 기준 $27 \times 540 \times 80 \times 4\text{ B} \approx \mathbf{4.67\text{ MB}}$, 킥오프 베이킹 `~11 ms`, 라이브 교체 1인 증분 `< 0.7 ms`.
- **라이브 교체 안전 캐시 키:** `${playerId}|${kitPrimary}|${kitSecondary}|${isGk}`, 언마운트 시 `width = 0; height = 0` 해제.

### B.4 발밑 전술 인디케이터 & 고정 풀 픽셀 이펙트 (`fxCue` 연동)

- 발밑 타원 링(팀 컬러 + 공격 중심축 `isFocalPoint` 골드 링 보존 + 공 소유자 이중 링 & 진행 방향 셰브론 + 체력 피로 호 `<65%`).
- 고정 크기 FX 링 버퍼(`MAX_FX = 48`): `dust_burst`(먼지), `skid_mark`(슬라이딩/크루이프 턴), `spin_ring` / `feint_afterimage`(개인기 잔상), `curler_trail` / `trivela_trail` / `knuckle_wobble` / `power_streak` / `chip_arc` / `low_driven_zip` / `volley_flash` / `header_impact` / `gk_round_dash` 공·잔상 연출 및 2.5D 그림자 분리.

---

## 6. Phase C — 공 추적 TV 중계 카메라 & 하단 전술 레이더 (`pitchCameraEngine.ts` + `PitchMatch2D.tsx`)

### C.1 Look-Ahead 공 추적 TV 중계 카메라 (`src/engine/pitchCameraEngine.ts`)

1. **추적 타깃 & Look-Ahead 분리 이징:**
   - 기본 목표: 보간된 공 좌표 `(bx, by)`.
   - 진행 방향 선제 시야(Look-ahead): `(ball.vx * 0.22, ball.vy * 0.16)` 오프셋을 **별도 지수 감쇠(`rate = 5.0`)로 먼저 이징**하여 급격한 패스/역방향 전환 시 화면이 튀지 않게 제어.
   - 세트피스(`set_piece_setup`) / 슛 비행(`shot_flight`) 시에는 `lerp(공, 골대/setPieceSpot, 0.35)`로 골문·키커·수비벽이 한 프레임에 안정적으로 잡히도록 프레이밍.
2. **프레임레이트 독립 감쇠 · 데드존 · 경계 클램핑:**
   - **원형 데드존:** `r = 0.018` 정규화 거리 이내의 미세한 공 드리블 흔들림은 무시.
   - **지수 감쇠:** `t = 1 - Math.exp(-followRate * frameDelta)` (`1x: 6.5`, `2x: 10.5`, `4x: 14.0`).
   - **등방성 `camScale` (`1.85 ~ 2.15`, 필드명 `camScale` / `zoomFactor` 엄수):**
     - `1px` 도트 밀도가 가로·세로 동일(`scaleX === scaleY`)하도록 기준 피치 월드 해상도(`WORLD_W = 640`, `WORLD_H = 416`, 실제 축구장 비율 `1.538:1`) 위에 렌더링.
     - 고속 롱스위치(`flightType === 'long_switch'`) 또는 `4x` 배속 시 `camScale`을 부드럽게 `~1.70`으로 소폭 줌아웃하여 패스 궤적을 한눈에 담음.
   - **뷰 경계 클램핑:** `[halfViewX, 1 - halfViewX]` 및 `[halfViewY, 1 - halfViewY]`로 클램핑해 경기장 밖 빈 여백이 과다 노출되지 않음.
   - **텔레포트 스냅 가드:** 킥오프·세트피스 전환으로 타깃 이동 거리 `> 0.28` 시 스무딩 상태를 즉시 리셋해 화면이 경기장을 가로질러 채찍질(Slingshot)하는 현상 차단.
   - **포스트 팔로우 셰이크:** 골대 강타(`woodwork`), 강슛(`power_drive`), 득점 시 `trauma`를 추가하고, 팔로우/클램핑 완료 후 마지막에 `trauma^2 * maxOffsetPx * sin(...)` 오프셋만 가산.

### C.2 듀얼 뷰 모드 토글 (`🎨 TV 줌인 도트` ↔ `⚪ 전체 전술 뷰`)

- **UI 배치 (`PitchMatch2D.tsx:1517-1567` 상단 헤더바):**
  - 기존 `[홈팀] → [페이즈 배지] ← [원정팀]` 바 우측(또는 모바일 `360px` 줄바꿈 시 2행 콤팩트 필)에 `[🎨 도트 중계]` / `[⚪ 전술 바둑알]` 1클릭 세그먼트 토글 배치.
  - 상태 저장: `localStorage` 키 `'rtt_pitch_view_mode'`(기본값 `'tv_pixel'`), `livePropsRef`를 통해 rAF 루프 재시작 없이 즉시 무중단 전환.
- **렌더링 패스 2단계 분리 (`PitchMatch2D.tsx`):**
  1. **World Pass (카메라 행렬 내부, `imageSmoothingEnabled = false`):** 고해상도 월드 피치 오프스크린 버퍼(`WORLD_W × WORLD_H`, 12줄 잔디 + 픽셀 터치라인 + 도트 코너/페널티 아크) → `goalRipple` → `runIndicators`/`passArc`/`impactRing` → 맨마크 테더 → **Y-Sorting 된 22명 36×40 도트 스프라이트 + 발밑 링 + 2.5D 공/그림자** → FX 링 버퍼 → VAR 오프사이드 라인.
  2. **Screen-Space HUD Pass (카메라 행렬 외부):** 슛 비행 비네트(4x 제외), GOAL/VAR/세이브/세트피스 배너 카드, **하단 2D 전술 레이더 미니맵**, 짧은 시그니처 콜아웃 필(`마르세유 턴`, `트리벨라`, `라 파우사` 등 선택적 1줄).
  - `'tactical'` 모드 선택 시 기존 바둑알 렌더링 경로(`PitchMatch2D.tsx:1121-1298`)를 100% 그대로 실행해 전술 포지셔닝 한눈에 파악 가능.

### C.3 하단 반투명 2D 전술 레이더 미니맵 (`tv_pixel` 모드 전용)

- **배치 및 반응형 규격:**
  - 캔버스 하단 중앙(또는 우하단) 인셋: **모바일(360px 뷰포트, ~318×210 캔버스)** 기준 `96×58 px`, **데스크톱** 기준 `136×80 px`.
  - 스타일: `rgba(9, 13, 22, 0.72)` 배경 + `1px` `rgba(148, 163, 184, 0.35)` 테두리 (**`backdrop-blur` 사용 절대 금지!**).
- **표시 요소:** 하프라인·페널티 박스 실선, 22명 `2.5px` 팀 컬러 도트(GK 구별 색), 밝은 흰색 공 도트(`3px`), 현재 TV 카메라가 비추는 영역을 나타내는 반투명 화이트/에메랄드 사각 뷰포트 프레임.

### C.4 1x / 2x / 4x 배속별 눈 피로 방지 자동 간소화 매트릭스

| 항목 | `1x` (표준 중계) | `2x` (고속 중계) | `4x` (초고속 스킵형 중계) |
|---|---|---|---|
| 물리 틱 (`FIXED_DT`) | `1/60s` 동일 | `1/60s` 동일 (2배 누적) | `1/60s` 동일 (4배 누적) |
| 카메라 `followRate` / `camScale` | `6.5` / `1.95` (표준) | `10.5` / `1.85` (약간 넓게) | `14.0` / `1.65` (시야 확장·멀미 방지) |
| 스프라이트 보행 애니메이션 상한 | 물리 속도 비례 (최대 14Hz) | **`<= 12 Hz` 상한 캡** | **`<= 10 Hz` 상한 캡** (고속 점멸/스트로빙 차단) |
| 잔디 먼지 · 슬라이딩 자국 · 잔상 | 100% 활성 (`48` 풀) | 생성 빈도 `50%` 축소 | **전면 생략** |
| 슛 비행 비네트 · 카메라 셰이크 | 100% 활성 | 셰이크 `50%` 감쇄 | **전면 생략** (눈 피로 및 그라디언트 부하 제거) |

### C.5 필수 테스트 가드레일 · 회귀 방지 체크리스트

- `PitchMatch2D.tsx`, `LiveMatchBroadcast.tsx` 파일 내 **`backdrop-blur` 및 `zoom:` 문자열 포함 절대 금지** (`v1213PlayerTacticsUi.test.ts:302-305`).
- `agent.profile.isFocalPoint`(발밑 골드 링) 및 `resolveDisplayPhaseLabel`(전술 페이즈 배지) 유지 (`v1213PlayerTacticsUi.test.ts:326-327`).
- `mandatoryLive2D` 잠금, 멀티플레이 `override` 격리, `360px` 단일 스크롤 레이아웃 유지.

---

## 7. 단계별 구현 & 검증 로드맵

| 단계 | 신규 / 수정 파일 | 롤백 태그 | 필수 검증 명령 및 신규 테스트 |
|---|---|---|---|
| **Phase A** *(확장 전술 AI · 8개인기 · 8+1슈팅 · 7연계 · 2.5D 물리)* | **신설:** `src/engine/pitchTacticalAiEngine.ts`, `src/engine/pitchSkillBallPhysics.ts`<br>**수정:** `src/engine/pitchSimTypes.ts`, `src/engine/pitchSimEngine.ts`, `src/engine/pitchTacticalParams.ts` | `stable-before-pixel-2d-phase-a` | `npm run build` · `npm run lint` · `npm run test`<br>기존: `v811Realistic2DSim.test.ts`, `playerRoleTactics.test.ts`, `v1143Pitch2dGoalSync.test.ts`, `v818TransferSquadSimFix.test.ts`, `matchEngine.test.ts`<br>**신설 테스트 (`pitchPhaseATacticalPhysics.test.ts`):** 8개인기 카탈로그/게이트/쿨다운/대결, 8+1슈팅 2.5D 마그누스/너클/바운드 & Director 도착 오차 `<0.002` + `gk_round_dribble`, 7연계 패턴(`rondo_triangle 0.22~0.38s`, `la_pausa 0.50~0.90s`), 확장 IP/OOP 오프더볼, 안티-문워크 & 22인 분리 |
| **Phase B** *(모듈형 9포즈 도트 스프라이트)* | **신설:** `src/engine/pitchPixelSprites.ts`<br>*(필요 시 `clubhouseCharacterSprites.ts`에서 `PixelGrid`/`OUTLINE` 안전 export)* | `stable-before-pixel-2d-phase-b` | `npm run build` · `npm run lint`<br>기존: `playerAppearance.test.ts`, `clubhouseCampus.test.ts`<br>**신설 테스트:** `36×40` 9포즈×15프레임·`headAnchor` 정합성, `540×80` 캐시 키(`playerId` 기준) 라이브 교체 무누수 확인 |
| **Phase C** *(TV 줌인 카메라 · 레이더 · 통합)* | **신설:** `src/engine/pitchCameraEngine.ts`<br>**수정:** `src/components/league/PitchMatch2D.tsx`, `src/components/league/LiveMatchBroadcast.tsx`*(최소)*<br>**릴리스 동기화(`CLAUDE.md`):** `patchNotes.ts`, `WhatsNewModal.tsx`(5개 롤링), `SystemGuideModal.tsx`, `CHANGELOG.md`, `PROJECT_HANDOFF.md` | `stable-before-pixel-2d-phase-c` | `npm run build` · `npm run test` · `npm run lint`<br>기존: `v1213PlayerTacticsUi.test.ts` (`backdrop-blur`/`zoom:` 0건 통과 필수)<br>**신설 테스트:** `pitchCameraEngine` Look-ahead·경계 클램핑·텔레포트 리셋·`1x/2x/4x` 스무딩 테스트 |

