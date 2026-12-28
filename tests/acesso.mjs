// Os QR são gerados e lidos localmente com os mesmos pacotes usados no navegador.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
import qr from "qrcode";
import jsQR from "jsqr";
import sharp from "sharp";
const code=ts.transpileModule(readFileSync(new URL("../lib/machine-access.ts",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
const m={};new Function("exports",code.outputText)(m);
const origin="https://academia.invalid";
const machines=[{name:"Leg press",id:"maq-0"},{name:"Puxada",id:"machine:8796fc8f-2e85-425f-88df-6af5ab57c975"},{name:"Flexora",id:"Máquina A & B"}];
let checks=0;
function equal(a,b){assert.deepEqual(a,b);checks++}
function blocked(f){assert.throws(f);checks++}
for (const item of machines){
 const url=m.machineURL(item.id,origin);
 equal(m.stationId(url,origin),item.id);
 equal(m.stationId(url+"&utm_source=teste",origin),item.id);
 equal(m.findStation(url,"NFC",machines,origin),item);
 equal(m.findStation(url,"QR",machines,origin),item);
 const code=m.stationCode(item.id);
 equal(/^\d{6}$/.test(code),true);
 equal(m.findStation(code,"Código",machines,origin),item);
 equal(m.findStation(code.slice(0,3)+" "+code.slice(3),"Código",machines,origin),item);
 const png=await qr.toBuffer(url,{width:690,margin:4,errorCorrectionLevel:"Q",color:{dark:"#0b1727",light:"#ffffff"}});
 for(const angle of [0,90,180,270]){
   const {data,info}=await sharp(png).resize(420).rotate(angle).ensureAlpha().raw().toBuffer({resolveWithObject:true});
   const decoded=jsQR(new Uint8ClampedArray(data),info.width,info.height,{inversionAttempts:"dontInvert"});
   equal(decoded?.data,url);
   equal(m.findStation(decoded.data,"QR",machines,origin),item);
 }
 const bytes=new TextEncoder().encode("###"+url+"###");
 const tag={recordType:"url",data:new DataView(bytes.buffer,3,bytes.length-6)};
 equal(m.readNfc({records:[tag]}),url);
 equal(m.readNfc({records:[tag,tag]}),"");
 equal(m.readNfc({records:[{recordType:"mime",data:bytes}]}),"");
 equal(m.readNfc({records:[{recordType:"text",data:tag.data,encoding:"utf-8"}]}),url);
}
for(const bad of ["",origin,origin+"/?machine=maq-0",origin+"/aluno?machine=maq-0&machine=maq-1",origin+"/aluno?machine=maq-0#teste",origin+"/aluno?machine=maq-0&student=s2",origin+"/aluno?machine=",origin+"/aluno?machine=maq-0%0a","https://outra.invalid/aluno?machine=maq-0","https://nome@academia.invalid/aluno?machine=maq-0","http://academia.invalid/aluno?machine=maq-0","/aluno?machine=maq-0","javascript:alert(1)",origin+"/ficha/abc"]){
 equal(m.stationId(bad,origin),null);
 blocked(()=>m.findStation(bad,"QR",machines,origin));
}
blocked(()=>m.findStation(origin+"/aluno?machine=ausente","QR",machines,origin));
blocked(()=>m.findStation("123","Código",machines,origin));
blocked(()=>m.findStation("123456","Código",machines,origin));
blocked(()=>m.findStation(m.stationCode(machines[0].id),"Código",[machines[0],machines[0]],origin));
equal(m.readNfc({records:[]}),"");
equal(m.readNfc({records:[{recordType:"url",data:null}]}),"");
equal(m.stationId("http://localhost:3000/aluno?machine=a","http://localhost:3000"),"a");
console.log(checks+" verificações de etiquetas, endereços, QR, códigos e mensagens NFC concluídas.");
