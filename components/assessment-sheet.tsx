"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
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
import type { SaveEntry } from "./gym-forms";

const sections = [
  ["Composição", Scale],
  ["Medidas", Ruler],
  ["Acompanhamento", ClipboardCheck],
  ["Protocolo", ClipboardList],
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
const defaultDefinitions: Definition[] = dims.map(([key,label]) => ({key,label,region:key}));
function customCatalog(value: Assessment | undefined, list: Assessment[], studentId: string) {
  const result = new Map<string, CustomMeasurement>();
  const relevant = list.filter(a => a.studentId === studentId && (!value || a.date <= value.date)).sort((a,b)=>a.date.localeCompare(b.date));
  for (const a of relevant) for (const m of a.customMeasures ?? []) result.set(m.id, {...m, value:null});
  for (const m of value?.customMeasures ?? []) result.set(m.id,m);
  return [...result.values()].slice(0,30);
}
type Issue = { field: string; text: string; tab: number };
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
}: {
  value?: Assessment;
  student: Student;
  existing: Assessment[];
  save: SaveEntry;
  busy: boolean;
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
    [evaluator, setEvaluator] = useState(value?.evaluator || ""),
    [notes, setNotes] = useState(value?.notes || ""),
    [nextDate, setNextDate] = useState(value?.nextDate || ""),
    [issue, setIssue] = useState<Issue | null>(null),
    [selected, setSelected] = useState<string>("chest"),
    [adding, setAdding] = useState(false),
    [newLabel, setNewLabel] = useState(""),
    [newRegion, setNewRegion] = useState<BodyRegion>("other"),
    [customError, setCustomError] = useState(""),
    [bodyView, setBodyView] = useState<"front" | "back">("front"),
    [measureMode, setMeasureMode] = useState<"body" | "list">("body");
  const definitions: Definition[] = [...defaultDefinitions, ...custom.map(m => ({key:m.id,label:m.label,region:m.region}))];
  const originalIds = useRef(new Set(custom.map(m=>m.id)));
  const allSpecification = [...specification, ...custom.map(m=>[m.id,m.label,"cm",600] as const)];
  const form = useRef<HTMLFormElement>(null);
  const previous = previousAssessment(existing, student.id, date, value?.id);
  const calculated = derivedComposition(
    parseReading(readings.weight),
    parseReading(readings.fat),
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
  function clear(field: string) {
    if (issue?.field === field) setIssue(null);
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
            autoComplete="off"
            maxLength={9}
            placeholder="—"
          />
          <span>{unit}</span>
        </div>
        {old != null && (
          <small id={"prior-" + key} className="prior-value">
            Anterior {assessmentValue(old, unit)}
            {valid && <b> · {difference(n, old, unit)}</b>}
          </small>
        )}
      </div>
    );
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (adding) { setTab(1); setCustomError("Inclua a medida ou cancele antes de salvar."); return; }
    if (!date || date > today())
      return fail("date", "Informe uma data de avaliação até hoje.", 0);
    if (duplicate)
      return fail(
        "date",
        "Já existe uma ficha nesta data. Escolha outra data ou edite a ficha pelo histórico.",
        0,
      );
    const parsed = {} as Record<string, number | null>;
    for (const [key, label, , max] of allSpecification) {
      const n = parseReading(readings[key] ?? "");
      parsed[key] = n;
      if (key === "weight" && n === null)
        return fail(key, "Informe o peso corporal para salvar a avaliação.", 0);
      if (
        n !== null &&
        (!Number.isFinite(n) || n < (key === "fat" ? 0 : 0.01) || n > max)
      ) {
        return fail(
          key,
          label +
            " deve ficar entre " +
            (key === "fat" ? "0" : "0,01") +
            " e " +
            max +
            ", com até duas casas decimais.",
          composition.some(([k]) => k === key) ? 0 : 1,
        );
      }
    }
    const folds: NonNullable<Assessment["folds"]> = {};
    for (const key of foldSelection) {
      const n = parseReading(foldReadings[key] ?? "");
      if (n !== null && (!Number.isFinite(n) || n < 0.01 || n > 100))
        return fail("fold-"+key,"Informe uma dobra entre 0,01 e 100 mm, com até duas casas decimais.",3);
      folds[key] = n;
    }
    if (parsed.muscle != null && parsed.muscle > parsed.weight!)
      return fail(
        "muscle",
        "A massa muscular não pode ultrapassar o peso corporal.",
        0,
      );
    if (nextDate && nextDate <= date)
      return fail(
        "nextDate",
        "Escolha uma reavaliação posterior à data desta ficha.",
        2,
      );
    setIssue(null);
    await save({
      kind: "assessment",
      id: value?.id || crypto.randomUUID(),
      studentId: student.id,
      date,
      method,
      weight: parsed.weight!,
      muscle: parsed.muscle,
      fat: parsed.fat,
      height: parsed.height,
      evaluator: evaluator.trim() || undefined,
      nextDate: nextDate || null,
      notes: notes.trim(),
      measures: Object.fromEntries(dims.map(([key]) => [key, parsed[key]])),
      protocol, foldSelection, folds, posture,
      customMeasures: custom.map(m=>({...m,value:parsed[m.id] ?? null})),
    });
  }
  const filled = (key: string) => {
    const n = parseReading(readings[key] ?? "");
    return n != null && Number.isFinite(n) && n >= 0.01 && n <= 600;
  };
  const completed = definitions.filter(m => filled(m.key)).length;
  const index = Math.max(0, definitions.findIndex(m => m.key === selected));
  const active = definitions[index];
  function changeMeasure(key: string) {
    setSelected(key);
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 560px)").matches) {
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
  const displayMethods =
    method && !methods.includes(method) ? [method, ...methods] : methods;
  return (
    <form ref={form} className="assessment-form" onSubmit={submit} noValidate>
      <div
        className="assess-tabs"
        role="group"
        aria-label="Seções da avaliação"
      >
        {sections.map(([label, Icon], i) => (
          <button
            className={i === tab ? "chosen" : ""}
            aria-pressed={i === tab}
            type="button"
            key={label}
            onClick={() => setTab(i)}
          >
            <Icon size={17} />
            {label}
          </button>
        ))}
      </div>
      <div className="assess-body">
        {tab === 0 && (
          <>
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
                    <> · Método anterior: {previous.method}</>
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
            <h3>Composição corporal</h3>
            <div className="assess-numbers">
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
          </>
        )}
        {tab === 1 && (
          <>
            <div className="bodymap-heading">
              <div>
                <h3>Medidas corporais</h3>
                <p>{measureMode === "body" ? "Toque nos músculos para selecionar ou adicionar uma medida." : "Preencha as circunferências em centímetros."}</p>
              </div>
              <div className="bodymap-mode" role="group" aria-label="Modo de preenchimento">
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
            {measureMode === "body" ? (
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
                    {custom.some(m=>m.id===active.key) && !originalIds.current.has(active.key) && <button className="custom-remove" type="button" onClick={()=>{setCustom(old=>old.filter(m=>m.id!==active.key));setSelected("chest");}}>Remover medida adicionada</button>}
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
              <div className="bodymap-list">{definitions.map(({key, label}) => input(key, label, "cm", 600))}</div>
            )}
          </>
        )}
        {tab === 2 && (
          <>
            <h3>Acompanhamento do aluno</h3>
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
        {tab === 3 && (
          <div className="protocol-panel">
            <h3>Protocolo de avaliação</h3>
            <label>Modelo de coleta<select value={protocol} onChange={e=>{
              const p=e.target.value as NonNullable<Assessment["protocol"]>;
              setProtocol(p);
              if(p==="Dobras — 7 pontos") setFoldSelection(foldSites.slice(0,7).map(([k])=>k));
              else if(p==="Circunferências") setFoldSelection([]);
            }}>{protocols.map(p=><option key={p}>{p}</option>)}</select></label>
            <p className="helper">Escolha os locais de coleta. Os valores são registrados em milímetros, sem estimar automaticamente o percentual de gordura.</p>
            <h3>Dobras cutâneas</h3>
            <div className="fold-checks">{foldSites.map(([k,label])=><label key={k} className="fold-toggle"><input type="checkbox" checked={foldSelection.includes(k)} onChange={e=>{setProtocol("Personalizado");setFoldSelection(old=>e.target.checked?[...old,k]:old.filter(x=>x!==k));}}/>{label}</label>)}</div>
            {foldSelection.length>0 && <div className="assess-numbers">{foldSites.filter(([k])=>foldSelection.includes(k)).map(([k,label])=><div className="reading" key={k}><label htmlFor={"fold-"+k}>{label}</label><div className="readingbox"><input id={"fold-"+k} name={"fold-"+k} inputMode="decimal" value={foldReadings[k]??""} onChange={e=>{clear("fold-"+k);setFoldReadings(old=>({...old,[k]:e.target.value}));}} placeholder="—" maxLength={7}/><span>mm</span></div>{previous?.folds?.[k]!=null&&<small className="prior-value">Anterior {assessmentValue(previous.folds[k],"mm")}</small>}</div>)}</div>}
            <h3>Observação postural</h3>
            <p className="helper">Registre observações do profissional, sem classificação diagnóstica automática.</p>
            {postureSites.map(p=><label key={p} className="assess-note">Vista {p.toLowerCase()}<textarea rows={2} maxLength={1500} value={posture[p]} onChange={e=>setPosture(old=>({...old,[p]:e.target.value}))} placeholder="Observações do avaliador"/></label>)}
          </div>
        )}
        {issue && tab === issue.tab && (
          <p className="assess-warning" role="alert">
            {issue.text}
          </p>
        )}
      </div>
      <footer className="formfoot assess-actions">
        <span>
          {tab === 0 ? "* Campos obrigatórios" : "Preenchimento opcional"}
        </span>
        <button className="btn lime" type="submit" disabled={busy}>
          <Save size={16} />
          {busy ? "Salvando…" : "Salvar avaliação"}
        </button>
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
  return (
    <section className="results-section">
      <h3>{title}</h3>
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
            {rows.map((r) => (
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
      </div>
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
