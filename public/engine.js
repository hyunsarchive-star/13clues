// 13클루 게임 규칙 엔진 — 브라우저(한 기기 모드)와 서버(온라인 모드)가 함께 씁니다.

export const COLORS=[
  {n:'보라',h:'#7a4ea6',g:'#fff'},{n:'분홍',h:'#d65d97',g:'#fff'},{n:'빨강',h:'#c4313a',g:'#fff'},
  {n:'초록',h:'#3c8a4d',g:'#fff'},{n:'노랑',h:'#dbb42a',g:'#2a2108'},{n:'파랑',h:'#3266b2',g:'#fff'},
  {n:'주황',h:'#e0782a',g:'#fff'},{n:'흰색',h:'#ece8de',g:'#2a2a2a'},{n:'갈색',h:'#86573a',g:'#fff'},
  {n:'회색',h:'#7c8189',g:'#fff'}];
export const NAMES={
  P:['장교','공작','도축업자','백작부인','간호사','가정부','무용수','선원','플로리스트','마부'],
  L:['응접실','시장','도서관','공원','박물관','항구','극장','광장','열차','경마장'],
  W:['나이프','석궁','독','장검','바람총','소총','권총','촛대','망치','활']};
export const CATOF={
  P:['M','M','M','F','F','F','F','M','F','M'],
  L:['IN','OUT','IN','OUT','IN','OUT','IN','OUT','IN','OUT'],
  W:['NEAR','FAR','NEAR','NEAR','FAR','FAR','FAR','NEAR','NEAR','FAR']};
export const CATNAME={M:'남성',F:'여성',IN:'실내',OUT:'야외',NEAR:'근접',FAR:'원거리'};
export const TYPENAME={P:'인물',L:'장소',W:'흉기'};
export const CATS={P:['M','F'],L:['IN','OUT'],W:['NEAR','FAR']};
export const LETTERS='ABCDEFGH';
export const ORDER='PLW';
export const cinfo=id=>({t:id[0],c:+id.slice(1),name:NAMES[id[0]][+id.slice(1)],cat:CATOF[id[0]][+id.slice(1)]});
export const cname=id=>cinfo(id).name;

const clone=o=>JSON.parse(JSON.stringify(o));
export function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}

// 인원+4가지 색을 쓰고, 각자 인물·장소·흉기 1장 + 무작위 2장을 받습니다. 남은 카드는 제보자.
export function newState(players,opts){
  const P=players.length, C=P+4, d={P:[],L:[],W:[]};
  for(const t of ORDER)for(let c=0;c<C;c++)d[t].push(t+c);
  for(const t of ORDER)shuffle(d[t]);
  const hands=players.map(()=>[d.P.pop(),d.L.pop(),d.W.pop()]);
  const rest=shuffle([...d.P,...d.L,...d.W]);
  hands.forEach(h=>h.push(rest.pop(),rest.pop()));
  return {v:1,P,C,players,opts:opts||{},hands,inf:rest,start:Math.floor(Math.random()*P),phase:'pick',picks:players.map(()=>null)};
}
// 무작위 배분이면 처음 받은 인물·장소·흉기가 그대로 다음 사람의 사건이 됩니다.
export function startState(players,opts){
  const st=newState(players,opts);
  return opts&&opts.deal==='pick'?st:finalize(st,st.hands.map(h=>h.slice(0,3)));
}
export function validPick(hand,pick){
  if(!Array.isArray(pick)||pick.length!==3||!Array.isArray(hand))return false;
  const ts=pick.map(x=>String(x)[0]).sort().join('');
  return ts==='LPW'&&pick.every(x=>hand.includes(x));
}
export function finalize(st,picks){
  const s=clone(st),P=s.P;
  s.picks=picks; s.screens=[]; s.hidden=[];
  for(let i=0;i<P;i++){
    s.screens[(i+1)%P]=picks[i].slice().sort((a,b)=>ORDER.indexOf(a[0])-ORDER.indexOf(b[0]));
    s.hidden[i]=s.hands[i].filter(c=>!picks[i].includes(c));
  }
  s.glasses=P===2?null:Array(P).fill(1);
  s.supply=P===2?0:8-P;
  s.tokens=Array(P).fill(!!s.opts.secret&&P>=3);
  s.peeks=Array.from({length:P},()=>[]);
  s.cur=s.start; s.turn=1; s.phase='play'; s.needTake=false; s.winner=null;
  s.log=[{t:'start',by:s.cur}];
  turnStart(s);
  return s;
}
function turnStart(s){
  if(s.P===2)return;
  if(s.glasses[s.cur]===0){
    if(s.supply>0){s.supply--;s.glasses[s.cur]=1}
    else s.needTake=true;
  }
}
// seat가 볼 수 있는 카드: 다른 사람들의 가림막 바깥 카드 + 내 가림막 안 2장
export function visibleTo(s,seat){
  const v=new Set();
  if(seat<0)return v;
  s.screens.forEach((sc,i)=>{if(i!==seat)sc.forEach(c=>v.add(c))});
  (s.hidden[seat]||[]).forEach(c=>v.add(c));
  return v;
}
function matches(id,k,v){const c=cinfo(id);return k==='color'?c.c===v:c.cat===v}
export function answerOf(s,to,k,v,side){
  let n=0;
  s.screens.forEach((sc,i)=>{if(i!==to)sc.forEach(c=>{if(matches(c,k,v))n++})});
  const own=s.P===2?[s.hidden[to][side]]:s.hidden[to];
  own.forEach(c=>{if(matches(c,k,v))n++});
  return n;
}
// 제보자·고발에 쓴 돋보기: 돋보기 없는 사람(시계방향으로 가장 가까운 사람)에게, 없으면 공용으로
function giveAway(s){
  s.glasses[s.cur]--;
  for(let i=1;i<s.P;i++){const t=(s.cur+i)%s.P;if(s.glasses[t]===0){s.glasses[t]++;return t}}
  s.supply++;return -1;
}
export function apply(st,seat,act){
  if(st.phase!=='play')throw new Error('게임이 진행 중이 아닙니다.');
  if(seat!==st.cur)throw new Error('지금은 내 차례가 아닙니다.');
  act=act||{};
  const s=clone(st),P=s.P,two=P===2,cur=s.cur;
  if(act.a==='take'){
    if(!s.needTake)throw new Error('지금은 돋보기를 가져올 수 없습니다.');
    if(act.from===cur||!(s.glasses[act.from]>0))throw new Error('돋보기가 있는 다른 사람을 고르세요.');
    s.glasses[act.from]--;s.glasses[cur]++;s.needTake=false;
    s.log.push({t:'take',by:cur,from:act.from});return s;
  }
  if(s.needTake)throw new Error('먼저 다른 사람에게서 돋보기를 가져오세요.');
  if(!two&&!(s.glasses[cur]>0))throw new Error('돋보기가 없습니다.');
  let endNow=two;
  if(act.a==='q'){
    const to=act.to;
    if(!(to>=0&&to<P)||to===cur)throw new Error('질문할 목격자를 고르세요.');
    if(act.k==='color'){if(!(Number.isInteger(act.v)&&act.v>=0&&act.v<s.C))throw new Error('색을 고르세요.')}
    else if(act.k==='cat'){if(!Object.hasOwn(CATNAME,act.v))throw new Error('분류를 고르세요.')}
    else throw new Error('질문 내용을 고르세요.');
    if(two&&act.side!==0&&act.side!==1)throw new Error('왼쪽/오른쪽 카드를 고르세요.');
    let secret=false;
    if(act.secret){if(!s.tokens[cur])throw new Error('탑 시크릿 토큰이 없습니다.');s.tokens[cur]=false;secret=true}
    if(!two){s.glasses[cur]--;s.glasses[to]++}
    const ans=answerOf(s,to,act.k,act.v,two?act.side:null);
    s.log.push({t:'q',by:cur,to,k:act.k,v:act.v,side:two?act.side:null,ans,secret});
  }else if(act.a==='inf'){
    if(P===6)throw new Error('6인 게임에서는 제보자를 쓸 수 없습니다.');
    if(!(Number.isInteger(act.idx)&&act.idx>=0&&act.idx<s.inf.length))throw new Error('제보자 카드를 고르세요.');
    const g=two?null:giveAway(s);
    if(!s.peeks[cur].includes(act.idx))s.peeks[cur].push(act.idx);
    s.log.push({t:'inf',by:cur,idx:act.idx,g});
  }else if(act.a==='acc'){
    const cs=Array.isArray(act.cards)?act.cards.map(String):[];
    if(cs.length!==3||cs.map(x=>x[0]).join('')!=='PLW')throw new Error('인물·장소·흉기를 하나씩 고르세요.');
    if(cs.some(c=>!/^[PLW]\d$/.test(c)||cinfo(c).c>=s.C))throw new Error('없는 카드입니다.');
    const vis=visibleTo(s,cur);
    if(cs.some(c=>vis.has(c)))throw new Error('눈에 보이는 카드는 고발할 수 없습니다.');
    const g=two?null:giveAway(s);
    const ok=cs.every(c=>s.screens[cur].includes(c));
    s.log.push({t:'acc',by:cur,cards:cs,ok,g});
    if(ok){s.phase='over';s.winner=cur;return s}
    if(!two){s.supply+=s.glasses[cur];s.glasses[cur]=0}
    endNow=true;
  }else throw new Error('알 수 없는 행동입니다.');
  if(endNow||s.glasses[cur]===0){s.cur=(cur+1)%P;s.turn++;turnStart(s)}
  return s;
}

// 서버가 각 사람에게 보내는 화면: 그 사람이 실제로 볼 수 있는 것만 남깁니다.
export function viewFor(st,seat){
  if(st.phase==='over')return clone(st);
  const v=clone(st);
  delete v.picks;
  if(v.phase==='pick'){
    v.hands=v.hands.map((h,i)=>i===seat?h:null);
    v.inf=v.inf.map(()=>null);
    return v;
  }
  delete v.hands;
  v.screens=v.screens.map((sc,i)=>i===seat?sc.map(()=>'?'):sc);
  v.hidden=v.hidden.map((h,i)=>i===seat?h:[]);
  const mine=seat>=0?v.peeks[seat]:[];
  v.inf=v.inf.map((c,i)=>mine.includes(i)?c:null);
  v.log=v.log.map(e=>e.t==='q'&&e.secret&&seat!==e.by&&seat!==e.to?{t:'q',by:e.by,to:e.to,secret:true}:e);
  return v;
}
