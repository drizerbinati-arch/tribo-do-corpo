"use client";
import {useLayoutEffect,useRef} from "react";
import {drawMap,toScreen} from "./floor-draw";
import {hit,rad,type Station,type Room} from "@/lib/floor-plan";
import type {Heat} from "@/lib/studio";
export const ramp=["#d6dfeb","#86d9cd","#f8ce6b","#fe8858","#df2542"];
export const intensity=(x:number)=>x<=0?0:x<.25?1:x<.5?2:x<.75?3:4;
export function StudioMap({room,busy,stations,selected="",heat,select}:{room:Room;busy:string[];stations:Station[];selected?:string;heat?:Heat[];select?:(id:string)=>void}){
 const ref=useRef<HTMLCanvasElement>(null),pick=useRef((x:number,y:number)=>{});
 useLayoutEffect(()=>{
  const cv=ref.current!,c=cv.getContext("2d")!;
  const highest=Math.max(1,...(heat??[]).map(h=>h.ms)),times=new Map(heat?.map(h=>[h.id,h.ms]));
  function draw(){
   const width=Math.max(100,cv.clientWidth),height=Math.max(100,cv.clientHeight),d=Math.min(2,devicePixelRatio||1);
   cv.width=Math.round(width*d);cv.height=Math.round(height*d);c.setTransform(d,0,0,d,0,0);
   const scale=Math.min((width-61)/room.w,(height-63)/room.h),cam={width,height,scale,ox:(width-room.w*scale)/2+7,oy:(height-room.h*scale)/2+6};
   const chosen=room.items.find(x=>x.machine===selected);
   drawMap(c,cam,{room,busy,stations,editor:false,names:!heat,grid:true,issues:new Set(),selected:chosen?.id||"",analytics:!!heat});
   for(const p of room.items.filter(p=>p.machine)){
    const a=toScreen(p,cam),w=p.w*scale,h=p.h*scale;
    if(heat){
     const v=(times.get(p.machine!)||0)/highest,color=ramp[intensity(v)];
     c.save();c.translate(a.x,a.y);c.rotate(rad(p.angle));
     c.fillStyle=color+(v?"7a":"85");c.strokeStyle=color;c.lineWidth=Math.min(4,scale*.12);
     c.shadowColor=color;c.shadowBlur=12;c.beginPath();c.roundRect(-w/2-1,-h/2-1,w+2,h+2,5);c.fill();c.stroke();c.restore();
    }
    if(p===chosen){
     const x=a.x,y=a.y,r=Math.max(13,Math.hypot(w,h)/2+4);
     c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.lineWidth=5;c.strokeStyle="white";c.stroke();c.lineWidth=2.7;c.strokeStyle="#bf1c3a";c.stroke();
     const above=y-r>=22,yy=above?y-r-13:y+r+13;
     c.fillStyle="#bd1c38";c.beginPath();c.moveTo(x,above?yy+10:yy-10);c.lineTo(x-8,yy);c.lineTo(x+8,yy);c.fill();
     c.beginPath();c.arc(x,yy,8,0,Math.PI*2);c.fill();c.beginPath();c.arc(x,yy,3,0,Math.PI*2);c.fillStyle="white";c.fill();
    }
   }
   pick.current=(x,y)=>{const part=room.items.find(p=>p.machine&&hit(p,{x:(x-cam.ox)/scale,y:(y-cam.oy)/scale},3/scale));if(part?.machine)select?.(part.machine)};
  }
  const observer=new ResizeObserver(draw);observer.observe(cv);draw();return()=>observer.disconnect();
 },[room,busy,stations,selected,heat,select]);
 return <canvas className="st-canvas" ref={ref} aria-label={"Planta de "+room.name+(selected?". Destaque para "+stations.find(m=>m.id===selected)?.name:"")} role="img" style={{cursor:select?"pointer":"default"}} onClick={e=>{const a=e.currentTarget.getBoundingClientRect();pick.current(e.clientX-a.left,e.clientY-a.top)}}/>;
}
