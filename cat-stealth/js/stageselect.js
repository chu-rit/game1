"use strict";
/* ================= 스테이지 선택 화면 (숲길 월드맵) =================
   시작하기(또는 Enter) → 타이틀 수풀 아웃트로 → 이 화면 → 길 위 숫자 노드 탭 → 바로 게임
   ‹ 타이틀(또는 Esc) → 타이틀 화면으로 돌아가요. 인게임 HUD 의 ‹ 목록 은 openStageSelect("ingame") 로 열려요.

   배경은 이 화면 전용 숲길 그림 한 장이에요. 화면 아래에서 시작해 위로 S자로 굽이치는
   흙길이 그림 안에 이미 그려져 있고, 길은 위 가장자리 밖으로 이어져요.
   노드·이름표는 DOM 이라 터치·키보드 포커스·Galmuri 폰트가 그대로 살아 있고,
   좌표(NODE_POS)는 그림 기준 % 라서 배경과 1:1 로 맞물려요.

   지도는 스크롤이 아니라 **페이지**예요. 스테이지 10개(그림 한 장)가 한 구역이고,
   11번부터는 다음 구역 — 모든 구역이 **같은 자리에 포개져** 있고 한 번에 한 구역만 보여요.
   넘어갈 땐 그림을 위아래로 밀지 않아요(맞닿은 경계가 드러나니까): 지금 구역이 살짝 줄며
   어두워지고, 새 구역이 짙은 숲(#0d150c) 너머에서 1.03배 → 1.00배로 떠오르며 나타나요.
   1번이 맨 아래, 위로 갈수록 다음 스테이지.
   넘기는 방법은 두 가지 — 위/아래로 쓸어넘기기(끌지 않고, 뗀 자리만 보고 한 번 전환)와
   오른쪽 가장자리의 작은 나무 화살표 버튼(지금 갈 수 있는 방향만 보여요).

   해금 규칙: 클리어한 스테이지는 언제나 열리고,
              아직 클리어하지 않은 스테이지는 앞번호부터 3개까지만 열려요.
   클리어 기록은 js/controller.js 가 클리어 확정 시 localStorage "tp_cleared" 에 남기고
   ({스테이지 인덱스: {bestMs, bestTurns}}), 이 화면이 그걸 읽어요. */
(function(){
  var el=document.getElementById("stageSel");
  if(!el) return;
  /* 에디터 테스트 플레이(iframe)에서는 인트로·선택 화면 없이 바로 테스트 */
  if(typeof EDITOR_PLAYTEST!=="undefined"&&EDITOR_PLAYTEST){ el.classList.add("hidden"); return; }

  var map=document.getElementById("ssMap");
  var pages=document.getElementById("ssPages");
  var prog=document.getElementById("ssProg");
  var foot=document.getElementById("ssFoot");
  var veil=document.getElementById("ssVeil");   /* 게임 진입 때 덮는 짙은 숲 막 */
  var back=document.getElementById("ssBack");
  var navUp=document.getElementById("ssUp");
  var navDown=document.getElementById("ssDown");
  var FOOT_NOTE=foot?foot.textContent:"";
  var open=false, entering=false, leaving=false, footTmr=0, transTmr=0, animating=false;
  var enterTimers=[], leaveTimers=[];
  var FADE_MS=340;             /* 구역 전환 한 번 = 340ms */
  var origin="title";          /* 어디서 들어왔나 — "title" | "ingame" (인게임 HUD 의 ‹ 목록) */
  var zone=0;                  /* 지금 펼쳐진 구역 — 맨 아래(1~10)가 0, 위로 갈수록 +1 */

  /* 그림 한 장(stage-map-bg.png) 위 흙길 좌표 — 그림 기준 %.
     1번이 아래 입구, 10번이 위 숲길 끝. 순서대로 이으면 낮은 곳에서 숲 위쪽으로
     구불구불 올라가는 S자 길이 돼요. 그림을 새로 그리면 이 값만 옮겨 적으면 돼요. */
  var NODE_POS=[
    {x:47.4, y:90.0 },
    {x:39.7, y:81.75},
    {x:54.5, y:73.5 },
    {x:61.3, y:65.25},
    {x:36.0, y:57.0 },
    {x:43.0, y:48.75},
    {x:58.3, y:40.5 },
    {x:56.7, y:32.25},
    {x:38.5, y:24.0 },
    {x:58.9, y:15.75}
  ];
  var BAND=NODE_POS.length;        /* 그림 한 장에 담기는 스테이지 수 */

  function readCleared(){
    try{
      var all=JSON.parse(localStorage.getItem("tp_cleared")||"{}");
      return (all&&typeof all==="object")?all:{};
    }catch(e){ return {}; }
  }
  /* 미클리어 스테이지는 앞번호부터 최대 3개까지 열어요 */
  function unlockMap(cleared){
    var m=[], left=3;
    for(var i=0;i<STAGES.length;i++){
      if(cleared[i]){ m[i]=true; continue; }
      if(left>0){ m[i]=true; left--; } else m[i]=false;
    }
    return m;
  }
  function esc(s){
    return String(s).replace(/[&<>\"]/g,function(c){
      return ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"})[c];
    });
  }
  function bestText(rec){
    if(!rec) return "";
    var tm=(rec.bestMs!=null&&isFinite(rec.bestMs))
      ?((typeof cwTimeText==="function")?cwTimeText(rec.bestMs):"--") : "--";
    var tn=(rec.bestTurns!=null&&isFinite(rec.bestTurns))?(rec.bestTurns+"턴") : "--";
    return "최고 "+tm+" · "+tn;
  }

  /* ---------- 지도 기하 ----------
     한 구역(그림 한 장) = 화면 높이. 모든 구역이 같은 자리에 포개져 있어요. */
  function pageH(){ return (map&&map.clientHeight)||844; }
  function bandCount(){ return Math.max(1,Math.ceil(STAGES.length/BAND)); }
  function clampZone(b){ return Math.max(0,Math.min(bandCount()-1,b)); }

  /* ---------- 노드 ---------- */
  function render(){
    var h=pageH(), nb=bandCount(), i, b;
    zone=clampZone(zone);
    /* 화면 높이에 맞춰 배지·이름표 크기를 한 단계씩 줄여요(노치 안전영역 포함) */
    el.classList.toggle("compact",h<720&&h>=640);
    el.classList.toggle("tight",h<640);

    var cleared=readCleared(), unlock=unlockMap(cleared), nClear=0, nextIdx=-1;
    for(i=0;i<STAGES.length;i++){ if(cleared[i]) nClear++; }
    for(i=0;i<STAGES.length;i++){ if(!cleared[i]&&unlock[i]){ nextIdx=i; break; } }

    var html="";
    /* 위 구역부터 그려요 — 위쪽 숲이 지도에서 먼저 오는 순서 그대로 */
    for(b=nb-1;b>=0;b--){
      var inner="", flip=(b%2===1);
      for(i=0;i<STAGES.length;i++){
        if(Math.floor(i/BAND)!==b) continue;
        var p=NODE_POS[i%BAND];
        var rec=cleared[i], isClear=!!rec;
        var cls=isClear?"clear":(unlock[i]?"open":"lock");
        var state=isClear?("클리어 · "+bestText(rec)):(unlock[i]?"도전 가능":"잠김");
        var kids='<span class="ss-num">'+(i+1)+'</span>'+
                 '<span class="ss-lbl">'+esc(STAGES[i].name)+'</span>';
        if(isClear) kids+='<span class="ss-star" aria-hidden="true">★</span>';
        if(!isClear&&!unlock[i]){
          kids+='<svg class="ss-lk" viewBox="0 0 9 10" aria-hidden="true">'+
                '<path d="M2 4.2V2.6a2.5 2.5 0 0 1 5 0v1.6" fill="none" stroke="currentColor" stroke-width="1.5"/>'+
                '<rect x="1" y="4.2" width="7" height="5.2" fill="currentColor"/></svg>';
        }
        inner+='<button type="button" class="ss-node '+cls+(i===nextIdx?" next":"")+'"'+
               ' data-i="'+i+'" style="left:'+(flip?(100-p.x):p.x).toFixed(2)+'%;top:'+p.y.toFixed(3)+'%"'+
               ' aria-label="스테이지 '+(i+1)+' '+esc(STAGES[i].name)+' — '+esc(state)+'">'+
               kids+'</button>';
      }
      html+='<div class="ss-page'+(b===zone?" on":"")+'" data-b="'+b+'"'+
            ' aria-hidden="'+(b===zone?"false":"true")+'">'+
            '<div class="ss-band'+(flip?" flip b2":"")+'"></div>'+
            '<div class="ss-nodes">'+inner+'</div></div>';
    }
    if(pages){
      clearAnim();
      pages.innerHTML=html;
      for(i=0;i<pages.children.length;i++){
        pages.children[i].inert=(parseInt(pages.children[i].getAttribute("data-b"),10)!==zone);
      }
    }
    if(prog) prog.innerHTML='<b>'+nClear+'</b> / '+STAGES.length+' ★';
    syncNav();
  }

  /* ---------- 구역 넘기기 — 제자리 교차 페이드 ----------
     모든 구역은 같은 자리(inset:0)에 포개져 있고, 지금 구역만 보여요.
     넘어갈 땐 두 그림을 위아래로 밀지 않아요 — 맞닿은 경계가 그대로 드러나니까요.
     지금 구역은 살짝 줄어들며(1.00 → 0.96) 어두워져 사라지고,
     새 구역은 짙은 숲(#0d150c) 막 너머에서 1.03배 → 1.00배로 떠오르며 나타나요.
     두 그림이 겹치는 순간은 그 숲 막이 덮으므로 경계선이 1px 도 안 보여요. */
  function pageEls(){ return pages?pages.children:[]; }
  function elFor(b){
    var els=pageEls();
    for(var i=0;i<els.length;i++){
      if(parseInt(els[i].getAttribute("data-b"),10)===b) return els[i];
    }
    return null;
  }
  /* 지금 구역 하나만 보이게 — 나머지는 opacity 0 + 탭·포커스 차단 */
  function markActive(b){
    var els=pageEls();
    for(var i=0;i<els.length;i++){
      var bi=parseInt(els[i].getAttribute("data-b"),10), on=(bi===b);
      els[i].classList.toggle("on",on);
      els[i].setAttribute("aria-hidden",on?"false":"true");
      els[i].inert=!on;
    }
  }
  /* 전환 클래스·타이머를 걷고, 지금 구역에 딱 붙여요 */
  function clearAnim(){
    if(transTmr){ clearTimeout(transTmr); transTmr=0; }
    if(pages){
      pages.classList.remove("anim");
      for(var i=0;i<pages.children.length;i++){
        pages.children[i].classList.remove("out","in","prep");
      }
    }
    if(map) map.classList.remove("shifting");
    animating=false;
  }
  function transitionTo(from,to){
    clearAnim();
    var a=elFor(from), b=elFor(to);
    if(!pages||!a||!b){ markActive(to); return; }
    /* 시작 상태 고정 — 지금 구역은 그대로 보이고, 새 구역은 투명하게 위에 앉아요 */
    markActive(from);
    b.classList.remove("on");
    b.classList.add("prep");
    b.setAttribute("aria-hidden","true");
    a.inert=true; b.inert=true;
    void pages.offsetWidth;
    pages.classList.add("anim");
    if(map) map.classList.add("shifting");      /* 짙은 숲 막이 덮었다 걷혀요 */
    a.classList.remove("on"); a.classList.add("out");
    b.classList.remove("prep"); b.classList.add("in");
    animating=true;
    transTmr=setTimeout(function(){ clearAnim(); markActive(zone); },FADE_MS);
  }
  function syncNav(){
    var nb=bandCount();
    if(navUp&&navUp.classList) navUp.classList.toggle("off",zone>=nb-1);
    if(navDown&&navDown.classList) navDown.classList.toggle("off",zone<=0);
  }
  function goZone(to){
    if(entering||leaving) return;
    to=clampZone(to);
    if(to===zone) return;
    var from=zone;
    /* 넘어가는 중에 또 넘기면 진행 중인 전환을 지금 구역에 붙이고 새로 시작해요 */
    if(animating){ clearAnim(); markActive(from); }
    zone=to;
    syncNav();
    transitionTo(from,to);
  }

  /* 시작할 때 어느 구역을 펼칠까 —
     처음 들어왔을 땐 지금 풀고 있는(가장 앞의 미클리어) 스테이지가 속한 구역,
     인게임 ‹ 목록 으로 돌아왔을 땐 방금 플레이한 스테이지가 속한 구역이에요.
     (아직 1~10 구간이면 늘 1구역) */
  function initialZone(){
    var idx=-1;
    if(origin==="ingame"&&typeof G!=="undefined"&&G&&G.stageIdx!=null&&G.stageIdx>=0){
      idx=G.stageIdx;
    }else{
      var cleared=readCleared(), unlock=unlockMap(cleared);
      for(var i=0;i<STAGES.length;i++){ if(!cleared[i]&&unlock[i]){ idx=i; break; } }
      if(idx<0) idx=STAGES.length-1;        /* 전부 클리어했으면 마지막 스테이지 구역 */
    }
    return clampZone(Math.floor(idx/BAND));
  }

  /* ---------- 열기 / 닫기 ---------- */
  function openSelect(from){
    if(open||entering) return;
    open=true;
    if(veil) veil.classList.remove("busy");      /* 전환 막의 탭 잠금은 지도가 뜬 시점에 풀려요 */
    origin=(from==="ingame")?"ingame":"title";
    if(footTmr){ clearTimeout(footTmr); footTmr=0; }
    if(foot) foot.textContent=FOOT_NOTE;
    el.classList.remove("hidden");
    void el.offsetWidth;              /* 지도 크기를 재려면 먼저 보여야 해요 */
    zone=initialZone();
    render();
    el.classList.add("open");
    el.setAttribute("aria-hidden","false");
  }
  function closeSelect(){
    if(!open) return;
    open=false;
    el.classList.remove("open");
    el.setAttribute("aria-hidden","true");
    setTimeout(function(){ if(!open) el.classList.add("hidden"); },240);
  }
  /* ---------- 게임 진입 전환 ----------
     노드를 누르면 ① 그 노드가 살짝 눌렸다 금빛으로 번지고(110ms),
     ② 짙은 숲(#0d150c) 막(#ssVeil)이 부드럽게 덮이며 지도가 살짝 커져(1.04) 사라져요(260ms),
     ③ 막이 다 덮인 순간 지도는 걷고 판이 드러난 뒤(50ms),
     ④ 막이 걷히며 게임 보드가 나타나요(260ms). 누른 순간부터 약 680ms.
     급하게 확 바뀌지 않고 묵직하게 넘어가는 호흡이에요 — 시간 값은 여기 한 곳에서만 고쳐요.
     구역 전환과 같은 숲 막·톤을 쓰고, 전환 중에는 entering 잠금으로 이중 진입을 막아요.
     판 준비(startStageNow)는 막이 반쯤 덮인 뒤(ENTER_PREP) 미리 해 둬요 — 지도(z40)가 아직
     위를 덮고 있어서 준비 화면은 보이지 않고, 판을 그리는 시간이 전환 길이에 더해지지 않아요.
     준비가 느린 기기에서는 막이 다 덮인 뒤에 끝나고, 그 다음에 지도를 걷고 막을 걷어요. */
  var ENTER_PRESS=110, ENTER_PREP=60, ENTER_COVER=260, ENTER_HOLD=50, ENTER_LIFT=260;
  function liftVeil(node){
    if(veil) veil.classList.remove("on");        /* 막이 걷히며 게임 보드가 드러나요 */
    enterTimers.push(setTimeout(function(){
      entering=false; enterTimers=[];
      if(node) node.classList.remove("hit");
      if(veil) veil.classList.remove("on","busy");   /* 막이 다 걷힌 뒤에 게임 입력을 열어요 */
    },ENTER_LIFT));
  }
  function beginStage(i){
    open=false;
    el.classList.remove("open","entering");
    el.classList.add("hidden");
  }
  /* 판만 미리 만들어 둬요 — 지도(z40)가 위를 덮고 있는 동안이라 준비 장면은 보이지 않아요.
     고른 스테이지는 아웃트로 없이 바로 시작해요 (js/start.js) */
  function prepStage(i){
    if(typeof window.startStageNow==="function"){
      window.startStageNow(i);
    }else{
      G.stageIdx=i; G.mode="play"; loadStage(i); setWarn("");
    }
  }
  function enterStage(i,node){
    if(entering||leaving) return;
    entering=true;
    if(veil) veil.classList.remove("on","busy");   /* 지난 전환의 막이 남아 있으면 먼저 걷어요 */
    el.setAttribute("aria-hidden","true");
    if(node){ node.classList.remove("hit"); void node.offsetWidth; node.classList.add("hit"); }
    enterTimers.push(setTimeout(function(){
      if(veil) veil.classList.add("busy","on"); /* 숲 막이 덮이기 시작 — 막이 덮인 뒤엔 탭을 막아요 */
      el.classList.add("entering");            /* 지도는 살짝 커지며 사라져요 */
    },ENTER_PRESS));
    enterTimers.push(setTimeout(function(){
      prepStage(i);                            /* 막 뒤에서 고른 판을 미리 준비 */
    },ENTER_PRESS+ENTER_PREP));
    enterTimers.push(setTimeout(function(){
      beginStage(i);                           /* 지도를 걷어 판이 드러나요(막에 가려짐) */
      enterTimers.push(setTimeout(function(){ liftVeil(node); },ENTER_HOLD));
    },ENTER_PRESS+ENTER_COVER));
  }
  /* ‹ 타이틀 — 타이틀에서 왔으면 그대로 타이틀, 인게임에서 왔으면 숨겨 둔 타이틀 화면을 다시 보여 줘요.
     (게임 판은 HUD 의 돌아가기에서 이미 끝내 두었으니 이어서 하지 않아요) */
  function leaveSelect(){
    if(origin==="ingame"&&typeof window.startScreenShow==="function") window.startScreenShow();
    closeSelect();
  }
  function lockedNode(node){
    node.classList.remove("shake");
    void node.offsetWidth;
    node.classList.add("shake");
    if(foot){
      foot.textContent="🔒 미클리어 스테이지는 앞번호부터 3개까지 열려요";
      if(footTmr) clearTimeout(footTmr);
      footTmr=setTimeout(function(){ foot.textContent=FOOT_NOTE; footTmr=0; },1600);
    }
    try{ if(typeof sBeepTip==="function") sBeepTip(); }catch(e){}
  }

  /* ---------- 쓸어넘기기 ----------
     지도를 손끝에 끌려오게 하지 않아요 — 끌면 두 그림이 맞닿아 경계선이 드러나니까요.
     시작한 자리와 뗀 자리의 세로 차이만 보고(45px 이상, 또는 짧고 빠른 플릭)
     제자리 페이드 전환을 한 번 걸어요. 짧게 톡 누른 것(노드 탭)은 건드리지 않아요. */
  var swX=0, swY=0, swT=0, swOn=false, suppressUntil=0;

  function nowMs(){ return (window.performance&&performance.now)?performance.now():Date.now(); }
  function swOff(){
    window.removeEventListener("pointerup",swUp);
    window.removeEventListener("pointercancel",swCancel);
  }
  function swDown(e){
    if(!open||entering) return;
    if(e.pointerType==="mouse"&&e.button!==0) return;
    swX=e.clientX; swY=e.clientY; swT=nowMs(); swOn=true;
    window.addEventListener("pointerup",swUp);
    window.addEventListener("pointercancel",swCancel);
  }
  function swUp(e){
    swOff();
    if(!swOn) return;
    swOn=false;
    var dy=e.clientY-swY, dx=e.clientX-swX, dt=Math.max(1,nowMs()-swT);
    if(Math.abs(dy)<=Math.abs(dx)*1.2) return;      /* 가로로 흔든 건 넘기기가 아니에요 */
    var flick=(Math.abs(dy)>=18&&Math.abs(dy)/dt>0.5);
    if(Math.abs(dy)<45&&!flick) return; /* 톡 누르거나 짧게 흔든 것 — 노드 탭에 맡겨요 */
    var to=zone+(dy<0?1:-1);        /* 위로 쓸어올리면 다음 숲(▲), 아래로 내리면 이전 숲(▼) */
    if(to<0||to>bandCount()-1) return;  /* 끝 구역에서는 넘어갈 곳이 없어요 */
    goZone(to);
    suppressUntil=nowMs()+350;      /* 넘긴 손이 노드를 누른 걸로 치지 않게 */
  }
  function swCancel(){
    swOff();
    swOn=false;
  }
  if(map){
    map.addEventListener("pointerdown",swDown);
  }

  /* ---------- 이벤트 ---------- */
  if(pages) pages.addEventListener("click",function(e){
    var now=(window.performance&&performance.now)?performance.now():Date.now();
    if(now<suppressUntil) return;                   /* 쓸어넘긴 손이 노드를 누른 걸로 치지 않게 */
    var b=e.target.closest?e.target.closest(".ss-node"):null;
    if(!b) return;
    if(b.classList.contains("lock")){ b.blur(); lockedNode(b); return; }
    var i=parseInt(b.getAttribute("data-i"),10);
    if(isNaN(i)) return;
    b.blur();
    enterStage(i,b);
  });
  if(back) back.addEventListener("click",function(){
    back.blur();
    if(entering||leaving) return;            /* 진입·복귀 전환 중에는 돌아가지 않아요 */
    leaveSelect();
  });
  if(navUp) navUp.addEventListener("click",function(){ navUp.blur(); goZone(zone+1); });
  if(navDown) navDown.addEventListener("click",function(){ navDown.blur(); goZone(zone-1); });

  document.addEventListener("keydown",function(e){
    if(!open) return;
    /* 진입 전환 중에는 인게임 키가 새어 들어가지 않게 삼켜요 */
    if(entering){ e.preventDefault(); e.stopPropagation(); return; }
    if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); leaveSelect(); return; }
    if(e.ctrlKey||e.metaKey||e.altKey) return;
    var k=e.key;
    var isActivate=(k==="Enter"||k===" "||k==="Spacebar"||e.code==="Space");
    if(isActivate){
      /* 노드에 포커스가 있으면 Enter·Space 는 그 노드를 누르는 기본 동작에 맡겨요 */
      var a=document.activeElement;
      if(!(a&&a.classList&&a.classList.contains("ss-node"))) e.stopPropagation();
      return;
    }
    /* 지도 넘기기 — 위 화살표는 위쪽 구역, 아래 화살표는 아래쪽 구역 */
    if(k==="ArrowUp"||k==="PageUp"){ e.preventDefault(); e.stopPropagation(); goZone(zone+1); return; }
    if(k==="ArrowDown"||k==="PageDown"){ e.preventDefault(); e.stopPropagation(); goZone(zone-1); return; }
    /* 화면이 떠 있는 동안 인게임 키(방향키·U·R·1~5)가 새어 들어가지 않게 */
    if(k.indexOf("Arrow")===0||k==="u"||k==="U"||k==="r"||k==="R"||k==="Backspace"||
       (k.length===1&&k>="1"&&k<="5")){
      e.preventDefault(); e.stopPropagation();
    }
  },true);

  window.addEventListener("resize",function(){
    if(!open) return;
    render();                                     /* 화면 높이가 바뀌면 구역 높이도 다시 */
  });

  /* ---------- 게임 → 스테이지 선택 (‹ 목록 복귀) ----------
     진입과 대칭인 숲 막 전환이에요. 인게임 HUD 의 ‹ 목록 으로 돌아올 때
     ① 막이 부드럽게 덮이며 게임 화면(#app)이 살짝 물러나고(220ms),
     ② 막 뒤에서 #stageSel 을 열어 방금 플레이한 구역·클리어 갱신을 반영한 뒤(60ms),
     ③ 막이 걷히며(240ms) 스테이지 선택 지도가 나타나요. 누른 순간부터 약 520ms.
     바로 열지 않고 막 뒤에서 여는 이유 — 지도를 새로 그리는 순간이 화면에 보이지 않아요.
     복귀 전환 중에는 leaving 잠금으로 ‹ 연타·노드 조기 클릭·구역 넘기기를 모두 막아요. */
  var LEAVE_COVER=220, LEAVE_HOLD=60, LEAVE_LIFT=240;
  function returnFromGame(){
    if(leaving||entering||open) return;
    leaving=true;
    var app=document.getElementById("app");
    if(veil) veil.classList.add("quick","busy","on");   /* quick = 복귀용 조금 짧은 막, busy = 막 덮인 동안 탭 잠금 */
    if(app) app.classList.add("receding");        /* 게임 화면이 살짝 물러나요 */
    leaveTimers.push(setTimeout(function(){
      openSelect("ingame");                       /* 막에 가려진 뒤에 지도를 열어요 */
      leaveTimers.push(setTimeout(function(){
        if(veil) veil.classList.remove("on");      /* 막이 걷히며 지도가 드러나요 */
        leaveTimers.push(setTimeout(function(){
          leaveTimers=[];
          leaving=false;
          if(veil) veil.classList.remove("quick");
          if(app) app.classList.remove("receding");
        },LEAVE_LIFT));
      },LEAVE_HOLD));
    },LEAVE_COVER));
  }

  /* 시작하기·Enter 가 이 화면을 열도록 js/start.js 가 불러요.
     인게임에서 오는 openStageSelect("ingame") 은 숲 막 복귀 전환을 거쳐요. */
  window.openStageSelect=function(from){
    if(from==="ingame"){ returnFromGame(); return; }
    openSelect(from);
  };
})();
