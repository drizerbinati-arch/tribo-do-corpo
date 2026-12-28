import {z} from "zod";
import {shift,weekdays,type Entry,type Session} from "./gym";
import {levels,levelLabels,type EvolutionEvent,type Level,type Rules} from "./evolution";
const points=z.number().int().min(0).max(10000);
export const rewardRulesSchema=z.object({attendance:points,workout:points,achievement:points,promotion:points,challenge:points});
export type RewardRules=z.infer<typeof rewardRulesSchema>;
export const defaultRewardRules:RewardRules={attendance:10,workout:15,achievement:50,promotion:100,challenge:100};
export const ruleLabels:Record<keyof RewardRules,string>={attendance:"Presença confirmada",workout:"Treino concluído com presença confirmada",achievement:"Conquista verificada",promotion:"Promoção técnica de nível",challenge:"Desafio do nível concluído"};
export type RewardConfig={active:boolean;startDay:string|null;version:number;rules:RewardRules};
export const rewardCategories=["gift","service","experience","benefit"] as const;
export type RewardCategory=typeof rewardCategories[number];
export const categoryNames:Record<RewardCategory,string>={gift:"Brindes",service:"Serviços",experience:"Experiências",benefit:"Benefícios"};
export const catalogSchema=z.object({title:z.string().trim().min(3).max(90),description:z.string().trim().min(3).max(500),category:z.enum(rewardCategories),cost:z.number().int().min(1).max(1000000),stock:z.number().int().min(0).max(1000000).nullable(),active:z.boolean()});
export type CatalogDraft=z.infer<typeof catalogSchema>;
export type CatalogItem=CatalogDraft&{id:string;version:number};
export type RewardKind=keyof RewardRules|"redeem"|"refund"|"adjustment";
export type Credit={key:string;kind:keyof RewardRules;amount:number;label:string;day:string};
export type LedgerEntry={key:string;kind:RewardKind;amount:number;label:string;day:string;recordedAt:string;actor?:string};
export type RedemptionStatus="requested"|"approved"|"delivered"|"cancelled";
export const redemptionNames:Record<RedemptionStatus,string>={requested:"Aguardando aprovação",approved:"Aprovado · a retirar",delivered:"Entregue",cancelled:"Cancelado · pontos devolvidos"};
export type Redemption={id:string;studentId:string;studentName?:string;rewardId:string;title:string;cost:number;status:RedemptionStatus;version:number;requestedDay:string;updatedDay:string;reason?:string;actor?:string;events?:{version:number;status:RedemptionStatus;actor:string;reason:string;day:string}[]};
export type Wallet={student:{id:string;name:string};balance:number;earned:number;spent:number;reserved:number;ledger:LedgerEntry[];redemptions:Redemption[];config:RewardConfig;catalog:CatalogItem[];preview:boolean;hasMore:boolean;historyOffset:number};
export type WalletRow={id:string;name:string;balance:number;earned:number;reserved:number};
export type RewardsDashboard={config:RewardConfig;catalog:CatalogItem[];students:WalletRow[];redemptions:Redemption[];totals:{balance:number;earned:number;spent:number;reserved:number;pending:number};hasMore:boolean;offset:number};

// Points are never based on weight, load, number of equipment scans or number of sessions per day.
// A qualifying session must have a nonempty, fully completed plan and a reception confirmation.
export function verifiedWorkoutDays(entries:Entry[],confirmed:Set<string>,day:string){
 return [...new Set(entries.filter((e):e is Session=>e.kind==="session"&&e.date<=day&&confirmed.has(e.date)&&e.items.length>0&&e.items.every(i=>i.done)).map(e=>e.date))].sort();
}
export function rewardCredits(config:RewardConfig,entries:Entry[],confirmedDays:string[],history:EvolutionEvent[],levelRules:Rules,day:string):Credit[]{
 if(!config.active||!config.startDay)return [];
 const start=config.startDay,rules=config.rules,confirmed=new Set(confirmedDays.filter(d=>d<=day));
 const workouts=verifiedWorkoutDays(entries,confirmed,day),credits:Credit[]=[];
 function add(key:string,kind:keyof RewardRules,label:string,date:string|undefined){
   if(date&&date>=start&&date<=day&&rules[kind]>0)credits.push({key,kind,label,day:date,amount:rules[kind]});
 }
 for(const d of [...confirmed].sort())add("attendance:"+d,"attendance","Presença confirmada",d);
 for(const d of workouts)add("workout:"+d,"workout","Ficha concluída",d);
 // Achievements correspond to Evolution milestones, but require verified workout days.
 add("achievement:first","achievement","Primeiro treino verificado",workouts[0]);
 const weeks=new Set<string>();let consistency:string|undefined;
 for(const d of workouts){weeks.add(shift(d,-((weekdays(d)+6)%7)));if(weeks.size===3){consistency=d;break}}
 add("achievement:consistency","achievement","Consistência · 3 semanas",consistency);
 add("achievement:thirty","achievement","30 dias de treino verificados",workouts[29]);
 add("achievement:hundred","achievement","100 dias de treino verificados",workouts[99]);
 const events=[...history].filter(e=>e.day<=day).sort((a,b)=>a.day.localeCompare(b.day)||a.version-b.version);
 const rewardedLevels=new Set<Level>();
 for(const e of events)if(e.mode==="promotion"&&!rewardedLevels.has(e.to)){
   rewardedLevels.add(e.to);add("promotion:"+e.to,"promotion","Promoção: "+levelLabels[e.to],e.day);
 }
 // Reconstruct the level on each workout day. One bonus per level and challenge start.
 // No retroactive challenge credits for days before program activation.
 const byLevel=new Map<Level,string[]>();let i=0,l:Level="beginner";
 for(const d of workouts){while(i<events.length&&events[i].day<=d){l=events[i].to;i++}
   if(d>=start){const ds=byLevel.get(l)||[];ds.push(d);byLevel.set(l,ds)}}
 for(const level of levels){
   const c=levelRules[level].challenge;if(!c)continue;
   const qualifying=(byLevel.get(level)||[]).filter(d=>d>=c.start&&d<=c.end);
   add("challenge:"+level+":"+c.start,"challenge","Desafio: "+c.title,qualifying[c.target-1]);
 }
 return credits.sort((a,b)=>a.day.localeCompare(b.day)||a.key.localeCompare(b.key));
}
export function canTransitionReward(status:RedemptionStatus,next:RedemptionStatus,role:"student"|"admin"){
 if(role==="student")return status==="requested"&&next==="cancelled";
 return status==="requested"&&(next==="approved"||next==="cancelled")||status==="approved"&&(next==="delivered"||next==="cancelled");
}
