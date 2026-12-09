// Kreator: liczenie w tle (Web Worker) – strona się nie zawiesza, można szukać dłużej i pokazywać postęp.
// Wiadomości: {cmd:'search', stage:'ground'|'upper'|'one', spec, g (parter zatwierdzony), low, timeMs} -> postęp {type:'progress'} i wynik {type:'done'}; {cmd:'stop'}
self.window=self;
importScripts('../../shared/stairs.js','rules.js','engine.js','wizard.js');
const G=self.HouserGen;let stopReq=false;
const FIX=[{mirror:false,la:true,gD:false},{mirror:true,la:false,gD:true},{mirror:false,la:false,gD:true},{mirror:true,la:true,gD:false}];
const pack=(P,x)=>x&&x.lay?{g:x.g,score:x.ev.score,hardOk:x.ev.hardOk,hardN:x.ev.hardN,habShare:x.ev.habShare,pen:x.pen,res:x.ev.res.filter(r=>!r.aux).map(r=>({label:r.c.label,severity:r.c.severity,ok:r.ok,detail:r.detail})),p:G.toProject(P,x.lay,'Dom z kreatora',P.conditions)}:null;
self.onmessage=async e=>{const m=e.data;if(m.cmd==='stop'){stopReq=true;return}if(m.cmd!=='search')return;stopReq=false;
  const P=G.program(m.spec);let opts={skip:m.stage==='upper'?['windowRatio']:['windowRatio','stairsFit'],timeMs:m.timeMs||30000,stop:()=>stopReq,polish:m.deep?3000:1200,pop:m.deep?90:70};
  // szukanie samego układu pokoi (szybko, bez drzwi / okien / schodów); pełny rzut tylko dla najlepszych
  if(m.stage==='upper'){const base=G.build(P,m.g);opts={...opts,fast:true,only:'upper',from:m.g,build:g=>G.buildUpper(P,base,g,m.low,true),buildFull:g=>G.buildUpper(P,base,g,m.low)}}
  else opts={...opts,fast:true,only:P.one?undefined:'ground',fixes:FIX};
  // „dopracuj ten”: wszystkie próby startują z wybranego układu – wyniki to jego warianty (mniejsza różnica wystarczy)
  if(m.refine&&m.from)opts={...opts,from:m.from,fromAll:true,fixes:[{}],minDiff:.03};
  const res=await G.search(P,{...opts,onProgress:i=>self.postMessage({type:'progress',t:i.t,tm:i.tm,evals:i.evals,tries:i.tries,pool:i.pool,best:i.best?{score:i.best.ev.score,hardOk:i.best.ev.hardOk,hardN:i.best.ev.hardN,p:G.toProject(P,i.best.lay,'',P.conditions)}:null})});
  self.postMessage({type:'done',tries:res.tries,evals:res.evals,t:res.t,vars:res.pool.slice(0,5).map(x=>pack(P,x))})};
