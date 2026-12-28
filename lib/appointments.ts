import {today,shift,weekdays} from "./gym";
export const appointmentKinds=["assessment","reassessment","training","orientation","other"] as const;
export const appointmentStatuses=["scheduled","confirmed","completed","missed","cancelled"] as const;
export type AppointmentKind=typeof appointmentKinds[number];
export type AppointmentStatus=typeof appointmentStatuses[number];
export const kindLabels:Record<AppointmentKind,string>={assessment:"Avaliação física",reassessment:"Reavaliação",training:"Montagem de treino",orientation:"Acompanhamento",other:"Outro atendimento"};
export const statusLabels:Record<AppointmentStatus,string>={scheduled:"Agendado",confirmed:"Confirmado",completed:"Realizado",missed:"Faltou",cancelled:"Cancelado"};
export type Appointment={id:string;studentId:string;studentName:string;professionalId:string;professionalName:string;day:string;start:number;end:number;kind:AppointmentKind;status:AppointmentStatus;notes?:string;version:number};
export type Professional={id:string;name:string;role:"admin"|"teacher";active:boolean};
export type DueAssessment={studentId:string;studentName:string;date:string;nextDate:string};
export type AppointmentEvent={action:string;actor:string;day:string;start:number;end:number;professionalName:string;status:AppointmentStatus;at:string};
export const eventLabels:Record<string,string>={create:"Criou o agendamento",edit:"Editou o agendamento",confirm:"Confirmou",complete:"Registrou atendimento realizado",miss:"Registrou falta",cancel:"Cancelou"};
export const isOpen=(s:AppointmentStatus)=>s==="scheduled"||s==="confirmed";
// All appointments use the academy's fixed time zone, including the server-side rules.
export function academyClock(now=new Date()){
 const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(now);
 return {day:new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo"}).format(now),minute:Number(parts.find(x=>x.type==="hour")?.value||0)*60+Number(parts.find(x=>x.type==="minute")?.value||0)};
}
export function futureSlot(day:string,start:number,now=academyClock()){return day>now.day||day===now.day&&start>now.minute}
export function reachedSlot(day:string,start:number,now=academyClock()){return day<now.day||day===now.day&&start<=now.minute}
export const clockLabel=(n:number)=>String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
export const parseClock=(s:string)=>/^\d{2}:\d{2}$/.test(s)?Number(s.slice(0,2))*60+Number(s.slice(3)):NaN;
export const weekStart=(d=today())=>shift(d,-((weekdays(d)+6)%7));
export const upcomingDefault=(day:string)=>{const now=academyClock();return day===now.day?Math.max(6*60,Math.ceil((now.minute+1)/15)*15):8*60};
