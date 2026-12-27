"use client";
import {useState,useEffect} from "react";
import { Camera, ImagePlus, Trash2 } from "lucide-react";
import {type Assessment, prettyDate} from "@/lib/gym";
const views=[["front","Frente"],["back","Costas"],["side","Perfil"]] as const;
type View=typeof views[number][0];
const photoUrl=(id:string,view?:View)=>"/api/photos?assessment="+encodeURIComponent(id)+(view?"&view="+view:"");
function usePhotos(id:string) {
  const [photos,setPhotos]=useState<View[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),[rev,setRev]=useState(0);
  useEffect(()=>{
    let cancelled=false;setLoading(true);setPhotos([]);setError("");
    if(!id){setLoading(false);return;}
    fetch(photoUrl(id),{cache:"no-store"}).then(async r=>{const d=await r.json() as {error?:string;photos?:View[]};if(!r.ok)throw Error(d.error||"Não foi possível consultar as fotos.");if(!cancelled)setPhotos(d.photos??[]);}).catch(e=>{if(!cancelled)setError(e.message)}).finally(()=>{if(!cancelled)setLoading(false)});
    return ()=>{cancelled=true};
  },[id,rev]);
  useEffect(()=>{const listener=(e:Event)=>{if((e as CustomEvent<string>).detail===id)setRev(r=>r+1)};window.addEventListener("pulso-photos",listener);return()=>window.removeEventListener("pulso-photos",listener)},[id]);
  return {photos,loading,error,rev,refresh:()=>window.dispatchEvent(new CustomEvent("pulso-photos",{detail:id}))};
}
function PhotoImage({id,view,label,rev,present}:{id:string;view:View;label:string;rev:number;present:boolean}) {
  return <div className="photo-frame">{present?<img src={photoUrl(id,view)+"&v="+rev} alt={"Foto de avaliação — "+label} loading="lazy"/>:<div className="photo-empty"><Camera size={25}/><span>Sem foto</span></div>}</div>
}
export function AssessmentPhotos({assessment}:{assessment:Assessment}) {
  const {photos,loading,error,rev,refresh}=usePhotos(assessment.id);
  const [consent,setConsent]=useState(false),[busy,setBusy]=useState<View|null>(null),[message,setMessage]=useState("");
  async function upload(file:File,view:View) {
    if(!consent||busy)return;
    if(file.size>8*1024*1024){setMessage("O arquivo deve ter até 8 MB.");return;}
    setBusy(view);setMessage("");
    try{const form=new FormData();form.set("file",file);form.set("consent","yes");
      const r=await fetch(photoUrl(assessment.id,view),{method:"POST",body:form});const d=await r.json() as {error?:string;photos?:View[]};if(!r.ok)throw Error(d.error);setMessage("Foto salva.");refresh();
    }catch(e){setMessage((e as Error).message||"Não foi possível salvar a foto.");}finally{setBusy(null);}
  }
  async function remove(view:View) {
    if(busy||!window.confirm("Remover esta foto da avaliação?"))return;
    setBusy(view);setMessage("");try{const r=await fetch(photoUrl(assessment.id,view),{method:"DELETE"});if(!r.ok)throw Error("Não foi possível remover a foto.");setMessage("Foto removida.");refresh();}catch(e){setMessage((e as Error).message);}finally{setBusy(null);}
  }
  return <section className="photo-section">
    <h3><Camera size={19}/> Registro fotográfico</h3>
    <p className="helper">Fotos privadas vinculadas a esta avaliação. Solicite autorização do aluno antes de enviar. JPEG, PNG ou WebP, até 8 MB por foto.</p>
    <label className="photo-consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> Tenho autorização do aluno para registrar e armazenar estas fotos.</label>
    {error?<p className="formerror">{error}</p>:loading?<p className="helper">Consultando fotos…</p>:<div className="photo-grid">{views.map(([view,label])=><div key={view} className="photo-cell"><strong>{label}</strong><PhotoImage id={assessment.id} view={view} label={label} rev={rev} present={photos.includes(view)}/><div className="photo-actions"><label className={"btn outline compact photo-upload"+(!consent||busy?" disabled":"")}><ImagePlus size={15}/>{busy===view?"Enviando…":photos.includes(view)?"Substituir":"Adicionar"}<input aria-label={"Enviar foto "+label} type="file" accept="image/jpeg,image/png,image/webp" disabled={!consent||!!busy} onChange={e=>{const f=e.target.files?.[0];if(f)void upload(f,view);e.target.value="";}}/></label>{photos.includes(view)&&<button type="button" className="iconbtn" disabled={!!busy} aria-label={"Remover foto "+label} onClick={()=>remove(view)}><Trash2 size={15}/></button>}</div></div>)}</div>}
    {message&&<p role="status" className="helper">{message}</p>}
  </section>
}
export function PhotoComparison({list}:{list:Assessment[]}) {
  const [from,setFrom]=useState(list[0]?.id??""),[to,setTo]=useState(list.at(-1)?.id??""),[view,setView]=useState<View>("front");
  const a=list.find(x=>x.id===from)??list[0],b=list.find(x=>x.id===to)??list.at(-1);
  const pa=usePhotos(a?.id??""),pb=usePhotos(b?.id??"");
  if(!a||!b)return null;
  return <section className="card photo-comparison"><div className="cardhead"><h2>Comparação fotográfica</h2><Camera size={20}/></div>
    <div className="comparepick">{[[a.id,setFrom,"Foto inicial"],[b.id,setTo,"Foto final"]].map(([id,set,label])=><label key={String(label)}>{String(label)}<select value={String(id)} onChange={e=>(set as (s:string)=>void)(e.target.value)}>{list.map(x=><option key={x.id} value={x.id}>{prettyDate(x.date,true)}</option>)}</select></label>)}</div>
    <div className="segments">{views.map(([v,label])=><button key={v} type="button" aria-pressed={view===v} className={view===v?"active":""} onClick={()=>setView(v)}>{label}</button>)}</div>
    {pa.error||pb.error?<p className="helper">{pa.error||pb.error}</p>:pa.loading||pb.loading?<p className="helper">Consultando fotos…</p>:<div className="photo-grid compare-photos"><div className="photo-cell"><strong>{prettyDate(a.date,true)}</strong><PhotoImage id={a.id} view={view} label="Inicial" rev={pa.rev} present={pa.photos.includes(view)}/></div><div className="photo-cell"><strong>{prettyDate(b.date,true)}</strong><PhotoImage id={b.id} view={view} label="Final" rev={pb.rev} present={pb.photos.includes(view)}/></div></div>}
    <p className="helper">Adicione fotos ao abrir a ficha de uma avaliação. Compare registros com enquadramento e iluminação semelhantes.</p>
  </section>
}
