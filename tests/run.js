// Testy obliczeń Housera: node tests/run.js   (po świadomej zmianie wyników: node tests/run.js --update)
// 1) każdy dom z examples/ – wszystkie liczby muszą być liczbami (bez NaN) i w rozsądnych granicach,
// 2) zależności, które muszą zachodzić (np. rekuperacja < wywiewna w stratach ciepła),
// 3) zapisane wyniki (tests/expected.json) – zmiana o więcej niż tolerancja = błąd do sprawdzenia.
const fs=require('fs'),path=require('path');const {load,ROOT}=require('./load.js');
const W=load(),UPDATE=process.argv.includes('--update');
let fails=0,passes=0;const ok=(cond,msg)=>{if(cond)passes++;else{fails++;console.log('  ✗ '+msg)}};
const fin=v=>typeof v==='number'&&Number.isFinite(v);
const clone=o=>JSON.parse(JSON.stringify(o));
const examples=fs.readdirSync(path.join(ROOT,'examples')).filter(f=>f.endsWith('.json')&&f!=='index.json'&&!f.startsWith('definicja'));
const snap={};
const PENDING=[]; // sprawdzenia asynchroniczne (np. szukanie z limitem czasu) – podsumowanie czeka na nie

// ---------- 1) każdy dom: liczby i granice
for(const f of examples){const p=JSON.parse(fs.readFileSync(path.join(ROOT,'examples',f),'utf8'));console.log('• '+f);
  {const d=p.definitionSnapshot||{};ok(Array.isArray(d.openingTypes)&&d.openingTypes.length&&d.validationLevels&&d.floors,f+': definicja kompletna (Układ pomieszczeń ją wczyta)')}
  const q=W.HouserQuantities.compute(p);ok(q.usableTotal>20&&q.usableTotal<600,f+': powierzchnia użytkowa '+q.usableTotal);
  ok(Math.abs(q.rooms.reduce((a,r)=>a+r.usable,0)-q.usableTotal)<.5,f+': suma pokoi = powierzchnia użytkowa');
  ok(q.runs.filter(r=>r.ext&&(r.base==='window'||r.base==='hst')).every(r=>r.price&&fin(r.price.win)),f+': każde okno zewnętrzne ma cenę');
  const E=W.HouserEnergy.compute(p);ok(fin(E.Qh)&&E.Qh>0,f+': Qh '+E.Qh);ok(E.EU>10&&E.EU<300,f+': EU '+E.EU);ok(E.load>1&&E.load<30,f+': moc '+E.load);
  ok(E.rows.every(r=>fin(r.H)),f+': straty przegród');ok(fin(E.Qsol)&&E.Qsol>=0,f+': zyski od słońca '+E.Qsol);ok(fin(E.Qw)&&E.Qw>0,f+': ciepła woda');
  const C=W.HouserCost.compute(p);ok(fin(C.total)&&C.total>0,f+': koszt '+C.total);ok(C.rows.every(r=>fin(r.value)&&r.value>=0),f+': pozycje wyceny '+C.rows.filter(r=>!fin(r.value)).map(r=>r.id));
  ok(C.total/q.usableTotal>2500&&C.total/q.usableTotal<15000,f+': zł/m² '+Math.round(C.total/q.usableTotal));
  const HS=W.HouserHeatSys.evaluate(p);ok(fin(HS.year)&&HS.year>0,f+': rachunki '+HS.year);ok(fin(HS.invest),f+': inwestycja w ogrzewanie');
  {const Hc=W.HouserHeating.compare(p,{});ok(Hc.list.every(m=>fin(m.invest)&&fin(m.year)&&fin(m.fit)),f+': porównanie źródeł ciepła');
   const fa=W.HouserHeatSys.evaluate({...p,heatingSystem:{main:'fireplace_air',extra:'hp_air'}});ok(fin(fa.year)&&fa.year>0&&fa.loops===0&&fa.sys.extra==='none'&&fa.dhwSrc==='el',f+': kominek powietrzny bez instalacji wodnej');
   const hs=W.HouserHeatSys.evaluate({...p,heatingSystem:{main:'hp_air',extra:'stove'}});ok(fin(hs.year)&&hs.sys.extra==='stove'&&hs.share>0&&hs.cost.some(x=>/Koza/.test(x.name)),f+': pompa ciepła + koza');
   ok(fa.elShare>=.1&&fa.elShare<1&&fa.cost.some(x=>/DGP/.test(x.name)),f+': kominek powietrzny – DGP i udział prądu '+fa.elShare)}
  {const V=W.HouserPV.compute(p);ok(fin(V.kWp)&&fin(V.prod)&&fin(V.savings)&&fin(V.priceFactor)&&V.priceFactor>0&&V.priceFactor<=1&&V.cons.total>1500&&V.cons.total<20000,f+': fotowoltaika '+[V.kWp,V.prod,V.cons.total].map(Math.round));
   ok(V.monthly.length===12&&V.monthly.every(m=>fin(m.prod)&&fin(m.self)&&m.self<=m.prod+1e-6&&m.self<=m.cons+1e-6),f+': fotowoltaika – miesiące');
   if(V.kWp>0){const b=W.HouserPV.compute(p,{battery:10});ok(b.self>=V.self,f+': magazyn zwiększa autokonsumpcję')}
   const on={...p,pvSettings:{enabled:true}},h0=W.HouserHeatSys.evaluate({...p,pvSettings:{...(p.pvSettings||{}),enabled:false},heatingSystem:{main:'hp_air'}}),h1=W.HouserHeatSys.evaluate({...on,heatingSystem:{main:'hp_air'}});
   ok(V.kWp===0||h1.fuel<h0.fuel,f+': z fotowoltaiką pompa ciepła tańsza '+[Math.round(h0.fuel),Math.round(h1.fuel)])}
  {const K=W.HouserStructure.evaluate(p);ok(fin(K.score)&&K.score>=0&&K.score<=10&&fin(K.cost.total)&&K.cost.total>=0&&fin(K.rafter),f+': konstrukcja '+[K.score,Math.round(K.cost.total)]);
   ok(!K.hasUp||K.regions.every(r=>r.max>W.HouserStructure.LIM.slab)&&(K.regions.length?K.maxSpan>W.HouserStructure.LIM.slab:true),f+': konstrukcja – podciąg tylko przy rozpiętości > 6 m');
   ok(K.cost.total===0||W.HouserCost.compute(p).rows.some(r=>r.id==='structExtra'&&r.value>0),f+': wzmocnienia konstrukcji w Wycenie')}
  {const L=W.HouserElectric.evaluate(p);ok(L.points>10&&L.lights>3&&L.circuits>5&&fin(L.cost.total)&&L.cost.total>5000&&fin(L.peak)&&L.peak>3&&L.peak<60,f+': elektryka '+[L.points,L.lights,L.circuits,Math.round(L.cost.total),L.peak]);
   const L0=W.HouserElectric.evaluate(p,{ev:false}),L2=W.HouserElectric.evaluate(p,{ev:true});ok(L2.peak>=L0.peak&&L2.cost.total>L0.cost.total,f+': ładowarka auta podnosi moc i koszt');
   ok(W.HouserCost.compute(p).rows.some(r=>r.id==='elec'&&Math.abs(r.value-L.cost.total)<L.cost.total*.6),f+': elektryka w Wycenie')}
  const M=W.HouserHVAC.methods(p,p.hvacSettings);{const g=k=>M.list.find(m=>m.k===k);ok(M.list.length===5&&g('mvhr').yearly<=g('decentral').yearly&&g('decentral').yearly<g('exhaust').yearly&&g('exhaust').yearly<=g('grav').yearly&&g('hybrid').yearly===g('grav').yearly,f+': wentylacja – kolejność strat ciepła');
   ok(['decentral','hybrid'].every(v=>fin(W.HouserEnergy.compute({...p,energySettings:{...(p.energySettings||{}),vent:v}}).Qh)),f+': Energia z nowymi rodzajami wentylacji');
   ok(W.HouserHVAC.methods({...p,energySettings:{...(p.energySettings||{}),vent:'decentral'}},p.hvacSettings).chosen?.k==='decentral',f+': wybór rekuperatorów ściennych')}
for(const m of M.list){ok(fin(m.invest)&&fin(m.total)&&fin(m.score)&&fin(m.fan),f+': wentylacja '+m.k+' '+JSON.stringify([m.invest,m.fan,m.total,m.score]))}
  const S=W.HouserSolar.compute(p);ok(fin(S.house.season)&&S.house.season>=0,f+': słońce w sezonie');
  const L=W.HouserLooks.evaluate(p);ok(L.score==null||(fin(L.score)&&L.score>=0&&L.score<=10),f+': wygląd '+L.score);
  const A=W.HouserAdvice.collect(p);ok(fin(A.overall)&&A.overall>0&&A.overall<=10,f+': ocena ogólna '+A.overall);
  for(const m of A.mods)ok(m.score==null||(fin(m.score)&&m.score>=0&&m.score<=10),f+': ocena modułu '+m.name+' '+m.score);
  const B=W.HouserSavings.measure(W.HouserSavings.prep(p));for(const ch of W.HouserSavings.CHANGES){const v=W.HouserSavings.variant(p,ch);if(!v)continue;const R=W.HouserSavings.measure(v);ok(fin(R.cost)&&fin(R.score),f+': oszczędność '+ch.id)}
  snap[f]={overall:+A.overall.toFixed(2),cost:Math.round(C.total),Qh:Math.round(E.Qh),bills:Math.round(HS.year),area:+q.usableTotal.toFixed(2),mods:Object.fromEntries(A.mods.map(m=>[m.name,m.score==null?null:+m.score.toFixed(2)]))}}

// ---------- 2) zależności
console.log('• zależności');
const base=JSON.parse(fs.readFileSync(path.join(ROOT,'examples','uklad-domu-v7.json'),'utf8'));
{const v=k=>{const p=clone(base);p.energySettings={...(p.energySettings||{}),vent:k};return W.HouserEnergy.compute(p).Qh};ok(v('mech')<v('exhaust')&&v('exhaust')<v('grav'),'straty: rekuperacja < wywiewna < grawitacyjna');
 const M=W.HouserHVAC.methods(base,{}),i=Object.fromEntries(M.list.map(m=>[m.k,m.invest]));ok(i.grav<i.exhaust&&i.exhaust<i.mvhr,'koszt wentylacji: grawitacyjna < wywiewna < rekuperacja '+JSON.stringify(i));}
{const e=t=>{const p=clone(base);W.HouserEnvelope.apply(p,{...W.HouserEnvelope.DEF,insT:t});return W.HouserEnergy.compute(p)};const a=e(10),b=e(25);ok(b.s.U.wall<a.s.U.wall&&b.Qh<a.Qh,'grubsze ocieplenie = niższe U i zapotrzebowanie');}
{const O=W.HouserOpenings,info=t=>O.resolve({openingVariants:{ground:{k:{variant:t}}}},'ground','k','window');
 ok(O.price(null,info('sloped'),2,'window').win>O.price(null,info('standard'),2,'window').win*1.5,'okno ścięte droższe o ponad 50%');ok(O.price(null,info('standard'),.2,'window').win===O.PRICE.minWin,'najmniejsze okno kosztuje minimum');
 const m={slope:'manual',angle:30,rise:'left',sill:.5,height:2};ok(O.slopedTop(m,0,2)>O.slopedTop(m,2,2),'skos „wyżej z lewej” – lewa krawędź wyżej');ok(O.slopedTop({...m,rise:'right'},2,2)>O.slopedTop({...m,rise:'right'},0,2),'skos „wyżej z prawej” – prawa krawędź wyżej');}
{const p=clone(base),s0=W.HouserSolar.compute(p).house.season;p.outdoorStructures=[];const s1=W.HouserSolar.compute(p).house.season;ok(s1>=s0,'zadaszony taras nie zwiększa zysków od słońca');
 const b=clone(base);for(const f of Object.keys(b.openings||{}))for(const [k,t] of Object.entries(b.openings[f]))if(t==='window'||t==='hst'){b.openingVariants=b.openingVariants||{};b.openingVariants[f]=b.openingVariants[f]||{};b.openingVariants[f][k]={...(b.openingVariants[f][k]||{}),blind:'external'}}
 const so=W.HouserSolar.compute(b).house.season;ok(Math.abs(so-W.HouserSolar.compute(base).house.season)<1,'rolety nie zmieniają zysków zimą (podniesione w sezonie grzewczym)');}
{const p=clone(base),q0=W.HouserQuantities.compute(p),d=q0.runs.find(r=>r.base==='door'&&!r.ext&&r.keys.length>=2);
 if(d){p.openingVariants=p.openingVariants||{};p.openingVariants[d.f]=p.openingVariants[d.f]||{};p.openingVariants[d.f][d.keys[0]]={variant:'sliding'};p.openingVariants[d.f][d.keys[1]]={variant:'single'};
  const q1=W.HouserQuantities.compute(p);ok(q1.runs.some(r=>r.base==='door'&&r.keys.includes(d.keys[0])&&r.keys.includes(d.keys[1])),'drzwi z kratkami o różnym ustawieniu to nadal jedne drzwi')}}
{const r=W.HouserDaily.rolesOf('Łazienka/Pralnia');ok(r.has('bath')&&r.has('laundry'),'„Łazienka/Pralnia” to łazienka i pralnia '+[...r]);}
{const sj=JSON.parse(fs.readFileSync(path.join(ROOT,'examples','stodola-jasna.json'),'utf8')),D=W.HouserDaily.evaluate(sj),noc=(D.scenarios||[]).find(x=>x.id==='noc');
 ok(noc&&noc.legs.length>=3&&noc.legs.every(l=>l.r&&l.r.floors===0),'Codzienność noc: z każdej sypialni do łazienki na tej samej kondygnacji '+JSON.stringify(noc?.legs.map(l=>[l.from,l.to,l.r?.floors])));}
// Codzienność – dom dla domowników: bez łazienki na piętrze z sypialniami ocena łazienek i nocy mocno spada
{const z=JSON.parse(fs.readFileSync(path.join(ROOT,'examples','zefir-2.json'),'utf8')),z1=JSON.parse(JSON.stringify(z).replace(/"Łazienka piętro"/g,'"Schowek piętro"'));
 const D=p=>W.HouserDaily.evaluate(p),da=D(z),db=D(z1),g=(d,id)=>d.house.groups.find(x=>x.id===id),a=g(da,'lazienki'),b=g(db,'lazienki'),na=da.scenarios.find(x=>x.id==='noc'),nb=db.scenarios.find(x=>x.id==='noc');
 ok(a&&b&&fin(a.score)&&a.score>=8&&b.score<=a.score-4,'Codzienność łazienki: brak łazienki przy sypialniach = duży minus '+[a?.score,b?.score]);
 ok(nb.score<=na.score-4,'Codzienność noc: łazienka tylko na parterze = duży minus '+[na.score,nb.score]);
 ok(a.table&&a.table.length>=5&&a.table.every(t=>t.to&&fin(t.dist)),'Codzienność łazienki: najbliższa łazienka z każdego pokoju');
 ok(da.house.groups.length===5&&da.house.groups.every(x=>fin(x.score)&&x.score>=0&&x.score<=10)&&fin(da.overall),'Codzienność: dom dla domowników – 5 grup z oceną');
 const z2=JSON.parse(JSON.stringify(z));z2.energySettings={...(z2.energySettings||{}),persons:8};ok(g(D(z2),'sypialnie').score<g(da,'sypialnie').score,'Codzienność: więcej domowników niż pokoi = minus w sypialniach');}
// drzwi na dwóch kratkach, ustawienia tylko na jednej – obie kratki to te same drzwi (Zewnątrz 3D rysował dwoje po 0,5 m)
{const pr={openings:{ground:{'h:7:22':'door','h:8:22':'door'}},openingVariants:{ground:{'h:7:22':{variant:'entrance',sill:0,height:2.3}}}};const O=W.HouserOpenings,a=O.resolve(pr,'ground','h:8:22','door'),e=O.runExtent(pr,'ground','h:8:22');
 ok(a.variant==='entrance'&&e.from===7&&e.to===8,'drzwi na dwóch kratkach – wspólne ustawienia i jeden otwór');}
// konstrukcja: podciąg i słup skracają rozpiętość, płyty kanałowe przenoszą większą, belka bez oparcia = uwaga
{const z=JSON.parse(fs.readFileSync(path.join(ROOT,'examples','dom-z-poddaszem.json'),'utf8'));z.structure={...(z.structure||{}),beams:[],columns:[],slab:'std'};const S=W.HouserStructure,K0=S.evaluate(z),P=S.propose(z);
 ok(K0.regions.length>0&&P.variants.length>=2&&P.variants.some(v=>v.left===0&&v.patch.beams),'konstrukcja – propozycje rozwiązania stropu '+P.variants.map(v=>v.name));
 const vb=P.variants.find(v=>v.patch.beams),K1=S.evaluate({...z,structure:{...(z.structure||{}),...vb.patch}});
 ok(K1.maxSpan<K0.maxSpan&&K1.regions.length===0&&K1.beamInfo.every(b=>b.ok),'konstrukcja – podciąg z propozycji zbija rozpiętość '+[K0.maxSpan,K1.maxSpan]);
 const K2=S.evaluate({...z,structure:{...(z.structure||{}),slab:'hollow'}});ok(K2.loads.limRef===10&&K2.slabLim>K0.slabLim&&K2.regions.length<=K0.regions.length&&K2.cost.items.some(x=>/kanałowe/.test(x.name)),'konstrukcja – płyty kanałowe');
 const b0=vb.patch.beams[vb.patch.beams.length-1],K3=S.evaluate({...z,structure:{...(z.structure||{}),beams:[{...b0,to:b0.to-3}],columns:[]}});ok(K3.beamInfo[0]&&!K3.beamInfo[0].ends&&K3.issues.some(i=>i.kind==='beam'),'konstrukcja – podciąg bez oparcia na końcu');}
// konstrukcja – obciążenia: lekkie ścianki = dłuższa dopuszczalna rozpiętość; lekkie ściany parteru nie podpierają stropu; przekroje i fundamenty
{const z=JSON.parse(fs.readFileSync(path.join(ROOT,'examples','zefir-2.json'),'utf8')),S=W.HouserStructure,wS=st=>({...z,structure:{...(z.structure||{}),...st}});
 const a=S.evaluate(wS({partUp:'light'})),b=S.evaluate(wS({partUp:'masonry18'})),c=S.evaluate(wS({partLo:'light'})),d=S.evaluate(z);
 ok(a.slabLim>b.slabLim&&a.loads.qd<b.loads.qd,'konstrukcja – cięższe ścianki = krótsza rozpiętość '+[a.slabLim,b.slabLim]);
 ok(c.maxSpan>=d.maxSpan&&c.maxSpan>d.maxSpan-.01,'konstrukcja – lekkie ściany parteru nie podpierają stropu '+[d.maxSpan,c.maxSpan]);
 ok(d.wallsRows.length>=2&&d.wallsRows.every(w=>fin(w.nk)&&w.nk>5&&w.nk<300&&w.foot>=.5&&w.foot<2),'konstrukcja – ściany i ławy '+d.wallsRows.map(w=>Math.round(w.nk)));
 const s1=S.evaluate(wS({soil:'weak'})),s2=S.evaluate(wS({soil:'good'}));ok(Math.max(...s1.wallsRows.map(w=>w.foot))>=Math.max(...s2.wallsRows.map(w=>w.foot)),'konstrukcja – słaby grunt = szersza ława');
 const v=S.propose(z).variants.find(v=>v.patch.beams);if(v){const e=S.evaluate(wS(v.patch));ok(e.beamInfo.every(B=>fin(B.M)&&B.M>0&&B.heb>=100&&/cm/.test(B.section)),'konstrukcja – przekroje podciągów');ok(e.colInfo.every(C=>fin(C.Nd)&&C.foot>=.6),'konstrukcja – słupy i stopy')}
 ok(fin(d.weight)&&d.weight/9.81>50&&d.weight/9.81<800,'konstrukcja – ciężar domu '+Math.round(d.weight/9.81)+' t');}
// fotowoltaika: połać na południe daje więcej niż na północ
{const o=W.HouserPV.orientK;ok(o(35,0)>o(35,90)&&o(35,90)>o(35,180)&&Math.abs(o(35,0)-1)<.01,'fotowoltaika – kierunki połaci');}
// okno balkonowe (do podłogi) = drzwi balkonowe: przejście na balkon w Codzienności i w Balkonach
{const z=JSON.parse(fs.readFileSync(path.join(ROOT,'examples','zefir-2.json'),'utf8'));const up=Object.keys(z.state).find(f=>f!=='ground')||'upper';
 const pr={...z,openings:{...z.openings,[up]:{...(z.openings?.[up]||{}),'h:0:0':'window'}},openingVariants:{...(z.openingVariants||{}),[up]:{...(z.openingVariants?.[up]||{}),'h:0:0':{variant:'balcony',sill:0,height:2.2}}}};
 ok(W.HouserOpenings.walkable(pr,up,'h:0:0')&&!W.HouserOpenings.walkable({...pr,openingVariants:{}},up,'h:0:0'),'okno balkonowe liczy się jak drzwi, zwykłe okno nie');}
// Codzienność – balkon bez drzwi liczy się jako miejsce do suszenia (z podpowiedzią o drzwiach)
{const sj=JSON.parse(fs.readFileSync(path.join(ROOT,'examples','stodola-jasna.json'),'utf8'));const pr=W.HouserDaily.evaluate(sj).scenarios.find(x=>x.id==='pranie');
 ok(pr&&fin(pr.score),'Codzienność pranie liczy się');}
{const R=W.HouserAdvice.collect(base),n=R.mods.filter(m=>m.score!=null).length;ok(n>=8,'Co poprawić: ocenia co najmniej 8 modułów ('+n+')');}

{const C=W.HouserComplete,p0=JSON.parse(JSON.stringify(base));for(const k of ['energySettings','heatingSystem','pvSettings','elecSettings','costSettings','hvacSettings','envelope','elevationSettings','confirmed'])delete p0[k];
 const c0=C.check(p0);ok(c0.missing>=8&&!c0.complete,'Kompletność: dom bez ustawień ma braki ('+c0.missing+')');
 const p1={...p0,confirmed:{energia:'x',wentylacja:'x'}},c1=C.check(p1);ok(c1.missing===c0.missing-2,'Kompletność: „Zatwierdź” zalicza decyzję');
 const p2={...p0,pvSettings:{enabled:false}};ok(C.check(p2).missing===c0.missing-1,'Kompletność: wybór „bez PV” to też decyzja');
 ok(c0.items.every(i=>i.assumed&&i.name),'Kompletność: każdy brak mówi, jakie założenie jest przyjęte');}

{const S=W.HouserStructure,C=W.HouserComplete,z=JSON.parse(fs.readFileSync(path.join(ROOT,'examples','dom-z-poddaszem.json'),'utf8'));
 z.structure={...z.structure,beams:[],columns:[],slab:'std'};const K=S.evaluate(z),c=C.check(z);
 ok(K.regions.length&&!K.cost.items.some(x=>/Podciąg do zaprojektowania/.test(x.name)),'nierozwiązany strop nie ma zgadywanego kosztu');
 ok(!c.complete&&c.items.some(i=>i.strict&&!i.done),'nierozwiązany strop = dom nieskończony');
 z.confirmed=Object.fromEntries(C.DECISIONS.map(d=>[d.mod,'x']));ok(!C.check(z).complete,'„Zatwierdź” nie odhacza nierozwiązanego stropu');}

{const S=W.HouserStructure,p=JSON.parse(fs.readFileSync(path.join(ROOT,'examples','stodola-jasna.json'),'utf8')),ev=sl=>S.evaluate({...p,structure:{...(p.structure||{}),slab:sl}});
 const a=ev('std'),b=ev('hollow'),U=a.util.filter(Boolean);
 ok(U.length>0&&U.every(x=>fin(x.u)&&x.u>=0&&fin(x.M)),'wytężenie stropu: liczby skończone dla każdej kratki');
 ok(a.maxUtil>1&&a.regions.length>0,'wytężenie: strop, który nie wyrabia, ma ponad 100% ('+Math.round(a.maxUtil*100)+'%)');
 ok(b.maxUtil<a.maxUtil&&b.maxUtil<=1,'wytężenie: płyty kanałowe mniej wytężone ('+Math.round(b.maxUtil*100)+'%)');
 const mid=U.reduce((m,x)=>x.u>m.u?x:m),sp=a.span.filter(Boolean),edge=sp.some(x=>Math.min(x.tx,x.ty)<.1);ok(edge&&mid.u>U.reduce((m,x)=>Math.min(m,x.u),9),'wytężenie: największe w przęśle, mniejsze przy ścianach');}

{const S=W.HouserStructure,p=JSON.parse(fs.readFileSync(path.join(ROOT,'examples','stodola-mini-2a-g2.json'),'utf8')),K=S.evaluate(p);
 ok(K.wide.some(o=>o.w>=5&&o.bases.includes('door')),'szerokie otwory: brama garażowa podzielona na skrzydła liczy się jako jeden otwór');
 // HST 2 m + przeszklenie stałe 1 m + okno 1 m w jednej ścianie = jeden otwór 4 m (każdy z osobna < 3 m)
 const q=JSON.parse(JSON.stringify(p));for(const k of Object.keys(q.openings.ground))if(k.startsWith('v:0:'))delete q.openings.ground[k];
 for(let y=14;y<=21;y++){const k='v:0:'+y;q.openings.ground[k]=y<18?'hst':'window';q.openingVariants.ground[k]=y<18?{variant:'hst',sill:0,height:2.35}:y<20?{variant:'balcony',sill:0,height:2.2}:{variant:'standard',sill:.9,height:1.4}}
 const K2=S.evaluate(q),o=K2.wide.find(x=>x.keys.includes('v:0:14'));ok(o&&o.w===4&&o.bases.length===2,'szerokie otwory: HST + drzwi balkonowe + okno obok siebie = jeden otwór 4 m');}

{const R=W.HouserPlumbing.evaluate(JSON.parse(fs.readFileSync(path.join(ROOT,'examples','zefir-2.json'),'utf8')),{}),own=R.points.filter(p=>p.f===R.up&&!p.stackOver&&p.drain==='riser');
 ok(own.length>0&&own.every(p=>p.riserCell&&R.risers.some(r=>r.own&&r.cell===p.riserCell)),'hydraulika: mokre na piętrze nie nad mokrym – własny pion (nie długa rura w stropie)');
 ok(R.cost.offsets===0||R.points.some(p=>p.drain==='slab'),'hydraulika: przesunięcia w stropie tylko dla krótkich odcinków');
 ok(own.every(p=>p.paFloor===R.lo&&fin(p.len)),'hydraulika: woda do własnego pionu idzie po parterze');}

{const S=W.HouserStairs,b=sp=>S.geometry({type:'L',risers:16,width:.9,tread:.27,turn:'left',rot:0,x:0,y:0,split:sp},.5,2.8).bbox,mid=b(),e=b(2),l=b(12);
 ok(Math.abs(mid.x1-mid.z1)<.01&&e.x1>l.x1&&e.z1<l.z1,'schody L: skręt po wybranym stopniu zmienia długości biegów (środek = równe)');
 ok(S.geometry({type:'U',risers:16,width:.9,tread:.27,turn:'left',rot:0,x:0,y:0,split:4},.5,2.8).steps.length===15&&S.splitOf({split:99},15)===13&&S.splitOf({split:0},15)===1,'schody: spocznik zawsze z min. 1 stopniem w każdym biegu');}

// ścianka szklana (salon | pokój w Stodole Jasnej): osobno w ilościach i wycenie, nienośna w konstrukcji, słabo tłumi w akustyce, nieprzechodnia
{const sj=JSON.parse(fs.readFileSync(path.join(ROOT,'examples','stodola-jasna.json'),'utf8')),g=JSON.parse(JSON.stringify(sj));for(let x=0;x<=6;x++)g.openings.ground['h:'+x+':13']='glass';
 const q0=W.HouserQuantities.compute(sj),q1=W.HouserQuantities.compute(g);
 ok(Math.abs(q1.glassLen.ground-3.5)<1e-6&&q1.partLen.ground<q0.partLen.ground-3.4&&q1.glassA>8,'ścianka szklana: liczona osobno od ścian działowych ('+q1.glassA.toFixed(1)+' m²)');
 const c0=W.HouserCost.compute(sj),c1=W.HouserCost.compute(g),r=c1.rows.find(x=>x.id==='glasswalls');
 ok(r&&r.value>0&&!c0.rows.some(x=>x.id==='glasswalls')&&c1.total>c0.total,'ścianka szklana: pozycja w wycenie tylko gdy jest');
 const K=W.HouserStructure.evaluate(g);ok(K.hWall('ground',3,13)==='glass'&&!K.supH(3,13),'ścianka szklana: nienośna (nie podpiera stropu)');

 // ściany narysowane w Układzie pomieszczeń: nośna w środku pokoju skraca rozpiętość stropu, działowa nie; 'none' usuwa ścianę; siatka 0,25 m je przelicza
 {const z=JSON.parse(fs.readFileSync(path.join(ROOT,'examples','zefir-2.json'),'utf8')),K0=W.HouserStructure.evaluate(z),Wd=K0.W;let bi=0;K0.span.forEach((v,i)=>{if(v&&v.s>(K0.span[bi]?.s||0))bi=i});
  const bx=bi%Wd,by=Math.floor(bi/Wd),rid=z.state.ground[bi],mk=t=>{const p2=JSON.parse(JSON.stringify(z));p2.walls={ground:{}};for(let y=0;y<K0.H;y++)if(z.state.ground[y*Wd+bx]===rid)p2.walls.ground['v:'+bx+':'+y]=t;return p2};
  const Kn=W.HouserStructure.evaluate(mk('n25')),Kp=W.HouserStructure.evaluate(mk('p12'));
  ok(Kn.span[bi].s<K0.span[bi].s-.3&&Math.abs(Kp.span[bi].s-K0.span[bi].s)<1e-9&&Kn.supV(bx,by)&&!Kp.supV(bx,by),'ściany: nośna w pokoju skraca rozpiętość stropu ('+K0.span[bi].s.toFixed(2)+' → '+Kn.span[bi].s.toFixed(2)+' m), działowa nie');
  const r=W.HouserGrid.refine(mk('n25'),2);ok(Object.keys(r.walls.ground).length===2*Object.keys(mk('n25').walls.ground).length,'ściany: przeliczane przy zagęszczaniu siatki');
  const g2=JSON.parse(JSON.stringify(sj)),K1=W.HouserStructure.evaluate(g2),ek=Object.keys(g2.openings.ground||{}).length;let key=null;for(let y=1;y<K1.H&&!key;y++)for(let x=0;x<K1.W;x++)if(K1.hWall('ground',x,y)==='int'){key='h:'+x+':'+y;break}
  g2.walls={ground:{[key]:'none'}};const [,kx,ky]=key.split(':').map(Number);ok(W.HouserStructure.evaluate(g2).hWall('ground',kx,ky)===null,'ściany: „brak ściany” usuwa ścianę między pomieszczeniami ('+key+')')}
 const A0=W.HouserAcoustics.evaluate(sj),A1=W.HouserAcoustics.evaluate(g),pk=A=>(A.quiet.find(x=>/pok/i.test(x.name))||{}).score;
 ok(pk(A1)!=null&&pk(A1)<=pk(A0),'ścianka szklana: gorsza akustyka niż ściana ('+pk(A0)+' → '+pk(A1)+')');
 ok(!W.HouserOpenings.walkable(g,'ground','h:3:13'),'ścianka szklana: nie da się przez nią przejść');}

{const O=W.HouserOpenings,pr={openings:{upper:{'h:4:0':'window','h:5:0':'window','h:6:0':'window'}},openingVariants:{upper:{'h:4:0':{variant:'standard',sill:.5,slope:'manual',angle:35,rise:'left'},'h:5:0':{variant:'standard',sill:.5,slope:'manual',angle:35,rise:'left'},'h:6:0':{variant:'standard',sill:.5}}}};
 const e=O.runExtent(pr,'upper','h:6:0');ok(e.from===4&&e.to===6,'okna: resztki ustawień skosu w zwykłym oknie nie dzielą okna');
 pr.openingVariants.upper['h:6:0']={variant:'sloped',sill:.3,height:2.4};pr.openingVariants.upper['h:4:0'].variant=pr.openingVariants.upper['h:5:0'].variant='sloped';
 ok(O.runExtent(pr,'upper','h:6:0').from===6,'okna: ścięte z innym skosem to osobne okna');}

// konstrukcja dachu: układ więźby, słupy i pustka na piętrze
{const RF=W.HouserRoof,ld=f=>JSON.parse(fs.readFileSync(path.join(ROOT,'examples',f),'utf8'));
 for(const f of examples){const p=ld(f),R=RF.evaluate(p);if(!R.ok)continue;ok(fin(R.score)&&R.score>=0&&R.score<=10&&fin(R.cost.total)&&R.members.every(m=>fin(m.len)&&m.n>=0),f+': konstrukcja dachu – liczby skończone ('+R.system+')')}
 const par=RF.evaluate(ld('dom-parterowy.json'));ok(par.system==='truss','konstrukcja dachu: dom bez poddasza – wiązary');
 const sj=ld('stodola-jasna.json'),R0=RF.evaluate(sj);ok(R0.geom.hasVoid&&R0.voidWalls.some(w=>w.kind==='gable'&&w.h>7)&&R0.issues.some(i=>i.type==='voidwall'),'konstrukcja dachu: szczyt przy pustce bez stropu – uwaga');
 const pu=JSON.parse(JSON.stringify(sj));pu.roofSettings={system:'purlin'};const R1=RF.evaluate(pu);
 ok(R1.posts.some(x=>x.status==='void'&&x.len>5)&&R1.issues.some(i=>i.type==='void'),'konstrukcja dachu: słup nad pustką schodzi na parter');
 const okAt=R1.postsAt.map(v=>v);pu.roofSettings.posts=[2.5,7.5];const R2=RF.evaluate(pu);ok(R2.postsAt.length===2&&R2.postsAt[0]===2.5,'konstrukcja dachu: słupy ustawione ręcznie');
 const rg=JSON.parse(JSON.stringify(sj));rg.roofSettings={system:'ridge',postSpan:6};const R3=RF.evaluate(rg);ok(R3.members.some(m=>/kalenic/i.test(m.name))&&R3.lines.length===1,'konstrukcja dachu: belka kalenicowa');
 ok(W.HouserCost.compute(pu).rows.some(r=>r.id==='roofExtra'&&r.value>0),'konstrukcja dachu: dopłaty w Wycenie');}

// garaż i działka: rodzaj garażu, miejsca, podjazd automatycznie, odległości od granic, Wycena
{const G=W.HouserGarage,SI=W.HouserSite,ld=f=>JSON.parse(fs.readFileSync(path.join(ROOT,'examples',f),'utf8'));
 for(const f of examples){const p=ld(f),g=G.evaluate(p),R=SI.evaluate(p);
   ok(fin(g.cost.total)&&g.cost.total>=0&&(g.score==null||g.score>=0&&g.score<=10),f+': garaż – liczby skończone ('+g.type+')');
   ok(fin(R.score)&&R.score>=0&&R.score<=10&&fin(R.pbc)&&R.pbc>0&&R.pbc<=100&&fin(R.cover)&&R.cover>0&&R.cover<100&&fin(R.cost.total)&&R.plot.area>=R.built,f+': działka – liczby skończone, rozsądne granice');
   ok(R.setbacks.every(b=>b.d>=b.need-1e-6),f+': działka domyślna – odległości od granic spełnione');
   const p2={...p,site:{...R.set,cells:SI.autoPaths(p)}},R2=SI.evaluate(p2);ok(R2.links.length&&R2.links.every(l=>l.ok)&&R2.spots>=2,f+': podjazd automatycznie łączy ulicę z garażem i wejściem, 2 miejsca postojowe');
   ok(R2.pbc<R.pbc&&R2.cost.site>R.cost.site,f+': nawierzchnie zmniejszają biologicznie czynną i kosztują')}
 const par=ld('dom-parterowy.json'),gp=G.evaluate(par);ok(gp.type==='house'&&gp.cars===1&&gp.issues.some(i=>/Brama/.test(i.text)),'garaż w domu: dom parterowy – 1 auto, wąska brama');
 const sm=G.evaluate(ld('stodola-mini-2a-g2.json'));ok(sm.cars===2&&sm.inHouse.gates.length===1&&sm.inHouse.gate>=5,'garaż w domu: Stodoła Mini – 2 auta, jedna brama 5,5 m');
 const sj=ld('stodola-jasna.json');sj.garage={type:'detached',cars:2};const gd=G.evaluate(sj);ok(gd.w>=6&&gd.cost.total>80000&&gd.cost.total<200000,'garaż wolnostojący na 2 auta: wymiary i koszt');
 const sc={...sj,garage:{type:'carport',cars:2}};ok(G.evaluate(sc).cost.total<gd.cost.total/2,'wiata tańsza od garażu');
 const Rd=SI.evaluate(sj);ok(Rd.garage&&!Rd.issues.some(i=>i.type==='garage'),'działka: garaż wolnostojący domyślnie obok domu, bez kolizji');
 {const Cg=W.HouserCost.compute(sj),C0=W.HouserCost.compute(ld('stodola-jasna.json'));ok(Cg.garage>0&&Math.abs(Cg.house-C0.house)<1&&Math.abs(Cg.total-Cg.house-Cg.garage-Cg.site)<1&&C0.house===C0.total,'Wycena: koszt domu bez garażu wolnostojącego – porównywalny między domami')}
 ok(W.HouserCost.compute(sj).rows.some(r=>r.id==='garage'&&r.value>0)&&!W.HouserCost.compute(ld('stodola-jasna.json')).rows.some(r=>r.id==='garage'),'Wycena: garaż wolnostojący tylko gdy wybrany');
 const ss=ld('zefir-2.json');ss.site={w:14,d:20};const Rs=SI.evaluate(ss);ok(Rs.issues.some(i=>i.type==='setback'||i.type==='house'),'działka: za wąska działka – uwaga o odległości od granicy');
 for(const rot of [90,180,270]){const pr=ld('dom-parterowy.json');pr.site={rot};const Rr=SI.evaluate(pr),R2=SI.evaluate({...pr,site:{...Rr.set,cells:SI.autoPaths(pr)}});
   ok(!Rr.orient.ok&&Rr.issues.some(i=>i.type==='orient')&&R2.links.every(l=>l.ok)&&Rr.setbacks.every(b=>b.d>=b.need-1e-6),'działka: dom obrócony o '+rot+'° – uwaga o stronach świata, podjazd i odległości liczone po obrocie')}
 {const pr=ld('dom-parterowy.json');pr.site={rot:90,top:'west'};ok(SI.evaluate(pr).orient.ok,'działka: obrót domu zgodny ze stronami świata działki – bez uwagi')}
 {const pr=ld('stodola-jasna.json');pr.garage={type:'detached',cars:2,rot:90};const Rg=SI.evaluate(pr);ok(Rg.garage.gate==='left'&&Rg.garage.w===Rg.garage.len*0+6.2,'działka: obrócony garaż – brama z boku, wymiary zamienione')}
 const ws={...ss,site:{...SI.evaluate(ld('zefir-2.json')).set}},cr=W.HouserCost.compute(ws).rows.find(r=>r.id==='site');ok(cr&&!cr.on&&cr.qty===1,'Wycena: zagospodarowanie działki – pozycja do włączenia');}

// drzwi szklane: wariant drzwi, liczony w ilościach, Wycenie i Akustyce
{const ld=f=>JSON.parse(fs.readFileSync(path.join(ROOT,'examples',f),'utf8')),p=ld('dom-parterowy.json'),q0=W.HouserQuantities.compute(p);
 const d=q0.runs.find(r=>!r.ext&&r.base==='door'&&(r.rooms||[]).some(x=>/syp/i.test(x.name||'')));W.HouserOpenings.setVariant(p,d.f,d.keys,{variant:'glass',sill:0,height:2.05});
 const q1=W.HouserQuantities.compute(p);ok(q0.ops.glassDoor===0&&q1.ops.glassDoor===1&&q1.ops.intDoor===q0.ops.intDoor,'drzwi szklane: liczone osobno, nadal jako drzwi wewnętrzne');
 ok(W.HouserCost.compute(p).rows.some(r=>r.id==='glassdoors'&&r.value>0)&&!W.HouserCost.compute(ld('dom-parterowy.json')).rows.some(r=>r.id==='glassdoors'),'drzwi szklane: dopłata w Wycenie tylko gdy są');
 ok(W.HouserOpenings.resolve(p,d.f,d.keys[0],'door').glass,'drzwi szklane: wariant zapisany');}

// oświetlenie: lampy, natężenie, cienie, pustka, prąd, Elektryka i Wycena
{const LG=W.HouserLight,ld=f=>JSON.parse(fs.readFileSync(path.join(ROOT,'examples',f),'utf8'));
 for(const f of ['dom-parterowy.json','stodola-jasna.json','zefir-2.json']){const p=ld(f);ok(LG.evaluate(p).score===null,f+': oświetlenie bez lamp – brak oceny');p.lighting={lamps:LG.suggest(p)};const R=LG.evaluate(p);
   ok(R.lamps.length>5&&fin(R.score)&&R.score>=7&&R.rooms.every(r=>fin(r.avg)&&r.avg>=0&&r.min<=r.avg+1e-9)&&fin(R.power)&&R.power>50&&R.power<2000,f+': propozycja oświetlenia – liczby skończone, ocena '+R.score);
   ok(R.rooms.filter(r=>r.status==='ok').length>=R.rooms.length*.8,f+': propozycja oświetlenia – większość pomieszczeń zgodna z zaleceniami');
   const E=W.HouserElectric.evaluate(p),n=R.lamps.filter(L=>!['floor','table'].includes(L.type)&&L.room).length,eL=E.rooms.reduce((a,r)=>a+r.lights,0);ok(Math.abs(eL-n)<=2,f+': Elektryka liczy punkty światła z rozmieszczonych lamp ('+eL+' / '+n+')');
   ok(W.HouserCost.compute(p).rows.some(r=>r.id==='luminaires'&&r.value>0)&&!W.HouserCost.compute(ld(f)).rows.some(r=>r.id==='luminaires'),f+': oprawy w Wycenie tylko z lampami')}
 {const p=ld('dom-parterowy.json'),q=W.HouserQuantities.compute(p),r=q.rooms.find(z=>/salon/i.test(z.name)),key=r.f+'|'+r.id,inR=L=>r.cells.some(([x,y])=>L.x>=x*q.c&&L.x<(x+1)*q.c&&L.y>=y*q.c&&L.y<(y+1)*q.c);
  for(const sc of Object.keys(LG.SCHEMES)){const L=LG.roomLamps(p,r,{scheme:sc});ok(L.length>0&&L.every(inR),'oświetlenie: układ „'+LG.SCHEMES[sc]+'” – lampy w pomieszczeniu ('+L.length+')')}
  const sum=lv=>LG.roomLamps(p,r,{scheme:'ceiling',level:lv}).reduce((a,L)=>a+L.lm,0);ok(sum('low')<sum('std')&&sum('std')<sum('high'),'oświetlenie: jasność zmienia strumień lamp');
  ok(LG.roomLamps(p,r,{scheme:'downlights',K:4000}).every(L=>L.K===4000),'oświetlenie: barwa ustawiona dla pomieszczenia');
  p.lighting={rooms:{[key]:{mode:'manual'}}};const S=LG.suggest(p);ok(!S[q.lo].some(inR)&&S[q.lo].length>5,'oświetlenie: rozmieszczanie całego domu pomija pomieszczenia w trybie ręcznym')}
 {const p=ld('dom-parterowy.json'),q=W.HouserQuantities.compute(p),hol=q.rooms.find(r=>/hol/i.test(r.name)),cc=hol.cells[Math.floor(hol.cells.length/2)];
  p.lighting={lamps:{[q.lo]:[{id:'a',x:(cc[0]+.5)*q.c,y:(cc[1]+.5)*q.c,type:'ceiling',lm:3000}]}};const sum=R=>R.rooms.filter(r=>r.id!==hol.id).reduce((a,r)=>a+r.avg,0);
  const Rc=LG.evaluate(p);p.lighting.doors='open';const Ro=LG.evaluate(p);ok(sum(Ro)>sum(Rc)*1.2,'oświetlenie: otwarte drzwi wpuszczają światło z holu do pokoi');
  {const L=Rc.lamps[0],A=Rc.at(L.x,L.y,0,[0,1,0]),B=Rc.at(L.x+2,L.y,0,[0,1,0]);ok(fin(A.E)&&A.E>B.E&&A.t.every(v=>v>0&&v<=1),'oświetlenie 3D (noc): pod lampą jaśniej niż obok, barwa w zakresie')}
  {const far=q.rooms.find(r=>/syp/i.test(r.name)),cf=far.cells[Math.floor(far.cells.length/2)],X=(cf[0]+.5)*q.c,Y=(cf[1]+.5)*q.c,pc={...p,lighting:{lamps:p.lighting.lamps}};ok(LG.evaluate(pc).at(X,Y,0,[0,1,0]).E<5,'oświetlenie 3D (noc): w sypialni za zamkniętymi drzwiami ciemno')}
  const h0=Rc.power;p.lighting.lamps[q.lo][0].bulb='halogen';ok(LG.evaluate(p).power>h0*5,'oświetlenie: halogen zużywa kilka razy więcej prądu niż LED');}
 {const p=ld('stodola-jasna.json'),q=W.HouserQuantities.compute(p),st=p.state[q.up].flat?p.state[q.up].flat():p.state[q.up],i=st.indexOf('pustka'),x=(i%q.W+.5)*q.c,y=(Math.floor(i/q.W)+.5)*q.c;
  p.lighting={lamps:{[q.lo]:[{id:'v',x,y,type:'pendant',lm:2000,h:q.G.groundHeight+1.4}]}};const R=LG.evaluate(p);ok(R.lamps[0].void&&R.floors[q.up].pts.some(P=>P.dir>5)&&R.floors[q.lo].pts.some(P=>P.dir>20),'oświetlenie: lampa wisząca w pustce świeci na parter i na antresolę');
  p.lighting={lamps:{[q.up]:[{id:'u',x,y,type:'ceiling',lm:2000}]}};const R2=LG.evaluate(p);ok(R2.floors[q.lo].pts.some(P=>P.dir>5),'oświetlenie: lampa na piętrze nad pustką świeci na parter');
  const j=st.findIndex((v,k)=>v&&v!=='pustka'&&v!=='schody'&&!(p.definitionSnapshot.floors[q.up].rooms.find(r=>r.id===v)?.kind==='exteriorVoid')),x2=(j%q.W+.5)*q.c,y2=(Math.floor(j/q.W)+.5)*q.c;
  p.lighting={lamps:{[q.up]:[{id:'w',x:x2,y:y2,type:'ceiling',lm:2000}]}};ok(LG.evaluate(p).floors[q.lo].pts.every(P=>P.dir<1e-9),'oświetlenie: lampa na piętrze nad stropem nie świeci na parter');}}

// rekuperacja – projekt kanałów: kratki, trasy, pion / szacht, warstwy i ich skutki
{const DU=W.HouserDucts,ld=f=>JSON.parse(fs.readFileSync(path.join(ROOT,'examples',f),'utf8'));
 for(const f of examples){const p=ld(f),R=DU.evaluate(p);ok(R.nTerms>0&&fin(R.flexLen)&&R.flexLen>0&&fin(R.cost.total)&&R.cost.total>0&&R.floors.every(fl=>R.terms[fl].every(t=>t.unreach||fin(t.len)&&t.len>0)),f+': kanały rekuperacji – liczby skończone ('+R.nDucts+' kanałów, '+Math.round(R.flexLen)+' m)');
   ok(R.rooms.every(r=>r.ducts>=Math.ceil(r.flow/30)),f+': kanały rekuperacji – Ø75 wystarczy na strumień każdego pomieszczenia')}
 const p=ld('zefir-2.json'),R=DU.evaluate(p);ok(R.riser&&R.shaft&&R.shaft.floors.length>=1&&R.shaft.w>0,'kanały: dom piętrowy – pion i szacht');
 const lo=R.lo;p.mvhrDesign={layers:{[lo]:'slab'}};const R2=DU.evaluate(p);ok(R2.screedA[R2.up]>0&&!Object.keys(R2.ceilA).length,'kanały: w stropie – wyższa wylewka piętra zamiast sufitu podwieszanego');
 p.mvhrDesign={layers:{[lo]:'ceiling'}};const R3=DU.evaluate(p);ok(R3.ceilA[lo]>0,'kanały: sufit podwieszany – powierzchnia obniżenia');
 {const p=ld('zefir-2.json'),R0=DU.evaluate(p),u=R0.unit,t=R0.terms[R0.lo][0],L=R0.terms[R0.lo].filter(x=>x.key===t.key);
  p.mvhrDesign={unit:{f:u.f,x:u.x+.37,y:u.y+.21}};const R1=DU.evaluate(p);ok(Math.abs(R1.unit.x-(u.x+.37))<.3&&Math.abs(R1.unit.y-(u.y+.21))<.3,'kanały: centrala zostaje tam, gdzie ją upuszczono');
  p.mvhrDesign={unit:{f:u.f,x:-50,y:u.y}};const R2=DU.evaluate(p);const cy=Math.floor(R2.unit.y/R2.c),row=R2.H.rooms.filter(r=>r.f===u.f).flatMap(r=>r.cells).filter(([i,j])=>j===cy).map(([i])=>i);ok(row.length&&Math.floor(R2.unit.x/R2.c)===Math.min(...row),'kanały: centrala poza domem – przesunięta do najbliższego miejsca w domu, nie w miejsce automatyczne');
  p.mvhrDesign={terms:{[t.key]:L.map((x,i)=>i?[x.x,x.y]:[x.x+.12,x.y+.08])}};const R3=DU.evaluate(p),t3=R3.terms[R3.lo].find(x=>x.key===t.key),P3=R3.paths[R3.lo].find(x=>x.key===t.key);
  ok(Math.abs(t3.x-(t.x+.12))<1e-6&&Math.abs(t3.y-(t.y+.08))<1e-6&&P3&&P3.pts.at(-1)[0]===t3.x&&P3.pts.at(-1)[1]===t3.y,'kanały: kratka w dowolnym miejscu pokoju, kanał dochodzi do niej');
  p.mvhrDesign={terms:{[t.key]:L.map(x=>[x.x+99,x.y])}};const R4=DU.evaluate(p),hr=R4.H.rooms.find(r=>r.key===R4.terms[R4.lo].find(x=>x.key===t.key).roomKey);ok(R4.terms[R4.lo].filter(x=>x.key===t.key).every(x=>hr.cells.some(([i,j])=>i===Math.floor(x.x/R4.c)&&j===Math.floor(x.y/R4.c))),'kanały: kratka wyciągnięta poza pokój zostaje na jego skraju');}
 {const p=ld('zefir-2.json'),R0=DU.evaluate(p),P0=R0.paths[R0.lo][0],src=P0.pts[0],dst=P0.pts[P0.pts.length-1];
  p.mvhrDesign={routes:{[R0.lo]:{[P0.rk]:[[src[0],dst[1]]]}}};const R1=DU.evaluate(p),P1=R1.paths[R1.lo].find(x=>x.rk===P0.rk);
  ok(P1&&P1.manual&&P1.pts.length===3&&Math.abs(P1.pts[1][0]-src[0])<1e-9&&fin(R1.flexLen),'kanały: trasa poprowadzona ręcznie przez wskazane załamanie');
  p.mvhrDesign={routes:{[R0.lo]:{[P0.rk]:[[-3,-3]]}}};const R2=DU.evaluate(p);ok(R2.paths[R2.lo].find(x=>x.rk===P0.rk).outside&&R2.issues.some(i=>i.type==='route'),'kanały: trasa wyprowadzona poza dom – uwaga');}
 {const p=ld('zefir-2.json'),R0=DU.evaluate(p),t=R0.terms[R0.lo][0];p.mvhrDesign={terms:{[t.key]:[]}};const R1=DU.evaluate(p);
  ok(!R1.terms[R1.lo].some(x=>x.key===t.key)&&R1.rooms.find(r=>r.key===t.key).off&&R1.issues.some(i=>i.type==='off')&&R1.nTerms<R0.nTerms&&R1.cost.total<R0.cost.total,'kanały: kratka usunięta – mniej kanałów i uwaga o pomieszczeniu bez wentylacji');}
 const b=ld('dom-parterowy.json'),RB=DU.evaluate(b);ok(!RB.shaft&&RB.layer[RB.lo]==='attic','kanały: dom parterowy – kanały na strychu, bez szachtu');}

// wyposażenie: rzeczy i ich miejsca
{const EQ=W.HouserEquip,ld=f=>JSON.parse(fs.readFileSync(path.join(ROOT,'examples',f),'utf8'));
 for(const f of examples){const R=EQ.evaluate(ld(f));ok(fin(R.score)&&R.score>=0&&R.score<=10&&R.total>15&&R.placed<=R.total&&R.places.every(p=>fin(p.used)&&p.used>=0),f+': wyposażenie – liczby skończone ('+R.placed+'/'+R.total+')')}
 const sj=EQ.evaluate(ld('stodola-jasna.json')),A=(R,id)=>R.appliances.find(a=>a.id===id),I=(R,id)=>R.items.find(i=>i.id===id);
 ok(A(sj,'fridge').status==='ok'&&A(sj,'dish').status==='ok','wyposażenie: lodówka i zmywarka stoją w meblach kuchennych');
 ok(sj.clothes.length>0&&sj.clothes.every(c=>fin(c.need)&&c.need>0&&fin(c.got)&&c.n>=1)&&sj.clothes.reduce((a,c)=>a+c.n,0)===sj.P,'wyposażenie: ubrania – wszyscy domownicy rozdzieleni na sypialnie');
 const dp=ld('dom-parterowy.json'),R0=EQ.evaluate(dp);ok(A(R0,'fridge').status==='missing'&&R0.issues.some(i=>i.type==='appliance')&&I(R0,'bikes').placeName==='Garaż','wyposażenie: brak lodówki wykryty, rowery w garażu');
 dp.equipment={items:{vacuum:{place:'R:ground|tech'},bikes:{on:false}}};const R1=EQ.evaluate(dp);ok(I(R1,'vacuum').placeName==='Techniczne'&&!I(R1,'bikes').place&&R1.total===R0.total-1,'wyposażenie: miejsce wybrane ręcznie i rzecz wyłączona');
 const fk=R1.places.find(p=>p.type==='furn');if(fk){dp.equipment.items.iron={place:fk.key};const R2=EQ.evaluate(dp);ok(I(R2,'iron').place===fk.key&&R2.places.find(p=>p.key===fk.key).list.includes(I(R2,'iron').name),'wyposażenie: rzecz schowana w wybranym meblu')}
 const zf=EQ.evaluate(ld('zefir-2.json'));ok(A(zf,'fridge').status==='assumed'&&zf.issues.some(i=>i.type==='virtual'),'wyposażenie: kuchnia bez mebli – zakładana zabudowa z uwagą');}

// tarasy: wysokość, dach jednospadowy, ściany z boków
{const ld=f=>JSON.parse(fs.readFileSync(path.join(ROOT,'examples',f),'utf8')),p=ld('dom-parterowy.json'),g=p.grid||p.definitionSnapshot.grid,ct=(p.outdoorStructures||[]).find(o=>o.type==='coveredTerrace');
 if(ct){const st=p.state.ground,fl=Array.isArray(st[0])?st.flat():st,isH=(x,y)=>x>=0&&y>=0&&x<g.width&&y<g.height&&!!fl[y*g.width+x];
  const G0=W.HouserModel.outdoorGeom(ct,g.cellMeters,isH);ok(G0.roof==='flat'&&G0.height===2.5&&G0.edges.length>0&&Object.values(G0.adj).some(v=>v>0),'tarasy: zadaszenie domyślne – płaskie 2,5 m, bok przy domu rozpoznany');
  Object.assign(ct,{height:2.4,roof:'mono',pitch:10,sides:{[G0.edges[0].side]:'glass'}});const G1=W.HouserModel.outdoorGeom(ct,g.cellMeters,isH),hi=Object.entries(G1.adj).sort((a,b)=>b[1]-a[1])[0][0];
  ok(G1.maxH>G1.height+.2&&G1.fall==={top:'bottom',bottom:'top',left:'right',right:'left'}[hi],'tarasy: dach jednospadowy – wyżej przy domu, spadek od domu');
  const C1=W.HouserCost.compute(p).rows.find(r=>r.id==='terraceSides');ok(C1&&C1.qty>1&&C1.value>C1.qty*1000,'tarasy: przeszklenie boku w Wycenie');
  const m=new Map(W.HouserModel.outdoorMap(p.outdoorStructures,g.cellMeters)),re=W.HouserModel.outdoorFromMap(m,g.cellMeters,p.outdoorStructures).find(o=>o.type==='coveredTerrace');ok(re.roof==='mono'&&re.height===2.4&&re.sides,'tarasy: ustawienia zostają po przemalowaniu kratek')}
 else ok(false,'tarasy: brak zadaszonego tarasu w przykładzie');}

// notatki: prosta lista w projekcie
{const NO=W.HouserNotes,p={notes:[{id:'a',text:'Zapytać o strop',cat:'question',upd:'2026-01-01'},{id:'b',text:'Kominek',cat:'xxx',star:true,upd:'2025-01-01'},{id:'c',text:'Oferta okien',cat:'cost',done:true,upd:'2026-02-01'}]};
 const L=NO.list(p,{status:'all'});ok(L.map(n=>n.id).join()==='b,a,c'&&NO.all(p)[1].cat==='idea','notatki: kolejność (ważne, nowsze, zamknięte na końcu) i nieznany rodzaj → pomysł');
 const S=NO.stats(p);ok(S.total===3&&S.open===2&&S.done===1&&S.byCat.question===1&&!S.byCat.cost,'notatki: liczniki');
 ok(NO.list(p,{status:'open',q:'STROP'}).length===1&&NO.list(p,{cat:'cost',status:'done'}).length===1&&NO.list({},{}).length===0,'notatki: filtry i projekt bez notatek');
 const n=NO.make({text:'x',cat:'todo'});ok(n.id&&n.at&&n.cat==='todo'&&!n.done,'notatki: nowa notatka');
 ok(NO.toText(L).includes('PYTANIE\n[ ] Zapytać o strop')&&NO.toText(L).includes('[x] Oferta okien'),'notatki: eksport tekstu');}

// dach ze skrzydeł (obrys L): przykłady bez zmian, wycięty narożnik -> dwa skrzydła, mniejszy dach, przełącznik 'rect'
{const ld=f=>JSON.parse(fs.readFileSync(path.join(ROOT,'examples',f),'utf8'));
 for(const f of examples){const e=ld(f);if(e.elevationSettings?.roofShape==='manual')continue;const w=W.HouserModel.roofWings(e);ok(w.length===1&&w[0].legacy,f+': prostokątny obrys – jeden dach jak dotąd')} // dom z dachem malowanym – osobny test
 const p=ld('dom-parterowy.json'),g=p.grid,st=p.state.ground,fl=Array.isArray(st[0])?st.flat():st.slice();p.definitionSnapshot.floors.ground.rooms.push({id:'poza_obrysem',name:'Poza obrysem',color:'#eee',kind:'exteriorVoid'});
 for(let y=0;y<8;y++)for(let x=g.width-12;x<g.width;x++)fl[y*g.width+x]='poza_obrysem';p.state.ground=fl;
 const w=W.HouserModel.roofWings(p),q=W.HouserQuantities.compute(p);ok(w.length===2&&!w[0].legacy&&w.every(x=>fin(x.top)&&x.top>x.eave)&&w.some(x=>!x.free0||!x.free1),'dach L: dwa skrzydła ze styku ('+w.map(x=>(x.x1-x.x0)+'×'+(x.z1-x.z0)).join(', ')+')');
 const p2=JSON.parse(JSON.stringify(p));p2.elevationSettings={...p2.elevationSettings,roofShape:'rect'};const q2=W.HouserQuantities.compute(p2);
 ok(W.HouserModel.roofWings(p2)[0].legacy&&q.roofA>20&&q.roofA<q2.roofA-5&&fin(q.gutter),'dach L: mniejsza połać niż jeden dach nad prostokątem ('+Math.round(q.roofA)+' < '+Math.round(q2.roofA)+' m²)');
 ok(W.HouserModel.roofYAt(w,w[0].x0+.1,w[0].z0+.1)!=null&&W.HouserModel.roofYAt(w,(g.width-.5)*g.cellMeters,.25)==null,'dach L: nad wyciętym narożnikiem nie ma dachu');
 // wąski pas piętra (2 m) przy bloku głównym: przedłużenie dachu głównego, nie płaska płyta; balkon nad parterem bez dachu
 {const c=.25,Wd=48,Hd=40,gr=Array(Wd*Hd).fill('salon'),up=Array(Wd*Hd).fill(null);for(let y=0;y<Hd;y++)for(let x=0;x<Wd;x++){const xm=x*c,ym=y*c;up[y*Wd+x]=xm<2||(xm<4&&ym>=7)?'poza_obrysem':xm<4?'pokoj2':'sypialnia'}
  const def={version:7,name:'T',grid:{width:Wd,height:Hd,cellMeters:c},floorOrder:['ground','upper'],floors:{ground:{name:'P',rooms:[{id:'salon',name:'Salon',kind:'room'}]},upper:{name:'U',rooms:[{id:'sypialnia',name:'S',kind:'room'},{id:'pokoj2',name:'P2',kind:'room'},{id:'poza_obrysem',name:'Poza',kind:'exteriorVoid'}]}}};
  const pw={version:7,definitionSnapshot:def,grid:{...def.grid},state:{ground:gr,upper:up},openings:{ground:{},upper:{}},orientation:{top:'north'},elevationSettings:{upperType:'full',ridge:'north-south'}},ww=W.HouserModel.roofWings(pw);
  ok(ww.length===1&&ww[0].x0===2&&ww[0].x1===12&&W.HouserModel.roofYAt(ww,3,3)!=null&&W.HouserModel.roofYAt(ww,1,3)==null,'dach: wąski pas piętra pod przedłużonym dachem głównym, balkon obok bez dachu ('+ww.map(x=>x.x0+'–'+x.x1+' × '+x.z0+'–'+x.z1).join(', ')+')');
  pw.pvSettings={enabled:true,size:'max',slopes:'all'};const PR=W.HouserPV.compute(pw),ps=PR.slopes.filter(x=>x.geo);
  ok(ps.length===2&&ps.every(x=>x.panels>0&&Math.abs(x.L-(10+2*(pw.elevationSettings.gableOverhang??.4)))<.01&&x.rects.every(r=>r.x0>=0&&r.x1<=x.L&&r.y1<=x.Hs)),'fotowoltaika: panele na połaciach skrzydła dachu, nie poza nim ('+ps.map(x=>x.side+' '+x.panels).join(', ')+')');
  // dach z uskokiem przy kalenicy: ta sama powierzchnia połaci, kalenica przesunięta, różnica wysokości = uskok; balkony bez dachu
  const sw=JSON.parse(JSON.stringify(pw));sw.elevationSettings={...sw.elevationSettings,roofType:'stepped',roofStep:1,stepHigh:'west'};const w2=W.HouserModel.roofWings(sw)[0],qa=W.HouserQuantities.compute(pw),qb=W.HouserQuantities.compute(sw);
  ok(Math.abs(w2.topA-w2.topB-1)<.01&&w2.r>w2.span/2&&w2.highDir==='west'&&Math.abs(qa.roofA-qb.roofA)<.01&&W.HouserModel.roofYAt([w2],w2.x0+w2.r-.01,5)-W.HouserModel.roofYAt([w2],w2.x0+w2.r+.01,5)>.95,'dach z uskokiem: wyższa połać zachodnia, uskok 1 m, ta sama powierzchnia dachu ('+Math.round(qb.roofA)+' m²)');
  const PS=W.HouserPV.compute(sw).slopes.filter(x=>x.geo);ok(PS.length===2&&PS[0].Hs>PS[1].Hs&&PS.every(x=>x.rects.every(r=>r.y1<=x.Hs)),'dach z uskokiem: połać wyższa dłuższa – panele w jej granicach');
  const bw=JSON.parse(JSON.stringify(pw)),cells=[];for(let y=0;y<Hd;y++)for(let x=0;x<Wd;x++)if(x*c<2||(x*c<4&&y*c>=7))cells.push([x,y]);bw.balconies=[{id:'b',cells}];
  const yes=W.HouserModel.roofWings(bw),no=W.HouserModel.roofWings({...bw,elevationSettings:{...bw.elevationSettings,balconyRoof:'no'}});
  ok(W.HouserModel.roofYAt(yes,3,8.5)!=null&&W.HouserModel.roofYAt(no,3,8.5)==null&&W.HouserModel.roofYAt(no,3,3)!=null&&W.HouserModel.roofYAt(no,1,3)==null&&W.HouserModel.roofYAt(yes,1,3)==null,'dach nad balkonami: „tak” przykrywa narożnik (loggia), „nie” – balkony otwarte, pas piętra z własnym dachem')}}

// dach malowany na rzucie (części): przełączenie z automatu daje ten sam dach; płaski / jednospadowy / kopertowy – wysokości, ilości, PV
{const ld=f=>JSON.parse(fs.readFileSync(path.join(ROOT,'examples',f),'utf8')),M=W.HouserModel;
 for(const f of ['zefir-2.json','uklad-domu-v7.json']){const p=ld(f),g=p.grid,c=g.cellMeters,a=M.roofWings(p)[0],cells=[];for(let y=0;y<g.height;y++)for(let x=0;x<g.width;x++)cells.push([x,y]);
  const m=JSON.parse(JSON.stringify(p));m.elevationSettings={...m.elevationSettings,roofShape:'manual'};m.roof={parts:[{id:'a',cells,type:'gable',ridge:m.elevationSettings.ridge==='north-south'?'north-south':'east-west',level:'top',pitch:M.normalize(m.elevationSettings,9).roofPitch,eaves:true}]};
  const b=M.roofWings(m)[0],qa=W.HouserQuantities.compute(p),qb=W.HouserQuantities.compute(m);ok(Math.abs(a.top-b.top)<1e-6&&a.slopeX===b.slopeX&&Math.abs(qa.roofA-qb.roofA)<.01,f+': dach malowany jedną częścią = dach z automatu ('+qb.roofA.toFixed(1)+' m²)')}
 const c=.25,Wd=64,Hd=32,gr=Array(Wd*Hd).fill('salon'),cellsOf=(x0,y0,x1,y1)=>{const o=[];for(let y=y0/c;y<y1/c;y++)for(let x=x0/c;x<x1/c;x++)o.push([x,y]);return o};
 const def={version:7,name:'T',grid:{width:Wd,height:Hd,cellMeters:c},floorOrder:['ground','upper'],floors:{ground:{name:'P',rooms:[{id:'salon',name:'Salon',kind:'room'}]},upper:{name:'U',rooms:[]}}};
 for(const t of ['flat','mono','hip']){const p={version:7,definitionSnapshot:def,grid:{...def.grid},state:{ground:gr,upper:Array(Wd*Hd).fill(null)},openings:{ground:{},upper:{}},orientation:{top:'north'},elevationSettings:{upperType:'none',roofShape:'manual'},pvSettings:{enabled:true,size:'max',slopes:'all'},
   roof:{parts:[{id:'a',cells:cellsOf(0,0,10,8),type:'gable',ridge:'east-west',level:'top',pitch:40,eaves:false},{id:'b',cells:cellsOf(10,0,16,8),type:t,low:'east',ridge:'north-south',level:'top',pitch:20,eaves:t!=='flat'}]}};
  const w=M.roofWings(p),q=W.HouserQuantities.compute(p),R=W.HouserPV.compute(p),C=W.HouserCost.compute(p),yW=M.roofYAt(w,10.2,4),yE=M.roofYAt(w,15.8,4);
  ok(w.length===2&&w[0].eo===0&&fin(q.roofA)&&q.roofA>0&&fin(C.total)&&R.slopes.every(s=>fin(s.prod))&&(t==='flat'?q.flatA>=47&&Math.abs(yW-yE)<1e-9:t==='mono'?yW>yE+1.5:Math.abs(yW-yE)<1e-9&&M.roofYAt(w,13,4)>yW+.5),
   'dach malowany: część '+t+' ('+[q.roofA.toFixed(1),q.flatA.toFixed(1),yW.toFixed(2),yE.toFixed(2)].join(' / ')+')');
  const RF=W.HouserRoof.evaluate(p);ok(RF.ok&&RF.parts.length===(t==='flat'?1:2)&&(t!=='flat'||RF.flatParts.length===1)&&RF.parts.every(x=>x.system!=='ridge'||x.geom.kind!=='mono')&&fin(RF.cost.total)&&fin(RF.score)&&RF.members.some(m=>t==='hip'?/narożne/.test(m.name):t==='flat'?/płaski/.test(m.name):/:/.test(m.name)),
   'konstrukcja dachu: więźba osobno dla każdej części ('+t+': '+RF.parts.map(x=>x.system+' '+x.geom.kind).join(', ')+')')}
 {const z=JSON.parse(fs.readFileSync(path.join(ROOT,'examples','zefir-2.json'),'utf8')),g=z.grid,c=g.cellMeters,cl=(x0,x1)=>{const o=[];for(let y=0;y<g.height;y++)for(let x=Math.round(x0/c);x<Math.round(x1/c);x++)o.push([x,y]);return o};
  z.elevationSettings={...z.elevationSettings,roofShape:'manual'};z.roof={parts:[{id:'a',cells:cl(0,7),type:'gable',ridge:'east-west',level:'top',pitch:42},{id:'b',cells:cl(7,11),type:'mono',low:'east',level:'top',pitch:25}]};
  const R2=W.HouserRoof.evaluate(z);ok(R2.ok&&R2.parts.length===2&&R2.parts[1].geom.A0===7&&R2.parts[1].posts.every(p=>fin(p.P))&&R2.cost.total>0,'konstrukcja dachu: poddasze z dwiema częściami – słupy części bocznej na jej miejscu ('+R2.parts.map(x=>x.system).join(', ')+')')}}

// teren ze spadkiem (Działka) i fundamenty z piwnicą
{const ld=f=>JSON.parse(fs.readFileSync(path.join(ROOT,'examples',f),'utf8')),SI=W.HouserSite,FD=W.HouserFoundation;
 for(const f of examples){const p=ld(f);ok(SI.evaluate(p).terrain.flat&&FD.evaluate(p).Q.maxWall-FD.evaluate(p).Q.minWall<1e-9,f+': teren płaski – równe ściany fundamentowe')}
 const p0=ld('zefir-2.json'),F0=FD.evaluate(p0),p1=ld('zefir-2.json');p1.site={slope:{dir:'SE',pct:8}};const S1=SI.evaluate(p1),T=SI.terrainFn(S1.set),F1=FD.evaluate(p1);
 ok(S1.terrain.houseDiff>.5&&S1.issues.some(i=>i.type==='slope')&&T.z(0,0)>T.z(S1.set.w,S1.set.d),'działka: spadek SE – teren niżej na płd.-wsch., uwaga o domu na stoku ('+S1.terrain.houseDiff.toFixed(2)+' m)');
 ok(F1.Q.maxWall>F1.Q.minWall+.5&&F1.cost.house>F0.cost.house&&F1.zero>F0.zero-1e-9,'fundamenty: na stoku wyższe ściany od strony spadku i droższe ('+Math.round(F0.cost.house)+' -> '+Math.round(F1.cost.house)+' zł)');
 for(const d of ['N','NE','E','SE','S','SW','W','NW']){const p=ld('zefir-2.json');p.site={slope:{dir:d,pct:6}};const t=SI.evaluate(p).terrain;ok(!t.flat&&fin(t.houseDiff)&&t.houseDiff>0,'działka: spadek '+d+' – różnica pod domem '+t.houseDiff.toFixed(2)+' m')}
 const p2=ld('zefir-2.json');p2.site={slope:{dir:'SE',pct:10}};const cells=[];for(let y=9;y<17;y++)for(let x=12;x<22;x++)cells.push(x+','+y);p2.foundation={basement:{mode:'part',cells}};const F2=FD.evaluate(p2);
 ok(F2.Q.bArea>10&&F2.cost.basement>20000&&F2.expoA>0,'fundamenty: piwnica pod częścią od strony spadku – częściowo nad terenem ('+F2.Q.bArea+' m²)');
 const C2=W.HouserCost.compute(p2),fr=C2.rows.find(r=>r.id==='found'),br=C2.rows.find(r=>r.id==='basement');ok(fr&&br&&Math.abs(fr.value-F2.cost.house)<1&&Math.abs(br.value-F2.cost.basement)<1,'fundamenty: Wycena liczy fundamenty i piwnicę z modułu');
 const p3=ld('zefir-2.json');p3.foundation={water:'high',basement:{mode:'full'}};const F3=FD.evaluate(p3);ok(F3.Q.bArea>80&&F3.cost.baseItems.some(i=>/Biała wanna/.test(i.name))&&F3.issues.some(i=>i.type==='water'),'fundamenty: pełna piwnica przy wysokiej wodzie – biała wanna i uwaga');
 ok(!W.HouserCost.compute(ld('zefir-2.json')).rows.some(r=>r.id==='basement'),'fundamenty: bez ustawień – Wycena bez zmian (stawka za m²)');}

// siatka 0,25 m: zagęszczenie projektu (pędzel 0,25 m) – ten sam dom, te same ilości
{const ld=f=>JSON.parse(fs.readFileSync(path.join(ROOT,'examples',f),'utf8')),GR=W.HouserGrid;
 for(const f of examples){const p=ld(f);if(!GR.canRefine(p,2))continue;const r=GR.refine(p,2),qa=W.HouserQuantities.compute(p),qb=W.HouserQuantities.compute(r),same=(a,b)=>Math.abs(a-b)<1e-6;
  ok(r.grid.cellMeters===p.grid.cellMeters/2&&r.grid.width===p.grid.width*2&&same(qa.foot,qb.foot)&&same(qa.net[qa.lo],qb.net[qb.lo])&&same(qa.extLen[qa.lo],qb.extLen[qb.lo])&&same(qa.ops.winA,qb.ops.winA)&&qa.ops.intDoor===qb.ops.intDoor&&qa.ops.extDoor===qb.ops.extDoor,f+': siatka 0,25 m – te same ilości (zabudowa, powierzchnie, obwód, okna, drzwi)');
  const ca=W.HouserCost.compute(p).total,cb=W.HouserCost.compute(r).total;ok(Math.abs(cb/ca-1)<.02,f+': siatka 0,25 m – koszt prawie bez zmian ('+Math.round(ca)+' / '+Math.round(cb)+')');
  const sa=W.HouserSite.evaluate(p),sb=W.HouserSite.evaluate(r),ha=[...sa.occ.values()].filter(v=>v==='house').length,hb=[...sb.occ.values()].filter(v=>v==='house').length;ok(ha===hb,f+': siatka 0,25 m – dom na działce tej samej wielkości')}
 ok(!GR.canRefine(GR.refine(ld('zefir-2.json'),2),2),'siatka: nie gęściej niż 0,2 m');
 {const z=ld('zefir-2.json'),n=GR.normalize(z),n2=GR.normalize(n);ok(n.grid.cellMeters===.25&&n.definitionSnapshot.grid.cellMeters===.25&&n2===n&&!GR.needs(n),'siatka: każdy dom sprowadzany do 0,25 m (raz)');
  const d=GR.normalizeDef({grid:{width:18,height:18,cellMeters:.5}});ok(d.grid.width===36&&d.grid.cellMeters===.25&&GR.normalizeDef(d)===d,'siatka: definicja 0,5 m -> 0,25 m')}}

// generator układu: ankieta -> warunki z reguł -> algorytm genetyczny -> projekt
{const GN=W.HouserGen,cases=[{a:{storeys:'attic',garage:'0',winStyle:'classic',roofStyle:'classic'},tag:'poddasze'},{a:{storeys:'1',garage:'1',beds:3},tag:'parterowy z garażem'},{a:{storeys:'full',garden:'W',entrance:'E',kitchen:'closed',extras:['office','mezz']},tag:'piętrowy, ogród od zachodu'}];
 for(const C of cases){const P=GN.program(C.a),tag='generator ('+C.tag+')';
  ok(P.rooms.filter(r=>r.type==='sypialnia').length===P.A.beds&&P.conditions.length>20&&P.conditions.every(c=>GN.CHECKS[c.type]&&c.label),tag+': program i warunki z reguł ('+P.rooms.length+' pomieszczeń, '+P.conditions.length+' warunków)');
  const R1=GN.run(P,{seed:7,pop:24,gens:8}),R2=GN.run(P,{seed:7,pop:24,gens:8}),b=R1.best,L=b.lay;
  ok(fin(b.pen)&&b.pen===R2.best.pen&&b.ev.score>=0&&b.ev.score<=10,tag+': ocena skończona i powtarzalna dla tego samego ziarna ('+b.ev.score+')');
  ok(L&&L.rooms.every(r=>L.grid[r.f].includes(r.id)),tag+': wszystkie pomieszczenia na rzucie');
  ok(P.one?!L.stairs:(L.stairs&&L.grid.upper.includes('schody')),tag+': schody i otwór w stropie tylko w domu z piętrem');
  if(P.has('pustka')){const U=L.grid.upper,D=L.grid.ground;ok(U.some((v,i)=>v==='pustka'&&D[i]==='salon'),tag+': pustka antresoli nad salonem')}
  const p=GN.toProject(P,L,'Test'),g=p.grid,ex=(f,id)=>p.state[f].includes(id);
  ok(p.state.ground.length===g.width*g.height&&Object.keys(p.openings.ground).every(k=>/^[vh]:\d+:\d+$/.test(k))&&Object.values(p.openings.ground).includes('door'),tag+': projekt – kratki i otwory w formacie Housera');
  ok(p.definitionSnapshot.conditions.every(c=>GN.KNOWN.has(c.type)&&['room','a','b','startRoom'].every(k=>c[k]==null||ex(c.floor,c[k]))&&(c.lowerRooms||[]).every(id=>ex(c.lowerFloor,id))),tag+': warunki w projekcie tylko ze znanych typów i istniejących pomieszczeń');
  // ogród po wybranej stronie świata: salon ma ścianę zewnętrzną od tej strony
  const side=P.A.garden,W2=g.width,H2=g.height,st=p.state.ground,isIn=(x,y)=>x>=0&&y>=0&&x<W2&&y<H2&&st[y*W2+x]&&st[y*W2+x]!=='poza_obrysem',d={N:[0,-1],S:[0,1],E:[1,0],W:[-1,0]}[side];
  let touch=false;for(let y=0;y<H2;y++)for(let x=0;x<W2;x++)if(st[y*W2+x]==='salon'&&!isIn(x+d[0],y+d[1]))touch=true;ok(touch,tag+': salon od ogrodu ('+side+')');}
 // kreator: dom w stylu „białego L” – widełki metrażu, reguły zaznaczone jako twarde, dach z części, okna wg stylu, komplet decyzji
 {const A={storeys:'1',shape:'L',areaMin:180,areaMax:200,roofStyle:'barn',wingRoof:'flat',persons:4,beds:3,garage:'1',extras:['pantry','dress','laundry','bath2'],rules:['salonHall','kitchenHall','bedsHall','ensuite','masterQuiet','garageUtility','pantryKitchen'],winStyle:'barn'};
  const P=GN.program(A),hard=P.conditions.filter(c=>c.severity==='hard');ok(hard.some(c=>c.type==='doorFrom'&&c.room==='kuchnia')&&hard.some(c=>c.type==='openingBetween'&&c.a==='lazienka2')&&hard.some(c=>c.type==='areaRange'),'kreator: zaznaczone reguły są twarde');
  const R=GN.run(P,{seed:1,pop:60,gens:40}),b=R.best,p=W.HouserGrid.normalize(GN.toProject(P,b.lay,'Kreator',P.conditions));
  ok(b.ev.hardOk>=b.ev.hardN-1,'kreator: twarde reguły spełnione ('+b.ev.hardOk+'/'+b.ev.hardN+', ocena '+b.ev.score+')');
  const u=W.HouserQuantities.compute(p).usableTotal;ok(u>=170&&u<=210,'kreator: powierzchnia użytkowa w widełkach ('+u+' m²)');
  ok(p.elevationSettings.roofShape==='manual'&&p.roof.parts.some(q=>q.type==='gable'&&q.frame)&&p.roof.parts.some(q=>q.type==='flat')&&p.roof.parts.every(q=>q.cells.every(([x,y])=>x<p.grid.width&&y<p.grid.height)),'kreator: dach z części (stodoła + płaskie skrzydło) na siatce 0,25 m');
  const V=Object.values(p.openingVariants.ground).map(v=>v.variant);ok(V.includes('gable')&&V.includes('balcony')&&V.includes('garage'),'kreator: okna wg stylu (szczyt, wąskie pionowe, brama)');
  ok(W.HouserComplete.check(p).missing===0,'kreator: dom kompletny – wszystkie decyzje podjęte');
  ok(p.definitionSnapshot.conditions.every(c=>GN.KNOWN.has(c.type))&&p.definitionSnapshot.conditions.some(c=>c.type==='openingBetween'&&c.b==='kuchnia'),'kreator: reguły w projekcie w formacie modułu Warunki');}
 // silnik kreatora: zależności między opcjami (pokazuje / chowa / blokuje / wymusza) -> spójny plik założeń dla generatora
 {const WZ=W.HouserWizard,c=WZ.configure({storeys:'attic',shape:'L',roofStyle:'flat',extras:['pantry','mezz'],rules:['ensuite','pantryKitchen','dressMaster','diningSalon','garageUtility'],garage:'0',kitchen:'closed',winStyle:'sparse'}),s=c.spec;
  ok(s.kind==='houser-house-spec'&&s.roofStyle!=='flat'&&c.disabled.has('roofStyle:flat')&&!c.disabled.has('shape:L'),'kreator: dach płaski zablokowany dla domu z poddaszem (L dozwolone – część może być parterowa)');
  ok(!s.rules.includes('ensuite')&&!s.rules.includes('dressMaster')&&!s.rules.includes('garageUtility')&&s.rules.includes('pantryKitchen'),'kreator: zasady bez swojego pomieszczenia (garderoba, garaż) ukryte i nieliczone');
  ok(s.kitchen==='open'&&c.forced.has('kitchen')&&s.winStyle!=='sparse','kreator: wymuszenia (osobna jadalnia → kuchnia otwarta; antresola → przeszklenie)');
  const f=WZ.configure({storeys:'1',roofStyle:'flat',winStyle:'barn'});ok(f.spec.winStyle!=='barn'&&f.spec.wingRoof==='flat'&&f.hidden.has('wingRoof'),'kreator: dach płaski blokuje przeszklony szczyt i wymusza płaskie skrzydło');
  const again=WZ.configure(WZ.read(JSON.parse(JSON.stringify(s)))).spec;ok(JSON.stringify(again)===JSON.stringify(s),'kreator: plik założeń wczytany ponownie daje to samo');
  ok(GN.program(s).rooms.some(r=>r.id==='jadalnia'),'kreator: generator robi dom z pliku założeń');}
 // schody wybrane w kreatorze (rodzaj, miejsce), wiatrołap–hol zawsze, strony świata jako preferencje, różne bryły w przebiegach
 {const P=GN.program({storeys:'attic',stairs:'L',stairsPlace:'hall',stairsUnder:'closed'}),R=GN.run(P,{seed:4,pop:30,gens:12}),L=R.best.lay;
  ok(L.stairs&&L.stairs.type==='L'&&L.stairs._cells.lower.length>4&&L.grid.upper.includes('schody'),'kreator: schody L wstawione ('+(L.stairs&&L.stairs.fit)+')');
  const p=GN.toProject(P,L,'S',P.conditions);ok(p.stairs[0].type==='L'&&p.stairs[0].under==='closed','kreator: rodzaj schodów i zabudowa w projekcie');
  ok(P.conditions.some(c=>c.rule==='entryHall'&&c.severity==='hard')&&P.conditions.some(c=>c.type==='edgeAny'&&c.room==='salon'&&c.severity==='medium')&&P.conditions.some(c=>c.type==='avoidEdge'),'kreator: wiatrołap–hol twardo, strony świata jako preferencje');
  const Q=GN.program({storeys:'1',shape:'L',garage:'1'}),a=GN.createRun(Q,{seed:1,pop:12,fix:{mirror:true,la:false}});for(let i=0;i<3;i++)a.step();ok(a.pop().every(x=>x.g.mirror===true&&x.g.la===false),'kreator: przebieg ze stałymi genami bryły');}
 // projektowanie etapami: najpierw parter (zasady parteru), potem piętro na zatwierdzonym parterze
 {const P=GN.program(W.HouserWizard.spec({storeys:'attic',extras:['pantry','dress','laundry','mezz'],stairs:'L'})),R1=GN.createRun(P,{seed:1,pop:40,only:'ground'});for(let i=0;i<25;i++)R1.step();const b1=R1.best;
  ok(b1.ev.res.filter(r=>!r.aux).every(r=>!(r.c.upperFloor||r.c.floor==='upper')),'etapy: przy parterze liczą się zasady parteru ('+b1.ev.hardOk+'/'+b1.ev.hardN+')');
  const R2=GN.createRun(P,{seed:2,pop:40,only:'upper',from:b1.g,build:g=>GN.buildUpper(P,b1.lay,g)});for(let i=0;i<25;i++)R2.step();const b2=R2.best;
  ok(JSON.stringify(b2.lay.grid.ground)===JSON.stringify(b1.lay.grid.ground)&&b2.lay.grid.upper.includes('schody')&&b2.lay.grid.upper.includes('pustka'),'etapy: piętro na zatwierdzonym parterze (parter bez zmian, schody, antresola)');
  ok(b2.ev.hardOk>=b2.ev.hardN-3,'etapy: piętro spełnia zasady ('+b2.ev.hardOk+'/'+b2.ev.hardN+')');}
 // etap pośredni: część domu niższa (parterowa) – piętro tylko nad wybranymi blokami, niższy dach
 {const P=GN.program(W.HouserWizard.spec({storeys:'attic',shape:'L',garage:'1',stairs:'straight'})),R1=GN.createRun(P,{seed:1,pop:30,only:'ground'});for(let i=0;i<15;i++)R1.step();const b1=R1.best,low=GN.defaultLow(b1.lay,P);
  ok(P.templates.some(t=>t.id==='dzien-noc')&&low.length>=1,'część niższa: L z poddaszem, domyślnie parterowe skrzydło bez korytarza i garaż ('+low+')');
  const L=GN.buildUpper(P,b1.lay,b1.g,low),inLow=low.every(i=>{const b=L.blocks[i];for(let y=b.y;y<b.y+b.h;y++)for(let x=b.x;x<b.x+b.w;x++)if(L.grid.upper[y*L.W+x]!=='poza_obrysem')return false;return true});
  ok(inLow,'część niższa: nad parterowymi blokami nie ma piętra');
  const p=GN.toProject(P,L,'T',P.conditions);ok(p.elevationSettings.roofShape==='manual'&&p.roof.parts.some(q=>q.level==='low')&&p.roof.parts.some(q=>q.level==='top'&&q.type==='gable'),'część niższa: dach z części – wysoki dwuspadowy i niższy');}
 // katalog zasad (WT, Neufert, Alexander, praktyka): domyślnie włączony, każdą zasadę da się wyłączyć
 {const P=GN.program(W.HouserWizard.spec({storeys:'1',garage:'1'})),cat=P.conditions.filter(c=>/^c:/.test(c.rule));
  ok(cat.length>=15&&cat.every(c=>GN.CHECKS[c.type])&&cat.some(c=>c.type==='windowRatio'&&c.severity==='hard')&&cat.some(c=>c.type==='noOpening'),'katalog zasad: '+cat.length+' zasad z katalogu, każda ma sprawdzenie');
  const Q=GN.program(W.HouserWizard.spec({storeys:'1',cat:[]}));ok(!Q.conditions.some(c=>/^c:/.test(c.rule)),'katalog zasad: wyłączony katalog nie dodaje zasad');
  const R=GN.run(P,{seed:1,pop:40,gens:25}),b=R.best;ok(b.ev.res.filter(r=>r.c.type==='windowRatio').every(r=>r.ok),'katalog zasad: generator daje okna min. 1/8 podłogi');}
 // dopracowanie i cel „metraż na pokoje”: dopracowanie nigdy nie pogarsza, hol przycięty (twardy limit 20%)
 {const P=GN.program(W.HouserWizard.spec({storeys:'1',shape:'L',garage:'1'})),R=GN.createRun(P,{seed:1,pop:40});for(let i=0;i<25;i++)R.step();const p0=R.best.pen,b=R.polish(500);
  ok(b.pen<=p0+1e-9&&fin(b.ev.habShare)&&b.ev.habShare>.4,'dopracowanie: wynik nie gorszy ('+p0.toFixed(1)+' → '+b.pen.toFixed(1)+'), pokoje '+Math.round(b.ev.habShare*100)+'% domu');
  ok(P.conditions.some(c=>c.type==='hallShare'&&c.severity==='hard'&&c.max===.2),'dopracowanie: twardy limit holu 20%');}
 // tryb „pomieszczenia”: listy parteru i góry, wielkości, połączenia musi / może / nigdy
 {const sp=W.HouserWizard.spec({mode:'rooms',storeys:'attic',progG:{salon:1,kuchnia:1,spizarnia:1,lazienka:1,wc:1,garaz:1},progU:{sypialnia:3,lazienka:1,ensuite:1},sz:{salon:'l'},links:{'salon|sypialnia':'never','garaz|pralnia':'never'}}),P=GN.program(sp);
  ok(P.rooms.filter(r=>r.type==='sypialnia').every(r=>r.f==='upper')&&P.room('wc')?.f==='ground'&&P.room('lazienka2')?.f==='upper'&&P.room('salon').area>=38,'pomieszczenia: z list parteru i góry (piętro, wielkość)');
  ok(sp.rules.includes('ensuite')&&sp.rules.includes('pantryKitchen')&&sp.kitchen==='open'&&sp.beds===3,'pomieszczenia: zasady i pola wyliczone z połączeń');
  ok(P.conditions.some(c=>c.rule==='links'&&c.type==='noOpening'&&c.room==='kuchnia'),'pomieszczenia: kuchnia – łazienka bez drzwi (WT, twardo)');
  ok(P.conditions.some(c=>c.rule==='links'&&c.type==='adjacent'&&c.a==='wiatrolap'&&c.b==='hol'&&c.severity==='hard')&&P.conditions.some(c=>c.rule==='links'&&c.type==='adjacent'&&c.a==="garaz"&&c.b==="tech"),'sąsiedztwa: „obok” -> wspólna ściana, także z holem parteru i piętra');
  {const sp2=W.HouserWizard.spec({mode:'rooms',storeys:'1',progG:{salon:1,kuchnia:1,sypialnia:2,lazienka:1,garaz:1,gospodarcze:1},links:{'gospodarcze|kuchnia':'must','salon|sypialnia':'never'}}),P2=GN.program(sp2);
   ok(P2.room('gospodarcze')&&P2.conditions.some(c=>c.type==='adjacent'&&[c.a,c.b].sort().join()==='gospodarcze,kuchnia')&&P2.conditions.filter(c=>c.rule==='links'&&c.type==='notAdjacent'&&c.a==='salon'&&/^sypialnia/.test(c.b)).length===2&&W.HouserGenRules.linkPairs(sp2).length===W.HouserGenRules.LINKS.length,'sąsiedztwa: pom. gospodarcze, własna para (w odwrotnej kolejności), „nie obok” dla każdej sypialni')}
  const R=GN.createRun(P,{seed:1,pop:30,only:'ground'});for(let i=0;i<12;i++)R.step();const L=R.best.lay,O=L.openings.ground,g=L.grid.ground,Wd=L.W,bad=O.filter(o=>{const p=g[o.a[1]*Wd+o.a[0]],[bx,by]=o.b,q=bx<0||by<0||bx>=Wd||by>=L.H?'':g[by*Wd+bx];return ['door','opening'].includes(o.t)&&((p==='kuchnia'&&/lazienka|wc/.test(q))||(q==='kuchnia'&&/lazienka|wc/.test(p)))});
  ok(!bad.length,'pomieszczenia: generator nie stawia drzwi „nigdy” (kuchnia – łazienka)');}
 // L z poddaszem nad jednym skrzydłem: pomieszczenia parteru najpierw pod poddaszem, skrzydło parterowe tylko na resztę (bez wielkiej nadwyżki parteru)
 {const P=GN.program(W.HouserWizard.spec({mode:'rooms',storeys:'attic',shape:'L'})),want=P.rooms.filter(r=>r.f==='ground'&&r.type!=='garaz').reduce((a,r)=>a+r.area,0);let sd=7;const R=()=>(sd=(sd*16807)%2147483647)/2147483647,o=[];
  for(let i=0;i<40;i++){const g=GN.randomGenome(P,R);g.tpl=P.templates.findIndex(t=>t.L===true);const L=g.tpl>=0&&GN.build(P,g,true);if(L)o.push(L.blocks.filter(b=>b.blk!=='gar').reduce((a,b)=>a+b.w*b.h*.25,0)/want)}o.sort((a,b)=>a-b);
  ok(o.length>30&&o[o.length>>1]<1.9,'L z poddaszem: obrys parteru (z holem) w medianie '+(o[o.length>>1]||0).toFixed(2)+'× programu');
  ok(P.conditions.some(c=>c.type==='areaFit'&&c.severity==='hard'&&c.tol===.25),'oszczędność miejsca: twardo – dom najwyżej 25% większy od programu')}
 // „Dokończ układ”: namalowane pomieszczenia zostają, brakujące z listy wypełniają puste kratki
 {const FL=W.HouserFill,p0=W.HouserGrid.normalize(JSON.parse(require('fs').readFileSync(require('path').join(__dirname,'..','examples','bialy-dom-l.json'),'utf8'))),keep=new Set(['salon','wiatrolap','garaz','poza_obrysem']);
  const p={...p0,state:{...p0.state,ground:p0.state.ground.map(v=>keep.has(v)?v:null)}},pr=FL.prepare(p,'ground');
  ok(pr.ok&&pr.missing.length>=8&&pr.missing.some(r=>r.type==='hol')&&pr.missing.find(r=>r.id==='kuchnia')?.type==='kuchnia'&&Math.abs(pr.missing.reduce((a,r)=>a+r.target,0)-pr.freeArea)<.5,'dokończ układ: brakujące pomieszczenia z listy, metraże pasują do wolnego miejsca');
  ok(!FL.prepare(p0,'ground').ok&&/pustych/.test(FL.prepare(p0,'ground').msg),'dokończ układ: bez pustych kratek – komunikat');
  PENDING.push(FL.search(p,'ground',{timeMs:3000,seed:3}).then(r=>{const x=r.results[0],st=p.state.ground;
   ok(r.ok&&r.results.length>=2&&x&&st.every((v,i)=>!v||x.state[i]===v)&&x.state.every(Boolean),'dokończ układ: namalowane kratki bez zmian, puste wypełnione ('+r.evals+' układów)');
   const Wd=p.grid.width,Hd=p.grid.height,run=(i,dx,dy)=>{let c=1;const v=x.state[i],X0=i%Wd,Y0=(i/Wd)|0;for(const sg of [1,-1])for(let t=1;t<4;t++){const xx=X0+dx*sg*t,yy=Y0+dy*sg*t;if(xx<0||yy<0||xx>=Wd||yy>=Hd||x.state[yy*Wd+xx]!==v)break;c++}return c};
   const miss=new Set(pr.missing.map(m=>m.id)),cells=x.state.map((v,i)=>i).filter(i=>miss.has(x.state[i])),thin=cells.filter(i=>run(i,1,0)<4||run(i,0,1)<4);
   {let c=0;const seen=new Set();x.state.forEach((v,i)=>{if(v!=='hol'||seen.has(i))return;c++;const q=[i];seen.add(i);while(q.length){const j=q.pop(),X0=j%Wd;for(const o of [j-Wd,j+Wd,X0>0?j-1:-1,X0<Wd-1?j+1:-1])if(o>=0&&o<x.state.length&&!seen.has(o)&&x.state[o]==='hol'){seen.add(o);q.push(o)}}});ok(c<=1,'dokończ układ: bez reguły „z kilku części” hol jest jednym kawałkiem ('+c+')')}
   ok(thin.length<=cells.length*.02,'dokończ układ: bez wąskich odnóży (< 0,9 m): '+thin.length+' z '+cells.length+' kratek');
   ok(pr.missing.every(m=>x.state.includes(m.id))&&x.hardN>10&&x.hardN-x.fails>=x.hardN*.7,'dokończ układ: każde brakujące pomieszczenie na rzucie, warunki projektu '+(x.hardN-x.fails)+'/'+x.hardN)}).catch(e=>ok(false,'dokończ układ: '+e.message)))}
 // „Dokończ układ” na piętrze: tylko nad wnętrzem parteru, wejście od schodów, skosy poddasza nie liczą się do metrażu
 {const FL=W.HouserFill,p0=W.HouserGrid.normalize(JSON.parse(require('fs').readFileSync(require('path').join(__dirname,'..','examples','dom-z-poddaszem.json'),'utf8')));
  const p={...p0,state:{...p0.state,upper:p0.state.upper.map(v=>v==='schody'?v:null)}},g=p.grid,low=[];for(let i=0;i<g.width*g.height;i++)if(i%g.width<4)low.push(i);
  const pr=FL.prepare(p,'upper',{low,attic:true}),pr0=FL.prepare(p,'upper');ok(pr.ok&&pr.missing.length===7&&pr.lowArea>0&&pr0.lowArea===0&&pr.freeArea<=p0.state.ground.filter(Boolean).length*g.cellMeters**2+1e-6,'dokończ układ – piętro: wolne tylko nad parterem, skosy poza metrażem');
  PENDING.push(FL.search(p,'upper',{timeMs:2500,seed:5,low,attic:true}).then(r=>{const x=r.results[0],ins=p0.state.ground.map(Boolean);
   ok(r.ok&&x&&x.state.every((v,i)=>!v||ins[i])&&pr.missing.every(m=>x.state.includes(m.id))&&x.state.includes('schody'),'dokończ układ – piętro: wszystkie pomieszczenia, schody na miejscu, nic poza obrysem parteru')}).catch(e=>ok(false,'dokończ układ – piętro: '+e.message)))}
 // nowy dom: typowa lista pomieszczeń i podstawowe zasady (tylko istniejące pomieszczenia, typy otworów z definicji)
 {const D=W.HouserDefinition,d=D.emptyDefinition(),ids=f=>d.floors[f].rooms.map(r=>r.id),tps=d.openingTypes.map(t=>t.id);
  ok(ids('ground').length>=6&&ids('upper').length>=5&&['wiatrolap','hol','salon','kuchnia'].every(id=>ids('ground').includes(id))&&ids('upper').some(id=>/sypialnia/.test(id)),'nowy dom: podstawowa lista pomieszczeń parteru i piętra');
  ok(d.conditions.length>=15&&d.conditions.every(c=>[c.room,c.a,c.b,c.startRoom,...(c.rooms||[])].filter(Boolean).every(id=>ids(c.floor).includes(id))&&(c.types||[]).every(t=>tps.includes(t))&&JSON.stringify(D.normalizeCondition(c,d).types||null)===JSON.stringify(c.types||null)),'nowy dom: podstawowe zasady dotyczą istniejących pomieszczeń');
  const p=D.projectFromDefinition(d),pr=W.HouserFill.prepare(p,'ground');ok(pr.ok&&pr.missing.length===ids('ground').length,'nowy dom: „Dokończ układ” od razu ma co rozłożyć')}
 // „Dokończ układ” – kotwice: narysowane pokoje można lekko poprawić (przesunięcie do ~0,5 m, metraż ~12%); za mała lista – ostrzeżenie
 {const D=W.HouserDefinition,d=D.emptyDefinition();d.grid={width:56,height:44,cellMeters:.25};const p=D.projectFromDefinition(d),g=p.grid;
  for(let y=24;y<44;y++)for(let x=34;x<56;x++)p.state.ground[y*g.width+x]='salon';
  const pr=W.HouserFill.prepare(p,'ground',{adjust:true}),pr0=W.HouserFill.prepare(p,'ground');ok(pr.missing.some(r=>r.id==='salon'&&r.anchor)&&!pr0.missing.some(r=>r.id==='salon')&&/Dodaj pomieszczenia/.test(pr0.warn||''),'dokończ układ: narysowany salon jako kotwica, ostrzeżenie o za małej liście');
  PENDING.push(W.HouserFill.search(p,'ground',{timeMs:2500,seed:7,adjust:true}).then(r=>{const x=r.results[0];let sx=0,sy=0,c=0;x.state.forEach((v,i)=>{if(v==='salon'){sx+=i%g.width;sy+=(i/g.width)|0;c++}});
   const a=c*g.cellMeters**2,sh=Math.hypot(sx/c-44.5,sy/c-33.5)*g.cellMeters;ok(Math.abs(a-27.5)/27.5<=.2&&sh<=1,'dokończ układ: kotwica salonu w miejscu ('+sh.toFixed(2)+' m) i z metrażem '+a.toFixed(1)+' m²')}).catch(e=>ok(false,'kotwice: '+e.message)))}
 // reguła „pomieszczenie z kilku części”: walidator dopuszcza tyle kawałków, Dokończ układ dzieli tylko to, na co reguła pozwala
 {const D=W.HouserDefinition,d=D.emptyDefinition();d.grid={width:16,height:8,cellMeters:.25};const p=D.projectFromDefinition(d),g=p.grid;p.state.ground=p.state.ground.map((v,i)=>{const x=i%g.width;return x<4?'hol':x<12?'salon':'hol'});
  const cc=c=>W.HouserValidator.create(p).evaluate(c).ok,cont={type:'contiguousAll',floor:'ground'};
  ok(d.conditions.some(c=>c.type==='maxParts'&&c.room==='hol'&&c.value===2)&&cc(cont)&&cc({type:'maxParts',floor:'ground',room:'hol',value:2}),'kilka części: hol z 2 kawałków dozwolony regułą');
  p.definitionSnapshot={...p.definitionSnapshot,conditions:p.definitionSnapshot.conditions.filter(c=>c.type!=='maxParts')};ok(!cc(cont),'kilka części: bez reguły hol z 2 kawałków to błąd spójności');
  ok(/może mieć do 2 części/.test(D.conditionLabel(D.normalizeCondition({type:'maxParts',floor:'ground',room:'hol',value:2},d),d)),'kilka części: opis reguły')}
 // „Drzwi i okna”: dojście do każdego pomieszczenia, reguły drzwi / okien z Warunków, okna w pokojach; reguła „najwyżej N% okien od strony”
 {const p0=W.HouserGrid.normalize(JSON.parse(require('fs').readFileSync(require('path').join(__dirname,'..','examples','bialy-dom-l.json'),'utf8'))),p={...p0,openings:{...p0.openings,ground:{}}};
  const pr=W.HouserOpen.prepare(p,'ground');ok(pr.ok&&pr.rooms>=10&&pr.rules>=10,'drzwi i okna: przygotowanie ('+pr.rooms+' pomieszczeń, '+pr.rules+' reguł)');
  PENDING.push(W.HouserOpen.search(p,'ground',{timeMs:2500,seed:4}).then(r=>{const x=r.results[0],v=W.HouserValidator.create({...p,openings:{...p.openings,ground:x.openings}});
   const reach=p.definitionSnapshot.conditions.find(c=>c.type==='reachableRooms'&&c.floor==='ground');ok(x&&x.hardN>=10&&x.fails<=1&&(!reach||v.evaluate(reach).ok)&&v.evaluate({type:'validOpenings',floor:'ground'}).ok,'drzwi i okna: reguły '+(x.hardN-x.fails)+'/'+x.hardN+', dojście od wejścia, otwory na prawidłowych ścianach');
   const gv=Object.values(x.variants||{}).filter(q=>q.variant==='garage').length;ok(gv>=8&&x.win>5,'drzwi i okna: brama garażu (wariant „garage”) i okna ('+x.win.toFixed(1)+' m)')}).catch(e=>ok(false,'drzwi i okna: '+e.message)));
  const D=W.HouserDefinition,d=D.emptyDefinition();ok(d.conditions.some(c=>c.type==='maxSideGlazing'&&c.edge==='north')&&/najwyżej 20% okien/.test(D.conditionLabel(d.conditions.find(c=>c.type==='maxSideGlazing'),d)),'okna: reguła „od północy najwyżej 20% okien” w nowym domu');
  const q={...p0,openings:{...p0.openings,ground:{...p0.openings.ground}}},vq=W.HouserValidator.create(q),c1={type:'maxSideGlazing',floor:'ground',edge:'north',value:100},c0={type:'maxSideGlazing',floor:'ground',edge:'north',value:0};
  ok(vq.evaluate(c1).ok&&!vq.evaluate(c0).ok,'okna: walidator liczy udział okien od strony')}
 // barierki rysowane: typ „barierka” w ścianach; nie jest ścianą dla Konstrukcji i ilości; włącza tryb „tylko narysowane”
 {const HW=W.HouserWalls,p={walls:{upper:{'h:3:4':'rail'}},definitionSnapshot:{floorOrder:['ground','upper']}};
  ok(HW.TYPES.rail&&HW.ORDER.includes('rail')&&HW.at(p,'upper','h:3:4')==='rail'&&HW.kind(p,'upper','h:3:4')===null&&HW.hasRails(p,'upper')&&!HW.hasRails(p,'ground'),'barierki: typ „barierka”, nie konstrukcyjna, wyłącza automat tylko na swojej kondygnacji')}
 // szukanie z limitem czasu: wiele prób, postęp, wyniki z różnych prób
 {const P=GN.program(W.HouserWizard.spec({mode:'rooms',storeys:'1'}));let prog=0;const t0=Date.now();
  PENDING.push(GN.search(P,{timeMs:4000,pop:30,polish:200,fixes:[{mirror:false},{mirror:true}],onProgress:()=>prog++}).then(r=>{ok(r.pool.length>=1&&r.evals>200&&prog>0&&Date.now()-t0<9000,'szukanie: '+r.tries+' prób, '+r.evals+' układów, postęp '+prog+'×');
   const fl=x=>x.ev.hardN-x.ev.hardOk,alt=r.pool.slice(1).some(x=>fl(x)<=fl(r.pool[0])+1&&GN.layDiff(r.pool[0],x,'ground')>=.12);
   ok(r.pool.length<2||!alt||GN.layDiff(r.pool[0],r.pool[1],'ground')>=.12,'szukanie: dwa pierwsze wyniki to różne układy (pokoje przesunięte, nie lustro)')}).catch(e=>ok(false,'szukanie: '+e.message)));}
 const P=GN.program({storeys:'attic'}),Z=GN.run(P,{seed:3,pop:20,gens:4}),f=GN.run(P,{seed:3,pop:20,gens:4,conditions:P.conditions.map(c=>c.type==='hallShare'?{...c,enabled:false}:c)});ok(f.best.ev.res.every(r=>r.c.type!=='hallShare'),'generator: wyłączony warunek nie jest liczony');}

// ---------- składnia: każdy skrypt strony (pliki .js i <script> w .html) musi się dać sparsować
console.log('• składnia skryptów');
{const vm=require('vm'),walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?(['node_modules','.git'].includes(e.name)?[]:walk(path.join(d,e.name))):[path.join(d,e.name)]);
 for(const f of walk(ROOT).filter(f=>/\.(js|html)$/.test(f)&&!f.includes(path.sep+'tests'+path.sep))){const rel=path.relative(ROOT,f),src=fs.readFileSync(f,'utf8');
   const parts=f.endsWith('.js')?[src]:[...src.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*type=["']?module)[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
   for(const code of parts){let err=null;try{new vm.Script(code,{filename:rel})}catch(e){err=e.message}ok(!err,rel+': błąd składni – '+err)}}}

// ---------- 3) zapisane wyniki
const EXP=path.join(__dirname,'expected.json');
if(UPDATE||!fs.existsSync(EXP)){fs.writeFileSync(EXP,JSON.stringify(snap,null,1)+'\n');console.log('• zapisano wyniki wzorcowe: tests/expected.json')}
else{console.log('• porównanie z tests/expected.json');const exp=JSON.parse(fs.readFileSync(EXP,'utf8'));
  for(const [f,e] of Object.entries(exp)){const s=snap[f];if(!s){ok(false,f+': brak domu');continue}
    const near=(a,b,rel)=>Math.abs(a-b)<=Math.max(1,Math.abs(b)*rel);
    ok(Math.abs(s.overall-e.overall)<=.05,f+': ocena ogólna '+e.overall+' → '+s.overall);
    for(const k of ['cost','Qh','bills','area'])ok(near(s[k],e[k],.005),f+': '+k+' '+e[k]+' → '+s[k]);
    for(const [m,v] of Object.entries(e.mods))ok(v==null?s.mods[m]==null:Math.abs((s.mods[m]??-99)-v)<=.05,f+': '+m+' '+v+' → '+s.mods[m])}}
Promise.all(PENDING).then(()=>{console.log('\n'+(fails?'✗ '+fails+' błędów, ':'✓ ')+passes+' sprawdzeń OK');process.exit(fails?1:0)});
