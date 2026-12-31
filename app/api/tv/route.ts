import {database,initDb} from "@/db/portable";
import {hashToken} from "@/lib/portable-auth";
import {answer,screenData} from "@/lib/studio-server";
export async function GET(req:Request){
 const token=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.get("authorization")??"")?.[1];
 if(!token)return answer({error:"Tela não pareada."},401);
 await initDb();
 const r=(await database().query("SELECT owner,notice,promo,show_map,theme FROM studio_screen WHERE digest=$1",[hashToken(token)])).rows[0];
 if(!r)return answer({error:"Acesso da tela revogado."},403);
 return answer(await screenData(r.owner,r));
}
