import {coachCandidates,localCoach} from "./tribo-suite";
export function aiEnabled(){return process.env.TRIBO_AI_ENABLED==="true"&&!!process.env.OPENAI_API_KEY&&!!process.env.TRIBO_AI_MODEL?.match(/^[a-zA-Z0-9._:-]{1,100}$/)}
export async function suggestCoach(focus:string,count:number,useAI:boolean){
 if(!useAI)return {keys:localCoach(focus,count),source:"catalog"};
 if(!aiEnabled())throw Error("AI_DISABLED");
 const candidates=coachCandidates(focus),keys=candidates.map(c=>c.key);
 // Send only predefined categories and exercise IDs, never identity, measurements, injuries or student notes.
 const response=await fetch("https://api.openai.com/v1/responses",{method:"POST",headers:{Authorization:"Bearer "+process.env.OPENAI_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({model:process.env.TRIBO_AI_MODEL,store:false,max_output_tokens:750,input:[{role:"system",content:"Você organiza opções de exercícios para revisão presencial por profissional. Selecione e ordene somente IDs do catálogo fornecido. Não prescreva cargas, séries, repetições, tratamento, diagnóstico ou emagrecimento. Retorne a quantidade pedida, sem repetir."},{role:"user",content:JSON.stringify({focus,count,catalog:candidates})}],text:{format:{type:"json_schema",name:"exercise_selection",strict:true,schema:{type:"object",properties:{keys:{type:"array",items:{type:"string",enum:keys}}},required:["keys"],additionalProperties:false}}}}),signal:AbortSignal.timeout(20000),redirect:"error",cache:"no-store"});
 if(!response.ok)throw Error("AI_UNAVAILABLE");
 const result=await response.json(),raw=result.output?.flatMap((o:any)=>o.content||[]).find((c:any)=>c.type==="output_text")?.text;
 if(typeof raw!=="string")throw Error("AI_UNAVAILABLE");
 const parsed=JSON.parse(raw);
 if(!Array.isArray(parsed.keys)||parsed.keys.length!==count||new Set(parsed.keys).size!==count||!parsed.keys.every((k:unknown)=>typeof k==="string"&&(keys as readonly string[]).includes(k)))throw Error("AI_INVALID");
 return {keys:parsed.keys as string[],source:"ai"};
}
