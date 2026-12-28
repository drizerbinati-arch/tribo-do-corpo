// Homologação manual, sem relé, GPIO, abertura de portas ou cadastro biométrico.
// Configure as variáveis somente no ambiente local, nunca no código/Git.
const origin=process.env.TRIBO_ACCESS_URL,token=process.env.TRIBO_DEVICE_TOKEN;
if(!origin||!token||!/^TD1-[a-f0-9]{64}$/.test(token)){
 console.error("Configure TRIBO_ACCESS_URL (HTTPS) e TRIBO_DEVICE_TOKEN.");process.exit(2);
}
const url=new URL(origin);
if(url.protocol!=="https:"||url.username||url.password||url.pathname!=="/"||url.search||url.hash){console.error("Use somente a origem HTTPS oficial da academia.");process.exit(2)}
const command=process.argv[2]||"health";
if(!["health","scan"].includes(command)){console.error("Comando: health ou scan");process.exit(2)}
let body;
if(command==="scan"){
 const code=process.env.TRIBO_STUDENT_QR;
 if(process.env.TRIBO_CONFIRM_TEST_VISIT!=="true"||!/^TA1-[a-f0-9]{64}$/.test(code||"")){console.error("Scan registra uma visita real. Use conta de teste, QR temporário e TRIBO_CONFIRM_TEST_VISIT=true.");process.exit(2)}
 body=JSON.stringify({code});
}
try{
 const r=await fetch(new URL(command==="health"?"/api/access/device/health":"/api/access/device",url),{method:"POST",headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},body,redirect:"error",signal:AbortSignal.timeout(8000)});
 const data=await r.json();
 if(command==="health")console.log(r.ok&&data.ok===true?"Comunicação autenticada · "+data.direction:"Teste recusado · HTTP "+r.status);
 else console.log(r.ok&&data.allowed===true?"Registro de teste autorizado (nenhum acionamento físico).":"Registro recusado ou indisponível. HTTP "+r.status);
 if(!r.ok||!(command==="health"?data.ok:data.allowed))process.exitCode=1;
}catch{console.error("Servidor indisponível; nenhuma abertura física é executada.");process.exitCode=1}
