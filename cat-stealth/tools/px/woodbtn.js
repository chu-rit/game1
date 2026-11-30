/* 나무 버튼 타일 (40×40, 배경 투명 — 아래 지형이 비쳐요) — 안 눌린 상태.
   가장자리 어두운 테두리의 네모 틀 + 널빤지 + 가운데 솟은 둥근 눌림판 */
function gen(pressed){
  var W=40,H=40;
  var grid=[];
  for(var y=0;y<H;y++){grid.push(new Array(W).fill("."));}
  function px(x,y,c){ if(x>=0&&y>=0&&x<W&&y<H) grid[y][x]=c; }
  function rect(x0,y0,w,h,c){ for(var y=y0;y<y0+h;y++)for(var x=x0;x<x0+w;x++)px(x,y,c); }
  /* 틀: 6,10 ~ 33,33 (28×24) — 아래로 살짝 치우친 납작 판 */
  var x0=6,y0=10,x1=33,y1=33;
  for(var x=x0;x<=x1;x++){ px(x,y0,"K"); px(x,y1,"K"); }
  for(var y=y0;y<=y1;y++){ px(x0,y,"K"); px(x1,y,"K"); }
  /* 널빤지 안쪽 — 세로 결 3장, 위 밝고 아래 어둡게 */
  for(var y=y0+1;y<y1;y++)for(var x=x0+1;x<x1;x++){
    var c="M";
    if(y<y0+4) c="L";                    /* 상단 하이라이트 */
    else if(y>=y1-3) c="D";              /* 하단 그림자 */
    if((x-(x0+1))%9===8) c="d";          /* 판 이음선 */
    px(x,y,c);
  }
  /* 둥근 눌림판 — 중심 (19~20, 20~21), 반지름 6 (눌리면 반지름 같지만 납작·어두움) */
  var cx=19.5, cy=pressed?21.5:19.5, r=6;
  for(var y=0;y<H;y++)for(var x=0;x<W;x++){
    var dx=x-cx, dy=y-cy, dd=Math.sqrt(dx*dx+dy*dy);
    if(dd>r+0.5) continue;
    if(dd>r-1.1){ px(x,y,"K"); continue; }        /* 테두리 */
    if(pressed){
      px(x,y, dd<r-3?"p":"P");                     /* 눌림: 전체 납작·어두운 톤 */
    }else{
      if(y<cy-1.5) px(x,y,"B");                    /* 솟은 판 상단 하이라이트 */
      else if(y>cy+1.8) px(x,y,"P");               /* 하단 그림자 */
      else px(x,y,"p");
    }
  }
  /* 솟은 느낌의 바닥 그림자 (안 눌렸을 때만 판 아래 1px) */
  if(!pressed) for(var x=Math.floor(cx-r);x<=cx+r;x++){ if(grid[Math.floor(cy+r+1)]&&grid[Math.floor(cy+r+1)][x]==="M") px(x,Math.floor(cy+r+1),"d"); }
  return grid.map(function(row){return row.join("")});
}
module.exports={ w:40,h:40,
  pal:{ ".":null, K:"#2a1708", L:"#9a6432", M:"#6b4426", D:"#3d2410", d:"#4a2e14",
        B:"#c98d4e", p:"#a06a35", P:"#7a4a20" },
  rows:gen(false),
  _gen:gen
};
