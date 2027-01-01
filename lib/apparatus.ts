// Pictogramas originais. O desenho frontal é independente da planta e das suas dimensões.
type Part={d:string;stroke:string;width:number;fill:string};
const ink="#20334b",red="#dd2341",steel="#8ca0b6",light="#d9e3ed";
const line=(d:string,width=3.4,stroke=ink,fill="none"):Part=>({d,stroke,width,fill});
const pad=(d:string,width=6)=>line(d,width,red);
const rod=(d:string,width=2)=>line(d,width,steel);
const plate=(x:number,y:number,r=6,fill=ink)=>line('M'+(x-r)+' '+y+'a'+r+' '+r+' 0 1 0 '+r*2+' 0a'+r+' '+r+' 0 1 0 -'+r*2+' 0',1.5,ink,fill);
const wheel=(x:number,y:number,r=6)=>[plate(x,y,r),plate(x,y,r*.53,red),plate(x,y,r*.18,"white")];
const base=line('M7 54H57',2,steel);
const tower=[line("M9 51V9H21V51M6 51H26"),rod("M15 12V46"),line("M12 34H18M12 39H18M12 44H18",3)];
const bar=[line("M4 20H60"),pad("M11 13V27M53 13V27",5),line("M16 10V30M48 10V30",4)];
const seat=[line("M30 50V35M23 50H39"),pad("M21 33H41M21 30L18 17")];
const a=(id:string,name:string,group:string,match:RegExp,...parts:Part[])=>({id,name,group,match,parts:[base,...parts]});
const L="Pernas",B="Peito e braços",C="Cardio",D="Costas e ombros",F="Livres e acessórios";
export const apparatus=[
 a("esteira","Esteira",C,/esteira|treadmill/,line("M11 45L20 15M16 30L31 25M18 18L29 12"),line("M6 44L57 41V50H6Z",3,ink,steel),line("M23 46L48 45",2,"white"),pad("M25 9L32 17")),
 a("spinning","Spinning",C,/spinning|spin bike|ciclo indoor/,line("M6 50H23M36 50H57M13 48L21 26L43 46L45 50M16 17L28 39L43 22L46 13L55 11"),pad("M10 17H23M45 15L53 14",5),...wheel(44,37,10),line("M30 39L22 45H18"),plate(29,38,4,steel)),
 a("reclinada","Bike reclinada",C,/reclina|bike horizontal|bicicleta horizontal/,line("M6 50H57M15 49L19 35L30 48L47 35L51 50M15 26L29 26M44 27L49 16"),pad("M9 14L15 34H28M44 16L52 18"),...wheel(46,35,9),line("M43 34L36 30H32")),
 a("eliptico","Elíptico",C,/elipt|transport|ellipt/,line("M6 50H58M12 44L50 35L41 16L47 50M30 8L42 33L14 41M42 22L53 19"),...wheel(15,39,9),pad("M22 34H35M43 39H29",4),line("M47 34L39 7"),pad("M39 7L41 14M30 8L33 14",4)),
 a("bike","Bicicleta",C,/bike|bicicleta|cicloerg/,line("M8 50H25M37 50H55M17 49L26 33L44 49M26 35L20 17M29 39L42 24L43 12H53M45 18H36"),line("M22 42Q17 32 31 29Q50 23 48 39L45 44Z",3,ink,steel),pad("M13 16H26M43 10H50",5),...wheel(30,38),line("M30 38L24 46H19",2.5)),
 a("escada","Escada",C,/escada|stair/,line("M7 50H56L44 16H35V25H26V34H17V43H7Z",3,ink,light),line("M16 36V25L34 7H46V17M49 36L51 11"),pad("M9 43H16M19 34H25M28 25H34M46 10H53",4)),
 a("remo","Remo ergométrico",C,/remo|rowing|remador/,line("M6 49H19M44 49H57M13 47V34L49 39V49M11 31L50 36M51 32L45 13H39"),...wheel(48,31,10),pad("M10 28H23M32 24L38 28",5),line("M29 34L32 27M35 25L45 30",2)),
 a("hack","Hack squat",L,/hack|agachamento 45/,line("M6 50H57M11 50L47 8M21 50L53 12M47 10L52 49M7 38L21 49"),pad("M20 34L34 17L28 12"),...wheel(39,23,7),line("M13 38L20 44",5,steel)),
 a("leg-horizontal","Leg press horizontal",L,/leg (press )?(horizontal|180|sentado)/,...tower,line("M21 51H57M27 32L35 50M51 49L48 26M25 42H53"),pad("M31 33H40M30 31L24 17"),line("M46 22L51 33",5)),
 a("leg","Leg press 45°",L,/leg\s*press|prensa.*perna/,line("M6 50H57L48 9M16 49L48 9M26 49L53 16M9 48V32"),pad("M8 27L14 41L23 38"),line("M24 13L39 25",5,steel),...wheel(40,27,8)),
 a("flexora-mesa","Mesa flexora",L,/mesa flex|flexora deitada|leg curl.*deit/,line("M9 50V36L30 28L50 36V50M6 50H18M42 50H56M29 30L17 17H9"),pad("M9 32L30 25L51 32"),plate(11,15,5,red),...wheel(30,30,5),line("M51 35L56 40")),
 a("flexora","Cadeira flexora",L,/flexora|leg curl/,...seat,line("M42 34L55 37M42 33L45 47M20 51H57M53 51L57 37"),plate(54,36,5,red),plate(43,26,5,steel),plate(43,46,4,ink)),
 a("extensora","Cadeira extensora",L,/extensora|extension|extensao de joelho/,...seat,line("M43 34L50 49M20 51H55M16 36L14 40"),plate(44,33,5,steel),plate(51,47,6,red),rod("M39 30L34 19H28",3)),
 a("adutora","Adutora",L,/adutor|aducao/,line("M19 50H45M32 49V36M13 43L29 33L35 33L51 43M20 37V26M44 37V26"),line("M26 11H38V26H26Z",3,ink,steel),pad("M25 33H39M17 25V35M47 25V35"),line("M8 24L13 29L8 34M56 24L51 29L56 34",2.5)),
 a("abdutora","Abdutora",L,/abdutor|abducao/,line("M19 50H45M32 49V36M12 44L29 33H35L52 44M16 40V29M48 40V29"),line("M26 11H38V26H26Z",3,ink,steel),pad("M25 33H39M13 30V40M51 30V40"),line("M19 14L14 19L19 24M45 14L50 19L45 24",2.5)),
 a("panturrilha","Panturrilha",L,/panturrilh|gemeos|calf/,line("M6 50H56M15 50V32M10 34H23M42 49V22M28 25H54M32 26V18H26M48 25L52 13"),pad("M10 31H21M32 28H40"),...wheel(49,24,7),line("M33 46H41",5,steel)),
 a("gluteo","Elevação pélvica",L,/glute|pelvic|hip thrust/,line("M7 50H57M14 50L20 23M23 22L28 37H46L55 24M40 50L47 36"),pad("M13 30L20 19M26 35H36"),...wheel(37,28,8),line("M47 31L56 23",5)),
 a("smith","Smith",L,/smith|guiad[oa]|multipower/,line("M7 50H19M45 50H57M11 49V9H53V49"),rod("M18 12V50M46 12V50",3),line("M6 28H58M14 14H50"),pad("M10 22V34M54 22V34"),line("M18 24V32M46 24V32",4)),
 a("rack","Rack de agachamento",L,/rack|gaiola|agach|squat/,line("M7 50H24M40 50H57M16 50V9H48V50M16 15H48M7 27H57M22 24V29H16M42 24V29H48"),pad("M10 21V33M54 21V33"),rod("M21 47V35M43 47V35",3)),
 a("inclinado","Supino inclinado",B,/supino incl|banco incl|banco regul|incline bench/,line("M8 50H55M14 50V34M48 50V13M48 20H39M21 48L33 31L42 50"),pad("M10 37H22M23 34L38 15"),...wheel(48,16,7)),
 a("supino","Supino reto",B,/supino|bench press/,...bar,line("M16 22V50M48 22V50M9 50H21M43 50H55M32 50V34M25 50H39"),pad("M20 34H44"),rod("M22 24L30 30M42 24L34 30")),
 a("banco","Banco reto",B,/banco|bench/,line("M8 50H20M44 50H56M14 49L19 29M50 49L45 29M17 37H47M32 37V29"),pad("M9 26H55",8),line("M10 31H54",2)),
 a("scott","Rosca Scott",B,/scott|preacher|rosca|biceps/,line("M6 50H57M15 49V37M29 50L35 26M49 50L53 31M43 37L52 34M30 15L44 27"),pad("M8 36H22M25 21L40 32"),...wheel(43,18,7)),
 a("peck","Peck deck",B,/peck|pec deck|crucifixo|voador|fly/,line("M19 50H45M32 49V34M25 26V9H39V26M13 35V15L28 9M51 35V15L36 9"),pad("M22 34H42M13 23V34M51 23V34"),line("M29 16H35V28H29Z",2,ink,steel)),
 a("peito","Chest press",B,/chest|peitoral|press peito/,...tower,...seat,line("M18 12L45 15L52 30M38 23L52 30M42 50H56M52 30V50"),pad("M39 19V25",5)),
 a("ombros","Desenvolvimento",D,/desenvolvimento|ombro|shoulder|deltoid/,line("M20 50H44M32 49V35M26 27V15H38V27M8 24L13 12H23M56 24L51 12H41M13 22L28 30M51 22L36 30"),pad("M22 34H42M17 12H23M41 12H47",5),plate(9,24,4),plate(55,24,4)),
 a("cross","Crossover",D,/cross|dupla polia|torre dupla/,line("M6 50H20M44 50H58M9 49V11H55V49M19 49V16H45V49M9 20L27 32M55 20L37 32"),pad("M25 35L29 29M35 29L39 35",4),rod("M14 22V43M50 22V43",4),line("M12 33H16M12 39H16M48 33H52M48 39H52",3)),
 a("remada","Remada baixa",D,/remada|row machine/,...tower,line("M20 50H56M29 49L26 34M27 35L35 44M44 48V37M19 28L36 26"),pad("M38 36H53M36 22V30",5),rod("M24 34L30 44",4)),
 a("puxada","Puxada alta",D,/pux|pulley|pulldown|graviton/,...tower,line("M15 10H41V18M27 23L34 18H47L55 23M39 49V36M30 50H48M21 28H34"),pad("M30 35H48M29 28H34",5),plate(41,10,3,steel)),
 a("polia","Polia",D,/polia|triceps|cabo|cable/,...tower,line("M16 11H40L45 23M36 28L45 23L54 28M9 50H51M21 42L32 50"),pad("M34 29L40 26M50 26L56 29",4),plate(39,11,4,steel)),
 a("barra-fixa","Barra fixa",D,/barra fixa|pull.?up|paralela/,line("M7 50H21M43 50H57M13 50V13H51V50M7 17L16 10H48L57 17M13 30H24M51 30H40"),pad("M17 10H25M39 10H47",5)),
 a("abdominal","Abdominal",F,/abdominal|abdominais|abdomen/,line("M7 50H56M11 49L19 21M19 20L47 50M13 42H36M19 22V12H32"),pad("M22 22L46 43"),plate(13,23,5,red),plate(30,12,4,steel)),
 a("halter","Halteres",F,/halter|dumbbell/,line("M8 49H56M16 49L22 18M48 49L42 18M12 23H52M8 39H56"),pad("M20 17V24M44 17V24M16 33V40M48 33V40",6),line("M25 14V26M39 14V26M22 31V42M42 31V42",4)),
 a("anilha","Anilhas e barras",F,/anilha|barra|peso livre|barbell/,line("M5 30H59",5),line("M13 18V42M51 18V42",6),pad("M21 12V48M43 12V48",8),rod("M27 30H37",2)),
 a("kettlebell","Kettlebell",F,/kettle|kettel/,line("M22 30Q6 9 32 9Q58 9 42 30",6),line("M22 24H42Q58 36 44 50H20Q6 36 22 24Z",3,ink,red),line("M22 36Q22 32 27 31",3,"white")),
 a("colchonete","Colchonete",F,/mat\b|yoga|colchonete|tapete|alongamento/,line("M7 40L33 15H56L35 42Z",3,ink,light),line("M8 34L30 34L31 49H8Z",2,ink,red),...wheel(31,41,8),rod("M24 29L43 29M29 24H46",2)),
 a("estacao","Estação multiuso",F,/multi|estacao/,...tower,line("M16 10H44V18M20 25L38 12L55 22M32 48V36M23 50H55M46 50L51 34L39 18"),pad("M25 34H40M25 30L21 18"),plate(49,37,5,red))
];
// Precedência para nomes compostos, por exemplo “mesa flexora” e “banco Scott”.
const specific=["scott","peck","barra-fixa","kettlebell","remada","flexora-mesa","leg-horizontal","inclinado","spinning","reclinada"];
const priority=(id:string)=>specific.includes(id)?specific.indexOf(id):100;
const ordered=[...apparatus].sort((x,y)=>priority(x.id)-priority(y.id));
export type Equipment={name:string;icon?:string|null};
export const findIcon=(m:Equipment)=>apparatus.find(a=>a.id===m.icon)??ordered.find(x=>x.match.test(m.name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()))??apparatus[apparatus.length-1];
export function symbol(m:Equipment){
 const paths=findIcon(m).parts.map(({d,width,stroke,fill})=>'<path d="'+d+'" stroke="'+stroke+'" fill="'+fill+'" stroke-width="'+width+'"/>').join("");
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="128" height="128" stroke-linecap="round" stroke-linejoin="round">'+paths+'</svg>';
}
export const glyphUrl=(m:Equipment)=>"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(symbol(m));
