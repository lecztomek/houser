// Warunki – prosty widok w stylu kreatora: wielkości pomieszczeń, co obok czego, strony świata i okna, dojście od wejścia.
// Każda zmiana to zwykły warunek definicji (twardy), więc tabela, Układ pomieszczeń i „Dokończ układ” widzą to samo.
// Korzysta z globalnych funkcji strony Warunki: project, def, conds, results, evaluate, save, renderAll, esc, D.
(function(){
  const LS='houser:warunki:view',PAIR=['openingBetween','sharedEdgeMin','adjacent','notAdjacent'],SIDES=['north','east','south','west'],SIDE_PL={north:'północ',east:'wschód',south:'południe',west:'zachód'};
  let fl=null,addA='',addB='';
  const view=()=>{try{return localStorage.getItem(LS)||'simple'}catch(_){return 'simple'}};
  const setView=v=>{try{localStorage.setItem(LS,v)}catch(_){}renderAll()};
  const css=`.sv{max-width:1100px;margin:0 auto;padding:18px 16px 60px}.sv h2{font-size:22px;margin:30px 0 4px}.sv .sub{color:var(--hs-muted);margin:0 0 14px;font-size:14.5px;line-height:1.45}
.sv .tabs{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 4px}.sv .tab{border:1px solid var(--hs-line-strong);background:var(--hs-panel);border-radius:999px;padding:8px 16px;font:600 14px var(--hs-font);cursor:pointer}.sv .tab.on{background:var(--hs-accent);border-color:var(--hs-accent);color:#fff}
.sv .cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px}.sv .card{background:var(--hs-panel);border:1px solid var(--hs-line);border-radius:14px;padding:12px 14px;box-shadow:var(--hs-shadow)}
.sv .card .nm{display:flex;align-items:center;gap:8px;font-weight:700;font-size:15px;margin-bottom:8px}.sv .sw{width:14px;height:14px;border-radius:4px;border:1px solid rgba(0,0,0,.2);flex:0 0 auto}.sv .now{margin-left:auto;font-weight:500;font-size:12.5px;color:var(--hs-muted)}
.sv .ln{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:5px 0;font-size:13.5px}.sv .ln .k{color:var(--hs-muted)}
.sv .step{display:inline-flex;align-items:center;border:1px solid var(--hs-line-strong);border-radius:10px;overflow:hidden}.sv .step button{border:0;background:var(--hs-panel-2,#f1f5f9);width:30px;height:30px;font:700 16px var(--hs-font);cursor:pointer}.sv .step .v{min-width:66px;text-align:center;font:600 13.5px var(--hs-font)}
.sv .row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;background:var(--hs-panel);border:1px solid var(--hs-line);border-radius:14px;padding:10px 14px;margin:8px 0}
.sv .row .l{font-weight:650;font-size:15px}.sv .row .h{font-size:12.5px;color:var(--hs-muted)}
.sv .seg{display:inline-flex;background:var(--hs-panel-2,#f1f5f9);border-radius:10px;padding:3px;gap:2px;flex-wrap:wrap}.sv .seg button{border:0;background:transparent;border-radius:8px;padding:7px 12px;font:600 13.5px var(--hs-font);cursor:pointer;color:var(--hs-text)}.sv .seg button.on{background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.14);color:var(--hs-accent)}
.sv .st{font-weight:800;width:20px;text-align:center}.sv .ok{color:var(--hs-ok)}.sv .bad{color:var(--hs-bad)}.sv .off{color:var(--hs-muted)}
.sv select{font:inherit;font-size:14px;padding:7px 10px;border-radius:10px;border:1px solid var(--hs-line-strong);background:#fff}
.sv .more{margin-top:28px;padding:14px;border:1px dashed var(--hs-line-strong);border-radius:14px;color:var(--hs-muted);font-size:14px}
.sv .chip{border:1px solid var(--hs-line-strong);background:var(--hs-panel);border-radius:999px;padding:6px 11px;font:600 13px var(--hs-font);cursor:pointer}.sv .chip.on{background:var(--hs-accent);color:#fff;border-color:var(--hs-accent)}`;
  function ensureCss(){if(document.getElementById('svCss'))return;const s=document.createElement('style');s.id='svCss';s.textContent=css;document.head.appendChild(s)}
  const roomsOf=f=>D.rooms(def(),f).filter(r=>(r.kind||'room')!=='exteriorVoid');
  const nameOf=(f,id)=>roomsOf(f).find(r=>r.id===id)?.name||id;
  const fmt=(v,d=1)=>Number(v).toFixed(d).replace('.',',');
  function areaNow(f,id){const g=project.grid||def().grid,st=project.state?.[f]||[],c2=(+g.cellMeters)**2;let n=0;for(const v of (Array.isArray(st[0])?st.flat():st))if(v===id)n++;return n*c2}
  const stat=idx=>{if(!idx.length)return '';const rs=idx.map(i=>results[i]);if(rs.some(r=>!r))return '<span class="st off">–</span>';return rs.every(r=>r.ok)?'<span class="st ok" title="spełnione">✓</span>':'<span class="st bad" title="'+esc(rs.filter(r=>!r.ok).map(r=>r.detail).join('; '))+'">✗</span>'};
  function change(fn){fn(conds());evaluate();renderAll();save()}
  const mk=(type,extra)=>D.normalizeCondition({type,severity:'hard',enabled:true,group:extra.group||'Warunki',label:'',...extra},def());
  const findIdx=pred=>conds().map((c,i)=>[c,i]).filter(([c])=>pred(c)).map(([,i])=>i);

  // ---------- 1. wielkości
  function sizeCards(f){return '<div class="cards">'+roomsOf(f).map(r=>{
      const iMin=findIdx(c=>c.type==='minArea'&&c.floor===f&&c.room===r.id&&c.severity==='hard'),iT=findIdx(c=>c.type==='minArea'&&c.floor===f&&c.room===r.id&&c.severity!=='hard'),iW=findIdx(c=>c.type==='minRoomWidth'&&c.floor===f&&c.room===r.id),iMax=findIdx(c=>c.type==='maxArea'&&c.floor===f&&c.room===r.id),iP=findIdx(c=>c.type==='maxParts'&&c.floor===f&&c.room===r.id);
      const v=i=>i.length?conds()[i[0]]:null,st=(key,val,unit,stp)=>'<span class="step"><button data-sz="'+key+'|'+r.id+'" data-d="-'+stp+'">−</button><span class="v">'+(val==null?'—':fmt(val,unit==='m'?2:1)+' '+unit)+'</span><button data-sz="'+key+'|'+r.id+'" data-d="'+stp+'">+</button></span>';
      return '<div class="card"><div class="nm"><span class="sw" style="background:'+esc(r.color||'#ccc')+'"></span>'+esc(r.name)+'<span class="now">'+(areaNow(f,r.id)?fmt(areaNow(f,r.id))+' m²':'nie ma na rzucie')+'</span>'+stat([...iMin,...iT,...iW,...iMax])+'</div>'+
        '<div class="ln"><span class="k">minimum</span>'+st('min',v(iMin)?.value,'m²',.5)+'</div>'+
        '<div class="ln"><span class="k">docelowo</span>'+st('tgt',v(iT)?.value,'m²',.5)+'</div>'+
        '<div class="ln"><span class="k">najwyżej</span>'+st('max',v(iMax)?.value,'m²',.5)+'</div>'+
        '<div class="ln"><span class="k">szerokość min.</span>'+st('w',v(iW)?.meters,'m',.1)+'</div>'+
        '<div class="ln"><span class="k">części (osobne prostokąty)</span><span class="seg">'+[1,2,3].map(nP=>'<button data-parts="'+r.id+'|'+nP+'" class="'+((v(iP)?.value||1)===nP?'on':'')+'">'+nP+'</button>').join('')+'</span></div></div>'}).join('')+'</div>'}
  function sizeClick(f,key,id,d){const map={min:[c=>c.type==='minArea'&&c.severity==='hard','minArea','value','hard'],tgt:[c=>c.type==='minArea'&&c.severity!=='hard','minArea','value','medium'],max:[c=>c.type==='maxArea','maxArea','value','hard'],w:[c=>c.type==='minRoomWidth','minRoomWidth','meters','hard']}[key];
    change(cs=>{const i=cs.findIndex(c=>c.floor===f&&c.room===id&&map[0](c));const now=areaNow(f,id);
      if(i<0){if(d<0)return;const base=key==='w'?2.4:Math.max(1,Math.round((now||(key==='max'?20:6))*2)/2);cs.push(mk(map[1],{floor:f,room:id,[map[2]]:base,severity:map[3],group:key==='w'?'Szerokości':'Powierzchnie'}));return}
      const nv=Math.round(((+cs[i][map[2]])+d)*100)/100;if(nv<=0||(key==='w'&&nv<.5)){cs.splice(i,1);return}cs[i]={...cs[i],[map[2]]:nv,label:''}})}

  // ---------- 2. sąsiedztwa
  const pairKey=(a,b)=>a<b?a+'|'+b:b+'|'+a;
  function pairs(f){const m=new Map();conds().forEach((c,i)=>{if(!PAIR.includes(c.type)||c.floor!==f||!c.a||!c.b)return;const k=pairKey(c.a,c.b);if(!m.has(k))m.set(k,{a:c.a,b:c.b,idx:[]});m.get(k).idx.push(i)});return m}
  const modeOf=p=>{const ts=p.idx.map(i=>conds()[i].type);return ts.includes('openingBetween')?'door':ts.includes('notAdjacent')?'never':(ts.includes('adjacent')||ts.includes('sharedEdgeMin'))?'next':'any'};
  function pairRows(f){const P=[...pairs(f).values()],h=P.map(p=>{const m=modeOf(p),k=pairKey(p.a,p.b);
      return '<div class="row"><div style="display:flex;gap:10px;align-items:center">'+stat(p.idx)+'<div><div class="l">'+esc(nameOf(f,p.a))+' ↔ '+esc(nameOf(f,p.b))+'</div><div class="h">'+esc(p.idx.map(i=>D.conditionLabel(conds()[i],def())).join(' · '))+'</div></div></div><div class="seg">'+
        [['door','drzwi / przejście'],['next','obok'],['any','obojętne'],['never','nie obok']].map(([v,l])=>'<button data-pair="'+k+'" data-v="'+v+'" class="'+(m===v?'on':'')+'">'+l+'</button>').join('')+'</div></div>'}).join('');
    const opt=roomsOf(f).map(r=>'<option value="'+esc(r.id)+'">'+esc(r.name)+'</option>').join('');
    return (h||'<p class="sub">Nie ma jeszcze żadnych par.</p>')+'<div class="row"><div><div class="l">Dodaj parę</div><div class="h">dowolne dwa pomieszczenia tej kondygnacji</div></div><div style="display:flex;gap:8px;flex-wrap:wrap"><select id="svA">'+opt+'</select><select id="svB">'+opt+'</select><button class="tab" id="svAdd">+ Dodaj</button></div></div>'}
  function setPair(f,a,b,mode){change(cs=>{const old=cs.filter(c=>PAIR.includes(c.type)&&c.floor===f&&pairKey(c.a||'',c.b||'')===pairKey(a,b)),keep=old.find(c=>c.type==='openingBetween');
    for(let i=cs.length-1;i>=0;i--)if(old.includes(cs[i]))cs.splice(i,1);
    if(mode==='door')cs.push(keep||mk('openingBetween',{floor:f,a,b,meters:.8,types:['door','opening'].filter(t=>D.openingTypes(def()).some(o=>o.id===t)),group:'Połączenia'}));
    if(mode==='next')cs.push(mk('adjacent',{floor:f,a,b,group:'Sąsiedztwa'}));
    if(mode==='never')cs.push(mk('notAdjacent',{floor:f,a,b,group:'Sąsiedztwa'}))})}

  // ---------- 3. strony świata i okna
  function lightRows(f){return roomsOf(f).map(r=>{const iE=findIdx(c=>c.type==='edge'&&c.floor===f&&c.room===r.id),iW=findIdx(c=>c.type==='exteriorOpening'&&c.floor===f&&c.room===r.id&&(c.edge||'any')==='any'&&(c.types||[]).includes('window')),iG=findIdx(c=>c.type==='exteriorOpening'&&c.floor===f&&c.room===r.id&&(c.types||[]).length===1&&c.types[0]==='hst');const iD=findIdx(c=>c.type==='exteriorOpening'&&c.floor===f&&c.room===r.id&&(c.types||[]).includes('door'));
      const sides=new Set(iE.map(i=>conds()[i].edge));
      return '<div class="row"><div style="display:flex;gap:10px;align-items:center">'+stat([...iE,...iW,...iG,...iD])+'<div class="l"><span class="sw" style="display:inline-block;vertical-align:-2px;margin-right:6px;background:'+esc(r.color||'#ccc')+'"></span>'+esc(r.name)+'</div></div><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><span class="h">od strony:</span>'+
        SIDES.map(s=>'<button class="chip'+(sides.has(s)?' on':'')+'" data-side="'+s+'|'+r.id+'">'+SIDE_PL[s]+'</button>').join('')+'<button class="chip'+(iW.length?' on':'')+'" data-win="'+r.id+'" style="margin-left:8px">🪟 okno</button><button class="chip'+(iG.length?' on':'')+'" data-glass="'+r.id+'" title="drzwi tarasowe / przeszklenie HST min. 2,5 m – od zaznaczonej strony (albo dowolnej)">▭ przeszklenie'+(iG.length&&conds()[iG[0]].edge!=='any'?' ('+SIDE_PL[conds()[iG[0]].edge]+')':'')+'</button><button class="chip'+(iD.length?' on':'')+'" data-xdoor="'+r.id+'" title="drzwi z tego pomieszczenia na zewnątrz – od zaznaczonej strony (albo dowolnej); garaż: brama 2,5 m">🚪 drzwi na zewnątrz'+(iD.length&&(conds()[iD[0]].edge||'any')!=='any'?' ('+SIDE_PL[conds()[iD[0]].edge]+')':'')+'</button></div></div>'}).join('')}
  function toggleSide(f,id,side){change(cs=>{const i=cs.findIndex(c=>c.type==='edge'&&c.floor===f&&c.room===id&&c.edge===side);if(i>=0)cs.splice(i,1);else cs.push(mk('edge',{floor:f,room:id,edge:side,group:'Światło'}))})}
  function toggleWin(f,id){change(cs=>{const i=cs.findIndex(c=>c.type==='exteriorOpening'&&c.floor===f&&c.room===id&&(c.edge||'any')==='any'&&(c.types||[]).includes('window'));if(i>=0)cs.splice(i,1);else cs.push(mk('exteriorOpening',{floor:f,room:id,edge:'any',meters:1,types:['window','hst'].filter(t=>D.openingTypes(def()).some(o=>o.id===t)),group:'Światło'}))})}

  function toggleGlass(f,id){const sides=findIdx(c=>c.type==='edge'&&c.floor===f&&c.room===id).map(i=>conds()[i].edge);change(cs=>{const i=cs.findIndex(c=>c.type==='exteriorOpening'&&c.floor===f&&c.room===id&&(c.types||[]).length===1&&c.types[0]==='hst');if(i>=0)cs.splice(i,1);else cs.push(mk('exteriorOpening',{floor:f,room:id,edge:sides.length===1?sides[0]:'any',meters:2.5,types:['hst'],group:'Światło'}))})}
  function toggleXDoor(f,id){const sides=findIdx(c=>c.type==='edge'&&c.floor===f&&c.room===id).map(i=>conds()[i].edge),gar=/gara[zż]/i.test(id+' '+(roomsOf(f).find(r=>r.id===id)?.name||''));
    change(cs=>{const i=cs.findIndex(c=>c.type==='exteriorOpening'&&c.floor===f&&c.room===id&&(c.types||[]).includes('door'));if(i>=0)cs.splice(i,1);else cs.push(mk('exteriorOpening',{floor:f,room:id,edge:sides.length===1?sides[0]:'any',meters:gar?2.5:1,types:['door'],group:'Wejścia'}))})}
  // ---------- okna i nasłonecznienie: najwyżej tyle % okien od danej strony (np. mało od północy)
  function sunRows(f){return SIDES.map(sd=>{const i=findIdx(c=>c.type==='maxSideGlazing'&&c.floor===f&&c.edge===sd),v=i.length?+conds()[i[0]].value:null;
      return '<div class="row"><div style="display:flex;gap:10px;align-items:center">'+stat(i)+'<div><div class="l">Okna od strony: '+SIDE_PL[sd]+'</div><div class="h">'+(i.length?esc(results[i[0]]?.detail||''):'bez limitu')+'</div></div></div><div class="seg">'+
        [[null,'bez limitu'],[10,'najwyżej 10%'],[20,'20%'],[30,'30%']].map(([x,l])=>'<button data-sun="'+sd+'|'+(x??'')+'" class="'+(v===x?'on':'')+'">'+l+'</button>').join('')+'</div></div>'}).join('')}
  function setSun(f,sd,val){change(cs=>{for(let i=cs.length-1;i>=0;i--)if(cs[i].type==='maxSideGlazing'&&cs[i].floor===f&&cs[i].edge===sd)cs.splice(i,1);if(val!=='')cs.push(mk('maxSideGlazing',{floor:f,edge:sd,value:+val,severity:'medium',group:'Światło'}))})}
  // ---------- 4. dojście
  function reachRow(f){const i=findIdx(c=>c.type==='reachableRooms'&&c.floor===f),c=i.length?conds()[i[0]]:null,opt=roomsOf(f).map(r=>'<option value="'+esc(r.id)+'"'+(c&&c.startRoom===r.id?' selected':'')+'>'+esc(r.name)+'</option>').join('');
    return '<div class="row"><div style="display:flex;gap:10px;align-items:center">'+stat(i)+'<div><div class="l">Do każdego pomieszczenia da się dojść</div><div class="h">'+(c?esc(results[i[0]]?.detail||'drzwiami albo przejściem'):'wyłączone')+'</div></div></div><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="h">od</span><select id="svReach">'+opt+'</select><span class="seg"><button data-reach="on" class="'+(c?'on':'')+'">tak</button><button data-reach="off" class="'+(c?'':'on')+'">bez sprawdzania</button></span></div></div>'}
  function setReach(f,on,start){change(cs=>{for(let i=cs.length-1;i>=0;i--)if(cs[i].type==='reachableRooms'&&cs[i].floor===f)cs.splice(i,1);if(on)cs.push(mk('reachableRooms',{floor:f,startRoom:start,rooms:roomsOf(f).map(r=>r.id),types:['door','opening'].filter(t=>D.openingTypes(def()).some(o=>o.id===t)),group:'Komunikacja'}))})}

  function renderSimple(){ensureCss();const main=$('main');if(!project){main.innerHTML='<div class="empty">Wczytaj definicję albo zacznij w module Pomieszczenia.</div>';return}
    const fls=D.floors(def()).filter(f=>roomsOf(f).length);if(!fls.includes(fl))fl=fls[0];const f=fl;
    const shown=new Set();for(const t of ['minArea','maxArea','minRoomWidth','edge','reachableRooms','maxParts','maxSideGlazing',...PAIR])conds().forEach((c,i)=>{if(c.type===t)shown.add(i)});conds().forEach((c,i)=>{if(c.type==='exteriorOpening'&&(((c.edge||'any')==='any'&&(c.types||[]).includes('window'))||((c.types||[]).length===1&&c.types[0]==='hst')||(c.types||[]).includes('door')))shown.add(i)});
    const rest=conds().length-shown.size;
    main.innerHTML='<div class="sv"><div class="tabs">'+fls.map(x=>'<button class="tab'+(x===f?' on':'')+'" data-fl="'+x+'">'+esc(D.floorDef(def(),x).name||x)+'</button>').join('')+'</div>'+
      '<h2>Wielkość pomieszczeń</h2><p class="sub">„Minimum” to twarda granica, „docelowo” – metraż, do którego układ ma dążyć. Kliknij +, żeby ustawić; zejście do zera usuwa zasadę.</p>'+sizeCards(f)+
      '<h2>Co ma być obok siebie?</h2><p class="sub">„Drzwi / przejście” – muszą się łączyć, „obok” – wspólna ściana, „nie obok” – żadnej wspólnej ściany, „obojętne” – usuwa zasadę.</p>'+pairRows(f)+
      '<h2>Strony świata i okna</h2><p class="sub">Od której strony pomieszczenie ma ścianę zewnętrzną, czy musi mieć okno, przeszklenie (np. salon do ogrodu) i drzwi na zewnątrz (wejście, taras, garaż).</p>'+lightRows(f)+'<h2>Okna i nasłonecznienie</h2><p class="sub">Ile okien może wychodzić na daną stronę – np. mało od północy (mniej strat ciepła). „Wstaw drzwi i okna” w Układzie pomieszczeń się tego trzyma i i tak woli strony słoneczne dla pokoi.</p>'+sunRows(f)+
      '<h2>Dojście</h2>'+reachRow(f)+
      '<div class="more">Pozostałe warunki: <b>'+rest+'</b> (np. otwory od konkretnej strony, nakładanie się pięter, spójność). Wszystkie warunki z priorytetami zobaczysz w widoku zaawansowanym. <button class="tab" id="svAdv" style="margin-left:6px">Widok zaawansowany →</button></div></div>';
    main.querySelectorAll('[data-fl]').forEach(b=>b.onclick=()=>{fl=b.dataset.fl;renderSimple()});
    main.querySelectorAll('[data-sz]').forEach(b=>b.onclick=()=>{const [k,id]=b.dataset.sz.split('|');sizeClick(f,k,id,+b.dataset.d)});
    main.querySelectorAll('[data-parts]').forEach(b=>b.onclick=()=>{const [id,nP]=b.dataset.parts.split('|');change(cs=>{for(let i=cs.length-1;i>=0;i--)if(cs[i].type==='maxParts'&&cs[i].floor===f&&cs[i].room===id)cs.splice(i,1);if(+nP>1)cs.push(mk('maxParts',{floor:f,room:id,value:+nP,group:'Kształt'}))})});
    main.querySelectorAll('[data-pair]').forEach(b=>b.onclick=()=>{const [a,c]=b.dataset.pair.split('|');setPair(f,a,c,b.dataset.v)});
    main.querySelectorAll('[data-side]').forEach(b=>b.onclick=()=>{const [s,id]=b.dataset.side.split('|');toggleSide(f,id,s)});
    main.querySelectorAll('[data-win]').forEach(b=>b.onclick=()=>toggleWin(f,b.dataset.win));
    main.querySelectorAll('[data-xdoor]').forEach(b=>b.onclick=()=>toggleXDoor(f,b.dataset.xdoor));
    main.querySelectorAll('[data-glass]').forEach(b=>b.onclick=()=>toggleGlass(f,b.dataset.glass));
    main.querySelectorAll('[data-sun]').forEach(b=>b.onclick=()=>{const [sd,v]=b.dataset.sun.split('|');setSun(f,sd,v)});
    main.querySelectorAll('[data-reach]').forEach(b=>b.onclick=()=>setReach(f,b.dataset.reach==='on',$('svReach').value));
    const sr=$('svReach');if(sr)sr.onchange=()=>{if(findIdx(c=>c.type==='reachableRooms'&&c.floor===f).length)setReach(f,true,sr.value)};
    const ad=$('svAdd');if(ad)ad.onclick=()=>{const a=$('svA').value,b=$('svB').value;if(!a||!b||a===b)return;if(pairs(f).has(pairKey(a,b)))return;setPair(f,a,b,'next')};
    const av=$('svAdv');if(av)av.onclick=()=>setView('table')}

  window.HouserWarunkiSimple={view,setView,render:renderSimple};
})();
