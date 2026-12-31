"use client";
import {useEffect,useState,useRef,type FormEvent,type ReactNode} from "react";
import {UserRound,ShieldCheck,BookOpen,EyeOff,Eye,Pencil,IdCard,Phone,MapPin,HeartPulse,Wallet,RefreshCw,Save,ChevronRight,TriangleAlert,MessageCircle} from "lucide-react";
import {illustrationLabels,workoutProfile,type Student} from "@/lib/gym";
import {birthdayLabel,detailsSchema,states,type Registration,type Additional} from "@/lib/registration";
import {EditorScreen} from "./smart-ui";
import {PrivatePanel} from "./smart-form";
import {ContactForm} from "./gym-relationships";

type Props={
 student:Student;day:string;coaches:string[];view:"admin"|"teacher"|"portal"|"preview";
 changed?:()=>void;edit?:()=>void;link?:()=>void;account?:()=>void;plan?:()=>void
};
const date=(d?:string|null)=>!d?"":d.length===10?d.split("-").reverse().join("/"):new Date(d).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"});
const currency=(x?:number)=>x==null?"":x.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const phone=(n:string)=>n.replace(/^55(\d{2})(\d{4,5})(\d{4})$/,"55 ($1) $2-$3");

function Detail({label,children,wide=false}:{label:string;children?:ReactNode;wide?:boolean}){
 return <div className={wide?"rg-wide":""}><dt>{label}</dt><dd>{children||<span className="rg-blank">Não informado</span>}</dd></div>;
}
function Card({icon,title,children,action}:{icon:ReactNode;title:string;children:ReactNode;action?:ReactNode}){
 return <section className="rg-box"><div className="rg-title"><span>{icon}</span><h3>{title}</h3>{action}</div><dl>{children}</dl></section>;
}
function Edit({action,label="Editar"}:{action?:()=>void;label?:string}){
 return action?<button type="button" className="rg-edit" onClick={action}><Pencil/>{label}</button>:null;
}
type Section="code"|"zip"|"emergencyName";
function Complement({record,saved,start}:{record:Registration;start:Section;saved:(r:Registration)=>void}){
 const [error,warn]=useState(""),[saving,setSaving]=useState(false);
 const lock=useRef(false),form=useRef<HTMLFormElement>(null);
 useEffect(()=>{
  const frame=requestAnimationFrame(()=>{
   const field=form.current?.querySelector<HTMLInputElement>('input[name="'+start+'"]');
   field?.focus({preventScroll:true});
   field?.scrollIntoView({block:"center"});
  });
  return ()=>cancelAnimationFrame(frame);
 },[start]);
 const field=(name:keyof Additional,label:string,max:number,placeholder="",wide=false,type="text")=>
   <label className={wide?"rg-wide":""}>{label}<input type={type} name={name} defaultValue={record.details[name]} maxLength={max} placeholder={placeholder}/></label>;
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(lock.current)return;
  const data=detailsSchema.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
  if(!data.success){warn(data.error.issues[0].message);return}
  lock.current=true;setSaving(true);warn("");
  try{
   const r=await fetch("/api/registration",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({student:record.id,version:record.version,details:data.data})});
   const payload=await r.json();
   if(!r.ok){warn(payload.error||"Não foi possível salvar.");return}
   saved({...record,...payload});
  }catch{warn("Falha de conexão. Confira se os dados foram salvos antes de repetir.")}
  finally{lock.current=false;setSaving(false)}
 }
 return <form ref={form} onSubmit={submit} autoComplete="off" className="rg-form">
  <fieldset disabled={saving}>
   <legend>Matrícula</legend>
   {field("code","Nº de matrícula",32,"Ex. TC-034")}
   {field("since","Data de matrícula",10,"",false,"date")}
   <h3 className="rg-wide">Endereço</h3>
   {field("zip","CEP",9,"00000-000")}{field("district","Bairro",80)}
   {field("street","Logradouro",120,"",true)}
   {field("number","Número",15)}{field("extra","Complemento",80)}
   {field("city","Cidade",80)}<label>UF<select name="state" defaultValue={record.details.state}><option value="">Selecionar</option>{states.map(s=><option key={s}>{s}</option>)}</select></label>
   <h3 className="rg-wide">Contato de emergência</h3>
   {field("emergencyName","Nome",90,"",true)}{field("relation","Parentesco ou vínculo",45)}{field("emergencyPhone","Telefone com DDD",30,"",false,"tel")}
  </fieldset>
  <div className="rg-save">{error&&<p role="alert">{error}</p>}<button disabled={saving} className="btn lime"><Save size={17}/>{saving?"Salvando…":"Salvar dados"}</button></div>
 </form>;
}
export function RegistrationPanel(props:Props){
 const {student:s,day,view,edit,coaches,link,plan,account}=props;
 const staff=view==="admin"||view==="teacher",admin=view==="admin",privateView=view!=="teacher"&&!s.demo;
 const [record,set]=useState<Registration>(),[failed,fail]=useState(false),[serial,reload]=useState(0);
 const [hidden,hide]=useState(false),[message,say]=useState(""),[editor,open]=useState<Section|"contact">();
 useEffect(()=>{
  if(!privateView)return;
  const controller=new AbortController();
  async function load(){
   try{
    const result=await fetch("/api/registration?student="+encodeURIComponent(s.id)+(view==="preview"?"&portal=1":""),{cache:"no-store",signal:controller.signal});
    if(!result.ok)throw Error();
    const r:Registration=await result.json();
    if(r.id!==s.id)throw Error();
    if(!controller.signal.aborted){set(r);fail(false)}
   }catch{if(!controller.signal.aborted){set(undefined);fail(true)}}
  }
  void load();return()=>controller.abort();
 },[privateView,s.id,serial,view]);
 const r=privateView&&record?.id===s.id?record:undefined;
 const c=r?.contact,extra=r?.details,sub=r?.subscription,m=s.membership;
 const status=(st?:string,due?:string|null)=>st==="Ativo"&&due&&due<day?"Vencido":st;
 const more=(start:Section)=>admin&&extra?()=>open(start):undefined;
 const visible=!hidden&&view!=="teacher";
 const active=r?.accounts.filter(a=>a.enabled&&a.registered).length;
 function refresh(){set(undefined);fail(false);say("");reload(x=>x+1)}
 return <div className="rg" aria-label="Dados cadastrais">
  <div className="rg-top">
   <div><h3>{staff?"Dados cadastrais":s.name}</h3><small>{extra?.code?"Matrícula "+extra.code+" · ":""}{s.unit||"Unidade não informada"}</small></div>
   <div className="rg-actions">
    {privateView&&<button type="button" aria-pressed={hidden} onClick={()=>hide(!hidden)}>{hidden?<Eye/>:<EyeOff/>}{hidden?"Mostrar dados":"Modo discreto"}</button>}
    {admin&&visible&&<Edit action={edit} label="Editar aluno"/>}
   </div>
  </div>
  {privateView&&!r&&<div className="rg-info" role="status">{failed?<><TriangleAlert/>Dados complementares indisponíveis.<button type="button" onClick={refresh}>Tentar de novo</button></>:"Consultando cadastro…"}</div>}
  {message&&<p className="rg-info" role="status">{message}</p>}
  {hidden&&<p className="rg-info"><EyeOff/>Contato, endereço, acesso, valores e observações estão ocultos nesta aba.</p>}
  {privateView&&!hidden&&<PrivatePanel key={s.id} id={s.id} view={view} rev={(r?.version||0)*100000+(c?.version||0)} onSaved={()=>{refresh();props.changed?.()}}/>}
  <div className="rg-grid">
   <Card icon={<UserRound/>} title="Identificação" action={visible&&<Edit action={more("code")} label="Matrícula"/>}>
    <Detail label="Nome completo" wide>{s.name}</Detail>
    <Detail label="Unidade">{s.unit}</Detail>
    <Detail label="Ilustrações do treino">{illustrationLabels[workoutProfile(s.illustrationProfile)]}</Detail>
    {extra&&<><Detail label="Matrícula">{extra.code}</Detail><Detail label="Matriculado em">{date(extra.since)}</Detail></>}
    {c&&visible&&<Detail label="Nascimento" wide>{birthdayLabel(c,day)}</Detail>}
   </Card>
   <Card icon={<BookOpen/>} title="Acompanhamento" action={admin&&<Edit action={link} label="Professores"/>}>
    <Detail label="Professores responsáveis" wide>{coaches.join(" · ")||"Sem vínculo ativo"}</Detail>
    {staff&&s.instructor&&<Detail label="Referência anterior" wide>{s.instructor}</Detail>}
    <Detail label="Objetivo" wide>{s.goal}</Detail>
    <Detail label="Andamento">{s.goalStatus||(s.goal?"Em andamento":"")}</Detail><Detail label="Prazo">{date(s.goalDate)}</Detail>
    {staff&&!hidden&&<Detail label="Observações do cadastro" wide>{s.notes}</Detail>}
   </Card>
   {r&&visible&&c&&extra&&<>
    <Card icon={<MessageCircle/>} title="Contato" action={view!=="preview"&&<Edit action={()=>open("contact")} label={admin?"Contato":"Preferências"}/>}>
     <Detail label="WhatsApp" wide>{c.phone?"+"+phone(c.phone):""}</Detail>
     <Detail label="WhatsApp · aniversário">{c.birthdayAllowed?"Autorizado":"Não autorizado"}</Detail>
     <Detail label="WhatsApp · renovação">{c.renewalAllowed?"Autorizado":"Não autorizado"}</Detail>
     {c.updatedAt&&<Detail label="Preferências atualizadas em" wide>{date(c.updatedAt)}</Detail>}
    </Card>
    <Card icon={<ShieldCheck/>} title="Acesso ao portal" action={account&&<button type="button" onClick={account}>{admin?"Gerenciar":"Segurança"}<ChevronRight/></button>}>
     {r.accounts.length?r.accounts.map(a=><Detail key={a.email} wide label={"E-mail · "+(!a.enabled?"Acesso desativado":a.registered?"Acesso ativo":"Cadastro pendente")}>{a.email}</Detail>):<Detail label="E-mail do portal" wide>Sem conta vinculada</Detail>}
     <Detail label="Situação" wide>{active?"Conta ativa":"Sem acesso ativo"}</Detail>
    </Card>
    <Card icon={<MapPin/>} title="Endereço" action={<Edit action={more("zip")}/>}>
     <Detail label="Logradouro e número" wide>{[extra.street,extra.number].filter(Boolean).join(", ")}</Detail>
     <Detail label="Complemento">{extra.extra}</Detail><Detail label="Bairro">{extra.district}</Detail>
     <Detail label="Cidade e UF">{[extra.city,extra.state].filter(Boolean).join(" / ")}</Detail><Detail label="CEP">{extra.zip}</Detail>
    </Card>
    <Card icon={<HeartPulse/>} title="Emergência" action={<Edit action={more("emergencyName")}/>}>
     <Detail label="Nome" wide>{extra.emergencyName}</Detail>
     <Detail label="Vínculo">{extra.relation}</Detail>
     <Detail label="Telefone">{extra.emergencyPhone&&<a href={"tel:"+extra.emergencyPhone.replace(/[^+\d]/g,"")}><Phone/>{extra.emergencyPhone}</a>}</Detail>
    </Card>
   </>}
   {visible&&<Card icon={<Wallet/>} title="Plano do cadastro" action={plan&&<button type="button" onClick={plan}>Ver plano<ChevronRight/></button>}>
    <Detail label="Plano">{m?.plan}</Detail><Detail label="Situação">{status(m?.status,m?.due)||"Sem plano"}</Detail>
    <Detail label="Valor mensal">{currency(m?.fee)}</Detail><Detail label="Vencimento">{date(m?.due)}</Detail>
   </Card>}
   {visible&&sub&&<Card icon={<IdCard/>} title="Assinatura do clube">
    <Detail label={sub.vip?"Plano VIP":"Plano"}>{sub.name}</Detail><Detail label="Situação">{status(sub.status,sub.due)}</Detail>
    <Detail label={sub.period||"Valor contratado"}>{currency(sub.price)}</Detail><Detail label="Vencimento">{date(sub.due)}</Detail>
   </Card>}
   {visible&&admin&&r?.source&&<Card icon={<BookOpen/>} title="Origem da matrícula">
    <Detail label="Canal">{r.source.channel}</Detail><Detail label="Ativação">{date(r.source.activatedAt)}</Detail>
    <Detail label="E-mail inicial">{r.source.email}</Detail><Detail label="Telefone inicial">{r.source.phone}</Detail>
   </Card>}
  </div>
  {visible&&sub&&m&&(m.plan.trim()!==sub.name||m.due!==sub.due||m.status!==sub.status||m.fee!==sub.price)&&<p className="rg-info"><TriangleAlert/>O cadastro e a assinatura têm dados diferentes. {admin?"Confira o plano, os valores, a situação e os vencimentos no Clube VIP.":"Consulte a recepção para conferir o plano."}</p>}
  {r&&<div className="rg-bottom"><small>{view==="portal"?"Para corrigir sua matrícula, endereço ou contato de emergência, procure a recepção.":r.updatedAt?"Dados complementares atualizados em "+date(r.updatedAt):"Campos complementares opcionais"}</small>
   <button type="button" onClick={refresh}><RefreshCw/>Atualizar complementos</button></div>}
  {editor&&r&&<EditorScreen title={editor!=="contact"?"Dados complementares":"Contato e autorizações"} subtitle={s.name} onClose={()=>open(undefined)}>
   {editor!=="contact"&&admin?<Complement start={editor} record={r} saved={data=>{set(data);open(undefined);say("Dados complementares salvos.")}}/>:
    <div className="modalbody"><ContactForm contact={r.contact} studentId={s.id} student={!admin} readOnly={view==="preview"} onSaved={contact=>{set({...r,contact});open(undefined);say("Preferências de contato salvas.")}}/></div>}
  </EditorScreen>}
 </div>;
}
