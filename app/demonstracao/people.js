// Fixtures locais. Nenhum identificador aqui corresponde a uma conta de acesso.
export const teachers = [
 {id:"t1", name:"Marina Lopes", specialty:"Adaptação e técnica", shift:"06h – 12h", about:"Acompanha os primeiros treinos e revisa com cada aluno a regulagem dos aparelhos.", face:10},
 {id:"t2", name:"Rafael Nunes", specialty:"Força e hipertrofia", shift:"12h – 18h", about:"Revisa o registro das séries e planeja o próximo ciclo de força com a turma.", face:11},
 {id:"t3", name:"Bianca Costa", specialty:"Condicionamento e mobilidade", shift:"17h – 22h", about:"Organiza a volta à rotina, as reavaliações e as alternativas para os aparelhos em manutenção.", face:12}
];
const catalog = {
 press45:[4,"Leg press 45°"],bench:[5,"Supino reto com barra"],pull:[6,"Puxada frontal"],row:[7,"Remada sentada"],
 extension:[8,"Cadeira extensora"],goblet:[9,"Agachamento com halter"],lateral:[9,"Elevação lateral"],
 shoulder:[10,"Desenvolvimento com halteres"],triceps:[11,"Tríceps na polia"]
};
// Cada série da ficha traz movimento, carga, número de séries e repetições.
// Medidas em ordem cronológica: dias atrás, peso, cintura e braço.
export const students = [
 {name:"Ana Ribeiro",teacher:"t1",age:29,level:"Júnior",goal:"Fortalecer as pernas",plan:"Trimestral",due:36,
  caseName:"Pedido de ajuda",note:"Ana parou após a primeira série no leg press. Abra o Live para atender ao chamado e conferir a regulagem do banco.",section:"Live",action:"Atender no Live",
  event:"Revisão de técnica",when:0,hour:"08:00",height:165,measure:[[72,68.5,82,28],[35,67.3,80,28.5],[4,66.8,79,29]],ago:2,freq:3,points:485,
  title:"A · Força de pernas",moves:[["press45",65,3,12],["goblet",10,3,10],["row",20,3,12]],active:true,round:1,ticket:"help"},
 {name:"Bruno Almeida",teacher:"t2",age:34,level:"Experiente",goal:"Progredir no supino",plan:"Semestral",due:92,
  caseName:"Em treino",note:"Bruno registrou duas séries no supino. Confira o histórico, registre a próxima série e responda ao pedido de revezamento de Carla.",section:"Live",action:"Continuar séries",
  event:"Revisão de carga",when:0,hour:"14:30",height:181,measure:[[88,79.2,84,34],[46,80.1,84,35],[9,81.4,83,36]],ago:1,freq:4,points:820,alias:"Bru A.",
  title:"B · Peito e tríceps",moves:[["bench",50,4,8],["triceps",20,3,12],["lateral",7,3,10]],active:true,round:2},
 {name:"Carla Mendes",teacher:"t1",age:26,level:"Júnior",goal:"Ganhar resistência muscular",plan:"Mensal",due:14,
  caseName:"Revezamento",note:"Carla pediu para revezar o supino com Bruno. Aceite o pedido pelo Live ou veja a opção de começar pela polia no Treino.",section:"Live",action:"Ver revezamento",
  event:"Acompanhamento de séries",when:1,hour:"09:20",height:162,measure:[[62,56,72,25],[32,56.4,71.5,25.5],[7,57,71,26]],ago:2,freq:3,points:360,
  title:"B · Membros superiores",moves:[["bench",16,3,12],["triceps",10,3,12],["shoulder",4,3,10]],active:true,ticket:"share"},
 {name:"Diego Martins",teacher:"t1",age:21,level:"Iniciante",goal:"Aprender a usar os aparelhos",plan:"Mensal",due:30,
  caseName:"Primeiro treino",note:"A avaliação inicial está pronta. Apresente a ficha ao Diego, abra a demonstração de movimento e salve a primeira série.",section:"Treino",action:"Conhecer a ficha",
  event:"Integração na academia",when:0,hour:"10:00",height:175,measure:[[0,69,78,29]],ago:0,freq:0,points:0,
  title:"A · Adaptação",moves:[["pull",12,2,10],["row",10,2,10],["goblet",4,2,8]]},
 {name:"Elisa Carvalho",teacher:"t2",age:38,level:"Master",goal:"Acompanhar recordes de força",plan:"VIP anual",due:186,
  caseName:"Recorde pessoal",note:"Elisa finalizou a ficha e registrou 90 kg no leg press. Veja a evolução da carga, os pontos e o apelido autorizado para a TV.",section:"Missões",action:"Ver conquistas",
  event:"Planejamento do ciclo",when:2,hour:"16:10",height:170,measure:[[81,68.1,76,30],[42,68.4,75,31],[5,68.9,74,31.5]],ago:2,freq:5,points:1290,alias:"Eli C.",
  title:"C · Força total",moves:[["press45",90,4,8],["row",35,4,10],["shoulder",9,3,10]],finished:true},
 {name:"Felipe Rocha",teacher:"t3",age:43,level:"Experiente",goal:"Manter a frequência semanal",plan:"Trimestral",due:2,
  caseName:"Renovação próxima",note:"O plano vence em dois dias. Simule a renovação por mais um trimestre e confira a nova data na ficha.",section:"renew",action:"Simular renovação",
  event:"Conversa sobre renovação",when:1,hour:"18:40",height:178,measure:[[77,90.3,98,35],[40,89.5,96,35],[6,88.7,95,35.5]],ago:3,freq:3,points:630,alias:"Fê Rocha",
  title:"A · Condicionamento",moves:[["row",30,3,12],["goblet",14,3,12],["pull",32,3,10]]},
 {name:"Gabriela Lima",teacher:"t3",age:32,level:"Júnior",goal:"Retomar a rotina de treinos",plan:"Semestral",due:57,
  caseName:"Retorno após pausa",note:"Gabriela está há 16 dias sem treinar. O retorno já está agendado. Revise com ela a ficha de readaptação.",section:"Treino",action:"Revisar ficha",
  event:"Retorno acompanhado",when:2,hour:"19:00",height:169,measure:[[84,73,85,28],[53,72.2,83,28.5],[18,71.8,83,29]],ago:16,freq:2,points:275,
  title:"A · Readaptação",moves:[["goblet",6,2,10],["row",15,2,12],["lateral",3,2,10]]},
 {name:"Henrique Dias",teacher:"t2",age:25,level:"Experiente",goal:"Ganhar massa muscular",plan:"VIP anual",due:221,
  caseName:"Reavaliação",note:"A última avaliação foi há 45 dias. Compare as medidas e registre uma nova avaliação para atualizar o histórico.",section:"measure",action:"Registrar avaliação",
  event:"Reavaliação física",when:0,hour:"15:00",height:184,measure:[[105,75.4,80,32],[75,76.2,80.5,33],[45,77.4,81,34]],ago:1,freq:4,points:910,alias:"HDias",
  title:"C · Costas e ombros",moves:[["pull",45,4,8],["row",40,4,10],["shoulder",12,3,10]]},
 {name:"Isabela Teixeira",teacher:"t3",age:36,level:"Iniciante",goal:"Desenvolver força e coordenação",plan:"Mensal",due:23,
  caseName:"Aparelho em revisão",note:"A extensora está em manutenção. Confira o exercício alternativo indicado na ficha ou consulte a ordem de serviço em Revisões.",section:"Treino",action:"Ver alternativa",
  event:"Orientação de movimento",when:0,hour:"18:20",height:160,measure:[[35,62.8,77,26],[7,62.1,76,26.5]],ago:3,freq:2,points:140,
  title:"B · Circuito adaptado",moves:[["extension",12,2,12],["goblet",5,2,10],["row",12,2,10]]},
 {name:"João Batista",teacher:"t1",age:51,level:"Iniciante",goal:"Voltar a treinar duas vezes por semana",plan:"Mensal",due:-4,
  caseName:"Plano vencido",note:"A mensalidade venceu há quatro dias. Simule a reativação do plano para liberar o início do treino.",section:"renew",action:"Reativar plano",
  event:"Revisão do plano",when:1,hour:"07:30",height:173,measure:[[56,84.3,96,32],[25,83,95,32]],ago:7,freq:2,points:175,
  title:"A · Retomada",moves:[["row",14,2,12],["pull",16,2,10],["lateral",3,2,10]]}
].map((p,index)=>({...p,id:"a"+(index+1),face:index,profile:[0,2,4,6,8].includes(index)?"feminine":"masculine",
 email:p.name.toLowerCase().replaceAll(" ",".").normalize("NFD").replace(/[\u0300-\u036f]/g,"")+"@example.invalid"}));

export function makeDay(p,day,shift){
 const planId="demo-"+p.id;
 const exercises=p.moves.map(([movementId,kg,sets,reps],i)=>{
  const [machine,name]=catalog[movementId];
  return {id:planId+"-"+i,name,machineId:"m"+machine,movementId,kg,sets,reps:String(reps),rest:sets===4?90:60,alternativeId:i===0?planId+"-1":undefined};
 });
 const training={id:planId,name:p.title,exercises};
 const session={kind:"session",planId,date:day,items:exercises.map((e,i)=>{
  const sets=p.finished?e.sets:i===0?p.round||0:0;
  return {...e,sets,rounds:Array.from({length:sets},()=>({kg:e.kg,reps:e.reps})),done:!!p.finished};
 })};
 const history=[];
 for(let j=0;p.freq&&j<6*p.freq;j++){
  const offset=p.ago+Math.floor(j*7/p.freq);
  if(offset>p.measure[0][0])break;
  history.push({kind:"session",date:shift(day,-offset),planId,items:exercises.map(e=>({...e,done:true,kg:Math.max(1,e.kg-Math.ceil((j+1)/8)*(e.kg>=30?5:1))}))});
 }
 const measurements=p.measure.map(([ago,kg,waist,arm])=>({date:shift(day,-ago),kg,waist,arm}));
 const requests=p.ticket?[{id:p.id+"-request",machine:exercises[0].machineId,name:exercises[0].name,area:p.ticket==="help"?"Musculação":"Pesos livres",
   kind:p.ticket,created:new Date().toISOString(),state:"pending",partner:p.ticket==="share"?"a2":undefined}]:[];
 return {...p,training,session,history,measurements,requests,started:!!(p.active||p.finished),occupied:p.ticket==="share",
   fits:p.ticket==="help"?[{machine:"m4",seat:"3",height:"",backrest:"2"}]:[],rest:null,
   consent:!!p.alias,alias:p.alias||"",expires:shift(day,p.due),appointment:shift(day,p.when),resolved:""};
}
