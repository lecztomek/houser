// „✦ Dokończ układ” w Układzie pomieszczeń: okno z postępem i 5 propozycjami; silnik – engine.js (HouserFill).
// Korzysta z funkcji strony przez window.__houserPlan (payload, floor, W, H, state, openings, pushHistory, renderAll, roomDef).
(function(){
  const B=()=>window.__houserPlan,F=window.HouserFill,t=s=>(window.HouserI18n&&HouserI18n.t)?HouserI18n.t(s):s;
  let box=null,busy=false,stopReq=false,res=null,sel=-1,tm=30000,lastG=null;
  const css=`#fillDlg{position:fixed;inset:0;z-index:60;background:rgba(15,23,42,.45);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:24px 12px}
#fillDlg .fd{background:var(--hs-panel,#fff);color:var(--hs-text,#0f172a);border-radius:16px;max-width:980px;width:100%;padding:22px 24px;box-shadow:0 20px 60px rgba(0,0,0,.25)}
#fillDlg h2{margin:0 0 6px;font-size:24px}#fillDlg .sub{color:var(--hs-muted,#64748b);margin:0 0 16px;font-size:15px;line-height:1.45}
#fillDlg .chips{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 14px}#fillDlg .chip{display:inline-flex;gap:6px;align-items:center;border:1px solid var(--hs-line,#e2e8f0);border-radius:999px;padding:5px 10px;font-size:13px;background:#fff}
#fillDlg .sw{width:12px;height:12px;border-radius:3px;border:1px solid rgba(0,0,0,.2)}
#fillDlg .seg{display:inline-flex;background:var(--hs-bg,#f1f5f9);border-radius:10px;padding:3px}#fillDlg .seg button{border:0;background:transparent;padding:7px 12px;border-radius:8px;font-size:14px}#fillDlg .seg button.on{background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.12)}
#fillDlg .row{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin:12px 0}
#fillDlg .pri{background:var(--hs-accent,#0f766e);color:#fff;border-color:transparent;font-size:15px;padding:10px 18px}
#fillDlg .vars{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:12px;margin:14px 0}
#fillDlg .var{border:2px solid var(--hs-line,#e2e8f0);border-radius:12px;padding:8px;cursor:pointer;background:#fff}#fillDlg .var.on{border-color:var(--hs-accent,#0f766e)}
#fillDlg .var canvas{width:100%;display:block;border-radius:6px}#fillDlg .big canvas{display:block;margin:0 auto;max-width:100%;max-height:60vh;width:auto;height:auto;border-radius:6px}#fillDlg .m{display:flex;justify-content:space-between;font-size:13px;margin-top:6px}
#fillDlg .good{color:var(--hs-ok,#15803d)}#fillDlg .bad{color:var(--hs-bad,#b91c1c)}#fillDlg .mid{color:#b45309}
#fillDlg .bar{height:8px;background:var(--hs-bg,#f1f5f9);border-radius:99px;overflow:hidden;margin:10px 0}#fillDlg .bar i{display:block;height:100%;background:var(--hs-accent,#0f766e);width:0}
#fillDlg ul.rep{list-style:none;padding:0;margin:8px 0;font-size:13.5px;columns:2;column-gap:20px}#fillDlg ul.rep li{margin:3px 0;break-inside:avoid}
@media(max-width:640px){#fillDlg ul.rep{columns:1}#fillDlg .fd{padding:16px}}`;
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmt=(v,d=1)=>Number(v).toFixed(d).replace('.',',');
  function project(){return B().payload()}
  // poddasze: skosy (kratki poniżej 1,4 m) i okna dachowe zamiast okien w ścianie
  let adjust=(()=>{try{return localStorage.getItem('houser:fill:adjust')!=='0'}catch(_){return true}})();
  let builder=(()=>{try{return localStorage.getItem('houser:fill:builder')||'tree'}catch(_){return 'tree'}})();
  function opt(){const b=B(),at=!!(b.attic&&b.attic());return {attic:at,low:at&&b.lowCells?b.lowCells():[],adjust,builder}}
  const P={get floor(){return B().floor()},get W(){return B().W()},get H(){return B().H()},get C2(){return B().cellM2()}};
  function color(id){return B().roomDef(id,P.floor)?.color||'#cbd5e1'}
  function draw(cv,st,big){const s=big?Math.max(4,Math.min(14,Math.floor(900/P.W))):Math.max(2,Math.floor(170/P.W));cv.width=P.W*s;cv.height=P.H*s;const c=cv.getContext('2d');c.fillStyle='#f8fafc';c.fillRect(0,0,cv.width,cv.height);
    for(let i=0;i<P.W*P.H;i++){const id=st[i];if(!id||B().roomDef(id,P.floor)?.kind==='exteriorVoid')continue;c.fillStyle=color(id);c.fillRect((i%P.W)*s,((i/P.W)|0)*s,s,s)}
    c.strokeStyle='#1e293b';c.lineWidth=big?2:1;c.beginPath();for(let y=0;y<P.H;y++)for(let x=0;x<P.W;x++){const a=st[y*P.W+x];if(x<P.W-1&&a!==st[y*P.W+x+1]){c.moveTo((x+1)*s,y*s);c.lineTo((x+1)*s,(y+1)*s)}if(y<P.H-1&&a!==st[(y+1)*P.W+x]){c.moveTo(x*s,(y+1)*s);c.lineTo((x+1)*s,(y+1)*s)}}c.stroke();
    if(big){c.fillStyle='#0f172a';c.font='600 '+Math.max(10,s*1.6)+'px system-ui';c.textAlign='center';const cnt={};for(let i=0;i<P.W*P.H;i++){const id=st[i];if(!id)continue;const q=cnt[id]||(cnt[id]=[0,0,0]);q[0]+=i%P.W;q[1]+=(i/P.W)|0;q[2]++}
      for(const [id,q] of Object.entries(cnt)){const d=B().roomDef(id,P.floor);if(!d||d.kind==='exteriorVoid')continue;c.fillText(d.name||id,(q[0]/q[2]+.5)*s,(q[1]/q[2]+.5)*s);c.font='400 '+Math.max(9,s*1.3)+'px system-ui';c.fillText(fmt(q[2]*P.C2)+' m²',(q[0]/q[2]+.5)*s,(q[1]/q[2]+.5)*s+s*1.9);c.font='600 '+Math.max(10,s*1.6)+'px system-ui'}}}
  function close(){stopReq=true;if(box){box.remove();box=null}}
  function render(){if(!box)return;const pr=F.prepare(project(),P.floor,opt()),fd=box.querySelector('.fd');
    let h='<h2>'+esc(t('Dokończ układ'))+'</h2>';
    if(!pr.ok){fd.innerHTML=h+'<p class="sub">'+esc(t(pr.msg))+'</p><div class="row"><span></span><button id="fdClose">'+esc(t('Zamknij'))+'</button></div>';bind();return}
    h+='<p class="sub">'+esc(t('Kreator rozłoży w pustych kratkach pomieszczenia z listy, których jeszcze nie ma na rzucie – według warunków projektu. Twoje narysowane (✎) może lekko poprawić albo zostawić bez zmian. Drzwi i okna dobierzesz potem.'))+'</p>';
    h+='<div class="row" style="margin:0 0 10px"><span class="small">'+esc(t('Twoje narysowane pomieszczenia'))+'</span><span class="seg"><button data-adj="0" class="'+(adjust?'':'on')+'">'+esc(t('bez zmian'))+'</button><button data-adj="1" class="'+(adjust?'on':'')+'">'+esc(t('mogę lekko poprawić (±0,5 m, ~12% metrażu)'))+'</button></span></div>';
    h+='<div class="row" style="margin:0 0 10px"><span class="small">'+esc(t('Sposób układania'))+'</span><span class="seg"><button data-bld="tree" class="'+(builder==='tree'?'on':'')+'">'+esc(t('podziały (prostokąty)'))+'</button><button data-bld="grow" class="'+(builder==='grow'?'on':'')+'">'+esc(t('wzrost od punktów'))+'</button></span></div>';
    h+='<div class="chips">'+pr.missing.map(r=>'<span class="chip"><span class="sw" style="background:'+esc(r.color||'#ccc')+'"></span>'+(r.anchor?'✎ ':'')+esc(r.name)+(r.type==='hol'?'':' · ~'+fmt(r.target,0)+' m²')+'</span>').join('')+'</div>';
    if(pr.warn)h+='<p class="sub mid" style="font-weight:600">⚠ '+esc(pr.warn)+'</p>';
    h+='<div class="small" style="margin-bottom:6px">'+esc(t('Wolne miejsce'))+': '+fmt(pr.freeArea,1)+' m²'+(pr.lowArea>.01?' · '+esc(t('pod skosami poniżej 1,4 m'))+': '+fmt(pr.lowArea,1)+' m² ('+esc(t('nie liczy się do metrażu'))+')':'')+'</div>';
    if(busy){h+='<div class="bar"><i id="fdBar"></i></div><div class="row"><span id="fdInfo" class="small"></span><button id="fdStop">'+esc(t('Wystarczy – pokaż wyniki'))+'</button></div><div class="big"><canvas id="fdLive"></canvas></div>';fd.innerHTML=h;bind();return}
    if(res&&res.results.length){h+='<div class="vars">'+res.results.map((x,i)=>'<div class="var'+(i===sel?' on':'')+'" data-v="'+i+'"><canvas></canvas><div class="m"><b class="'+(x.fails?'mid':'good')+'">'+fmt(x.score)+' / 10</b><span class="small" title="'+esc(t('suma ścian wewnętrznych'))+'">▭ '+fmt(x.wall||0,0)+' m</span><span class="'+(x.fails?'bad':'good')+'">'+(x.hardN?(x.hardN-x.fails)+' / '+x.hardN:'✓')+'</span></div></div>').join('')+'</div>';
      if(sel>=0){const x=res.results[sel];h+='<div class="big"><canvas id="fdBig"></canvas></div>';
        const P0=Object.entries(x.parts||{}).filter(([,v])=>v>.05).sort((p,q)=>q[1]-p[1]);h+='<div class="small" style="margin:10px 0 4px;font-weight:700">'+esc(t('Za co ta propozycja traci punkty'))+'</div><div class="chips">'+(P0.length?P0.map(([k,v])=>'<span class="chip">'+esc(t(k))+' <b class="'+(v>10?'bad':'mid')+'">−'+fmt(v/6,1)+'</b></span>').join(''):'<span class="chip good">'+esc(t('nic – wszystko w porządku'))+'</span>')+'</div>';
        const bad=x.res.filter(r=>!r.ok),good=x.res.filter(r=>r.ok);h+='<ul class="rep">'+[...bad,...good].map(r=>'<li class="'+(r.ok?'good':r.severity==='hard'?'bad':'mid')+'">'+(r.ok?'✓ ':'✗ ')+esc(r.label)+(r.detail&&!r.ok?' <span class="small">('+esc(r.detail)+')</span>':'')+'</li>').join('')+(x.notes||[]).map(n=>'<li class="mid">• '+esc(n)+'</li>').join('')+'</ul>';
        h+='<p class="small">'+esc(t('Zasady o drzwiach i oknach sprawdzamy jako wspólną ścianę / ścianę zewnętrzną – same otwory wstawisz potem.'))+'</p>'}}
    else if(res)h+='<p class="sub bad">'+esc(t('Nie udało się rozłożyć – za mało wolnego miejsca?'))+'</p>';
    h+='<div class="row"><div><span class="small">'+esc(t('Czas szukania'))+' </span><span class="seg">'+[[15000,'15 s'],[30000,'30 s'],[60000,'1 min'],[120000,'2 min'],[300000,'5 min']].map(([v,l])=>'<button data-tm="'+v+'" class="'+(tm===v?'on':'')+'">'+l+'</button>').join('')+'</span></div><div style="display:flex;gap:8px;flex-wrap:wrap">'+
      '<button id="fdClose">'+esc(t('Zamknij'))+'</button>'+(sel>=0?'<button id="fdRef">✦ '+esc(t('Dopracuj ten układ'))+'</button><button id="fdApply" class="pri">'+esc(t('Wstaw do projektu'))+'</button>':'')+'<button id="fdGo" class="'+(sel>=0?'':'pri')+'">'+esc(res?t('↻ Inne układy'):t('Rozłóż pomieszczenia'))+'</button></div></div>';
    fd.innerHTML=h;bind();
    if(res)box.querySelectorAll('.var').forEach((el,i)=>draw(el.querySelector('canvas'),res.results[i].state,false));
    if(sel>=0)draw(box.querySelector('#fdBig'),res.results[sel].state,true)}
  function bind(){const q=id=>box.querySelector('#'+id);
    q('fdClose')&&(q('fdClose').onclick=close);q('fdStop')&&(q('fdStop').onclick=()=>{stopReq=true});
    q('fdGo')&&(q('fdGo').onclick=()=>run(null));q('fdRef')&&(q('fdRef').onclick=()=>run(res.results[sel].g));
    q('fdApply')&&(q('fdApply').onclick=apply);
    box.querySelectorAll('[data-tm]').forEach(b=>b.onclick=()=>{tm=+b.dataset.tm;render()});
    box.querySelectorAll('[data-bld]').forEach(b=>b.onclick=()=>{builder=b.dataset.bld;try{localStorage.setItem('houser:fill:builder',builder)}catch(_){}res=null;sel=-1;render()});
    box.querySelectorAll('[data-adj]').forEach(b=>b.onclick=()=>{adjust=b.dataset.adj==='1';try{localStorage.setItem('houser:fill:adjust',adjust?'1':'0')}catch(_){}res=null;sel=-1;render()});
    box.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{sel=+b.dataset.v;render()})}
  async function run(from){busy=true;stopReq=false;render();const p=project(),T0=Date.now();
    const r=await F.search(p,P.floor,{...opt(),timeMs:tm,from,stop:()=>stopReq,onProgress:i=>{if(!box)return;const b=box.querySelector('#fdBar');if(b)b.style.width=Math.min(100,i.t/i.tm*100)+'%';const inf=box.querySelector('#fdInfo');if(inf)inf.textContent=t('Sprawdzone układy')+': '+i.evals.toLocaleString()+' · '+t('próby')+': '+i.tries+' · '+Math.round(i.t/1000)+' s';
      const cv=box.querySelector('#fdLive');if(cv&&i.bestState)draw(cv,i.bestState,true)}});
    busy=false;res=r;sel=r.results.length?0:-1;render()}
  function apply(){const x=res.results[sel];if(!x)return;B().pushHistory();const old=B().state(P.floor),nw=x.state,ops=B().openings(P.floor);
    const changed=new Set();for(let i=0;i<P.W*P.H;i++)if(old[i]!==nw[i])changed.add(i);
    // drzwi i okna przy zmienionych kratkach – do usunięcia (stary układ)
    for(const k of Object.keys(ops)){const m=/^([vh]):(\d+):(\d+)$/.exec(k);if(!m)continue;const x0=+m[2],y0=+m[3],a=m[1]==='v'?[y0*P.W+x0-1,y0*P.W+x0]:[(y0-1)*P.W+x0,y0*P.W+x0];if(a.some(i=>changed.has(i)))delete ops[k]}
    B().setState(P.floor,nw.slice());close();B().renderAll()}
  function open(){if(!F){alert('Brak silnika układania.');return}if(!document.getElementById('fillCss')){const s=document.createElement('style');s.id='fillCss';s.textContent=css;document.head.appendChild(s)}
    res=null;sel=-1;close();box=document.createElement('div');box.id='fillDlg';box.innerHTML='<div class="fd"></div>';box.addEventListener('click',e=>{if(e.target===box&&!busy)close()});document.body.appendChild(box);stopReq=false;render()}
  window.HouserFillUI={open,css,draw:(cv,st,big)=>draw(cv,st,big)};
})();
