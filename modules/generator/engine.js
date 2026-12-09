// Generator układu domu: ankieta -> program (pomieszczenia + warunki z reguł w rules.js) -> algorytm genetyczny -> rzut.
// Rzut powstaje z gotowych schematów (pasy: strefa wejścia / korytarz / strefa ogrodowa; blok dzienny i nocny; garaż z boku).
// Genom: schemat, głębokość i wielkość domu, szerokość korytarza, kondygnacja pomieszczeń „flex”, strefa i kolejność pomieszczeń, schody.
// Ocena: każdy warunek ma funkcję sprawdzającą w rejestrze CHECKS (ocena 0..1, waga wg ważności) – nowy typ warunku = nowa funkcja.
// Liczymy w układzie „kanonicznym” (ogród na dole rzutu); toProject obraca rzut tak, żeby ogród był po wybranej stronie świata.
// HouserGen.program(answers) -> prog; HouserGen.createRun(prog,{seed,pop}) -> {step(), best, top(n)}; HouserGen.toProject(prog, layout, name)
// Wymaga modules/generator/rules.js; schody – shared/stairs.js.
(function(global){
  const RU=global.HouserGenRules,T=RU.TYPES,C=.5,C2=C*C,OUT='poza_obrysem',LO='ground',UP='upper';
  const SIDES=['N','E','S','W'],EN={north:'N',east:'E',south:'S',west:'W'};
  const SEV_W={hard:10,medium:4,soft:1.5};
  const KNOWN=new Set(['minArea','maxArea','fullPainted','contiguousAll','adjacent','notAdjacent','edge','exactOverlay','overlapMin','sharedEdgeMin','minRoomWidth','edgeLengthMin','validOpenings','openingBetween','exteriorOpening','reachableRooms']);
  const rnd=seed=>{let a=seed>>>0;return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}};
  const fmt=(v,d=1)=>(Math.round(v*10**d)/10**d).toFixed(d).replace('.',',');
  const tOf=r=>T[r.type]||{};

  // ---------- ankieta -> odpowiedzi znormalizowane
  // odpowiedzi -> założenia generatora (wartości domyślne, zakresy). Zależności między opcjami liczy silnik kreatora (wizard.js).
  function answers(raw){return baseAnswers(raw)}
  function baseAnswers(raw){const o={};for(const q of RU.QUESTIONS)o[q.id]=raw&&raw[q.id]!=null?raw[q.id]:(Array.isArray(q.def)?q.def.slice():q.def);
    o.persons=Math.max(1,Math.min(10,Math.round(+o.persons||4)));o.beds=Math.max(1,Math.min(6,Math.round(+o.beds||3)));
    // metraż w widełkach (dawniej jedna liczba 'area' = widełki ±5%)
    const legacy=Math.max(0,+(raw&&raw.area)||0);o.areaMin=Math.max(0,+o.areaMin||0);o.areaMax=Math.max(0,+o.areaMax||0);if(!o.areaMin&&!o.areaMax&&legacy){o.areaMin=Math.round(legacy*.95);o.areaMax=Math.round(legacy*1.05)}
    if(o.areaMin&&o.areaMax&&o.areaMin>o.areaMax)[o.areaMin,o.areaMax]=[o.areaMax,o.areaMin];o.area=o.areaMin&&o.areaMax?(o.areaMin+o.areaMax)/2:o.areaMin?o.areaMin*1.05:o.areaMax?o.areaMax*.95:0;
    o.salonMin=Math.max(0,+o.salonMin||0);o.masterMin=Math.max(0,+o.masterMin||0);if(!Array.isArray(o.rules))o.rules=[];if(!Array.isArray(o.prefs))o.prefs=[];if(!Array.isArray(o.cat))o.cat=[];
    // zabezpieczenie silnika (zwykle załatwia to już kreator): L tylko parterowy, antresola tylko z poddaszem / piętrem
    // tryb „pomieszczenia”: listy parteru i góry oraz połączenia (kreator) -> pola dla reguł
    if(raw&&raw.mode==='rooms'){o.mode='rooms';o.progG=raw.progG?{...raw.progG}:null;o.progU=raw.progU?{...raw.progU}:null;o.links={...(raw.links||{})};o.sz={...(raw.sz||{})};RU.deriveRooms(o)}
    if(o.storeys==='1'&&Array.isArray(o.extras))o.extras=o.extras.filter(x=>x!=='mezz');
    for(const q of RU.QUESTIONS)if((q.type==='choice'||q.type==='cards')&&!q.options.some(([v])=>String(v)===String(o[q.id])))o[q.id]=q.def;
    o.garage=String(o.garage);if(!Array.isArray(o.extras))o.extras=[];return o}
  // ---------- program: pomieszczenia i warunki z reguł
  function program(raw){const A=answers(raw),one=A.storeys==='1',rooms=[];
    const P={A,rooms,one,floors:one?[LO]:[LO,UP],has:id=>rooms.some(r=>r.id===id),room:id=>rooms.find(r=>r.id===id)};
    if(A.mode==='rooms')rooms.push(...RU.customRooms(A));
    else for(const E of RU.ROOMS){if(E.when&&!E.when(A))continue;const n=E.repeat?E.repeat(A):1;
      for(let i=1;i<=n;i++){const f=E.floor==='night'?(one?LO:UP):E.floor==='flex'?(one?LO:'flex'):E.floor;if(f===UP&&one)continue;
        const t=T[E.type];rooms.push({id:E.id.replace('{i}',i),type:E.type,f,area:E.area(A,i,P),name:E.name?E.name(A,i,P):t.name,color:t.color,blk:E.blk,door:E.door,zones:E.zones})}}
    // metraż podany przez inwestora: przeskaluj (bez najmniejszych pomieszczeń; korytarze dochodzą z rzutu ok. 10%)
    const sum=rooms.filter(r=>r.type!=='garaz'&&r.type!=='pustka').reduce((a,r)=>a+r.area,0);if(A.area>0){const k=Math.max(.6,Math.min(1.8,A.area*.88/sum));for(const r of rooms)if(r.area>5&&r.type!=='garaz'&&r.type!=='pustka')r.area=Math.round(r.area*k*2)/2}
    for(const r of rooms){if(r.id==='salon'&&A.salonMin)r.area=Math.max(r.area,A.salonMin*1.05);if(r.id==='sypialnia1'&&A.masterMin)r.area=Math.max(r.area,A.masterMin*1.05)}
    // strony: kanoniczny dół = ogród
    const gi=SIDES.indexOf(A.garden),abs={bottom:A.garden,left:SIDES[(gi+1)%4],top:SIDES[(gi+2)%4],right:SIDES[(gi+3)%4]};
    P.abs=abs;P.canOf=Object.fromEntries(Object.entries(abs).map(([k,v])=>[v,k]));P.cars=+A.garage;
    P.conditions=conditions(P);P.templates=templates(P);return P}
  function conditions(P){const out=[],A=P.A;
    for(const R of RU.RULES){const push=(c,r)=>{for(const x of [].concat(c||[])){const o={enabled:true,rule:R.id,group:R.group,...x};if(!o.floor&&!o.upperFloor&&!['areaFit','areaRange','roomShapes','compact','floorsBalance','stairsFit'].includes(o.type))o.floor=r?(r.f==='flex'?'auto':r.f):LO;out.push(o)}};
      if(R.each){if(R.when&&!R.when(A,P))continue;for(const r of P.rooms){if(!R.each({...r,t:T[r.type]}))continue;push(R.make({...r,t:T[r.type]},A,P),r)}}
      else if(!R.when||R.when(A,P))push(R.make(null,A,P),null)}
    return out}

  // ---------- schematy (drzewa podziału na bloki i pasy)
  function templates(P){const {A}=P,L=[],one=P.one,rect=A.shape==='rect'||A.shape==='barn',Ls=A.shape==='L';
    if(!Ls)L.push({id:'pasy',name:'Trzy pasy z korytarzem',blocks:[{blk:'*',hall:true}]});
    // dom z piętrem: L / dowolny – skrzydło dzienne może zostać parterowe (etap pośredni: która część ma piętro)
    if(!one&&(Ls||A.shape==='any'))L.push({id:'dzien-noc',name:Ls?'L: skrzydło dzienne i nocne':'Strefa dzienna | nocna',blocks:[{blk:'day'},{blk:'night',hall:true}],L:Ls?true:'gene'});
    if(one&&A.shape!=='barn')L.push({id:'dzien-noc',name:Ls?'L: skrzydło dzienne i nocne':'Strefa dzienna | nocna',blocks:[{blk:'day'},{blk:'night',hall:true}],L:Ls?true:(rect?false:'gene')});
    return L}
  function blockLeaves(b,f){if(b.blk==='gar')return [{id:'G',cls:'gar',blk:'gar'}];
    if(b.hall)return [{id:b.blk+'T',cls:'front',blk:b.blk},{id:b.blk+'H',cls:'hall',blk:b.blk,hall:f===UP?'hol_gora':'hol'},{id:b.blk+'B',cls:'garden',blk:b.blk}];
    return [{id:b.blk+'T',cls:'front',blk:b.blk},{id:b.blk+'B',cls:'garden',blk:b.blk}]}

  // ---------- genom
  function randomGenome(P,R){const g={tpl:Math.floor(R()*P.templates.length),D:R(),hT:R(),fk:R(),jit:[.6+R()*.9,.6+R()*.9],mirror:R()<.5,lr:R(),la:R()<.5,gD:R()<.5,
    zone:{},ord:{},fl:{},pk:{},tr:{ground0:R(),ground1:R(),upper0:R(),upper1:R()},st:R(),se:R()<.5,sd:R()<.5,stk:R(),lw:R()};for(const r of P.rooms){g.zone[r.id]=R();g.ord[r.id]=R();g.fl[r.id]=R();g.pk[r.id]=R()}return g}
  function mutate(g,P,R,rate){const m=JSON.parse(JSON.stringify(g)),p=rate||.18,J=(v,s)=>Math.max(0,Math.min(.9999,v+(R()-.5)*s));
    if(R()<p*.4)m.tpl=Math.floor(R()*P.templates.length);if(R()<p)m.D=J(m.D,.4);if(R()<p)m.hT=R();if(R()<p)m.fk=J(m.fk,.3);if(R()<p)m.jit=m.jit.map(v=>Math.max(.45,Math.min(2.2,v*(1+(R()-.5)*.5))));
    if(R()<p*.5)m.mirror=!m.mirror;if(R()<p)m.lr=J(m.lr,.5);if(R()<p*.5)m.la=!m.la;if(R()<p*.5)m.gD=!m.gD;if(R()<p)m.st=J(m.st,.5);if(R()<p*.5)m.se=!m.se;if(R()<p*.5)m.sd=!m.sd;if(R()<p)m.stk=R();if(R()<p)m.lw=R();m.tr=m.tr||{};for(const k of ['ground0','ground1','upper0','upper1'])if(R()<p)m.tr[k]=R();
    for(const r of P.rooms){if(R()<p)m.zone[r.id]=R();if(R()<p)m.ord[r.id]=J(m.ord[r.id],.6);if(R()<p*.5)m.fl[r.id]=R();if(R()<p)m.pk[r.id]=R()}
    // zamiana miejscami dwóch pomieszczeń
    if(R()<p*1.5){const ids=P.rooms.map(r=>r.id),a=ids[Math.floor(R()*ids.length)],b=ids[Math.floor(R()*ids.length)];[m.ord[a],m.ord[b]]=[m.ord[b],m.ord[a]];[m.zone[a],m.zone[b]]=[m.zone[b],m.zone[a]]}
    return m}
  function cross(a,b,R){const o={};for(const k of Object.keys(a)){if(k==='zone'||k==='ord'||k==='fl'||k==='pk'){o[k]={};for(const id of Object.keys(a[k]))o[k][id]=R()<.5?a[k][id]:b[k][id]}else o[k]=JSON.parse(JSON.stringify(R()<.5?a[k]:b[k]))}return o}

  // ---------- budowa rzutu z genomu (układ kanoniczny)
  // fast – sam układ pokoi (bez drzwi, okien i schodów): do szukania; pełny rzut tylko dla najlepszych
  function build(P,g,fast){const tp=P.templates[g.tpl%P.templates.length],one=P.one,floors=P.floors;
    const rooms=P.rooms.map(r=>({...r,f:r.f==='flex'?(g.fl[r.id]<.5?LO:UP):r.f}));
    const blocks=tp.blocks.map(b=>({...b}));if(P.cars)blocks.push({blk:'gar'});
    const leaves={};for(const f of floors)leaves[f]=blocks.map(b=>blockLeaves(b,f));
    const assign={};
    for(const r of rooms){const t=T[r.type],zones=r.zones||t.zones||[],blk=r.blk||t.blk||'any';
      // dom z piętrem: podział dzień / noc dotyczy góry – na parterze pomieszczenia mogą stać w obu skrzydłach
      const cand=leaves[r.f].flat().filter(L=>zones.includes(L.cls)&&(L.blk==='gar'?zones.includes('gar'):(L.blk==='*'||blk==='any'||L.blk===blk||(!one&&r.f===LO))));
      if(cand.length)assign[r.id]=cand[Math.floor(g.zone[r.id]*cand.length)].id}
    // L z poddaszem nad skrzydłem z korytarzem: jego obrys wyznacza góra, więc pod spodem jest miejsce – najpierw tam wstawiamy pomieszczenia parteru (poza dziennymi), skrzydło parterowe zostaje tylko na resztę
    if(tp.L===true&&!one){const hi=blocks.findIndex(b=>b.hall),di=blocks.findIndex(b=>b.blk!=='gar'&&!b.hall);
      if(hi>=0&&di>=0){const sum=(f,bi)=>rooms.filter(r=>r.f===f&&leaves[f][bi].some(L=>L.id===assign[r.id])).reduce((a,r)=>a+r.area,0);
        let spare=sum(UP,hi)*(P.A.storeys==='attic'?1.12:1)-sum(LO,hi);
        const mv=rooms.filter(r=>r.f===LO&&leaves[LO][di].some(L=>L.id===assign[r.id])).sort((p,q)=>((T[p.type].blk==='day')-(T[q.type].blk==='day'))||p.area-q.area);
        for(const r of mv){if(r.area>spare+2)continue;const zones=r.zones||T[r.type].zones||[],c=leaves[LO][hi].filter(L=>zones.includes(L.cls));if(!c.length)continue;assign[r.id]=c[Math.floor(g.zone[r.id]*c.length)].id;spare-=r.area}}}
    const inLeaf=(f,id)=>rooms.filter(r=>r.f===f&&assign[r.id]===id).sort((a,b)=>g.ord[a.id]-g.ord[b.id]);
    const hT=one?3+Math.round(g.hT*2):4+Math.round(g.hT*3),barn=P.A.shape==='barn';
    const dR=barn?[13,17]:one?[18,28]:[16,24],Dmain=Math.round(dR[0]+g.D*(dR[1]-dR[0])),fk=.9+g.fk*.18;
    const areaOf=(f,b)=>leaves[f][blocks.indexOf(b)].reduce((s,L)=>s+inLeaf(f,L.id).reduce((a,r)=>a+r.area,0),0),attic=P.A.storeys==='attic';
    for(const b of blocks){if(b.blk==='gar'){b.w=P.cars===1?8:13;continue}
      // prawdziwe L: skrzydło nocne (z korytarzem) biegnie wzdłuż, ma głębokość 8–10 m; dzienne – w poprzek, szerokie 7–9 m i dłuższe (wystaje = noga L)
      if(tp.L===true){const dem=Math.max(...floors.filter(f=>b.hall||f===LO).map(f=>areaOf(f,b)*(f===UP&&attic?1.12:1)))*fk/C2; // skrzydło bez korytarza – zwykle parterowe: wielkość z parteru
        if(b.hall){b.h=(one?16:18)+Math.round(g.lr*4);b.w=Math.max(14,Math.round(dem/Math.max(4,b.h-hT)))}
        else{b.w=(one?14:12)+Math.round((g.lw??.5)*4);b.h=Math.max(one?b.w:12,Math.round(dem/b.w))}continue}
      b.h=Dmain;if(b.blk==='night'&&tp.L&&(tp.L===true||g.lr>.6)){const k=.55+(tp.L===true?g.lr:(g.lr-.6)/.4)*.3;b.h=Math.max(14,Math.round(Dmain*k))}
      const dem=Math.max(...floors.map(f=>areaOf(f,b)*(f===UP&&attic?1.12:1)))*fk/C2,eff=b.h-(b.hall?hT:0);b.w=Math.max(6,Math.round(dem/Math.max(4,eff)));
      // skrzydło nie może być kiszką: min. 6,5 m szerokości (13 kratek); gdy za wąskie – szersze i krótsze (krótsze skrzydło = noga L)
      const MINLEG=13+Math.round((g.lw??.5)*4);if(tp.blocks.length>1&&b.w<MINLEG){b.w=MINLEG;b.h=Math.max(MINLEG,Math.min(b.h,Math.round(dem/MINLEG)+(b.hall?hT:0)))}}
    // L: skrzydła różnej długości (min. 3 m różnicy), metraż bez zmian
    if(tp.L===true){const hb=blocks.find(b=>b.hall),db=blocks.find(b=>b.blk!=='gar'&&!b.hall);if(hb&&db&&Math.abs(db.h-hb.h)<6){const A0=db.w*db.h;
      // ten sam metraż, inne proporcje: dłuższa i węższa (min. 6 m) albo krótsza i szersza noga
      if(db.h>=hb.h||A0/(hb.h+6)>=12){db.h=hb.h+6;db.w=Math.max(12,Math.round(A0/db.h))}else{db.h=Math.max(12,hb.h-6);db.w=Math.round(A0/db.h)}}}
    const mainH=Math.max(...blocks.filter(b=>b.blk!=='gar').map(b=>b.h));
    for(const b of blocks)if(b.blk==='gar'){const need=areaOf(LO,b)/C2,short=!(P.A.shape==='rect'||barn)&&g.gD;b.h=short?Math.min(mainH,Math.max(12,Math.ceil(need/b.w))):mainH;
      // L: garaż przedłuża krótsze skrzydło (ta sama głębokość i wyrównanie) – obrys zostaje literą L, nie T / U
      if(tp.L===true){const nb=blocks.filter(q=>q.blk!=='gar').sort((p,q)=>p.h-q.h)[0];if(nb&&nb.h<mainH){b.h=nb.h;b.nb=nb;b.w=Math.max(b.w,Math.ceil(need/b.h))}}}
    // garaż stoi obok krótszego skrzydła
    let order=blocks;if(tp.L===true){const gb=blocks.find(b=>b.blk==='gar'&&b.nb);if(gb){order=blocks.filter(b=>b!==gb);const ni=order.indexOf(gb.nb);order.splice(ni===0?0:ni+1,0,gb)}}
    if(blocks.some(b=>!(b.w>0&&b.h>0)))return null;
    const H=Math.max(...blocks.map(b=>b.h)),W=blocks.reduce((s,b)=>s+b.w,0);if(W>80||H>80)return null;
    let x0=0;for(const b of (g.mirror?[...order].reverse():order)){b.x=x0;b.y=g.la||b.h===H?0:H-b.h;x0+=b.w}
    for(const b of blocks)if(b.blk==='gar')b.y=b.nb?b.nb.y:P.canOf[P.A.entrance]==='bottom'?H-b.h:0;
    {const main=blocks.find(b=>b.blk==='day')||blocks.filter(b=>b.blk!=='gar').sort((p,q)=>q.w*q.h-p.w*p.h)[0];for(const b of blocks)b.wing=b!==main&&(b.blk==='gar'||b.h<H||b.w*b.h<main.w*main.h*.8)} // skrzydło L i garaż – dach skrzydła wybierany osobno; główny blok = dzienny (salon pod dachem dwuspadowym), inaczej największy
    const grid={};for(const f of floors)grid[f]=new Array(W*H).fill(OUT);
    const leafRect={},warn=[];
    // pasy w bloku: wysokości z sumy powierzchni obu kondygnacji (ściany idą w pionie)
    for(const b of blocks){const bi=blocks.indexOf(b),Ls=leaves[floors[0]][bi];
      if(Ls.length===1){for(const f of floors)if(!(f===UP&&b.blk==='gar'))leafRect[f+':'+Ls[0].id]={x:b.x,y:b.y,w:b.w,h:b.h};continue}
      const wsum=L=>floors.reduce((s,f)=>s+inLeaf(f,L.id).reduce((a,r)=>a+r.area,0),0);
      const hallL=Ls.find(L=>L.cls==='hall'),hh=hallL?hT:0,rest=b.h-hh,others=Ls.filter(L=>L!==hallL),ws=others.map((L,i)=>wsum(L)*(g.jit[i]||1)),tot=ws.reduce((a,v)=>a+v,0)||1;
      const hs=others.map((L,i)=>ws[i]>0?Math.max(5,Math.round(rest*ws[i]/tot)):0),diff=rest-hs.reduce((a,v)=>a+v,0);if(hs.length){const k=hs[0]>=hs[hs.length-1]?0:hs.length-1;hs[k]+=diff}
      if(hs.some(v=>v<0))return null;
      let y=b.y,oi=0;for(const L of Ls){const h=L===hallL?hh:hs[oi++];for(const f of floors)leafRect[f+':'+L.id]={x:b.x,y,w:b.w,h};y+=h}}
    const hallRects=f=>Object.entries(leafRect).filter(([k])=>k.startsWith(f+':')&&/H$/.test(k)).map(([,r])=>r);
    // skracanie holu: na końcu korytarza pomieszczenie z pasa obok pogłębia się o szerokość korytarza (genom tr: brak / z pasa od wejścia / od ogrodu)
    for(const f of floors)for(const b of blocks){if(f===UP&&b.blk==='gar')continue;const Ls=leaves[f][blocks.indexOf(b)],hallL=Ls.find(L=>L.hall),hr=hallL&&leafRect[f+':'+hallL.id];
      if(hr)for(let y=hr.y;y<hr.y+hr.h;y++)for(let x=hr.x;x<hr.x+hr.w;x++)grid[f][y*W+x]=null;
      const mode=k=>{const v=g.tr?.[f+k]??0;return v<.4?null:v<.7?'front':'garden'};
      for(const L of Ls){if(L.hall)continue;const r=leafRect[f+':'+L.id];if(!r||r.w<=0||r.h<=0)continue;const rs=inLeaf(f,L.id);
        if(!rs.length){for(let y=r.y;y<r.y+r.h;y++)for(let x=r.x;x<r.x+r.w;x++)grid[f][y*W+x]=null;continue}
        const ext=hr&&hr.w>=hr.h?{first:mode(0)===L.cls?hr.h:0,last:mode(1)===L.cls?hr.h:0}:{first:0,last:0};
        paintBand(g,grid[f],W,r,rs,hr||hallRects(f).find(h=>h.x<r.x+r.w&&h.x+h.w>r.x)||null,ext)}
      if(hallL&&hr)paintHall(g,grid[f],W,hr,inLeaf(f,hallL.id),hallL.hall,warn)}
    for(const f of floors)fillGaps(grid[f],W,H);
    for(const f of floors)for(const [k,hr] of Object.entries(leafRect))if(k.startsWith(f+':')&&/H$/.test(k))trimHall(grid[f],W,H,hr,f===LO?'hol':'hol_gora',rooms,!one);
    const stairs=one||fast?null:placeStairs(P,g,grid,W,H,leafRect);
    for(const b of blocks){b.salon=false;for(let y=b.y;y<b.y+b.h&&!b.salon;y++)for(let x=b.x;x<b.x+b.w;x++)if(grid[LO][y*W+x]==='salon'){b.salon=true;break}}
    const lay={W,H,grid,blocks,rooms,tp:tp.id,tpName:tp.name,stairs,warn,hT,g,leafRect,leaves,assign};
    if(fast){lay.fast=true;lay.openings={}}else lay.openings=openingsFor(P,lay);return lay}
  // piętro na zatwierdzonym parterze: parter bez zmian, piętro malowane od nowa w tych samych pasach (ściany nad ścianami),
  // geny pomieszczeń piętra z g; schody i otwór w stropie – z parteru
  // low – numery bloków bez piętra (niższa, parterowa część domu); domyślnie: garaż i bloki bez korytarza
  function defaultLow(base,P){const salonB=(b)=>{for(let y=b.y;y<b.y+b.h;y++)for(let x=b.x;x<b.x+b.w;x++)if(base.grid[LO][y*base.W+x]==='salon')return true;return false};
    return (base?.blocks||[]).map((b,i)=>b.blk==='gar'||(!blockLeaves(b,UP).some(L=>L.hall)&&!(P&&P.has('pustka')&&salonB(b)))?i:-1).filter(i=>i>=0)}
  function buildUpper(P,base,g,low,fast){if(!base||P.one)return base;const {W,H,blocks,leafRect,rooms}=base,warn=[];low=new Set(low||defaultLow(base,P));
    const leaves=blocks.map((b,i)=>low.has(i)?[]:blockLeaves(b,UP)),assign={};
    for(const r of rooms){if(r.f!==UP)continue;const t=T[r.type],zones=r.zones||t.zones||[],blk=r.blk||t.blk||'any';
      let cand=leaves.flat().filter(L=>zones.includes(L.cls)&&(L.blk==='gar'?zones.includes('gar'):(L.blk==='*'||blk==='any'||L.blk===blk)));if(!cand.length)cand=leaves.flat().filter(L=>L.blk!=='gar'&&zones.includes(L.cls));if(cand.length)assign[r.id]=cand[Math.floor(g.zone[r.id]*cand.length)].id}
    const inLeaf=id=>rooms.filter(r=>r.f===UP&&assign[r.id]===id).sort((a,b)=>g.ord[a.id]-g.ord[b.id]);
    const grid={[LO]:base.grid[LO].slice(),[UP]:new Array(W*H).fill(OUT)},arr=grid[UP];
    for(const b of blocks){if(b.blk==='gar'||low.has(blocks.indexOf(b)))continue;const Ls=leaves[blocks.indexOf(b)],hallL=Ls.find(L=>L.hall),hr=hallL&&leafRect[UP+':'+hallL.id];
      if(!hallL)for(const L of Ls){const r=leafRect[UP+':'+L.id];if(r)for(let y=r.y;y<r.y+r.h;y++)for(let x=r.x;x<r.x+r.w;x++)arr[y*W+x]=null}
      if(hr)for(let y=hr.y;y<hr.y+hr.h;y++)for(let x=hr.x;x<hr.x+hr.w;x++)arr[y*W+x]=null;
      const mode=k=>{const v=g.tr?.[UP+k]??0;return v<.4?null:v<.7?'front':'garden'};
      for(const L of Ls){if(L.hall)continue;const r=leafRect[UP+':'+L.id];if(!r||r.w<=0||r.h<=0)continue;const rs=inLeaf(L.id);
        if(!rs.length){for(let y=r.y;y<r.y+r.h;y++)for(let x=r.x;x<r.x+r.w;x++)arr[y*W+x]=null;continue}
        const ext=hr&&hr.w>=hr.h?{first:mode(0)===L.cls?hr.h:0,last:mode(1)===L.cls?hr.h:0}:{first:0,last:0};paintBand(g,arr,W,r,rs,hr||null,ext)}
      if(hallL&&hr)paintHall(g,arr,W,hr,inLeaf(hallL.id),hallL.hall,warn)}
    fillGaps(arr,W,H);
    let stairs=null;if(base.stairs){const up=base.stairs._cells.upper;stairs={...base.stairs,fit:base.stairs.fitLow!==false&&up.every(([x,y])=>['hol_gora','pustka'].includes(arr[y*W+x]))};for(const [x,y] of up)arr[y*W+x]='schody'}
    const lay={...base,low:[...low],grid,stairs,warn:[...base.warn.filter(w=>w!=='hall-short'),...warn],g:{...base.g,...g,base:undefined},gu:g,_st:undefined,fast:!!fast};lay.openings=fast?{}:openingsFor(P,lay);return lay}
  // martwe końcówki korytarza: zostaje odcinek, z którego wchodzi się do pokoi (min. 2 kratki przy każdym) i wiatrołapu;
  // resztę dostają pokoje po obu stronach pasa (pogłębiają się). Przy schodach (dom z piętrem) korytarz min. 5 m.
  function trimHall(arr,W,H,hr,hid,rooms,stairs){const al=hr.w>=hr.h,Lc=al?hr.w:hr.h,dc=al?hr.h:hr.w,at=(u,v)=>{const x=al?hr.x+u:hr.x+v,y=al?hr.y+v:hr.y+u;return x<0||y<0||x>=W||y>=H?OUT:arr[y*W+x]},set=(u,v,id)=>{const x=al?hr.x+u:hr.x+v,y=al?hr.y+v:hr.y+u;arr[y*W+x]=id};
    const needs=id=>{if(id==='wiatrolap'||id==='schody')return true;const r=rooms.find(q=>q.id===id);if(!r)return false;const d=r.door||tOf(r).door||[];return d.includes('hol')||d.includes('hol_gora')||!!tOf(r).pass};
    // każda kratka holu: sąsiad (także za końcem pasa – np. wiatrołap w drugim skrzydle L), który wchodzi z holu → ta kolumna potrzebna
    const cols={};for(let u=0;u<Lc;u++)for(let v=0;v<dc;v++){if(at(u,v)!==hid)continue;for(const [du,dv] of [[1,0],[-1,0],[0,1],[0,-1]]){const id=at(u+du,v+dv);if(id&&id!==OUT&&id!==hid&&needs(id))(cols[id]=cols[id]||[]).push(u)}}
    const mid=Lc/2;let lo=1e9,hi=-1;for(const us of Object.values(cols)){const s=us.slice().sort((p,q)=>Math.abs(p-mid)-Math.abs(q-mid)).slice(0,2);for(const u of s){lo=Math.min(lo,u);hi=Math.max(hi,u)}}
    if(hi<0)return;if(stairs&&hi-lo+1<10){const c=(lo+hi)/2;lo=Math.max(0,Math.floor(c-5));hi=Math.min(Lc-1,lo+9)}
    for(let u=0;u<Lc;u++){if(u>=lo&&u<=hi)continue;for(let v=0;v<dc;v++){if(at(u,v)!==hid)continue;const up=at(u,-1),dn=at(u,dc),ok=x=>x&&x!==OUT&&x!==hid&&x!=='schody'&&x!=='pustka';
      const id=v<dc/2?(ok(up)?up:ok(dn)?dn:null):(ok(dn)?dn:ok(up)?up:null);if(id)set(u,v,id)}}}
  function fillGaps(arr,W,H){for(let pass=0;pass<60;pass++){let left=0;const nx=arr.slice();for(let i=0;i<arr.length;i++){if(arr[i]!==null)continue;const x=i%W,y=(i-x)/W,cnt={};
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const a=x+dx,b=y+dy;if(a<0||b<0||a>=W||b>=H)continue;const v=arr[b*W+a];if(v&&v!==OUT&&v!=='schody'&&v!=='pustka')cnt[v]=(cnt[v]||0)+1}
      const best=Object.entries(cnt).sort((p,q)=>q[1]-p[1])[0];if(best)nx[i]=best[0];else left++}for(let i=0;i<arr.length;i++)arr[i]=nx[i];if(!left)break}
    for(let i=0;i<arr.length;i++)if(arr[i]===null)arr[i]=OUT}
  // pas pomieszczeń wzdłuż dłuższego boku; małe pomieszczenia jedno za drugim (w głąb pasa) – to, które wchodzi z holu, od strony holu
  function paintBand(g,arr,W,r,rs,hall,ext){const along=r.w>=r.h,Lc=along?r.w:r.h,dc=along?r.h:r.w,dm=dc*C;ext=ext||{first:0,last:0};
    const tot=rs.reduce((a,x)=>a+x.area,0),wI=rs.map(x=>x.area/tot*Lc);
    let hs=null;if(hall){if(along)hs=hall.y>=r.y+r.h?1:hall.y+hall.h<=r.y?0:null;else hs=hall.x>=r.x+r.w?1:hall.x+hall.w<=r.x?0:null}
    const needHall=x=>{const d=x.door||tOf(x).door||[];return d[0]==='hol'||d[0]==='hol_gora'?2:d.includes('hol')||d.includes('hol_gora')?1:0};
    // para jedno za drugim: gdy pomieszczenie za wąskie albo gdy tak chce genom (pk); z tyłu tylko to, do którego nie wchodzi się z holu
    const slots=[];for(let i=0;i<rs.length;i++){const a=rs[i],b=rs[i+1],ta=tOf(a),wa=wI[i]*C,narrow=wa<ta.minW*.95||dm/Math.max(.1,wa)>(ta.asp||2.5)*1.05;
      const can=!!b&&dm>=ta.minW+tOf(b).minW-.01&&Math.min(needHall(a),needHall(b))<2&&!(tOf(a).hab&&tOf(b).hab);
      if(can&&(narrow||(g.pk?.[a.id]??1)<.35)){slots.push({items:[a,b],w:wI[i]+wI[i+1]});i++}else slots.push({items:[a],w:wI[i]})}
    // szerokości: pole / głębokość (skrajne pomieszczenie pogłębione o korytarz jest węższe)
    if(!along||hs===null)ext={first:0,last:0};
    {const raw=slots.map((s,i)=>s.items.reduce((a,x)=>a+x.area,0)/(dc+(i===0?ext.first:0)+(i===slots.length-1?ext.last:0))),sr=raw.reduce((a,v)=>a+v,0)||1;slots.forEach((s,i)=>s.w=raw[i]/sr*Lc)}
    const mc=x=>Math.max(2,Math.ceil((tOf(x).minW||1)/C-.01)),ws=slots.map(s=>Math.max(...s.items.map(mc),Math.floor(s.w)));let diff=Lc-ws.reduce((a,v)=>a+v,0);const rem=slots.map((s,i)=>[s.w-Math.floor(s.w),i]).sort((p,q)=>q[0]-p[0]);
    let k=0;while(diff>0&&rem.length){ws[rem[k%rem.length][1]]++;diff--;k++}while(diff<0){const i=ws.indexOf(Math.max(...ws));if(ws[i]<=2)break;ws[i]--;diff++}
    let pos=0;slots.forEach((s,si)=>{const w=ws[si];let items=s.items;
      if(items.length===2){if(hs!==null){const [a,b]=items;if(needHall(b)>needHall(a))items=[b,a];if(hs===1)items=[items[1],items[0]]}else if(g.stk<.5)items=[items[1],items[0]]}
      const ta=items.reduce((a,x)=>a+x.area,0);let d0=0;items.forEach((it,ii)=>{const nx=items[ii+1],dd=ii===items.length-1?dc-d0:Math.max(mc(it),Math.min(dc-(nx?mc(nx):2),Math.round(dc*it.area/ta)));
        for(let u=pos;u<pos+w;u++)for(let v=d0;v<d0+dd;v++){const x=along?r.x+u:r.x+v,y=along?r.y+v:r.y+u;arr[y*W+x]=it.id}d0+=dd});
      const e=si===0?ext.first:si===slots.length-1?ext.last:0;if(e){const id=(hs===1?items[items.length-1]:items[0]).id;for(let u=pos;u<pos+w;u++)for(let k=0;k<e;k++){const y=hs===1?r.y+r.h+k:r.y-1-k,x=r.x+u;if(arr[y*W+x]===null)arr[y*W+x]=id}}
      pos+=w})}
  // pas korytarza: hol + ewentualnie pomieszczenia na jego końcach (WC, techniczne…)
  function paintHall(g,arr,W,r0,rs,hallId,warn){const al=r0.w>=r0.h;
    // wolny odcinek pasa (bez końców zajętych przez pogłębione pomieszczenia)
    let a=0,b=al?r0.w:r0.h;const free=u=>arr[al?r0.y*W+r0.x+u:(r0.y+u)*W+r0.x]===null;while(a<b&&!free(a))a++;while(b>a&&!free(b-1))b--;
    const r=al?{x:r0.x+a,y:r0.y,w:b-a,h:r0.h}:{x:r0.x,y:r0.y+a,w:r0.w,h:b-a};if(b<=a){warn.push('hall-short');return}
    const along=al,Lc=b-a,dc=al?r.h:r.w,dm=dc*C;
    const ws=rs.map(x=>Math.max(2,Math.round(x.area/dm/C)));let used=ws.reduce((a,v)=>a+v,0);if(Lc-used<4){warn.push('hall-short');while(Lc-used<4&&ws.some(v=>v>2)){const i=ws.indexOf(Math.max(...ws));ws[i]--;used--}}
    const head=[],tail=[];rs.forEach((x,i)=>(g.ord[x.id]<.5?head:tail).push(i));let pos=0;
    const put=(id,w)=>{for(let u=pos;u<pos+w;u++)for(let v=0;v<dc;v++){const x=along?r.x+u:r.x+v,y=along?r.y+v:r.y+u;arr[y*W+x]=id}pos+=w};
    for(const i of head)put(rs[i].id,ws[i]);put(hallId,Math.max(0,Lc-used));for(const i of tail)put(rs[i].id,ws[i])}
  // schody: rodzaj z założeń (proste / L / U / kręcone), miejsce: hol, salon albo dowolne (hol / salon / wiatrołap).
  // Kształt biegu i otwór w stropie liczy moduł Schody (HouserStairs.cells) – raz na obrót, potem tylko przesuwamy.
  // Szukamy pozycji, gdzie cały bieg stoi w dozwolonym pomieszczeniu parteru, a wyjście (otwór) wypada w holu piętra (albo w pustce antresoli).
  const STAIR_FOOT={};
  function stairFoot(type,rot){const k=type+'|'+rot;if(STAIR_FOOT[k])return STAIR_FOOT[k];const S=global.HouserStairs,gh=2.8;if(!S)return null;
    const d=S.defaults(type,gh),st={id:'st1',type,rot,width:d.width,risers:d.risers,tread:d.tread,turn:'left',x:40,y:40};let c=null;try{c=S.cells(st,C,gh,120,120)}catch(_){}
    if(!c||!c.lower.length)return null;const off=p=>[p[0]-40,p[1]-40];return STAIR_FOOT[k]={d,lower:c.lower.map(off),upper:c.upper.map(off)}}
  function placeStairs(P,g,grid,W,H,leafRect){const A=P.A,type=['straight','L','U','spiral'].includes(A.stairs)?A.stairs:'straight',place=A.stairsPlace||'hall';
    const lowOk=place==='salon'?['salon']:place==='any'?['hol','salon','wiatrolap']:['hol'],upOk=['hol_gora','pustka'];
    const cand=[];for(const rot of [0,90,180,270]){const F=stairFoot(type,rot);if(!F)continue;
      for(let y=0;y<H;y++)for(let x=0;x<W;x++){let ok=true;for(const [dx,dy] of F.lower){const cx=x+dx,cy=y+dy;if(cx<0||cy<0||cx>=W||cy>=H||!lowOk.includes(grid[LO][cy*W+cx])){ok=false;break}}if(!ok)continue;
        for(const [dx,dy] of F.upper){const cx=x+dx,cy=y+dy;if(!upOk.includes(grid[UP][cy*W+cx])){ok=false;break}}if(ok)cand.push({x,y,rot,F})}}
    let fitLow=true;if(!cand.length)for(const rot of [0,90,180,270]){const F=stairFoot(type,rot);if(!F)continue;for(let y=0;y<H;y++)for(let x=0;x<W;x++){let ok=true;for(const [dx,dy] of F.lower){const cx=x+dx,cy=y+dy;if(cx<0||cy<0||cx>=W||cy>=H||!lowOk.includes(grid[LO][cy*W+cx])){ok=false;break}}if(ok&&F.upper.every(([dx,dy])=>{const cx=x+dx,cy=y+dy;return cx>=0&&cy>=0&&cx<W&&cy<H&&grid[UP][cy*W+cx]!==OUT}))cand.push({x,y,rot,F,loose:true})}}
    // schody stoją przy ścianie (nie na środku pokoju): ocena = ile kratek biegu przylega do ściany; wybór spośród najlepszych
    for(const c of cand){let n=0;for(const [dx,dy] of c.F.lower){const cx=c.x+dx,cy=c.y+dy,v=grid[LO][cy*W+cx];for(const [ex,ey] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=cx+ex,ny=cy+ey,u=nx<0||ny<0||nx>=W||ny>=H?OUT:grid[LO][ny*W+nx];if(u!==v){n++;break}}}c.wall=n/c.F.lower.length}
    if(cand.length){const best=Math.max(...cand.map(c=>c.wall));const keep=cand.filter(c=>c.wall>=best-.05&&c.wall>=.45);if(keep.length)cand.splice(0,cand.length,...keep)}
    let pick,fit=true;if(cand.length){pick=cand[Math.min(cand.length-1,Math.floor(g.st*cand.length))];if(pick.loose)fit=false}else fitLow=false;
    if(!pick){fit=false;const F=stairFoot(type,0)||{d:{width:.9,risers:16,tread:.27},lower:[],upper:[]},hr=Object.entries(leafRect).find(([k])=>k.startsWith(LO+':')&&/H$/.test(k))?.[1]||{x:0,y:0};pick={x:hr.x,y:hr.y,rot:0,F}}
    const F=pick.F,st={id:'st1',type,rot:pick.rot,width:F.d.width,risers:F.d.risers,tread:F.d.tread,turn:'left',x:pick.x,y:pick.y,under:A.stairsUnder==='closed'?'closed':'open'};
    const lower=F.lower.map(([dx,dy])=>[pick.x+dx,pick.y+dy]).filter(([cx,cy])=>cx>=0&&cy>=0&&cx<W&&cy<H),upper=F.upper.map(([dx,dy])=>[pick.x+dx,pick.y+dy]).filter(([cx,cy])=>cx>=0&&cy>=0&&cx<W&&cy<H);
    for(const [cx,cy] of upper)grid[UP][cy*W+cx]='schody';st._cells={lower,upper};st.fit=fit&&fitLow;st.fitLow=fitLow;st.place=place;return st}

  // ---------- jeden przebieg po siatce: biegi wspólnych ścian (para pomieszczeń) i ścian zewnętrznych (pomieszczenie + strona)
  function edgesOf(arr,W,H){const pair={},ext={},at=(x,y)=>x<0||y<0||x>=W||y>=H?OUT:arr[y*W+x];
    const D=[[1,0,'right'],[0,1,'bottom'],[-1,0,'left'],[0,-1,'top']];
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){const a=arr[y*W+x];if(!a||a===OUT)continue;
      for(const [dx,dy,s] of D){const b=at(x+dx,y+dy);if(b===a)continue;const line=dx?'v'+(x+(dx>0?1:0)):'h'+(y+(dy>0?1:0)),e={x,y,dx,dy,o:dx?y:x,side:s};
        if(b===OUT){const k=a+'|'+s;((ext[k]=ext[k]||{})[line]=ext[k][line]||[]).push(e)}else{const k=a+'>'+b;((pair[k]=pair[k]||{})[line]=pair[k][line]||[]).push(e)}}}
    const runs=m=>{const out=[];for(const list of Object.values(m)){list.sort((p,q)=>p.o-q.o);let cur=[];for(const e of list){if(cur.length&&e.o!==cur[cur.length-1].o+1){out.push(cur);cur=[]}cur.push(e)}if(cur.length)out.push(cur)}return out.sort((p,q)=>q.length-p.length)};
    const cache={};return {between:(a,b)=>cache[a+'>'+b]||(cache[a+'>'+b]=pair[a+'>'+b]?runs(pair[a+'>'+b]):[]),
      outside:(a,s)=>{if(s)return cache[a+'|'+s]||(cache[a+'|'+s]=ext[a+'|'+s]?runs(ext[a+'|'+s]):[]);return ['top','right','bottom','left'].flatMap(q=>cache[a+'|'+q]||(cache[a+'|'+q]=ext[a+'|'+q]?runs(ext[a+'|'+q]):[])).sort((p,q)=>q.length-p.length)}}}
  // ---------- drzwi, przejścia i okna (krawędź: {a:[x,y], b:[x,y], t, v})
  function openingsFor(P,lay){const {W,H,grid}=lay,out={},attic=P.A.storeys==='attic',ridgeX=W>=H;
    for(const f of P.floors){const arr=grid[f],L=[],used=new Set(),E=edgesOf(arr,W,H),ids=[...new Set(arr)].filter(v=>v&&v!==OUT),has=id=>ids.includes(id),room=id=>lay.rooms.find(r=>r.id===id);
      const put=(run,s,n,t,v)=>{for(let i=s;i<s+n&&i<run.length;i++){const e=run[i],k=e.x+','+e.y+','+e.dx+','+e.dy;if(used.has(k))continue;used.add(k);L.push({a:[e.x,e.y],b:[e.x+e.dx,e.y+e.dy],t,v})}};
      const never=P.never||(P.never=new Set(P.conditions.filter(c=>c.type==='noOpening').flatMap(c=>(c.bs||[]).flatMap(b=>[c.room+'|'+b,b+'|'+c.room])))),
        door=(a,b,t,n)=>{if(never.has(a+'|'+b))return false;const r=E.between(a,b).find(r=>r.length>=2);if(!r)return false;const w=Math.min(n||2,r.length),s=r.length-w>=2?1:0;put(r,s,w,t||'door');return true};
      if(f===LO&&has('wiatrolap')){const r=E.outside('wiatrolap',P.canOf[P.A.entrance]).find(r=>r.length>=2)||E.outside('wiatrolap').find(r=>r.length>=2);if(r)put(r,Math.floor((r.length-2)/2),2,'door','entrance')}
      if(f===LO&&has('garaz')){const n=P.cars===1?5:10,r=[...E.outside('garaz',P.canOf[P.A.entrance]),...E.outside('garaz')].find(r=>r.length>=5);if(r){const k=Math.min(n,r.length);put(r,Math.floor((r.length-k)/2),k,'door','garage')}}
      for(const id of ids){if(['hol','hol_gora','schody','pustka'].includes(id))continue;const r=room(id);if(!r)continue;const t=tOf(r),pref=r.door||t.door||['hol'];
        let ok=false;for(const b of pref){if(b===id||!has(b))continue;const link=(b==='hol'||b==='hol_gora')&&t.link?t.link:'door';if(door(id,b,link,link==='opening'?4:2)){ok=true;break}}
        if(!ok)for(const b of ['hol','hol_gora','wiatrolap','salon'])if(b!==id&&has(b)&&door(id,b,'door')){ok=true;break}}
      if(has('kuchnia')&&has('salon'))door('kuchnia','salon','opening',P.A.kitchen==='open'?6:3);
      if(f===LO&&has('hol')&&has('wiatrolap'))door('wiatrolap','hol','door');
      // twarde reguły „wejście z … do …”: drzwi albo przejście, jeśli pomieszczenia się stykają
      for(const c of P.conditions){if(c.type!=='openingBetween'||c.severity!=='hard'||c.enabled===false)continue;const cf=c.floor==='auto'?(lay.rooms.find(r=>r.id===(c.a))?.f||LO):(c.floor||LO);if(cf!==f||!has(c.a)||!has(c.b))continue;
        const t=(c.types||['door'])[0],cnt=L.filter(o=>{const p=arr[o.a[1]*W+o.a[0]],[bx,by]=o.b,q=bx<0||by<0||bx>=W||by>=H?OUT:arr[by*W+bx];return (p===c.a&&q===c.b||p===c.b&&q===c.a)&&(c.types||['door']).includes(o.t)}).length;
        if(cnt*C<+c.meters-.01)door(c.a,c.b,t,t==='opening'?Math.max(3,Math.ceil(+c.meters/C)):2)}
      for(const c of P.conditions){if(c.type!=='doorFrom'||c.enabled===false||(c.floor||LO)!==f||!has(c.room))continue;const T0=c.types||['door'];
        const got=(c.from||[]).some(a=>L.some(o=>{const p=arr[o.a[1]*W+o.a[0]],[bx,by]=o.b,q=bx<0||by<0||bx>=W||by>=H?OUT:arr[by*W+bx];return (p===a&&q===c.room||p===c.room&&q===a)&&T0.includes(o.t)}));
        if(!got)for(const a of c.from||[])if(has(a)&&door(c.room,a,T0[0]==='opening'&&a!=='wiatrolap'?'opening':'door',2))break}
      // naprawa dojścia: pomieszczenie, do którego nie da się dojść od wejścia, dostaje drzwi do sąsiada, do którego już się dochodzi (hol, wiatrołap, techniczne…)
      {const start=f===LO?'wiatrolap':'hol_gora',PASS=['hol','hol_gora','wiatrolap','tech','garaz','kuchnia','jadalnia','salon','pralnia'],passOf=id=>id==='hol'||id==='hol_gora'||!!tOf(room(id)||{}).pass;
        for(let it=0;it<8&&has(start);it++){const G={};for(const o of L){if(!['door','opening'].includes(o.t))continue;const [bx,by]=o.b;if(bx<0||by<0||bx>=W||by>=H)continue;const p=arr[o.a[1]*W+o.a[0]],q=arr[by*W+bx];if(!q||q===OUT)continue;(G[p]=G[p]||new Set()).add(q);(G[q]=G[q]||new Set()).add(p)}
          if(f===UP){(G.hol_gora=G.hol_gora||new Set()).add('schody')}
          const seen=new Set([start]),q=[start];while(q.length){const x=q.pop();if(x!==start&&!passOf(x))continue;for(const y of G[x]||[])if(!seen.has(y)){seen.add(y);q.push(y)}}
          const miss=ids.filter(id=>!seen.has(id)&&id!=='pustka'&&id!=='schody');if(!miss.length)break;let fixed=false;
          for(const id of miss){for(const b of PASS)if(b!==id&&seen.has(b)&&passOf(b)&&door(id,b,'door')){fixed=true;break}if(fixed)break}if(!fixed)break}}
      // okna: pokoje ok. 1/8 podłogi; poddasze – od okapu okna dachowe, w szczycie zwykłe; salon – drzwi tarasowe od ogrodu
      const S=stats(arr,W,H,E);(lay._st=lay._st||{})[f]=S;
      const ws=P.A.winStyle||'classic',roofFlat=P.A.roofStyle==='flat';
      // ściana szczytowa: krótszy bok bloku (kalenica wzdłuż dłuższego); skrzydło z dachem płaskim nie ma szczytów
      const blockAt=(x,y)=>lay.blocks.find(b=>x>=b.x&&x<b.x+b.w&&y>=b.y&&y<b.y+b.h),flatBlk=b=>roofFlat||(!!b&&P.A.wingRoof==='flat'&&b.wing);
      const ridgeX=b=>P.A.roofStyle==='barn'&&b.salon?false:b.w>=b.h,gableRun=run=>{const e=run[Math.floor(run.length/2)],b=blockAt(e.x,e.y);if(!b||flatBlk(b))return false;return ridgeX(b)?(e.side==='left'||e.side==='right'):(e.side==='top'||e.side==='bottom')};
      for(const id of ids){const r=room(id),st=S.rooms[id];if(!r||!st||id==='pustka'||id==='schody')continue;const t=tOf(r);if(!t.hab&&!t.win)continue;
        let need=Math.max(2,Math.ceil((t.hab?st.area/8/1.4:(t.win||.3)*2)/C));const ground=f===LO;
        if(t.hst){const r0=E.outside(id,'bottom').find(x=>x.length>=4);if(r0){const gb=ground&&ws==='barn'&&gableRun(r0),k=ws==='glass'?.75:gb?.62:.55,n=Math.min(r0.length-2,Math.max(4,Math.round(r0.length*k)));
          put(r0,gb?1:Math.floor((r0.length-n)/2),n,'hst',gb?'gable':undefined);need-=n}}
        const runs=E.outside(id).slice().sort((p,q)=>{const w=x=>x[0].side==='bottom'?0:x[0].side==='top'?2:1;return ws==='sparse'||ws==='glass'?w(p)-w(q):0});
        for(const run of runs){if(need<=0)break;if(run.length<3)continue;const side=run[0].side,eave=f===UP&&attic&&(ridgeX?(side==='top'||side==='bottom'):(side==='left'||side==='right'));
          if(eave||!ground||ws==='classic'){const n=Math.min(need,run.length-2,eave?4:8),s0=Math.floor((run.length-n)/2);put(run,s0,n,'window',eave?'roof':'standard');need-=n;continue}
          const front=side==='top',garden=side==='bottom',gb=gableRun(run);
          if(ws==='sparse'&&front){if(t.hab){put(run,Math.floor((run.length-2)/2),2,'window','standard');need-=2}else{put(run,Math.floor((run.length-2)/2),2,'window','transom');need=0}continue}
          if(ws==='glass'&&garden&&t.hab){const n=Math.min(run.length-2,Math.max(need,4)),s0=Math.floor((run.length-n)/2);put(run,s0,n,'window','balcony');need-=n;continue}
          if(ws==='barn'){if(!t.hab){put(run,Math.floor((run.length-1)/2),1,'window','balcony');need=0;continue}
            if(gb){const n=Math.min(run.length-2,Math.max(3,need)),s0=Math.floor((run.length-n)/2);put(run,s0,n,'window','gable');need-=n;continue}
            // ściana okapowa: wąskie pionowe okna (0,5 m) parami
            // ile wąskich okien (0,5 × 2,2 m) potrzeba do 1/8 podłogi; co najmniej 2 kratki odstępu
            const want=Math.max(1,Math.ceil(need*C*1.4/(C*2.2))),k=Math.max(1,Math.min(want,Math.floor((run.length+1)/3)));for(let i=0;i<k;i++){const s0=Math.round((run.length)*(i+1)/(k+1))-1;put(run,Math.max(0,s0),1,'window','balcony')}need-=Math.ceil(k*2.2/1.4);continue}
          const n=Math.min(need,run.length-2,8),s0=Math.floor((run.length-n)/2);put(run,s0,n,'window',garden&&t.hab&&ws!=='classic'?'balcony':'standard');need-=n}}
      out[f]=L}
    return out}

  // ---------- statystyki pomieszczeń: pole, obrys, szerokość w najwęższym miejscu, ściany zewnętrzne, wspólne ściany
  function stats(arr,W,H,E0){const R={},shared={},hr=new Int16Array(W*H),vr=new Int16Array(W*H);
    for(let y=0;y<H;y++){let s=0;for(let x=1;x<=W;x++)if(x===W||arr[y*W+x]!==arr[y*W+s]){for(let k=s;k<x;k++)hr[y*W+k]=x-s;s=x}}
    for(let x=0;x<W;x++){let s=0;for(let y=1;y<=H;y++)if(y===H||arr[y*W+x]!==arr[s*W+x]){for(let k=s;k<y;k++)vr[k*W+x]=y-s;s=y}}
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){const id=arr[y*W+x];if(!id||id===OUT)continue;const r=R[id]||(R[id]={n:0,x0:1e9,y0:1e9,x1:-1,y1:-1,minW:1e9});
      r.n++;r.x0=Math.min(r.x0,x);r.y0=Math.min(r.y0,y);r.x1=Math.max(r.x1,x);r.y1=Math.max(r.y1,y);r.minW=Math.min(r.minW,hr[y*W+x],vr[y*W+x])}
    // jeden przebieg po granicach kratek (na liczbach – szybko): najdłuższy ciągły odcinek ściany zewnętrznej (pomieszczenie + strona) i wspólnej ściany (para)
    const ids=Object.keys(R),n=ids.length,ix={};ids.forEach((id,i)=>ix[id]=i);const code=new Int16Array(W*H);for(let i=0;i<W*H;i++){const v=arr[i];code[i]=v&&v!==OUT&&ix[v]!=null?ix[v]:-1}
    const PM=new Int16Array(n*n),EM=new Int16Array(n*4); // strony: 0 top, 1 right, 2 bottom, 3 left
    const pass=(len,cnt,at)=>{for(let l=0;l<=len;l++){let pk=-1,pl=0,k1=-1,l1=0,k2=-1,l2=0;for(let u=0;u<cnt;u++){const [a,b,sA,sB]=at(l,u);
        const k=a>=0&&b>=0&&a!==b?(a<b?a*n+b:b*n+a):-1;if(k>=0&&k===pk)pl++;else pl=k>=0?1:0;pk=k;if(k>=0&&PM[k]<pl)PM[k]=pl;
        const e1=a>=0&&b<0?a*4+sA:-1;if(e1>=0&&e1===k1)l1++;else l1=e1>=0?1:0;k1=e1;if(e1>=0&&EM[e1]<l1)EM[e1]=l1;
        const e2=b>=0&&a<0?b*4+sB:-1;if(e2>=0&&e2===k2)l2++;else l2=e2>=0?1:0;k2=e2;if(e2>=0&&EM[e2]<l2)EM[e2]=l2}}};
    const AB=[0,0,0,0];
    pass(H,W,(y,x)=>{AB[0]=y>0?code[(y-1)*W+x]:-1;AB[1]=y<H?code[y*W+x]:-1;AB[2]=2;AB[3]=0;return AB});
    pass(W,H,(x,y)=>{AB[0]=x>0?code[y*W+x-1]:-1;AB[1]=x<W?code[y*W+x]:-1;AB[2]=1;AB[3]=3;return AB});
    const SIDE=['top','right','bottom','left'];
    for(const [id,r] of Object.entries(R)){const i=ix[id];r.area=r.n*C2;r.bw=r.x1-r.x0+1;r.bh=r.y1-r.y0+1;r.fill=r.n/(r.bw*r.bh);r.minWm=r.minW*C;r.ext={};for(let q=0;q<4;q++)r.ext[SIDE[q]]=EM[i*4+q];r.extAny=Math.max(EM[i*4],EM[i*4+1],EM[i*4+2],EM[i*4+3])}
    let E=E0||null;
    // wspólne ściany – liczone dopiero, gdy zasada pyta o parę (szybciej), z zapamiętaniem
    const sharedOf=(a,b)=>{const i=ix[a],j=ix[b];if(i==null||j==null||i===j)return 0;return PM[i<j?i*n+j:j*n+i]*C};
    return {rooms:R,shared,sharedOf,get E(){return E||(E=edgesOf(arr,W,H))}}}
  function contiguous(arr,W,H,id){let s=-1,n=0;for(let i=0;i<arr.length;i++)if(arr[i]===id){n++;if(s<0)s=i}if(n<=1)return true;const seen=new Uint8Array(arr.length),q=[s];seen[s]=1;let c=1;
    while(q.length){const i=q.pop(),x=i%W,y=(i-x)/W;for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const a=x+dx,b=y+dy;if(a<0||b<0||a>=W||b>=H)continue;const j=b*W+a;if(!seen[j]&&arr[j]===id){seen[j]=1;c++;q.push(j)}}}return c===n}

  // ---------- ocena: rejestr funkcji sprawdzających (ocena 0..1 i opis)
  const grade=(v,need)=>v>=need-1e-9?1:Math.max(0,1-(need-v)/Math.max(.01,need)*1.5);
  const CHECKS={
    minArea:(X,c)=>{const a=X.R(c.room)?.area||0;return {g:grade(a,+c.value),d:fmt(a)+' m²'}},
    maxArea:(X,c)=>{const a=X.R(c.room)?.area||0;return {g:a<=+c.value?1:Math.max(-4,1-(a-c.value)/c.value*2),d:fmt(a)+' m²'}},
    minRoomWidth:(X,c)=>{const w=X.R(c.room)?.minWm||0;return {g:grade(w,+c.meters),d:fmt(w,2)+' m'}},
    edge:(X,c)=>{const r=X.R(c.room),s=X.side(c.edge);return {g:r&&(s==='any'?r.extAny:r.ext[s])>0?1:0}},
    edgeLengthMin:(X,c)=>{const r=X.R(c.room),s=X.side(c.edge),l=r?(s==='any'?r.extAny:r.ext[s])*C:0;return {g:grade(l,+c.meters),d:fmt(l)+' m'}},
    adjacent:(X,c)=>({g:X.shared(c.a,c.b)>0?1:0}),
    notAdjacent:(X,c)=>({g:X.shared(c.a,c.b)>0?0:1}),
    sharedEdgeMin:(X,c)=>{const l=X.shared(c.a,c.b);return {g:grade(l,+c.meters),d:fmt(l)+' m'}},
    openingBetween:(X,c)=>{const l=X.doorLen(c.a,c.b,c.types||['door']);return {g:l>=+c.meters-.01?1:0,d:fmt(l)+' m'}},
    overlapMin:(X,c)=>{const U=X.grid[c.upperFloor],D=X.grid[c.lowerFloor];if(!U||!D)return {g:0};let t=0,k=0;for(let i=0;i<U.length;i++)if(U[i]===c.upperRoom){t++;if((c.lowerRooms||[]).includes(D[i]))k++}const r=t?k/t:0;return {g:t?grade(r,+c.ratio):0,d:Math.round(r*100)+'%'}},
    reachableRooms:(X,c)=>{const G=X.graph(),seen=new Set([c.startRoom]),q=[c.startRoom];
      while(q.length){const a=q.pop(),open=a===c.startRoom||X.pass(a);for(const b of G[a]||[])if(!seen.has(b)&&(open||X.served(b,a))){seen.add(b);q.push(b)}}
      const want=(c.rooms||[]).includes('*')?Object.keys(X.S.rooms).filter(id=>id!==c.startRoom&&id!=='pustka'&&id!=='schody'):(c.rooms||[]).filter(id=>X.S.rooms[id]),miss=want.filter(id=>!seen.has(id));
      const r=want.length?1-miss.length/want.length:1;return {g:r*r,d:miss.length?'bez dojścia: '+miss.map(X.name).join(', '):''}},
    contiguousAll:(X,c)=>{const bad=Object.keys(X.S.rooms).filter(id=>!contiguous(X.arr,X.W,X.H,id));return {g:bad.length?0:1,d:bad.map(X.name).join(', ')}},
    fullPainted:()=>({g:1}),
    hallShare:(X,c)=>{const hid=c.floor===UP?'hol_gora':'hol',h=X.R(hid)?.area||0,tot=Object.entries(X.S.rooms).filter(([k])=>k!=='pustka'&&k!=='schody').reduce((a,[,r])=>a+r.area,0),sh=tot?h/tot:0;return {g:sh<=+c.max?1:Math.max(-3,1-(sh-c.max)*12),d:Math.round(sh*100)+'%'}},
    areaFit:(X,c)=>{let got=0,want=0;const k=r=>r.f===UP&&X.P.A.storeys==='attic'?.9:1;for(const r of X.rooms){if(X.only==='ground'&&r.f!==LO)continue;want+=r.area;got+=(X.RR(r)?.area||0)*k(r)}const dev=want?got/want-1:0;return {g:Math.abs(dev)<=+c.tol?1:Math.max(-4,1-(Math.abs(dev)-c.tol)*6),d:(dev>=0?'+':'')+Math.round(dev*100)+'%'}},
    roomShapes:(X,c)=>{let bad=0;const worst=[];for(const r of X.rooms){const s=X.RR(r),t=tOf(r);if(!s||t.void)continue;const asp=Math.max(s.bw,s.bh)/Math.min(s.bw,s.bh),b=Math.max(0,asp-(t.asp||2.5))/(t.asp||2.5)+Math.max(0,(+c.fill||.92)-s.fill)*2;if(b>.02){bad+=b;worst.push(r.name)}}
      return {g:Math.max(0,1-bad*.8),d:worst.slice(0,3).join(', ')}},
    compact:(X,c)=>{const v=X.compact();return {g:v<=+c.max?1:Math.max(0,1-(v-c.max)/c.max*3),d:fmt(v)}},
    floorsBalance:(X,c)=>{const k=f=>{let got=0,want=0;const s=f===UP&&X.P.A.storeys==='attic'?.9:1;for(const r of X.rooms)if(r.f===f){want+=r.area;got+=(X.RR(r)?.area||0)*s}return want?got/want:1},d=Math.abs(k(LO)-k(UP));return {g:d<=+c.tol?1:Math.max(0,1-(d-c.tol)*4),d:'parter '+Math.round(k(LO)*100)+'%, piętro '+Math.round(k(UP)*100)+'%'}},
    stairsFit:(X)=>X.lay.fast&&!X.lay.stairs?{g:1,d:'schody – po wyborze układu'}:({g:X.lay.stairs&&(X.only==='ground'?X.lay.stairs.fitLow!==false:X.lay.stairs.fit)?1:0}),
    // pomieszczenie na rogu: ściany zewnętrzne z co najmniej dwóch stron (min. 1 m każda)
    // wejście do pomieszczenia z jednego z wymienionych (np. z holu albo wiatrołapu)
    doorFrom:(X,c)=>{const l=Math.max(0,...(c.from||[]).map(a=>X.doorLen(a,c.room,c.types||['door'])));return {g:l>=+c.meters-.01?1:0,d:fmt(l)+' m'}},
    // ---------- katalog zasad (WT, Neufert, Alexander, praktyka)
    // brak drzwi / przejścia między pomieszczeniem a którymkolwiek z listy (np. łazienka – kuchnia)
    noOpening:(X,c)=>{if(X.lay.fast)return {g:1}; // drzwi postawimy później – „nigdy” respektuje stawianie drzwi
      const bad=(c.bs||[]).filter(b=>X.doorLen(c.room,b,['door','opening'])>0);return {g:bad.length?0:1,d:bad.map(X.name).join(', ')}},
    // środki pomieszczeń nie dalej niż max [m]
    nearTo:(X,c)=>{const a=X.R(c.a),b=X.R(c.b);if(!a||!b)return {g:1};const d=Math.hypot((a.x0+a.x1-b.x0-b.x1)/2*C,(a.y0+a.y1-b.y0-b.y1)/2*C);return {g:d<=+c.max?1:Math.max(0,1-(d-c.max)/c.max),d:fmt(d)+' m'}},
    // wspólna ściana z jednym z pomieszczeń listy
    adjacentAny:(X,c)=>{if(!X.R(c.room))return {g:1};const ok=(c.any||[]).some(b=>X.shared(c.room,b)>0);return {g:ok?1:0}},
    // pomieszczenia z listy blisko siebie (największa odległość środków ≤ max) – krótkie instalacje
    cluster:(X,c)=>{const rs=(c.rooms||[]).map(id=>X.R(id)).filter(Boolean);let d=0;for(const a of rs)for(const b of rs)d=Math.max(d,Math.hypot((a.x0+a.x1-b.x0-b.x1)/2*C,(a.y0+a.y1-b.y0-b.y1)/2*C));return {g:d<=+c.max?1:Math.max(0,1-(d-c.max)/c.max),d:fmt(d)+' m'}},
    // przeszklenie min. 1/8 podłogi (okna i drzwi tarasowe na ścianach zewnętrznych pokoju)
    windowRatio:(X,c)=>{const r=X.R(c.room);if(!r)return {g:1};if(X.lay.fast){const ext=Object.values(r.ext).reduce((a,v)=>a+v,0)*C,can=ext*1.4*.7,need=r.area*(+c.ratio||.125);return {g:can>=need?1:Math.max(0,can/need),d:'ściana zewn. '+fmt(ext)+' m'}}const HV={roof:1.2,transom:.6,balcony:2.2,gable:2.6,standard:1.4};let gl=0;const arr=X.arr;
      for(const o of X.lay.openings[c.floor||LO]||[]){if(o.t!=='window'&&o.t!=='hst')continue;const [bx,by]=o.b,p=arr[o.a[1]*X.W+o.a[0]],q=bx<0||by<0||bx>=X.W||by>=X.H?OUT:arr[by*X.W+bx];if(p!==c.room&&q!==c.room)continue;gl+=C*(o.t==='hst'?2.2:HV[o.v]||1.4)}
      const need=r.area*(+c.ratio||.125);return {g:gl>=need-.01?1:Math.max(0,gl/need),d:fmt(gl)+' / '+fmt(need)+' m²'}},
    // ściana zewnętrzna od jednej z podanych stron świata (min. 1 m) / żadnej ściany zewnętrznej od podanych stron
    edgeAny:(X,c)=>{const r=X.R(c.room);if(!r)return {g:0};const ok=(c.edges||[]).some(e=>(r.ext[X.side(e)]||0)*C>=1);return {g:ok?1:0}},
    avoidEdge:(X,c)=>{const r=X.R(c.room);if(!r)return {g:1};const bad=(c.edges||[]).some(e=>(r.ext[X.side(e)]||0)>0);return {g:bad?0:1}},
    corner:(X,c)=>{const r=X.R(c.room);if(!r)return {g:0};const n=Object.values(r.ext).filter(v=>v*C>=1).length;return {g:n>=2?1:0,d:n+' '+(n===1?'strona':'strony')}},
    // powierzchnia użytkowa całego domu w widełkach (poddasze liczone jak w areaFit – 90%)
    areaRange:(X,c)=>{let t=0;for(const f of X.P.floors){const S=X.lay._st?.[f];if(!S)continue;const k=f===UP&&X.P.A.storeys==='attic'?.9:1;for(const [id,r] of Object.entries(S.rooms))if(id!=='pustka'&&id!=='schody'&&id!=='garaz')t+=r.area*k}
      const lo=+c.min||0,hi=+c.max||1e9,g=t<lo?Math.max(0,1-(lo-t)/lo*4):t>hi?Math.max(0,1-(t-hi)/hi*4):1;return {g,d:fmt(t,0)+' m²'}}};
  // only: 'ground' – zasady parteru (etap parteru), 'upper' – zasady piętra i między kondygnacjami (etap piętra)
  const CNT={n:0}; // licznik sprawdzonych układów (postęp w kreatorze)
  function evaluate(P,lay,conds,only,skip){CNT.n++;const {W,H,grid}=lay,res=[],ST={};for(const f of P.floors)ST[f]=lay._st?.[f]||stats(grid[f],W,H);
    const roomF={};for(const r of lay.rooms)roomF[r.id]=r.f;
    const never=P.never||(P.never=new Set(P.conditions.filter(c=>c.type==='noOpening').flatMap(c=>(c.bs||[]).flatMap(b=>[c.room+'|'+b,b+'|'+c.room]))));
    const graphs={},graphOf=f=>graphs[f]||(graphs[f]=(()=>{const G={};
      // tryb szybki: krawędź = wspólna ściana min. 0,8 m (tu da się postawić drzwi), bez par „nigdy”
      if(lay.fast){const S=ST[f],ids=Object.keys(S?.rooms||{});for(const a of ids)for(const b of ids)if(a<b&&!never.has(a+'|'+b)&&S.sharedOf(a,b)>=.8){(G[a]=G[a]||new Set()).add(b);(G[b]=G[b]||new Set()).add(a)}if(f===UP&&G.hol_gora){G.hol_gora.add('schody');(G.schody=G.schody||new Set()).add('hol_gora')}return G}for(const o of lay.openings[f]||[]){if(!['door','opening'].includes(o.t))continue;const [bx,by]=o.b;if(bx<0||by<0||bx>=W||by>=H)continue;
      const a=grid[f][o.a[1]*W+o.a[0]],b=grid[f][by*W+bx];if(!b||b===OUT)continue;(G[a]=G[a]||new Set()).add(b);(G[b]=G[b]||new Set()).add(a)}
      // otwór schodów łączy się z holem piętra
      if(f===UP){(G.hol_gora=G.hol_gora||new Set()).add('schody');(G.schody=G.schody||new Set()).add('hol_gora')}return G})());
    let comp=null;
    const GLOBAL_UP=['areaRange','floorsBalance'];const XC={}; // pomocnik zasad – raz na kondygnację (szybciej)
    for(const c0 of conds||P.conditions){if(c0.enabled===false||(skip&&skip.includes(c0.type)))continue;const c={...c0};if(c.floor==='auto')c.floor=roomF[c.room||c.a]||LO;const f=c.floor||c.upperFloor||LO,S=ST[f]||ST[LO];
      // etap parteru: zasady piętra liczą się lekko (aux) – parter ma pozwolić na dobre piętro, ale wynik etapu to sam parter
      const aux=only==='ground'&&!!(c.upperFloor||c.floor===UP||GLOBAL_UP.includes(c.type));
      if(only==='upper'&&!(c.upperFloor||c.floor===UP||GLOBAL_UP.includes(c.type)||c.type==='stairsFit'||c.type==='areaFit'))continue;
      const X=XC[f]||(XC[f]=(()=>{const S=ST[f]||ST[LO];return {P,lay,grid,W,H,S,only,arr:grid[f]||grid[LO],rooms:lay.rooms,R:id=>S.rooms[id],RR:r=>ST[r.f]?.rooms[r.id],side:e=>e==='any'?'any':P.canOf[EN[e]],shared:(a,b)=>S.sharedOf(a,b),
        name:id=>lay.rooms.find(r=>r.id===id)?.name||(id==='hol'||id==='hol_gora'?'hol':id),pass:id=>id==='hol'||id==='hol_gora'||id==='schody'||!!T[lay.rooms.find(r=>r.id===id)?.type]?.pass,graph:()=>graphOf(f),served:(b,a)=>{const r=lay.rooms.find(x=>x.id===b);return !!r&&(r.door||T[r.type]?.door||[])[0]===a},
        doorLen:(a,b,types)=>{if(lay.fast){if(never.has(a+'|'+b))return 0;const l=S.sharedOf(a,b);return l>=.8?l:0}let n=0;for(const o of lay.openings[f]||[]){if(!types.includes(o.t))continue;const [bx,by]=o.b;const p=grid[f][o.a[1]*W+o.a[0]],q=bx<0||by<0||bx>=W||by>=H?OUT:grid[f][by*W+bx];if(p===a&&q===b||p===b&&q===a)n++}return n*C},
        compact:()=>comp!=null?comp:(comp=(()=>{let per=0,n=0;const g0=grid[LO];for(let y=0;y<H;y++)for(let x=0;x<W;x++){if(g0[y*W+x]===OUT)continue;n++;for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const a=x+dx,b=y+dy;if(a<0||b<0||a>=W||b>=H||g0[b*W+a]===OUT)per++}}return n?(per*C)**2/(n*C2):99})())}})());
      const fn=CHECKS[c.type];let r={g:1,d:''};try{r=fn?fn(X,c):{g:1,d:'nieznany typ'}}catch(e){r={g:0,d:'błąd: '+e.message}}
      res.push({c:c0,floor:c.floor,ok:r.g>=.999,g:r.g,detail:r.d||'',w:(SEV_W[c.severity]||4)*(aux?.35:1),aux})}
    // pomieszczenie, którego nie udało się umieścić – zawsze duża kara
    let pen=res.reduce((a,x)=>a+(x.ok?0:x.w*(x.c.severity==='hard'?.5+.5*(1-x.g):1-x.g)),0);const missing=lay.rooms.filter(r=>!ST[r.f]?.rooms[r.id]);pen+=missing.length*15;if(lay.stairs&&lay.stairs.fitLow===false)pen+=40;
    // cel: jak największa część domu na pokoje mieszkalne (salon, kuchnia, jadalnia, sypialnie, gabinet), jak najmniej holu i zaplecza
    let habA=0,allA=0;for(const f of P.floors){if(only==='ground'&&f!==LO)continue;if(only==='upper'&&f!==UP)continue;const S=ST[f];if(!S)continue;for(const [id,r] of Object.entries(S.rooms)){if(id==='pustka'||id==='schody'||id==='garaz')continue;allA+=r.area;const rr=lay.rooms.find(q=>q.id===id);if(rr&&tOf(rr).hab)habA+=Math.min(r.area,rr.area*1.15)}} // ponad 115% programu to już nie „więcej pokoju”, tylko zmarnowane miejsce
    const habShare=allA?habA/allA:0;pen+=(1-habShare)*12;
    // pokoje mieszkalne bliżej kwadratu niż wydłużonego prostokąta
    for(const f of P.floors){if(only==='ground'&&f!==LO)continue;if(only==='upper'&&f!==UP)continue;const S=ST[f];if(!S)continue;for(const [id,r] of Object.entries(S.rooms)){const rr=lay.rooms.find(q=>q.id===id);if(!rr||!tOf(rr).hab||id==='pustka')continue;pen+=Math.min(2,(Math.max(r.bw,r.bh)/Math.max(1,Math.min(r.bw,r.bh))-1)*.8)}}if(lay.warn.includes('hall-short'))pen+=4;
    const main=res.filter(x=>!x.aux),hard=main.filter(x=>x.c.severity==='hard'),auxPen=res.filter(x=>x.aux&&!x.ok).reduce((a,x)=>a+x.w*(x.c.severity==='hard'?.5+.5*(1-x.g):1-x.g),0),score=Math.round(Math.max(0,10-(pen-auxPen-Math.max(0,(1-habShare)*12-3))/6)*10)/10; // ocena bez przymiarki piętra; cel „metraż na pokoje” liczy się do wyboru, ocena – powyżej 75%
    return {pen,res,score,habShare,missing,hardOk:hard.filter(x=>x.ok).length,hardN:hard.length,okN:main.filter(x=>x.ok).length,n:main.length,stats:ST}}

  // ---------- algorytm genetyczny (losowe ziarno = za każdym razem inne domy)
  function createRun(P,opts){opts=opts||{};const seed=opts.seed!=null?opts.seed:Math.floor(Math.random()*2**31),R=rnd(seed),N=opts.pop||60,ELITE=Math.max(2,Math.round(N*.06)),conds=opts.conditions||P.conditions;
    // fix – stałe geny kształtu dla tego przebiegu (np. odbicie, wyrównanie skrzydła L) – różne przebiegi dają różne bryły
    const B=opts.build||(g=>build(P,g,!!opts.fast)),evalG=g0=>{const g=opts.fix?Object.assign(g0,opts.fix):g0;let lay=null;try{lay=B(g)}catch(e){lay=null}if(!lay)return {g,pen:1e9};const ev=evaluate(P,lay,conds,opts.only,opts.skip);return {g,lay,ev,pen:ev.pen}};
    let pop=[];for(let i=0;i<N;i++)pop.push(evalG(opts.from&&i<N/2?mutate(opts.from,P,R,i?.35:0):randomGenome(P,R)));pop.sort((a,b)=>a.pen-b.pen);
    let gen=0;const hist=[],pick=()=>{let b=null;for(let i=0;i<3;i++){const c=pop[Math.floor(R()*pop.length)];if(!b||c.pen<b.pen)b=c}return b};
    function step(){gen++;const next=pop.slice(0,ELITE),rate=.12+.2*Math.max(0,1-gen/40);
      while(next.length<N){const a=pick(),b=pick();let g=R()<.75?cross(a.g,b.g,R):JSON.parse(JSON.stringify(a.g));next.push(evalG(mutate(g,P,R,rate)))}
      for(let i=0;i<Math.round(N*.05);i++)next[next.length-1-i]=evalG(randomGenome(P,R));
      pop=next.sort((a,b)=>a.pen-b.pen);hist.push(pop[0].pen);return pop[0]}
    // najlepsze, ale różne: inny schemat, odbicie albo rozmieszczenie pomieszczeń
    function top(n){const out=[],seen=new Set(),sig=x=>[x.lay.tp,x.g.mirror,x.lay.rooms.map(r=>{const i=x.lay.grid[r.f]?.indexOf(r.id);return r.f[0]+(i>=0?Math.floor((i%x.lay.W)/(x.lay.W/3))+''+Math.floor(i/x.lay.W/(x.lay.H/2)):'-')}).join('')].join('/');
      for(const x of pop){if(!x.lay)continue;const s=sig(x);if(seen.has(s))continue;seen.add(s);out.push(x);if(out.length>=n)break}return out}
    // dopracowanie: systematyczne poprawki najlepszego układu (zamiana pokoi, przeniesienie do innego pasa, przesunięcie ściany,
    // szerokość korytarza, proporcje) – zostaje tylko to, co poprawia wynik; do skutku albo do limitu prób
    function polish(maxN){let cur=pop[0];if(!cur||!cur.lay)return cur;let n=0;const ids=P.rooms.map(r=>r.id),cl=g=>JSON.parse(JSON.stringify(g));
      const moves=g=>{const M=[];for(const id of ids){for(const v of [.12,.37,.62,.87])if(Math.abs((g.zone[id]??0)-v)>.1)M.push(h=>{h.zone[id]=v});
          for(const o of ids)if(o!==id)M.push(h=>{[h.ord[id],h.ord[o]]=[h.ord[o],h.ord[id]]});M.push(h=>{h.pk[id]=(h.pk[id]??1)<.35?.8:.2});if(P.rooms.find(r=>r.id===id)?.f==='flex')M.push(h=>{h.fl[id]=(h.fl[id]??0)<.5?.8:.2})}
        for(const [k,d] of [['D',.08],['hT',.2],['fk',.08],['lr',.12],['lw',.2],['st',.15]])for(const sg of [-1,1])M.push(h=>{h[k]=Math.max(0,Math.min(.9999,(h[k]??.5)+sg*d))});
        (g.jit||[]).forEach((_,i)=>{for(const m of [.85,1.15])M.push(h=>{h.jit[i]=Math.max(.45,Math.min(2.2,h.jit[i]*m))})});
        for(const k of Object.keys(g.tr||{}))for(const v of [.2,.55,.85])M.push(h=>{h.tr[k]=v});
        for(let i=M.length-1;i>0;i--){const j=Math.floor(R()*(i+1));[M[i],M[j]]=[M[j],M[i]]}return M};
      let better=true;while(better&&n<maxN){better=false;for(const mv of moves(cur.g)){if(n>=maxN)break;const g2=cl(cur.g);mv(g2);const c=evalG(g2);n++;if(c.lay&&c.pen<cur.pen-1e-6){cur=c;better=true;break}}}
      pop[0]=cur;pop.sort((a,b)=>a.pen-b.pen);return cur}
    return {seed,step,top,polish,get best(){return pop[0]},get gen(){return gen},hist,pop:()=>pop}}
  // szukanie z limitem czasu: kolejne niezależne próby (inne ziarno i kształt), każda do zastoju, potem dopracowanie;
  // wyniki do puli bez powtórek; postęp co ok. 0,3 s. opts: {timeMs, only, build, fixes, pop, polish, onProgress(info), stop()}
  // różnorodne wyniki: najpierw najlepszy, potem kolejne, które różnią się od już wybranych co najmniej o minDiff kratek (inny układ, nie to samo przesunięte o kratkę); reszta – na końcu
  function layCent(lay,f){if(lay._cent&&lay._cent[f])return lay._cent[f];const A=lay.grid[f]||lay.grid[LO],W=lay.W,H=lay.H,m={};for(let i=0;i<A.length;i++){const v=A[i];if(!v||v===OUT)continue;const q=m[v]||(m[v]=[0,0,0]);q[0]+=(i%W+.5)/W;q[1]+=(Math.floor(i/W)+.5)/H;q[2]++}
    for(const k in m)m[k]=[m[k][0]/m[k][2],m[k][1]/m[k][2]];(lay._cent=lay._cent||{})[f]=m;return m}
  // różnica układów: średnie przesunięcie środków pomieszczeń (względem wymiarów domu); lustrzane odbicie = ten sam układ
  function layDiff(a,b,f){const A=layCent(a.lay,f),B=layCent(b.lay,f),ks=new Set([...Object.keys(A),...Object.keys(B)]);let best=1;
    for(const mx of [false,true])for(const my of [false,true]){let d=0;for(const k of ks){const p=A[k],q=B[k];if(!p||!q){d+=.5;continue}const qx=mx?1-q[0]:q[0],qy=my?1-q[1]:q[1];d+=Math.hypot(p[0]-qx,p[1]-qy)}best=Math.min(best,d/ks.size)}return best}
  function diverse(pool,f,minDiff){const pick=[],fl=x=>x.ev.hardN-x.ev.hardOk;if(!pool.length)return pool;const b0=fl(pool[0]);for(const tol of [0,1])for(const x of pool)if(!pick.includes(x)&&fl(x)<=b0+tol&&pick.every(p=>layDiff(p,x,f)>=minDiff))pick.push(x);return [...pick,...pool.filter(x=>!pick.includes(x))]}
  async function search(P,opts){opts=opts||{};const T0=Date.now(),tm=opts.timeMs||30000,fixes=opts.fixes||[{}],pool=[],seen=new Set(),n0=CNT.n;let tries=0,last=0,best=null;
    const sig=x=>opts.only==='upper'?x.lay.grid.upper.join(','):x.lay.grid.ground.join(',')+'|'+(P.one?'':'');
    const better=(x,y)=>!y||(x.ev.hardN-x.ev.hardOk)<(y.ev.hardN-y.ev.hardOk)||((x.ev.hardN-x.ev.hardOk)===(y.ev.hardN-y.ev.hardOk)&&x.pen<y.pen);
    const tick=async(force)=>{const now=Date.now();if(force||now-last>300){last=now;opts.onProgress&&opts.onProgress({t:now-T0,tm,evals:CNT.n-n0,tries,best,pool:pool.length});await new Promise(r=>setTimeout(r,0))}};
    while(Date.now()-T0<tm&&!(opts.stop&&opts.stop())){const fx=fixes[tries%fixes.length];tries++;
      const run=createRun(P,{pop:opts.pop||60,only:opts.only,build:opts.build,fast:opts.fast,skip:opts.skip,from:tries===1||opts.fromAll?opts.from:null,fix:Object.keys(fx).length?fx:null});let stall=0,prev=Infinity;
      while(stall<12&&Date.now()-T0<tm&&!(opts.stop&&opts.stop())){const b=run.step();if(b.pen<prev-1e-6){prev=b.pen;stall=0}else stall++;if(better(b,best))best=b;await tick()}
      if(opts.stop&&opts.stop())break;const pb=run.polish(opts.polish||1200);if(better(pb,best))best=pb;
      for(const x of [pb,...run.top(5)]){if(!x.lay)continue;const k=sig(x);if(seen.has(k))continue;seen.add(k);x.try=tries;pool.push(x)}await tick(true)}
    pool.sort((x,y)=>(x.ev.hardN-x.ev.hardOk)-(y.ev.hardN-y.ev.hardOk)||x.pen-y.pen);
    // najlepsze układy: pełny rzut (drzwi, okna, schody) i pełne sprawdzenie zasad
    if(opts.fast){const full=opts.buildFull||(g=>build(P,g)),top=pool.slice(0,opts.fullN||16);pool.length=0;for(const x of top){let lay=null;try{lay=full(x.g)}catch(_){}if(!lay)continue;const ev=evaluate(P,lay,opts.conditions||P.conditions,opts.only,opts.skip);pool.push({...x,lay,ev,pen:ev.pen})}
      pool.sort((x,y)=>(x.ev.hardN-x.ev.hardOk)-(y.ev.hardN-y.ev.hardOk)||x.pen-y.pen)}
    // najpierw najlepszy z każdej próby (różne układy), potem reszta
    const out=diverse(pool,opts.only==='upper'?UP:LO,opts.minDiff??.12);
    await tick(true);return {pool:out,tries,evals:CNT.n-n0,t:Date.now()-T0}}
  function run(P,opts){const r=createRun(P,opts),G=opts?.gens||40;for(let i=0;i<G;i++)r.step();return r}

  // ---------- eksport: rzut kanoniczny -> projekt Housera
  function transform(P,W,H){const g=P.A.garden;if(g==='S')return {W,H,p:(x,y)=>[x,y]};if(g==='N')return {W,H,p:(x,y)=>[W-1-x,H-1-y]};
    if(g==='W')return {W:H,H:W,p:(x,y)=>[H-1-y,x]};return {W:H,H:W,p:(x,y)=>[y,W-1-x]}}
  const edgeKey=([ax,ay],[bx,by])=>ay===by?'v:'+Math.max(ax,bx)+':'+ay:'h:'+ax+':'+Math.max(ay,by);
  function toProject(P,lay,name,conds){const {W,H,grid}=lay,TR=transform(P,W,H),one=P.one,fl=[LO,UP];
    const state={},openings={},variants={};for(const f of fl){state[f]=new Array(TR.W*TR.H).fill(null);openings[f]={};variants[f]={}}
    for(const f of P.floors)for(let y=0;y<H;y++)for(let x=0;x<W;x++){const [X,Y]=TR.p(x,y);state[f][Y*TR.W+X]=grid[f][y*W+x]}
    const VAR={entrance:{variant:'entrance',sill:0,height:2.3},roof:{variant:'roof',sill:.5,height:1.2},standard:{variant:'standard',sill:.9,height:1.4},balcony:{variant:'balcony',sill:0,height:2.2},transom:{variant:'transom',sill:1.6,height:.6},gable:{variant:'gable'}};
    for(const f of P.floors)for(const o of lay.openings[f]||[]){const k=edgeKey(TR.p(...o.a),TR.p(...o.b));openings[f][k]=o.t;
      if(o.t==='hst')variants[f][k]=o.v==='gable'?{variant:'gable'}:{variant:'hst',sill:0,height:2.2};else if(o.t==='door'&&o.v==='garage')variants[f][k]={variant:'garage'};else if(o.v&&VAR[o.v])variants[f][k]={...VAR[o.v]}}
    let stairs=[];if(lay.stairs&&!one){const s=lay.stairs,cs=s._cells.lower.map(([x,y])=>TR.p(x,y)),turn={S:0,N:180,W:90,E:270}[P.A.garden];
      const st={id:'st1',type:s.type||'straight',rot:((s.rot+turn)%360+360)%360,width:s.width,risers:s.risers,tread:s.tread,turn:'left',under:s.under||'open',x:0,y:0};
      // pozycja po obrocie: dopasuj tak, żeby kratki biegu pokryły się z obróconymi kratkami z rzutu kanonicznego
      {const S0=global.HouserStairs,want=new Set(cs.map(p=>p.join(','))),mx=Math.min(...cs.map(p=>p[0])),my=Math.min(...cs.map(p=>p[1]));let best=null;
        if(S0)for(let dy=-4;dy<=4&&!(best&&best.hit===want.size);dy++)for(let dx=-4;dx<=4;dx++){const t={...st,x:mx+dx,y:my+dy};let c=null;try{c=S0.cells(t,C,2.8,TR.W,TR.H)}catch(_){}if(!c)continue;const hit=c.lower.filter(p=>want.has(p.join(','))).length-Math.abs(c.lower.length-want.size);if(!best||hit>best.hit)best={hit,x:t.x,y:t.y}}
        if(best){st.x=best.x;st.y=best.y}else{st.x=mx;st.y=my}}
      const S=global.HouserStairs;let c=null;if(S){try{c=S.cells(st,C,2.8,TR.W,TR.H)}catch(_){}}
      if(c){for(let i=0;i<state[UP].length;i++)if(state[UP][i]==='schody')state[UP][i]='hol_gora';for(const [x,y] of c.upper)state[UP][y*TR.W+x]='schody';st._cells={lower:c.lower,upper:c.upper}}
      stairs=[st]}
    const roomsDef=f=>{const ids=new Set(state[f].filter(Boolean)),list=[];
      const hid=f===LO?'hol':'hol_gora';if(ids.has(hid))list.push({id:hid,name:f===LO?'Hol':(ids.has('pustka')?'Hol – antresola':'Hol'),color:'#d6d3d1',kind:'room'});
      for(const r of lay.rooms)if(r.f===f&&ids.has(r.id))list.push({id:r.id,name:r.name,color:r.color,kind:'room'});
      if(ids.has('schody'))list.push({id:'schody',name:'Otwór w stropie',color:'#cbd5e1',kind:'room'});
      if(ids.has(OUT))list.push({id:OUT,name:'Poza obrysem',color:'#e2e8f0',kind:'exteriorVoid'});return list};
    // warunki dla modułu Warunki: tylko typy, które on zna; 'auto' i '*' rozwinięte na konkretne pomieszczenia
    const roomF={};for(const r of lay.rooms)roomF[r.id]=r.f;
    // doorFrom (z holu albo wiatrołapu) -> openingBetween z pomieszczeniem, z którego w tym rzucie faktycznie się wchodzi
    const linkOf=(f,a,b)=>(lay.openings[f]||[]).some(o=>{const g=grid[f],p=g[o.a[1]*W+o.a[0]],[bx,by]=o.b,q=bx<0||by<0||bx>=W||by>=H?OUT:g[by*W+bx];return p===a&&q===b||p===b&&q===a});
    const cond=(conds||P.conditions).map(c=>c.type==='doorFrom'?(()=>{const f=c.floor||LO,a=(c.from||[]).find(x=>linkOf(f,x,c.room))||(c.from||[])[0];return {...c,type:'openingBetween',a,b:c.room,gen:false}})():c).filter(c=>KNOWN.has(c.type)).map(c=>{const o=JSON.parse(JSON.stringify(c));if(o.floor==='auto')o.floor=roomF[o.room||o.a]||LO;
      if(o.type==='reachableRooms'&&(o.rooms||[]).includes('*'))o.rooms=[...new Set(state[o.floor].filter(v=>v&&v!==OUT&&v!=='pustka'&&v!=='schody'&&v!==o.startRoom))];delete o.rule;delete o.gen;return o})
      // tylko pomieszczenia, które są w rzucie (moduł Układ pomieszczeń odrzuca warunki z nieznanym pomieszczeniem)
      .filter(o=>{const ex=(f,id)=>!!f&&!!id&&state[f]?.includes(id);if(o.lowerRooms){o.lowerRooms=o.lowerRooms.filter(id=>ex(o.lowerFloor,id));if(!o.lowerRooms.length)return false}
        if(o.rooms){o.rooms=o.rooms.filter(id=>ex(o.floor,id));if(!o.rooms.length)return false}
        for(const k of ['room','a','b','startRoom'])if(o[k]!=null&&!ex(o.floor,o[k]))return false;if(o.upperRoom!=null&&!ex(o.upperFloor,o.upperRoom))return false;return true});
    const ridgeX=TR.W>=TR.H,A=P.A,ridge=ridgeX?'east-west':'north-south',RS=A.roofStyle||'classic',barn=RS==='barn';
    const base={eaveOverhang:barn?0:.6,gableOverhang:barn?0:.4,soffit:barn?'none':'wood',ridge,groundHeight:2.8};
    const elev=one?{...base,upperType:'none',upperHeight:2.6,kneeWall:1,roofPitch:barn?40:RS==='flat'?10:35}:A.storeys==='attic'?{...base,upperType:'attic',upperHeight:2.6,kneeWall:1.2,roofPitch:40}:{...base,upperType:'full',upperHeight:2.7,kneeWall:1,roofPitch:25};
    // dach z części: każdy blok bryły to część (w domu z piętrem – niższe bloki z niższym dachem); skrzydło L i garaż – dach płaski albo taki sam jak dom
    const lowSet=new Set(one?[]:(lay.low||[]));
    let roof=null;if(one||lay.low){const rect=b=>{const ps=[TR.p(b.x,b.y),TR.p(b.x+b.w-1,b.y+b.h-1)];return {x0:Math.min(ps[0][0],ps[1][0]),y0:Math.min(ps[0][1],ps[1][1]),x1:Math.max(ps[0][0],ps[1][0]),y1:Math.max(ps[0][1],ps[1][1])}};
      const groups=[];for(const b of lay.blocks){const bi=lay.blocks.indexOf(b),lowB=lowSet.has(bi),wingB=one?b.wing:lowB,flat=RS==='flat'||(wingB&&A.wingRoof==='flat'),r=rect(b),g=groups.find(g=>g.flat===flat&&!flat&&g.low===lowB&&((g.r.y0===r.y0&&g.r.y1===r.y1&&(g.r.x1+1===r.x0||r.x1+1===g.r.x0))||(g.r.x0===r.x0&&g.r.x1===r.x1&&(g.r.y1+1===r.y0||r.y1+1===g.r.y0))));
        if(g){g.r={x0:Math.min(g.r.x0,r.x0),y0:Math.min(g.r.y0,r.y0),x1:Math.max(g.r.x1,r.x1),y1:Math.max(g.r.y1,r.y1)};g.wing=g.wing&&wingB;g.salon=g.salon||b.salon}else groups.push({flat,r,wing:wingB,low:lowB,salon:!!b.salon})}
      groups.sort((p,q)=>(p.flat-q.flat)||((p.low?1:0)-(q.low?1:0))||((q.r.x1-q.r.x0+1)*(q.r.y1-q.r.y0+1)-(p.r.x1-p.r.x0+1)*(p.r.y1-p.r.y0+1)));
      const parts=groups.map((g,i)=>{const cells=[];for(let y=g.r.y0;y<=g.r.y1;y++)for(let x=g.r.x0;x<=g.r.x1;x++)if(state[LO][y*TR.W+x]&&state[LO][y*TR.W+x]!==OUT)cells.push([x,y]);
        const w=g.r.x1-g.r.x0+1,h=g.r.y1-g.r.y0+1,o={id:'d'+(i+1),name:g.flat?(g.wing?'Skrzydło – dach płaski':'Dach płaski'):(i===0?'Dom – dach dwuspadowy':'Skrzydło – dach dwuspadowy'),cells,type:g.flat?'flat':'gable',ridge:barn&&g.salon?(A.garden==='N'||A.garden==='S'?'north-south':'east-west'):(w>=h?'east-west':'north-south'),level:g.low&&!one?'low':'top',pitch:g.flat?3:barn?40:35};
        if(barn||RS==='flat'){o.eaves=false;o.frame=true}if(barn)o.wall=g.flat?'graphite':'white';if(RS==='flat')o.wall=g.wing?'graphite':'white';return o}).filter(o=>o.cells.length);
      if(parts.length){roof={parts};elev.roofShape='manual'}}
    // taras od ogrodu przed salonem (metry, układ projektu)
    const outdoor=[];{const gd={S:[0,1],N:[0,-1],E:[1,0],W:[-1,0]}[A.garden],st0=state[LO],isIn=(x,y)=>x>=0&&y>=0&&x<TR.W&&y<TR.H&&st0[y*TR.W+x]&&st0[y*TR.W+x]!==OUT;let x0=1e9,y0=1e9,x1=-1,y1=-1;
      for(let y=0;y<TR.H;y++)for(let x=0;x<TR.W;x++)if(st0[y*TR.W+x]==='salon'&&!isIn(x+gd[0],y+gd[1])){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)}
      if(x1>=0){const d=3;let r;if(gd[1]>0)r={x:x0*C,y:(y1+1)*C,w:(x1-x0+1)*C,h:d};else if(gd[1]<0)r={x:x0*C,y:y0*C-d,w:(x1-x0+1)*C,h:d};else if(gd[0]>0)r={x:(x1+1)*C,y:y0*C,w:d,h:(y1-y0+1)*C};else r={x:x0*C-d,y:y0*C,w:d,h:(y1-y0+1)*C};outdoor.push({id:'t1',type:'terrace',label:'Taras',...r})}}
    // decyzje (krok 5 kreatora) – dom wychodzi kompletny, wszystko da się zmienić w modułach
    const decisions={envelope:{wall:'aac',ins:'graphite',insT:barn||RS==='flat'?20:15,finish:'plaster',roofIns:'wool',roofT:30,floorIns:'eps',floorT:15,win:'std3',door:'std',bridge:'std'},
      heatingSystem:{main:A.heat||'hp_air'},energySettings:{persons:A.persons,vent:A.vent||'mech',...((A.vent||'mech')==='mech'?{eta:85}:{})},pvSettings:{enabled:(A.pv||'yes')==='yes',size:'auto'},
      roofSettings:{system:'auto'},garage:{type:P.cars?'house':'none'},elecSettings:{level:'std',induction:true,ev:P.cars>0,smart:false,board:'auto',outdoor:true},costSettings:{std:A.std||'std'},hvacSettings:{unit:'auto',kitchen:'electric',ac:'auto',acThreshold:3}};
    const def={version:7,name:name||'Dom z generatora',grid:{width:TR.W,height:TR.H,cellMeters:C},floorOrder:fl,
      floors:{ground:{name:'Parter',subtitle:'',rooms:roomsDef(LO)},upper:{name:one?'Strych':A.storeys==='attic'?'Poddasze':'Piętro',subtitle:'',rooms:one?[]:roomsDef(UP)}},
      conditions:cond,validationLevels:{hard:{name:'Twardy',description:'Warunek funkcjonalny/geometryczny.'},medium:{name:'Ważny',description:'Istotne założenie.'},soft:{name:'Miękki',description:'Cel/optymalizacja.'}},
      openingTypes:[{id:'door',name:'Drzwi',color:'#111827',placement:'anyWall'},{id:'opening',name:'Przejście otwarte',color:'#16a34a',placement:'anyWall'},{id:'window',name:'Okno',color:'#2563eb',placement:'anyWall'},{id:'hst',name:'HST / drzwi tarasowe',color:'#0891b2',placement:'exterior'}]};
    return {version:7,definitionName:def.name,definitionSnapshot:def,grid:{...def.grid},savedAt:new Date().toISOString(),state,openings,openingVariants:variants,orientation:{top:'north'},
      structure:{chimney:[],partUp:'masonry12',partLo:'masonry',roof:barn||RS==='flat'?'sheet':'ceramic',snow:2,soil:'avg'},furniture:{ground:[],upper:[]},outdoorStructures:outdoor,elevationSettings:elev,stairs,...decisions,...(roof?{roof}:{}),
      generator:{answers:A,template:lay.tp,genome:lay.g,rules:(conds||P.conditions).filter(c=>!KNOWN.has(c.type))}}}

  global.HouserGen={T,KNOWN,CHECKS,CNT,search,layDiff,answers,buildUpper,defaultLow,program,conditions,build,evaluate,createRun,run,toProject,stats,randomGenome,mutate,cross};
})(typeof window!=='undefined'?window:globalThis);
