"use client";
import {ChooseApparatus} from "@/components/apparatus";
import {ImageInput,imagePath} from "@/components/smart-ui";
import {Impact} from "./plan-review";
import {conflicts} from "@/lib/plan-review";
import {SpecEditor,fromSpecs,parseSpecs,Prescription} from "./machine-settings";
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type FormEvent,
} from "react";
import { X, Plus, Trash2, Save, Check, Dumbbell, Timer, Play, RotateCcw, QrCode, Download, Search, GraduationCap } from "lucide-react";
import {
  summarizeRounds,
  today,
  week,
  prettyDate,
  illustrationProfiles, illustrationLabels, workoutProfile, type IllustrationProfile,
  type Student,
  type Machine,
  type Plan,
  type Session,
  type Entry,
} from "@/lib/gym";
import {movements} from "../lib/movement-catalog";
import {MotionDrawing, motionFor, ExerciseThumbnail, MotionDialog} from "./workout-motion";
import type {TeacherLink,LinkSelection} from "@/lib/teacher-links";
export type SaveEntry = (e: Entry) => Promise<boolean>;
export function Modal({
  title,
  subtitle,
  children,
  onClose,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const r = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            onClose();
        }
      }}
    >
      <div className="modalhead">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <button className="iconbtn" aria-label="Fechar" onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function Footer({ label = "Salvar", busy }: { label?: string; busy: boolean }) {
  return (
    <footer className="formfoot">
      <button disabled={busy} className="btn lime" type="submit">
        <Save size={16} />
        {busy ? "Salvando…" : label}
      </button>
    </footer>
  );
}
const fv = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
type Props = { save: SaveEntry; busy: boolean };
export function TeacherChoices({teachers,selected,onChange}:{teachers:TeacherLink[];selected:string[];onChange:(ids:string[])=>void}){
 const [search,setSearch]=useState("");
 const visible=teachers.filter(t=>t.name.toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR")));
 return <div className="team-choices teacher-choices">
 <div className="team-between"><strong><GraduationCap size={18}/> Professores responsáveis</strong><span className="pill neutral">{selected.length} selecionados</span></div>
 <p className="helper">O vínculo organiza o acompanhamento. Todos os professores habilitados podem atender qualquer aluno.</p>
 {teachers.length>0&&<label className="search"><Search size={16}/><input aria-label="Buscar professor" placeholder="Buscar professor" value={search} onChange={e=>setSearch(e.target.value)}/></label>}
 <div className="team-choice-list">{visible.map(t=><label key={t.id}><input type="checkbox" checked={selected.includes(t.id)} disabled={!t.enabled&&!selected.includes(t.id)} onChange={e=>onChange(e.target.checked?[...selected,t.id]:selected.filter(id=>id!==t.id))}/><span>{t.name}{!t.enabled?<small>Desativado</small>:!t.activated?<small>Convite pendente</small>:null}</span></label>)}{!visible.length&&<p className="helper">{teachers.length?"Nenhum professor encontrado.":"Nenhum professor cadastrado. Cadastre pela área Equipe."}</p>}</div>
 </div>
}
export function StudentForm({
  value,
  save,
  busy,
  teachers=[],
}: { value?: Student;teachers?:TeacherLink[];save:(e:Entry,links?:LinkSelection)=>Promise<boolean>;busy:boolean }) {
  const [expected]=useState(()=>teachers.filter(t=>value&&t.studentIds.includes(value.id)).map(t=>t.id));
  const [selected,setSelected]=useState(expected);
  async function submit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    await save({
      kind: "student",
      id: value?.id || crypto.randomUUID(),
      name: fv(f, "name"),
      goal: fv(f, "goal"),
      goalDate:fv(f,"goalDate")||null,
      goalStatus:fv(f,"goalStatus") as "Em andamento"|"Atingida"|"A revisar",
      notes: fv(f, "notes"),
      illustrationProfile: workoutProfile(fv(f,"illustrationProfile") as IllustrationProfile),
      demo: value?.demo || false,
      instructor: value?.instructor || "",
      unit: fv(f,"unit"),
      membership: {plan:fv(f,"membershipPlan"),fee:Number(fv(f,"membershipFee")||0),status:fv(f,"membershipStatus") as "Ativo"|"Pendente"|"Pausado",due:fv(f,"membershipDue")||null},
    },value?.demo?undefined:{teacherIds:selected,expectedTeacherIds:expected});
  }
  return (
    <form onSubmit={submit}>
      <div className="formgrid">
        <label className="wide">
          Nome do aluno
          <input
            name="name"
            required
            maxLength={90}
            defaultValue={value?.name}
          />
        </label>
        <fieldset className="wide illustration-field">
          <legend>Modelo das ilustrações de treino</legend>
          <p className="helper">Escolha a representação visual para as fichas do aluno. Não altera os exercícios prescritos.</p>
          <div className="illustration-options">
            {illustrationProfiles.map(profile=><label key={profile} className="illustration-option">
              <input type="radio" name="illustrationProfile" value={profile} defaultChecked={workoutProfile(value?.illustrationProfile)===profile}/>
              <MotionDrawing motion={motionFor("Elevação lateral")!} progress={.45} profile={profile}/>
              <span>{illustrationLabels[profile]}</span>
            </label>)}
          </div>
        </fieldset>
        <label className="wide">
          Objetivo
          <input
            name="goal"
            maxLength={240}
            placeholder="Ex.: ganho de massa muscular"
            defaultValue={value?.goal}
          />
        </label>
        <label>Data-alvo do objetivo<input type="date" name="goalDate" defaultValue={value?.goalDate??""}/></label>
        <label>Andamento do objetivo<select name="goalStatus" defaultValue={value?.goalStatus??"Em andamento"}><option>Em andamento</option><option>Atingida</option><option>A revisar</option></select></label>
        {!value?.demo&&<div className="wide"><TeacherChoices teachers={teachers} selected={selected} onChange={setSelected}/>{value?.instructor&&<p className="helper">Referência anterior (texto): {value.instructor}. Selecione as contas dos responsáveis acima.</p>}</div>}
        <label>Unidade<input maxLength={90} name="unit" defaultValue={value?.unit} placeholder="Ex.: Unidade Central"/></label>
        <h3 className="wide sectionline">Plano e mensalidade</h3>
        <label>Plano<input maxLength={90} name="membershipPlan" defaultValue={value?.membership?.plan} placeholder="Ex.: Mensal"/></label>
        <label>Valor mensal (R$)<input name="membershipFee" type="number" min="0" max="100000" step=".01" defaultValue={value?.membership?.fee??0}/></label>
        <label>Situação<select name="membershipStatus" defaultValue={value?.membership?.status??"Ativo"}><option>Ativo</option><option>Pendente</option><option>Pausado</option></select></label>
        <label>Vencimento<input type="date" name="membershipDue" defaultValue={value?.membership?.due??""}/></label>
        <label className="wide">
          Observações
          <textarea name="notes" maxLength={1500} defaultValue={value?.notes} />
        </label>
      </div>
      <Footer busy={busy} label="Salvar aluno" />
    </form>
  );
}
export function MachineForm({
  entries=[],
  value,
  save,
  busy,
}: { value?: Machine;entries?:Entry[];save:(item:Machine,photo?:string)=>Promise<boolean>;busy:boolean }) {
  const [icon,chooseIcon]=useState(value?.icon||""),[machineName,renameMachine]=useState(value?.name||"");
  const [photo,changePhoto]=useState<string>(),[upload,uploading]=useState(false);
  const [technical,configure]=useState(()=>fromSpecs(value?.specs));
  const technicalResult=parseSpecs(technical);
  const [qr,setQr]=useState(""),[qrError,setQrError]=useState("");
  async function makeQr(){
    if(!value)return;
    try{const q=await import("qrcode");const url=new URL("/",window.location.origin);url.searchParams.set("machine",value.id);setQr(await q.default.toDataURL(url.toString(),{width:320,margin:3,errorCorrectionLevel:"M"}));setQrError("");}
    catch{setQrError("Não foi possível gerar a etiqueta. Tente novamente.");}
  }
  async function submit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    if(upload)return;
    const status = fv(f, "status") as Machine["status"];
    const parsed=parseSpecs(technical);
    if(parsed.error){ev.currentTarget.querySelector<HTMLElement>(".mc-error")?.scrollIntoView({block:"center"});return}
    const check = { date: today(), status, note: fv(f, "note") };
    await save({
      kind: "machine",icon:(icon||undefined) as Machine["icon"],imageKey:value?.imageKey,
      id: value?.id || crypto.randomUUID(),
      name: fv(f, "name"),
      area: fv(f, "area"),
      status,
      nextCheck: fv(f,"nextCheck")||null,
      specs:parsed.value,
      checks: (status!==(value?.status??"Disponível")||check.note||f.has("verified"))?[...(value?.checks||[]),check]:value?.checks??[],
    },photo);
  }
  return (
    <form onSubmit={submit} className="mc-editor">
      <div className="formgrid">
        <div role="group" className="wide mc-jump" aria-label="Seções do aparelho">
        {(["Medidas","Carga","Regulagens","Manutenção"] as const).map((label,i)=><button type="button" key={label} onClick={ev=>{
          const form=ev.currentTarget.form;
          const anchor=form?.querySelectorAll<HTMLElement>(".mc-head,.sectionline")[i];
          anchor?.scrollIntoView({block:"start"});
          if(anchor){anchor.tabIndex=-1;anchor.focus({preventScroll:true})}
        }}>{label}</button>)}</div>
        <label className="wide">
          Nome do aparelho
          <input onChange={e=>renameMachine(e.target.value)}
            name="name"
            required
            maxLength={90}
            defaultValue={value?.name}
          />
        </label>
        <ChooseApparatus m={{name:machineName,icon}} choose={chooseIcon} photo={!!(photo??value?.imageKey)}/>
        <ImageInput value={photo??imagePath(value?.imageKey)} pending={uploading} change={changePhoto} label="Imagem do aparelho"/>
        <label>
          Grupo muscular / área
          <input
            name="area"
            required
            maxLength={90}
            defaultValue={value?.area}
          />
        </label>
        <label>
          Condição
          <select name="status" defaultValue={value?.status}>
            {["Disponível", "Em revisão", "Em manutenção"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <SpecEditor draft={technical} change={configure}/>
        {value&&!technicalResult.error&&<Impact id={value.id} data={entries} specs={technicalResult.value}/>}
        <h3 className="wide sectionline">Manutenção</h3>
        <label className="wide mc-check"><input type="checkbox" name="verified"/>Registrar verificação hoje</label>
        <label className="wide">Próxima verificação<input name="nextCheck" type="date" defaultValue={value?.nextCheck??""}/></label>
        <label className="wide">
          Observações da verificação
          <textarea name="note" maxLength={1500} />
        </label>
        {value&&<div className="wide equipment-qr"><button className="btn outline" type="button" onClick={makeQr}><QrCode size={17}/> QR de manutenção · equipe</button>{qrError&&<p className="formerror">{qrError}</p>}{qr&&<div className="qr-label"><span className="qr-brand"><img src="/tribo-do-corpo.webp" alt="" width={30} height={30}/> Tribo do Corpo Academia</span><img src={qr} alt={"QR Code de "+value.name}/><strong>{value.name}</strong><p className="helper">Exclusivo para verificação técnica. Para alunos, use QR e NFC na página Aparelhos. O acesso continua protegido pelo login.</p><a className="btn outline compact" href={qr} download={"tribo-equipamento-"+value.id+".png"}><Download size={15}/> Salvar etiqueta</a></div>}</div>}
        {!!value?.checks.length && (
          <div className="wide">
            <h3>Últimas verificações</h3>
            {value.checks
              .slice(-5)
              .reverse()
              .map((c, i) => (
                <p key={i} className="muted">
                  {prettyDate(c.date)} · {c.status}
                  {c.note && " · " + c.note}
                </p>
              ))}
          </div>
        )}
      </div>
      <Footer
        busy={busy}
        label={upload?"Preparando imagem…":value ? "Salvar aparelho" : "Cadastrar aparelho"}
      />
    </form>
  );
}
const exerciseLibrary = movements.map(m=>({id:m.id,name:m.label,area:m.area}))
  .sort((a,b)=>a.name.localeCompare(b.name,"pt-BR"));
const newEx = () => ({
  id: crypto.randomUUID(),
  name: "",
  machineId: "",
  sets: 3,
  reps: "12",
  kg: 0,
  rest: 60,
});
export function PlanForm({
  focusExercise,
  value,
  student,
  machines,
  save,
  busy,
}: { value?: Plan; focusExercise?:string;student: Student; machines: Machine[] } & Props) {
  const [ex, setEx] = useState<Plan["exercises"]>(
    () => value?.exercises || [newEx()],
  );
  const [visual,setVisual]=useState<IllustrationProfile|"student">(value?.illustrationProfile??"student");
  const visualProfile=workoutProfile(student.illustrationProfile, visual==="student"?undefined:visual);
  const [animation,setAnimation]=useState<Plan["exercises"][number]|null>(null);
  const targets=useRef(new Map<string,HTMLDivElement>());
  function jump(id:string){
    const target=targets.current.get(id);
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:"center"});
  }
  useEffect(()=>{
    if(!focusExercise)return;
    const frame=requestAnimationFrame(()=>jump(focusExercise));
    return ()=>cancelAnimationFrame(frame);
  },[focusExercise]);
  const catalog=new Map(machines.map(m=>[m.id,m]));
  const pending=ex.filter(e=>conflicts(e,catalog.get(e.machineId)).length);
  function update(i: number, p: Partial<Plan["exercises"][number]>) {
    setEx((old) => old.map((e, j) => (i === j ? { ...e, ...p } : e)));
  }
  async function submit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    if(pending.length){jump(pending[0].id);return}
    await save({
      kind: "plan",
      id: value?.id || crypto.randomUUID(),
      studentId: student.id,
      name: fv(f, "name"),
      focus: fv(f, "focus"),
      minutes: Number(fv(f, "minutes")),
      days: f.getAll("day").map(Number),
      exercises: ex.map(e=>({...e,alternativeId:e.machineId&&ex.some(t=>t.id===e.alternativeId&&t.id!==e.id&&t.machineId!==e.machineId)?e.alternativeId:undefined})),
      reviewDate:fv(f,"reviewDate")||null,
      illustrationProfile:visual==="student"?undefined:visual,
      notes: fv(f, "notes"),
    });
  }
  return (<>
    <form className="mc-workout" onSubmit={submit}>
      <div className="formgrid">
        <label>
          Nome da ficha
          <input
            name="name"
            required
            maxLength={90}
            placeholder="Treino A"
            defaultValue={value?.name}
          />
        </label>
        <label>
          Foco do treino
          <input
            name="focus"
            required
            maxLength={90}
            placeholder="Superiores"
            defaultValue={value?.focus}
          />
        </label>
        <label>
          Duração (min)
          <input
            type="number"
            min="1"
            max="600"
            name="minutes"
            required
            defaultValue={value?.minutes || 45}
          />
        </label>
        <label>Revisar ficha em (opcional)<input type="date" name="reviewDate" defaultValue={value?.reviewDate??""}/></label>
        <div className="wide plan-illustration-choice">
          <div><label>Modelo visual da ficha
            <select value={visual} onChange={e=>setVisual(e.target.value as typeof visual)}>
              <option value="student">Usar cadastro do aluno · {illustrationLabels[workoutProfile(student.illustrationProfile)]}</option>
              {illustrationProfiles.map(p=><option value={p} key={p}>{illustrationLabels[p]}</option>)}
            </select>
          </label><p className="helper">A escolha se aplica somente às ilustrações desta ficha.</p></div>
          <MotionDrawing motion={motionFor("Elevação lateral")!} progress={.45} profile={visualProfile}/>
        </div>
        <fieldset className="wide">
          <legend>Dias da semana</legend>
          <div className="daychecks">
            {week.map((d, i) => (
              <label key={d}>
                <input
                  name="day"
                  type="checkbox"
                  value={i}
                  defaultChecked={value?.days.includes(i)}
                />
                {d}
              </label>
            ))}
          </div>
        </fieldset>
        <h3 className="wide sectionline">Exercícios</h3>
        <label className="wide">Biblioteca de exercícios<select aria-label="Adicionar exercício da biblioteca" value="" onChange={a=>{
          const item=exerciseLibrary.find(x=>x.name===a.target.value);if(!item||ex.length>=60)return;
          const next={...newEx(),name:item.name};
          setEx(old=>old.length===1&&!old[0].name?[next]:[...old,next]);
        }}><option value="">Selecione um exercício para adicionar</option>{exerciseLibrary.map(e=><option key={e.name} value={e.name}>{e.name} · {e.area}</option>)}</select></label>
        {ex.map((e, i) => {
          const station=machines.find(m=>m.id===e.machineId)?.name;
          const automatic=motionFor(e.name,station);
          const chosen=motionFor(e.name,station,e.movementId);
          return (
          <div className="exedit wide" key={e.id} data-review={pending.includes(e)||undefined}>
            {e.machineId&&!catalog.has(e.machineId)&&<p className="rv-impact">Aparelho fora do cadastro. Selecione outro ou escolha peso livre.</p>}
            <div className="row">
              <b>Exercício {i + 1}</b>
              <button
                type="button"
                className="iconbtn"
                disabled={ex.length === 1}
                aria-label={"Remover exercício " + (i + 1)}
                onClick={() => setEx(ex.filter((_, j) => j !== i))}
              >
                <Trash2 size={16} />
              </button>
            </div>
            <div className="formgrid">
              <label>
                Exercício
                <input
                  required
                  maxLength={90}
                  value={e.name}
                  onChange={(a) => update(i, { name: a.target.value })}
                />
              </label>
              <label>
                Aparelho
                <select
                  value={e.machineId}
                  onChange={(a) => update(i, { machineId: a.target.value,settings:undefined })}
                >
                  <option value="">Peso livre</option>
                  {machines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                      {m.status !== "Disponível" ? " · " + m.status : ""}
                    </option>
                  ))}
                </select>
              </label>
              {e.machineId&&<label className="wide st-approval">Tribo Smart · se o aparelho estiver ocupado
                <select value={e.alternativeId||""} onChange={a=>update(i,{alternativeId:a.target.value||undefined})}>
                 <option value="">Aguardar o aparelho</option>
                 {ex.map((t,index)=>t.id!==e.id&&t.machineId!==e.machineId&&t.name.trim()?<option key={t.id} value={t.id}>Adiantar {index+1} · {t.name}</option>:null)}
                </select><small>O aluno verá apenas a alternativa escolhida. O exercício original continuará pendente.</small>
              </label>}
              <label className="wide">Demonstração do movimento
                <select value={e.movementId??""} onChange={a=>update(i,{movementId:a.target.value||undefined})}>
                  <option value="">Automática · {automatic?.label||"sem correspondência"}</option>
                  <option value="off">Sem demonstração</option>
                  {exerciseLibrary.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
              {!chosen&&e.movementId!=="off"&&(e.movementId||motionFor(e.name))&&
                <p className="wide kin-advice" role="status">A demonstração ficará oculta. Confira se o nome do exercício, o aparelho e o movimento escolhido correspondem.</p>}
              {chosen&&<div className="wide plan-exercise-preview">
                <ExerciseThumbnail movementId={e.movementId} station={station} name={e.name} profile={visualProfile} onClick={()=>setAnimation(e)}/>
                <div><strong>{chosen.label}</strong><small>{chosen.variant} · Modelo {illustrationLabels[visualProfile].toLowerCase()}</small>
                  <button type="button" className="textbtn" onClick={()=>setAnimation(e)}>Ver movimento</button>
                </div>
              </div>}
              <label className="wide">Orientação de execução<textarea rows={2} maxLength={500} value={e.guide??""} onChange={a=>update(i,{guide:a.target.value})} placeholder="Instruções do profissional"/></label>
              <div className="fourfields wide rv-target" ref={el=>{if(el)targets.current.set(e.id,el);else targets.current.delete(e.id)}} tabIndex={-1} aria-label={"Carga e regulagens de "+e.name}>
                {pending.includes(e)&&<b className="wide rv-focus-label">Revisar · {e.name}</b>}
                {(
                  [
                    ["sets", "Séries", 1, 50],
                    ["reps", "Repetições", 0, 0],
                    ["kg", "Carga (kg)", 0, 2000],
                    ["rest", "Pausa (s)", 0, 1800],
                  ] as const
                ).map(([k, l, min, max]) => (
                  <label key={k}>
                    {l}
                    <input
                      required
                      type={k === "reps" ? "text" : "number"}
                      min={min}
                      max={max || undefined}
                      step={k === "kg" ? ".01" : "1"}
                      maxLength={90}
                      value={e[k]}
                      onChange={(a) =>
                        update(i, {
                          [k]:
                            k === "reps"
                              ? a.target.value
                              : a.target.value === ""
                                ? ""
                                : Number(a.target.value),
                        })
                      }
                    />
                  </label>
                ))}
              </div>
              <Prescription setKg={kg=>update(i,{kg})} spec={machines.find(m=>m.id===e.machineId)?.specs} settings={e.settings} kg={e.kg} set={settings=>update(i,{settings})}/>
            </div>
          </div>
        )})}
        <button
          type="button"
          className="btn outline wide"
          disabled={ex.length >= 60}
          onClick={() => setEx([...ex, newEx()])}
        >
          <Plus size={15} />
          Adicionar exercício
        </button>
        <label className="wide">
          Orientações
          <textarea maxLength={1500} name="notes" defaultValue={value?.notes} />
        </label>
      </div>
      {pending.length?<footer className="formfoot"><button type="button" className="btn outline" onClick={()=>jump(pending[0].id)}>Revisar {pending.length} {pending.length===1?"exercício":"exercícios"}</button></footer>:<Footer busy={busy} label="Salvar ficha de treino" />}
    </form>
    {animation&&<MotionDialog movementId={animation.movementId} station={machines.find(m=>m.id===animation.machineId)?.name} key={animation.id} name={animation.name} guide={animation.guide} profile={visualProfile} onClose={()=>setAnimation(null)}/>}
  </>);
}
export function SessionForm({
  value,
  machines,
  save,
  busy,
  profile="neutral",
}: { value: Session; machines: Machine[]; profile?:IllustrationProfile } & Props) {
  const [items, setItems] = useState(value.items);
  const [animation,setAnimation]=useState<Session["items"][number]|null>(null);
  const [timer,setTimer]=useState<{name:string;end:number}|null>(null);
  const [clock,setClock]=useState(Date.now);
  useEffect(()=>{if(!timer)return;const t=setInterval(()=>setClock(Date.now()),250);return()=>clearInterval(t)},[timer]);
  const remaining=timer?Math.max(0,Math.ceil((timer.end-clock)/1000)):0;
  const startRest=(name:string,seconds:number)=>{setClock(Date.now());setTimer({name,end:Date.now()+seconds*1000})};
  function patch(i: number, p: Partial<Session["items"][number]>) {
    setItems(items.map((e, j) => (i === j ? { ...e, ...p } : e)));
  }
  return (<>
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        void save({ ...value, items });
      }}
    >
      <div className="modalbody">
        <p className="helper">
          Marque os exercícios feitos e ajuste as séries, repetições e cargas
          realizadas.
        </p>
        {timer&&<div className="rest-timer" role="status"><Timer size={20}/><div><strong>{remaining?Math.floor(remaining/60)+":"+String(remaining%60).padStart(2,"0"):"Descanso concluído"}</strong><small>{timer.name}</small></div><button className="btn outline compact" type="button" onClick={()=>setTimer(null)}><RotateCcw size={14}/> Encerrar</button></div>}
        {items.map((e, i) => (
          <div className="sessionitem" key={e.id}>
            <div className="sessiontitle">
              <label className="checklabel">
                <input
                  type="checkbox"
                  checked={e.done}
                  onChange={(a) => patch(i, { done: a.target.checked })}
                />
                <span className="checkbox">
                  <Check size={14} />
                </span>
                <strong>{e.name}</strong>
              </label>
              <span className="muted">{e.machineName}</span>
            </div>
            {motionFor(e.name,e.machineName,e.movementId)&&<div className="plan-exercise-preview"><ExerciseThumbnail movementId={e.movementId} station={e.machineName} name={e.name} profile={profile} onClick={()=>setAnimation(e)}/><div><strong>{motionFor(e.name,e.machineName,e.movementId)?.area}</strong><small>Modelo {illustrationLabels[profile].toLowerCase()}</small><button type="button" className="textbtn" onClick={()=>setAnimation(e)}>Ver movimento</button></div></div>}
            {machines.some(
              (m) => m.id === e.machineId && m.status !== "Disponível",
            ) && (
              <p className="formerror">
                Aparelho indisponível. Consulte o instrutor.
              </p>
            )}
            {e.guide&&<p className="helper">{e.guide}</p>}
            {e.feedback&&<p className="td-guide">{e.feedback.level} · {e.feedback.note||"Sem observações"}</p>}
            {e.rounds?<div className="td-coach-sets">
              {e.rounds.map((r,j)=><div key={j}><strong>{j+1}ª</strong>
                 <label>Reps ou tempo<input required maxLength={90} value={r.reps} onChange={a=>patch(i,summarizeRounds(e.rounds!.map((v,n)=>n===j?{...v,reps:a.target.value}:v)))}/></label>
                 <label>Carga (kg)<input required type="number" step=".01" min="0" max="2000" value={r.kg} onChange={a=>patch(i,summarizeRounds(e.rounds!.map((v,n)=>n===j?{...v,kg:Number(a.target.value)}:v)))}/></label>
              </div>)}
            </div>:
            <div className="threefields">
              <label>
                Séries
                <input
                  type="number"
                  min="1"
                  max="50"
                  required
                  value={e.sets}
                  onChange={(a) => patch(i, { sets: Number(a.target.value) })}
                />
              </label>
              <label>
                Repetições
                <input
                  required
                  maxLength={90}
                  value={e.reps}
                  onChange={(a) => patch(i, { reps: a.target.value })}
                />
              </label>
              <label>
                Carga (kg)
                <input
                  required
                  type="number"
                  step=".1"
                  min="0"
                  max="2000"
                  value={e.kg}
                  onChange={(a) => patch(i, { kg: Number(a.target.value) })}
                />
              </label>
            </div>}
            <button type="button" className="btn outline compact session-rest" onClick={()=>startRest(e.name,e.rest)} disabled={e.rest===0}><Timer size={15}/> Descanso · {e.rest}s</button>
          </div>
        ))}
      </div>
      <Footer busy={busy} label="Salvar sessão" />
    </form>
    {animation&&<MotionDialog movementId={animation.movementId} station={animation.machineName} key={animation.id} name={animation.name} guide={animation.guide} profile={profile} onClose={()=>setAnimation(null)}/>}
  </>);
}
