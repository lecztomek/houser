// „Wstaw drzwi i okna”: gotowy rzut piętra -> drzwi, przejścia i okna. Osobny, prosty silnik z wariantami i własną oceną.
// Otwory w projekcie: openings[piętro]['v:x:y' | 'h:x:y'] = typ ('door','opening','window','hst'); jedna krawędź kratki = jeden kawałek otworu.
// Genom: dla każdego wymaganego połączenia – który odcinek wspólnej ściany i gdzie; dla każdego pokoju – ile okien i od której strony.
// Ocena: dojście do każdego pomieszczenia, warunki z Warunków (walidator), światło dzienne (min. 1/8 podłogi), nasłonecznienie (strony świata), drzwi z dala od narożników.
// HouserOpen.prepare(project, floor, opts) -> {ok, msg, rooms, links}; HouserOpen.search(project, floor, {timeMs, keep, onProgress, stop}) -> Promise {results}
(function(global){
  const DIRS=['north','east','south','west'],SCR=['top','right','bottom','left'];
  const kindOf=r=>global.HouserFill?global.HouserFill.kindOf(r):'inne';
  const HAB=new Set(['salon','kuchnia','sypialnia','gabinet','gosc','jadalnia','inne']);
  // nasłonecznienie: jak dobra jest strona świata dla okien danego pokoju (1 = najlepsza)
  const SUN={salon:{south:1,west:.85,east:.7,north:.15},jadalnia:{south:1,west:.8,east:.8,north:.2},kuchnia:{east:1,south:.75,west:.55,north:.45},
    sypialnia:{east:1,south:.75,west:.55,north:.35},gabinet:{north:.85,east:.9,south:.6,west:.5},gosc:{east:.9,south:.8,west:.6,north:.35},inne:{south:.8,east:.8,west:.7,north:.4}};
  // skąd się wchodzi (kolejność = preferencja), gdy warunki nie mówią inaczej
  const FROM={sypialnia:['hol','wiatrolap'],lazienka:['hol','sypialnia','wiatrolap'],wc:['hol','wiatrolap'],garderoba:['sypialnia','hol'],spizarnia:['kuchnia','hol'],
    pralnia:['hol','lazienka','tech','garaz'],tech:['hol','garaz','wiatrolap','kuchnia'],gabinet:['hol','salon'],gosc:['hol'],garaz:['tech','hol','pralnia','wiatrolap'],
    salon:['hol','wiatrolap'],kuchnia:['hol','salon','jadalnia'],jadalnia:['salon','kuchnia','hol'],inne:['hol','salon'],hol:['wiatrolap','hol','schody'],wiatrolap:[],schody:['hol']};

  function ctx(project,f,opts){opts=opts||{};const def=project.definitionSnapshot,g=project.grid||def.grid,W=g.width,H=g.height,CM=+g.cellMeters,st=project.state?.[f]||[];
    const defs=def.floors?.[f]?.rooms||[],kind=Object.fromEntries(defs.map(r=>[r.id,r.kind||'room'])),name=Object.fromEntries(defs.map(r=>[r.id,r.name||r.id]));
    const isRoom=id=>!!id&&kind[id]&&kind[id]!=='exteriorVoid',top=project.orientation?.top||'north',ti=Math.max(0,DIRS.indexOf(top)),card={top:DIRS[ti],right:DIRS[(ti+1)%4],bottom:DIRS[(ti+2)%4],left:DIRS[(ti+3)%4]};
    const type={},area={};for(const r of defs)type[r.id]=kindOf(r);for(const v of st)if(isRoom(v))area[v]=(area[v]||0)+CM*CM;
    // krawędzie: wewnętrzne (dwa różne pomieszczenia) i zewnętrzne (pomieszczenie – zewnątrz / wnęka); zgrupowane w proste odcinki
    const runs=new Map(),add=(key,o,line,pos,a,b,side)=>{const id=o+'|'+line+'|'+a+'|'+b+'|'+(side||'');let r=runs.get(id);if(!r){r={o,line,a,b,side,cells:[]};runs.set(id,r)}r.cells.push({pos,key})};
    const at=(x,y)=>x<0||y<0||x>=W||y>=H?null:st[y*W+x];
    for(let x=0;x<=W;x++)for(let y=0;y<H;y++){const a=at(x-1,y),b=at(x,y),ia=isRoom(a),ib=isRoom(b);if(ia&&ib&&a!==b)add('v:'+x+':'+y,'v',x,y,a<b?a:b,a<b?b:a);else if(ia!==ib)add('v:'+x+':'+y,'v',x,y,ia?a:b,null,ia?card.right:card.left)}
    for(let y=0;y<=H;y++)for(let x=0;x<W;x++){const a=at(x,y-1),b=at(x,y),ia=isRoom(a),ib=isRoom(b);if(ia&&ib&&a!==b)add('h:'+x+':'+y,'h',y,x,a<b?a:b,a<b?b:a);else if(ia!==ib)add('h:'+x+':'+y,'h',y,x,ia?a:b,null,ia?card.bottom:card.top)}
    // podział na ciągłe kawałki
    const segs=[];for(const r of runs.values()){r.cells.sort((p,q)=>p.pos-q.pos);let cur=null;for(const c of r.cells){if(!cur||c.pos!==cur.keys.length+cur.p0){cur={o:r.o,a:r.a,b:r.b,side:r.side,p0:c.pos,keys:[]};segs.push(cur)}cur.keys.push(c.key)}}
    const inner=segs.filter(s=>s.b),outer=segs.filter(s=>!s.b);
    const rooms=Object.keys(area);const conds=(def.conditions||[]).filter(c=>c.enabled!==false&&c.floor===f);
    // wymagane połączenia: z warunków (drzwi / przejście), potem każdy pokój bez połączenia – do najlepszego sąsiada
    const pairKey=(a,b)=>a<b?a+'|'+b:b+'|'+a,links=[],have=new Set(),cellsFor=m=>Math.max(2,Math.round(m/CM));
    const touching=(a,b)=>inner.some(s=>s.a===(a<b?a:b)&&s.b===(a<b?b:a)&&s.keys.length*CM>=.8);
    for(const c of conds)if(c.type==='openingBetween'&&isRoom(c.a)&&isRoom(c.b)&&area[c.a]&&area[c.b]){const k=pairKey(c.a,c.b);if(have.has(k))continue;have.add(k);const door=(c.types||[]).includes('door');
      links.push({a:c.a,b:c.b,t:door?'door':'opening',len:cellsFor(Math.max(+c.meters||.8,door?.9:1)),rule:true})}
    const entryType=['wiatrolap','schody','hol'].map(t=>rooms.find(r=>type[r]===t)).find(Boolean);
    // dojście: od wejścia po połączeniach z reguł; każda odcięta grupa dostaje drzwi do najlepszego już osiągalnego sąsiada (genom wybiera spośród 3)
    {const reach=new Set(),grow=r=>{if(reach.has(r))return;reach.add(r);for(const l of links)if(l.b&&(l.a===r||l.b===r))grow(l.a===r?l.b:l.a)};if(entryType)grow(entryType);else if(rooms[0])grow(rooms[0]);
      let guard=0;while(reach.size<rooms.length&&guard++<rooms.length*2){let best=null;
        for(const r of rooms){if(reach.has(r))continue;const pref=[...(FROM[type[r]]||['hol']),'hol','salon','wiatrolap'],cand=rooms.filter(o=>reach.has(o)&&touching(r,o)).sort((p,q)=>{const ip=pref.indexOf(type[p]),iq=pref.indexOf(type[q]);return (ip<0?99:ip)-(iq<0?99:iq)});
          if(!cand.length)continue;const ip=pref.indexOf(type[cand[0]]),sc=ip<0?99:ip;if(!best||sc<best.sc)best={r,cand:cand.slice(0,3),sc}}
        if(!best)break;links.push({a:best.r,b:null,cand:best.cand,t:'door',len:cellsFor(.9)});grow(best.r)}}
    // drzwi zewnętrzne: z warunków (exteriorOpening z drzwiami), inaczej wejście do wiatrołapu / holu i brama garażu
    const ext=[];for(const c of conds)if(c.type==='exteriorOpening'&&isRoom(c.room)&&area[c.room]&&(c.types||[]).includes('door'))ext.push({room:c.room,side:c.edge||'any',len:cellsFor(Math.max(+c.meters||1,1)),garage:type[c.room]==='garaz',rule:true});
    if(f===(def.floorOrder||[])[0]){const ent=rooms.find(r=>type[r]==='wiatrolap')||rooms.find(r=>type[r]==='hol');if(ent&&!ext.some(e=>e.room===ent))ext.push({room:ent,side:'any',len:cellsFor(1),entrance:true});
      const gar=rooms.find(r=>type[r]==='garaz');if(gar&&!ext.some(e=>e.room===gar))ext.push({room:gar,side:'any',len:cellsFor(2.75),garage:true})}
    // okna z warunków (exteriorOpening okno / HST) – minimum dla pokoju i strony
    const winRules=conds.filter(c=>c.type==='exteriorOpening'&&isRoom(c.room)&&area[c.room]&&!(c.types||[]).includes('door'));
    const sideMax=conds.filter(c=>c.type==='maxSideGlazing');
    return {project,f,W,H,CM,st,defs,kind,name,type,area,rooms,inner,outer,links,ext,winRules,sideMax,conds,card,entryType,opts}}

  function prepare(project,f,opts){const X=ctx(project,f,opts);if(X.rooms.length<2)return {ok:false,msg:'Na tym piętrze nie ma jeszcze pomieszczeń – najpierw ułóż pokoje.'};
    return {ok:true,rooms:X.rooms.length,links:X.links.length,ext:X.ext.length,rules:X.conds.filter(c=>['openingBetween','exteriorOpening','reachableRooms','maxSideGlazing'].includes(c.type)).length}}

  function rng(seed){let s=seed>>>0||1;return ()=>{s^=s<<13;s>>>=0;s^=s>>17;s^=s<<5;s>>>=0;return s/4294967296}}
  function randomGenome(X,R){return {l:X.links.map(()=>[R(),R(),R()]),e:X.ext.map(()=>[R(),R()]),w:X.rooms.map(()=>[R(),R(),R(),R()])}}
  function mutate(g,R,p){const J=v=>Math.min(.9999,Math.max(0,v+(R()-.5)*.3)),M=q=>q.map(v=>R()<p?(R()<.25?R():J(v)):v);return {l:g.l.map(M),e:g.e.map(M),w:g.w.map(M)}}
  function cross(a,b,R){const P=(x,y)=>x.map((q,i)=>(R()<.5?q:y[i]).slice());return {l:P(a.l,b.l),e:P(a.e,b.e),w:P(a.w,b.w)}}

  // wstawia odcinek długości len w kawałku ściany; pozycja z genu, z dala od narożników (min. 1 kratka, przy krótkich – środek)
  let X_CM=.25;
  function place(O,seg,len,t,pos){const n=seg.keys.length;len=Math.min(len,n);const free=n-len,m=Math.min(Math.max(1,Math.round(.3/(X_CM||.25))),Math.floor(free/2)),lo=m,hi=Math.max(lo,free-m);const s=Math.round(lo+(hi-lo)*pos);
    for(let i=s;i<s+len;i++){if(O[seg.keys[i]]&&O[seg.keys[i]]!==t)return false}for(let i=s;i<s+len;i++)O[seg.keys[i]]=t;return true}

  function build(X,g){const O={},V={},CM=X.CM;X_CM=CM;
    if(X.opts.keep)Object.assign(O,X.project.openings?.[X.f]||{});
    // połączenia
    X.links.forEach((L,i)=>{const q=g.l[i];let b=L.b;if(!b){const c=L.cand;b=c[Math.min(c.length-1,Math.floor(q[2]*q[2]*c.length))]}
      const a1=L.a<b?L.a:b,b1=L.a<b?b:L.a,segs=X.inner.filter(s=>s.a===a1&&s.b===b1&&s.keys.length>=Math.min(L.len,3));if(!segs.length)return;
      const seg=segs[Math.floor(q[0]*segs.length)];place(O,seg,L.t==='opening'?Math.max(L.len,Math.round(seg.keys.length*(.4+q[1]*.6))):L.len,L.t,q[1])});
    // drzwi zewnętrzne
    X.ext.forEach((E,i)=>{const q=g.e[i],segs=X.outer.filter(s=>s.a===E.room&&(E.side==='any'||s.side===E.side)&&s.keys.length>=E.len);if(!segs.length)return;const seg=segs[Math.floor(q[0]*segs.length)];
      if(place(O,seg,E.len,'door',q[1])&&E.garage){const n=seg.keys.length,len=Math.min(E.len,n);for(const k of seg.keys)if(O[k]==='door')V[k]={variant:'garage'}}});
    // okna: dla każdego pokoju docelowa długość (1/8 podłogi przy wysokości ok. 1,5 m), rozłożona na strony wg nasłonecznienia i genu
    X.rooms.forEach((r,i)=>{const t=X.type[r],q=g.w[i],segs=X.outer.filter(s=>s.a===r&&s.keys.length>=3);if(!segs.length)return;
      const hab=HAB.has(t),rule=X.winRules.filter(c=>c.room===r);let want=hab?X.area[r]/12*(.9+q[0]*.7):t==='lazienka'||t==='wc'||t==='pralnia'?(q[0]>.25?.6:0):t==='hol'||t==='wiatrolap'?(q[0]>.55?.9:0):t==='garaz'||t==='tech'?(q[0]>.7?.6:0):0;
      // reguły: przeszklenie / okno od strony – najpierw one
      for(const c of rule){const ts=c.types||['window'],tt=ts.includes('hst')&&(!ts.includes('window')||t==='salon')?'hst':'window',ss=segs.filter(s=>(c.edge||'any')==='any'||s.side===c.edge).sort((p,q2)=>q2.keys.length-p.keys.length);
        if(ss.length){const len=Math.round(Math.max(+c.meters||1,tt==='hst'?2.4:1)/CM);place(O,ss[0],len,tt,.5);want-=len*CM}}
      if(want<=.05)return;
      const S=X.SUNT||SUN,w=S[t]||SUN.inne,score=s=>(w[s.side]??.6)+(q[1]-.5)*.5*(s.side===['north','east','south','west'][Math.floor(q[2]*4)]?1:0);
      const order=segs.slice().sort((p,q2)=>score(q2)-score(p)||q2.keys.length-p.keys.length);let k=0;
      while(want>.3&&k<order.length){const s=order[k++];if(hab&&(w[s.side]??.6)<.3&&want<X.area[r]/24)break;const maxLen=Math.min(Math.round((t==='salon'&&q[3]>.5?3:2)/CM),s.keys.length-2),len=Math.max(Math.round(.6/CM),Math.min(maxLen,Math.round(want/CM)));
        if(len<2)continue;const tt=t==='salon'&&q[3]>.5&&len*CM>=2?'hst':'window';if(place(O,s,len,tt,.25+q[3]*.5))want-=len*CM}});
    return {O,V}}

  function score(X,B,full){const {O}=B,CM=X.CM,f=X.f;let pen=0;const notes=[],res=[],parts={};let p0=0;const part=n=>{parts[n]=(parts[n]||0)+pen-p0;p0=pen};
    // dojście: graf drzwi / przejść
    const G={};for(const r of X.rooms)G[r]=new Set();const segOf=new Map();for(const s of X.inner)for(const k of s.keys)segOf.set(k,s);
    for(const [k,t] of Object.entries(O)){if(t!=='door'&&t!=='opening')continue;const s=segOf.get(k);if(s){G[s.a]?.add(s.b);G[s.b]?.add(s.a)}}
    const start=X.entryType;if(start){const seen=new Set([start]),q=[start];while(q.length){const c=q.pop();for(const n of G[c]||[])if(!seen.has(n)){seen.add(n);q.push(n)}}
      for(const r of X.rooms)if(!seen.has(r)){pen+=12;notes.push(X.name[r]+': brak drzwi / dojścia')}}
    part('Dojście');
    // światło dzienne i nasłonecznienie
    const win={},bySide={north:0,east:0,south:0,west:0};let tot=0;for(const s of X.outer){for(const k of s.keys){const t=O[k];if(t!=='window'&&t!=='hst')continue;win[s.a]=win[s.a]||{len:0,good:0};const w=(SUN[X.type[s.a]]||SUN.inne)[s.side]??.6;win[s.a].len+=CM;win[s.a].good+=CM*w;bySide[s.side]+=CM;tot+=CM}}
    for(const r of X.rooms){const t=X.type[r];if(!HAB.has(t))continue;const need=X.area[r]/12,have=win[r]?.len||0;if(have<need){pen+=Math.min(8,(need-have)/need*8);if(have<need*.7)notes.push(X.name[r]+': za mało okien ('+have.toFixed(1)+' m, potrzeba ~'+need.toFixed(1)+' m)')}
      if(have>need*2.6){pen+=Math.min(4,(have-need*2.6)*.6)}if(have)pen+=(1-win[r].good/have)*3}
    part('Światło i nasłonecznienie');
    for(const c of X.sideMax){const sh=tot?bySide[c.edge]/tot*100:0;if(sh>+c.value){pen+=(c.severity==='hard'?10:4)+(sh-c.value)*.2;notes.push('od '+({north:'północy',east:'wschodu',south:'południa',west:'zachodu'}[c.edge])+' '+Math.round(sh)+'% okien (najwyżej '+c.value+'%)')}}
    // warunki projektu (walidator na rzucie z nowymi otworami)
    const V=global.HouserValidator;if(V){const p={...X.project,openings:{...X.project.openings,[f]:O}},v=V.create(p);
      for(const c of X.conds){if(!['openingBetween','exteriorOpening','reachableRooms','validOpenings','maxSideGlazing'].includes(c.type))continue;let r={ok:true,detail:''};try{r=v.evaluate(c)}catch(_){}
        if(!r.ok)pen+=c.severity==='hard'?10:c.severity==='medium'?4:1.5;if(full)res.push({label:c.label||(global.HouserFill&&global.HouserFill.label?global.HouserFill.label(X.project,f,c):c.type),severity:c.severity,ok:r.ok,detail:r.detail,c})}}
    part('Warunki projektu');
    // drzwi: ile ich jest (za dużo drzwi = gorzej)
    let doors=0;for(const s of X.inner){let run=0;for(const k of s.keys){if(O[k]==='door'){if(!run)doors++;run++}else run=0}}if(doors>X.rooms.length+1)pen+=(doors-X.rooms.length-1)*.8;
    part('Drzwi');
    return {pen,notes,res,parts,win:tot,doors}}

  async function search(project,f,opts){opts=opts||{};const X=ctx(project,f,opts);if(X.rooms.length<2)return {ok:false,msg:'Na tym piętrze nie ma jeszcze pomieszczeń.',results:[]};
    const tm=opts.timeMs||10000,T0=Date.now(),R=rng(opts.seed||Date.now()),pop=opts.pop||30;let evals=0,tries=0,last=0;const pool=[];
    const ev=g=>{const B=build(X,g),s=score(X,B);evals++;return {g,B,pen:s.pen}};
    const tick=async()=>{const now=Date.now();if(now-last>250){last=now;opts.onProgress&&opts.onProgress({t:now-T0,tm,evals,tries,best:pool[0]?{pen:pool[0].pen}:null});await new Promise(r=>setTimeout(r,0))}};
    while(Date.now()-T0<tm&&!(opts.stop&&opts.stop())){tries++;let P=Array.from({length:pop},()=>ev(randomGenome(X,R))).sort((a,b)=>a.pen-b.pen),stall=0,best=P[0].pen;
      while(stall<10&&Date.now()-T0<tm&&!(opts.stop&&opts.stop())){const next=P.slice(0,3);while(next.length<pop){const t=()=>P[Math.floor(R()*R()*P.length)];next.push(ev(mutate(R()<.5?cross(t().g,t().g,R):t().g,R,.12+R()*.2)))}
        P=next.sort((a,b)=>a.pen-b.pen);if(P[0].pen<best-1e-6){best=P[0].pen;stall=0}else stall++;await tick()}
      for(const x of P.slice(0,3)){const sig=JSON.stringify(x.B.O);if(!pool.some(y=>y.sig===sig))pool.push({...x,sig})}pool.sort((a,b)=>a.pen-b.pen);await tick()}
    // różne warianty: inny zestaw drzwi / okien
    const diff=(a,b)=>{const ka=Object.keys(a.B.O),kb=new Set(Object.keys(b.B.O));let d=0;for(const k of ka)if(!kb.has(k)||b.B.O[k]!==a.B.O[k])d++;return d/Math.max(1,ka.length)};
    const pick=[];for(const x of pool){if(pick.length>=(opts.n||5))break;if(pick.every(p=>diff(p,x)>.15))pick.push(x)}for(const x of pool)if(pick.length<(opts.n||5)&&!pick.includes(x))pick.push(x);
    return {ok:true,evals,tries,t:Date.now()-T0,results:pick.map(x=>{const s=score(X,x.B,true),hard=s.res.filter(r=>r.severity==='hard');return {openings:x.B.O,variants:x.B.V,pen:s.pen,score:Math.max(0,Math.round((10-s.pen/5)*10)/10),notes:s.notes,res:s.res.map(r=>({label:r.label,severity:r.severity,ok:r.ok,detail:r.detail,c:r.c})),parts:s.parts,hardN:hard.length,fails:hard.filter(r=>!r.ok).length,win:s.win,doors:s.doors}})}}

  global.HouserOpen={prepare,search,SUN};
})(typeof window!=='undefined'?window:globalThis);
