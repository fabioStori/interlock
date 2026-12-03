let s0=1;const rnd=()=>{s0=s0+0x6D2B79F5|0;let t=Math.imul(s0^s0>>>15,1|s0);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const shuf=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]]}};
function run(R,C,K,S,W,policy,vis){
 const N=R*C,box=[...Array(N).keys()];shuf(box);const rc=p=>[Math.floor(p/C),p%C];
 const nb=p=>{const[r,c]=rc(p),o=[];if(r)o.push(p-C);if(r<R-1)o.push(p+C);if(c)o.push(p-1);if(c<C-1)o.push(p+1);return o};
 const table=new Set(),board=new Set(),known=new Map();let score=0,swaps=W;const sizes=[];
 const seen=(a,b)=>{const k=Math.min(a,b)*1000+Math.max(a,b);if(!known.has(k))known.set(k,rnd()<vis);return known.get(k)};
 const fill=()=>{while(table.size<K&&box.length)table.add(box.pop())};
 const clusters=()=>{const left=new Set(table),out=[];while(left.size){const f=left.values().next().value;left.delete(f);const st=[f],c=new Set([f]);while(st.length){const p=st.pop();for(const q of nb(p))if(left.has(q)&&seen(p,q)){left.delete(q);c.add(q);st.push(q)}}out.push(c)}return out};
 const val=c=>{const a=[...c],n=a.length,rows=new Set(a.map(p=>rc(p)[0])),cols=new Set(a.map(p=>rc(p)[1]));
  const block=a.some(p=>rc(p)[1]<C-1&&c.has(p+1)&&c.has(p+C)&&c.has(p+C+1));
  const line=n>=3&&(rows.size==1||cols.size==1);
  const border=n>=4&&a.every(p=>{const[r,d]=rc(p);return r==0||d==0||r==R-1||d==C-1});
  let seams=0;for(const p of a)for(const q of nb(p))if(board.has(q))seams++;
  let b=5,m=1;if(n>=2){b=10;m=2}if(n>=3)b=20;if(line){b=30;m=3}if(block||border){b=40;m=4}if(n>=7){b=60;m=5}
  return(b+10*n+5*seams)*m};
 fill();
 for(let i=0;i<S&&table.size;i++){let cl,best;for(;;){cl=clusters();best=cl.reduce((x,y)=>val(y)>val(x)?y:x);
   if(policy=='swap'&&swaps&&best.size<4&&box.length){const lo=cl.filter(c=>c.size==1).map(c=>[...c][0]).slice(0,5);if(!lo.length)break;swaps--;lo.forEach(p=>table.delete(p));fill();box.unshift(...lo);shuf(box);continue}break}
  if(policy=='single'){const t=[...table];best=new Set([t[Math.floor(rnd()*t.length)]])}
  if(policy=='random')best=cl[Math.floor(rnd()*cl.length)];
  score+=val(best);sizes.push(best.size);best.forEach(p=>{table.delete(p);board.add(p)});fill()}
 return[score,sizes.reduce((a,b)=>a+b,0)/sizes.length,board.size/N]}
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
for(const[R,C,K,S]of[[4,4,8,5],[4,5,8,5],[4,6,10,5],[5,6,10,6],[6,6,12,6],[6,7,12,6],[6,8,14,6]]){console.log(R*C,'K',K,'S',S);
 for(const[p,v]of[['single',1],['random',.6],['greedy',.6],['swap',.6],['greedy',1],['swap',1]]){const x=Array.from({length:1500},()=>run(R,C,K,S,2,p,v)),sc=x.map(a=>a[0]).sort((a,b)=>a-b);
 console.log(`  ${p} ${v}: p10 ${sc[150]} med ${sc[750]} p90 ${sc[1350]} size ${mean(x.map(a=>a[1])).toFixed(1)} cover ${(100*mean(x.map(a=>a[2]))).toFixed(0)}%`)}}
