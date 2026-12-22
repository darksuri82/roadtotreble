import type { ManagerEventTemplate } from '../types/condition';

/**
 * 50 Locker Room Talk Events:
 * - 18 Team-wide
 * - 15 Position-group targeted (5 FW, 5 MF, 5 DF_GK)
 * - 17 Individual player targeted (encouragement, Ferguson hairdryer criticism, 1:1 talks, medical/bus chats)
 * Every event includes real risk/trade-off choices where harsh or mistimed answers can lower morale.
 */
export const LOCKER_ROOM_EVENTS: ManagerEventTemplate[] = [
  {
    "id": "lr_team_01_lose_streak_rally",
    "category": "locker_room",
    "targetScope": "team",
    "trigger": "lose_streak",
    "title": "아무도 음악을 안 트는 날",
    "speakerLabel": "라커룸 · 주장",
    "prompt": "{streak}경기 내리 지고 나니까 음악 트는 사람도 없습니다. 누가 한마디 해야 하는데, 제 말은 이제 안 먹힙니다.",
    "choices": [
      {
        "id": "a",
        "label": "음악부터 튼다",
        "toneTag": "분위기 전환",
        "quote": "(스피커를 켜며) \"장례식은 끝났다. {opponentName}전은 예쁘게 하지 마. 그냥 많이 뛰자. 그건 할 수 있지?\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "첫 곡은 아무도 안 고르려 했습니다. 두 번째 곡부터 신청이 들어옵니다.",
          "frozenReliefBonus": 1
        }
      },
      {
        "id": "b",
        "label": "내 전술 탓이다",
        "toneTag": "책임",
        "quote": "\"요즘 진 건 내가 짠 전술 때문이야. 욕은 나한테 오게 해 놨으니까, 너희는 연습한 것만 하고 와.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "frozenReliefBonus": 2,
          "reactionText": "구석에 앉아 있던 선수가 묻습니다. \"그럼 뭐부터 하면 됩니까?\""
        }
      },
      {
        "id": "c",
        "label": "명단은 아직 백지",
        "toneTag": "경고",
        "riskLabel": "하이리스크 (55%)",
        "successChance": 0.55,
        "quote": "\"다음 명단은 아직 백지야. 이름값으로 채우는 칸은 없다. 훈련 보고 정한다.\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "reactionText": "제일 먼저 일어난 건 고참들이었습니다. 축구화 끈 묶는 소리만 들립니다."
        },
        "failEffect": {
          "teamMoraleDelta": -1,
          "reactionText": "아무도 대답하지 않습니다. 문 닫히는 소리가 유난히 큽니다."
        }
      }
    ]
  },
  {
    "id": "lr_team_02_big_match_hype",
    "category": "locker_room",
    "targetScope": "team",
    "trigger": "big_match",
    "title": "물만 마시는 막내",
    "speakerLabel": "경기 직전 라커룸 · 주장",
    "prompt": "벽 너머가 벌써 시끄럽습니다. 막내는 아까부터 물만 마십니다. 네 병째예요.",
    "choices": [
      {
        "id": "a",
        "label": "오늘을 술자리 얘깃거리로",
        "toneTag": "불 지피기",
        "quote": "\"은퇴하고 술 마실 때 꺼낼 얘기 하나씩은 있어야지. 그게 오늘이다. 나가자.\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "reactionText": "주장이 문을 어깨로 밀고 먼저 나갑니다. 뒤가 줄줄이 따라갑니다."
        },
        "riskLabel": "도박 (65%)",
        "successChance": 0.65,
        "failEffect": {
          "teamMoraleDelta": -1,
          "reactionText": "막내가 다섯 번째 물병을 땁니다."
        }
      },
      {
        "id": "b",
        "label": "첫 10분만 얘기한다",
        "toneTag": "침착",
        "quote": "\"첫 10분만 공 안 뺏기면 돼. 그다음부턴 저쪽이 급해진다. 간격은 서로 불러 주고.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "secondaryGroup": "MF",
          "secondaryGroupDelta": 1,
          "reactionText": "미드필더들이 문 앞에서 자기들끼리 간격을 한 번 더 짚습니다."
        }
      },
      {
        "id": "c",
        "label": "치과냐고 묻는다",
        "toneTag": "농담",
        "quote": "\"왜 다들 치과 대기실 얼굴이야? 저쪽도 지금 똑같이 떨어. 이 뽑는 거 아니니까 웃고 나가자.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "frozenReliefBonus": 1,
          "reactionText": "누가 \"아\" 하고 입을 벌립니다. 막내가 물을 뿜었습니다."
        }
      }
    ]
  },
  {
    "id": "lr_team_03_cup_ucl_knockout",
    "category": "locker_room",
    "targetScope": "team",
    "trigger": "cup_or_ucl",
    "variants": [
      {
        "id": "final",
        "prompt": "지면 빈손인데, 라커에 짐을 그대로 두는 녀석이 셋입니다. 이기고 와서 천천히 싸겠답니다.",
        "choices": {
          "a": { "quote": "\"그럼 나도 안 싼다. 결승에 '다음에 잘하자'는 없어. 걸어서 못 나올 만큼 뛰자.\"" },
          "b": { "quote": "\"예쁘게 지는 건 아무도 기억 안 해. 한 골이든 연장이든 상관없다. 컵만 들고 오자.\"" }
        }
      }
    ],
    "sceneIdOverride": "locker_prematch_tactics",
    "title": "짐을 안 싸는 선수들",
    "speakerLabel": "경기 직전 라커룸 · 주장",
    "prompt": "지면 이 대회는 끝인데, 라커에 짐을 그대로 두는 녀석이 셋입니다. 다음 라운드 때 또 쓸 거랍니다.",
    "choices": [
      {
        "id": "a",
        "label": "내 가방도 두고 간다",
        "toneTag": "호소",
        "quote": "\"그럼 나도 안 싼다. 이 대회에 '다음에 잘하자'는 없어. 걸어서 못 나올 만큼 뛰자.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "감독 가방이 구석에 나란히 놓입니다. 짐을 싸던 선수들도 지퍼를 도로 엽니다."
        }
      },
      {
        "id": "b",
        "label": "못나게라도 이기자",
        "toneTag": "실리",
        "quote": "\"예쁘게 지는 건 아무도 기억 안 해. 한 골이든 연장이든 상관없다. 올라가기만 하자.\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "reactionText": "수비수들이 서로 이마를 맞댑니다. 짐은 그대로 둡니다."
        },
        "riskLabel": "도박 (60%)",
        "successChance": 0.6,
        "failEffect": {
          "teamMoraleDelta": -1,
          "reactionText": "\"연장이요?\" 누가 되묻자 다들 제 다리부터 내려다봅니다."
        }
      },
      {
        "id": "c",
        "label": "벤치에게 끝을 맡긴다",
        "toneTag": "총력전",
        "quote": "\"시작은 열한 명이 하고, 끝은 벤치가 낸다. 조끼 입은 사람들, 전반부터 몸 풀어.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "benchMoraleDelta": 2,
          "reactionText": "벤치 선수들이 조끼를 벗어 의자에 걸어 둡니다. 어차피 금방 벗을 거랍니다."
        }
      }
    ]
  },
  {
    "id": "lr_team_04_win_streak_complacency",
    "category": "locker_room",
    "targetScope": "team",
    "trigger": "win_streak",
    "sceneIdOverride": "locker_home",
    "title": "3분씩 늦어지는 훈련",
    "speakerLabel": "라커룸 · 주장",
    "prompt": "{streak}연승 하더니 훈련 시작이 3분씩 늦어집니다. 인사하고 장난치느라요. 사실 저도 그랬습니다.",
    "choices": [
      {
        "id": "a",
        "label": "그 3분, 경기에 쓰자",
        "toneTag": "기세",
        "quote": "\"3분은 봐준다. 대신 {opponentName}전 첫 3분에 갚아. 시작하자마자 하나 넣자.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "다음 날, 전원이 3분 일찍 나와 있습니다."
        }
      },
      {
        "id": "b",
        "label": "다시 0-0부터",
        "toneTag": "방심 경계",
        "quote": "\"지난주 승점은 다음 경기에 못 갖고 간다. 또 0-0이야. 훈련은 정시에 시작한다.\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "reactionText": "시작 휘슬이 울리기 전에 줄이 다 서 있습니다."
        },
        "riskLabel": "역효과 주의 (55%)",
        "successChance": 0.55,
        "failEffect": {
          "teamMoraleDelta": -1,
          "reactionText": "인사하는 목소리까지 작아졌습니다. 다들 시계만 봅니다."
        }
      },
      {
        "id": "c",
        "label": "내기를 건다",
        "toneTag": "내기",
        "quote": "\"다음 경기 이기면 아침 훈련 하루 뺀다. 대신 어이없는 골 먹으면 셔틀런 열 번. 할래?\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "\"안 먹으면 되죠!\" 골키퍼가 제일 크게 대답합니다."
        }
      }
    ]
  },
  {
    "id": "lr_team_05_heavy_loss_recovery",
    "category": "locker_room",
    "targetScope": "team",
    "trigger": "heavy_loss",
    "title": "크게 진 뒤의 라커룸",
    "speakerLabel": "라커룸 · 주장",
    "prompt": "(굴러다니는 물병을 주우며) 오늘은 제가 할 말이 없습니다. 다들 감독님 입만 보고 있어요.",
    "choices": [
      {
        "id": "a",
        "label": "보드를 친다",
        "toneTag": "호통",
        "riskLabel": "하이리스크 (55%)",
        "successChance": 0.55,
        "quote": "(전술 보드를 손바닥으로 치며) \"상대가 패스할 때 뭐 했어? 구경할 거면 표 사서 들어와! 다음엔 뛰는 사람만 나간다.\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "frozenReliefBonus": 1,
          "reactionText": "고개를 숙이고 있던 선수들이 하나씩 허리를 폅니다."
        },
        "failEffect": {
          "teamMoraleDelta": -2,
          "reactionText": "샤워기 물소리만 한참 들립니다. 먼저 나가는 사람도 없습니다."
        }
      },
      {
        "id": "b",
        "label": "오늘 밤까지만 속상해하자",
        "toneTag": "위로",
        "quote": "\"오늘 끔찍했다. 나도 알아. 오늘 밤까지만 속상해하고, 내일 아침엔 이 얘기 하지 말자.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "frozenReliefBonus": 2,
          "reactionText": "주장이 옆 선수 등을 두드립니다. 그제야 하나둘 유니폼을 벗습니다."
        }
      },
      {
        "id": "c",
        "label": "한마디만 하고 나간다",
        "toneTag": "침묵",
        "quote": "\"잔소리 안 한다. 너희가 제일 잘 알 테니까. 내일 보자.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "감독이 나간 뒤, 주장이 보드를 지우고 다음 경기 날짜를 적습니다."
        }
      }
    ]
  },
  {
    "id": "lr_team_06_title_race_final_push",
    "category": "locker_room",
    "targetScope": "team",
    "trigger": "title_race",
    "sceneIdOverride": "locker_home",
    "title": "저쪽은 몇 대 몇이야",
    "speakerLabel": "라커룸 · 주장",
    "prompt": "요즘은 경기 끝나면 다들 휴대폰부터 봅니다. 저쪽이 이겼나 졌나. {rank}위라 더 그런가 봐요.",
    "choices": [
      {
        "id": "a",
        "label": "지붕 없는 버스 얘기를 한다",
        "toneTag": "꿈",
        "quote": "\"시즌 끝나고 지붕 없는 버스 타고 싶지? 그럼 {opponentName}부터 이겨. 표는 거기서 판다.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "벌써 버스 맨 앞자리를 맡았다고 우기는 선수가 둘입니다."
        }
      },
      {
        "id": "b",
        "label": "휴대폰을 걷는다",
        "toneTag": "집중",
        "quote": "\"경기 끝나고 한 시간은 휴대폰 금지. 저쪽 결과 봐 봐야 우리 승점 안 늘어.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "바구니에 휴대폰이 쌓입니다. 맨 밑에 깔린 건 감독 휴대폰입니다."
        }
      },
      {
        "id": "c",
        "label": "저쪽도 기도 중일걸",
        "toneTag": "도발",
        "quote": "\"저쪽 라커룸도 지금 우리 결과 보면서 기도하고 있을걸. 그 기도, 안 들어주자.\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "reactionText": "\"기도는 저희가 더 셉니다.\" 골키퍼가 두 손을 모아 보입니다."
        },
        "riskLabel": "도박 (60%)",
        "successChance": 0.6,
        "failEffect": {
          "teamMoraleDelta": -1,
          "reactionText": "몇 명은 또 저쪽 경기 시간을 찾아봅니다. 신경이 더 쓰이는 눈치입니다."
        }
      }
    ]
  },
  {
    "id": "lr_team_07_fatigue_encouragement",
    "category": "locker_room",
    "targetScope": "team",
    "trigger": "fatigue_overload",
    "sceneIdOverride": "locker_home",
    "title": "난간을 잡고 내려온 선수들",
    "speakerLabel": "라커룸 · 주장",
    "prompt": "계단 내려올 때 다들 난간 잡는 거 보셨습니까? 저도 잡았습니다.",
    "choices": [
      {
        "id": "a",
        "label": "한 경기만 더 버티자",
        "toneTag": "호소",
        "quote": "\"봤어. 나도 무릎이 아파서 잡았다. 그런데 저쪽도 잡고 내려와. 한 경기만 더 버티자.\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "reactionText": "올라갈 땐 둘씩 어깨를 걸고 갑니다."
        },
        "riskLabel": "역효과 주의 (60%)",
        "successChance": 0.6,
        "failEffect": {
          "teamMoraleDelta": -1,
          "reactionText": "구석에서 낮은 목소리가 들립니다. \"지난번에도 한 경기만이라고 하셨는데.\""
        }
      },
      {
        "id": "b",
        "label": "60분만 뛰고 손 들어",
        "toneTag": "교대",
        "quote": "\"90분 아껴 뛰지 마. 60분에 다 쓰고 손 들어. 벤치에 뛰고 싶은 사람 줄 섰다.\"",
        "successEffect": {
          "starterMoraleDelta": 0,
          "benchMoraleDelta": 2,
          "reactionText": "벤치 선수들이 손목시계 알람을 60분에 맞춥니다."
        }
      },
      {
        "id": "c",
        "label": "마사지와 하루 휴식을 건다",
        "toneTag": "보상",
        "quote": "\"마사지사 두 명 더 불렀어. 내일 훈련은 없다. 다리부터 살려 놓고 {opponentName} 얘기하자.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "마사지 순서를 두고 가위바위보가 시작됐습니다. 주장이 꼴찌입니다."
        }
      }
    ]
  },
  {
    "id": "lr_team_08_comeback_celebration",
    "category": "locker_room",
    "targetScope": "team",
    "trigger": "comeback_win",
    "title": "두 번 찾아온 옆방",
    "speakerLabel": "라커룸 · 주장",
    "prompt": "(스피커를 어깨에 메고) 볼륨 더 올려도 됩니까? 옆방에서 벌써 두 번 찾아왔습니다!",
    "choices": [
      {
        "id": "a",
        "label": "같이 춤춘다",
        "toneTag": "축제",
        "quote": "\"세 번째 오면 내가 나갈게! 먼저 먹고도 아무도 고개 안 숙이더라. 오늘은 마음껏 틀어!\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "reactionText": "감독이 춤추는 걸 누가 찍어 뒀습니다. 지워 달라는 부탁은 거절당했습니다."
        }
      },
      {
        "id": "b",
        "label": "벤치에 박수를 청한다",
        "toneTag": "벤치 칭찬",
        "quote": "\"잠깐만 꺼 봐. 밖에서 90분 내내 소리 지른 사람들 있지? 조끼 입은 쪽, 일어나 봐. 박수.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "benchMoraleDelta": 2,
          "reactionText": "벤치 선수들이 등을 떠밀려 한가운데로 나옵니다. 인사를 세 번이나 시킵니다."
        }
      },
      {
        "id": "c",
        "label": "나 오래 살고 싶다",
        "toneTag": "엄살",
        "quote": "\"이긴 건 좋은데 다음엔 먼저 넣자. 나 오래 살고 싶다.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "선수들이 돌아가며 감독 맥박을 짚어 봅니다."
        },
        "riskLabel": "역효과 주의 (60%)",
        "successChance": 0.6,
        "failEffect": {
          "secondaryGroup": "DF_GK",
          "secondaryGroupDelta": -1,
          "reactionText": "첫 골을 내준 수비수들이 웃다가 맙니다."
        }
      }
    ]
  },
  {
    "id": "lr_team_09_midseason_team_dinner",
    "category": "locker_room",
    "targetScope": "team",
    "trigger": "any",
    "title": "돌아오는 길에도 끼리끼리",
    "speakerLabel": "원정에서 돌아오는 길 · 주장",
    "prompt": "원정 다녀오는 길인데 자리는 또 끼리끼리입니다. 고참 따로, 어린 선수 따로요. 한번 섞어 주시죠.",
    "choices": [
      {
        "id": "a",
        "label": "등번호 순으로 앉힌다",
        "toneTag": "자리 섞기",
        "quote": "\"지금부터 자리는 등번호 순이다. 나한테 서운한 것도 옆자리에 다 말해. 머리 스타일 얘기만 빼고.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "첫마디가 감독 머리 얘기였습니다. 고참과 막내가 같이 웃습니다."
        }
      },
      {
        "id": "b",
        "label": "제비를 뽑아 5대5를 한다",
        "toneTag": "미니 게임",
        "quote": "\"내일 제비뽑기로 섞어서 5대5 하자. 진 팀이 공 줍기야. 골키퍼도 앞에 서 봐.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "benchMoraleDelta": 1,
          "reactionText": "골키퍼가 바이시클 킥을 하다 엉덩방아를 찧었습니다. 그날 제일 큰 박수가 나왔습니다."
        }
      },
      {
        "id": "c",
        "label": "첫날 적은 목표를 묻는다",
        "toneTag": "목표",
        "quote": "\"시즌 첫날 벽에 뭐라고 썼는지 기억하는 사람? 그거 하려면 따로 앉아선 안 돼.\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "reactionText": "막내가 토씨 하나 안 틀리고 외웁니다. 고참 하나가 일어나 그 옆으로 옮겨 앉습니다."
        },
        "riskLabel": "역효과 주의 (55%)",
        "successChance": 0.55,
        "failEffect": {
          "teamMoraleDelta": -1,
          "reactionText": "이어폰을 도로 끼는 선수가 몇 있습니다. 돌아가는 길이 조용합니다."
        }
      }
    ]
  },
  {
    "id": "lr_team_10_underdog_trap_warning",
    "category": "locker_room",
    "targetScope": "team",
    "trigger": "any",
    "sceneIdOverride": "locker_prematch_tactics",
    "title": "벌써 잡아 둔 저녁 약속",
    "speakerLabel": "경기 직전 라커룸 · 주장",
    "prompt": "저쪽 순위 보고 다들 이긴 얼굴입니다. 저녁 약속까지 잡아 놓은 녀석도 있어요.",
    "choices": [
      {
        "id": "a",
        "label": "3-0이어도 뛰어",
        "toneTag": "기강",
        "quote": "\"3-0이어도 뛰어. 그게 저쪽에 예의야. 저녁 약속은 그다음에 가.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "secondaryGroup": "FW",
          "secondaryGroupDelta": 1,
          "reactionText": "공격수들이 휴대폰을 가방에 넣고 지퍼를 잠급니다."
        }
      },
      {
        "id": "b",
        "label": "15분 안에 넣자",
        "toneTag": "지시",
        "quote": "\"15분 안에 못 넣으면 저쪽은 열 명이 내려앉는다. 그럼 저녁이고 뭐고 없어. 시작하자마자 밀어.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "선수들이 몸 푸는 시간부터 당기자고 합니다."
        }
      },
      {
        "id": "c",
        "label": "무실점에 휴식을 건다",
        "toneTag": "내기",
        "quote": "\"이기는 건 기본이고, 골까지 안 먹으면 수비진은 내일 늦잠 자도 된다. 열 시까지.\"",
        "successEffect": {
          "secondaryGroup": "DF_GK",
          "secondaryGroupDelta": 2,
          "reactionText": "수비수들이 벌써 알람을 지웁니다."
        },
        "riskLabel": "도박 (55%)",
        "successChance": 0.55,
        "failEffect": {
          "secondaryGroup": "FW",
          "secondaryGroupDelta": -1,
          "reactionText": "\"저희는요?\" 공격수들이 입을 내밉니다."
        }
      }
    ]
  },
  {
    "id": "lr_pos_01_fw_xg_drought",
    "category": "locker_room",
    "targetScope": "position_group",
    "positionGroup": "FW",
    "trigger": "xg_underperform",
    "title": "자기 슛만 돌려 보는 공격수들",
    "speakerLabel": "영상 분석실 · 수석코치",
    "prompt": "찬스 수는 충분했습니다. 그런데 공격수들이 제 노트북으로 못 넣은 슛만 한 시간째 돌려 보고 있어요. 말릴까요?",
    "choices": [
      {
        "id": "a",
        "label": "그만 보게 한다",
        "toneTag": "위로",
        "quote": "\"그만 봐. 못 넣은 슛은 열 번 봐도 안 들어가. 거기까지 간 건 잘한 거야.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "공격수들이 배고프다는 걸 그제야 알았답니다. 다 같이 식당으로 갑니다."
        }
      },
      {
        "id": "b",
        "label": "한 박자 참는 걸 보여 준다",
        "toneTag": "교정",
        "quote": "\"여기서 때리지 말고 한 박자만 참아. 옆에 미드필더 들어오잖아. 내일 이것만 30분 하자.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "secondaryGroup": "MF",
          "secondaryGroupDelta": 1,
          "reactionText": "불려 온 미드필더들이 그 '옆'에 직접 서 봅니다."
        }
      },
      {
        "id": "c",
        "label": "밥상을 왜 엎어",
        "toneTag": "질책",
        "riskLabel": "하이리스크 (60%)",
        "successChance": 0.6,
        "quote": "\"뒤에서 죽어라 뺏어서 앞까지 갖다줬는데 그걸 엎어? 다음엔 눈 감고라도 차 넣어.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "공격수 하나가 이를 악뭅니다. \"두 골 넣겠습니다.\""
        },
        "failEffect": {
          "targetMoraleDelta": -2,
          "secondaryGroup": "DF_GK",
          "secondaryGroupDelta": 1,
          "reactionText": "공격수들은 입을 닫았습니다. 속이 시원한 건 수비수들뿐입니다."
        }
      }
    ]
  },
  {
    "id": "lr_pos_02_fw_selfish_play",
    "category": "locker_room",
    "targetScope": "position_group",
    "positionGroup": "FW",
    "trigger": "any",
    "title": "따지러 온 미드필더",
    "speakerLabel": "훈련장 · 수석코치",
    "prompt": "옆이 비어 있는데 혼자 때린 게 네 번입니다. 팔 벌리고 서 있던 미드필더가 방금 저한테 따지러 왔어요.",
    "choices": [
      {
        "id": "a",
        "label": "오늘은 어시스트만 센다",
        "toneTag": "협력",
        "quote": "\"빈 골대로 밀어 주는 패스가 제일 멋있어. 오늘은 골 말고 어시스트만 센다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "공격수들이 서로 양보하다 슛을 아무도 못 합니다. 그래도 다들 웃습니다."
        }
      },
      {
        "id": "b",
        "label": "욕심내도 돼",
        "toneTag": "본능 존중",
        "quote": "\"공격수가 욕심이 없으면 그게 더 문제지. 각 나오면 때려. 옆이 텅 비었을 때만 줘라.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "공격수들이 \"봤지?\" 하는 얼굴로 미드필더를 쳐다봅니다."
        }
      },
      {
        "id": "c",
        "label": "혼자 날리면 교체",
        "toneTag": "경고",
        "riskLabel": "하이리스크 (55%)",
        "successChance": 0.55,
        "quote": "\"빈 사람 두고 혼자 때려서 날리면 바로 교체다. 이름 안 가린다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "teamMoraleDelta": 1,
          "reactionText": "연습 경기에서 패스가 열 번 넘게 이어지고 골이 들어갑니다."
        },
        "failEffect": {
          "targetMoraleDelta": -2,
          "reactionText": "공격수들이 슛할 자리에서도 벤치 쪽을 한 번씩 봅니다."
        }
      }
    ]
  },
  {
    "id": "lr_pos_03_fw_counter_plan",
    "category": "locker_room",
    "targetScope": "position_group",
    "positionGroup": "FW",
    "trigger": "big_match",
    "title": "높이 올라오는 수비 라인",
    "speakerLabel": "전술 미팅 · 수석코치",
    "prompt": "{opponentName}은(는) 수비 라인을 바짝 올리고 나올 것 같습니다. 공격수들이 모여 있는데, 뭐부터 말할까요?",
    "choices": [
      {
        "id": "a",
        "label": "뒤로 뛰어",
        "toneTag": "침투",
        "quote": "\"저 뒤가 텅 비어. 공 나가는 순간 그냥 뛰어. 오프사이드 몇 번 걸려도 괜찮아.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "공격수들이 복도에서 육상 선수처럼 출발 자세를 잡아 봅니다."
        }
      },
      {
        "id": "b",
        "label": "같이 덮쳐",
        "toneTag": "압박",
        "quote": "\"저쪽이 뒤에서 공 돌릴 때 같이 덮쳐. 하나만 뺏으면 골키퍼하고 1대1이야.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "secondaryGroup": "MF",
          "secondaryGroupDelta": 1,
          "reactionText": "공격수와 미드필더가 탁자 위 종이컵을 옮기며 누가 어디를 막을지 정합니다."
        }
      },
      {
        "id": "c",
        "label": "기회는 두 번",
        "toneTag": "집중",
        "quote": "\"이런 경기엔 기회가 두 번 온다. 세 번째는 없어. 그 두 번만 생각해.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "공격수 하나가 손등에 '2'라고 적습니다."
        },
        "riskLabel": "역효과 주의 (55%)",
        "successChance": 0.55,
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "\"하나 놓치면요?\" 아무도 대답을 못 합니다."
        }
      }
    ]
  },
  {
    "id": "lr_pos_04_fw_finishing_party",
    "category": "locker_room",
    "targetScope": "position_group",
    "positionGroup": "FW",
    "trigger": "big_win",
    "title": "샤워실까지 간 세리머니",
    "speakerLabel": "라커룸 · 수석코치",
    "prompt": "공격수들이 아직도 골 세리머니를 하고 있습니다. 방금은 샤워실 바닥에서 무릎으로 미끄러졌어요.",
    "choices": [
      {
        "id": "a",
        "label": "그 감각, 씻지 마",
        "toneTag": "칭찬",
        "quote": "\"내가 저쪽 수비수였으면 오늘 잠 못 잔다. 그 감각, 씻어 내지 마.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "공격수 둘이 정말로 샤워를 안 하겠다고 버팁니다."
        }
      },
      {
        "id": "b",
        "label": "다음 경기 세 골에 휴가를 건다",
        "toneTag": "내기",
        "quote": "\"다음 경기에도 너희끼리 세 골 넣으면 하루 휴가다. 하나도 못 넣으면 라커룸 청소.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "공격수들이 휴가 갈 곳을 고르면서 골 넣을 순서까지 정합니다."
        },
        "riskLabel": "도박 (60%)",
        "successChance": 0.6,
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "\"패스하면 걔만 좋은 거 아냐?\" 공격수끼리 슬슬 눈치를 봅니다."
        }
      },
      {
        "id": "c",
        "label": "패스한 사람부터 챙겨",
        "toneTag": "공 나누기",
        "quote": "\"샤워실에서 그만 미끄러지고 미드필더들한테 가 봐. 고맙다고 해야 다음에도 공이 온다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "secondaryGroup": "MF",
          "secondaryGroupDelta": 2,
          "reactionText": "공격수들이 미드필더들 앞에 한 줄로 섭니다. 미드필더들은 못 이기는 척 악수를 받아 줍니다."
        }
      }
    ]
  },
  {
    "id": "lr_pos_05_mf_possession_war",
    "category": "locker_room",
    "targetScope": "position_group",
    "positionGroup": "MF",
    "trigger": "big_match",
    "title": "보드 앞의 침묵",
    "speakerLabel": "전술 미팅 · 수석코치",
    "prompt": "{opponentName} 미드필더들은 공을 잘 안 놓습니다. 우리 애들은 보드 앞에서 10분째 말이 없고요.",
    "choices": [
      {
        "id": "a",
        "label": "고개 두 번 돌려",
        "toneTag": "기본기",
        "quote": "\"공 받기 전에 고개 두 번 돌려. 그거 하나만 지키면 저쪽은 계속 반 발 늦는다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "미드필더들이 저녁을 먹으면서도 고개를 두 번씩 돌립니다."
        }
      },
      {
        "id": "b",
        "label": "신문 얘기를 꺼낸다",
        "toneTag": "자극",
        "quote": "\"신문엔 저쪽 중원이 한 수 위라던데. 읽고 기분 좋았던 사람?\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "손드는 사람이 없습니다. 의자들이 한꺼번에 뒤로 밀립니다."
        },
        "riskLabel": "도박 (60%)",
        "successChance": 0.6,
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "그 신문을 찾아 읽은 선수들이 더 조용해졌습니다."
        }
      },
      {
        "id": "c",
        "label": "끊겨도 괜찮아",
        "toneTag": "모험",
        "quote": "\"뒤로만 돌리지 마. 앞으로 찌르다 끊긴 건 내가 뭐라고 안 한다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "\"몇 번까지요?\" 미드필더 하나가 묻고, 처음으로 웃음이 나옵니다."
        }
      }
    ]
  },
  {
    "id": "lr_pos_06_mf_transition_warning",
    "category": "locker_room",
    "targetScope": "position_group",
    "positionGroup": "MF",
    "trigger": "conceded_many",
    "title": "돌아오는 데 7초",
    "speakerLabel": "영상 분석실 · 수석코치",
    "prompt": "공을 뺏기고 우리 미드필더들이 돌아오는 데 7초가 걸렸습니다. 그 7초면 저쪽은 우리 골대 앞이고요.",
    "choices": [
      {
        "id": "a",
        "label": "5초만 붙어 줘",
        "toneTag": "기준",
        "quote": "\"뺏긴 자리에서 5초만 붙어 줘. 그 5초면 뒤에서 줄 맞출 수 있어.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "secondaryGroup": "DF_GK",
          "secondaryGroupDelta": 1,
          "reactionText": "훈련 내내 수비수들이 뒤에서 \"하나, 둘\" 하고 크게 세 줍니다."
        }
      },
      {
        "id": "b",
        "label": "덜 뛰는 법을 알려 준다",
        "toneTag": "격려",
        "quote": "\"제일 많이 뛰는 자리인 거 알아. 더 뛰라는 게 아니야. 5미터만 좁게 서면 덜 뛰고도 막아.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "\"덜 뛴다고요?\" 물을 마시던 미드필더가 돌아봅니다."
        }
      },
      {
        "id": "c",
        "label": "내려올 땐 걷더라",
        "toneTag": "호통",
        "riskLabel": "하이리스크 (55%)",
        "successChance": 0.55,
        "quote": "\"올라갈 땐 전력 질주더니 내려올 땐 걸어오더라. 뒤에 있는 애들은 무슨 죄야?\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "secondaryGroup": "DF_GK",
          "secondaryGroupDelta": 1,
          "reactionText": "다음 훈련에서 미드필더들이 수비수보다 먼저 내려와 있습니다."
        },
        "failEffect": {
          "targetMoraleDelta": -2,
          "reactionText": "\"저희도 뛰었는데요.\" 한 명이 말하고, 나머지는 물병 뚜껑만 돌립니다."
        }
      }
    ]
  },
  {
    "id": "lr_pos_07_mf_tempo_control",
    "category": "locker_room",
    "targetScope": "position_group",
    "positionGroup": "MF",
    "trigger": "any",
    "title": "20분째 결론이 안 난다",
    "speakerLabel": "훈련장 · 수석코치",
    "prompt": "이기고 있을 때 언제 늦출지, 미드필더마다 말이 다릅니다. 저러고 20분째예요. 정해 주시죠.",
    "choices": [
      {
        "id": "a",
        "label": "너희가 정해",
        "toneTag": "위임",
        "quote": "\"벤치에서 소리쳐 봐야 안 들리잖아. 너희가 정해. 정한 대로 간다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "미드필더들이 20분을 더 얘기하고 하나로 정해 왔습니다."
        }
      },
      {
        "id": "b",
        "label": "직접 술래를 한다",
        "toneTag": "놀이",
        "quote": "\"말로 하지 말고 공으로 하자. 내가 술래 할게. 스무 번 돌리면 너희 말대로 한다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "감독이 3분 만에 잔디에 드러누웠습니다. 미드필더들은 약속부터 받아 냅니다."
        }
      },
      {
        "id": "c",
        "label": "비면 때려",
        "toneTag": "모험",
        "quote": "\"늦출 생각만 해? 앞이 비면 그냥 때려. 골키퍼도 한번 놀라게 해 줘야지.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "secondaryGroup": "FW",
          "secondaryGroupDelta": 1,
          "reactionText": "미드필더들이 때리고, 공격수들은 튀어나온 공을 주우러 뜁니다."
        },
        "riskLabel": "도박 (55%)",
        "successChance": 0.55,
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "늦추자는 쪽과 때리자는 쪽으로 또 갈렸습니다."
        }
      }
    ]
  },
  {
    "id": "lr_pos_08_mf_cup_battle",
    "category": "locker_room",
    "targetScope": "position_group",
    "positionGroup": "MF",
    "trigger": "cup_or_ucl",
    "title": "터널에 선 미드필더들",
    "speakerLabel": "입장 터널 · 수석코치",
    "prompt": "이런 경기는 튕겨 나온 공이 결정합니다. 미드필더들이 벌써 발뒤꿈치를 들고 있네요.",
    "choices": [
      {
        "id": "a",
        "label": "반 발 먼저",
        "toneTag": "투지",
        "quote": "\"떨어지는 공은 다 우리 거다. 반 발 먼저 가. 부딪히면 사과는 나중에 해.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "미드필더들이 서로 어깨를 한 번씩 부딪칩니다."
        },
        "riskLabel": "도박 (60%)",
        "successChance": 0.6,
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "한 명이 정강이보호대를 고쳐 끼웁니다. 벌써 부딪힌 얼굴입니다."
        }
      },
      {
        "id": "b",
        "label": "같이 뛰지 마",
        "toneTag": "노련함",
        "quote": "\"처음 15분은 저쪽이 미친 듯이 뛸 거야. 같이 뛰지 마. 공만 돌려. 먼저 지치는 건 저쪽이다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "들고 있던 발뒤꿈치가 하나씩 내려옵니다."
        }
      },
      {
        "id": "c",
        "label": "신문엔 안 나와도 안다",
        "toneTag": "인정",
        "quote": "\"내일 신문엔 골 넣은 애 사진이 나오겠지. 그 공이 어디서 왔는지는 여기 있는 사람이 다 안다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "teamMoraleDelta": 1,
          "reactionText": "앞줄에 선 공격수가 뒤돌아 엄지를 듭니다."
        }
      }
    ]
  },
  {
    "id": "lr_pos_09_df_clean_sheet_reward",
    "category": "locker_room",
    "targetScope": "position_group",
    "positionGroup": "DF_GK",
    "trigger": "clean_sheet_streak",
    "title": "문에 그은 작대기",
    "speakerLabel": "라커룸 · 수석코치",
    "prompt": "{streak}경기째 안 먹었습니다. 수비수들이 라커룸 문에 작대기를 하나씩 긋고 있어요. 지우지 말랍니다.",
    "choices": [
      {
        "id": "a",
        "label": "작대기마다 고기를 산다",
        "toneTag": "포상",
        "quote": "\"작대기 하나에 고기 1인분씩. 메뉴는 수비수들이 골라. 공격수는 먹기만 해.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "수비수들이 제일 비싼 집을 골랐습니다. 공격수들은 군말이 없습니다."
        }
      },
      {
        "id": "b",
        "label": "작대기는 90분 끝나고",
        "toneTag": "경계",
        "quote": "\"89분 잘하고 1분 때문에 욕먹는 자리잖아. 다음 작대기는 휘슬 울리고 긋자.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "펜은 골키퍼가 맡았습니다. 휘슬이 울리기 전엔 안 빌려준답니다."
        },
        "riskLabel": "역효과 주의 (55%)",
        "successChance": 0.55,
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "골키퍼가 펜을 서랍에 넣어 버립니다. 문 앞에 서는 사람이 없습니다."
        }
      },
      {
        "id": "c",
        "label": "골키퍼를 놀린다",
        "toneTag": "놀리기",
        "quote": "\"골키퍼가 하품하는 거 봤어. 심심하면 의자 하나 놔 줄까?\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "다음 날 골대 옆에 정말 낚시 의자가 놓였습니다. 골키퍼가 앉아 봅니다."
        }
      }
    ]
  },
  {
    "id": "lr_pos_10_df_conceded_fix",
    "category": "locker_room",
    "targetScope": "position_group",
    "positionGroup": "DF_GK",
    "trigger": "conceded_many",
    "sceneIdOverride": "locker_home",
    "title": "10분째 사과 중",
    "speakerLabel": "라커룸 · 수석코치",
    "prompt": "수비수들이 서로 자기 잘못이랍니다. 골키퍼까지 끼어서 10분째 사과만 하고 있어요.",
    "choices": [
      {
        "id": "a",
        "label": "목소리가 작았어",
        "toneTag": "소통",
        "quote": "\"사과 그만. 오늘은 목소리가 작았던 거야. 다음엔 '내가 본다' 하고 목 쉴 때까지 질러.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "라커룸이 시끄러워집니다. \"내가 본다!\" \"아냐, 내가 본다!\""
        }
      },
      {
        "id": "b",
        "label": "사과는 나한테 해",
        "toneTag": "호통",
        "riskLabel": "하이리스크 (55%)",
        "successChance": 0.55,
        "quote": "\"사과는 나한테 해. 공격수한테 길을 비켜 줬잖아. 또 그러면 뒤에 있는 사람 다 바꾼다.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "사과가 뚝 그쳤습니다. 수비수들이 조끼를 챙겨 밖으로 나갑니다."
        },
        "failEffect": {
          "targetMoraleDelta": -2,
          "reactionText": "골키퍼가 장갑을 벗다 말고 그대로 앉아 있습니다."
        }
      },
      {
        "id": "c",
        "label": "다음에도 너희야",
        "toneTag": "믿음",
        "quote": "\"한 경기 많이 먹었다고 못하는 수비가 되는 건 아니야. 다음에도 너희가 막아.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "\"또 저희요?\" 골키퍼가 되묻습니다. 그날 처음 웃는 얼굴이었습니다."
        }
      }
    ]
  },
  {
    "id": "lr_pos_11_df_high_line_courage",
    "category": "locker_room",
    "targetScope": "position_group",
    "positionGroup": "DF_GK",
    "trigger": "any",
    "title": "비 오는 밤의 짧은 패스",
    "speakerLabel": "비 오는 훈련장 · 수석코치",
    "prompt": "공이 물에 자꾸 서는데도 수비수들이 뒤에서 짧게 풀어 나오는 연습만 합니다. 저러다 경기에서 뺏기면요?",
    "choices": [
      {
        "id": "a",
        "label": "뺏기면 내 탓이라고 해",
        "toneTag": "책임",
        "quote": "\"뺏겨서 먹으면 내 탓이라고 해. 겁나서 차 버리는 것보단 낫다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "빗속에서 패스가 다섯 번, 여섯 번 이어집니다. 골키퍼가 큰 소리로 셉니다."
        }
      },
      {
        "id": "b",
        "label": "관중석으로 차",
        "toneTag": "실리",
        "quote": "\"위험하면 관중석으로 차. 멋있게 하다 먹는 것보다 백배 낫다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "첫 공이 조명탑 너머로 사라집니다. \"이 정도면 됩니까?\""
        }
      },
      {
        "id": "c",
        "label": "헤더 골에 청소 면제를 건다",
        "toneTag": "보상",
        "quote": "\"코너킥 때 올라가서 머리로 하나 넣어 봐. 넣는 사람은 한 달 동안 청소 면제다.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "센터백들이 빗속에서 제자리 점프를 합니다."
        },
        "riskLabel": "도박 (60%)",
        "successChance": 0.6,
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "다들 올라간 자리에 골키퍼 혼자 비를 맞고 섰습니다. 두 팔을 벌려 보입니다."
        }
      }
    ]
  },
  {
    "id": "lr_pos_12_df_star_striker_lockdown",
    "category": "locker_room",
    "targetScope": "position_group",
    "positionGroup": "DF_GK",
    "trigger": "big_match",
    "title": "꿈에 나온 공격수",
    "speakerLabel": "전술 미팅 · 수석코치",
    "prompt": "수비수들이 {opponentName} 공격수 영상만 두 시간 봤습니다. 한 명은 어젯밤 꿈에도 나왔답니다.",
    "choices": [
      {
        "id": "a",
        "label": "이름 한 줄도 못 나오게",
        "toneTag": "승부욕",
        "quote": "\"신문이 전부 저쪽 공격수 얘기야. 경기 다음 날엔 걔들 이름이 한 줄도 없게 해 봐.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "수비수들이 그 신문을 바닥에 깔고 앉습니다."
        },
        "riskLabel": "도박 (60%)",
        "successChance": 0.6,
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "영상을 한 번 더 보자는 사람이 없습니다."
        }
      },
      {
        "id": "b",
        "label": "뚫리면 옆에서 붙어",
        "toneTag": "협력",
        "quote": "\"혼자 막으려고 하지 마. 한 명이 뚫리면 옆에서 붙는다. 그게 다야.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "수비수들이 옆 사람 어깨에 손을 얹고 좌우로 움직여 봅니다."
        }
      },
      {
        "id": "c",
        "label": "뒤에 골키퍼 있잖아",
        "toneTag": "골키퍼 신뢰",
        "quote": "\"하나 뚫려도 뒤에 골키퍼 있잖아. 장갑 낀 사람 놔두고 뭘 걱정해.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "골키퍼가 장갑을 맞부딪칩니다. \"하나까지는요. 두 개는 안 됩니다.\""
        }
      }
    ]
  },
  {
    "id": "lr_plr_01_injury_cover_encourage",
    "category": "locker_room",
    "targetScope": "player",
    "trigger": "player_injury_cover",
    "sceneIdOverride": "locker_home",
    "title": "잠을 설친 {playerName}",
    "speakerLabel": "라커룸 · {playerName}",
    "prompt": "다친 자리에 제가 들어갈 수도 있다고 들었습니다. 어젯밤에 잠을 좀 설쳤어요.",
    "choices": [
      {
        "id": "a",
        "label": "땜빵 아니야",
        "toneTag": "신뢰",
        "quote": "\"땜빵 아니야. 훈련장에서 하는 걸 보고 떠올린 이름이야. 불리면 네 거 해.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "그날 훈련에서 {playerName}이(가) 물 마시는 시간에도 공을 찹니다."
        }
      },
      {
        "id": "b",
        "label": "내 얼굴이 더 웃겨",
        "toneTag": "농담",
        "quote": "\"실수해도 돼. 카메라는 어차피 벤치에서 소리 지르는 내 얼굴만 찍어. 그게 더 웃기거든.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "teamMoraleDelta": 1,
          "reactionText": "{playerName}이(가) 그 얼굴을 흉내 냅니다. 너무 똑같아서 옆 선수들이 쓰러졌습니다."
        }
      },
      {
        "id": "c",
        "label": "안 비켜 줘도 돼",
        "toneTag": "자극",
        "riskLabel": "하이리스크 (70%)",
        "successChance": 0.7,
        "quote": "\"기회는 이런 식으로 와. {opponentName}전에서 잘하면, 자리 주인이 돌아와도 안 비켜 줘도 돼.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "{playerName}이(가) 짧게 답합니다. \"안 비키겠습니다.\""
        },
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "{playerName}이(가) 대답 대신 침을 삼킵니다."
        }
      }
    ]
  },
  {
    "id": "lr_plr_02_poor_rating_hairdryer",
    "category": "locker_room",
    "targetScope": "player",
    "trigger": "player_poor_rating",
    "title": "제 평점을 본 {playerName}",
    "speakerLabel": "라커룸 · {playerName}",
    "prompt": "제 평점 봤습니다. 팬들이 뭐라고 하는지도요. 드릴 말씀이 없습니다.",
    "choices": [
      {
        "id": "a",
        "label": "정신 차리라고 한다",
        "toneTag": "호통",
        "riskLabel": "하이리스크 하이리턴 (55%)",
        "successChance": 0.55,
        "quote": "\"고개 들어. 오늘 산책하러 나왔어? 또 이러면 벤치에도 네 자리 없다.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "{playerName}이(가) 씻지도 않고 훈련장으로 갑니다. \"한 시간만 더 하겠습니다.\""
        },
        "failEffect": {
          "targetMoraleDelta": -2,
          "reactionText": "{playerName}이(가) 이튿날 훈련장에서 눈을 피합니다."
        }
      },
      {
        "id": "b",
        "label": "두 장면만 같이 본다",
        "toneTag": "교정",
        "quote": "\"못한 건 너도 알고 나도 알아. 영상에서 두 장면만 같이 보자. 그다음엔 잊어.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "두 장면을 보는 데 4분 걸렸습니다. {playerName}이(가) 먼저 노트북을 덮습니다."
        }
      },
      {
        "id": "c",
        "label": "상대랑 친해졌더라",
        "toneTag": "뼈 있는 농담",
        "quote": "\"상대 팀이랑 친해졌더라? 공을 그렇게 곱게 주면 어떡해. 다음엔 좀 못되게 굴어.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "teamMoraleDelta": 1,
          "reactionText": "{playerName}이(가) 이튿날 태클을 못되게 합니다. 당한 선수들만 억울합니다."
        }
      }
    ]
  },
  {
    "id": "lr_plr_03_goal_drought_talk",
    "category": "locker_room",
    "targetScope": "player",
    "trigger": "player_goal_drought",
    "title": "마흔 번째 슛",
    "speakerLabel": "비 오는 훈련장 · {playerName}",
    "prompt": "비 맞아도 괜찮습니다. 하나만 들어가면 갈게요. 벌써 마흔 개째인데, 그 하나가 안 들어가네요.",
    "choices": [
      {
        "id": "a",
        "label": "그만 차고 이리 와",
        "toneTag": "달래기",
        "quote": "\"그만 차고 이리 와. 경기 날엔 네가 제일 좋아하는 자리에서 딱 한 번만 차. 그걸로 충분해.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "{playerName}이(가) 공을 옆구리에 끼고 걸어 나옵니다. 올라가 있던 어깨가 내려갔습니다."
        }
      },
      {
        "id": "b",
        "label": "넣으라고 있는 선수잖아",
        "toneTag": "자극",
        "riskLabel": "하이리스크 (60%)",
        "successChance": 0.6,
        "quote": "\"불쌍한 얼굴 하지 마. 넌 넣으라고 있는 선수야. {opponentName}전에서 넣어.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "마흔한 번째 슛이 그물을 때립니다. \"경기 날도 이렇게 찹니다.\""
        },
        "failEffect": {
          "targetMoraleDelta": -2,
          "reactionText": "{playerName}이(가) 대답 없이 공을 또 놓습니다. 또 빗나갑니다."
        }
      },
      {
        "id": "c",
        "label": "직접 골키퍼를 한다",
        "toneTag": "내기",
        "quote": "(장갑을 끼며) \"빈 골대에 차니까 재미없지. 나한테 세 골 넣으면 퇴근이다.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "감독이 진흙탕에 세 번 몸을 던져 세 골을 먹었습니다. {playerName}이(가) 배를 잡고 웃습니다."
        }
      }
    ]
  },
  {
    "id": "lr_plr_04_mom_celebration",
    "category": "locker_room",
    "targetScope": "player",
    "trigger": "player_mom_or_hattrick",
    "title": "물 담긴 트로피",
    "speakerLabel": "라커룸 · {playerName}",
    "prompt": "이 트로피 어디다 둬야 합니까? 다들 여기다 자꾸 물을 담습니다.",
    "choices": [
      {
        "id": "a",
        "label": "베고 자",
        "toneTag": "칭찬",
        "quote": "\"오늘은 네 마음대로 해. 그만큼 뛰었어. 집에 가서 베고 자.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "이튿날 {playerName}의 목에 담이 왔습니다. 트로피 탓이랍니다."
        }
      },
      {
        "id": "b",
        "label": "뭘 먹었는지 묻는다",
        "toneTag": "놀리기",
        "quote": "\"오늘 뭐 먹고 나왔냐? 내일부터 다 같이 그거 먹자. 덕분에 나도 명장 소리 듣겠다.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "teamMoraleDelta": 1,
          "reactionText": "이튿날 식당 줄에서 다들 묻습니다. \"{playerName} 먹던 거 어디 있어요?\""
        }
      },
      {
        "id": "c",
        "label": "다음에도 들고 와",
        "toneTag": "기대",
        "quote": "\"잘했다. 그런데 한 번 잘하는 선수는 많아. {opponentName}전에도 그거 들고 들어와.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "{playerName}이(가) 트로피를 라커 맨 위에 올리고 옆자리를 비워 둡니다."
        },
        "riskLabel": "역효과 주의 (55%)",
        "successChance": 0.55,
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "{playerName}이(가) 웃다 말고 트로피를 가방에 넣습니다."
        }
      }
    ]
  },
  {
    "id": "lr_plr_05_bench_unhappy_talk",
    "category": "locker_room",
    "targetScope": "player",
    "trigger": "player_bench_unhappy",
    "targetPositions": ["DF", "MF", "FW"],
    "title": "감독실에 온 {playerName}",
    "speakerLabel": "감독실 · {playerName}",
    "prompt": "오늘도 몸만 풀다 들어왔습니다. 아픈 데도 없습니다. 제가 뭐가 부족한 겁니까?",
    "choices": [
      {
        "id": "a",
        "label": "아껴 뒀다고 설명한다",
        "toneTag": "설명",
        "quote": "\"부족해서 뺀 거 아니야. 일정이 몰려 있어서 아껴 뒀다. 곧 선발로 나가. 네가 제일 먼저 알게 해 줄게.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "{playerName}이(가) 한참 만에 답합니다. \"기다리고 있겠습니다.\""
        }
      },
      {
        "id": "b",
        "label": "65분을 맡긴다",
        "toneTag": "역할",
        "quote": "\"저쪽 다리 풀렸을 때 네가 들어가면 제일 무서워. 65분에 들어가서 경기 끝내는 사람, 그거 해 줘.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "{playerName}이(가) 묻습니다. \"60분은 안 됩니까?\""
        }
      },
      {
        "id": "c",
        "label": "답은 훈련장에 있어",
        "toneTag": "원칙",
        "riskLabel": "하이리스크 (50%)",
        "successChance": 0.5,
        "quote": "\"답은 훈련장에 있어. 내 방 문 말고 주전 자리를 두드려.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "이튿날 연습 경기에서 {playerName}이(가) 제일 세게 부딪힙니다."
        },
        "failEffect": {
          "targetMoraleDelta": -2,
          "reactionText": "\"알겠습니다.\" 이튿날 {playerName}이(가) 인사만 하고 지나갑니다."
        }
      }
    ]
  },
  {
    "id": "lr_plr_06_ace_big_match_talk",
    "category": "locker_room",
    "targetScope": "player",
    "trigger": "player_big_game_ace",
    "targetPositions": ["FW", "MF"],
    "title": "열 번째 듣는 노래",
    "speakerLabel": "입장 터널 · {playerName}",
    "prompt": "(헤드폰을 벗으며) 부르셨어요? 같은 노래를 열 번째 듣고 있었습니다. 이러면 좀 덜 떨리거든요.",
    "choices": [
      {
        "id": "a",
        "label": "저쪽이 더 떨어",
        "toneTag": "에이스 대우",
        "quote": "\"떨어도 돼. 저쪽은 지금 네 얘기 하면서 떨고 있어. 첫 터치에 누가 주인인지 보여 줘.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "{playerName}이(가) 헤드폰을 감독 목에 걸어 주고 나갑니다."
        },
        "riskLabel": "도박 (65%)",
        "successChance": 0.65,
        "failEffect": {
          "targetMoraleDelta": -2,
          "reactionText": "{playerName}이(가) 헤드폰을 도로 씁니다. 열한 번째입니다."
        }
      },
      {
        "id": "b",
        "label": "혼자 하지 마",
        "toneTag": "부담 덜기",
        "quote": "\"혼자 다 하려고 하지 마. 너한테 둘이 붙으면 옆에 줘. 그럼 옆에서 끝내.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "teamMoraleDelta": 1,
          "reactionText": "{playerName}이(가) 옆 선수에게 헤드폰을 씌워 줍니다. 노래가 별로라며 둘이 웃습니다."
        }
      },
      {
        "id": "c",
        "label": "세리머니를 묻는다",
        "toneTag": "농담",
        "quote": "\"이기면 뭐 할지는 정했어? 또 손만 흔들면 벌금이다.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "{playerName}이(가) 씩 웃습니다. \"벤치로 뛰어갈 테니까 피하지 마세요.\""
        }
      }
    ]
  },
  {
    "id": "lr_plr_07_injury_return_welcome",
    "category": "locker_room",
    "targetScope": "player",
    "trigger": "player_returning_injury",
    "sceneIdOverride": "locker_home",
    "title": "빳빳한 유니폼",
    "speakerLabel": "라커룸 · {playerName}",
    "prompt": "유니폼이 원래 이렇게 빳빳했나요? 오랜만에 입으니까 제 옷 같지가 않습니다.",
    "choices": [
      {
        "id": "a",
        "label": "이상하면 손 들어",
        "toneTag": "배려",
        "quote": "\"돌아와서 좋다. 첫날부터 전력으로 뛰지 마. 조금이라도 이상하면 손 들어. 창피한 거 아니야.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "{playerName}이(가) 한 손을 번쩍 들어 보입니다. \"연습입니다.\""
        }
      },
      {
        "id": "b",
        "label": "다 같이 맞아 준다",
        "toneTag": "환영",
        "quote": "\"내일 라커룸 문 천천히 열어. 다들 너 맞으려고 물병 들고 서 있다.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "teamMoraleDelta": 1,
          "reactionText": "박수가 먼저 나오고 물세례가 뒤따랐습니다. 빳빳하던 유니폼이 흠뻑 젖었습니다."
        }
      },
      {
        "id": "c",
        "label": "이자까지 받는다",
        "toneTag": "놀리기",
        "quote": "\"의무실 밥이 그렇게 맛있었어? 못 뛴 만큼 이자 쳐서 받을 거야.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "\"두 배로 갚겠습니다.\" {playerName}이(가) 소매를 걷어 올립니다."
        },
        "riskLabel": "역효과 주의 (55%)",
        "successChance": 0.55,
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "{playerName}이(가) 웃으면서도 다쳤던 곳을 한 번 만져 봅니다."
        }
      }
    ]
  },
  {
    "id": "lr_plr_08_fatigue_overwork_care",
    "category": "locker_room",
    "targetScope": "player",
    "trigger": "fatigue_overload",
    "title": "시원해서 얹은 얼음",
    "speakerLabel": "의무실 · {playerName}",
    "prompt": "다음 경기도 뛸 수 있습니다. 무릎에 얼음은 그냥… 시원해서 얹은 겁니다.",
    "choices": [
      {
        "id": "a",
        "label": "쉬는 날은 내가 정해",
        "toneTag": "관리",
        "quote": "\"시원한 거 알겠고, 쉬는 날은 내가 정한다. 다음 달에도 뛰어야지. 고맙다.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "{playerName}이(가) 얼음을 내려놓으려다 눈치를 보고 다시 얹습니다."
        }
      },
      {
        "id": "b",
        "label": "네가 기준이야",
        "toneTag": "치켜세우기",
        "quote": "\"다들 힘들다고 할 때 뛰겠다는 사람은 너뿐이야. 이 라커룸 기준이 너다. 한 번만 더 부탁한다.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "teamMoraleDelta": 1,
          "reactionText": "옆 침대에 누워 있던 선수도 슬그머니 일어나 앉습니다."
        },
        "riskLabel": "역효과 주의 (55%)",
        "successChance": 0.55,
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "\"…네.\" 대답이 한 박자 늦었습니다."
        }
      },
      {
        "id": "c",
        "label": "집에 보낸다",
        "toneTag": "귀가 명령",
        "quote": "\"몰래 배터리 갈아 끼우고 다니지? 오늘은 끄고 집에 가. 열 시간 자.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "밤 아홉 시, {playerName}에게서 문자가 왔습니다. '자고 있습니다.'"
        }
      }
    ]
  },
  {
    "id": "lr_plr_09_training_lazy_warning",
    "category": "locker_room",
    "targetScope": "player",
    "trigger": "any",
    "targetPositions": ["DF", "MF", "FW"],
    "title": "잔디 탓",
    "speakerLabel": "훈련장 · {playerName}",
    "prompt": "저 찾으셨다고 들었습니다. 아까 그 패스는… 발에 뭐가 걸렸습니다. 아마 잔디가요.",
    "choices": [
      {
        "id": "a",
        "label": "내일도 그러면 조끼 벗어",
        "toneTag": "호통",
        "riskLabel": "하이리스크 (60%)",
        "successChance": 0.6,
        "quote": "\"그다음에 걸어 다닌 것도 잔디가 시켰어? 내일도 그러면 조끼 벗고 들어가.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "{playerName}이(가) 조끼를 고쳐 입고 맨 앞에서 뜁니다."
        },
        "failEffect": {
          "targetMoraleDelta": -2,
          "reactionText": "{playerName}이(가) 남은 훈련 내내 이쪽을 안 봅니다."
        }
      },
      {
        "id": "b",
        "label": "무슨 일 있냐고 묻는다",
        "toneTag": "안부",
        "quote": "\"오늘 너답지 않아서 그래. 어디 안 좋아? 집에 무슨 일 있어?\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "{playerName}이(가) 머뭇거리다 얘기를 꺼냅니다. 10분 뒤, 훈련장으로 다시 뛰어갑니다."
        }
      },
      {
        "id": "c",
        "label": "잔디한테 물어봤다",
        "toneTag": "놀리기",
        "quote": "\"잔디한테 물어봤는데 자기는 아니래. 내일은 축구화 끈부터 묶고 와.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "이튿날 {playerName}의 라커에 '잔디 무죄'라고 적힌 종이가 붙어 있습니다."
        }
      }
    ]
  },
  {
    "id": "lr_plr_10_clutch_mistake_console",
    "category": "locker_room",
    "targetScope": "player",
    "trigger": "lose_streak",
    "variants": [
      {
        "id": "striker",
        "title": "그것만 넣었어도",
        "prompt": "제가 그 찬스만 넣었어도 안 졌습니다. 동료들 얼굴을 못 보겠어요."
      }
    ],
    "title": "그 공만 안 놓쳤어도",
    "speakerLabel": "라커룸 · {playerName}",
    "prompt": "제가 그 공만 안 놓쳤어도 안 졌습니다. 동료들 얼굴을 못 보겠어요.",
    "choices": [
      {
        "id": "a",
        "label": "다음에도 뛰어",
        "toneTag": "위로",
        "quote": "\"실수 안 하는 방법이 하나 있어. 안 뛰는 거. 넌 뛰었잖아. 다음에도 뛰어.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "{playerName}이(가) 한참 만에 묻습니다. \"또 실수하면요?\" \"또 뛰어.\""
        }
      },
      {
        "id": "b",
        "label": "사과는 운동장에서",
        "toneTag": "채찍",
        "riskLabel": "하이리스크 (60%)",
        "successChance": 0.6,
        "quote": "\"미안하면 그만 사과하고 뛰어. 선수는 운동장에서 사과하는 거야.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "이튿날 {playerName}이(가) 훈련장 문을 제일 먼저 엽니다."
        },
        "failEffect": {
          "targetMoraleDelta": -2,
          "reactionText": "{playerName}이(가) 훈련 내내 공을 피해 다닙니다."
        }
      },
      {
        "id": "c",
        "label": "밥이나 먹으러 가자",
        "toneTag": "동료애",
        "quote": "\"열한 명이 다 못 막았고, 나도 벤치에서 못 봤어. 혼자 진 거 아니야. 밥이나 먹으러 가자.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "teamMoraleDelta": 1,
          "reactionText": "동료들이 {playerName}의 식판에 고기를 한 점씩 얹고 갑니다."
        }
      }
    ]
  },
  {
    "id": "lr_plr_11_captain_leadership",
    "category": "locker_room",
    "targetScope": "player",
    "trigger": "any",
    "title": "요즘 말이 없는 벤치",
    "speakerLabel": "감독실 · {playerName}",
    "prompt": "라커룸 분위기 물어보셨죠. 솔직히 말씀드리면, 벤치에 있는 친구들이 요즘 말이 없습니다.",
    "choices": [
      {
        "id": "a",
        "label": "라커룸을 맡긴다",
        "toneTag": "위임",
        "quote": "\"네가 제일 먼저 알 줄 알았다. 처진다 싶으면 나 기다리지 말고 소리 질러. 라커룸은 맡긴다.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "teamMoraleDelta": 1,
          "reactionText": "얼마 안 가 복도에서 {playerName}의 고함이 들립니다. 곧이어 웃음소리도요."
        }
      },
      {
        "id": "b",
        "label": "밥 먹을 때 옆에 앉아 줘",
        "toneTag": "부탁",
        "quote": "\"밥 먹을 때 그 친구들 옆에 앉아 줘. 네 한마디가 내 열 마디보다 나아.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "benchMoraleDelta": 2,
          "reactionText": "점심시간, {playerName}이(가) 앉은 식탁이 제일 시끄럽습니다."
        }
      },
      {
        "id": "c",
        "label": "말보다 한 발 더",
        "toneTag": "솔선수범",
        "quote": "\"말은 됐고, 네가 한 발 더 뛰어. 그거 보고도 안 뛰는 녀석은 없어.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "다음 훈련 첫 달리기, {playerName}이(가) 맨 앞입니다. 벤치 선수들이 바로 뒤에 붙었습니다."
        },
        "riskLabel": "역효과 주의 (60%)",
        "successChance": 0.6,
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "{playerName}이(가) 웃지 않고 묻습니다. \"저 지금도 제일 먼저 나오는데요.\""
        }
      }
    ]
  },
  {
    "id": "lr_plr_12_ucl_revenge_fire",
    "category": "locker_room",
    "targetScope": "player",
    "trigger": "cup_or_ucl",
    "targetPositions": ["DF", "MF", "FW"],
    "title": "잔디를 밟아 본 {playerName}",
    "speakerLabel": "입장 터널 · {playerName}",
    "prompt": "잔디 밟아 보고 왔습니다. 어릴 때 이런 경기는 TV로만 봤는데, 오늘은 제가 그 안에 서 있네요.",
    "choices": [
      {
        "id": "a",
        "label": "꼬마들이 보고 있어",
        "toneTag": "큰 무대",
        "quote": "\"오늘은 어디선가 꼬마들이 TV로 널 보고 있어. 따라 할 거 하나 만들어 줘라.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "{playerName}이(가) 잔디 한 줌을 양말 속에 넣습니다."
        },
        "riskLabel": "도박 (65%)",
        "successChance": 0.65,
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "\"몇 명이나 볼까요?\" {playerName}이(가) 같은 걸 자꾸 묻습니다."
        }
      },
      {
        "id": "b",
        "label": "잔디는 어디나 잔디야",
        "toneTag": "평정심",
        "quote": "\"잔디는 어디나 잔디야. 안 하던 거 하지 말고 늘 하던 것만 해.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "{playerName}이(가) 늘 하던 대로 왼쪽 축구화부터 신습니다."
        }
      },
      {
        "id": "c",
        "label": "승부차기 1번을 맡긴다",
        "toneTag": "농담",
        "quote": "\"승부차기 가면 네가 1번이다. 싫으면 그 전에 끝내.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "\"그 전에 끝내겠습니다.\" {playerName}이(가) 뒤도 안 돌아보고 뛰어갑니다."
        }
      }
    ]
  },
  {
    "id": "lr_plr_13_transfer_noise_focus",
    "category": "locker_room",
    "targetScope": "player",
    "trigger": "transfer_rumor",
    "title": "모르는 번호 열두 통",
    "speakerLabel": "감독실 · {playerName}",
    "prompt": "휴대폰이 아침부터 안 멈춥니다. 모르는 번호로만 열두 통이에요. 저 어디 갑니까?",
    "choices": [
      {
        "id": "a",
        "label": "아무 데도 안 가",
        "toneTag": "확답",
        "quote": "\"아무 데도 안 가. 넌 내 계획 한가운데 있어. 휴대폰 끄고 공 차러 가자.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "{playerName}이(가) 휴대폰을 감독 책상 서랍에 맡기고 갑니다."
        }
      },
      {
        "id": "b",
        "label": "받지 말고 세기만 해",
        "toneTag": "여유",
        "quote": "\"열두 통? 내 눈이 정확했네. 잘할수록 더 올 거야. 받지는 말고 세기만 해.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "{playerName}이(가) 이튿날 보고합니다. \"스무 통요. 하나도 안 받았습니다.\""
        }
      },
      {
        "id": "c",
        "label": "흐트러지면 벤치",
        "toneTag": "경고",
        "riskLabel": "하이리스크 (55%)",
        "successChance": 0.55,
        "quote": "\"전화는 시즌 끝나고 받아. 그 얘기 때문에 훈련이 흐트러지면 벤치다.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "{playerName}이(가) 훈련장에 제일 먼저 나와 말없이 공을 찹니다."
        },
        "failEffect": {
          "targetMoraleDelta": -2,
          "reactionText": "{playerName}이(가) 낮게 말합니다. \"제가 건 전화가 아닌데요.\""
        }
      }
    ]
  },
  {
    "id": "lr_plr_14_hidden_gem_praise",
    "category": "locker_room",
    "targetScope": "player",
    "trigger": "any",
    "targetPositions": ["DF", "MF", "FW"],
    "title": "공이 거기 있었어요",
    "speakerLabel": "훈련 후 훈련장 · {playerName}",
    "prompt": "아까 그거, 어떻게 한 건지 저도 모르겠습니다. 그냥 발을 뻗었는데 공이 거기 있었어요.",
    "choices": [
      {
        "id": "a",
        "label": "내일도 모르고 해",
        "toneTag": "칭찬",
        "quote": "\"코치들 다 입 벌리고 있더라. 모르고 한 게 제일 잘한 거야. 내일도 모르고 해.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "reactionText": "{playerName}이(가) 이미 정리한 콘을 한 번 더 정리합니다. 귀가 빨갛습니다."
        }
      },
      {
        "id": "b",
        "label": "다음 경기에 쓰자",
        "toneTag": "예고",
        "quote": "\"{opponentName}전에 그게 한 번 필요하다. 준비하고 있어.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "{playerName}이(가) 해가 질 때까지 같은 동작을 되풀이합니다."
        },
        "riskLabel": "도박 (60%)",
        "successChance": 0.6,
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "{playerName}이(가) 다시 해 보는데, 이번엔 공이 거기 없습니다."
        }
      },
      {
        "id": "c",
        "label": "뒷정리를 빼 준다",
        "toneTag": "공개 칭찬",
        "quote": "\"오늘 뒷정리는 넌 빠져. 그거 본 사람들이 다 하기로 했다.\"",
        "successEffect": {
          "targetMoraleDelta": 2,
          "teamMoraleDelta": 1,
          "reactionText": "\"내일은 나다.\" 콘을 나르던 선수들이 저마다 한마디씩 합니다."
        }
      }
    ]
  },
  {
    "id": "lr_team_11_away_bus_rally",
    "category": "locker_room",
    "targetScope": "team",
    "trigger": "big_match",
    "title": "카드 치는 소리가 안 난다",
    "speakerLabel": "구단 버스 · 주장",
    "prompt": "뒷자리가 너무 조용합니다. 평소엔 카드 치느라 시끄러운데, {opponentName}전 앞이라 그런지 다들 창밖만 봐요.",
    "choices": [
      {
        "id": "a",
        "label": "이어폰 빼 봐",
        "toneTag": "결의",
        "riskLabel": "도박 (65%)",
        "successChance": 0.65,
        "quote": "\"이어폰 잠깐 빼 봐. 저쪽은 우리가 겁먹고 올 줄 안다. 돌아올 때 이 버스, 노래 부르면서 타자.\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "reactionText": "뒷자리에서 벌써 첫 소절이 들립니다."
        },
        "failEffect": {
          "teamMoraleDelta": -1,
          "reactionText": "이어폰을 도로 끼는 손이 빨라졌습니다."
        }
      },
      {
        "id": "b",
        "label": "피자를 건다",
        "toneTag": "농담",
        "quote": "\"시험 보러 가냐? 이기면 돌아오는 길에 피자 산다. 토핑은 지금 정해.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "frozenReliefBonus": 1,
          "reactionText": "파인애플을 두고 버스가 둘로 갈렸습니다. 카드 치는 소리도 다시 납니다."
        }
      },
      {
        "id": "c",
        "label": "첫 15분만 버티자",
        "toneTag": "지시",
        "quote": "\"가서 할 건 하나야. 첫 15분 안 먹기. 그럼 저쪽 응원석이 먼저 조급해진다.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "secondaryGroup": "DF_GK",
          "secondaryGroupDelta": 1,
          "reactionText": "수비수들이 맨 뒷자리로 모여 손짓으로 자리를 맞춥니다."
        }
      }
    ]
  },
  {
    "id": "lr_team_12_video_room_conceded",
    "category": "locker_room",
    "targetScope": "team",
    "trigger": "conceded_many",
    "title": "멈춰 있는 화면",
    "speakerLabel": "영상 분석실 · 주장",
    "prompt": "화면은 골 먹기 직전에 멈춰 놨습니다. 아까부터 기침 소리도 안 나네요. 먼저 말씀하시죠.",
    "choices": [
      {
        "id": "a",
        "label": "빈 5미터만 짚는다",
        "toneTag": "교정",
        "quote": "\"누구 잘못인지 찾으려고 튼 거 아니야. 여기랑 여기가 5미터 비었지? 다음엔 반 발씩만 당기자.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "secondaryGroup": "DF_GK",
          "secondaryGroupDelta": 1,
          "reactionText": "선수들이 의자를 당겨 앉습니다. 딱 반 발씩."
        }
      },
      {
        "id": "b",
        "label": "세 번 더 튼다",
        "toneTag": "질책",
        "riskLabel": "하이리스크 (55%)",
        "successChance": 0.55,
        "quote": "\"세 번 더 본다. 공만 보다가 뒤에 들어오는 사람 놓쳤지? 눈 돌리지 마.\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "secondaryGroup": "DF_GK",
          "secondaryGroupDelta": 1,
          "reactionText": "세 번째엔 수비수가 먼저 말합니다. \"저기서 제가 불렀어야 했습니다.\""
        },
        "failEffect": {
          "teamMoraleDelta": -2,
          "reactionText": "불을 켰는데도 아무도 일어나지 않습니다."
        }
      },
      {
        "id": "c",
        "label": "잘 막은 장면을 튼다",
        "toneTag": "격려",
        "quote": "\"이것도 봐. 같은 경기야. 이건 누가 막았어? 이렇게 할 줄 아는 사람들이 왜 기가 죽어.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "frozenReliefBonus": 1,
          "reactionText": "막은 선수가 슬쩍 손을 듭니다. 야유 섞인 박수가 나옵니다."
        }
      }
    ]
  },
  {
    "id": "lr_team_13_video_room_xg_finish",
    "category": "locker_room",
    "targetScope": "team",
    "trigger": "xg_underperform",
    "title": "안 들어간 것만 3분",
    "speakerLabel": "영상 분석실 · 주장",
    "prompt": "안 들어간 것만 이어 붙였는데 3분이 넘습니다. 웃으면 안 되는데 누가 벌써 웃었어요.",
    "choices": [
      {
        "id": "a",
        "label": "1초 빼고 다 좋았어",
        "toneTag": "격려",
        "quote": "\"마지막 1초 빼고 다 좋았어. 힘만 빼고 구석으로 차. 그럼 이게 골 모음집 되는 거야.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "secondaryGroup": "FW",
          "secondaryGroupDelta": 1,
          "reactionText": "다음 날 영상 제목이 '골 모음집(예정)'으로 바뀌어 있습니다."
        }
      },
      {
        "id": "b",
        "label": "30분만 더 차자",
        "toneTag": "특훈",
        "riskLabel": "도박 (60%)",
        "successChance": 0.6,
        "quote": "\"영상 끝나면 나가서 30분만 더 차자. 골대 구석 맞힌 사람부터 퇴근.\"",
        "successEffect": {
          "secondaryGroup": "FW",
          "secondaryGroupDelta": 3,
          "reactionText": "구석을 맞힌 공격수가 퇴근을 안 합니다. 한 번 더 맞히겠답니다."
        },
        "failEffect": {
          "secondaryGroup": "FW",
          "secondaryGroupDelta": -1,
          "reactionText": "해가 지도록 아무도 구석을 못 맞혔습니다. 다리만 무거워졌습니다."
        }
      },
      {
        "id": "c",
        "label": "미드필더도 때려",
        "toneTag": "역할 나누기",
        "quote": "\"공격수만 보지 마. 미드필더들, 박스 앞에서 비면 때려. 그래야 저쪽 수비가 튀어나오지.\"",
        "successEffect": {
          "secondaryGroup": "MF",
          "secondaryGroupDelta": 1,
          "teamMoraleDelta": 1,
          "reactionText": "미드필더들이 자기가 때릴 자리를 화면에 손가락으로 찍습니다."
        }
      }
    ]
  },
  {
    "id": "lr_team_14_medical_recovery_talk",
    "category": "locker_room",
    "targetScope": "team",
    "trigger": "fatigue_overload",
    "title": "얼음 욕조가 만원",
    "speakerLabel": "의무실 · 주장",
    "prompt": "얼음 욕조에 세 명씩 들어가 있습니다. 저는 방금 나왔는데 발가락에 감각이 없어요.",
    "choices": [
      {
        "id": "a",
        "label": "오후 훈련을 취소한다",
        "toneTag": "휴식",
        "quote": "\"오후 훈련 없다. 다들 집에 가서 자. {opponentName} 얘기는 발가락 돌아오면 하자.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "frozenReliefBonus": 1,
          "reactionText": "욕조에서 함성이 터집니다. 물이 절반은 넘쳤습니다."
        }
      },
      {
        "id": "b",
        "label": "훈련은 그대로 한다",
        "toneTag": "강행",
        "riskLabel": "하이리스크 (55%)",
        "successChance": 0.55,
        "quote": "\"훈련은 그대로 간다. 지금 쉬면 다음 경기에 몸이 식어. 물기 닦고 나와.\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "reactionText": "고참들이 이를 딱딱 부딪치며 제일 먼저 수건을 집습니다."
        },
        "failEffect": {
          "teamMoraleDelta": -2,
          "reactionText": "트레이너가 말없이 감독을 쳐다봅니다. 선수들은 욕조에서 안 나옵니다."
        }
      },
      {
        "id": "c",
        "label": "나눠 뛴다",
        "toneTag": "교대",
        "quote": "\"다음 경기는 나눠 뛴다. 욕조에 안 들어간 사람들, 준비하고 있어.\"",
        "successEffect": {
          "benchMoraleDelta": 2,
          "teamMoraleDelta": 1,
          "reactionText": "벤치 선수들이 멀쩡한 발가락을 흔들어 보입니다."
        }
      }
    ]
  },
  {
    "id": "lr_team_15_rainy_match_grit",
    "category": "locker_room",
    "targetScope": "team",
    "trigger": "any",
    "title": "이 비에 훈련을요",
    "speakerLabel": "비 오는 터치라인 · 주장",
    "prompt": "비가 이렇게 오는데 훈련합니까? 막내는 벌써 신나서 배로 미끄러지고 있습니다.",
    "choices": [
      {
        "id": "a",
        "label": "낮게 차 보자",
        "toneTag": "지시",
        "quote": "\"하지. 이런 날은 낮게 차면 골키퍼가 못 잡아. 슈팅부터 하자.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "secondaryGroup": "FW",
          "secondaryGroupDelta": 1,
          "reactionText": "골키퍼가 세 번 연속 공을 흘립니다. 공격수들이 신났습니다."
        }
      },
      {
        "id": "b",
        "label": "제일 더러운 사람이 1등",
        "toneTag": "승부욕",
        "riskLabel": "도박 (65%)",
        "successChance": 0.65,
        "quote": "\"유니폼 제일 더러운 사람이 오늘 1등이다. 부딪혀!\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "reactionText": "진흙 때문에 등번호가 안 보입니다. 다들 자기가 1등이랍니다."
        },
        "failEffect": {
          "teamMoraleDelta": -1,
          "reactionText": "태클이 거칠어져서 트레이너가 두 번이나 뛰어 들어갔습니다."
        }
      },
      {
        "id": "c",
        "label": "오늘 목표는 안 다치기",
        "toneTag": "안전",
        "quote": "\"스텝 짧게 밟아. 오늘은 안 다치는 게 목표다. 공은 발밑으로만 줘.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "secondaryGroup": "DF_GK",
          "secondaryGroupDelta": 1,
          "reactionText": "수비수들이 펭귄처럼 종종걸음을 칩니다. 넘어진 사람은 없습니다."
        }
      }
    ]
  },
  {
    "id": "lr_team_16_boardroom_target_speech",
    "category": "locker_room",
    "targetScope": "team",
    "trigger": "title_race",
    "title": "벽에 걸린 빈 액자",
    "speakerLabel": "이사회 회의실 · 주장",
    "prompt": "이사님들이 저희까지 부른 건 처음입니다. 벽에 옛날 사진이 쭉 걸려 있네요. 끝에 빈 액자도 하나 있고요.",
    "choices": [
      {
        "id": "a",
        "label": "빈 액자를 가리킨다",
        "toneTag": "야망",
        "riskLabel": "하이리스크 (60%)",
        "successChance": 0.6,
        "quote": "\"저 빈 액자, 누구 거 같아? 난 너희 단체 사진 크기로 보이는데.\"",
        "successEffect": {
          "teamMoraleDelta": 3,
          "reactionText": "선수들이 빈 액자 앞에 줄을 서서 포즈를 잡아 봅니다."
        },
        "failEffect": {
          "teamMoraleDelta": -1,
          "reactionText": "빈 액자를 보고 난 뒤로 다들 말이 줄었습니다."
        }
      },
      {
        "id": "b",
        "label": "과자나 먹고 가자",
        "toneTag": "평정심",
        "quote": "\"액자는 나중에 보고 과자나 먹고 가자. 우리가 할 건 {opponentName}전 하나야.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "선수들이 과자 접시를 비우고 5분 만에 나왔습니다."
        }
      },
      {
        "id": "c",
        "label": "휴가비를 약속받아 온다",
        "toneTag": "보상",
        "quote": "\"방금 이사회랑 얘기했다. 목표 이루면 전원 휴가비 나온다. 벤치도 똑같이.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "benchMoraleDelta": 1,
          "reactionText": "벤치 선수들이 바다 사진을 돌려 봅니다."
        }
      }
    ]
  },
  {
    "id": "lr_team_17_unbeaten_stay_hungry",
    "category": "locker_room",
    "targetScope": "team",
    "trigger": "unbeaten_run",
    "title": "진열장 유리에 비친 얼굴",
    "speakerLabel": "트로피 복도 · 주장",
    "prompt": "다들 진열장 앞을 지날 때마다 유리에 얼굴을 비춰 봅니다. {streak}경기 안 졌다고 벌써 저 안에 들어간 줄 아나 봐요.",
    "choices": [
      {
        "id": "a",
        "label": "배고파서 안 진 거야",
        "toneTag": "도전자",
        "quote": "\"잘나서 안 진 게 아니야. 배고프게 뛰어서 안 진 거지. 유리 말고 잔디를 보자.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "유리에 묻은 손자국을 막내가 소매로 닦고 갑니다."
        }
      },
      {
        "id": "b",
        "label": "오늘 훈련, 별로였다",
        "toneTag": "쓴소리",
        "riskLabel": "도박 (60%)",
        "successChance": 0.6,
        "quote": "\"오늘 훈련, 별로였다. 그대로 가면 {opponentName}전에서 진다.\"",
        "successEffect": {
          "teamMoraleDelta": 2,
          "reactionText": "퇴근하려던 선수들이 말없이 훈련장으로 돌아갑니다."
        },
        "failEffect": {
          "teamMoraleDelta": -1,
          "reactionText": "\"안 졌는데 왜 혼나지?\" 누가 소곤거립니다."
        }
      },
      {
        "id": "c",
        "label": "옆 사람 어깨 쳐 줘",
        "toneTag": "칭찬",
        "quote": "\"여기까지 안 진 건 대단한 거야. 옆 사람 어깨 한 번씩 쳐 줘. 세게.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "reactionText": "복도에 어깨 치는 소리가 요란합니다. \"아니, 그렇게 세게 말고!\""
        }
      }
    ]
  },
  {
    "id": "lr_team_18_heavy_loss_video_reset",
    "category": "locker_room",
    "targetScope": "team",
    "trigger": "heavy_loss",
    "title": "틀까요, 어제 영상",
    "speakerLabel": "영상 분석실 · 주장",
    "prompt": "어제 영상, 틀까요? 다들 와서 앉긴 했는데 화면 쪽을 안 봅니다.",
    "choices": [
      {
        "id": "a",
        "label": "화면을 끈다",
        "toneTag": "지우기",
        "quote": "(리모컨을 누르며) \"안 본다. 지웠어. 나가서 공이나 차자.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "frozenReliefBonus": 2,
          "reactionText": "\"진짜 지우셨어요?\" 감독이 노트북 휴지통까지 비워 보입니다."
        }
      },
      {
        "id": "b",
        "label": "끝까지 다 본다",
        "toneTag": "직면",
        "riskLabel": "하이리스크 (55%)",
        "successChance": 0.55,
        "quote": "\"처음부터 끝까지 본다. 눈 감는 사람은 맨 앞자리로 와.\"",
        "successEffect": {
          "teamMoraleDelta": 3,
          "reactionText": "90분을 다 보고 주장이 말합니다. \"다음에 만나면 갚겠습니다.\""
        },
        "failEffect": {
          "teamMoraleDelta": -2,
          "reactionText": "세 번째 골에서 골키퍼가 고개를 떨굽니다. 그 뒤로는 화면만 돌아갔습니다."
        }
      },
      {
        "id": "c",
        "label": "새 그림을 꺼낸다",
        "toneTag": "인정",
        "quote": "\"어제는 내 준비가 읽혔다. 미안하다. 밤새 새로 짰으니까 이거부터 보자.\"",
        "successEffect": {
          "teamMoraleDelta": 1,
          "frozenReliefBonus": 1,
          "reactionText": "새 그림 앞으로 의자가 모입니다. 눈 밑이 제일 검은 사람은 감독입니다."
        }
      }
    ]
  },
  {
    "id": "lr_group_13_fw_box_movement",
    "category": "locker_room",
    "targetScope": "position_group",
    "positionGroup": "FW",
    "trigger": "xg_underperform",
    "title": "부딪힌 공격수들",
    "speakerLabel": "영상 분석실 · 수석코치",
    "prompt": "크로스가 올라올 때 공격수들이 같은 자리로 뛰어듭니다. 세 번 다요. 서로 부딪힌 장면도 있습니다.",
    "choices": [
      {
        "id": "a",
        "label": "앞과 뒤를 정한다",
        "toneTag": "동선",
        "quote": "\"한 명은 앞으로 끌고, 한 명은 뒤로 돌아. 누가 앞이야? 지금 정해.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "가위바위보로 정했습니다. 진 사람이 앞입니다."
        }
      },
      {
        "id": "b",
        "label": "박스 안에선 착하지 마",
        "toneTag": "욕심",
        "riskLabel": "도박 (60%)",
        "successChance": 0.6,
        "quote": "\"박스 안에선 착할 필요 없어. 각 보이면 네가 끝내. 미안하단 말은 골 넣고 해.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "다음 훈련에서 공격수들이 \"미안!\"을 외치며 골을 넣습니다."
        },
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "그날부터 공격수들이 서로 공을 달라고만 합니다."
        }
      },
      {
        "id": "c",
        "label": "둘 다 열심히 뛴 거야",
        "toneTag": "긴장 풀기",
        "quote": "\"부딪힐 정도면 둘 다 열심히 뛴 거잖아. 힘 빼고, 주고받으면서 들어가 봐.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "frozenReliefBonus": 1,
          "reactionText": "부딪혔던 두 선수가 이마를 문지르며 웃습니다."
        }
      }
    ]
  },
  {
    "id": "lr_group_14_mf_transition_drill",
    "category": "locker_room",
    "targetScope": "position_group",
    "positionGroup": "MF",
    "trigger": "any",
    "title": "열아홉 번째 패스",
    "speakerLabel": "훈련장 · 수석코치",
    "prompt": "좁은 데서 공 돌리기 기록이 열여덟 번에서 사흘째 멈춰 있습니다. 열아홉 번째만 되면 발이 굳어요.",
    "choices": [
      {
        "id": "a",
        "label": "스무 번이면 퇴근",
        "toneTag": "도전",
        "riskLabel": "도박 (65%)",
        "successChance": 0.65,
        "quote": "\"원터치로만 스무 번. 되면 오늘 훈련 끝이다.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "스무 번째 패스가 이어지자 다들 조끼를 벗어 던지고 퇴근합니다."
        },
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "열아홉 번째에서 또 끊깁니다. 미드필더 하나가 잔디를 걷어찹니다."
        }
      },
      {
        "id": "b",
        "label": "숫자 세지 마",
        "toneTag": "칭찬",
        "quote": "\"숫자 세지 마. 셀 때마다 굳잖아. 열여덟 번 돌리는 팀도 별로 없어.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "아무도 안 세니까 웃음소리가 들립니다. 코치만 몰래 세고 있습니다."
        }
      },
      {
        "id": "c",
        "label": "수비수를 끼워 넣는다",
        "toneTag": "균형",
        "quote": "\"공만 보니까 급하지. 한 명이 나가면 옆 사람이 그 자리를 메워. 수비수도 둘 들어와 봐.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "secondaryGroup": "DF_GK",
          "secondaryGroupDelta": 1,
          "reactionText": "수비수 둘이 끼자 간격이 맞습니다. 서로 설 자리를 손가락으로 짚어 줍니다."
        }
      }
    ]
  },
  {
    "id": "lr_group_15_df_setpiece_focus",
    "category": "locker_room",
    "targetScope": "position_group",
    "positionGroup": "DF_GK",
    "trigger": "conceded_many",
    "title": "아무도 못 들은 목소리",
    "speakerLabel": "영상 분석실 · 수석코치",
    "prompt": "코너킥마다 한 명이 빕니다. 매번 다른 사람이요. 골키퍼는 분명히 불렀다는데 아무도 못 들었답니다.",
    "choices": [
      {
        "id": "a",
        "label": "골키퍼 말이 법",
        "toneTag": "지휘",
        "quote": "\"박스 안에선 골키퍼 말이 법이야. 골키퍼는 크게 부르고, 나머지는 따지지 말고 뛰어.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "골키퍼가 목캔디를 한 통 챙깁니다."
        }
      },
      {
        "id": "b",
        "label": "코너킥 0을 약속받는다",
        "toneTag": "각오",
        "riskLabel": "도박 (60%)",
        "successChance": 0.6,
        "quote": "\"앞으로 코너킥으로는 한 골도 안 준다. 그거 하나만 약속하자.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "수비수들이 벽에 '코너킥 0'이라고 써 붙였습니다."
        },
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "다음 연습에서 첫 코너킥이 그대로 들어갔습니다. 종이를 떼자는 말이 나옵니다."
        }
      },
      {
        "id": "c",
        "label": "반대로 하나 넣어 봐",
        "toneTag": "보상",
        "quote": "\"막기만 하면 억울하지? 우리 코너킥 때 머리로 하나 넣어. 넣는 사람은 다음 훈련 코치 시켜 준다.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "frozenReliefBonus": 1,
          "reactionText": "수비수들이 벌써 누구한테 셔틀런을 시킬지 정해 놨습니다."
        }
      }
    ]
  },
  {
    "id": "lr_player_15_medical_return_care",
    "category": "locker_room",
    "targetScope": "player",
    "trigger": "player_returning_injury",
    "title": "직접 감은 테이프",
    "speakerLabel": "의무실 · {playerName}",
    "prompt": "테이핑은 이제 제가 감습니다. 하도 봐서 외웠거든요. 저, 바로 90분 뛰면 안 됩니까?",
    "choices": [
      {
        "id": "a",
        "label": "급한 건 너뿐이야",
        "toneTag": "배려",
        "quote": "\"네 자리 어디 안 가. 반만 뛰고, 모자라면 다음에 또 뛰어. 급한 건 너뿐이야.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "frozenReliefBonus": 2,
          "reactionText": "{playerName}이(가) 감던 테이프를 내려놓고 길게 숨을 내쉽니다."
        }
      },
      {
        "id": "b",
        "label": "팬들 노래를 들려준다",
        "toneTag": "기대",
        "riskLabel": "도박 (60%)",
        "successChance": 0.6,
        "quote": "\"팬들이 네 노래 까먹을까 봐 걱정하더라. 나가서 한번 부르게 해 줘.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "{playerName}이(가) 그 노래를 흥얼거리며 유니폼을 찾습니다."
        },
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "{playerName}이(가) 문 앞에서 멈춰 다리를 한 번 더 굽혔다 폅니다."
        }
      },
      {
        "id": "c",
        "label": "시간표를 보여 준다",
        "toneTag": "계획",
        "quote": "\"트레이너랑 정했어. 20분, 45분, 그다음이 90분이야. 아프면 바로 말하고.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "{playerName}이(가) 그 숫자를 테이프에 적어 손목에 붙입니다."
        }
      }
    ]
  },
  {
    "id": "lr_player_16_injury_cover_trust",
    "category": "locker_room",
    "targetScope": "player",
    "trigger": "player_injury_cover",
    "title": "내 자리 좀 봐 줘",
    "speakerLabel": "의무실 앞 복도 · {playerName}",
    "prompt": "다친 친구 보고 나오는 길입니다. 저한테 그러더라고요. \"내 자리 좀 봐 줘.\"",
    "choices": [
      {
        "id": "a",
        "label": "봐주기만 할 거냐고 묻는다",
        "toneTag": "야망",
        "riskLabel": "도박 (65%)",
        "successChance": 0.65,
        "quote": "\"봐주기만 할 거야? 잘하면 네 자리다. 그래야 저 친구도 빨리 낫지.\"",
        "successEffect": {
          "targetMoraleDelta": 3,
          "reactionText": "의무실까지 그 말이 퍼졌습니다. \"다 들린다!\" {playerName}이(가) 웃으며 뛰어갑니다."
        },
        "failEffect": {
          "targetMoraleDelta": -1,
          "reactionText": "{playerName}이(가) 의무실 문을 한 번 돌아봅니다."
        }
      },
      {
        "id": "b",
        "label": "하던 거 그대로",
        "toneTag": "안심",
        "quote": "\"딴 거 하지 마. 훈련 때 하던 거 그대로 해. 그거 보고 부른 거니까.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "\"그거면 됩니까?\" {playerName}이(가) 복도에서 몸을 풀기 시작합니다."
        }
      },
      {
        "id": "c",
        "label": "막히면 옆을 봐",
        "toneTag": "지원",
        "quote": "\"네 옆 선수들한테 말해 놨어. 막히면 옆을 봐. 누가 서 있을 거야.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "teamMoraleDelta": 1,
          "reactionText": "복도 끝에서 동료 셋이 {playerName}에게 손을 흔듭니다."
        }
      }
    ]
  },
  {
    "id": "lr_player_17_away_bus_ace_chat",
    "category": "locker_room",
    "targetScope": "player",
    "trigger": "player_big_game_ace",
    "targetPositions": ["FW", "MF"],
    "title": "버스 옆자리",
    "speakerLabel": "구단 버스 · {playerName}",
    "prompt": "옆자리 비었습니다. 앉으시죠. 경기장 가는 길은 왜 이렇게 매번 긴지 모르겠어요.",
    "choices": [
      {
        "id": "a",
        "label": "조용히 시킬 사람은 너야",
        "toneTag": "에이스 대우",
        "riskLabel": "하이리스크 (60%)",
        "successChance": 0.6,
        "quote": "\"도착하면 관중석이 시끄러울 거야. 한 번에 조용히 시킬 사람, 나는 너밖에 모르겠다.\"",
        "successEffect": {
          "targetMoraleDelta": 4,
          "reactionText": "{playerName}이(가) 이어폰을 빼서 주머니에 넣습니다. \"얼마나 남았습니까?\""
        },
        "failEffect": {
          "targetMoraleDelta": -2,
          "reactionText": "{playerName}이(가) 커튼을 치고 눈을 감습니다. 자는 것 같지는 않습니다."
        }
      },
      {
        "id": "b",
        "label": "저녁 메뉴를 묻는다",
        "toneTag": "잡담",
        "quote": "\"어제저녁 뭐 먹었어? 난 또 구내식당이었다. 경기 얘기는 내려서 하자.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "도착할 때까지 라면 끓이는 법으로 다퉜습니다. 오늘은 길이 짧았답니다."
        }
      },
      {
        "id": "c",
        "label": "60분을 귀띔한다",
        "toneTag": "귀띔",
        "quote": "\"{opponentName}은(는) 60분 넘어가면 옆이 헐거워져. 전반엔 모른 척하다가 그때 들어가.\"",
        "successEffect": {
          "targetMoraleDelta": 1,
          "reactionText": "{playerName}이(가) 시계를 봅니다. \"60분이요. 기억하겠습니다.\""
        }
      }
    ]
  }
];
