"use client";
import {useEffect,useRef,useState,type ChangeEvent} from "react";
import {ArrowRight,Camera,Check,ChevronRight,Hash,ImagePlus,List,Radio,RefreshCw,ScanLine,Smartphone,X} from "lucide-react";
import {findStation,nfcReader,readNfc,scanError,type ScanMethod,type StationIdentity} from "../lib/machine-access";
type Mode="QR"|"NFC"|"Código";
type Props={
 machines:StationIdentity[]; active?:string; origin?:string;busy:boolean;
 onSelect:(id:string,method:ScanMethod)=>void; onList?:()=>void;
};
type Decoder=typeof import("jsqr").default;
const modes=[["QR","Ler QR",ScanLine],["NFC","NFC",Radio],["Código","Código",Hash]] as const;
function decode(decoder:Decoder,canvas:HTMLCanvasElement,src:CanvasImageSource,w:number,h:number,photo=false){
 if(!w||!h)return "";
 const scale=Math.min(1,(photo?1400:720)/Math.max(w,h));
 const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
 if(canvas.width!==width)canvas.width=width;
 if(canvas.height!==height)canvas.height=height;
 const ctx=canvas.getContext("2d",{willReadFrequently:true});
 if(!ctx)throw Error("Câmera indisponível");
 ctx.drawImage(src,0,0,width,height);
 return decoder(ctx.getImageData(0,0,width,height).data,width,height,{inversionAttempts:"dontInvert"})?.data||"";
}
export function MachineAccess({machines,active,origin,busy,onSelect,onList}:Props){
 const dialog=useRef<HTMLDialogElement>(null),video=useRef<HTMLVideoElement>(null),file=useRef<HTMLInputElement>(null),input=useRef<HTMLInputElement>(null);
 const [mode,setMode]=useState<Mode>("QR"),[code,write]=useState(""),[state,phase]=useState<"ready"|"opening"|"reading"|"photo"|"unavailable"|"error">("ready"),[hint,notice]=useState("");
 const task=useRef<AbortController|null>(null);
 const latest=useRef({machines,active,onSelect,origin});
 useEffect(()=>{latest.current={machines,active,onSelect,origin}},[machines,active,onSelect,origin]);
 function stop(){
   task.current?.abort();task.current=null;
   const el=video.current;
   if(el){el.pause();el.srcObject=null}
 }
 function close(){stop();dialog.current?.close();phase("ready");notice("");write("")}
 function fail(text:string){stop();phase("error");notice(text)}
 useEffect(()=>{
   const pause=()=>{if(dialog.current?.open&&task.current)fail("Leitura pausada. Toque em tentar novamente para continuar.")};
   const hide=()=>{if(document.hidden)pause()};
   document.addEventListener("visibilitychange",hide);
   window.addEventListener("pagehide",pause);
   return()=>{stop();window.removeEventListener("pagehide",pause);document.removeEventListener("visibilitychange",hide)};
 },[]);
 function result(raw:string,kind:Mode){
   const v=latest.current;
   try{
     const m=findStation(raw,kind,v.machines,v.origin||location.origin);
     if(v.active&&v.active!==m.id){
       const name=v.machines.find(x=>x.id===v.active)?.name;
       fail("Você leu "+m.name+". Termine o uso de "+(name||"seu aparelho atual")+" antes de trocar.");return;
     }
     close();v.onSelect(m.id,kind);
   }catch(e){fail((e as Error).message)}
 }
 function startTask(timeout:number){
   stop();
   const ctl=new AbortController();task.current=ctl;
   const timer=setTimeout(()=>{if(!ctl.signal.aborted)fail("Tempo de leitura esgotado. Tente novamente ou use o código.")},timeout);
   ctl.signal.addEventListener("abort",()=>clearTimeout(timer),{once:true});
   return ctl.signal;
 }
 async function camera(){
   if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){
     phase("unavailable");notice(!window.isSecureContext?"Abra o portal em HTTPS para usar a câmera.":"Câmera ao vivo indisponível. Abra o QR pela câmera do celular, escolha uma foto ou use o código.");return;
   }
   const signal=startTask(60000);phase("opening");notice("Permita o uso da câmera para ler o QR.");
   try{
     const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:1280},height:{ideal:720}},audio:false});
     const release=()=>stream.getTracks().forEach(t=>t.stop());
     if(signal.aborted){release();return}
     signal.addEventListener("abort",release,{once:true});
     const el=video.current!;
     el.muted=true;el.srcObject=stream;
     const [,qr]=await Promise.all([el.play(),import("jsqr")]);
     if(signal.aborted)return;
     phase("reading");notice("Enquadre o QR inteiro. A leitura é automática.");
     const canvas=document.createElement("canvas");
     let timer:ReturnType<typeof setTimeout>;
     signal.addEventListener("abort",()=>{clearTimeout(timer);canvas.width=0},{once:true});
     const loop=()=>{
       if(signal.aborted)return;
       try{
         const value=el.readyState>=2?decode(qr.default,canvas,el,el.videoWidth,el.videoHeight):"";
         if(value){result(value,"QR");return}
         timer=setTimeout(loop,175);
       }catch{fail("Não consegui ler a imagem. Abra uma foto do QR ou digite o código.")}
     };
     loop();
   }catch(err){if(!signal.aborted)fail(scanError(err,"QR"))}
 }
 async function nfc(){
   const NFC=nfcReader();
   if(!NFC||!window.isSecureContext){
     phase("unavailable");notice("A leitura dentro deste navegador não está disponível. Se o celular aceitar NFC, aproxime-o da etiqueta e toque no aviso para abrir o link.");return
   }
   const signal=startTask(40000);
   phase("opening");notice("Permita o acesso ao NFC do celular.");
   try{
     const reader=new NFC();
     reader.onreading=e=>{if(!signal.aborted)result(readNfc(e.message),"NFC")};
     reader.onreadingerror=()=>{if(!signal.aborted)fail("A etiqueta não respondeu. Afaste o celular e tente novamente.")};
     signal.addEventListener("abort",()=>{reader.onreading=null;reader.onreadingerror=null},{once:true});
     await reader.scan({signal});
     if(!signal.aborted){phase("reading");notice("Aproxime a parte de trás do celular da etiqueta e mantenha por alguns segundos.")}
   }catch(err){if(!signal.aborted)fail(scanError(err,"NFC"))}
 }
 function open(kind:Mode){
   if(busy)return;
   stop();setMode(kind);notice("");phase("ready");write("");
   if(!dialog.current?.open)dialog.current?.showModal();
   if(kind==="QR")void camera();
   if(kind==="NFC")void nfc();
   if(kind==="Código")requestAnimationFrame(()=>input.current?.focus());
 }
 async function photo(event:ChangeEvent<HTMLInputElement>){
   const image=event.currentTarget.files?.[0];event.currentTarget.value="";
   if(!image)return;
   if(!/^image\/(png|jpeg|webp)$/i.test(image.type)||image.size>12*1024*1024){fail("Escolha uma imagem JPEG, PNG ou WebP de até 12 MB.");return}
   const signal=startTask(20000);phase("photo");notice("Lendo o QR da imagem…");
   const url=URL.createObjectURL(image);
   try{
     const img=new Image();img.src=url;const [,qr]=await Promise.all([img.decode(),import("jsqr")]);
     if(signal.aborted)return;
     if(img.naturalWidth*img.naturalHeight>36000000){fail("Recorte a foto ao redor do QR e tente novamente.");return}
     const value=decode(qr.default,document.createElement("canvas"),img,img.naturalWidth,img.naturalHeight,true);
     if(value)result(value,"QR");else fail("QR não encontrado. Escolha uma foto mais próxima ou digite o código.");
   }catch{if(!signal.aborted)fail("Não consegui abrir a imagem. Escolha outra foto do QR.")}
   finally{URL.revokeObjectURL(url)}
 }
 const actions=(modal:boolean)=>modes.map(([key,label,Icon])=><button key={key} disabled={busy} type="button" data-kind={key} aria-pressed={modal?key===mode:undefined} onClick={()=>open(key)}><Icon size={modal?17:20}/>{label}</button>);
 return <>
   <section className="ma-start" aria-label={active?"Retomar por etiqueta":"Início rápido no aparelho"}>
     <div className="ma-top"><strong>{active?"Retomar pela etiqueta":"Treinar no aparelho"}</strong>
       {onList&&<button type="button" onClick={onList}><List size={16}/>Ver lista<ChevronRight size={14}/></button>}
     </div>
     <div className="ma-choices">{actions(false)}</div>
   </section>
   <dialog ref={dialog} className="ma-dialog" aria-labelledby="ma-title" onCancel={e=>{e.preventDefault();close()}}>
     <div className="ma-body">
       <header className="ma-top"><h2 id="ma-title">Identificar aparelho</h2><button className="ma-close" type="button" aria-label="Fechar leitor" onClick={close}><X size={20}/></button></header>
       <div className="ma-choices">{actions(true)}</div>
       {mode==="QR"&&<div className={"ma-view "+(state==="reading"?"ma-live":"")}>
        <video ref={video} playsInline autoPlay muted aria-label="Imagem da câmera para ler a etiqueta"/>
        <div className="ma-frame">{state!=="reading"&&<Camera size={40}/>}</div>
       </div>}
       {mode==="NFC"&&<div className="ma-nfc"><Smartphone size={46}/><Radio size={38}/><strong>{state==="reading"?"Aguardando a etiqueta":"NFC do celular"}</strong></div>}
       {mode==="Código"&&<form onSubmit={e=>{e.preventDefault();result(code,"Código")}}>
         <label>Código de 6 dígitos da etiqueta<input ref={input} value={code} autoComplete="off" inputMode="numeric" placeholder="000000" maxLength={7} onChange={e=>{write(e.target.value.replace(/\D/g,"").slice(0,6));notice("");phase("ready")}}/></label>
         <button type="submit" disabled={busy||code.length!==6} className="ma-action">Localizar aparelho <ArrowRight size={18}/></button>
       </form>}
       {hint&&<p role={state==="error"?"alert":"status"} className={state==="error"?"ma-error":""}>{hint}</p>}
       {mode!=="Código"&&(state==="error"||state==="unavailable"&&mode==="QR")&&<button className="ma-action" type="button" onClick={()=>open(mode)}><RefreshCw size={16}/> Tentar novamente</button>}
       {mode==="QR"&&<>
         <input hidden type="file" accept="image/jpeg,image/png,image/webp" ref={file} onChange={photo}/>
         <button type="button" className="ma-photo" onClick={()=>{stop();phase("ready");notice("Selecione uma foto da etiqueta ou toque em Ler QR para reabrir a câmera.");file.current?.click()}}><ImagePlus size={18}/>Abrir foto do QR</button>
         <small>O celular processa a imagem aqui. Nenhuma foto é enviada à academia.</small>
       </>}
       {mode==="NFC"&&<small>Se o aviso do celular não aparecer, use o QR ou os números da etiqueta.</small>}
       {onList&&<button className="ma-list" type="button" onClick={()=>{close();onList()}}><List size={17}/>Escolher na lista</button>}
       {active&&<button type="button" className="ma-list" onClick={()=>{close();onSelect(active,"Lista")}}><Check size={16}/>Voltar ao uso atual</button>}
     </div>
   </dialog>
 </>;
}
