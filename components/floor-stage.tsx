"use client";
import {useEffect,useLayoutEffect,useRef,useState,type PointerEvent as PE} from "react";
import {Focus,Minus,Plus,Maximize2,Minimize2,Grid2x2,Tags,Magnet,LockKeyhole} from "lucide-react";
import {resizeFromCorner,rotate,hit,angleOf,clampToRoom,round,qty,type Piece,type Point,type Room} from "@/lib/floor-plan";
import {drawMap,handle,toPlan,toScreen,type Camera,type DrawOptions} from "./floor-draw";

type Props=DrawOptions&{pick:(id:string)=>void;change:(p:Piece)=>void;drop:(key:string,pt:Point)=>void;snap:boolean;toggleSnap:()=>void;toggleGrid:()=>void;toggleNames:()=>void;expand:()=>void;wide:boolean;focus:{id:string;n:number};preview:(p:Piece|null)=>void};
type Drag={start:Point;initial:Point;id:string;part?:Piece;corner?:Point;mode:"resize"|"move"|"turn"|"pan"|"pick";moved:boolean;angle:number};
const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
const pointerAngle=(a:Point,b:Point)=>Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;
export function floorImage(opts:DrawOptions){
 const {room}=opts,pad=78,s=Math.min(2300/room.w,1550/room.h);const cv=document.createElement("canvas");
 const width=Math.max(1000,Math.ceil(room.w*s+pad*2)),height=Math.ceil(room.h*s+pad*2);
 cv.width=width;cv.height=height+140;
 const c=cv.getContext("2d")!;
 c.fillStyle="white";c.fillRect(0,0,cv.width,cv.height);c.fillStyle="#192a40";c.font="700 30px Arial";c.fillText("TRIBO DO CORPO    /    "+room.name,38,49,width-80);
 c.save();c.translate(0,75);drawMap(c,{width,height,ox:(width-room.w*s)/2+6,oy:pad,scale:s},{...opts,selected:"",editor:false,names:true});c.restore();
 c.fillStyle="#34465d";c.font="23px Arial";c.fillText(qty(room.w)+" × "+qty(room.h)+" m    •    "+qty(room.w*room.h)+" m²    •    "+room.items.filter(i=>i.machine).length+" aparelhos    •    Verde: livre    /    Azul: em uso    /    Laranja: indisponível",38,cv.height-23,width-76);
 const a=document.createElement("a");a.href=cv.toDataURL("image/png");a.download="Tribo-"+room.name.replace(/[^a-z0-9_-]/gi,"-")+".png";a.click();
}
function framed(room:Room,width:number,height:number,zoom:number,shift:Point):Camera{
 const s=Math.min((width-76)/room.w,(height-88)/room.h)*zoom;
 return {width,height,scale:s,ox:(width-room.w*s)/2+5+shift.x,oy:(height-room.h*s)/2+1+shift.y};
}
export function FloorStage(props:Props){
 const {room,selected,editor,snap,pick,change,preview}=props;
 const el=useRef<HTMLCanvasElement>(null),drag=useRef<Drag|null>(null),live=useRef<Piece|null>(null);
 const touches=useRef(new Map<number,Point>()),pinch=useRef<{d:number;zoom:number;anchor:Point}|null>(null);
 const [size,setSize]=useState({width:700,height:460}),[zoom,setZoom]=useState(1),[pan,setPan]=useState({x:0,y:0});
 const [hover,setHover]=useState(""),[dragging,setDragging]=useState(false);
 const {width,height}=size,cam=framed(room,width,height,zoom,pan);
 const part=room.items.find(i=>i.id===selected);
 function clampPan(raw:Point,z:number){
  const frame=framed(room,width,height,z,{x:0,y:0});
  const maxX=Math.max(0,(room.w*frame.scale-width)/2+60),maxY=Math.max(0,(room.h*frame.scale-height)/2+60);
  return {x:Math.min(maxX,Math.max(-maxX,raw.x)),y:Math.min(maxY,Math.max(-maxY,raw.y))};
 }
 function fit(){setZoom(1);setPan({x:0,y:0})}
 function zoomTo(value:number,screen={x:width/2,y:height/2},anchor=toPlan(screen,cam)){
  const z=Math.max(1,Math.min(8,value));
  const target=toScreen(anchor,framed(room,width,height,z,{x:0,y:0}));
  setPan(clampPan({x:screen.x-target.x,y:screen.y-target.y},z));setZoom(z);
 }
 useLayoutEffect(()=>{
  const canvas=el.current!;const observer=new ResizeObserver(()=>setSize({width:Math.max(150,canvas.clientWidth),height:Math.max(150,canvas.clientHeight)}));
  observer.observe(canvas);return()=>observer.disconnect();
 },[]);
 useEffect(()=>{fit()},[room.id,room.w,room.h,width,height]);
 useEffect(()=>{
  const item=room.items.find(p=>p.id===props.focus.id);
  if(props.focus.n&&!item){fit();return}
  if(item&&props.focus.n)zoomTo(Math.max(zoom,Math.min(4,1.3/Math.max(.08,cam.scale*item.w/100))),{x:width/2,y:height/2},item);
 },[props.focus.n]);
 useLayoutEffect(()=>{
  const canvas=el.current!,ctx=canvas.getContext("2d")!,ratio=Math.min(2.5,window.devicePixelRatio||1);
  if(canvas.width!==Math.round(width*ratio)||canvas.height!==Math.round(height*ratio)){
   canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
  }
  ctx.setTransform(ratio,0,0,ratio,0,0);drawMap(ctx,cam,props);
 });
 const coords=(e:{clientX:number;clientY:number})=>{const r=el.current!.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}};
 function resolve(pos:Point){
  const at=toPlan(pos,cam),items=room.items.slice().reverse();
  const turn=part&&editor&&!part.locked&&dist(toScreen(handle(part,cam),cam),pos)<16;
  const delta=part?rotate({x:at.x-part.x,y:at.y-part.y},-part.angle):null;
  let corner:Point|undefined;
  if(delta&&part&&editor&&!part.locked&&!turn){
   const d=Math.hypot(Math.abs(delta.x)-part.w/2,Math.abs(delta.y)-part.h/2)*cam.scale;
   const limit=Math.min(12,Math.min(part.w,part.h)*cam.scale*.32);
   if(d<=limit)corner={x:Math.sign(delta.x),y:Math.sign(delta.y)};
  }
  const chosen=corner||turn?part:items.find(p=>p.kind!=="zone"&&hit(p,at))||items.find(p=>p.kind!=="zone"&&hit(p,at,4/cam.scale))||items.find(p=>p.kind==="zone"&&hit(p,at));
  return {chosen,turn,corner};
 }
 function down(e:PE<HTMLCanvasElement>){
  if(e.button!==0)return;
  el.current!.focus({preventScroll:true});el.current!.setPointerCapture(e.pointerId);
  const pos=coords(e);touches.current.set(e.pointerId,pos);
  if(touches.current.size>1){
   const [a,b]=Array.from(touches.current.values());
   pinch.current={d:Math.max(1,dist(a,b)),zoom,anchor:toPlan({x:(a.x+b.x)/2,y:(a.y+b.y)/2},cam)};
   drag.current=null;live.current=null;preview(null);return;
  }
  const {chosen,turn,corner}=resolve(pos),id=chosen?.id||"";
  const mode=corner?"resize":turn?"turn":chosen&&editor&&!chosen.locked&&(chosen.kind!=="zone"||id===selected)?"move":zoom>1?"pan":"pick";
  drag.current={start:pos,initial:pan,part:chosen,id,mode,corner,angle:chosen?pointerAngle(toScreen(chosen,cam),pos):0,moved:false};
  setDragging(true);
 }
 function move(e:PE<HTMLCanvasElement>){
  const pos=coords(e);
  if(touches.current.has(e.pointerId))touches.current.set(e.pointerId,pos);
  if(pinch.current&&touches.current.size>1){
   const [a,b]=Array.from(touches.current.values());
   zoomTo(pinch.current.zoom*dist(a,b)/pinch.current.d,{x:(a.x+b.x)/2,y:(a.y+b.y)/2},pinch.current.anchor);return;
  }
  const d=drag.current;
  if(!d){if(e.pointerType==="mouse"){const {chosen,turn,corner}=resolve(pos);setHover(corner?"nwse-resize":turn?"crosshair":chosen?editor&&!chosen.locked?"move":"pointer":zoom>1?"grab":"")}return}
  if(dist(d.start,pos)<3&&!d.moved)return;
  d.moved=true;
  const x=pos.x-d.start.x,y=pos.y-d.start.y;
  if(d.mode==="pan"){setPan(clampPan({x:d.initial.x+x,y:d.initial.y+y},zoom));return}
  if(!d.part||d.mode==="pick")return;
  const grid=(v:number)=>snap?Math.round(v*10)/10:round(v);
  const a=d.part.angle+pointerAngle(toScreen(d.part,cam),pos)-d.angle;
  live.current=d.corner?resizeFromCorner(d.part,d.corner,{x:x/cam.scale,y:y/cam.scale},snap,room):clampToRoom(d.mode==="turn"?{...d.part,angle:angleOf(snap?Math.round(a/15)*15:a)}:{...d.part,x:grid(d.part.x+x/cam.scale),y:grid(d.part.y+y/cam.scale)},room);
  if(selected!==d.id)pick(d.id);
  preview(live.current);
 }
 function end(e:PE<HTMLCanvasElement>,cancel=false){
  touches.current.delete(e.pointerId);if(touches.current.size<2)pinch.current=null;
  if(!cancel&&drag.current){
   if(live.current)change(live.current);
   else if(!drag.current.moved)pick(drag.current.id);
  }
  live.current=null;preview(null);drag.current=null;setDragging(false);
 }
 const icon=(title:string,node:React.ReactNode,fn:()=>void,on?:boolean,disabled=false)=><button type="button" title={title} aria-label={title} aria-pressed={on} disabled={disabled} onClick={fn}>{node}</button>;
 return <div className="fl-stage-wrap">
  <div className="fl-tools">
   <div>{icon("Reduzir zoom",<Minus/>,()=>zoomTo(zoom/1.3),undefined,zoom<=1)}<button type="button" onClick={fit} title="Voltar a 100%">{Math.round(zoom*100)}%</button>{icon("Ampliar",<Plus/>,()=>zoomTo(zoom*1.3),undefined,zoom>=8)}{icon("Enquadrar sala",<Focus/>,fit)}</div>
   <div>{editor&&icon("Encaixar a cada 10 cm e 15°",<Magnet/>,props.toggleSnap,snap)}{icon("Mostrar grade",<Grid2x2/>,props.toggleGrid,props.grid)}{icon("Nomes dos aparelhos",<Tags/>,props.toggleNames,props.names)}{icon(props.wide?"Sair da tela cheia":"Tela cheia",props.wide?<Minimize2/>:<Maximize2/>,props.expand)}</div>
  </div>
  <div className="fl-board">
   <canvas ref={el} tabIndex={0} role="application" aria-label={"Planta de "+room.name+". Selecione um item na lista ou no mapa."} style={{cursor:dragging?"grabbing":hover||"default"}}
    onPointerDown={down} onPointerMove={move} onPointerUp={e=>end(e)} onPointerCancel={e=>end(e,true)} onLostPointerCapture={e=>{if(touches.current.has(e.pointerId))end(e,true)}}
    onDragOver={e=>{if(editor&&e.dataTransfer.types.includes("application/x-tribo")){e.preventDefault();e.dataTransfer.dropEffect="copy"}}}
    onDrop={e=>{e.preventDefault();if(editor)props.drop(e.dataTransfer.getData("application/x-tribo"),toPlan(coords(e),cam))}}/>
   {!room.items.length&&<div className="fl-empty"><strong>Sala vazia</strong><span>{editor?"Adicione um aparelho ou desenhe a estrutura.":"Ainda não há equipamentos nesta sala."}</span></div>}
   {part?.locked&&<div className="fl-lock-note"><LockKeyhole/>Posição fixa</div>}
  </div>
  <div className="fl-legend"><span><i/>Livre</span><span><i/>Em uso</span><span><i/>Indisponível</span><small>{zoom>1?"Arraste o fundo para mover":"Linhas principais de "+(cam.scale>=9?"1 m":"5 m")}</small></div>
 </div>;
}
