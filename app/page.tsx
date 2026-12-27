"use client";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  LayoutDashboard,
  Users,
  ClipboardList,
  Dumbbell,
  Settings2,
  UserRound,
  ChevronDown,
  CalendarDays,
  Clock3,
  Layers,
  Play,
  Plus,
  Scale,
  BicepsFlexed,
  Flame,
  TrendingUp,
  TrendingDown,
  Check,
  CheckCheck,
  ChevronRight,
  Pencil,
  Printer,
  Search,
  ClipboardCheck,
  ListChecks,
  Timer,
  History,
  RefreshCw,
  SlidersHorizontal,
  ArrowUpRight,
  ArrowDownRight,
  TriangleAlert,
  Trophy,
  Crown,
  Wallet,
  Radio,
  QrCode,
  ScanLine,
  X,
  Shield,
  GraduationCap,
  Link2,
} from "lucide-react";
import {
  type Entry,
  type Checkin,
  type Row,
  type Student,
  type Assessment,
  type Session,
  type Plan,
  type Machine,
  prettyDate,
  today,
  shift,
  weekdays,
  week,
  fmt,
  sessionFor,
} from "@/lib/gym";
import {
  Modal,
  StudentForm,
  MachineForm,
  PlanForm,
  SessionForm,
} from "@/components/gym-forms";
import {
  AssessmentForm,
  AssessmentReport,
} from "@/components/assessment-sheet";
import { previousAssessment } from "@/lib/assessment";
import { Finance } from "@/components/gym-finance";
import { Management, TrainingProgress } from "@/components/gym-insights";
import { AssessmentPhotos, PhotoComparison } from "@/components/assessment-photos";
import { Logout } from "@/components/logout";
import { Brand } from "@/components/brand";
import { Club } from "@/components/club";
import {MobileNav} from "@/components/mobile-nav";
import {StudentCard,CardScanner} from "@/components/student-card";
import { Comparison, PhysicalChart } from "@/components/gym-chart";
import {StaffTeam,StaffProfile} from "@/components/staff-team";
import {ResponsibilityDialog,ResponsibilityLabels,TeacherDirectory,responsibleTeachers} from "@/components/teacher-directory";
import type {TeacherLink,LinkSelection} from "@/lib/teacher-links";
import type {User} from "@/lib/portable-auth";
const nav = [
  ["Painel", LayoutDashboard],
  ["Alunos", Users],
  ["Avaliações", ClipboardList],
  ["Treinos", Dumbbell],
  ["Aparelhos", Settings2],
  ["Gestão", CalendarDays],
  ["Financeiro", Wallet],
  ["Clube VIP", Crown],
  ["Equipe", Shield],
  ["Perfil", UserRound],
] as const;
type Page = (typeof nav)[number][0];
const mobileDescriptions:Partial<Record<Page,string>>={Aparelhos:"Ocupação, QR e manutenção",Gestão:"Mensalidades, presença e reavaliações",Financeiro:"Recebimentos, despesas e fornecedores","Clube VIP":"Planos, ranking e benefícios",Equipe:"Contas, permissões e vínculos",Perfil:"Minha conta e senha"};
const mobileItems=nav.map(([key,icon])=>({key,label:key,icon,description:mobileDescriptions[key]}));

type Dialog =
  | { kind: "student"; value?: Student }
  | { kind: "assessment"; value?: Assessment }
  | { kind: "report"; value: Assessment }
  | { kind: "plan"; value?: Plan }
  | { kind: "machine"; value?: Machine }
  | { kind: "session"; value: Session };
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((s) => s[0])
    .filter((_, i, a) => i === 0 || i === a.length - 1)
    .join("")
    .toUpperCase();
export default function Home() {
  const [rows, setRows] = useState<Row[]>([]),
    [page, setPage] = useState<Page>("Painel"),
    [sid, setSid] = useState(""),
    [dlg, setDlg] = useState<Dialog | null>(null),
    [busy, setBusy] = useState(false),
    [failure, setFailure] = useState(""),
    [notice, setNotice] = useState(""),
    [modalErr, setModalErr] = useState(""),
    [query, setQuery] = useState(""),
    [planPick, setPlanPick] = useState(""),

    [historyId, setHistoryId] = useState(""),
    [date, setDate] = useState(today),
    [printPlan, setPrintPlan] = useState<Plan | null>(null);
  const [cardStudent,setCardStudent]=useState<Student|null>(null),[scanner,setScanner]=useState(false);
  const [qrNote,setQrNote]=useState(""),[qrError,setQrError]=useState(false),[qrPending,setQrPending]=useState(false);
  const [loaded,setLoaded]=useState(false);
  const [profile,setProfile]=useState<User|null>(null);
  const [teachers,setTeachers]=useState<TeacherLink[]>([]),[responsibilityStudent,setResponsibilityStudent]=useState<Student|null>(null);
  const [studentView,setStudentView]=useState<"students"|"teachers">("students"),[responsibleFilter,setResponsibleFilter]=useState("all");
  const isAdmin=profile?.role==="admin",isOwner=!!profile?.isOwner;
  const allowed=(p:Page)=>p==="Equipe"?isOwner:["Painel","Alunos","Avaliações","Treinos","Perfil"].includes(p)||isAdmin;
  const visibleNav=nav.filter(([p])=>allowed(p));
  const qrOpened = useRef(false);
  const lock = useRef(false),
    baseVersion = useRef(0);
  async function reload() {
    try {
      const res = await fetch("/api/gym", { cache: "no-store" });
      if(res.status===401){window.location.assign("/login");return false;}
      if(res.status===403){window.location.assign("/aluno");return false;}
      if (!res.ok)
        throw Error(
          "Não foi possível carregar as fichas. Confira sua conexão e sessão.",
        );
      const v = (await res.json()) as { rows: Row[]; profile:User;teachers:TeacherLink[] };
      setProfile(v.profile);
      setRows(v.rows);
      setTeachers(v.teachers||[]);
      setLoaded(true);
      setFailure("");
      return true;
    } catch (e) {
      setFailure((e as Error).message);
      return false;
    }
  }
  useEffect(() => {
    try {
      const params=new URL(window.location.href).searchParams;
      if(params.has("qr")){setQrPending(true);setSid(params.get("student")||"");}
      else setSid(localStorage.getItem("pulso-aluno") || "");
    } catch {}
    void reload();
    const check = () => setDate(today());
    const onFocus=()=>{check();void reload()};
    window.addEventListener("focus", onFocus);
    const t = setInterval(check, 60000);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
    };
  }, []);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => setNotice(""), 4200);
      return () => clearTimeout(t);
    }
  }, [notice]);
  useEffect(() => {
    if (printPlan) {
      window.print();
      setPrintPlan(null);
    }
  }, [printPlan]);
  const data = rows.map((r) => r.data),
    students = data
      .filter((e): e is Student => e.kind === "student")
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    student =
      students.find((e) => e.id === sid) ||
      students.find((e) => e.demo) ||
      students[0],
    machines = data
      .filter((e): e is Machine => e.kind === "machine")
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    assess = data
      .filter(
        (e): e is Assessment =>
          e.kind === "assessment" && e.studentId === student?.id,
      )
      .sort((a, b) => a.date.localeCompare(b.date)),
    plans = data
      .filter(
        (e): e is Plan => e.kind === "plan" && e.studentId === student?.id,
      )
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    sessions = data
      .filter(
        (e): e is Session =>
          e.kind === "session" && e.studentId === student?.id,
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  const myStudents=teachers.find(t=>t.id===profile?.id)?.studentIds||[];
  const filteredStudents=students.filter(s=>{
    const linked=responsibleTeachers(teachers,s.id);
    const q=query.trim().toLocaleLowerCase("pt-BR");
    return (responsibleFilter==="all"||(!s.demo&&(responsibleFilter==="unassigned"?!linked.some(t=>t.enabled):linked.some(t=>t.id===responsibleFilter))))&&
      [s.name,...linked.map(t=>t.name)].join(" ").toLocaleLowerCase("pt-BR").includes(q);
  });
  const checkins = data.filter((e):e is Checkin=>e.kind==="checkin" && e.studentId===student?.id);
  const checkedIn = checkins.some(e=>e.date===date);
  const scheduled = plans.filter((p) => p.days.includes(weekdays(date))),
    activePlan =
      plans.find((p) => p.id === planPick) || scheduled[0] || plans[0],
    activeSession =
      activePlan &&
      (sessions.find((s) => s.planId === activePlan.id && s.date === date) ||
        sessionFor(activePlan, date, machines)),
    finished = activeSession?.items.filter((e) => e.done).length || 0,
    isToday = !!activePlan && scheduled.some((p) => p.id === activePlan.id);
  const first = assess[0],
    last = assess.at(-1),
    total = sessions.filter(
      (s) =>
        s.items.every((e) => e.done) &&
        s.date >= shift(date, -29) &&
        s.date <= date,
    ).length;
  function go(p: Page) {
    if(!allowed(p))return;
    setPage(p);
    if(p==="Alunos"){setStudentView("students");setResponsibleFilter("all")}
    setQrNote("");
    setQuery("");
    setHistoryId("");
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function selectStudent(id: string) {
    setQrNote("");
    try {
      localStorage.setItem("pulso-aluno", id);
    } catch {}
    setSid(id);
    setPlanPick("");
    setHistoryId("");
    setQuery("");
  }
  function open(d: Dialog) {
    if(!isAdmin&&(d.kind==="student"||d.kind==="machine"))return;
    baseVersion.current =
      rows.find((r) => r.data.id === d.value?.id)?.version || 0;
    setModalErr("");
    setDlg(d);
  }
  useEffect(()=>{
    if(qrOpened.current || !loaded)return;
    qrOpened.current=true;
    const url=new URL(window.location.href);
    const qr=url.searchParams.get("qr");
    if(qr){
      const chosen=qr==="student"?students.find(s=>s.id===url.searchParams.get("student")):undefined;
      url.searchParams.delete("qr");url.searchParams.delete("student");
      window.history.replaceState(null,"",url.pathname+url.search+url.hash);
      if(chosen){
        selectStudent(chosen.id);go("Painel");setQrError(false);setQrNote("Ficha de "+chosen.name+" aberta pelo QR Code.");
      }else{
        go("Alunos");setQrError(true);setQrNote(qr==="error"?"Não foi possível abrir a ficha. Tente ler o QR novamente.":"QR inválido, substituído ou não pertencente à sua academia. Confira o cartão do aluno.");
      }
      setQrPending(false);return;
    }
    const id=url.searchParams.get("machine");
    if(!id||!isAdmin)return;
    url.searchParams.delete("machine");
    window.history.replaceState(null,"",url.pathname+url.search+url.hash);
    const item=machines.find(m=>m.id===id);
    if(item){go("Aparelhos");open({kind:"machine",value:item});}
    else {go("Aparelhos");setNotice("Este equipamento não foi encontrado na sua academia.");}
  },[loaded,rows.length]);
  async function persist(e: Entry, form = true, links?:LinkSelection) {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setModalErr("");
    try {
      const version = form
        ? baseVersion.current
        : rows.find((r) => r.data.id === e.id)?.version || 0;
      const res = await fetch("/api/gym", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version, data: e, links }),
      });
      const v = (await res.json()) as { version: number; error?: string };
      if (!res.ok) {
        if (res.status === 409) {
          await reload();
          setDlg(null);
        }
        throw Error(v.error || "Falha ao salvar. Tente novamente.");
      }
      setRows((prev) => [
        ...prev.filter((r) => r.data.id !== e.id),
        { version: v.version, data: e },
      ]);
      if(e.kind==="student"&&links){
        setTeachers(prev=>prev.map(t=>({...t,studentIds:[...t.studentIds.filter(id=>id!==e.id),...(links.teacherIds.includes(t.id)?[e.id]:[])]})));
        await reload();
      }
      if (form) {
        setDlg(null);
        setNotice("Registro salvo.");
        if (e.kind === "assessment") setDlg({ kind: "report", value: e });
        if (e.kind === "student") {
          selectStudent(e.id);
          go("Painel");
        }
        if (e.kind === "plan") setPlanPick(e.id);
      }
      return true;
    } catch (err) {
      const msg = (err as Error).message;
      setNotice(msg);
      setModalErr(msg);
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function quickCheck(i: number) {
    if (!activeSession) return;
    void persist(
      {
        ...activeSession,
        items: activeSession.items.map((e, j) =>
          i === j ? { ...e, done: !e.done } : e,
        ),
      },
      false,
    );
  }
  function planAction() {
    if (activeSession) open({ kind: "session", value: activeSession });
    else open({ kind: "plan" });
  }
  function buttonAdd(
    label: string,
    kind: "student" | "assessment" | "plan" | "machine",
  ) {
    return (
      <button className="btn dark" onClick={() => open({ kind })}>
        <Plus size={16} />
        {label}
      </button>
    );
  }
  function checklist() {
    return (
      <section className="card checklist">
        <div className="cardhead">
          <div className="titleicon">
            <span className="smalltile limebg">
              <ListChecks size={19} />
            </span>
            <h2>Checklist do treino</h2>
          </div>
          <span className="counter">
            {finished}/{activeSession?.items.length || 0}
          </span>
        </div>
        {activeSession ? (
          <>
            <div className="track">
              <i
                style={{
                  width: (100 * finished) / activeSession.items.length + "%",
                }}
              />
            </div>
            <div className="checkitems">
              {activeSession.items.map((e, i) => (
                <label
                  className={"checkrow " + (e.done ? "done" : "")}
                  key={e.id}
                >
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={e.done}
                    onChange={() => quickCheck(i)}
                  />
                  <span className="checkbox">
                    <Check size={13} strokeWidth={3} />
                  </span>
                  <span className="exname">
                    {e.name}
                    <small>
                      {e.sets} séries × {e.reps} rep.
                    </small>
                  </span>
                  <span className="kg">
                    {fmt(e.kg, Number.isInteger(e.kg) ? 0 : 1)} kg
                  </span>
                </label>
              ))}
            </div>
            <button className="textbtn bottomlink" onClick={planAction}>
              Registrar cargas <Pencil size={14} />
            </button>
          </>
        ) : (
          <div className="empty">
            Cadastre uma ficha para iniciar o checklist.
          </div>
        )}
      </section>
    );
  }
  function historyList() {
    return (
      <section className="card">
        <div className="cardhead">
          <h2>Histórico de sessões</h2>
          <History size={18} />
        </div>
        {sessions.length ? (
          <div className="list">
            {sessions.map((s) => (
              <div className="historyentry" key={s.id}>
                <button
                  className="listrow"
                  onClick={() => setHistoryId(historyId === s.id ? "" : s.id)}
                  aria-expanded={historyId === s.id}
                >
                  <div>
                    <strong>{s.name}</strong>
                    <small>{prettyDate(s.date, true)}</small>
                  </div>
                  <span className="endgroup">
                    <span className="pill neutral">
                      {s.items.filter((e) => e.done).length}/{s.items.length}{" "}
                      feitos
                    </span>
                    <ChevronDown size={16} />
                  </span>
                </button>
                {historyId === s.id && (
                  <div className="historydetail">
                    {s.items.map((e) => (
                      <p key={e.id}>
                        <span>
                          {e.done ? "✓ " : "○ "}
                          {e.name}
                        </span>
                        <b>
                          {e.sets} × {e.reps} · {fmt(e.kg, 1)} kg
                        </b>
                      </p>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="empty">As sessões registradas aparecem aqui.</div>
        )}
      </section>
    );
  }
  const titles: Record<Page, string> = {
    Painel: "Painel do aluno",
    Alunos: "Alunos",
    Avaliações: "Avaliações físicas",
    Treinos: "Fichas de treino",
    Aparelhos: "Aparelhos",
    Gestão: "Gestão da academia",
    Financeiro: "Financeiro",
    "Clube VIP": "Clube VIP",
    Equipe:"Equipe da academia",
    Perfil:"Meu perfil",
  };
  const subs: Record<Page, string> = {
    Painel: "Evolução física e rotina de treino em um só lugar.",
    Alunos: "Acesse as fichas de todos os alunos e acompanhe os professores responsáveis.",
    Avaliações: "Compare a composição corporal e as medidas ao longo do tempo.",
    Treinos: "Organize os exercícios, registre cargas e acompanhe as sessões.",
    Gestão: "Acompanhe vencimentos, recebimentos e a frequência dos alunos.",
    Financeiro: "Controle contas, fornecedores, recebimentos e despesas.",
    "Clube VIP": "Planos, ranking, premiações, equipamentos conectados e acesso dos alunos.",
    Equipe:"Gerencie contas, permissões e vínculos com os alunos.",
    Perfil:"Gerencie sua conta e senha pessoal.",
    Aparelhos:
      "Consulte as condições e registre a verificação dos equipamentos.",
  };
  return (
    <>
      <div className="app">
        <header className="top">
          <div className="topinner">
            <button
              className="brandbutton"
              aria-label="Tribo do Corpo Academia, painel inicial"
              onClick={() => go("Painel")}
            >
              <Brand />
            </button>
            <nav className="desktop-main-nav" aria-label="Navegação principal">
              {visibleNav.filter(([n])=>n!=="Perfil").map(([n, I]) => (
                <button
                  key={n}
                  className={n === page ? "current" : ""}
                  onClick={() => go(n)}
                  aria-current={n === page ? "page" : undefined}
                >
                  <I size={17} />
                  {n}
                </button>
              ))}
            </nav>
            <div className="coach">
              <span className="coachicon">
                <UserRound size={17} />
              </span>
              <button className="coach-profile" onClick={()=>go("Perfil")} title="Meu perfil" aria-label="Meu perfil"><UserRound size={19}/><span>{profile?.name||"Minha conta"}</span><small>{profile?(isAdmin?"Administrador":"Professor"):""}</small></button><button className="mobile-header-scan iconbtn" aria-label="Ler QR de aluno" onClick={()=>setScanner(true)}><ScanLine size={20}/></button><Logout/>
            </div>
          </div>
        </header>
        <main>
          <div className="pagehead">
            <div>
              <h1>{titles[page]}</h1>
              <p>{subs[page]}</p>
            </div>
            {student && !qrPending && ["Painel", "Treinos", "Avaliações"].includes(page) ? (
              <div className="student-page-actions"><div className="studentpicker">
                <span className="avatar">{initials(student.name)}</span>
                <div>
                  <small>Aluno selecionado</small>
                  <strong>{student.name}</strong>
                </div>
                <ChevronDown size={16} />
                <select
                  aria-label="Aluno selecionado"
                  value={student.id}
                  onChange={(e) => selectStudent(e.target.value)}
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>{isAdmin&&<button onClick={()=>setCardStudent(student)} className="btn outline student-card-shortcut" aria-label={"Cartão QR de "+student.name}><QrCode size={18}/> Cartão QR</button>}</div>
            ) : page === "Alunos" ? (
              <div className="student-page-actions"><button className="btn outline" onClick={()=>setScanner(true)}><ScanLine size={18}/> Ler QR</button>{isAdmin&&buttonAdd("Novo aluno", "student")}</div>
            ) : page === "Aparelhos" ? (
              buttonAdd("Novo aparelho", "machine")
            ) : null}
          </div>
          {qrNote&&<div className={"qr-result "+(qrError?"error":"success")} role={qrError?"alert":"status"}><span>{qrError?<TriangleAlert size={20}/>:<Check size={20}/>}</span><div><strong>{qrNote}</strong>{!qrError&&<div className="qr-result-actions"><button className="btn outline compact" onClick={()=>go("Treinos")}><Dumbbell size={16}/> Treinos</button><button className="btn outline compact" onClick={()=>go("Avaliações")}><ClipboardList size={16}/> Avaliações</button></div>}</div><button className="iconbtn" aria-label="Dispensar aviso" onClick={()=>setQrNote("")}><X size={17}/></button></div>}
          {student&&!student.demo&&!qrPending&&!failure&&page==="Painel"&&<section className="card responsibility-summary"><span className="team-symbol"><GraduationCap size={21}/></span><div className="grow"><h2>Professores responsáveis</h2><ResponsibilityLabels teachers={teachers} student={student}/></div>{isAdmin&&<button className="btn outline compact" onClick={()=>setResponsibilityStudent(student)}><Link2 size={16}/> Alterar vínculos</button>}</section>}
          {student && !qrPending && !failure && page==="Painel" && <section className="card attendance-card"><div><h2>Presença de hoje</h2><p className="helper">{prettyDate(date,true)} · {checkins.filter(c=>c.date>=shift(date,-29)&&c.date<=date).length} dias de presença nos últimos 30 dias</p></div><button className={"btn "+(checkedIn?"outline":"lime")} disabled={busy||checkedIn} onClick={()=>void persist({kind:"checkin",id:"checkin:"+student.id+":"+date,studentId:student.id,date},false)}><Check size={17}/>{checkedIn?"Presença registrada":"Registrar check-in"}</button></section>}
          {student && !qrPending && !failure && page==="Painel" && student.goal && <section className="card goal-card"><div><small>Objetivo individual</small><h2>{student.goal}</h2><p className="helper">{student.goalDate?"Data-alvo: "+prettyDate(student.goalDate,true):"Sem data-alvo"} · {student.goalStatus??"Em andamento"}</p></div>{isAdmin&&<button className="btn outline compact" onClick={()=>open({kind:"student",value:student})}><Pencil size={14}/> Atualizar objetivo</button>}</section>}
          {failure ? (
            <div className="card empty" role="alert">
              <TriangleAlert />
              {failure}
              <button className="btn outline" onClick={reload}>
                <RefreshCw size={15} />
                Tentar novamente
              </button>
            </div>
          ) : qrPending ? (
            <div className="card empty" aria-live="polite"><ScanLine/> Localizando ficha do aluno…</div>
          ) : !loaded ? (
            <div className="card empty">Carregando…</div>
          ) : page==="Equipe"&&isOwner&&profile ? (
            <StaffTeam profile={profile} onChange={()=>void reload()}/>
          ) : page==="Perfil"&&profile ? (
            <StaffProfile profile={profile} onChange={setProfile}/>
          ) : page === "Financeiro"&&isAdmin ? (
            <Finance openPlans={()=>go("Gestão")}/>
          ) : page === "Alunos" ? (
            <div className="team-layout">
              <div className="responsibility-tabs" role="group" aria-label="Modo de acompanhamento">
                <button aria-pressed={studentView==="students"} className={studentView==="students"?"selected":""} onClick={()=>{setStudentView("students");setQuery("")}}><Users size={18}/> Alunos</button>
                <button aria-pressed={studentView==="teachers"} className={studentView==="teachers"?"selected":""} onClick={()=>{setStudentView("teachers");setQuery("")}}><GraduationCap size={18}/> Professores</button>
              </div>
              {studentView==="teachers"?<TeacherDirectory teachers={teachers} students={students} admin={isAdmin} profileId={profile?.id||""} onSaved={reload} onViewStudents={id=>{setResponsibleFilter(id);setStudentView("students");setQuery("")}}/>:
                <section className="card responsibility-list">
                  <div className="responsibility-list-head">
                    <div className="team-between"><h2>Alunos cadastrados <span className="num">{filteredStudents.length}</span></h2><label className="search"><Search size={17}/><input aria-label="Buscar aluno ou professor" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar aluno ou professor"/></label></div>
                    <div className="responsibility-filters">
                      <button type="button" className={"btn "+(responsibleFilter==="all"?"lime":"outline")} onClick={()=>setResponsibleFilter("all")}>Todos <span>{students.length}</span></button>
                      {profile?.role==="teacher"&&<button type="button" className={"btn "+(responsibleFilter===profile.id?"lime":"outline")} onClick={()=>setResponsibleFilter(profile.id)}>Meus alunos <span>{myStudents.length}</span></button>}
                      <label>Professor responsável<select value={responsibleFilter} onChange={e=>setResponsibleFilter(e.target.value)}><option value="all">Todos os professores</option><option value="unassigned">Sem responsável ativo</option>{teachers.map(t=><option key={t.id} value={t.id}>{t.name}{!t.enabled?" (inativo)":""}</option>)}</select></label>
                    </div>
                  </div>
                  {filteredStudents.map(s=><div className="personrow" key={s.id}>
                    <span className="avatar">{initials(s.name)}</span><div className="grow"><strong>{s.name} {s.demo&&<span className="pill neutral">Demonstração</span>}</strong>
                    <small>{s.goal||"Objetivo não informado"}{s.unit?" · "+s.unit:""}</small><ResponsibilityLabels teachers={teachers} student={s}/></div>
                    <div className="student-row-actions responsibility-row-actions"><button className="btn outline compact" onClick={()=>{selectStudent(s.id);go("Painel")}}>Abrir ficha</button>
                    {isAdmin&&<>{!s.demo&&<button className="btn outline compact" aria-label={"Professores de "+s.name} onClick={()=>setResponsibilityStudent(s)}><GraduationCap size={16}/> Professores</button>}<button className="btn outline compact" aria-label={"Cartão QR de "+s.name} onClick={()=>setCardStudent(s)}><QrCode size={16}/> QR</button>
                    <a className="btn outline compact" href={"/aluno?student="+encodeURIComponent(s.id)}>Portal</a><button className="iconbtn" aria-label={"Editar "+s.name} onClick={()=>open({kind:"student",value:s})}><Pencil size={16}/></button></>}</div>
                  </div>)}
                  {!filteredStudents.length&&<div className="empty">Nenhum aluno encontrado para este filtro.</div>}
                </section>}
            </div>
          ) : !student ? (
            <div className="card empty" aria-live="polite">
              {loaded?<><p>{isAdmin?"Nenhum aluno cadastrado.":"Nenhum aluno real cadastrado na academia."}</p>{isAdmin&&buttonAdd("Novo aluno","student")}</>:"Carregando fichas…"}
            </div>
          ) : (
            <>
              {page === "Painel" && (
                <>
                  <section className="hero">
                    <div className="herocontent">
                      <span className="heroeyebrow">
                        <span />{" "}
                        {isToday ? "TREINO DE HOJE" : "FICHA DE TREINO"}
                      </span>
                      <h2>
                        {activePlan
                          ? activePlan.name + " · " + activePlan.focus
                          : "Monte o primeiro treino"}
                      </h2>
                      <div className="herometa">
                        <span>
                          <Dumbbell size={16} />
                          {activePlan?.exercises.length || 0} exercícios
                        </span>
                        <i />
                        <span>
                          <Clock3 size={16} />
                          {activePlan?.minutes || 0} min
                        </span>
                      </div>
                      <button className="btn lime" onClick={planAction}>
                        {activePlan ? (
                          <Play size={15} fill="currentColor" />
                        ) : (
                          <Plus size={16} />
                        )}{" "}
                        {activePlan
                          ? finished
                            ? "Abrir treino"
                            : "Iniciar treino"
                          : "Criar ficha"}
                      </button>
                    </div>
                    <div className="heroslashes" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </div>
                  </section>
                  <div className="sectionheading">
                    <h2>Indicadores de desempenho</h2>
                    <button
                      className="btn outline compact"
                      onClick={() => open({ kind: "assessment" })}
                    >
                      <Plus size={15} />
                      Nova avaliação
                    </button>
                  </div>
                  <div className="metrics">
                    {[
                      {
                        label: "Peso corporal",
                        I: Scale,
                        tone: "blue",
                        v: last?.weight,
                        unit: "kg",
                        delta:
                          last && first ? last.weight - first.weight : null,
                      },
                      {
                        label: "Massa muscular",
                        I: BicepsFlexed,
                        tone: "green",
                        v: last?.muscle,
                        unit: "kg",
                        delta:
                          last?.muscle != null && first?.muscle != null
                            ? last.muscle - first.muscle
                            : null,
                      },
                      {
                        label: "Gordura corporal",
                        I: Flame,
                        tone: "orange",
                        v: last?.fat,
                        unit: "%",
                        delta:
                          last?.fat != null && first?.fat != null
                            ? last.fat - first.fat
                            : null,
                      },
                      {
                        label: "Treinos concluídos",
                        I: Dumbbell,
                        tone: "violet",
                        v: total,
                        unit: "treinos",
                        delta: null,
                      },
                    ].map(({ label, I, tone, v, unit, delta }, i) => (
                      <div key={label} className="card metric">
                        <div className="metrictitle">
                          <span className={"tile " + tone}>
                            <I size={19} />
                          </span>
                          <span>{label}</span>
                        </div>
                        <div className="metricvalue">
                          {fmt(v, i === 3 ? 0 : 1)} <small>{unit}</small>
                        </div>
                        <div className="metricnote">
                          {i === 3 ? (
                            <>
                              <CalendarDays size={14} /> Últimos 30 dias
                            </>
                          ) : delta != null && assess.length > 1 ? (
                            <>
                              <span className="delta">
                                {delta < 0 ? (
                                  <ArrowDownRight size={13} />
                                ) : (
                                  <ArrowUpRight size={13} />
                                )}{" "}
                                {delta > 0 ? "+" : ""}
                                {fmt(delta)} {i === 2 ? "p.p." : "kg"}
                              </span>
                              <span>desde o início</span>
                            </>
                          ) : (
                            <span>
                              {last ? "Avaliação inicial" : "Sem avaliação"}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="dashgrid">
                    <div className="stack">
                      <PhysicalChart list={assess} />
                      <section className="card recent">
                        <div className="cardhead">
                          <h2>Última avaliação</h2>
                          <button
                            className="textbtn"
                            onClick={() => go("Avaliações")}
                          >
                            Ver histórico <History size={14} />
                          </button>
                        </div>
                        {last ? (
                          <div className="assessmentrow">
                            <span className="tile neutral">
                              <ClipboardCheck size={19} />
                            </span>
                            <div>
                              <strong>{prettyDate(last.date, true)}</strong>
                              <small>{last.method || "Avaliação física"}</small>
                            </div>
                            <button
                              className="iconbtn"
                              aria-label="Ver ficha da última avaliação"
                              onClick={() =>
                                open({ kind: "report", value: last })
                              }
                            >
                              <ClipboardList size={16} />
                            </button>
                          </div>
                        ) : (
                          <div className="empty">
                            Nenhuma avaliação registrada.
                          </div>
                        )}
                      </section>
                    </div>
                    {checklist()}
                  </div>
                </>
              )}
              {page === "Avaliações" && (
                <>
                  <div className="sectionheading firstsection">
                    <h2>Histórico de {student.name.split(" ")[0]}</h2>
                    {buttonAdd("Nova avaliação", "assessment")}
                  </div>
                  {last && (
                    <section className="latest-sheet">
                      <div className="latest-symbol">
                        <ClipboardCheck size={26} />
                      </div>
                      <div className="latest-text">
                        <small>Última avaliação</small>
                        <h3>{prettyDate(last.date, true)}</h3>
                      </div>
                      <div className="latest-return">
                        <CalendarDays size={17} />
                        <span>
                          Próxima avaliação
                          <strong>
                            {last.nextDate
                              ? prettyDate(last.nextDate, true)
                              : "A definir"}
                          </strong>
                        </span>
                      </div>
                      <button
                        className="btn lime"
                        onClick={() => open({ kind: "report", value: last })}
                      >
                        <ClipboardList size={16} />
                        Ver ficha
                      </button>
                    </section>
                  )}
                  <div className="dashgrid">
                    <div className="stack">
                      <PhysicalChart list={assess} />
                      {isAdmin&&<PhotoComparison key={student.id+"-photos-"+assess.length} list={assess}/>}
                      <Comparison
                        key={student.id + "-" + assess.length}
                        list={assess}
                      />
                    </div>
                    <section className="card">
                      <div className="cardhead">
                        <h2>Avaliações registradas</h2>
                        <span className="counter">{assess.length}</span>
                      </div>
                      {assess
                        .slice()
                        .reverse()
                        .map((a) => (
                          <button
                            key={a.id}
                            className="listrow"
                            onClick={() => open({ kind: "report", value: a })}
                          >
                            <div>
                              <strong>{prettyDate(a.date, true)}</strong>
                              <small>
                                {a.method} · {fmt(a.weight)} kg
                              </small>
                            </div>
                            <ClipboardList size={16} />
                          </button>
                        ))}
                      {!assess.length && (
                        <div className="empty">
                          Registre a primeira avaliação do aluno.
                        </div>
                      )}
                    </section>
                  </div>
                </>
              )}
              {page === "Treinos" && (
                <>
                  <div className="sectionheading firstsection">
                    <h2>Rotina semanal</h2>
                    {buttonAdd("Nova ficha", "plan")}
                  </div>
                  {!!plans.length && (
                    <div className="planbuttons fit-plans">
                      {plans.map((p) => (
                        <button
                          key={p.id}
                          className={
                            "plancard " +
                            (p.id === activePlan?.id ? "selected" : "")
                          }
                          onClick={() => setPlanPick(p.id)}
                        >
                          <span className="tile green">
                            <Dumbbell size={19} />
                          </span>
                          <span>
                            <b>
                              {p.name} · {p.focus}
                            </b>
                            <small>
                              {p.days.length
                                ? p.days
                                    .slice()
                                    .sort()
                                    .map((d) => week[d])
                                    .join(" · ")
                                : "Sem dia fixo"}
                            </small>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="dashgrid">
                    <div className="stack">
                      {activePlan ? (
                        <section className="card">
                          <div className="cardhead">
                            <h2>
                              {activePlan.name} · {activePlan.focus}
                            </h2>
                            <div className="endgroup">
                              <button
                                className="iconbtn"
                                aria-label="Imprimir ficha ou salvar PDF"
                                title="Imprimir ficha ou salvar PDF"
                                onClick={() => setPrintPlan(activePlan)}
                              >
                                <Printer size={17} />
                              </button>
                              <button
                                className="iconbtn"
                                aria-label="Editar ficha de treino"
                                onClick={() =>
                                  open({ kind: "plan", value: activePlan })
                                }
                              >
                                <Pencil size={16} />
                              </button>
                            </div>
                          </div>
                          <div className="fit-list">
  <div className="fit-summary"><Clock3 size={17}/>{activePlan.minutes} min · {activePlan.exercises.length} exercícios <b>{finished} concluídos</b></div>
  {activePlan.exercises.map((e,i)=>{
    const m=machines.find(x=>x.id===e.machineId)
    const item=activeSession?.items.find(x=>x.id===e.id)
    return <article className={"fit-row "+(item?.done?"complete":"")} key={e.id}>
      <span className="fit-index">{item?.done?"✓":i+1}</span>
      <div><strong>{e.name}</strong><small>{m?.name||"Peso livre"}</small>
      <div className="fit-meta"><span>{e.sets} × {e.reps}</span><span>{fmt(item?.kg??e.kg,1)} kg</span><span>{e.rest}s pausa</span></div>
      {e.guide&&<p className="helper">{e.guide}</p>}</div>
      {m&&isAdmin&&<button className="iconbtn" title="Ver aparelho" aria-label={"Ver "+m.name} onClick={()=>open({kind:"machine",value:m})}><Dumbbell size={18}/></button>}
    </article>
  })}
</div>
                          {activePlan.notes && (
                            <p className="inset">{activePlan.notes}</p>
                          )}
                          <div className="cardfoot">
                            <button className="btn lime" onClick={planAction}>
                              <Play size={15} />
                              Abrir sessão de hoje
                            </button>
                          </div>
                        </section>
                      ) : (
                        <div className="card empty">
                          <Dumbbell />
                          Crie a primeira ficha de treino para este aluno.
                        </div>
                      )}
                      <TrainingProgress key={student.id} sessions={sessions}/>
                      {historyList()}
                    </div>
                    {checklist()}
                  </div>
                </>
              )}
              {isAdmin&&page === "Clube VIP" && <Club data={data} students={students} machines={machines} reload={reload} studentId={student.id}/>}
              {isAdmin&&page === "Gestão" && <Management reload={reload} data={data} students={students.map(s=>({...s,instructor:responsibleTeachers(teachers,s.id).map(t=>t.name+(!t.enabled?" (inativo)":!t.activated?" (pendente)":"")).join(", ")||(s.instructor?s.instructor+" (referência antiga)":"")}))} openStudent={(id,mode)=>{selectStudent(id);if(mode==="agenda"){go("Avaliações")}else if(mode==="membership"){const s=students.find(s=>s.id===id);if(s)open({kind:"student",value:s});}else go("Painel");}}/>}
              {isAdmin&&page === "Aparelhos" && (
                <Club initial="Ocupação" inspect={m=>open({kind:"machine",value:m})} data={data} students={students} machines={machines} reload={reload} studentId={student.id}/>
              )}
            </>
          )}
        </main>
        <footer className="sitefoot">
          <Brand />
          <span>Gestão de treino e desempenho</span>
        </footer>
        <MobileNav items={mobileItems.filter(i=>allowed(i.key))} primary={["Painel","Alunos","Treinos","Avaliações"]} current={page} onSelect={go} actions={[{label:"Ler QR de aluno",description:"Abrir ficha por câmera ou link",icon:ScanLine,onClick:()=>setScanner(true)}]}/>
      </div>
      {isAdmin&&responsibilityStudent&&<ResponsibilityDialog student={responsibilityStudent} teachers={teachers} onClose={()=>setResponsibilityStudent(null)} onSaved={reload}/>}
      {scanner&&<CardScanner onClose={()=>setScanner(false)}/>}
      {cardStudent&&<Modal key={"card-"+cardStudent.id} title="Cartão digital do aluno" onClose={()=>setCardStudent(null)}><StudentCard key={cardStudent.id} studentId={cardStudent.id} name={cardStudent.name} admin/></Modal>}
      {dlg?.kind==="student"&&!student&&<Modal title="Novo aluno" onClose={()=>{if(!busy)setDlg(null)}}>{modalErr&&<p className="formerror">{modalErr}</p>}<StudentForm value={dlg.value} teachers={teachers} save={(entry,links)=>persist(entry,true,links)} busy={busy}/></Modal>}
      {dlg && student && (
        <Modal
          key={dlg.kind + "-" + (dlg.value?.id || "new")}
          title={
            dlg.kind === "report"
              ? "Ficha de avaliação física"
              : dlg.kind === "student"
                ? dlg.value
                  ? "Editar aluno"
                  : "Novo aluno"
                : dlg.kind === "plan"
                  ? dlg.value
                    ? "Editar ficha de treino"
                    : "Nova ficha de treino"
                  : dlg.kind === "assessment"
                    ? dlg.value
                      ? "Editar avaliação"
                      : "Nova avaliação física"
                    : dlg.kind === "machine"
                      ? dlg.value
                        ? "Verificar aparelho"
                        : "Novo aparelho"
                      : dlg.value.name + " · Sessão"
          }
          subtitle={
            ["plan", "assessment", "session"].includes(dlg.kind)
              ? student.name
              : undefined
          }
          onClose={() => {
            if (!busy) setDlg(null);
          }}
        >
          {modalErr && (
            <p className="formerror" role="alert">
              {modalErr}
            </p>
          )}
          {dlg.kind === "student" ? (
            <StudentForm value={dlg.value} teachers={teachers} save={(entry,links)=>persist(entry,true,links)} busy={busy} />
          ) : dlg.kind === "report" ? (
            <>
              <AssessmentReport
                value={dlg.value}
                student={student}
                previous={previousAssessment(
                  assess,
                  student.id,
                  dlg.value.date,
                  dlg.value.id,
                )}
              />
              {isAdmin&&<AssessmentPhotos assessment={dlg.value}/>}
              <footer className="formfoot report-actions">
                <button className="btn outline" onClick={() => window.print()}>
                  <Printer size={16} />
                  Imprimir / PDF
                </button>
                <button
                  className="btn lime"
                  onClick={() => open({ kind: "assessment", value: dlg.value })}
                >
                  <Pencil size={16} />
                  Editar avaliação
                </button>
              </footer>
            </>
          ) : dlg.kind === "assessment" ? (
            <AssessmentForm
              value={dlg.value}
              student={student}
              existing={assess}
              save={persist}
              busy={busy}
            />
          ) : dlg.kind === "plan" ? (
            <PlanForm
              value={dlg.value}
              student={student}
              machines={machines}
              save={persist}
              busy={busy}
            />
          ) : dlg.kind === "machine" ? (
            <MachineForm value={dlg.value} save={persist} busy={busy} />
          ) : (
            <SessionForm
              value={dlg.value}
              machines={machines}
              save={persist}
              busy={busy}
            />
          )}
        </Modal>
      )}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      {dlg?.kind === "report" && student && (
        <article className="printonly assessment-print">
          <header className="print-brand"><Brand compact/><h1>Ficha de avaliação física</h1></header>
          <AssessmentReport
            value={dlg.value}
            student={student}
            previous={previousAssessment(
              assess,
              student.id,
              dlg.value.date,
              dlg.value.id,
            )}
          />
        </article>
      )}
      {printPlan && (
        <article className="printonly">
          <header className="print-brand"><Brand compact/><h1>Ficha de treino</h1></header>
          <h2>
            {student.name} — {printPlan.name} · {printPlan.focus}
          </h2>
          <p>
            {printPlan.days.map((d) => week[d]).join(" · ")} |{" "}
            {printPlan.minutes} min
          </p>
          <table>
            <thead>
              <tr>
                <th>Feito</th>
                <th>Exercício / aparelho</th>
                <th>Séries × repetições</th>
                <th>Carga</th>
                <th>Pausa</th>
              </tr>
            </thead>
            <tbody>
              {printPlan.exercises.map((e) => (
                <tr key={e.id}>
                  <td>□</td>
                  <td>
                    {e.name}
                    <small>
                      {machines.find((m) => m.id === e.machineId)?.name ||
                        "Peso livre"}
                    </small>
                  </td>
                  <td>
                    {e.sets} × {e.reps}
                  </td>
                  <td>{fmt(e.kg)} kg</td>
                  <td>{e.rest} s</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>{printPlan.notes}</p>
        </article>
      )}
    </>
  );
}
