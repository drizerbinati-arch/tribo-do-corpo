import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {currentUser} from "@/lib/portable-auth";
import Link from "next/link";
import Demo from "./demo";
import "./sample.css";

export const metadata={title:"Minha turma · Demonstração | Tribo do Corpo",robots:{index:false}};
export default async function Demonstracao(){
 const h=await headers();
 const user=await currentUser(new Request("http://localhost/",{headers:{cookie:h.get("cookie")||""}}));
 if(!user)redirect("/login");
 if(user.role==="student")redirect("/aluno");
 return <Demo><Link className="tr-exit" href="/">← Voltar à gestão</Link></Demo>;
}
