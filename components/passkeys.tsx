"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {Fingerprint,ShieldCheck,KeyRound,Plus,Smartphone,Trash2,LockKeyhole,RefreshCw,AlertCircle} from "lucide-react";
import {startRegistration,startAuthentication,browserSupportsWebAuthn,type PublicKeyCredentialCreationOptionsJSON,type PublicKeyCredentialRequestOptionsJSON} from "@simplewebauthn/browser";

type Passkey={id:string;label:string;deviceType:string;backedUp:boolean;createdAt:string;lastUsedAt:string|null};
type Inventory={keys:Passkey[];origin:string|null;limit:number};
export function passkeySupported(){return typeof window!=="undefined"&&window.isSecureContext&&browserSupportsWebAuthn()}
async function post<T>(body:Record<string,unknown>):Promise<T>{
 const r=await fetch("/api/passkeys",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store"});
 const d=await r.json();if(!r.ok)throw Error(d.error||"Não foi possível concluir a operação.");return d;
}
export function passkeyError(e:unknown){
 if(e instanceof Error){
  const code=(e as Error&{code?:string}).code;
  if(["NotAllowedError","AbortError"].includes(e.name)||code==="ERROR_CEREMONY_ABORTED")return "Confirmação cancelada ou não disponível. Tente novamente ou use a senha.";
  if(e.name==="InvalidStateError"||code==="ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED")return "Esta chave já está cadastrada. Use outra chave ou entre com a senha.";
  if(e.name==="SecurityError"||e.name==="NotSupportedError"||(code?.startsWith("ERROR_")&&code!=="ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY"))return "O dispositivo ou o endereço não permite este acesso. Use a senha.";
  if(e.name==="TypeError"||e.name==="SyntaxError")return "Não foi possível conectar. Confira a internet e tente novamente.";
  if(code==="ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY")return "A confirmação não foi concluída. Tente novamente ou use sua senha.";
  return e.message;
 }
 return "Não foi possível confirmar a chave. Tente novamente.";
}
export async function loginWithPasskey(){
 const {options}=await post<{options:PublicKeyCredentialRequestOptionsJSON}>({action:"authenticateOptions"});
 const response=await startAuthentication({optionsJSON:options});
 return await post<{role:"student"|"admin"|"teacher"}>({action:"authenticateVerify",response});
}
function displayDate(value:string|null){if(!value)return "Ainda não utilizada";return new Intl.DateTimeFormat("pt-BR",{dateStyle:"medium",timeZone:"America/Sao_Paulo"}).format(new Date(value))}
export function PasskeySettings(){
 const [inventory,setInventory]=useState<Inventory|null>(null),[supported,setSupported]=useState(false);
 const [mode,setMode]=useState<"add"|Passkey|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const locked=useRef(false),formRef=useRef<HTMLFormElement>(null);
 useEffect(()=>{if(mode)formRef.current?.scrollIntoView({block:"nearest",behavior:"smooth"})},[mode]);
 async function refresh(){const r=await fetch("/api/passkeys",{cache:"no-store"}),d=await r.json();if(!r.ok)throw Error(d.error||"Não foi possível listar as chaves.");setInventory(d)}
 useEffect(()=>{setSupported(passkeySupported());void refresh().catch(e=>setError(passkeyError(e)))},[]);
 const canonical=!!inventory?.origin&&(typeof window==="undefined"||location.origin===inventory.origin);
 const canManage=!!inventory&&canonical;
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(locked.current||!mode)return;
  const form=e.currentTarget,f=new FormData(form),password=String(f.get("password")||"");
  locked.current=true;setBusy(true);setError("");setNotice("");
  try{
   if(mode==="add"){
    const {options}=await post<{options:PublicKeyCredentialCreationOptionsJSON}>({action:"registerOptions",label:String(f.get("label")||""),password});
    const response=await startRegistration({optionsJSON:options});
    await post({action:"registerVerify",response});setNotice("Chave cadastrada. Você já pode entrar com a digital, o rosto ou o PIN do dispositivo.");
   }else{
    await post({action:"remove",id:mode.id,password});
    setNotice("Chave removida e outras sessões encerradas.");
   }
   setMode(null);await refresh();
  }catch(e){setError(passkeyError(e))}finally{form.reset();locked.current=false;setBusy(false)}
 }
 return <section className="card passkey-panel" aria-labelledby="passkey-title">
  <header className="passkey-heading"><span className="passkey-symbol"><Fingerprint size={30}/></span><div><h2 id="passkey-title">Acesso por biometria</h2><p>Entre sem digitar sua senha, com uma chave de acesso (passkey).</p></div></header>
  <div className="passkey-privacy"><ShieldCheck size={21}/><div><strong>Sua digital fica no dispositivo</strong><p>O celular ou computador confirma a digital, o reconhecimento facial ou o PIN. A Tribo recebe somente uma confirmação criptográfica.</p></div></div>
  {inventory&&!canonical&&<p className="passkey-warning"><AlertCircle size={18}/><span>Para gerenciar suas chaves, abra {inventory.origin?<a href={inventory.origin}>{inventory.origin}</a>:"o endereço HTTPS configurado pela academia"}.</span></p>}
  {inventory&&!supported&&<p className="passkey-warning"><AlertCircle size={18}/><span>Este navegador não oferece acesso por passkey. Você pode continuar usando sua senha.</span></p>}
  <div className="passkey-list-head"><h3>Minhas chaves {inventory&&<span>{inventory.keys.length}/{inventory.limit}</span>}</h3><button type="button" className="btn outline compact" disabled={busy} onClick={()=>{setError("");void refresh().catch(e=>setError(passkeyError(e)))}} aria-label="Atualizar chaves"><RefreshCw size={16}/> Atualizar</button></div>
  {!inventory&&!error&&<p role="status" className="helper">Carregando chaves…</p>}
  {inventory?.keys.length===0&&<div className="passkey-empty"><KeyRound size={24}/><div><strong>Nenhuma chave cadastrada</strong><p>Cadastre seu primeiro dispositivo para agilizar os próximos acessos.</p></div></div>}
  {inventory?.keys.map(k=><article className="passkey-device" key={k.id}><span className="passkey-device-icon"><Smartphone size={22}/></span><div><strong>{k.label}</strong><small>Cadastrada: {displayDate(k.createdAt)}</small><small>{k.lastUsedAt?"Último uso: "+displayDate(k.lastUsedAt):"Ainda não utilizada"}</small>{k.backedUp&&<small>Chave sincronizada pelo seu provedor</small>}</div><button type="button" className="passkey-remove" disabled={busy||!canManage} onClick={()=>{setError("");setNotice("");setMode(k)}} aria-label={"Remover "+k.label}><Trash2 size={19}/></button></article>)}
  {!mode&&<button type="button" className="btn lime passkey-add" disabled={!canManage||!supported||busy||!inventory||inventory.keys.length>=inventory.limit} onClick={()=>{setMode("add");setError("");setNotice("")}}><Plus size={19}/> Cadastrar digital / passkey</button>}
  {mode&&<form ref={formRef} className="passkey-form" key={mode==="add"?"add":mode.id} onSubmit={submit}>
   <h3>{mode==="add"?"Cadastrar uma chave":"Remover "+mode.label}</h3>
   <p>{mode==="add"?"Confirme sua senha atual. Em seguida, autorize o cadastro na janela de segurança do dispositivo.":"A chave deixará de funcionar nesta conta e as demais sessões serão encerradas. Você continuará podendo entrar com a senha."}</p>
   {mode==="add"&&<label>Nome do dispositivo<input name="label" required maxLength={80} defaultValue="Meu dispositivo" placeholder="Ex.: Meu celular"/></label>}
   <label><span><LockKeyhole size={15}/> Senha atual</span><input name="password" type="password" required autoComplete="current-password" maxLength={128} placeholder="Confirme sua senha"/></label>
   <div className="passkey-actions"><button type="button" className="btn outline" disabled={busy} onClick={()=>{setMode(null);setError("")}}>Cancelar</button><button type="submit" disabled={busy} className="btn lime">{busy?"Aguardando confirmação…":mode==="add"?"Continuar":"Remover chave"}</button></div>
  </form>}
  {error&&<p className="formerror" role="alert">{error}</p>}
  {notice&&<p className="club-success" role="status">{notice}</p>}
  <p className="passkey-foot">A senha continua funcionando. Por segurança, redefinir a senha remove as chaves cadastradas.</p>
 </section>
}
