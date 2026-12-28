// Exercita as rotas reais com PostgreSQL em memória e um autenticador virtual
// ES256: chaves aleatórias, attestation "none", asserções realmente assinadas.
import assert from "node:assert/strict";
import {createHash,generateKeyPairSync,randomBytes,sign} from "node:crypto";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {PGlite} from "@electric-sql/pglite";
import ts from "typescript";
import {isoCBOR} from "@simplewebauthn/server/helpers";
const root=new URL("../",import.meta.url),require=createRequire(new URL("package.json",root));
const db=new PGlite();
const schema=readFileSync(new URL("db/schema.sql",root),"utf8");
await db.exec(schema);await db.exec(schema);
async function query(sql,params=[]){const r=await db.query(sql,params);return {...r,rowCount:r.affectedRows||r.rows.length}}
const c={query,release(){}},pool={query,connect:async()=>c};
const aliases={"@/db/portable":{database:()=>pool,initDb:async()=>{}}};
function load(file){
 const source=readFileSync(new URL(file,root),"utf8");
 const out=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const ex={};new Function("exports","require",out)(ex,n=>aliases[n]||require(n));return ex;
}
const auth=aliases["@/lib/portable-auth"]=load("lib/portable-auth.ts");
aliases["@/lib/passkeys"]=load("lib/passkeys.ts");
aliases["@/lib/teacher-links"]=load("lib/teacher-links.ts");
const pass=load("app/api/passkeys/route.ts"),authApi=load("app/api/auth/route.ts"),staffApi=load("app/api/staff/route.ts");
const origin="https://academy.invalid",password="Test-password-virtual-123";
process.env.APP_URL=origin;
let total=0;
function check(v,label){assert.ok(v,label);console.log("PASS "+label);total++}
const hash=buf=>createHash("sha256").update(buf).digest();
const b64=b=>Buffer.from(b).toString("base64url");
for(const [id,email,role] of [["admin","admin@example.invalid","admin"],["teacher","teacher@example.invalid","teacher"],["student","student@example.invalid","student"]])
 await query("INSERT INTO auth_users(id,email,password_hash,role) VALUES($1,$2,$3,$4)",[id,email,auth.hashPassword(password),role]);
await query("INSERT INTO staff_accounts(user_id,owner,enabled,activated_at) VALUES('teacher','admin',true,now())");
await query("INSERT INTO club_members(email,owner,student_id,enabled) VALUES('student@example.invalid','admin','s1',1)");
let session={admin:await auth.createSession({id:"admin"}),teacher:await auth.createSession({id:"teacher"}),student:await auth.createSession({id:"student"})};
async function call(body,{role,token,flow,from=origin,route=pass}={}){
 const cookies=[token||session[role]?"tribo_session="+(token||session[role]):"",flow?"tribo_passkey_flow="+flow:""].filter(Boolean).join("; ");
 const r=await route[body===undefined?"GET":"POST"](new Request(origin+"/api/passkeys",{method:body===undefined?"GET":"POST",headers:{origin:from,cookie:cookies,"Content-Type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)})}));
 const set=r.headers.get("set-cookie")||"";
 return {status:r.status,body:await r.json(),flow:set.match(/tribo_passkey_flow=([^;]+)/)?.[1],token:set.match(/tribo_session=([^;]+)/)?.[1],set};
}
function device(){
 const {privateKey,publicKey}=generateKeyPairSync("ec",{namedCurve:"prime256v1"});
 const jwk=publicKey.export({format:"jwk"}),id=randomBytes(32),encoded=b64(id);
 const cose=isoCBOR.encode(new Map([[1,2],[3,-7],[-1,1],[-2,Buffer.from(jwk.x,"base64url")],[-3,Buffer.from(jwk.y,"base64url")]]));
 let handle;
 const data=(rp,flags,counter)=>{const b=Buffer.alloc(5);b[0]=flags;b.writeUInt32BE(counter,1);return Buffer.concat([hash(rp),b])};
 function create(options,flags=0x45){
  handle=options.user.id;
  const clientDataJSON=b64(JSON.stringify({type:"webauthn.create",challenge:options.challenge,origin,crossOrigin:false}));
  const len=Buffer.alloc(2);len.writeUInt16BE(id.length);
  const authenticator=Buffer.concat([data(options.rp.id,flags,0),Buffer.alloc(16),len,id,Buffer.from(cose)]);
  const attestationObject=b64(isoCBOR.encode(new Map([["fmt","none"],["attStmt",new Map()],["authData",authenticator]])));
  return {id:encoded,rawId:encoded,type:"public-key",clientExtensionResults:{},authenticatorAttachment:"platform",response:{clientDataJSON,attestationObject,transports:["internal"]}};
 }
 function get(options,counter=1,variant={}){
  const raw=Buffer.from(JSON.stringify({type:"webauthn.get",challenge:options.challenge,origin:variant.origin||origin,crossOrigin:!!variant.crossOrigin}));
  const authenticator=data(variant.rp||options.rpId,variant.flags??0x05,counter);
  let signature=sign("sha256",Buffer.concat([authenticator,hash(raw)]),privateKey);if(variant.badSig)signature[0]^=1;
  return {id:encoded,rawId:encoded,type:"public-key",clientExtensionResults:{},response:{clientDataJSON:b64(raw),authenticatorData:b64(authenticator),signature:b64(signature),userHandle:variant.handle||handle}};
 }
 return {id:encoded,create,get};
}
async function options(role,label="Meu celular",p=password){return call({action:"registerOptions",label,password:p},{role})}
async function enroll(role,dev,label){
 const opt=await options(role,label);assert.equal(opt.status,200,JSON.stringify(opt.body));
 check(opt.body.options.authenticatorSelection.userVerification==="required"&&opt.body.options.authenticatorSelection.residentKey==="required","Cadastro exige verificação e chave descobrível: "+role);
 check(opt.set.includes("HttpOnly")&&opt.set.includes("SameSite=Strict")&&opt.set.includes("Secure"),"Cookie de desafio protegido: "+role);
 const res=await call({action:"registerVerify",response:dev.create(opt.body.options)},{role,flow:opt.flow});
 check(res.status===200,"Cadastro criptográfico: "+role+" "+JSON.stringify(res.body));
 return opt;
}
async function attempt(dev,count=1,variant={}){
 const opt=await call({action:"authenticateOptions"});
 assert.equal(opt.status,200);assert.equal(opt.body.options.userVerification,"required");
 const response=dev.get(opt.body.options,count,variant);
 const res=await call({action:"authenticateVerify",response},{flow:opt.flow});
 return {res,opt,response};
}
try{
 check((await call(undefined)).status===401,"Listagem exige sessão");
 check((await options(undefined)).status===401,"Cadastro exige sessão");
 check((await options("student","Teste","wrong")).status===400,"Cadastro exige senha atual correta");
 check((await call({action:"authenticateOptions"},{from:"https://foreign.invalid"})).status===403,"Origem externa rejeitada");
 const student=device(),teacher=device(),admin=device();
 await enroll("student",student,"Celular do aluno");await enroll("teacher",teacher,"Notebook do professor");await enroll("admin",admin,"Administrador");
 const own=await call(undefined,{role:"student"});
 check(own.body.keys.length===1&&own.body.keys[0].id===student.id&&!Object.hasOwn(own.body.keys[0],"public_key"),"Lista individual sem material criptográfico");
 const noUV=device(),optUV=await options("student");
 check((await call({action:"registerVerify",response:noUV.create(optUV.body.options,0x41)},{role:"student",flow:optUV.flow})).status===401,"Cadastro sem verificação local recusado");
 const wrongSession=await options("student"),alternate=await auth.createSession({id:"student"});
 check((await call({action:"registerVerify",response:device().create(wrongSession.body.options)},{token:alternate,flow:wrongSession.flow})).status===409,"Desafio de cadastro vinculado à sessão");
 const noCookie=await call({action:"authenticateOptions"});
 check((await call({action:"authenticateVerify",response:student.get(noCookie.body.options)})).status===409,"Asserção sem cookie recusada");
 const expired=await call({action:"authenticateOptions"});
 await query("UPDATE auth_passkey_challenges SET expires_at=now()-interval '1 second' WHERE flow_hash=$1",[auth.hashToken(expired.flow)]);
 check((await call({action:"authenticateVerify",response:student.get(expired.body.options)},{flow:expired.flow})).status===409,"Desafio expirado recusado");
 for(const [variant,label] of [[{flags:1},"sem verificação local"],[{origin:"https://fake.invalid"},"origem errada"],[{crossOrigin:true},"iframe de outra origem"],[{rp:"wrong.invalid"},"RP incorreto"],[{badSig:true},"assinatura inválida"],[{handle:b64(randomBytes(32))},"usuário incorreto"]]){
  const {res}=await attempt(student,1,variant);check(res.status===401,"Login recusado: "+label);
 }
 const login=await attempt(student);
 check(login.res.status===200&&login.res.body.role==="student"&&login.res.token&&login.res.set.includes("HttpOnly"),"Login do aluno emite sessão válida");
 check((await call(undefined,{token:login.res.token,route:authApi})).body.user.id==="student","Sessão preserva identidade do aluno");
 check((await call({action:"authenticateVerify",response:login.response},{flow:login.opt.flow})).status===409,"Reutilização de desafio rejeitada");
 check((await attempt(student,1)).res.status===401,"Contador repetido recusado");
 check((await attempt(student,2)).res.status===200,"Nova assinatura válida aceita");
 const teacherLogin=await attempt(teacher),adminLogin=await attempt(admin);
 check(teacherLogin.res.body.role==="teacher"&&adminLogin.res.body.role==="admin","Professor e administrador entram com seus papéis reais");
 check((await call({action:"remove",id:admin.id,password},{role:"student"})).status===404,"Aluno não remove chave alheia");
 check((await call({action:"remove",id:student.id,password},{role:"student"})).status===200,"Revogação voluntária");
 check((await call(undefined,{token:login.res.token,route:authApi})).status===401,"Outras sessões encerradas após remoção");
 check((await attempt(student,3)).res.status===401,"Chave removida não autentica");
 check((await call(undefined,{role:"student",route:authApi})).status===200,"Sessão atual preservada");
 const changed=await call({action:"profile",name:"Professor",password:"New-Password-virtual-456",currentPassword:password},{role:"teacher",route:authApi});
 check(changed.status===200,"Professor altera senha");
 check((await attempt(teacher,2)).res.status===401,"Troca de senha revoga chave anterior");
 const newStudent=device();await enroll("student",newStudent,"Nova chave");
 const invite=await call({action:"invite",email:"student@example.invalid"},{role:"admin",route:authApi});
 const reset=await call({action:"activate",token:new URL(invite.body.link).searchParams.get("invite"),password},{route:authApi});
 check(reset.status===200,"Aluno redefine senha por convite");
 check((await attempt(newStudent)).res.status===401,"Redefinição de aluno revoga passkey");
 session.student=reset.token;
 await enroll("student",device(),"Após redefinição");
 session.teacher=changed.token;
 const teacherNew=device();
 const optTeacher=await call({action:"registerOptions",label:"Nova chave professor",password:"New-Password-virtual-456"},{role:"teacher"});
 check(optTeacher.status===200,"Professor cadastra nova chave após troca de senha");
 check((await call({action:"registerVerify",response:teacherNew.create(optTeacher.body.options)},{role:"teacher",flow:optTeacher.flow})).status===200,"Nova chave confirmada");
 check((await attempt(teacherNew)).res.status===200,"Nova chave autentica");
 check((await call({action:"enabled",id:"teacher",enabled:false},{role:"admin",route:staffApi})).status===200,"Administrador desativa professor");
 check((await query("SELECT id FROM auth_passkeys WHERE user_id='teacher'")).rows.length===0,"Desativação exclui a chave do professor");
 check((await attempt(teacherNew,2)).res.status===401,"Conta de professor desativada não entra");
 check((await call({action:"enabled",id:"teacher",enabled:true},{role:"admin",route:staffApi})).status===200,"Professor reativado");
 check((await attempt(teacherNew,3)).res.status===401,"Reativação não restaura chave revogada");
 check((await query("SELECT id FROM auth_passkeys WHERE user_id='admin'")).rows.length===1,"Ações não afetaram chave de outro usuário");
 console.log(total+" verificações de passkeys aprovadas.");
}finally{await db.close()}
