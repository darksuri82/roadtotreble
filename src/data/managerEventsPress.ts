import type { ManagerEventTemplate } from '../types/condition';

/**
 * 50 Press Conference Events:
 * - 26 Team-wide
 * - 11 Position-group targeted (FW / MF / DF_GK)
 * - 13 Individual player targeted
 * Every event includes real risk/trade-off choices where poor or bold answers can lower morale.
 */
export const PRESS_CONFERENCE_EVENTS: ManagerEventTemplate[] = [
  {
    "id": "pc_team_01_opp_provoke",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "big_match",
    "title": "상대 코치의 한마디",
    "speakerLabel": "사전 기자회견 · 현지 기자",
    "prompt": "{opponentName} 코치가 방금 \"{teamName}은(는) 90분 내내 공 구경만 할 것\"이라고 했습니다. 들으셨습니까?",
    "choices": [
      {
        "id": "a",
        "label": "공은 가져가시라",
        "toneTag": "능청",
        "quote": "\"공을 그렇게 좋아하면 끝나고 매치볼 하나 보내드리죠. 저희는 골만 챙기겠습니다.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "secondaryGroup": "FW",
          "secondaryGroupDelta": 1,
          "reactionText": "공격수들이 매치볼을 택배 상자에 넣는 시늉을 하며 훈련장에 나옵니다."
        }
      },
      {
        "id": "b",
        "label": "눈썹만 올린다",
        "toneTag": "여유",
        "quote": "(눈썹만 슬쩍 올리며) \"끝나고 누가 웃는지 보면 되죠. 다음 질문요. 저녁 예약이 있어서.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "기자들이 먼저 웃었습니다. 도발 기사는 짧은 단신으로 밀려났습니다."
        }
      },
      {
        "id": "c",
        "label": "도서관으로 만들겠다",
        "toneTag": "맞불",
        "riskLabel": "하이리스크 (65%)",
        "successChance": 0.65,
        "quote": "\"입으로 하는 축구는 거기까지입니다. {opponentName} 팬들, 그날은 도서관에 온 줄 아실 겁니다.\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "reactionText": "훈련 시작 전, 선수들이 전부 입술에 손가락을 대고 살금살금 걸어 나옵니다."
        },
        "failEffect": {
          "teamMoraleDelta": -1,
          "reactionText": "신문마다 제목이 '도서관'입니다. 선수 몇이 휴대폰을 뒤집어 놓습니다."
        }
      }
    ]
  },
  {
    "id": "pc_team_02_rotation_overwork",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "fatigue_overload",
    "title": "쉬는 날이 없는 주전들",
    "speakerLabel": "공식 기자회견 · 일간지 기자",
    "prompt": "주전들이 쉬는 걸 본 적이 없습니다. 팬들이 '감독이 선수를 부품처럼 갈아 넣는다'는 그림까지 만들었던데, 보셨습니까?",
    "choices": [
      {
        "id": "a",
        "label": "우리가 더 잘 안다",
        "toneTag": "단호",
        "quote": "\"몸 상태는 의료팀이 매일 봅니다. 그림 그린 분보다는 저희가 잘 알죠. 축구 얘기 합시다.\"",
        "successEffect": {
          "starterMoraleDelta": 1,
          "benchMoraleDelta": -1,
          "reactionText": "주전들은 고개를 끄덕였고, 벤치 쪽에서는 아무도 대답하지 않았습니다."
        }
      },
      {
        "id": "b",
        "label": "벤치에 기회를 약속한다",
        "toneTag": "약속",
        "quote": "\"봤습니다. 틀린 말도 아니고요. 다음 경기엔 새 얼굴을 몇 명 보실 겁니다.\"",
        "successEffect": {
          "benchMoraleDelta": 2,
          "teamMoraleDelta": 1,
          "reactionText": "백업 선수들이 훈련 시간보다 한 시간 일찍 나와 몸을 풉니다."
        }
      },
      {
        "id": "c",
        "label": "나도 갈리는 중",
        "toneTag": "자조",
        "quote": "\"저도 벤치에서 심박수 140 찍습니다. 다음엔 제 그림도 하나 그려 주시죠.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "이튿날 라커룸에 감독이 맷돌에 갈리는 그림이 붙었습니다. 다들 모르는 일이랍니다."
        }
      }
    ]
  },
  {
    "id": "pc_team_03_win_streak_hype",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "win_streak",
    "title": "{streak}연승의 밤",
    "speakerLabel": "경기 후 인터뷰 · 방송사 리포터",
    "prompt": "{streak}연승입니다! 팬들이 집에 안 가고 아직 노래를 부르고 있어요. 어디까지 갈 것 같으세요?",
    "choices": [
      {
        "id": "a",
        "label": "샴페인은 안 딴다",
        "toneTag": "경계",
        "quote": "\"지금 따면 시즌 끝엔 김 다 빠집니다. {opponentName}전부터 보죠.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "탄산수를 따던 선수가 뚜껑을 도로 닫습니다."
        }
      },
      {
        "id": "b",
        "label": "끝까지 가 본다",
        "toneTag": "호기",
        "quote": "\"저도 끝이 궁금합니다. 더 크게 불러 달라고 전해 주세요!\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "reactionText": "인터뷰를 듣던 선수들이 팬들 쪽으로 다시 뛰어나갑니다."
        },
        "riskLabel": "역효과 주의 (60%)",
        "successChance": 0.6,
        "failEffect": {
          "teamMoraleDelta": -1,
          "reactionText": "다음 날 신문은 '벌써 우승 선언'이라고 썼습니다. 훈련장이 괜히 조용합니다."
        }
      },
      {
        "id": "c",
        "label": "우린 아직 망아지",
        "toneTag": "엄살",
        "quote": "\"저희는 아직 우유 먹는 망아지예요. 경주마는 저쪽에 비싼 팀들이죠.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "훈련 시작 휘슬이 울리자 어디선가 말 울음소리가 납니다."
        }
      }
    ]
  },
  {
    "id": "pc_team_04_lose_streak_crisis",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "lose_streak",
    "variants": [
      {
        "id": "top",
        "title": "흔들리는 윗자리",
        "prompt": "{streak}연패입니다. 순위표 윗자리가 흔들리는데, 어디가 문제입니까?",
        "choices": {
          "a": {
            "quote": "\"여기서 입 열면 저만 벌금 뭅니다. 오늘 이 질문, 시즌 끝나고 다시 해 주시죠.\""
          },
          "c": {
            "quote": "\"저 혼자 지는 게 아닙니다. 선수들도 거울을 봐야 합니다. 저까지 포함해서요.\""
          }
        }
      },
      {
        "id": "mid",
        "title": "{streak}연패 뒤의 질문",
        "prompt": "{streak}연패입니다. 다음 경기까지 지면 말이 길어질 텐데, 어디부터 손보실 겁니까?",
        "choices": {
          "a": {
            "quote": "\"여기서 입 열면 저만 벌금 뭅니다. 오늘 이 질문, 시즌 끝나고 다시 해 주시죠.\""
          },
          "c": {
            "quote": "\"저 혼자 지는 게 아닙니다. 선수들도 거울을 봐야 합니다. 저까지 포함해서요.\""
          }
        }
      }
    ],
    "title": "후임 감독 이름이 도는 밤",
    "speakerLabel": "경기 후 기자회견 · 타블로이드 기자",
    "prompt": "{streak}연패입니다. 후임 감독 이름까지 돌고 있어요. 라커룸이 감독님 말을 듣긴 합니까?",
    "choices": [
      {
        "id": "a",
        "label": "말을 아낀다",
        "toneTag": "침묵",
        "quote": "\"여기서 입 열면 저만 벌금 뭅니다. 그 후임 명단, 시즌 끝나고 다시 꺼내 보시죠.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "frozenReliefBonus": 1,
          "reactionText": "더 묻는 기자가 없습니다. 복도에서 듣던 주장이 피식 웃습니다."
        }
      },
      {
        "id": "b",
        "label": "욕은 내가 먹는다",
        "toneTag": "방패",
        "quote": "\"전술은 제가 짰습니다. 욕도 제가 먹어야죠. 선수들 이름은 빼 주십시오.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "그날 밤 감독실 문틈으로 쪽지가 들어왔습니다. '다음엔 이기겠습니다.'",
          "frozenReliefBonus": 2
        }
      },
      {
        "id": "c",
        "label": "선수들도 거울을 봐야",
        "toneTag": "공개 질책",
        "riskLabel": "하이리스크 (55%)",
        "successChance": 0.55,
        "quote": "\"감독만 바꾸면 이깁니까? 선수들도 거울을 봐야 합니다. 저까지 포함해서요.\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "reactionText": "훈련 전에 고참들이 따로 모였습니다. 문밖까지 목소리가 들립니다."
        },
        "failEffect": {
          "teamMoraleDelta": -2,
          "reactionText": "'감독, 선수 탓' 기사가 라커룸에 돌았습니다. 아무도 말을 안 꺼냅니다."
        }
      }
    ]
  },
  {
    "id": "pc_team_05_transfer_rumor",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "transfer_rumor",
    "sceneIdOverride": "press_official",
    "title": "절반을 바꾼다는 기사",
    "speakerLabel": "공식 기자회견 · 이적 전문 기자",
    "prompt": "'감독이 다음 이적시장에서 스쿼드 절반을 바꾼다'는 보도가 나왔습니다. 절반, 맞습니까?",
    "choices": [
      {
        "id": "a",
        "label": "소설 2편을 주문한다",
        "toneTag": "농담",
        "quote": "\"그 기자분 소설 잘 쓰시네요. 2편에선 저도 바꿔 주세요.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "선수들이 악수하며 서로 묻습니다. \"넌 남는 절반이야?\""
        }
      },
      {
        "id": "b",
        "label": "지금 있는 선수들로 간다",
        "toneTag": "신뢰",
        "quote": "\"지금 있는 선수들로 갑니다. 누가 수표책을 들고 와도 대답은 같아요.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "훈련 전 둥글게 모였을 때 박수가 평소보다 길었습니다."
        }
      },
      {
        "id": "c",
        "label": "못하면 나간다",
        "toneTag": "긴장",
        "quote": "\"잘하면 남고 못하면 나갑니다. 저도 그렇고요. 그게 뉴스입니까?\"",
        "successEffect": {
          "starterMoraleDelta": 1,
          "benchMoraleDelta": -1,
          "reactionText": "주전들은 태클이 깊어졌고, 벤치에서는 에이전트에게 전화를 거는 선수가 보입니다."
        }
      }
    ]
  },
  {
    "id": "pc_team_06_heavy_loss_aftermath",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "heavy_loss",
    "title": "먼저 일어선 팬들",
    "speakerLabel": "경기 후 기자회견 · 현지 기자",
    "prompt": "휘슬이 울리기도 전에 자리를 뜬 팬이 많았습니다. 그분들이 지금 이 회견을 보고 있다면요?",
    "choices": [
      {
        "id": "a",
        "label": "사과한다",
        "toneTag": "사과",
        "quote": "\"표 사서 오신 분들께 죄송합니다. 먼저 일어나신 것도 이해합니다. 다음엔 끝까지 보시게 하겠습니다.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "frozenReliefBonus": 1,
          "reactionText": "씻으러 가던 선수들이 돌아와 남아 있던 팬들 앞에 한 줄로 섰습니다."
        }
      },
      {
        "id": "b",
        "label": "한 번에 지는 게 낫다",
        "toneTag": "궤변",
        "quote": "\"한 골 차로 세 번 지느니 오늘 한 번에 다 지는 게 낫습니다. 아픈 건 한 번이면 돼요.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "라커룸에서 골키퍼가 손가락으로 세어 보더니 중얼거립니다. \"맞네.\""
        }
      },
      {
        "id": "c",
        "label": "유니폼만 뛰어다녔다",
        "toneTag": "독설",
        "riskLabel": "하이리스크 (50%)",
        "successChance": 0.5,
        "quote": "\"유니폼만 뛰어다니더군요. 오늘을 벌써 잊은 선수가 있다면 다음 명단엔 없습니다.\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "reactionText": "쉬는 날인데 아침부터 훈련장에 차가 하나둘 들어옵니다. 부른 사람은 없습니다."
        },
        "failEffect": {
          "teamMoraleDelta": -2,
          "reactionText": "기사를 읽은 선수들이 감독 앞에서 인사만 하고 지나갑니다."
        }
      }
    ]
  },
  {
    "id": "pc_team_07_big_win_party",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "big_win",
    "title": "오늘 경기 몇 점입니까",
    "speakerLabel": "경기 후 인터뷰 · 중계 캐스터",
    "prompt": "골 장면을 다 못 돌려 봤습니다. 방송 시간이 모자라서요. 오늘 경기, 몇 점 주시겠습니까?",
    "choices": [
      {
        "id": "a",
        "label": "8.5점을 준다",
        "toneTag": "깐깐함",
        "quote": "\"8.5점요. 72분에 패스 각도가 틀어졌거든요. 나머지는… 저도 집에 가서 다시 볼 겁니다.\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "reactionText": "라커룸에서 서로 채점을 시작했습니다. 제일 박한 점수가 8.5점입니다."
        },
        "riskLabel": "역효과 주의 (55%)",
        "successChance": 0.55,
        "failEffect": {
          "teamMoraleDelta": -1,
          "reactionText": "\"이기고도 혼나네.\" 라커룸 노래가 뚝 끊겼습니다."
        }
      },
      {
        "id": "b",
        "label": "벤치에 공을 돌린다",
        "toneTag": "배려",
        "quote": "\"오늘 제일 목이 쉰 건 벤치입니다. 점수는 그 친구들한테 주세요.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "benchMoraleDelta": 1,
          "reactionText": "벤치 선수들이 정말로 쉰 목소리로 고맙다고 합니다."
        }
      },
      {
        "id": "c",
        "label": "회복 훈련을 뺀다",
        "toneTag": "휴식",
        "quote": "\"점수 대신 내일 하루를 주겠습니다. 단, 모레 훈련에 늦으면 그 사람은 두 배로 뜁니다.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "모레 훈련 지각자는 한 명도 없었습니다."
        }
      }
    ]
  },
  {
    "id": "pc_team_08_ucl_or_cup_pressure",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "cup_or_ucl",
    "title": "다음 주가 없는 경기",
    "speakerLabel": "사전 기자회견 · 대회 전담 기자",
    "prompt": "이번엔 다음 주가 없는 경기입니다. {opponentName}전을 앞두고, 어젯밤 잠은 주무셨습니까?",
    "choices": [
      {
        "id": "a",
        "label": "설레서 못 잤다",
        "toneTag": "설렘",
        "quote": "\"못 잤습니다. 설레서요. 조명 켜지고 잔디 냄새 올라오면, 그거 하려고 축구하는 거잖아요.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "숙소 방 불이 늦게까지 안 꺼집니다. 선수들도 설레는 모양입니다."
        }
      },
      {
        "id": "b",
        "label": "코너킥 얘기를 꺼낸다",
        "toneTag": "준비",
        "quote": "\"{opponentName} 코너킥만 마흔 번 봤습니다. 자다가도 누가 뛰어드는지 말할 수 있어요.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "secondaryGroup": "DF_GK",
          "secondaryGroupDelta": 1,
          "reactionText": "수비수들이 그 코너킥 영상을 방마다 돌려 봤습니다."
        }
      },
      {
        "id": "c",
        "label": "90분 안에 끝낸다",
        "toneTag": "장담",
        "quote": "\"제 나이에 연장은 힘듭니다. 90분 안에 끝내고 일찍 자겠습니다.\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "reactionText": "\"감독님 일찍 재워 드리자!\" 훈련이 끝나고 누가 외치자 다들 웃습니다."
        },
        "riskLabel": "도박 (60%)",
        "successChance": 0.6,
        "failEffect": {
          "teamMoraleDelta": -1,
          "reactionText": "\"연장에 가면요?\" 되묻는 기자가 셋이었습니다. 선수들도 그 생각을 하기 시작합니다."
        }
      }
    ]
  },
  {
    "id": "pc_team_09_title_race_six_pointer",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "title_race",
    "title": "순위표 위쪽끼리",
    "speakerLabel": "빅매치 기자회견 · 중계방송사",
    "prompt": "이런 맞대결은 비기기만 해도 본전이라고들 합니다. 지금 {rank}위이신데, 솔직히 비기면 만족하시죠?",
    "choices": [
      {
        "id": "a",
        "label": "비기러 안 간다",
        "toneTag": "정면승부",
        "quote": "\"비기러 가면 꼭 89분에 먹고 집니다. 이기러 갑니다.\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "secondaryGroup": "FW",
          "secondaryGroupDelta": 1,
          "reactionText": "훈련장 화이트보드에 낙서가 생겼습니다. '비기면 걸어서 집에.'"
        },
        "riskLabel": "하이리스크 (60%)",
        "successChance": 0.6,
        "failEffect": {
          "teamMoraleDelta": -1,
          "reactionText": "'무조건 이긴다'가 제목이 됐습니다. 정작 선수들은 그 말을 입에 올리지 않습니다."
        }
      },
      {
        "id": "b",
        "label": "급할수록 천천히",
        "toneTag": "침착",
        "quote": "\"급한 팀이 먼저 구멍이 납니다. 저희는 하던 대로 합니다.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "secondaryGroup": "MF",
          "secondaryGroupDelta": 1,
          "reactionText": "미드필더들이 보드 앞에서 언제 늦추고 언제 올릴지 정합니다."
        }
      },
      {
        "id": "c",
        "label": "급한 건 저쪽",
        "toneTag": "떠넘기기",
        "quote": "\"그 질문은 {opponentName} 회견장에서 하시죠. 지면 난리 나는 건 저쪽입니다.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "\"우린 잃을 거 없대.\" 선수들이 훈련장으로 가며 농담을 주고받습니다."
        }
      }
    ]
  },
  {
    "id": "pc_team_10_unbeaten_pressure",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "unbeaten_run",
    "title": "진열장 앞의 칼럼니스트",
    "speakerLabel": "트로피 복도 인터뷰 · 칼럼니스트",
    "prompt": "진열장 앞에서 여쭙겠습니다. {streak}경기째 안 지셨는데, 이쯤 되면 지는 게 무섭지 않으세요?",
    "choices": [
      {
        "id": "a",
        "label": "기록은 깨지는 것",
        "toneTag": "담담",
        "quote": "\"깨지라고 있는 게 기록입니다. 지키려고 물러서면 그날이 깨지는 날이죠.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "선수들이 매일 세던 숫자를 그만 셉니다. 훈련장이 다시 시끄러워졌습니다."
        }
      },
      {
        "id": "b",
        "label": "지는 법을 까먹었다",
        "toneTag": "야망",
        "riskLabel": "하이리스크 (65%)",
        "successChance": 0.65,
        "quote": "\"지는 법을 까먹었는데 어떡합니까. 까먹은 김에 끝까지 가 보죠.\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "reactionText": "훈련 구호가 \"까먹었다!\"로 바뀌었습니다."
        },
        "failEffect": {
          "teamMoraleDelta": -1,
          "reactionText": "그 뒤로 연습 경기에서 한 골만 먹어도 다들 움찔합니다."
        }
      },
      {
        "id": "c",
        "label": "양말 덕분",
        "toneTag": "딴청",
        "quote": "\"안 진 날부터 같은 양말입니다. 빨긴 빨아요. 비결은 그겁니다.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "감독 사물함에 똑같은 양말 열한 켤레가 들어 있습니다."
        }
      }
    ]
  },
  {
    "id": "pc_team_11_comeback_drama",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "comeback_win",
    "title": "뒤집은 직후",
    "speakerLabel": "경기 후 인터뷰 · 현장 리포터",
    "prompt": "먼저 한 골 먹고 시작하셨어요. 벤치에서 보시기에 언제 뒤집히겠다 싶으셨습니까?",
    "choices": [
      {
        "id": "a",
        "label": "골 먹자마자 알았다",
        "toneTag": "확신",
        "quote": "\"골 먹고 선수들이 공을 들고 뛰어가더라고요. 그때요.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "공을 들고 뛴 게 자기라고 우기는 선수가 넷입니다."
        }
      },
      {
        "id": "b",
        "label": "심장약 찾느라 몰랐다",
        "toneTag": "너스레",
        "quote": "\"몰랐어요. 저는 심장약 찾고 있었습니다. 다음엔 앞서고 시작하자고 부탁해 놨어요.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "라커룸 의자에 약통이 놓여 있습니다. 열어 보니 비타민입니다."
        }
      },
      {
        "id": "c",
        "label": "첫 실점부터 짚는다",
        "toneTag": "냉정",
        "quote": "\"뒤집은 건 오늘 밤까지만 좋아하겠습니다. 첫 골은 너무 쉽게 줬어요.\"",
        "successEffect": {
          "secondaryGroup": "DF_GK",
          "secondaryGroupDelta": 2,
          "teamMoraleDelta": 1,
          "reactionText": "수비수들이 먼저 찾아와 그 장면 영상을 달라고 합니다."
        },
        "riskLabel": "역효과 주의 (55%)",
        "successChance": 0.55,
        "failEffect": {
          "secondaryGroup": "DF_GK",
          "secondaryGroupDelta": -1,
          "reactionText": "노래를 부르던 수비수들이 볼륨을 줄입니다."
        }
      }
    ]
  },
  {
    "id": "pc_team_12_referee_controversy",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "any",
    "title": "심판에게 하고 싶은 말",
    "speakerLabel": "경기 후 인터뷰 · 기자단",
    "prompt": "요즘 리그가 판정으로 시끄럽습니다. 심판들한테 하고 싶은 말, 하나쯤 있으시죠?",
    "choices": [
      {
        "id": "a",
        "label": "벌금 낼 돈으로 고기를",
        "toneTag": "풍자",
        "quote": "\"있는데 비쌉니다. 그 벌금이면 선수들 고기를 사 줄 수 있어요.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "훈련이 끝나자 선수들이 묻습니다. \"그래서 고기는요?\""
        }
      },
      {
        "id": "b",
        "label": "세 골 넣으면 된다",
        "toneTag": "정공법",
        "quote": "\"판정 볼 일 없게 세 골 넣으면 됩니다. 저희가 할 일은 그거예요.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "secondaryGroup": "FW",
          "secondaryGroupDelta": 1,
          "reactionText": "\"세 골이래.\" 공격수들이 골대 앞으로 공을 몰고 갑니다."
        }
      },
      {
        "id": "c",
        "label": "협회에 따진다",
        "toneTag": "항의",
        "riskLabel": "하이리스크 (60%)",
        "successChance": 0.6,
        "quote": "\"일주일을 준비한 경기가 휘슬 하나로 끝납니다. 협회도 그만큼은 준비하고 나오라고 하세요.\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "reactionText": "회견을 본 선수들이 지나가며 감독 어깨를 한 번씩 치고 갑니다."
        },
        "failEffect": {
          "teamMoraleDelta": -1,
          "reactionText": "협회에서 해명하라는 공문이 왔습니다. 코치들이 훈련 대신 서류를 챙깁니다."
        }
      }
    ]
  },
  {
    "id": "pc_team_13_tactic_predictable",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "any",
    "title": "똑같은 장면 세 개",
    "speakerLabel": "전술 분석 방송 · 패널",
    "prompt": "같은 패턴 세 개를 이어 붙여 봤습니다. 시작도 끝도 똑같죠. 이제 상대도 알지 않을까요?",
    "choices": [
      {
        "id": "a",
        "label": "알아도 못 막는다",
        "toneTag": "고집",
        "quote": "\"알면 막아야죠. 못 막았으니까 세 번 나온 겁니다.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "secondaryGroup": "MF",
          "secondaryGroupDelta": 2,
          "reactionText": "미드필더들이 그 영상을 돌려 보며 네 번째를 준비합니다."
        },
        "riskLabel": "역효과 주의 (60%)",
        "successChance": 0.6,
        "failEffect": {
          "teamMoraleDelta": -1,
          "reactionText": "화면 아래에 '고집불통'이라는 자막이 떴습니다. 선수들도 봤습니다."
        }
      },
      {
        "id": "b",
        "label": "다음엔 골키퍼가 공격수",
        "toneTag": "연막",
        "quote": "\"들켰네요. 다음엔 골키퍼를 최전방에 세우겠습니다. 오늘 밤새 분석하세요.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "골키퍼가 장비 담당자에게 9번 유니폼이 남았냐고 묻습니다."
        }
      },
      {
        "id": "c",
        "label": "다음 경기를 보시라",
        "toneTag": "변화",
        "quote": "\"잘 보셨어요. {opponentName}전엔 다른 걸 보실 겁니다.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "benchMoraleDelta": 1,
          "reactionText": "벤치 선수들이 코치에게 새 움직임을 물으러 옵니다."
        }
      }
    ]
  },
  {
    "id": "pc_team_14_home_atmosphere",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "any",
    "title": "펜스 앞의 아이",
    "speakerLabel": "팬 공개 훈련 · 지역지 기자",
    "prompt": "저 맨 앞에 있는 아이는 세 시간 전부터 와 있었답니다. 이런 기대, 부담스럽진 않으세요?",
    "choices": [
      {
        "id": "a",
        "label": "더 크게 불러 달라",
        "toneTag": "환영",
        "quote": "\"부담은요. 저 목소리가 공짜잖아요. 경기 날엔 더 크게 부탁드립니다.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "선수들이 훈련을 멈추고 펜스로 가서 사인을 시작합니다."
        }
      },
      {
        "id": "b",
        "label": "골을 약속한다",
        "toneTag": "공약",
        "quote": "\"일주일 일하고 오시는데 0-0을 보여 드리면 안 되죠. 골 보러 오세요.\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "secondaryGroup": "FW",
          "secondaryGroupDelta": 1,
          "reactionText": "공격수들이 아이가 보는 쪽 골대에만 슛을 퍼붓습니다."
        },
        "riskLabel": "도박 (60%)",
        "successChance": 0.6,
        "failEffect": {
          "teamMoraleDelta": -1,
          "reactionText": "\"골 보여 준댔어!\" 아이가 외칩니다. 바로 다음 슛이 펜스를 넘어갑니다."
        }
      },
      {
        "id": "c",
        "label": "박수는 이기고 받는다",
        "toneTag": "절제",
        "quote": "\"고맙죠. 그래도 저희까지 들뜨면 안 됩니다. 박수는 이기고 받겠습니다.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "선수들이 손을 한 번 흔들고 다시 줄을 맞춥니다."
        }
      }
    ]
  },
  {
    "id": "pc_team_15_style_criticism",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "any",
    "title": "이 축구, 재미있습니까",
    "speakerLabel": "공식 기자회견 · 선수 출신 해설위원",
    "prompt": "저도 공을 찼으니 솔직히 묻겠습니다. 요즘 이 팀 축구, 감독님이 보기엔 재미있습니까?",
    "choices": [
      {
        "id": "a",
        "label": "이긴 다음 날이 재미있다",
        "toneTag": "실리",
        "quote": "\"이긴 다음 날 아침은 재미있던데요. 예쁜 걸 찾으시면 발레가 있습니다.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "secondaryGroup": "DF_GK",
          "secondaryGroupDelta": 1,
          "reactionText": "수비수들이 발끝을 세우고 스트레칭을 합니다. 코치가 말립니다."
        }
      },
      {
        "id": "b",
        "label": "냉장고에 빗댄다",
        "toneTag": "비유",
        "quote": "\"냉장고에 있는 걸로 저녁을 차리는 겁니다. 없는 재료 찾으면 굶어요.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "라커룸에서 누가 고기고 누가 양파인지를 두고 토론이 벌어졌습니다."
        }
      },
      {
        "id": "c",
        "label": "앞으로만 간다",
        "toneTag": "공격 선언",
        "quote": "\"재미요? 다음 경기엔 눈 깜빡이지 마세요. 앞으로만 갑니다.\"",
        "successEffect": {
          "secondaryGroup": "FW",
          "secondaryGroupDelta": 2,
          "reactionText": "공격수들이 몇 명까지 올라가도 되는지 물으러 왔습니다."
        },
        "riskLabel": "도박 (55%)",
        "successChance": 0.55,
        "failEffect": {
          "secondaryGroup": "DF_GK",
          "secondaryGroupDelta": -1,
          "reactionText": "\"그럼 뒤는 누가 봐?\" 수비수들과 골키퍼가 서로를 봅니다."
        }
      }
    ]
  },
  {
    "id": "pc_team_16_away_curse",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "big_match",
    "title": "맨 앞줄의 상대 팀 기자",
    "speakerLabel": "사전 기자회견 · {opponentName} 담당 기자",
    "prompt": "저희 팬들은 벌써 목을 풀고 있습니다. 야유가 꽤 클 텐데, 선수들 귀마개는 챙기셨나요?",
    "choices": [
      {
        "id": "a",
        "label": "야유 환영",
        "toneTag": "강심장",
        "quote": "\"많이 불러 주세요. 무서운 팀한테만 야유하는 거 아닙니까?\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "reactionText": "훈련장 스피커에서 야유 소리가 나옵니다. 선수들이 박자에 맞춰 몸을 풉니다."
        },
        "riskLabel": "하이리스크 (60%)",
        "successChance": 0.6,
        "failEffect": {
          "teamMoraleDelta": -1,
          "reactionText": "{opponentName} 팬들이 그 말을 큼지막한 걸개로 만들었습니다. 사진이 선수들에게도 돌았습니다."
        }
      },
      {
        "id": "b",
        "label": "우리 팬 얘기를 한다",
        "toneTag": "팬 챙기기",
        "quote": "\"저희 팬들도 옵니다. 한 분 목소리만 들려도 선수들은 그쪽을 봐요.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "그 말을 들은 서포터들이 북을 하나 더 챙긴답니다."
        }
      },
      {
        "id": "c",
        "label": "먼저 한 골 넣는다",
        "toneTag": "선제골 예고",
        "quote": "\"먼저 한 골 넣으면 노래가 바뀌던데요. 이번에도 그럴 생각입니다.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "secondaryGroup": "FW",
          "secondaryGroupDelta": 1,
          "reactionText": "공격수들이 킥오프 직후 움직임만 따로 맞춰 봅니다."
        }
      }
    ]
  },
  {
    "id": "pc_team_17_season_fatigue_mindset",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "any",
    "title": "감독실 벽에 붙은 것",
    "speakerLabel": "공식 기자회견 · 리그 매거진",
    "prompt": "이맘때면 감독마다 벽에 뭘 하나씩 붙여 둔다더군요. 순위표, 명언, 가족사진. 감독님 방엔 뭐가 있습니까?",
    "choices": [
      {
        "id": "a",
        "label": "선수들 단체 사진",
        "toneTag": "원팀",
        "quote": "\"선수들 단체 사진요. 순위는 매주 바뀌는데 얼굴은 안 바뀌니까요.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "다음 날 보니 사진 속 감독 얼굴에 콧수염이 그려져 있습니다."
        }
      },
      {
        "id": "b",
        "label": "순위표는 뗐다",
        "toneTag": "무심",
        "quote": "\"순위표는 떼 버렸어요. 보면 잠이 안 와서. {opponentName}전 날짜만 적어 놨습니다.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "식당 TV에 순위표가 나오자 선수들이 얼른 채널을 돌립니다."
        }
      },
      {
        "id": "c",
        "label": "선수단 출전 시간표",
        "toneTag": "로테이션",
        "quote": "\"선수단 출전 시간표요. 빈칸이 많은 선수부터 채울 겁니다.\"",
        "successEffect": {
          "benchMoraleDelta": 2,
          "reactionText": "벤치 선수들이 제 칸을 보러 감독실 앞을 서성입니다. 주전들은 못 본 척합니다.",
          "starterMoraleDelta": -1
        }
      }
    ]
  },
  {
    "id": "pc_team_18_media_mindgames",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "any",
    "variants": [
      {
        "id": "leader",
        "prompt": "새로 나온 도박사 배당률 보셨습니까? {teamName} 우승에 걸면 본전이나 건진다던데요. 벌써 끝난 겁니까?"
      }
    ],
    "title": "도박사들의 숫자",
    "speakerLabel": "공식 기자회견 · 축구 전문 기자",
    "prompt": "새로 나온 도박사 배당률 보셨습니까? {teamName} 우승에 걸면 꽤 많이 돌려준다던데요.",
    "choices": [
      {
        "id": "a",
        "label": "잔디는 밟아 봤냐고 묻는다",
        "toneTag": "반박",
        "quote": "\"그 숫자 매긴 분들, 잔디는 밟아 보셨답니까? 태클 하나면 다 틀어집니다.\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "reactionText": "훈련 중 태클이 나올 때마다 \"배당 떨어진다!\" 하는 소리가 들립니다."
        },
        "riskLabel": "도박 (60%)",
        "successChance": 0.6,
        "failEffect": {
          "teamMoraleDelta": -1,
          "reactionText": "베팅 회사가 그 말을 광고 문구로 썼습니다. 선수들이 가는 데마다 놀림을 받습니다."
        }
      },
      {
        "id": "b",
        "label": "그 표를 얻어 간다",
        "toneTag": "자극",
        "quote": "\"그 표 좀 주시겠어요? 라커룸 문에 붙이게요.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "선수들이 문을 드나들 때마다 그 표를 손으로 툭 칩니다."
        }
      },
      {
        "id": "c",
        "label": "하던 거 한다",
        "toneTag": "담담",
        "quote": "\"거신 분들은 좋으시겠네요. 저흰 하던 거 하겠습니다.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "질문이 더 나오지 않았습니다. 훈련은 평소 시간에 시작했습니다."
        }
      }
    ]
  },
  {
    "id": "pc_pos_01_fw_xg_drought",
    "category": "press_conference",
    "targetScope": "position_group",
    "positionGroup": "FW",
    "trigger": "xg_underperform",
    "title": "한 장 넘어간 기자 수첩",
    "speakerLabel": "경기 후 인터뷰 · 스포츠지 기자",
    "prompt": "찬스를 적다가 수첩을 한 장 넘겼습니다. 골 칸은 거의 비었고요. 공격수들, 괜찮습니까?",
    "choices": [
      {
        "id": "a",
        "label": "케첩병에 빗댄다",
        "toneTag": "감싸기",
        "quote": "\"케첩병 아시죠? 두드려도 안 나오다 한 번에 쏟아지는 거. 지금 두드리는 중입니다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "저녁 식탁에서 공격수들이 케첩병을 두드리며 웃습니다."
        }
      },
      {
        "id": "b",
        "label": "골문 앞에서 신사였다",
        "toneTag": "채찍",
        "riskLabel": "하이리스크 (60%)",
        "successChance": 0.6,
        "quote": "\"골문 앞에서 다들 신사더군요. 다음엔 좀 무례해지라고 했습니다.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "불을 끄러 온 관리인이 공격수들의 슛이 끝나길 기다립니다."
        },
        "failEffect": {
          "targetMoraleDelta": -2,
          "reactionText": "공격수들이 기사를 읽고 말없이 샤워실로 들어갑니다."
        }
      },
      {
        "id": "c",
        "label": "미드필더도 때린다",
        "toneTag": "분담",
        "quote": "\"골은 공격수만 넣습니까? 미드필더들도 박스 앞에선 때리라고 했습니다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "secondaryGroup": "MF",
          "secondaryGroupDelta": 1,
          "reactionText": "미드필더들이 슈팅 훈련에 끼어들자 공격수들이 웃으며 자리를 내줍니다."
        }
      }
    ]
  },
  {
    "id": "pc_pos_02_df_clean_sheet",
    "category": "press_conference",
    "targetScope": "position_group",
    "positionGroup": "DF_GK",
    "trigger": "clean_sheet_streak",
    "title": "할 일이 없는 골키퍼",
    "speakerLabel": "경기 후 인터뷰 · 축구 전문지",
    "prompt": "{streak}경기째 골을 안 먹었습니다. 골키퍼 유니폼은 빨 일도 없겠던데, 비결이 뭡니까?",
    "choices": [
      {
        "id": "a",
        "label": "수비수를 콕 집어 칭찬한다",
        "toneTag": "칭찬",
        "quote": "\"상대 공격수가 저희 수비수 주머니에서 나오더군요. 비결은 그 친구들한테 물어보세요.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "수비수들이 그날부터 주머니를 뒤집어 보이고 다닙니다."
        }
      },
      {
        "id": "b",
        "label": "공격수부터 막았다",
        "toneTag": "공 나누기",
        "quote": "\"공격수들이 먼저 쫓아가 주니까 뒤가 편한 겁니다. 열한 명이 다 막았어요.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "teamMoraleDelta": 1,
          "reactionText": "공격수와 골키퍼가 서로 네 덕이라며 등을 떠밉니다."
        }
      },
      {
        "id": "c",
        "label": "좋아하다가 먹는다",
        "toneTag": "경계",
        "quote": "\"좋아하다가 먹습니다. 다음 경기는 0-0에서 다시 시작이에요.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "수비수들이 훈련 뒤에 남아 간격을 한 번 더 맞춥니다."
        },
        "riskLabel": "역효과 주의 (55%)",
        "successChance": 0.55,
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "\"칭찬 한 번만 해 주시지.\" 골키퍼가 중얼거립니다."
        }
      }
    ]
  },
  {
    "id": "pc_pos_03_df_conceded_many",
    "category": "press_conference",
    "targetScope": "position_group",
    "positionGroup": "DF_GK",
    "trigger": "conceded_many",
    "title": "자동문이라는 별명",
    "speakerLabel": "경기 후 인터뷰 · 현지 기자",
    "prompt": "팬들이 오늘 수비를 '자동문'이라고 부릅니다. 손도 안 댔는데 열리더라고요. 어디가 고장 난 겁니까?",
    "choices": [
      {
        "id": "a",
        "label": "그 문, 내가 달았다",
        "toneTag": "책임",
        "quote": "\"문을 그렇게 달아 놓은 게 접니다. 수비수들한테 묻지 말고 저한테 물으세요.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "저녁을 먹는데 수비수들이 감독 옆자리로 식판을 옮겨 옵니다."
        }
      },
      {
        "id": "b",
        "label": "핑계 없다",
        "toneTag": "지적",
        "riskLabel": "하이리스크 (55%)",
        "successChance": 0.55,
        "quote": "\"박스 안에서 사람을 놓쳤습니다. 핑계 없어요. 본인들도 압니다.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "센터백들이 쉬는 날을 반납하고 대인 마크 훈련을 합니다."
        },
        "failEffect": {
          "targetMoraleDelta": -2,
          "reactionText": "수비수들끼리도 말이 없습니다. 골키퍼는 장갑을 가방에 던져 넣습니다."
        }
      },
      {
        "id": "c",
        "label": "하루 만에 턴다",
        "toneTag": "정리",
        "quote": "\"오늘 밤에 영상 보고, 내일은 다른 얘기 하겠습니다. 실력은 의심 안 합니다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "수비 미팅은 20분 만에 끝났습니다. 나오면서 점심 메뉴 얘기를 합니다."
        }
      }
    ]
  },
  {
    "id": "pc_pos_04_mf_engine_praise",
    "category": "press_conference",
    "targetScope": "position_group",
    "positionGroup": "MF",
    "trigger": "any",
    "title": "이 팀의 심장은 어디입니까",
    "speakerLabel": "공식 기자회견 · 전술 칼럼니스트",
    "prompt": "팀마다 심장 같은 자리가 있다죠. {teamName}은(는) 미드필드라고 쓰려는데, 틀렸습니까?",
    "choices": [
      {
        "id": "a",
        "label": "그대로 쓰시라",
        "toneTag": "칭찬",
        "quote": "\"그대로 쓰세요. 제가 현역 때 저 친구들을 만났으면 쥐가 났을 겁니다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "미드필더들이 칼럼을 소리 내어 읽습니다. 제 이름이 나오면 일어나 인사합니다."
        }
      },
      {
        "id": "b",
        "label": "심장 혼자 못 뛴다",
        "toneTag": "균형",
        "quote": "\"심장 혼자 뜁니까? 앞에서 뛰어 주고 뒤에서 받쳐 주니까 도는 거죠.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "teamMoraleDelta": 1,
          "reactionText": "수비수와 공격수가 서로 제가 받쳐 줬다고 우깁니다."
        }
      },
      {
        "id": "c",
        "label": "반 박자 더 빨라야",
        "toneTag": "욕심",
        "quote": "\"맞는데 아직 느려요. 반 박자만 더 빨라지면 그때 1면에 써 주세요.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "미드필더들이 초시계를 가져와 패스 훈련을 합니다."
        },
        "riskLabel": "역효과 주의 (55%)",
        "successChance": 0.55,
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "\"여기서 더요?\" 미드필더 하나가 잔디에 그대로 눕습니다."
        }
      }
    ]
  },
  {
    "id": "pc_pos_05_mf_physical_battle",
    "category": "press_conference",
    "targetScope": "position_group",
    "positionGroup": "MF",
    "trigger": "big_match",
    "title": "뼈 부딪치는 소리",
    "speakerLabel": "사전 기자회견 · 현장 기자",
    "prompt": "{opponentName}전은 중원에서 뼈 부딪치는 소리가 날 거라고들 합니다. 우리 미드필더들, 버틸까요?",
    "choices": [
      {
        "id": "a",
        "label": "공이 사람보다 빠르다",
        "toneTag": "기술",
        "quote": "\"부딪치려면 일단 잡아야죠. 공은 사람보다 빠릅니다.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "미드필더들이 원터치로만 돌리는 훈련을 해 달라고 합니다."
        },
        "riskLabel": "도박 (60%)",
        "successChance": 0.6,
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "그 말이 상대 라커룸에 붙었다는 소문이 돕니다. 미드필더들이 두꺼운 정강이보호대를 찾습니다."
        }
      },
      {
        "id": "b",
        "label": "나도 걷어차였다",
        "toneTag": "맞불",
        "quote": "\"저희 애들 순해 보이죠? 훈련 때 저도 걷어차였습니다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "회견장 뒤에서 미드필더 하나가 손을 듭니다. \"그거 저였어요.\""
        }
      },
      {
        "id": "c",
        "label": "심판에게 미리 말한다",
        "toneTag": "언론전",
        "quote": "\"몸싸움은 환영입니다. 정강이 차는 건 축구가 아니고요. 주심도 신문은 보시겠죠?\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "정말로 그 문장이 제목이 됐습니다. 미드필더들이 신문을 돌려 봅니다."
        }
      }
    ]
  },
  {
    "id": "pc_pos_06_fw_scoring_machine",
    "category": "press_conference",
    "targetScope": "position_group",
    "positionGroup": "FW",
    "trigger": "big_win",
    "title": "고개를 젓는 상대 골키퍼",
    "speakerLabel": "경기 후 인터뷰 · 방송사 리포터",
    "prompt": "상대 골키퍼가 고개를 저으면서 들어갔습니다. 공격수들한테 너무했다고 한마디 하셔야죠?",
    "choices": [
      {
        "id": "a",
        "label": "위험수당을 챙겨 준다",
        "toneTag": "맞장구",
        "quote": "\"위험수당이라도 챙겨 드려야겠네요. 저도 박수 치느라 지시를 못 했습니다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "공격수들이 리포터 뒤에서 손을 흔들다 카메라에 잡혔습니다."
        }
      },
      {
        "id": "b",
        "label": "패스한 선수를 부른다",
        "toneTag": "균형",
        "quote": "\"마지막 발만 보지 마세요. 그 앞에 패스 두 번이 진짜입니다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "secondaryGroup": "MF",
          "secondaryGroupDelta": 1,
          "reactionText": "공격수들이 미드필더를 카메라 앞으로 끌고 나옵니다."
        }
      },
      {
        "id": "c",
        "label": "두 골 모자라다",
        "toneTag": "욕심",
        "quote": "\"두 골은 더 들어갔어야 해요. 남은 건 {opponentName}전에서 받기로 했습니다.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "teamMoraleDelta": 1,
          "reactionText": "공격수들이 서로 묻습니다. \"두 골, 누구 몫이야?\""
        },
        "riskLabel": "역효과 주의 (60%)",
        "successChance": 0.6,
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "신나서 들어오던 공격수들이 인터뷰를 듣고 걸음을 늦춥니다."
        }
      }
    ]
  },
  {
    "id": "pc_pos_07_df_set_piece_worry",
    "category": "press_conference",
    "targetScope": "position_group",
    "positionGroup": "DF_GK",
    "trigger": "any",
    "title": "공중볼은 안심해도 됩니까",
    "speakerLabel": "사전 기자회견 · 통신사 기자",
    "prompt": "요즘은 어느 팀이나 코너킥으로 재미를 봅니다. {opponentName}전, 공중볼은 안심해도 됩니까?",
    "choices": [
      {
        "id": "a",
        "label": "헬멧 쓰고 와 보시라",
        "toneTag": "신뢰",
        "quote": "\"헤더 훈련 한번 보러 오시죠. 헬멧 쓰고요.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "센터백이 그 기자 몫이라며 헬멧을 하나 구해 왔습니다."
        }
      },
      {
        "id": "b",
        "label": "코너를 안 주면 된다",
        "toneTag": "현실적",
        "quote": "\"코너를 안 주면 됩니다. 이번 주엔 박스 앞에서 발 빼는 것만 연습했어요.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "수비수들이 연습 경기 내내 서로 \"발!\"을 외칩니다."
        }
      },
      {
        "id": "c",
        "label": "다 올라오시라",
        "toneTag": "역습",
        "quote": "\"다 올라오시라고 하세요. 걷어 내면 저쪽 골대가 비잖아요.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "secondaryGroup": "FW",
          "secondaryGroupDelta": 1,
          "reactionText": "수비수가 걷어 내고 공격수가 달립니다. 반대편 골대까지 10초가 안 걸립니다."
        },
        "riskLabel": "도박 (55%)",
        "successChance": 0.55,
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "\"막는 게 먼저 아닌가요?\" 골키퍼가 손을 듭니다."
        }
      }
    ]
  },
  {
    "id": "pc_pos_08_mf_creativity_question",
    "category": "press_conference",
    "targetScope": "position_group",
    "positionGroup": "MF",
    "trigger": "xg_underperform",
    "title": "한 뼘 모자란 패스",
    "speakerLabel": "경기 후 인터뷰 · 축구지 기자",
    "prompt": "마지막 패스가 한 뼘씩 길거나 짧았습니다. 미드필더들한테 뭐가 모자랐을까요?",
    "choices": [
      {
        "id": "a",
        "label": "한 뼘은 금방 맞춘다",
        "toneTag": "옹호",
        "quote": "\"거기까지 공을 끌고 간 게 그 친구들입니다. 한 뼘은 금방 맞춰요.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "미드필더들이 줄자를 가져와 정말로 한 뼘을 재 봅니다."
        }
      },
      {
        "id": "b",
        "label": "더 틀리라고 했다",
        "toneTag": "모험",
        "quote": "\"옆으로만 주면 실수는 없죠. 골도 없고요. 저는 더 틀리라고 했습니다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "다음 훈련에서 전진 패스가 열 번 끊기고 두 번 통합니다. 박수는 두 번 나왔습니다."
        }
      },
      {
        "id": "c",
        "label": "한 박자 늦었다",
        "toneTag": "압박",
        "riskLabel": "하이리스크 (60%)",
        "successChance": 0.6,
        "quote": "\"공을 받고 한 번 더 보더군요. 그 한 번이 문제였습니다.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "미드필더들이 두 번 넘게 공을 만지면 벌금을 내기로 자기들끼리 정했습니다."
        },
        "failEffect": {
          "targetMoraleDelta": -2,
          "reactionText": "넓은 식당에서 미드필더들이 전부 따로 앉습니다."
        }
      }
    ]
  },
  {
    "id": "pc_plr_01_mom_superstar",
    "category": "press_conference",
    "targetScope": "player",
    "trigger": "player_mom_or_hattrick",
    "title": "오늘 최고 선수, {playerName}",
    "speakerLabel": "경기 후 인터뷰 · 중계방송 기자",
    "prompt": "오늘 최고 선수로 {playerName} 선수가 뽑혔습니다. 트로피를 들고 어쩔 줄 몰라 하던데, 뭐라고 해 주셨습니까?",
    "choices": [
      {
        "id": "a",
        "label": "표값은 혼자 했다",
        "toneTag": "극찬",
        "quote": "\"오늘 표 사신 분들은 {playerName} 하나만 보고 가셔도 남는 장사였습니다.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "{playerName}이(가) 부모님께 인터뷰를 보내 드렸습니다. 벌써 세 번 보셨답니다."
        }
      },
      {
        "id": "b",
        "label": "옆 선수들도 봐 달라",
        "toneTag": "균형",
        "quote": "\"{playerName}도 좋았고, 옆에서 두 배로 뛴 선수들도 좋았습니다. 트로피를 잘라 줄 순 없으니 말로 할게요.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "teamMoraleDelta": 1,
          "reactionText": "{playerName}이(가) 트로피를 라커룸 한가운데 내려놓습니다."
        }
      },
      {
        "id": "c",
        "label": "모자 작아진다",
        "toneTag": "농담",
        "quote": "\"그만 띄우세요. 모자가 작아졌다고 하면 제가 새로 사 줘야 합니다.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "이튿날 {playerName}이(가) 한 치수 큰 모자를 쓰고 나타났습니다."
        },
        "riskLabel": "역효과 주의 (60%)",
        "successChance": 0.6,
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "웃자고 한 말인데 {playerName}은(는) 웃지 않았습니다."
        }
      }
    ]
  },
  {
    "id": "pc_plr_02_poor_rating_criticism",
    "category": "press_conference",
    "targetScope": "player",
    "trigger": "player_poor_rating",
    "targetPositions": ["DF", "MF", "FW"],
    "title": "1면에 실린다는 {playerName} 평점",
    "speakerLabel": "경기 후 기자회견 · 타블로이드 기자",
    "prompt": "팬들이 매긴 {playerName} 선수 평점, 내일 1면에 실립니다. 다음 경기에도 쓰실 겁니까?",
    "choices": [
      {
        "id": "a",
        "label": "선발 명단도 같이 실으라",
        "toneTag": "옹호",
        "quote": "\"실으세요. 옆에 다음 경기 선발 명단도 같이 실으시고요. 이름 있을 겁니다.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "{playerName}이(가) 신문을 사서 선발 명단이 있는 면만 접어 둡니다."
        }
      },
      {
        "id": "b",
        "label": "이름으로 뛰는 자리 아니다",
        "toneTag": "공개 압박",
        "riskLabel": "하이리스크 (55%)",
        "successChance": 0.55,
        "quote": "\"이름으로 뛰는 자리가 아닙니다. 오늘은 본인이 제일 부끄러울 거예요. 훈련장에서 보겠습니다.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "새벽 여섯 시, 훈련장에 불이 켜져 있습니다. {playerName} 혼자입니다."
        },
        "failEffect": {
          "targetMoraleDelta": -2,
          "reactionText": "감독이 식당에 들어서자 {playerName}이(가) 식판을 들고 일어납니다."
        }
      },
      {
        "id": "c",
        "label": "사실 미끼였다",
        "toneTag": "둘러대기",
        "quote": "\"상대가 {playerName}만 보더군요. 저희는 그걸 노렸습니다. 평점엔 안 나오죠.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "{playerName}이(가) 지나가며 작게 묻습니다. \"저 미끼였어요?\""
        }
      }
    ]
  },
  {
    "id": "pc_plr_03_goal_drought",
    "category": "press_conference",
    "targetScope": "player",
    "trigger": "player_goal_drought",
    "title": "골이 끊긴 {playerName}",
    "speakerLabel": "사전 기자회견 · 스포츠지 기자",
    "prompt": "{playerName} 선수 골이 끊긴 지 몇 경기째입니다. 본인하고 얘기는 해 보셨습니까?",
    "choices": [
      {
        "id": "a",
        "label": "급할 거 없다",
        "toneTag": "신뢰",
        "quote": "\"{playerName}이(가) 수비 둘을 끌고 가서 남들이 편한 겁니다. 급할 거 없어요.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "그 말을 전해 들은 {playerName}이(가) 한참 만에 웃습니다."
        }
      },
      {
        "id": "b",
        "label": "밥 내기를 공개한다",
        "toneTag": "내기",
        "quote": "\"{playerName}과(와) 내기했습니다. 다음 경기에 넣으면 제가 저녁을, 못 넣으면 본인이 전원 커피를 삽니다.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "teamMoraleDelta": 1,
          "reactionText": "선수들은 커피 메뉴를 골라 놨고, {playerName}은(는) 스테이크집을 예약했습니다."
        }
      },
      {
        "id": "c",
        "label": "기다릴 만큼 기다렸다",
        "toneTag": "압박",
        "riskLabel": "하이리스크 (60%)",
        "successChance": 0.6,
        "quote": "\"공격수는 골로 말합니다. {playerName}도 알아요. 기다릴 만큼 기다렸습니다.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "{playerName}이(가) 기사를 접어 축구화 안에 넣고 훈련장으로 나갑니다."
        },
        "failEffect": {
          "targetMoraleDelta": -2,
          "reactionText": "다음 훈련에서 {playerName}의 슛이 번번이 골대 위로 뜹니다."
        }
      }
    ]
  },
  {
    "id": "pc_plr_04_bench_rumor",
    "category": "press_conference",
    "targetScope": "player",
    "trigger": "player_bench_unhappy",
    "title": "{playerName}의 에이전트가 먹은 저녁",
    "speakerLabel": "기자회견 · 가십 전문 기자",
    "prompt": "{playerName} 선수 에이전트가 어젯밤 다른 구단 사람과 저녁을 먹었답니다. 알고 계셨습니까?",
    "choices": [
      {
        "id": "a",
        "label": "화내는 게 정상",
        "toneTag": "존중",
        "quote": "\"못 뛰는데 웃고 있으면 그게 문제죠. {playerName}은(는) 필요한 선수고, 곧 나옵니다.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "훈련이 끝나고 {playerName}이(가) 짧게 말합니다. \"준비돼 있습니다.\""
        }
      },
      {
        "id": "b",
        "label": "뭐 먹었는지 되묻는다",
        "toneTag": "능청",
        "quote": "\"뭐 먹었답니까? {playerName}은(는) 저하고 구내식당 갔는데, 그쪽이 더 맛있었겠네요.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "{playerName}이(가) 식판을 들고 와 감독 앞에 앉습니다. \"오늘은 고기 나왔습니다.\""
        }
      },
      {
        "id": "c",
        "label": "자리는 훈련장에서",
        "toneTag": "원칙",
        "quote": "\"자리는 식당이 아니라 훈련장에서 정합니다. 누구든 똑같아요.\"",
        "successEffect": {
          "targetMoraleDelta": -1,
          "teamMoraleDelta": 1,
          "reactionText": "훈련은 군말 없이 빨랐습니다. {playerName}만 인사 없이 먼저 들어갑니다."
        }
      }
    ]
  },
  {
    "id": "pc_plr_05_ace_big_match",
    "category": "press_conference",
    "targetScope": "player",
    "trigger": "player_big_game_ace",
    "targetPositions": ["FW", "MF"],
    "title": "{playerName} 이야기로 한 시간",
    "speakerLabel": "빅매치 기자회견 · 중계진",
    "prompt": "{opponentName} 전술 회의가 {playerName} 선수 이야기로만 한 시간 갔답니다. 이쪽 대책은 있습니까?",
    "choices": [
      {
        "id": "a",
        "label": "한 시간으론 모자라다",
        "toneTag": "과시",
        "quote": "\"한 시간요? 저는 매일 보는데도 아직 다 모르겠던데요.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "teamMoraleDelta": 1,
          "reactionText": "{playerName}이(가) 지나가는 곳마다 동료들이 과장되게 길을 비켜 줍니다."
        }
      },
      {
        "id": "b",
        "label": "등번호를 바꾼다",
        "toneTag": "연막",
        "quote": "\"그날 {playerName}한테 다른 등번호를 달아 볼까 합니다. 한 시간 더 하셔야겠어요.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "장비 담당자가 진짜냐고 전화했습니다. {playerName}이(가) 옆에서 웃습니다."
        }
      },
      {
        "id": "c",
        "label": "이런 날 해내야 에이스",
        "toneTag": "기대",
        "quote": "\"상대가 다 알고 나와도 해내야 에이스죠. 그날 보시면 압니다.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "인터뷰를 다 들은 {playerName}이(가) 짧게 답합니다. \"보여 드리죠.\""
        },
        "riskLabel": "하이리스크 (55%)",
        "successChance": 0.55,
        "failEffect": {
          "targetMoraleDelta": -2,
          "reactionText": "{playerName}이(가) 그날 저녁을 반쯤 남겼습니다."
        }
      }
    ]
  },
  {
    "id": "pc_plr_06_injury_return",
    "category": "press_conference",
    "targetScope": "player",
    "trigger": "player_returning_injury",
    "title": "돌아온 {playerName}",
    "speakerLabel": "사전 기자회견 · 의학 전문 기자",
    "prompt": "{playerName} 선수가 훈련에 다시 합류했다고 들었습니다. 90분, 바로 가능합니까?",
    "choices": [
      {
        "id": "a",
        "label": "안 급하다",
        "toneTag": "보호",
        "quote": "\"안 급합니다. 벤치에 앉아만 있어도 상대가 한 번 더 쳐다보는 선수예요.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "teamMoraleDelta": 1,
          "reactionText": "{playerName}의 복귀 훈련 날, 동료들이 양쪽에 서서 박수로 길을 냅니다."
        }
      },
      {
        "id": "b",
        "label": "불 꺼진 재활실 얘기",
        "toneTag": "인정",
        "quote": "\"불 꺼진 재활실에 {playerName} 혼자 있는 걸 몇 번 봤습니다. 제가 더 할 말이 없어요.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "{playerName}이(가) 재활을 도와준 트레이너에게 기사를 보여 줍니다."
        }
      },
      {
        "id": "c",
        "label": "드디어 침대가 비었다",
        "toneTag": "농담",
        "quote": "\"의무실 침대가 드디어 비었습니다. 의료팀장님이 제일 서운해하세요.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "{playerName}이(가) 침대 시트까지 개어 놓고 나왔답니다."
        },
        "riskLabel": "역효과 주의 (60%)",
        "successChance": 0.6,
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "팬들이 그 말로 '유리몸' 그림을 만들었습니다. {playerName}이(가) 댓글 창을 닫습니다."
        }
      }
    ]
  },
  {
    "id": "pc_plr_07_injury_cover_spotlight",
    "category": "press_conference",
    "targetScope": "player",
    "trigger": "player_injury_cover",
    "title": "다들 검색하는 이름, {playerName}",
    "speakerLabel": "사전 기자회견 · 축구지 기자",
    "prompt": "부상자가 나온 뒤로 다들 {playerName} 선수 이름을 검색합니다. 이 선수, 준비됐습니까?",
    "choices": [
      {
        "id": "a",
        "label": "우리는 매일 봤다",
        "toneTag": "신뢰",
        "quote": "\"여러분만 처음 보시는 겁니다. 저희는 매일 봤어요.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "동료들이 {playerName}에게 줄을 서서 사인을 받는 시늉을 합니다."
        }
      },
      {
        "id": "b",
        "label": "혼자 메우는 거 아니다",
        "toneTag": "분담",
        "quote": "\"{playerName} 혼자 메우라고 안 합니다. 옆에 열 명이 있잖아요.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "teamMoraleDelta": 1,
          "reactionText": "옆자리 선수들이 {playerName}을(를) 데리고 동선을 맞춰 봅니다."
        }
      },
      {
        "id": "c",
        "label": "잘하면 네 자리",
        "toneTag": "경쟁",
        "quote": "\"비운 자리가 그대로 남아 있으란 법은 없죠. 잘하면 {playerName} 자리입니다.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "{playerName}이(가) 주전 조끼를 받아 듭니다. 벤치 선수들도 덩달아 몸을 풉니다.",
          "benchMoraleDelta": 1
        },
        "riskLabel": "하이리스크 (60%)",
        "successChance": 0.6,
        "failEffect": {
          "targetMoraleDelta": -1,
          "starterMoraleDelta": -1,
          "reactionText": "의무실에서 그 기사를 먼저 읽었습니다. {playerName}을(를) 보는 주전들 표정이 굳었습니다."
        }
      }
    ]
  },
  {
    "id": "pc_plr_08_big_club_interest",
    "category": "press_conference",
    "targetScope": "player",
    "trigger": "any",
    "title": "{playerName}, 얼마면 파시겠습니까",
    "speakerLabel": "공식 기자회견 · 이적 전문 기자",
    "prompt": "제 전화로 {playerName} 선수를 묻는 구단이 셋입니다. 얼마면 파시겠습니까?",
    "choices": [
      {
        "id": "a",
        "label": "번호 잘못 누르셨다",
        "toneTag": "단칼",
        "quote": "\"번호 잘못 누르셨다고 전해 주세요. {playerName}은(는) 안 팝니다.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "{playerName}이(가) 별말 없이 그 기사에 '좋아요'만 눌렀습니다."
        }
      },
      {
        "id": "b",
        "label": "10억 유로를 부른다",
        "toneTag": "과장",
        "quote": "\"10억 유로에 전용기 한 대요. 커피까지는 마셔 드리겠습니다.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "teamMoraleDelta": 1,
          "reactionText": "동료들이 {playerName}을(를) '전용기'라고 부르기 시작했습니다."
        },
        "riskLabel": "도박 (60%)",
        "successChance": 0.6,
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "외국 기사엔 '협상 시작, 10억'이라고 나왔습니다. {playerName}의 전화가 종일 울립니다."
        }
      },
      {
        "id": "c",
        "label": "셋밖에 안 되나",
        "toneTag": "여유",
        "quote": "\"셋밖에 안 됩니까? 우리가 잘하고 있다는 뜻이니 기분은 좋네요. 대답은 똑같이 '아니요'입니다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "{playerName}이(가) 어깨를 으쓱하고 훈련장으로 갑니다."
        }
      }
    ]
  },
  {
    "id": "pc_plr_09_workrate_praise",
    "category": "press_conference",
    "targetScope": "player",
    "trigger": "any",
    "targetPositions": ["MF", "DF"],
    "title": "표에서 튀어나온 이름, {playerName}",
    "speakerLabel": "공식 기자회견 · 데이터 기자",
    "prompt": "골도 도움도 아닌 칸에서 자꾸 눈에 띄는 이름이 있습니다. {playerName} 선수요. 어떤 선수입니까?",
    "choices": [
      {
        "id": "a",
        "label": "열한 장 복사하고 싶다",
        "toneTag": "극찬",
        "quote": "\"복사기가 있으면 열한 장 뽑고 싶은 선수죠.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "{playerName}의 사물함 앞에 누가 복사용지 한 묶음을 놓고 갔습니다."
        }
      },
      {
        "id": "b",
        "label": "빈 곳엔 늘 저 선수",
        "toneTag": "인정",
        "quote": "\"누가 자리를 비우면 {playerName}이(가) 거기 있습니다. 중계엔 안 나와요. 저는 봅니다.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "{playerName}은(는) 아무 말이 없는데 귀가 빨개졌습니다."
        }
      },
      {
        "id": "c",
        "label": "심장이 두 개인가",
        "toneTag": "농담",
        "quote": "\"심장이 두 개인지 의료팀에 물어봤어요. 하나랍니다. 그럼 좀 쉬엄쉬엄하라고 해야겠네요.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "{playerName}이(가) 가슴 왼쪽, 오른쪽을 번갈아 두드려 보입니다."
        },
        "riskLabel": "역효과 주의 (60%)",
        "successChance": 0.6,
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "\"저 빼시려는 거예요?\" {playerName}이(가) 코치에게 조용히 묻습니다."
        }
      }
    ]
  },
  {
    "id": "pc_plr_10_media_comparison",
    "category": "press_conference",
    "targetScope": "player",
    "trigger": "any",
    "title": "다음 호 표지의 {playerName}",
    "speakerLabel": "공식 기자회견 · 축구 매거진",
    "prompt": "다음 호 표지에 {playerName} 선수를 옛 스타와 나란히 실으려 합니다. 누구 옆자리가 좋겠습니까?",
    "choices": [
      {
        "id": "a",
        "label": "표지엔 혼자",
        "toneTag": "소신",
        "quote": "\"옆자리 말고 혼자요. {playerName}은(는) 누구 다음이 아닙니다.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "표지엔 정말 {playerName} 혼자였습니다. 구단 직원들이 한 부씩 챙겨 갑니다."
        }
      },
      {
        "id": "b",
        "label": "뛰는 선수는 뛰게 두자",
        "toneTag": "차분",
        "quote": "\"그분들은 은퇴하고 나서 그 자리에 섰어요. 아직 뛰는 선수는 뛰게 놔두시죠.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "{playerName}이(가) 고개를 끄덕이고 훈련장으로 나갑니다."
        }
      },
      {
        "id": "c",
        "label": "그쪽이 부탁해야지",
        "toneTag": "허풍",
        "quote": "\"그쪽에서 {playerName} 옆에 서도 되냐고 물어봐야죠. 자, 다음 질문요.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "영상을 보던 {playerName}이(가) 의자에서 떨어질 뻔했습니다. 하루 종일 웃고 다닙니다."
        },
        "riskLabel": "도박 (55%)",
        "successChance": 0.55,
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "옛 스타의 팬들이 {playerName}의 계정으로 몰려왔습니다."
        }
      }
    ]
  },
  {
    "id": "pc_team_19_tv_tactics_debate",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "any",
    "title": "생방송에서 멈춘 화면",
    "speakerLabel": "TV 전술 스튜디오 · 해설위원",
    "prompt": "(화면을 멈추고) 여기서 공이 끊기면 뒤에 아무도 없습니다. 이거, 감독님은 괜찮으십니까?",
    "choices": [
      {
        "id": "a",
        "label": "화면을 짚으며 설명한다",
        "toneTag": "해설",
        "quote": "\"조금만 왼쪽으로요. 저기 미드필더 보이시죠? 끊기면 저 친구가 3초 안에 붙습니다.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "secondaryGroup": "MF",
          "secondaryGroupDelta": 1,
          "reactionText": "스튜디오에서 \"아\" 소리가 나왔습니다. 화면 속 미드필더는 방송을 녹화해 뒀답니다."
        }
      },
      {
        "id": "b",
        "label": "하나 먹고 둘 넣는다",
        "toneTag": "공격",
        "riskLabel": "하이리스크 (60%)",
        "successChance": 0.6,
        "quote": "\"하나 먹으면 둘 넣으면 됩니다. 뒤만 보고 축구 어떻게 합니까.\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "secondaryGroup": "FW",
          "secondaryGroupDelta": 1,
          "reactionText": "숙소에서 방송을 보던 공격수들이 일어나 손뼉을 칩니다."
        },
        "failEffect": {
          "secondaryGroup": "DF_GK",
          "secondaryGroupDelta": -2,
          "reactionText": "\"하나 먹어도 된다고요?\" 골키퍼가 TV를 끕니다."
        }
      },
      {
        "id": "c",
        "label": "월요일부터 출근하시라",
        "toneTag": "역초대",
        "quote": "\"그 장면은 저희 분석관도 못 찾았는데. 월요일에 훈련장으로 출근하시죠. 월급은 적습니다.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "월요일, 해설위원이 진짜로 왔습니다. 선수들이 조끼를 입혔습니다."
        }
      }
    ]
  },
  {
    "id": "pc_team_20_rainy_away_mudfight",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "big_match",
    "title": "비 맞는 터치라인",
    "speakerLabel": "빗속 터치라인 · 현장 리포터",
    "prompt": "훈련 내내 비가 그치질 않네요. {opponentName}전에도 이러면 짧은 패스가 되겠습니까?",
    "choices": [
      {
        "id": "a",
        "label": "젖으면 더 빠르다",
        "toneTag": "자신",
        "riskLabel": "도박 (65%)",
        "successChance": 0.65,
        "quote": "\"젖으면 공이 더 빨리 굴러요. 느린 쪽이 곤란하겠죠.\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "reactionText": "선수들이 일부러 물웅덩이로 미끄러지며 몸을 풉니다."
        },
        "failEffect": {
          "teamMoraleDelta": -1,
          "reactionText": "말이 끝나자마자 뒤에서 패스가 다섯 번 연속 빠집니다. 카메라가 돌고 있습니다."
        }
      },
      {
        "id": "b",
        "label": "먼저 줍는 팀이 이긴다",
        "toneTag": "현실적",
        "quote": "\"저쪽도 똑같이 젖습니다. 먼저 걷어 내고 먼저 줍는 팀이 이겨요.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "secondaryGroup": "DF_GK",
          "secondaryGroupDelta": 1,
          "reactionText": "수비수들이 스터드를 긴 것으로 갈아 끼웁니다."
        }
      },
      {
        "id": "c",
        "label": "우산 밖으로 나간다",
        "toneTag": "낭만",
        "quote": "(우산을 돌려주며) \"선수들 다 맞는데 저만 쓰면 되겠습니까. 축구는 원래 이런 날 하는 거예요.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "코치들도 하나씩 우산을 접습니다. 잔디 쪽에서 휘파람이 나옵니다."
        }
      }
    ]
  },
  {
    "id": "pc_team_21_boardroom_ambition",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "title_race",
    "sceneIdOverride": "club_trophy_corridor",
    "title": "옆방에 모인 이사회",
    "speakerLabel": "트로피 복도 · 단독 인터뷰",
    "prompt": "옆방에 이사회가 모여 있네요. 지금 {rank}위인데, 올해는 트로피를 가져오라는 말 들으셨죠?",
    "choices": [
      {
        "id": "a",
        "label": "나만 들으면 된다",
        "toneTag": "방패",
        "quote": "\"저만 들으면 되는 말입니다. 선수들 귀까지 안 가게 하는 게 제 일이고요.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "frozenReliefBonus": 1,
          "reactionText": "기사를 읽은 주장이 문자를 보냈습니다. '저희도 들었습니다. 괜찮습니다.'"
        }
      },
      {
        "id": "b",
        "label": "약속은 내가 먼저 했다",
        "toneTag": "공약",
        "riskLabel": "하이리스크 (55%)",
        "successChance": 0.55,
        "quote": "\"들은 게 아니라 제가 말했습니다. 진열장에 자리 하나 비워 두시라고요.\"",
        "successEffect": {
          "teamMoraleDelta": 3,
          "reactionText": "선수들이 진열장 빈자리를 보러 갔다가 줄자까지 대 보고 왔습니다."
        },
        "failEffect": {
          "teamMoraleDelta": -2,
          "reactionText": "훈련장 앞에 방송사 차가 세 대 늘었습니다. 선수들이 뒷문으로 들어옵니다."
        }
      },
      {
        "id": "c",
        "label": "올해만 할 팀 아니다",
        "toneTag": "긴 호흡",
        "quote": "\"올해만 하고 말 구단이 아니잖아요. 오래 강한 팀을 만들자고 했습니다.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "문틈으로 듣던 이사 한 명이 고개를 끄덕이고 갑니다."
        }
      }
    ]
  },
  {
    "id": "pc_team_22_winter_market_budget",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "transfer_rumor",
    "title": "공항에서 본 스카우트",
    "speakerLabel": "공식 기자회견 · 이적시장 기자",
    "prompt": "공항에서 {teamName} 스카우트를 봤다는 제보가 셋입니다. 누구를 보러 간 겁니까?",
    "choices": [
      {
        "id": "a",
        "label": "휴가 갔나 보다",
        "toneTag": "육성",
        "quote": "\"휴가 갔나 보죠. 제가 볼 선수는 이미 훈련장에 다 있습니다.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "benchMoraleDelta": 1,
          "reactionText": "벤치 선수들이 개인 훈련을 봐 달라고 줄을 섭니다."
        }
      },
      {
        "id": "b",
        "label": "좋은 선수는 봐야지",
        "toneTag": "현실적",
        "riskLabel": "도박 (60%)",
        "successChance": 0.6,
        "quote": "\"좋은 선수가 있으면 보는 게 일이죠. 자리가 영원한 사람은 없습니다. 저도요.\"",
        "successEffect": {
          "starterMoraleDelta": 2,
          "reactionText": "주전 몇이 감독이 지나갈 때마다 괜히 전력 질주를 합니다."
        },
        "failEffect": {
          "benchMoraleDelta": -2,
          "reactionText": "벤치 선수 둘이 휴대폰으로 그 비행기 편을 찾아봅니다."
        }
      },
      {
        "id": "c",
        "label": "처남 마중 갔다",
        "toneTag": "딴청",
        "quote": "\"제 처남이 그 시간에 입국했습니다. 스카우트가 차를 태워 주러 간 거예요. 확인시켜 드릴까요?\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "이튿날 훈련장에 처남이 왔습니다. 선수들이 몸값을 묻습니다."
        }
      }
    ]
  },
  {
    "id": "pc_team_23_xg_clinical_studio",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "xg_underperform",
    "title": "빨간 점과 초록 점",
    "speakerLabel": "TV 전술 스튜디오 · 데이터 해설",
    "prompt": "빨간 점이 슈팅, 초록 점이 골입니다. 빨간 점은 골대 앞에 이렇게 많은데, 초록 점은… 잘 안 보이시죠?",
    "choices": [
      {
        "id": "a",
        "label": "점은 잘 모였다",
        "toneTag": "긍정",
        "quote": "\"빨간 점이 저기 모인 게 제일 어려운 겁니다. 색깔은 바꾸면 되죠.\"",
        "successEffect": {
          "secondaryGroup": "FW",
          "secondaryGroupDelta": 1,
          "teamMoraleDelta": 1,
          "reactionText": "분석관이 빨간 점 하나를 초록으로 칠해 공격수들에게 보냈습니다."
        }
      },
      {
        "id": "b",
        "label": "한 박자가 급했다",
        "toneTag": "지적",
        "riskLabel": "하이리스크 (55%)",
        "successChance": 0.55,
        "quote": "\"저 점 절반은 한 박자만 기다렸으면 초록입니다. 공격수들도 이 화면 보고 있으면 좋겠네요.\"",
        "successEffect": {
          "secondaryGroup": "FW",
          "secondaryGroupDelta": 3,
          "reactionText": "공격수들이 그 그림을 달라고 합니다. 점마다 누구 슛인지 적어 볼 거랍니다."
        },
        "failEffect": {
          "secondaryGroup": "FW",
          "secondaryGroupDelta": -2,
          "reactionText": "숙소 TV 앞에 모였던 공격수들이 하나씩 방으로 들어갑니다."
        }
      },
      {
        "id": "c",
        "label": "골키퍼 탓을 한다",
        "toneTag": "핑계",
        "quote": "\"골키퍼들이 저희만 만나면 인생 경기를 합니다. 이건 어디에 신고합니까?\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "frozenReliefBonus": 1,
          "reactionText": "진행자가 웃느라 다음 화면을 못 넘깁니다. 공격수들도 같이 웃었답니다."
        }
      }
    ]
  },
  {
    "id": "pc_team_24_away_bus_hostile",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "big_match",
    "title": "버스 문틈의 마이크",
    "speakerLabel": "구단 버스 앞 · 현장 기자단",
    "prompt": "(버스 문틈으로 마이크를 밀며) 선수들이 창밖도 안 보던데요. 벌써 얼어붙은 거 아닙니까?",
    "choices": [
      {
        "id": "a",
        "label": "두 시간 뒤에 봅시다",
        "toneTag": "선전포고",
        "riskLabel": "하이리스크 (60%)",
        "successChance": 0.6,
        "quote": "\"두 시간 뒤에 여기 다시 서 계세요. 그때 창문 다 열어 드리겠습니다.\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "reactionText": "버스 안에서 선수들이 창문을 두드리며 박자를 맞춥니다."
        },
        "failEffect": {
          "teamMoraleDelta": -1,
          "reactionText": "그 장면이 바로 퍼졌습니다. 경기장 앞 야유가 한층 커집니다."
        }
      },
      {
        "id": "b",
        "label": "절반은 잤다",
        "toneTag": "태연",
        "quote": "\"얼긴요. 절반은 잤습니다. 깨우느라 제가 고생했어요.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "뒤따라 내리던 선수가 일부러 하품을 합니다."
        }
      },
      {
        "id": "c",
        "label": "우리 팬한테 먼저 간다",
        "toneTag": "인사",
        "quote": "(마이크를 지나치며) \"잠깐만요. 저기 저희 깃발 든 분들한테 인사 먼저 하고요.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "starterMoraleDelta": 1,
          "reactionText": "선발 선수들이 감독을 따라 깃발 쪽으로 걸어갑니다."
        }
      }
    ]
  },
  {
    "id": "pc_team_25_defensive_wall_praise",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "clean_sheet_streak",
    "title": "수비수들의 문패",
    "speakerLabel": "TV 전술 스튜디오 · 경기 후 대담",
    "prompt": "{streak}경기 무실점 기념으로 저희가 수비수들 이름을 새긴 문패를 만들어 왔습니다. 어디에 거실 겁니까?",
    "choices": [
      {
        "id": "a",
        "label": "라커룸 문에 건다",
        "toneTag": "자랑",
        "quote": "\"라커룸 문에요. 들어오는 사람마다 한 번씩 만지고 들어가게.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "secondaryGroup": "DF_GK",
          "secondaryGroupDelta": 1,
          "reactionText": "정말 다들 만지고 들어갑니다. 골키퍼는 두 번 만집니다."
        }
      },
      {
        "id": "b",
        "label": "'출입 금지'도 새겨 달라",
        "toneTag": "장담",
        "riskLabel": "도박 (60%)",
        "successChance": 0.6,
        "quote": "\"밑에 '출입 금지'도 새겨 주세요. {opponentName}전에 골대 앞에 세워 두게.\"",
        "successEffect": {
          "secondaryGroup": "DF_GK",
          "secondaryGroupDelta": 3,
          "reactionText": "수비수들이 \"출입 금지!\"를 외치며 공을 걷어 냅니다."
        },
        "failEffect": {
          "secondaryGroup": "DF_GK",
          "secondaryGroupDelta": -1,
          "reactionText": "문패가 화제가 된 뒤로 수비수들이 쉬운 패스에도 뒤를 돌아봅니다."
        }
      },
      {
        "id": "c",
        "label": "시즌 끝나고 받는다",
        "toneTag": "신중",
        "quote": "\"고맙습니다. 시즌 끝나고 받을게요. 지금 걸면 꼭 다음 주에 먹습니다.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "문패는 장비실 서랍에 들어갔습니다. 다들 어느 서랍인지 압니다."
        }
      }
    ]
  },
  {
    "id": "pc_team_26_medical_workload_q",
    "category": "press_conference",
    "targetScope": "team",
    "trigger": "fatigue_overload",
    "title": "빈칸 없는 의무실 예약표",
    "speakerLabel": "구단 메디컬 브리핑 · 의학 전문 기자",
    "prompt": "의무실 예약표가 빈칸 없이 찼더군요. 의료팀은 쉬게 하라는데, 뭐라고 답하셨습니까?",
    "choices": [
      {
        "id": "a",
        "label": "쉬게 한다",
        "toneTag": "회복 우선",
        "quote": "\"알겠다고 했습니다. 다음 명단은 의료팀장하고 같이 짭니다.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "benchMoraleDelta": 1,
          "reactionText": "주전들은 모처럼 낮잠을 자고, 벤치 선수들은 몸을 풀기 시작합니다."
        }
      },
      {
        "id": "b",
        "label": "조금 더 버틴다",
        "toneTag": "강행",
        "riskLabel": "하이리스크 (55%)",
        "successChance": 0.55,
        "quote": "\"조금만 더 버텨 달라고 했습니다. 쉬는 건 이기고 나서 쉬면 됩니다.\"",
        "successEffect": {
          "starterMoraleDelta": 2,
          "teamMoraleDelta": 1,
          "reactionText": "주전들이 예약을 취소하고 훈련장으로 나옵니다."
        },
        "failEffect": {
          "teamMoraleDelta": -2,
          "reactionText": "의무실 앞 의자가 모자랍니다. 농담하는 사람이 없습니다."
        }
      },
      {
        "id": "c",
        "label": "나도 밀렸다",
        "toneTag": "농담",
        "quote": "\"저도 예약하려다 밀렸어요. 선수가 먼저라네요.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "예약표 맨 끝에 낯익은 글씨가 있습니다. '감독님(무릎)'."
        }
      }
    ]
  },
  {
    "id": "pc_group_09_fw_pressing_role",
    "category": "press_conference",
    "targetScope": "position_group",
    "positionGroup": "FW",
    "trigger": "any",
    "title": "슛할 힘이 없는 공격수",
    "speakerLabel": "TV 전술 스튜디오 · 전술 칼럼니스트",
    "prompt": "공격수가 수비하러 뛰어다니다 슛할 힘이 없으면, 그건 누구 책임입니까?",
    "choices": [
      {
        "id": "a",
        "label": "고맙다고 전한다",
        "toneTag": "헌신 인정",
        "quote": "\"제 책임이죠. 그런데 그 친구들이 뛰어 줘서 뒤가 삽니다. 고맙다는 말은 여기서 하겠습니다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "teamMoraleDelta": 1,
          "reactionText": "수비수들이 공격수들 물병을 대신 챙겨 옵니다."
        }
      },
      {
        "id": "b",
        "label": "앞에 힘을 남겨 둔다",
        "toneTag": "공격 우대",
        "riskLabel": "도박 (60%)",
        "successChance": 0.6,
        "quote": "\"좋은 지적이네요. 다음 경기엔 앞에 힘 좀 남겨 두라고 하겠습니다.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "공격수들이 퇴근길에도 뛰어갑니다. 힘이 남는답니다."
        },
        "failEffect": {
          "secondaryGroup": "MF",
          "secondaryGroupDelta": -1,
          "reactionText": "\"그럼 저희가 더 뛰나요?\" 미드필더들이 묻습니다."
        }
      },
      {
        "id": "c",
        "label": "열한 명이 좁힌다",
        "toneTag": "원칙",
        "quote": "\"혼자 쫓으니까 지치는 겁니다. 열한 명이 좁히면 다섯 걸음이면 돼요.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "공격수들이 다섯 걸음을 소리 내어 세며 압박을 맞춰 봅니다."
        }
      }
    ]
  },
  {
    "id": "pc_group_10_mf_tempo_control",
    "category": "press_conference",
    "targetScope": "position_group",
    "positionGroup": "MF",
    "trigger": "big_match",
    "title": "다섯 중 네 표",
    "speakerLabel": "TV 전술 스튜디오 · 경기 프리뷰",
    "prompt": "전문가 다섯 중 넷이 {opponentName} 중원에 표를 줬습니다. 감독님은 어느 쪽에 거시겠습니까?",
    "choices": [
      {
        "id": "a",
        "label": "네 명 이름을 적는다",
        "toneTag": "장담",
        "riskLabel": "도박 (65%)",
        "successChance": 0.65,
        "quote": "\"저희요. 네 분 성함 좀 적어 갈게요. 그날 뵙죠.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "미드필더들이 전문가 네 명의 이름을 외웠습니다."
        },
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "그 장면이 하루 종일 방송에 나옵니다. 미드필더들이 채널을 돌립니다."
        }
      },
      {
        "id": "b",
        "label": "공부터 돌린다",
        "toneTag": "영리함",
        "quote": "\"힘으로 하면 저도 그쪽에 걸죠. 저희는 공을 먼저 돌립니다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "\"우리 똑똑하대.\" 미드필더 하나가 안경을 쓰고 나옵니다."
        }
      },
      {
        "id": "c",
        "label": "표 계산이 틀렸다",
        "toneTag": "협력",
        "quote": "\"중원만 싸웁니까? 수비수도 올라오고 측면도 좁힙니다. 표 계산을 다시 하셔야 해요.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "teamMoraleDelta": 1,
          "reactionText": "수비수와 측면 선수들이 미드필더 사이에 섞여 간격을 맞춥니다."
        }
      }
    ]
  },
  {
    "id": "pc_group_11_df_high_line_risk",
    "category": "press_conference",
    "targetScope": "position_group",
    "positionGroup": "DF_GK",
    "trigger": "conceded_many",
    "title": "멈춰 놓은 실점 장면",
    "speakerLabel": "TV 전술 스튜디오 · 수비수 출신 해설",
    "prompt": "(실점 장면을 멈추고) 수비 뒤가 이만큼 비어 있습니다. 누가 여기까지 올라가라고 했습니까?",
    "choices": [
      {
        "id": "a",
        "label": "내가 시켰다",
        "toneTag": "책임",
        "quote": "\"접니다. 올라가라고 세 번 소리쳤어요. 시키는 대로 한 겁니다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "frozenReliefBonus": 2,
          "reactionText": "방송을 본 수비수가 문자를 보냈습니다. '저는 두 번밖에 못 들었습니다.'"
        }
      },
      {
        "id": "b",
        "label": "라인 말고 사람을 놓쳤다",
        "toneTag": "지적",
        "riskLabel": "하이리스크 (55%)",
        "successChance": 0.55,
        "quote": "\"라인 탓이 아니에요. 사람을 놓쳤죠. 저 자리에선 몸으로라도 막아야 합니다.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "훈련 시작 전부터 수비수들이 1대1을 하고 있습니다. 봐주는 사람이 없습니다."
        },
        "failEffect": {
          "targetMoraleDelta": -2,
          "reactionText": "다음 날 수비수들이 감독과 눈이 마주치자 바닥을 봅니다."
        }
      },
      {
        "id": "c",
        "label": "골키퍼 한 발이면 된다",
        "toneTag": "수정",
        "quote": "\"여기서 골키퍼가 한 발만 나와 주면 됩니다. 내일 그거 하나 연습합니다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "골키퍼가 휴대폰으로 그 화면을 찍어 옵니다. \"여기까지 나가면 됩니까?\""
        }
      }
    ]
  },
  {
    "id": "pc_player_11_star_contract_noise",
    "category": "press_conference",
    "targetScope": "player",
    "trigger": "transfer_rumor",
    "title": "{playerName} 집 앞의 이삿짐 차",
    "speakerLabel": "공식 기자회견 · 이적 전문 기자",
    "prompt": "{playerName} 선수 집 앞에 이삿짐 차가 서 있는 사진이 돕니다. 떠나는 겁니까?",
    "choices": [
      {
        "id": "a",
        "label": "소파를 바꿨을 뿐",
        "toneTag": "일축",
        "quote": "\"소파 바꿨답니다. 색이 별로라던데, 그거 말곤 문제없어요. 안 갑니다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "{playerName}이(가) 소파 사진을 올렸습니다. 정말 별로입니다."
        }
      },
      {
        "id": "b",
        "label": "우승은 여기서",
        "toneTag": "포부",
        "riskLabel": "도박 (60%)",
        "successChance": 0.6,
        "quote": "\"갈 이유가 없죠. 트로피는 {teamName}에서 들면 됩니다. 본인한테도 그렇게 말했어요.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "teamMoraleDelta": 1,
          "reactionText": "{playerName}이(가) 훈련장에 들어서자 동료들이 외칩니다. \"안 간대!\""
        },
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "다음 날 제목은 '우승 못 하면 떠난다'였습니다. {playerName}이(가) 해명하느라 바쁩니다."
        }
      },
      {
        "id": "c",
        "label": "구장째 사 가시라",
        "toneTag": "농담",
        "quote": "\"데려가려면 구장도 같이 사 가셔야 합니다. 주차장은 빼 드릴게요.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "{playerName}이(가) 웃으며 묻습니다. \"제가 주차장보다는 비싼 거죠?\""
        }
      }
    ]
  },
  {
    "id": "pc_player_12_young_gem_hype",
    "category": "press_conference",
    "targetScope": "player",
    "trigger": "player_mom_or_hattrick",
    "targetMaxAge": 23,
    "title": "{playerName}, 나이를 다시 봤습니다",
    "speakerLabel": "믹스트존 인터뷰 · 스포츠 매거진",
    "prompt": "오늘 최고 선수가 {playerName}입니다. 나이를 잘못 본 줄 알고 다시 확인했어요. 원래 이런 선수입니까?",
    "choices": [
      {
        "id": "a",
        "label": "아직 반도 안 나왔다",
        "toneTag": "기대",
        "riskLabel": "도박 (65%)",
        "successChance": 0.65,
        "quote": "\"놀라긴 이릅니다. 아직 반도 안 보여 줬어요.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "{playerName}이(가) 묻습니다. \"반이요? 그럼 나머지는 언제 꺼내요?\""
        },
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "{playerName}이(가) 그날 밤 잠을 설쳤다고 합니다."
        }
      },
      {
        "id": "b",
        "label": "불 끌 때까지 남는 선수",
        "toneTag": "성실함",
        "quote": "\"훈련장 불 끌 때까지 남는 선수입니다. 나이 말고 그걸 써 주세요.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "관리인이 {playerName}에게 훈련장 열쇠를 하나 맡겼습니다."
        }
      },
      {
        "id": "c",
        "label": "형들이 길을 열었다",
        "toneTag": "팀",
        "quote": "\"형들이 길을 다 열어 줬습니다. 본인도 알 거예요.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "teamMoraleDelta": 1,
          "reactionText": "{playerName}이(가) 그날 저녁 형들 짐까지 들고 버스에 오릅니다."
        }
      }
    ]
  },
  {
    "id": "pc_player_13_rainy_hero_comeback",
    "category": "press_conference",
    "targetScope": "player",
    "trigger": "comeback_win",
    "title": "빗속에 먼저 나온 {playerName}",
    "speakerLabel": "빗속 터치라인 · 방송사 리포터",
    "prompt": "어제 뒤집은 팀 맞나요? 비가 이렇게 오는데 {playerName} 선수가 제일 먼저 나와 있네요.",
    "choices": [
      {
        "id": "a",
        "label": "다들 저 친구를 보고 뛴다",
        "toneTag": "존경",
        "quote": "\"어제 골 먹고 제일 먼저 손뼉 친 게 {playerName}입니다. 다들 저 친구를 보고 뛰어요.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "teamMoraleDelta": 1,
          "reactionText": "{playerName}이(가) 빗속에서 손뼉을 치자 뒤늦게 나온 선수들이 따라 칩니다."
        }
      },
      {
        "id": "b",
        "label": "꼬이면 저 선수부터 찾는다",
        "toneTag": "신임",
        "riskLabel": "도박 (60%)",
        "successChance": 0.6,
        "quote": "\"경기가 꼬이면 제가 제일 먼저 {playerName}을(를) 찾습니다. 어제도 그랬어요.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "{playerName}이(가) 마지막 달리기를 맨 앞에서 끌고 갑니다."
        },
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "그 말을 들은 {playerName}이(가) 웃지도 않고 신발 끈만 다시 맵니다."
        }
      },
      {
        "id": "c",
        "label": "들어가라고 소리친다",
        "toneTag": "챙기기",
        "quote": "(잔디 쪽으로) \"{playerCallName}! 감기 걸린다, 들어가. 10분만 하기로 했잖아!\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "{playerName}이(가) 손가락 다섯 개를 펴 보입니다. 5분만 더 하겠답니다."
        }
      }
    ]
  }
];
