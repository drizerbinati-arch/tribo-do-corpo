"use client";
import { useEffect, useRef, useState, type FormEvent, type MutableRefObject } from "react";
import {
  ClipboardCheck,
  Ruler,
  Save,
  Scale,
  History,
  Activity,
  ClipboardList,
  Check,
  Plus,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  FileCheck,
  Cloud,
  Trash2,
  RefreshCw,
  CircleAlert,
} from "lucide-react";
import {
  dims,
  foldSites,
  postureSites,
  protocols,
  type FoldKey,
  bodyRegions,
  type BodyRegion,
  type CustomMeasurement,
  prettyDate,
  today,
  type Assessment,
  type Student,
} from "@/lib/gym";
import {
  assessmentRows,
  assessmentValue,
  composition,
  derivedComposition,
  difference,
  parseReading,
  previousAssessment,
  type ResultRow,
} from "@/lib/assessment";
import {assessmentDraftSchema,assessmentFromDraft,validateAssessment,draftFingerprint,readingValid,measurementGroup,quickDate,type AssessmentDraft,type DraftReceipt,type AssessmentIssue} from "@/lib/assessment-workflow";

const sections = [
  ["Composição", Scale],
  ["Medidas", Ruler],
  ["Dobras e postura", ClipboardList],
  ["Acompanhamento", ClipboardCheck],
  ["Revisão", FileCheck],
] as const;
const methods = ["Bioimpedância", "Antropometria", "DEXA", "Outro"];
const specification = [
  ...composition,
  ...dims.map(([key, label]) => [key, label, "cm", 600] as const),
];
// Anatomical zones, aligned to the illustration. Bounds are percentages;
 // each hotspot is a shaped muscle area rather than a pin.
const zones: Partial<Record<BodyRegion, [number, number, number, number, string?]>> = {
  neck: [45, 10.5, 10, 5],
  chest: [36.5, 17.7, 27, 9.4, "polygon(7% 0,93% 0,100% 45%,92% 90%,50% 100%,8% 90%,0 45%)"],
  shoulderR: [29.5, 16.5, 13, 8.1, "polygon(40% 0,100% 4%,70% 55%,0 100%,0 60%)"],
  shoulderL: [57.5, 16.5, 13, 8.1, "polygon(0 4%,60% 0,100% 60%,100% 100%,30% 55%)"],
  armR: [26.8, 24.3, 9.5, 10.4, "polygon(43% 0,95% 3%,100% 32%,66% 100%,5% 97%,0 66%)"],
  armL: [63.7, 24.3, 9.5, 10.4, "polygon(5% 3%,57% 0,100% 66%,95% 97%,34% 100%,0 32%)"],
  forearmR: [20.5, 34, 11, 13, "polygon(40% 0,100% 15%,84% 55%,20% 100%,0 100%,10% 45%)"],
  forearmL: [68.5, 34, 11, 13, "polygon(60% 0,0 15%,16% 55%,80% 100%,100% 100%,90% 45%)"],
  abdomen: [43, 27, 14, 12],
  waist: [38.5, 39, 23, 5.2, "polygon(0 0,100% 0,96% 70%,50% 100%,4% 70%)"],
  hip: [36, 44.4, 28, 7.5],
  thighR: [34.5, 51, 13.5, 16, "polygon(20% 0,80% 0,100% 22%,80% 100%,30% 100%,0 72%,0 25%)"],
  thighL: [52, 51, 13.5, 16, "polygon(20% 0,80% 0,100% 25%,100% 72%,70% 100%,20% 100%,0 22%)"],
  calfR: [33, 71.5, 10.5, 18, "polygon(30% 0,95% 4%,100% 45%,58% 100%,15% 100%,0 43%)"],
  calfL: [56.5, 71.5, 10.5, 18, "polygon(5% 4%,70% 0,100% 43%,85% 100%,42% 100%,0 45%)"],
};
type Definition = { key: string; label: string; region: BodyRegion };
const order=["chest","waist","hip","armR","armL","thighR","thighL","calfR","calfL"];
const defaultDefinitions: Definition[] = dims.map(([key,label]) => ({key,label,region:key})).sort((a,b)=>order.indexOf(a.key)-order.indexOf(b.key));
function customCatalog(value: Assessment | undefined, list: Assessment[], studentId: string) {
  const result = new Map<string, CustomMeasurement>();
  const relevant = list.filter(a => a.studentId === studentId && (!value || a.date <= value.date)).sort((a,b)=>a.date.localeCompare(b.date));
  for (const a of relevant) for (const m of a.customMeasures ?? []) result.set(m.id, {...m, value:null});
  for (const m of value?.customMeasures ?? []) result.set(m.id,m);
  const current=value?.customMeasures??[];
  return [...current,...[...result.values()].reverse().filter(m=>!current.some(x=>x.id===m.id))].slice(0,30);
}

function initialReadings(a?: Assessment) {
  return Object.fromEntries(
    specification.map(([key]) => {
      const n =
        a &&
        (key in a
          ? a[key as "weight" | "muscle" | "fat" | "height"]
          : a.measures[key]);
      return [
        key,
        n == null ? "" : String(Math.round(n * 100) / 100).replace(".", ","),
      ];
    }),
  ) as Record<string, string>;
}
export function AssessmentForm({
  value,
  student,
  existing,
  save,
  busy,
  professional,
  baseVersion,
  closeGuard,
  saveError,
}: {
  value?: Assessment;
  student: Student;
  existing: Assessment[];
  save: (entry:Assessment,draftRevision?:number)=>Promise<boolean>;
  busy: boolean;
  professional?:string;
  baseVersion:number;
  closeGuard?:MutableRefObject<(()=>boolean)|null>;
  saveError?:string;
}) {
  const [tab, setTab] = useState(0),
    [date, setDate] = useState(value?.date || today()),
    [method, setMethod] = useState(value?.method ?? "Bioimpedância"),
    [custom, setCustom] = useState(() => customCatalog(value, existing, student.id)),
    [readings, setReadings] = useState(() => ({
      ...initialReadings(value),
      ...Object.fromEntries(customCatalog(value, existing, student.id).map(m => [m.id, m.value == null ? "" : String(m.value).replace(".", ",")])),
    })) ,
    [protocol, setProtocol] = useState<NonNullable<Assessment["protocol"]>>(value ? (value.protocol ?? "Circunferências") : (existing.at(-1)?.protocol ?? "Circunferências")),
    [foldSelection,setFoldSelection] = useState<FoldKey[]>(value ? (value.foldSelection ?? []) : (existing.at(-1)?.foldSelection ?? [])),
    [foldReadings,setFoldReadings] = useState<Record<string,string>>(()=>Object.fromEntries(foldSites.map(([k])=>[k,value?.folds?.[k]==null?"":String(value.folds[k]).replace(".",",")]))),
    [posture,setPosture] = useState(value?.posture ?? {Frontal:"",Lateral:"",Posterior:""}),
    [evaluator, setEvaluator] = useState(value?.evaluator ?? professional ?? ""),
    [notes, setNotes] = useState(value?.notes || ""),
    [nextDate, setNextDate] = useState(value?.nextDate || ""),
    [issue, setIssue] = useState<AssessmentIssue | null>(null),
    [selected, setSelected] = useState<string>("chest"),
    [adding, setAdding] = useState(false),
    [newLabel, setNewLabel] = useState(""),
    [newRegion, setNewRegion] = useState<BodyRegion>("other"),
    [customError, setCustomError] = useState(""),
    [bodyView, setBodyView] = useState<"front" | "back">("front"),
    [measureMode, setMeasureMode] = useState<"guided" | "body" | "list">("guided");
  const [pendingDraft,setPendingDraft]=useState<DraftReceipt|null>(null),[revision,setRevision]=useState(0),[draftChecked,setDraftChecked]=useState(false),[draftAvailable,setDraftAvailable]=useState(false),[draftBusy,setDraftBusy]=useState(false),[draftError,setDraftError]=useState(""),[draftNotice,setDraftNotice]=useState("");
  const [finalizing,setFinalizing]=useState(false);
  const draftLock=useRef(false),finalLock=useRef(false),requestSeq=useRef(0);
  const snapshot:AssessmentDraft={date,method,readings,custom,protocol,foldSelection,foldReadings,posture,evaluator,notes,nextDate,step:tab,selected,measureMode,bodyView};
  const fingerprint=draftFingerprint(snapshot),savedFingerprint=useRef(fingerprint);
  const dirty=fingerprint!==savedFingerprint.current||adding;
  const assessmentId=value?.id??null;
  async function draftRequest<T>(body?:Record<string,unknown>){
    const query="?student="+encodeURIComponent(student.id)+(assessmentId?"&assessment="+encodeURIComponent(assessmentId):"");
    const r=await fetch("/api/assessment-drafts"+query,body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{cache:"no-store"});
    const j=await r.json();if(!r.ok)throw Error(j.error||"Não foi possível consultar o rascunho.");return j as T;
  }
  async function loadDraft(){
    const seq=++requestSeq.current;setDraftChecked(false);setDraftError("");
    try{
      const r=await draftRequest<{draft:DraftReceipt|null;baseVersion:number}>();
      if(seq!==requestSeq.current)return;
      if(r.baseVersion!==baseVersion)throw Error("A ficha foi alterada desde a abertura. Feche e reabra para conferir a versão atual.");
      setPendingDraft(r.draft);setDraftAvailable(true);
    }catch(e){if(seq===requestSeq.current){setDraftError((e as Error).message);setDraftAvailable(false)}}
    finally{if(seq===requestSeq.current)setDraftChecked(true)}
  }
  useEffect(()=>{void loadDraft();return()=>{requestSeq.current++}},[student.id,assessmentId]);
  useEffect(()=>{
    if(closeGuard)closeGuard.current=()=>!busy&&!draftBusy&&!finalizing&&(!dirty||window.confirm("Há alterações que não foram salvas. Sair sem salvar essas alterações? Use Salvar rascunho para continuar depois."));
    const before=(e:BeforeUnloadEvent)=>{if(dirty&&!finalLock.current){e.preventDefault();e.returnValue=""}};
    if(dirty)window.addEventListener("beforeunload",before);
    return()=>{if(closeGuard)closeGuard.current=null;window.removeEventListener("beforeunload",before)}
  },[dirty,busy,draftBusy,finalizing,closeGuard]);
  function restore(){
    if(!pendingDraft||pendingDraft.baseVersion!==baseVersion)return;
    const checked=assessmentDraftSchema.safeParse(pendingDraft.data);if(!checked.success){setDraftError("O rascunho está em um formato incompatível. Você pode descartá-lo.");return}
    const d=checked.data;setDate(d.date);setMethod(d.method);setReadings(d.readings);setCustom(d.custom);setProtocol(d.protocol);setFoldSelection(d.foldSelection);setFoldReadings(d.foldReadings);setPosture(d.posture);setEvaluator(d.evaluator);setNotes(d.notes);setNextDate(d.nextDate);setTab(d.step);setSelected(d.selected);setMeasureMode(d.measureMode);setBodyView(d.bodyView);savedFingerprint.current=draftFingerprint(d);setRevision(pendingDraft.revision);setPendingDraft(null);setDraftNotice("Rascunho recuperado.");setDraftError("");
  }
  async function discardPending(){
    if(!pendingDraft||draftLock.current||!window.confirm("Descartar definitivamente este rascunho? As avaliações já concluídas não serão alteradas."))return;
    draftLock.current=true;setDraftBusy(true);setDraftError("");
    try{await draftRequest({action:"discard",studentId:student.id,assessmentId,baseVersion,revision:pendingDraft.revision});setPendingDraft(null);setRevision(0);setDraftNotice("Rascunho descartado.")}
    catch(e){setDraftError((e as Error).message)}finally{draftLock.current=false;setDraftBusy(false)}
  }
  async function saveDraft(){
    if(!draftAvailable||draftLock.current||busy||finalizing||pendingDraft)return;
    if(adding){setTab(1);setCustomError("Inclua a medida personalizada ou cancele antes de salvar o rascunho.");return}
    draftLock.current=true;setDraftBusy(true);setDraftNotice("");setDraftError("");
    try{
      const r=await draftRequest<{draft:DraftReceipt}>({action:"save",studentId:student.id,assessmentId,baseVersion,revision,data:snapshot});
      savedFingerprint.current=draftFingerprint(snapshot);setRevision(r.draft.revision);setDraftNotice("Rascunho salvo às "+new Intl.DateTimeFormat("pt-BR",{hour:"2-digit",minute:"2-digit",timeZone:"America/Sao_Paulo"}).format(new Date(r.draft.updatedAt))+".");
    }catch(e){setDraftError((e as Error).message)}finally{draftLock.current=false;setDraftBusy(false)}
  }
  const definitions: Definition[] = [...defaultDefinitions, ...custom.map(m => ({key:m.id,label:m.label,region:m.region}))];
  const originalIds = useRef(new Set(custom.map(m=>m.id)));
  const form = useRef<HTMLFormElement>(null);
  const previous = previousAssessment(existing, student.id, date, value?.id);
  const calculated = derivedComposition(
    parseReading(readings.weight??""),
    parseReading(readings.fat??""),
  );
  const duplicate = existing.some(
    (x) => x.id !== value?.id && x.studentId === student.id && x.date === date,
  );
  useEffect(() => {
    if (issue)
      form.current
        ?.querySelector<HTMLElement>('[name="' + issue.field + '"]')
        ?.focus();
  }, [issue]);
  function fail(field: string, text: string, section: number) {
    setTab(section);
    if (section === 1 && definitions.some(m => m.key === field))
      setSelected(field);
    setIssue({ field, text, tab: section });
  }
  function clear(_field: string) {
    if (issue) setIssue(null);
  }
  const issues=validateAssessment(snapshot,student.id,existing,today(),value?.id);
  function scrollTop(){requestAnimationFrame(()=>form.current?.closest("dialog,.sc-screen")?.scrollTo({top:0,behavior:"instant"}))}
  function navigate(step:number){if(adding&&step!==1){setCustomError("Inclua a medida ou cancele antes de mudar de etapa.");return}setIssue(null);setTab(step);scrollTop()}
  function nextStep(){const found=issues.find(x=>x.tab===tab);if(found)return fail(found.field,found.text,found.tab);navigate(Math.min(4,tab+1))}
  function advanceMeasure(){
    const current=definitions[Math.max(0,definitions.findIndex(m=>m.key===selected))];
    if((readings[current.key]??"").trim()&&!readingValid(readings[current.key],600))return fail(current.key,"Informe uma medida válida em centímetros ou deixe em branco.",1);
    const i=definitions.findIndex(m=>m.key===current.key);
    if(i===definitions.length-1){nextStep();return}
    changeMeasure(definitions[i+1].key,true);
  }
  function input(
    key: string,
    label: string,
    unit: string,
    max: number,
    compact = false,
  ) {
    const n = parseReading(readings[key] ?? ""),
      old =
        previous &&
        (key in previous
          ? previous[key as "weight" | "muscle" | "fat" | "height"]
          : previous.measures[key] ?? previous.customMeasures?.find(m => m.id === key)?.value);
    const valid =
      n != null &&
      Number.isFinite(n) &&
      n <= max &&
      n >= (key === "fat" ? 0 : 0.01);
    return (
      <div className={"reading" + (compact ? " reading-small" : "")} key={key}>
        <label
          htmlFor={"reading-" + key}
          className={compact ? "sr-assess" : ""}
        >
          {label}
          {key === "weight" && <span className="required-mark"> *</span>}
        </label>
        <div className="readingbox">
          <input
            id={"reading-" + key}
            name={key}
            aria-required={key === "weight"}
            aria-invalid={issue?.field === key}
            aria-describedby={old != null ? "prior-" + key : undefined}
            value={readings[key] ?? ""}
            onChange={(e) => {
              clear(key);
              setReadings((prev) => ({ ...prev, [key]: e.target.value }));
            }}
            inputMode="decimal"
            enterKeyHint={tab===1&&measureMode==="guided"?"next":"done"}
            onKeyDown={e=>{if(e.key==="Enter"&&tab===1&&measureMode==="guided"){e.preventDefault();advanceMeasure()}}}
            autoComplete="off"
            maxLength={9}
            placeholder="—"
          />
          <span>{unit}</span>
        </div>
        {issue?.field===key&&<small className="assess-field-error" role="alert">{issue.text}</small>}
        {old != null && (
          <small id={"prior-" + key} className="prior-value">
            Anterior {assessmentValue(old, unit)}
            {valid && <b> · {difference(n, old, unit)}</b>}
            {key==="height"&&!readings.height&&<button type="button" className="textbtn assess-copy-height" onClick={()=>setReadings(x=>({...x,height:String(old).replace(".",",")}))}>Usar altura anterior</button>}
          </small>
        )}
      </div>
    );
  }
  async function submit(event:FormEvent){
    event.preventDefault();
    if(busy||draftBusy||finalLock.current||pendingDraft||!draftChecked)return;
    if(tab!==4){nextStep();return}
    if(adding){setTab(1);setCustomError("Inclua a medida ou cancele antes de salvar.");return}
    if(issues.length){const first=issues[0];return fail(first.field,first.text,first.tab)}
    setIssue(null);finalLock.current=true;setFinalizing(true);
    try{const completed=await save(assessmentFromDraft(snapshot,student.id,value?.id||crypto.randomUUID()),revision||undefined);if(completed)savedFingerprint.current=fingerprint}
    finally{finalLock.current=false;setFinalizing(false)}
  }
  const filled = (key: string) => {
    const n = parseReading(readings[key] ?? "");
    return n != null && Number.isFinite(n) && n >= 0.01 && n <= 600;
  };
  const completed = definitions.filter(m => filled(m.key)).length;
  const index = Math.max(0, definitions.findIndex(m => m.key === selected));
  const active = definitions[index];
  function changeMeasure(key: string,focus=false) {
    setSelected(key);setIssue(null);
    if(focus)requestAnimationFrame(()=>form.current?.querySelector<HTMLInputElement>('[name="'+key+'"]')?.focus());
    if (measureMode==="body" && typeof window !== "undefined" && window.matchMedia("(max-width: 560px)").matches) {
      form.current?.querySelector(".bodymap-editor")?.scrollIntoView({ block: "nearest" });
    }
  }
  function startAdd(region: BodyRegion = "other") {
    setNewRegion(region);
    setNewLabel(region === "other" ? "" : bodyRegions.find(([key])=>key===region)?.[1] ?? "");
    setCustomError("");
    setAdding(true);
    requestAnimationFrame(()=>form.current?.querySelector(".custom-measure-form")?.scrollIntoView({block:"nearest"}));
  }
  function addCustom() {
    const name = newLabel.trim();
    if (!name) return setCustomError("Informe o nome da medida.");
    if (definitions.some(m => m.label.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase() === name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()))
      return setCustomError("Já existe uma medida com esse nome.");
    if (custom.length >= 30) return setCustomError("Limite de 30 medidas adicionais por ficha.");
    const id = crypto.randomUUID();
    setCustom(old => [...old,{id,label:name,region:newRegion,value:null}]);
    setReadings(old => ({...old,[id]:""}));
    setSelected(id);
    setAdding(false);
  }
  function chooseRegion(region: BodyRegion) {
    const options = definitions.filter(m => m.region === region);
    if (!options.length) return startAdd(region);
    const current = options.findIndex(m=>m.key === selected);
    changeMeasure(options[current < 0 ? 0 : (current+1)%options.length].key);
  }
  function removeCustom(id:string){
    if(!window.confirm("Remover esta medida adicionada à ficha?"))return;
    setCustom(old=>old.filter(m=>m.id!==id));setReadings(old=>{const copy={...old};delete copy[id];return copy});setSelected("chest")
  }
  function changeProtocol(p:AssessmentDraft["protocol"]){
    const next=p==="Dobras — 7 pontos"?foldSites.slice(0,7).map(([k])=>k):p==="Circunferências"?[]:foldSelection;
    if(foldSelection.some(k=>!next.includes(k)&&(foldReadings[k]??"").trim())&&!window.confirm("Algumas dobras preenchidas ficarão fora da ficha com este protocolo. Continuar?"))return;
    setProtocol(p);setFoldSelection(next)
  }
  const compositionCount=composition.filter(([k,,,max])=>readingValid(readings[k],max,k==="fat")).length;
  const foldsCount=foldSelection.filter(k=>readingValid(foldReadings[k],100)).length;
  const postCount=postureSites.filter(k=>!!posture[k].trim()).length;
  const counts=[compositionCount+"/4 leituras",completed+"/"+definitions.length+" medidas",foldsCount+" dobras · "+postCount+" vistas",nextDate?"Retorno definido":"Opcional",issues.length?issues.length+" pendência(s)":"Pronta para salvar"];
  const lastDraftDate=pendingDraft?new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Sao_Paulo"}).format(new Date(pendingDraft.updatedAt)):"";
  if(!draftChecked||pendingDraft)return <section className="assessment-form assess-resume" aria-live="polite">
    {!draftChecked?<div className="assess-resume-card"><Cloud size={32}/><h3>Preparando a ficha…</h3><p>Verificando se há uma avaliação em andamento.</p></div>:pendingDraft&&<div className="assess-resume-card"><Cloud size={32}/><h3>Você tem um rascunho salvo</h3><p>{student.name} · {lastDraftDate}</p><p>{pendingDraft.baseVersion===baseVersion?"Continue de onde parou. O rascunho ainda não aparece no histórico do aluno.":"A ficha final foi alterada desde este rascunho. Para não sobrescrever a avaliação mais recente, não é possível recuperá-lo nesta versão."}</p>{draftError&&<p className="formerror" role="alert">{draftError}</p>}<div className="assess-resume-actions">{pendingDraft.baseVersion===baseVersion&&<button type="button" className="btn lime" disabled={draftBusy} onClick={restore}><ArrowRight size={18}/> Continuar rascunho</button>}<button type="button" className="btn outline" disabled={draftBusy} onClick={()=>void discardPending()}><Trash2 size={17}/> Descartar rascunho</button></div></div>}
  </section>;
  const displayMethods =
    method && !methods.includes(method) ? [method, ...methods] : methods;
  return (
    <form ref={form} className="assessment-form" onSubmit={submit} noValidate>
      <div className="assess-wizard-top">
        <div className="assess-wizard-status"><div><span className="assess-step-caption">Etapa {tab+1} de {sections.length}</span><strong>{sections[tab][0]}</strong></div><div className="assess-draft-status"><Cloud size={16}/><span>{draftBusy?"Salvando rascunho…":dirty?"Alterações não salvas":revision?"Rascunho salvo":"Sem rascunho"}</span></div></div>
        <div className="assess-step-track" role="group" aria-label="Etapas da avaliação">{sections.map(([label,Icon],i)=><button type="button" key={label} className={(i===tab?"chosen ":"")+(i<tab?"visited":"")} aria-label={"Etapa "+(i+1)+", "+label+", "+counts[i]} aria-current={tab===i?"step":undefined} onClick={()=>navigate(i)}><span><Icon size={18}/></span><div><b className="step-full">{label}</b><b className="step-mini">{["Dados","Medidas","Postura","Retorno","Revisar"][i]}</b><small>{counts[i]}</small></div></button>)}</div>
        <progress className="assess-step-progress" value={tab+1} max={sections.length} aria-label="Etapa atual"/>
      </div>
      <div className="assess-body">
        {tab === 0 && (
          <>
            <div className="assess-stage-intro"><h3>Dados da avaliação</h3><p>Confira a data e informe o peso medido. Os demais dados são opcionais.</p></div>
            <div className="assess-two">
              <label>
                Data da avaliação <span className="required-mark">*</span>
                <input
                  type="date"
                  name="date"
                  required
                  max={today()}
                  value={date}
                  onChange={(e) => {
                    clear("date");
                    setDate(e.target.value);
                  }}
                />
              </label>
              <label>
                Método de avaliação
                <select
                  name="method"
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                >
                  {!method && <option value="">Não informado</option>}
                  {displayMethods.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
            </div>
            {duplicate && issue?.field !== "date" && (
              <p className="assess-warning">
                Já há uma avaliação deste aluno na data selecionada.
              </p>
            )}
          </>
        )}
        {tab < 2 && (
          <div className="assess-ref">
            <History size={16} />
            <span>
              {previous ? (
                <>
                  Referência anterior{" "}
                  <strong>{prettyDate(previous.date, true)}</strong>
                  {previous.method && previous.method !== method && (
                    <> · Método anterior: {previous.method}. Compare com cautela.</>
                  )}
                </>
              ) : (
                "Sem avaliação anterior à data escolhida."
              )}
            </span>
          </div>
        )}
        {tab === 0 && (
          <>
            <div className="assess-section-head"><h3>Composição corporal</h3><span>{compositionCount} de 4 leituras</span></div>
            <div className="assess-numbers assess-composition">
              {composition.map(([k, l, u, m]) => input(k, l, u, m))}
            </div>
            {calculated.fatMass !== null && (
              <div className="calc-panel">
                <div>
                  <small>Massa de gordura estimada</small>
                  <strong>{assessmentValue(calculated.fatMass, "kg")}</strong>
                </div>
                <div>
                  <small>Massa livre de gordura estimada</small>
                  <strong>{assessmentValue(calculated.leanMass, "kg")}</strong>
                </div>
                <p>
                  Cálculo a partir do peso e do percentual de gordura
                  informados.
                </p>
              </div>
            )}
            {readingValid(readings.weight,600,false)&&<button type="button" className="btn outline assess-quick-review" onClick={()=>navigate(4)}><FileCheck size={17}/> Revisar avaliação básica</button>}
          </>
        )}
        {tab === 1 && (
          <>
            <div className="bodymap-heading">
              <div>
                <h3>Medidas corporais</h3>
                <p>{measureMode==="guided"?"Preencha uma medida de cada vez. Deixe em branco quando não medir.":measureMode==="body"?"Toque na região do corpo para selecionar uma medida.":"Preencha as circunferências em centímetros."}</p>
              </div>
              <div className="bodymap-mode" role="group" aria-label="Modo de preenchimento">
                <button type="button" aria-pressed={measureMode==="guided"} onClick={()=>setMeasureMode("guided")}>Guiado</button>
                <button type="button" aria-pressed={measureMode === "body"} onClick={() => setMeasureMode("body")}>Corpo</button>
                <button type="button" aria-pressed={measureMode === "list"} onClick={() => setMeasureMode("list")}>Lista</button>
              </div>
            </div>
            <div className="bodymap-controls"><div className="bodymap-progress">
              <span><b>{completed}/{definitions.length}</b> medidas preenchidas</span>
              <progress value={completed} max={definitions.length} aria-label="Medidas preenchidas" />
            </div>
            <div className="custom-add-toolbar">
              <button className="btn outline" type="button" onClick={() => adding ? setAdding(false) : startAdd()}><Plus size={16}/> {adding ? "Cancelar" : "Adicionar medida"}</button>
            </div>
            </div>
            {adding && (
              <section className="custom-measure-form" aria-label="Nova medida personalizada">
                <label>Nome da medida<input value={newLabel} maxLength={90} placeholder="Ex.: Antebraço direito" onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();addCustom();}}} onChange={e=>{setNewLabel(e.target.value);setCustomError("");}} /></label>
                <label>Região do corpo<select value={newRegion} onChange={e=>setNewRegion(e.target.value as BodyRegion)}>{bodyRegions.map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label>
                <p>Unidade: cm. A medida ficará disponível nas próximas avaliações deste aluno.</p>
                {customError && <p role="alert" className="assess-warning">{customError}</p>}
                <button type="button" className="btn lime" onClick={addCustom}>Incluir na ficha</button>
              </section>
            )}
            {measureMode === "guided" ? (
              <div className="assess-guided-layout">
                <section className="assess-guided-card">
                  <div className="assess-guided-head"><span>{measurementGroup(active.region)}</span><span>{index+1} de {definitions.length}</span></div>
                  <div className="assess-guided-content">
                    {zones[active.region]&&<div className="assess-guided-figure"><div className="bodymap-figure front"><img src="/body-muscles.png" alt="Ilustração corporal de referência"/>{(()=>{const [x,y,w,h,shape]=zones[active.region]!;return <span className="assess-guided-highlight" style={{left:x+"%",top:y+"%",width:w+"%",height:h+"%",clipPath:shape}}/>})()}</div></div>}
                    <div className="assess-guided-input"><small>{active.region.endsWith("R")?"Lado direito do aluno":active.region.endsWith("L")?"Lado esquerdo do aluno":"Circunferência em centímetros"}</small>{input(active.key,active.label,"cm",600)}{custom.some(m=>m.id===active.key)&&!originalIds.current.has(active.key)&&<button className="custom-remove" type="button" onClick={()=>removeCustom(active.key)}>Remover medida</button>}<button className="textbtn" type="button" onClick={()=>{setReadings(old=>({...old,[active.key]:""}));clear(active.key)}} disabled={!readings[active.key]}>Limpar leitura</button></div>
                  </div>
                  <div className="assess-guided-actions"><button type="button" className="btn outline" disabled={index===0} onClick={()=>changeMeasure(definitions[index-1].key,true)}><ChevronLeft size={18}/> Anterior</button><button type="button" className="btn lime" onClick={advanceMeasure}>{index===definitions.length-1?"Concluir medidas":readings[active.key]?.trim()?"Próxima medida":"Pular medida"} <ChevronRight size={18}/></button></div>
                </section>
                <section className="assess-guided-list"><h3>Medidas da ficha</h3>{[...new Set(definitions.map(m=>measurementGroup(m.region)))].map(group=><div className="assess-guided-group" key={group}><h4>{group}</h4>{definitions.filter(m=>measurementGroup(m.region)===group).map(m=><button type="button" key={m.key} aria-pressed={selected===m.key} onClick={()=>changeMeasure(m.key,true)}><span>{filled(m.key)?<CheckCircle2 size={17}/>:<span className="bodymap-empty"/>}{m.label}</span><b>{filled(m.key)?readings[m.key]+" cm":"—"}</b></button>)}</div>)}</section>
              </div>
            ) : measureMode === "body" ? (
              <div className="bodymap-layout">
                <section className="bodymap-visual" aria-label="Mapa interativo do corpo humano">
                  <div className="bodymap-mode bodymap-views" role="group" aria-label="Vista do corpo">
                    <button type="button" aria-pressed={bodyView === "front"} onClick={() => setBodyView("front")}>Frente</button>
                    <button type="button" aria-pressed={bodyView === "back"} onClick={() => setBodyView("back")}>Costas</button>
                  </div>
                  <div className="bodymap-sides">
                    <span>{bodyView === "front" ? "Direito" : "Esquerdo"}</span>
                    <span>{bodyView === "front" ? "Esquerdo" : "Direito"}</span>
                  </div>
                  <div className={"bodymap-figure " + bodyView}>
                    <img src="/body-muscles.png" alt="" draggable={false} />
                    {bodyRegions.filter(([region])=>zones[region] && !(bodyView === "back" && region === "abdomen")).map(([region, label]) => {
                      const [x,y,w,h,shape] = zones[region]!;
                      const backShape = bodyView === "back" && region.endsWith("L") ? zones[(region.slice(0,-1)+"R") as BodyRegion]?.[4] : bodyView === "back" && region.endsWith("R") ? zones[(region.slice(0,-1)+"L") as BodyRegion]?.[4] : shape;
                      const options = definitions.filter(m=>m.region===region);
                      const selectedRegion = active.region === region;
                      const done = options.length > 0 && options.every(m=>filled(m.key));
                      return (
                        <button type="button" key={region}
                          className={"bodymap-muscle" + (selectedRegion ? " active" : "") + (done ? " done" : "")}
                          style={{left:(bodyView === "back" ? 100-x-w : x)+"%",top:y+"%",width:w+"%",height:h+"%",clipPath:backShape}}
                          aria-pressed={selectedRegion}
                          aria-label={label + (options.length ? ": selecionar medida" : ": adicionar medida") + (done ? ", preenchida" : "")}
                          title={label}
                          onClick={()=>chooseRegion(region)}
                        />
                      );
                    })}
                  </div>
                  <div className="bodymap-legend">
                    <span><i className="legend-active" /> Selecionada</span>
                    <span><i className="legend-done" /> Preenchida</span>
                    <span><i /> Região disponível</span>
                  </div>
                </section>
                <section className="bodymap-edit">
                  <div className="bodymap-editor">
                    <div className="bodymap-editor-head">
                      <span><Ruler size={15} /> Medida selecionada</span>
                      <div className="bodymap-step">
                        <button type="button" aria-label="Medida anterior" disabled={index === 0} onClick={() => changeMeasure(definitions[index - 1].key)}><ChevronLeft size={17}/></button>
                        <button type="button" aria-label="Próxima medida" disabled={index === definitions.length - 1} onClick={() => changeMeasure(definitions[index + 1].key)}><ChevronRight size={17}/></button>
                      </div>
                    </div>
                    {input(active.key, active.label, "cm", 600)}
                    {custom.some(m=>m.id===active.key) && !originalIds.current.has(active.key) && <button className="custom-remove" type="button" onClick={()=>removeCustom(active.key)}>Remover medida adicionada</button>}
                  </div>
                  <div className="bodymap-summary" aria-label="Resumo das medidas">
                    {definitions.map(({key, label}) => (
                      <button type="button" key={key} aria-pressed={selected === key} className={selected === key ? "active" : ""} onClick={() => changeMeasure(key)}>
                        <span>{filled(key) ? <Check size={14} /> : <span className="bodymap-empty"/>}{label}</span>
                        <b>{filled(key) ? readings[key] + " cm" : "—"}</b>
                      </button>
                    ))}
                  </div>
                </section>
              </div>
            ) : (
              <div className="assess-list-groups">{[...new Set(definitions.map(m=>measurementGroup(m.region)))].map(group=><section key={group}><h4>{group}</h4><div className="bodymap-list">{definitions.filter(m=>measurementGroup(m.region)===group).map(({key,label})=>input(key,label,"cm",600))}</div></section>)}</div>
            )}
          </>
        )}
        {tab === 3 && (
          <>
            <div className="assess-stage-intro"><h3>Acompanhamento do aluno</h3><p>Deixe orientações e, se desejar, defina uma próxima data.</p></div>
            {student.goal && (
              <p className="student-goal">
                <b>Objetivo do cadastro</b>
                {student.goal}
              </p>
            )}
            <div className="assess-two">
              <label>
                Profissional responsável
                <input
                  name="evaluator"
                  value={evaluator}
                  maxLength={90}
                  onChange={(e) => setEvaluator(e.target.value)}
                  placeholder="Nome do avaliador"
                />
              </label>
              <label>
                Próxima avaliação
                <input
                  type="date"
                  name="nextDate"
                  value={nextDate}
                  onChange={(e) => {
                    clear("nextDate");
                    setNextDate(e.target.value);
                  }}
                />
              </label>
            </div>
            <div className="assess-return-options"><span>Atalhos de agendamento</span>{[30,60,90].map(n=><button key={n} type="button" className="btn outline compact" disabled={!quickDate(date,n)} onClick={()=>{setNextDate(quickDate(date,n));clear("nextDate")}}>+{n} dias</button>)}{nextDate&&<button type="button" className="textbtn" onClick={()=>setNextDate("")}>Limpar</button>}</div>
            <label className="assess-note">
              Observações da avaliação
              <textarea
                name="notes"
                value={notes}
                maxLength={1500}
                rows={4}
                placeholder="Registre observações e pontos para a próxima avaliação."
                onChange={(e) => setNotes(e.target.value)}
              />
            </label>
          </>
        )}
        {tab === 2 && (
          <div className="protocol-panel">
            <div className="assess-stage-intro"><h3>Protocolo e observação postural</h3><p>Se o atendimento não incluir essas coletas, avance para a próxima etapa.</p></div>
            <label>Modelo de coleta<select value={protocol} onChange={e=>changeProtocol(e.target.value as AssessmentDraft["protocol"])}>{protocols.map(p=><option key={p}>{p}</option>)}</select></label>
            <p className="helper">Escolha os locais de coleta. Os valores são registrados em milímetros, sem estimar automaticamente o percentual de gordura.</p>
            <h3>Dobras cutâneas</h3>
            <div className="fold-checks">{foldSites.map(([k,label])=><label key={k} className="fold-toggle"><input type="checkbox" checked={foldSelection.includes(k)} onChange={e=>{if(!e.target.checked&&(foldReadings[k]??"").trim()&&!window.confirm("Esta dobra preenchida ficará fora da ficha. Continuar?"))return;setProtocol("Personalizado");setFoldSelection(old=>e.target.checked?[...old,k]:old.filter(x=>x!==k));}}/>{label}</label>)}</div>
            {foldSelection.length>0 && <div className="assess-numbers">{foldSites.filter(([k])=>foldSelection.includes(k)).map(([k,label])=><div className="reading" key={k}><label htmlFor={"fold-"+k}>{label}</label><div className="readingbox"><input id={"fold-"+k} name={"fold-"+k} aria-invalid={issue?.field==="fold-"+k} inputMode="decimal" value={foldReadings[k]??""} onChange={e=>{clear("fold-"+k);setFoldReadings(old=>({...old,[k]:e.target.value}));}} placeholder="—" maxLength={7}/><span>mm</span></div>{previous?.folds?.[k]!=null&&<small className="prior-value">Anterior {assessmentValue(previous.folds[k],"mm")}</small>}</div>)}</div>}
            <h3>Observação postural</h3>
            <p className="helper">Registre observações do profissional, sem classificação diagnóstica automática.</p>
            {postureSites.map(p=><label key={p} className="assess-note">Vista {p.toLowerCase()}<textarea rows={2} maxLength={1500} value={posture[p]} onChange={e=>setPosture(old=>({...old,[p]:e.target.value}))} placeholder="Observações do avaliador"/></label>)}
          </div>
        )}
        {tab===4&&<section className="assess-review">
          <div className="assess-review-banner"><span className="assess-review-icon">{issues.length?<CircleAlert size={28}/>:<CheckCircle2 size={28}/>}</span><div><h3>{issues.length?"Revise os campos destacados":"Avaliação pronta para concluir"}</h3><p>{student.name} · {date?prettyDate(date,true):"Data não informada"} · {method||"Método não informado"}</p></div></div>
          {issues.length>0&&<div className="assess-review-issues" role="alert">{issues.map((v,i)=><button type="button" key={v.field+i} onClick={()=>fail(v.field,v.text,v.tab)}><CircleAlert size={17}/><span>{v.text}</span><ChevronRight size={17}/></button>)}</div>}
          <div className="assess-review-section"><div className="assess-section-head"><h3>Composição corporal</h3><button type="button" className="textbtn" onClick={()=>navigate(0)}>Editar</button></div><div className="assess-review-kpis">{composition.map(([k,label,unit,max])=><div key={k}><small>{label}</small><strong>{readingValid(readings[k],max,k==="fat")?assessmentValue(parseReading(readings[k]),unit):"—"}</strong>{previous?.[k]!=null&&readingValid(readings[k],max,k==="fat")&&<small>Variação {difference(parseReading(readings[k]),previous[k],unit)}</small>}</div>)}</div></div>
          <div className="assess-review-section"><div className="assess-section-head"><h3>Medidas · {completed}/{definitions.length}</h3><button type="button" className="textbtn" onClick={()=>navigate(1)}>Editar</button></div>{completed?<div className="assess-review-measures">{definitions.filter(m=>filled(m.key)).map(m=><div key={m.key}><span>{m.label}</span><b>{readings[m.key]} cm</b></div>)}</div>:<p className="helper">Nenhuma circunferência informada.</p>}</div>
          <div className="assess-review-section"><div className="assess-section-head"><h3>Dobras e postura</h3><button type="button" className="textbtn" onClick={()=>navigate(2)}>Editar</button></div><p className="helper">{protocol} · {foldsCount} dobras registradas · {postCount} vistas com observações</p>{foldsCount>0&&<div className="assess-review-measures">{foldSites.filter(([k])=>foldSelection.includes(k)&&readingValid(foldReadings[k],100)).map(([k,l])=><div key={k}><span>{l}</span><b>{foldReadings[k]} mm</b></div>)}</div>}{postureSites.filter(k=>!!posture[k].trim()).map(k=><p className="assess-review-note" key={k}><b>{k}:</b> {posture[k]}</p>)}</div>
          <div className="assess-review-section"><div className="assess-section-head"><h3>Acompanhamento</h3><button type="button" className="textbtn" onClick={()=>navigate(3)}>Editar</button></div><p className="helper">Avaliador: {evaluator.trim()||"Não informado"} · Próxima avaliação: {nextDate?prettyDate(nextDate,true):"Não definida"}</p>{notes.trim()&&<p className="assess-review-note">{notes}</p>}</div>
          <p className="helper">Campos não coletados serão mantidos sem leitura, não como zero. Ao concluir, a ficha passa a integrar o histórico e os gráficos do aluno.</p>
        </section>}
        {issue && tab === issue.tab && (
          <p className="assess-warning" role="alert">{issue.text}</p>
        )}
        {draftError&&<p className="assess-warning" role="alert">{draftError}</p>}
        {draftNotice&&!dirty&&<p className="club-success" role="status"><Check size={16}/>{draftNotice}</p>}
      </div>
      {saveError&&<div className="assess-save-error" role="alert">{saveError}</div>}
      <footer className="formfoot assess-actions assess-wizard-footer">
        <div className="assess-footer-secondary">{tab>0&&<button type="button" className="btn outline" disabled={busy||draftBusy} onClick={()=>navigate(tab-1)}><ArrowLeft size={17}/> Voltar</button>}<button type="button" className="btn outline assess-draft-button" disabled={!draftAvailable||busy||draftBusy||finalizing} onClick={()=>void saveDraft()}><Cloud size={17}/>{draftBusy?"Salvando…":"Salvar rascunho"}</button></div>
        <div className="assess-footer-primary"><span className="helper">{tab===4?"Confira antes de concluir":tab===0?"Peso e data obrigatórios":"Etapa opcional"}</span><button className="btn lime" type="submit" disabled={busy||draftBusy||finalizing}>{tab===4?<Save size={17}/>:<ArrowRight size={17}/>} {busy||finalizing?"Salvando…":tab===4?"Concluir avaliação":tab===3?"Revisar":"Avançar"}</button></div>
      </footer>
    </form>
  );
}

function ResultTable({
  title,
  rows,
  compare,
}: {
  title: string;
  rows: ResultRow[];
  compare: boolean;
}) {
  const recorded=rows.filter(r=>r.current!=null||r.previous!=null);
  return (
    <section className="results-section">
      <h3>{title}</h3>
      {!recorded.length?<p className="helper">Nenhuma leitura registrada.</p>:<>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Indicador</th>
              {compare && <th scope="col">Anterior</th>}
              <th scope="col">Atual</th>
              {compare && <th scope="col">Variação</th>}
            </tr>
          </thead>
          <tbody>
            {recorded.map((r) => (
              <tr key={r.label}>
                <th scope="row">{r.label}</th>
                {compare && <td>{assessmentValue(r.previous, r.unit)}</td>}
                <td>
                  <strong>{assessmentValue(r.current, r.unit)}</strong>
                </td>
                {compare && (
                  <td>{difference(r.current, r.previous, r.unit)}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div></>}
    </section>
  );
}
export function AssessmentReport({
  value,
  previous,
  student,
}: {
  value: Assessment;
  previous?: Assessment;
  student: Student;
}) {
  const rows = assessmentRows(value, previous);
  const masses=derivedComposition(value.weight,value.fat);
  return (
    <div className="assessment-report">
      <header className="report-head">
        <div className="report-icon">
          <Activity size={25} />
        </div>
        <div>
          <h2>{student.name}</h2>
          <p>
            {prettyDate(value.date, true)}
            {value.method && " · " + value.method}
          </p>
        </div>
      </header>
      <p className="report-reference">
        <History size={15} />
        {previous
          ? "Comparação com " +
            prettyDate(previous.date, true) +
            (previous.method && previous.method !== value.method
              ? " · " + previous.method
              : "")
          : "Primeira avaliação registrada até esta data."}
      </p>
      <section className="assess-report-overview" aria-label="Resumo da avaliação">
        <div className="assess-report-kpis">{composition.map(([key,label,unit])=><div key={key}><small>{label}</small><strong>{assessmentValue(value[key],unit)}</strong>{previous?.[key]!=null&&value[key]!=null&&<span>Variação {difference(value[key],previous[key],unit)}</span>}</div>)}</div>
        {masses.fatMass!=null&&masses.leanMass!=null&&value.fat!=null&&<div className="assess-report-composition"><h3>Distribuição estimada da massa corporal</h3><div className="assess-mass-bar" role="img" aria-label={assessmentValue(masses.fatMass,"kg")+" de gordura e "+assessmentValue(masses.leanMass,"kg")+" de massa livre de gordura"}><span style={{width:value.fat+"%"}}/><span style={{width:100-value.fat+"%"}}/></div><div className="assess-mass-legend"><div><i/><span>Massa de gordura<strong>{assessmentValue(masses.fatMass,"kg")}</strong></span></div><div><i/><span>Massa livre de gordura<strong>{assessmentValue(masses.leanMass,"kg")}</strong></span></div></div><p className="helper">Estimativa a partir das leituras registradas; massa livre de gordura não equivale à massa muscular.</p></div>}
        {previous&&previous.method!==value.method&&<p className="assess-warning">Os métodos de avaliação são diferentes. Compare as leituras com cautela.</p>}
      </section>
      <ResultTable
        title="Composição corporal"
        rows={rows.physical}
        compare={!!previous}
      />
      <ResultTable
        title="Medidas corporais"
        rows={rows.measures}
        compare={!!previous}
      />
      {rows.folds.length>0 && <ResultTable title="Dobras cutâneas (mm)" rows={rows.folds} compare={!!previous}/>}
      {rows.asymmetry.some(r=>r.current!=null||r.previous!=null) && <><ResultTable title="Diferença entre lados (valor absoluto)" rows={rows.asymmetry} compare={!!previous}/><p className="helper">Diferenças de circunferência não constituem um diagnóstico.</p></>}
      {value.protocol && <p className="report-reference">Protocolo: {value.protocol}</p>}
      {value.posture && postureSites.some(p=>value.posture?.[p]) && <section className="results-section"><h3>Observação postural</h3><dl className="followup">{postureSites.filter(p=>value.posture?.[p]).map(p=><div key={p}><dt>Vista {p.toLowerCase()}</dt><dd>{value.posture?.[p]}</dd></div>)}</dl></section>}
      {(value.evaluator || value.nextDate || value.notes) && (
        <section className="results-section">
          <h3>Acompanhamento</h3>
          <dl className="followup">
            {value.evaluator && (
              <>
                <dt>Profissional responsável</dt>
                <dd>{value.evaluator}</dd>
              </>
            )}
            {value.nextDate && (
              <>
                <dt>Próxima avaliação</dt>
                <dd>{prettyDate(value.nextDate, true)}</dd>
              </>
            )}
            {value.notes && (
              <>
                <dt>Observações</dt>
                <dd>{value.notes}</dd>
              </>
            )}
          </dl>
        </section>
      )}
    </div>
  );
}
