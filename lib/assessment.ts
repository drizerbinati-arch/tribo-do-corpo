import { dims, foldSites, type Assessment } from "./gym";

export const composition = [
  ["weight", "Peso corporal", "kg", 600],
  ["muscle", "Massa muscular", "kg", 600],
  ["fat", "Gordura corporal", "%", 100],
  ["height", "Altura", "cm", 300],
] as const;
export type CompositionKey = (typeof composition)[number][0];
export type MeasurementKey = (typeof dims)[number][0];
export type NumericKey = CompositionKey | MeasurementKey;
export const digits = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
});
export function assessmentValue(
  value: number | null | undefined,
  unit: string,
) {
  return value == null ? "—" : digits.format(value) + " " + unit;
}
export function difference(
  current: number | null | undefined,
  previous: number | null | undefined,
  unit: string,
) {
  if (current == null || previous == null) return "—";
  const delta = Math.round((current - previous) * 100) / 100;
  return (
    (delta > 0 ? "+" : "") +
    assessmentValue(delta, unit === "%" ? "p.p." : unit)
  );
}
export function previousAssessment(
  list: Assessment[],
  studentId: string,
  date: string,
  exclude?: string,
) {
  return list.reduce<Assessment | undefined>(
    (best, item) =>
      item.studentId === studentId &&
      item.id !== exclude &&
      item.date < date &&
      (!best || item.date > best.date)
        ? item
        : best,
    undefined,
  );
}
export function derivedComposition(weight: number | null, fat: number | null) {
  if (
    weight === null ||
    fat === null ||
    !Number.isFinite(weight) ||
    !Number.isFinite(fat) ||
    weight <= 0 ||
    weight > 600 ||
    fat < 0 ||
    fat > 100
  )
    return { fatMass: null, leanMass: null };
  const fatMass = (weight * fat) / 100;
  return { fatMass, leanMass: weight - fatMass };
}
export type ResultRow = {
  label: string;
  unit: string;
  current: number | null | undefined;
  previous: number | null | undefined;
};
export function assessmentRows(current: Assessment, previous?: Assessment) {
  const now = derivedComposition(current.weight, current.fat);
  const prev = previous && derivedComposition(previous.weight, previous.fat);
  const physical: ResultRow[] = composition.map(([key, label, unit]) => ({
    label,
    unit,
    current: current[key],
    previous: previous?.[key],
  }));
  physical.push(
    {
      label: "Massa de gordura estimada",
      unit: "kg",
      current: now.fatMass,
      previous: prev?.fatMass,
    },
    {
      label: "Massa livre de gordura estimada",
      unit: "kg",
      current: now.leanMass,
      previous: prev?.leanMass,
    },
  );
  const measures: ResultRow[] = dims.map(([key, label]) => ({
    label,
    unit: "cm",
    current: current.measures[key],
    previous: previous?.measures[key],
  }));
  const custom = new Map((previous?.customMeasures ?? []).map(m => [m.id, m]));
  for (const m of current.customMeasures ?? []) custom.set(m.id, m);
  for (const m of custom.values()) {
    const reading = current.customMeasures?.find(x => x.id === m.id);
    const old = previous?.customMeasures?.find(x => x.id === m.id);
    measures.push({label: m.label, unit: "cm", current: reading?.value, previous: old?.value});
  }
  const folds: ResultRow[] = foldSites.filter(([k])=>current.foldSelection?.includes(k)||previous?.foldSelection?.includes(k)||current.folds?.[k]!=null||previous?.folds?.[k]!=null).map(([k,label])=>({label:"Dobra "+label.toLocaleLowerCase("pt-BR"),unit:"mm",current:current.folds?.[k],previous:previous?.folds?.[k]}));
  const asymmetry: ResultRow[] = ([["armL","armR","Braços"],["thighL","thighR","Coxas"],["calfL","calfR","Panturrilhas"]] as const).map(([l,r,label]) => {
    const delta = (a?: Assessment) => a?.measures[l]!=null && a.measures[r]!=null ? Math.abs(a.measures[l]! - a.measures[r]!) : null;
    return {label,unit:"cm",current:delta(current),previous:delta(previous)};
  });
  return { physical, measures, folds, asymmetry };
}
export function parseReading(raw: string): number | null {
  const text = raw.trim();
  if (!text) return null;
  return /^\d+(?:[.,]\d{1,2})?$/.test(text)
    ? Number(text.replace(",", "."))
    : NaN;
}
