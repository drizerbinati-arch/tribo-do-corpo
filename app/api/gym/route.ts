import {saveCatalog} from "@/lib/catalog";
import {audit} from "@/lib/smart-audit";
import { DB, database } from "@/db/portable";
import {currentUser,sameOrigin} from "@/lib/portable-auth";
import { demoData, entrySchema, today, setupIssue, type Machine } from "@/lib/gym";
import {teacherDirectory,lockLinks,replaceForStudent,linkSelection,linkError,type LinkSelection} from "@/lib/teacher-links";
const json = (v: unknown, status = 200) =>
  Response.json(v, { status, headers: { "Cache-Control": "no-store" } });
export async function GET(req: Request) {
  const identity = await currentUser(req);
  const user = identity?.owner;
  if (!identity || !user) return json({ error: "Faça login para abrir sua academia." }, 401);
  if(identity.role==="student") return json({error:"Acesso restrito à equipe."},403);
  if(identity.role==="teacher"){
    const r=await database().query<{payload:string;version:number}>("SELECT e.payload,e.version FROM gym_entries e WHERE e.owner=$1 AND (e.payload::jsonb->>'kind'='machine' OR EXISTS(SELECT 1 FROM gym_entries st WHERE st.owner=e.owner AND st.id=CASE WHEN e.payload::jsonb->>'kind'='student' THEN e.id ELSE e.payload::jsonb->>'studentId' END AND st.payload::jsonb->>'kind'='student' AND COALESCE(st.payload::jsonb->>'demo','false')='false')) ORDER BY e.id",[user]);
    return json({profile:identity,teachers:await teacherDirectory(user),rows:r.rows.map(row=>{const data=JSON.parse(row.payload);if(data.kind==="student")delete data.membership;if(data.kind==="machine")data.checks=[];return {data,version:row.version}})});
  }
  const db = DB;
  const read = () =>
    db
      .prepare(
        "SELECT payload,version FROM gym_entries WHERE owner=? ORDER BY id",
      )
      .bind(user)
      .all<{ payload: string; version: number }>();
  let rows = await read();
  if (!rows.results.length) {
    const email=identity.email;
    if(email && await db.prepare("SELECT email FROM club_members WHERE email=?").bind(email).first())
      return json({error:"Acesse sua área de aluno em /aluno."},403);
  }
  if (!rows.results.length) {
    await db.batch(
      demoData(today()).map((e) =>
        db
          .prepare(
            "INSERT OR IGNORE INTO gym_entries(owner,id,payload,version) VALUES(?,?,?,1)",
          )
          .bind(user, e.id, JSON.stringify(e)),
      ),
    );
    rows = await read();
  }
  return json({
    profile:identity,
    teachers:await teacherDirectory(user),
    rows: rows.results.map((r) => ({
      data: JSON.parse(r.payload),
      version: r.version,
    })),
  });
}
export async function POST(req: Request) {
  const identity = await currentUser(req);
  const user = identity?.owner;
  if (!identity || !user) return json({ error: "Sessão expirada." }, 401);
  if(identity.role==="student") return json({error:"Acesso restrito à equipe."},403);
  if (
    !sameOrigin(req)
  )
    return json({ error: "Origem inválida." }, 403);
  let body;
  try {
    body = (await req.json()) as { data: unknown; photo?:string; version: number; links?:unknown; draftRevision?:number };
  } catch {
    return json({ error: "Dados inválidos." }, 400);
  }
  const parsed = entrySchema.safeParse(body?.data);
  if (
    !parsed.success ||
    !Number.isSafeInteger(body.version) ||
    body.version < 0
  )
    return json({ error: "Revise os campos informados." }, 400);
  const e = parsed.data,
    db = DB;
  const teacher=identity.role==="teacher";
  const activeStaff="EXISTS(SELECT 1 FROM staff_accounts s JOIN auth_users a ON a.id=s.user_id WHERE s.owner=? AND s.user_id=? AND a.role='teacher' AND s.enabled AND s.activated_at IS NOT NULL)";
  if(teacher&&(!("studentId" in e)||!await db.prepare("SELECT 1 WHERE "+activeStaff).bind(user,identity.id).first()))return json({error:"Você não tem acesso a este tipo de registro."},403);
  let selectedLinks:LinkSelection|undefined;
  if(body.links!==undefined){
   if(teacher||e.kind!=="student"||e.demo)return json({error:"Somente a administração pode alterar responsáveis de alunos reais."},403);
   const parsedLinks=linkSelection.safeParse(body.links);
   if(!parsedLinks.success)return json({error:"Confira os professores selecionados."},400);
   selectedLinks=parsedLinks.data;
  }
  // Cadastro e vínculos são gravados na mesma transação: não há cadastro parcial.
  if(e.kind==="student"){
   const c=await database().connect();
   try{
    await c.query("BEGIN");await lockLinks(c,user);
    const previous=(await c.query("SELECT payload::jsonb AS data FROM gym_entries WHERE owner=$1 AND id=$2 FOR UPDATE",[user,e.id])).rows[0]?.data||{};
    const result=body.version===0?
      await c.query("INSERT INTO gym_entries(owner,id,payload,version) VALUES($1,$2,$3,1) ON CONFLICT DO NOTHING",[user,e.id,JSON.stringify(e)]):
      await c.query("UPDATE gym_entries SET payload=$1,version=version+1 WHERE owner=$2 AND id=$3 AND version=$4 AND payload::jsonb->>'kind'='student'",[JSON.stringify(e),user,e.id,body.version]);
    if(!result.rowCount){await c.query("ROLLBACK");return json({error:"Cadastro alterado em outra tela. Atualize e tente novamente."},409)}
    if(selectedLinks)await replaceForStudent(c,user,e.id,selectedLinks.teacherIds,selectedLinks.expectedTeacherIds);
    if(!e.demo)await audit(c,user,e.id,identity.id,body.version?"Dados do aluno":"Aluno cadastrado",{...previous,teachers:selectedLinks?.expectedTeacherIds},{...e,teachers:selectedLinks?.teacherIds});
    await c.query("COMMIT");return json({version:body.version+1});
   }catch(err){await c.query("ROLLBACK");const [message,status]=linkError(err)||["Não foi possível salvar aluno e professores.",500];return json({error:message},status)}
   finally{c.release()}
  }
  const mail=identity.email;
  if(mail && await db.prepare("SELECT email FROM club_members WHERE email=?").bind(mail).first() &&
    !await db.prepare("SELECT id FROM gym_entries WHERE owner=? LIMIT 1").bind(user).first())
      return json({error:"Acesso administrativo não autorizado."},403);
  if ("studentId" in e) {
    const st = await db
      .prepare(
        "SELECT id FROM gym_entries WHERE owner=? AND id=? AND json_extract(payload,'$.kind')='student'"+(teacher?" AND COALESCE(payload::jsonb->>'demo','false')='false'":""),
      )
      .bind(user, e.studentId)
      .first();
    if (!st) return json({ error: "Aluno não encontrado." }, 400);
  }
  if (e.kind === "checkin" && (e.date !== today() || e.id !== "checkin:"+e.studentId+":"+e.date)) return json({error:"O check-in deve corresponder ao dia de hoje."},422);
  if(e.kind==="checkin"&&body.version!==0)return json({error:"Presença já registrada. Use o módulo Frequência para confirmar."},409);
  if(e.kind==="plan"){
    const ids=[...new Set(e.exercises.map(x=>x.machineId).filter(Boolean))];
    const rows=ids.length?(await database().query<{id:string;payload:string}>("SELECT id,payload FROM gym_entries WHERE owner=$1 AND id=ANY($2::text[]) AND payload::jsonb->>'kind'='machine'",[user,ids])).rows:[];
    const catalog=new Map(rows.map(row=>[row.id,(JSON.parse(row.payload) as Machine).specs]));
    for(const x of e.exercises){
      const error=setupIssue(x.kg,x.settings,catalog.get(x.machineId));
      if(error)return json({error:x.name+" · "+error},422);
    }
  }
  if (e.kind === "assessment") {
    if (e.date > today())
      return json({ error: "A data da avaliação não pode ser futura." }, 422);
    if (e.nextDate && e.nextDate <= e.date)
      return json(
        { error: "A reavaliação deve ser posterior à data desta ficha." },
        422,
      );
    if (e.muscle != null && e.muscle > e.weight)
      return json(
        { error: "A massa muscular não pode ultrapassar o peso corporal." },
        422,
      );
  }
  // Finalizing a saved private draft and removing that exact revision is atomic.
  if(body.draftRevision!==undefined){
    if(e.kind!=="assessment"||!Number.isSafeInteger(body.draftRevision)||body.draftRevision<1)return json({error:"Rascunho inválido."},400);
    const c=await database().connect();
    const target=body.version===0?"new":"edit:"+e.id;
    const stop=async(error:string,status:number)=>{await c.query("ROLLBACK");return json({error},status)};
    try{
      await c.query("BEGIN");await lockLinks(c,user);
      const staff=await c.query("SELECT 1 FROM auth_users a LEFT JOIN staff_accounts s ON s.user_id=a.id WHERE a.id=$1 AND a.role=$2 AND ((a.id=$3 AND a.role='admin' AND s.user_id IS NULL) OR (s.owner=$3 AND s.enabled AND s.activated_at IS NOT NULL))",[identity.id,identity.role,user]);
      if(!staff.rowCount)return await stop("Acesso não autorizado.",403);
      const draft=await c.query<{revision:number;base_version:number}>("SELECT revision,base_version FROM assessment_drafts WHERE owner=$1 AND actor_id=$2 AND student_id=$3 AND target=$4 FOR UPDATE",[user,identity.id,e.studentId,target]);
      if(!draft.rowCount||draft.rows[0].revision!==body.draftRevision||draft.rows[0].base_version!==body.version)return await stop("O rascunho mudou em outra tela. Salve ou reabra a versão atual antes de concluir.",409);
      const st=await c.query("SELECT 1 FROM gym_entries WHERE owner=$1 AND id=$2 AND payload::jsonb->>'kind'='student'"+(teacher?" AND COALESCE(payload::jsonb->>'demo','false')='false'":""),[user,e.studentId]);
      if(!st.rowCount)return await stop("Aluno não encontrado.",404);
      const duplicate=await c.query("SELECT 1 FROM gym_entries WHERE owner=$1 AND id<>$2 AND payload::jsonb->>'kind'='assessment' AND payload::jsonb->>'studentId'=$3 AND payload::jsonb->>'date'=$4",[user,e.id,e.studentId,e.date]);
      if(duplicate.rowCount)return await stop("Já existe uma avaliação deste aluno nesta data. Escolha outra data ou edite a ficha pelo histórico.",422);
      const saved=body.version===0?await c.query("INSERT INTO gym_entries(owner,id,payload,version) VALUES($1,$2,$3,1) ON CONFLICT DO NOTHING",[user,e.id,JSON.stringify(e)]):await c.query("UPDATE gym_entries SET payload=$3,version=version+1 WHERE owner=$1 AND id=$2 AND version=$4 AND payload::jsonb->>'kind'='assessment' AND payload::jsonb->>'studentId'=$5",[user,e.id,JSON.stringify(e),body.version,e.studentId]);
      if(!saved.rowCount)return await stop("A ficha foi alterada em outra tela ou já existe nesta data. Confira a versão mais recente.",409);
      await c.query("DELETE FROM assessment_drafts WHERE owner=$1 AND actor_id=$2 AND student_id=$3 AND target=$4 AND revision=$5",[user,identity.id,e.studentId,target,body.draftRevision]);
      await c.query("COMMIT");return json({version:body.version+1});
    }catch(err){
      await c.query("ROLLBACK");
      if((err as {code?:string}).code==="23505")return json({error:"Já existe uma avaliação deste aluno nesta data."},422);
      console.error("Avaliação: conclusão do rascunho",(err as {code?:string}).code);return json({error:"Não foi possível concluir a avaliação. Seu rascunho permanece salvo."},500);
    }finally{c.release()}
  }
  if(e.kind==="machine"&&e.status!=="Em manutenção"&&body.version>0){
    const open=await database().query("SELECT 1 FROM studio_service WHERE owner=$1 AND machine=$2 AND closed_at IS NULL AND blocked",[user,e.id]);
    if(open.rowCount)return json({error:"Conclua a ordem na Manutenção antes de liberar o aparelho."},409);
  }
  if(e.kind==="machine"&&body.photo!==undefined){
   if(typeof body.photo!=="string")return json({error:"Imagem inválida."},422);
   const c=await database().connect();
   try{
    await c.query("BEGIN");await lockLinks(c,user);
    e.imageKey=await saveCatalog(c,user,"machine",e.id,body.photo);
    const result=body.version===0?
     await c.query("INSERT INTO gym_entries(owner,id,payload,version) VALUES($1,$2,$3,1) ON CONFLICT DO NOTHING",[user,e.id,JSON.stringify(e)]):
     await c.query("UPDATE gym_entries SET payload=$3,version=version+1 WHERE owner=$1 AND id=$2 AND version=$4 AND payload::jsonb->>'kind'='machine'",[user,e.id,JSON.stringify(e),body.version]);
    if(!result.rowCount){await c.query("ROLLBACK");return json({error:"O aparelho mudou. Atualize os dados."},409)}
    if(e.status!=="Disponível")await c.query("DELETE FROM live_line WHERE owner=$1 AND machine=$2",[user,e.id]);
    await c.query("COMMIT");return json({version:body.version+1,imageKey:e.imageKey});
   }catch{await c.query("ROLLBACK");return json({error:"Não foi possível salvar a imagem do aparelho."},422)}
   finally{c.release()}
  }
  // Check date uniqueness within the write so simultaneous requests cannot both insert.
  const sameDate =
    "SELECT 1 FROM gym_entries WHERE owner=? AND id<>? AND json_extract(payload,'$.kind')='assessment' AND json_extract(payload,'$.studentId')=? AND json_extract(payload,'$.date')=?";
  const dateParams =
    e.kind === "assessment" ? [user, e.id, e.studentId, e.date] : [];
  const accessParams=teacher?[user,identity.id]:[];
  const guard = (e.kind === "assessment" ? "NOT EXISTS (" + sameDate + ")" : "TRUE")+(teacher?" AND "+activeStaff:"");
  const values = JSON.stringify(e);
  const result =
    body.version === 0
      ? await db
          .prepare(
            "INSERT OR IGNORE INTO gym_entries(owner,id,payload,version) SELECT ?,?,?,1 WHERE " +
              guard,
          )
          .bind(user, e.id, values, ...dateParams,...accessParams)
          .run()
      : await db
          .prepare(
            "UPDATE gym_entries SET payload=?,version=version+1 WHERE owner=? AND id=? AND version=? AND json_extract(payload,'$.kind')=? AND " +
              guard+((teacher||e.kind==="assessment")?" AND json_extract(payload,'$.studentId')=?":""),
          )
          .bind(values, user, e.id, body.version, e.kind, ...dateParams,...accessParams,...((teacher||e.kind==="assessment")&&"studentId" in e?[e.studentId]:[]))
          .run();
  if (
    !result.meta.changes &&
    e.kind === "assessment" &&
    (await db
      .prepare(sameDate)
      .bind(...dateParams)
      .first())
  ) {
    return json(
      {
        error:
          "Já existe uma avaliação deste aluno nesta data. Escolha outra data ou edite a ficha pelo histórico.",
      },
      422,
    );
  }
  if(result.meta.changes===1&&e.kind==="machine"&&e.status!=="Disponível"){
    await database().query("DELETE FROM live_line WHERE owner=$1 AND machine=$2",[user,e.id]);
  }
  return result.meta.changes === 1
    ? json({ version: body.version + 1 })
    : json(
        {
          error:
            "Esta ficha foi atualizada em outra aba. Confira a versão mais recente e repita a alteração.",
        },
        409,
      );
}
