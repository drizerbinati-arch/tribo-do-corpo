import type {MetadataRoute} from "next";
export default function manifest():MetadataRoute.Manifest{
 return {id:"/aluno",name:"Tribo do Corpo Academia",short_name:"Tribo do Corpo",description:"Treinos, aparelhos, avisos e evolução do aluno.",lang:"pt-BR",start_url:"/aluno",scope:"/",display:"standalone",background_color:"#f4f5f8",theme_color:"#111521",icons:[
  {src:"/pwa/icon-192.png",sizes:"192x192",type:"image/png",purpose:"any"},
  {src:"/pwa/icon-512.png",sizes:"512x512",type:"image/png",purpose:"any"},
  {src:"/pwa/icon-512.png",sizes:"512x512",type:"image/png",purpose:"maskable"}
 ]};
}
