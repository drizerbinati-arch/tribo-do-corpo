"use client";
import {useId,useMemo,useState} from "react";
import {ArrowLeftRight,Box,Check,ChevronRight,MapPin,Minus,Plus,Route,TriangleAlert} from "lucide-react";
import {qty,rotate,analyze,type Piece,type Point,type Room,type Station} from "@/lib/floor-plan";
import {routeTo,closeFits} from "@/lib/live-map";

type Props={room:Room;stations:Station[];busy:string[];selected?:string;select?:(id:string)=>void;fixed?:boolean};
const color={free:"#07987e",busy:"#3465db",off:"#df701b",active:"#e52747"};
const proj=(x:number,y:number,z=0)=>[(x-y)*.866,(x+y)*.5-z];
const point=(p:Point)=>proj(p.x,p.y).join(",");
const steel="#485775",ink="#25314b",rubber="#151e33",pad="#e43a50",silver="#97a9c3";
// Alturas de referência dos desenhos em metros, antes de aplicar a medida do fabricante.
const reference={treadmill:1.265,rack:1,bike:1.09,press:1.25,bench:1.16,row:.87,cable:1.61,station:1.61};
function Model({p,accent,height}:{p:Piece;accent:string;height?:number}){
 const {w,h,shape}=p;
 const vertical=height?height/reference[shape]:1;
 // Modelo local normalizado. Cada vértice é girado e projetado no sistema da sala.
 function xyz(x:number,y:number,z:number){
  const v=rotate({x:(x-.5)*w,y:(y-.5)*h},p.angle);
  return proj(p.x+v.x,p.y+v.y,z*vertical);
 }
 function beam(x:number,y:number,z:number,a:number,b:number,c:number,r=.07,fill=steel){
  const [x1,y1]=xyz(x,y,z),[x2,y2]=xyz(a,b,c);
  return <g strokeLinecap="round"><line x1={x1} y1={y1} x2={x2} y2={y2} stroke={ink} strokeWidth={r+.025}/><line x1={x1} y1={y1} x2={x2} y2={y2} stroke={fill} strokeWidth={r}/></g>
 }
 function slab(x:number,y:number,a:number,b:number,z:number,d:number,fill:string){
  const base=[[x,y],[a,y],[a,b],[x,b]];
  const pts=(l:number)=>base.map(([u,v])=>xyz(u,v,l).join(","));
  const lo=pts(z),hi=pts(z+d);
  return <g stroke="#15223c" strokeWidth=".014" strokeLinejoin="round">
   {base.map(([u,v],i)=>{
    const j=(i+1)%4;
    if(xyz(u,v,0)[0]<xyz(base[j][0],base[j][1],0)[0])return null;
    return <polygon key={i} points={[lo[i],lo[j],hi[j],hi[i]].join(" ")} fill={fill} style={{filter:"brightness("+(i%2?.62:.8)+")"}}/>
   })}
   <polygon points={hi.join(" ")} fill={fill}/>
  </g>
 }
 if(p.kind!=="machine")return slab(0,0,1,1,0,p.kind==="wall"?.64:p.kind==="counter"?.85:1.25,p.kind==="counter"?"#e1bf95":"#b1bed3");
 const feet=<>{beam(.13,.12,.1,.87,.12,.1,.1)}{beam(.13,.89,.1,.87,.89,.1,.1)}{beam(.5,.12,.12,.5,.9,.12)}</>;
 return <>
  {slab(0,0,1,1,.015,.048,accent)}
  {shape==="treadmill"?<>
   {slab(.08,.08,.92,.96,.07,.15,steel)}{slab(.2,.09,.8,.94,.22,.02,rubber)}
   {[.1,.9].map(x=><g key={x}>{beam(x,.29,.25,x,.12,1.18)}{beam(x,.15,1,x,.43,1,.058,rubber)}</g>)}
   {slab(.06,.04,.94,.22,1.14,.11,ink)}{slab(.28,.09,.72,.18,1.25,.015,"#54e7d4")}
  </>:shape==="rack"?<>
   {feet}{[.08,.92].map(x=><g key={x}>{beam(x,.5,.1,x,.5,.94)}</g>)}
   {[.41,.86].map(z=><g key={z}>{slab(.04,.17,.96,.83,z,.06,silver)}{Array.from({length:8},(_,i)=><g key={i}>{beam(.11+i*.11,.2,z+.14,.11+i*.11,.8,z+.14,.148,rubber)}</g>)}</g>)}
  </>:shape==="bike"?<>
   {feet}{beam(.5,.31,.42,.5,.67,.34,.25)}{beam(.5,.29,.2,.5,.16,1.09)}{beam(.22,.18,1.06,.78,.18,1.06,.075,rubber)}
   {beam(.5,.59,.13,.5,.78,.85)}{slab(.26,.65,.74,.86,.85,.12,pad)}
   {beam(.32,.28,.41,.68,.28,.41,.5,ink)}{beam(.23,.54,.32,.77,.54,.32,.08,silver)}
  </>:shape==="press"?<>
   {feet}{[.17,.83].map(x=><g key={x}>{beam(x,.07,.12,x,.11,1.25)}{beam(x,.14,1.24,x,.78,.23,.072,silver)}</g>)}
   {beam(.28,.3,.81,.72,.3,.81,.26,rubber)}{beam(.04,.26,.87,.96,.26,.87,.09)}
   {[.1,.9].map(x=><g key={x}>{beam(x-.048,.26,.87,x+.048,.26,.87,.37,ink)}</g>)}
   {slab(.29,.61,.71,.78,.23,.1,pad)}{beam(.5,.76,.29,.5,.91,.78,.32,pad)}
  </>:shape==="bench"?<>
   {feet}{[.16,.84].map(x=><g key={x}>{beam(x,.24,.14,x,.24,1.16)}</g>)}
   {beam(.5,.24,.14,.5,.24,.48)}{beam(.5,.82,.14,.5,.82,.48)}{slab(.36,.15,.64,.9,.46,.11,pad)}
   {beam(.02,.24,1.16,.98,.24,1.16,.06,silver)}
   {[.03,.9].map(x=><g key={x}>{beam(x,.24,1.16,x+.068,.24,1.16,.35,rubber)}</g>)}
  </>:<>
   {feet}{slab(.12,.07,.45,.28,.1,shape==="row"?.77:1.51,ink)}
   {[.3,.45,.6,.75].map(z=><g key={z}>{beam(.14,.29,z,.42,.29,z,.025,silver)}</g>)}
   {shape==="row"?beam(.5,.16,.84,.5,.52,.55):<>{beam(.3,.13,1.57,.64,.42,1.57)}{beam(.64,.42,1.57,.64,.42,1.19,.03)}{beam(.35,.42,1.19,.92,.42,1.19,.055,rubber)}</>}
   {beam(.56,.68,.11,.56,.68,.46)}{slab(.36,.55,.77,.83,.43,.11,pad)}
   {shape==="station"&&beam(.56,.81,.52,.56,.91,1.08,.27,ink)}
  </>}
 </>
}
function base(p:Piece){return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{const v=rotate({x:a*p.w/2,y:b*p.h/2},p.angle);return point({x:p.x+v.x,y:p.y+v.y})}).join(" ")}
export function IsoMap({room,stations,busy,selected,select,fixed=false}:Props){
 const [choice,set]=useState(""),[door,entry]=useState(""),[zoom,scale]=useState(1);
 const machines=room.items.filter(i=>i.machine),current=machines.find(i=>i.machine===(selected||choice));
 const doors=room.items.filter(i=>i.kind==="door"),entrance=doors.find(i=>i.id===door)||doors[0];
 const route=useMemo(()=>current?.machine?routeTo(room,current.machine,entrance?.id):[],[room,current,entrance]);
 const m=new Map(stations.map(i=>[i.id,i]));
 const height=(p:Piece)=>(m.get(p.machine!)?.specs?.height??0)/100;
 const pin=(p:Piece)=>Math.max(1.9,height(p)+.35);
 const top=Math.max(2.5,...machines.map(p=>pin(p)+.7));
 const mark=(p:Piece)=>p.machine===current?.machine?color.active:m.get(p.machine!)?.status!=="Disponível"?color.off:busy.includes(p.machine!)?color.busy:color.free;
 const name=(p:Piece)=>m.get(p.machine!)?.name||"Aparelho sem cadastro";
 const choose=(p:Piece)=>{if(fixed)return;set(p.machine!);select?.(p.machine!)};
 const {w,h}=room,s=w+h,k=Math.min(.66,Math.max(.22,s/57)),unit=s>50?5:s>22?2:1;
 const corners=[{x:0,y:0},{x:w,y:0},{x:w,y:h},{x:0,y:h}].map(point).join(" ");
 const id=useId().replace(/[^a-z0-9]/gi,"")+"floor";
 const flat=room.items.filter(p=>["door","aisle","zone"].includes(p.kind));
 const parts=room.items.filter(p=>!flat.includes(p)).sort((a,b)=>a.x+a.y-b.x-b.y);
 return <div className="lv lv-iso">
  <div className="lv-row lv-maptools"><span><Box size={17}/>Vista 3D</span>
   <button type="button" aria-label="Diminuir mapa" disabled={zoom<=1} onClick={()=>scale(zoom-.5)}><Minus size={16}/></button>
   <button type="button" onClick={()=>scale(1)} aria-label="Ajustar mapa">{zoom*100}%</button>
   <button type="button" aria-label="Aumentar mapa" disabled={zoom>=3} onClick={()=>scale(zoom+.5)}><Plus size={16}/></button>
  </div>
  <div className="lv-mapview" tabIndex={0} aria-label="Vista isométrica da sala">
   <div style={{width:100*zoom+"%",height:100*zoom+"%"}}>
    <svg viewBox={[-h*.866-.65,-top,s*.866+1.3,s*.5+top+.95].join(" ")} aria-label={"Planta de "+room.name} role="img">
     <defs><linearGradient id={id} x1="0" x2="0.9" y1="0" y2="1"><stop stopColor="#fff"/><stop offset="1" stopColor="#d9e5f4"/></linearGradient></defs>
     <polygon points={corners} transform="translate(0 .25)" fill="#9dabc3" stroke="#92a2bc" strokeWidth=".09"/>
     <polygon points={corners} fill={"url(#"+id+")"} stroke="#8094af" strokeWidth=".05"/>
     {[0,1].map(axis=>Array.from({length:Math.floor((axis?w:h)/unit)},(_,j)=><polyline key={j} points={axis?[point({x:j*unit,y:0}),point({x:j*unit,y:h})].join(" "):[point({x:0,y:j*unit}),point({x:w,y:j*unit})].join(" ")} stroke="#afc2db" strokeWidth=".014"/>))}
     {flat.map(p=><polygon key={p.id} points={base(p)} fill={p.kind==="door"?"#25b99d":p.color} fillOpacity={p.kind==="door"?1:.12} stroke={p.color} strokeDasharray=".16 .09" strokeWidth=".025"/>)}
     {route.length>0&&<><polyline points={route.map(point).join(" ")} fill="none" stroke="white" strokeWidth=".24" strokeLinejoin="round"/><polyline className="lv-trail" points={route.map(point).join(" ")} fill="none" stroke="#d61838" strokeWidth=".14" strokeLinecap="round" strokeLinejoin="round" strokeDasharray=".18 .2"/></>}
     {parts.map(p=><g key={p.id} onClick={p.machine?()=>choose(p):undefined} style={{cursor:p.machine&&!fixed?"pointer":"default"}}>
      <title>{p.machine?name(p):p.label}</title>
      <Model height={p.machine?height(p):undefined} p={p} accent={mark(p)}/>
      {p.machine&&<polygon points={base(p)} fill="transparent" stroke={mark(p)} strokeWidth={p===current?.115:.042}/>}
     </g>)}
     {machines.map(p=><g key={p.id} transform={"translate("+proj(p.x,p.y,p===current?pin(p):.12).join(" ")+")"} style={{cursor:fixed?"default":"pointer"}} onClick={()=>choose(p)}>
      {current===p&&<path d={"M0 0V"+(pin(p)-.1)} stroke="#dd193f" strokeWidth=".065"/>}
      <circle r={current===p?k*1.22:k*.48} stroke="white" strokeWidth={k*.14} fill={mark(p)}/>
      {current===p&&<path d="M-.34 -.05 L-.08 .25 .42 -.34" stroke="white" strokeWidth=".16" fill="none" transform={"scale("+k*1.6+")"}/>}
     </g>)}
    </svg>
   </div>
  </div>
  <div className="lv-legend">{["Livre","Em uso","Indisponível","Selecionado"].map((label,i)=><span key={label}><i style={{background:Object.values(color)[i]}}/>{label}</span>)}</div>
  {machines.length?<div className="lv-row lv-destination"><MapPin size={18}/><select disabled={fixed} aria-label="Destino na sala" value={current?.machine||""} onChange={e=>{const obj=machines.find(p=>p.machine===e.target.value);if(obj)choose(obj)}}>
   <option disabled value="">Escolha um aparelho</option>{machines.map(p=><option key={p.id} value={p.machine}>{name(p)} · {m.get(p.machine!)?.status!=="Disponível"?"Indisponível":busy.includes(p.machine!)?"Em uso":"Livre"}</option>)}
  </select></div>:<small>Adicione um aparelho à planta para traçar um caminho.</small>}
  {current&&<small>Base no mapa · {qty(current.w,4)} × {qty(current.h,4)} m{height(current)>0?" · Altura "+qty(height(current),4)+" m":" · Altura ilustrativa"}</small>}
  {current&&doors.length>1&&<select aria-label="Entrada de partida" value={entrance?.id} onChange={e=>entry(e.target.value)}>{doors.map((d,i)=><option value={d.id} key={d.id}>{d.label} {i+1}</option>)}</select>}
  {current&&<div className="lv-path"><Route size={16}/><small>{!entrance?"Esta sala ainda não tem uma entrada marcada.":!route.length?"Não foi encontrado caminho livre na planta. Confira o espaço no salão.":"Trajeto estimado a partir de "+entrance.label+". Confira a passagem no local."}</small></div>}
 </div>
}
export function LayoutCheck({room,compare,stations,busy,save,restore}:{room:Room;compare?:Room;stations:Station[];busy:string[];save:()=>void;restore?:()=>void}){
 const [margin,set]=useState(.4);
 function panel(r:Room,label:string){
  const a=analyze(r),ids=closeFits(r,margin);
  return <section key={label}><h3>{label}</h3><div className="lv-stats"><b>{r.items.filter(p=>p.machine).length} aparelhos</b><b>{a.issues.size?"Há sobreposição":qty(a.free)+" m² livres"}</b></div>
    <IsoMap room={r} stations={stations} busy={busy}/>
    {ids.size?<div className="lv-warning"><TriangleAlert size={16}/><span>Confira a folga de {r.items.filter(p=>ids.has(p.id)).map(p=>stations.find(m=>m.id===p.machine)?.name||"aparelho").join(", ")}.</span></div>:<p><Check size={16}/>Sem conflitos de folga na margem escolhida.</p>}
  </section>
 }
 return <div className="lv lv-compare">
  <div className="lv-row"><label>Folga de teste <select aria-label="Folga de teste" value={margin} onChange={e=>set(+e.target.value)}>{[.2,.4,.6,.8,1,1.2].map(n=><option value={n} key={n}>{qty(n)} m</option>)}</select></label>
   <button type="button" onClick={save}><ArrowLeftRight size={15}/>Guardar cenário A</button>{restore&&<button type="button" onClick={restore}>Restaurar A<ChevronRight size={14}/></button>}</div>
  <small>Edite em Planta e volte para comparar. O cenário A guarda a planta inteira apenas nesta edição. A margem é uma simulação ao redor dos aparelhos, sem certificação de segurança.</small>
  <div className="lv-pair">{compare&&panel(compare,"A · Referência")}{panel(room,"B · Em edição")}</div>
 </div>
}
