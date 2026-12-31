import type {Q} from "./academy-account";
import {labels} from "./smart";
type Row=Record<string,unknown>;
function flatten(s:Row):Row{return {...s,...(s.address as Row||{})}}
export function differences(old:Row,current:Row){
 const a=flatten(old),b=flatten(current);
 const output:Record<string,string[]>={};
 for(const k of Object.keys(labels)){
  const view=(v:unknown)=>v===null||v===undefined||v===""?"—":
   ["cpf","rg","phone","emergencyPhone","zip"].includes(k)?"•••"+String(v).slice(-3):
   ["name","birth","notes","health","photo","street","number","extra","district","emergencyName","relation","goal","teachers"].includes(k)?"Protegido":
   typeof v==="boolean"?(v?"Sim":"Não"):typeof v==="object"?JSON.stringify(v):String(v);
  if(JSON.stringify(a[k])!==JSON.stringify(b[k]))output[labels[k]]=[view(a[k]),view(b[k])];
 }
 return output;
}
export async function audit(c:Q,owner:string,sid:string|null,actor:string,event:string,before:Row,after:Row,reason="",request:string|null=null){
 const changes=differences(before,after);
 await c.query("INSERT INTO smart_audit(owner,student_id,actor,event,changes,reason,request_id) VALUES($1,$2,$3,$4,$5::jsonb,$6,$7)",[owner,sid,actor,event,JSON.stringify(changes),reason,request]);
}
