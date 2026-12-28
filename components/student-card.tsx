"use client";
import {useEffect,useRef,useState} from "react";
import {QrCode,Share2,Copy,Download,RefreshCw,ShieldCheck,ExternalLink,Camera,X,ScanLine,Check} from "lucide-react";
import {Brand} from "./brand";
import {cardPath,parseCardInput} from "@/lib/student-card";

export function StudentCard({studentId,name,admin=false}:{studentId:string;name:string;admin?:boolean}){
 const [url,setUrl]=useState(""),[qr,setQr]=useState(""),[file,setFile]=useState<File|null>(null),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[sharing,setSharing]=useState(false);
 const input=useRef<HTMLInputElement>(null),lock=useRef(false),request=useRef(0);
 const initials=name.trim().split(/\s+/).filter(Boolean).map(s=>s[0]).filter((_,i,a)=>i===0||i===a.length-1).join("").toUpperCase();
 async function load(rotate=false){
  if(lock.current)return;
  lock.current=true;const version=++request.current;
  setBusy(true);setError("");setNotice("");
  try{
   const res=await fetch("/api/student-card",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:rotate?"rotate":"card",studentId})});
   const j=await res.json();if(!res.ok)throw Error(j.error||"Não foi possível carregar o cartão.");
   const code=parseCardInput(String(j.path||""),window.location.origin);if(!code)throw Error("Endereço de cartão inválido.");
   if(version!==request.current)return;
   const link=new URL(cardPath(code),window.location.origin).href;
   // O endereço antigo deixa de ser exibido assim que o novo código for confirmado pelo servidor.
   setUrl(link);setQr("");setFile(null);
   const q=await import("qrcode");const image=await q.default.toDataURL(link,{width:720,margin:4,errorCorrectionLevel:"Q",color:{dark:"#151515",light:"#ffffff"}});
   if(version!==request.current)return;
   setQr(image);const bytes=Uint8Array.from(atob(image.split(",")[1]),c=>c.charCodeAt(0));setFile(new File([bytes],"Tribo-Cartao-Aluno.png",{type:"image/png"}));
   if(rotate)setNotice("Novo QR criado. O QR anterior não abre mais a ficha.");
  }catch(e){if(version===request.current)setError((e as Error).message)}finally{if(version===request.current){lock.current=false;setBusy(false)}}
 }
 useEffect(()=>{void load();return()=>{request.current++;lock.current=false}},[studentId]);
 async function copy(){
  if(!url)return;setError("");
  try{await navigator.clipboard.writeText(url);setNotice("Link copiado. Envie ao professor ou à recepção.");return true}
  catch{input.current?.focus();input.current?.select();setNotice("Selecione e copie o endereço exibido.");return false}
 }
 async function share(){
  if(!url||sharing)return;
  if(!navigator.share){await copy();return}
  setSharing(true);setError("");setNotice("");
  try{
   const text="Cartão da Tribo do Corpo Academia. Abra a ficha com um administrador ou professor autorizado.";
   const payload:ShareData=file&&navigator.canShare?.({files:[file]})?{title:"Cartão digital do aluno",text:text+"\n"+url,files:[file]}:{title:"Cartão digital do aluno",text,url};
   await navigator.share(payload);setNotice("Compartilhamento concluído.");
  }catch(e){if((e as Error).name!=="AbortError"){const copied=await copy();setNotice(copied?"O compartilhamento direto não foi concluído. Use o link copiado ou baixe o QR.":"Não foi possível compartilhar. Copie o endereço exibido ou baixe o QR.")}}finally{setSharing(false)}
 }
 return <div className="student-card-screen">
  {!admin&&<div className="student-card-heading"><div><h2>Meu cartão digital</h2><p>Mostre o QR à equipe para confirmar sua presença ou envie ao professor para abrir sua ficha.</p></div><QrCode size={27}/></div>}
  <section className="digital-student-card" aria-label={"Cartão de "+name}>
   <div className="digital-card-band"><Brand/><div className="digital-lock"><ShieldCheck size={16}/><span>Acesso protegido</span></div></div>
   <div className="digital-card-person"><span className="digital-avatar">{initials}</span><div><small>Aluno</small><h3>{name}</h3></div></div>
   <div className="digital-qr-box">{qr?<img src={qr} width={276} height={276} alt={"QR Code para abrir a ficha de "+name}/>:<div className="digital-qr-placeholder"><QrCode size={68}/><small>{busy?"Preparando QR…":"QR indisponível"}</small></div>}</div>
   <p className="digital-card-caption"><ScanLine size={18}/> Aponte a câmera para o código</p>
   <div className="digital-card-security"><ShieldCheck size={16}/> Somente administradores e professores autorizados da academia podem abrir a ficha.</div>
  </section>
  {error&&<p className="formerror" role="alert">{error}</p>}{notice&&<p className="club-success" role="status"><Check size={16}/>{notice}</p>}
  {url&&<div className="digital-card-actions"><button className="btn lime" disabled={busy||sharing} onClick={()=>void share()}><Share2 size={19}/>{sharing?"Compartilhando…":"Compartilhar cartão"}</button><button className="btn outline" disabled={busy} onClick={()=>void copy()}><Copy size={17}/> Copiar link</button>{qr&&<a href={qr} download="Tribo-Cartao-Aluno.png" className="btn outline"><Download size={17}/> Baixar QR</a>}{admin&&<a className="btn outline" href={url}><ExternalLink size={17}/> Abrir ficha</a>}</div>}
  {!url&&!busy&&<button className="btn outline" onClick={()=>void load()}><RefreshCw size={17}/> Tentar novamente</button>}
  {url&&<section className="card digital-card-link"><label>Link do cartão<input ref={input} readOnly value={url} aria-label="Endereço do cartão" onFocus={e=>e.currentTarget.select()}/></label><details><summary>Gerenciar QR Code</summary><p>Se precisar invalidar uma imagem ou link compartilhado, gere um novo QR. O cadastro, os treinos e os acessos permanecem intactos.</p><button className="btn outline" disabled={busy} onClick={()=>{if(confirm("Gerar novo QR? Todos os códigos anteriores deste cartão deixarão de funcionar."))void load(true)}}><RefreshCw size={16}/> Gerar novo QR</button></details></section>}
 </div>
}

type Detector={detect:(video:HTMLVideoElement)=>Promise<{rawValue:string}[]>};
type DetectorCtor=new(options:{formats:string[]})=>Detector;
function detectorCtor(){return (window as unknown as {BarcodeDetector?:DetectorCtor}).BarcodeDetector}
export function CardScanner({onClose,onCode}:{onClose:()=>void;onCode?:(code:string)=>void}){
 const dialog=useRef<HTMLDialogElement>(null),video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),run=useRef(0),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const [value,setValue]=useState(""),[message,setMessage]=useState(""),[available,setAvailable]=useState(false),[camera,setCamera]=useState(false);
 function shutdown(){
  run.current++;if(timer.current)clearTimeout(timer.current);timer.current=null;
  stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;
  if(video.current)video.current.srcObject=null;
 }
 function stop(){shutdown();setCamera(false)}
 function close(){shutdown();onClose()}
 useEffect(()=>{dialog.current?.showModal();setAvailable(!!detectorCtor()&&!!navigator.mediaDevices?.getUserMedia);return()=>{shutdown();dialog.current?.close()}},[]);
 function navigate(raw:string){
  const code=parseCardInput(raw,window.location.origin);
  if(!code){setMessage("Este não é um QR de aluno desta academia. Confira o link.");return false}
  shutdown();if(onCode){onCode(code);onClose()}else window.location.assign(cardPath(code));return true
 }
 async function scan(){
  if(camera)return;const C=detectorCtor();if(!C){setMessage("Use a câmera nativa do telefone ou cole o link.");return}
  setMessage("");setCamera(true);const epoch=++run.current;
  try{
   const detector=new C({formats:["qr_code"]});
   const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
   if(epoch!==run.current){media.getTracks().forEach(t=>t.stop());return}
   stream.current=media;const el=video.current;if(!el)throw Error("Câmera indisponível.");el.srcObject=media;await el.play();
   async function tick(){
    if(epoch!==run.current||!el)return;
    try{const codes=await detector.detect(el);if(epoch!==run.current)return;for(const code of codes){if(navigate(code.rawValue))return}}
    catch{/* quadro ainda não disponível; tenta novamente */}
    if(epoch===run.current)timer.current=setTimeout(()=>void tick(),300);
   }
   void tick();
  }catch{if(epoch===run.current){stop();setMessage("Não foi possível iniciar a câmera. Confira a permissão ou use o link do aluno.")}}
 }
 return <dialog ref={dialog} className="card-scanner-dialog" aria-label={onCode?"Ler cartão para frequência":"Abrir ficha pelo QR"} onCancel={e=>{e.preventDefault();close()}}>
  <div className="card-scanner-head"><div><h2>{onCode?"Ler QR para presença":"Localizar aluno pelo QR"}</h2><p>{onCode?"Localize o aluno; confirme a presença somente após conferir sua identidade.":"Abra o cartão digital de um aluno ou cole o endereço que ele enviou."}</p></div><button className="iconbtn" onClick={close} aria-label="Fechar leitor"><X size={21}/></button></div>
  <div className={"scanner-preview "+(camera?"on":"")}><video ref={video} muted playsInline autoPlay/><div className="scanner-outline"/></div>
  {available?<button className="btn lime" onClick={()=>camera?stop():void scan()}>{camera?<X size={18}/>:<Camera size={18}/>} {camera?"Parar câmera":"Ler QR com a câmera"}</button>:<div className="card-scanner-tip"><Camera size={22}/><p>Abra a câmera normal do celular e aponte para o QR do aluno. O endereço abrirá a ficha após o login. {onCode&&"Na ficha, escolha Confirmar presença."}</p></div>}
  <form className="card-scanner-form" onSubmit={e=>{e.preventDefault();navigate(value)}}><label>Link ou código do cartão<input value={value} onChange={e=>{setValue(e.target.value);setMessage("")}} autoCapitalize="none" autoCorrect="off" autoComplete="off" placeholder="Cole o link recebido" required/></label><button className="btn outline" type="submit"><ScanLine size={17}/> {onCode?"Localizar aluno":"Abrir ficha"}</button></form>
  {message&&<p className="formerror" role="alert">{message}</p>}
  <small className="helper">A leitura do QR não concede permissões. Apenas alunos da sua academia podem ser localizados com a sua conta.</small>
 </dialog>
}
