import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {students,teachers,makeDay} from "../app/demonstracao/people.js";

const shift=(s,offset)=>new Date(Date.parse(s+"T12:00Z")+offset*86400000).toISOString().slice(0,10);
const catalog=readFileSync(new URL("../lib/movement-catalog.ts",import.meta.url),"utf8");
assert.equal(students.length,10);
assert.equal(teachers.length,3);
assert.equal(new Set([...students,...teachers].map(p=>p.id)).size,13);
assert.equal(new Set(students.map(p=>p.caseName)).size,10);
assert.deepEqual(teachers.map(t=>students.filter(p=>p.teacher===t.id).length),[4,3,3]);
assert.equal(new Set(students.map(p=>p.email)).size,10);
assert.equal(new Set(students.map(p=>p.teacher+p.when+p.hour)).size,10);

for(const day of ["2026-12-30","2028-02-29","2027-01-01"]){
 const profiles=students.map(s=>makeDay(s,day,shift));
 for(const p of profiles){
  assert(p.email.endsWith("@example.invalid"));
  assert(p.goal&&p.plan&&p.caseName&&p.note&&p.hour&&p.event&&p.section);
  assert(p.measurements.length&&p.measurements.every(x=>x.date<=day&&x.arm>0&&x.kg>0&&x.waist>0));
  assert(p.appointment>=day);
  assert.equal(p.training.exercises.length,3);
  assert.equal(p.session.planId,p.training.id);
  assert.equal(p.session.date,day);
  assert.equal(new Set(p.history.map(h=>h.date)).size,p.history.length);
  assert(p.history.every(h=>h.date<day&&h.planId===p.training.id&&h.items.every(i=>i.done)));
  for (const [index,e] of p.training.exercises.entries()){
   assert(e.sets>0&&e.kg>0&&Number(e.reps)>0);
   assert(catalog.includes('define("'+e.movementId+'",'));
   assert.equal(p.session.items[index].id,e.id);
   assert(p.session.items[index].rounds.length<=e.sets);
   if(e.alternativeId)assert(p.training.exercises.some(o=>o.id===e.alternativeId&&o.machineId!==e.machineId));
  }
 }
 assert.equal(profiles.filter(p=>p.started&&!p.finished).length,3);
 assert.equal(profiles.filter(p=>p.expires<=shift(day,3)).length,2);
 assert.equal(profiles.filter(p=>p.expires<day).length,1);
 assert.equal(profiles.filter(p=>p.history.length===0).length,1);
 assert.equal(profiles.filter(p=>p.session.items.every(i=>i.done)).length,1);
 assert.equal(profiles[0].requests[0].kind,"help");
 const share=profiles[2].requests[0];
 assert.equal(share.kind,"share");
 const other=profiles.find(p=>p.id===share.partner);
 assert.equal(share.machine,other.training.exercises[0].machineId);
 profiles[0].session.items[0].rounds.length=0;
 assert.equal(profiles[1].session.items[0].rounds.length,2);
 assert.equal(makeDay(students[0],day,shift).session.items[0].rounds.length,1);
}
console.log("OK · 10 fichas, 3 professores, vínculos 4/3/3, agendas, histórico, séries, Live e planos.");
