import {rad,extent,rotate,qty,type Station,type Room,type Piece,type Point} from "@/lib/floor-plan";
export type Camera={width:number;height:number;ox:number;oy:number;scale:number};
export type DrawOptions={room:Room;stations:Station[];busy:string[];issues:Set<string>;selected:string;grid:boolean;names:boolean;analytics?:boolean;highlightOnly?:boolean;heatColors?:Map<string,string>;editor:boolean};
export function handle(p:Piece,cam:Camera){const delta=rotate({x:0,y:-p.h/2-25/cam.scale},p.angle);return {x:p.x+delta.x,y:p.y+delta.y}}
export const toScreen=(p:Point,c:Camera)=>({x:c.ox+p.x*c.scale,y:c.oy+p.y*c.scale});
export const toPlan=(p:Point,c:Camera)=>({x:(p.x-c.ox)/c.scale,y:(p.y-c.oy)/c.scale});
const font=(size:number,weight=600)=>weight+" "+size+"px Inter,Arial,sans-serif";
const steel="#455369",dark="#1b2332",light="#a9b8cc",rail="#e7edf5";
type Pen=CanvasRenderingContext2D;
function box(c:Pen,x:number,y:number,w:number,h:number,fill:string,r=0){
 c.beginPath();c.roundRect(x,y,w,h,Math.max(0,r));c.fillStyle=fill;c.fill();
}
function line(c:Pen,x:number,y:number,u:number,v:number,color:string,w=1){
 c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=color;c.lineWidth=w;c.stroke();
}
function dot(c:Pen,x:number,y:number,r:number,color:string){c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=color;c.fill()}
function tag(c:Pen,title:string,x:number,y:number,color:string,s:number,weight=600){
 c.textAlign="center";c.textBaseline="middle";c.fillStyle=color;c.font=font(s,weight);c.fillText(title,x,y);
}
// Equipment is drawn in plan view, within its measured rectangular footprint.
export function drawStation(c:Pen,p:Piece,w:number,h:number){
 c.save();c.scale(w/100,h/100);c.translate(-50,-50);
 const r=(x:number,y:number,w:number,h:number,color=steel,corner=2)=>box(c,x,y,w,h,color,corner);
 const frame=(x:number,y:number,w:number,h:number)=>{r(x,y,w,h,dark);r(x+1,y+1,w-2,h-2,steel);r(x+1,y+1,w-2,1.35,light);if(w>3&&h>8)r(x+1,y+2,1,h-4,"#ffffff4a")};
 const pad=(x:number,y:number,w:number,h:number)=>{r(x,y+1,w,h,dark,5);r(x,y,w,h,p.color,5);r(x+3,y+2,w-6,1.8,"#ffffff73");r(x+2,y+4,2,h-8,"#ffffff34");r(x+2,y+h-4,w-4,2,"#00000026")};
 const bar=(y:number)=>{r(2,y-1.6,96,3.2,light);for(const x of [6,12,82,88])frame(x,y-11,5,22);r(20,y-2,60,4,steel);r(20,y-1.6,60,1,rail);for(const x of [6,82])r(x,y-3,11,6,"#1e2c40")};
 if(p.shape==="treadmill"){
  frame(8,6,84,92);r(17,12,66,81,"#202c3a",3);
  for(let j=30;j<=90;j+=4)r(19,j,62,.8,"#38475c");
  r(11,25,4,64,light);r(85,25,4,64,light);frame(5,12,90,10);
  for(const x of [4,88]){frame(x,16,8,29);r(x+1,32,6,10,p.color)}
  r(23,3,54,21,dark,5);r(28,6,44,10,"#516579");r(34,8,32,6,"#abdbd8");r(41,18,18,3,p.color);for(const x of [27,69])r(x,17,5,3,rail);
  line(c,27,94,73,94,p.color,2);
 }else if(p.shape==="bike"){
  frame(10,9,80,5);frame(10,86,80,5);frame(43,9,14,80);
  r(34,19,32,39,steel,13);r(39,20,22,33,light,9);r(41,20,6,33,rail,2);r(46,20,8,33,dark);
  for(const x of [10,81]){frame(x,5,9,20);r(x,4,9,8,p.color)}
  frame(12,20,77,5);r(34,6,32,14,dark,3);r(38,8,24,9,"#a3d6d8");
  frame(22,49,56,4);frame(17,42,12,16);frame(71,44,12,16);
  pad(29,65,42,17);pad(40,56,20,14);
 }else if(p.shape==="rack"){
  frame(1,5,98,90);r(4,12,92,75,light);r(6,16,88,67,dark);
  for(const y of [19,55])for(let i=0;i<8;i++){const x=8+i*10.7;r(x,y+10,8,6,rail);r(x-1,y,10,10,steel);r(x-1,y+17,10,10,steel);r(x+1,y+2,6,4,i%3===0?p.color:light)}
 }else if(p.shape==="bench"){
  frame(16,18,68,7);frame(46,18,8,71);frame(33,88,34,6);
  for(const x of [20,73]){frame(x,11,7,32);r(x-1,12,9,7,p.color)}
  pad(37,20,26,40);pad(38,64,24,17);bar(23);
 }else if(p.shape==="press"){
  frame(10,3,80,6);frame(9,89,82,7);
  for(const x of [14,79]){frame(x,5,7,87);r(x+2,13,3,68,rail)}
  frame(30,18,40,62);bar(38);frame(21,14,58,16);
  for(let j=25;j<77;j+=5)r(j,16,2,11,light);
  pad(32,54,36,15);pad(29,72,42,20);frame(24,59,5,22);frame(71,59,5,22);
 }else if(p.shape==="cable"){
  frame(5,7,90,9);frame(4,10,9,68);frame(87,10,9,68);
  for(const x of [10,72]){frame(x,5,18,32);for(let k=9;k<=32;k+=5)r(x+3,k,12,2,light);dot(c,x+9,39,6,dark);dot(c,x+9,39,2,light)}
  line(c,19,39,37,64,steel,2);line(c,81,39,63,64,steel,2);
  frame(26,63,48,5);frame(46,11,8,80);frame(30,89,40,6);pad(36,71,28,14);
 }else if(p.shape==="row"){
  frame(10,4,80,6);frame(14,87,72,6);frame(43,8,14,81);r(48,13,4,72,rail);
  r(28,6,44,25,steel,11);r(34,8,32,20,dark,10);r(45,8,10,19,p.color);
  frame(13,27,13,18);frame(74,27,13,18);frame(19,47,62,4);pad(27,64,46,14);
 }else{
  frame(17,6,66,9);frame(16,9,8,78);frame(76,9,8,78);frame(14,81,72,7);frame(46,10,8,77);
  frame(27,3,46,16);r(32,6,36,9,light);r(35,8,30,5,dark);pad(32,24,36,25);pad(30,53,40,16);
  for(const x of [7,84]){frame(x,27,9,35);r(x,53,9,8,p.color)}
  frame(21,74,58,6);r(17,89,66,8,dark,4);
 }
 c.restore();
}
function pattern(c:Pen,w:number,h:number,color:string){
 c.save();c.beginPath();c.rect(-w/2,-h/2,w,h);c.clip();
 for(let x=-w/2-h;x<w/2;x+=8)line(c,x,h/2,x+h,-h/2,color,1);
 c.restore();
}
function physical(c:Pen,p:Piece,cam:Camera,selected:boolean,invalid:boolean,unlinked:boolean,editor:boolean){
 const {scale:s}=cam,{x,y}=toScreen(p,cam),w=p.w*s,h=p.h*s;
 c.save();c.translate(x,y);c.rotate(rad(p.angle));
 if(p.kind==="zone"){
  box(c,-w/2,-h/2,w,h,p.color+"12",6);c.setLineDash([5,4]);c.strokeStyle=p.color+"85";c.lineWidth=1.2;c.stroke();c.setLineDash([]);
 }else if(p.kind==="door"||p.kind==="aisle"){
  box(c,-w/2,-h/2,w,h,"#e5f6ef");pattern(c,w,h,"#bee5d8");c.strokeStyle="#65b4a3";c.lineWidth=1;c.strokeRect(-w/2,-h/2,w,h);
 }else if(p.kind==="machine"){
  box(c,-w/2,-h/2,w,h,selected?"#ffebed":"#849bb216",5);
  c.shadowBlur=Math.min(6,s*.06);c.shadowOffsetY=Math.min(3,s*.035);c.shadowColor="#25324449";drawStation(c,p,w,h);c.shadowBlur=c.shadowOffsetY=0;
 }else{
  box(c,-w/2,-h/2,w,h,p.kind==="counter"?"#bba38c":"#515f72",2);
  if(p.kind==="column")pattern(c,w,h,"#8895a4");
  if(p.kind==="counter"&&w>6&&h>6)box(c,-w/2+3,-h/2+3,w-6,h-6,"#ebd6bb",2);
 }
 if(p.kind==="zone"||p.kind==="counter"||p.kind==="door"||p.kind==="aisle"){
  const t=p.kind==="zone",color=t?p.color:p.kind==="counter"?"#624e3e":"#176557";
  const size=Math.min(13,Math.max(8,s*.19),w/Math.max(2,(p.label.length+1)*.61),h*.5);
  if(size>=6){if(p.angle>90&&p.angle<270)c.rotate(Math.PI);tag(c,p.label,0,t?-h/2+size*.9:0,color,size,700)}
 }
 if(invalid||unlinked){box(c,-w/2,-h/2,w,h,"#f0424638",3);pattern(c,w,h,"#e92c4a94")}
 if(selected||invalid||unlinked){
  const col=invalid||unlinked?"#ed314c":"#ce263d";
  c.strokeStyle=col;c.lineWidth=2;c.strokeRect(-w/2-2,-h/2-2,w+4,h+4);
  if(selected&&editor&&!p.locked)for(const dx of [-1,1])for(const dy of [-1,1]){
   dot(c,dx*(w/2+2),dy*(h/2+2),4.6,col);dot(c,dx*(w/2+2),dy*(h/2+2),2.6,"#fff");
  }
 }
 c.restore();
}
export function drawMap(c:Pen,cam:Camera,opts:DrawOptions){
 const {room,stations,busy,issues,selected,grid,names,editor}=opts;
 const {width,height,ox:x,oy:y,scale:s}=cam,w=room.w*s,h=room.h*s;
 c.save();box(c,0,0,width,height,"#f2f5f9");
 for(let dx=x%18;dx<width;dx+=18)for(let dy=y%18;dy<height;dy+=18)dot(c,dx,dy,.9,"#cdd6e2");
 c.shadowColor="#172d4d28";c.shadowBlur=17;c.shadowOffsetY=6;box(c,x,y,w,h,"#fcfdff",2);c.shadowOffsetY=c.shadowBlur=0;
 if(grid){
  const step=s>=65?.2:s>=30?.5:s>=9?1:5;
  for(let i=1;i*step<room.w;i++){const strong=Number.isInteger(i*step);line(c,x+i*step*s,y,x+i*step*s,y+h,strong?"#cfdae5":"#e7eef5",strong?1:.8)}
  for(let i=1;i*step<room.h;i++){const strong=Number.isInteger(i*step);line(c,x,y+i*step*s,x+w,y+i*step*s,strong?"#cfdae5":"#e7eef5",strong?1:.8)}
 }
 const stationsById=new Map(stations.map(m=>[m.id,m])),inUse=new Set(busy);
 const ordered=[...room.items.filter(p=>p.kind==="zone"),...room.items.filter(p=>p.kind!=="zone")];
 for(const p of ordered){
  const color=p.machine&&opts.heatColors?.get(p.machine);
  if(color){
   const pos=toScreen(p,cam),w=p.w*s,h=p.h*s,pad=Math.min(6,s*.115);
   c.save();c.translate(pos.x,pos.y);c.rotate(rad(p.angle));
   c.shadowBlur=Math.min(15,s*.3);c.shadowColor=color+"b0";
   box(c,-w/2-pad,-h/2-pad,w+pad*2,h+pad*2,color+"55",6);
   c.shadowBlur=0;c.strokeStyle=color;c.lineWidth=Math.min(3.1,s*.1);c.stroke();c.restore();
  }
  physical(c,p,cam,p.id===selected&&!opts.highlightOnly,issues.has(p.id),!!p.machine&&!stationsById.has(p.machine),editor);
 }
 c.strokeStyle="#37465a";c.lineWidth=4;c.strokeRect(x-2,y-2,w+4,h+4);
 function ruler(length:number,value:number){
  line(c,0,0,length,0,"#798da7");for(const dx of [0,length])line(c,dx,-4,dx,4,"#798da7");
  const t=qty(value)+" m";c.font=font(11);const a=c.measureText(t).width+14;box(c,(length-a)/2,-9,a,18,"#f2f5f9",4);tag(c,t,length/2,0,"#415671",11);
 }
 c.save();c.translate(x,y-20);ruler(w,room.w);c.restore();c.save();c.translate(x-22,y+h);c.rotate(-Math.PI/2);ruler(h,room.h);c.restore();
 const labels:{x:number;y:number;w:number}[]=[];
 for(const p of ordered.filter(p=>p.kind==="machine").sort((a,b)=>Number(a.id!==selected)-Number(b.id!==selected))){
  const m=stationsById.get(p.machine!),pos=toScreen(p,cam),b=extent(p),sel=selected===p.id;
  const color=issues.has(p.id)||!m?"#de2344":m.status!=="Disponível"?"#ed9223":inUse.has(m.id)?"#326ee0":"#0eaa80";
  const x=pos.x+b.x*s*.78,y=pos.y-b.y*s*.8;
  if(!opts.analytics){dot(c,x,y,5.8,"#fff");dot(c,x,y,4.1,color)}
  if((names||sel)&&!(sel&&opts.highlightOnly)){
   let n=m?.name||"Sem cadastro";const sz=Math.max(10,Math.min(12,s*.2));
   c.font=font(sz);
   const maxName=Math.min(cam.width-24,Math.max(88,s*3.8));
   if(c.measureText(n).width>maxName){
    while(n.length>1&&c.measureText(n+"…").width>maxName)n=n.slice(0,-1);
    n+="…";
   }
   const width=c.measureText(n).width+14;
   const left=Math.min(cam.width-width-3,Math.max(3,pos.x-width/2)),top=pos.y+b.y*s-2;
   if(!sel&&(s<21||labels.some(r=>r.x<left+width&&left<r.x+r.w&&Math.abs(r.y-top)<20)))continue;
   labels.push({x:left,y:top,w:width});
   box(c,left,top,width,18,sel?"#bd233b":"#ffffffed",5);c.strokeStyle=sel?"#bd233b":"#d5e0ec";c.lineWidth=1;c.stroke();
   tag(c,n,left+width/2,top+9,sel?"#fff":"#24364b",sz);
  }
 }
 const p=room.items.find(t=>t.id===selected);
 if(p&&editor&&!p.locked){
  const a=toScreen(p,cam);c.translate(a.x,a.y);c.rotate(rad(p.angle));const yy=-p.h*s/2;
  line(c,0,yy,0,yy-25,"#ce263d",1.5);dot(c,0,yy-25,11,"#ce263d");dot(c,0,yy-25,5,"white");dot(c,0,yy-25,3.3,"#ce263d");
 }
 c.restore();
}
