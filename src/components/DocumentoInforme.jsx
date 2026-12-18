import { estructurar, estiloSeccion, INSTITUCION, PIE } from '../lib/formatoInforme'

function Bloque({ bloque, color }) {
  if (bloque.tipo === 'parrafo') return <p className="m-0">{bloque.texto}</p>
  return (
    <div className="flex gap-3 break-inside-avoid">
      {bloque.tipo === 'numero'
        ? <span className="shrink-0 w-6 h-6 rounded-full text-white text-xs font-bold flex items-center justify-center" style={{ background: color }}>{bloque.numero}</span>
        : <span className="shrink-0 w-1.5 h-1.5 mt-[9px] print:mt-[5px] rounded-full" style={{ background: color }} />}
      <p className="m-0">{bloque.texto}</p>
    </div>
  )
}

export default function DocumentoInforme({ texto }) {
  const doc = estructurar(texto)
  return (
    <article className="bg-white text-[#1c1b22] rounded-2xl border border-outline-variant/40 overflow-hidden print:overflow-visible print:border-0 print:rounded-none text-sm leading-relaxed print:text-[12px] print:leading-snug">
      <header className="bg-[#0b196d] text-white px-6 sm:px-8 py-6 print:py-4">
        <p className="m-0 text-[11px] font-bold uppercase tracking-wide opacity-80">{INSTITUCION}</p>
        <h2 className="font-display text-2xl font-bold m-0 mt-2 leading-tight">{doc.titulo}</h2>
        <p className="m-0 mt-1 flex flex-wrap gap-x-6 text-sm">
          {doc.meta.map(m => <span key={m.nombre}>{m.nombre}: <strong>{m.valor}</strong></span>)}
        </p>
      </header>
      <div className="h-1.5 bg-[linear-gradient(90deg,#ff7f11_0_25%,#f3a712_25%_50%,#bf1363_50%_75%,#16c172_75%)]" />
      <div className="px-6 sm:px-8 py-6 print:py-3 space-y-5 print:space-y-3">
        {doc.secciones.map((s, i) => {
          const estilo = estiloSeccion(s.titulo)
          return (
            <section key={i} className={estilo.destacada ? 'rounded-xl p-4 print:p-3 break-inside-avoid' : 'space-y-2 print:space-y-1'}
              style={estilo.destacada ? { background: estilo.fondo } : undefined}>
              {s.titulo && (
                <h3 className="flex items-center gap-2 text-base font-bold m-0 mb-2 print:mb-1 break-after-avoid" style={{ color: estilo.color }}>
                  <span className="material-symbols-outlined text-[18px] w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: estilo.fondo }} aria-hidden="true">{estilo.icono}</span>
                  {s.titulo}
                </h3>
              )}
              {s.bloques.map((b, j) => <Bloque key={j} bloque={b} color={estilo.color} />)}
            </section>
          )
        })}
      </div>
      <footer className="px-6 sm:px-8 py-3 border-t border-outline-variant/40 text-[11px] text-[#5f5e6b]">{PIE}</footer>
    </article>
  )
}
