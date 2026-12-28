import {mkdir,readFile,writeFile,rename,unlink,stat} from "node:fs/promises";
import {resolve} from "node:path";
import {createHash,randomUUID} from "node:crypto";
const base=()=>resolve(/*turbopackIgnore: true*/ process.env.PHOTO_DIR||"/data/photos");
const path=(key:string)=>resolve(base(),createHash("sha256").update(key).digest("hex"));
export const BUCKET={
 async head(key:string){try{return await stat(/*turbopackIgnore: true*/ path(key));}catch(e){if((e as NodeJS.ErrnoException).code==="ENOENT")return null;throw e;}},
 async get(key:string){try{const file=await readFile(/*turbopackIgnore: true*/ path(key));const end=file.indexOf(10);const metadata=JSON.parse(file.subarray(0,end).toString());return {body:new Uint8Array(file.subarray(end+1)),httpMetadata:metadata.httpMetadata,customMetadata:metadata.customMetadata};}catch(e){if((e as NodeJS.ErrnoException).code==="ENOENT")return null;throw e;}},
 async put(key:string,bytes:Uint8Array,metadata:unknown){await mkdir(base(),{recursive:true,mode:0o700});const dest=path(key),temp=dest+"."+randomUUID();try{await writeFile(temp,Buffer.concat([Buffer.from(JSON.stringify(metadata)+"\n"),Buffer.from(bytes)]),{mode:0o600,flag:"wx"});await rename(temp,dest);}finally{await unlink(temp).catch(()=>{});}},
 async delete(key:string){try{await unlink(path(key));}catch(e){if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e;}}
};
