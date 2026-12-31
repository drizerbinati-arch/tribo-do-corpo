import type {Broadcast} from "./studio";
import type {Room, Station} from "./floor-plan";

export const refreshMs = 15_000;
export const staleMs = 45_000;
export type State = "free" | "busy" | "off";
export function status(m: Station, occupied: Set<string>): State {
  return m.status !== "Disponível" ? "off" : occupied.has(m.id) ? "busy" : "free";
}
export function chunks<T>(items: T[], size: number): T[][] {
  return Array.from({length: Math.ceil(items.length / size)}, (_, i) => items.slice(i*size,(i+1)*size));
}
export type Page = {room?: Room; rows: Station[]; offset: number};
export function pagesFor(d: Pick<Broadcast,"plan"|"stations">) {
  const stations = new Map(d.stations.map(m=>[m.id,m]));
  const pages: Page[] = [];
  for (const room of d.plan?.rooms ?? []) {
    const rows: Station[] = [];
    for (const part of room.items) {
      if (part.kind !== "machine" || !part.machine) continue;
      const machine = stations.get(part.machine);
      if (machine) {rows.push(machine); stations.delete(machine.id)}
    }
    chunks(rows,4).forEach((items,i)=>pages.push({room,rows:items,offset:i*4}));
  }
  // Distribua a lista para que o nono aparelho não ocupe uma página inteira.
  if(stations.size){
    const perPage=Math.ceil(stations.size/Math.ceil(stations.size/8));
    chunks([...stations.values()],perPage).forEach((rows,i)=>pages.push({rows,offset:i*perPage}));
  }
  return pages.length ? pages : [{rows:[],offset:0} as Page];
}
export function messages(d: Pick<Broadcast,"notice"|"promo">) {
  const items: {label:string; text:string}[] = [];
  for (const [label,value] of [["Comunicado",d.notice],["Na Tribo",d.promo]]) {
    const raw = Array.from(value.trim().replace(/\s+/g," "));
    while (raw.length) {
      let end = Math.min(raw.length,78);
      const space = raw.slice(0,end).lastIndexOf(" ");
      if (raw.length>end && space>42) end=space;
      items.push({label,text:raw.splice(0,end).join("").trim()});
      if(raw[0]===" ")raw.shift();
    }
  }
  return items.length ? items : [{label:"Tribo do Corpo",text:"Bom treino! Ao terminar, libere o aparelho pelo portal."}];
}
