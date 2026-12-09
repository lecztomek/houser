// Reguły generatora układu – same dane, bez logiki rysowania. Rozwijanie generatora = dopisanie wpisu tutaj.
//  TYPES     – rodzaje pomieszczeń (wymiary minimalne, proporcje, okno, z kim drzwi, w jakich strefach mogą stać)
//  QUESTIONS – ankieta (pytania i odpowiedzi domyślne)
//  ROOMS     – jakie pomieszczenia wynikają z odpowiedzi (kiedy, ile m², na której kondygnacji; floor 'flex' = generator wybiera)
//  RULES     – ogólne reguły: z odpowiedzi i listy pomieszczeń powstają warunki (format modułu Warunki + typy generatora)
// Funkcje w regułach dostają: a – odpowiedzi, r – pomieszczenie {id,type,t(rodzaj),name,area,floor}, P – program {rooms, has(id), side(rel)}
(function(global){
  // strefy w schematach: front – pas od wejścia, garden – pas od ogrodu, hall – pas korytarza, gar – blok garażu
  // blk: day / night / any / gar – w którym bloku (dzienny / nocny) może stać w schematach z podziałem na bloki
  // pass – można przez nie przejść dalej (hol, salon, kuchnia…); przez sypialnię czy łazienkę do innego pokoju się nie chodzi
  // hst – drzwi tarasowe od ogrodu; link – rodzaj połączenia z holem ('opening' = przejście bez drzwi)
  const TYPES={
    wiatrolap:{name:'Wiatrołap',color:'#a8a29e',pass:true,minW:1.5,asp:2.6,door:['hol','salon'],zones:['front','hall'],blk:'any',win:.5},
    hol:{name:'Hol',color:'#d6d3d1',pass:true,minW:1.2,hall:true},
    hol_gora:{name:'Hol',color:'#d6d3d1',pass:true,minW:1.2,hall:true},
    salon:{name:'Salon z jadalnią',color:'#22c55e',pass:true,hst:true,link:'opening',minW:3.6,asp:2.3,hab:true,door:['hol','wiatrolap'],zones:['garden'],blk:'day'},
    kuchnia:{name:'Kuchnia',color:'#14b8a6',pass:true,minW:2.4,asp:2.6,hab:true,door:['salon','hol'],zones:['garden','front','hall'],blk:'day'},
    spizarnia:{name:'Spiżarnia',color:'#eab308',minW:1.0,asp:3,door:['kuchnia','salon','hol'],zones:['front','garden','hall','gar'],blk:'day'},
    wc:{name:'WC',color:'#60a5fa',minW:1.2,asp:2.6,door:['hol','wiatrolap'],zones:['front','hall'],blk:'day',win:.3,wet:true},
    lazienka_p:{name:'Łazienka',color:'#3b82f6',minW:1.8,asp:2.4,door:['hol'],zones:['front','hall','garden'],blk:'any',win:.4,wet:true},
    tech:{name:'Pom. techniczne',color:'#64748b',pass:true,minW:1.5,asp:2.8,door:['hol','garaz','wiatrolap','kuchnia'],zones:['front','hall','gar'],blk:'day',win:.3,wet:true},
    gabinet:{name:'Gabinet',color:'#f59e0b',minW:2.4,asp:2.2,hab:true,door:['hol','hol_gora','salon'],zones:['front','garden','hall'],blk:'any'},
    gosc:{name:'Pokój gościnny',color:'#fb923c',minW:2.6,asp:2.2,hab:true,door:['hol'],zones:['front','garden','hall'],blk:'any'},
    pralnia:{name:'Pralnia',color:'#94a3b8',minW:1.5,asp:2.8,door:['hol','hol_gora','tech','garaz','lazienka'],zones:['front','hall','gar','garden'],blk:'any',win:.3,wet:true},
    garaz:{name:'Garaż',color:'#78716c',pass:true,minW:3.0,asp:2.4,door:['tech','hol','wiatrolap','pralnia'],zones:['gar'],blk:'gar'},
    sypialnia:{name:'Sypialnia',color:'#ef4444',minW:2.7,asp:2.1,hab:true,door:['hol','hol_gora'],zones:['front','garden','hall'],blk:'night'},
    lazienka:{name:'Łazienka',color:'#3b82f6',minW:1.8,asp:2.4,door:['hol_gora','hol'],zones:['front','garden','hall'],blk:'night',win:.4,wet:true},
    garderoba:{name:'Garderoba',color:'#a16207',minW:1.4,asp:3,door:['sypialnia1','hol_gora','hol'],zones:['front','garden','hall'],blk:'night'},
    jadalnia:{name:'Jadalnia',color:'#84cc16',pass:true,link:'opening',minW:2.8,asp:2.2,hab:true,door:['salon','kuchnia','hol'],zones:['garden','front','hall'],blk:'day'},
    gospodarcze:{name:'Pom. gospodarcze',color:'#8b8178',minW:1.2,asp:3,door:['hol','hol_gora','garaz','tech','kuchnia'],zones:['front','hall','gar'],blk:'day'},
    pustka:{name:'Pustka nad salonem',color:'#e5e7eb',minW:2.4,asp:3,zones:['garden'],blk:'any',void:true}
  };
  const SIDE_OPTS=[['N','północ'],['E','wschód'],['S','południe'],['W','zachód']];
  // katalog reguł do zaznaczenia (krok 3 kreatora) – każda zaznaczona reguła jest twarda (wariant, który jej nie spełnia, odpada)
  const RULE_OPTS=[['salonCorner','Salon na rogu – okna na dwie strony'],['salonHall','Wejście do salonu z holu'],['diningSalon','Osobna jadalnia obok salonu i kuchni'],
    ['kitchenHall','Wejście do kuchni z holu (zakupy nie przez salon)'],['pantryKitchen','Spiżarnia z wejściem z kuchni'],['bedsHall','Sypialnie wchodzą z holu (nie przez salon ani kuchnię)'],
    ['ensuite','Łazienka przy sypialni głównej (wejście z sypialni)'],['dressMaster','Garderoba z wejściem z sypialni głównej'],['masterQuiet','Sypialnia główna nie graniczy z salonem'],
    ['masterGarden','Sypialnia główna od ogrodu'],['bathOverBath','Łazienka piętra nad łazienką / kuchnią parteru (krótkie piony)'],['garageUtility','Z garażu do domu przez pom. techniczne']];
  // katalog zasad: [id, krótka nazwa, opis, źródło] – domyślnie wszystkie włączone
  const CAT_OPTS=[['wtWindows','Okna min. 1/8 podłogi','w każdym pokoju','WT 2021'],['wtKitchenWin','Kuchnia z oknem','aneks może bez – wtedy wentylacja','WT 2021'],['wtSizes','Minimalne metraże','salon ≥ 16 m², sypialnia ≥ 8 m²','WT 2021'],['wtWcKitchen','Łazienka nie z kuchni','bez wejścia z kuchni i spiżarni','WT 2021'],
    ['alTwoSides','Salon z dwóch stron','światło z dwóch stron','Alexander'],['alGradient','Sypialnie w głębi','nie przy wejściu','Alexander'],
    ['prKitchenNear','Kuchnia blisko wejścia','zakupy – do 9 m','praktyka'],['prWet','Mokre razem','kuchnia, łazienki, pralnia – krótkie instalacje','praktyka'],['prLaundry','Pralnia przy łazience','albo przy technicznym / holu','praktyka'],['prGarageBed','Garaż nie przy sypialni','hałas, spaliny','praktyka'],['prQuietBeds','Sypialnie nie od ulicy','cisza','praktyka']];
  // step – krok kreatora: bryla / program / reguly / okna / decyzje
  const QUESTIONS=[
    {id:'storeys',step:'bryla',label:'Kondygnacje',type:'choice',def:'1',options:[['1','parterowy'],['attic','z poddaszem użytkowym'],['full','piętrowy (pełne piętro)']]},
    {id:'shape',step:'bryla',label:'Kształt bryły',type:'choice',def:'any',options:[['any','dowolny – niech generator wybierze'],['rect','prostokąt'],['barn','stodoła (wąski, długi)'],['L','w kształcie L (część może być parterowa)']]},
    {id:'areaMin',step:'bryla',label:'Powierzchnia użytkowa od (m²)',type:'number',min:0,max:400,def:0,ph:'policz z liczby osób'},
    {id:'areaMax',step:'bryla',label:'Powierzchnia użytkowa do (m²)',type:'number',min:0,max:400,def:0,ph:'policz z liczby osób'},
    {id:'roofStyle',step:'bryla',label:'Styl domu i dachu',type:'choice',def:'barn',options:[['barn','nowoczesna stodoła – 40°, bez okapów, biała rama'],['classic','klasyczny – 35°, dachówka, okapy'],['flat','nowoczesny z płaskim dachem']]},
    {id:'wingRoof',step:'bryla',label:'Dach skrzydła L i garażu',type:'choice',def:'flat',options:[['flat','płaski (grafitowe skrzydło)'],['same','taki sam jak dom']]},
    {id:'entrance',step:'bryla',label:'Wejście do domu od strony',type:'choice',def:'N',options:SIDE_OPTS},
    {id:'garden',step:'bryla',label:'Ogród (salon, taras) od strony',type:'choice',def:'S',options:SIDE_OPTS},
    {id:'persons',step:'program',label:'Ile osób będzie mieszkać',type:'number',min:1,max:10,def:4},
    {id:'beds',step:'program',label:'Ile sypialni',type:'number',min:1,max:6,def:3},
    {id:'kitchen',step:'program',label:'Kuchnia',type:'choice',def:'open',options:[['open','otwarta na salon (aneks)'],['closed','osobna, zamykana']]},
    {id:'garage',step:'program',label:'Garaż w bryle domu',type:'choice',def:'1',options:[['0','bez garażu'],['1','na 1 auto'],['2','na 2 auta']]},
    {id:'extras',step:'program',label:'Dodatkowo',type:'multi',def:['pantry','dress','laundry','bath2'],options:[['office','gabinet'],['guest','pokój gościnny na parterze'],['pantry','spiżarnia'],['dress','garderoba przy sypialni'],['laundry','pralnia'],['bath2','druga łazienka (przy sypialni głównej)'],['mezz','antresola – pustka nad salonem']]},
    {id:'rules',step:'reguly',label:'Reguły układu (zaznaczone są obowiązkowe)',type:'multi',def:['salonHall','kitchenHall','bedsHall','ensuite','masterQuiet','garageUtility','pantryKitchen','bathOverBath'],options:RULE_OPTS},
    {id:'salonMin',step:'reguly',label:'Salon z jadalnią – co najmniej (m², puste = auto)',type:'number',min:0,max:120,def:0,ph:'auto'},
    {id:'masterMin',step:'reguly',label:'Sypialnia główna – co najmniej (m², puste = auto)',type:'number',min:0,max:60,def:0,ph:'auto'},
    {id:'stairs',step:'uklad',label:'Schody',type:'cards',def:'straight',options:[['straight','Proste','jeden bieg – najtańsze, najmniej miejsca w szerokości'],['L','L ze spocznikiem','zakręt 90°, wygodne'],['U','Dwubiegowe U','zawracające, krótkie'],['spiral','Kręcone','mało miejsca, mniej wygodne']]},
    {id:'stairsPlace',step:'uklad',label:'Gdzie schody',type:'choice',def:'hall',options:[['hall','w holu'],['salon','w salonie'],['any','gdzie pasuje']]},
    {id:'stairsUnder',step:'uklad',label:'Pod schodami',type:'choice',def:'open',options:[['open','ażurowe (otwarte)'],['closed','zabudowane – schowek']]},
    {id:'cat',step:'uklad',label:'Katalog zasad',type:'multi',def:CAT_OPTS.map(o=>o[0]),options:CAT_OPTS},
    {id:'prefs',step:'uklad',label:'Strony świata (kreator stara się, ale nie wymusza)',type:'multi',def:['northUtil','salonSW','bedsES','kitchenNE'],options:[['northUtil','Garaż, techniczne, spiżarnia, łazienki – nie od południa'],['salonSW','Salon od południa albo zachodu'],['bedsES','Sypialnie od wschodu albo południa'],['kitchenNE','Kuchnia od północy albo wschodu']]},
    {id:'winStyle',step:'okna',label:'Styl okien',type:'cards',def:'barn',options:[['barn','Nowoczesna stodoła','przeszklony szczyt salonu od ogrodu, okna pod dach w szczytach, wąskie pionowe okna w ścianach bocznych'],
      ['glass','Przeszklenia od ogrodu','pokoje od ogrodu z oknami do podłogi, salon z szerokim HST'],['sparse','Oszczędnie od wejścia','od ulicy małe okna i naświetla, duże okna od ogrodu'],['classic','Klasyczne','równe okna na jednej linii nadproży']]},
    {id:'heat',step:'decyzje',label:'Ogrzewanie',type:'choice',def:'hp_air',options:[['hp_air','pompa ciepła powietrze–woda'],['hp_ground','pompa ciepła gruntowa'],['gas','kocioł gazowy kondensacyjny']]},
    {id:'pv',step:'decyzje',label:'Fotowoltaika',type:'choice',def:'yes',options:[['yes','tak – moc dobrana automatycznie'],['no','bez fotowoltaiki']]},
    {id:'vent',step:'decyzje',label:'Wentylacja',type:'choice',def:'mech',options:[['mech','rekuperacja'],['grav','grawitacyjna']]},
    {id:'std',step:'decyzje',label:'Standard wykończenia',type:'choice',def:'std',options:[['eco','ekonomiczny'],['std','standard'],['high','podwyższony']]}
  ];
  const STEPS=[['bryla','Bryła i metraż'],['program','Program'],['reguly','Reguły'],['okna','Okna'],['decyzje','Decyzje']];
  // wielkość domu: k < 1 – mały dom (ściskamy), k > 1 – duży (więcej luzu)
  const sizeK=P=>{const t=P.rooms.filter(r=>r.type!=='garaz'&&r.type!=='pustka').reduce((s,r)=>s+r.area,0);return Math.max(.8,Math.min(1.3,t/140))};
  const one=a=>a.storeys==='1',x=(a,k)=>(a.extras||[]).includes(k),rl=(a,k)=>(a.rules||[]).includes(k),pf=(a,k)=>(a.prefs||[]).includes(k),ct=(a,k)=>(a.cat||[]).includes(k),tOf0=r=>TYPES[r.type]||{};
  // pomieszczenia z odpowiedzi; floor: 'ground' | 'upper' | 'night' (sypialnie: piętro albo parter w parterowym) | 'flex' (generator wybiera)
  const ROOMS=[
    {id:'wiatrolap',type:'wiatrolap',floor:'ground',area:()=>4.5},
    {id:'salon',type:'salon',floor:'ground',area:a=>Math.max(rl(a,'diningSalon')?12+2*a.persons:(a.kitchen==='open'?18:19)+3*a.persons,(+a.salonMin||0)*1.05),name:a=>rl(a,'diningSalon')?'Salon':'Salon z jadalnią'},
    {id:'jadalnia',type:'jadalnia',floor:'ground',when:a=>rl(a,'diningSalon'),area:a=>8+1.5*a.persons},
    // kuchnia zawsze osobnym pomieszczeniem; otwarta = szerokie przejście bez drzwi do salonu
    {id:'kuchnia',type:'kuchnia',floor:'ground',area:a=>a.kitchen==='open'?10:11,name:a=>a.kitchen==='open'?'Aneks kuchenny':'Kuchnia'},
    {id:'spizarnia',type:'spizarnia',floor:'ground',when:a=>x(a,'pantry')||rl(a,'pantryKitchen'),area:()=>3},
    {id:'tech',type:'tech',floor:'ground',area:a=>+a.garage?4.5:6},
    {id:'garaz',type:'garaz',floor:'ground',when:a=>+a.garage>0,area:a=>+a.garage===1?20:36},
    {id:'wc',type:'wc',floor:'ground',when:a=>one(a)?(!x(a,'bath2')&&a.beds>=3):!(x(a,'bath2')||x(a,'guest')),area:a=>one(a)?2.5:3},
    {id:'lazienka_p',type:'lazienka_p',floor:'ground',when:a=>!one(a)&&(x(a,'bath2')||x(a,'guest')),area:()=>4.5},
    {id:'gabinet',type:'gabinet',floor:'flex',when:a=>x(a,'office'),area:()=>10},
    {id:'gosc',type:'gosc',floor:'ground',when:a=>!one(a)&&x(a,'guest'),area:()=>11},
    {id:'sypialnia{i}',type:'sypialnia',floor:'night',repeat:a=>a.beds,area:(a,i)=>i===1?Math.max(15,(+a.masterMin||0)*1.05):11.5,name:(a,i)=>i===1?'Sypialnia główna':'Sypialnia '+i},
    {id:'lazienka',type:'lazienka',floor:'night',area:()=>7},
    {id:'lazienka2',type:'lazienka_p',floor:'night',when:a=>one(a)&&(x(a,'bath2')||rl(a,'ensuite')),area:()=>4.5,name:()=>'Łazienka przy sypialni',blk:'night',door:['sypialnia1','hol']},
    {id:'garderoba',type:'garderoba',floor:'night',when:a=>x(a,'dress')||rl(a,'dressMaster'),area:()=>5},
    {id:'pralnia',type:'pralnia',floor:'flex',when:a=>x(a,'laundry'),area:()=>4},
    {id:'pustka',type:'pustka',floor:'upper',when:a=>!one(a)&&x(a,'mezz'),area:(a,i,P)=>Math.max(9,Math.round((P.room('salon')?.area||30)*.38))}
  ];
  const D={N:'north',E:'east',S:'south',W:'west'},PL={N:'północ',E:'wschód',S:'południe',W:'zachód'};
  const f1=v=>(Math.round(v*10)/10).toLocaleString('pl-PL');
  // warunki: each – dla każdego pomieszczenia spełniającego warunek; when – raz, jeśli spełnione; make – warunek albo lista warunków
  // floor:'auto' – kondygnacja pomieszczenia (dla pomieszczeń, które generator może przenieść)
  const RULES=[
    {id:'minArea',group:'Powierzchnie',each:r=>!r.t.void,make:r=>({type:'minArea',severity:'hard',room:r.id,value:Math.round(r.area*.82*2)/2,label:r.name+': min. '+f1(r.area*.82)+' m²'})},
    // zaplecze – maks. 125% programu; pokoje mieszkalne mogą być większe (cel: metraż na pokoje), ale bez przesady – maks. 160%
    {id:'maxArea',group:'Powierzchnie',each:r=>!r.t.void,make:r=>{const k=r.t.hab?1.6:1.25;return {type:'maxArea',severity:'medium',room:r.id,value:Math.round(r.area*k*2)/2,label:r.name+': maks. '+f1(r.area*k)+' m² (bez marnowania miejsca)'}}},
    {id:'minWidth',group:'Szerokości',each:r=>!r.t.void,make:(r,a,P)=>{const k=sizeK(P),m=r.id==='sypialnia1'?Math.round((k<.95?2.9:k>1.15?3.2:3)*10)/10:r.t.minW;return {type:'minRoomWidth',severity:'hard',room:r.id,meters:m,label:r.name+': szerokość min. '+f1(m)+' m'}}},
    {id:'window',group:'Światło',each:r=>r.t.hab,make:r=>({type:'edge',severity:'hard',room:r.id,edge:'any',label:r.name+': przy ścianie zewnętrznej (okno)'})},
    {id:'salonGarden',group:'Strony świata',each:r=>r.type==='salon',make:(r,a)=>[{type:'edge',severity:'hard',room:r.id,edge:D[a.garden],label:'Salon od ogrodu ('+PL[a.garden]+')'},
      {type:'edgeLengthMin',severity:'medium',room:r.id,edge:D[a.garden],meters:3.5,label:'Salon: min. 3,5 m ściany od ogrodu (przeszklenie, taras)'}]},
    {id:'entrance',group:'Strony świata',each:r=>r.type==='wiatrolap',make:(r,a)=>({type:'edge',severity:'hard',room:r.id,edge:D[a.entrance],label:'Wejście od strony: '+PL[a.entrance]})},
    {id:'garageGate',group:'Strony świata',each:r=>r.type==='garaz',make:(r,a)=>({type:'edge',severity:'hard',room:r.id,edge:D[a.entrance],label:'Brama garażu od strony wjazdu ('+PL[a.entrance]+')'})},
    {id:'kitchenSalon',group:'Sąsiedztwa',when:(a,P)=>P.has('kuchnia'),make:(r,a)=>a.kitchen==='open'?{type:'sharedEdgeMin',severity:'hard',floor:'ground',a:'kuchnia',b:'salon',meters:2.5,label:'Aneks kuchenny otwarty na salon (min. 2,5 m wspólnej ściany)'}:{type:'adjacent',severity:'medium',floor:'ground',a:'kuchnia',b:'salon',label:'Kuchnia obok salonu'}},
    {id:'pantryKitchen',group:'Sąsiedztwa',when:(a,P)=>P.has('spizarnia'),make:(r,a,P)=>({type:'openingBetween',severity:rl(a,'pantryKitchen')?'hard':'medium',floor:'ground',a:'spizarnia',b:'kuchnia',types:['door'],meters:.9,label:'Spiżarnia z wejściem z kuchni'})},
    {id:'dressBed',group:'Sąsiedztwa',when:(a,P)=>P.has('garderoba'),make:(r,a)=>({type:'openingBetween',severity:rl(a,'dressMaster')?'hard':'soft',floor:'auto',a:'garderoba',b:'sypialnia1',types:['door'],meters:.9,label:'Garderoba z wejściem z sypialni głównej'})},
    {id:'garageHouse',group:'Sąsiedztwa',when:(a,P)=>P.has('garaz'),make:(r,a)=>rl(a,'garageUtility')?{type:'doorFrom',gen:true,severity:'hard',floor:'ground',room:'garaz',from:['tech','pralnia'],types:['door'],meters:.8,label:'Z garażu do domu przez pom. techniczne albo pralnię'}:{type:'adjacent',severity:'soft',floor:'ground',a:'garaz',b:'tech',label:'Z garażu do domu przez pom. techniczne'}},
    {id:'quietBed',group:'Akustyka',when:a=>one(a),make:(r,a)=>({type:'notAdjacent',severity:rl(a,'masterQuiet')?'hard':'soft',floor:'ground',a:'salon',b:'sypialnia1',label:'Sypialnia główna nie przy salonie (cisza)'})},
    {id:'quietMezz',group:'Akustyka',when:(a,P)=>P.has('pustka'),make:()=>({type:'notAdjacent',severity:'soft',floor:'upper',a:'sypialnia1',b:'pustka',label:'Sypialnia główna nie przy pustce (cisza)'})},
    {id:'techWall',group:'Instalacje',when:(a,P)=>P.has('tech'),make:()=>({type:'edge',severity:'medium',floor:'ground',room:'tech',edge:'any',label:'Techniczne przy ścianie zewnętrznej (czerpnia, wyrzut spalin)'})},
    {id:'wetStack',group:'Instalacje',when:a=>!one(a),make:(r,a)=>({type:'overlapMin',severity:rl(a,'bathOverBath')?'hard':'medium',upperFloor:'upper',upperRoom:'lazienka',lowerFloor:'ground',lowerRooms:['wc','lazienka_p','tech','spizarnia','kuchnia','pralnia','wiatrolap','hol'],ratio:.6,label:'Łazienka piętra nad pomieszczeniami mokrymi / holem (krótkie piony)'})},
    {id:'mezzOver',group:'Antresola',when:(a,P)=>P.has('pustka'),make:()=>[{type:'overlapMin',severity:'hard',upperFloor:'upper',upperRoom:'pustka',lowerFloor:'ground',lowerRooms:['salon'],ratio:1,label:'Pustka (antresola) w całości nad salonem'},
      {type:'sharedEdgeMin',severity:'medium',floor:'upper',a:'pustka',b:'hol_gora',meters:1.5,label:'Antresola: z holu piętra widok na salon (min. 1,5 m)'}]},
    // ---------- reguły zaznaczone w kreatorze (twarde)
    {id:'r:salonCorner',group:'Reguły kreatora',when:a=>rl(a,'salonCorner'),make:()=>({type:'corner',gen:true,severity:'hard',floor:'ground',room:'salon',label:'Salon na rogu – okna na dwie strony'})},
    {id:'r:salonHall',group:'Reguły kreatora',when:a=>rl(a,'salonHall'),make:()=>({type:'doorFrom',gen:true,severity:'hard',floor:'ground',room:'salon',from:['hol','wiatrolap'],types:['door','opening'],meters:.9,label:'Wejście do salonu z holu'})},
    {id:'r:diningSalon',group:'Reguły kreatora',when:a=>rl(a,'diningSalon'),make:()=>[{type:'openingBetween',severity:'hard',floor:'ground',a:'jadalnia',b:'salon',types:['opening','door'],meters:1.5,label:'Jadalnia otwarta na salon'},
      {type:'adjacent',severity:'hard',floor:'ground',a:'jadalnia',b:'kuchnia',label:'Jadalnia obok kuchni'}]},
    {id:'r:kitchenHall',group:'Reguły kreatora',when:a=>rl(a,'kitchenHall'),make:()=>({type:'doorFrom',gen:true,severity:'hard',floor:'ground',room:'kuchnia',from:['hol','wiatrolap'],types:['door','opening'],meters:.8,label:'Wejście do kuchni z holu (zakupy nie przez salon)'})},
    {id:'r:bedsHall',group:'Reguły kreatora',when:a=>rl(a,'bedsHall'),each:r=>r.type==='sypialnia',make:(r,a,P)=>({type:'openingBetween',severity:'hard',a:P.one?'hol':'hol_gora',b:r.id,types:['door'],meters:.9,label:r.name+': drzwi z holu'})},
    {id:'r:ensuite',group:'Reguły kreatora',when:(a,P)=>rl(a,'ensuite')&&P.has('lazienka2'),make:()=>({type:'openingBetween',severity:'hard',floor:'auto',a:'lazienka2',b:'sypialnia1',types:['door'],meters:.8,label:'Łazienka przy sypialni głównej – wejście z sypialni'})},
    {id:'r:masterGarden',group:'Reguły kreatora',when:a=>rl(a,'masterGarden'),make:(r,a)=>({type:'edge',severity:'hard',floor:'auto',room:'sypialnia1',edge:D[a.garden],label:'Sypialnia główna od ogrodu ('+PL[a.garden]+')'})},
    {id:'areaRange',group:'Powierzchnie',when:a=>a.areaMin>0||a.areaMax>0,make:(r,a)=>({type:'areaRange',gen:true,severity:'hard',min:a.areaMin,max:a.areaMax,label:'Powierzchnia użytkowa '+(a.areaMin?'od '+a.areaMin+' ':'')+(a.areaMax?'do '+a.areaMax+' ':'')+'m²'})},
    // ---------- zawsze: wejście
    {id:'entryHall',group:'Komunikacja',when:(a,P)=>P.has('wiatrolap'),make:()=>({type:'openingBetween',severity:'hard',floor:'ground',a:'wiatrolap',b:'hol',types:['door','opening'],meters:.8,label:'Wiatrołap łączy się z holem'})},
    // ---------- katalog zasad (do wyłączenia w kreatorze; a.cat – lista włączonych). Źródła: WT 2021, Neufert, Alexander „A Pattern Language”, praktyka projektowa
    {id:'c:wtWindows',group:'Katalog: WT',when:a=>ct(a,'wtWindows'),each:r=>tOf0(r).hab&&r.type!=='pustka',make:r=>({type:'windowRatio',gen:true,severity:'hard',room:r.id,ratio:.125,label:r.name+': okna min. 1/8 podłogi (WT)'})},
    {id:'c:wtKitchenWin',group:'Katalog: WT',when:(a,P)=>ct(a,'wtKitchenWin')&&P.has('kuchnia'),make:(r,a)=>({type:'edge',severity:a.kitchen==='closed'?'hard':'medium',floor:'ground',room:'kuchnia',edge:'any',label:'Kuchnia z oknem (WT)'})},
    {id:'c:wtSizes',group:'Katalog: WT',when:a=>ct(a,'wtSizes'),each:r=>r.type==='sypialnia'||r.type==='salon',make:r=>r.type==='salon'?{type:'minArea',severity:'hard',room:r.id,value:16,label:'Pokój dzienny min. 16 m² (WT)'}:{type:'minArea',severity:'hard',room:r.id,value:8,label:r.name+': min. 8 m² (WT)'}},
    {id:'c:wtWcKitchen',group:'Katalog: WT',when:a=>ct(a,'wtWcKitchen'),each:r=>['lazienka','lazienka_p','wc'].includes(r.type),make:r=>({type:'noOpening',gen:true,severity:'hard',room:r.id,bs:['kuchnia','spizarnia','jadalnia'],label:r.name+': bez wejścia z kuchni i spiżarni (WT)'})},
    {id:'c:alTwoSides',group:'Katalog: Alexander',when:a=>ct(a,'alTwoSides')&&!rl(a,'salonCorner'),make:()=>({type:'corner',gen:true,severity:'medium',floor:'ground',room:'salon',label:'Salon: światło z dwóch stron (Alexander)'})},
    {id:'c:alGradient',group:'Katalog: Alexander',when:a=>ct(a,'alGradient'),each:r=>r.type==='sypialnia'&&r.f!=='upper',make:r=>({type:'notAdjacent',severity:'medium',floor:'ground',a:'wiatrolap',b:r.id,label:r.name+': w głębi domu, nie przy wejściu (Alexander)'})},
    {id:'c:prKitchenNear',group:'Katalog: praktyka',when:(a,P)=>ct(a,'prKitchenNear')&&P.has('kuchnia'),make:()=>({type:'nearTo',gen:true,severity:'medium',floor:'ground',a:'wiatrolap',b:'kuchnia',max:9,label:'Kuchnia blisko wejścia (do 9 m – zakupy)'})},
    {id:'c:prWet',group:'Katalog: praktyka',when:a=>ct(a,'prWet'),make:(r,a,P)=>({type:'cluster',gen:true,severity:'medium',floor:'ground',rooms:['kuchnia','lazienka','lazienka_p','lazienka2','wc','pralnia','tech'].filter(id=>P.rooms.some(x=>x.id===id&&x.f!=='upper')),max:11,label:'Pomieszczenia mokre blisko siebie (krótkie instalacje)'})},
    {id:'c:prLaundry',group:'Katalog: praktyka',when:(a,P)=>ct(a,'prLaundry')&&P.has('pralnia'),make:()=>({type:'adjacentAny',gen:true,severity:'soft',floor:'auto',room:'pralnia',any:['lazienka','lazienka_p','lazienka2','tech','garderoba','hol','hol_gora'],label:'Pralnia przy łazience, technicznym albo holu'})},
    {id:'c:prGarageBed',group:'Katalog: praktyka',when:(a,P)=>ct(a,'prGarageBed')&&P.has('garaz'),each:r=>r.type==='sypialnia'&&r.f!=='upper',make:r=>({type:'notAdjacent',severity:'medium',floor:'ground',a:'garaz',b:r.id,label:r.name+': nie przy garażu (hałas, spaliny)'})},
    {id:'c:prQuietBeds',group:'Katalog: praktyka',when:a=>ct(a,'prQuietBeds'),each:r=>r.type==='sypialnia',make:(r,a)=>({type:'avoidEdge',gen:true,severity:'soft',room:r.id,edges:[D[a.entrance]],label:r.name+': nie od ulicy (cisza)'})},
    // ---------- strony świata (preferencje – ważne, nie twarde)
    {id:'p:northUtil',group:'Strony świata',when:a=>pf(a,'northUtil'),each:r=>['garaz','tech','spizarnia','pralnia','lazienka','lazienka_p','wc'].includes(r.type),make:(r)=>({type:'avoidEdge',gen:true,severity:'medium',room:r.id,edges:['south'],label:r.name+': nie od południa (słońce dla pokoi)'})},
    {id:'p:salonSW',group:'Strony świata',when:a=>pf(a,'salonSW'),make:()=>({type:'edgeAny',gen:true,severity:'medium',floor:'ground',room:'salon',edges:['south','west'],label:'Salon od południa albo zachodu'})},
    {id:'p:bedsES',group:'Strony świata',when:a=>pf(a,'bedsES'),each:r=>r.type==='sypialnia',make:(r)=>({type:'edgeAny',gen:true,severity:'medium',room:r.id,edges:['east','south'],label:r.name+': od wschodu albo południa'})},
    {id:'p:kitchenNE',group:'Strony świata',when:(a,P)=>pf(a,'kitchenNE')&&P.has('kuchnia'),make:()=>({type:'edgeAny',gen:true,severity:'medium',floor:'ground',room:'kuchnia',edges:['north','east'],label:'Kuchnia od północy albo wschodu'})},
    {id:'whole',group:'Kształt',make:(r,a,P)=>P.floors.map(f=>({type:'contiguousAll',severity:'hard',floor:f,label:(f==='ground'?'Parter':'Piętro')+': każde pomieszczenie w jednym kawałku'}))},
    {id:'reach',group:'Komunikacja',make:(r,a,P)=>P.floors.map(f=>({type:'reachableRooms',severity:'hard',floor:f,startRoom:f==='ground'?'wiatrolap':'hol_gora',rooms:['*'],types:['door','opening'],label:(f==='ground'?'Parter: od wejścia':'Piętro: od schodów')+' da się dojść do każdego pomieszczenia (nie przez sypialnię / łazienkę)'}))},
    // sens i oszczędność miejsca – typy generatora (gen:true; nie trafiają do modułu Warunki)
    {id:'hallWidth',group:'Szerokości',make:(r,a,P)=>P.floors.map(f=>({type:'minRoomWidth',severity:'hard',floor:f,room:f==='ground'?'hol':'hol_gora',meters:f==='ground'?1.2:1,label:(f==='ground'?'Hol':'Hol piętra')+': nie węższy niż '+(f==='ground'?'1,2':'1,0')+' m'}))},
    {id:'hallShare',group:'Oszczędność miejsca',make:(r,a,P)=>P.floors.map(f=>{const m=(P.one?.12:.15)+Math.max(-.02,Math.min(.03,(sizeK(P)-1)*.1));return {type:'hallShare',gen:true,severity:'medium',floor:f,max:m,label:(f==='ground'?'Parter':'Piętro')+': hol'+(P.one?' i korytarze':' ze schodami')+' maks. '+Math.round(m*100)+'% powierzchni'}})},
    {id:'hallMax',group:'Oszczędność miejsca',make:(r,a,P)=>P.floors.map(f=>({type:'hallShare',gen:true,severity:'hard',floor:f,max:.2,label:(f==='ground'?'Parter':'Piętro')+': hol i korytarze nie więcej niż 20% powierzchni'}))},
    {id:'areaFitMax',group:'Oszczędność miejsca',make:()=>({type:'areaFit',gen:true,severity:'hard',tol:.25,label:'Dom nie większy niż program o więcej niż 25%'})},
    {id:'areaFit',group:'Oszczędność miejsca',make:()=>({type:'areaFit',gen:true,severity:'medium',tol:.08,label:'Dom nie większy niż trzeba: metraż pomieszczeń zgodny z programem (±8%)'})},
    {id:'shapes',group:'Oszczędność miejsca',make:()=>({type:'roomShapes',gen:true,severity:'medium',fill:.92,label:'Pomieszczenia prostokątne, bez „kiszek” i zakamarków (dają się umeblować)'})},
    {id:'compact',group:'Oszczędność miejsca',make:()=>({type:'compact',gen:true,severity:'soft',max:17.5,label:'Zwarta bryła (mniej ścian zewnętrznych = taniej i cieplej)'})},
    {id:'floorsBalance',group:'Oszczędność miejsca',when:a=>!one(a),make:()=>({type:'floorsBalance',gen:true,severity:'medium',tol:.12,label:'Parter i piętro podobnie wykorzystane (bez pustych metrów na żadnej kondygnacji)'})},
    {id:'stairs',group:'Komunikacja',when:a=>!one(a),make:()=>({type:'stairsFit',gen:true,severity:'hard',label:'Schody mieszczą się w holu na obu kondygnacjach'})}
  ];
  // ---------- tryb „pomieszczenia”: inwestor sam wybiera pomieszczenia na parterze i na górze (liczba, wielkość) oraz połączenia
  // paleta: typ w kreatorze -> typ generatora, nazwa, maks. liczba, metraż wg wielkości (s/m/l), czy ma wybór wielkości
  const PALETTE={
    salon:{type:'salon',name:'Salon',max:1,area:{s:22,m:28,l:38},sz:true,floors:['ground']},
    jadalnia:{type:'jadalnia',name:'Jadalnia',max:1,area:{s:8,m:11,l:15},sz:true,floors:['ground']},
    kuchnia:{type:'kuchnia',name:'Kuchnia',max:1,area:{s:8,m:11,l:15},sz:true,floors:['ground']},
    spizarnia:{type:'spizarnia',name:'Spiżarnia',max:1,area:{s:2.5,m:3.5,l:5},floors:['ground']},
    sypialnia:{type:'sypialnia',name:'Sypialnia',max:6,area:{s:9.5,m:12,l:15},sz:true,floors:['ground','upper']},
    lazienka:{type:'lazienka',name:'Łazienka',max:3,area:{s:5,m:7,l:9},sz:true,floors:['ground','upper']},
    ensuite:{type:'lazienka_p',name:'Łazienka przy sypialni głównej',max:1,area:{s:4.5,m:5.5,l:7},floors:['ground','upper']},
    wc:{type:'wc',name:'WC',max:2,area:{s:2,m:2.5,l:3},floors:['ground','upper']},
    garderoba:{type:'garderoba',name:'Garderoba',max:1,area:{s:3.5,m:5,l:7},floors:['ground','upper']},
    gabinet:{type:'gabinet',name:'Gabinet',max:2,area:{s:8,m:10,l:13},sz:true,floors:['ground','upper']},
    gosc:{type:'gosc',name:'Pokój gościnny',max:1,area:{s:9,m:11,l:13},floors:['ground']},
    pralnia:{type:'pralnia',name:'Pralnia',max:1,area:{s:3,m:4.5,l:6},floors:['ground','upper']},
    gospodarcze:{type:'gospodarcze',name:'Pom. gospodarcze',max:2,area:{s:3,m:5,l:7},sz:true,floors:['ground','upper']},
    garaz:{type:'garaz',name:'Garaż (liczba aut)',max:2,area:{s:20,m:20,l:20},floors:['ground']},
    pustka:{type:'pustka',name:'Antresola – pustka nad salonem',max:1,area:{s:9,m:12,l:16},floors:['upper']}};
  const DEF_PROG={one:{ground:{salon:1,kuchnia:1,spizarnia:1,sypialnia:3,lazienka:1,ensuite:1,garderoba:1,pralnia:1,garaz:1}},
    two:{ground:{salon:1,kuchnia:1,spizarnia:1,lazienka:1,garaz:1,gabinet:1},upper:{sypialnia:3,lazienka:1,ensuite:1,garderoba:1,pralnia:1}}};
  // sąsiedztwa: [a, b, domyślnie, opis]; must = obok siebie (wspólna ściana), may = obojętne, never = nie obok siebie; a / b – typ z palety albo konkretne pomieszczenie (master – sypialnia główna, hol – hol danej kondygnacji)
  const LINKS=[['salon','kuchnia','must','otwarta kuchnia'],['salon','jadalnia','must',''],['kuchnia','jadalnia','must',''],['kuchnia','spizarnia','must',''],
    ['wiatrolap','hol','must','wejście prosto do holu'],['hol','salon','may',''],['hol','kuchnia','may',''],['hol','sypialnia','may','drzwi z holu są i tak wymagane'],['hol','lazienka','may',''],['hol','gabinet','may',''],
    ['master','ensuite','must','łazienka przy sypialni'],['master','garderoba','must',''],['garaz','tech','must','wejście z garażu do domu'],['garaz','hol','may',''],['garaz','gospodarcze','may',''],['garaz','pralnia','may',''],
    ['pralnia','lazienka','may',''],['kuchnia','gospodarcze','may',''],['kuchnia','lazienka','may','wspólna ściana z instalacją – ok, drzwi nie (WT)'],['wiatrolap','wc','may',''],['salon','gabinet','may',''],
    ['salon','sypialnia','may',''],['lazienka','sypialnia','may',''],['garaz','sypialnia','never','spaliny i hałas'],['garaz','salon','never','']];
  const LKEYS=['hol','wiatrolap','tech','master','ensuite'];
  // wszystkie pary do ustawienia: typowe z listy + dopisane przez użytkownika
  const linkPairs=A=>{const out=LINKS.map(l=>[l[0],l[1],l[3]]);for(const k of Object.keys(A.links||{})){const [x,y]=k.split('|');if(x&&y&&!LINKS.some(l=>(l[0]===x&&l[1]===y)||(l[0]===y&&l[1]===x)))out.push([x,y,''])}return out};
  const linkKey=(a,b)=>a+'|'+b,linkOf=(A,a,b)=>(A.links||{})[linkKey(a,b)]||(A.links||{})[linkKey(b,a)]||(LINKS.find(l=>(l[0]===a&&l[1]===b)||(l[0]===b&&l[1]===a))||[])[2]||'may';
  // pomieszczenia z list parteru i góry; numeracja zgodna z resztą reguł (sypialnia1 = główna, lazienka2 = przy sypialni)
  function customRooms(A){const one=A.storeys==='1',G=A.progG||{},U=one?{}:(A.progU||{}),rooms=[],sz=k=>(A.sz||{})[k]||'m',T0=TYPES;
    const add=(id,type,f,area,name,extra)=>{const t=T0[type];rooms.push({id,type,f,area,name:name||t.name,color:t.color,...(extra||{})})};
    add('wiatrolap','wiatrolap','ground',4.5);add('tech','tech','ground',+(G.garaz||0)?4.5:6);
    const masterF=(U.ensuite||U.garderoba)&&(U.sypialnia||0)>0?'upper':(G.ensuite||G.garderoba)&&(G.sypialnia||0)>0?'ground':(U.sypialnia||0)>0?'upper':'ground';
    let bi=2;for(const [f,L] of [[masterF,masterF==='ground'?G:U],[masterF==='ground'?'upper':'ground',masterF==='ground'?U:G]]){for(let i=0;i<(+L.sypialnia||0);i++){const master=f===masterF&&i===0;
      add(master?'sypialnia1':'sypialnia'+(bi++),'sypialnia',f,master?Math.max(PALETTE.sypialnia.area[sz('master')]+3,(+A.masterMin||0)*1.05):PALETTE.sypialnia.area[sz('sypialnia')],master?'Sypialnia główna':'Sypialnia '+(bi-1))}}
    for(const [f,L] of [['ground',G],['upper',U]]){
      for(const [k,n0] of Object.entries(L)){const p=PALETTE[k],n=Math.min(+n0||0,p?.max||0);if(!p||!n||k==='sypialnia')continue;if(f==='upper'&&!p.floors.includes('upper'))continue;
        for(let i=1;i<=n;i++){const ar=p.area[p.sz?sz(k):'m'];
          if(k==='lazienka'){const base=f==='upper'||one?'lazienka':'lazienka_p',id=i===1?base:base+(i+1);add(id,f==='upper'||one?'lazienka':'lazienka_p',f,ar,i===1?'Łazienka':'Łazienka '+i)}
          else if(k==='ensuite'){if(f!==masterF||i>1)continue;add('lazienka2','lazienka_p',f,ar,'Łazienka przy sypialni',{blk:'night',door:['sypialnia1','hol']})}
          else if(k==='garderoba'){add(i===1?'garderoba':'garderoba'+i,'garderoba',f,ar,null,f===masterF?{door:['sypialnia1','hol_gora','hol']}:null)}
          else if(k==='garaz'){if(i>1)continue;add('garaz','garaz','ground',n>1?36:20,n>1?'Garaż (2 auta)':'Garaż')}
          else if(k==='salon'){add('salon','salon',f,Math.max(ar+(L.jadalnia?0:8),(+A.salonMin||0)*1.05),L.jadalnia?'Salon':'Salon z jadalnią')}
          else if(k==='pustka'){add('pustka','pustka','upper',ar)}
          else add(i===1?k:k+i,p.type,f,ar,i===1?null:p.name+' '+i)}}}
    return rooms}
  // pola, z których korzystają pozostałe reguły (sypialnie, dodatki, garaż, kuchnia, zasady) – wyliczone z list i połączeń
  function deriveRooms(o){const one=o.storeys==='1',d=DEF_PROG[one?'one':'two'];if(!o.progG)o.progG={...d.ground};if(!one&&!o.progU)o.progU={...(d.upper||{})};
    const G=o.progG,U=one?{}:(o.progU||{}),has=k=>(+G[k]||0)+(+U[k]||0)>0;
    o.beds=Math.max(1,(+G.sypialnia||0)+(+U.sypialnia||0));o.garage=String(Math.min(2,+G.garaz||0));
    o.extras=[['pantry','spizarnia'],['dress','garderoba'],['laundry','pralnia'],['bath2','ensuite'],['office','gabinet'],['guest','gosc'],['mezz','pustka']].filter(([,k])=>has(k)).map(([e])=>e);
    o.kitchen=linkOf(o,'salon','kuchnia')==='must'?'open':'closed';
    const lr=new Set((o.rules||[]).filter(r=>!['ensuite','pantryKitchen','dressMaster','garageUtility','diningSalon'].includes(r)));
    if(has('ensuite')&&linkOf(o,'master','ensuite')==='must')lr.add('ensuite');if(has('spizarnia')&&linkOf(o,'kuchnia','spizarnia')==='must')lr.add('pantryKitchen');
    if(has('garderoba')&&linkOf(o,'master','garderoba')==='must')lr.add('dressMaster');if(+G.garaz&&linkOf(o,'garaz','tech')==='must')lr.add('garageUtility');if(has('jadalnia'))lr.add('diningSalon');
    o.rules=[...lr];return o}
  // sąsiedztwa -> warunki: „obok” = wspólna ściana (twardo), „nie obok” = bez wspólnej ściany (twardo); kuchnia – łazienka / WC nigdy przez drzwi (WT)
  const linkIds=(P,k)=>k==='hol'?['hol','hol_gora']:k==='master'?['sypialnia1']:k==='ensuite'?['lazienka2']:P.rooms.filter(r=>k==='sypialnia'?r.type==='sypialnia':k==='lazienka'?(r.type==='lazienka'||r.type==='lazienka_p')&&r.id!=='lazienka2':k==='tech'||k==='wiatrolap'?r.id===k:(r.id===k||r.id.replace(/\d+$/,'')===k)).map(r=>r.id);
  const hallF={hol:'ground',hol_gora:'upper'};
  RULES.push({id:'links',group:'Sąsiedztwa',when:a=>a.mode==='rooms',make:(r,a,P)=>{const out=[],fOf=id=>hallF[id]||P.room(id)?.f,nm=id=>hallF[id]?(id==='hol'?'Hol':'Hol piętra'):P.room(id).name;
    for(const x of linkIds(P,'kuchnia'))for(const y of [...linkIds(P,'lazienka'),...linkIds(P,'wc'),...linkIds(P,'ensuite')])if(fOf(x)&&fOf(x)===fOf(y))out.push({type:'noOpening',gen:true,severity:'hard',floor:fOf(x),room:x,bs:[y],label:nm(x)+' – '+nm(y)+': bez drzwi (WT)'});
    for(const [A0,B0] of linkPairs(a)){const v=linkOf(a,A0,B0);if(v==='may')continue;
    for(const x of linkIds(P,A0))for(const y of linkIds(P,B0)){const f=fOf(x);if(!f||f!==fOf(y)||x===y)continue;
      if(v==='must'&&!(A0==='salon'&&B0==='kuchnia'))out.push({type:'adjacent',severity:'hard',floor:f,a:x,b:y,label:nm(x)+' – '+nm(y)+': obok siebie'});
      if(v==='never')out.push({type:'notAdjacent',severity:'hard',floor:f,a:x,b:y,label:nm(x)+' – '+nm(y)+': nie obok siebie'})}}return out}});
  global.HouserGenRules={TYPES,QUESTIONS,ROOMS,RULES,RULE_OPTS,STEPS,CAT_OPTS,PALETTE,DEF_PROG,LINKS,LKEYS,linkPairs,linkOf,customRooms,deriveRooms};
})(typeof window!=='undefined'?window:globalThis);
