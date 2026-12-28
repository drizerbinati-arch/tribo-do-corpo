import {z} from "zod";
import {sessionFor,setEntry,summarizeRounds,type Row,type Plan,type Session,type Machine} from "./gym";
export const outboxPrefix="tribo-series-v1:";
const id=z.string().min(1).max(160);
const commandSchema=z.object({action:z.literal("series"),offlineScope:z.string().regex(/^[a-f0-9]{64}$/),requestId:z.string().uuid(),planId:id,exerciseId:id,usageId:id.optional(),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),version:z.number().int().nonnegative(),planVersion:z.number().int().positive(),change:z.object({op:z.literal("set"),index:z.number().int().min(0).max(49),entry:setEntry}),created:z.number().finite(),label:z.string().max(160)});
export type PendingSeries=z.infer<typeof commandSchema>;
type StorageLike=Pick<Storage,"length"|"key"|"getItem"|"setItem"|"removeItem">;
export function listPending(storage:StorageLike,scope:string){
 const result:PendingSeries[]=[];
 try{
   const prefix=outboxPrefix+scope+":";
   for(let i=0;i<storage.length;i++){
     const key=storage.key(i);if(!key?.startsWith(prefix))continue;
     try{const c=commandSchema.safeParse(JSON.parse(storage.getItem(key)||"null"));if(c.success&&c.data.offlineScope===scope&&key===prefix+c.data.requestId)result.push(c.data)}catch{}
   }
 }catch{}
 return result.sort((a,b)=>a.created-b.created||a.version-b.version||a.requestId.localeCompare(b.requestId));
}
export function enqueue(storage:StorageLike,command:PendingSeries){
 const c=commandSchema.parse(command),key=outboxPrefix+c.offlineScope+":"+c.requestId;
 const value=JSON.stringify(c);storage.setItem(key,value);
 if(storage.getItem(key)!==value)throw Error("Não foi possível guardar a série neste aparelho.");
}
export function removePending(storage:StorageLike,c:PendingSeries){storage.removeItem(outboxPrefix+c.offlineScope+":"+c.requestId)}
export function overlaySeries(rows:Row[],machines:Pick<Machine,"id"|"name">[],commands:PendingSeries[]):Row[]{
 let result=rows.slice();
 for(const c of commands){
   const planRow=result.find(r=>r.data.kind==="plan"&&r.data.id===c.planId);
   const p=planRow?.data as Plan|undefined;
   if(!p||planRow?.version!==c.planVersion)continue;
   const base=result.find(r=>r.data.kind==="session"&&r.data.planId===c.planId&&r.data.date===c.date);
   // Do not overwrite fresher server versions. A lost acknowledgement is resolved by replay.
   if((base?.version??0)!==c.version)continue;
   const s:Session=base?structuredClone(base.data as Session):sessionFor(p,c.date,machines as Machine[]);
   const e=p.exercises.find(e=>e.id===c.exerciseId),item=s.items.find(i=>i.id===c.exerciseId);
   if(!e||!item||item.done||item.name!==e.name||item.machineId!==e.machineId)continue;
   const rounds=[...(item.rounds??[])];
   if(c.change.index>rounds.length||c.change.index>=e.sets&&c.change.index>=rounds.length)continue;
   rounds[c.change.index]=c.change.entry;Object.assign(item,summarizeRounds(rounds));
   result=result.filter(r=>r.data.id!==s.id).concat({data:s,version:c.version+1});
 }
 return result;
}
