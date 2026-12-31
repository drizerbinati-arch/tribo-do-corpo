"use client";
import {useState,useEffect,useRef,type FormEvent} from "react";
import {ArrowLeft,ArrowRight,Check,CheckCircle2,ShieldCheck,MapPin,Camera,FilePenLine,History,Mail} from "lucide-react";
import {blankSmart,smartSchema,questions,experiences,answers,digits,money,date,instant,agreement,milestones,type FormData360,type Invitation,type Log,type PrivateFile} from "@/lib/smart";
import {states} from "@/lib/registration";
import {EditorScreen,ImageInput,smart,message} from "./smart-ui";
import {today} from "@/lib/gym";
export function Timeline({items}:{items:Log[]}){
 return <details className="sc-history"><summary><History/> Histórico de alterações · {items.length}</summary>
  {!items.length&&<p>Sem alterações registradas.</p>}
  {items.map((x,i)=><article key={i}><b>{x.event}</b><small>{instant(x.at)} · {x.actor}</small>
   {Object.entries(x.changes).map(([name,[a,b]])=><div key={name}>{name} · {a===b?"Alterado":a+" → "+b}</div>)}
   {x.reason&&<p>{x.reason}</p>}</article>)}
 </details>;
}
const titles=["Identificação","Endereço e emergência","Treino e saúde","Plano e acesso","Conferência"];
const healthHelp="A recepção consulta estas respostas para combinar o atendimento. Se preferir, responda pessoalmente.";
export function SmartForm({initial,invitation,token,admin=false,done,student,file}:{initial?:FormData360;invitation?:Invitation;token?:string;admin?:boolean;done:(code:string)=>void;student?:string;file?:PrivateFile}){
 const [s,update]=useState<FormData360>(()=>initial?{...initial,phone:initial.phone?"+"+initial.phone:""}:blankSmart);
 const [step,move]=useState(0),[error,warn]=useState(""),[busy,lock]=useState(false),[upload,pending]=useState(false),[hint,notify]=useState("");
 const [email,mail]=useState(""),[password,pass]=useState(""),[repeat,confirmPass]=useState(""),[signature,sign]=useState(""),[choice,select]=useState(""),[reason,explain]=useState("");
 const [legal,accept]=useState(false),[privacy,agree]=useState(false);
 const top=useRef<HTMLFormElement>(null),request=useRef<AbortController|null>(null);
 const offer=invitation?.offers.find(x=>x.id===choice),last=invitation?4:2;
 function set(k:keyof FormData360,value:string){update(v=>({...v,[k]:value}));if(k==="name"){sign("");accept(false)}}
 function addr(k:keyof FormData360["address"],value:string){
  if(k==="zip"){request.current?.abort();notify("")}
  update(v=>({...v,address:{...v.address,[k]:value}}));
 }
 useEffect(()=>()=>request.current?.abort(),[]);
 async function cep(){
  const code=digits(s.address.zip);if(code.length!==8){notify("Confira os oito números do CEP.");return}
  request.current?.abort();const c=new AbortController();request.current=c;const timer=setTimeout(()=>c.abort(),6500);
  notify("Consultando CEP…");
  try{
   const r=await fetch("https://viacep.com.br/ws/"+code+"/json/",{signal:c.signal,referrerPolicy:"no-referrer",credentials:"omit"});
   const x=await r.json();if(!r.ok||x.erro||!x.localidade)throw Error();
   if(request.current!==c||c.signal.aborted)return;
   update(v=>{
    const a={...v.address};
    for(const [key,text] of Object.entries({city:x.localidade,district:x.bairro,street:x.logradouro,state:x.uf})){
     const k=key as keyof typeof a;
     if(a[k]===s.address[k]&&text)a[k]=String(text);
    }
    return {...v,address:a};
   });
   notify("Confira o endereço e complete o número.");
  }catch{if(request.current===c)notify("CEP indisponível. Preencha o endereço manualmente.")}
  finally{clearTimeout(timer)}
 }
 const txt=(k:"name"|"cpf"|"rg"|"birth"|"phone"|"goal",label:string,max:number,type="text",required=!!invitation)=>
  <label key={k}>{label}<input name={k} type={type} max={type==="date"?today():undefined} required={required} value={s[k]} maxLength={max} onChange={e=>set(k,e.target.value)}/></label>;
 const place=(k:keyof FormData360["address"],label:string,max:number,type="text")=>
  <label key={k}>{label}<input type={type} name={k} maxLength={max} value={s.address[k]} onChange={e=>addr(k,e.target.value)}/></label>;
 function jump(n:number){move(n);warn("");requestAnimationFrame(()=>{top.current?.scrollIntoView({block:"start"});top.current?.querySelector<HTMLElement>("h2")?.focus({preventScroll:true})})}
 async function submit(ev:FormEvent){
  ev.preventDefault();if(upload||busy)return;warn("");
  const parsed=smartSchema.safeParse(s);
  if(!parsed.success){
   const issue=parsed.error.issues[0];const n=issue.path[0]==="address"?1:0;
   jump(n);warn(issue.message);return;
  }
  if(step===3&&(password!==repeat||password.length<12)){warn("A senha precisa de 12 a 128 caracteres e a confirmação deve coincidir.");return}
  if(step<last){jump(step+1);return}
  if(invitation&&(!offer||signature.trim()!==s.name.trim()||!legal||!privacy)){warn("Confira os aceites e assine com o nome que você informou.");return}
  lock(true);
  try{
   const result=await smart<{protocol?:string}>(invitation?
    {action:"submit",token,version:invitation.version,data:s,email,password,offer,signature,privacy,contract:legal}:
    {action:"edit",student,stamp:file?.stamp,data:s,reason});
   done(result.protocol||"");
  }catch(e){warn(message(e))}finally{lock(false)}
 }
 return <form ref={top} className="sc sc-wizard" onSubmit={submit} autoComplete="off">
  <div className="sc-steps">{titles.slice(0,last+1).map((label,i)=><span className={i<=step?"sc-done":""} key={label}/>)}</div>
  <small>ETAPA {step+1} DE {last+1}</small><h2 tabIndex={-1}>{titles[step]}</h2>
  <fieldset key={step} disabled={busy} className="sc-fields">
  {step===0&&<>
   <ImageInput value={s.photo} change={v=>set("photo",v)} profile pending={pending} label="Foto de perfil · opcional"/>
   {txt("name","Nome completo",90,"text",true)}
   {txt("birth","Nascimento",10,"date")}
   {txt("cpf","CPF",14)}{txt("rg","RG (opcional)",30,"text",false)}
   {txt("phone","Telefone com DDD",42,"tel")}
   <small className="wide">A autorização de mensagens é separada, no portal. Ao mudar o número, será preciso confirmar novamente as permissões.</small>
  </>}
  {step===1&&<>
   <div className="sc-actions wide">{place("zip","CEP",9)}<button type="button" onClick={cep}><MapPin/>Buscar CEP</button></div>
   <small className="wide" role="status">{hint||"A busca envia o CEP ao ViaCEP. Você também pode preencher à mão."}</small>
   {place("street","Logradouro",120)}{place("number","Número",15)}{place("extra","Complemento",80)}{place("district","Bairro",80)}{place("city","Cidade",80)}
   <label>UF<select value={s.address.state} onChange={e=>addr("state",e.target.value)}><option value="">Selecionar</option>{states.map(x=><option key={x}>{x}</option>)}</select></label>
   <h3 className="wide">Contato de emergência</h3>
   {place("emergencyName","Nome",90)}{place("relation","Parentesco ou vínculo",45)}{place("emergencyPhone","Telefone com DDD",30,"tel")}
  </>}
  {step===2&&<>
   {txt("goal","Objetivo",1500)}
   <label>Experiência informada<select name="experience" value={s.experience} required={!!invitation} onChange={e=>set("experience",e.target.value)}><option value="">Selecione</option>{experiences.map(x=><option key={x}>{x}</option>)}</select></label>
   <h3 className="wide">Questionário de saúde</h3><small className="wide">{healthHelp}</small>
   {questions.map((q,i)=><label key={q} className="wide">{q}<select required={!!invitation} value={s.health[i]} onChange={e=>update({...s,health:s.health.map((v,index)=>i===index?e.target.value:v)})}><option value="">Selecione</option>{answers.map(a=><option key={a}>{a}</option>)}</select></label>)}
   {admin&&<label className="wide">Motivo da alteração<input value={reason} required minLength={3} maxLength={240} onChange={e=>explain(e.target.value)} placeholder="Não inclua documentos ou dados de saúde"/></label>}
   {!admin&&!invitation&&<p className="wide">A recepção vai revisar as alterações antes de atualizar sua ficha.</p>}
  </>}
  {step===3&&invitation&&<>
   <p className="wide">Primeiro vencimento em {date(invitation.due)}</p>
   {invitation.offers.map(x=><label className="sc-check" key={x.id}><input type="radio" name="offer" required checked={choice===x.id} onChange={()=>{select(x.id);accept(false)}}/><span><b>{x.name}</b><small>{money(x.price)} · {x.period}</small></span></label>)}
   <label className="wide">E-mail para entrar no portal<input type="email" required maxLength={254} value={email} onChange={e=>mail(e.target.value)}/></label>
   <label>Senha · mínimo 12 caracteres<input type="password" autoComplete="new-password" value={password} required minLength={12} maxLength={128} onChange={e=>pass(e.target.value)}/></label>
   <label>Confirmar senha<input type="password" autoComplete="new-password" value={repeat} required maxLength={128} onChange={e=>confirmPass(e.target.value)}/></label>
  </>}
  {step===4&&invitation&&offer&&<>
   <div className="wide"><b>{s.name}</b><p>{email} · {s.phone}</p><p>{[s.address.street,s.address.number,s.address.city,s.address.state].filter(Boolean).join(" · ")}</p></div>
   <h3 className="wide">Contrato e privacidade</h3>
   <div className="sc-text wide" tabIndex={0}>{agreement(invitation,{...s,name:s.name.trim()},offer)}</div>
   <label className="sc-check wide"><input type="checkbox" checked={legal} required onChange={e=>accept(e.target.checked)}/>Li e aceito o contrato e o plano indicado.</label>
   <label className="sc-check wide"><input type="checkbox" required checked={privacy} onChange={e=>agree(e.target.checked)}/>Li o aviso de privacidade e concordo com o uso dos dados para as finalidades descritas.</label>
   <label className="wide">Digite seu nome completo para confirmar o aceite<input value={signature} required maxLength={90} onChange={e=>sign(e.target.value)}/></label>
  </>}
  </fieldset>
  {error&&<p role="alert">{error}</p>}
  <div className="sc-actions sc-foot">{step>0&&<button type="button" disabled={busy} onClick={()=>jump(step-1)}><ArrowLeft/>Anterior</button>}
  <button className="sc-primary" disabled={busy||upload}>{busy?"Enviando…":step<last?"Continuar":admin?"Salvar dados":invitation?"Enviar matrícula":"Solicitar alteração"}<ArrowRight/></button></div>
 </form>;
}
export function Join(){
 const [config,set]=useState<Invitation>(),[token,access]=useState(""),[error,warn]=useState(""),[success,done]=useState("");
 useEffect(()=>{
  const t=location.hash.slice(1);access(t);
  if(!t){warn("Leia o QR de matrícula fornecido pela recepção.");return}
  smart<Invitation>({action:"read",token:t}).then(set).catch(e=>warn(message(e)));
 },[]);
 return <main className="sc sc-join"><header><img alt="" src="/tribo-do-corpo.webp"/><div><small>TRIBO DO CORPO</small><h1>Matrícula digital</h1></div></header>
  {success?<article className="sc-panel"><CheckCircle2/><h2>Pedido enviado</h2><p>Protocolo {success}. Mostre à recepção um documento e confirme seu e-mail. Após a aprovação, entre com a senha que escolheu. O acesso à academia depende também do primeiro pagamento.</p><a href="/login">Ir para o login</a></article>:
   error?<article className="sc-panel" role="alert">{error}</article>:config?<><div className="sc-actions"><ShieldCheck/>{config.unit} · Convite individual</div>
   <details><summary>Antes de começar · privacidade</summary><div className="sc-text">{config.privacy}</div></details>
   <SmartForm invitation={config} token={token} done={code=>{history.replaceState(null,"",location.pathname);done(code)}}/></>:<p>Consultando convite…</p>}
 </main>;
}
function ProfilePhoto({file,id,admin,close,saved}:{file:PrivateFile;id:string;admin:boolean;close:()=>void;saved:()=>void}){
 const [value,set]=useState(file.data.photo),[error,warn]=useState(""),[saving,lock]=useState(false),[pending,wait]=useState(false);
 const dirty=value!==file.data.photo;
 return <EditorScreen title="Foto de perfil" subtitle={file.data.name} busy={saving||pending} guard={dirty} onClose={close}>
  <form className="sc sc-panel" onSubmit={async e=>{
   e.preventDefault();if(saving||pending||!dirty)return;
   lock(true);warn("");
   try{await smart({action:"photo",student:id,stamp:file.stamp,photo:value});saved()}
   catch(e){warn(message(e))}finally{lock(false)}
  }}>
   <ImageInput value={value} change={set} profile pending={wait} label="Foto de perfil"/>
   <small>{admin?"Confira o enquadramento antes de salvar.":"A recepção vai conferir a alteração antes de atualizar seu perfil."}</small>
   {error&&<p role="alert">{error}</p>}
   <div className="sc-actions sc-foot"><button className="sc-primary" disabled={!dirty||saving||pending}>{saving?"Enviando…":!admin?"Solicitar alteração":value?"Salvar foto":"Confirmar remoção"}</button></div>
  </form>
 </EditorScreen>;
}
export function PrivatePanel({id,view,rev,onSaved}:{id:string;view:"admin"|"portal"|"preview";rev:number;onSaved:()=>void}){
 const [file,set]=useState<PrivateFile>(),[editing,edit]=useState(false),[error,warn]=useState(""),[notice,say]=useState(""),[mask,reveal]=useState(true),[seq,retry]=useState(0);
 const admin=view==="admin";
 const [photo,manage]=useState(false);
 useEffect(()=>{
  let current=true;warn("");
  smart<PrivateFile>(undefined,"?student="+encodeURIComponent(id)+(view==="preview"?"&preview=1":"")).then(v=>{if(current)set(v)}).catch(e=>{if(current)warn(message(e))});
  return()=>{current=false};
 },[id,view,rev,seq]);
 if(error)return <div className="sc"><p role="alert">{error}</p><button type="button" onClick={()=>retry(x=>x+1)}>Recarregar</button></div>;
 if(!file)return <small>Carregando perfil…</small>;
 const s=file.data,items=milestones(s,file.signed),percent=20*items.filter(x=>x.done).length;
 const disabled=!admin&&file.last?.state==="pending";
 function saved(){edit(false);manage(false);say(admin?"Cadastro atualizado.":"Alteração enviada à recepção.");retry(x=>x+1);if(admin)onSaved()}
 return <section className="sc sc-panel">
  <div className="sc-line"><div className="sc-actions">{s.photo?<img className="sc-avatar" alt={"Foto de "+s.name} src={s.photo}/>:<span className="sc-avatar"><Camera/></span>}
   <div><h3>Cadastro {percent}% completo</h3><progress max={100} value={percent} aria-label="Progresso cadastral"/></div></div>
   {view!=="preview"&&<div className="sc-actions"><button type="button" disabled={disabled} onClick={()=>manage(true)}><Camera/>{s.photo?"Trocar foto":"Adicionar foto"}</button><button type="button" className="sc-primary" disabled={disabled} onClick={()=>edit(true)}><FilePenLine/>{admin?"Dados e foto":"Atualizar meus dados"}</button></div>}</div>
  {photo&&<ProfilePhoto file={file} id={id} admin={admin} close={()=>manage(false)} saved={saved}/>}
  <div className="sc-actions">{items.map(x=><span className={"sc-chip "+(x.done?"sc-ok":"")} key={x.label}>{x.done?<Check/>:"○ "}{x.label}</span>)}</div>
  {file.last&&<small>Última solicitação · {file.last.state==="pending"?"Aguardando análise":file.last.state==="approved"?"Aprovada":"Recusada. Consulte a recepção."}</small>}
  {notice&&<p role="status">{notice}</p>}
  <details onToggle={e=>{if(!e.currentTarget.open)reveal(true)}}><summary><ShieldCheck/> Documentos e saúde</summary>
   <button onClick={()=>reveal(!mask)}>{mask?"Mostrar informações":"Ocultar informações"}</button>
   {!mask&&<div className="sc-fields"><p>CPF · {s.cpf||"Não informado"}</p><p>RG · {s.rg||"Não informado"}</p>
   <p className="wide">Experiência · {s.experience||"Não informada"}</p>
   {questions.map((q,i)=><p className="wide" key={q}>{q} <b>{s.health[i]||"Sem resposta"}</b></p>)}</div>}
  </details>
  {admin&&<Timeline items={file.history}/>}
  {editing&&<EditorScreen title={admin?"Dados e foto":"Atualizar meus dados"} subtitle={s.name} onClose={()=>edit(false)}>
   <SmartForm initial={s} admin={admin} student={id} file={file} done={saved}/>
  </EditorScreen>}
 </section>;
}
