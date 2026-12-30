import {extent,hit,inRoom,overlaps,type Room,type Piece,type Point} from "./floor-plan";
const solid=(p:Piece)=>!["zone","aisle","door"].includes(p.kind);
// Margem de planejamento escolhida pelo operador. Nunca certifica segurança.
export function closeFits(room:Room,margin:number){
 const ids=new Set<string>();
 for(const p of room.items){
  if(!p.machine)continue;
  const expanded={...p,w:p.w+2*margin,h:p.h+2*margin};
  if(!inRoom(expanded,room)||room.items.some(x=>x.id!==p.id&&x.kind!=="zone"&&overlaps(expanded,x)))ids.add(p.id);
 }
 return ids;
}
// Busca em grade a partir da entrada. Células que encostam em obstáculos
// são excluídas de forma conservadora, inclusive ao girar os aparelhos.
export function routeTo(room:Room,target:string,doorId?:string):Point[]{
 const dest=room.items.find(i=>i.machine===target),door=room.items.find(i=>i.kind==="door"&&(!doorId||i.id===doorId));
 if(!dest||!door)return [];
 const step=Math.max(.16,Math.max(room.w,room.h)/260);
 const cols=Math.ceil(room.w/step),rows=Math.ceil(room.h/step),dx=room.w/cols,dy=room.h/rows;
 const cell=(n:number)=>({x:(n%cols+.5)*dx,y:(Math.floor(n/cols)+.5)*dy});
 const prev=new Int32Array(cols*rows).fill(-1),pad=Math.hypot(dx,dy)/2+.1;
 for(const obj of room.items.filter(solid)){
  const r=extent(obj),cx=r.x+pad*2,cy=r.y+pad*2;
  for(let y=Math.max(0,Math.floor((obj.y-cy)/dy));y<Math.min(rows,Math.ceil((obj.y+cy)/dy));y++)
   for(let x=Math.max(0,Math.floor((obj.x-cx)/dx));x<Math.min(cols,Math.ceil((obj.x+cx)/dx));x++){
    const i=y*cols+x;if(hit(obj,cell(i),pad))prev[i]=-2;
   }
 }
 const q:number[]=[];
 for(let i=0;i<prev.length;i++){
  if(prev[i]!==-1)continue;
  const pt=cell(i);
  if(hit(door,pt,.001)){prev[i]=i;q.push(i)}
  else if(Math.min(pt.x,room.w-pt.x,pt.y,room.h-pt.y)<.24)prev[i]=-2;
 }
 for(let j=0;j<q.length;j++){
  const n=q[j];
  if(hit(dest,cell(n),pad+step*1.5)){
   const path=[cell(n)];let last=n;
   while(prev[last]!==last){last=prev[last];path.push(cell(last))}
   path.reverse();return path.filter((pt,i)=>!i||i===path.length-1||path[i-1].x!==path[i+1].x&&path[i-1].y!==path[i+1].y);
  }
  const col=n%cols;
  for(const k of [n-cols,n+cols,col?n-1:-1,col<cols-1?n+1:-1]){
   if(prev[k]===-1){prev[k]=n;q.push(k)}
  }
 }
 return [];
}
