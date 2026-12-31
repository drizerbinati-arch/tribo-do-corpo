"use client";
import {TriboArt,MachineMark} from "./tribo-art";
import {useEffect,useCallback,useRef,useState,type FormEvent,type ReactNode} from "react";
import {Sun,Moon,Monitor,Megaphone,Activity,AlertTriangle,ArrowRight,BarChart3,CalendarDays,Camera,Check,ChevronLeft,ChevronRight,Clock3,Copy,Dumbbell,ExternalLink,Flame,History,MapPin,MonitorPlay,Maximize2,Plus,RefreshCw,Search,Settings2,ShieldCheck,Timer,Trash2,Wrench,X} from "lucide-react";
import {dateText,elapsed,money,timeText,type Service,type Device,type Studio,type Broadcast} from "@/lib/studio";
import {eqName,qty,preset} from "@/lib/floor-plan";
import {IsoMap} from "./iso-map";
import {intensity,ramp,StudioMap} from "./studio-map";
import {TVBoard} from "./tribo-tv";
import {shift,weekdays} from "@/lib/gym";
const sections=[["Mapa de calor",Flame],["Manutenção",Wrench],["Tribo TV",MonitorPlay]] as const;
export type StudioPage=typeof sections[number][0];
type Write=(body:Record<string,unknown>)=>Promise<{token?:string}>;
type Context={data:Studio;write:Write;loading:boolean};
function Metric({label,value,hint,icon}:{label:string;value:string|number;hint:string;icon:ReactNode}){
 return <div><div className="st-row">{icon}<span>{label}</span></div><strong>{value}</strong><small>{hint}</small></div>
}
function HeatPanel({data:d,days,selectDays,goMap}:{data:Studio;days:number;selectDays:(days:number)=>void;goMap:()=>void}){
 const [filter,search]=useState(""),[picked,pick]=useState(""),[roomId,choose]=useState(""),[mode,sort]=useState("Tempo");
 const stations=new Map(d.stations.map(m=>[m.id,m])),rooms=d.plan?.rooms??[],room=rooms.find(r=>r.id===roomId)??rooms[0];
 const total=d.heat.reduce((sum,m)=>sum+m.ms,0),visits=d.heat.reduce((sum,m)=>sum+m.starts,0),zero=d.heat.filter(m=>!m.ms).length;
 const list=d.heat.filter(h=>{const m=stations.get(h.id);return m&&eqName(m.name+" "+m.area).includes(eqName(filter))}).sort((a,b)=>mode==="Usos"?b.starts-a.starts:mode==="Ociosos"?a.ms-b.ms:b.ms-a.ms);
 const max=Math.max(1,...d.heat.map(h=>h.ms)),focus=d.heat.find(h=>h.id===picked);
 const hour=focus?.hour??Array.from({length:24},(_,i)=>d.heat.reduce((sum,h)=>sum+h.hour[i],0));
 const peak=Math.max(0,...hour),peakHour=hour.indexOf(peak),[bar,barPick]=useState(-1),which=bar<0?peakHour:bar;
 const name=(id:string)=>stations.get(id)?.name??"Aparelho";
 const assigned=(id:string)=>rooms.find(r=>r.items.some(i=>i.machine===id));
 function select(id:string){pick(id);barPick(-1);const r=assigned(id);if(r)choose(r.id)}
 const [iso,view]=useState(false);
 const [large,expand]=useState(false),[zoom,magnify]=useState(1);
 const leader=d.heat[0];
 const map=room&&<StudioMap room={room} heat={d.heat} selected={picked} busy={d.busy} stations={d.stations} select={select}/>;
 const scale=<div className="st-scale"><span>Sem uso</span>{ramp.map(c=><i key={c} style={{background:c}}/>)}<span>{max>1?elapsed(max):"Maior uso"}</span></div>;
 const detail=<p aria-live="polite">{focus?<><b>{name(focus.id)}</b> · {elapsed(focus.ms)} · {focus.starts} {focus.starts===1?"uso iniciado":"usos iniciados"}{!assigned(focus.id)?" · Fora da planta":""}</>:room?"Toque em um aparelho para ver o tempo de uso.":"Os registros de uso já aparecem na lista."}</p>;
 return <>
 <div className="st-row st-period"><span><CalendarDays/>{dateText(d.from)} – {dateText(d.day)}</span><div className="st-segments">{[7,30,90].map(n=><button key={n} aria-pressed={n===days} onClick={()=>selectDays(n)}>{n} dias</button>)}</div></div>
 <div className="st-metrics">
  <Metric label="Tempo total" icon={<Clock3/>} value={elapsed(total)} hint="Soma nos aparelhos"/>
  <Metric label="Utilizações" icon={<Activity/>} value={visits.toLocaleString("pt-BR")} hint="Iniciadas no período"/>
  <Metric label="Mais usado" icon={<Flame/>} value={leader?.ms?name(leader.id):"—"} hint={leader?.ms?elapsed(leader.ms)+" de uso":"Ainda sem registros"}/>
  <Metric label="Sem uso" icon={<Dumbbell/>} value={zero+" de "+d.stations.length} hint="Aparelhos sem registros"/>
 </div>
 <div className="st-split">
  <div className="st-card st-map-card"><div className="st-row"><h3><MapPin/>Planta</h3>{room&&<select aria-label="Sala no mapa de calor" value={room.id} onChange={e=>{choose(e.target.value);pick("");barPick(-1)}}>{rooms.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select>}{room&&<button className="st-expand" aria-label="Ampliar planta" title="Ampliar planta" onClick={()=>{magnify(1);expand(true)}}><Maximize2/></button>}</div>
  {room&&<div className="lv lv-row lv-views"><button type="button" aria-pressed={!iso} onClick={()=>view(false)}>Uso no período</button><button type="button" aria-pressed={iso} onClick={()=>view(true)}>Ocupação 3D</button></div>}
  {room?iso?<IsoMap key={room.id} room={room} selected={picked} select={select} stations={d.stations} busy={d.busy}/>:map:<div className="st-empty"><MapPin/><b>Monte a planta para ver o mapa de calor.</b><button onClick={goMap}>Abrir mapa da academia<ArrowRight/></button></div>}
  {!iso&&scale}{detail}
  {room&&large&&<Popup title={room.name} close={()=>expand(false)}><div className="st-large-map">
    <div className="st-segments" role="group" aria-label="Ampliação da planta">{[1,1.5,2].map(z=><button key={z} aria-pressed={z===zoom} onClick={()=>magnify(z)}>{z===1?"Ajustar":z*100+"%"}</button>)}</div>
    <div className="st-pan" tabIndex={0} aria-label="Navegar pela planta"><div style={{width:zoom*100+"%",height:zoom*100+"%"}}>{map}</div></div>
    {scale}{detail}</div></Popup>}
  </div>
  <div className="st-card st-demand"><h3><BarChart3/>Demanda</h3>
   <label className="st-search"><Search/><input type="search" aria-label="Buscar aparelho" placeholder="Aparelho ou área" value={filter} onChange={e=>search(e.target.value)}/></label>
   <div className="st-segments">{["Tempo","Usos","Ociosos"].map(a=><button key={a} aria-pressed={mode===a} onClick={()=>sort(a)}>{a}</button>)}</div>
   <div className="st-device-list">{list.map(h=><button key={h.id} aria-pressed={h.id===picked} onClick={()=>select(picked===h.id?"":h.id)}><MachineMark shape={assigned(h.id)?.items.find(x=>x.machine===h.id)?.shape??preset(stations.get(h.id)!)[0]}/><span><b>{name(h.id)}</b><small>{h.starts} usos · {h.complete?elapsed(h.duration/h.complete)+" em média":"sem média"}</small></span><strong>{elapsed(h.ms)}</strong><i><i style={{background:ramp[intensity(h.ms/max)],width:100*h.ms/max+"%"}}/></i></button>)}{!list.length&&<p>Nenhum aparelho encontrado.</p>}</div>
  </div>
 </div>
 <div className="st-card"><div className="st-row"><div><h3><Activity/>Uso por horário</h3><p>{picked?name(picked):"Todos os aparelhos"} · Horário de Brasília</p></div>{picked&&<button onClick={()=>select("")}>Ver todos<X/></button>}</div>
 <div className="st-chart">{hour.map((v,i)=><button key={i} onClick={()=>barPick(i)} aria-pressed={i===which} title={timeText(i*60)+" · "+elapsed(v)} aria-label={timeText(i*60)+" · "+elapsed(v)}><i style={{height:Math.max(3,peak?v/peak*100:0)+"%"}}/><small>{String(i).padStart(2,"0")}</small></button>)}</div>
 <div className="st-chart-foot"><span><Clock3/>{peak?"Pico às "+timeText(peakHour*60):"Sem uso no período"}</span><b>{timeText(which*60)} – {timeText((which+1)%24*60)} · {elapsed(hour[which])}</b></div>
 <p>{focus&&focus.ms?name(focus.id)+" concentrou "+qty(focus.ms/total*100,1)+"% do tempo registrado." : "Compare aparelhos semelhantes nos horários de pico antes de realocar ou comprar unidades."} As cores indicam tempo acumulado. Os registros não medem filas. A média usa apenas sessões encerradas e iniciadas no período.</p>
 </div></>;
}
function Popup({title,children,close}:{title:string;children:ReactNode;close:()=>void}){
 const el=useRef<HTMLDialogElement>(null);useEffect(()=>{const d=el.current!;d.showModal();return()=>d.close()},[]);
 return <dialog ref={el} className="st-popup" aria-label={title} onCancel={e=>{e.preventDefault();close()}}><div className="st-row"><h3>{title}</h3><button onClick={close} aria-label="Fechar"><X/></button></div>{children}</dialog>
}
async function photograph(file:File){
 if(!file.type.startsWith("image/")||file.size>16000000)throw Error("Selecione uma imagem de até 16 MB.");
 const image=await createImageBitmap(file),c=document.createElement("canvas"),k=Math.min(1,1200/Math.max(image.width,image.height));
 c.width=Math.max(1,Math.round(image.width*k));c.height=Math.max(1,Math.round(image.height*k));c.getContext("2d")!.drawImage(image,0,0,c.width,c.height);image.close();
 return c.toDataURL("image/jpeg",.78);
}
type Operation="defect"|"preventive"|"close"|"interval"|"block";
function OrderForm({device,order,action,day,write,close}:{device:Device;order?:Service;action:Operation;day:string;write:Write;close:()=>void}){
 const [error,warn]=useState(""),[sending,wait]=useState(false),[image,show]=useState<string>(),[processing,preparing]=useState(false);
 const titles={defect:"Registrar defeito",preventive:"Agendar preventiva",close:"Concluir e liberar",interval:"Alerta de revisão",block:"Iniciar manutenção"};
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(sending||processing)return;wait(true);warn("");
  const data=new FormData(e.currentTarget),get=(k:string)=>String(data.get(k)??"").trim();
  try{
   const payload=action==="interval"?{action,hours:Number(get("hours"))}:action==="close"?{action,order:order?.id,cents:Math.round(Number(get("cost").replace(",","."))*100),resolution:get("note"),supplier:get("supplier"),next:get("next")||null}:action==="block"?{action,order:order?.id}:{action:"open",kind:action,note:get("note"),photo:image,due:get("due")||day};
   await write({...payload,machine:device.id});close();
  }catch(e){warn((e as Error).message)}finally{wait(false)}
 }
 return <Popup title={titles[action]} close={()=>{if(!sending)close()}}>
 <form onSubmit={submit}><strong>{device.name}</strong>
 {action==="interval"?<><label>Limite de horas desde a última revisão<input required type="number" name="hours" defaultValue={device.interval} min="0" max="50000"/></label><p>Use o intervalo orientado pelo fabricante. Zero desativa o alerta. O contador usa os registros desde a última ordem concluída.</p></>:<>
 {(action==="defect"||action==="block")&&<p className="st-explain">Novos usos serão bloqueados agora. Se houver alguém no aparelho, avise a pessoa imediatamente.</p>}
 {action==="preventive"&&<label>Data da revisão<input type="date" name="due" required min={day} defaultValue={day}/></label>}
 {action!=="block"&&<label>{action==="close"?"Serviço realizado":"Descrição"}<textarea required minLength={3} maxLength={500} name="note" rows={3}/></label>}
 {action==="close"&&<>
 <label>Fornecedor ou técnico<input name="supplier" maxLength={100}/></label>
 <label>Custo total em reais<input name="cost" type="number" defaultValue="0" step=".01" min="0" max="9999999.99" required/></label>
 <label>Próxima revisão (opcional)<input name="next" type="date" min={shift(day,1)}/></label>
 <label className="st-tick"><input type="checkbox" required/>Equipamento verificado e pronto para uso</label>
 </>}
 {(action==="defect"||action==="preventive")&&<><label><span><Camera/>Foto do aparelho (opcional)</span><input type="file" disabled={processing} accept="image/jpeg,image/png,image/webp" onChange={async e=>{const f=e.target.files?.[0];show(undefined);if(!f)return;preparing(true);warn("");try{show(await photograph(f))}catch{warn("Não foi possível ler a foto. Selecione JPEG, PNG ou WebP de até 16 MB.")}finally{preparing(false)}}}/></label>
 <p>Fotografe somente o equipamento. Evite incluir pessoas.</p>{image&&<img className="st-photo" src={image} alt="Prévia do aparelho"/>}</>}
 </>}
 {error&&<p role="alert">{error}</p>}<button className="st-action" disabled={sending||processing}>{sending?"Salvando…":action==="interval"?"Salvar limite":titles[action]}<Check/></button>
 </form></Popup>
}
function dueFor(m:Device,work:Service[]){return work.find(w=>w.machine===m.id&&!w.closed)?.due||m.nextCheck||""}
const clockDue=(m:Device)=>m.interval>0&&m.hours>=m.interval;
function Maintenance({data:d,write,loading}:Context){
 const [device,pick]=useState(""),[filter,search]=useState(""),[mode,view]=useState("Todos"),[action,open]=useState<Operation>(),[day,focus]=useState(""),[month,showMonth]=useState(d.day.slice(0,7)+"-01");
 const dates=d.stations.map(k=>dueFor(k,d.work)),attention=(m:Device)=>!!(clockDue(m)||dueFor(m,d.work)&&dueFor(m,d.work)<=d.day||m.status!=="Disponível");
 const list=d.stations.filter(k=>eqName(k.name+" "+k.area).includes(eqName(filter))&&(!day||dueFor(k,d.work)===day)&&(mode==="Todos"||mode==="Atenção"&&attention(k)||mode==="Agendados"&&dueFor(k,d.work)));
 const m=list.find(m=>m.id===device)??list[0],work=d.work.filter(w=>w.machine===m?.id),order=work.find(w=>!w.closed);
 function chooseMachine(id:string){
  pick(id);
  requestAnimationFrame(()=>{const panel=document.querySelector(".st-machine");if(panel&&(panel.getBoundingClientRect().top<0||panel.getBoundingClientRect().top>innerHeight*.38))panel.scrollIntoView({block:"start"})});
 }
 const first=shift(month,-((weekdays(month)+6)%7)),grid=Array.from({length:42},(_,i)=>shift(first,i));
 const spent=d.work.filter(w=>w.closed?.startsWith(d.day.slice(0,7))).reduce((s,w)=>s+(w.cents??0),0);
 function changeMonth(n:number){const date=new Date(month+"T12:00:00Z");date.setUTCMonth(date.getUTCMonth()+n);showMonth(date.toISOString().slice(0,10));focus("")}
 return <>
 <div className="st-metrics">
  <Metric label="Atenção" value={d.stations.filter(attention).length} hint="Prazo, horas ou bloqueio" icon={<AlertTriangle/>}/>
  <Metric label="Em aberto" value={d.work.filter(w=>!w.closed).length} hint="Ordens de serviço" icon={<Wrench/>}/>
  <Metric label="Horas atingidas" value={d.stations.filter(clockDue).length} hint="Revisões sugeridas" icon={<Timer/>}/>
  <Metric label="Custo do mês" value={money(spent)} hint="Serviços concluídos" icon={<BarChart3/>}/>
 </div>
 <div className="st-repairs">
 <div className="st-card"><div className="st-row"><h3>Equipamentos</h3><span className="st-pill">{list.length}</span></div>
 <label className="st-search"><Search/><input type="search" placeholder="Buscar nome ou área" aria-label="Buscar equipamento" value={filter} onChange={e=>search(e.target.value)}/></label>
 <div className="st-segments">{["Todos","Atenção","Agendados"].map(a=><button key={a} aria-pressed={mode===a} onClick={()=>{view(a);focus("")}}>{a}</button>)}</div>
 {day&&<button onClick={()=>focus("")}>{dateText(day)}<X/></button>}
 <div className="st-device-list">{list.map(k=><button key={k.id} aria-pressed={k===m} onClick={()=>chooseMachine(k.id)}><MachineMark shape={preset(k)[0]}/><span><b>{k.name}</b><small>{clockDue(k)?"Limite de horas atingido":dueFor(k,d.work)?"Revisão "+dateText(dueFor(k,d.work)):k.area}</small></span>{attention(k)?<AlertTriangle/>:<ChevronRight/>}</button>)}{!list.length&&<p>Nenhum aparelho neste filtro.</p>}</div>
 </div>
 {m?<div className="st-card st-machine">
 <div className="st-row"><div><small>{m.area}</small><h3>{m.name}</h3></div><span className={"st-pill "+(m.status==="Disponível"?"green":"amber")}>{m.status}</span></div>
 {d.busy.includes(m.id)&&<p className="st-explain">Há um uso aberto neste aparelho. Avise o aluno antes de qualquer intervenção.</p>}
 <div className="st-meter"><div className="st-row"><div><small>Horas de uso registradas</small><h3>{qty(m.hours,1)} h {m.interval>0?" / "+m.interval+" h":""}</h3></div><button onClick={()=>open("interval")}><Settings2/>{m.interval?"Editar limite":"Definir alerta"}</button></div>
 {m.interval>0&&<progress max={m.interval} value={Math.min(m.interval,m.hours)}/>}
 <p>{clockDue(m)?"Limite atingido. Programe uma revisão.":m.interval?qty(m.interval-m.hours,1)+" h até o limite.":"Ative um alerta de manutenção por horas de uso."}</p></div>
 {order?<div className="st-order"><span className="st-pill amber">{order.kind==="defect"?"Defeito":"Preventiva"} · {dateText(order.due)}</span><p>{order.note}</p>{order.photo&&<a href={"/api/studio?photo="+order.id} target="_blank" rel="noreferrer"><Camera/>Ver foto</a>}
 <div className="st-actions">{!order.blocked&&<button onClick={()=>open("block")}>Bloquear e iniciar</button>}<button disabled={loading||d.busy.includes(m.id)} className="st-action" onClick={()=>open("close")}>Concluir e liberar</button></div></div>:
 <div className="st-actions"><button className="st-action" onClick={()=>open("defect")}><Plus/>Registrar defeito</button><button onClick={()=>open("preventive")}><CalendarDays/>Agendar revisão</button></div>}
 <div className="st-row"><h3><History/>Histórico</h3><b>{money(work.reduce((s,w)=>s+(w.cents??0),0))}</b></div>
 {work.filter(w=>w.closed).map(w=><details key={w.id}><summary>{dateText(w.closed!)} · {w.kind==="defect"?"Corretiva":"Preventiva"} · {money(w.cents||0)}</summary><p>{w.note}</p><b>{w.resolution}</b><p>{w.supplier}</p>{w.photo&&<a href={"/api/studio?photo="+w.id} target="_blank" rel="noreferrer">Ver foto</a>}</details>)}
 {!work.some(w=>!!w.closed)&&<p>Nenhuma ordem concluída para este aparelho.</p>}
 </div>:<div className="st-card">{d.stations.length?"Selecione outra data ou ajuste os filtros.":"Cadastre os aparelhos para abrir uma ordem."}</div>}
 <div className="st-card st-calendar"><div className="st-row"><button aria-label="Mês anterior" onClick={()=>changeMonth(-1)}><ChevronLeft/></button><b>{new Date(month+"T12:00:00Z").toLocaleDateString("pt-BR",{month:"long",year:"numeric"})}</b><button aria-label="Próximo mês" onClick={()=>changeMonth(1)}><ChevronRight/></button></div>
 <div className="st-month">{"STQQSSD".split("").map((s,i)=><small key={i}>{s}</small>)}{grid.map(a=><button key={a} disabled={!dates.includes(a)} aria-label={"Revisões de "+dateText(a)} aria-pressed={day===a} className={(a===d.day?"now ":"")+(a.slice(0,7)!==month.slice(0,7)?"other":"")} onClick={()=>{focus(a);view("Todos");search("");chooseMachine(d.stations.find(k=>dueFor(k,d.work)===a)?.id??"")}}>{Number(a.slice(-2))}</button>)}</div>
 <p>Selecione uma data marcada para consultar os aparelhos.</p>
 {d.stations.filter(k=>dueFor(k,d.work).startsWith(month.slice(0,7))).sort((a,b)=>dueFor(a,d.work).localeCompare(dueFor(b,d.work))).map(k=><button key={k.id} onClick={()=>{focus("");search("");view("Todos");chooseMachine(k.id)}}>{dateText(dueFor(k,d.work)).slice(0,5)} · {k.name}</button>)}</div>
 </div>
 {m&&action&&<OrderForm device={m} day={d.day} order={order} action={action} write={write} close={()=>open(undefined)}/>}
 </>
}
function ScreenSettings({data:d,write,loading,screen}:{screen:()=>Promise<Broadcast>}&Context){
 const [link,pair]=useState(""),[message,notify]=useState(""),[error,warn]=useState(""),[preview,show]=useState<Broadcast>();
 const [draft,edit]=useState<Pick<Studio["sign"],"notice"|"promo"|"map"|"theme">>(),[preparing,prepare]=useState(false);
 const content=draft??d.sign;
 const theme=content.theme??"dark";
 const dirty=theme!==(d.sign.theme??"dark")||content.notice!==d.sign.notice||content.promo!==d.sign.promo||content.map!==d.sign.map;
 const input=useRef<HTMLInputElement>(null);
 function update(patch:Partial<typeof content>){
  edit({...content,...patch});notify("");warn("");
 }
 async function openPreview(){
  prepare(true);warn("");
  try{
   const current=await screen();
   show({...current,theme,notice:content.notice,promo:content.promo,plan:content.map?(current.plan??d.plan):null});
  }catch{warn("Não foi possível carregar a prévia. Verifique sua conexão.")}
  finally{prepare(false)}
 }
 async function send(action:string){
  if(loading)return;
  if((action==="revoke"||action==="pair"&&d.sign.enabled)&&!confirm("As telas que usam o link atual perderão o acesso. Continuar?"))return;
  notify("");warn("");
  try{
   const {token}=await write({action,version:d.sign.version,...(action==="screen"?{theme,notice:content.notice,promo:content.promo,map:content.map}:{})});
   if(token)pair(location.origin+"/tv#"+token);
   if(action==="revoke")pair("");
   if(action==="screen")edit(undefined);
   notify(action==="screen"?"Conteúdo salvo. A TV recebe a alteração na próxima atualização.":token?"Link gerado. Copie-o antes de sair desta página.":"Acesso revogado.");
  }catch(e){warn((e as Error).message)}
 }
 return <>
 <div className="st-tv-settings">
 <form className="st-card" onSubmit={e=>{e.preventDefault();void send("screen")}}>
  <div className="st-row"><h3><Megaphone/>Conteúdo da TV</h3><span className={"st-pill "+(dirty?"amber":"")}>{dirty?"Rascunho":"Salvo"}</span></div>
  <fieldset disabled={loading} className="air-theme-pick"><legend>Tema da TV</legend>
  <div>{([["light","Claro",Sun],["dark","Escuro",Moon],["auto","Automático",Monitor]] as const).map(([key,title,Icon])=><button key={key} type="button" aria-pressed={theme===key} onClick={()=>update({theme:key})}><Icon/>{title}</button>)}</div>
  <p>Automático segue o tema do dispositivo. A prévia usa o tema deste navegador.</p></fieldset>
  <label><span>Aviso da academia <small>{content.notice.length}/155</small></span>
   <textarea name="notice" rows={3} disabled={loading} maxLength={155} value={content.notice} onChange={e=>update({notice:e.target.value})} placeholder="Horários e informações da semana"/></label>
  <label><span>Promoção <small>{content.promo.length}/105</small></span>
   <textarea name="promo" rows={2} disabled={loading} maxLength={105} value={content.promo} onChange={e=>update({promo:e.target.value})} placeholder="Novidades da academia"/></label>
  <label className="st-tick"><input type="checkbox" name="map" disabled={loading} checked={content.map} onChange={e=>update({map:e.target.checked})}/>Mostrar planta e nomes das salas</label>
  <p>{content.map?"A TV alterna entre salas. Aparelhos fora do mapa aparecem em lista.":"A TV exibe a lista de aparelhos sem mostrar a planta."}</p>
  <div className="st-actions"><button className="st-action" disabled={loading||!dirty}><Check/>Salvar conteúdo</button><button type="button" disabled={preparing||loading} onClick={openPreview}><MonitorPlay/>{preparing?"Carregando…":dirty?"Prévia do rascunho":"Ver prévia"}</button></div>
 </form>
 <div className="st-card">
  <div className="st-row"><h3><ShieldCheck/>Pareamento</h3><span className={"st-pill "+(d.sign.enabled?"green":"")}>{d.sign.enabled?"Link ativo":"Sem link"}</span></div>
  <ol className="air-steps"><li>Gere um link privado para a TV.</li><li>Abra o link no navegador da televisão.</li><li>Selecione o ícone de tela cheia no topo.</li></ol>
  <div className="air-tip"><Clock3/>A TV busca os dados a cada 15 segundos. O ranking usa apenas apelidos autorizados.</div>
  {d.canPair?<><p>{d.sign.enabled?"Substituir ou revogar o link desconecta as TVs que o utilizam.":"Mantenha o link privado. O QR da televisão abre apenas o portal do aluno."}</p>
  <div className="st-actions"><button disabled={loading} className={d.sign.enabled?"":"st-action"} onClick={()=>send("pair")}><Plus/>{d.sign.enabled?"Substituir link":"Gerar link"}</button>{d.sign.enabled&&<button className="air-revoke" disabled={loading} onClick={()=>send("revoke")}><Trash2/>Revogar acesso</button>}</div>
  {link&&<><label>Link privado<input ref={input} autoComplete="off" readOnly type="password" value={link} onFocus={e=>e.currentTarget.select()}/></label><div className="st-actions"><button onClick={async()=>{try{await navigator.clipboard.writeText(link);warn("");notify("Link copiado.")}catch{input.current?.select();warn("Copie o link selecionado com Ctrl+C.")}}}><Copy/>Copiar link</button><a href={link} target="_blank" rel="noreferrer"><ExternalLink/>Abrir TV</a></div></>}</>:<p>Somente o titular pode gerar e revogar links.</p>}
 </div></div>
 {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
 {preview&&<Popup title={dirty?"Prévia do rascunho · sem publicar":"Tribo TV · prévia"} close={()=>show(undefined)}><TVBoard data={preview} preview/></Popup>}
 </>;
}
export function StudioBoard({page,go,days,selectDays,goMap,refresh,screen,...ctx}:{page:StudioPage;go:(p:StudioPage)=>void;days:number;selectDays:(n:number)=>void;goMap:()=>void;refresh:()=>void;screen:()=>Promise<Broadcast>}&Context){
 return <div className="st st-board">
  <div className="st-title"><TriboArt scene={page==="Mapa de calor"?"heat":page==="Manutenção"?"repair":"tv"}/><div><small>Operação</small><h1>{page}</h1><p>{page==="Mapa de calor"?"Veja os aparelhos mais usados e os horários de pico.":page==="Manutenção"?"Planeje revisões e acompanhe os custos dos equipamentos.":"Acompanhe a academia nas telas do salão."}</p></div><button onClick={refresh} aria-label="Atualizar dados" disabled={ctx.loading}><RefreshCw/></button></div>
  <div className="st-nav">{sections.map(([key,Icon])=><button key={key} aria-pressed={page===key} onClick={()=>go(key)}><Icon/>{key}</button>)}</div>
  {page==="Mapa de calor"?<HeatPanel data={ctx.data} days={days} selectDays={selectDays} goMap={goMap}/>:page==="Manutenção"?<Maintenance {...ctx}/>:<ScreenSettings {...ctx} screen={screen}/>}
 </div>
}
export function StudioPanel({page,go,goMap,changed}:{page:StudioPage;go:(p:StudioPage)=>void;goMap:()=>void;changed:()=>void}){
 const [data,show]=useState<Studio>(),[days,range]=useState(30),[error,warn]=useState(""),[loading,wait]=useState(false);
 const count=useRef(0),lock=useRef(false);
 const refresh=useCallback((n:number,signal?:AbortSignal)=>{
  const id=++count.current;
  return fetch("/api/studio?days="+n,{cache:"no-store",signal})
   .then(r=>{if(!r.ok)throw Error();return r.json()})
   .then(json=>{if(!signal?.aborted&&id===count.current){show(json);range(n);warn("")}})
   .catch(()=>{if(!signal?.aborted&&id===count.current)warn("Não foi possível atualizar. Confira a conexão e tente novamente.")});
 },[]);
 useEffect(()=>{
  const ctrl=new AbortController();
  void refresh(30,ctrl.signal);
  return()=>ctrl.abort();
 },[refresh]);
 async function write(body:Record<string,unknown>){
  if(lock.current)throw Error("Aguarde o salvamento.");lock.current=true;wait(true);
  try{
   const r=await fetch("/api/studio",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}),result=await r.json();
   if(!r.ok)throw Error(result.error||"Falha ao salvar.");
   await refresh(days);if(body.machine)changed();return result;
  }finally{wait(false);lock.current=false}
 }
 return <>{error&&<div className="st st-card" role="alert">{error}<button onClick={()=>refresh(days)}>Tentar novamente</button></div>}{data?<StudioBoard page={page} go={go} goMap={goMap} refresh={()=>refresh(days)} data={data} days={days} selectDays={n=>refresh(n)} loading={loading} write={write} screen={async()=>{const r=await fetch("/api/studio?screen=1",{cache:"no-store"});if(!r.ok)throw Error();return r.json()}}/>:!error&&<p role="status">Carregando dados da academia…</p>}</>;
}
