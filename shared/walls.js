// Ściany rysowane w Układzie pomieszczeń (kreskami po krawędziach kratek, jak okna).
// project.walls = {<kondygnacja>: {'h:x:y'|'v:x:y': typ}}
// Bez wpisu – ściana domyślna na granicy pomieszczeń (grubość z ustawień Wnętrza 3D: działowa / zewnętrzna).
// Typ 'none' = brak ściany między pomieszczeniami (otwarta przestrzeń, np. kuchnia z salonem).
// Ścianę można też postawić w środku jednego pomieszczenia (np. ścianka przy garderobie).
(function(global){
  const TYPES={
    none:{name:'Brak ściany (otwarte)',short:'brak',t:0,color:'#94a3b8'},
    gk:{name:'Ścianka g-k 10 cm',short:'g-k 10',t:.10,light:true,color:'#94a3b8'},
    p12:{name:'Działowa murowana 12 cm',short:'działowa 12',t:.12,light:true,color:'#64748b'},
    n25:{name:'Nośna 25 cm',short:'nośna 25',t:.25,bearing:true,color:'#334155'},
    z44:{name:'Zewnętrzna 44 cm (z ociepleniem)',short:'zewn. 44',t:.44,bearing:true,ext:true,color:'#0f172a'},
    rail:{name:'Barierka / balustrada (np. przy pustce, schodach, loggii)',short:'barierka',t:.05,rail:true,color:'#0ea5e9'}};
  const ORDER=['p12','gk','n25','z44','rail','none'];
  // starsze projekty: ściany oznaczone w module Konstrukcja (structure.wallKind, parter) – nośna = 'n25', lekka = 'p12'
  const OLD={bearing:'n25',light:'p12'};
  function at(project,floor,key){const t=project?.walls?.[floor]?.[key];if(TYPES[t])return t;
    const lo=project?.definitionSnapshot?.floorOrder?.[0]||'ground',k=floor===lo?project?.structure?.wallKind?.[key]:null;return OLD[k]||null}
  // grubość ściany na krawędzi [m]: jawna albo null (domyślna)
  function thickness(project,floor,key){const t=at(project,floor,key);return t?TYPES[t].t:null}
  // rodzaj dla Konstrukcji: 'bearing' | 'light' | null (bez jawnej ściany)
  function kind(project,floor,key){const t=at(project,floor,key);return !t||t==='none'||t==='rail'?null:TYPES[t].bearing?'bearing':'light'}
  // czy na kondygnacji są narysowane barierki (barierki są tylko rysowane, bez automatu)
  function hasRails(project,floor){return Object.values(project?.walls?.[floor]||{}).includes('rail')}
  // podsumowanie: długości ścian jawnych wg typu [m]
  function summary(project){const g=project?.grid||project?.definitionSnapshot?.grid,c=+g?.cellMeters||.5,out={};
    for(const f of Object.keys(project?.walls||{}))for(const t of Object.values(project.walls[f]||{}))if(TYPES[t])out[t]=(out[t]||0)+c;return out}
  global.HouserWalls={TYPES,ORDER,at,thickness,kind,summary,hasRails};
})(typeof window!=='undefined'?window:globalThis);
