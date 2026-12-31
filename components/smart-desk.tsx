"use client";
import {useEffect,useState,useRef} from "react";
import {ClipboardCheck,UserRoundPlus,FilePenLine,Wallet,CalendarDays,Dumbbell,Clock3,ChevronRight,QrCode,Copy,Settings2,RotateCw,Search,Check,ArrowLeft} from "lucide-react";
import {categories,date,instant,labels,questions,type FormData360,type Desk,type Review} from "@/lib/smart";
import {today} from "@/lib/gym";
import type {Page} from "@/lib/workspace";
import {matchesSearch} from "@/lib/workspace";
import {Timeline} from "./smart-form";
import {EditorScreen,smart,message} from "./smart-ui";
const icons=[UserRoundPlus,FilePenLine,ClipboardCheck,Wallet,CalendarDays,Dumbbell,Clock3];
type Ticket={token:string;expires:string;origin:string};
function InviteCard({ticket,drop}:{ticket:Ticket;drop:()=>void}){
 const [image,set]=useState(""),[note,say]=useState(""),[expired,end]=useState(false);
 const link=ticket.origin+"/matricula#"+ticket.token;
 useEffect(()=>{
  let live=true;
  void import("qrcode").then(q=>q.default.toDataURL(link,{width:450,margin:4,errorCorrectionLevel:"M"})).then(r=>{if(live)set(r)}).catch(()=>say("Use o link individual abaixo."));
  const timer=setTimeout(()=>end(true),Math.max(0,Date.parse(ticket.expires)-Date.now()));
  return()=>{live=false;clearTimeout(timer)};
 },[link,ticket.expires]);
 if(expired)return <p>Convite expirado. Gere outro para o aluno.</p>;
 return <div className="sc-ticket">{image&&<img src={image} alt="QR individual de matrícula"/>}
  <div><h3>Leia com a câmera do celular</h3><p>Uso único até {instant(ticket.expires)} ou até outro QR ser gerado por você. Compartilhe somente com o interessado.</p>
   <div className="sc-actions"><button onClick={async()=>{try{await navigator.clipboard.writeText(link);say("Link copiado.")}catch{say("Abra a matrícula e copie o endereço da nova aba.")}}}><Copy/>Copiar link</button>
    <a href={link} target="_blank" rel="noreferrer">Abrir matrícula</a>
    <button onClick={async()=>{try{await smart({action:"withdraw",token:ticket.token});drop()}catch(e){say(message(e))}}}>Revogar</button></div>
   <small role="status">{note}</small></div></div>;
}
function Fields({data,old}:{data:FormData360;old?:FormData360}){
 const flat=(s:FormData360)=>({...s,...s.address,address:undefined});
 const before:Record<string,unknown>=old?flat(old):{};
 const format=(key:string,v:unknown)=>key==="photo"?(v?<img className="sc-avatar" alt="Foto do perfil" src={String(v)}/>:"Sem foto"):key==="health"&&Array.isArray(v)?v.map((a,i)=><p key={i}>{questions[i]} <b>{a||"—"}</b></p>):key==="birth"&&v?date(String(v)):String(v||"—");
 return <dl className="sc-compare">{Object.entries(flat(data)).filter(([k,v])=>k!=="address"&&(!old?!!v:JSON.stringify(before[k])!==JSON.stringify(v))).map(([k,v])=>
  <div key={k}><dt>{labels[k]||k}</dt>{old&&<dd><small>Atual</small>{format(k,before[k])}</dd>}<dd><small>{old?"Solicitado":""}</small>{format(k,v)}</dd></div>)}</dl>;
}
type Go=(id:string,target:Page)=>void;
export function Reception({go,open,reload}:{go:(page:Page)=>void;open:Go;reload:()=>Promise<boolean>}){
 const [d,set]=useState<Desk>(),[active,pick]=useState(0),[term,filter]=useState(""),[error,warn]=useState(""),[note,say]=useState(""),[editor,show]=useState<Review>(),[ticket,issue]=useState<Ticket>(),[busy,lock]=useState(false),[last,approved]=useState(""),[panel,view]=useState(""),[limit,more]=useState(20);
 const seq=useRef(0),list=useRef<HTMLDivElement>(null);
 async function load(){
  const n=++seq.current;
  try{const r=await smart<Desk>();if(n===seq.current){set(r);warn("")}}
  catch(e){if(n===seq.current)warn(message(e))}
 }
 useEffect(()=>{void load();return()=>{seq.current++}},[]);
 async function run(f:()=>Promise<void>){
  if(busy)return;lock(true);warn("");say("");
  try{await f()}catch(e){warn(message(e))}finally{lock(false)}
 }
 if(!d)return <div className="sc sc-panel">{error||"Consultando pendências…"}{error&&<button onClick={load}>Tentar de novo</button>}</div>;
 const config=d.terms,ready=config.version>0&&d.offers.length>0,rows=d.groups[active].filter(x=>matchesSearch(x.name+" "+x.info+" "+x.id,term));
 const err=error&&<p role="alert">{error}</p>;
 return <section className="sc sc-desk">
  <div className="sc-hero">
   <div><small>TRIBO · RECEPÇÃO</small><h2>Atendimento de hoje</h2><p>Aguardando análise · {d.groups[0].length} {d.groups[0].length===1?"matrícula":"matrículas"} e {d.groups[1].length} {d.groups[1].length===1?"alteração":"alterações"}.</p></div>
   <div className="sc-actions"><button onClick={()=>view(panel==="config"?"":"config")}><Settings2/>Configurar</button><button className="sc-primary" onClick={()=>view(panel==="qr"?"":ready?"qr":"config")}><QrCode/>Nova matrícula</button></div>
  </div>
  {!editor&&err}{note&&<p role="status">{note}</p>}
  {last&&<div className="sc-actions"><button onClick={()=>open(last,"Painel")}>Abrir ficha aprovada</button><button onClick={()=>open(last,"Tribo Pay")}><Wallet/>Abrir Tribo Pay</button></div>}
  {(!ready||panel==="config")&&<section className="sc-panel"><h3>Configurar matrícula digital</h3>
   <p>Use os textos aprovados pela academia. Salvar uma nova versão invalida os convites ainda não usados. Finalize primeiro os pedidos em análise.</p>
   {!d.offers.length&&<button onClick={()=>go("Clube VIP")}>Cadastre um plano ativo com preço no Clube VIP <ChevronRight/></button>}
   <form key={config.version} className="sc-fields" onSubmit={e=>{e.preventDefault();const values=Object.fromEntries(new FormData(e.currentTarget));void run(async()=>{
    await smart({action:"terms",version:config.version,...values});issue(undefined);view("qr");say("Condições salvas.");await load();
   })}}>
    <label className="wide">Nome da unidade<input name="unit" required maxLength={90} defaultValue={config.unit}/></label>
    <label>Contrato da academia<textarea name="contract" required minLength={25} maxLength={14000} rows={6} defaultValue={config.contract}/></label>
    <label>Aviso de privacidade<textarea name="privacy" required minLength={25} maxLength={14000} rows={6} defaultValue={config.privacy}/></label>
    <button className="sc-primary" disabled={busy}>Salvar condições</button>
   </form></section>}
  {ready&&panel==="qr"&&<section className="sc-panel">
   <h3>Convite individual · {config.unit}</h3><small>O aluno escolhe entre {d.offers.length} planos disponíveis. Cada novo QR substitui o seu anterior.</small>
   <form className="sc-actions" onSubmit={e=>{e.preventDefault();const due=new FormData(e.currentTarget).get("due");void run(async()=>{issue(await smart<Ticket>({action:"issue",due}))})}}>
    <label>Primeiro vencimento<input name="due" type="date" min={today()} defaultValue={today()} required/></label>
    <button className="sc-primary" disabled={busy}><QrCode/>Gerar QR · 30 min</button>
   </form>{ticket&&<InviteCard key={ticket.token} ticket={ticket} drop={()=>issue(undefined)}/>}</section>}
  <div className="sc-line"><h3>Central de pendências</h3><button disabled={busy} onClick={()=>{void run(load)}}><RotateCw/>Atualizar</button></div>
  <div className="sc-groups">{categories.map((title,i)=>{const Icon=icons[i];return <button key={title} aria-pressed={i===active} onClick={()=>{pick(i);filter("");more(20);list.current?.scrollIntoView({block:"nearest"})}}><Icon/><strong>{d.groups[i].length}</strong><span>{title}</span></button>})}</div>
  <div className="sc-panel" ref={list}>
   <div className="sc-line"><h3>{categories[active]}</h3><label className="sc-search"><Search/><input type="search" value={term} onChange={e=>{filter(e.target.value);more(20)}} aria-label="Buscar pendência" placeholder="Nome ou protocolo"/></label></div>
   {!rows.length&&<p className="sc-empty"><Check/> {term?"Nenhum resultado para a busca.":"Tudo em dia nesta categoria."}</p>}
   {rows.slice(0,limit).map(r=><div className="sc-item" key={r.id}><div><strong>{r.name}</strong><small>{active<2?r.id.slice(0,8).toUpperCase()+" · ":""}{r.info}</small></div>
    <button disabled={busy} onClick={()=>{
     if(active>=2){open(r.id,active===4?"Avaliações":active===5?"Treinos":active===3?"Tribo Pay":"Painel");return}
     void run(async()=>{show(await smart<Review>(undefined,"?request="+r.id))});
    }}>{active<2?"Analisar":active===3?"Tribo Pay":active===4?"Avaliar":active===5?"Treinos":"Abrir ficha"}<ChevronRight/></button></div>)}
   {rows.length>limit&&<button onClick={()=>more(limit+20)}>Mostrar mais</button>}
  </div>
  <Timeline items={d.log}/>
  {editor&&<EditorScreen title={editor.kind==="join"?"Analisar matrícula":"Conferir alterações"} subtitle={editor.data.name} onClose={()=>{show(undefined);warn("")}} busy={busy}>
   <section className="sc sc-panel">
    <small>Protocolo {editor.id.slice(0,8).toUpperCase()} · {instant(editor.submitted)}</small>
    {editor.email&&<strong>{editor.email}</strong>}
    <Fields data={editor.data} old={editor.before}/>
    {editor.agreement&&<details><summary>Contrato e privacidade aceitos</summary><div className="sc-text">{editor.agreement}</div></details>}
    {editor.stale&&<p role="alert">Os dados mudaram. Recuse e solicite novo envio.</p>}
    <form className="sc-panel" onSubmit={e=>{
     e.preventDefault();const f=new FormData(e.currentTarget),approve=((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement)?.value==="yes";
     if(!confirm(approve?"Aprovar este pedido?":"Recusar este pedido?"))return;
     void run(async()=>{
      const result=await smart<{student:string}>({action:"decide",id:editor.id,approve,verified:f.has("verified"),reason:f.get("reason")});
      show(undefined);approved(approve?result.student:"");issue(undefined);
      say(approve?editor.kind==="join"?"Matrícula aprovada. Emita a primeira cobrança no Tribo Pay.":"Cadastro atualizado.":"Pedido recusado.");
      await Promise.all([load(),reload()]);
     });
    }}>
     <label className="sc-check"><input type="checkbox" name="verified"/>Conferi a identidade, os dados e, para matrícula, a titularidade do e-mail.</label>
     <label>Motivo da decisão<input required minLength={3} maxLength={240} name="reason" placeholder="Evite dados pessoais ou de saúde"/></label>
     {err}<div className="sc-actions"><button type="submit" disabled={busy} value="no">Recusar</button><button className="sc-primary" type="submit" value="yes" disabled={busy||editor.stale}><Check/>Aprovar</button></div>
    </form>
   </section>
  </EditorScreen>}
 </section>;
}
