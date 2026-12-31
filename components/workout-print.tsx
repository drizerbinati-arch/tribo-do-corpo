"use client";
import {Brand} from "./brand";
import {ExercisePrintGuide} from "./workout-motion";
import {settingText,setupIssue,fmt,week,workoutProfile,illustrationLabels,type Student,type Plan,type Machine} from "@/lib/gym";
export function WorkoutPrintSheet({student,plan,machines}:{student:Student;plan:Plan;machines:Pick<Machine,"id"|"name"|"specs">[]}){
 const profile=workoutProfile(student.illustrationProfile,plan.illustrationProfile);
 return <article className="printonly training-print">
  <header className="print-brand"><Brand compact/><h1>Ficha de treino</h1></header>
  <h2>{student.name} — {plan.name} · {plan.focus}</h2>
  <p>{plan.days.length?plan.days.map(d=>week[d]).join(" · "):"Dias livres"} | {plan.minutes} min | Modelo {illustrationLabels[profile].toLowerCase()}</p>
  <table><thead><tr><th>Feito</th><th>Exercício / aparelho</th><th>Movimento</th><th>Séries × rep.</th><th>Carga</th><th>Pausa</th></tr></thead>
   <tbody>{plan.exercises.map(e=><tr key={e.id}><td>□</td><td><strong>{e.name}</strong><small>{machines.find(m=>m.id===e.machineId)?.name||"Peso livre"}</small>{setupIssue(e.kg,e.settings,machines.find(m=>m.id===e.machineId)?.specs)?<small>Rever ajustes com o professor</small>:!!e.settings?.length&&<small>{e.settings.map(settingText).join(" · ")}</small>}{e.guide&&<small className="print-exercise-guide">{e.guide}</small>}</td><td><ExercisePrintGuide movementId={e.movementId} station={machines.find(m=>m.id===e.machineId)?.name} name={e.name} profile={profile}/></td><td>{e.sets} × {e.reps}</td><td>{fmt(e.kg)} kg</td><td>{e.rest} s</td></tr>)}</tbody>
  </table>
  {plan.notes&&<p><b>Orientações:</b> {plan.notes}</p>}
  <p className="print-exercise-guide">As figuras são esquemáticas. Siga as orientações do professor para técnica e amplitude.</p>
 </article>;
}
