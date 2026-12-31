import type {Q} from "./academy-account";
import {picture} from "./smart-server";
import {randomUUID} from "node:crypto";
export async function saveCatalog(c:Q,owner:string,category:string,item:string,source:string){
 if(!source){
  await c.query("DELETE FROM catalog_photos WHERE owner=$1 AND category=$2 AND item=$3",[owner,category,item]);
  return;
 }
 if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(source)||source.length>260000)throw Error("Foto inválida");
 const data=await picture(source),revision=randomUUID();
 await c.query(`INSERT INTO catalog_photos(owner,category,item,revision,image) VALUES($1,$2,$3,$4,$5) ON CONFLICT(owner,category,item) DO UPDATE SET revision=excluded.revision,image=excluded.image`,[owner,category,item,revision,Buffer.from(data.split(",")[1],"base64")]);
 return revision;
}
