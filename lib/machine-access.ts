// A etiqueta apenas seleciona o aparelho. O servidor sempre valida o uso na conta do aluno.
export type StationIdentity={id:string;name:string};
export type ScanMethod="QR"|"NFC"|"Código"|"Link"|"Lista";
export function stationCode(id:string){
 let n=0;
 for(let i=0;i<id.length;i++)n=(n*131+id.charCodeAt(i))%1000000;
 return String(n).padStart(6,"0");
}
export function machineURL(id:string,origin:string){
 const u=new URL("/aluno",origin);
 u.searchParams.set("machine",id);
 return u.href;
}
export function isLocal(origin:string){
 try{
  const u=new URL(origin);
  return u.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(u.hostname);
 }catch{return false}
}
export function stationId(raw:string,origin:string){
 if(!raw||raw.length>2048)return null;
 try{
  const u=new URL(raw.trim());
  if((u.protocol!=="https:"&&!isLocal(origin))||u.origin!==new URL(origin).origin||u.username||u.password||u.hash)return null;
  if(!/^\/aluno\/?$/.test(u.pathname)||u.searchParams.getAll("machine").length!==1)return null;
  if([...u.searchParams.keys()].some(k=>k!=="machine"&&!/^utm_[a-z_]+$/i.test(k)))return null;
  const id=u.searchParams.get("machine");
  return id&&id.length<=160&&id.trim()===id&&!/[\x00-\x1F\x7F]/.test(id)?id:null;
 }catch{return null}
}
export function findStation(raw:string,method:ScanMethod,machines:StationIdentity[],origin:string){
 if(method==="Código"){
  const code=raw.replace(/[ -]/g,"");
  if(!/^\d{6}$/.test(code))throw Error("Digite os seis números impressos na etiqueta.");
  const options=machines.filter(m=>stationCode(m.id)===code);
  if(options.length>1)throw Error("Mais de um aparelho tem este código. Leia o QR ou escolha na lista.");
  if(!options.length)throw Error("Código não encontrado. Confira os números ou escolha na lista.");
  return options[0];
 }
 const id=stationId(raw,origin);
 if(!id)throw Error("Esta etiqueta não é de um aparelho da academia. Confira o QR ou o NFC.");
 const match=machines.find(m=>m.id===id);
 if(!match)throw Error("Aparelho não cadastrado. Escolha na lista ou avise a equipe.");
 return match;
}
type Message={records:ReadonlyArray<{recordType:string;data?:DataView|null;encoding?:string}>};
type Reader={
 scan:(options:{signal:AbortSignal})=>Promise<void>;
 write:(value:{records:{recordType:"url";data:string}[]},options:{signal:AbortSignal})=>Promise<void>;
 onreading:((event:{message:Message})=>void)|null;
 onreadingerror:(()=>void)|null;
};
export function nfcReader(){return (window as unknown as {NDEFReader?:new()=>Reader}).NDEFReader}
export function readNfc(message:Message){
 const values=message.records.filter(x=>["url","absolute-url","text"].includes(x.recordType));
 if(values.length!==1||!values[0].data||values[0].data.byteLength>4096)return "";
 try{return new TextDecoder(values[0].encoding||"utf-8",{fatal:true}).decode(values[0].data).trim()}
 catch{return ""}
}
export function scanError(err:unknown,device:"NFC"|"QR"){
 const name=err instanceof Error||err instanceof DOMException?err.name:"";
 if(name==="NotAllowedError"||name==="SecurityError")return device==="NFC"?"Permita o NFC nas configurações do site ou use o QR.":"Permita a câmera nas configurações do site e tente de novo. Você também pode abrir uma foto ou digitar o código.";
 if(device==="NFC")return "Não foi possível ler o NFC. Confira se está ligado e aproxime o celular de uma etiqueta da academia.";
 if(name==="NotReadableError")return "A câmera está ocupada. Feche outros aplicativos que usam a câmera e tente novamente.";
 if(name==="NotFoundError"||name==="OverconstrainedError")return "Não encontrei uma câmera neste dispositivo. Abra uma foto ou digite o código.";
 return "Não foi possível abrir a câmera. Tente novamente, abra uma foto ou digite o código.";
}
