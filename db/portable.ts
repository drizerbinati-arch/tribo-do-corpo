import {Pool, types, type PoolClient} from "pg";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
types.setTypeParser(20,Number);
let pool:Pool|undefined;let ready:Promise<void>|undefined;
export function database(){if(!pool){if(!process.env.DATABASE_URL)throw Error("DATABASE_URL não configurada");pool=new Pool({connectionString:process.env.DATABASE_URL,max:10,connectionTimeoutMillis:10000});}return pool;}
export async function initDb(){if(!ready){ready=(async()=>{const client=await database().connect();try{await client.query("SELECT pg_advisory_lock(992817)");await client.query(await readFile(resolve(process.cwd(),"db/schema.sql"),"utf8"));}finally{try{await client.query("SELECT pg_advisory_unlock(992817)");}finally{client.release();}}})().catch(e=>{ready=undefined;throw e});}await ready;}
export function translate(sql:string){
 let q=sql;
 // The existing D1 API uses this small, explicit SQL subset; convert to PostgreSQL.
 q=q.replace(/json_extract\((\w+(?:\.\w+)?),'\$\.(\w+)'\)/g, "($1::jsonb->>'$2')");
 q=q.replace("payload=json_set(payload,'$.membership',json(?))","payload=jsonb_set(payload::jsonb,'{membership}',?::jsonb)::text");
 q=q.replace("payload=json_set(payload,'$.delivered',json_insert((payload::jsonb->>'delivered'),'$[#]',?))","payload=jsonb_set(payload::jsonb,'{delivered}',COALESCE(payload::jsonb->'delivered','[]'::jsonb)||to_jsonb(?::text))::text");
 q=q.replace("json_each((payload::jsonb->>'delivered')) WHERE value=?","jsonb_array_elements_text(COALESCE(payload::jsonb->'delivered','[]'::jsonb)) AS x(value) WHERE value=?");
 q=q.replace(" AS studentId"," AS \"studentId\"").replace(/\bWHERE 1\s*$/,"WHERE TRUE").replace(/\bAND 1\s*$/,"AND TRUE");
 if(q.includes("INSERT OR IGNORE")){q=q.replace("INSERT OR IGNORE","INSERT")+" ON CONFLICT DO NOTHING";}
 let i=0;return q.replace(/\?/g,()=>"$"+(++i));
}
type Param=string|number|boolean|null;
class Statement{
 constructor(readonly sql:string,readonly values:Param[]=[]){}
 bind(...values:Param[]){return new Statement(this.sql,values);}
 async execute(client?:PoolClient){if(!client)await initDb();return (client||database()).query(translate(this.sql),this.values);}
 async all<T>(){const result=await this.execute();return {results:result.rows as T[]};}
 async first<T=Record<string,unknown>>(){const result=await this.execute();return (result.rows[0] as T)||null;}
 async run(){try{const result=await this.execute();return {meta:{changes:result.rowCount||0}};}catch(e){if((e as {code?:string}).code==="23505")return {meta:{changes:0}};throw e;}}
}
export const DB={prepare:(sql:string)=>new Statement(sql),async batch(stmts:Statement[]){await initDb();const client=await database().connect();try{await client.query("BEGIN");for(const stmt of stmts)await stmt.execute(client);await client.query("COMMIT");}catch(e){await client.query("ROLLBACK");throw e;}finally{client.release();}}};
