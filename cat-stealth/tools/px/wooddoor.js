/* 나무 문 타일 (40×40, 배경 투명) — 닫힘 상태.
   세로 널빤지 문이 칸을 가득 채우고, 양옆에 굵은 문기둥·위에 굵은 상인방.
   아래로 갈수록 어두워지는 목재 톤, 판 이음선마다 1px 어두운 결 */
function gen(open){
  var W=40,H=40;
  var grid=[];
  for(var y=0;y<H;y++) grid.push(new Array(W).fill("."));
  function px(x,y,c){ if(x>=0&&y>=0&&x<W&&y<H) grid[y][x]=c; }
  /* 문기둥: 좌 0~4, 우 35~39 — 열린 상태에서도 남아요 */
  function posts(){
    for(var y=0;y<H;y++)for(var x=0;x<W;x++){
      if(x<=4||x>=35){
        var c="M";
        if(x===0||x===39) c="K";
        else if(x<=1||x>=38) c="D";
        else if(y<4) c="L";
        px(x,y,c);
      }
    }
    /* 상인방(위쪽 가로 대들보) */
    for(var y2=0;y2<6;y2++)for(var x2=0;x2<W;x2++){
      px(x2,y2, y2===0?"L":(y2>=4?"D":"M"));
    }
    for(var x3=0;x3<W;x3++) px(x3,5,"K");
  }
  posts();
  if(open){
    /* 열림: 문짝이 위로 올라가 상인방 뒤에 숨어요 — 아래는 투명(지형이 비침).
       문짝 밑단만 상인방 아래로 살짝 보이고, 그 아래 바닥에 문지방 그림자 */
    for(var y=6;y<10;y++)for(var x=5;x<35;x++){
      if((x-5)%6===5){ px(x,y,"d"); continue; }   /* 판 이음선 */
      px(x,y, y>=8?"D":"M");
    }
    for(var x2=5;x2<35;x2++) px(x2,9,"K");        /* 문짝 밑단 테두리 */
    /* 문지방(바닥에 낮은 나무 턱) */
    for(var x4=5;x4<35;x4++){ px(x4,37,"D"); px(x4,38,"K"); }
    return grid.map(function(r){return r.join("")});
  }
  /* 닫힘: 세로 널빤지 문짝이 칸을 채워요 (6,6 ~ 34,38) */
  for(var y3=6;y3<=37;y3++)for(var x5=5;x5<35;x5++){
    var c="M";
    if((x5-5)%6===5) c="d";                        /* 세로 판 이음선 */
    if(y3>=34) c="D";                              /* 하단 그림자 */
    px(x5,y3,c);
  }
  /* 문짝 테두리 */
  for(var y4=6;y4<=38;y4++){ px(5,y4,"K"); px(34,y4,"K"); }
  for(var x6=5;x6<35;x6++) px(x6,38,"K");
  /* 가로 다리보(지지대) 2개 — 위쪽/아래쪽 */
  for(var x7=6;x7<34;x7++){
    for(var yy=10;yy<13;yy++) px(x7,yy, yy===10?"L":"D");
    for(var yy2=28;yy2<31;yy2++) px(x7,yy2, yy2===28?"L":"D");
  }
  /* 손잡이 — 오른쪽 다리보 위 작은 손잡이 */
  px(30,11,"K"); px(31,11,"K");
  return grid.map(function(r){return r.join("")});
}
module.exports={ w:40,h:40,
  pal:{ ".":null, K:"#241408", L:"#a4703a", M:"#7a4f24", D:"#4a2e12", d:"#5d3a18" },
  rows:gen(false),
  _gen:gen
};
