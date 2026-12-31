import {z} from "zod";
import {blankDetails,detailsSchema} from "./registration";
import {normalizePhone} from "./relationships";
import {today} from "./gym";

export const digits=(s:string)=>s.replace(/\D/g,"");
export function validCPF(v:string){
 const n=digits(v);
 if(!/^\d{11}$/.test(n)||/^(\d)\1+$/.test(n))return false;
 for(let k=9;k<=10;k++){
  let total=0;
  for(let i=0;i<k;i++)total+=Number(n[i])*(k+1-i);
  if((total*10%11)%10!==Number(n[k]))return false;
 }
 return true;
}
export const questions=["Tem alguma restrição para se exercitar?","Sentiu dor ou mal-estar durante um esforço recente?","Tem lesão ou limitação que exija adaptação?"];
export const experiences=["Iniciante","Júnior","Experiente","Master"];
export const answers=["Sim","Não","Prefiro responder pessoalmente"];
export const blankSmart={name:"",cpf:"",rg:"",birth:"",phone:"",photo:"",experience:"",goal:"",health:["","",""],address:blankDetails};
export type FormData360=typeof blankSmart;
const field=(max:number)=>z.string().trim().max(max);
export const smartSchema=z.object({
 name:field(90).min(2,"Informe o nome completo."),
 cpf:field(14).refine(x=>!x||(/^[0-9. -]+$/.test(x)&&validCPF(x)),"Confira o CPF.").transform(digits),
 rg:field(30),birth:field(10).refine(x=>!x||(/^\d{4}-\d{2}-\d{2}$/.test(x)&&x>="1900-01-01"&&x<=today()&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x),"Data de nascimento inválida."),
 phone:field(48).refine(x=>normalizePhone(x)!==null,"Confira o telefone com DDD.").transform(x=>normalizePhone(x)??""),
 photo:z.string().max(260000).regex(/^(?:data:image\/jpeg;base64,[A-Za-z0-9+/]+=*)?$/,"Selecione outra foto."),
 goal:field(1500),experience:field(20).refine(x=>!x||experiences.includes(x)),
 health:z.array(field(50).refine(x=>!x||answers.includes(x))).length(3),
 address:detailsSchema
}).strict();
export type Choice={id:string;name:string;price:number;period:string};
export type Invitation={contract:string;privacy:string;unit:string;version:number;due:string;offers:Choice[]};
export function agreement(t:Invitation,s:FormData360,p:Choice){
 return ["Aluno · "+s.name,"Unidade · "+t.unit,"Plano · "+p.name+" · "+p.period+" · "+money(p.price),"Primeiro vencimento · "+date(t.due),"",t.contract,"","Aviso de privacidade",t.privacy].join("\n");
}
export const money=(x:number)=>x.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export const date=(v:string)=>v?.slice(0,10).split("-").reverse().join("/")||"";
export const instant=(v:string)=>new Date(v).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short",timeStyle:"short"});
export function milestones(s:FormData360,signed:boolean){
 const a=s.address;
 return [
  {label:"Dados pessoais",done:!!(s.name&&s.cpf&&s.birth&&s.phone)},
  {label:"Endereço",done:!!(a.zip&&a.street&&a.number&&a.city&&a.state)},
  {label:"Foto",done:!!s.photo},
  {label:"Emergência",done:!!(a.emergencyName&&a.emergencyPhone)},
  {label:"Contrato",done:signed}
 ];
}
export type Log={event:string;actor:string;at:string;reason:string;changes:Record<string,string[]>};
export type PrivateFile={data:FormData360;stamp:string;signed:boolean;history:Log[];last?:{state:string;reason?:string;submitted:string}};
export type Review={id:string;kind:"update"|"join";data:FormData360;before?:FormData360;email?:string;offer?:Choice;due?:string;submitted:string;agreement?:string;stale:boolean};
export const labels:Record<string,string>={name:"Nome",cpf:"CPF",rg:"RG",birth:"Nascimento",phone:"Telefone",photo:"Foto",experience:"Experiência",goal:"Objetivo",health:"Saúde",code:"Matrícula",since:"Data de matrícula",zip:"CEP",street:"Logradouro",number:"Número",extra:"Complemento",district:"Bairro",city:"Cidade",state:"UF",emergencyName:"Contato de emergência",emergencyPhone:"Telefone de emergência",relation:"Vínculo",unit:"Unidade",notes:"Observações",membership:"Plano",goalDate:"Prazo",goalStatus:"Andamento",illustrationProfile:"Ilustrações",birthdayAllowed:"Aniversário",renewalAllowed:"Renovação",teachers:"Professores"};
export const categories=["Novas matrículas","Alterações","Cadastros incompletos","Mensalidades vencidas","Avaliações pendentes","Treinos para renovar","Ausentes há 15 dias"];
export type Task={id:string;name:string;info:string;student?:string};
export type Desk={groups:Task[][];terms:{contract:string;privacy:string;version:number;unit:string};offers:Choice[];log:Log[]};
