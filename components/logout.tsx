"use client";
import {useState} from "react";
import {LogOut} from "lucide-react";
export function Logout({beforeLogout,afterLogout}:{beforeLogout?:()=>Promise<boolean>;afterLogout?:()=>void}={}){
 const [busy,setBusy]=useState(false);
 async function logout(){
  if(busy)return;
  setBusy(true);
  try{
   if(beforeLogout&&!await beforeLogout()){setBusy(false);return}
   const r=await fetch("/api/auth",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"logout"})});
   if(!r.ok&&r.status!==401)throw Error();
   try{afterLogout?.();localStorage.removeItem("pulso-aluno");sessionStorage.removeItem("tribo-return")}catch{}
   location.replace("/login");
  }catch{setBusy(false);window.alert("Não foi possível sair. Verifique a conexão e tente novamente.")}
 }
 return <button className="btn outline compact logout-button" aria-label="Sair da conta" onClick={logout} disabled={busy}><LogOut size={17}/><span>{busy?"Saindo…":"Sair"}</span></button>
}
