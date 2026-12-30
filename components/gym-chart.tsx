"use client";
import { useState, useId } from "react";
import { Activity, ChartNoAxesCombined, ChevronDown } from "lucide-react";
import { assessmentRows, assessmentValue, difference } from "@/lib/assessment";
import { fmt, prettyDate, shift, dims, foldSites, type Assessment } from "@/lib/gym";
export function PhysicalChart({ list }: { list: Assessment[] }) {
  const gradient="body"+useId().replace(/[^a-z0-9]/gi,"");
  const [key, setKey] = useState<string>("weight"),
    [span, setSpan] = useState(90),
    [highlight, setHighlight] = useState<string | null>(null);
  const last = list.at(-1);
  const custom = new Map(list.flatMap(a=>(a.customMeasures??[]).map(m=>[m.id,m.label] as const)));
  const options = [
    {key:"weight",label:"Peso corporal",unit:"kg",get:(a:Assessment)=>a.weight},
    {key:"muscle",label:"Massa muscular",unit:"kg",get:(a:Assessment)=>a.muscle},
    {key:"fat",label:"Gordura corporal",unit:"%",get:(a:Assessment)=>a.fat},
    {key:"height",label:"Altura",unit:"cm",get:(a:Assessment)=>a.height},
    ...dims.map(([k,label])=>({key:k,label,unit:"cm",get:(a:Assessment)=>a.measures[k]})),
    ...Array.from(custom,([k,label])=>({key:k,label,unit:"cm",get:(a:Assessment)=>a.customMeasures?.find(m=>m.id===k)?.value})),
    ...foldSites.filter(([k])=>list.some(a=>a.folds?.[k]!=null)).map(([k,label])=>({key:"fold-"+k,label:"Dobra "+label,unit:"mm",get:(a:Assessment)=>a.folds?.[k]})),
  ];
  const indicator = options.find(o=>o.key===key) ?? options[0];
  const name = indicator.label, unit = indicator.unit;
  const data = list.filter(a=>indicator.get(a)!=null && (!span || a.date>=shift(last?.date||a.date,1-span)));
  const w = 610,
    h = 160,
    left = 42,
    right = 20,
    top = 17,
    bottom = 28,
    nums = data.map((a) => indicator.get(a) as number),
    spanV = Math.max(1, Math.max(...nums) - Math.min(...nums)),
    step = Math.max(0.5, Math.ceil((spanV / 3) * 2) / 2);
  const low = Math.floor((Math.min(...nums) - step * 0.15) / step) * step,
    high =
      low + Math.max(3, Math.ceil((Math.max(...nums) - low) / step)) * step;
  const t0 = Date.parse(data[0]?.date || "2000-01-01"),
    t1 = Date.parse(data.at(-1)?.date || "2000-01-02");
  const points = data.map((a, i) => ({
    a,
    x:
      data.length === 1
        ? (w + left - right) / 2
        : left +
          ((Date.parse(a.date) - t0) / (t1 - t0 || 1)) * (w - left - right),
    y: top + ((high - nums[i]) / (high - low)) * (h - top - bottom),
  }));
  const path = points
    .map((p, i) => (i ? "L" : "M") + p.x.toFixed(2) + "," + p.y.toFixed(2))
    .join(" ");
  const selected = points.find((p) => p.a.id === highlight) || points.at(-1);
  return (
    <section className="card chartcard">
      <div className="cardhead">
        <h2>Evolução corporal</h2>
        <select
          aria-label="Período do gráfico"
          value={span}
          onChange={(e) => setSpan(+e.target.value)}
        >
          <option value={30}>30 dias</option>
          <option value={90}>90 dias</option>
          <option value={0}>Todo o período</option>
        </select>
      </div>
      <div className="segments">
        {(["weight", "muscle", "fat"] as const).map((k, i) => (
          <button
            key={k}
            className={key === k ? "active" : ""}
            aria-pressed={key === k}
            onClick={() => {
              setKey(k);
              setHighlight(null);
            }}
          >
            {["Peso", "Músculo", "Gordura"][i]}
          </button>
        ))}
      </div>
      <label className="chart-indicator">Indicador<select aria-label="Indicador de evolução" value={indicator.key} onChange={e=>{setKey(e.target.value);setHighlight(null)}}>{options.map(o=><option key={o.key} value={o.key}>{o.label} ({o.unit})</option>)}</select></label>
      {selected ? (
        <>
          <div className="chartlegend">
            <span className="linekey" />
            {name} ({unit})
            <strong>
              {fmt(indicator.get(selected.a))} {unit}
            </strong>
            <small>{prettyDate(selected.a.date)}</small>
          </div>
          <svg
            className="plot"
            viewBox={"0 0 " + w + " " + h}
            role="img"
            aria-label={"Evolução de " + name}
          >
            <defs>
              <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#e7253e" stopOpacity=".3" />
                <stop offset="1" stopColor="#e7253e" stopOpacity=".02" />
              </linearGradient>
            </defs>
            {[0, 1, 2, 3].map((i) => {
              let y = top + (i * (h - top - bottom)) / 3;
              return (
                <g key={i}>
                  <line
                    x1={left}
                    x2={w - right}
                    y1={y}
                    y2={y}
                    stroke="#e0e6ef"
                    strokeDasharray="3 4"
                  />
                  <text x={left - 10} y={y + 4} textAnchor="end">
                    {Number(
                      (high - ((high - low) * i) / 3).toFixed(1),
                    ).toLocaleString("pt-BR")}
                  </text>
                </g>
              );
            })}
            <path
              d={
                path +
                " L" +
                points.at(-1)!.x +
                "," +
                (h - bottom) +
                " L" +
                points[0].x +
                "," +
                (h - bottom) +
                " Z"
              }
              fill={"url(#"+gradient+")"}
            />
            <path
              d={path}
              fill="none"
              stroke="#ce1733"
              strokeWidth="3.4"
              strokeLinejoin="round"
            />
            {points.map((p, i) => (
              <g
                key={p.a.id}
                tabIndex={0}
                role="button"
                aria-label={
                  prettyDate(p.a.date) + ": " + fmt(indicator.get(p.a)) + " " + unit
                }
                onFocus={() => setHighlight(p.a.id)}
                onMouseEnter={() => setHighlight(p.a.id)}
                onClick={() => setHighlight(p.a.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter"||e.key===" ") {e.preventDefault();setHighlight(p.a.id)}
                }}
              >
                {p===selected&&<g pointerEvents="none"><line x1={p.x} x2={p.x} y1={p.y} y2={h-bottom} stroke="#d91a37" strokeDasharray="4 5" opacity=".55"/><circle cx={p.x} cy={p.y} r="10" fill="#e6294426"/></g>}
                <circle cx={p.x} cy={p.y} r="12" fill="transparent" />
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={p === selected ? 4.6 : 3}
                  stroke="#ce1733"
                  strokeWidth="2"
                  fill="white"
                />
                {(i === 0 ||
                  i === points.length - 1 ||
                  (i % Math.max(1, Math.ceil(points.length / 6)) === 0 &&
                    i < points.length - 1 &&
                    points[i + 1].x - p.x > 32)) && (
                  <text x={p.x} y={h - 5} textAnchor="middle">
                    {p.a.date.slice(8) + "/" + p.a.date.slice(5, 7)}
                  </text>
                )}
              </g>
            ))}
          </svg>
        </>
      ) : (
        <div className="empty">
          <Activity />
          Registre uma avaliação com este indicador.
        </div>
      )}
    </section>
  );
}
export function Comparison({ list }: { list: Assessment[] }) {
  const [from, setFrom] = useState(list[0]?.id || ""),
    [to, setTo] = useState(list.at(-1)?.id || "");
  const a = list.find((x) => x.id === from) || list[0],
    b = list.find((x) => x.id === to) || list.at(-1);
  if (!a || !b) return null;
  const { physical, measures, folds } = assessmentRows(b, a);
  const rows = [...physical, ...measures, ...folds];
  return (
    <section className="card">
      <div className="cardhead">
        <h2>Comparar avaliações</h2>
        <ChartNoAxesCombined size={20} />
      </div>
      <div className="comparepick">
        {[
          [a.id, setFrom, "Avaliação inicial"],
          [b.id, setTo, "Avaliação final"] as const,
        ].map((v, i) => (
          <label key={i}>
            {String(v[2])}
            <select
              value={String(v[0])}
              onChange={(e) => (v[1] as (s: string) => void)(e.target.value)}
            >
              {list.map((x) => (
                <option key={x.id} value={x.id}>
                  {prettyDate(x.date, true)}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>Indicador</th>
              <th>Inicial</th>
              <th>Final</th>
              <th>Variação</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <td>{r.label}</td>
                <td>{assessmentValue(r.previous, r.unit)}</td>
                <td>{assessmentValue(r.current, r.unit)}</td>
                <td>{difference(r.current, r.previous, r.unit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
