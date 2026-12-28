import {shift} from "./gym";
export type AttendanceSource="portal"|"equipment"|"reception"|"legacy";
export type ConfirmationMethod="qr"|"manual";
export type AttendanceStatus="today"|"recent"|"attention"|"risk"|"new"|"paused";
export const attendanceStatusLabels:Record<AttendanceStatus,string>={today:"Presença hoje",recent:"Frequência recente",attention:"7 a 13 dias sem registro",risk:"14+ dias sem registro",new:"Sem histórico",paused:"Acompanhamento pausado"};
export const attendanceSourceLabels:Record<AttendanceSource,string>={portal:"Autodeclarada no portal",equipment:"Uso de aparelho",reception:"Registro da equipe",legacy:"Registro sem origem informada"};
export type AttendanceStudent={id:string;name:string;unit:string;paused:boolean;teachers:string[]};
export type AttendanceRecord={studentId:string;day:string;source:AttendanceSource;recordedAt:string|null;confirmedAt:string|null;method:ConfirmationMethod|null;confirmedBy?:string|null};
export type AttendanceSummary=AttendanceStudent&{status:AttendanceStatus;last:string|null;daysSince:number|null;last7:number;last30:number;previous30:number;verified30:number;workoutDays:number;decline:boolean;todayRecord:AttendanceRecord|null};
export type AttendanceDay={day:string;total:number;confirmed:number};
export type AttendanceDashboard={day:string;students:AttendanceSummary[];trend:AttendanceDay[]};
export type AttendanceDetail={day:string;student:AttendanceSummary;records:AttendanceRecord[];preview?:boolean};
export const daysBetween=(start:string,end:string)=>Math.round((Date.parse(end+"T12:00:00Z")-Date.parse(start+"T12:00:00Z"))/86400000);
export function summarizeAttendance(students:AttendanceStudent[],records:AttendanceRecord[],workouts:{studentId:string;days:number}[],day:string):AttendanceDashboard{
 const byStudent=new Map<string,Map<string,AttendanceRecord>>();
 const ids=new Set(students.map(s=>s.id));
 for(const r of records){if(!ids.has(r.studentId)||r.day>day)continue;const dates=byStudent.get(r.studentId)??new Map();const old=dates.get(r.day);if(!old||(!old.confirmedAt&&r.confirmedAt))dates.set(r.day,r);byStudent.set(r.studentId,dates)}
 const workoutsMap=new Map(workouts.map(r=>[r.studentId,r.days]));
 const since7=shift(day,-6),since30=shift(day,-29),since60=shift(day,-59);
 const trend=Array.from({length:30},(_,i)=>({day:shift(since30,i),total:0,confirmed:0})),chart=new Map(trend.map(d=>[d.day,d]));
 const rows=students.map(s=>{
  const dates=byStudent.get(s.id)??new Map<string,AttendanceRecord>(),ordered=[...dates.values()].sort((a,b)=>b.day.localeCompare(a.day)),last=ordered[0]?.day??null;
  const daysSince=last?daysBetween(last,day):null,last7=ordered.filter(r=>r.day>=since7).length,last30=ordered.filter(r=>r.day>=since30).length,previous30=ordered.filter(r=>r.day>=since60&&r.day<since30).length,verified30=ordered.filter(r=>r.day>=since30&&!!r.confirmedAt).length,todayRecord=dates.get(day)??null;
  for(const r of ordered){const point=chart.get(r.day);if(point){point.total++;if(r.confirmedAt)point.confirmed++}}
  const status:AttendanceStatus=s.paused?"paused":daysSince===null?"new":daysSince===0?"today":daysSince>=14?"risk":daysSince>=7?"attention":"recent";
  const decline=!s.paused&&previous30>=4&&last30*2<previous30;
  return {...s,status,last,daysSince,last7,last30,previous30,verified30,workoutDays:workoutsMap.get(s.id)??0,decline,todayRecord};
 });
 return {day,students:rows,trend};
}
export function normalizeAttendanceSource(source:unknown):AttendanceSource{return source==="portal"||source==="equipment"||source==="reception"?source:"legacy"}
export function attendanceTime(value:string|null){if(!value)return "";const d=new Date(value);return Number.isNaN(d.getTime())?"":new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit",hour12:false}).format(d)}
export const riskStatus=(s:AttendanceSummary)=>s.status==="attention"||s.status==="risk"||s.decline;
export function csvAttendance(rows:string[][]){return "\ufeff"+rows.map(row=>row.map(v=>'"'+(/^[\s]*[=+@-]/.test(v)?"'":"")+v.replaceAll('"','""')+'"').join(";")).join("\r\n")}
