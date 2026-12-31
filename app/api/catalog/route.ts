import {currentUser} from "@/lib/portable-auth";
import {database} from "@/db/portable";
export async function GET(req:Request){
 const u=await currentUser(req),key=new URL(req.url).searchParams.get("id")||"";
 const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
 if(!u||!/^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/.test(key))return new Response(null,{status:404,headers});
 const row=(await database().query(`SELECT image FROM catalog_photos p WHERE p.owner=$1 AND p.revision=$2 AND
 ((p.category='product' AND EXISTS(SELECT 1 FROM suite_products x WHERE x.owner=p.owner AND x.id::text=p.item AND (x.active OR $3)))
 OR (p.category='machine' AND EXISTS(SELECT 1 FROM gym_entries g WHERE g.owner=p.owner AND g.id=p.item AND g.payload::jsonb->>'kind'='machine')))`,[u.owner,key,u.role==="admin"])).rows[0];
 if(!row)return new Response(null,{status:404,headers});
 return new Response(new Uint8Array(row.image),{headers:{...headers,"Content-Type":"image/jpeg"}});
}
