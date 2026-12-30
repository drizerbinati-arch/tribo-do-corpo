"use client";
import {useState} from "react";
import {Users, GraduationCap, ArrowLeft, ArrowRight, CalendarDays, CalendarClock, Check, ChevronRight, Dumbbell, Search, Star, Activity, Ruler, X} from "lucide-react";
import {teachers} from "./people";
import {shift} from "../../lib/gym";

const colors=["#ffded4","#cee2ff","#d5f1e7","#ffedbd","#f1defd","#d9e8fc","#f9e4c2","#e1e0ff","#ffd8de","#bedfdc","#fcd1d8","#baddf8","#d5f4e3"];
const skin=["#c5815b","#935539","#f2b38b","#e3a67c","#87472d","#c07d56","#f7bd95","#935439","#dc926c","#ebb08a","#ae643e","#df9368","#edac85"];
const hair=["#41262a","#331f27","#653426","#211f2e","#261d29","#342830","#a3462f","#231d27","#41232a","#595158","#261f2c","#402525","#552935"];
const shirt=["#c9354a","#284787","#167161","#604935","#755483","#354875","#91322d","#433796","#bf3b48","#246567","#212e43","#1f344b","#192c3f"];
export function Face({n}){
 const style=[0,1,2,3,4,5,2,1,0,5,4,3,0][n];
 return <svg className="tr-face" aria-hidden="true" viewBox="0 0 64 64">
  <rect width="64" height="64" fill={colors[n]}/>
  {style===0&&<><circle cx="34" cy="12" r="10" fill={hair[n]}/><path d="M40 20Q64 14 54 52L41 47Z" fill={hair[n]}/></>}
  {style===2&&<path fill={hair[n]} d="M11 51Q11 15 19 12Q34 1 47 14Q51 19 54 53Z"/>}
  {style===4&&[15,28,40,49].map((x,i)=><circle key={x} cx={x} cy={[27,18,19,31][i]} r="12" fill={hair[n]}/>)}
  <path d="M6 68Q7 49 27 47H37Q57 49 58 68Z" fill={shirt[n]}/>
  <path d="M26 39H38V49Q32 57 26 49Z" fill={skin[n]}/><path d="M26 41H38V45Q30 49 26 44" opacity=".12"/>
  <g fill={skin[n]}><circle cx="18" cy="31" r="4"/><circle cx="46" cy="31" r="4"/><rect x="18" y="13" width="28" height="32" rx="14"/></g>
  <path fill={hair[n]} d={["M16 30Q9 8 31 9Q53 7 48 31L41 23L32 17Q25 25 18 26Z","M16 29Q11 9 25 10Q35 3 44 12Q52 14 47 31L42 21Q30 25 21 20Z","M15 29Q13 7 33 9Q51 8 47 28Q41 19 38 16Q31 25 15 29","M17 31Q5 13 22 11Q31 2 48 9Q47 13 45 15Q52 20 46 30L42 20L21 22Z","M15 29Q9 12 32 12Q51 11 47 29Q41 27 39 19Q28 25 18 24Z","M17 30Q13 10 33 10Q51 10 47 31L42 20L23 19Z"][style]}/>
  {[1,3].includes(style)&&<path d="M18 30Q24 46 33 40Q44 41 46 29Q46 46 32 46Q19 46 18 30" fill={hair[n]}/>}
  <g fill="#281e2b"><circle cx="26" cy="30" r="1.45"/><circle cx="38" cy="30" r="1.45"/></g>
  <path d="M28.5 36.4Q32 39.5 35.5 36.4" fill="none" stroke="#542529" strokeWidth="1.5" strokeLinecap="round"/>
  {[2,5,9,10].includes(n)&&<g fill="none" stroke="#2c263a" strokeWidth="1.6"><circle cx="25" cy="30" r="5"/><circle cx="39" cy="30" r="5"/><path d="M30 29.5H34"/></g>}
  {n>=10&&<path d="M15 53L19 51L31 65H26ZM45 51L49 53L38 65H33Z" fill="#e24456"/>}
 </svg>
}
const fmt=n=>n.toLocaleString("pt-BR",{maximumFractionDigits:1});
const date=d=>d.split("-").reverse().slice(0,2).join("/");
const nice=(d,today)=>d===today?"Hoje":d===shift(today,1)?"Amanhã":date(d);
const norm=q=>q.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const coach=p=>teachers.find(t=>t.id===p.teacher);
const completed=p=>p.session.items.every(x=>x.done);
const dueSoon=(p,day)=>p.expires<=shift(day,3);
function tag(p){
 if(p.resolved)return p.resolved;
 if(p.finished&&completed(p))return p.caseName;
 if(completed(p))return "Treino concluído";
 const help=p.requests.find(r=>r.kind==="help");
 if(help)return {pending:"Pedido de ajuda",taken:"Em atendimento",done:"Atendido"}[help.state];
 if(p.ticket==="help")return "Em treino";
 if(p.ticket==="share")return p.occupied?(p.requests.some(r=>r.state==="accepted")?"Troca combinada":"Revezamento"):"Aparelho liberado";
 return p.started?"Em treino":p.finished?"Ficha reiniciada":p.caseName;
}
function Measurements({p,patch,day,editing,edit}){
 const last=p.measurements.at(-1),first=p.measurements[0],changes=p.measurements.length>1;
 function save(event){
  event.preventDefault();
  const form=new FormData(event.currentTarget);
  const entry=Object.fromEntries(["kg","waist","arm"].map(key=>[key,Number(form.get(key))]));
  patch({measurements:[...p.measurements.filter(r=>r.date!==day),{...entry,date:day}],resolved:"Avaliação feita",reviewed:true});
  edit(false);
 }
 return <div className="tr-card tr-metrics">
  <h3><Ruler/>Avaliação física <small>{p.height} cm</small></h3>
  {editing?<form onSubmit={save}>
   <span>Medidas de hoje</span>
   {["kg","waist","arm"].map((key,i)=><label key={key}>{["Peso (kg)","Cintura (cm)","Braço (cm)"][i]}<input required name={key} type="number" step=".1" min="1" max="500" defaultValue={last[key]} inputMode="decimal"/></label>)}
   <div><button className="tr-primary">Salvar</button> <button className="tr-link" type="button" onClick={()=>edit(false)}>Cancelar</button></div>
  </form>:<>
  <table><thead><tr><th>Data</th><th>Peso</th><th>Cintura</th><th>Braço</th></tr></thead>
  <tbody>{p.measurements.map(m=><tr key={m.date}><td>{date(m.date)}</td><td>{fmt(m.kg)} kg</td><td>{fmt(m.waist)} cm</td><td>{fmt(m.arm)} cm</td></tr>)}</tbody></table>
  <p className="tr-delta">{changes?["kg","waist","arm"].map((key,i)=>{
   const val=last[key]-first[key];return <span key={key}>{["Peso","Cintura","Braço"][i]} <b>{val>0?"+":""}{fmt(val)} {i?"cm":"kg"}</b></span>
  }):"Primeira avaliação registrada"}</p>
  <button className="tr-link" onClick={()=>edit(true)}>{last.date===day?"Editar avaliação de hoje":"Nova avaliação"}<ArrowRight/></button></>}
 </div>
}
function Hero({person,children,label}){
 return <div className="tr-hero"><Face n={person.face}/><div><span>{label}</span><h2>{person.name}</h2><p>{children}</p></div>
 <svg className="tr-bar" viewBox="0 0 180 120" fill="none" aria-hidden="true"><g transform="rotate(-30 95 60)" stroke="currentColor" strokeWidth="4"><rect x="13" y="54" width="154" height="12" rx="3"/>{[21,37,127,143].map((x,i)=><rect key={i} x={x} y={i===0||i===3?33:20} width="16" height={i===0||i===3?54:80} rx="5" fill="#212a3d"/>)}</g></svg>
 </div>
}
function Profile({p,patch,day,tab,chooseTeacher,profile,selectExercise}){
 const [editing,edit]=useState(false),instructor=coach(p),status=tag(p),expired=p.expires<day;
 const needsPlan=dueSoon(p,day),done=p.session.items.filter(x=>x.done).length;
 const last=p.started?day:p.history[0]?.date;
 function action(){
  if(needsPlan){
   const months=p.plan==="Mensal"?1:3;
   const start=expired?day:p.expires,first=new Date(start.slice(0,7)+"-01T12:00Z");
   first.setUTCMonth(first.getUTCMonth()+months+1,0);
   first.setUTCDate(Math.min(first.getUTCDate(),Number(start.slice(-2))));
   patch({expires:first.toISOString().slice(0,10),resolved:expired?"Plano reativado":"Plano renovado"});return;
  }
  if(p.section==="measure"&&!p.reviewed){edit(true);requestAnimationFrame(()=>document.querySelector(".tr-metrics input")?.focus());return}
  tab(p.resolved?"Treino":p.section);
 }
 const actionTitle=p.resolved?"Abrir treino":p.section==="Live"&&status!==p.caseName?"Voltar ao Live":p.action;
 const story=p.resolved?(p.reviewed?"As medidas de hoje já aparecem na avaliação física.":"O plano foi atualizado e o treino está liberado.") :
  p.ticket==="help"&&status!==p.caseName?"Confira o atendimento e o andamento das séries no Live.":
  p.ticket==="share"&&status!==p.caseName?"Acompanhe a troca de aparelho e continue o treino no Live.":
  completed(p)&&!p.finished?"As três etapas desta ficha foram concluídas hoje.":p.id==="a2"&&p.started?"Confira as séries registradas, o histórico e os pedidos de revezamento no Live.":p.note;
 return <>
  <div className="tr-card tr-summary">
   <Hero person={p} label={p.level+"   /   "+p.age+" anos"}>{p.goal}</Hero>
   <div className="tr-info">
    <button onClick={()=>chooseTeacher(instructor)}><GraduationCap/><span>Professor responsável<b>{instructor.name} <ChevronRight/></b></span></button>
    <div><CalendarClock/><span>{p.plan}<b className={needsPlan?"tr-red":""}>{expired?"Venceu":"Vence"} em {date(p.expires)}</b></span></div>
    <button onClick={()=>tab("Missões")}><Star/><span>Tribo Rewards<b>{fmt(profile.balance)} pontos <ChevronRight/></b></span></button>
   </div>
   <div className={"tr-story"+(p.resolved?" ok":"")}><div><b>{status}</b><p>{story}</p></div>
    <button className="tr-primary" onClick={action}>{actionTitle}<ArrowRight/></button>
   </div>
  </div>
  <div className="tr-pair">
   <div className="tr-card tr-training"><h3><Dumbbell/>Treino {p.title}<small>{done}/3</small></h3>
    {p.training.exercises.map((e,i)=>{const item=p.session.items[i];return <button key={e.id} onClick={()=>selectExercise(i)}>
     <span className={item.done?"tr-complete":""}>{item.done?<Check/>:"0"+(i+1)}</span><span>{e.name}<small>{e.sets} × {e.reps} · {e.kg} kg{item.rounds.length?" · "+item.rounds.length+"/"+e.sets+" séries":""}</small></span><ChevronRight/>
    </button>})}
    <button className="tr-link" onClick={()=>tab("Treino")}>Ficha completa <ArrowRight/></button>
   </div>
   <Measurements p={p} day={day} patch={patch} editing={editing} edit={edit}/>
  </div>
  <div className="tr-card tr-agenda"><h3><CalendarDays/>Agenda e frequência</h3>
   <div className="tr-events"><div><b>{p.event}</b><small>{nice(p.appointment,day)} · {p.hour} · {p.reviewed&&p.event==="Reavaliação física"?"Realizada":instructor.name}</small></div>
   <div><b>{[...p.history,...(p.started?[p.session]:[])].filter(x=>x.date>=shift(day,-29)).length} presenças em 30 dias</b><small>{last?"Último acesso em "+date(last):"Primeiro acesso pendente"}</small></div></div>
   <div className="tr-track" aria-hidden="true">{Array.from({length:30},(_,i)=>{const d=shift(day,i-29);return <i key={d} title={date(d)} className={p.history.some(x=>x.date===d)||d===day&&p.started?"tr-present":""}/>})}</div>
   <small>{p.email} · Contato fictício</small>
  </div>
 </>
}
function Instructor({person,people,choose,day}){
 const [all,showAll]=useState(false);
 const mine=people.filter(p=>p.teacher===person.id).sort((a,b)=>(a.appointment+a.hour).localeCompare(b.appointment+b.hour));
 return <>
  <div className="tr-card tr-summary"><Hero person={person} label={"Equipe  /  "+person.shift}>{person.specialty}</Hero>
  <div className="tr-about"><p>{person.about}</p><b>{mine.length} alunos vinculados · Acesso às 10 fichas</b></div></div>
  <div className="tr-card tr-calendar"><h3><CalendarDays/>Agenda do professor <small>{mine.length} horários</small></h3>
   {mine.map(p=><button key={p.id} onClick={()=>choose(p)}><span><b>{p.hour}</b><small>{nice(p.appointment,day)}</small></span><Face n={p.face}/><span><b>{p.name}</b><small>{p.event}{p.reviewed&&p.event==="Reavaliação física"?" · Realizada":""}</small></span><ChevronRight/></button>)}
  </div>
  <div className="tr-card tr-linked"><h3><Users/>{all?"Todos os alunos":"Alunos vinculados"}<button className="tr-link" onClick={()=>showAll(!all)}>{all?"Só vinculados":"Ver todos (10)"}</button></h3>
   <div>{(all?people:mine).map(p=><button key={p.id} onClick={()=>choose(p)}><Face n={p.face}/><span><b>{p.name}</b><small>{tag(p)}</small></span><ChevronRight/></button>)}</div>
  </div>
 </>
}
export default function Roster({detailFirst,people,p,day,patch,tab,selectPerson,profile,selectExercise}){
 const [filter,filterBy]=useState("Alunos"),[query,search]=useState(""),[teacher,setTeacher]=useState(teachers[0]),[detail,open]=useState(detailFirst);
 const teaching=filter==="Professores",inLive=p=>p.started&&!completed(p);
 const groups=[["Alunos",Users,people],["Professores",GraduationCap,teachers],["No Live",Activity,people.filter(inLive)],["Renovações",CalendarClock,people.filter(x=>dueSoon(x,day))]];
 const shown=groups.find(([label])=>label===filter)[2].filter(x=>norm([x.name,x.specialty,x.level,x.goal,x.caseName,x.teacher?coach(x).name:""].join(" ")).includes(norm(query.trim())));
 const current=teaching?teacher:p;
 function see(){open(true);if(innerWidth<=760)window.scrollTo(0,0)}
 function choose(x){if(!shown.includes(x)){filterBy("Alunos");search("")}selectPerson(x.id);see()}
 function chooseTeacher(t){filterBy("Professores");search("");setTeacher(t);see()}
 function group(label,data){filterBy(label);search("");open(false);if(label!=="Professores"&&data.length&&!data.includes(p))selectPerson(data[0].id)}
 return <div className={"tr-roster"+(detail?" tr-detail":"")}>
  <div className="tr-top"><h1>Minha turma</h1><span><i/>Demonstração</span></div>
  <div className="tr-filters">{groups.map(([label,Icon,list])=><button key={label} aria-pressed={filter===label} onClick={()=>group(label,list)}><span><Icon/></span><b>{list.length}</b>{label}</button>)}</div>
  <div className="tr-layout">
   <section className="tr-card tr-index" aria-label="Lista de perfis">
    <div className="tr-search"><Search/><input aria-label="Buscar perfis" placeholder={teaching?"Buscar professor":"Buscar aluno, nível ou cenário"} value={query} onChange={e=>search(e.target.value)}/>{query&&<button aria-label="Limpar busca" onClick={()=>search("")}><X/></button>}</div>
    <div>{shown.map(x=><button className="tr-person" key={x.id} aria-pressed={current.id===x.id} onClick={()=>teaching?chooseTeacher(x):choose(x)}>
     <Face n={x.face}/><span><b>{x.name}</b><small>{teaching?x.specialty:tag(x)}</small></span>
     {teaching?<em>{people.filter(p=>p.teacher===x.id).length} alunos</em>:inLive(x)?<i className="tr-dot" title="No Live"/>:dueSoon(x,day)?<CalendarClock className="tr-red"/>:null}<ChevronRight/>
    </button>)}
    {!shown.length&&<div className="tr-empty"><p>{query?"Nenhum perfil encontrado.":"Nenhum aluno neste grupo."}</p><button className="tr-link" onClick={()=>group("Alunos",people)}>Mostrar todos</button></div>}</div>
   </section>
   <section className="tr-space" aria-label="Ficha selecionada">
    <button className="tr-back tr-link" onClick={()=>{open(false);window.scrollTo(0,0)}}><ArrowLeft/>Voltar à lista</button>
    {teaching?<Instructor key={teacher.id} person={teacher} people={people} day={day} choose={choose}/>:<Profile key={p.id} {...{p,patch,day,tab,chooseTeacher,profile,selectExercise}}/>}
   </section>
  </div>
 </div>
}
