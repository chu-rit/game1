/* 나무 문 — 열림 상태: 문짝이 위로 올라가 상인방 뒤에 숨고 아래는 지형이 보여요 */
var base=require("./wooddoor.js");
module.exports={ w:40,h:40, pal:base.pal, rows:base._gen(true) };
