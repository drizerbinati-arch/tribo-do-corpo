export const cardCodePattern=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export const cardPath=(code:string)=>"/ficha/"+code.toLowerCase();
/** Permite apenas links da própria academia e códigos de cartão válidos. */
export function parseCardInput(input:string,origin:string):string|null{
 const value=input.trim();
 if(cardCodePattern.test(value))return value.toLowerCase();
 try{
  const u=new URL(value,origin);
  if(u.origin!==origin||u.username||u.password||u.search||u.hash)return null;
  const m=u.pathname.match(/^\/ficha\/([^/]+)\/?$/);
  return m&&cardCodePattern.test(m[1])?m[1].toLowerCase():null;
 }catch{return null}
}
