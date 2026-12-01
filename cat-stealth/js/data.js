"use strict";
/* ===== Model-Data: 상수 · 생선 정의 · 스테이지 ===== */
var N=9, CELL=40, CV=N*CELL;
/* ---- 현재 스테이지 보드 크기 ----
   N·CV 는 9×9 기준값(에디터·스프라이트 좌표계)으로 남겨 두고,
   본게임 보드는 맵 줄 수(ROWS)·칸 수(COLS)에 맞춰 loadStage 가 갱신해요.
   맵이 9×9 면 CVW=CVH=CV 로 예전과 똑같아요. */
var ROWS=N, COLS=N, CVW=CV, CVH=CV;
function setBoardSize(rows,cols){
  ROWS=Math.max(1,rows|0); COLS=Math.max(1,cols|0);
  CVW=COLS*CELL; CVH=ROWS*CELL;
}
var DIRS=[[0,-1],[1,0],[0,1],[-1,0]]; /* 0↑ 1→ 2↓ 3← */
var SIGHT_LEN=4, FISH_RANGE=2, CHASE_DIST=5;   /* CHASE_DIST = 이 이상 벌어지면 추격 포기 */
/* 기척(귀) 범위는 '고양이 종류'에 붙은 고정값 — 레벨마다 바뀌지 않아요.
   A 고정 감시 · B 교대 감시 · C 순회 */
var CAT_SENSE={ A:1, B:1, C:1 };   /* 모든 고양이 기척(귀) 기본 대각선 포함 인접 1칸 — 벽·가구 사이면 끊김(lineClear) */
var STEP_MS=200, ANIM_MS=210, FISH_MS=190, UNDO_MAX=80;
/* 쿠키 웅크림 도약 — 3칸을 뛰는 동안의 애니메이션 길이(턴 애니메이션보다 조금 길게)와 포물선 높이(px) */
var JUMP_ANIM_MS=320, CAT_JUMP_H=15;
/* ---- 출구 도착 연출(점프 → 구멍 속으로 뽕) 길이 ----
   EXIT_CROUCH_MS 웅크리기 → EXIT_ARC_MS 까지 포물선 점프 → EXIT_SINK_MS 까지 구멍으로 빨려 들어감.
   EXIT_MS 뒤엔 캐릭터가 안 보이고, EXIT_PANEL_MS 에 클리어 창을 띄워요. */
var EXIT_CROUCH_MS=110, EXIT_ARC_MS=370, EXIT_SINK_MS=560, EXIT_MS=620, EXIT_PANEL_MS=700;
var EXIT_HOP=17;        /* 점프 정점 높이(px) */
var EXIT_HOLE_DX=-1, EXIT_HOLE_DY=16.5;   /* 출구 칸 안 구멍 중심(칸 좌상단 기준 px) */
var STAM_MAX=3;   /* 추격 중 지구력: 들키면 3칸, 다 쓰면 제자리에서 1턴 대기 후 완충 */
var HINT_DEFAULT="바닥의 먹이를 밟으면 주워요 · 보라 점선(기척) 안에 서면 들켜요";

/* ---------------------------- 생선 3종 ----------------------------
   lure  : 유인 사거리(맨해튼 칸). 이 안에 떨어진 생선이 있으면 고양이가 걸어와요.
   eat   : 다 먹는 데 걸리는 턴 수. 1 = 한 입, 2 = 두 턴, -1 = 영원히(큰 통생선).
   range : 던지기 사거리(상하좌우 직선 칸 수). 작은 생선은 가벼워서 멀리 날아가요.
   생선은 아무도 먹지 않으면 바닥에서 절대 사라지지 않아요. 고양이가 다 먹었을 때만 없어져요. */
var KIND={
  small :{label:"작은 생선", lure:3, eat:1,  range:3},
  big   :{label:"큰 통생선", lure:3, eat:-1, range:2},
  catnip:{label:"캣닢",      lure:5, ttl:4, eat:-1, range:2},   /* ttl = 땅에 떨어진 뒤 유인이 이어지는 턴 수 · 고양이가 물어도(향기 즐김) ttl까지만 지속 */
  /* 🍫 초콜릿 — 고양이 먹이가 아니라 '사람이 먹는 간식'이에요. use:"wait" 면 인벤토리에서
     누를 때 조준 없이 바로 먹고 1턴 대기(action.t="wait")를 실행해요.
     던지지 않고 고양이도 반응하지 않으므로 lure·eat·range 는 0 (어디서도 안 쓰여요). */
  choco :{label:"초콜릿",    lure:0, eat:0,  range:0, use:"wait"}
};
var FISH_ORDER=["small","big","catnip","choco"];
/* 아이템 상세 정보(인벤토리 슬롯을 길게 누르면 뜨는 카드) — 아래 수치는 KIND·model.js 실제 동작과 같아요.
   FOOD_TIP 은 던지는 먹이(생선·캣닢) 공통 규칙이라, 아이템별로 다른 규칙은 FOOD_INFO[kind].rule 로 덮어써요. */
var FOOD_TIP="던지기는 상하좌우 직선 · 냄새는 수풀 사이로도 새어 나가고 막힌 칸 하나쯤은 돌아서도 닿아요 · 쫓거나 먹는 중인 고양이는 캣닢 빼곤 반응하지 않아요";
var FOOD_INFO={
  small:{ em:"🐟", name:"작은 생선", tag:"짧은 유인",
    rows:[["던지기 사거리","3칸 직선 · 가장 멀리 날아가요"],
          ["유인 사거리","3칸 안의 고양이가 냄새를 맡고 걸어와요"],
          ["먹는 시간","1턴 만에 한 입 먹고 제자리로 돌아가요"],
          ["이럴 때","잠깐 비켜 세우기 · 연쇄 반응의 첫 미끼"]],
    tip:"다 먹으면 바닥에서 사라져요" },
  big:{ em:"🐠", name:"큰 통생선", tag:"영구 유인",
    rows:[["던지기 사거리","2칸 직선"],
          ["유인 사거리","3칸 안의 고양이가 냄새를 맡고 걸어와요"],
          ["먹는 시간","끝없이 먹어요 · 먹는 동안 시야와 기척이 닫혀요"],
          ["이럴 때","길목을 막는 문지기를 계속 비켜 세우기"]],
    tip:"아무도 먹지 않으면 바닥에서 사라지지 않아요" },
  catnip:{ em:"🌿", name:"캣닢", tag:"광역 유인",
    rows:[["던지기 사거리","2칸 직선"],
          ["유인 사거리","5칸 · 가장 넓어요"],
          ["효과 시간","4턴 동안 주변 고양이를 전부 끌어요"],
          ["이럴 때","쫓기는 중에도 통하는 비상 탈출 아이템"]],
    tip:"고양이가 물어도 향기는 계속 나요 — 4턴 뒤 사라지면 모두 흩어져요" },
  choco:{ em:"🍫", name:"초콜릿", tag:"1턴 대기",
    rows:[["쓰는 법","인벤토리에서 누르면 조준 없이 바로 먹어요"],
          ["효과","그 자리에서 1턴을 보내요 · 고양이는 한 걸음 더 움직여요"],
          ["이럴 때","순찰 박자를 늦추거나 고양이가 지나가길 기다릴 때"]],
    tip:"고양이 먹이가 아니에요 — 던질 수 없어요",
    rule:"인벤토리에서 누르면 바로 먹고 한 턴을 보내요 · 취소(U)로 되돌릴 수 있어요" }
};

/* ---------------------------- 고양이 상세 정보(보드에서 고양이 칸을 찍으면 뜨는 카드) ----------------------------
   행동 규칙(감시 패턴+감지) · 추적 규칙(들켰을 때) · TMI(성격) 세 행만 보여요 */
var CAT_INFO={
  A:{ name:"구름", tag:"고정 감시",
      rows:[["행동 규칙","한 자리에 앉아 한 방향만 감시해요"],
            ["추적 규칙","발각하면 매 턴 한 칸씩 쫓아와요"],
            ["TMI","경비는 성실하지만 사실 낮잠 시간표를 따로 짜 두었어요"]],
      tip:"" },
  B:{ name:"치즈", tag:"교대 감시",
      rows:[["행동 규칙","매 턴 두 방향을 번갈아 바라봐요"],
            ["추적 규칙","발각하면 대각선까지 매 턴 한 칸씩 쫓아와요"],
            ["TMI","두리번거리는 버릇 덕분에 목이 유난히 유연해요"]],
      tip:"" },
  C:{ name:"쿠키", tag:"왕복 순찰",
      rows:[["행동 규칙","정해진 위치를 왕복하며 순찰해요"],
            ["추적 규칙","발각하면 웅크렸다 다음 턴에 최대 3칸을 뛰어넘어요"],
            ["TMI","가만히 있을 때 부르르 떠는 건 추워서가 아니라 긴장해서래요"]],
      tip:"" }
};

/* ---------------------------- 숲 타일 81칸 ----------------------------
   스테이지 1 승인 그림(games/screenshots/hq-fullmap-aligned-art.png, 1254×1254 · 9×9 정합본)을
   360×360 으로 줄여 40×40 칸 81개로 자른 '그 자리 그대로' 조각이에요 — assets.js TILESPR
   (f_열_행)와 1:1, 칸마다 코드가 하나씩이라 9×9 맵에 그대로 얹으면 원본 그림과 픽셀 단위로 같아요.
   나무·통나무·바위가 2~3칸에 걸쳐 있어도 잘리지 않고, 흙길·폭포·연못 경계도 이어져요.
   rule 은 직전 맵(ec272e1)의 칸별 판정을 그대로 물려받았어요(게임 수치 불변):
   · decor : 사람·고양이 모두 밟는 바닥 (잔디·꽃잔디·흙길)
   · solid : 못 지나가고 시선·기척도 차단 (숲·나무·바위·통나무·폭포)
   · hide  : 사람만 들어가는 은신 수풀 — 시선·기척 차단, 고양이는 못 들어감 (U 타일과 동일)
   · water : 못 지나가지만 시선은 통과 (연못·물가) — 너머로 생선 투척 불가
   이름 뒤 숫자는 원본 그림에서의 칸 위치(열,행)예요. */
var FOREST_TILES={
  "가":{spr:"f_0_0", name:"큰나무 0,0", rule:"solid"},
  "각":{spr:"f_1_0", name:"나무 1,0", rule:"solid"},
  "갂":{spr:"f_2_0", name:"큰나무 2,0", rule:"solid"},
  "갃":{spr:"f_3_0", name:"짙은숲 3,0", rule:"solid"},
  "간":{spr:"f_4_0", name:"짙은숲 4,0", rule:"solid"},
  "갅":{spr:"f_5_0", name:"짙은숲 5,0", rule:"solid"},
  "갆":{spr:"f_6_0", name:"큰나무 6,0", rule:"solid"},
  "갇":{spr:"f_7_0", name:"나무 7,0", rule:"solid"},
  "갈":{spr:"f_8_0", name:"나무 8,0", rule:"solid"},
  "갉":{spr:"f_0_1", name:"짙은숲 0,1", rule:"solid"},
  "갊":{spr:"f_1_1", name:"큰나무 1,1", rule:"solid"},
  "갋":{spr:"f_2_1", name:"수풀 2,1", rule:"solid"},
  "갌":{spr:"f_3_1", name:"흙길모퉁이 3,1", rule:"decor"},
  "갍":{spr:"f_4_1", name:"흙길 4,1", rule:"decor"},
  "갎":{spr:"f_5_1", name:"흙길 5,1", rule:"decor"},
  "갏":{spr:"f_6_1", name:"흙길모퉁이 6,1", rule:"decor"},
  "감":{spr:"f_7_1", name:"통나무 7,1", rule:"solid"},
  "갑":{spr:"f_8_1", name:"나무 8,1", rule:"solid"},
  "값":{spr:"f_0_2", name:"나무 0,2", rule:"solid"},
  "갓":{spr:"f_1_2", name:"큰나무 1,2", rule:"solid"},
  "갔":{spr:"f_2_2", name:"수풀 2,2", rule:"solid"},
  "강":{spr:"f_3_2", name:"흙길 3,2", rule:"decor"},
  "갖":{spr:"f_4_2", name:"꽃잔디 4,2", rule:"decor"},
  "갗":{spr:"f_5_2", name:"잔디 5,2", rule:"decor"},
  "갘":{spr:"f_6_2", name:"흙길 6,2", rule:"decor"},
  "같":{spr:"f_7_2", name:"통나무 7,2", rule:"solid"},
  "갚":{spr:"f_8_2", name:"나무 8,2", rule:"solid"},
  "갛":{spr:"f_0_3", name:"나무 0,3", rule:"solid"},
  "개":{spr:"f_1_3", name:"짙은숲 1,3", rule:"solid"},
  "객":{spr:"f_2_3", name:"수풀 2,3", rule:"solid"},
  "갞":{spr:"f_3_3", name:"흙길 3,3", rule:"decor"},
  "갟":{spr:"f_4_3", name:"꽃잔디 4,3", rule:"decor"},
  "갠":{spr:"f_5_3", name:"잔디 5,3", rule:"decor"},
  "갡":{spr:"f_6_3", name:"흙길 6,3", rule:"decor"},
  "갢":{spr:"f_7_3", name:"통나무 7,3", rule:"solid"},
  "갣":{spr:"f_8_3", name:"나무 8,3", rule:"solid"},
  "갤":{spr:"f_0_4", name:"큰나무 0,4", rule:"solid"},
  "갥":{spr:"f_1_4", name:"이끼바위 1,4", rule:"solid"},
  "갦":{spr:"f_2_4", name:"이끼바위 2,4", rule:"solid"},
  "갧":{spr:"f_3_4", name:"흙길 3,4", rule:"decor"},
  "갨":{spr:"f_4_4", name:"잔디 4,4", rule:"decor"},
  "갩":{spr:"f_5_4", name:"꽃잔디 5,4", rule:"decor"},
  "갪":{spr:"f_6_4", name:"흙길 6,4", rule:"decor"},
  "갫":{spr:"f_7_4", name:"통나무 7,4", rule:"solid"},
  "갬":{spr:"f_8_4", name:"나무 8,4", rule:"solid"},
  "갭":{spr:"f_0_5", name:"나무 0,5", rule:"solid"},
  "갮":{spr:"f_1_5", name:"이끼바위 1,5", rule:"solid"},
  "갯":{spr:"f_2_5", name:"통나무 2,5", rule:"solid"},
  "갰":{spr:"f_3_5", name:"흙길 3,5", rule:"decor"},
  "갱":{spr:"f_4_5", name:"잔디 4,5", rule:"decor"},
  "갲":{spr:"f_5_5", name:"꽃잔디 5,5", rule:"decor"},
  "갳":{spr:"f_6_5", name:"흙길 6,5", rule:"decor"},
  "갴":{spr:"f_7_5", name:"물가 7,5", rule:"water"},
  "갵":{spr:"f_8_5", name:"큰나무 8,5", rule:"solid"},
  "갶":{spr:"f_0_6", name:"큰나무 0,6", rule:"solid"},
  "갷":{spr:"f_1_6", name:"큰나무 1,6", rule:"solid"},
  "갸":{spr:"f_2_6", name:"그루터기 2,6", rule:"solid"},
  "갹":{spr:"f_3_6", name:"흙길 3,6", rule:"decor"},
  "갺":{spr:"f_4_6", name:"잔디 4,6", rule:"decor"},
  "갻":{spr:"f_5_6", name:"잔디 5,6", rule:"decor"},
  "갼":{spr:"f_6_6", name:"흙길 6,6", rule:"decor"},
  "갽":{spr:"f_7_6", name:"폭포 7,6", rule:"solid"},
  "갾":{spr:"f_8_6", name:"이끼바위 8,6", rule:"solid"},
  "갿":{spr:"f_0_7", name:"나무 0,7", rule:"solid"},
  "걀":{spr:"f_1_7", name:"큰나무 1,7", rule:"solid"},
  "걁":{spr:"f_2_7", name:"그루터기 2,7", rule:"solid"},
  "걂":{spr:"f_3_7", name:"흙길모퉁이 3,7", rule:"decor"},
  "걃":{spr:"f_4_7", name:"흙길 4,7", rule:"decor"},
  "걄":{spr:"f_5_7", name:"흙길 5,7", rule:"decor"},
  "걅":{spr:"f_6_7", name:"흙길모퉁이 6,7", rule:"decor"},
  "걆":{spr:"f_7_7", name:"물보라 7,7", rule:"water"},
  "걇":{spr:"f_8_7", name:"연못 8,7", rule:"water"},
  "걈":{spr:"f_0_8", name:"짙은숲 0,8", rule:"solid"},
  "걉":{spr:"f_1_8", name:"바위무더기 1,8", rule:"solid"},
  "걊":{spr:"f_2_8", name:"바위무더기 2,8", rule:"solid"},
  "걋":{spr:"f_3_8", name:"수풀 3,8", rule:"solid"},
  "걌":{spr:"f_4_8", name:"수풀 4,8", rule:"solid"},
  "걍":{spr:"f_5_8", name:"통나무 5,8", rule:"solid"},
  "걎":{spr:"f_6_8", name:"통나무 6,8", rule:"solid"},
  "걏":{spr:"f_7_8", name:"수련 7,8", rule:"water"},
  "걐":{spr:"f_8_8", name:"수련 8,8", rule:"water"}
};

/* ---- 2레이어 타일: 지형 × 구조물 조합 (코드 181~240) ----
   칸 하나는 지형(밑바닥) + 구조물(위에 얹는 그림) 두 층이에요.
   에디터에서 각 층을 따로 칠하고, 조합은 순서가 고정돼 코드가 안정적이에요:
   코드 = 181 + 지형번호*15 + 구조물번호 (지형: 잔디0·흙길1·숲바닥2·물3) */
var LAYER_TERR=["grass","dirt","floor","water"];
var LAYER_FEAT=[null,"ob_tree_big","ob_tree","ob_tree_wide","ob_pine","ob_pine_wide","ob_pine_wide2","ob_bush","ob_scrub",
                "ob_rock","ob_stone","ob_log","ob_stump",
                "ob_fern","ob_tower","ob_flower_p","ob_flower_w","ob_shroom","ob_sapling","ob_button"];
var TERR_NAME={grass:"잔디",dirt:"흙길",floor:"숲바닥",water:"물"};
var FEAT_NAME={ob_tree_big:"큰나무",ob_tree:"나무(넓)",ob_tree_wide:"나무(2칸)",ob_pine:"침엽수",ob_pine_wide:"큰침엽수",ob_pine_wide2:"침엽수(2칸)",
               ob_bush:"덤불",ob_scrub:"수풀",
               ob_rock:"바위",ob_stone:"돌(2×2)",ob_log:"통나무",ob_logw:"통나무(2칸)",ob_stump:"그루터기",
               ob_fern:"고사리",ob_tower:"캣타워",ob_flower_p:"보라꽃",ob_flower_w:"흰꽃",ob_shroom:"버섯",ob_sapling:"아기나무",ob_button:"나무 버튼",ob_sbutton:"돌 버튼",ob_sdoor:"돌 문",ob_door:"나무 문"};
var FEAT_RULE={ob_tree_big:"solid",ob_tree:"solid",ob_tree_wide:"solid",ob_pine:"solid",ob_pine_wide:"solid",ob_pine_wide2:"solid",
               ob_bush:"hide",ob_scrub:"solid",
               ob_rock:"solid",ob_stone:"solid",ob_log:"solid",ob_logw:"solid",ob_stump:"low",
               ob_fern:"decor",ob_tower:"decor",ob_flower_p:"decor",ob_flower_w:"decor",ob_shroom:"decor",ob_sapling:"solid",
               ob_button:"button",ob_sbutton:"sbutton",ob_sdoor:"sdoor",ob_door:"door"};
/* 코드 칸(왼쪽 위 앵커)부터 우·하·우하까지 2×2 발자취를 차지하는 구조물 — 이동·시선 모두 막아요 */
var FEAT_BLOCK2={ob_stone:1};
/* 코드 칸(왼쪽 앵커)부터 오른쪽 칸까지 가로 2칸 발자취를 차지하는 구조물 */
var FEAT_SPAN2={ob_tree_wide:1,ob_pine_wide2:1,ob_logw:1};
/* 구조물을 레거시 칸에 올릴 때의 기본 지형 — 나무·돌류는 숲바닥, 꽃·캣타워는 잔디 */
var FEAT_TERR={ob_tree_big:"floor",ob_tree:"floor",ob_tree_wide:"floor",ob_pine:"floor",ob_pine_wide:"floor",ob_pine_wide2:"floor",
               ob_bush:"floor",ob_scrub:"floor",
               ob_rock:"floor",ob_stone:"floor",ob_log:"floor",ob_logw:"floor",ob_sbutton:"floor",ob_sdoor:"floor",ob_stump:"floor",ob_fern:"floor",
               ob_shroom:"floor",ob_tower:"grass",ob_flower_p:"grass",ob_flower_w:"grass",ob_sapling:"floor",ob_button:"grass",ob_door:"grass"};
(function(){
  for(var t=0;t<LAYER_TERR.length;t++)for(var f=0;f<LAYER_FEAT.length;f++){
    var code=181+t*20+f, ch=String.fromCharCode(0xAC00+code-100), ft=LAYER_FEAT[f];
    FOREST_TILES[ch]=ft?{terrain:LAYER_TERR[t],feat:ft,name:FEAT_NAME[ft],rule:FEAT_RULE[ft],block2:!!FEAT_BLOCK2[ft],span2:!!FEAT_SPAN2[ft]}
                       :{terrain:LAYER_TERR[t],name:TERR_NAME[LAYER_TERR[t]],
                         rule:LAYER_TERR[t]==="water"?"water":"decor"};
  }
})();
/* ---- 연동 동적 타일: 나무 버튼·나무 문 — 둘 다 구조물(feat)이라 바닥 지형을 마음대로 고를 수 있어요 ----
   버튼(ob_button)은 LAYER_FEAT 19번 슬롯이라 위 루프가 지형별 조합(200·220·240·260)을 자동 생성해요.
   문(ob_door)은 지형별 슬롯이 모자라 수동 조합(262~265)을 만들어요 — 코드는 안정적 식별자일 뿐,
   지형·구조물 판정은 FOREST_TILES 조회로만 하니 공식 밖 코드도 문제없어요.
   버튼은 사람·고양이가 올라서면 눌리고(rule 판정은 model.js가 동적으로 해요),
   문은 맵의 버튼이 전부 동시에 눌려 있을 때만 열려요. */
(function(){
  for(var t2=0;t2<LAYER_TERR.length;t2++){
    FOREST_TILES[String.fromCharCode(0xAC00+162+t2)]={terrain:LAYER_TERR[t2],feat:"ob_door",name:FEAT_NAME.ob_door,rule:"door"};
  }
})();
(function(){
  for(var t3=0;t3<LAYER_TERR.length;t3++){
    FOREST_TILES[String.fromCharCode(0xAC00+166+t3)]={terrain:LAYER_TERR[t3],feat:"ob_logw",name:FEAT_NAME.ob_logw,rule:FEAT_RULE.ob_logw,span2:true};
  }
})();
/* 돌 버튼·돌 문 — 한번 조건이 충족돼 열리면 다시 닫히지 않는 영구 개방형 (model.js의 st.stoneOpen 걸쇠 참조) */
(function(){
  for(var t4=0;t4<LAYER_TERR.length;t4++){
    FOREST_TILES[String.fromCharCode(0xAC00+170+t4)]={terrain:LAYER_TERR[t4],feat:"ob_sbutton",name:FEAT_NAME.ob_sbutton,rule:"sbutton"};
    FOREST_TILES[String.fromCharCode(0xAC00+174+t4)]={terrain:LAYER_TERR[t4],feat:"ob_sdoor",name:FEAT_NAME.ob_sdoor,rule:"sdoor"};
  }
})();

/* 지형+구조물 조합에 맞는 타일 문자를 찾아요 */
function tileForLayers(terrain,feat){
  for(var k in FOREST_TILES){
    var f=FOREST_TILES[k];
    if(f.terrain===terrain&&(f.feat||null)===(feat||null)) return k;
  }
  return null;
}

/* ---- 타일 숫자 코드 (저장·임포트/익스포트 전용) ----
   첫 자리가 테마 번호예요 — 숲은 1. 숲 타일 코드는 100 + 칸 번호(y*9+x):
   100=(0,0) … 108=(8,0), 109=(0,1) … 180=(8,8).
   내부 표현(st.grid·draft.map·FOREST_TILES 키)은 지금처럼 한 글자 문자 그대로예요.
   실내·특수 레거시 타일(. # ~ X S T B W ^ H U 와 P/G 표기)은 그대로 써요. */
function tileCodeToCh(v){
  if(typeof v==="number"&&Number.isInteger(v)&&v>=100&&v<400){
    var ch=String.fromCharCode(0xAC00+v-100);
    return FOREST_TILES[ch]?ch:null;
  }
  if(typeof v==="string"&&v.length===1) return v;
  return null;
}
function tileChToCode(ch){
  if(typeof ch==="string"&&ch.length===1&&FOREST_TILES[ch]){ return 100+(ch.charCodeAt(0)-0xAC00); }
  return ch;
}
function mapRowToChars(row){
  if(typeof row==="string") return row;
  if(!Array.isArray(row)) return null;
  var s="";
  for(var i=0;i<row.length;i++){ var ch=tileCodeToCh(row[i]); if(ch==null) return null; s+=ch; }
  return s;
}
function mapRowToCodes(str){
  var out=[];
  for(var i=0;i<str.length;i++) out.push(tileChToCode(str.charAt(i)));
  return out;
}

/* 지형 이름 → 그 지형만 깐 '평지' 타일 문자 (feat 없는 첫 타일) — 도구 아이콘 배경용 */
var TERRAIN_BASE={};
for(var _tb in FOREST_TILES){
  var _tf=FOREST_TILES[_tb];
  if(_tf.terrain&&!_tf.feat&&!TERRAIN_BASE[_tf.terrain]) TERRAIN_BASE[_tf.terrain]=_tb;
}
function terrainBaseChar(t){ return TERRAIN_BASE[t]||null; }

/* ---- 타일 세트: 한 클릭에 여러 칸을 칠하는 스탬프 ----
   at = 원본 9×9 시트의 왼쪽 위 좌표, w/h = 칸 수.
   칸 하나하나는 시트의 같은 자리 타일(코드 100+번호)이에요.
   tileSetCells → [{dx,dy,ch}] (ch = 내부 한 글자 문자) */
var TILE_SETS=[
  {name:"큰나무", at:[0,0], w:2, h:3}
];
function tileSetCells(set){
  var out=[];
  for(var j=0;j<set.h;j++) for(var i=0;i<set.w;i++){
    var ch=tileCodeToCh(100+(set.at[1]+j)*9+set.at[0]+i);
    if(ch) out.push({dx:i,dy:j,ch:ch});
  }
  return out;
}

/* 스테이지 1 숲 공터 — 81칸 전부 원본 그림의 같은 좌표 조각(위 FOREST_TILES)이라
   보드가 승인 그림과 픽셀 단위로 같아요. 판정은 예전과 똑같아요(이동 28칸·막힘 53칸).
   아래 주석의 그림은 칸별 규칙이에요 — · 통행 / ■ 막힘 / ≈ 물(시선 통과).
   row0 ■■■■■■■■■
   row1 ■■■····■■
   row2 ■■■····■■
   row3 ■■■····■■
   row4 ■■■····■■
   row5 ■■■····≈■
   row6 ■■■····■■
   row7 ■■■····≈≈
   row8 ■■■■■■■≈≈
*/

/* ---------------------------- 스테이지 데이터 ---------------------------- */
var STAGES=[
 { /* 스테이지 1 숲 공터 — 흙길(201) 공터를 침엽수·바위·그루터기 테두리가 둘러싼 맵. */
   name:"고양이 사이로", theme:{},
   map:[[225,221,230,221,221,221,230,221,226],
        [227,221,201,201,201,201,201,227,221],
        [226,221,201,201,201,201,201,221,226],
        [227,221,201,201,201,201,201,227,221],
        [226,221,201,201,201,201,201,221,226],
        [227,221,201,201,201,201,201,227,221],
        [226,221,201,201,201,201,201,221,226],
        [227,221,201,201,201,201,201,227,221],
        [226,221,233,221,221,221,233,221,226]],
   start:[6,7], goalPos:[3,1], maxTurns:20,
   cats:[{type:"A",x:3,y:6,dir:0},{type:"A",x:6,y:2,dir:3}],
   pickups:[], hint:"" },
   {
   name:"숲길", theme:{},
   map:[[222,221,232,221,221,222,201,221,223],
        [221,221,221,222,224,221,201,227,221],
        [224,221,226,221,222,233,201,221,221],
        [232,222,221,224,221,225,201,268,221],
        [221,221,221,222,201,201,201,221,221],
        [222,224,221,221,201,233,201,227,221],
        [227,221,224,221,201,230,201,232,222],
        [201,201,201,201,201,201,201,201,201],
        [230,230,221,230,221,230,221,230,221]],
   start:[1,7], goalPos:[6,1], maxTurns:20,
   cats:[{type:"A",x:6,y:5,dir:3}],
   pickups:[{x:2,y:7,kind:"small"}],
   hint:"" },
 { name:"연쇄 먹이", theme:{},
   map:[[227,221,221,221,221,221,221,224,221],
        [221,223,201,201,201,201,230,221,234],
        [224,221,231,221,233,201,227,221,221],
        [227,221,221,221,233,201,230,221,221],
        [221,222,201,201,201,201,233,224,221],
        [224,221,201,231,221,201,230,221,236],
        [221,222,201,221,221,201,227,221,221],
        [227,221,201,201,201,201,234,231,221],
        [221,222,221,221,221,221,221,221,221]],
   start:[2,7], goalPos:[2,1], maxTurns:20,
   cats:[{type:"A",x:5,y:4,dir:3}],
   pickups:[{x:3,y:7,kind:"small"},{x:4,y:7,kind:"small"}], hint:"" },
 {
   /* 스테이지 4 복도 순찰 — 아기나무 울타리 사이 흙길 복도를 C형이 왕복하고, A형이 출구를 지켜요. */
   name:"복도 순찰", theme:{},
   map:[[225,234,234,234,234,234,234,234,225],
        [225,221,221,221,221,201,231,221,225],
        [225,224,221,224,221,201,221,221,225],
        [225,201,201,201,201,201,201,234,225],
        [225,239,239,233,239,239,201,239,225],
        [225,201,201,201,201,201,201,201,225],
        [225,239,239,228,239,239,201,239,225],
        [225,201,201,201,201,201,201,201,225],
        [225,201,234,234,234,234,234,234,225]],
   start:[1,7], goalPos:[5,1], maxTurns:20,
   cats:[{type:"A",x:5,y:2,dir:0},{type:"C",x:1,y:5,dir:1,patrol:[[1,5],[7,5]]}],
   pickups:[{x:2,y:7,kind:"big"}] },
   {
   name:"캣잎 유도", theme:{"T":"table","~":"rug"},
   map:[[221,221,221,221,221,221,221,221,221],
        [221,221,221,221,221,221,221,221,221],
        [221,221,221,221,221,221,221,221,221],
        [221,221,221,221,221,221,221,221,221],
        [221,230,221,221,221,221,221,230,221],
        [221,221,221,221,221,221,221,221,221],
        [221,221,221,221,221,221,221,221,221],
        [221,221,221,221,230,221,221,221,221],
        [221,221,221,221,221,221,221,221,221]],
   start:[1,7], goalPos:[2,1], maxTurns:30,
   cats:[{type:"B",x:3,y:5,dir:3,dirs:[3,2]},
         {type:"B",x:5,y:5,dir:1,dirs:[1,2]},
         {type:"B",x:5,y:3,dir:1,dirs:[1,2]},
         {type:"C",x:3,y:3,dir:3,patrol:[[3,3],[3,3]]},
         {type:"C",x:4,y:2,dir:0,patrol:[[4,2],[4,2]]}],
   pickups:[{x:0,y:8,kind:"choco"},{x:8,y:8,kind:"choco"},{x:8,y:0,kind:"catnip"}],
   hint:"" },
    {
   name:"시선가리막", theme:{},
   map:[[226,225,225,225,207,221,225,225,226],
        [225,221,221,221,201,221,221,221,225],
        [221,221,221,221,201,221,221,221,226],
        [221,221,221,221,201,221,221,221,227],
        [221,221,221,221,201,221,221,239,225],
        [221,221,221,221,201,221,221,221,227],
        [221,221,221,221,201,221,221,221,225],
        [221,221,221,221,201,221,221,221,225],
        [268,221,268,221,267,221,268,221,225]],
   start:[7,7], goalPos:[7,1], maxTurns:30,
   cats:[{type:"B",x:6,y:4,dir:0,dirs:[0,2]},
         {type:"B",x:5,y:4,dir:0,dirs:[0,2]},
         {type:"B",x:4,y:4,dir:0,dirs:[0,2]},
         {type:"B",x:3,y:4,dir:0,dirs:[0,2]},
         {type:"B",x:2,y:4,dir:0,dirs:[0,2]},
         {type:"C",x:2,y:5,dir:2,patrol:[[2,5],[6,5]]},
         {type:"C",x:6,y:3,dir:2,patrol:[[6,3],[2,3]]}],
   pickups:[{x:7,y:6,kind:"choco"}],
   hint:"" },
    {
   name:"버튼 타이밍", theme:{},
   map:[[226,225,225,225,225,225,225,225,226],
        [225,201,201,201,230,221,201,201,225],
        [226,201,228,201,230,201,201,221,226],
        [225,201,233,201,230,201,221,221,226],
        [226,201,233,201,230,263,230,230,226],
        [225,201,228,201,221,201,201,221,225],
        [226,220,233,201,221,221,201,221,226],
        [225,201,233,201,201,201,201,221,225],
        [226,201,233,230,239,230,239,233,226]],
   start:[1,7], goalPos:[7,1], maxTurns:26,
   cats:[{type:"A",x:1,y:8,dir:0}],
   pickups:[],
   hint:"" },
   {
   name:"여러개의 버튼", theme:{},
   map:[[223,223,223,223,223,223,223,223,223],
        [221,233,225,221,221,221,225,233,221],
        [221,233,225,221,221,221,225,233,221],
        [221,233,225,225,264,225,225,233,221],
        [221,233,221,221,240,221,221,233,221],
        [221,233,221,221,221,221,221,233,221],
        [240,233,221,221,221,221,221,233,240],
        [221,233,221,221,221,221,221,233,221],
        [221,233,221,221,221,221,221,233,221]],
   start:[4,7], goalPos:[4,1], maxTurns:30,
   cats:[{type:"C",x:0,y:8,dir:0,patrol:[[0,8],[0,1]]},
         {type:"C",x:8,y:1,dir:2,patrol:[[8,8],[8,1]]}],
   pickups:[{x:4,y:6,kind:"big"}],
   hint:"🌿 캣닢 하나로 문지기와 순찰을 한꺼번에 꺼내요 · 4턴 안에 빠져나가세요" },
 {
  /* 스테이지 9 정면 돌파 — 틈(4~5,3)을 내려다보는 문지기 A1(4,1)과 골대 앞 복도(6,2)를 지키는
     문지기 A2(6,1). 작은 생선 하나로 틈 문지기를 꺼내고, 건너편에서 두 번째 생선으로
     골 문지기를 꺼내야 통과해요 — 생선 두 개가 모두 필요해요. */
   name:"정면 돌파", theme:{},
   map:[[226,225,225,225,225,225,225,225,226],
        [225,221,221,221,221,221,221,221,225],
        [226,221,221,221,221,221,221,221,226],
        [225,239,239,239,201,201,239,239,225],
        [226,221,221,221,201,221,221,221,226],
        [225,221,234,221,201,221,234,221,225],
        [226,221,221,221,201,221,221,221,226],
        [225,201,201,201,201,201,201,201,225],
        [226,233,221,230,221,230,221,233,226]],
   start:[4,7], goalPos:[7,1], maxTurns:28,
   cats:[{type:"A",x:4,y:1,dir:2},{type:"A",x:6,y:1,dir:2}],
   pickups:[{x:1,y:7,kind:"small"},{x:7,y:7,kind:"small"}],
   hint:"🐟 생선 두 개로 문지기들을 꺼내고 — 유인이 풀리기 전에 달려요" },

 {
   /* 스테이지 10 숲길 끝 — 종합. 세로 울타리(x=4) 틈(4,5) 너머는 치즈(B)의 교차 감시와
     출구 골방을 도는 쿠키(C) 순찰. 캣닢으로 치즈를 끌어내고, 순찰이 골방을 비운 틈에
     출구로 빠져나가요. */
   name:"숲길 끝", theme:{},
   map:[[226,225,225,225,225,225,225,225,227],
        [227,221,221,221,239,221,221,221,226],
        [226,221,221,221,239,221,221,221,227],
        [227,221,221,221,239,221,221,221,226],
        [226,221,221,221,239,221,221,221,227],
        [227,221,221,221,201,221,221,221,226],
        [226,221,221,221,239,221,221,221,227],
        [226,221,201,201,201,239,221,221,226],
        [226,233,221,230,221,230,221,233,226]],
   start:[4,7], goalPos:[7,1], maxTurns:25,
   cats:[{type:"B",x:5,y:3,dir:2,dirs:[2,0]},{type:"C",x:6,y:1,dir:1,patrol:[[6,1],[7,3]]}],
   pickups:[{x:1,y:7,kind:"small"},{x:7,y:7,kind:"catnip"}],
   hint:"" },
  {
   name:"이중 버튼", theme:{},
   map:[[223,223,223,223,223,223,223,223,223],
        [223,221,221,221,221,221,223,221,223],
        [223,221,221,221,221,221,223,264,223],
        [223,201,201,201,221,221,221,201,223],
        [223,201,222,201,221,201,201,201,223],
        [223,220,201,201,221,201,222,201,223],
        [223,221,221,201,201,201,201,220,223],
        [223,221,221,201,221,221,221,221,223],
        [223,201,201,201,221,221,221,221,223]],
   start:[1,8], goalPos:[7,1], maxTurns:30,
   cats:[{type:"C",x:3,y:3,dir:0,patrol:[[3,3],[1,5]]},
         {type:"C",x:5,y:6,dir:0,patrol:[[5,6],[7,4]]}],
   pickups:[{x:4,y:5,kind:"small"}],
   hint:"🌿 캣닢 하나로 문지기와 순찰을 한꺼번에 꺼내요 · 4턴 안에 빠져나가세요" },
];

