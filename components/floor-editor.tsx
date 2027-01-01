"use client";
import {Apparatus} from "@/components/apparatus";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {ArrowRight,Check,ChevronDown,ChevronRight,Columns2,DoorOpen,Download,Dumbbell,Focus,Layers3,LockKeyhole,LockKeyholeOpen,MapPinned,MousePointer2,Move,PanelTop,Plus,Redo2,RotateCcw,RotateCw,Route,Ruler,Save,Search,Shapes,SquareDashed,Square,Trash2,TriangleAlert,Undo2,X} from "lucide-react";
import {angleOf,analyze,clampToRoom,colors,eqName,fixtures,initialRoom,inRoom,makePiece,place,qty,round,shapeLabels,silhouettes,startFloor,type Floor,type Piece,type Point,type Room,type Snapshot,type Station} from "@/lib/floor-plan";
import {IsoMap,LayoutCheck} from "./iso-map";
import {FloorStage,floorImage} from "./floor-stage";
import {drawStation} from "./floor-draw";

type Guard={current:boolean};
type Edition={editor:boolean;onNew?:()=>void;onSelect?:(id:string)=>void;guard?:Guard};
type Settings=Edition&{initial:Snapshot;stations:Station[];busy:string[];save:(plan:Floor,version:number)=>Promise<{version:number;updated?:string}>};
const id=()=>crypto.randomUUID();
const icons={wall:Columns2,column:Square,counter:PanelTop,aisle:Route,zone:SquareDashed,door:DoorOpen};
const notes={wall:"Divide dois espaços",column:"Obstáculo fixo",counter:"Recepção ou apoio",aisle:"Reserva uma passagem",zone:"Marca uma área sem ocupá-la",door:"Reserva o acesso"};
const keyList=Object.keys(fixtures) as (keyof typeof fixtures)[];
function Thumb({m}:{m:Station}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{const c=ref.current!.getContext("2d")!,p=makePiece("","machine",m),k=72/Math.max(p.w,p.h);c.clearRect(0,0,96,96);c.save();c.translate(48,48);drawStation(c,p,p.w*k,p.h*k);c.restore()},[m]);
 return <canvas ref={ref} width={96} height={96} aria-hidden="true"/>;
}
function Value({name,value,update,unit="m",negative=false}:{name:string;value:number;update:(n:number)=>void;unit?:string;negative?:boolean}){
 const [draft,setDraft]=useState<string|null>(null);
 return <label className="fl-value">{name}<span><input type="text" inputMode="decimal" aria-label={name} value={draft??qty(value,4)} onChange={e=>setDraft(e.target.value)}
 onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur();if(e.key==="Escape"){e.stopPropagation();setDraft(null)}}}
 onBlur={()=>{if(draft!==null){const v=Number(draft.trim().replace(",","."));if(draft.trim()&&Number.isFinite(v)&&(negative||v>=0))update(round(v));setDraft(null)}}}/>{unit}</span></label>;
}
function RoomSettings({room,close,apply,remove}:{room:Room;close:()=>void;apply:(r:Room)=>void;remove? :()=>void}){
 const ref=useRef<HTMLDialogElement>(null),[error,report]=useState("");
 useEffect(()=>{const d=ref.current!;d.showModal();return()=>d.close()},[]);
 function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const f=new FormData(e.currentTarget);
  const name=String(f.get("name")).trim(),w=Number(String(f.get("w")).replace(",",".")),h=Number(String(f.get("h")).replace(",","."));
  if(!name||!(w>=2&&h>=2&&w<=100&&h<=100))return report("Informe o nome e duas medidas entre 2 e 100 metros.");
  const r={...room,name,w:round(w),h:round(h)};
  if(r.items.some(p=>!inRoom(p,r)))return report("Há itens fora dessas medidas. Mova-os antes de reduzir a sala.");
  apply(r);
 }
 return <dialog ref={ref} className="fl-dialog" onCancel={close} aria-label="Medidas da sala">
 <form onSubmit={submit}>
  <div className="fl-line"><strong>Configurar sala</strong><button type="button" aria-label="Fechar" onClick={close}><X/></button></div>
  <label>Nome da sala<input required name="name" defaultValue={room.name} maxLength={48}/></label>
  <div className="fl-pair"><label>Largura (m)<input required inputMode="decimal" name="w" defaultValue={qty(room.w,4)}/></label><label>Comprimento (m)<input required inputMode="decimal" name="h" defaultValue={qty(room.h,4)}/></label></div>
  <p>Use as medidas internas. Para uma sala em L, cubra o recuo com um bloco de parede.</p>
  {error&&<div role="alert">{error}</div>}
  <div className="fl-line">{remove?<button type="button" className="fl-delete" onClick={remove}>Excluir sala</button>:<button type="button" onClick={close}>Cancelar</button>}<button type="submit" className="fl-primary"><Check/>Aplicar</button></div>
 </form></dialog>;
}
function FitDialog({item,room,close,add}:{item:Piece;room:Room;close:()=>void;add:(p:Piece)=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 const [error,report]=useState("");
 useEffect(()=>{const d=ref.current!;d.showModal();return()=>d.close()},[]);
 function fit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const f=new FormData(e.currentTarget);
  const w=Number(String(f.get("w")).replace(",",".")),h=Number(String(f.get("h")).replace(",","."));
  if(!(w>=.1&&w<=100&&h>=.1&&h<=100))return report("Use medidas em metros, entre 0,10 e 100.");
  const p={...item,w:round(w),h:round(h),angle:angleOf(Number(f.get("angle")))};
  const found=place(room,p);
  if(!found)return report("Sem encaixe automático. Experimente outro ângulo ou libere espaço na planta.");
  add(found);close();
 }
 return <dialog ref={ref} className="fl-dialog" onCancel={close} aria-label="Ajustar medidas">
 <form onSubmit={fit}>
 <div className="fl-line"><strong>Ajustar medidas</strong><button type="button" aria-label="Fechar" onClick={close}><X/></button></div>
 <p>O tamanho sugerido não encaixou. Confira as medidas reais ou gire o item antes de adicionar.</p>
 <div className="fl-pair"><label>Largura (m)<input name="w" inputMode="decimal" required defaultValue={qty(item.w)}/></label><label>Comprimento (m)<input name="h" inputMode="decimal" required defaultValue={qty(item.h)}/></label></div>
 <label>Rotação<select name="angle">{[0,45,90,135].map(a=><option value={a} key={a}>{a}°</option>)}</select></label>
 {error&&<div role="alert">{error}</div>}
 <div className="fl-line"><button type="button" onClick={close}>Cancelar</button><button type="submit" className="fl-primary"><Plus/>Adicionar</button></div>
 </form></dialog>;
}
type Frame={floor:Floor;room:string;item:string};
export function FloorEditor({initial,editor,stations,busy,save,onNew,onSelect,guard}:Settings){
 const [mode,view]=useState("Planta"),[scenario,reference]=useState<Floor>();
 const [floor,setFloor]=useState<Floor>(()=>initial.plan??startFloor());
 const [saved,setSaved]=useState(floor),[version,setVersion]=useState(initial.version),[saving,setSaving]=useState(false);
 const [roomId,setRoom]=useState(floor.rooms[0].id),[selected,pick]=useState(""),[live,preview]=useState<Piece|null>(null);
 const [past,history]=useState<Frame[]>([]),[next,future]=useState<Frame[]>([]);
 const [grid,toggleGrid]=useState(true),[names,toggleNames]=useState(true),[snap,toggleSnap]=useState(true),[wide,expand]=useState(false);
 const [focus,setFocus]=useState({id:"",n:0}),[search,filter]=useState(""),[tab,choose]=useState("Aparelhos");
 const [unplaced,retryFit]=useState<Piece|null>(null);
 const [settings,configure]=useState<Room|null>(null),[message,info]=useState(""),[error,warn]=useState("");
 const host=useRef<HTMLElement>(null),dirty=editor&&floor!==saved;
 const base=floor.rooms.find(r=>r.id===roomId)??floor.rooms[0];
 const room=live?{...base,items:base.items.map(i=>i.id===live.id?live:i)}:base;
 const part=room.items.find(i=>i.id===selected),measure=analyze(room);
 const rooms=floor.rooms.map(r=>r.id===room.id?room:r);
 const conflict=rooms.find(r=>(r===room?measure:analyze(r)).issues.size);
 const blocking=live?floor.rooms.find(r=>analyze(r).issues.size):conflict;
 const lookup=new Map(stations.map(m=>[m.id,m])),machine=part?.machine?lookup.get(part.machine):undefined;
 const positions=new Map<string,{item:Piece;r:Room}>();
 let missing:{item:Piece;r:Room}|undefined;
 for(const r of rooms)for(const item of r.items)if(item.machine){positions.set(item.machine,{item,r});if(!lookup.has(item.machine))missing={item,r}}
 const available=(m:Station)=>m.status==="Disponível"&&!busy.includes(m.id);
 const status=(m:Station)=>m.status!=="Disponível"?m.status:available(m)?"Livre":"Em uso";
 const results=stations.filter(m=>(editor||positions.has(m.id))&&eqName(m.name+" "+m.area).includes(eqName(search))).sort((a,b)=>Number(positions.has(a.id))-Number(positions.has(b.id)));
 const snapshot={floor,room:room.id,item:selected},draw={room,selected,stations,busy,editor,issues:measure.issues,grid,names};
 const placed=room.items.filter(i=>i.machine),inUse=placed.filter(i=>busy.includes(i.machine!)).length;
 const invalid=measure.issues.size>0,percent=(v:number)=>100*v/measure.total+"%";
 function restore(s:Frame){setFloor(s.floor);setRoom(s.room);pick(s.item);preview(null);warn("");info("")}
 function commit(plan:Floor,item=selected,r=room.id){
  if(!editor)return;
  history([...past.slice(-39),snapshot]);future([]);restore({floor:plan,room:r,item});
 }
 function undo(){if(!past.length)return;future([snapshot,...next]);history(past.slice(0,-1));restore(past[past.length-1])}
 function redo(){if(!next.length)return;history([...past,snapshot]);future(next.slice(1));restore(next[0])}
 function items(list:Piece[],s=selected){commit({...floor,rooms:floor.rooms.map(r=>r===base?{...r,items:list}:r)},s)}
 function change(p:Piece){
  const previous=base.items.find(i=>i.id===p.id);
  if(!previous||previous.locked&&p.locked)return;
  const q=clampToRoom(p,base);
  if(q.w<.1||q.h<.1||!inRoom(q,base))return warn("Essa medida não cabe na sala. O mínimo é 10 cm.");
  if(JSON.stringify(q)!==JSON.stringify(previous))items(base.items.map(i=>i.id===q.id?q:i),q.id);
 }
 function adjust(patch:Partial<Piece>){if(part)change({...part,...patch})}
 function turn(n:number){if(part)adjust({angle:angleOf(part.angle+n)})}
 function remove(){if(part&&!part.locked){items(base.items.filter(i=>i!==part),"");info("Retirado da planta. Use Desfazer para recuperar.")}}
 function visit(r:Room,p:Piece,center=true){
  setRoom(r.id);pick(p.id);if(center)setFocus(f=>({id:p.id,n:f.n+1}));
  const board=host.current?.querySelector(".fl-board")?.getBoundingClientRect();
  if(board&&board.top<0)requestAnimationFrame(()=>host.current?.querySelector(".fl-stage-wrap")?.scrollIntoView({block:"center"}));
 }
 function insert(key:string,pt?:Point){
  const keyId=key.slice(2),m=key.startsWith("m:")?lookup.get(keyId):undefined;
  const kind=m?"machine":keyList.find(k=>k===keyId&&key.startsWith("f:"));
  if(!editor||!kind||m&&positions.has(m.id))return;
  if(room.items.length>=250)return warn("Limite de 250 itens nesta sala.");
  const raw=makePiece(id(),kind,m),adjusted=place(base,raw,pt);
  if(!adjusted)return retryFit(raw);
  items([...base.items,adjusted],adjusted.id);
  if(!pt||adjusted.x!==pt.x||adjusted.y!==pt.y){
   setFocus(f=>({id:"",n:f.n+1}));visit(room,adjusted,false)
  }
  if(pt&&Math.hypot(adjusted.x-pt.x,adjusted.y-pt.y)>.2)info("Colocado no primeiro espaço livre.");
 }
 function moveTo(r:Room){
  if(!part||part.locked)return;
  const fit=place(r,part);if(!fit||r.items.length>=250)return warn("Não há espaço disponível na sala de destino.");
  commit({...floor,rooms:floor.rooms.map(a=>a===r?{...a,items:[...a.items,fit]}:a===base?{...a,items:a.items.filter(p=>p!==part)}:a)},fit.id,r.id);
 }
 async function persist(){
  if(saving||conflict||missing||!editor)return;
  setSaving(true);warn("");info("");
  try{const result=await save(floor,version);setVersion(result.version);setSaved(floor);info("Mapa salvo com sucesso.")}
  catch(e){warn(e instanceof Error?e.message:"Não foi possível salvar. Tente novamente.")}
  finally{setSaving(false)}
 }
 useEffect(()=>{
  if(guard)guard.current=dirty;
  const leave=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true};
  if(dirty)window.addEventListener("beforeunload",leave);
  return()=>{window.removeEventListener("beforeunload",leave);if(guard)guard.current=false};
 },[dirty,guard]);
 useEffect(()=>{if(!message)return;const t=setTimeout(()=>info(""),3900);return()=>clearTimeout(t)},[message]);
 useEffect(()=>{
  if(!wide)return;const old=document.body.style.overflow;document.body.style.overflow="hidden";return()=>{document.body.style.overflow=old};
 },[wide]);
 function keyboard(e:React.KeyboardEvent<HTMLElement>){
  if(mode!=="Planta"||settings||unplaced||(e.target as HTMLElement).matches("input,textarea,select"))return;
  if(e.key==="Escape"){if(selected)pick("");else expand(false);return}
  if(!editor)return;
  const k=e.key.toLowerCase();
  if(e.ctrlKey||e.metaKey){if(["z","y"].includes(k)){e.preventDefault();if(k==="y"||e.shiftKey)redo();else undo()}return}
  if(!part||part.locked)return;
  const n=e.shiftKey?1:.1;
  if(k==="delete")remove();
  else if(k==="r")turn(e.shiftKey?-90:90);
  else if(k.startsWith("arrow"))adjust({x:part.x+(k==="arrowright"?n:k==="arrowleft"?-n:0),y:part.y+(k==="arrowdown"?n:k==="arrowup"?-n:0)});
  else return;e.preventDefault();
 }
 const action=(label:string,icon:React.ReactNode,fn:()=>void,disabled=false)=><button type="button" title={label} aria-label={label} onClick={fn} disabled={disabled}>{icon}</button>;
 const roomsControl=<div className="fl-room">
  <label><Layers3/><select aria-label="Sala atual" value={room.id} onChange={e=>{setRoom(e.target.value);pick("");warn("")}}>{rooms.map(r=><option value={r.id} key={r.id}>{r.name}</option>)}</select><ChevronDown/></label>
  {editor?<><button type="button" title="Editar nome e medidas" onClick={()=>configure(base)}><Ruler/>{qty(room.w)} × {qty(room.h)} m</button>{action("Adicionar sala",<Plus/>,()=>configure(initialRoom(id(),"Sala "+(rooms.length+1))),rooms.length>=12)}</>:<span>{qty(room.w)} × {qty(room.h)} m</span>}
 </div>;
 const catalog=<>
  <div className="fl-tabs">{(editor?["Aparelhos","Estrutura"]:["Aparelhos"]).map(t=><button key={t} type="button" aria-pressed={t===tab} onClick={()=>choose(t)}>{t==="Aparelhos"?<Dumbbell/>:<Shapes/>}{t}</button>)}</div>
  {tab==="Aparelhos"?<>
   <label className="fl-search"><Search/><input value={search} type="search" placeholder="Buscar nome ou área" aria-label="Buscar aparelho no mapa" onChange={e=>filter(e.target.value)}/></label>
   <div className="fl-subline">{editor?(stations.filter(m=>!positions.has(m.id)).length+" fora do mapa"):"Selecione para localizar"}{editor&&onNew&&<button type="button" onClick={()=>{expand(false);onNew()}}><Plus/>Cadastrar</button>}</div>
   <div className="fl-list">
   {results.map(m=>{const loc=positions.get(m.id);return <button key={m.id} type="button" draggable={editor&&!loc} onDragStart={e=>e.dataTransfer.setData("application/x-tribo","m:"+m.id)} onClick={()=>loc?visit(loc.r,loc.item):insert("m:"+m.id)}
    aria-label={(loc?"Localizar ":"Adicionar ")+m.name} title={loc?"Localizar em "+loc.r.name:"Clique para adicionar ou arraste para o mapa"}>
    <Apparatus m={m}/><span><strong>{m.name}</strong><small>{loc?loc.r.name+" · "+status(m):m.area||"Sem setor"}</small></span>{loc?<Focus/>:<Plus/>}
   </button>})}
   {!results.length&&<p>{search?"Nenhum aparelho encontrado.":editor?"Cadastre um aparelho para posicioná-lo aqui.":"Nenhum aparelho na planta."}</p>}
   </div>
  </>:<div className="fl-list">{room.items.filter(p=>!p.machine).length>0&&<details className="fl-built"><summary>Estruturas na sala ({room.items.filter(p=>!p.machine).length})<ChevronDown/></summary>
   {room.items.filter(p=>!p.machine).map(p=><button type="button" key={p.id} onClick={()=>visit(room,p)}><span><strong>{p.label}</strong><small>{qty(p.w)} × {qty(p.h)} m</small></span>{p.locked?<LockKeyhole/>:<Focus/>}</button>)}</details>}{keyList.map(k=>{const I=icons[k];return <button key={k} type="button" draggable onDragStart={e=>e.dataTransfer.setData("application/x-tribo","f:"+k)} onClick={()=>insert("f:"+k)}><i><I/></i><span><strong>{fixtures[k]}</strong><small>{notes[k]}</small></span><Plus/></button>})}</div>}
 </>;
 const inspector=part&&<>
  <div className="fl-line fl-selection">{machine?<Thumb m={machine}/>:<Shapes/>}<div><strong>{machine?.name||(part.machine?"Fora do cadastro":part.label)}</strong><small>{machine?status(machine)+" · ":""}{qty(part.w)} × {qty(part.h)} m · {qty(part.w*part.h)} m²</small></div>
   {action("Fechar seleção",<X/>,()=>pick(""))}</div>
  {editor?<div className="fl-inspect" key={part.id}>
   {measure.issues.has(part.id)&&<div className="fl-collision">Sobreposição. Afaste os itens em vermelho ou desfaça o ajuste.</div>}
   <div className="fl-turn">
    {action("Girar 90° à esquerda",<RotateCcw/>,()=>turn(-90),part.locked)}
    {part.locked?<strong>{part.angle}°</strong>:<Value name="Rotação" unit="°" negative value={part.angle} update={n=>adjust({angle:angleOf(n)})}/>}
    {action("Girar 90° à direita",<RotateCw/>,()=>turn(90),part.locked)}
    {action(part.locked?"Destravar":"Fixar posição",part.locked?<LockKeyhole/>:<LockKeyholeOpen/>,()=>adjust({locked:!part.locked}))}
   </div>
   {part.locked?<p>Posição fixa. Destrave para editar.</p>:<>
    <div className="fl-pair">
     <Value name="Largura" value={part.w} update={w=>adjust({w})}/><Value name="Comprimento" value={part.h} update={h=>adjust({h})}/>
    </div>
    {machine?.specs?.width&&machine.specs.depth&&<button className="fl-btn" type="button" onClick={()=>adjust({w:machine.specs!.width!/100,h:machine.specs!.depth!/100})}>Usar medidas do cadastro · {qty(machine.specs.width)} × {qty(machine.specs.depth)} cm</button>}
    {part.machine?<label>Desenho do aparelho<select value={part.shape} onChange={e=>adjust({shape:e.target.value as Piece["shape"]})}>{silhouettes.map(s=><option key={s} value={s}>{shapeLabels[s]}</option>)}</select></label>:
    <label>Identificação<input maxLength={50} key={part.label} defaultValue={part.label} onBlur={e=>adjust({label:e.target.value.trim()||fixtures[part.kind as keyof typeof fixtures]})} onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur()}}/></label>}
    {(part.machine||part.kind==="zone")&&<div className="fl-colors">{colors.map((c,i)=><button style={{background:c}} type="button" key={c} aria-label={["Vermelho","Azul","Verde","Violeta","Laranja","Cinza"][i]} aria-pressed={part.color===c} onClick={()=>adjust({color:c})}>{c===part.color&&<Check/>}</button>)}</div>}
    <details><summary><Move/>Posição exata <ChevronDown/></summary><p>Distância do centro até as bordas esquerda e superior.</p><div className="fl-pair"><Value name="Centro X" value={part.x} update={x=>adjust({x})}/><Value name="Centro Y" value={part.y} update={y=>adjust({y})}/></div></details>
    {rooms.length>1&&<label>Mover para outra sala<select value={room.id} onChange={e=>moveTo(floor.rooms.find(r=>r.id===e.target.value)!)}>{rooms.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>}
    <button type="button" className="fl-delete" onClick={remove}><Trash2/>Retirar do mapa</button>
   </>}
   {!part.machine&&<button type="button" onClick={()=>{
    const copy=place(base,{...part,id:id(),locked:false});if(!copy||base.items.length>=250)return warn("Não há espaço para outro item.");
    items([...base.items,copy],copy.id);setFocus(f=>({id:"",n:f.n+1}))
   }}><Plus/>Duplicar estrutura</button>}
   <button type="button" className="fl-done" onClick={()=>pick("")}><Check/>Concluir edição</button>
  </div>:<div className="fl-inspect"><p>{machine?.area??room.name}</p>{onSelect&&machine&&available(machine)&&<button className="fl-primary" type="button" onClick={()=>onSelect(machine.id)}>Escolher aparelho<ArrowRight/></button>}<button type="button" onClick={()=>pick("")}>Voltar à lista</button></div>}
 </>;
 return <section ref={host} className={"fl-map"+(wide?" fl-wide":"")+(editor?"":" fl-view")} onKeyDown={keyboard} aria-label="Mapa da academia">
  <header className="fl-header">
   <div><span className="fl-mark"><MapPinned/></span><div><h1>Mapa da academia</h1><small>{editor?dirty?"Alterações não salvas":!version?"Configure as medidas para começar":"Mapa salvo":"Modo de consulta"}</small></div></div>
   <div>{editor&&<>{action("Desfazer",<Undo2/>,undo,!past.length)}{action("Refazer",<Redo2/>,redo,!next.length)}</>}
    {action("Exportar sala em PNG",<Download/>,()=>floorImage(draw))}
    {editor&&<button type="button" className="fl-primary" disabled={saving||(!dirty&&!!version)||!!conflict||!!missing||!!live} onClick={persist}><Save/>{saving?"Salvando…":"Salvar mapa"}</button>}
   </div>
  </header>
  <div className="fl-config">{roomsControl}
   {editor?<label className="fl-share"><input type="checkbox" role="switch" checked={floor.shared} onChange={()=>commit({...floor,shared:!floor.shared})}/><span/>Mostrar aos alunos</label>:<span className="fl-live"><i/>{inUse} de {placed.length} em uso</span>}
  </div>
  {editor&&<div className="fl-measures">
   <div><small>Área da sala</small><strong>{qty(measure.total)} <em>m²</em></strong></div>
   <div><small><i/>Ocupada</small><strong>{invalid?"—":qty(measure.used)} <em>m²</em></strong></div>
   <div><small><i/>Reservada</small><strong>{invalid?"—":qty(measure.reserved)} <em>m²</em></strong></div>
   <div><small><i/>Livre</small><strong>{invalid?"—":qty(measure.free)} <em>m²</em></strong></div>
   <div className="fl-bar">{!invalid&&<><span style={{width:percent(measure.used)}}/><span style={{width:percent(measure.reserved)}}/></>}</div>
  </div>}
  {blocking&&<div className="fl-alert" role="alert"><TriangleAlert/>Corrija os itens em vermelho na sala {blocking.name}.<button type="button" onClick={()=>{const ids=analyze(blocking).issues;visit(blocking,blocking.items.find(p=>ids.has(p.id)&&!p.locked)??blocking.items.find(p=>ids.has(p.id))!)}}>Localizar</button></div>}
  {missing&&editor&&<div className="fl-alert" role="alert">Retire o aparelho excluído do cadastro.<button type="button" onClick={()=>visit(missing!.r,missing!.item)}>Localizar</button></div>}
  {!!error&&<div className="fl-alert" role="alert">{error}{action("Fechar aviso",<X/>,()=>warn(""))}</div>}
  {!wide&&<div className="lv lv-row lv-views">{(editor?["Planta","Vista 3D","Comparar"]:["Planta","Vista 3D"]).map(x=><button type="button" key={x} aria-pressed={mode===x} onClick={()=>view(x)}>{x}</button>)}</div>}
  {mode==="Comparar"?<LayoutCheck room={room} stations={stations} busy={busy} compare={(scenario??saved).rooms.find(r=>r.id===room.id)}
    save={()=>{reference(floor);info("Cenário A guardado nesta edição.")}}
    restore={scenario?()=>{if(confirm("Restaurar todas as salas do cenário A? Você pode desfazer antes de salvar.")){commit(scenario,"",scenario.rooms.find(r=>r.id===room.id)?.id??scenario.rooms[0].id);view("Planta")}}:undefined}/>:<div className="fl-work">
   <div className="fl-left">
    {mode==="Vista 3D"?<IsoMap key={room.id} room={room} selected={part?.machine} busy={busy} stations={stations} select={id=>pick(room.items.find(p=>p.machine===id)?.id||"")}/>:<FloorStage {...draw} wide={wide} expand={()=>expand(!wide)} snap={snap} toggleSnap={()=>toggleSnap(!snap)} toggleGrid={()=>toggleGrid(!grid)} toggleNames={()=>toggleNames(!names)} pick={pick} change={change} drop={insert} preview={preview} focus={focus}/>}
    {editor&&mode==="Planta"&&<div className="fl-hint"><MousePointer2/>{part?part.locked?"Destrave para mover.":"Arraste para mover, use os cantos para ajustar e o círculo para girar.":"Toque no aparelho da lista ou arraste para a planta."}</div>}
   </div>
   <div className="fl-panel">{inspector||catalog}</div>
  </div>}
  {editor&&<details className="fl-meta"><summary><Ruler/>{placed.length} aparelhos · {inUse} em uso <span>Como medimos</span><ChevronDown/></summary>
    <p>Confira as medidas sugeridas com uma trena. A área ocupada soma as bases retangulares dos aparelhos ({qty(measure.machines)} m²) e das estruturas ({qty(measure.built)} m²). Entradas e circulação reservam espaço. Setores servem apenas para identificar áreas.</p>
    <p>Use Comparar para testar uma margem. Confirme as folgas exigidas para cada equipamento no local. Marque essas faixas em Estrutura → Circulação.</p>
    <p>Use as setas para mover 10 cm ou Shift + seta para 1 m. R gira, Delete retira e Ctrl + Z desfaz. Use dois dedos para aproximar no celular.</p>
  </details>}
  {message&&<div className="fl-toast" role="status"><Check/>{message}</div>}
  {unplaced&&<FitDialog room={base} item={unplaced} close={()=>retryFit(null)} add={p=>{items([...base.items,p],p.id);setFocus(f=>({id:"",n:f.n+1}))}}/>}
  {settings&&<RoomSettings room={settings} close={()=>configure(null)} apply={r=>{
   const exists=floor.rooms.includes(settings);commit({...floor,rooms:exists?floor.rooms.map(a=>a===settings?r:a):[...floor.rooms,r]},"",r.id);configure(null);
  }} remove={rooms.length>1&&floor.rooms.includes(settings)?()=>{if(confirm("Excluir a sala e retirar seus itens da planta? Os cadastros serão mantidos.")){const remaining=floor.rooms.filter(r=>r.id!==settings.id);commit({...floor,rooms:remaining},"",remaining[0].id);configure(null)}}:undefined}/>}
 </section>;
}
export function FloorMap({editor=false,portal=false,catalog,...etc}:Partial<Edition>&{portal?:boolean;catalog?:Station[]}){
 const [data,receive]=useState<Snapshot>(),[opened,show]=useState(!portal),[error,warn]=useState(""),[retry,reload]=useState(0);
 const [committed,stored]=useState(-1);
 const ownGuard=useRef(false),guard=etc.guard??ownGuard;
 useEffect(()=>{
  let current=true,loading=false;
  async function refresh(){
   if(loading||document.hidden)return;loading=true;
   try{
    const r=await fetch("/api/floor",{cache:"no-store"});if(!r.ok){if(current&&[401,403].includes(r.status))receive(undefined);throw Error()}
    const d:Snapshot=await r.json();if(current){receive(d);stored(v=>v<0?d.version:v);warn("")}
   }catch{if(current)warn("Não foi possível atualizar o mapa. A disponibilidade pode estar desatualizada.")}
   finally{loading=false}
  }
  void refresh();const t=window.setInterval(refresh,opened?15000:60000);
  document.addEventListener("visibilitychange",refresh);
  return()=>{current=false;clearInterval(t);document.removeEventListener("visibilitychange",refresh)};
 },[retry,opened,catalog?.length]);
 if(portal&&!data?.plan?.shared)return null;
 if(!editor&&data&&!data.plan)return <div className="fl-notice">A administração ainda não salvou o mapa da academia.</div>;
 async function save(plan:Floor,version:number){
  const r=await fetch("/api/floor",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({plan,version})});
  const d=await r.json();if(!r.ok)throw Error(d.error??"Falha ao salvar.");stored(d.version);return d;
 }
 return <>
 {portal&&<button type="button" className="fl-open" aria-expanded={opened} onClick={()=>show(!opened)}><MapPinned/>{opened?"Fechar mapa":"Ver mapa da academia"}{opened?<ChevronDown/>:<ChevronRight/>}</button>}
 {error&&<div role="alert" className="fl-notice">{error}<button type="button" onClick={()=>reload(n=>n+1)}>Tentar novamente</button></div>}
 {opened&&data&&<>
 {editor&&committed>=0&&data.version>committed&&<div className="fl-notice">Há uma versão mais recente. Exporte os ajustes que quiser guardar antes de recarregar. <button type="button" onClick={()=>{if(!guard.current||confirm("Descartar as alterações locais e carregar a versão salva?")){stored(data.version);reload(n=>n+1);receive(undefined)}}}>Recarregar</button></div>}
 <FloorEditor {...etc} guard={guard} key={editor?"edit":data.version} initial={data} stations={data.stations??[]} busy={data.occupied} editor={editor} save={save}/>
 </>}
 {!portal&&!data&&!error&&<p role="status">Carregando mapa…</p>}
 </>;
}
