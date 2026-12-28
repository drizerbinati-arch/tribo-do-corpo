import {z} from "zod";
import {shift,weekdays,type Entry,type Session} from "./gym";
export const levels=["beginner","junior","experienced","master"] as const;
export type Level=typeof levels[number];
export const levelSchema=z.enum(levels);
export const levelLabels:Record<Level,string>={beginner:"Iniciante",junior:"Júnior",experienced:"Experiente",master:"Master"};
export const levelDescriptions:Record<Level,string>={beginner:"Conhecimento dos aparelhos e fundamentos dos movimentos.",junior:"Desenvolvimento de regularidade e autonomia com orientação.",experienced:"Consistência e domínio técnico dos exercícios da ficha.",master:"Reconhecimento pela trajetória e domínio técnico."};
const daySchema=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(d=>{try{return new Date(d).toISOString().slice(0,10)===d}catch{return false}});
export function elapsed(from:string,to:string){return Math.max(0,Math.floor((Date.parse(to+"T12:00:00Z")-Date.parse(from+"T12:00:00Z"))/86400000))}
const challengeSchema=z.object({title:z.string().trim().min(1).max(100),start:daySchema,end:daySchema,target:z.number().int().min(1).max(365)}).refine(c=>c.end>=c.start&&elapsed(c.start,c.end)<366&&c.target<=elapsed(c.start,c.end)+1,"Confira o período e a meta de dias.");
const ruleSchema=z.object({workouts:z.number().int().min(0).max(3650),days:z.number().int().min(0).max(7300),assessment:z.boolean(),benefits:z.string().trim().max(600),challenge:challengeSchema.nullable()});
export const rulesSchema=z.object({beginner:ruleSchema,junior:ruleSchema,experienced:ruleSchema,master:ruleSchema}).superRefine((r,ctx)=>{
 if(r.beginner.workouts!==0||r.beginner.days!==0||r.beginner.assessment)ctx.addIssue({code:z.ZodIssueCode.custom,path:["beginner"],message:"O nível inicial não exige experiência anterior."});
 for(let i=1;i<levels.length;i++){const a=r[levels[i-1]],b=r[levels[i]];if(b.workouts<=a.workouts||b.days<=a.days)ctx.addIssue({code:z.ZodIssueCode.custom,path:[levels[i]],message:"As metas precisam aumentar a cada nível."})}
});
export type Rules=z.infer<typeof rulesSchema>;
export const defaultRules:Rules={
 beginner:{workouts:0,days:0,assessment:false,benefits:"",challenge:null},
 junior:{workouts:12,days:30,assessment:true,benefits:"",challenge:null},
 experienced:{workouts:60,days:120,assessment:true,benefits:"",challenge:null},
 master:{workouts:150,days:365,assessment:true,benefits:"",challenge:null}
};
export type EvolutionConfig={rules:Rules;version:number};
export type LevelState={level:Level;day:string|null;version:number};
export type EvolutionEvent={id:string;version:number;from:Level;to:Level;mode:"promotion"|"placement"|"correction";day:string;actor:string;reason?:string;snapshot?:{workouts:number;days:number;assessment:boolean;configVersion:number}};
export type BadgeId="first"|"consistency"|"record"|"thirty"|"hundred"|"master";
export const badgeLabels:Record<BadgeId,string>={first:"Primeiro treino",consistency:"Consistência",record:"Recorde pessoal",thirty:"30 treinos",hundred:"100 treinos",master:"Tribo Master"};
export const badgeDetails:Record<BadgeId,string>={first:"Conclua sua primeira ficha de treino.",consistency:"Conclua treinos em três semanas diferentes.",record:"Registre um novo máximo de carga em um exercício já realizado, se orientado. Não é requisito de promoção.",thirty:"Conclua fichas em 30 dias diferentes.",hundred:"Conclua fichas em 100 dias diferentes.",master:"Receba a aprovação técnica para o nível Master."};
export type Badge={id:BadgeId;day:string|null};
export type Metrics={workouts:number;days:number;firstDay:string|null;lastDay:string|null;assessment:boolean};
export type Target={level:Level;workouts:number;days:number;assessment:boolean;workoutPercent:number;dayPercent:number;percent:number;eligible:boolean};
export type ChallengeProgress={title:string;start:string;end:string;target:number;count:number;status:"upcoming"|"active"|"completed"|"ended"};
export type EvolutionSummary={state:LevelState;metrics:Metrics;next:Target|null;badges:Badge[];challenge:ChallengeProgress|null};
export type EvolutionStudent=EvolutionSummary&{id:string;name:string;unit?:string};
export const initialState:LevelState={level:"beginner",day:null,version:0};
// Count at most one completed workout day, irrespective of multiple sessions or equipment use.
// Neither load nor the leaderboard affects the technical classification.
export function summarizeEvolution(data:Entry[],state:LevelState,rules:Rules,day:string):EvolutionSummary{
 const sessionRows=data.filter((e):e is Session=>e.kind==="session"&&e.date<=day).sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
 const completed=sessionRows.filter(s=>s.items.length>0&&s.items.every(i=>i.done));
 const workoutDays=[...new Set(completed.map(s=>s.date))];
 const activity=data.flatMap(e=>e.kind==="checkin"||e.kind==="assessment"||e.kind==="session"&&e.items.some(i=>i.done||i.rounds?.length)?[e.date]:[]).filter(d=>d<=day).sort();
 const firstDay=activity[0]??null;
 const metrics:Metrics={workouts:workoutDays.length,days:firstDay?elapsed(firstDay,day):0,firstDay,lastDay:activity.at(-1)??null,assessment:data.some(e=>e.kind==="assessment"&&e.date<=day)};
 const nextLevel=levels[levels.indexOf(state.level)+1];
 const r=nextLevel?rules[nextLevel]:null;
 const ratio=(value:number,goal:number)=>goal===0?100:Math.min(100,Math.floor(value/goal*100));
 const next:Target|null=r?{level:nextLevel,workouts:r.workouts,days:r.days,assessment:r.assessment,workoutPercent:ratio(metrics.workouts,r.workouts),dayPercent:ratio(metrics.days,r.days),percent:Math.min(ratio(metrics.workouts,r.workouts),ratio(metrics.days,r.days)),eligible:metrics.workouts>=r.workouts&&metrics.days>=r.days&&(!r.assessment||metrics.assessment)}:null;
 const weeks=new Set<string>();let consistent:string|null=null;
 for(const d of workoutDays){weeks.add(shift(d,-((weekdays(d)+6)%7)));if(weeks.size===3){consistent=d;break}}
 // Compare only completed records for the same movement and equipment on different days.
 let record:string|null=null;const peaks=new Map<string,{day:string;kg:number;prior:number}>();
 for(const s of sessionRows)for(const i of s.items){
   if(record||!i.done)continue;
   const kg=i.rounds?.length?Math.max(...i.rounds.map(r=>r.kg)):i.kg;if(!Number.isFinite(kg)||kg<=0)continue;
   const k=JSON.stringify([i.machineId||"",i.name.trim().toLocaleLowerCase("pt-BR"),i.movementId||""]);
   const prev=peaks.get(k);
   const prior=prev?(prev.day===s.date?prev.prior:prev.kg):0;
   if(prior>0&&kg>prior)record=s.date;
   peaks.set(k,{day:s.date,kg:Math.max(kg,prev?.kg??0),prior});
 }
 const badges:Badge[]=[{id:"first",day:workoutDays[0]??null},{id:"consistency",day:consistent},{id:"record",day:record},{id:"thirty",day:workoutDays[29]??null},{id:"hundred",day:workoutDays[99]??null},{id:"master",day:state.level==="master"?state.day:null}];
 const c=rules[state.level].challenge;
 let challenge:ChallengeProgress|null=null;
 if(c){
   const start=state.day&&state.day>c.start?state.day:c.start;
   const count=workoutDays.filter(d=>d>=start&&d<=c.end).length;
   challenge={...c,count,status:day<c.start?"upcoming":count>=c.target?"completed":day>c.end?"ended":"active"};
 }
 return {state,metrics,next,badges,challenge};
}
export function validateTransition(role:"admin"|"teacher",state:LevelState,to:Level,mode:EvolutionEvent["mode"],summary:EvolutionSummary){
 if(state.level===to)return "O aluno já está neste nível.";
 if(mode==="promotion"){
   if(summary.next?.level!==to||!summary.next.eligible)return "Os requisitos para a próxima promoção ainda não foram atingidos.";
 }else if(mode==="placement"){
   if(state.version!==0||state.level!=="beginner"||to==="beginner")return "A classificação inicial só pode ser feita antes da primeira alteração.";
 }else if(role!=="admin")return "Somente administradores podem corrigir uma classificação.";
 return null;
}
