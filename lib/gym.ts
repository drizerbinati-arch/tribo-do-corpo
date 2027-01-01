import { z } from "zod";
const key = z.string().min(1).max(160);
const short = z.string().trim().min(1).max(90);
const optionalText = z.string().trim().max(1500);
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (s) =>
      !Number.isNaN(Date.parse(s)) &&
      new Date(s).toISOString().slice(0, 10) === s,
  );
const number = z.number().finite();
const measure = number.positive().max(600).nullable();
// Preferência de representação visual, sem classificação clínica.
export const illustrationProfiles = ["neutral", "feminine", "masculine"] as const;
export type IllustrationProfile = (typeof illustrationProfiles)[number];
export const illustrationLabels:Record<IllustrationProfile,string> = {neutral:"Neutro",feminine:"Feminino",masculine:"Masculino"};
export function workoutProfile(student?:IllustrationProfile,plan?:IllustrationProfile):IllustrationProfile {
  const v=plan??student;
  return v==="feminine"||v==="masculine"?v:"neutral";
}
const student = z.object({
  kind: z.literal("student"),
  id: key,
  name: short,
  goal: optionalText,
  goalDate: day.nullable().optional(),
  goalStatus: z.enum(["Em andamento","Atingida","A revisar"]).optional(),
  notes: optionalText,
  demo: z.boolean(),
  illustrationProfile: z.enum(illustrationProfiles).optional(),
  instructor: z.string().trim().max(90).optional(),
  unit: z.string().trim().max(90).optional(),
  membership: z.object({plan:z.string().trim().max(90),fee:number.min(0).max(100000),status:z.enum(["Ativo","Pendente","Pausado"]),due:day.nullable()}).optional(),
});
export const dims = [
  ["chest", "Peitoral"],
  ["waist", "Cintura"],
  ["hip", "Quadril"],
  ["armL", "Braço esquerdo"],
  ["armR", "Braço direito"],
  ["thighL", "Coxa esquerda"],
  ["thighR", "Coxa direita"],
  ["calfL", "Panturrilha esquerda"],
  ["calfR", "Panturrilha direita"],
] as const;
// Additional measurements are stored with a stable ID and anatomical region.
export const bodyRegions = [
  ...dims,
  ["neck", "Pescoço"],
  ["shoulderL", "Ombro esquerdo"],
  ["shoulderR", "Ombro direito"],
  ["forearmL", "Antebraço esquerdo"],
  ["forearmR", "Antebraço direito"],
  ["abdomen", "Abdômen"],
  ["other", "Outra região / sem marcação"],
] as const;
export type BodyRegion = (typeof bodyRegions)[number][0];
const customMeasurement = z.object({
  id: z.string().uuid(),
  label: short,
  region: z.enum(bodyRegions.map(([key]) => key) as [BodyRegion, ...BodyRegion[]]),
  value: measure,
});
export type CustomMeasurement = z.infer<typeof customMeasurement>;
export const foldSites = [
  ["triceps","Tríceps"],["subscapular","Subescapular"],["chest","Peitoral"],
  ["axillary","Axilar média"],["suprailiac","Supra-ilíaca"],["abdominal","Abdominal"],
  ["thigh","Coxa"],["calf","Panturrilha"],["biceps","Bíceps"],
] as const;
export const postureSites = ["Frontal","Lateral","Posterior"] as const;
export type FoldKey = (typeof foldSites)[number][0];
export const protocols = ["Circunferências","Dobras — 7 pontos","Personalizado"] as const;
const assessment = z.object({
  kind: z.literal("assessment"),
  id: key,
  studentId: key,
  date: day,
  weight: number.positive().max(600),
  height: number.positive().max(300).nullable().optional(),
  evaluator: short.optional(),
  nextDate: day.nullable().optional(),
  muscle: measure,
  fat: number.min(0).max(100).nullable(),
  method: optionalText,
  notes: optionalText,
  protocol: z.enum(protocols).optional(),
  foldSelection: z.array(z.enum(foldSites.map(([k])=>k) as [FoldKey,...FoldKey[]])).max(foldSites.length).optional(),
  folds: z.record(z.enum(foldSites.map(([k])=>k) as [FoldKey,...FoldKey[]]),number.positive().max(100).nullable()).optional(),
  posture: z.object({Frontal:optionalText,Lateral:optionalText,Posterior:optionalText}).optional(),
  customMeasures: z.array(customMeasurement).max(30).refine(items => new Set(items.map(x => x.id)).size === items.length).optional(),
  measures: z.record(
    z.enum(dims.map((d) => d[0]) as [string, ...string[]]),
    measure,
  ),
});
// Cadastro técnico em cm e kg. Mantém compatibilidade com o acervo anterior.
export const controls = ["Banco","Encosto","Polia","Apoio de pernas","Apoio de braços","Plataforma","Limitador","Guidão","Selim","Rolo","Alavanca"] as const;
const units = ["posição","cm","°"] as const;
const decimal = number.refine(x=>Math.abs(x*100-Math.round(x*100))<1e-7,"Use até duas casas decimais.");
const physical = number.positive().max(10000).and(decimal).optional();
const dim = number.min(10).max(10000).and(decimal).optional();
const reading = number.min(-360).max(10000).and(decimal);
const control = z.object({part:z.enum(controls),unit:z.enum(units)});
export const machineSetting = control.extend({value:reading});
const ranges = control.extend({min:reading,max:reading,step:physical});
export type Setting=z.infer<typeof machineSetting>;
export type Scale={levels?:number[];min:number;max:number;step?:number};
export type Adjustment=z.infer<typeof ranges>;
export const numPT=(n:number)=>n.toLocaleString("pt-BR",{maximumFractionDigits:2});
export const ticks=(x:number)=>Math.round(x*100);
export function onScale(x:number,s:Scale){
 if(s.levels)return s.levels.includes(x);
 return Number.isFinite(x)&&Math.abs(x*100-ticks(x))<1e-7&&x>=s.min&&x<=s.max&&(!s.step||(ticks(x)-ticks(s.min))%ticks(s.step)===0);
}
export function nextTick(x:number,s:Scale,dir:1|-1){
 if(!Number.isFinite(x))return undefined;
 if(s.levels)return dir===1?s.levels.find(v=>v>x):[...s.levels].reverse().find(v=>v<x);
 if(!s.step)return undefined;
 const units=(ticks(x)-ticks(s.min))/ticks(s.step);
 const value=(ticks(s.min)+(dir===1?Math.floor(units)+1:Math.ceil(units)-1)*ticks(s.step))/100;
 return onScale(value,s)?value:undefined;
}
export function rangeLabel(s:Scale,unit:string){
 const label=unit==="posição"?"":unit==="°"?"°":" "+unit;
 return numPT(s.min)+"–"+numPT(s.max)+label+(s.levels?" · "+s.levels.length+" cargas":s.step?" · passo "+numPT(s.step)+label:"");
}
export const specsSchema=z.object({
 width:dim,depth:dim,height:dim,mass:physical,capacity:physical,
 load:z.object({levels:z.array(number.min(0).max(2000).and(decimal)).min(2).max(150).optional(),min:number.min(0).max(2000).and(decimal),max:number.positive().max(2000).and(decimal),step:physical}).optional(),
 adjust:z.array(ranges).max(controls.length)
}).superRefine((spec,ctx)=>{
 const fail=(message:string)=>ctx.addIssue({code:"custom",message});
 const list=spec.load?.levels;
 if(list&&(spec.load!.step!=null||list[0]!==spec.load!.min||list.at(-1)!==spec.load!.max||list.some((n,i)=>i>0&&n<=list[i-1])))
  fail("Use cargas diferentes em ordem crescente e sem passo fixo.");
 if(new Set(spec.adjust.map(x=>x.part)).size!==spec.adjust.length)fail("Cada regulagem pode ser cadastrada uma vez.");
 for(const s of [...spec.adjust,...(spec.load?[spec.load]:[])]){
  const name="part" in s?s.part:"Carga";
  if(s.min>=s.max)fail(name+" · o máximo deve superar o mínimo.");
  else if(!onScale(s.max,s))fail(name+" · o passo precisa alcançar o valor máximo a partir do mínimo.");
  if("unit" in s){
   if(s.unit!=="°"&&s.min<0)fail(name+" · use valores positivos ou zero.");
   if(s.unit==="°"&&s.max>360)fail(name+" · o limite é 360°.");
   if(s.unit==="posição"&&![s.min,s.max,s.step??1].every(Number.isInteger))fail(name+" · use posições inteiras.");
  }
 }
});
export type Specs=z.infer<typeof specsSchema>;
export function validSetting(x:Setting,spec?:Specs){
 const s=spec?.adjust.find(a=>a.part===x.part&&a.unit===x.unit);
 return !!s&&onScale(x.value,s)&&(x.unit!=="posição"||Number.isInteger(x.value));
}
export function setupIssue(kg:number,settings:Setting[]|undefined,spec?:Specs){
 const bad=settings?.find(x=>!validSetting(x,spec));
 if(bad)return bad.part+" fora das regulagens do aparelho.";
 if(spec?.load&&!onScale(kg,spec.load))return "Carga fora da escala de "+rangeLabel(spec.load,"kg")+".";
 return "";
}
export function settingText(x:Setting){
 return x.part+" "+(x.unit==="posição"?"nº ":"")+numPT(x.value)+(x.unit==="posição"?"":x.unit==="°"?"°":" cm");
}
const machine = z.object({
  icon:z.enum(["esteira", "spinning", "reclinada", "eliptico", "bike", "escada", "remo", "hack", "leg-horizontal", "leg", "flexora-mesa", "flexora", "extensora", "adutora", "abdutora", "panturrilha", "gluteo", "smith", "rack", "inclinado", "supino", "banco", "scott", "peck", "peito", "ombros", "cross", "remada", "puxada", "polia", "barra-fixa", "abdominal", "halter", "anilha", "kettlebell", "colchonete", "estacao"]).optional(),
  imageKey:z.string().uuid().optional(),
  specs:specsSchema.optional(),
  kind: z.literal("machine"),
  id: key,
  name: short,
  area: short,
  status: z.enum(["Disponível", "Em revisão", "Em manutenção"]),
  nextCheck: day.nullable().optional(),
  checks: z
    .array(
      z.object({
        date: day,
        status: z.enum(["Disponível", "Em revisão", "Em manutenção"]),
        note: optionalText,
      }),
    )
    .max(500),
});
const exercise = z.object({
  settings:z.array(machineSetting).max(controls.length).refine(xs=>new Set(xs.map(x=>x.part)).size===xs.length).optional(),
  id: key,
  name: short,
  machineId: z.string().max(160),
  alternativeId: key.optional(),
  sets: number.int().min(1).max(50),
  reps: short,
  kg: number.min(0).max(2000),
  rest: number.int().min(0).max(1800),
  guide: z.string().max(500).optional(),
  // Ausente nas fichas antigas. Identificadores não reconhecidos nunca selecionam uma pose.
  movementId: z.string().regex(/^[a-zA-Z0-9]{1,40}$/).optional(),
});
const plan = z.object({
  kind: z.literal("plan"),
  id: key,
  studentId: key,
  name: short,
  focus: short,
  reviewDate: day.nullable().optional(),
  minutes: number.int().positive().max(600),
  days: z.array(number.int().min(0).max(6)).max(7),
  exercises: z.array(exercise).min(1).max(60),
  illustrationProfile: z.enum(illustrationProfiles).optional(),
  notes: optionalText,
});
export const levels=["Muito fácil","Fácil","Moderado","Difícil","Muito difícil","Dor ou desconforto"] as const;
export const setEntry=z.object({kg:number.min(0).max(2000),reps:z.string().trim().min(1).max(90).refine(r=>!/^(?:0+|[-−].*)$/.test(r))});
export const responseEntry=z.object({level:z.enum(levels),note:z.string().trim().max(300)});
export type Round=z.infer<typeof setEntry>;
export type Feedback=z.infer<typeof responseEntry>;
export const feedbackEntry=responseEntry.extend({at:z.string().datetime(),readAt:z.string().datetime().optional()});
export function summarizeRounds(rounds:Round[]){
  if(!rounds.length)throw Error("Informe uma série.");
  const reps=rounds.every(r=>r.reps===rounds[0].reps)?rounds[0].reps:"variadas";
  return {rounds,sets:rounds.length,reps,kg:Math.max(...rounds.map(r=>r.kg))};
}
const session = z.object({
  kind: z.literal("session"),
  id: key,
  studentId: key,
  planId: key,
  name: short,
  date: day,
  items: z
    .array(
      exercise.extend({
        done:z.boolean(), machineName:z.string().max(90),
        rounds:z.array(setEntry).min(1).max(50).optional(),
        feedback:feedbackEntry.optional()
      }).transform(e=>e.rounds?{...e,...summarizeRounds(e.rounds)}:e),
    )
    .min(1)
    .max(60),
});
const checkin = z.object({kind:z.literal("checkin"),id:key,studentId:key,date:day});
export const entrySchema = z.discriminatedUnion("kind", [
  student,
  assessment,
  machine,
  plan,
  session,
  checkin,
]);
export type Entry = z.infer<typeof entrySchema>;
export type Student = Extract<Entry, { kind: "student" }>;
export type Plan = Extract<Entry, { kind: "plan" }>;
export type Assessment = Extract<Entry, { kind: "assessment" }>;
export type Machine = Extract<Entry, { kind: "machine" }>;
export type Checkin = Extract<Entry,{kind:"checkin"}>;
export type Session = Extract<Entry, { kind: "session" }>;
export type Row = { data: Entry; version: number };
export const week = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(
    new Date(),
  );
export function shift(date: string, days: number) {
  const t = new Date(date + "T12:00:00Z");
  t.setUTCDate(t.getUTCDate() + days);
  return t.toISOString().slice(0, 10);
}
export const weekdays = (date: string) =>
  new Date(date + "T12:00:00Z").getUTCDay();
export function prettyDate(d: string, full = false) {
  return new Date(d + "T12:00:00Z").toLocaleDateString(
    "pt-BR",
    full
      ? { day: "2-digit", month: "long", year: "numeric" }
      : { day: "2-digit", month: "short" },
  );
}
export const fmt = (n: number | null | undefined, digits = 1) =>
  n == null
    ? "—"
    : n.toLocaleString("pt-BR", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      });
export function sessionFor(
  plan: Plan,
  date: string,
  machines: Machine[],
): Session {
  return {
    kind: "session",
    id: "sess-" + plan.id + "-" + date,
    studentId: plan.studentId,
    planId: plan.id,
    name: plan.name,
    date,
    items: plan.exercises.map((e) => ({
      ...e,
      done: false,
      machineName:
        machines.find((m) => m.id === e.machineId)?.name || "Peso livre",
    })),
  };
}
export function demoData(date: string): Entry[] {
  const student: Student = {
    kind: "student",
    id: "aluno-lucas",
    name: "Lucas Almeida",
    goal: "Hipertrofia e recomposição corporal",
    notes: "Ficha de demonstração.",
    demo: true,
  };
  const machines: Machine[] = [
    ["Supino articulado", "Peitoral"],
    ["Puxador alto", "Costas"],
    ["Remada baixa", "Costas"],
    ["Desenvolvimento", "Ombros"],
    ["Polia ajustável", "Braços"],
    ["Leg press 45°", "Pernas"],
    ["Cadeira extensora", "Pernas"],
  ].map(([name, area], i) => ({
    kind: "machine",
    id: "maq-" + i,
    name,
    area,
    status: "Disponível",
    checks: [],
  }));
  const assessments: Assessment[] = [
    83.6, 83.1, 82.3, 82.5, 81.0, 80.1, 79.2, 78.4,
  ].map((weight, i) => ({
    kind: "assessment",
    id: "aval-" + i,
    studentId: student.id,
    date: shift(date, (i - 7) * 8),
    weight,
    muscle: [31.6, 31.9, 32.2, 32.7, 33.1, 33.8, 34.1, 34.8][i],
    fat: [23.8, 23.4, 22.9, 22.4, 21.8, 21.2, 20.4, 19.6][i],
    method: "Bioimpedância",
    notes: "",
    measures: {
      chest: 100 + i * 0.4,
      waist: 91 - i * 0.7,
      hip: 100 - i * 0.2,
      armL: 32 + i * 0.3,
      armR: 32.4 + i * 0.3,
      thighL: 55 + i * 0.3,
      thighR: 55.3 + i * 0.3,
      calfL: 36 + i * 0.1,
      calfR: 36.2 + i * 0.1,
    },
  }));
  const a: Plan = {
    kind: "plan",
    id: "plano-a",
    studentId: student.id,
    name: "Treino A",
    focus: "Superiores",
    minutes: 50,
    days: [1, 3, 5, weekdays(date)].filter((n, i, a) => a.indexOf(n) === i),
    notes: "",
    exercises: [
      "Supino máquina",
      "Puxada frontal",
      "Remada baixa",
      "Desenvolvimento",
      "Rosca direta",
      "Tríceps na polia",
    ].map((name, i) => ({
      id: "ex-a" + i,
      name,
      machineId: i === 4 ? "" : "maq-" + (i === 5 ? 4 : i),
      sets: i === 0 ? 4 : 3,
      reps: i === 0 ? "10" : "12",
      kg: [40, 45, 35, 20, 12, 20][i],
      rest: 60,
    })),
  };
  const b: Plan = {
    ...a,
    id: "plano-b",
    name: "Treino B",
    focus: "Inferiores",
    minutes: 45,
    days: [2, 4, 6].filter((n) => !a.days.includes(n)),
    exercises: [
      "Leg press",
      "Extensão de joelhos",
      "Agachamento com halter",
    ].map((name, i) => ({
      id: "ex-b" + i,
      name,
      machineId: ["maq-5", "maq-6", ""][i],
      sets: 3,
      reps: "12",
      kg: [80, 30, 18][i],
      rest: 75,
    })),
  };
  const sessions = Array.from({ length: 12 }, (_, i) => {
    let s = sessionFor(i % 2 ? b : a, shift(date, -2 * (i + 1)), machines);
    s.items.forEach((e) => {
      e.done = true;
      e.kg = Math.max(0, e.kg - Math.floor(i / 3) * 1.5);
    });
    return s;
  });
  return [student, ...machines, ...assessments, a, b, ...sessions];
}
