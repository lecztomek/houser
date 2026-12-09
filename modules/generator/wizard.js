// Silnik kreatora domu: odpowiedzi z ekranów + zależności między opcjami -> plik założeń domu (spec) dla generatora.
// Konfigurator: wybór jednej opcji pokazuje, chowa, blokuje albo wymusza inne (CONFIG). Generator (engine.js) dostaje
// gotowy, spójny plik założeń i robi z niego dom – nie wie nic o ekranach ani zależnościach.
// HouserWizard.configure(raw) -> {spec, hidden:Set, disabled:Map(poz→dlaczego), forced:Map(pytanie→dlaczego)}
// HouserWizard.spec(raw) -> plik założeń {kind:'houser-house-spec', version, ...odpowiedzi}; HouserWizard.read(json) -> odpowiedzi z pliku
// Wymaga rules.js (pytania) i engine.js (wartości domyślne i zakresy).
(function(global){
  const RU=global.HouserGenRules,x=(a,k)=>(a.extras||[]).includes(k),rl=(a,k)=>(a.rules||[]).includes(k);
  // zależności między opcjami: wybór jednej opcji pokazuje, chowa, blokuje albo wymusza inne
  // pozycja: 'pytanie' (całe pytanie) albo 'pytanie:wartość' (jedna odpowiedź). hide – nie pokazujemy (i nie liczymy),
  // disable – widać, ale nie da się wybrać (why – dlaczego), force – ustawione na stałe (why – przez co).
  // configure() stosuje je do skutku: zablokowana albo ukryta odpowiedź wypada, wymuszona się ustawia.
  const CONFIG=[
    {when:a=>a.storeys==='attic',disable:['roofStyle:flat'],why:'poddasze potrzebuje dachu skośnego'},
    {when:a=>a.roofStyle==='flat',disable:['winStyle:barn'],why:'przeszklony szczyt potrzebuje dachu dwuspadowego'},
    {when:a=>a.roofStyle==='flat',hide:['wingRoof'],force:{wingRoof:'flat'},why:'dach płaski – skrzydło też płaskie'},
    {when:a=>a.shape!=='L'&&a.garage==='0',hide:['wingRoof']},
    {when:a=>a.storeys==='1',hide:['extras:mezz','extras:guest'],why:'w domu parterowym'},
    {when:a=>a.garage==='0',hide:['rules:garageUtility']},
    {when:a=>!x(a,'pantry'),hide:['rules:pantryKitchen']},
    {when:a=>!x(a,'dress'),hide:['rules:dressMaster']},
    {when:a=>a.mode!=='rooms'&&(!x(a,'bath2')||a.storeys!=='1'),hide:['rules:ensuite']},
    {when:a=>a.storeys!=='1',hide:['rules:masterQuiet']},
    {when:a=>a.storeys==='1',hide:['rules:bathOverBath']},
    {when:a=>!x(a,'laundry'),hide:['cat:prLaundry']},
    {when:a=>a.garage==='0',hide:['cat:prGarageBed']},
    {when:a=>rl(a,'salonCorner'),hide:['cat:alTwoSides'],why:'salon na rogu – już obowiązkowo'},
    {when:a=>rl(a,'diningSalon'),force:{kitchen:'open'},why:'osobna jadalnia – kuchnia otwarta na jadalnię'},
    {when:a=>x(a,'mezz'),force:{winStyle:a=>a.winStyle==='sparse'||a.winStyle==='classic'?'barn':a.winStyle},why:'antresola – salon z dużym przeszkleniem'}
  ];

  function configure(raw){const G=global.HouserGen;let a=G.answers(raw);const hidden=new Set(),disabled=new Map(),forced=new Map(),Q=Object.fromEntries(RU.QUESTIONS.map(q=>[q.id,q]));
    for(let pass=0;pass<6;pass++){let ch=false;hidden.clear();disabled.clear();forced.clear();
      for(const r of CONFIG){if(!r.when(a))continue;for(const k of r.hide||[])hidden.add(k);for(const k of r.disable||[])disabled.set(k,r.why||'');
        for(const [k,v0] of Object.entries(r.force||{})){const v=typeof v0==='function'?v0(a):v0;forced.set(k,r.why||'');if(String(a[k])!==String(v)){a[k]=v;ch=true}}}
      // ukryte / zablokowane odpowiedzi wypadają: z listy – usuwamy; z wyboru – pierwsza dozwolona
      for(const k of [...hidden,...disabled.keys()]){const [q,v]=k.split(':');if(v==null||!Q[q])continue;
        if(Array.isArray(a[q])){if(a[q].includes(v)){a[q]=a[q].filter(y=>y!==v);ch=true}}
        else if(String(a[q])===v){const ok=(Q[q].options||[]).map(o=>String(o[0])).find(o=>!hidden.has(q+':'+o)&&!disabled.has(q+':'+o));if(ok!=null&&ok!==v){a[q]=ok;ch=true}}}
      if(!ch)break}
    return {spec:{kind:'houser-house-spec',version:1,...a},hidden,disabled,forced}}
  const spec=raw=>configure(raw).spec;
  // plik założeń -> odpowiedzi (np. wczytany plik); nieznane pola pomijamy
  function read(o){if(!o||o.kind!=='houser-house-spec')throw new Error('To nie jest plik założeń domu.');const out={};for(const q of RU.QUESTIONS)if(o[q.id]!=null)out[q.id]=o[q.id];for(const k of ['mode','progG','progU','links','sz'])if(o[k]!=null)out[k]=o[k];return out}
  global.HouserWizard={CONFIG,configure,spec,read};
})(typeof window!=='undefined'?window:globalThis);
