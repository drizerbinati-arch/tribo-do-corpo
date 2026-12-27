"use client";
import {LogOut} from "lucide-react";
export function Logout(){return <button className="btn outline compact logout-button" onClick={async()=>{const r=await fetch("/api/auth",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"logout"})});if(r.ok)location.assign("/login");}}><LogOut size={15}/> Sair</button>}
