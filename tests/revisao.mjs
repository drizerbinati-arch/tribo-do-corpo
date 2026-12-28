// Testes locais. Dados fictícios, sem banco, rede ou acesso ao volume da academia.
import {readFile, writeFile, mkdtemp, rm, readdir} from "node:fs/promises";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
import {tmpdir} from "node:os";
import path from "node:path";
import ts from "typescript";

const scratch = await mkdtemp(fileURLToPath(new URL(".temp-tribo-", import.meta.url)));
const require = createRequire(import.meta.url);
let passed = 0;
function check(value, message) {
  if (!value) throw new Error(message);
  console.log("OK", ++passed, message);
}

try {
  await writeFile(path.join(scratch,"package.json"),'{"type":"commonjs"}');
  for (const name of ["gym","workspace","assessment","assessment-workflow","appointments","portable-photos","relationships"]) {
    const source = await readFile(new URL("../lib/"+name+".ts", import.meta.url), "utf8");
    const {outputText} = ts.transpileModule(source, {
      compilerOptions: {module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022},
    });
    await writeFile(path.join(scratch, name+".js"), outputText);
  }
  const load = name => require(path.join(scratch, name+".js"));
  const ws = load("workspace"), gym = load("gym");
  const a={role:"admin",isOwner:true},t={role:"teacher",isOwner:false};
  const pages=ws.areas.flatMap(g=>g[1]);
  check(pages.every(p=>ws.canOpen(p,a)),"o proprietário acessa todas as áreas")
  check(!ws.canOpen("Equipe",{...a,isOwner:false}),"gestão de contas reservada ao proprietário")
  check(pages.every(p=>!ws.canOpen(p,{role:"student",isOwner:false})),"separação do portal do aluno")
  check(pages.every(p=>!ws.canOpen(p,null)),"sem conta não exibe menus protegidos")
  check(["Financeiro","Gestão","Equipe","Relacionamento","Aparelhos","Clube VIP"].every(p=>!ws.canOpen(p,t)),"administração oculta para professor")
  check(["Hoje","Alunos","Agenda","Treinos","Frequência","Avaliações","Painel","Perfil"].every(p=>ws.canOpen(p,t)),"professor acessa acompanhamento e perfil")
  check(ws.matchesSearch("Andréa de Sá"," SA    andrEa "),"pesquisa por sobrenome, acentos, espaços e ordem")
  check(!ws.matchesSearch("Andréa de Sá","sa da silva"),"todos os termos são obrigatórios")
  check(ws.initials("  Andréa de Sá ")==="AS"&&ws.initials("Caio")==="C","iniciais com um ou mais nomes")
  const day="2026-12-27";
  const real={id:"a",kind:"student"},demo={id:"b",kind:"student",demo:true},other={id:"c",kind:"student"};
  check(ws.selectedStudent([demo,real],"")===real,"seleção inicial real")
  check(ws.selectedStudent([demo,real],"b")===demo,"demonstração selecionada intencionalmente")
  check(ws.selectedStudent([], "a")===undefined,"lista vazia")
  const checkin=(studentId,date=day)=>({kind:"checkin",date,studentId})
  const plan=(studentId,days=[0])=>({kind:"plan",days,studentId})
  const task=(studentId,done,date=day)=>({kind:"session",items:done.map(done=>({done})),studentId,date})
  const list=[real,demo,other,checkin("a"),checkin("a"),checkin("b"),checkin("a","2026-12-21"),checkin("c","2026-12-20"),checkin("c","2026-12-28"),checkin("d"),plan("a"),plan("a"),plan("b"),plan("c",[1]),task("a",[true]),task("a",[true,true]),task("c",[]),task("c",[true,false]),task("c",[true],"2026-12-26"),task("b",[true])];
  const stats=ws.dailySummary(list,day)
  check(stats.members.size===2&&!stats.members.has("b"),"demo fora dos indicadores")
  check(stats.series.length===7&&stats.series[0].date==="2026-12-21"&&stats.series[6].date===day,"semana móvel com data local")
  check(stats.total===2&&stats.present.size===1&&stats.present.has("a"),"deduplicação de presença diária, exclusão de órfãos e dias fora da janela")
  check(stats.planned.size===1&&stats.planned.has("a"),"treinos duplos contam uma vez por aluno")
  check(stats.trained.size===1&&stats.trained.has("a"),"sessões vazias, parciais, de outro dia ou de demonstração não entram como concluídas")
  check(ws.dailySummary([],"2027-01-03").series[0].date==="2026-12-28","virada do ano sem dados")
  const slot=(id,professionalId,start,status="scheduled",date=day)=>({id,studentName:id,professionalId,day:date,start,end:start+30,status})
  const appointments=[slot("passado","1",570),slot("futuro","2",640,"confirmed"),slot("agora","1",600),slot("falta","1",550,"missed"),slot("fim","2",565,"completed"),slot("cancelado","1",620,"cancelled"),slot("ontem","1",540,"scheduled","2026-12-26")];
  check(ws.liveAgenda(appointments,day,610).map(a=>a.id).join()==="agora,futuro,passado","pendências em ordem com atendimento em curso primeiro")
  check(ws.liveAgenda(appointments,day,610,"1").map(a=>a.id).join()==="agora,passado","resumo do professor restrito a sua agenda")

  const stations = ["Livre","Em uso","Revisão","Leg press","Cabo"].map((name,i)=>({
    id:"m"+i,name,area:i===4?"Braços":"Pernas",status:i===2?"Em manutenção":"Disponível"
  }));
  const activePlan = {id:"p",exercises:[
    {id:"a",machineId:"m3",name:"Pressão"},
    {id:"b",machineId:"m3",name:"Panturrilha"},
    {id:"c",machineId:"m2",name:"Revisão"},
    {id:"d",machineId:"m1",name:"Outro"},
    {id:"e",machineId:"",name:"Peso livre"},
  ]};
  const session = {planId:"p",items:[{id:"a",done:true}]};
  const directory = (q="",free=false,onlyPlan=false) =>
    ws.machineDirectory(stations,["m1"],activePlan,session,q,free,onlyPlan);
  check(directory().available===3,"ocupação e manutenção saem da contagem de livres");
  check(directory().linked===3,"dois exercícios no mesmo aparelho contam uma vez");
  check(directory().rows[0].preview.id==="b","a ilustração é do primeiro exercício pendente");
  check(directory("pressao").rows[0].machine.id==="m3","encontra exercício com acento e já executado");
  check(directory("bracos").rows.length===1,"busca por área do aparelho");
  check(directory("",true,true).rows.length===1,"interseção dos filtros de disponibilidade e ficha");
  check(directory("outro",true,false).rows.length===0,"busca não exibe aparelho ocupado no filtro de livres");
  check(ws.machineDirectory(stations,[],undefined,undefined,"",false,true).rows.length===5,
    "aluno sem ficha continua vendo os aparelhos");
  check(gym.workoutProfile("masculine","feminine")==="feminine"&&gym.workoutProfile()==="neutral",
    "ilustração da ficha tem prioridade e há alternativa neutra");

  const crm=load("relationships");
  const contact={...crm.emptyContact,phone:"5511000000000",birthDay:2,birthMonth:1,birthdayAllowed:true,birthdayConsentAt:day};
  const person={id:"a",name:"Camila Silva",due:"2026-12-29",paused:false,contact};
  const reminders=crm.remindersFor([person],day,7);
  check(reminders.some(r=>r.purpose==="birthday"&&r.days===6&&r.authorized),"lembrete na virada do ano");
  check(reminders.some(r=>r.purpose==="renewal"&&!r.authorized),"autorização de aniversário não inclui renovação");
  check(!crm.hasPermission({...contact,birthdayAllowed:false},"birthday"),"revogação de autorização");
  check(crm.remindersFor([{...person,paused:true}],day).every(r=>r.purpose!=="renewal"),"plano pausado");
  check(crm.nextBirthday(2,29,day)==="2027-02-28","aniversário de 29/02 em ano comum");

  const wizard=load("assessment-workflow");
  const draft={date:day,nextDate:"",readings:{weight:"73,5"},custom:[],foldSelection:[]};
  const validate=(changes={},existing=[])=>wizard.validateAssessment({...draft,...changes},"a",existing,day);
  check(validate().length===0,"peso com vírgula decimal e demais medições opcionais");
  check(validate({readings:{}}).some(x=>x.field==="weight"&&x.tab===0),"sinalização de peso ausente na etapa correta");
  check(validate({readings:{weight:"65",muscle:"70"}}).some(x=>x.field==="muscle"),"massa acima do peso digitado");
  check(validate({nextDate:day}).some(x=>x.field==="nextDate"),"retorno deve ocorrer após a avaliação");
  check(validate({},[{id:"f",studentId:"a",date:day}]).some(x=>x.field==="date"),"avaliação duplicada no mesmo dia");
  check(wizard.quickDate(day,7)==="2027-01-03","cálculo de retorno entre anos");
  check(wizard.draftFingerprint({...draft,step:2})===wizard.draftFingerprint({...draft,step:0}),
    "apenas trocar de etapa não altera o conteúdo do rascunho");
  const appointmentsApi=load("appointments");
  check(appointmentsApi.academyClock(new Date("2026-12-28T02:30:00Z")).day===day,"dia local da academia");
  check(appointmentsApi.weekStart(day)==="2026-12-21","semana da agenda começa na segunda");
  check(appointmentsApi.reachedSlot(day,540,{day,minute:540})&&!appointmentsApi.futureSlot(day,540,{day,minute:540}),
    "horário em curso não pode ser remarcado como se fosse futuro");

  const dir=await mkdtemp(path.join(tmpdir(),"tribo-teste-"));
  const previousDir=process.env.PHOTO_DIR;
  try {
    process.env.PHOTO_DIR=dir;
    const {BUCKET:photos}=load("portable-photos");
    check(await photos.head("item")===null,"foto ausente")
    await photos.put("item",new Uint8Array([0,1,2]),{customMetadata:{assessment:"teste"},httpMetadata:{contentType:"image/webp"}})
    const f=await photos.get("item")
    check(f.body.join()==="0,1,2"&&f.customMetadata.assessment==="teste"&&f.httpMetadata.contentType==="image/webp","gravação e leitura de bytes e metadados em volume de teste")
    check((await photos.head("item")).size>0,"tamanho de arquivo")
    await photos.put("item",new Uint8Array([9]),{})
    check((await photos.get("item")).body.join()==="9"&&(await readdir(dir)).length===1,"substituição da foto sem resíduos temporários")
    await photos.delete("item");await photos.delete("item");
    check(await photos.get("item")===null&&(await readdir(dir)).length===0,"remoção idempotente")
  } finally {
    if(previousDir===undefined)delete process.env.PHOTO_DIR;
    else process.env.PHOTO_DIR=previousDir;
    await rm(dir,{recursive:true,force:true});
  }
  console.log("Total de verificações aprovadas",passed);
} finally {
  await rm(scratch,{recursive:true,force:true});
}
