import {useId} from "react";
import type {IllustrationProfile} from "../lib/gym";
import type {Motion,MotionId} from "../lib/movement-catalog";
import {across,add,along,axisAngle,dot as scalar,unit,isHip,isKnee,isPress,isStanding,legRail,len,mix,mul,platformNormal,pressPivot,rad,rig,sub,v,type Rig,type V} from "../lib/movement-rig";

export type View="diagonal"|"front"|"side";
export function viewsFor(id:MotionId):View[]{
 return isHip(id)||["pull","lateral","overhead","shoulder"].includes(id)?["front","diagonal"]
    :["goblet","dumbSquat","squat","chest","curl","triceps"].includes(id)?["diagonal","side","front"]:["diagonal","side"];
}

type Point=[number,number];
type Camera={project:(p:V)=>Point;box:string;route:string;front:number};
const cameras=new Map<string,Camera>();
const pulley=(id:MotionId)=>id==="pull"?v(14,184):id==="row"?v(113,84):v(52,180);
function plate(s:Rig){
 const l=s.legs[1],c=along(mix(l.heel,l.toe,.5),platformNormal(s.id),2.5);
 return [along(c,l.footAxis,-23),along(c,l.footAxis,23)];
}
// Câmera ortográfica fixa durante a repetição. O enquadramento inclui os dois extremos e os arcos.
function camera(id:MotionId,view:View):Camera{
 const key=id+"-"+view,cached=cameras.get(key);
 if(cached)return cached;
 const front=view==="front",side=view==="side";
 const yaw=(front?90:side?0:isHip(id)?57:viewsFor(id)[0]==="front"?45:id==="bench"?18:23)*rad;
 const pitch=(side?0:isHip(id)?(front?24:39):id==="crunch"||id==="lyingCurl"?13:front?4:7)*rad;
 const project=([x,y,z]:V):Point=>[x*Math.cos(yaw)-z*Math.sin(yaw),
   -y*Math.cos(pitch)+(x*Math.sin(yaw)+z*Math.cos(yaw))*Math.sin(pitch)];
 const pts:V[]=[],route:Point[]=[];
 for(let j=0;j<=32;j++){
   const s=rig(id,j/32);
   route.push(project(s.tip));
   if(j%4!==0)continue;
   pts.push(s.head,s.pelvis,s.chest);
   for(const a of s.arms)pts.push(a.hand,a.elbow);
   for(const l of s.legs)pts.push(l.knee,l.heel,l.toe,l.roller||l.ankle);
   if(isPress(id))for(const p of plate(s))pts.push(across(p,30),across(p,-30));
   if(id==="curl"||id==="bench")for(const sign of [-1,1])pts.push(across(s.arms[1].hand,sign*(id==="curl"?41:59)));
 }
 if(!isStanding(id)&&id!=="crunch")pts.push(v(-12,0,20),v(45,0,20));
 if(isPress(id))pts.push(v(-75,0),along(plate(rig(id,1))[0],legRail(id),14));
 if(id==="lyingCurl"||id==="bench")pts.push(v(-83,0,16));
 if(["pull","row","triceps"].includes(id))pts.push(pulley(id),v(id==="pull"?57:id==="row"?121:68,0,-22));
 if(id==="chest"||id==="overhead")pts.push(pressPivot(id));
 const coords=pts.map(project),xs=coords.map(p=>p[0]),ys=coords.map(p=>p[1]);
 const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys)-22,bottom=Math.max(...ys)+12;
 const h=Math.max(bottom-top,(right-left+42)*.72),w=h/.72;
 const c={project,box:[(left+right-w)/2,(top+bottom-h)/2,w,h].join(" "),route:route.join(" "),front:Math.sin(yaw)};
 cameras.set(key,c);return c;
}
const steel="#8393a6",metal="#53647a",light="#c4ced9",dark="#1b283b",ink="#101c30",red="#d32438",mint="#007d78";
const segment=(p:Point,q:Point)=>{
 const angle=Math.atan2(q[1]-p[1],q[0]-p[0])/rad;
 return {length:Math.hypot(q[0]-p[0],q[1]-p[1]),transform:"translate("+p+") rotate("+angle+")"};
};
type Props={motion:Motion;progress?:number;profile?:IllustrationProfile;decorative?:boolean;view?:View;alignment?:boolean;trajectory?:boolean};
export function MotionDrawing({motion,progress=0,profile="neutral",decorative=false,view,alignment=false,trajectory=false}:Props){
 const gid="kin"+useId().replace(/[^a-z0-9]/gi,"");
 const tintOf=(key:string)=>"url(#"+gid+key+")";
 const {id}=motion,cam=camera(id,view??viewsFor(id)[0]),p=cam.project,s=rig(id,progress);
 const {pelvis,waist,chest,head,up,arms,legs}=s;
 const fem=profile==="feminine",masc=profile==="masculine",prone=id==="lyingCurl",hip=isHip(id);
 const standing=isStanding(id),press=isPress(id),knee=isKnee(id),frontal=cam.front>.69;
 const near="#e4a071",far="#b46a49",tint="#ffd1a8",cloth=fem?"#354361":"#26344d";
 function line(a:V,b:V,color=metal,width=4){
   const [x1,y1]=p(a),[x2,y2]=p(b);
   return <line {...{x1,x2,y1,y2}} stroke={color} strokeWidth={width} strokeLinecap="round"/>;
 }
 function tube(a:V,b:V,w=5,c=metal){
   return <g>{line(a,b,dark,w+.72)}{line(a,b,c,w)}{line(a,b,light,w*.4)}{line(a,b,"#ecf3ff",w*.14)}</g>;
 }
 function pad(a:V,b:V,w=9){
   return <g>{line(a,b,ink,w)}{line(a,b,"#394967",w*.76)}{line(a,b,"#546681",w*.2)}{line(a,mix(a,b,.13),red,w*.79)}</g>;
 }
 function dot(a:V,r:number,fill:string,stroke="none",w=1){
   const [cx,cy]=p(a);return <circle {...{cx,cy,r,fill,stroke}} strokeWidth={w}/>;
 }
 function axle(a:V,r=5){
   return <g>{dot(a,r,ink)}{dot(a,r*.71,tintOf("rim"))}{dot(a,r*.42,red)}{dot(a,r*.19,"#fff")}</g>;
 }
 function face(points:V[],color:string,stroke="none"){
   return <polygon points={points.map(p).join(" ")} fill={color} stroke={stroke} strokeLinejoin="round"/>;
 }
 const foot=(x:number,z=0)=>v(x,2.5,z);
 const rail=(x:number,b:number,z=0)=>tube(foot(x,z),foot(b,z),5);
 const hand=mix(arms[0].hand,arms[1].hand,.5), l=legs[1];
 function apparatus(){
   if(press){
     const [a,b]=plate(s),axis=legRail(id),start=plate(rig(id,0))[0],high=plate(rig(id,1))[0];
     const low=along(start,axis,-37),end=along(high,axis,15);
     const back=along(pelvis,s.face,-13);
     return <g>
       {rail(-70,end[0],-6)}{tube(foot(end[0],-21),foot(end[0],21),5)}
       {tube(foot(low[0],-21),across(low,-21),5)}{tube(foot(low[0],-21),foot(low[0],-6),5)}{tube(foot(-53),along(back,up,46),7)}
       {tube(foot(0),v(0,35),9)}{tube(foot(end[0],-21),across(end,-21),7)}
       {tube(across(low,-21),across(low,21))}{tube(across(end,-21),across(end,21))}
       {[-21,21].map(z=><g key={z}>{tube(across(low,z),across(end,z),5)}
         {line(across(end,z),across(along(end,axis,-4),z),red,7)}
         {line(across(along(a,axis,-5),z),across(along(a,axis,5),z),dark,10)}</g>)}
       {pad(back,along(back,up,65),11)}{pad(v(-6,33),v(21,36),10)}
       {face([across(a,-28),across(a,28),across(b,28),across(b,-28)],dark,ink)}
       {[.1,.24,.38,.52,.66,.8,.94].map(k=><g key={k}>{line(across(mix(a,b,k),-26),across(mix(a,b,k),26),metal,1.3)}</g>)}
       {line(across(a,28),across(b,28),steel,5)}{line(across(mix(a,b,.7),28),across(b,28),red,4)}
     </g>;
   }
   if(id==="calf")return <g>{rail(12,53)}{tube(foot(43),v(43,129),5)}
     {line(v(43,129,-24),v(43,129,24),dark,6)}
     {face([v(10,11,-22),v(26,11,-22),v(26,11,22),v(10,11,22)],metal)}
     {line(v(10,6,0),v(26,6,0),dark,10)}{line(v(10,10,22),v(26,10,22),red,2)}</g>;
   if(id==="crunch")return face([v(-92,0,-26),v(87,0,-26),v(87,0,26),v(-92,0,26)],"#bac8d5",steel);
   if(standing)return null;
   if(prone||id==="bench")return <g>
     {[-64,19].map(x=><g key={x}>{rail(x-11,x+11)}{tube(foot(x),v(x,prone?51:39),7)}</g>)}
     {prone?<>{pad(v(-63,52),v(0,60),10)}{pad(v(0,60),v(33,56),10)}
         {tube(v(18,44,-18),v(44,67,-18))}</>:pad(v(-84,41),v(24,41),10)}
   </g>;
   const base=pelvis[1]-13,back=along(pelvis,s.face,-13),chair=id!=="row"&&id!=="pull";
   return <g>
     {rail(-21,47)}{tube(foot(8),v(8,base),8)}
     {tube(v(8,base-4),foot(35),6)}
     {chair&&<>{tube(foot(-16),along(back,up,32),6)}
       {pad(along(back,up,3),along(back,up,52),10)}</>}
     {pad(v(-9,base),v(id==="row"?20:34,base),10)}
     {knee&&tube(v(12,base,-16),across(l.knee,-16),6)}
     {(id==="seatedCurl"||id==="pull")&&<>{tube(foot(31,-22),v(31,pelvis[1]+13,-22))}
       {line(v(31,pelvis[1]+13,-22),v(31,pelvis[1]+13,22),dark,12)}</>}
     {id==="row"&&<>{rail(27,115)}
       {legs.map(({heel,toe},i)=><g key={i}>{tube(foot(75),heel)}{pad(add(heel,v(2,-4)),add(toe,v(3,-3)),6)}</g>)}</>}
     {hip&&legs.map(({knee,heel,toe},i)=><g key={i}>
       {tube(v(0,32),add(knee,v(0,-24)),5)}
       {tube(add(knee,v(0,-24)),add(heel,v(0,-4)))}
       {pad(add(heel,v(0,-4)),add(toe,v(0,-4)),7)}</g>)}
   </g>;
 }
 function mechanism(){
   if(id==="chest"||id==="overhead"){
     const pivot=pressPivot(id),offset=id==="chest"?40:47;
     return <g>{rail(-60,39,-17)}{tube(foot(pivot[0],-22),across(pivot,-22),8)}
       {line(across(pivot,-offset),across(pivot,offset),steel,5)}
       {arms.map(({hand},i)=>{
         const z=(i?1:-1)*offset;
         return <g key={i}>{tube(across(pivot,z),across(hand,z),5)}
           {axle(across(pivot,z))}{line(across(hand,z),across(hand,hand[2]*.8),ink,4)}</g>;
       })}
     </g>;
   }
   if(!["pull","row","triceps"].includes(id))return null;
   const top=pulley(id),x=id==="pull"?49:id==="row"?118:65, z=id==="pull"?-29:-12;
   const edge=v(x,top[1],z);
   const rest=across(rig(id,0).arms[0].hand,0);
   const lift=(len(sub(top,hand))-len(sub(top,rest)))*.5;
   return <g>
     {rail(x-11,x+11,z)}{tube(foot(x-7,z),add(edge,v(-7,-4)),5)}{tube(foot(x+7,z),add(edge,v(7,-4)),5)}
     {tube(add(edge,v(7,-4)),top,5)}
     {line(top,edge,dark,1.35)}{line(edge,v(x,37+lift,z),dark,1.35)}
     {Array.from({length:8},(_,i)=><g key={i}>{line(v(x-6,6+4*i+lift,z),v(x+6,6+4*i+lift,z),i===5?red:dark,3.5)}</g>)}
     {axle(edge,4)}{axle(top,5)}
     {line(top,hand,ink,1.55)}{dot(hand,3,red)}
   </g>;
 }
 function lowerGear(){
   if(knee&&l.roller){
     const z=23,axis=across(l.knee,z),roller=across(l.roller,z);
     return <g>{tube(axis,roller,4.2)}{axle(axis,5.6)}
       {line(across(roller,-z),roller,ink,12)}{dot(roller,6.2,metal)}{dot(roller,4,ink)}{dot(roller,1.8,red)}</g>;
   }
   if(hip)return legs.map(({knee},i)=>{
     const padAt=add(knee,v(-4,0,(i?1:-1)*(id==="adductor"?-10:10)));
     return <g key={i}>{tube(add(knee,v(0,-24)),add(padAt,v(0,-7)))}
       {pad(add(padAt,v(0,-6)),add(padAt,v(0,6)),9)}</g>;
   });
   return null;
 }
 function loadAt(pt:V,axis:V,span:number,r:number){
   const a=along(pt,axis,-span),b=along(pt,axis,span);
   return <g>{line(a,b,metal,3)}
     {[a,b].map((end,i)=><g key={i}>{dot(end,r,ink)}{dot(end,r*.83,tintOf("rim"),steel,.8)}{dot(end,r*.66,ink)}
       {dot(end,r*.48,tintOf("jersey"))}{dot(end,r*.23,"#e0e6ed")}</g>)}</g>;
 }
 function weights(){
   if(id==="bench"||id==="curl")return loadAt(hand,v(0,0,1),id==="bench"?56:39,id==="bench"?10:7.5);
   if(id==="pull"||id==="row"||id==="triceps"){
     const span=Math.abs(arms[1].hand[2])+5;
     return <g>{line(across(hand,-span),across(hand,span),dark,3.8)}{dot(hand,2.5,red)}</g>;
   }
   if(id==="goblet")return loadAt(along(hand,up,-9),up,10,6.5);
   if(["dumbSquat","lateral","shoulder"].includes(id))return arms.map(({hand},i)=><g key={i}>{loadAt(hand,id==="shoulder"?v(0,0,1):v(1,0),10,5.6)}</g>);
   return null;
 }
 // O contorno acompanha cada segmento projetado. A perspectiva não muda as medidas do esqueleto.
 function limb(a:V,b:V,r:number,end:number,color:string,glow:string,bulge=1.2){
   const {length:h,transform}=segment(p(a),p(b));
   return <g transform={transform}>
     <path d={["M",0,-r,"Q",h*.44,-r*bulge,h,-end,"A",end,end,0,0,1,h,end,
        "Q",h*.28,r*bulge,0,r,"A",r,r,0,0,1,0,-r,"Z"].join(" ")} fill={color===near?tintOf("skin"):color===red?tintOf("jersey"):color===cloth?tintOf("shorts"):color}/>
     <path d={["M",0,r*.88,"Q",h*.35,r*bulge*.56,h,end*.65,"L",h,end,"Q",h*.28,r*bulge,0,r,"Z"].join(" ")} fill="#280e28" opacity=".14"/>
     <path d={["M",0,-r*.75,"Q",h*.45,-r*bulge,h,-end*.73,"Q",h*.42,-r*.33,0,-r*.75].join(" ")} fill={glow} opacity=".53"/>
   </g>;
 }
 function shoe(i:number){
   const {heel,toe,ankle}=legs[i],a=p(heel),b=p(toe),c=p(ankle);
   const {length:h,transform}=segment(a,b);
   if(cam.front>.98&&Math.abs(legs[i].footAxis[2])<.001){
     return <g transform={"translate("+c+")"}>
        <path d="M-4 -1 L4 -1 L6 8 Q0 11 -6 8Z" fill={i?ink:metal}/>
        <path d="M-6 7 Q0 9 6 7" stroke="white" strokeWidth="1.4" fill="none"/>
        <path d="M-3 3 L3 3" stroke={red} strokeWidth="1.6"/>
     </g>;
   }
   const side=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])>0?-1:1;
   return <g transform={transform+" scale("+Math.max(.39,h/24)+" "+side+")"}>
     <path fill={i?ink:metal} d="M0 0 Q-2 -5 0 -11 L9 -10 Q11 -7 18 -6 Q25 -5 24 0Z"/>
     <path fill="#fff" d="M0 -3 Q14 -1 24 -3 L24 0H0Z"/>
     <path d="M2 -8L8 -4L17 -5" fill="none" stroke={i?red:ink} strokeWidth="1.8"/>
     <path d="M10 -9L8 -7 M13 -8L11 -6" stroke="white" strokeWidth=".95"/>
   </g>;
 }
 function leg(i:number){
   const {hip,knee,ankle}=legs[i],skin=i?near:far,glow=i?tint:near;
   const textile=i?cloth:"#182538",trim=i?metal:"#364962";
   const cut=mix(hip,knee,fem?.82:.57);
   return <g>
     {limb(knee,ankle,5.7,3.55,fem?textile:skin,fem?trim:glow,1.51)}
     {limb(hip,knee,8.2,5.9,fem?textile:skin,fem?trim:glow)}
     {limb(hip,cut,9.55,7.44,textile,trim)}
     {line(mix(hip,cut,.1),mix(hip,cut,.79),i?red:"#822331",1.9)}
     {line(mix(knee,ankle,.83),ankle,"#f7fafc",8)}{shoe(i)}
   </g>;
 }
 function arm(i:number){
   const {shoulder,elbow,hand}=arms[i],skin=i?near:far,glow=i?tint:near;
   const radius=fem?5.3:masc?6.5:6.05;
   return <g>
     {limb(shoulder,elbow,radius,4.4,skin,glow,1.35)}
     {limb(elbow,hand,4.65,3.4,skin,glow,1.37)}
     {limb(shoulder,mix(shoulder,elbow,fem?.14:.34),radius+1.1,radius+.3,i?"#bf2035":"#8c2332","#e4454a")}
     {line(mix(elbow,hand,.8),mix(elbow,hand,.86),dark,7)}
     {dot(hand,4.4,skin)}{dot(mix(hand,elbow,.08),2,glow)}
   </g>;
 }
 function torso(){
   const f=cam.front,r=(fem?8.2:9.4)+f*3.25,w=(fem?10:12)+(masc?6:5)*f;
   const hipWidth=9+f*5;
   return <g>
     {limb(chest,head,6.4,5.9,near,tint)}
     {limb(waist,pelvis,r,hipWidth,cloth,metal,1.05)}
     {limb(mix(waist,pelvis,.68),waist,r+.55,r,red,"#f4575d",1)}
     {limb(waist,chest,r,w,red,"#fb5963",1.04)}
     {limb(arms[0].shoulder,arms[1].shoulder,6,6,"#c52434","#fb545e",1.35)}
     {limb(legs[0].hip,legs[1].hip,9.6,9.6,cloth,metal,1.1)}
     {line(across(mix(waist,chest,.82),-4),across(mix(waist,chest,.82),4),"#fff",1.6)}
     {line(mix(waist,chest,.82),mix(waist,chest,.63),"#fff",1.6)}
   </g>;
 }
 function portrait(){
   const a=p(head),b=p(chest),angle=Math.atan2(a[1]-b[1],a[0]-b[0])/rad+90;
   const front=cam.front>.78&&Math.abs(up[1])>.5;
   return <g transform={"translate("+a+") rotate("+angle+") scale("+(prone?-1:1)+" 1)"}>
     {fem&&<><circle cx="-9.7" cy="-7" r="5.8" fill={ink}/><path d="M-10 -3L-8 -8" stroke={red} strokeWidth="2.6"/></>}
     {front?<><path fill={near} d="M-9 -4 Q-7 -13 1 -11 Q10 -10 9 -1 Q9 9 0 11 Q-9 9 -9 -4"/>
        <path fill={ink} d="M-9 0Q-14 -14 0 -13Q13 -13 9 0L6 -6 Q2 -4 -5 -7Z"/>
        <path d="M-5 0h2M3 0h2 M-2 6h4" stroke={dark} strokeWidth=".95" strokeLinecap="round"/>
        <path fill="#bc7953" d="M0 0L2 4H-1Z"/></>
        :<><path d="M-8 -6Q0 -15 8 -6L9 -1L11 3L8 3L7 8Q4 12 -3 8L-8 3Z" fill={near}/>
         <path d="M-6 6 Q-15 -8 -5 -12 Q5 -16 11 -8 Q10 -4 3 -5 L1 0L-2 -1Z" fill={ink}/>
         <path d="M-10-5Q-7-12 4-10Q-4-9-8-4Z" fill="#47556e"/>
         <path d="M0 7Q4 10 7 6Q6 12 0 8Z" fill="#ad593f"/>
         <path d="M4-2.7L7-2.4" stroke={ink} strokeWidth=".8" strokeLinecap="round"/>
         <circle cx="-2" cy="0" r="2.6" fill={tint}/><path d="M5 -.7H7 M5 5H7.4" stroke={ink} strokeWidth="1.1" strokeLinecap="round"/></>}
   </g>;
 }
 function angleArc(){
   const [a,b,c]=s.focus,angle=axisAngle(a,b,c)*rad;
   if(angle<.05||Math.PI-angle<.02)return null;
   const u=unit(sub(a,b)),w=unit(sub(c,b)),n=unit(along(w,u,-scalar(u,w)));
   const arc=Array.from({length:19},(_,i)=>{
     const theta=i*angle/18;
     return p(along(along(b,u,10*Math.cos(theta)),n,10*Math.sin(theta)));
   });
   return <g fill="none">
     <polyline points={arc.join(" ")} stroke="white" strokeWidth="2.3"/>
     <polyline points={arc.join(" ")} stroke={mint} strokeWidth="1.2"/>
   </g>;
 }
 const ground=p(v(standing?0:id==="row"?40:0,0));
 const path=p(s.tip);
 return <svg className="kin-drawing motion-drawing" viewBox={cam.box} aria-hidden={decorative||undefined} role={decorative?undefined:"img"}
   aria-label={decorative?undefined:motion.label+" · "+motion.variant} xmlns="http://www.w3.org/2000/svg" strokeLinejoin="round">
   <defs>
    {[
     ["skin","#ffcb98","#efad7e","#df9066","#c17454"],
     ["jersey","#ff5c56","#ec293c","#cf1631","#a90e2d"],
     ["shorts","#475977",cloth,"#25354e","#162236"],
     ["rim","#f4f8ff","#7486a2","#36445b","#bbcadc"]
    ].map(([key,...stops])=><linearGradient id={gid+key} key={key} x2=".15" y2="1">
       {stops.map((c,i)=><stop key={i} offset={i/(stops.length-1)} stopColor={c}/>)}
    </linearGradient>)}
    <radialGradient id={gid+"ground"}><stop stopColor="#334664" stopOpacity=".25"/><stop offset="1" stopColor="#334664" stopOpacity="0"/></radialGradient>
   </defs>
   <ellipse cx={ground[0]} cy={ground[1]} rx={standing?43:69} ry={view==="side"?3:9} fill={tintOf("ground")}/>
   {apparatus()}{mechanism()}
   {(press||knee||hip)&&arms.map(({hand},i)=><g key={i}>
     {tube(hand,prone?v(-64,51,hand[2]):add(hand,v(-3,-11)),3.6)}
     {tube(prone?v(-64,51,hand[2]):add(hand,v(-3,-11)),prone?v(-64,51):v(3,pelvis[1]-14),3.6)}
   </g>)}
   {!frontal&&leg(0)}{!frontal&&arm(0)}
   {torso()}{portrait()}{frontal&&leg(0)}{leg(1)}{lowerGear()}
   {frontal&&arm(0)}{arm(1)}
   {(press||knee||hip)&&arms.map(({hand},i)=><g key={i}>{line(add(hand,v(-6,0)),add(hand,v(6,0)),ink,4)}{dot(hand,3.8,i?near:far)}</g>)}
   {weights()}
   {trajectory&&<g fill="none">
     <polyline points={cam.route} stroke="white" strokeWidth="2.6" opacity=".88"/>
     <polyline points={cam.route} stroke="#ba5310" strokeDasharray="2.3 2" strokeLinecap="round" strokeWidth="1.65"/>
     <circle cx={path[0]} cy={path[1]} r="2.9" fill="#ed7419" stroke="white" strokeWidth="1.1"/>
   </g>}
   {alignment&&<g>
     <polyline fill="none" points={[pelvis,waist,chest,head].map(p).join(" ")} stroke="#fff" strokeWidth="1.5" strokeDasharray="3 2" opacity=".95"/>
     {hip?legs.map(({hip,knee},i)=><g key={i}>
       {line(hip,knee,"white",2.6)}{line(hip,knee,mint,1.3)}
       {dot(hip,2.8,mint,"white",1.1)}{dot(knee,2.4,mint,"white",1.1)}
     </g>):<>
     <polyline fill="none" points={s.focus.map(p).join(" ")} stroke="white" strokeWidth="2.6"/>
     <polyline fill="none" points={s.focus.map(p).join(" ")} stroke={mint} strokeWidth="1.3"/>
     {s.focus.map((pt,i)=><g key={i}>{dot(pt,i===1?3.3:2.4,mint,"white",1.1)}</g>)}
     {angleArc()}{dot(s.focus[1],5.6,"none",mint,.85)}</>}
   </g>}
 </svg>;
}
