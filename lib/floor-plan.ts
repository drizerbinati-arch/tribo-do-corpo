// All dimensions and positions are in metres. Device coordinates refer to the footprint centre.
export type Station={icon?:string;specs?:{width?:number;depth?:number;height?:number};id:string;name:string;area:string;status:"Disponível"|"Em revisão"|"Em manutenção"};
export const silhouettes=["press","bench","cable","bike","treadmill","rack","row","station"] as const;
export type Silhouette=typeof silhouettes[number];
export const shapeLabels:Record<Silhouette,string>={press:"Leg press",bench:"Banco / supino",cable:"Polia",bike:"Bicicleta",treadmill:"Esteira",rack:"Halteres",row:"Remada",station:"Máquina"};
export const fixtures={wall:"Parede",column:"Pilar",counter:"Balcão",aisle:"Circulação",zone:"Setor",door:"Entrada"};
export type Kind="machine"|keyof typeof fixtures;
export type Point={x:number;y:number};
export type Piece=Point&{id:string;kind:Kind;machine?:string;label:string;w:number;h:number;angle:number;shape:Silhouette;color:string;locked:boolean};
export type Room={id:string;name:string;w:number;h:number;items:Piece[]};
export type Floor={rooms:Room[];shared:boolean};
export type Snapshot={version:number;plan:Floor|null;occupied:string[];updated?:string;stations?:Station[]};
export const colors=["#d64051","#3572cc","#128676","#8454b6","#bf7423","#566679"];
export const initialRoom=(id:string,name="Sala principal",w=12,h=8):Room=>({id,name,w,h,items:[]});
export const startFloor=():Floor=>({shared:false,rooms:[initialRoom("main")]});
export const round=(n:number)=>Math.round(n*10000)/10000;
export const qty=(n:number,d=2)=>n.toLocaleString("pt-BR",{maximumFractionDigits:d});
export const angleOf=(angle:number)=>(Math.round(angle)%360+360)%360;
export const rad=(a:number)=>a*Math.PI/180;
export const eqName=(v:string)=>v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
export function preset(m:Station):[Silhouette,number,number,string]{
 const n=eqName(m.name);
 if(/esteira|treadmill/.test(n))return ["treadmill",.9,2.1,colors[2]];
 if(/bicicleta|bike|spinning|eliptico/.test(n))return ["bike",.72,1.5,colors[2]];
 if(/leg press|hack/.test(n))return ["press",1.56,2.3,colors[0]];
 if(/halter|anilha|dumbbell/.test(n))return ["rack",2.4,.6,colors[5]];
 if(/supino|banco|bench/.test(n))return ["bench",1.75,1.75,colors[0]];
 if(/polia|cross|puxador|pulley|graviton/.test(n))return ["cable",1.44,1.55,colors[1]];
 if(/remo|remada/.test(n))return ["row",1.05,1.95,colors[1]];
 return ["station",1.25,1.6,colors[0]];
}
export function makePiece(id:string,kind:Kind,m?:Station):Piece{
 const sizes={wall:[3,.16],column:[.5,.5],counter:[2.1,.8],aisle:[3,1.2],zone:[4,3],door:[1.4,.45],machine:[1,1]};
 const [shape,w,h,color]=m?preset(m):["station" as const,...sizes[kind],kind==="zone"?colors[1]:colors[5]] as [Silhouette,number,number,string];
 return {id,kind,...(m?{machine:m.id}:{}),label:kind==="machine"?"":fixtures[kind],shape,w:m?.specs?.width?m.specs.width/100:w,h:m?.specs?.depth?m.specs.depth/100:h,color,x:0,y:0,angle:0,locked:false};
}
export const rotate=(p:Point,a:number):Point=>({x:p.x*Math.cos(rad(a))-p.y*Math.sin(rad(a)),y:p.x*Math.sin(rad(a))+p.y*Math.cos(rad(a))});
export function extent(p:Piece){
 const a=Math.abs(Math.cos(rad(p.angle))),b=Math.abs(Math.sin(rad(p.angle)));
 return {x:(p.w*a+p.h*b)/2,y:(p.w*b+p.h*a)/2};
}
export function hit(p:Piece,pt:Point,tolerance=0){
 const d=rotate({x:pt.x-p.x,y:pt.y-p.y},-p.angle);
 return Math.abs(d.x)<=p.w/2+tolerance&&Math.abs(d.y)<=p.h/2+tolerance;
}
export function clampToRoom(p:Piece,r:Room){
 const b=extent(p);
 return {...p,x:round(Math.max(b.x,Math.min(r.w-b.x,p.x))),y:round(Math.max(b.y,Math.min(r.h-b.y,p.y)))};
}
export function inRoom(p:Piece,r:Room){
 const b=extent(p),eps=.00006;
 return p.x>=b.x-eps&&p.x+b.x<=r.w+eps&&p.y>=b.y-eps&&p.y+b.y<=r.h+eps;
}
// Separating axis test on the four face normals. Touching edges are allowed.
export function overlaps(a:Piece,b:Piece){
 if(a.kind==="zone"||b.kind==="zone")return false;
 const dx=b.x-a.x,dy=b.y-a.y;
 if(Math.abs(dx)>a.w+a.h+b.w+b.h||Math.abs(dy)>a.w+a.h+b.w+b.h)return false;
 for(const t of [a.angle,a.angle+90,b.angle,b.angle+90]){
  const radius=(p:Piece)=>(Math.abs(Math.cos(rad(p.angle-t)))*p.w+Math.abs(Math.sin(rad(p.angle-t)))*p.h)/2;
  if(Math.abs(dx*Math.cos(rad(t))+dy*Math.sin(rad(t)))>=radius(a)+radius(b)-.0001)return false;
 }
 return true;
}
export function analyze(room:Room){
 const issues=new Set<string>();let machines=0,built=0,reserved=0;
 for(let i=0;i<room.items.length;i++){
  const a=room.items[i];if(!inRoom(a,room))issues.add(a.id);
  if(a.kind==="zone")continue;
  if(a.kind==="machine")machines+=a.w*a.h;
  else if(a.kind==="aisle"||a.kind==="door")reserved+=a.w*a.h;
  else built+=a.w*a.h;
  for(let j=0;j<i;j++)if(overlaps(a,room.items[j])){issues.add(a.id);issues.add(room.items[j].id)}
 }
 const total=room.w*room.h,used=machines+built;
 return {issues,total,machines,built,used,reserved,free:Math.max(0,total-used-reserved)};
}
export function place(room:Room,p:Piece,at?:Point){
 const b=extent(p);
 if(b.x*2>room.w+.00001||b.y*2>room.h+.00001)return null;
 const solids=room.items.filter(i=>i.kind!=="zone").map(i=>({i,b:extent(i)}));
 const fits=(q:Piece,gap=0)=>!solids.some(s=>Math.abs(q.x-s.i.x)<b.x+s.b.x+gap&&Math.abs(q.y-s.i.y)<b.y+s.b.y+gap&&overlaps(s.i,gap?{...q,w:p.w+gap,h:p.h+gap}:q));
 if(at){const exact=clampToRoom({...p,...at},room);if(fits(exact))return exact}
 const step=Math.max(.2,Math.max(room.w,room.h)/95);
 // Row-first packing leaves a small visual gutter without imposing a clearance rule.
 for(const pad of [.35,0]){
  for(let y=b.y+pad;y<=room.h-b.y-pad+.00001;y+=step)
   for(let x=b.x+pad;x<=room.w-b.x-pad+.00001;x+=step){
    const q={...p,x:round(x),y:round(y)};
    if(fits(q,pad?.5:0))return q;
   }
 }
 return null;
}

// Drag the selected corner in local axes. The opposite corner remains anchored.
export function resizeFromCorner(item:Piece,sign:Point,delta:Point,snap:boolean,room:Room){
 const local=rotate(delta,-item.angle);
 const length=(n:number)=>Math.min(100,Math.max(.1,snap?Math.round(n*10)/10:round(n)));
 const w=length(item.w+local.x*sign.x),h=length(item.h+local.y*sign.y);
 function proposal(t:number){
  const width=round(item.w+(w-item.w)*t),height=round(item.h+(h-item.h)*t);
  const offset=rotate({x:(width-item.w)*sign.x/2,y:(height-item.h)*sign.y/2},item.angle);
  return {...item,w:width,h:height,x:round(item.x+offset.x),y:round(item.y+offset.y)};
 }
 const target=proposal(1);
 if(inRoom(target,room))return target;
 let start=0,end=1;
 for(let k=0;k<16;k++){const mid=(start+end)/2;if(inRoom(proposal(mid),room))start=mid;else end=mid}
 return proposal(start);
}
