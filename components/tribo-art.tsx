import {useId} from "react";
import type {Silhouette} from "@/lib/floor-plan";

// IDs locais permitem usar várias ilustrações na mesma tela e nas fichas impressas.
type Scene = "heat" | "repair" | "tv" | "mission" | "strength";
export function TriboArt({scene="heat"}:{scene?:Scene}){
 const id="art"+useId().replace(/[^a-z0-9]/gi,"");
 const paint=(s:string)=>"url(#"+id+s+")";
 const metal=paint("steel"),black=paint("black"),crimson=paint("red"),gold=paint("gold");
 function disk(x:number,y:number,r:number,red=false,weight=false){
  const main=red?crimson:black;
  const edge=red?"#8e0c22":"#171b26",highlight=red?"#ff8b80":"#697284";
  return <g transform={`translate(${x} ${y}) rotate(19) scale(${r/90*.79} ${r/90})`}>
   <circle r="90" cx="18" cy="-6" fill={edge} stroke={highlight} strokeWidth=".7"/>
   <path d="M0 -90L18 -96A90 90 0 0 1 18 84L0 90Z" fill={red?paint("rubber"):paint("rim")}/>
   {[4,12].map(d=><path key={d} d={`M${d} ${-90-d/3}a90 90 0 0 1 0 180`} fill="none" stroke={edge} strokeWidth="1.6"/>)}
   <circle r="89.5" fill={main} stroke={highlight} strokeWidth="1.5"/>
   <circle r="84" fill="none" stroke={edge} strokeWidth="2"/>
   <circle r="82" fill="none" stroke={highlight} opacity=".45"/>
   <circle r="58" fill={edge} stroke={highlight} strokeWidth="1.4"/>
   <circle r="55.8" fill={main}/>
   {Array.from({length:3},(_,n)=><g key={n} transform={"rotate("+n*120+")"}>
     <path d="M-32-30Q0-56 32-30" fill="none" stroke={highlight} strokeWidth="15" strokeLinecap="round"/>
     <path d="M-32-32Q0-58 32-32" fill="none" stroke={edge} strokeWidth="15" strokeLinecap="round"/>
     <path d="M-29-31Q-3-53 29-31" fill="none" stroke="#0b101d" strokeWidth="9" strokeLinecap="round"/>
   </g>)}
   <circle r="28" fill={edge}/><circle r="26" fill={main} stroke={highlight}/>
   <circle r="20" fill={paint("rim")} stroke="#141823" strokeWidth="2"/>
   <circle r="14" fill="#0d1019" stroke="#bac5d3" strokeWidth="2"/>
   {weight&&<g fill={red?"#fff1df":"#e7ebf5"} fontFamily="Inter,Arial,sans-serif" fontSize="14.5" fontWeight="900" textAnchor="middle">
    {"TRIBO".split("").map((ch,i)=><text key={i} y="-64" transform={"rotate("+(i-2)*11+")"}>{ch}</text>)}
    <text y="75" fontSize="13">20 KG</text>
    {[-1,1].map(s=><path key={s} transform={"translate("+s*70+" 0)"} d="M-7 9L-1-9H3L-3 9ZM0 9L6-9H10L4 9Z"/>)}
   </g>}
   <path d="M-88-13A89 89 0 0 1 4-89" fill="none" stroke="#fff" strokeWidth="2.2" opacity=".62"/>
  </g>;
 }
 return <svg aria-hidden="true" focusable="false" className={"tribo-art art-"+scene} viewBox="0 0 425 180" fill="none">
  <defs>
   {[
    ["steel","#53637a","#f8faff","#bac5d4","#616e81","#283444","#7d8795","#dee7ee"],
    ["rim","#d7e2f2","#434c5d","#171b28","#080b14","#272c3b","#1a1e29","#697286"],
    ["rubber","#ff6964","#e12a35","#a80f28","#690919","#8b1323","#fa3f3c"],
    ["gold","#fff2bd","#ffdb76","#ffb633","#c86715","#ffcd60"]
   ].map(([name,...stops])=><linearGradient key={name} id={id+name} x2="0" y2="1">{stops.map((c,i)=><stop key={i} offset={i/(stops.length-1)} stopColor={c}/>)}</linearGradient>)}
   <linearGradient id={id+"red"} x2=".6" y2="1"><stop stopColor="#ff9990"/><stop offset=".23" stopColor="#ff4a44"/><stop offset=".54" stopColor="#ec2034"/><stop offset="1" stopColor="#971126"/></linearGradient>
   <linearGradient id={id+"black"} x2=".72" y2="1"><stop stopColor="#8893a5"/><stop offset=".26" stopColor="#404959"/><stop offset=".58" stopColor="#1b202d"/><stop offset="1" stopColor="#0c111b"/></linearGradient>
   <radialGradient id={id+"shadow"}><stop stopColor="#000" stopOpacity=".8"/><stop offset="1" stopColor="#000" stopOpacity="0"/></radialGradient>
  </defs>
  <g stroke="#ff5757" strokeWidth=".9" opacity=".42">
   {Array.from({length:19},(_,i)=><path key={i} d={`M${i*6-18} 193 Q${i*9+10} ${171-i*5} ${100+i*6} ${164-i*6} C${252+i*5} ${134-i*4} ${95+i*9} ${-31-i*6} ${301+i*12} ${36-i*5} S437 155 480 ${27+i*4}`}/>)}
  </g>
  <ellipse cx="246" cy="169" rx="175" ry="19" fill={paint("shadow")}/>
  {scene==="mission"?<g transform="translate(232 95) rotate(12)">
    <path fill={crimson} d="M-125-86h72l64 85-46 23zM126-86H50L-5-5l36 24Z"/>
    <path stroke="#ff9183" strokeWidth="6" d="M-112-88l71 94M110-90L34 8"/>
    <circle r="69" cy="9" fill="#a24d0b"/><circle r="69" cy="4" fill={gold} stroke="#ffe393" strokeWidth="2"/>
    <circle cy="4" r="58" fill="#a64708" stroke="#fff4b6" strokeWidth="2"/>
    <circle cy="6" r="55" fill={gold} opacity=".87"/>
    <path fill="#9a4108" d="M0-37L12-10 43-8 20 13 26 44 0 29-26 44-20 13-43-8-12-10Z"/>
    <path fill="#fff1a8" d="M0-42L12-15 43-13 20 8 26 39 0 24-26 39-20 8-43-13-12-15Z"/>
    <path d="M0-42V4L43-13 12-15ZM0 24V4L-26 39Z" fill="#ffca45"/>
    {[-100,84,114].map((x,i)=><path key={x} transform={"translate("+x+" "+(i*25-21)+")"} d="M0-14Q2 0 12 0Q1 1 0 14Q-2 0-12 0Q-1-1 0-14" fill="white"/>)}
  </g>:scene==="tv"?<g transform="translate(121 22) skewY(-4)">
    <path d="M99 111v26l-29 7h91l-28-7v-26" fill={metal}/>
    <rect x="6" y="3" width="233" height="125" rx="10" fill="#0b1120"/>
    <rect width="233" height="125" rx="10" fill={black} stroke="#a8b5cb" strokeWidth="2"/>
    <rect x="8" y="8" width="217" height="109" rx="5" fill="#121827"/>
    <rect x="16" y="16" width="122" height="93" rx="4" fill="#313d52"/>
    {Array.from({length:4},(_,i)=><g key={i} transform={"translate("+(26+i*28)+" 26)"}><rect width="16" height="35" rx="3" fill="#9bacc3"/><rect x="3" y="7" width="10" height="21" rx="1" fill="#0e1624"/><circle cx="15" r="4" fill={i===1?"#ff4957":"#4ee9bc"}/></g>)}
    <path d="M25 90h21l10-11 10 12 14-19 9 24 14-12 25 1" stroke="#ff6464" strokeWidth="3" strokeLinejoin="round"/>
    {[0,1,2].map(i=><g key={i} transform={"translate(145 "+(16+i*32)+")"}><rect width="72" height="28" rx="4" fill={i===2?crimson:"#303c50"}/><circle cx="11" cy="14" r="5" fill="#e0e7f1"/><path d="M23 11h38M23 18h25" stroke="white" strokeWidth="3"/></g>)}
  </g>:<>
   <g transform="translate(205 103) rotate(-18)">
    <rect x="0" y="-12" width="216" height="24" rx="4" fill={metal}/>
    {Array.from({length:14},(_,i)=><path key={i} d={`M${140+i*4} -11l-6 22`} stroke="#101721" strokeWidth=".85" opacity=".7"/>)}
   </g>
   {disk(269,79,85)}{disk(239,89,88,false,scene==="repair")}{scene!=="repair"&&disk(208,99,87,scene!=="strength",true)}
   <g transform={scene==="repair"?"translate(239 89) rotate(-18)":"translate(208 99) rotate(-18)"}>
    <rect x="-80" y="-11" width="80" height="22" fill={metal}/>
    {[-74,-68,-61,-20,-15,-10].map(x=><rect key={x} x={x} y="-11" width="1" height="22" fill="#1c263a" opacity=".58"/>)}
    <ellipse cx="-80" rx="7" ry="11" fill="#3f4a5f" stroke="#d1dae5"/><ellipse cx="-81" rx="4" ry="7" fill={crimson}/>
   </g>
   {scene==="repair"&&<g transform="translate(142 149) rotate(-48)" strokeLinejoin="round">
    <path d="M11-9H118Q133-40 166-26L142-13V9L162 18L182 5Q176 37 138 29L119 10H11A16 16 0 1 1 11-9Z" fill={metal} stroke="#ecf2ff"/>
    <path d="M5 0H114" stroke="#233048" strokeWidth="7" strokeLinecap="round"/><circle r="9" fill="#101827" stroke="#f2f6fa"/>
   </g>}
  </>}
 </svg>
}


export function MachineMark({shape,inline=false}:{shape:Silhouette;inline?:boolean}){
 const accent="#e63344";
 const Tag=inline?"g":"svg";
 return <Tag className="tribo-mark" viewBox={inline?undefined:"0 0 48 48"} aria-hidden="true" fill="none" stroke="#263449" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
  <path d="M5 40H43" stroke="#bec7d4"/>
  {shape==="treadmill"?<>
    <path d="M9 35l9-22 9-1M14 24l14-2M13 15l8-5" strokeWidth="3.5"/>
    <path d="M23 7l6 8-5 2-6-8Z" fill={accent} stroke={accent}/>
    <path d="M5 37v-6l36 1v5Z" fill="#697789"/><path d="M22 35h14" stroke="#fcf6eb" strokeWidth="1.5"/>
  </>:shape==="bike"?<>
    <path d="M8 37h11m13 0h9M12 36l6-15 17 12-1 4M14 12l9 17 12-11m-3 1 3-8h6"/>
    <circle cx="31" cy="29" r="6.5" fill="#657283"/><circle cx="31" cy="29" r="3.5" stroke={accent}/><path d="M9 12h11" strokeWidth="4.5" stroke={accent}/>
    <path d="M20 27l-6 4h-3"/>
  </>:shape==="press"?<>
    <path d="M5 37h38L38 7M13 37L39 8M19 37L40 14M9 34V23"/>
    <path d="M6 20l5 11 7-1M22 10l9 10" stroke={accent} strokeWidth="4"/>
    <circle cx="28" cy="20" r="5" fill="#536177"/><circle cx="28" cy="20" r="1" stroke="white" strokeWidth="1.5"/>
  </>:shape==="bench"?<>
    <path d="M6 37h13m-7 0V11M29 37h9m-5 0v-9M8 28h32"/>
    <path d="M8 24h22m4 0h5" strokeWidth="4" stroke={accent}/><circle cx="12" cy="12" r="6" fill="#46546a"/><circle cx="12" cy="12" r="1" stroke="white" strokeWidth="2"/>
  </>:shape==="cable"?<>
    <path d="M6 37h9M9 37V10H39V37m-5 0h8M13 12l6 9m16-9-6 9M16 22h5m6 0h5"/>
    {[8,38].map(x=><g key={x}><rect x={x-3} y="21" width="6" height="12" fill="#5c677e" rx="1"/><path d={`M${x-2} 25h4`} stroke={accent}/></g>)}
  </>:shape==="rack"?<>
   <path d="M10 37l5-25m16 0 6 25M8 18h31M6 30h36"/>
   {[9,15,22,28,35,41].map(x=><g key={x}><rect x={x-2} y="22" width="4" height="10" rx="1" fill="#485369"/><rect x={x-2} y="11" width="4" height="8" rx="1" fill={accent}/></g>)}
  </>:shape==="row"?<>
    <circle cx="11" cy="27" r="7" fill="#5b6b80"/><circle cx="11" cy="27" r="3" stroke={accent}/>
    <path d="M7 36h8M12 33v3M11 21V13l5-3M17 25l9-4M19 32h22v5M23 31l-2-6M36 33v-6"/><path d="M29 27h11" strokeWidth="4" stroke={accent}/>
  </>:<>
    <path d="M6 37h34M11 37V8h15l9 10-4 1M19 31v6M27 30v7"/><path d="M16 18l4 10h11" strokeWidth="4" stroke={accent}/><path d="M9 23v8" strokeWidth="6"/>
  </>}
 </Tag>
}

export function Medal({index,earned}:{index:number;earned:boolean}){
 const uid="prize"+useId().replace(/[^a-z0-9]/gi,"");
 const colors=[["#fff1ba","#e99038","#a03a17"],["#dfedff","#8eb1df","#2c4780"],["#fffaba","#ffbc30","#ae5800"]][index];
 return <svg className="tribo-medal" aria-hidden="true" viewBox="0 0 80 86" fill="none" style={{filter:earned?undefined:"grayscale(1)",opacity:earned?1:.55}}>
  <defs><linearGradient id={uid} x2=".6" y2="1">{[colors[0],colors[1],colors[0],colors[1],colors[2]].map((c,i)=><stop offset={i/4} stopColor={c} key={i}/>)}</linearGradient></defs>
  <path d="M17 41L5 76l16-5 7 11 12-32 13 32 7-11 15 5-13-35" fill="#bd1633"/>
  <path d="M20 45L11 70m49-25 9 25" stroke="#ff6974" strokeWidth="4"/>
  <circle cx="40" cy="37" r="31" fill={colors[2]}/>
  <circle cx="40" cy="35" r="31" fill={"url(#"+uid+")"} stroke={colors[2]}/>
  <circle cx="40" cy="35" r="24.5" fill="none" stroke={colors[2]} strokeWidth="2"/>
  <path d={index===0?"M41 17C41 27 30 28 30 38q-5-3-4-7c-6 24 25 29 28 10q1-7-6-14 0 5-4 7c3-7-1-15-3-17Z":index===1?"M41 15L25 37H38L34 54 56 29H43Z":"M40 16L46 28 60 30 50 40 52 53 40 46 28 53 30 40 20 30 34 28Z"} fill={colors[2]} stroke={colors[0]} strokeWidth="1.6"/>
  <path d="M62 3Q63 12 71 13Q63 14 62 23Q61 14 53 13Q61 12 62 3" fill="#fff"/>
 </svg>
}
