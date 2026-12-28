import type {MotionId} from "./movement-catalog";

// Espaço do modelo (unidades gráficas). X aponta para a frente, Y para cima, Z para a lateral.
// A câmera nunca participa da solução das articulações. Os três modelos usam a mesma cinemática.
export type V=[number,number,number];
export const v=(x:number,y:number,z=0):V=>[x,y,z];
export const add=(a:V,b:V):V=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
export const mul=(a:V,k:number):V=>[a[0]*k,a[1]*k,a[2]*k];
export const sub=(a:V,b:V)=>add(a,mul(b,-1));
export const dot=(a:V,b:V)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const len=(a:V)=>Math.hypot(...a);
export const unit=(a:V)=>mul(a,1/(len(a)||1));
export const along=(a:V,d:V,n:number)=>add(a,mul(d,n));
export const mix=(a:V,b:V,k:number)=>along(a,sub(b,a),k);
export const rad=Math.PI/180;
export const dir=(degrees:number):V=>v(Math.cos(degrees*rad),Math.sin(degrees*rad));
export const across=(a:V,z:number):V=>v(a[0],a[1],z);
export const normal=(a:V):V=>v(-a[1],a[0]);
const limit=(x:number)=>Math.max(0,Math.min(1,Number.isFinite(x)?x:0));
export const links={arm:30,lowerArm:32,thigh:44,shin:43,lumbar:23,back:29,head:20};
export const axisAngle=(a:V,b:V,c:V)=>Math.acos(Math.min(1,Math.max(-1,dot(unit(sub(a,b)),unit(sub(c,b))))))/rad;

// Interseção de duas esferas. A direção preferencial escolhe o plano de flexão sem inverter o membro.
function bend(a:V,b:V,l1:number,l2:number,pole:V){
  const ab=sub(b,a),distance=len(ab),tangent=unit(ab);
  const perp=unit(along(pole,tangent,-dot(tangent,pole)));
  const reach=(distance*distance+l1*l1-l2*l2)/(2*distance);
  return along(along(a,tangent,reach),perp,Math.sqrt(Math.max(0,l1*l1-reach*reach)));
}
export type Leg={hip:V;knee:V;ankle:V;heel:V;toe:V;roller?:V;footAxis:V};
export type Arm={shoulder:V;elbow:V;hand:V};
export type Rig={
 id:MotionId;pelvis:V;waist:V;chest:V;head:V;up:V;face:V;
 legs:[Leg,Leg];arms:[Arm,Arm];focus:[V,V,V];tip:V;part:string;
};
export const isPress=(id:MotionId)=>id==="press45"||id==="horizontal";
export const isHip=(id:MotionId)=>id==="abductor"||id==="adductor";
export const isSquat=(id:MotionId)=>id==="squat"||id==="goblet"||id==="dumbSquat";
export const isKnee=(id:MotionId)=>id==="lyingCurl"||id==="seatedCurl"||id==="extension";
export const legRail=(id:MotionId)=>dir(id==="press45"?45:0);
export const platformNormal=(id:MotionId)=>dir(id==="press45"?32:-7);
export const pressPivot=(id:MotionId)=>id==="chest"?v(34,14):v(-64,124);
export const isStanding=(id:MotionId)=>isSquat(id)||["curl","lateral","triceps","calf"].includes(id);

export function rig(id:MotionId,progress:number):Rig{
 const t=limit(progress),squat=isSquat(id),press=isPress(id),hipMachine=isHip(id);
 const prone=id==="lyingCurl",bench=id==="bench",abs=id==="crunch",floor=abs||bench;
 const {thigh,shin,arm,lowerArm}=links;
 let pelvis=v(0,52),lean=0;
 if(isStanding(id)){
   const ankle=v(0,9);
   const knee=along(ankle,dir(86-(squat?28*t:0)),shin);
   pelvis=along(knee,dir(96+(squat?80*t:0)),thigh);
   lean=squat?4+29*t:id==="triceps"?8:0;
   if(id==="calf"){
     // O antepé é o pivô. O tornozelo descreve um arco e o corpo o acompanha.
     const axis=dir(-30*t),ankle=along(along(v(18,11),axis,-18),normal(axis),9);
     pelvis=add(pelvis,sub(ankle,v(0,9)));
   }
 }else if(press){pelvis=v(0,46);lean=id==="press45"?-47:-15}
 else if(prone){pelvis=v(0,72);lean=-96}
 else if(floor){pelvis=v(0,abs?13:54);lean=abs?-90+7*t:-90}
 else if(id==="row"){pelvis=v(0,51);lean=0}
 else if(id==="pull"){lean=-10}
 else if(hipMachine){pelvis=v(0,63);lean=-10}
 else if(isKnee(id)){pelvis=v(0,65);lean=-10}
 else lean=-6;
 const up=dir(90-lean-(abs?23*t:0));
 const face=mul(normal(up),prone?1:-1);
 const waist=along(pelvis,dir(90-lean),links.lumbar);
 const chest=along(waist,up,links.back),head=along(chest,up,links.head);

 function makeLeg(side:number):Leg{
   const hip=across(pelvis,side*10);
   let ankle=v(46,9,side*13),knee:V,footAxis=dir(0),roller:V|undefined;
   if(press){
     const track=legRail(id);
     ankle=across(along(along(pelvis,track,65+19.5*t),normal(track),id==="press45"?5:10),side*15);
     knee=bend(hip,ankle,thigh,shin,normal(track));
     footAxis=normal(platformNormal(id));
   }else if(isKnee(id)){
     knee=along(hip,dir(prone?-7:0),thigh);
     const shinAxis=dir(prone?-3+85*t:id==="extension"?-92+82*t:-13-91*t);
     ankle=along(knee,shinAxis,shin);
     const front=mul(normal(shinAxis),prone?-1:1);
     footAxis=front;
     // O rolo acompanha a parte distal da perna acima do tornozelo.
     roller=along(along(knee,shinAxis,34),front,id==="extension"?11:-11);
   }else if(hipMachine){
     const a=(6+35*(id==="abductor"?t:1-t))*rad;
     const forward=v(Math.cos(a),0,side*Math.sin(a));
     knee=along(hip,forward,thigh);
     ankle=add(along(knee,forward,4),v(0,-Math.sqrt(shin*shin-16)));
     footAxis=forward;
   }else if(isStanding(id)){
     const width=squat?16:10;
     if(id==="calf"){
       footAxis=dir(-30*t);
       ankle=along(along(v(18,11,side*width),footAxis,-18),normal(footAxis),9);
     }else ankle=v(0,9,side*width);
     knee=bend(hip,ankle,thigh,shin,v(1,0,squat?side*.12:0));
   }else{
     if(id==="row"){ankle=v(74,28,side*12);footAxis=dir(62)}
     if(bench)ankle=v(37,9,side*21);
     if(abs)ankle=v(60,9,side*14);
     knee=bend(hip,ankle,thigh,shin,abs||id==="row"?v(0,1,0):v(1,0,side*.12));
   }
   const sole=along(ankle,hipMachine?v(0,1):normal(footAxis),prone?9:-9);
   return {hip,knee,ankle,footAxis,heel:along(sole,footAxis,-6),toe:along(sole,footAxis,18),roller};
 }

 function makeArm(side:number):Arm{
   const shoulder=across(chest,side*17);
   let hand=v(14,pelvis[1]+1,side*23),pole=v(-1,-.3,side*.3);
   if(id==="curl"||id==="triceps"){
     const elbow=along(shoulder,dir(id==="curl"?-84:-88),arm);
     const a=id==="curl"?-73+129*t:21-98*t;
     hand=along(elbow,dir(a),lowerArm);
     return {shoulder,elbow,hand};
   }
   if(id==="lateral"){
     const outward=v(.25,0,side*Math.sqrt(1-.25*.25));
     const lift=(a:number)=>add(mul(outward,Math.cos(a*rad)),v(0,Math.sin(a*rad)));
     const elbow=along(shoulder,lift(-80+80*t),arm);
     hand=along(elbow,lift(-88+80*t),lowerArm);
     return {shoulder,elbow,hand};
   }
   if(id==="shoulder"){
     // Os cotovelos sobem num plano ligeiramente anterior. A mão permanece sobre o cotovelo.
     const outward=v(.46,0,side*Math.sqrt(1-.46*.46));
     const elevation=(-31+99*t)*rad;
     const axis=add(mul(outward,Math.cos(elevation)),v(0,Math.sin(elevation)));
     const elbow=along(shoulder,axis,arm);
     hand=add(elbow,v(0,lowerArm));
     return {shoulder,elbow,hand};
   }
   if(id==="chest"){
     hand=across(along(pressPivot(id),dir(98-20*t),86),side*33);
     pole=v(-.28,-.77,side*1.08);
   }else if(id==="pull"){
     hand=v(12-7*t,154-53*t,side*40);
     pole=v(-.54,-1,side*.96);
   }else if(id==="row"){
     hand=v(59-43*t,92-12*t,side*8);
     pole=v(-.32,-1,side*.08);
   }else if(id==="overhead"){
     hand=across(along(pressPivot(id),dir(-6+33*t),76),side*40);
     pole=v(.42,-.75,side*.98);
   }else if(bench){
     hand=v(-52+13*t,110-37*t,side*40);
     pole=v(.57,-.55,side*1.1);
   }else if(id==="calf"){
     hand=v(43,129,side*17);pole=v(-.1,-1);
   }else if(id==="squat"){
     const elbow=along(shoulder,dir(-78+76*t),arm);
     hand=along(elbow,dir(-64+68*t),lowerArm);
     return {shoulder,elbow,hand};
   }else if(id==="goblet"){
     hand=across(along(along(chest,face,20),up,1),side*5);
     pole=v(.05,-1,side*.65);
   }else if(id==="dumbSquat"){
     const d=unit(v(.1,-1,side*.23));
     const elbow=along(shoulder,d,arm);
     hand=along(elbow,unit(v(.15,-1,side*.1)),lowerArm);
     return {shoulder,elbow,hand};
   }else if(abs){
     hand=across(along(along(chest,face,13),up,-4),-side*12);
     pole=add(mul(up,-1),mul(face,.75));
   }else if(prone){
     hand=v(-68,36,side*20);pole=v(1,-.8,side*.12);
   }else if(press){
     hand=v(-4,39,side*24);pole=v(-1,0,side*.25);
   }else if(hipMachine||isKnee(id)){
     hand=v(10,pelvis[1]-3,side*24);pole=v(-1,0,side*.25);
   }
   return {shoulder,hand,elbow:bend(shoulder,hand,arm,lowerArm,pole)};
 }
 const arms:[Arm,Arm]=[makeArm(-1),makeArm(1)],legs:[Leg,Leg]=[makeLeg(-1),makeLeg(1)];
 const a=arms[1],l=legs[1];
 let focus:[V,V,V]=[a.shoulder,a.elbow,a.hand],tip=a.hand,part="Cotovelo";
 if(press||isKnee(id)||squat){focus=[l.hip,l.knee,l.ankle];tip=squat?l.hip:l.ankle;part="Joelho"}
 if(hipMachine){
   // Medir as direções dos fêmures com uma origem comum, sem incluir a largura da pelve.
   focus=[add(pelvis,sub(legs[0].knee,legs[0].hip)),pelvis,add(pelvis,sub(l.knee,l.hip))];tip=l.knee;part="Entre as coxas"}
 if(id==="calf"){focus=[l.knee,l.ankle,along(l.ankle,l.footAxis,18)];tip=l.heel;part="Tornozelo"}
 if(id==="lateral"){focus=[l.hip,a.shoulder,a.elbow];tip=a.hand;part="Ombro"}
 if(abs){focus=[pelvis,waist,chest];tip=chest;part="Tronco"}
 return {id,pelvis,waist,chest,head,face,up,arms,legs,focus,tip,part};
}

// Uma volta inclui preparação, ida, breve transição e retorno. O tempo é só para exibição.
export const cycleMillis=5600;
export function cycleAt(fraction:number){
 const f=limit(fraction);
 const smooth=(x:number)=>(1-Math.cos(Math.PI*limit(x)))/2;
 if(f<=.08)return {progress:0,phase:0} as const;
 if(f<.46)return {progress:smooth((f-.08)/.38),phase:1} as const;
 if(f<=.54)return {progress:1,phase:2} as const;
 if(f<.98)return {progress:1-smooth((f-.54)/.44),phase:3} as const;
 return {progress:0,phase:0} as const;
}
