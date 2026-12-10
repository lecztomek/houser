// „Dokończ układ”: pomieszczenia z listy piętra, które nie są jeszcze namalowane, kreator rozkłada w pustych kratkach obrysu.
// Namalowane pokoje zostają nietknięte. Pokoje rosną jako prostokąty z punktów startowych (genom), hol bierze to, co zostaje między nimi;
// ocena: metraż, szerokość, kształt, okno na zewnątrz, dojście z holu / wiatrołapu, udział holu i warunki z projektu.
// HouserFill.prepare(project, floor) -> {ok, msg, missing, freeArea}; HouserFill.search(project, floor, {timeMs, onProgress, stop}) -> Promise {results}
(function(global){
  const RU=()=>global.HouserGenRules||null;

  // rodzaj pomieszczenia z nazwy albo id
  const KINDS=[['schody',/schod|klatk/],['wiatrolap',/wiatro|przedsion/],['hol',/hol|korytarz|komunikac|przej[sś]cie/],['garaz',/gara[zż]/],['salon',/salon|dzienny|living/],['jadalnia',/jadal/],
    ['kuchnia',/kuchn|aneks/],['spizarnia',/spi[zż]ar/],['garderoba',/garder/],['lazienka',/[lł]azien|kapiel/],['wc',/\bwc\b|toalet|^wc/],['pralnia',/praln/],
    ['tech',/tech|kot[lł]own|gospodar|schowek|magazyn/],['gabinet',/gabinet|biur|pracown/],['gosc',/go[sś][cć]|go[sś]cin/],['sypialnia',/sypial|pok[oó]j|dziec|syp/]];
  function kindOf(r){const s=((r.name||'')+' '+(r.id||'')).toLowerCase();for(const [k,re] of KINDS)if(re.test(s))return k;return 'inne'}
  const AREA={salon:30,jadalnia:11,kuchnia:11,spizarnia:3.5,sypialnia:12.5,lazienka:6.5,wc:2.5,garderoba:5,gabinet:10,gosc:11,pralnia:4.5,tech:5,wiatrolap:5,garaz:20,inne:9,hol:0};
  const PASS=new Set(['hol','wiatrolap','salon','kuchnia','jadalnia','schody']);
  const HAB=new Set(['salon','kuchnia','sypialnia','gabinet','gosc','jadalnia']),FLEX=new Set(['salon','kuchnia','sypialnia','gabinet','gosc','jadalnia','inne','garaz']);
  const MINW={salon:3.6,kuchnia:2.4,jadalnia:2.8,sypialnia:2.7,gabinet:2.4,gosc:2.6,lazienka:1.8,wc:1.2,garderoba:1.4,spizarnia:1.0,pralnia:1.5,tech:1.5,wiatrolap:1.5,garaz:3.0,hol:1.0,inne:1.5};
  // skąd się wchodzi (pierwszy pasujący sąsiad wystarczy)
  const FROM={sypialnia:['hol','wiatrolap','schody'],lazienka:['hol','wiatrolap','sypialnia','schody'],wc:['hol','wiatrolap'],garderoba:['sypialnia','hol'],spizarnia:['kuchnia','hol','salon'],
    pralnia:['hol','tech','garaz','lazienka'],tech:['hol','garaz','wiatrolap','kuchnia'],gabinet:['hol','salon','wiatrolap'],gosc:['hol','wiatrolap'],garaz:['tech','hol','wiatrolap','pralnia'],
    salon:['hol','wiatrolap','kuchnia','jadalnia'],kuchnia:['hol','salon','jadalnia','wiatrolap'],jadalnia:['salon','kuchnia','hol'],inne:['hol','salon','wiatrolap'],hol:['wiatrolap','hol','salon','schody'],wiatrolap:[],schody:[]};

  const fmt1=v=>Number(v).toFixed(1).replace('.',',');
  function floorRooms(project,f){return project.definitionSnapshot?.floors?.[f]?.rooms||[]}

  // kondygnacja niżej: kratka wolna tylko nad jej wnętrzem; opts.low – kratki poniżej 1,4 m (skosy poddasza), nie liczą się do metrażu
  function insideMask(project,f){const fo=project.definitionSnapshot?.floorOrder||Object.keys(project.state||{}),i=fo.indexOf(f);if(i<=0)return null;const lo=fo[i-1],st=project.state?.[lo]||[],defs=floorRooms(project,lo),kind=Object.fromEntries(defs.map(r=>[r.id,r.kind||'room']));return st.map(v=>!!v&&kind[v]!=='exteriorVoid')}
  function prepare(project,f,opts){opts=opts||{};
    const g=project.grid||project.definitionSnapshot.grid,W=g.width,H=g.height,CM=Number(g.cellMeters),C2=CM*CM;
    const defs=floorRooms(project,f),st=project.state?.[f]||[];
    const kindById=Object.fromEntries(defs.map(r=>[r.id,r.kind||'room']));
    const count={};for(const v of st)if(v)count[v]=(count[v]||0)+1;
    const inside=insideMask(project,f),low=new Uint8Array(W*H);for(const i of opts.low||[])low[i]=1;
    let free=0,lowN=0;for(let i=0;i<W*H;i++)if(!st[i]&&(!inside||inside[i])){free++;if(low[i])lowN++}
    const missing=defs.filter(r=>(r.kind||'room')==='room'&&!count[r.id]).map(r=>({id:r.id,name:r.name||r.id,color:r.color,type:kindOf(r)}));
    // „mogę lekko poprawić narysowane”: namalowane pokoje stają się kotwicami – kreator może je przesunąć (do ~0,5 m) i zmienić metraż (~12%)
    const anchors=[];if(opts.adjust)for(const r of defs){if((r.kind||'room')!=='room'||!count[r.id]||kindOf(r)==='schody')continue;let sx=0,sy=0,x0=1e9,y0=1e9,x1=-1,y1=-1;const cells=[];
      for(let i=0;i<W*H;i++)if(st[i]===r.id){const x=i%W,y=(i/W)|0;cells.push(i);sx+=x;sy+=y;if(x<x0)x0=x;if(y<y0)y0=y;if(x>x1)x1=x;if(y>y1)y1=y}
      anchors.push({id:r.id,name:r.name||r.id,color:r.color,type:kindOf(r),target:cells.length*C2,anchor:{cells,cx:sx/cells.length,cy:sy/cells.length,x0,y0,x1,y1}})}
    let anchorN=0;for(const a of anchors){anchorN+=a.anchor.cells.length;for(const i of a.anchor.cells)if(low[i])lowN++}free+=anchorN;
    const out={W,H,CM,C2,f,free,freeArea:free*C2,effArea:(free-lowN-anchorN)*C2,lowArea:lowN*C2,inside,low,missing,anchors,locked:Object.keys(count).filter(k=>kindById[k]!=='exteriorVoid')};
    if(!free)return {...out,ok:false,msg:'Na tym piętrze nie ma pustych kratek – zostaw puste miejsce (gumka pól), które kreator ma wypełnić.'};
    if(!missing.length&&!anchors.length)return {...out,ok:false,msg:'Wszystkie pomieszczenia z listy są już namalowane – dodaj na liście te, które kreator ma rozłożyć.'};
    // docelowe metraże: z warunków projektu, inaczej typowe; potem dopasowane do wolnego miejsca (hol bierze resztę)
    const conds=(project.definitionSnapshot.conditions||[]).filter(c=>c.floor===f&&c.enabled!==false);
    const hall=missing.find(r=>r.type==='hol');
    for(const r of missing){let t=AREA[r.type]??9;const mn=conds.find(c=>c.type==='minArea'&&c.room===r.id),mx=conds.find(c=>c.type==='maxArea'&&c.room===r.id);
      r.min=mn?+mn.value:0;r.max=mx?+mx.value:Infinity;if(mn)t=Math.max(t,r.min*1.05);if(mx)t=Math.min(t,r.max*.95);r.target=t}
    const rooms=missing.filter(r=>r!==hall),sum=rooms.reduce((a,r)=>a+r.target,0),room=out.effArea*(hall?.84:.97);
    // pomieszczenia pomocnicze (łazienka, spiżarnia, techniczne, wiatrołap…) zostają blisko typowych rozmiarów; nadmiar albo brak miejsca biorą pokoje (salon, kuchnia, sypialnie…)
    const flex=rooms.filter(r=>FLEX.has(r.type)),fixed=rooms.filter(r=>!FLEX.has(r.type)),sF=flex.reduce((a,r)=>a+r.target,0),sX=fixed.reduce((a,r)=>a+r.target,0);
    let kx=sX?Math.min(1.25,Math.max(.8,room/sum)):1,kf=sF?(room-sX*kx)/sF:1;if(kf>1.8&&sX){kf=1.8;kx=Math.min(1.6,(room-sF*kf)/sX)}if(kx>=1.6&&sF)kf=(room-sX*kx)/sF;if(!sF)kx=sX?room/sX:1;if(kf<.6){kf=.6;kx=sX?Math.max(.6,(room-sF*kf)/sX):1}
    // lista za mała albo za duża względem wolnego miejsca – ostrzeżenie
    const prog=sum+(hall?Math.max(6,sum*.15):0);out.warn=out.effArea>prog*1.5?'Lista pomieszczeń ma ok. '+Math.round(prog)+' m², a wolnego miejsca jest '+Math.round(out.effArea)+' m² – pokoje wyjdą bardzo duże. Dodaj pomieszczenia (np. gabinet, pokój, garderobę) albo zmniejsz obrys.':out.effArea<prog*.7?'Lista pomieszczeń ma ok. '+Math.round(prog)+' m², a wolnego miejsca jest tylko '+Math.round(out.effArea)+' m² – pokoje wyjdą małe. Usuń coś z listy albo powiększ obrys.':'';
    for(const r of rooms){r.target=Math.max(r.min||0,Math.min(r.max,r.target*(FLEX.has(r.type)?kf:kx)))}if(hall)hall.target=Math.max(0,out.effArea-rooms.reduce((a,r)=>a+r.target,0));
    if(hall&&hall.target>Math.max(8,out.effArea*.18)&&rooms.length){const ex=hall.target-Math.max(8,out.effArea*.18),base=flex.length?flex:rooms,sb=base.reduce((a,r)=>a+r.target,0);for(const r of base)r.target=Math.min(r.max,r.target+ex*r.target/sb);hall.target=Math.max(8,out.effArea*.18)}
    for(const a of anchors){a.min=0;a.max=Infinity;missing.push(a)}
    return {...out,ok:true,hall:hall?.id||null}}

  // ---------- budowa z genomu
  function randomGenome(n,R){return {s:Array.from({length:n},()=>[R(),R()]),o:Array.from({length:n},()=>R()),a:Array.from({length:n},()=>R()),h:Array.from({length:6},()=>R()),r:Array.from({length:n},()=>[R(),R(),R(),R()]),t:Array.from({length:n},()=>R()),d:Array.from({length:n},()=>R()),p:Array.from({length:n},()=>R()),q:Array.from({length:n},()=>R())}}
  function mutate(g,R,p){const J=v=>Math.min(.9999,Math.max(0,v+(R()-.5)*.25));const m={s:g.s.map(q=>R()<p?(R()<.2?[R(),R()]:[J(q[0]),J(q[1])]):q.slice()),o:g.o.map(v=>R()<p?R():v),a:g.a.map(v=>R()<p?J(v):v),h:(g.h||[]).map(v=>R()<p?(R()<.3?R():J(v)):v),t:(g.t||[]).map(v=>R()<p?(R()<.3?R():J(v)):v),d:(g.d||[]).map(v=>R()<p*.6?1-v:v),p:(g.p||[]).map(v=>R()<p*.5?R():v),q:(g.q||[]).map(v=>R()<p?(R()<.3?R():J(v)):v),r:(g.r||g.s.map(()=>[R(),R(),R(),R()])).map(q=>R()<p?(R()<.15?[R(),R(),R(),R()]:q.map(v=>Math.min(.9999,Math.max(0,v+(R()-.5)*.08)))):q.slice())};
    if(R()<p&&m.r.length>1){const i=Math.floor(R()*m.r.length),j=Math.floor(R()*m.r.length);const t=m.r[i].slice(0,2);m.r[i][0]=m.r[j][0];m.r[i][1]=m.r[j][1];m.r[j][0]=t[0];m.r[j][1]=t[1]}
    if(R()<p&&m.s.length>1){const i=Math.floor(R()*m.s.length),j=Math.floor(R()*m.s.length);[m.s[i],m.s[j]]=[m.s[j],m.s[i]]}return m}
  function cross(a,b,R){return {s:a.s.map((q,i)=>(R()<.5?q:b.s[i]).slice()),o:a.o.map((v,i)=>R()<.5?v:b.o[i]),a:a.a.map((v,i)=>R()<.5?v:b.a[i]),h:R()<.5?(a.h||[]).slice():(b.h||[]).slice(),t:R()<.5?(a.t||[]).slice():(b.t||[]).slice(),d:R()<.5?(a.d||[]).slice():(b.d||[]).slice(),p:(a.p||[]).map((v,i)=>R()<.5||!b.p?v:b.p[i]),q:(a.q||[]).map((v,i)=>R()<.5||!b.q?v:b.q[i]),r:(a.r||[]).map((q,i)=>(R()<.5||!b.r?q:b.r[i]).slice())}}

  function makeCtx(project,f,opts){const pr=prepare(project,f,opts);if(!pr.ok)return pr;const {W,H}=pr,st=project.state[f];
    const ids=[],code=new Map(),A0=new Int16Array(W*H);const defs=floorRooms(project,f),kindById=Object.fromEntries(defs.map(r=>[r.id,r.kind||'room']));
    const typeOf={};for(const r of defs)typeOf[r.id]=kindOf(r);
    for(const r of pr.missing){code.set(r.id,ids.length);ids.push(r.id)}const nMiss=ids.length;
    const anc=new Set(pr.anchors.map(a=>a.id));for(let i=0;i<W*H;i++){const v=st[i];if(!v){A0[i]=pr.inside&&!pr.inside[i]?-2:-1;continue}if(anc.has(v)){A0[i]=-1;continue}if(kindById[v]==='exteriorVoid'||!kindById[v]){A0[i]=-2;continue}if(!code.has(v)){code.set(v,ids.length);ids.push(v)}A0[i]=code.get(v)}
    const freeCells=[];for(let i=0;i<W*H;i++)if(A0[i]===-1)freeCells.push(i);
    const types=ids.map(id=>typeOf[id]||'inne'),hallK=pr.hall?code.get(pr.hall):-1;
    const partsMax=ids.map(id=>{const c=(project.definitionSnapshot.conditions||[]).find(c=>c.type==='maxParts'&&c.enabled!==false&&c.floor===f&&c.room===id);return c?Math.max(1,+c.value||1):1});
    let bx0=1e9,by0=1e9,bx1=-1,by1=-1;for(const i of freeCells){const x=i%W,y=(i/W)|0;if(x<bx0)bx0=x;if(y<by0)by0=y;if(x>bx1)bx1=x;if(y>by1)by1=y}
    return {...pr,ids,code,A0,freeCells,nMiss,types,hallK,partsMax,project,opts:{builder:'tree',...(opts||{})},fbox:[bx0,by0,bx1,by1]}}

  function build(X,g){const {W,H,A0,nMiss,freeCells,hallK,missing}=X,A=A0.slice(),n=nMiss;
    const tgt=missing.map(r=>Math.round(r.target/X.C2)),rect=[],cnt=new Array(n).fill(0);
    const isFree=i=>A[i]===-1;
    const near=i=>{if(isFree(i))return i;const x0=i%W,y0=(i/W)|0,R=Math.max(W,H);for(let r=1;r<R;r++){for(let d=-r;d<=r;d++){for(const [x,y] of [[x0+d,y0-r],[x0+d,y0+r],[x0-r,y0+d],[x0+r,y0+d]])if(x>=0&&y>=0&&x<W&&y<H&&A[y*W+x]===-1)return y*W+x}}return -1};
    const order=[...Array(n).keys()].filter(k=>k!==hallK).sort((p,q)=>g.o[p]-g.o[q]);
    // kotwice (narysowane pokoje): ich kształt, przesunięty o −0,5 / 0 / +0,5 m wg genomu
    const S0=Math.max(1,Math.round(.5/X.CM));for(let k=0;k<n;k++){const an=missing[k].anchor;if(!an)continue;const dx=Math.round((g.s[k][0]-.5)*2.6)*S0,dy=Math.round((g.s[k][1]-.5)*2.6)*S0;let placed=0;
      for(const i of an.cells){const x=i%W+dx,y=((i/W)|0)+dy;if(x<0||y<0||x>=W||y>=H)continue;const j=y*W+x;if(A[j]===-1){A[j]=k;placed++}}
      cnt[k]=placed;rect[k]=placed?[Math.max(0,an.x0+dx),Math.max(0,an.y0+dy),Math.min(W-1,an.x1+dx),Math.min(H-1,an.y1+dy)]:null}
    // korytarz (hol) najpierw: od wejścia (wiatrołap / namalowany hol), kierunek i długość z genomu, opcjonalna odnoga
    if(hallK>=0&&g.h&&X.opts.builder!=='tree'){const h=g.h,wc=Math.max(2,Math.round(1.25/X.CM)),entryK=[...X.types.keys()].filter(k=>k>=n||(missing[k].anchor&&cnt[k])).sort((p,q)=>['wiatrolap','schody','hol'].indexOf(X.types[p])-['wiatrolap','schody','hol'].indexOf(X.types[q])).find(k=>['wiatrolap','schody','hol'].includes(X.types[k]))??-1;const anchors=[];
      if(entryK>=0){for(const i of freeCells){const x=i%W;if(A[i]===-1&&[i-W,i+W,x>0?i-1:-1,x<W-1?i+1:-1].some(j=>j>=0&&j<A.length&&A[j]===entryK))anchors.push(i)}}
      const a0=anchors.length?anchors[Math.floor(h[0]*anchors.length)]:near(Math.min(H-1,Math.floor(g.s[hallK][1]*H))*W+Math.min(W-1,Math.floor(g.s[hallK][0]*W)));
      const seg=(x,y,dx,dy,len)=>{let made=0,end=[x,y];for(let t=0;t<len;t++){const cx=x+dx*t,cy=y+dy*t,cells=[];for(let u=0;u<wc;u++){const px=cx+(dy?u-(wc>>1):0),py=cy+(dx?u-(wc>>1):0);if(px<0||py<0||px>=W||py>=H)break;cells.push(py*W+px)}
        if(cells.length<wc||!cells.every(i=>A[i]===-1||A[i]===hallK))break;for(const i of cells)A[i]=hallK;made++;end=[cx,cy]}return {made,end}};
      if(a0>=0){const D=[[1,0],[-1,0],[0,1],[0,-1]],d1=D[Math.floor(h[1]*4)],L1=Math.round((2+h[2]*9)/X.CM),x0=a0%W,y0=(a0/W)|0;const s1=seg(x0,y0,d1[0],d1[1],L1);
        if(h[3]>.35&&s1.made>wc){const tpos=Math.floor((.2+h[4]*.8)*s1.made),bx=x0+d1[0]*tpos,by=y0+d1[1]*tpos,sg=h[5]<.5?1:-1,d2=d1[0]?[0,sg]:[sg,0];seg(bx+d2[0]*(wc>>1),by+d2[1]*(wc>>1),d2[0],d2[1],Math.round((1.5+h[3]*6)/X.CM))}
        for(let i=0;i<A.length;i++)if(A[i]===hallK)cnt[hallK]++}}
    if(X.opts.builder==='tree'&&g.t){
    // drzewo podziałów (slicing tree): wolny obszar dzielony rekurencyjnie pionowo / poziomo; liście = pomieszczenia (z holem).
    // Proporcja cięcia z metraży (liczone wolne kratki), kolejność pokoi i kierunki cięć z genomu – pokoje prostokątne z konstrukcji, bez szczelin.
    const S=Math.max(1,Math.round(.5/X.CM)),[fx0,fy0,fx1,fy1]=X.fbox,ids2=[...Array(n).keys()].filter(k=>!missing[k].anchor).sort((p,q)=>g.o[p]-g.o[q]);let node=0;
    const freeIn=(x0,y0,x1,y1)=>{let c=0;for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(A[y*W+x]===-1)c++;return c};
    const split=(list,x0,y0,x1,y1)=>{if(x1<x0||y1<y0)return;if(list.length===1){const k=list[0];let c=0;for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const i=y*W+x;if(A[i]===-1){A[i]=k;c++}}cnt[k]+=c;rect[k]=[x0,y0,x1,y1];return}
      const nd=node++%g.t.length,cut=1+Math.floor(g.t[nd]*(list.length-1)),L1=list.slice(0,cut),L2=list.slice(cut),a1=L1.reduce((s,k)=>s+Math.max(1,tgt[k]),0),a2=L2.reduce((s,k)=>s+Math.max(1,tgt[k]),0),share=a1/(a1+a2);
      const w=x1-x0+1,h=y1-y0+1,vert=g.d[nd]<.5?w>=h*.6:w>h*1.6,tot=freeIn(x0,y0,x1,y1);
      if(vert){let acc=0,best=x0,bd=1e9;for(let x=x0;x<x1;x++){for(let y=y0;y<=y1;y++)if(A[y*W+x]===-1)acc++;if((x-x0+1)%S&&x!==x1-1)continue;const d=Math.abs(acc-share*tot);if(d<bd){bd=d;best=x}}split(L1,x0,y0,best,y1);split(L2,best+1,y0,x1,y1)}
      else{let acc=0,best=y0,bd=1e9;for(let y=y0;y<y1;y++){for(let x=x0;x<=x1;x++)if(A[y*W+x]===-1)acc++;if((y-y0+1)%S&&y!==y1-1)continue;const d=Math.abs(acc-share*tot);if(d<bd){bd=d;best=y}}split(L1,x0,y0,x1,best);split(L2,x0,best+1,x1,y1)}};
    const list=hallK>=0?[...ids2.filter(k=>k!==hallK)]:ids2;if(hallK>=0)list.splice(Math.floor((g.h[0]||0)*(list.length+1)),0,hallK);
    // pomieszczenie z regułą „z kilku części” może dostać kilka liści (prostokątów) – metraż dzielony po równo
    const mult={};for(const k of [...list])for(let p=2;p<=(X.partsMax[k]||1);p++)if(g.p&&(g.p[k]||0)>(p-1)/(X.partsMax[k]+.5)){list.splice(Math.floor(((g.q?.[k]||0)*(p+.37))%1*(list.length+1)),0,k);mult[k]=(mult[k]||1)+1}
    for(const k in mult)tgt[k]=Math.round(tgt[k]/mult[k]);split(list,fx0,fy0,fx1,fy1);for(const k in mult)tgt[k]*=mult[k];
    }else if(g.r&&X.opts.builder==='rect'){
    // prostokąty z genomu: środek (względem wolnego obszaru), proporcje i wielkość; malowane po kolei wg priorytetu tylko na wolnych kratkach.
    // Algorytm tylko miesza – co jest dobre, decyduje ocena.
    const S=Math.max(1,Math.round(.5/X.CM)),up=v=>Math.max(S,Math.round(v/S)*S),[fx0,fy0,fx1,fy1]=X.fbox;
    for(const k of order){if(missing[k].anchor)continue;const q=g.r[k],ar=.5+q[2]*1.5,sz=.8+q[3]*.45,cells=Math.max(1,tgt[k])*sz;let w=up(Math.sqrt(cells*ar)),h=up(cells/w);
      let x=Math.round((fx0+q[0]*(fx1-fx0+1)-w/2)/S)*S,y=Math.round((fy0+q[1]*(fy1-fy0+1)-h/2)/S)*S;x=Math.max(0,Math.min(W-w,x));y=Math.max(0,Math.min(H-h,y));let c=0;
      for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++){const i=yy*W+xx;if(A[i]===-1){A[i]=k;c++}}
      if(!c){const i=near(y*W+x);if(i>=0){A[i]=k;c=1}}cnt[k]+=c;rect[k]=[x,y,x+w-1,y+h-1]}
    }else{
    // start: kratka z genomu (względem obrysu domu)
    // krok 0,5 m: start i wzrost co S kratek – ściany lądują na wspólnych liniach, bez uskoków o 0,25 m
    const S=Math.max(1,Math.round(.5/X.CM)),snap=v=>Math.floor(v/S)*S;
    for(const k of order){if(missing[k].anchor)continue;let x=snap(Math.min(W-1,Math.floor(g.s[k][0]*W))),y=snap(Math.min(H-1,Math.floor(g.s[k][1]*H)));
      const blockFree=(x,y)=>{for(let yy=y;yy<y+S;yy++)for(let xx=x;xx<x+S;xx++)if(xx>=W||yy>=H||!isFree(yy*W+xx))return false;return true};
      if(!blockFree(x,y)){const i=near(y*W+x);if(i<0){rect[k]=null;continue}x=snap(i%W);y=snap((i/W)|0);if(!blockFree(x,y)){x=i%W;y=(i/W)|0;A[i]=k;cnt[k]=1;rect[k]=[x,y,x,y];continue}}
      for(let yy=y;yy<y+S;yy++)for(let xx=x;xx<x+S;xx++)A[yy*W+xx]=k;cnt[k]=S*S;rect[k]=[x,y,x+S-1,y+S-1]}
    // 1) prostokąty rosną po pasku na raz, w stronę docelowych proporcji
    const stuck=new Array(n).fill(false);let grew=true;
    while(grew){grew=false;for(const k of order){const r=rect[k];if(!r||stuck[k]||cnt[k]>=tgt[k])continue;const asp=1+g.a[k]*.8;let best=null,bs=1e9;
      for(const d of [0,1,2,3])for(const st of S>1?[S,1]:[1]){const [x0,y0,x1,y1]=r;let cells=[];
        if(d===0){if(y0-st<0)continue;for(let t=1;t<=st;t++)for(let x=x0;x<=x1;x++)cells.push((y0-t)*W+x)}else if(d===2){if(y1+st>H-1)continue;for(let t=1;t<=st;t++)for(let x=x0;x<=x1;x++)cells.push((y1+t)*W+x)}
        else if(d===3){if(x0-st<0)continue;for(let t=1;t<=st;t++)for(let y=y0;y<=y1;y++)cells.push(y*W+x0-t)}else{if(x1+st>W-1)continue;for(let t=1;t<=st;t++)for(let y=y0;y<=y1;y++)cells.push(y*W+x1+t)}
        if(!cells.every(isFree))continue;const w=x1-x0+1+(d===1||d===3?st:0),h=y1-y0+1+(d===0||d===2?st:0),ar=Math.max(w,h)/Math.min(w,h),s=Math.abs(ar-asp)+(cnt[k]+cells.length>tgt[k]*1.12?3:0)+(st<S?2:0);
        if(s<bs){bs=s;best=[d,cells,st]}}
      if(!best){stuck[k]=true;continue}const [d,cells,st]=best;for(const i of cells)A[i]=k;cnt[k]+=cells.length;if(d===0)r[1]-=st;else if(d===2)r[3]+=st;else if(d===3)r[0]-=st;else r[2]+=st;grew=true}}
    }
    // 2) resztki: każdy spójny kawałek wolnych kratek w całości – do holu (gdy go dotyka i jest dość szeroki) albo do sąsiada z najdłuższą wspólną granicą (bez ząbków kratka po kratce)
    const hallMin=Math.max(2,Math.round(1.0/X.CM)),seen=new Uint8Array(A.length);
    const nb4=(i,f)=>{const x=i%W;if(i>=W)f(i-W);if(i+W<A.length)f(i+W);if(x>0)f(i-1);if(x<W-1)f(i+1)};
    if(hallK>=0&&!cnt[hallK]){const s0=near(Math.min(H-1,Math.floor(g.s[hallK][1]*H))*W+Math.min(W-1,Math.floor(g.s[hallK][0]*W)));if(s0>=0){A[s0]=hallK;cnt[hallK]=1}}
    for(let i0=0;i0<A.length;i0++){if(A[i0]!==-1||seen[i0])continue;const comp=[i0],border={};seen[i0]=1;let minx=1e9,maxx=-1,miny=1e9,maxy=-1;
      for(let h=0;h<comp.length;h++){const i=comp[h],x=i%W,y=(i/W)|0;if(x<minx)minx=x;if(x>maxx)maxx=x;if(y<miny)miny=y;if(y>maxy)maxy=y;nb4(i,j=>{const o=A[j];if(o===-1){if(!seen[j]){seen[j]=1;comp.push(j)}}else if(o>=0&&o<n)border[o]=(border[o]||0)+1})}
      const thick=Math.min(maxx-minx+1,maxy-miny+1)>=hallMin;let to=-1;
      if(hallK>=0&&border[hallK]&&thick)to=hallK;
      else{let bv=0;for(const o in border){const v=border[o]*(+o===hallK?.6:1);if(v>bv){bv=v;to=+o}}}
      if(to<0)continue;for(const i of comp)A[i]=to;cnt[to]+=comp.length}
    // co zostało bez sąsiada (np. wyspa) – do najbliższego pokoju
    for(let i=0;i<A.length;i++)if(A[i]===-1){let b=-1;nb4(i,j=>{if(b<0&&A[j]>=0&&A[j]<n)b=A[j]});if(b>=0){A[i]=b;cnt[b]++}}
    // 3b) bez wąskich odnóży: kratka nowego pokoju (albo holu), w której pokój ma mniej niż 0,9 m w którymkolwiek kierunku, przechodzi do sąsiedniego nowego pokoju
    {const need=Math.max(2,Math.round(.9/X.CM));const runK=(i,k,dx,dy)=>{let c=1;const x=i%W,y=(i/W)|0;for(const sg of [1,-1])for(let t=1;t<need;t++){const xx=x+dx*sg*t,yy=y+dy*sg*t;if(xx<0||yy<0||xx>=W||yy>=H||A[yy*W+xx]!==k)break;c++}return c};
      for(let pass=0;pass<8;pass++){const ch=[];for(let i=0;i<A.length;i++){const k=A[i];if(k<0||k>=n)continue;if(runK(i,k,1,0)>=need&&runK(i,k,0,1)>=need)continue;
          const x=i%W,c2={};for(const j of [i-W,i+W,x>0?i-1:-1,x<W-1?i+1:-1]){if(j<0||j>=A.length)continue;const o=A[j];if(o>=0&&o<n&&o!==k)c2[o]=(c2[o]||0)+1}
          let b=-1,bv=0;for(const o in c2)if(c2[o]>bv||(c2[o]===bv&&+o===hallK)){bv=c2[o];b=+o}if(b>=0&&cnt[k]>1)ch.push([i,k,b])}
        if(!ch.length)break;for(const [i,k,b] of ch)if(A[i]===k){A[i]=b;cnt[k]--;cnt[b]++}}}
    // 4) wygładzanie: kratka nowego pokoju, która ma 3–4 sąsiadów z jednego innego nowego pokoju, przechodzi do niego (bez ząbków); kilka przejść
    for(let pass=0;pass<4;pass++){let moved=0;for(let i=0;i<A.length;i++){const k=A[i];if(k<0||k>=n)continue;const x=i%W,cnt2={};let same=0;
      for(const j of [i-W,i+W,x>0?i-1:-1,x<W-1?i+1:-1]){if(j<0||j>=A.length)continue;const o=A[j];if(o===k)same++;else if(o>=0&&o<n)cnt2[o]=(cnt2[o]||0)+1}
      if(same>1)continue;let best=-1,bv=same;for(const o in cnt2)if(cnt2[o]>bv&&cnt2[o]>=2){bv=cnt2[o];best=+o}if(best>=0&&cnt[k]>1){A[i]=best;cnt[k]--;cnt[best]++;moved++}}if(!moved)break}
    return A}

  // ---------- ocena: ogólne zasady + warunki projektu (drzwi = wspólna ściana, okna = ściana zewnętrzna; otwory wstawisz później)
  const DIRS=['north','east','south','west'],SD=['top','bottom','left','right'];
  function condsOf(X){if(X._conds)return X._conds;const miss=new Set(X.missing.map(r=>r.id)),f=X.f;
    const refs=c=>[c.room,c.a,c.b,c.startRoom,c.upperRoom,...(c.rooms||[]),...(c.lowerRooms||[])].filter(Boolean);
    X._conds=(X.project.definitionSnapshot.conditions||[]).filter(c=>c.enabled!==false&&(c.floor===f||c.upperFloor===f||c.lowerFloor===f)&&refs(c).some(id=>miss.has(id))&&!['validOpenings','fullPainted','contiguousAll'].includes(c.type));
    const top=X.project.orientation?.top||'north',ti=Math.max(0,DIRS.indexOf(top));X.side={top:DIRS[ti],right:DIRS[(ti+1)%4],bottom:DIRS[(ti+2)%4],left:DIRS[(ti+3)%4]};return X._conds}
  function measure(X,A){const {W,H,ids}=X,n=ids.length,S=X.side;
    const area=new Array(n).fill(0),ext=ids.map(()=>({north:0,east:0,south:0,west:0,any:0})),sh=new Map(),bb=ids.map(()=>[1e9,1e9,-1,-1]);
    for(let i=0;i<A.length;i++){const k=A[i];if(k<0)continue;area[k]++;const x=i%W,y=(i/W)|0,b=bb[k];if(x<b[0])b[0]=x;if(y<b[1])b[1]=y;if(x>b[2])b[2]=x;if(y>b[3])b[3]=y;
      for(let d=0;d<4;d++){const ok=d===0?y>0:d===1?y<H-1:d===2?x>0:x<W-1,o=ok?A[d===0?i-W:d===1?i+W:d===2?i-1:i+1]:-2;
        if(o===-2){const e=ext[k];e[S[SD[d]]]++;e.any++;continue}if(o>=0&&o!==k){const key=k<o?k*512+o:o*512+k;sh.set(key,(sh.get(key)||0)+.5)}}}
    // narożniki obrysu każdego pokoju: prostokąt = 4, L = 6, każdy ząbek +2
    const corners=new Array(n).fill(0);for(let y=0;y<=H;y++)for(let x=0;x<=W;x++){const q=[y>0&&x>0?A[(y-1)*W+x-1]:-9,y>0&&x<W?A[(y-1)*W+x]:-9,y<H&&x>0?A[y*W+x-1]:-9,y<H&&x<W?A[y*W+x]:-9];
      for(const k of new Set(q)){if(k<0)continue;const m=q.map(v=>v===k);const c=m.filter(Boolean).length;if(c===1||c===3||(c===2&&m[0]===m[3]))corners[k]+=c===2?2:1}}
    // wyrównanie: współrzędne ścian wewnętrznych (pionowych x, poziomych y); dwie różne linie bliżej niż 1 m = uskok
    const vx=new Map(),hy=new Map();for(let y=0;y<H;y++)for(let x=1;x<W;x++){const a=A[y*W+x-1],b=A[y*W+x];if(a!==b&&a>=0&&b>=0)vx.set(x,(vx.get(x)||0)+1)}
    for(let y=1;y<H;y++)for(let x=0;x<W;x++){const a=A[(y-1)*W+x],b=A[y*W+x];if(a!==b&&a>=0&&b>=0)hy.set(y,(hy.get(y)||0)+1)}
    const near1=Math.round(1/X.CM);let jog=0;for(const m of [vx,hy]){const ks=[...m.keys()].sort((p,q)=>p-q);for(let i=1;i<ks.length;i++)if(ks[i]-ks[i-1]<near1)jog+=Math.min(m.get(ks[i]),m.get(ks[i-1]))*X.CM}
    // suma ścian wewnętrznych (granice między pomieszczeniami) i minimum dla tych metraży: pokoje-kwadraty, minus obwód domu
    let wallN=0,extN=0;for(const v of sh.values())wallN+=v*2;for(const e of ext)extN+=e.any;const wall=wallN/2*X.CM;
    const wallMin=Math.max(1,(area.reduce((s,a)=>s+(a?4*Math.sqrt(a):0),0)-extN)/2*X.CM);
    return {area,ext,sh,bb,corners,jog,wall,wallMin}}
  // najwęższe miejsce pokoju (w kratkach): dla każdej kratki krótszy z dwóch przekrojów (pas 0,5 m to 0,5 m, nawet gdy długi), potem minimum
  function width(X,A,k,bb){const {W,H}=X,b=bb[k];let mn=1e9;
    for(let y=b[1];y<=b[3];y++)for(let x=b[0];x<=b[2];x++){const i=y*W+x;if(A[i]!==k)continue;let h=1,v=1;
      for(let s=x+1;s<W&&A[y*W+s]===k;s++)h++;
      for(let s=x-1;s>=0&&A[y*W+s]===k;s--)h++;
      for(let s=y+1;s<H&&A[s*W+x]===k;s++)v++;
      for(let s=y-1;s>=0&&A[s*W+x]===k;s--)v++;
      const m=Math.min(h,v);if(m<mn)mn=m;if(mn<=1)return mn}
    return mn===1e9?0:mn}
  // ile osobnych kawałków ma pomieszczenie (hol może mieć dwa prostokąty, nawet osobno)
  function comps(A,k){const W=compsW;let c=0;const seen=new Uint8Array(A.length);for(let i=0;i<A.length;i++){if(A[i]!==k||seen[i])continue;c++;const q=[i];seen[i]=1;while(q.length){const j=q.pop(),x=j%W;for(const o of [j-W,j+W,x>0?j-1:-1,x<W-1?j+1:-1])if(o>=0&&o<A.length&&!seen[o]&&A[o]===k){seen[o]=1;q.push(o)}}}return c}
  let compsW=1;
  // opis warunku bez własnej nazwy (jak w Warunkach): nazwy pomieszczeń zamiast identyfikatorów
  const SIDE_PL={north:'północy',east:'wschodu',south:'południa',west:'zachodu',any:'dowolnej strony'};
  function condLabel(X,c){const nm=(id,f)=>(floorRooms(X.project,f||c.floor||X.f).find(r=>r.id===id)?.name)||id,m=v=>String(v).replace('.',',');
    switch(c.type){case 'minArea':return nm(c.room)+' ≥ '+m(c.value)+' m²';case 'maxArea':return nm(c.room)+' ≤ '+m(c.value)+' m²';case 'minRoomWidth':return nm(c.room)+': szerokość ≥ '+m(c.meters)+' m';
      case 'openingBetween':return nm(c.a)+' ↔ '+nm(c.b)+': '+((c.types||[]).includes('door')?'drzwi':'przejście')+' ≥ '+m(c.meters||.8)+' m';case 'adjacent':return nm(c.a)+' obok: '+nm(c.b);case 'notAdjacent':return nm(c.a)+' nie obok: '+nm(c.b);
      case 'sharedEdgeMin':return nm(c.a)+' – '+nm(c.b)+': wspólna ściana ≥ '+m(c.meters)+' m';case 'edge':return nm(c.room)+' od '+(SIDE_PL[c.edge]||c.edge);case 'edgeLengthMin':return nm(c.room)+': ściana od '+(SIDE_PL[c.edge]||c.edge)+' ≥ '+m(c.meters)+' m';
      case 'exteriorOpening':return nm(c.room)+': '+((c.types||[]).includes('door')?'drzwi zewnętrzne':(c.types||[]).includes('hst')&&!(c.types||[]).includes('window')?'przeszklenie':'okno')+' od '+(SIDE_PL[c.edge||'any']||c.edge)+' ≥ '+m(c.meters)+' m';
      case 'reachableRooms':return 'Od: '+nm(c.startRoom)+' – dojście do każdego pomieszczenia';case 'overlapMin':return nm(c.upperRoom,c.upperFloor)+' nad: '+(c.lowerRooms||[]).map(id=>nm(id,c.lowerFloor)).join(', ');case 'maxParts':return nm(c.room)+': może mieć do '+c.value+' części';default:return c.type}}
  function score(X,A,full){condsOf(X);compsW=X.W;const {nMiss,types,ids,missing,code}=X,n=ids.length,K=X.CM,M=measure(X,A),{area,ext,sh,bb}=M;
    const shared=(a,b)=>a<0||b<0?0:(sh.get(a<b?a*512+b:b*512+a)||0)*K,C=id=>code.has(id)?code.get(id):-1;
    let pen=0;const notes=[],res=[],parts={};let p0=0;const part=name=>{parts[name]=(parts[name]||0)+pen-p0;p0=pen};
    const lowIn=new Array(nMiss).fill(0);if(X.opts&&X.opts.low&&X.opts.low.length)for(let i=0;i<A.length;i++){const k=A[i];if(k>=0&&k<nMiss&&X.low[i])lowIn[k]++}
    for(let k=0;k<nMiss;k++){const r=missing[k],t=types[k],a=(area[k]-lowIn[k])*X.C2;if(area[k]&&lowIn[k]/area[k]>.45&&HAB.has(t)){pen+=4;notes.push(r.name+': w większości pod skosem')}if(!area[k]){pen+=30;notes.push(r.name+': brak miejsca');continue}
      if(r.anchor){const dev=Math.abs(a-r.target)/r.target;if(dev>.12){pen+=Math.min(15,(dev-.12)*40);notes.push(r.name+': metraż zmieniony o '+Math.round(dev*100)+'%')}
        let sx=0,sy=0,c=0;for(let i=0;i<A.length;i++)if(A[i]===k){sx+=i%X.W;sy+=(i/X.W)|0;c++}const sh2=Math.hypot(sx/c-r.anchor.cx,sy/c-r.anchor.cy)*K;if(sh2>.5){pen+=Math.min(15,(sh2-.5)*8);notes.push(r.name+': przesunięty o '+sh2.toFixed(1)+' m')}}
      else if(t!=='hol'){const dev=(a-r.target)/r.target;if(Math.abs(dev)>.12)pen+=Math.min(20,(Math.abs(dev)-.12)*10);if(Math.abs(dev)>.4)notes.push(r.name+': '+fmt1(a)+' m² zamiast ~'+fmt1(r.target))}
      const b=bb[k],bw=(b[2]-b[0]+1),bh=(b[3]-b[1]+1),fill=area[k]/(bw*bh),ar=Math.max(bw,bh)/Math.min(bw,bh);
      {const pc=comps(A,k);if(pc>X.partsMax[k]){pen+=12*(pc-X.partsMax[k]);notes.push(r.name+': '+pc+' osobne kawałki')}}
      if(t!=='hol'&&X.partsMax[k]>1&&comps(A,k)>1){}else if(t!=='hol'){if(fill<.9)pen+=(.9-fill)*12;if(ar>2.2)pen+=(ar-2.2)*2;const cx=M.corners[k]-4;if(cx>0){pen+=Math.min(10,cx*.9);if(cx>=4)notes.push(r.name+': nieregularny kształt')}}else{const cx=M.corners[k]-6-4*Math.max(0,Math.min(X.partsMax[k],comps(A,k))-1);if(cx>0){pen+=Math.min(10,cx*.8);if(cx>=6)notes.push(r.name+': poszarpany')}}
      const wd=width(X,A,k,bb)*K;if(wd<MINW[t]-.01){pen+=Math.min(8,2+(MINW[t]-wd)*3);notes.push(r.name+': za wąski ('+wd.toFixed(2)+' m)')}
      if(HAB.has(t)&&!(X.opts&&X.opts.attic)&&ext[k].any*K<1.2){pen+=6;notes.push(r.name+': bez ściany zewnętrznej (okno)')}}
    part('Metraże i kształty pokoi');
    // dojście od wejścia przez pomieszczenia przechodnie (wspólna ściana min. 0,8 m = miejsce na drzwi)
    // graf dojścia: każda osobna część holu to osobny węzeł (druga część holu musi mieć własne połączenie z wejściem)
    const NT=types.slice(),OWN=[...Array(n).keys()],node=Int32Array.from(A),Wd=X.W;{const vis=new Uint8Array(A.length);for(let k=0;k<n;k++){if((X.partsMax[k]||1)<2)continue;let first=true;
      for(let i0=0;i0<A.length;i0++){if(A[i0]!==k||vis[i0])continue;const id=first?k:(OWN.push(k),NT.push(types[k])-1);first=false;const q=[i0];vis[i0]=1;
        while(q.length){const j=q.pop();node[j]=id;const x=j%Wd;for(const o of [j-Wd,j+Wd,x>0?j-1:-1,x<Wd-1?j+1:-1])if(o>=0&&o<A.length&&!vis[o]&&A[o]===k){vis[o]=1;q.push(o)}}}}}
    const NE=new Map();for(let i=0;i<A.length;i++){const a=node[i];if(a<0)continue;const x=i%Wd;for(const j of [x<Wd-1?i+1:-1,i+Wd<A.length?i+Wd:-1]){if(j<0)continue;const b=node[j];if(b<0||b===a)continue;const key=a<b?a*4096+b:b*4096+a;NE.set(key,(NE.get(key)||0)+1)}}
    const nameOf=k=>k<nMiss?missing[k].name:ids[k],partsOf=k=>k<0?[]:[k,...[...Array(NT.length).keys()].filter(v=>v>=n&&OWN[v]===k)];
    const NN=NT.length,nsh=(a,b)=>(NE.get(a<b?a*4096+b:b*4096+a)||0)*K;
    const isPass=v=>PASS.has(NT[v]),all=[...Array(NN).keys()],entry=all.filter(v=>NT[v]==='wiatrolap'||NT[v]==='schody'),start=entry.length?entry:all.filter(v=>NT[v]==='hol').slice(0,1);
    const reach=st=>{const seen=new Set(st),q=[...st];while(q.length){const v=q.pop();if(!isPass(v)&&!st.includes(v))continue;for(let o=0;o<NN;o++)if(!seen.has(o)&&nsh(v,o)>=.8){seen.add(o);q.push(o)}}return seen};
    const seen=reach(start);
    for(let k=0;k<nMiss;k++){if(!area[k]||!start.length)continue;const via=FROM[types[k]]||[];
      const okFrom=!via.length||all.some(o=>o!==k&&via.includes(NT[o])&&nsh(k,o)>=.8&&seen.has(o));
      if(!seen.has(k)||!okFrom){pen+=8;notes.push(missing[k].name+': brak dojścia')}}
    for(let v=n;v<NN;v++)if(start.length&&!seen.has(v)){pen+=10;notes.push(nameOf(OWN[v])+': część bez dojścia')}
    part('Dojście');
    for(let k=0;k<nMiss;k++)if(types[k]==='hol'&&ext[k].any*K>3){pen+=Math.min(6,(ext[k].any*K-3)*.4);notes.push(missing[k].name+': zabiera ścianę zewnętrzną')}
    part('Hol');
    {const r=M.wall/M.wallMin;if(r>1.15){pen+=Math.min(15,(r-1.15)*14);if(r>1.35)notes.push('ściany wewnętrzne '+fmt1(M.wall)+' m – o '+Math.round((r-1)*100)+'% więcej niż minimum')}}
    if(M.jog>0){pen+=Math.min(12,M.jog*1.2);if(M.jog>2)notes.push('ściany nie w jednej linii (uskoki '+M.jog.toFixed(1)+' m)')}
    part('Ściany (długość, wyrównanie)');
    const tot=area.reduce((a,b)=>a+b,0),hallA=types.reduce((s,t,k)=>s+(t==='hol'&&k<nMiss?area[k]:0),0);
    if(tot&&hallA/tot>.18){pen+=(hallA/tot-.18)*40;notes.push('hol za duży ('+Math.round(hallA/tot*100)+'%)')}
    part('Hol');
    // warunki projektu, które dotyczą rozkładanych pomieszczeń
    for(const c of X._conds){let ok=true,det='';const w=c.severity==='hard'?10:c.severity==='medium'?5:2;
      switch(c.type){
        case 'minArea':{const a=area[C(c.room)]*X.C2;ok=a>=+c.value;det=a.toFixed(1)+' m²';break}
        case 'maxArea':{const a=area[C(c.room)]*X.C2;ok=a<=+c.value;det=a.toFixed(1)+' m²';break}
        case 'minRoomWidth':{const k=C(c.room),wd=k<0?0:width(X,A,k,bb)*K;ok=wd+1e-9>=+c.meters;det=wd.toFixed(2)+' m';break}
        case 'adjacent':{const pa=partsOf(C(c.a)),pb=partsOf(C(c.b));ok=pa.length>0&&pa.every(u=>pb.some(w=>nsh(u,w)>0))&&pb.every(w=>pa.some(u=>nsh(u,w)>0));break}
        case 'notAdjacent':ok=shared(C(c.a),C(c.b))===0;break;
        case 'sharedEdgeMin':case 'openingBetween':{const need=+(c.meters||.8),pa=partsOf(C(c.a)),pb=partsOf(C(c.b));const okP=(P,Q)=>P.every(u=>Q.some(w=>nsh(u,w)+1e-9>=need));ok=pa.length>0&&pb.length>0&&okP(pa,pb)&&okP(pb,pa);const l=shared(C(c.a),C(c.b));det=l.toFixed(2)+' m wspólnej ściany'+(pa.length+pb.length>2&&!ok?' (każda część musi spełniać)':'');break}
        case 'edge':{const k=C(c.room);ok=k>=0&&ext[k][c.edge&&c.edge!=='any'?c.edge:'any']>0;break}
        case 'edgeLengthMin':case 'exteriorOpening':{const k=C(c.room),l=k<0?0:ext[k][c.edge&&c.edge!=='any'?c.edge:'any']*K;ok=l+1e-9>=+c.meters;det=l.toFixed(2)+' m ściany zewn.';break}
        case 'reachableRooms':{const s0=C(c.startRoom);if(s0<0)break;const sn=reach([s0]),lost=(c.rooms||[]).filter(id=>C(id)>=0&&!sn.has(C(id)));ok=!lost.length;det=lost.length?'bez dojścia: '+lost.join(', '):'';if(!ok)pen+=w*(lost.length-1)*.5;break}
        case 'overlapMin':{const st=X.project.state,cur=i=>A[i]>=0?ids[A[i]]:null;const U=c.upperFloor===X.f?cur:(i=>st[c.upperFloor]?.[i]),L=c.lowerFloor===X.f?cur:(i=>st[c.lowerFloor]?.[i]);
          let tu=0,ov=0;const lr=new Set(c.lowerRooms||[]);for(let i=0;i<A.length;i++)if(U(i)===c.upperRoom){tu++;if(lr.has(L(i)))ov++}ok=tu>0&&ov/tu>=+c.ratio;break}
        default:continue}
      if(!ok)pen+=w;
      if(full)res.push({label:c.label||condLabel(X,c),severity:c.severity,ok,detail:det,door:['openingBetween','exteriorOpening','reachableRooms'].includes(c.type)})}
    part('Warunki projektu');
    return {pen,notes,res,wall:M.wall,parts}}

  function cent(X,A){const {W,H,nMiss}=X,s=Array.from({length:nMiss},()=>[0,0,0]);for(let i=0;i<A.length;i++){const k=A[i];if(k>=0&&k<nMiss){s[k][0]+=(i%W)/W;s[k][1]+=((i/W)|0)/H;s[k][2]++}}return s.map(q=>q[2]?[q[0]/q[2],q[1]/q[2]]:null)}
  function diff(a,b){let d=0,n=0;for(let k=0;k<a.length;k++){n++;if(!a[k]||!b[k]){d+=.5;continue}d+=Math.hypot(a[k][0]-b[k][0],a[k][1]-b[k][1])}return n?d/n:0}

  function rng(seed){let s=seed>>>0||1;return ()=>{s^=s<<13;s>>>=0;s^=s>>17;s^=s<<5;s>>>=0;return s/4294967296}}

  async function search(project,f,opts){opts=opts||{};const X=makeCtx(project,f,opts);if(!X.ok)return {ok:false,msg:X.msg,results:[]};
    const tm=opts.timeMs||20000,T0=Date.now(),R=rng(opts.seed||Date.now()),n=X.nMiss,pop=opts.pop||40;let evals=0,tries=0,last=0;const pool=[];
    const ev=g=>{const A=build(X,g),s=score(X,A);evals++;return {g,A,pen:s.pen,notes:s.notes}};
    let live=null;const toState=A=>Array.from(A,(k,i)=>k===-2?project.state[f][i]:k<0?null:X.ids[k]);
    const tick=async()=>{const now=Date.now();if(now-last>250){last=now;const b=live&&(!pool[0]||live.pen<pool[0].pen)?live:pool[0];opts.onProgress&&opts.onProgress({t:now-T0,tm,evals,tries,best:b?{pen:b.pen}:null,bestState:b?toState(b.A):null});await new Promise(r=>setTimeout(r,0))}};
    while(Date.now()-T0<tm&&!(opts.stop&&opts.stop())){tries++;let P=Array.from({length:pop},()=>ev(opts.from&&tries===1&&R()<.5?mutate(opts.from,R,.3):randomGenome(n,R))).sort((a,b)=>a.pen-b.pen),stall=0,best=P[0].pen;
      while(stall<15&&Date.now()-T0<tm&&!(opts.stop&&opts.stop())){const next=P.slice(0,4);while(next.length<pop){const t=()=>{const a=P[Math.floor(R()*R()*P.length)];return a};const c=R()<.6?cross(t().g,t().g,R):t().g;next.push(ev(mutate(c,R,.15+R()*.2)))}
        P=next.sort((a,b)=>a.pen-b.pen);if(!live||P[0].pen<live.pen)live=P[0];if(P[0].pen<best-1e-6){best=P[0].pen;stall=0}else stall++;await tick()}
      // dopieszczanie: drobne ruchy najlepszego (przesunięcie, proporcje, wielkość, zamiana miejscami) – zostaje tylko to, co poprawia ocenę
      if(opts.polish!==0){let cur=P[0],budget=opts.polish??500;const tryG=g2=>{const x=ev(g2);budget--;if(x.pen<cur.pen-1e-9){cur=x;return true}return false};
        const cl=v=>Math.min(.9999,Math.max(0,v));let improved=true;
        while(improved&&budget>0&&Date.now()-T0<tm&&!(opts.stop&&opts.stop())){improved=false;
          const rect=cur.g.r&&X.opts.builder==='rect',key=rect?'r':'s';
          // ruchy: przesuń start pokoju, zmień proporcje / wielkość, zamień dwa pokoje miejscami, zamień kolejność
          for(let k=0;k<n&&budget>0;k++)for(const [pi,d] of rect?[[0,.03],[0,-.03],[1,.03],[1,-.03],[2,.12],[2,-.12],[3,.12],[3,-.12]]:[[0,.03],[0,-.03],[1,.03],[1,-.03],['a',.15],['a',-.15]]){if(budget<=0)break;const g2={...cur.g,[key]:cur.g[key].map(q=>q.slice()),a:cur.g.a.slice()};if(pi==='a')g2.a[k]=cl(g2.a[k]+d);else g2[key][k][pi]=cl(g2[key][k][pi]+d);if(tryG(g2))improved=true}
          for(let k=0;k<n&&budget>0;k++)for(let j=k+1;j<n&&budget>0;j++){const g2={...cur.g,[key]:cur.g[key].map(q=>q.slice())};[g2[key][k][0],g2[key][j][0]]=[g2[key][j][0],g2[key][k][0]];[g2[key][k][1],g2[key][j][1]]=[g2[key][j][1],g2[key][k][1]];if(tryG(g2))improved=true}
          for(let k=0;k<n&&budget>0;k++){const j=Math.floor(R()*n);if(j===k)continue;const g2={...cur.g,o:cur.g.o.slice()};[g2.o[k],g2.o[j]]=[g2.o[j],g2.o[k]];if(tryG(g2))improved=true}
          for(let k=0;k<6&&budget>0;k++)for(const d of [.08,-.08]){const g2={...cur.g,h:cur.g.h.slice()};g2.h[k]=cl(g2.h[k]+d);if(tryG(g2))improved=true}
          if(X.opts.builder==='tree'&&cur.g.t)for(let k=0;k<cur.g.t.length&&budget>0;k++){for(const d of [.1,-.1]){const g2={...cur.g,t:cur.g.t.slice()};g2.t[k]=cl(g2.t[k]+d);if(tryG(g2))improved=true}const g3={...cur.g,d:cur.g.d.slice()};g3.d[k]=1-g3.d[k];if(tryG(g3))improved=true}
          await tick()}
        P[0]=cur;if(!live||cur.pen<live.pen)live=cur}
      for(const x of P.slice(0,4))if(!pool.some(y=>y.A.every((v,i)=>v===x.A[i])))pool.push(x);pool.sort((a,b)=>a.pen-b.pen);await tick()}
    // najlepsze sprawdzone warunkami projektu; potem różne układy
    const top=pool.slice(0,24).map(x=>{const sc=score(X,x.A,true),hard=sc.res.filter(r=>r.severity==='hard');return {...x,wall:sc.wall,parts:sc.parts,check:{res:sc.res,hardN:hard.length,hardOk:hard.filter(r=>r.ok).length},fails:hard.filter(r=>!r.ok).length,score:Math.max(0,Math.round((10-x.pen/6)*10)/10)}}).sort((a,b)=>a.fails-b.fails||a.pen-b.pen);
    const lim=top.length?top[0].pen+Math.max(10,top[0].pen*.6):0;
    const pick=[];for(const x of top){x.c=cent(X,x.A);if(pick.length<(opts.n||5)&&x.pen<=lim&&pick.every(p=>diff(p.c,x.c)>=.08))pick.push(x)}for(const x of top)if(pick.length<(opts.n||5)&&!pick.includes(x))pick.push(x);
    return {ok:true,evals,tries,t:Date.now()-T0,missing:X.missing,results:pick.map(x=>({g:x.g,pen:x.pen,score:x.score,wall:x.wall,parts:x.parts,notes:x.notes,fails:x.fails,hardN:x.check.hardN,res:x.check.res,state:Array.from(x.A,(k,i)=>k===-2?project.state[f][i]:k<0?null:X.ids[k])}))}}

  global.HouserFill={prepare,search,kindOf,label:(p,f,c)=>condLabel({project:p,f},c),build:(p,f,g,o)=>{const X=makeCtx(p,f,o);return X.ok?build(X,g):null},score:(p,f,A,o)=>score(makeCtx(p,f,o),A)};
})(typeof window!=='undefined'?window:globalThis);
