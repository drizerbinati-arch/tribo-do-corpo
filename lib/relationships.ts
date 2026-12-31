import {shift,prettyDate} from "./gym";
export type MessagePurpose="birthday"|"renewal";
export type ContactPreference={birthYear?:number|null;phone:string;birthMonth:number|null;birthDay:number|null;birthdayAllowed:boolean;renewalAllowed:boolean;birthdayConsentAt:string|null;renewalConsentAt:string|null;version:number;updatedAt:string|null};
export type RelationshipStudent={id:string;name:string;unit:string;due:string|null;paused:boolean;contact:ContactPreference};
export type ContactEvent={studentId:string;studentName:string;purpose:MessagePurpose;eventDay:string;draftId:string;preparedAt:string;preparedBy:string;sentAt:string|null;sentBy:string|null};
export type Reminder={studentId:string;purpose:MessagePurpose;eventDay:string;days:number;authorized:boolean};
export type RelationshipDashboard={day:string;students:RelationshipStudent[];events:ContactEvent[];reminders:Reminder[]};
export const purposes:Record<MessagePurpose,string>={birthday:"Aniversário",renewal:"Renovação"};
export const emptyContact:ContactPreference={birthYear:null,phone:"",birthMonth:null,birthDay:null,birthdayAllowed:false,renewalAllowed:false,birthdayConsentAt:null,renewalConsentAt:null,version:0,updatedAt:null};

export function normalizePhone(value:string):string|null{
 const raw=value.trim();
 if(!raw)return "";
 if(!/^\+?[0-9\s().-]+$/.test(raw))return null;
 const digits=raw.replace(/\D/g,"");
 if(raw.startsWith("+"))return /^[1-9]\d{7,14}$/.test(digits)?digits:null;
 if(digits.length===10||digits.length===11)return /^[1-9]\d[2-9]\d{7,8}$/.test(digits)?"55"+digits:null;
 if(/^55[1-9]\d[2-9]\d{7,8}$/.test(digits))return digits;
 return null;
}
const monthDays=[31,29,31,30,31,30,31,31,30,31,30,31];
export const validBirthday=(month:number|null,day:number|null)=>(month===null&&day===null)||(month!==null&&day!==null&&Number.isInteger(month)&&month>=1&&month<=12&&Number.isInteger(day)&&day>=1&&day<=monthDays[month-1]);
export function validBirthDate(m:number|null,d:number|null,y:number|null,today:string){
 if(!validBirthday(m,d))return false;
 if(y===null)return true;
 if(!m||!d||!Number.isInteger(y)||y<1900||y>9999)return false;
 const date=new Date(Date.UTC(y,m-1,d));
 return date.getUTCMonth()===m-1&&date.toISOString().slice(0,10)<=today;
}
const dateText=(y:number,m:number,d:number)=>[y,String(m).padStart(2,"0"),String(d).padStart(2,"0")].join("-");
export const birthdayInYear=(month:number,day:number,year:number)=>dateText(year,month,month===2&&day===29&&new Date(Date.UTC(year,1,29)).getUTCMonth()!==1?28:day);
export function nextBirthday(month:number|null,day:number|null,today:string){
 if(!validBirthday(month,day)||month===null||day===null)return null;
 const year=Number(today.slice(0,4)),first=birthdayInYear(month,day,year);
 return first>=today?first:birthdayInYear(month,day,year+1);
}
const diff=(a:string,b:string)=>Math.round((Date.parse(b+"T12:00:00Z")-Date.parse(a+"T12:00:00Z"))/86400000);
export const hasPermission=(c:ContactPreference,purpose:MessagePurpose)=>!!c.phone&&!!(purpose==="birthday"?c.birthdayAllowed&&c.birthdayConsentAt:c.renewalAllowed&&c.renewalConsentAt);
export function remindersFor(students:RelationshipStudent[],day:string,range=30):Reminder[]{
 const end=shift(day,range),rows:Reminder[]=[];
 for(const s of students){
  const birthday=nextBirthday(s.contact.birthMonth,s.contact.birthDay,day);
  if(birthday&&birthday<=end)rows.push({studentId:s.id,purpose:"birthday",eventDay:birthday,days:diff(day,birthday),authorized:hasPermission(s.contact,"birthday")});
  if(!s.paused&&s.due&&s.due<=end&&/^\d{4}-\d{2}-\d{2}$/.test(s.due))rows.push({studentId:s.id,purpose:"renewal",eventDay:s.due,days:diff(day,s.due),authorized:hasPermission(s.contact,"renewal")});
 }
 return rows.sort((a,b)=>a.days-b.days||a.studentId.localeCompare(b.studentId)||a.purpose.localeCompare(b.purpose));
}
export const eventKey=(sid:string,purpose:MessagePurpose,eventDay:string)=>JSON.stringify([sid,purpose,eventDay]);
export function suggestedMessage(s:RelationshipStudent,r:Reminder){
 const first=s.name.trim().split(/\s+/)[0]||s.name;
 if(r.purpose==="birthday")return r.days===0?`Olá, ${first}! Feliz aniversário! A equipe da Tribo do Corpo Academia deseja um novo ciclo cheio de saúde, alegria e conquistas. Parabéns! 🎉`:`Olá, ${first}! Seu aniversário está chegando! A equipe da Tribo do Corpo Academia deseja muita saúde e conquistas neste novo ciclo. 🎉`;
 if(r.days<0)return `Olá, ${first}! Aqui é da Tribo do Corpo Academia. Identificamos que o vencimento do seu plano foi em ${prettyDate(r.eventDay,true)}. Podemos ajudar você a renovar? Se já regularizou, pode desconsiderar esta mensagem.`;
 return `Olá, ${first}! Aqui é da Tribo do Corpo Academia. Seu plano vence ${r.days===0?"hoje":"em "+prettyDate(r.eventDay,true)}. Quer renovar ou conversar sobre suas opções? Estamos à disposição!`;
}
export function whatsappLink(phone:string,message:string){
 if(!/^[1-9]\d{7,14}$/.test(phone))throw Error("Número inválido");
 return "https://wa.me/"+phone+"?text="+encodeURIComponent(message);
}
