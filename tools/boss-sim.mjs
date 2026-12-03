import { pathToFileURL } from 'url';
const base='../src/core/';
const { Round } = await import(base+'round.ts'); const { CURIOS } = await import(base+'items.ts'); const { makeRng } = await import(base+'cut.ts');
const N=+(process.argv[2]??120);
const SKILL={novice:{pace:3.4,see:.35,err:.12},average:{pace:2.4,see:.5,err:.07},expert:{pace:1.5,see:.75,err:.03}};
function play(round,s,rng,boosters,board){const gauss=()=>Math.sqrt(-2*Math.log(1-rng()))*Math.cos(6.283*rng());const wait=t=>{for(;t>0&&!round.over;t-=.1)round.tick(.1)};round.running=true;boosters=[...boosters];let done=0;
 for(let g=0;!round.over&&g<3000;g++){ if(round.complete){done++;round.loadBoard(board())} wait((globalThis.EYE&&rng()<globalThis.EYE?.6:1)*s.pace*Math.exp(gauss()*.45)); if(round.over)break; const loose=round.loose();
  if(rng()<.08&&boosters.length){if(round.use(boosters[0]))boosters.shift();continue}
  if(!loose.length||round.complete)continue;
  if(rng()<s.err){const c=loose[Math.floor(rng()*loose.length)],x=c.x,y=c.y;round.table.move(c,c.x>0?1:-1,.9);if(!round.drop(c).length)round.table.move(c,x,y);else if(!c.locked)round.table.move(c,x,y);continue}
  let j=false;for(const c of loose){if(c.members.length>=4)continue;const o=c.members.flatMap(p=>round.table.neighbours(p)).map(q=>round.table.clusterOf(q)).find(o=>o!==c&&!o.locked&&o.x<500);if(o&&rng()<s.see){round.table.move(c,o.x,o.y);round.drop(c);j=true;break}}
  if(j)continue;const c=round.loose().sort((a,b)=>b.members.length-a.members.length)[0];round.table.move(c,0,0);round.drop(c)} return done}
const mk=(R,C,rng)=>({rows:R,cols:C,seed:Math.floor(rng()*2**31),families:Array.from({length:R*C},()=>Math.floor(rng()**1.4*5))});
const ids=CURIOS.map(c=>c.id);
const shuffle=(a,r)=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const load={none:()=>[[],[]],rand2:r=>[shuffle(ids,r).slice(0,2),[]],rand5:r=>[shuffle(ids,r).slice(0,5),[]],'rand5+3b':r=>[shuffle(ids,r).slice(0,5),shuffle(['knife','hourglass','ice','magnet','wand'],r).slice(0,3)],
 boost3:r=>[[],shuffle(['knife','hourglass','ice','magnet','wand'],r).slice(0,3)],
 'built3':r=>[['glue','block','hot'],[]],'built5':r=>[['glue','vermilion','candle','block','hot'],[]],'built5+3b':r=>[['glue','vermilion','candle','block','hot'],['magnet','wand','hourglass']]};

const rules={plain:r=>{},
 cap4:r=>Object.defineProperty(r,"mult",{get(){return 1+Math.min(this.combo,4)*.5}}),
 flat1:r=>Object.defineProperty(r,"mult",{get(){return 1}}),
 fastcool:r=>{r.mods.heat*=.5},
};

load.rand3=r=>[shuffle(ids,r).slice(0,3),[]];load["rand3+1b"]=r=>[shuffle(ids,r).slice(0,3),shuffle(["knife","hourglass","ice","magnet","wand"],r).slice(0,1)];load["built3+1b"]=r=>[["glue","block","vermilion"],["magnet"]];load["rand2+1b"]=r=>[shuffle(ids,r).slice(0,2),["hourglass"]];
const run=(R,C,T,rule,s,ln)=>{const sc=[];for(let i=0;i<N;i++){const rng=makeRng(i*31+9),[c,b]=load[ln](rng);const r=new Round({board:mk(R,C,rng),time:T,target:1e12,curios:c,boss:null,memo:{}});rules[rule](r);play(r,s,rng,b,()=>mk(R,C,rng));sc.push(r.score)}return sc.sort((a,b)=>a-b)};

for (const [R,C,T,rule,cols,targets] of [[4,6,95,'plain',['none','rand2','rand2+1b'],[6000,8000,10000,12000]],[5,7,120,'cap4',['none','rand2','rand3','rand3+1b','built3+1b'],[10000,12000,14000,18000]],[6,8,150,'flat1',['none','rand3','rand5','rand5+3b','built5+3b'],[12000,14000,16000,20000]]]) {
 console.log(R+'x'+C,T,rule);
 for (const [sn,sk] of Object.entries(SKILL)) { const res=cols.map(l=>[l,run(R,C,T,rule,sk,l)]); for (const t of targets) console.log('  ',sn.padEnd(8),String(t).padEnd(6),res.map(([l,x])=>l+' '+Math.round(x.filter(v=>v>=t).length/N*100)+'%').join('  ')); }
}