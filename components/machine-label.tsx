"use client";
import {glyphUrl} from "@/lib/apparatus";
import {useEffect,useRef,useState} from "react";
import {Radio,Copy,Download,ScanLine,X} from "lucide-react";
import type {Machine} from "../lib/gym";
import {machineURL,nfcReader,readNfc,stationCode,stationId} from "../lib/machine-access";

async function labelGraphic(url:string,machine:Machine,code:string){
 const name=machine.name;
 const q=await import("qrcode");
 const qr=document.createElement("canvas");
 await q.default.toCanvas(qr,url,{width:690,margin:4,errorCorrectionLevel:"Q",color:{dark:"#0b1727",light:"#ffffff"}});
 const c=document.createElement("canvas");c.width=1000;c.height=1360;
 const ctx=c.getContext("2d")!;
 ctx.fillStyle="white";ctx.fillRect(0,0,1000,1360);
 ctx.fillStyle="#172336";ctx.fillRect(0,0,1000,169);ctx.fillRect(0,1192,1000,168);
 ctx.fillStyle="#c52338";ctx.fillRect(0,163,1000,10);
 ctx.fillStyle="#fff";ctx.textAlign="center";ctx.font="italic bold 65px Arial, sans-serif";ctx.fillText("TRIBO DO CORPO",500,93);
 ctx.font="bold 27px Arial, sans-serif";ctx.fillText("A C A D E M I A",500,134);
 ctx.fillStyle="#172336";ctx.font="bold 60px Arial, sans-serif";const icon=new Image();icon.src=glyphUrl(machine);
 try{await icon.decode();ctx.drawImage(icon,42,177,110,110);ctx.fillText(name,554,256,775)}
 catch{ctx.fillText(name,500,263,920)}
 ctx.drawImage(qr,155,288);
 ctx.fillStyle="#b61d30";ctx.font="bold 46px Arial, sans-serif";ctx.fillText("Leia o QR ou aproxime o celular",500,1030,930);
 ctx.fillStyle="#46566c";ctx.font="34px Arial, sans-serif";ctx.fillText("Confirme o aparelho e inicie seu treino.",500,1090,920);
 ctx.font="bold 29px Arial, sans-serif";ctx.fillText(new URL(url).hostname,500,1145,920);
 ctx.fillStyle="#fff";ctx.font="bold 39px Arial, sans-serif";ctx.fillText("CÓDIGO",265,1296);
 ctx.font="bold 76px monospace";ctx.fillText(code.slice(0,3)+" "+code.slice(3),640,1303);
 return {label:c.toDataURL("image/png"),qr:qr.toDataURL("image/png")};
}

export function Label({machine,origin}:{machine:Machine;origin?:string}){
 const [images,set]=useState<{label:string;qr:string;url:string}|null>(null),[msg,notify]=useState(""),[working,begin]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null),pending=useRef<AbortController|null>(null),gen=useRef(0);
 const code=stationCode(machine.id);
 function abort(){pending.current?.abort();pending.current=null}
 function cancel(){abort();begin(false);notify("Leitura ou gravação cancelada.")}
 function close(){gen.current++;abort();dialog.current?.close();set(null);begin(false);notify("")}
 useEffect(()=>{
   const hide=()=>{if(document.hidden&&pending.current)cancel()};
   document.addEventListener("visibilitychange",hide);
   return()=>{gen.current++;abort();document.removeEventListener("visibilitychange",hide)};
 },[]);
 async function open(){
   const id=++gen.current;dialog.current?.showModal();notify("Preparando etiqueta…");
   try{
     const url=machineURL(machine.id,origin||location.origin);
     if(new URL(url).protocol!=="https:"){notify("Configure APP_URL com o domínio HTTPS da academia antes de gerar as etiquetas.");return}
     const img=await labelGraphic(url,machine,code);
     if(gen.current===id){set({...img,url});notify("")}
   }catch{if(gen.current===id)notify("Falha ao preparar a etiqueta. Feche e tente novamente.")}
 }
 async function tag(write:boolean){
   if(!images||pending.current)return;
   const NFC=nfcReader();
   if(!NFC||!window.isSecureContext){notify("Este navegador não acessa o NFC. Copie o endereço para um gravador de etiquetas e use um registro de URL.");return}
   if(write&&!confirm("Gravar o link de "+machine.name+"? A gravação poderá substituir o conteúdo da etiqueta que você aproximar."))return;
   const ctrl=new AbortController();pending.current=ctrl;
   const valid=()=>pending.current===ctrl;
   const finish=(text:string)=>{if(valid()){abort();begin(false);notify(text)}};
   const timer=setTimeout(()=>finish("Tempo esgotado. Tente de novo com o NFC ligado."),30000);
   ctrl.signal.addEventListener("abort",()=>clearTimeout(timer),{once:true});
   begin(true);notify(write?"Aproxime somente a etiqueta que deseja gravar.":"Aproxime a etiqueta para conferir o endereço.");
   try{
     const reader=new NFC();
     if(write){
       await reader.write({records:[{recordType:"url",data:images.url}]},{signal:ctrl.signal});
       finish("Link gravado. Afaste a etiqueta e use Conferir NFC para testar.");
     }else{
       reader.onreading=e=>{
         const value=readNfc(e.message);
         const same=stationId(value,new URL(images.url).origin)===machine.id;
         const isLink=e.message.records[0]?.recordType==="url";
         finish(same&&isLink?"Etiqueta conferida para "+machine.name+".":same?"O código foi salvo como texto. Grave como URL para permitir a abertura pelo celular.":"A etiqueta não corresponde a este aparelho. Confira antes de colar.");
       };
       reader.onreadingerror=()=>finish("Não foi possível ler essa etiqueta.");
       ctrl.signal.addEventListener("abort",()=>{reader.onreading=null;reader.onreadingerror=null},{once:true});
       await reader.scan({signal:ctrl.signal});
     }
   }catch{finish("Verifique o NFC, a permissão e a compatibilidade da etiqueta.")}
 }
 return <div className="club-label">
  <button type="button" className="btn outline compact" onClick={open}><Radio size={16}/> QR e NFC</button>
  <dialog ref={dialog} className="ma-dialog" aria-label={"Etiqueta de "+machine.name} onCancel={e=>{e.preventDefault();close()}}>
    <div className="ma-body ma-admin">
     <header className="ma-top"><h2>Etiqueta do aparelho</h2><button type="button" className="ma-close" onClick={close} aria-label="Fechar etiqueta"><X size={20}/></button></header>
     {images&&<>
      <img className="ma-print" src={images.label} alt={machine.name+" · Código "+code}/>
      <a className="ma-action" href={images.label} download={"Tribo-"+code+".png"}><Download size={17}/>Baixar etiqueta para imprimir</a>
      <div className="ma-pair"><a href={images.qr} download={"QR-"+code+".png"}>Só o QR</a><a href={images.url} target="_blank" rel="noreferrer">Testar no portal</a></div>
      <div className="ma-pair"><input readOnly aria-label="URL da etiqueta" onFocus={e=>e.target.select()} value={images.url}/><button type="button" disabled={working} onClick={async()=>{try{await navigator.clipboard.writeText(images.url);notify("Endereço copiado.")}catch{notify("Selecione o endereço e copie manualmente.")}}}><Copy size={15}/>Copiar</button></div>
      <div className="ma-pair"><button type="button" disabled={working} onClick={()=>tag(true)}><Radio size={16}/>Gravar NFC</button><button type="button" disabled={working} onClick={()=>tag(false)}><ScanLine size={16}/>Conferir NFC</button></div>
     </>}
     {msg&&<p role="status">{msg}</p>}
     {working&&<button type="button" className="ma-list" onClick={cancel}>Cancelar</button>}
     {images&&<small>Para usar por aproximação, fixe uma etiqueta NFC gravada com este endereço. Teste o QR e a etiqueta no local antes de liberar para os alunos.</small>}
    </div>
  </dialog>
 </div>;
}
