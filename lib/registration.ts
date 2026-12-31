import {z} from "zod";
import {today} from "./gym";
import type {ContactPreference} from "./relationships";

export const states="AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");
const value=(limit:number)=>z.string().trim().max(limit);
const calendarDay=value(10).refine(v=>{
 if(!v)return true;
 const stamp=Date.parse(v);
 return /^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(stamp)&&new Date(stamp).toISOString().slice(0,10)===v&&v>="1900-01-01"&&v<=today();
},"Confira a data de matrícula. Ela deve ser válida e não pode estar no futuro.");
export const detailsSchema=z.object({
 code:value(32).regex(/^[\p{L}\d._/-]*$/u,"Na matrícula use letras, números, ponto, hífen, barra ou sublinhado."),
 since:calendarDay,
 zip:value(9).regex(/^(?:\d{5}-?\d{3})?$/,"O CEP deve ter oito dígitos.").transform(v=>v.replace(/^(\d{5})(\d{3})$/,"$1-$2")),
 street:value(120),number:value(15),extra:value(80),district:value(80),city:value(80),
 state:value(2).refine(x=>!x||states.includes(x),"Selecione a UF."),
 emergencyName:value(90),relation:value(45),
 emergencyPhone:value(30).refine(x=>!x||(/^\+?[\d ().-]+$/.test(x)&&/^\d{8,15}$/.test(x.replace(/\D/g,""))),"Confira o telefone de emergência.")
}).strict();
export type Additional=z.infer<typeof detailsSchema>;
export const blankDetails:Additional={code:"",since:"",zip:"",street:"",number:"",extra:"",district:"",city:"",state:"",emergencyName:"",relation:"",emergencyPhone:""};
export type Registration={
 id:string;version:number;details:Additional;updatedAt:string|null;
 accounts:{email:string;enabled:boolean;registered:boolean}[];
 contact:ContactPreference;
 subscription:{name:string;status:string;due:string|null;price:number;period:string|null;vip:boolean}|null;
 source?:{email:string;phone:string;channel:string;activatedAt:string|null}|null;
};
export function birthdayLabel(c:ContactPreference,day:string){
 const {birthDay:d,birthMonth:m,birthYear:y}=c;
 if(!m||!d)return "";
 const month=String(m).padStart(2,"0"),date=String(d).padStart(2,"0");
 if(!y)return date+"/"+month+" · ano não informado";
 const age=Number(day.slice(0,4))-y-Number(day.slice(5)<month+"-"+date);
 return date+"/"+month+"/"+y+" · "+age+(age===1?" ano":" anos");
}
