"use client";
import {useOverlayBack} from "./smart-ui";
import {VisualOptions} from "./visual-options";
import {useEffect,useRef,useState} from "react";
import {Handshake,BrainCircuit,ChartPie,Flame,Wrench,MonitorPlay,MapPinned,LayoutGrid,ChevronDown,ChevronRight,FileText,ShoppingBag,CalendarDays,ShieldCheck,MapPin,Gift,Award,Activity,DoorOpen,Receipt,ArrowUpRight,CalendarCheck,ClipboardCheck,ClipboardList,Crown,Dumbbell,House,LayoutDashboard,MessageCircle,Plus,ScanLine,Search,Settings2,Shield,UserRound,Users,Wallet,X,ChartNoAxesCombined,type LucideIcon} from "lucide-react";
import type {Student} from "@/lib/gym";
import type {User} from "@/lib/portable-auth";
import {areas,canOpen,initials,matchesSearch,type Page} from "@/lib/workspace";
import {Brand} from "./brand";
import {Logout} from "./logout";
import {MobileNav} from "./mobile-nav";

const icons:Record<Page,LucideIcon>={
  Recepção:ClipboardCheck,
  "Mapa de calor":Flame,"Manutenção":Wrench,"Tribo TV":MonitorPlay,
  "Tribo Connect":Handshake,"Tribo Sign":FileText,"Tribo Insights":ChartNoAxesCombined,"Tribo Store":ShoppingBag,"Tribo Classes":CalendarDays,"Tribo Coach AI":BrainCircuit,"Tribo Safe":ShieldCheck,"Tribo Multi":MapPin,
  Monitor:Activity,Hoje:House,Painel:LayoutDashboard,Alunos:Users,Agenda:CalendarCheck,Frequência:ClipboardCheck,"Tribo Access":DoorOpen,"Tribo Pay":Receipt,Avaliações:ClipboardList,Treinos:Dumbbell,
  "Tribo Evolution":Award,"Tribo Rewards":Gift,"Mapa da academia":MapPinned,Aparelhos:Settings2,Gestão:ChartPie,Financeiro:Wallet,Relacionamento:MessageCircle,"Clube VIP":Crown,Equipe:Shield,Perfil:UserRound,
};
const details:Record<Page,string>={
  Recepção:"Matrículas por QR, solicitações e pendências",
  "Mapa de calor":"Uso por horário e aparelho","Manutenção":"Revisões, defeitos, custos e fornecedores","Tribo TV":"Avisos, aulas, ranking e pareamento",
  "Tribo Connect":"CRM e matrículas","Tribo Sign":"Documentos e aceites","Tribo Insights":"Indicadores e análises","Tribo Store":"Produtos, vendas e estoque","Tribo Classes":"Aulas, reservas e presença","Tribo Coach AI":"Assistente de fichas","Tribo Safe":"Backups e auditoria","Tribo Multi":"Unidades e vínculos",
  Monitor:"Relatos e acompanhamento de treinos",Hoje:"Resumo do dia",Painel:"Objetivos, treino e evolução",Alunos:"Cadastros e professores",Agenda:"Atendimentos e reavaliações",
  Frequência:"Check-in e presença","Tribo Access":"Recepção, QR de entrada e leitores","Tribo Pay":"Cobranças Pix e conciliação",Avaliações:"Medidas, relatórios e fotos",Treinos:"Fichas e exercícios","Mapa da academia":"Planta, medidas e equipamentos",Aparelhos:"Ocupação, QR e manutenção","Tribo Evolution":"Níveis técnicos, conquistas e promoções",
  Gestão:"Indicadores e mensalidades",Financeiro:"Recebimentos e despesas",Relacionamento:"Aniversários, renovações e WhatsApp",
  "Tribo Rewards":"Carteiras, catálogo e resgates","Clube VIP":"Planos, ranking e benefícios",Equipe:"Contas e permissões",Perfil:"Dados pessoais e senha"
};
const label=(p:Page)=>p==="Monitor"?"Monitor de treinos":p==="Painel"?"Ficha do aluno":p==="Perfil"?"Meu perfil":p;
type Mode="all"|"student"|"modules"|null;
type Props={page:Page;profile:User|null;students:Student[];student?:Student;go:(p:Page)=>void;select:(s:Student)=>void;scan:()=>void;add:()=>void;mode:Mode;search:(m:Mode)=>void};
export function WorkspaceNav(props:Props){
  const {page,profile,go,scan,mode,search}=props;
  useOverlayBack(!!mode,()=>search(null));
  const groups=areas.map(([name,pages])=>({name,items:pages.filter(p=>canOpen(p,profile))})).filter(g=>g.items.length);
  const items=groups.flatMap(g=>g.items.map(key=>({key,label:label(key),icon:icons[key],description:details[key],group:g.name})));
  const activeGroup=groups.find(g=>g.items.includes(page))?.name;
  const [expanded,setExpanded]=useState<string[]>([activeGroup||"Rotina"]);
  const [lastGroup,rememberGroup]=useState(activeGroup);
  if(lastGroup!==activeGroup){
    rememberGroup(activeGroup);
    if(activeGroup&&!expanded.includes(activeGroup))setExpanded([activeGroup]);
  }
  const activePage=items.find(i=>i.key===page);
  useEffect(()=>{
    function shortcut(e:KeyboardEvent){
      if(!profile||e.defaultPrevented||!(e.ctrlKey||e.metaKey)||e.key.toLowerCase()!=="k"||document.querySelector("dialog[open],.sc-screen"))return;
      e.preventDefault();search("all");
    }
    window.addEventListener("keydown",shortcut);
    return()=>window.removeEventListener("keydown",shortcut);
  },[profile,search]);
  return <>
    <a className="skip-main" href="#conteudo">Ir ao conteúdo</a>
    <aside className="ws-sidebar">
      <button className="ws-logo" aria-label="Tribo do Corpo, início" onClick={()=>go("Hoje")}><Brand/></button>
      {profile&&<button className="ws-module-launch" aria-haspopup="dialog" onClick={()=>search("modules")}><LayoutGrid size={19}/> Todos os módulos <ChevronRight size={16}/></button>}
      <nav aria-label="Navegação principal">{groups.filter(g=>g.name!=="Conta").map((g,i)=>{
        const visible=expanded.includes(g.name);
        const id="ws-group-"+i;
        return <div key={g.name}><button className={"ws-group-toggle "+(g.name===activeGroup?"group-current":"")} aria-expanded={visible} aria-controls={id} onClick={()=>setExpanded(old=>old.includes(g.name)?old.filter(n=>n!==g.name):[...old,g.name])}>{g.name}<ChevronDown size={15}/></button><div id={id} className="ws-group-items" hidden={!visible}>{g.items.map(p=>{const Icon=icons[p];return <button key={p} data-area={g.name} aria-current={page===p?"page":undefined} onClick={()=>go(p)}><Icon size={19}/>{label(p)}</button>})}</div></div>
      })}</nav>
      {profile&&<button className="ws-profile" aria-current={page==="Perfil"?"page":undefined} aria-label="Meu perfil" onClick={()=>go("Perfil")}>
        <span className="avatar">{initials(profile.name)}</span><span><strong>{profile.name}</strong><small>{profile.role==="admin"?"Administrador":"Professor"}</small></span><ArrowUpRight size={16}/>
      </button>}
    </aside>
    <header className="ws-tools"><div>
      <button className="ws-mobile-brand" aria-label="Tribo do Corpo, início" onClick={()=>go("Hoje")}><Brand compact/></button>
      <div className="ws-location"><small>{activeGroup}</small><strong>{activePage?.label||"Academia"}</strong></div>
      <button className="ws-search" aria-label="Buscar aluno ou página" aria-haspopup="dialog" onClick={()=>search("all")} disabled={!profile}>
        <Search size={19}/><span>Buscar aluno ou página</span><kbd>Ctrl K</kbd>
      </button>
      <button className="ws-scan" aria-label="Ler QR do aluno" onClick={scan} disabled={!profile}><ScanLine size={20}/><span>Ler QR</span></button>
      <button className="ws-mobile-profile" onClick={()=>go("Perfil")} aria-label="Meu perfil">{profile?initials(profile.name):<UserRound size={17}/>}</button>
      <VisualOptions/>
      <Logout/>
    </div></header>
    {profile&&<MobileNav<Page> items={items} primary={["Hoje","Alunos","Agenda","Treinos"]} current={page} onSelect={go} actions={[{label:"Ler QR de aluno",icon:ScanLine,onClick:scan}]}/>}
    {mode==="modules"&&profile?<ModuleDirectory groups={groups} current={page} go={go} close={()=>search(null)}/>:mode&&profile&&<QuickSearch {...props} profile={profile} pages={items.map(i=>i.key)}/>}
  </>;
}
type Choice={key:string;title:string;hint:string;icon:LucideIcon;run:()=>void;initials?:string};
function QuickSearch({mode,search,students,student,select,pages,go,scan,add,profile}:Props&{pages:Page[];profile:User}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [query,setQuery]=useState(""),[index,setIndex]=useState(0);
  const only=mode==="student",q=query.trim();
  const people=students.filter(s=>matchesSearch(s.name+" "+(s.unit||""),q))
    .sort((a,b)=>Number(a.demo)-Number(b.demo)||Number(b.id===student?.id)-Number(a.id===student?.id));
  const result:Choice[]=people.slice(0,q||only?50:4).map(s=>({
    key:"student-"+s.id,title:s.name,initials:initials(s.name),icon:Users,run:()=>select(s),
    hint:[s.demo?"Demonstração":s.unit,s.id===student?.id?"Selecionado":only?"Selecionar aluno":"Abrir ficha"].filter(Boolean).join(" · ")
  }));
  if(!only){
    const actions:Choice[]=[
      {key:"qr",title:"Ler QR do aluno",hint:"Abrir ficha",icon:ScanLine,run:scan},
      ...(profile.role==="admin"?[{key:"new",title:"Novo aluno",hint:"Cadastrar aluno",icon:Plus,run:add}]:[]),
      ...pages.map(p=>({key:p,title:label(p),hint:details[p],icon:icons[p],run:()=>go(p)}))
    ];
    result.push(...actions.filter(a=>matchesSearch(a.title+" "+a.hint+" "+a.key,q)));
  }
  const active=Math.min(index,result.length-1),close=()=>search(null);
  function choose(item:Choice){dialog.current?.close();close();item.run()}
  useEffect(()=>{const el=dialog.current;el?.showModal();el?.querySelector("input")?.focus();return()=>el?.close()},[]);
  useEffect(()=>{dialog.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({block:"nearest"})},[active,query]);
  return <dialog ref={dialog} className="ws-finder" aria-label={only?"Selecionar aluno":"Busca rápida"} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===e.currentTarget)close()}}>
    <div className="finder-box">
      <div className="finder-field"><Search size={21}/>
        <input value={query} autoComplete="off" placeholder={only?"Nome do aluno ou unidade":"Buscar aluno, página ou ação"}
          role="combobox" aria-label="Busca rápida" aria-autocomplete="list" aria-expanded="true" aria-controls="ws-options" aria-activedescendant={active>=0?"ws-result-"+active:undefined}
          onChange={e=>{setQuery(e.target.value);setIndex(0)}}
          onKeyDown={e=>{
            if(!result.length||e.nativeEvent.isComposing)return;
            if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();setIndex((active+(e.key==="ArrowDown"?1:-1)+result.length)%result.length)}
            if(e.key==="Enter"){e.preventDefault();choose(result[active])}
          }}/>
        <button className="iconbtn" onClick={close} aria-label="Fechar busca"><X size={20}/></button>
      </div>
      <div role="listbox" id="ws-options" aria-label="Resultados">
        {result.map((o,i)=><button key={o.key} id={"ws-result-"+i} role="option" tabIndex={-1} aria-selected={i===active} onClick={()=>choose(o)}>
          {o.initials?<span className="avatar">{o.initials}</span>:<span className="finder-ico"><o.icon size={18}/></span>}
          <span><strong>{o.title}</strong><small>{o.hint}</small></span><ArrowUpRight size={17}/>
        </button>)}
      </div>
      {!result.length&&<p className="empty" role="status">Nenhum resultado. Tente outro nome.</p>}
      <div className="finder-foot">{people.length>50&&(q||only)?"Digite mais letras para refinar a busca.":only?"Escolha um aluno para continuar nesta página.":"Use ↑ ↓ para navegar e Enter para abrir."}</div>
    </div>
  </dialog>;
}

function ModuleDirectory({groups,current,go,close}:{groups:{name:string;items:Page[]}[];current:Page;go:(p:Page)=>void;close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null),[query,setQuery]=useState("");
 useEffect(()=>{const d=ref.current;d?.showModal();return()=>d?.close()},[]);
 const matches=groups.map(g=>({...g,items:g.items.filter(p=>matchesSearch(label(p)+" "+details[p]+" "+g.name,query))})).filter(g=>g.items.length);
 return <dialog ref={ref} className="module-directory" aria-label="Todos os módulos" onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}}}><header><div><h2>Todos os módulos</h2><p>Encontre a área que precisa.</p></div><button className="iconbtn" aria-label="Fechar módulos" onClick={close}><X size={22}/></button></header><label className="module-search"><Search size={20}/><input type="search" placeholder="Buscar função ou módulo" aria-label="Buscar módulo" value={query} onChange={e=>setQuery(e.target.value)}/></label><div className="module-directory-body">{matches.map(g=><section key={g.name}><h3>{g.name}</h3><div>{g.items.map(p=>{const Icon=icons[p];return <button key={p} data-area={g.name} aria-current={current===p?"page":undefined} onClick={()=>{close();go(p)}}><span className="module-icon"><Icon size={21}/></span><span><strong>{label(p)}</strong><small>{details[p]}</small></span><ChevronRight size={17}/></button>})}</div></section>)}{!matches.length&&<div className="empty">Nenhum módulo encontrado.</div>}</div></dialog>
}
