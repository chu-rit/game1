"use strict";
/* ================= 스테이지 선택 화면 (숲길 월드맵) =================
   시작하기(또는 Enter) → 타이틀 수풀 아웃트로 → 이 화면 → 길 위 숫자 노드 탭 → 바로 게임
   ‹ 타이틀(또는 Esc) → 타이틀 화면으로 돌아가요. 인게임 HUD 의 ‹ 목록 은 openStageSelect("ingame") 로 열려요.

   배경은 이 화면 전용 숲길 그림 한 장이에요. 화면 아래에서 시작해 위로 S자로 굽이치는
   흙길이 그림 안에 이미 그려져 있고, 길은 위 가장자리 밖으로 이어져요.
   노드·이름표는 DOM 이라 터치·키보드 포커스·Galmuri 폰트가 그대로 살아 있고,
   좌표(NODE_POS)는 그림 기준 % 라서 배경과 1:1 로 맞물려요.

   지도는 스크롤이 아니라 **페이지**예요. 스테이지 10개(그림 한 장)가 한 구역이고,
   11번부터는 다음 구역 — 한 번에 한 구역만 화면을 꽉 채우고, 구역 사이는
   세로 슬라이드(+미세 페이드)로 넘어가요. 1번이 맨 아래, 위로 갈수록 다음 스테이지.
   넘기는 방법은 두 가지 — 위/아래로 쓸어넘기기(끌면 손끝을 따라와요)와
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
  var back=document.getElementById("ssBack");
  var navUp=document.getElementById("ssUp");
  var navDown=document.getElementById("ssDown");
  var FOOT_NOTE=foot?foot.textContent:"";
  var open=false, entering=false, footTmr=0, slideTmr=0;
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
     한 구역(그림 한 장) = 화면 높이. 구역은 겹치지 않고 한 장씩만 보여요. */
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
      html+='<div class="ss-page" data-b="'+b+'" aria-hidden="'+(b===zone?"false":"true")+'"'+
            ' style="transform:translate3d(0,'+((zone-b)*h)+'px,0)">'+
            '<div class="ss-band'+(flip?" flip b2":"")+'"></div>'+
            '<div class="ss-nodes">'+inner+'</div></div>';
    }
    if(pages){
      pages.classList.remove("anim");
      pages.innerHTML=html;
      for(i=0;i<pages.children.length;i++){
        pages.children[i].inert=(parseInt(pages.children[i].getAttribute("data-b"),10)!==zone);
      }
    }
    if(prog) prog.innerHTML='<b>'+nClear+'</b> / '+STAGES.length+' ★';
    syncNav();
  }

  /* ---------- 구역 넘기기 ----------
     구역 b 는 지금 구역(zone)에서 (zone-b) 칸 위/아래에 있어요.
     슬라이드 방향: 위 구역으로 갈 땐 위에서 내려오고(지도가 아래로), 아래 구역으로 갈 땐
     아래에서 올라와요(지도가 위로) — 길을 따라 걸어 내려가고 올라가는 방향 그대로. */
  function place(extra, animate, cur){
    if(!pages) return;
    var h=pageH(), c=(cur==null?zone:cur), els=pages.children;
    if(animate){
      pages.classList.add("anim");
      void pages.offsetWidth;                    /* 트랜지션이 걸린 채로 값이 바뀌게 */
      map.classList.add("sliding");
      if(slideTmr) clearTimeout(slideTmr);
      slideTmr=setTimeout(function(){
        map.classList.remove("sliding");
        pages.classList.remove("anim");
        slideTmr=0;
      },500);
    }
    for(var i=0;i<els.length;i++){
      var b=parseInt(els[i].getAttribute("data-b"),10);
      els[i].style.transform="translate3d(0,"+((c-b)*h+extra)+"px,0)";
      els[i].setAttribute("aria-hidden",(b===c)?"false":"true");
      els[i].inert=(b!==c);          /* 화면 밖 구역 노드는 탭·포커스를 받지 않아요 */
    }
  }
  function syncNav(){
    var nb=bandCount();
    if(navUp&&navUp.classList) navUp.classList.toggle("off",zone>=nb-1);
    if(navDown&&navDown.classList) navDown.classList.toggle("off",zone<=0);
  }
  function goZone(to){
    to=clampZone(to);
    zone=to;
    syncNav();
    place(0,true);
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
  function enterStage(i){
    if(entering) return;
    entering=true;
    closeSelect();
    /* 고른 스테이지는 아웃트로 없이 바로 시작해요 (js/start.js) */
    if(typeof window.startStageNow==="function"){
      window.startStageNow(i);
    }else{
      G.stageIdx=i; G.mode="play"; loadStage(i); setWarn("");
    }
    setTimeout(function(){ entering=false; },400);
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
     손끝을 따라 지도가 같이 움직이고, 손을 떼면 넘어갈 만큼이면 그 구역으로 마저 넘어가요.
     짧게 톡 누른 것(노드 탭)은 건드리지 않아요. */
  var dStartY=0, dStartX=0, dY=0, dBase=0, dragging=false, vel=0, lastY=0, lastT=0, suppressUntil=0;

  function dOff(){
    window.removeEventListener("pointermove",dMove);
    window.removeEventListener("pointerup",dUp);
    window.removeEventListener("pointercancel",dCancel);
  }
  function dDown(e){
    if(!open||entering) return;
    if(e.pointerType==="mouse"&&e.button!==0) return;
    /* 혹시 넘어가는 중이었으면 지금 구역에 탈착한 뒤 손끝을 따라가요 */
    if(slideTmr){ clearTimeout(slideTmr); slideTmr=0; map.classList.remove("sliding"); pages.classList.remove("anim"); place(0,false); }
    dStartY=lastY=e.clientY; dStartX=e.clientX; dY=0; vel=0; dragging=false; dBase=zone;
    window.addEventListener("pointermove",dMove,{passive:false});
    window.addEventListener("pointerup",dUp);
    window.addEventListener("pointercancel",dCancel);
  }
  function dMove(e){
    var dy=e.clientY-dStartY, dx=e.clientX-dStartX;
    if(!dragging){
      if(Math.abs(dy)<9) return;
      if(Math.abs(dx)>Math.abs(dy)) return;         /* 가로로 흔든 건 넘기기가 아니에요 */
      dragging=true;
      if(pages) pages.classList.remove("anim");
    }
    var nb=bandCount(), d=dy;
    if((dBase>=nb-1&&d>0)||(dBase<=0&&d<0)) d*=0.3; /* 끝 구역에서는 고무줄처럼 조금만 */
    dY=d;
    place(d,false,dBase);
    var now=(window.performance&&performance.now)?performance.now():Date.now();
    if(now-lastT>12){ vel=(e.clientY-lastY)/(now-lastT); lastY=e.clientY; lastT=now; }
    if(e.cancelable) e.preventDefault();
  }
  function dUp(){
    dOff();
    if(!dragging) return;
    dragging=false;
    var h=pageH(), d=dY;
    var enough=(Math.abs(d)>h*0.16)||(Math.abs(vel)>0.45&&Math.abs(d)>18);
    if(enough){
      /* 손가락을 아래로 = 위쪽 구역이 내려와요(지도를 끌어내리는 감각), 위로 = 아래쪽 구역 */
      goZone(dBase+(d>0?1:-1));
      suppressUntil=((window.performance&&performance.now)?performance.now():Date.now())+350;
    }else{
      place(0,true);                                /* 못 넘어갔으면 제자리로 */
    }
    dY=0;
  }
  function dCancel(){
    dOff();
    if(dragging){ dragging=false; place(0,true); }
    dY=0;
  }
  if(map){
    map.addEventListener("pointerdown",dDown);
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
    enterStage(i);
  });
  if(back) back.addEventListener("click",function(){ back.blur(); leaveSelect(); });
  if(navUp) navUp.addEventListener("click",function(){ navUp.blur(); goZone(zone+1); });
  if(navDown) navDown.addEventListener("click",function(){ navDown.blur(); goZone(zone-1); });

  document.addEventListener("keydown",function(e){
    if(!open) return;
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

  /* 시작하기·Enter 가 이 화면을 열도록 js/start.js 가 불러요 */
  window.openStageSelect=openSelect;
})();
