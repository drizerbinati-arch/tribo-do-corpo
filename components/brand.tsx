export const academyName = "Tribo do Corpo Academia";
export function Brand({compact=false}:{compact?:boolean}) {
  return <span className={"brand"+(compact?" brand-compact":"")}>
    <img src="/tribo-do-corpo.webp" alt="Logotipo original Tribo do Corpo Academia" width={64} height={64}/>
    <span className="brand-wordmark"><strong>TRIBO DO CORPO</strong><small>ACADEMIA</small></span>
  </span>;
}
