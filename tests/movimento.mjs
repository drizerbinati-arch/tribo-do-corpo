// Testes geométricos e de integração local, sem banco, dados de alunos ou rede.
import assert from "node:assert/strict";
import {readFile,writeFile,mkdir,mkdtemp,rm} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {createRequire} from "node:module";
import path from "node:path";
import ts from "typescript";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";

const tmp=await mkdtemp(fileURLToPath(new URL(".temp-movimento-",import.meta.url)));
const load=name=>createRequire(import.meta.url)(path.join(tmp,name+".js"));
try{
 await writeFile(path.join(tmp,"package.json"),'{"type":"commonjs"}');
 for(const file of ["lib/movement-catalog.ts","lib/movement-rig.ts","lib/gym.ts","components/movement-scene.tsx","components/workout-motion.tsx"]){
   const src=await readFile(new URL("../"+file,import.meta.url),"utf8");
   const dest=path.join(tmp,file.replace(/\.tsx?$/,".js"));
   await mkdir(path.dirname(dest),{recursive:true});
   await writeFile(dest,ts.transpileModule(src,{fileName:file,compilerOptions:{
     target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX
   }}).outputText);
 }
 const {movements,motionFor}=load("lib/movement-catalog");
 const {rig,axisAngle,cycleAt,isHip,isKnee,isPress,isSquat,legRail,pressPivot,links,dot,sub,len,along}=load("lib/movement-rig");
 const {MotionDrawing,viewsFor}=load("components/movement-scene");
 const {ExercisePrintGuide,ExerciseThumbnail}=load("components/workout-motion");
 const gym=load("lib/gym");
 const distance=(a,b)=>len(sub(a,b));
 const close=(x,y,note)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<1e-7,note+" · "+x+" / "+y);
 const still=(a,b,label)=>close(distance(a,b),0,label);
 assert.equal(movements.length,21);
 assert.equal(new Set(movements.map(m=>m.id)).size,movements.length);
 let frames=0,images=0;
 for(const motion of movements){
   const {id,label}=motion;
   for(const name of [label,...motion.aliases])assert.equal(motionFor(" "+name.toUpperCase()+" ")?.id,id,name);
   const first=rig(id,0),last=rig(id,1);
   assert.ok(distance(first.tip,last.tip)>4,label+" · percurso");
   let prev=first;
   for(let j=0;j<=100;j++){
     frames++;
     const t=j/100,s=rig(id,t);
     for(const [a,b,n] of [[s.pelvis,s.waist,links.lumbar],[s.waist,s.chest,links.back],[s.chest,s.head,links.head]]){
       close(distance(a,b),n,label+" · tronco");
     }
     if(!isSquat(id)&&id!=="calf")still(s.pelvis,first.pelvis,label+" · pelve");
     if(!isSquat(id)&&id!=="calf"&&id!=="crunch")still(s.head,first.head,label+" · cabeça");
     assert.ok(Number.isFinite(axisAngle(...s.focus)),label+" · ângulo");
     for(let k=0;k<2;k++){
       const a=s.arms[k],l=s.legs[k],a0=first.arms[k],l0=first.legs[k];
       for(const [p,q,n] of [[a.shoulder,a.elbow,links.arm],[a.elbow,a.hand,links.lowerArm],
         [l.hip,l.knee,links.thigh],[l.knee,l.ankle,links.shin],[l.heel,l.toe,24]]){
         close(distance(p,q),n,label+" · proporções");
       }
       for(const [p,q] of [[a.elbow,prev.arms[k].elbow],[a.hand,prev.arms[k].hand],[l.knee,prev.legs[k].knee],[l.ankle,prev.legs[k].ankle]]){
         assert.ok(distance(p,q)<2,label+" · continuidade "+j);
       }
       if(isPress(id)){
         for(const pt of ["toe","heel","ankle"])still(l[pt],along(l0[pt],legRail(id),19.5*t),label+" · trilho");
         assert.ok(axisAngle(l.hip,l.knee,l.ankle)<179,label+" · sem travar");
       }else if(isKnee(id)){
         still(l.knee,l0.knee,label+" · pivô");
         close(distance(l.roller,l.knee),Math.hypot(34,11),label+" · braço do rolo");
         close(dot(sub(l.roller,l.knee),l.footAxis),id==="extension"?11:-11,label+" · face do rolo");
       }else if(isHip(id)){
         close(l.knee[1],l.hip[1],label+" · plano horizontal");
         close(l.heel[1],l0.heel[1],label+" · apoio");
         close(axisAngle(...s.focus),12+70*(id==="abductor"?t:1-t),label+" · abertura");
       }else{
         still(l.toe,l0.toe,label+" · ponta do pé");
         if(id!=="calf")still(l.heel,l0.heel,label+" · calcanhar");
       }
       if(isPress(id)||isKnee(id)||isHip(id)||id==="calf")still(a.hand,a0.hand,label+" · apoio fixo");
       if(["curl","triceps"].includes(id))still(a.elbow,a0.elbow,label+" · cotovelo");
       if(["chest","overhead"].includes(id))close(distance(a.hand,pressPivot(id)),distance(a0.hand,pressPivot(id)),label+" · alavanca");
       if(id==="shoulder")still(a.hand,along(a.elbow,[0,1,0],links.lowerArm),label+" · antebraço vertical");
       if(id==="pull")assert.ok(a.hand[0]>s.head[0]+10,"Barra à frente");
     }
     prev=s;
   }
   for(const view of viewsFor(id))for(const profile of ["neutral","masculine","feminine"]){
     let box,initial;
     for(const progress of [0,.5,1]){
       const html=renderToStaticMarkup(createElement(MotionDrawing,{motion,view,profile,progress,alignment:true,trajectory:true}));
       assert.ok(html.startsWith("<svg")&&!/NaN|undefined|Infinity/.test(html),label+" · SVG");
       const frame=html.match(/viewBox="([^"]+)"/)[1];
       if(!box){box=frame;initial=html}
       else {assert.equal(box,frame,label+" · câmera fixa");assert.notEqual(html,initial,label+" · movimento")}
       images++;
     }
   }
   console.log("OK",label);
 }
 for(const [t,phase,value] of [[0,0,0],[.27,1,.5],[.5,2,1],[.76,3,.5],[1,0,0]]){
   assert.equal(cycleAt(t).phase,phase);close(cycleAt(t).progress,value,"Fase");
 }
 for(let i=1;i<=1000;i++){
   const a=cycleAt((i-1)/1000),b=cycleAt(i/1000);
   assert.ok(b.progress>=0&&b.progress<=1&&Math.abs(a.progress-b.progress)<.005);
 }
 assert.equal(motionFor("Leg press","Leg press horizontal").id,"horizontal");
 assert.equal(motionFor("Desenvolvimento","Desenvolvimento").id,"overhead");
 assert.equal(motionFor("Desenvolvimento","Peso livre").id,"shoulder");
 assert.equal(motionFor("Supino reto","Supino articulado").id,"chest");
 assert.equal(motionFor("Cadeira flexora","Mesa flexora"),undefined);
 assert.equal(motionFor("leg press","Leg press vertical"),undefined);
 assert.equal(motionFor("Rosca martelo"),undefined);
 assert.equal(motionFor("Supino máquina","Supino articulado","seatedCurl"),undefined);
 assert.equal(motionFor("Treino da estação","Cadeira flexora","lyingCurl"),undefined);
 assert.equal(motionFor("Treino da estação","Cadeira flexora","seatedCurl")?.id,"seatedCurl");
 assert.equal(motionFor("Leg press 45°","Leg press horizontal"),undefined);
 assert.equal(motionFor("Leg press","Leg press horizontal","horizontal")?.id,"horizontal");
 assert.equal(motionFor("Desenvolvimento","Desenvolvimento")?.id,"overhead");
 assert.equal(motionFor("Agachamento","","off"),undefined);
 assert.equal(motionFor("Agachamento","","desconhecido"),undefined);
 const date="2026-12-28",all=gym.demoData(date),plan=all.find(e=>e.kind==="plan");
 const custom={...plan.exercises[0],name:"Estação 2",machineId:"",movementId:"seatedCurl",guide:"Ajuste do professor"};
 const entry=gym.entrySchema.parse({...plan,exercises:[custom]});
 const session=gym.entrySchema.parse(gym.sessionFor(entry,date,all.filter(e=>e.kind==="machine")));
 assert.equal(session.items[0].movementId,"seatedCurl");
 assert.equal(session.items[0].guide,custom.guide);
 assert.equal(gym.entrySchema.parse(plan).exercises[0].movementId,undefined);
 for(const component of [ExercisePrintGuide,ExerciseThumbnail]){
   assert.match(renderToStaticMarkup(createElement(component,custom)),/<svg/);
   assert.doesNotMatch(renderToStaticMarkup(createElement(component,{name:"Leg press",movementId:"off"})),/kin-drawing/);
 }
 console.log(movements.length,"movimentos,",frames,"poses com verificação bilateral,",images,"desenhos. Seleção, sessão, ciclo e impressão aprovados.");
}finally{await rm(tmp,{recursive:true,force:true})}
