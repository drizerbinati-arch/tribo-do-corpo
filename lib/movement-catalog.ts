// As variantes são deliberadamente explícitas. Nunca selecione por palavra parcial.
function define<K extends string>(
  id:K, label:string, area:string, variant:string, aliases:string[],
  setup:string, action:string, back:string, attention:string,
) {
  return {id,label,area,variant,aliases,setup,action,back,attention};
}

export const movements=[
  define("press45","Leg press 45°","Pernas","Trenó inclinado",
    ["Leg press","Leg press 45","Leg press 45 graus","Leg press inclinado","Leg press 45º"],
    "Apoie a pelve e as costas no encosto. Mantenha toda a sola dos pés na plataforma.",
    "Empurre o trenó pelo trilho. Conduza os joelhos na direção dos pés.",
    "Controle a descida e pare antes de perder o apoio da pelve ou dos calcanhares.",
    "Evite travar os joelhos no alto ou deixar a lombar arredondar na descida."),
  define("horizontal","Leg press horizontal","Pernas","Plataforma horizontal",
    ["Leg press sentado","Leg press horizontal sentado","Leg press reto"],
    "Ajuste a distância do banco com o professor. Apoie o quadril, as costas e os pés.",
    "Empurre a plataforma sem tirar o quadril do assento.",
    "Dobre os joelhos aos poucos e mantenha a sola apoiada.",
    "Mantenha os joelhos na linha dos pés e evite travá-los."),
  define("extension","Cadeira extensora","Quadríceps","Extensão de joelhos",
    ["Extensão de joelhos","Extensão de joelho","Extensora","Leg extension"],
    "Alinhe o joelho ao eixo da máquina. Deixe o rolo na frente da canela, acima do tornozelo.",
    "Estenda os joelhos com controle, mantendo as coxas e o quadril apoiados.",
    "Flexione devagar e acompanhe a descida do rolo.",
    "Se o quadril sair do banco ou o rolo pressionar o pé, interrompa e ajuste com o professor."),
  define("seatedCurl","Cadeira flexora","Posteriores da coxa","Flexão sentada",
    ["Flexora sentada","Flexão de joelhos sentado","Flexão de joelhos sentada","Seated leg curl"],
    "Alinhe o joelho ao pivô. Ajuste o apoio das coxas e o rolo atrás das pernas, acima dos calcanhares.",
    "Flexione os joelhos, trazendo o rolo para baixo do banco.",
    "Deixe as pernas voltarem aos poucos sem perder o contato com o rolo.",
    "Sustente as costas no encosto. Evite levantar o quadril."),
  define("lyingCurl","Mesa flexora","Posteriores da coxa","Flexão deitada",
    ["Flexora deitada","Leg curl deitado","Flexão de joelhos deitado","Flexão de joelhos deitada"],
    "Deite de bruços com os joelhos alinhados ao pivô. Ajuste o rolo atrás das pernas, acima dos calcanhares.",
    "Dobre os joelhos sem levantar a pelve. Segure as alças de apoio.",
    "Desça o rolo com controle, mantendo o tronco apoiado.",
    "Evite arquear a lombar para aumentar a amplitude."),
  define("abductor","Cadeira abdutora","Glúteos","Abertura das coxas",
    ["Abdutora","Abdução de quadril na máquina","Abdução na máquina"],
    "Apoie a coluna e a pelve. Posicione os apoios do lado de fora das coxas e os pés nas bases.",
    "Afaste as coxas de forma simétrica, acompanhando as alavancas.",
    "Reaproxime as coxas devagar, sem soltar a carga.",
    "Evite inclinar ou girar o tronco para abrir mais."),
  define("adductor","Cadeira adutora","Adutores","Fechamento das coxas",
    ["Adutora","Adução de quadril na máquina","Adução na máquina"],
    "Ajuste uma abertura confortável com o professor. Deixe os apoios na parte interna das coxas.",
    "Aproxime as coxas mantendo o quadril centralizado.",
    "Abra devagar, só até a amplitude ajustada.",
    "Evite forçar a abertura ou deixar os apoios baterem."),
  define("chest","Supino na máquina","Peitoral","Pressão sentada",
    ["Supino máquina","Supino articulado","Chest press","Supino sentado na máquina"],
    "Regule o assento para que as alças fiquem na altura do peito. Apoie os pés e as costas.",
    "Empurre as alças à frente, mantendo os punhos alinhados aos antebraços.",
    "Traga as alças de volta sem deixar os ombros avançarem.",
    "Evite elevar os ombros ou levar os cotovelos além da amplitude orientada."),
  define("pull","Puxada frontal","Costas","Polia alta com barra",
    ["Puxada alta frontal","Puxada na frente","Puxada frente","Puxada frontal na polia","Pulley frente","Puxador frente"],
    "Ajuste o rolo sobre as coxas. Mantenha os pés no chão e o tronco firme, levemente inclinado para trás.",
    "Conduza os cotovelos para baixo e aproxime a barra da parte alta do peito, à frente do rosto.",
    "Estenda os braços com controle, mantendo o mesmo apoio no banco.",
    "Evite levar a barra à nuca ou balançar o tronco para puxar."),
  define("row","Remada sentada","Costas","Remada baixa na polia",
    ["Remada baixa","Remada baixa no cabo","Remada baixa na polia","Remada baixa com triângulo","Remada baixa triângulo"],
    "Apoie os pés nas bases. Mantenha os joelhos levemente flexionados e a coluna estável.",
    "Leve a pega ao abdômen, aproximando os cotovelos das costelas.",
    "Estenda os braços devagar sem deixar o cabo puxar o tronco.",
    "Evite usar o balanço da lombar ou encolher os ombros."),
  define("overhead","Desenvolvimento na máquina","Ombros","Pressão vertical guiada",
    ["Desenvolvimento máquina","Desenvolvimento articulado","Desenvolvimento de ombros na máquina","Shoulder press máquina"],
    "Ajuste as alças próximas à altura dos ombros. Apoie os pés e o tronco no banco.",
    "Empurre acima da cabeça, com os cotovelos ligeiramente à frente e os punhos firmes.",
    "Acompanhe a descida das alças até a posição ajustada.",
    "Evite arquear a lombar ou travar os cotovelos no alto."),
  define("triceps","Tríceps na polia","Tríceps","Polia alta com barra",
    ["Tríceps polia","Tríceps pulley","Tríceps na polia alta","Tríceps barra reta","Tríceps na polia com barra"],
    "Fique de frente para a polia, com uma base firme e os cotovelos próximos ao tronco.",
    "Estenda os cotovelos, conduzindo a barra em direção às coxas.",
    "Dobre os cotovelos devagar e mantenha os braços junto ao corpo.",
    "Evite projetar os ombros para a frente ou usar o peso do tronco."),
  define("bench","Supino reto com barra","Peitoral","Banco plano",
    ["Supino reto","Supino com barra","Supino reto barra"],
    "Com apoio do professor, posicione a barra sobre os ombros. Mantenha cabeça, costas e quadril apoiados e os pés firmes.",
    "Desça a barra em direção ao peito, mantendo os punhos alinhados sobre os cotovelos.",
    "Empurre a barra para cima e um pouco para trás, sem perder os apoios.",
    "Use travas e suporte de segurança adequados. Não quique a barra no peito."),
  define("shoulder","Desenvolvimento com halteres","Ombros","Halteres no banco",
    ["Desenvolvimento","Desenvolvimento sentado","Desenvolvimento sentado com halteres"],
    "Sente com as costas apoiadas e os halteres próximos aos ombros. Deixe os pés firmes.",
    "Eleve os halteres de modo simétrico, alinhando os punhos sobre os cotovelos.",
    "Baixe os halteres aos poucos, mantendo os cotovelos ligeiramente à frente.",
    "Evite arquear a lombar ou bater os halteres no alto."),
  define("curl","Rosca direta com barra","Bíceps","Barra livre",
    ["Rosca direta","Rosca direta barra"],
    "Segure a barra com as palmas para cima e os braços próximos ao tronco.",
    "Flexione os cotovelos e eleve a barra em arco, com os punhos alinhados.",
    "Estenda os cotovelos lentamente, mantendo o tronco estável.",
    "Evite deslocar os cotovelos para a frente ou usar o quadril para ganhar impulso."),
  define("lateral","Elevação lateral","Ombros","Halteres em pé",
    ["Elevação lateral com halteres","Elevação lateral em pé"],
    "Firme os pés e deixe os cotovelos levemente flexionados. Mantenha os punhos alinhados.",
    "Abra os braços um pouco à frente do corpo, até a altura orientada.",
    "Retorne pelo mesmo arco, sem deixar o peso cair.",
    "Evite encolher os ombros ou balançar o tronco."),
  define("squat","Agachamento","Pernas e glúteos","Peso corporal",
    ["Agachamento livre sem peso","Agachamento sem carga","Agachamento sem peso"],
    "Distribua o peso nos pés inteiros. Escolha uma abertura confortável com o professor.",
    "Flexione quadris e joelhos juntos. Leve o quadril para trás e acompanhe os pés com os joelhos.",
    "Empurre o chão para voltar, estendendo quadris e joelhos juntos.",
    "Mantenha os calcanhares apoiados e a coluna estável."),
  define("goblet","Agachamento com halter","Pernas e glúteos","Um halter junto ao peito",
    ["Goblet squat","Agachamento goblet","Agachamento taça"],
    "Segure um halter junto ao peito com as duas mãos. Apoie os pés inteiros.",
    "Dobre quadris e joelhos, mantendo o peso próximo ao tronco.",
    "Empurre o chão de modo uniforme e volte em equilíbrio.",
    "Mantenha os joelhos acompanhando a direção dos pés e os calcanhares no chão."),
  define("dumbSquat","Agachamento com halteres","Pernas e glúteos","Dois halteres ao lado do corpo",
    ["Agachamento com dois halteres"],
    "Firme os pés e deixe os halteres ao lado do corpo, com os braços estendidos.",
    "Flexione os quadris e os joelhos, deixando os pesos descerem pelas laterais.",
    "Estenda os quadris e os joelhos com controle, sem embalar os halteres.",
    "Mantenha os calcanhares apoiados e os pesos afastados dos joelhos."),
  define("calf","Panturrilha em pé","Panturrilhas","Elevação com apoio",
    ["Elevação de panturrilha em pé","Elevação de calcanhares em pé"],
    "Apoie a parte da frente dos pés na base e use um suporte firme para o equilíbrio.",
    "Eleve os calcanhares sem tirar a frente dos pés da base.",
    "Baixe os calcanhares devagar, mantendo o alinhamento dos tornozelos.",
    "Evite saltar ou transferir o peso para a borda dos pés."),
  define("crunch","Abdominal no solo","Abdômen","Flexão curta do tronco",
    ["Abdominal curto","Abdominal crunch","Crunch no solo"],
    "Deite com os joelhos dobrados e os pés apoiados. Cruze os braços sobre o peito.",
    "Aproxime as costelas da pelve e eleve levemente as escápulas.",
    "Apoie as costas e a cabeça com controle.",
    "Evite puxar o pescoço ou transformar a flexão curta em uma subida completa.")
] as const;
export type Motion=(typeof movements)[number];
export type MotionId=Motion["id"];
const norm=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()
  .replace(/(\d)\s*[º°]/g,"$1").replace(/[-_–]+/g," ").trim().replace(/\s+/g," ");
const aliases=new Map<string,Motion>();
for(const m of movements)for(const name of [m.label,...m.aliases])aliases.set(norm(name),m);
// Nomes genéricos podem descrever mais de uma variação. Nomes específicos têm de concordar.
const variants:ReadonlyMap<string,readonly MotionId[]>=new Map<string,MotionId[]>([
  ["leg press",["press45","horizontal"]],
  ["desenvolvimento",["shoulder","overhead"]],
  ["desenvolvimento sentado",["shoulder","overhead"]],
  ["supino reto",["bench","chest"]],
  ["agachamento",["squat","goblet","dumbSquat"]],
]);
export function motionFor(name:string,station="",movementId?:string):Motion|undefined{
  const n=norm(name),equipment=norm(station);
  const named=aliases.get(n),manual=movementId?movements.find(m=>m.id===movementId):undefined;
  if(movementId&&!manual)return; // "off" ou referência desconhecida
  if(manual&&named&&manual!==named&&!variants.get(n)?.includes(manual.id))return;
  let choice=manual??named;
  if(!choice)return;
  const supported=variants.get(n);
  if(["press45","horizontal"].includes(choice.id)){
    if(/vertical|unilateral|90|hack/.test(equipment))return;
    const rail=/horizontal|sentado/.test(equipment)?"horizontal":/45|inclinad/.test(equipment)?"press45":undefined;
    if(rail){
      if(!manual&&n==="leg press")choice=movements.find(m=>m.id===rail)!;
      if(choice.id!==rail)return;
    }
  }
  if(!manual&&supported?.includes("overhead")&&equipment&&equipment!=="peso livre"){
    if(/^(desenvolvimento|shoulder press|desenvolvimento de ombros|desenvolvimento na maquina|desenvolvimento articulado)$/.test(equipment)){
      choice=aliases.get("desenvolvimento na maquina")!;
    }else if(!/halter/.test(equipment))return;
  }
  if(!manual&&n==="supino reto"&&/supino (articulado|maquina|na maquina)|chest press/.test(equipment)){
    choice=aliases.get("supino na maquina")!;
  }
  // Um nome local de estação continua livre. Em aparelhos identificados, recusar pares contraditórios.
  const at=aliases.get(equipment);
  if(at&&at!==choice&&!variants.get(equipment)?.includes(choice.id)){
    if(["press45","horizontal","extension","lyingCurl","seatedCurl","abductor","adductor","chest","overhead"].includes(at.id))return;
    if(!manual&&["bench","shoulder"].includes(at.id))return;
  }
  return choice;
}
