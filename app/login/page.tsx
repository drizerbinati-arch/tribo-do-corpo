"use client";
import {useEffect,useState,type FormEvent} from "react";
import {ArrowRight,Eye,EyeOff,LockKeyhole,Mail,ScanLine,Fingerprint} from "lucide-react";
import {Brand} from "@/components/brand";
import {loginWithPasskey,passkeySupported,passkeyError} from "@/components/passkeys";
import {cardCodePattern,cardPath} from "@/lib/student-card";

function PasswordField({confirm=false,activation=false}:{confirm?:boolean;activation?:boolean}){
 const [show,setShow]=useState(false),[caps,setCaps]=useState(false);
 const label=confirm?"Confirmar senha":activation?"Criar senha":"Senha";
 const id=confirm?"confirm":"password";
 return <div className="access-field"><label htmlFor={id}>{label}</label>
  <div><LockKeyhole size={18}/>
   <input id={id} required type={show?"text":"password"} name={id} autoComplete={activation?"new-password":"current-password"}
    minLength={activation?12:1} maxLength={128} placeholder={activation?"De 12 a 128 caracteres":"Digite sua senha"}
    onKeyUp={e=>setCaps(e.getModifierState("CapsLock"))} onBlur={()=>setCaps(false)}/>
   <button type="button" aria-label={(show?"Ocultar ":"Mostrar ")+(confirm?"confirmação":"senha")} aria-pressed={show} onClick={()=>setShow(v=>!v)}>
    {show?<EyeOff size={19}/>:<Eye size={19}/>}
   </button>
  </div>
  {caps&&<small role="status">Caps Lock está ativado.</small>}
 </div>;
}

export default function Login(){
 const [retry,setRetry]=useState<{until:number;email:string}|null>(null);
 const [seconds,setSeconds]=useState(0);
 useEffect(()=>{
   if(!retry)return;
   function tick(){
     const left=Math.max(0,Math.ceil((retry!.until-Date.now())/1000));
     setSeconds(left);
     if(left===0){setRetry(null);setError("")}
   }
   const timer=window.setInterval(tick,1000);
   document.addEventListener("visibilitychange",tick);
   return()=>{clearInterval(timer);document.removeEventListener("visibilitychange",tick)};
 },[retry]);
 const [token,setToken]=useState(""),[staff,setStaff]=useState(false),[card,setCard]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const [biometric,setBiometric]=useState(false),[passkeyBusy,setPasskeyBusy]=useState(false);
 useEffect(()=>{
   setBiometric(passkeySupported());
   const u=new URL(location.href),s=u.searchParams.get("staff")||"",t=s||u.searchParams.get("invite")||"",qr=u.searchParams.get("ficha")||"";
   if(t){setStaff(!!s);setToken(t);history.replaceState(null,"",u.pathname)}
   if(!t&&cardCodePattern.test(qr))setCard(qr);
 },[]);
 function redirect(role:string){
    let dest="";
    try{dest=sessionStorage.getItem("tribo-return")||"";sessionStorage.removeItem("tribo-return")}catch{}
    const machine=new URL(location.href).searchParams.get("machine");
    if(machine&&machine.length<=160)dest="/aluno?machine="+encodeURIComponent(machine);
    location.replace(role==="admin"||role==="teacher"?(card?cardPath(card):"/"):dest.startsWith("/aluno?")?dest:"/aluno");
 }
 async function enterPasskey(){
  if(busy||passkeyBusy||token)return;
  setPasskeyBusy(true);setError("");
  try{const d=await loginWithPasskey();redirect(d.role)}catch(e){setError(passkeyError(e));setPasskeyBusy(false)}
 }
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(busy||passkeyBusy||seconds>0)return;
  setBusy(true);setError("");
  try{
    const f=new FormData(e.currentTarget);
    const password=f.get("password");
    if(token&&password!==f.get("confirm"))throw Error("As duas senhas precisam ser iguais.");
    const r=await fetch("/api/auth",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(
      token?{action:staff?"activateStaff":"activate",token,password}:{action:"login",email:String(f.get("email")).trim(),password}
    )});
    const d=await r.json();
    if(!token&&r.status===429){
      const wait=Number(r.headers.get("Retry-After"));
      if(Number.isInteger(wait)&&wait>0){
        setSeconds(wait);
        setRetry({until:Date.now()+wait*1000,email:String(f.get("email")).trim().toLowerCase()});
      }
    }
    if(!r.ok)throw Error(d.error||"Não foi possível entrar.");
    redirect(d.role);
  }catch(e){
    setError(e instanceof TypeError||e instanceof SyntaxError?"Não foi possível conectar. Verifique a internet e tente novamente.":(e as Error).message);
    setBusy(false);
  }
 }
 return <main className="access">
  <div className="access-visual"><Brand/><div aria-hidden="true">TREINO.<br/>FOCO.<br/><em>EVOLUÇÃO.</em></div></div>
  <section className="access-panel">
   <div className="access-inner">
    <div className="access-mobile"><Brand/></div>
    {card&&<ScanLine size={30}/>}
    <h1>{token?"Ativar meu acesso":card?"Abrir ficha do aluno":"Boas-vindas à Tribo"}</h1>
    <p>{token?"Crie uma senha pessoal para ativar sua conta.":card?"Entre com uma conta autorizada da equipe para acessar a ficha.":"Entre com o e-mail cadastrado na academia."}</p>
    <form onSubmit={submit}>
      {!token&&<div className="access-field"><label htmlFor="email">E-mail</label><div><Mail size={18}/><input id="email" type="email" required maxLength={254} onChange={e=>{
        if(retry&&e.target.value.trim().toLowerCase()!==retry.email){setRetry(null);setSeconds(0);setError("")}
      }} autoComplete="username" autoCapitalize="none" placeholder="seu@email.com" name="email"/></div></div>}
      <PasswordField activation={!!token}/>
      {token&&<PasswordField activation confirm/>}
      {error&&<p className="formerror" role="alert">{error}</p>}
      <button className="btn lime" disabled={busy||passkeyBusy||seconds>0}>{busy?"Aguarde…":seconds>0?"Tente em "+Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0"):token?"Ativar conta":"Entrar"}<ArrowRight size={19}/></button>
    </form>
    {!token&&biometric&&<div className="access-passkey"><div className="access-passkey-divider"><span/> ou entre sem senha <span/></div><button type="button" className="access-biometric" disabled={busy||passkeyBusy} onClick={()=>void enterPasskey()}><Fingerprint size={24}/><span>{passkeyBusy?"Confirme no dispositivo…":"Entrar com digital ou Face ID"}<small>Use uma chave de acesso já cadastrada</small></span><ArrowRight size={18}/></button></div>}
    {card&&<a href="/aluno">Voltar ao portal do aluno</a>}
    <div className="access-help"><strong>Precisa de ajuda para entrar?</strong><p>Para o primeiro acesso ou para trocar uma senha esquecida, peça um novo convite à recepção.</p></div>
   </div>
  </section>
 </main>;
}
