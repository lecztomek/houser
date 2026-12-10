// „✦ Drzwi i okna” w Układzie pomieszczeń: okno z postępem i wariantami; silnik – open-engine.js (HouserOpen).
// Wygląd i rysowanie rzutu – wspólne z „Dokończ układ” (HouserFillUI.css / draw).
(function(){
  const B=()=>window.__houserPlan,F=window.HouserOpen,t=s=>(window.HouserI18n&&HouserI18n.t)?HouserI18n.t(s):s;
  let box=null,busy=false,stopReq=false,res=null,sel=-1,tm=10000,keep=false;
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmt=(v,d=1)=>Number(v).toFixed(d).replace('.',',');
  const COL={door:'#111827',opening:'#16a34a',window:'#2563eb',hst:'#0891b2'};
  function project(){return B().payload()}
  // rzut z pokojami (jak w Dokończ układ) + otwory: drzwi czarne, przejścia zielone przerywane, okna niebieskie, HST grube
  function draw(cv,O,big){const b=B(),f=b.floor(),W=b.W(),H=b.H(),st=b.state(f);window.HouserFillUI.draw(cv,st,big);const s=cv.width/W,c=cv.getContext('2d');
    for(const [k,ty] of Object.entries(O||{})){const m=/^([vh]):(\d+):(\d+)$/.exec(k);if(!m)continue;const x=+m[2],y=+m[3];c.strokeStyle=COL[ty]||'#000';c.lineWidth=Math.max(2,s*(ty==='hst'?.9:.7));c.lineCap='butt';c.setLineDash(ty==='opening'?[4,3]:[]);c.beginPath();
      if(m[1]==='v'){c.moveTo(x*s,y*s);c.lineTo(x*s,(y+1)*s)}else{c.moveTo(x*s,y*s);c.lineTo((x+1)*s,y*s)}c.stroke()}c.setLineDash([])}
  function close(){stopReq=true;if(box){box.remove();box=null}}
  function render(){if(!box)return;const b=B(),pr=F.prepare(project(),b.floor()),fd=box.querySelector('.fd');
    let h='<h2>'+esc(t('Drzwi i okna'))+'</h2>';
    if(!pr.ok){fd.innerHTML=h+'<p class="sub">'+esc(t(pr.msg))+'</p><div class="row"><span></span><button id="opClose">'+esc(t('Zamknij'))+'</button></div>';bind();return}
    h+='<p class="sub">'+esc(t('Kreator wstawi drzwi (zgodnie z regułami połączeń i tak, żeby do każdego pomieszczenia dało się dojść), drzwi wejściowe i bramę garażu, a okna – min. 1/8 podłogi w pokojach, od stron słonecznych, z regułami okien i nasłonecznienia z Warunków.'))+'</p>';
    h+='<div class="row" style="margin:0 0 10px"><span class="small">'+esc(t('Istniejące drzwi i okna na tym piętrze'))+'</span><span class="seg"><button data-keep="0" class="'+(keep?'':'on')+'">'+esc(t('zastąp'))+'</button><button data-keep="1" class="'+(keep?'on':'')+'">'+esc(t('zostaw i dołóż brakujące'))+'</button></span></div>';
    h+='<div class="small" style="margin-bottom:6px">'+esc(t('Pomieszczenia'))+': '+pr.rooms+' · '+esc(t('reguły drzwi i okien'))+': '+pr.rules+'</div>';
    if(busy){h+='<div class="bar"><i id="opBar"></i></div><div class="row"><span id="opInfo" class="small"></span><button id="opStop">'+esc(t('Wystarczy – pokaż wyniki'))+'</button></div>';fd.innerHTML=h;bind();return}
    if(res&&res.results.length){h+='<div class="vars">'+res.results.map((x,i)=>'<div class="var'+(i===sel?' on':'')+'" data-v="'+i+'"><canvas></canvas><div class="m"><b class="'+(x.fails?'mid':'good')+'">'+fmt(x.score)+' / 10</b><span class="small">🪟 '+fmt(x.win,1)+' m · 🚪 '+x.doors+'</span><span class="'+(x.fails?'bad':'good')+'">'+(x.hardN?(x.hardN-x.fails)+' / '+x.hardN:'✓')+'</span></div></div>').join('')+'</div>';
      if(sel>=0){const x=res.results[sel];h+='<div class="big"><canvas id="opBig"></canvas></div>';
        const P0=Object.entries(x.parts||{}).filter(([,v])=>v>.05).sort((p,q)=>q[1]-p[1]);h+='<div class="small" style="margin:10px 0 4px;font-weight:700">'+esc(t('Za co ta propozycja traci punkty'))+'</div><div class="chips">'+(P0.length?P0.map(([k,v])=>'<span class="chip">'+esc(t(k))+' <b class="'+(v>10?'bad':'mid')+'">−'+fmt(v/5,1)+'</b></span>').join(''):'<span class="chip good">'+esc(t('nic – wszystko w porządku'))+'</span>')+'</div>';
        h+='<ul class="rep">'+[...x.res.filter(r=>!r.ok),...x.res.filter(r=>r.ok)].map(r=>'<li class="'+(r.ok?'good':r.severity==='hard'?'bad':'mid')+'">'+(r.ok?'✓ ':'✗ ')+esc(r.label)+(r.detail&&!r.ok?' <span class="small">('+esc(r.detail)+')</span>':'')+'</li>').join('')+(x.notes||[]).map(n=>'<li class="mid">• '+esc(n)+'</li>').join('')+'</ul>';
        h+='<p class="small">'+esc(t('Kolory: czarne – drzwi, zielone przerywane – przejście, niebieskie – okno, turkusowe grube – przeszklenie HST.'))+'</p>'}}
    else if(res)h+='<p class="sub bad">'+esc(t('Nie udało się wstawić otworów.'))+'</p>';
    h+='<div class="row"><div><span class="small">'+esc(t('Czas szukania'))+' </span><span class="seg">'+[[5000,'5 s'],[10000,'10 s'],[30000,'30 s'],[60000,'1 min']].map(([v,l])=>'<button data-tm="'+v+'" class="'+(tm===v?'on':'')+'">'+l+'</button>').join('')+'</span></div><div style="display:flex;gap:8px;flex-wrap:wrap">'+
      '<button id="opClose">'+esc(t('Zamknij'))+'</button>'+(sel>=0?'<button id="opApply" class="pri">'+esc(t('Wstaw do projektu'))+'</button>':'')+'<button id="opGo" class="'+(sel>=0?'':'pri')+'">'+esc(res?t('↻ Inne warianty'):t('Wstaw drzwi i okna'))+'</button></div></div>';
    fd.innerHTML=h;bind();
    if(res)box.querySelectorAll('.var').forEach((el,i)=>draw(el.querySelector('canvas'),res.results[i].openings,false));
    if(sel>=0)draw(box.querySelector('#opBig'),res.results[sel].openings,true)}
  function bind(){const q=id=>box.querySelector('#'+id);
    q('opClose')&&(q('opClose').onclick=close);q('opStop')&&(q('opStop').onclick=()=>{stopReq=true});q('opGo')&&(q('opGo').onclick=run);q('opApply')&&(q('opApply').onclick=apply);
    box.querySelectorAll('[data-tm]').forEach(b=>b.onclick=()=>{tm=+b.dataset.tm;render()});
    box.querySelectorAll('[data-keep]').forEach(b=>b.onclick=()=>{keep=b.dataset.keep==='1';res=null;sel=-1;render()});
    box.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{sel=+b.dataset.v;render()})}
  async function run(){busy=true;stopReq=false;render();const r=await F.search(project(),B().floor(),{timeMs:tm,keep,stop:()=>stopReq,onProgress:i=>{if(!box)return;const b=box.querySelector('#opBar');if(b)b.style.width=Math.min(100,i.t/i.tm*100)+'%';const inf=box.querySelector('#opInfo');if(inf)inf.textContent=t('Sprawdzone warianty')+': '+i.evals.toLocaleString()+' · '+Math.round(i.t/1000)+' s'}});
    busy=false;res=r;sel=r.results&&r.results.length?0:-1;render()}
  function apply(){const x=res.results[sel];if(!x)return;const b=B();b.pushHistory();b.setOpenings(b.floor(),x.openings,x.variants,keep);close();b.renderAll()}
  function open(){if(!F||!window.HouserFillUI){alert('Brak silnika drzwi i okien.');return}if(!document.getElementById('fillCss')){const s=document.createElement('style');s.id='fillCss';s.textContent=window.HouserFillUI.css;document.head.appendChild(s)}
    res=null;sel=-1;close();box=document.createElement('div');box.id='fillDlg';box.innerHTML='<div class="fd"></div>';box.addEventListener('click',e=>{if(e.target===box&&!busy)close()});document.body.appendChild(box);stopReq=false;render()}
  window.HouserOpenUI={open};
})();
