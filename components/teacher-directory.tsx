"use client";
import {useState} from "react";
import {Check,GraduationCap,Link2,Search,Users} from "lucide-react";
import {Modal,TeacherChoices} from "@/components/gym-forms";
import {StudentChoices} from "@/components/staff-team";
import type {TeacherLink} from "@/lib/teacher-links";
import type {Student} from "@/lib/gym";

export function responsibleTeachers(teachers:TeacherLink[],studentId:string){return teachers.filter(t=>t.studentIds.includes(studentId))}
export function ResponsibilityLabels({teachers,student}:{teachers:TeacherLink[];student:Student}){
 const linked=responsibleTeachers(teachers,student.id);
 return linked.length?<div className="responsibility-tags">{linked.map(t=><span key={t.id} className={"responsibility-tag "+(!t.enabled?"inactive":"")}><GraduationCap size={13}/>{t.name}{!t.enabled?" (inativo)":!t.activated?" (pendente)":""}</span>)}</div>:<small className="responsibility-unassigned">{student.demo?"Aluno de demonstração":student.instructor?"Referência anterior: "+student.instructor+" (sem vínculo)":"Sem professor responsável"}</small>;
}
async function update(body:unknown){
 const r=await fetch("/api/assignments",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
 const d=await r.json();if(!r.ok)throw Error(d.error||"Não foi possível salvar os responsáveis.");
}
export function ResponsibilityDialog({student,teachers,onClose,onSaved}:{student:Student;teachers:TeacherLink[];onClose:()=>void;onSaved:()=>Promise<unknown>}){
 const [expected]=useState(()=>responsibleTeachers(teachers,student.id).map(t=>t.id)),[selected,setSelected]=useState(expected),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 return <Modal title="Professores responsáveis" subtitle={student.name} onClose={()=>{if(!busy)onClose()}}><form className="club-form" onSubmit={async e=>{e.preventDefault();if(busy)return;setBusy(true);setMessage("");try{await update({action:"student",id:student.id,teacherIds:selected,expectedTeacherIds:expected});await onSaved();onClose()}catch(e){setMessage((e as Error).message)}finally{setBusy(false)}}}><TeacherChoices teachers={teachers} selected={selected} onChange={setSelected}/>{message&&<p className="formerror" role="alert">{message}</p>}<button className="btn lime" disabled={busy}><Check size={17}/>{busy?"Salvando…":"Salvar responsáveis"}</button></form></Modal>;
}
export function TeacherDirectory({teachers,students,admin,profileId,onViewStudents,onSaved}:{teachers:TeacherLink[];students:Student[];admin:boolean;profileId:string;onViewStudents:(id:string)=>void;onSaved:()=>Promise<unknown>}){
 const [query,setQuery]=useState(""),[editing,setEditing]=useState<TeacherLink|null>(null),[selected,setSelected]=useState<string[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const real=students.filter(s=>!s.demo);
 const visible=teachers.filter(t=>t.name.toLocaleLowerCase("pt-BR").includes(query.toLocaleLowerCase("pt-BR")));
 return <section className="card team-panel"><div className="team-between"><div><h2>Professores responsáveis <span className="num">{teachers.length}</span></h2><p className="helper">Consulte os vínculos pedagógicos sem restringir o atendimento aos alunos.</p></div><label className="search"><Search size={17}/><input aria-label="Buscar professor" placeholder="Buscar professor" value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
 {visible.map(t=><article className="team-person" key={t.id}><span className="team-symbol"><GraduationCap size={22}/></span><div className="grow"><strong>{t.name}{t.id===profileId?" (você)":""}</strong><div className="team-tags"><span className={"pill "+(!t.enabled?"neutral":t.activated?"green":"pending")}>{!t.enabled?"Desativado":t.activated?"Ativo":"Convite pendente"}</span><span className="helper">{t.studentIds.length} {t.studentIds.length===1?"aluno vinculado":"alunos vinculados"}</span></div></div><div className="team-actions"><button className="btn outline compact" onClick={()=>onViewStudents(t.id)}><Users size={16}/> Ver alunos</button>{admin&&<button className="btn outline compact" onClick={()=>{setSelected([...t.studentIds]);setEditing(t);setError("")}}><Link2 size={16}/> Vincular alunos</button>}</div></article>)}
 {!visible.length&&<p className="helper">{teachers.length?"Nenhum professor encontrado.":"Nenhum professor cadastrado."}</p>}
 {editing&&<Modal title="Alunos vinculados" subtitle={editing.name} onClose={()=>{if(!busy)setEditing(null)}}><form className="club-form" onSubmit={async e=>{e.preventDefault();if(busy)return;setBusy(true);setError("");try{await update({action:"teacher",id:editing.id,studentIds:selected,expectedStudentIds:editing.studentIds});await onSaved();setEditing(null)}catch(e){setError((e as Error).message)}finally{setBusy(false)}}}><p className="helper">Selecione os alunos pelos quais este professor será responsável. O acesso de outros professores permanece disponível.</p>{!editing.enabled&&<p className="helper">Conta desativada: é possível remover vínculos existentes. Para adicionar, reative a conta em Equipe.</p>}<StudentChoices students={real} selected={selected} onChange={ids=>setSelected(editing.enabled?ids:ids.filter(id=>editing.studentIds.includes(id)))}/>{error&&<p className="formerror" role="alert">{error}</p>}<button className="btn lime" disabled={busy}><Check size={17}/>{busy?"Salvando…":"Salvar vínculos"}</button></form></Modal>}
 </section>;
}
