// TheTipsFootball veri robotu: yalnız FootInsights'tan okur.
// - Geçmiş CSV (CC BY 4.0) → docs/data/history.json (yayın için üretilir, depoya kaydedilmez)
// - Tahmin sayfasındaki biten maç skorları (yalnız skor; tahmin/Trust yayınlanmaz) → docs/data/results.json
// - Durum bilgisi → docs/data/meta.json
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';
const root=join(dirname(fileURLToPath(import.meta.url)),'..'),data=join(root,'docs','data');
const E=await import(join(root,'docs','engine.js'));
const UA='TheTipsFootball personal data robot (github.com/fevzitaspinar0-crypto/thetipsfootball)';
const now=new Date(),stamp=now.toISOString();
const read=f=>existsSync(join(data,f))?JSON.parse(readFileSync(join(data,f),'utf8')):null;
const meta={...(read('meta.json')||{}),runAt:stamp,errors:[]};
async function get(url){const r=await fetch(url,{headers:{'user-agent':UA,accept:'text/html,text/csv,*/*'},signal:AbortSignal.timeout(120000)});if(!r.ok)throw new Error(url+' → HTTP '+r.status);return r.text();}

// 1) Geçmiş CSV
try{
 const csv=await get('https://footinsights.com/data/predictions.csv');
 const rows=E.historyRows(csv,true);
 if(rows.length<1000)throw new Error('CSV beklenenden küçük: '+rows.length+' satır');
 const dict=()=>{const m=new Map(),a=[];return {id:v=>{if(v==null)v='\u0000';if(!m.has(v)){m.set(v,a.length);a.push(v);}return m.get(v);},a};};
 const teams=dict(),leagues=dict(),urls=dict(),picks=dict(),scores=dict(),models=dict();
 const t0=Math.min(...rows.map(r=>Date.parse(r.date)));
 const enc=rows.map(r=>{const d=Date.parse(r.date),s=Date.parse(r.settledAt),p=r.publishedAt?Date.parse(r.publishedAt):NaN;return [Math.round((d-t0)/60000),s-d,Number.isFinite(p)?p-d:null,teams.id(r.home),teams.id(r.away),leagues.id(r.league),picks.id(r.market+'|'+r.predicted),r.correct?1:0,scores.id(r.score),urls.id(r.url.replace('https://footinsights.com/predictions/','')),models.id(r.modelVersion||'')];});
 writeFileSync(join(data,'history.json'),JSON.stringify({t0,teams:teams.a,leagues:leagues.a,picks:picks.a,scores:scores.a,urls:urls.a,models:models.a,rows:enc}));
 const latest=rows.reduce((m,r)=>r.date>m?r.date:m,'');
 meta.history={checkedAt:stamp,rows:rows.length,latestKickoff:latest,ok:true};
 console.log('CSV:',rows.length,'satır, son maç',latest);
}catch(e){meta.history={...(meta.history||{}),ok:false,error:String(e.message||e)};meta.errors.push('CSV: '+(e.message||e));console.error('CSV hatası:',e.message||e);}

// 2) Biten maç skorları (tahmin sayfası)
try{
 const html=await get('https://footinsights.com/predictions/');
 const found=E.finishedScoresFromPage(html,stamp);
 const prev=read('results.json')?.matches||[];
 const keepAfter=now.getTime()-21*86400000,byUrl=new Map();
 for(const r of prev){const d=Date.parse(r.url.match(/(\d{4}-\d{2}-\d{2})\/$/)?.[1]);if(Number.isFinite(d)&&d>=keepAfter)byUrl.set(r.url,r);}
 let added=0;for(const r of found){const old=byUrl.get(r.url);if(!old||old.home_goals!==r.home_goals||old.away_goals!==r.away_goals){added++;}byUrl.set(r.url,old&&old.home_goals===r.home_goals&&old.away_goals===r.away_goals?old:r);}
 writeFileSync(join(data,'results.json'),JSON.stringify({updatedAt:stamp,matches:[...byUrl.values()].sort((a,b)=>a.url.localeCompare(b.url))},null,0));
 meta.results={checkedAt:stamp,onPage:found.length,stored:byUrl.size,newOrChanged:added,ok:true};
 console.log('Skorlar: sayfada',found.length,'· saklanan',byUrl.size,'· yeni/değişen',added);
}catch(e){meta.results={...(meta.results||{}),ok:false,error:String(e.message||e)};meta.errors.push('Skorlar: '+(e.message||e));console.error('Skor hatası:',e.message||e);}

writeFileSync(join(data,'meta.json'),JSON.stringify(meta,null,1));
if(meta.history?.ok===false&&!existsSync(join(data,'history.json'))){console.error('Geçmiş verisi yok, yayın durduruldu.');process.exit(1);}
