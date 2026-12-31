"use client";
import {useState,type ReactNode} from "react";
import {Armchair,Check,Dumbbell,Minus,Plus,Ruler,Settings2,Trash2,TriangleAlert} from "lucide-react";
import {controls,nextTick,numPT,onScale,rangeLabel,settingText,setupIssue,specsSchema,validSetting,type Adjustment,type Scale,type Setting,type Specs} from "../lib/gym";

const dimensions=["width","depth","height","mass","capacity"] as const;
const labels={width:"Largura",depth:"Comprimento",height:"Altura",mass:"Peso do aparelho",capacity:"Peso máx. do usuário"};
type RangeDraft={min:string;max:string;step:string};
type Draft=Record<typeof dimensions[number],string>&{list:boolean;weights:string;load:RangeDraft;adjust:(RangeDraft&Pick<Adjustment,"part"|"unit">)[]};
const str=(x?:number)=>x===undefined?"":String(x).replace(".",",");
const val=(x:string)=>x.trim()===""?undefined:/^-?\d+(?:[.,]\d{1,2})?$/.test(x.trim())?Number(x.replace(",",".")):NaN;
const fields=(s?:Scale)=>({min:str(s?.min),max:str(s?.max),step:str(s?.step)});
export function fromSpecs(s?:Specs):Draft{
 return {list:!!s?.load?.levels,weights:s?.load?.levels?.map(str).join(" ")??"",width:str(s?.width),depth:str(s?.depth),height:str(s?.height),mass:str(s?.mass),capacity:str(s?.capacity),load:fields(s?.load),adjust:s?.adjust.map(a=>({...a,...fields(a)}))??[]};
}
export function parseSpecs(d:Draft):{value?:Specs;error?:string}{
 const levels=d.list?d.weights.trim().split(/[\s;]+/).map(val):undefined;
 if(levels&&(levels.length<2||levels.length>150||levels.some(n=>n===undefined||!Number.isFinite(n)||n<0||n>2000)))return {error:"Informe de 2 a 150 cargas em kg, separadas por espaços. Use vírgula para decimais."};
 const load=Object.values(d.load).some(x=>x.trim());
 if(!levels&&!load&&!d.adjust.length&&!dimensions.some(k=>d[k].trim()))return {};
 const range=(s:RangeDraft)=>({min:val(s.min),max:val(s.max),step:val(s.step)});
 const raw={...Object.fromEntries(dimensions.map(k=>[k,val(d[k])])),load:levels?{min:levels[0],max:levels.at(-1),levels}:load?range(d.load):undefined,adjust:d.adjust.map(a=>({...a,...range(a)}))};
 const result=specsSchema.safeParse(raw);
 if(result.success)return {value:result.data};
 const issue=result.error.issues[0],k=issue.path[0];
 if(issue.code==="custom")return {error:issue.message};
 if(k==="load")return {error:"Carga · informe mínimo e máximo entre 0 e 2.000 kg. Se houver passo, use um valor positivo."};
 if(k==="adjust")return {error:(d.adjust[Number(issue.path[1])]?.part??"Regulagens")+" · confira mínimo, máximo e passo. Use até duas casas decimais."};
 return {error:labels[k as typeof dimensions[number]]+" · use "+(k==="mass"||k==="capacity"?"um valor positivo em kg":"de 10 a 10.000 cm")+", com até duas casas decimais."};
}
function Field({label,x,unit,change,hint}:{label:string;x:string;unit:string;change:(v:string)=>void;hint?:string}){
 return <label>{label}<span className="mc-field"><input type="text" inputMode="decimal" aria-label={label+(unit?" em "+unit:"")} value={x} maxLength={10} placeholder={hint??"—"} onChange={e=>change(e.target.value)}/><span>{unit}</span></span></label>;
}
function ScaleFields({draft,unit,set}:{draft:RangeDraft;unit:string;set:(v:RangeDraft)=>void}){
 return <div className="mc-grid">{(["min","max","step"] as const).map((key,i)=><Field key={key} x={draft[key]} label={["Mínimo","Máximo","Passo"][i]} unit={unit} change={x=>set({...draft,[key]:x})}/>)}</div>;
}
function Head({icon,children}:{icon:ReactNode;children:ReactNode}){return <div className="mc-head">{icon}<strong>{children}</strong></div>}
function Footprint({draft:d}:{draft:Draft}){
 const [w,l,h]=[d.width,d.depth,d.height].map(v=>val(v)??0);
 const area=w>=10&&w<=10000&&l>=10&&l<=10000?w*l/10000:0;
 const t=area?Math.max(.1,Math.min(1,w/l)):.65,u=area?Math.max(.1,Math.min(1,l/w)):1;
 return <div className="mc-drawing"><svg viewBox="0 0 128 85" aria-hidden="true">
  <g transform={`translate(${55-t*39} ${39-u*28})`} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
   <rect width={78*t} height={56*u} fill="currentColor" fillOpacity=".11" rx="4" strokeDasharray="3 3"/>
   <path d={`M0 ${56*u+8}h${78*t}m0 -3v6M0 ${56*u+5}v6M${78*t+8} 0v${56*u}m-3 0h6M${78*t+5} 0h6`}/>
   <g transform={`translate(${39*t} ${28*u}) scale(${Math.min(t,u)})`} strokeWidth="3"><rect x="-11" y="-21" width="22" height="25" rx="4"/><rect x="-14" y="9" width="28" height="11" rx="4"/><path d="M-18-10h-7v20h7M18-10h7v20h-7"/></g>
  </g></svg><div><small>Área da base</small><b>{area?area.toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:4})+" m²":"— m²"}</b><small>{h>=10&&h<=10000?"Altura de "+numPT(h)+" cm":"Sem área de circulação"}</small></div></div>;
}
export function SpecEditor({draft:d,change}:{draft:Draft;change:(v:Draft)=>void}){
 const [part,choose]=useState<Adjustment["part"]|"">("");
 const available=controls.filter(c=>!d.adjust.some(a=>a.part===c));
 const error=parseSpecs(d).error;
 const patch=(i:number,p:Partial<Draft["adjust"][number]>)=>change({...d,adjust:d.adjust.map((a,j)=>i===j?{...a,...p}:a)});
 function field(k:typeof dimensions[number]){return <Field key={k} label={labels[k]} x={d[k]} unit={k==="mass"||k==="capacity"?"kg":"cm"} change={x=>change({...d,[k]:x})}/>}
 return <section className="mc wide" aria-label="Ficha técnica">
  <Head icon={<Ruler/>}>Medidas e capacidade</Head>
  <p>Use os dados do fabricante. Deixe em branco o que ainda não foi medido.</p>
  <div className="mc-grid">{dimensions.slice(0,3).map(field)}</div>
  <div className="mc-grid mc-two">{dimensions.slice(3).map(field)}</div>
  <Footprint draft={d}/>
  <Head icon={<Dumbbell/>}>Carga de treino</Head>
  <p>Informe a carga total registrada na ficha, em kg. Em máquinas com anilhas, some os dois lados. O passo é a diferença entre duas cargas consecutivas.</p>
  <div className="mc-choice" role="group" aria-label="Escala de carga">
    <button type="button" aria-pressed={!d.list} onClick={()=>change({...d,list:false})}>Intervalo</button>
    <button type="button" aria-pressed={d.list} onClick={()=>change({...d,list:true})}>Pesos exatos</button>
  </div>
  {d.list?<><label>Pesos disponíveis (kg)<textarea rows={2} value={d.weights} onChange={e=>change({...d,weights:e.target.value})} placeholder="5  7,5  10  15  22,5  30" maxLength={1500}/></label>
   <p>Digite em ordem crescente, com um espaço entre os pesos. Use vírgula para decimais.</p></>:<>
   <ScaleFields draft={d.load} unit="kg" set={load=>change({...d,load})}/>
   <p>De 5 a 10 kg com passo de 2,5 kg, as opções são 5 kg, 7,5 kg e 10 kg. Sem carga externa, deixe os campos vazios.</p>
  </>}
  <Head icon={<Settings2/>}>Regulagens disponíveis</Head>
  <p>Cadastre a escala marcada no aparelho. O professor escolhe a posição de cada aluno na ficha.</p>
  {d.adjust.map((a,i)=><div className="mc-line" key={a.part} role="group" aria-label={a.part}>
    <div className="mc-row"><b>{a.part}</b><select aria-label={"Unidade de "+a.part} value={a.unit} onChange={e=>patch(i,{unit:e.target.value as Adjustment["unit"],min:"",max:"",step:e.target.value==="posição"?"1":""})}><option value="posição">Posição</option><option value="cm">Centímetros</option><option value="°">Graus</option></select><button type="button" aria-label={"Remover "+a.part} onClick={()=>change({...d,adjust:d.adjust.filter(x=>x!==a)})}><Trash2/></button></div>
    <ScaleFields draft={a} unit={a.unit==="posição"?"":a.unit} set={p=>patch(i,p)}/>
  </div>)}
  {!!available.length&&<div className="mc-row"><select value={part} aria-label="Nova regulagem" onChange={e=>choose(e.target.value as typeof part)}><option value="">Escolha uma regulagem</option>{available.map(x=><option key={x}>{x}</option>)}</select><button type="button" disabled={!part} onClick={()=>{if(part){change({...d,adjust:[...d.adjust,{part,unit:"posição",min:"",max:"",step:"1"}]});choose("")}}}><Plus/>Adicionar</button></div>}
  {error&&<p className="mc-error" role="alert"><TriangleAlert/>{error}</p>}
 </section>;
}
export function SpecsSummary({spec:s}:{spec?:Specs}){
 if(!s)return null;
 const info=[s.load&&rangeLabel(s.load,"kg"),s.width&&s.depth&&numPT(s.width)+" × "+numPT(s.depth)+" cm",s.height&&"Alt. "+numPT(s.height)+" cm",s.adjust.length?s.adjust.length+" reg.":""].filter(Boolean);
 return info.length?<div className="mc-tags">{info.map(x=><span key={x}>{x}</span>)}</div>:null;
}
function WeightList({levels,kg,choose}:{levels:number[];kg:number;choose:(n:number)=>void}){
 return <select aria-label="Selecionar peso disponível" value={levels.includes(kg)?kg:""} onChange={e=>choose(Number(e.target.value))}>
  <option disabled value="">Escolher peso</option>{levels.map(w=><option value={w} key={w}>{numPT(w)} kg</option>)}
 </select>;
}
export function Prescription({spec,settings=[],kg,set,setKg}:{setKg:(n:number)=>void;spec?:Specs;settings?:Setting[];kg:number;set:(v:Setting[])=>void}){
 if(!spec?.load&&!spec?.adjust.length&&!settings.length)return null;
 const stale=settings.filter(x=>!validSetting(x,spec));
 const error=setupIssue(kg,settings,spec);
 return <div className="mc wide mc-plan">
  <Head icon={<Armchair/>}>Ajustes para este aluno</Head>
  {spec?.load&&<p>Carga total · {rangeLabel(spec.load,"kg")}</p>}
  {spec?.load?.levels&&<WeightList levels={spec.load.levels} kg={kg} choose={setKg}/>}
  {!!stale.length&&<button type="button" onClick={()=>set(settings.filter(x=>validSetting(x,spec)))}>Remover ajustes incompatíveis</button>}
  {!!spec?.adjust.length&&<div className="mc-grid mc-two">{spec.adjust.map(a=>{
   const current=settings.find(x=>x.part===a.part);
   const step=a.step??(a.unit==="posição"?1:.01);
   return <label key={a.part}>{a.part} · {a.unit}<input type="number" inputMode="decimal" min={a.min} max={a.max} step={step} placeholder="Não definido" value={current?.unit===a.unit?current.value:""} onChange={e=>{
    const next=settings.filter(x=>x.part!==a.part);
    if(e.target.value!=="")next.push({part:a.part,unit:a.unit,value:Number(e.target.value)});
    set(next);
   }}/><small>{rangeLabel(a,a.unit)}</small></label>
  })}</div>}
  {error&&<p role="alert" className="mc-error"><TriangleAlert/>{error}</p>}
 </div>;
}
export function StudentSettings({spec,settings=[],kg,compact=false}:{spec?:Specs;settings?:Setting[];kg:number;compact?:boolean}){
 const bad=setupIssue(kg,settings,spec);
 if(!settings.length&&!bad&&(compact||!spec?.load&&!spec?.capacity))return null;
 return <div className="mc mc-student">
  <Head icon={<Settings2/>}>Ajustes da ficha</Head>
  {bad?<p className="mc-error"><TriangleAlert/>A configuração mudou. Confira a ficha com o professor antes de começar.</p>:!!settings.length&&<div className="mc-tags">{settings.map(x=><span key={x.part}><Check/>{settingText(x)}</span>)}</div>}
  {!compact&&<p>{[spec?.load&&"Carga total "+rangeLabel(spec.load,"kg"),spec?.capacity&&"Usuário até "+numPT(spec.capacity)+" kg"].filter(Boolean).join(" · ")}</p>}
 </div>;
}
export function LoadSteps({scale:s,x,change}:{scale:Scale;x:string;change:(v:string)=>void}){
 const n=val(x)??NaN;
 const left=nextTick(n,s,-1),right=nextTick(n,s,1);
 return <aside className="mc mc-steps">
  {(s.step||s.levels)&&<div className="mc-row"><button type="button" disabled={left===undefined} aria-label="Diminuir carga" onClick={()=>change(str(left))}><Minus/></button>{s.levels?<WeightList levels={s.levels} kg={n} choose={v=>change(str(v))}/>:<b>{numPT(s.step!)} kg por passo</b>}<button type="button" disabled={right===undefined} aria-label="Aumentar carga" onClick={()=>change(str(right))}><Plus/></button></div>}
  {!onScale(n,s)&&<p className="mc-error" role="alert">Fora da escala · {rangeLabel(s,"kg")}. Confirme com o professor.</p>}
 </aside>;
}
