"use client";
import {useEffect,useRef,useState,useCallback,type MutableRefObject} from "react";
import {Camera,ImagePlus,Trash2,LockKeyhole,ShieldCheck,ShieldAlert,ChevronLeft,ChevronRight,CheckCircle2,Images,RefreshCw,Eye,EyeOff,ArrowLeftRight,Expand,X,ImageOff} from "lucide-react";
import {type Assessment,prettyDate} from "@/lib/gym";

const angles=[["front","Frente","De frente para a câmera"],["back","Costas","De costas para a câmera"],["left","Perfil esquerdo","Lado esquerdo do aluno voltado para a câmera"],["right","Perfil direito","Lado direito do aluno voltado para a câmera"],["side","Perfil antigo","Registro anterior sem indicação de lado"]] as const;
type View=typeof angles[number][0];
type Photo={view:View;revision:string;updatedAt:string};
type AlbumEntry={id:string;date:string;photos:Photo[]};
type Access={role:"admin"|"teacher"|"student";consent:{allowed:boolean;version:number;changedAt:string|null};canView:boolean;canUpload:boolean;canDelete:boolean;canConsent:boolean;demo:boolean};
type Album=Access&{assessments:AlbumEntry[];nextOffset:number|null};
type Sheet=Access&{photos:Photo[]};
const angleLabel=(v:View)=>angles.find(a=>a[0]===v)?.[1]??"Foto";
const assessmentUrl=(id:string,view?:View)=>"/api/photos?assessment="+encodeURIComponent(id)+(view?"&view="+view:"");
const albumUrl=(id:string,offset=0)=>"/api/photos?student="+encodeURIComponent(id)+"&offset="+offset;
const notifyPhotos=()=>window.dispatchEvent(new Event("tribo-photo-change"));
const formatTime=(value:string)=>new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short",timeStyle:"short"}).format(new Date(value));
async function request<T>(url:string,init?:RequestInit):Promise<T>{
 const r=await fetch(url,{cache:"no-store",...init});
 const d=await r.json();
 if(!r.ok)throw Error(d.error||"Não foi possível consultar as fotos.");
 return d as T;
}
function usePhotoData<T>(url:string){
 const [state,setState]=useState<{url:string;data:T|null;error:string}>({url,data:null,error:""}),[loading,setLoading]=useState(true);
 const seq=useRef(0),mounted=useRef(true);
 const refresh=useCallback(async()=>{
  const n=++seq.current;
  try{const data=await request<T>(url);if(mounted.current&&n===seq.current)setState({url,data,error:""});return data}
  catch(e){if(mounted.current&&n===seq.current)setState({url,data:null,error:(e as Error).message});return null}
  finally{if(mounted.current&&n===seq.current)setLoading(false)}
 },[url]);
 useEffect(()=>{
  mounted.current=true;setLoading(true);void refresh();
  const recheck=()=>{if(document.visibilityState==="visible")void refresh()};
  const event=()=>void refresh();
  const timer=window.setInterval(recheck,15000);
  window.addEventListener("focus",recheck);window.addEventListener("tribo-photo-change",event);document.addEventListener("visibilitychange",recheck);
  return()=>{mounted.current=false;seq.current++;clearInterval(timer);window.removeEventListener("focus",recheck);window.removeEventListener("tribo-photo-change",event);document.removeEventListener("visibilitychange",recheck)}
 },[refresh]);
 return {data:state.url===url?state.data:null,error:state.url===url?state.error:"",loading,refresh};
}
function Status({access}:{access:Access}){
 return <span className={"photo-access-pill "+(access.consent.allowed?"yes":"no")}>{access.consent.allowed?<ShieldCheck size={16}/>:<LockKeyhole size={15}/>} {access.consent.allowed?"Autorizado":access.demo?"Demonstração":"Não autorizado"}</span>
}
function ConsentPanel({access,studentId,refresh}:{access:Access;studentId:string;refresh:()=>Promise<unknown>}){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState("");
 const lock=useRef(false);
 async function choose(allowed:boolean){
  if(lock.current||!access.canConsent)return;
  if(!window.confirm(allowed?"Autorizar professores e administradores ativos da sua academia a registrar e consultar suas fotos para acompanhamento físico?":"Retirar a autorização da equipe? Novas consultas e registros serão bloqueados. Você continuará podendo consultar e excluir suas fotos."))return;
  lock.current=true;setBusy(true);setError("");setMessage("");
  try{await request(albumUrl(studentId),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"consent",allowed,version:access.consent.version})});setMessage(allowed?"Autorização registrada.":"Autorização retirada.");notifyPhotos();await refresh()}
  catch(e){setError((e as Error).message);await refresh()}finally{lock.current=false;setBusy(false)}
 }
 return <div className="photo-permission-panel"><div className="photo-permission-head"><span className="photo-permission-icon"><ShieldCheck size={23}/></span><div><h3>Privacidade das fotos</h3><p>{access.canConsent?"Você decide quem pode acompanhar sua evolução por imagens.":"A autorização é registrada pelo aluno no próprio portal."}</p></div><Status access={access}/></div>
 {access.canConsent?<><p className="photo-privacy-copy">Ao autorizar, professores e administradores ativos da academia podem registrar e consultar suas fotos exclusivamente para acompanhamento físico. A opção é facultativa e pode ser retirada a qualquer momento. Retirar a autorização bloqueia o acesso da equipe, mas não exclui os arquivos; você pode consultá-los e removê-los.</p><button type="button" className={"btn "+(access.consent.allowed?"outline":"lime")} disabled={busy} onClick={()=>void choose(!access.consent.allowed)}>{access.consent.allowed?<LockKeyhole size={17}/>:<ShieldCheck size={17}/>} {busy?"Salvando…":access.consent.allowed?"Retirar autorização":"Autorizar fotos à equipe"}</button></>:!access.consent.allowed&&<p className="photo-privacy-copy">{access.demo?"Não registre fotos reais em alunos de demonstração.":"Peça ao aluno para entrar no Portal → Evolução → Privacidade das fotos. Nenhum funcionário pode autorizar por ele."}</p>}
 {access.consent.changedAt&&<small className="helper">Última decisão: {formatTime(access.consent.changedAt)}</small>}
 {error&&<p className="photo-error" role="alert">{error}</p>}{message&&<p className="club-success" role="status"><CheckCircle2 size={16}/>{message}</p>}</div>
}
function PhotoImage({id,photo,label,onExpand}:{id:string;photo?:Photo;label:string;onExpand?:()=>void}){
 const src=photo?assessmentUrl(id,photo.view)+"&revision="+encodeURIComponent(photo.revision):"";
 const [failed,setFailed]=useState("");
 return <div className="photo-frame photo-secure-frame">{src&&failed!==src?<><img src={src} alt={label} loading="lazy" referrerPolicy="no-referrer" onError={()=>setFailed(src)} draggable={false}/>{onExpand&&<button type="button" className="photo-zoom" onClick={onExpand} aria-label={"Ampliar "+label}><Expand size={18}/></button>}</>:<div className="photo-empty">{src?<ImageOff size={25}/>:<Camera size={26}/>}<span>{src?"Foto indisponível":"Sem foto"}</span>{src&&<button className="textbtn" type="button" onClick={()=>setFailed("")}>Tentar novamente</button>}</div>}</div>
}
function LockedPhoto({present}:{present:boolean}){return <div className="photo-frame"><div className="photo-empty"><LockKeyhole size={27}/><span>{present?"Foto protegida":"Sem foto"}</span></div></div>}
function ZoomPhoto({entry,photo,close}:{entry:AlbumEntry;photo:Photo;close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const el=ref.current;el?.showModal();return()=>el?.close()},[]);
 return <dialog ref={ref} className="photo-zoom-dialog" aria-label="Foto de avaliação ampliada" onCancel={e=>{e.preventDefault();close()}}><div className="photo-zoom-head"><div><strong>{angleLabel(photo.view)}</strong><small>{prettyDate(entry.date,true)}</small></div><button type="button" className="iconbtn" onClick={close} aria-label="Fechar foto"><X size={22}/></button></div><PhotoImage id={entry.id} photo={photo} label={angleLabel(photo.view)+" · "+prettyDate(entry.date,true)}/></dialog>
}
type Pending={file:File;url:string;view:View;expected:string;consentVersion:number};
async function deletePhoto(id:string,photo:Photo){
 if(!window.confirm("Excluir definitivamente esta foto da avaliação? A ficha e as medidas serão mantidas."))return false;
 await request(assessmentUrl(id,photo.view)+"&expected="+encodeURIComponent(photo.revision),{method:"DELETE"});
 notifyPhotos();return true;
}
export function AssessmentPhotos({assessment,closeGuard}:{assessment:Assessment;closeGuard?:MutableRefObject<(()=>boolean)|null>}){
 const {data,error,loading,refresh}=usePhotoData<Sheet>(assessmentUrl(assessment.id));
 const [view,setView]=useState<View>("front"),[pending,setPending]=useState<Pending|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[actionError,setActionError]=useState(""),[zoom,setZoom]=useState<Photo|null>(null);
 const lock=useRef(false),camera=useRef<HTMLInputElement>(null),gallery=useRef<HTMLInputElement>(null);
 const localUrl=useRef<string|null>(null);
 const lastConsentVersion=useRef<number|null>(null);
 function clearPreview(){if(localUrl.current){URL.revokeObjectURL(localUrl.current);localUrl.current=null}setPending(null)}
 useEffect(()=>()=>{if(localUrl.current)URL.revokeObjectURL(localUrl.current)},[]);
 useEffect(()=>{
  if(closeGuard)closeGuard.current=()=>!busy&&(!pending||window.confirm("Descartar a foto ainda não salva?"));
  const before=(e:BeforeUnloadEvent)=>{if(pending||busy){e.preventDefault();e.returnValue=""}};
  if(pending||busy)window.addEventListener("beforeunload",before);
  return()=>{if(closeGuard)closeGuard.current=null;window.removeEventListener("beforeunload",before)}
 },[pending,busy,closeGuard]);
 useEffect(()=>{if(!data)return;if(lastConsentVersion.current!==null&&lastConsentVersion.current!==data.consent.version){clearPreview();setZoom(null)}lastConsentVersion.current=data.consent.version},[data?.consent.version]);
 useEffect(()=>{if(data&&!data.canUpload){clearPreview()}if(!data?.canView)setZoom(null)},[data?.canUpload,data?.canView]);
 const registered=data?.photos??[],display=angles.filter(([v])=>v!=="side"||registered.some(p=>p.view===v)),active=display.find(x=>x[0]===view)??display[0];
 const current=registered.find(p=>p.view===active[0]),index=display.findIndex(x=>x[0]===active[0]),count=registered.filter(p=>p.view!=="side").length;
 function changeView(next:View){if(busy)return;if(pending&&!window.confirm("Descartar a foto ainda não salva?"))return;clearPreview();setView(next);setMessage("");setActionError("")}
 function preview(file:File){
  if(!data?.canUpload||busy||active[0]==="side")return;
  if(file.size>12*1024*1024||file.type&&!["image/jpeg","image/png","image/webp"].includes(file.type)){setActionError("Selecione uma foto JPEG, PNG ou WebP de até 12 MB.");return}
  clearPreview();const url=URL.createObjectURL(file);localUrl.current=url;setPending({file,url,view:active[0],expected:current?.revision??"",consentVersion:data.consent.version});setMessage("");setActionError("")
 }
 async function upload(){
  if(!pending||!data?.canUpload||lock.current)return;
  if(pending.expected&&!window.confirm("Substituir a foto deste ângulo pela nova?"))return;
  lock.current=true;setBusy(true);setActionError("");setMessage("");
  try{
   const form=new FormData();form.set("file",pending.file);form.set("expected",pending.expected);form.set("consentVersion",String(pending.consentVersion));
   await request(assessmentUrl(assessment.id,pending.view),{method:"POST",body:form});clearPreview();notifyPhotos();await refresh();setMessage("Foto salva com segurança.")
  }catch(e){setActionError((e as Error).message);await refresh()}finally{lock.current=false;setBusy(false)}
 }
 async function remove(photo:Photo){if(lock.current||!data?.canDelete)return;lock.current=true;setBusy(true);setActionError("");setMessage("");try{if(await deletePhoto(assessment.id,photo)){clearPreview();setMessage("Foto excluída.");await refresh()}}catch(e){setActionError((e as Error).message);await refresh()}finally{setBusy(false);lock.current=false}}
 if(!data)return <section className="photo-section photo-workflow">{error?<><p className="photo-error" role="alert">{error}</p><button className="btn outline" onClick={()=>void refresh()}><RefreshCw size={17}/> Tentar novamente</button></>:<p className="helper" role="status">{loading?"Consultando autorização…":"Aguardando consulta…"}</p>}</section>;
 return <section className="photo-section photo-workflow"><header className="photo-stage-head"><div><h3><Camera size={21}/> Registro fotográfico</h3><p>Ficha de {prettyDate(assessment.date,true)} · opcional</p></div><Status access={data}/></header>
 {!data.consent.allowed&&<ConsentPanel access={data} studentId={assessment.studentId} refresh={refresh}/>}
 {(data.canView||data.canDelete&&registered.length>0)?<>
 <div className="photo-angle-progress"><div><b>{data.canView?count+" de 4 ângulos":"Arquivos preservados"}</b><small>{data.canView?"Frente, costas e dois perfis":"A visualização está bloqueada sem autorização."}</small></div>{data.canView&&<progress value={count} max={4} aria-label="Ângulos registrados"/>}</div>
 <div className="photo-angle-picker" role="group" aria-label="Ângulo da fotografia">{display.map(([v,label])=><button type="button" key={v} aria-pressed={active[0]===v} onClick={()=>changeView(v)} className={registered.some(p=>p.view===v)?"recorded":""}>{registered.some(p=>p.view===v)?<CheckCircle2 size={17}/>:<Camera size={17}/>}<span>{label}</span></button>)}</div>
 <div className="photo-capture-card"><div className="photo-capture-preview">{pending&&pending.view===active[0]&&data.canUpload?<div className="photo-frame photo-pending"><img src={pending.url} alt={"Prévia local — "+angleLabel(active[0])}/><span>Prévia · não salva</span></div>:data.canView?<PhotoImage id={assessment.id} photo={current} label={angleLabel(active[0])+" · "+prettyDate(assessment.date,true)} onExpand={current?()=>setZoom(current):undefined}/>:<LockedPhoto present={!!current}/>}</div>
 <div className="photo-capture-controls"><small className="photo-angle-label">{active[0]==="side"?"Registro legado":"Ângulo "+(index+1)+" de 4"}</small><h4>{active[1]}</h4><p>{active[2]}.</p>
 {data.canUpload&&active[0]!=="side"&&<><div className="photo-tips"><b>Enquadramento consistente</b><span>Peça ao aluno que fique em posição confortável, usando roupa esportiva, com iluminação semelhante à da avaliação anterior. Evite incluir o rosto ou outras pessoas quando não for necessário.</span></div>
 {pending?<div className="photo-capture-buttons"><button className="btn lime" type="button" disabled={busy} onClick={()=>void upload()}><CheckCircle2 size={18}/>{busy?"Salvando…":"Confirmar foto"}</button><button className="btn outline" type="button" disabled={busy} onClick={clearPreview}><X size={17}/> Descartar prévia</button></div>:<div className="photo-capture-buttons"><button type="button" className="btn lime" disabled={busy} onClick={()=>camera.current?.click()}><Camera size={19}/> {current?"Tirar nova foto":"Tirar foto"}</button><button type="button" className="btn outline" disabled={busy} onClick={()=>gallery.current?.click()}><ImagePlus size={18}/> Escolher da galeria</button></div>}
 <input ref={camera} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden onChange={e=>{const f=e.target.files?.[0];if(f)preview(f);e.target.value=""}}/><input ref={gallery} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e=>{const f=e.target.files?.[0];if(f)preview(f);e.target.value=""}}/><small className="helper">JPEG, PNG ou WebP · até 12 MB · metadados removidos no servidor.</small></>}
 {current&&data.canDelete&&!pending&&<button type="button" className="btn outline photo-delete" disabled={busy} onClick={()=>void remove(current)}><Trash2 size={17}/> Excluir foto</button>}
 {current&&data.canView&&<small className="helper">Arquivo atualizado: {formatTime(current.updatedAt)}</small>}
 </div></div>
 <div className="photo-step-nav"><button className="btn outline" disabled={busy||index===0} onClick={()=>changeView(display[index-1][0])}><ChevronLeft size={18}/> Anterior</button><button className="btn lime" disabled={busy||index>=display.length-1} onClick={()=>changeView(display[index+1][0])}>{current?"Próximo ângulo":"Pular ângulo"}<ChevronRight size={18}/></button></div>
 </>:data.consent.allowed?<p className="helper">Nenhuma foto registrada.</p>:null}
 {actionError&&<p className="photo-error" role="alert">{actionError}</p>}{message&&<p className="club-success" role="status"><CheckCircle2 size={16}/>{message}</p>}
 {zoom&&data.canView&&<ZoomPhoto entry={{id:assessment.id,date:assessment.date,photos:registered}} photo={zoom} close={()=>setZoom(null)}/>}
 </section>
}
export function PhotoComparison({studentId}:{studentId:string}){
 const {data,error,loading,refresh}=usePhotoData<Album>(albumUrl(studentId));
 const [expanded,setExpanded]=useState(false),[view,setView]=useState<View>("front"),[from,setFrom]=useState(""),[to,setTo]=useState(""),[mode,setMode]=useState<"pair"|"alternate">("pair"),[showEnd,setShowEnd]=useState(false),[extra,setExtra]=useState<AlbumEntry[]>([]),[next,setNext]=useState<number|null>(null),[moreLoading,setMoreLoading]=useState(false),[actionError,setActionError]=useState(""),[message,setMessage]=useState(""),[zoom,setZoom]=useState<{entry:AlbumEntry;photo:Photo}|null>(null);
 const lock=useRef(false),version=useRef<number|null>(null);
 // Additional pages never survive a permission change; cached image URLs are not stored.
 useEffect(()=>{if(version.current!==data?.consent.version||!data?.canView){setExtra([]);setNext(null);setZoom(null);version.current=data?.consent.version??null}if(!data?.canView)setExpanded(false)},[data?.consent.version,data?.canView]);
 useEffect(()=>{const fn=()=>{setExtra([]);setNext(null);setZoom(null)};window.addEventListener("tribo-photo-change",fn);return()=>window.removeEventListener("tribo-photo-change",fn)},[]);
 const entries=[...new Map([...(data?.assessments??[]),...extra].map(a=>[a.id,a])).values()].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
 const available=angles.filter(([v])=>entries.some(a=>a.photos.some(p=>p.view===v)));
 const actualView=available.find(([v])=>v===view)?.[0]??available[0]?.[0]??view;
 const matches=entries.filter(a=>a.photos.some(p=>p.view===actualView));
 const first=matches.find(a=>a.id===from)??matches[0],last=matches.find(a=>a.id===to)??matches.at(-1);
 const currentFirst=first?.photos.find(p=>p.view===actualView),currentLast=last?.photos.find(p=>p.view===actualView);
 const more=extra.length?next:data?.nextOffset;
 async function loadMore(){if(more==null||moreLoading||!data?.canView)return;setMoreLoading(true);setActionError("");try{const page=await request<Album>(albumUrl(studentId,more));if(!page.canView||page.consent.version!==data.consent.version){await refresh();setExtra([]);setNext(null);return}setExtra(prev=>[...prev,...page.assessments]);setNext(page.nextOffset)}catch(e){setActionError((e as Error).message)}finally{setMoreLoading(false)}}
 async function remove(entry:AlbumEntry,photo:Photo){if(lock.current||!data?.canDelete)return;lock.current=true;setActionError("");setMessage("");try{if(await deletePhoto(entry.id,photo)){setExtra([]);setNext(null);setMessage("Foto excluída.");await refresh()}}catch(e){setActionError((e as Error).message);await refresh()}finally{lock.current=false}}
 const count=entries.filter(e=>e.photos.length>0).length;
 const item=(entry:AlbumEntry|undefined,photo:Photo|undefined,label:string)=>{
  if(!entry||!photo)return null;
  return <div className="photo-compare-cell"><div className="photo-compare-date"><small>{label}</small><b>{prettyDate(entry.date,true)}</b></div><PhotoImage id={entry.id} photo={photo} label={angleLabel(photo.view)+" · "+prettyDate(entry.date,true)} onExpand={()=>setZoom({entry,photo})}/>{data?.canConsent&&data.canDelete&&<button type="button" className="btn outline photo-delete" onClick={()=>void remove(entry,photo)}><Trash2 size={16}/> Excluir</button>}</div>
 };
 return <section className="card photo-album"><div className="photo-album-head"><span className="photo-permission-icon"><Images size={24}/></span><div><h2>Evolução fotográfica</h2><p>Compare imagens da mesma região ao longo das avaliações.</p></div>{data&&<Status access={data}/>}</div>
 {!data?(error?<div className="photo-album-body"><p className="photo-error" role="alert">{error}</p><button type="button" className="btn outline" onClick={()=>void refresh()}><RefreshCw size={17}/> Atualizar</button></div>:<p className="helper photo-album-body">{loading?"Consultando privacidade…":"Aguardando consulta…"}</p>):<div className="photo-album-body">
 {(data.canConsent||!data.consent.allowed)&&<ConsentPanel access={data} studentId={studentId} refresh={refresh}/>}
 {!data.canView?<p className="helper">As fotos existentes ficam preservadas, mas não podem ser visualizadas pela equipe sem a autorização. {data.canDelete?"A administração pode excluir arquivos na ficha correspondente.":""}</p>:<>
 <button type="button" className="btn outline photo-open-album" onClick={()=>{setExpanded(!expanded);setZoom(null)}} aria-expanded={expanded}>{expanded?<EyeOff size={18}/>:<Eye size={18}/>} {expanded?"Ocultar álbum privado":"Abrir álbum privado"} <span>{count} ficha{count===1?"":"s"} com fotos</span></button>
 {expanded&&<div className="photo-compare-content">{available.length?<><div className="photo-angle-picker" role="group" aria-label="Ângulo para comparar">{available.map(([v,l])=><button type="button" key={v} aria-pressed={actualView===v} onClick={()=>{setView(v);setFrom("");setTo("");setShowEnd(false)}}><Camera size={17}/><span>{l}</span></button>)}</div>
 {matches.length>1&&<><div className="photo-compare-select"><label>Data inicial<select value={first?.id??""} onChange={e=>{const chosen=matches.find(a=>a.id===e.target.value);setFrom(e.target.value);if(chosen&&last&&chosen.date>last.date)setTo(chosen.id)}}>{matches.map(a=><option key={a.id} value={a.id}>{prettyDate(a.date,true)}</option>)}</select></label><label>Data final<select value={last?.id??""} onChange={e=>{const chosen=matches.find(a=>a.id===e.target.value);setTo(e.target.value);if(chosen&&first&&chosen.date<first.date)setFrom(chosen.id)}}>{matches.map(a=><option key={a.id} value={a.id}>{prettyDate(a.date,true)}</option>)}</select></label></div><div className="photo-compare-mode" role="group" aria-label="Visualização"><button type="button" aria-pressed={mode==="pair"} onClick={()=>setMode("pair")}><Images size={16}/> Lado a lado</button><button type="button" aria-pressed={mode==="alternate"} onClick={()=>setMode("alternate")}><ArrowLeftRight size={16}/> Alternar</button></div></>}
 {matches.length===1?<div className="photo-single"><p className="helper">Adicione outra avaliação com este ângulo para comparar.</p>{item(first,currentFirst,"Registro")}</div>:mode==="pair"?<div className="photo-compare-grid">{item(first,currentFirst,"Inicial")}{item(last,currentLast,"Final")}</div>:<div className="photo-single">{item(showEnd?last:first,showEnd?currentLast:currentFirst,showEnd?"Final":"Inicial")}<button className="btn lime" type="button" onClick={()=>setShowEnd(!showEnd)}><ArrowLeftRight size={18}/> Ver {showEnd?"data inicial":"data final"}</button></div>}
 {first&&last&&first.id===last.id&&matches.length>1&&<p className="helper">Selecione duas datas diferentes para comparar a evolução visualmente.</p>}
 <p className="helper">A comparação é apenas visual. Postura, distância e luz podem alterar a aparência.</p></>:<div className="photo-album-empty"><Camera size={27}/><b>Nenhuma fotografia nestas avaliações</b><p>{data.canConsent?"Quando a equipe registrar suas fotos autorizadas, elas aparecerão aqui.":"Abra a ficha de avaliação para registrar as fotos."}</p></div>}
 {more!=null&&<button type="button" className="btn outline photo-load-more" disabled={moreLoading} onClick={()=>void loadMore()}>{moreLoading?"Carregando…":"Carregar avaliações anteriores"}</button>}</div>}
 </>}
 {actionError&&<p className="photo-error" role="alert">{actionError}</p>}{message&&<p className="club-success" role="status"><CheckCircle2 size={16}/>{message}</p>}
 {zoom&&data.canView&&expanded&&<ZoomPhoto entry={zoom.entry} photo={zoom.photo} close={()=>setZoom(null)}/>}
 </div>}
 </section>
}
