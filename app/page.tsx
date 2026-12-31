"use client";
import {Reception} from "@/components/smart-desk";
import {EditorScreen,usePageHistory,smart} from "@/components/smart-ui";
import {Profile360} from "@/components/journey";
import {StaffLive} from "@/components/tribo-live";
import {StudioPanel} from "@/components/studio";
import {FloorMap} from "@/components/floor-editor";
import {MapPinned} from "lucide-react";
import {SuitePanel} from "@/components/tribo-suite";
import {moduleFor} from "@/lib/tribo-suite";
import { useEffect, useRef, useState, useMemo } from "react";
import {
  Users,
  ClipboardList,
  Dumbbell,
  ChevronDown,
  CalendarDays,
  CalendarCheck,
  Clock3,
  Play,
  Plus,
  Scale,
  BicepsFlexed,
  Flame,
  TrendingUp,
  Check,
  Pencil,
  Printer,
  Search,
  Camera,
  ClipboardCheck,
  ListChecks,
  History,
  RefreshCw,
  ArrowUpRight,
  ArrowDownRight,
  TriangleAlert,
  QrCode,
  ScanLine,
  X,
  GraduationCap,
  Award,
  MessageCircle,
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
  workoutProfile, illustrationLabels, type IllustrationProfile,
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
import {TrainingCenter} from "@/components/training-center";
import {TrainingChart} from "@/components/training-chart";
import {describe} from "@/lib/training";
import { Management } from "@/components/gym-insights";
import { AssessmentPhotos, PhotoComparison } from "@/components/assessment-photos";
import { Brand } from "@/components/brand";
import { Club } from "@/components/club";
import {StudentCard,CardScanner} from "@/components/student-card";
import { Comparison, PhysicalChart } from "@/components/gym-chart";
import {ExerciseThumbnail,MotionDialog} from "@/components/workout-motion";
import {WorkoutPrintSheet} from "@/components/workout-print";
import {RelationshipManager,RelationshipShortcut} from "@/components/gym-relationships";
import {AttendanceManager} from "@/components/gym-attendance";
import {GymAgenda,type AgendaSeed} from "@/components/gym-agenda";
import {PayManagement} from "@/components/tribo-pay";
import {AccessManagement} from "@/components/tribo-access";
import {StaffTeam,StaffProfile} from "@/components/staff-team";
import {ResponsibilityDialog,ResponsibilityLabels,TeacherDirectory,responsibleTeachers} from "@/components/teacher-directory";
import type {TeacherLink,LinkSelection} from "@/lib/teacher-links";
import type {User} from "@/lib/portable-auth";
import {PlanReview} from "@/components/plan-review";
import {RegistrationPanel} from "@/components/student-registration";
import { WorkspaceNav } from "@/components/workspace-nav";
import {RewardsManager} from "@/components/rewards";
import {EvolutionManager} from "@/components/evolution";
import { DailyOverview } from "@/components/daily-overview";
import { canOpen, matchesSearch, initials, selectedStudent, type Page } from "@/lib/workspace";

type Dialog =
  | { kind: "student"; value?: Student }
  | { kind: "assessment"; value?: Assessment }
  | { kind: "report"; value: Assessment }
  | { kind: "plan"; value?: Plan;focusExercise?:string }
  | { kind: "machine"; value?: Machine }
  | { kind: "session"; value: Session };
export default function Home() {
  const [rows, setRows] = useState<Row[]>([]),
    [page, setPage] = useState<Page>("Hoje"),
    [finder, setFinder] = useState<"all"|"student"|"modules"|null>(null),
    [pageSize,setPageSize] = useState(24),
    [view,setView] = useState<"Histórico"|"Evolução"|"Fotos">("Histórico"),
    [sid, setSid] = useState(""),
    [dlg, setDlg] = useState<Dialog | null>(null),
    [reportView,setReportView]=useState<"summary"|"photos">("summary"),
    [busy, setBusy] = useState(false),
    [failure, setFailure] = useState(""),
    [notice, setNotice] = useState(""),
    [modalErr, setModalErr] = useState(""),
    [query, setQuery] = useState(""),
    [planPick, setPlanPick] = useState(""),

    [historyId, setHistoryId] = useState(""),
    [date, setDate] = useState(today),
    [printPlan, setPrintPlan] = useState<Plan | null>(null);
  const [trainerMotion,setTrainerMotion]=useState<{exercise:Plan["exercises"][number];profile:IllustrationProfile}|null>(null);
  const [cardStudent,setCardStudent]=useState<Student|null>(null),[scanner,setScanner]=useState(false);
  const [qrNote,setQrNote]=useState(""),[qrError,setQrError]=useState(false),[qrPending,setQrPending]=useState(false);
  const [loaded,setLoaded]=useState(false);
  const [billingId,bill]=useState("");
  const [clubTab,setClubTab]=useState("Ranking");
  const [profile,setProfile]=useState<User|null>(null);
  const [evolutionSeed,setEvolutionSeed]=useState<string|undefined>();
  const [rewardsSeed,setRewardsSeed]=useState<string|undefined>();
  const [relationshipSeed,setRelationshipSeed]=useState<string|undefined>();
  const [attendanceSeed,setAttendanceSeed]=useState<string|undefined>();
  const [agendaSeed,setAgendaSeed]=useState<AgendaSeed|undefined>();
  const [teachers,setTeachers]=useState<TeacherLink[]>([]),[responsibilityStudent,setResponsibilityStudent]=useState<Student|null>(null);
  const [studentView,setStudentView]=useState<"students"|"teachers">("students"),[responsibleFilter,setResponsibleFilter]=useState("all"),[membershipFilter,setMembershipFilter]=useState("all"),[unitFilter,setUnitFilter]=useState("all");
  const isAdmin=profile?.role==="admin",isOwner=!!profile?.isOwner;
  const allowed=(p:Page)=>canOpen(p,profile);
  const refreshId = useRef(0);
  const account = useRef("");
  const dirtyMap=useRef(false);
  const qrOpened = useRef(false);
  const assessmentCloseGuard=useRef<(()=>boolean)|null>(null);
  const photoCloseGuard=useRef<(()=>boolean)|null>(null);
  const lock = useRef(false),
    baseVersion = useRef(0);
  async function reload() {
    const request = ++refreshId.current;
    try {
      const res = await fetch("/api/gym", { cache: "no-store" });
      if(res.status===401){window.location.assign("/login");return false;}
      if(res.status===403){window.location.assign("/aluno");return false;}
      if (!res.ok)
        throw Error(
          "Não foi possível carregar as fichas. Confira sua conexão e sessão.",
        );
      const v = (await res.json()) as { rows: Row[]; profile:User;teachers:TeacherLink[] };
      if(request!==refreshId.current)return false;
      const key=JSON.stringify([v.profile.owner,v.profile.id,v.profile.role]);
      if(account.current&&account.current!==key){window.location.replace("/");return false;}
      account.current=key;
      setProfile(v.profile);
      setRows(v.rows);
      setTeachers(v.teachers||[]);
      setLoaded(true);
      setFailure("");
      return true;
    } catch (e) {
      if(request===refreshId.current)setFailure((e as Error).message);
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
  const data = useMemo(()=>rows.map(r=>r.data),[rows]),
    students = data
      .filter((e): e is Student => e.kind === "student")
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    student = selectedStudent(students,sid),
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
  const realStudents=students.filter(s=>!s.demo);
  const memberStatus=(s:Student)=>s.demo?"Demonstração":!s.membership?"Sem plano":s.membership.status==="Pausado"?"Pausado":s.membership.status==="Pendente"?"Pendente":!s.membership.due?"Sem vencimento":s.membership.due<date?"Vencido":"Ativo";
  const unitOptions=[...new Set(realStudents.map(s=>s.unit).filter((u):u is string=>!!u))].sort((a,b)=>a.localeCompare(b,"pt-BR"));
  const [privateMatches,match]=useState<string[]>([]),[lookupError,lookupWarn]=useState(false);
  useEffect(()=>{
    match([]);lookupWarn(false);
    if(!isAdmin||page!=="Alunos"||query.replace(/\D/g,"").length<4||/[a-z]/i.test(query))return;
    let current=true;
    const timer=setTimeout(()=>{smart<string[]>({action:"search",text:query}).then(ids=>{if(current)match(ids)}).catch(()=>{if(current)lookupWarn(true)})},300);
    return()=>{clearTimeout(timer);current=false};
  },[query,page,isAdmin]);
  const filteredStudents=students.filter(s=>{
    const linked=responsibleTeachers(teachers,s.id);

    return (responsibleFilter==="all"||(!s.demo&&(responsibleFilter==="unassigned"?!linked.some(t=>t.enabled):linked.some(t=>t.id===responsibleFilter))))&&
      (!isAdmin||membershipFilter==="all"||membershipFilter==="real"&&!s.demo||memberStatus(s)===membershipFilter)&&(unitFilter==="all"||s.unit===unitFilter)&&(matchesSearch([s.name,s.unit,...linked.map(t=>t.name)].join(" "),query)||isAdmin&&privateMatches.includes(s.id));
  });
  const checkins = data.filter((e):e is Checkin=>e.kind==="checkin" && e.studentId===student?.id);
  const checkedIn = checkins.some(e=>e.date===today());
  const scheduled = plans.filter((p) => p.days.includes(weekdays(date))),
    activePlan =
      plans.find((p) => p.id === planPick) || scheduled[0] || plans[0],
    activeSession =
      activePlan &&
      (sessions.find((s) => s.planId === activePlan.id && s.date === date) ||
        sessionFor(activePlan, date, machines)),
    finished = activeSession?.items.filter((e) => e.done).length || 0,
    isToday = !!activePlan && scheduled.some((p) => p.id === activePlan.id);
  const activeVisual=workoutProfile(student?.illustrationProfile,activePlan?.illustrationProfile);
  const printStudent=students.find(s=>s.id===printPlan?.studentId);
  const first = assess[0],
    last = assess.at(-1),
    total = sessions.filter(
      (s) =>
        s.items.length>0 && s.items.every((e) => e.done) &&
        s.date >= shift(date, -29) &&
        s.date <= date,
    ).length;
  const directory=useRef<{view:typeof studentView;size:number;filter:string;teacher:string;plan:string;unit:string;scroll:number}|null>(null);
  usePageHistory(page,!!profile,(name,id)=>{
   if(name in titles&&allowed(name as Page)){
    if(!go(name as Page))return false;
    if(id&&students.some(x=>x.id===id))selectStudent(id);
    const d=directory.current;
    if(name==="Alunos"&&d){
     setQuery(d.filter);setPageSize(d.size);setStudentView(d.view);setResponsibleFilter(d.teacher);setMembershipFilter(d.plan);setUnitFilter(d.unit);
     requestAnimationFrame(()=>window.scrollTo({top:d.scroll,behavior:"instant"}));
    }
   }
  },student?.id);
  function go(p: Page) {
    if(page==="Mapa da academia"&&p!==page&&dirtyMap.current&&!confirm("Sair sem salvar as alterações no mapa?"))return;
    if(page==="Alunos"&&p!==page)directory.current={view:studentView,size:pageSize,filter:query,teacher:responsibleFilter,plan:membershipFilter,unit:unitFilter,scroll:window.scrollY};
    if(p!=="Tribo Evolution")setEvolutionSeed(undefined);
    if(p!=="Tribo Rewards")setRewardsSeed(undefined);
    if(!allowed(p))return;
    if(p!=="Tribo Pay")bill("");
    setFinder(null);setPage(p);
    setView("Histórico");
    setPageSize(24);
    if(p!=="Clube VIP")setClubTab("Ranking");
    if(p!=="Agenda")setAgendaSeed(undefined);
    if(p!=="Frequência")setAttendanceSeed(undefined);
    if(p!=="Relacionamento")setRelationshipSeed(undefined);
    if(p==="Alunos"){setStudentView("students");setResponsibleFilter("all");setMembershipFilter("all");setUnitFilter("all")}
    setQrNote("");
    setQuery("");
    setHistoryId("");
    window.scrollTo({ top: 0, behavior: "instant" });
    return true;
  }
  function selectStudent(id: string) {
    setQrNote("");
    try {
      localStorage.setItem("pulso-aluno", id);
    } catch {}
    setSid(id);
    setView("Histórico");
    setPlanPick("");
    setHistoryId("");
    setQuery("");
  }
  function open(d: Dialog) {
    if(!isAdmin&&(d.kind==="student"||d.kind==="machine"))return;
    baseVersion.current =
      rows.find((r) => r.data.id === d.value?.id)?.version || 0;
    setModalErr("");
    if(d.kind==="report")setReportView("summary");
    setDlg(d);
  }
  function startAssessment(id:string){
    const current=rows.map(r=>r.data).find((e):e is Assessment=>e.kind==="assessment"&&e.studentId===id&&e.date===today());
    selectStudent(id);go("Avaliações");open(current?{kind:"assessment",value:current}:{kind:"assessment"});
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
  async function persist(e: Entry, form = true, links?:LinkSelection,draftRevision?:number,photo?:string) {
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
        body: JSON.stringify({ version, data: e, links, draftRevision,photo }),
      });
      const v = (await res.json()) as { version: number; error?: string; imageKey?:string };
      if (!res.ok) {
        if (res.status === 409 || (e.kind==="assessment"&&res.status===422&&v.error?.includes("Já existe"))) {
          await reload();
          if(form&&e.kind!=="assessment")throw Error((v.error||"Conflito ao salvar.")+" Confira os dados desta tela antes de voltar e reabrir o registro atualizado.");
        }
        throw Error(v.error || "Falha ao salvar. Tente novamente.");
      }
      if(e.kind==="machine"&&photo!==undefined)e.imageKey=v.imageKey;
      refreshId.current++;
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
        if (e.kind === "assessment"){setReportView("photos");setDlg({ kind: "report", value: e });}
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
      if(form)document.querySelector(".sc-screen")?.scrollTo({top:0});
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
                    disabled={busy||!!e.rounds}
                    title={e.rounds?"Use Registrar cargas para revisar as séries":undefined}
                    checked={e.done}
                    onChange={() => quickCheck(i)}
                  />
                  <span className="checkbox">
                    <Check size={13} strokeWidth={3} />
                  </span>
                  <span className="exname">
                    {e.name}
                    <small>
                      {e.rounds?e.rounds.length+" séries registradas · máx.":e.sets+" séries × "+e.reps+" rep."}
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
                          {e.done||e.rounds?describe(e):"Pendente"}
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
  function schedule(seed:AgendaSeed) { setAgendaSeed(seed); go("Agenda"); }
  function openPage(id:string,target:Page) { if(target==="Tribo Pay")bill(id);selectStudent(id); go(target); }
  const titles: Record<Page, string> = {
    Recepção:"Recepção",
    "Tribo Connect":"Tribo Connect","Tribo Sign":"Tribo Sign","Tribo Insights":"Tribo Insights","Tribo Store":"Tribo Store","Tribo Classes":"Tribo Classes","Tribo Coach AI":"Tribo Coach AI","Tribo Safe":"Tribo Safe","Tribo Multi":"Tribo Multi",
    Hoje: "Hoje",
    Monitor:"Acompanhamento de treinos",
    Painel: "Ficha do aluno",
    Alunos: "Alunos",
    Avaliações: "Avaliações físicas",
    Agenda:"Agenda de atendimentos",
    Frequência:"Frequência",
    "Tribo Pay":"Tribo Pay","Tribo Access":"Tribo Access",
    Treinos: "Fichas de treino",
    "Tribo Evolution":"Tribo Evolution",
    "Tribo Rewards":"Tribo Rewards",
    Aparelhos: "Aparelhos", "Mapa de calor":"Mapa de calor","Manutenção":"Manutenção","Tribo TV":"Tribo TV","Mapa da academia":"Mapa da academia",
    Gestão: "Gestão da academia",
    Relacionamento:"Relacionamento com alunos",
    Financeiro: "Financeiro",
    "Clube VIP": "Clube VIP",
    Equipe:"Equipe da academia",
    Perfil:"Meu perfil",
  };
  const subs: Record<Page, string> = {
    Recepção:"Matrículas, cadastros e acompanhamento.",
    "Tribo Connect":"Matrículas e relacionamento.","Tribo Sign":"Documentos e aceites eletrônicos.","Tribo Insights":"Visão consolidada da academia.","Tribo Store":"Produtos e estoque.","Tribo Classes":"Aulas e lista de espera.","Tribo Coach AI":"Assistente de treino.","Tribo Safe":"Backups e registro de operações.","Tribo Multi":"Gestão de unidades.",
    Hoje: "",
    Monitor:"Veja os relatos dos alunos e escolha quais fichas revisar.",
    Painel: "Treino, metas e acompanhamento individual.",
    Alunos: "Acesse as fichas de todos os alunos e acompanhe os professores responsáveis.",
    Avaliações: "Compare a composição corporal e as medidas ao longo do tempo.",
    Agenda:"Organize horários, confirmações e reavaliações dos alunos.",
    Frequência:"Confirme entradas e acompanhe a regularidade dos alunos.",
    "Tribo Pay":"Emita cobranças Pix e concilie mensalidades.","Tribo Access":"Registre entradas e saídas com QR temporário.",
    Treinos: "Organize os exercícios, registre cargas e acompanhe as sessões.",
    "Tribo Evolution":"Classifique alunos, valide promoções e acompanhe conquistas.",
    "Tribo Rewards":"Gerencie pontos, recompensas e fidelidade dos alunos.",
    Gestão: "Acompanhe vencimentos, recebimentos e a frequência dos alunos.",
    Relacionamento:"Lembretes de aniversários, renovações e preferências de contato.",
    Financeiro: "Controle contas, fornecedores, recebimentos e despesas.",
    "Clube VIP": "Planos, ranking, premiações, equipamentos conectados e acesso dos alunos.",
    Equipe:"Gerencie contas, permissões e vínculos com os alunos.",
    Perfil:"Gerencie sua conta e senha pessoal.",
    "Mapa de calor":"Utilização","Manutenção":"Serviços","Tribo TV":"Exibição","Mapa da academia":"Organize o espaço e localize os aparelhos.",
    Aparelhos:
      "Consulte as condições e registre a verificação dos equipamentos.",
  };
  return (
    <>
      <div className="app workspace">
        <WorkspaceNav profile={profile} page={page} go={go} student={student} students={students}
          scan={()=>setScanner(true)} add={()=>open({kind:"student"})}
          mode={finder} search={setFinder} select={s=>finder==="student"?selectStudent(s.id):openPage(s.id,"Painel")}/>
        <main id="conteudo" tabIndex={-1}>
          {profile&&page==="Hoje"&&<StaffLive key={profile.id} admin={isAdmin} home/>}
          {!["Hoje","Mapa da academia","Tribo TV","Manutenção","Mapa de calor"].includes(page)&&
          <div className="pagehead">
            <div>
              <h1>{titles[page]}</h1>
              <p>{subs[page]}</p>
            </div>
            {student && !qrPending && ["Painel", "Treinos", "Avaliações"].includes(page) ? (
              <div className="student-page-actions"><button className="studentpicker" aria-label={"Trocar aluno, atual "+student.name} aria-haspopup="dialog" onClick={()=>setFinder("student")}>
                <span className="avatar">{initials(student.name)}</span>
                <span><small>{student.demo?"Demonstração":"Trocar aluno"}</small><strong>{student.name}</strong></span>
                <ChevronDown size={16}/>
              </button>{isAdmin&&<button onClick={()=>setCardStudent(student)} className="btn outline student-card-shortcut" aria-label={"Cartão QR de "+student.name}><QrCode size={18}/> Cartão QR</button>}</div>
            ) : page === "Alunos" ? (
              <div className="student-page-actions">{isAdmin&&buttonAdd("Novo aluno", "student")}</div>
            ) : page === "Aparelhos" ? (
              <div className="student-page-actions"><button className="btn outline" onClick={()=>go("Mapa da academia")}><MapPinned size={18}/>Mapa da academia</button>{buttonAdd("Novo aparelho", "machine")}</div>
            ) : null}
          </div>}
          {student&&["Painel","Treinos","Avaliações"].includes(page)&&!qrPending&&<nav className="student-context-nav" aria-label="Seções da ficha do aluno">
            {([["Painel","Visão geral",Users],["Avaliações","Avaliações",ClipboardList],["Treinos","Treinos",Dumbbell]] as const).map(([target,title,Icon])=><button key={target} aria-current={page===target?"page":undefined} onClick={()=>go(target)}><Icon size={18}/>{title}</button>)}
          </nav>}
          {loaded&&!qrPending&&!failure&&(page==="Treinos"||page==="Aparelhos")&&<PlanReview data={data} open={(plan,focusExercise)=>{
            selectStudent(plan.studentId);setPlanPick(plan.id);open({kind:"plan",value:plan,focusExercise});
          }}/>}
          {isAdmin&&loaded&&!qrPending&&!failure&&page==="Gestão"&&<RelationshipShortcut onOpen={()=>go("Relacionamento")}/>}
          {qrNote&&<div className={"qr-result "+(qrError?"error":"success")} role={qrError?"alert":"status"}><span>{qrError?<TriangleAlert size={20}/>:<Check size={20}/>}</span><div><strong>{qrNote}</strong>{!qrError&&<div className="qr-result-actions"><button className="btn outline compact" onClick={()=>go("Treinos")}><Dumbbell size={16}/> Treinos</button><button className="btn outline compact" onClick={()=>go("Avaliações")}><ClipboardList size={16}/> Avaliações</button>{student&&!student.demo&&<button className="btn outline compact" onClick={()=>{setAttendanceSeed(student.id);go("Frequência")}}><ClipboardCheck size={16}/> Confirmar presença</button>}</div>}</div><button className="iconbtn" aria-label="Dispensar aviso" onClick={()=>setQrNote("")}><X size={17}/></button></div>}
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
            <div className="ws-loading" role="status"><span>Carregando a academia…</span><div/><div/><div/><div/></div>
          ) : page==="Recepção"&&isAdmin ? (
            <Reception go={p=>{if(p==="Clube VIP")setClubTab("Planos VIP");go(p)}} open={openPage} reload={reload}/>
          ) : page==="Hoje"&&profile ? (
            <>
            <DailyOverview key={date} data={data} day={date} profile={profile} student={student}
              add={()=>open({kind:"student"})} reload={reload} open={openPage} go={go} schedule={schedule}/></>
          ) : (page==="Manutenção"||page==="Mapa de calor"||page==="Tribo TV")&&isAdmin ? (
            <StudioPanel page={page} go={go} goMap={()=>go("Mapa da academia")} changed={()=>void reload()}/>
          ) : page==="Mapa da academia"&&profile ? (
            <FloorMap editor={isAdmin} guard={dirtyMap} catalog={machines} onNew={()=>open({kind:"machine"})}/>
          ) : moduleFor(page)&&profile ? (
            <SuitePanel key={page} module={moduleFor(page)!} go={go} onChange={()=>void reload()}/>
          ) : page==="Tribo Pay"&&isAdmin ? (
            <PayManagement seed={billingId} onChange={()=>void reload()}/>
          ) : page==="Tribo Access"&&isAdmin ? (
            <AccessManagement onChange={()=>void reload()}/>
          ) : page==="Tribo Rewards"&&isAdmin ? (
            <RewardsManager seed={rewardsSeed}/>
          ) : page==="Tribo Evolution"&&profile ? (
            <EvolutionManager seed={evolutionSeed} onOpenStudent={id=>openPage(id,"Painel")}/>
          ) : page==="Monitor" ? (
            <TrainingCenter data={data} day={date} busy={busy} reload={reload} read={s=>persist(s,false)}
              open={row=>{openPage(row.studentId,row.group==="assessment"?"Avaliações":"Treinos");if(row.planId)setPlanPick(row.planId)}}/>
          ) : page==="Relacionamento"&&isAdmin ? (
            <RelationshipManager seedStudentId={relationshipSeed}/>
          ) : page==="Frequência"&&profile ? (
            <AttendanceManager admin={isAdmin} seedStudentId={attendanceSeed} onOpenStudent={id=>{selectStudent(id);go("Painel")}} onSaved={reload}/>
          ) : page==="Agenda"&&profile ? (
            <GymAgenda user={profile} students={students} teachers={teachers} seed={agendaSeed} onOpenStudent={id=>{selectStudent(id);go("Painel")}} onAssess={id=>{selectStudent(id);go("Avaliações")}}/>
          ) : page==="Equipe"&&isOwner&&profile ? (
            <StaffTeam profile={profile} onChange={()=>void reload()}/>
          ) : page==="Perfil"&&profile ? (
            <StaffProfile profile={profile} onChange={setProfile}/>
          ) : page === "Financeiro"&&isAdmin ? (
            <Finance openPlans={()=>go("Gestão")}/>
          ) : page === "Alunos" ? (
            <div className="team-layout">
              {isAdmin&&<button className="btn lime" onClick={()=>go("Recepção")}><QrCode size={17}/>Recepção e matrícula digital</button>}
              <a className="btn outline" href="/demonstracao" target="_blank" rel="noopener noreferrer"><Users size={17}/>Turma de demonstração · 10 alunos e 3 professores</a>
              <div className="responsibility-tabs" role="group" aria-label="Modo de acompanhamento">
                <button aria-pressed={studentView==="students"} className={studentView==="students"?"selected":""} onClick={()=>{setStudentView("students");setQuery("")}}><Users size={18}/> Alunos</button>
                <button aria-pressed={studentView==="teachers"} className={studentView==="teachers"?"selected":""} onClick={()=>{setStudentView("teachers");setQuery("")}}><GraduationCap size={18}/> Professores</button>
              </div>
              {studentView==="teachers"?<TeacherDirectory teachers={teachers} students={students} admin={isAdmin} profileId={profile?.id||""} onSaved={reload} onViewStudents={id=>{setResponsibleFilter(id);setStudentView("students");setQuery("")}}/>:
                <>{isAdmin&&<div className="directory-kpis" aria-label="Resumo dos alunos">{[["real","Alunos reais",realStudents.length],["Ativo","Planos ativos",realStudents.filter(s=>memberStatus(s)==="Ativo").length],["Vencido","Vencidos",realStudents.filter(s=>memberStatus(s)==="Vencido").length],["Pendente","Pendentes",realStudents.filter(s=>memberStatus(s)==="Pendente").length]].map(([key,title,count])=><button key={key} className="card" aria-pressed={membershipFilter===key} onClick={()=>{setMembershipFilter(String(key));setPageSize(24)}}><small>{title}</small><strong>{count}</strong></button>)}</div>}<section className="card responsibility-list">
                  <div className="responsibility-list-head">
                    <div className="team-between"><h2>Alunos cadastrados <span className="num">{filteredStudents.length}</span></h2><label className="search"><Search size={17}/><input aria-label="Buscar aluno ou professor" autoComplete="off" value={query} onChange={e=>{setPageSize(24);setQuery(e.target.value)}} placeholder={isAdmin?"Nome, CPF ou telefone":"Aluno, professor ou unidade"}/></label></div>{lookupError&&<small role="alert">Busca de CPF ou telefone indisponível.</small>}
                    <div className="responsibility-filters">
                      <button type="button" className={"btn "+(responsibleFilter==="all"?"lime":"outline")} onClick={()=>{setResponsibleFilter("all");setPageSize(24)}}>Todos <span>{students.length}</span></button>
                      {profile?.role==="teacher"&&<button type="button" className={"btn "+(responsibleFilter===profile.id?"lime":"outline")} onClick={()=>{setResponsibleFilter(profile.id);setPageSize(24)}}>Meus alunos <span>{myStudents.length}</span></button>}
                      <label>Professor responsável<select value={responsibleFilter} onChange={e=>{setResponsibleFilter(e.target.value);setPageSize(24)}}><option value="all">Todos os professores</option><option value="unassigned">Sem responsável ativo</option>{teachers.map(t=><option key={t.id} value={t.id}>{t.name}{!t.enabled?" (inativo)":""}</option>)}</select></label>
                      {isAdmin&&<label>Situação do plano<select value={membershipFilter} onChange={e=>{setMembershipFilter(e.target.value);setPageSize(24)}}><option value="all">Todas</option><option value="real">Alunos reais</option>{["Ativo","Vencido","Pendente","Pausado","Sem plano","Sem vencimento","Demonstração"].map(x=><option key={x}>{x}</option>)}</select></label>}
                      {!!unitOptions.length&&<label>Unidade<select value={unitFilter} onChange={e=>{setUnitFilter(e.target.value);setPageSize(24)}}><option value="all">Todas</option>{unitOptions.map(x=><option key={x}>{x}</option>)}</select></label>}
                      {(query||responsibleFilter!=="all"||membershipFilter!=="all"||unitFilter!=="all")&&<button className="btn outline compact" onClick={()=>{setQuery("");setResponsibleFilter("all");setMembershipFilter("all");setUnitFilter("all");setPageSize(24)}}>Limpar filtros</button>}
                    </div>
                  </div>
                  {filteredStudents.slice(0,pageSize).map(s=><div className="personrow" key={s.id}>
                    <span className="avatar">{initials(s.name)}</span><div className="grow"><strong>{s.name} {s.demo&&<span className="pill neutral">Demonstração</span>}</strong>
                    <div className="directory-meta">{isAdmin&&!s.demo&&<span className={"directory-status "+(memberStatus(s)==="Ativo"?"good":memberStatus(s)==="Vencido"?"late":"muted")}>{memberStatus(s)}</span>}<small>{s.goal||"Objetivo não informado"}{s.unit?" · "+s.unit:""}</small></div><ResponsibilityLabels teachers={teachers} student={s}/></div>
                    <div className="student-row-actions responsibility-row-actions"><button className="btn lime compact" onClick={()=>{selectStudent(s.id);go("Painel")}}>Abrir ficha</button>
                    {isAdmin&&<>{!s.demo&&<button className="btn outline compact" aria-label={"Professores de "+s.name} onClick={()=>setResponsibilityStudent(s)}><GraduationCap size={16}/> Professores</button>}<button className="btn outline compact" aria-label={"Cartão QR de "+s.name} onClick={()=>setCardStudent(s)}><QrCode size={16}/> QR</button>
                    <a className="btn outline compact" href={"/aluno?student="+encodeURIComponent(s.id)}>Portal</a><button className="iconbtn" aria-label={"Editar "+s.name} onClick={()=>open({kind:"student",value:s})}><Pencil size={16}/></button></>}</div>
                  </div>)}
                  {filteredStudents.length>pageSize&&<div className="ws-more"><button className="btn outline" onClick={()=>setPageSize(n=>n+24)}>Mostrar mais alunos ({filteredStudents.length-pageSize})</button></div>}
                  {!filteredStudents.length&&<div className="empty"><p>{students.length?"Nenhum aluno corresponde à busca.":"Nenhum aluno cadastrado."}</p>
                    {!!students.length&&<button className="btn outline" onClick={()=>{setQuery("");setResponsibleFilter("all");setMembershipFilter("all");setUnitFilter("all")}}>Limpar filtros</button>}</div>}
                </section></>}
            </div>
          ) : !student && isAdmin && ["Gestão","Clube VIP","Aparelhos"].includes(page) ? (
            page==="Gestão"?<Management reload={reload} data={data} students={students} openStudent={()=>go("Alunos")} onFrequency={()=>go("Frequência")}/>:<Club key={page} initial={page==="Aparelhos"?"Ocupação":undefined} inspect={m=>open({kind:"machine",value:m})} data={data} students={students} machines={machines} reload={reload} studentId=""/>
          ) : !student ? (
            <div className="card empty" aria-live="polite">
              {loaded?<><p>{isAdmin?"Nenhum aluno cadastrado.":"Nenhum aluno real cadastrado na academia."}</p>{isAdmin&&buttonAdd("Novo aluno","student")}</>:"Carregando fichas…"}
            </div>
          ) : (
            <>
              {page === "Painel" && (
                <>
                  {student.demo&&<section className="jr"><RegistrationPanel key={student.id} student={student} day={date} view={isAdmin?"admin":"teacher"} coaches={[]} edit={()=>open({kind:"student",value:student})}/></section>}
                  {!student.demo&&<Profile360 reload={reload} quick={p=>{if(p==="Relacionamento")setRelationshipSeed(student.id);openPage(student.id,p)}} club={tab=>{setClubTab(tab);go("Clube VIP")}} key={student.id} student={student} data={data} day={date} teachers={teachers} admin={isAdmin} go={go}
                  link={()=>setResponsibilityStudent(student)} assess={()=>startAssessment(student.id)} createPlan={()=>open({kind:"plan"})}
                  book={()=>schedule({day:date,studentId:student.id,kind:"orientation"})} edit={()=>open({kind:"student",value:student})}/>}
                  <div className="ws-student-grid">
                    <section className="card ws-summary">
                      <div className="daily-head"><h2>{student.demo?"Ficha de demonstração":"Acompanhamento"}</h2>
                        {isAdmin&&<button className="textbtn" onClick={()=>open({kind:"student",value:student})}><Pencil size={15}/>Editar</button>}</div>
                      <div className="ws-objective"><small>Objetivo</small><strong>{student.goal||"Ainda não definido"}</strong>
                        {student.goal&&<small>{student.goalStatus||"Em andamento"}{student.goalDate?" · até "+prettyDate(student.goalDate,true):""}</small>}
                      </div>
                      {!student.demo&&<>
                        <div className="ws-tutors"><GraduationCap size={18}/><ResponsibilityLabels teachers={teachers} student={student}/>{isAdmin&&<button className="textbtn" onClick={()=>setResponsibilityStudent(student)}>Vínculos</button>}</div>
                        <p className="helper">{checkedIn?"Presença registrada hoje":"Sem presença hoje"} · {new Set(checkins.filter(c=>c.date>=shift(date,-29)&&c.date<=date).map(c=>c.date)).size} dias em 30</p>
                        <div className="ws-summary-actions">
                          <button className={"btn compact "+(checkedIn?"outline":"lime")} disabled={busy} onClick={()=>{setAttendanceSeed(student.id);go("Frequência")}}><ClipboardCheck size={16}/>{checkedIn?"Conferir":"Presença"}</button>
                          <button className="btn outline compact" onClick={()=>{setEvolutionSeed(student.id);go("Tribo Evolution")}}><Award size={16}/>Nível do aluno</button>
                          {isAdmin&&!student.demo&&<button className="btn outline compact" onClick={()=>{setRewardsSeed(student.id);go("Tribo Rewards")}}>Carteira Rewards</button>}
                          <button className="btn outline compact" onClick={()=>schedule({studentId:student.id,kind:"orientation",day:date})}><CalendarCheck size={16}/>Agendar</button>
                          {isAdmin&&<button className="btn outline compact" onClick={()=>{setRelationshipSeed(student.id);go("Relacionamento")}}><MessageCircle size={16}/>Contato</button>}
                        </div>
                      </>}
                    </section>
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
                  </div>
                  <div className="sectionheading">
                    <h2>Indicadores de desempenho</h2>
                    <button
                      className="btn outline compact"
                      onClick={() => startAssessment(student.id)}
                    >
                      <ClipboardCheck size={15} />
                      {assess.some(a=>a.date===today())?"Avaliação de hoje":"Iniciar avaliação"}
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
                          ) : delta === 0 && assess.length > 1 ? <span>Sem variação desde o início</span> : delta != null && assess.length > 1 ? (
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
                              {!last?"Sem avaliação":v==null?"Não informado":assess.length===1?"Avaliação inicial":"Sem medida inicial"}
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
                  <section className="assessment-start">
                    <div className="assessment-start-main"><span className="assessment-start-symbol"><ClipboardCheck size={30}/></span><div><small>{prettyDate(today(),true)}</small><h2>Avaliação de {student.name.split(" ")[0]}</h2><p>{assess.some(a=>a.date===today())?"Uma ficha já foi registrada hoje. Abra a avaliação para revisar ou complementar.":"Inicie a coleta guiada de dados e revise a ficha antes de concluir."}</p></div><div className="assessment-start-actions"><button className="btn lime" onClick={()=>startAssessment(student.id)}><ClipboardCheck size={18}/> {assess.some(a=>a.date===today())?"Editar avaliação de hoje":"Iniciar avaliação"}</button>{assess.some(a=>a.date===today())&&<button className="btn outline assessment-start-secondary" onClick={()=>open({kind:"assessment"})}><CalendarDays size={17}/> Outra data</button>}</div></div>
                    <div className="assessment-start-meta">{!student.demo&&<button className="btn outline assessment-start-secondary" onClick={()=>schedule({studentId:student.id,kind:last?"reassessment":"assessment",day:last?.nextDate&&last.nextDate>=date?last.nextDate:date})}><CalendarDays size={16}/>Agendar</button>}<div><small>Última avaliação</small><strong>{last?prettyDate(last.date,true):"Ainda não registrada"}</strong></div><div><small>Próxima reavaliação</small><strong>{last?.nextDate?prettyDate(last.nextDate,true):"A definir"}</strong></div>{last&&<button className="btn outline assessment-start-secondary" onClick={()=>open({kind:"report",value:last})}><ClipboardList size={17}/> Ver última ficha</button>}</div>
                  </section>
                  <div className="ws-switch" role="group" aria-label="Consultar avaliações">
                    {(["Histórico","Evolução","Fotos"] as const).map((key,i)=>{const Icon=[History,TrendingUp,Camera][i];return <button key={key} aria-pressed={view===key} onClick={()=>setView(key)}><Icon size={17}/>{key}</button>})}
                  </div>
                  {view==="Evolução"?<div className="stack">
                      <PhysicalChart list={assess} />
                      <Comparison key={student.id+"-"+assess.length} list={assess}/>
                    </div>:view==="Fotos"?<PhotoComparison key={student.id+"-photos-"+assess.length} studentId={student.id}/>:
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
                                {a.method || a.protocol || "Avaliação física"} · {fmt(a.weight)} kg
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
                    </section>}
                </>
              )}
              {page === "Treinos" && (
                <>
                  <div className="sectionheading firstsection">
                    <h2>Rotina semanal</h2>
                    {buttonAdd("Nova ficha", "plan")}
                  </div>
                  {!!plans.length && (
                    <div className="ws-plan-choice">
                      {plans.length>1&&<label className="ws-pick-plan">Ficha selecionada
                        <select value={activePlan?.id} onChange={e=>setPlanPick(e.target.value)}>
                          {plans.map(p=><option key={p.id} value={p.id}>{p.name} · {p.focus}</option>)}
                        </select>
                        <small>{activePlan?.days.length?week.filter((_,i)=>activePlan.days.includes(i)).join(" · "):"Sem dia fixo"}</small>
                      </label>}
                    <div className="planbuttons fit-plans">
                      {plans.map((p) => (
                        <button
                          key={p.id}
                          className={
                            "plancard " +
                            (p.id === activePlan?.id ? "selected" : "")
                          }
                          aria-pressed={p.id===activePlan?.id} onClick={() => setPlanPick(p.id)}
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
  <div className="fit-visual-label"><span>Modelo {illustrationLabels[activeVisual].toLowerCase()}</span><small>Selecione uma ilustração para ver o movimento.</small></div>
  {activePlan.exercises.map((e,i)=>{
    const m=machines.find(x=>x.id===e.machineId)
    const item=activeSession?.items.find(x=>x.id===e.id)
    return <article className={"fit-row fit-illustrated "+(item?.done?"complete":"")} key={e.id}>
      <div className="fit-illustration"><ExerciseThumbnail movementId={e.movementId} station={m?.name} name={e.name} profile={activeVisual} onClick={()=>setTrainerMotion({exercise:e,profile:activeVisual})}/><span className="fit-index">{item?.done?"✓":i+1}</span></div>
      <div><strong>{e.name}</strong><small>{m?.name||"Peso livre"}</small>
      <div className="fit-meta"><span>{e.sets} × {e.reps}</span><span>{fmt(item?.kg??e.kg,1)} kg</span><span>{e.rest}s pausa</span></div>
      {e.guide&&<p className="helper">{e.guide}</p>}
      {item?.rounds&&<p className="td-started">{describe(item)}</p>}
      {item?.feedback&&<p className="td-guide">{item.feedback.level} {item.feedback.note}</p>}</div>
      {m&&isAdmin&&<button className="iconbtn" title="Ver aparelho" aria-label={"Ver "+m.name} onClick={()=>open({kind:"machine",value:m})}><Dumbbell size={18}/></button>}
    </article>
  })}
</div>
                          {activePlan.reviewDate&&<p className="td-guide">Revisão da ficha · {prettyDate(activePlan.reviewDate,true)}</p>}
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
                      <TrainingChart key={student.id} day={date} sessions={sessions}/>
                      {historyList()}
                    </div>
                    {checklist()}
                  </div>
                </>
              )}
              {isAdmin&&page === "Clube VIP" && <Club initial={clubTab} data={data} students={students} machines={machines} reload={reload} studentId={student.id}/>}
              {isAdmin&&page === "Gestão" && <Management reload={reload} data={data} students={students.map(s=>({...s,instructor:responsibleTeachers(teachers,s.id).map(t=>t.name+(!t.enabled?" (inativo)":!t.activated?" (pendente)":"")).join(", ")||(s.instructor?s.instructor+" (referência antiga)":"")}))} openStudent={(id,mode)=>{selectStudent(id);if(mode==="agenda"){go("Avaliações")}else if(mode==="membership"){const s=students.find(s=>s.id===id);if(s)open({kind:"student",value:s});}else if(!students.find(s=>s.id===id)?.demo){setAttendanceSeed(id);go("Frequência")}else go("Painel");}} onFrequency={()=>go("Frequência")}/>}
              {isAdmin&&page === "Aparelhos" && (
                <Club initial="Ocupação" inspect={m=>open({kind:"machine",value:m})} data={data} students={students} machines={machines} reload={reload} studentId={student.id}/>
              )}
            </>
          )}
        </main>
      </div>
      {isAdmin&&responsibilityStudent&&<ResponsibilityDialog student={responsibilityStudent} teachers={teachers} onClose={()=>setResponsibilityStudent(null)} onSaved={reload}/>}
      {scanner&&<CardScanner onClose={()=>setScanner(false)}/>}
      {cardStudent&&<Modal key={"card-"+cardStudent.id} title="Cartão digital do aluno" onClose={()=>setCardStudent(null)}><StudentCard key={cardStudent.id} studentId={cardStudent.id} name={cardStudent.name} admin/></Modal>}
      {dlg?.kind==="student"&&!student&&<EditorScreen busy={busy} title="Novo aluno" onClose={()=>{if(!busy)setDlg(null)}}>{modalErr&&<p className="formerror">{modalErr}</p>}<StudentForm value={dlg.value} teachers={teachers} save={(entry,links)=>persist(entry,true,links)} busy={busy}/></EditorScreen>}
      {dlg?.kind==="machine"&&!student&&isAdmin&&<EditorScreen busy={busy} title={dlg.value?"Configurar aparelho":"Novo aparelho"} onClose={()=>{if(!busy)setDlg(null)}}>{modalErr&&<p className="formerror">{modalErr}</p>}<MachineForm entries={data} value={dlg.value} save={(e,photo)=>persist(e,true,undefined,undefined,photo)} busy={busy}/></EditorScreen>}
      {dlg && student && (
        <EditorScreen busy={busy} guard={!(["assessment","report"].includes(dlg.kind))}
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
                        ? "Configurar aparelho"
                        : "Novo aparelho"
                      : dlg.value.name + " · Sessão"
          }
          subtitle={
            ["plan", "assessment", "session"].includes(dlg.kind)
              ? student.name
              : undefined
          }
          onClose={() => {
            if (busy||(dlg.kind==="assessment"&&assessmentCloseGuard.current?.()===false)||(dlg.kind==="report"&&photoCloseGuard.current?.()===false))return false;
            setDlg(null);
          }}
        >
          {modalErr && dlg.kind!=="assessment" && (
            <p className="formerror" role="alert">
              {modalErr}
            </p>
          )}
          {dlg.kind === "student" ? (
            <StudentForm value={dlg.value} teachers={teachers} save={(entry,links)=>persist(entry,true,links)} busy={busy} />
          ) : dlg.kind === "report" ? (
            <>
              <div className="photo-report-tabs" role="group" aria-label="Conteúdo da ficha"><button type="button" aria-pressed={reportView==="summary"} onClick={()=>{if(photoCloseGuard.current?.()!==false)setReportView("summary")}}><ClipboardList size={18}/> Resumo da ficha</button><button type="button" aria-pressed={reportView==="photos"} onClick={()=>setReportView("photos")}><Camera size={18}/> Fotos opcionais</button></div>
              {reportView==="summary"?<AssessmentReport
                value={dlg.value}
                student={student}
                previous={previousAssessment(
                  assess,
                  student.id,
                  dlg.value.date,
                  dlg.value.id,
                )}
              />:<AssessmentPhotos key={dlg.value.id} assessment={dlg.value} closeGuard={photoCloseGuard}/>}
              <footer className="formfoot report-actions">
                {reportView==="summary"?<button className="btn outline" onClick={() => window.print()}><Printer size={16}/> Imprimir / PDF</button>:<button className="btn outline" type="button" onClick={()=>{if(photoCloseGuard.current?.()!==false)setReportView("summary")}}><ClipboardList size={16}/> Ver relatório</button>}
                <button
                  className="btn lime"
                  onClick={() => {if(photoCloseGuard.current?.()!==false)open({ kind: "assessment", value: dlg.value })}}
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
              save={(entry,draftRevision)=>persist(entry,true,undefined,draftRevision)}
              busy={busy}
              professional={profile?.name}
              baseVersion={baseVersion.current}
              closeGuard={assessmentCloseGuard}
              saveError={modalErr}
            />
          ) : dlg.kind === "plan" ? (
            <PlanForm
              focusExercise={dlg.focusExercise}
              value={dlg.value}
              student={student}
              machines={machines}
              save={persist}
              busy={busy}
            />
          ) : dlg.kind === "machine" ? (
            <MachineForm entries={data} value={dlg.value} save={(e,photo)=>persist(e,true,undefined,undefined,photo)} busy={busy} />
          ) : (
            <SessionForm
              value={dlg.value}
              machines={machines}
              profile={workoutProfile(student.illustrationProfile,plans.find(p=>p.id===dlg.value.planId)?.illustrationProfile)}
              save={persist}
              busy={busy}
            />
          )}
        </EditorScreen>
      )}
      {trainerMotion&&<MotionDialog movementId={trainerMotion.exercise.movementId} station={machines.find(m=>m.id===trainerMotion.exercise.machineId)?.name} key={trainerMotion.exercise.id} profile={trainerMotion.profile} name={trainerMotion.exercise.name} guide={trainerMotion.exercise.guide} onClose={()=>setTrainerMotion(null)}/>}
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
      {printPlan&&printStudent&&<WorkoutPrintSheet plan={printPlan} student={printStudent} machines={machines}/>}
    </>
  );
}
