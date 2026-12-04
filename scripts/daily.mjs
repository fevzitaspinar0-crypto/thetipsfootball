// Günlük takip: ana filtreleri bugünün maçlarında çalıştırır.
// Girdi: uygulamanın Claude hesabına yüklediği PNG içindeki JSON (ana filtreler + son fikstür).
// Kullanım: node scripts/daily.mjs <girdi.png> <history.json> <çıktı klasörü> [mevcut index.json]
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {pathToFileURL} from 'node:url';
import {dirname,join} from 'node:path';
const [png,histPath,outDir,indexPath]=process.argv.slice(2);
if(!png||!histPath||!outDir){console.error('Kullanım: node scripts/daily.mjs girdi.png history.json çıktı/ [index.json]');process.exit(2);}
function decodePng(buf){
 if(buf.readUInt32BE(0)!==0x89504e47)throw new Error('PNG değil');
 let o=8,w=0,h=0;const idat=[];
 while(o<buf.length){const len=buf.readUInt32BE(o),type=buf.toString('ascii',o+4,o+8),data=buf.subarray(o+8,o+8+len);
  if(type==='IHDR'){w=data.readUInt32BE(0);h=data.readUInt32BE(4);if(data[8]!==8||data[9]!==0)throw new Error('Beklenmeyen PNG biçimi');}
  else if(type==='IDAT')idat.push(data);else if(type==='IEND')break;o+=12+len;}
 const raw=inflateSync(Buffer.concat(idat)),bytes=Buffer.alloc(w*h);
 for(let y=0;y<h;y++){if(raw[y*(w+1)]!==0)throw new Error('Beklenmeyen PNG filtresi');raw.copy(bytes,y*w,y*(w+1)+1,(y+1)*(w+1));}
 const n=bytes.readUInt32BE(0);return bytes.subarray(4,4+n).toString('utf8');
}
const here=dirname(new URL(import.meta.url).pathname);
const E=await import(pathToFileURL(join(here,'..','docs','engine.js')).href);
const input=JSON.parse(decodePng(readFileSync(png)));
if(!Array.isArray(input.presets)||!input.snap)throw new Error('Girdi eksik');
const rows=E.decodeHistory(JSON.parse(readFileSync(histPath,'utf8')));
const S=E.createStore(rows,input.snap);
const now=new Date(),day=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul'}).format(now);
const records=input.presets.map(p=>E.dailyRecord(S,p,day));
const out={day,createdAt:now.toISOString(),snapAt:input.snap.capturedAt||null,inputAt:input.at||null,records};
mkdirSync(join(outDir,'data','daily'),{recursive:true});
writeFileSync(join(outDir,'data','daily',day+'.json'),JSON.stringify(out));
let index=[];if(indexPath&&existsSync(indexPath)){try{index=JSON.parse(readFileSync(indexPath,'utf8'));if(!Array.isArray(index))index=[];}catch{index=[];}}
index=index.filter(x=>x.day!==day);index.push({day,createdAt:out.createdAt,filters:records.length,legs:records.reduce((n,r)=>n+r.count,0)});index.sort((a,b)=>a.day.localeCompare(b.day));
writeFileSync(join(outDir,'data','daily','index.json'),JSON.stringify(index));
console.log(JSON.stringify({day,snapAt:out.snapAt,filters:records.map(r=>({name:r.name,count:r.count,note:r.note||''}))}));
