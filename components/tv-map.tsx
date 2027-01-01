import {Apparatus} from "@/components/apparatus";
import {useId} from "react";
import type {Room, Station} from "@/lib/floor-plan";
import {status} from "@/lib/tv";
import {MachineMark} from "./tribo-art";

// Coordinates and footprint rotations use the same metres as the floor editor.
// Only the numbered machines are highlighted, keeping the side list readable.
export function TVMap({room,rows,occupied,offset}:{room:Room;rows:Station[];occupied:Set<string>;offset:number}) {
  const id="grid"+useId().replace(/\W/g,"");
  const unit=Math.min(room.w/13,room.h/10);
  const index=new Map(rows.map((m,i)=>[m.id,i]));
  const items=[...room.items].sort((a,b)=>Number(b.kind==="zone")-Number(a.kind==="zone"));
  return <svg className="air-map" viewBox={[-unit*0.65,-unit*0.65,room.w+unit*1.3,room.h+unit*1.3].join(" ")} role="img" aria-label={"Planta de "+room.name+". "+rows.map((s,i)=>(i+1+offset)+". "+s.name).join(", ")}>
    <defs><pattern id={id} width={unit} height={unit} patternUnits="userSpaceOnUse">
      <path d={'M'+unit+' 0H0V'+unit} fill="none" stroke="#304051" strokeWidth={unit*.025}/>
    </pattern></defs>
    <rect width={room.w} height={room.h} className="air-floor" fill="#141e2b"/>
    <rect width={room.w} height={room.h} fill={"url(#"+id+")"} stroke="#708298" strokeWidth={unit*.09}/>
    {items.map(p=>{
      const m=rows.find(s=>s.id===p.machine);
      const machine=p.kind==="machine";
      return <g key={p.id} transform={'translate('+p.x+' '+p.y+') rotate('+p.angle+')'} className={m?status(m,occupied):""}>
        <rect x={-p.w/2} y={-p.h/2} width={p.w} height={p.h} rx={machine?unit*.14:0}
          className={machine?"air-base":undefined} fill={machine?"#2b384a":p.kind==="wall"||p.kind==="column"?"#8a9aae":p.kind==="door"?"#bcd9ff":p.kind==="zone"?p.color:"#515f70"}
          fillOpacity={p.kind==="zone"?.22:p.kind==="aisle"?.34:1} stroke={m?"currentColor":"none"} strokeWidth={unit*.06}/>
        {machine&&<g opacity={m ? .95 : .6} transform={'translate('+-p.w/2+' '+-p.h/2+') scale('+p.w/48+' '+p.h/48+')'}>{m?<Apparatus inline m={m}/>:<MachineMark inline shape={p.shape}/>}</g>}
      </g>
    })}
    {items.map(p=>{
      const i=p.machine?index.get(p.machine):undefined;
      if(i===undefined)return null;
      return <g key={p.id} className={status(rows[i],occupied)} transform={'translate('+(p.x+Math.min(p.w*.34,unit*.66))+' '+(p.y-Math.min(p.h*.33,unit*.72))+') scale('+unit+')'}>
        <circle className="air-dot" r=".57" fill="currentColor" stroke="#0a101a" strokeWidth=".09"/>
        <text fill="#0a101a" fontSize=".65" fontWeight="800" textAnchor="middle" y=".22">{i+offset+1}</text>
      </g>
    })}
  </svg>
}
