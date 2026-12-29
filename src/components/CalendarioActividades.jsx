import { useMemo, useState } from 'react'
import { estadoDe, rangoActividad, isoDia, parseDia } from '../lib/agentes'

const DIAS_SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

const nombreMes = (d) => d.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })

export default function CalendarioActividades({ actividades, estados, onOpen }) {
  const hoyIso = isoDia(new Date())
  const [mesActual, setMesActual] = useState(() => {
    const h = new Date()
    return new Date(h.getFullYear(), h.getMonth(), 1)
  })

  const { celdas, porDia, sinFecha } = useMemo(() => {
    const inicioMes = new Date(mesActual.getFullYear(), mesActual.getMonth(), 1)
    const desplazamiento = (inicioMes.getDay() + 6) % 7 // lunes primero
    const celdas = Array.from({ length: 42 }, (_, i) => {
      const d = new Date(inicioMes.getFullYear(), inicioMes.getMonth(), 1 - desplazamiento + i)
      return { iso: isoDia(d), dia: d.getDate(), delMes: d.getMonth() === mesActual.getMonth() }
    })

    const porDia = new Map()
    const sinFecha = []
    for (const act of actividades) {
      const rango = rangoActividad(act)
      if (!rango) { sinFecha.push(act); continue }
      const dias = Math.min(Math.max(1, Math.round((parseDia(rango.fin) - parseDia(rango.inicio)) / 86400000) + 1), 400)
      let cursor = rango.inicio
      for (let i = 0; i < dias; i++) {
        if (!porDia.has(cursor)) porDia.set(cursor, [])
        porDia.get(cursor).push(act)
        const d = parseDia(cursor)
        d.setDate(d.getDate() + 1)
        cursor = isoDia(d)
      }
    }
    return { celdas, porDia, sinFecha }
  }, [actividades, mesActual])

  const moverMes = (delta) => {
    setMesActual(prev => new Date(prev.getFullYear(), prev.getMonth() + delta, 1))
  }

  const irAHoy = () => {
    const h = new Date()
    setMesActual(new Date(h.getFullYear(), h.getMonth(), 1))
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => moverMes(-1)}
            className="w-9 h-9 rounded-xl bg-surface-container-lowest border border-outline-variant/40 flex items-center justify-center text-on-surface-variant hover:bg-surface-container cursor-pointer"
            title="Mes anterior"
          >
            <span className="material-symbols-outlined text-[20px]">chevron_left</span>
          </button>
          <h3 className="text-title-md font-bold text-on-surface capitalize min-w-[180px] text-center">
            {nombreMes(mesActual)}
          </h3>
          <button
            type="button"
            onClick={() => moverMes(1)}
            className="w-9 h-9 rounded-xl bg-surface-container-lowest border border-outline-variant/40 flex items-center justify-center text-on-surface-variant hover:bg-surface-container cursor-pointer"
            title="Mes siguiente"
          >
            <span className="material-symbols-outlined text-[20px]">chevron_right</span>
          </button>
          <button
            type="button"
            onClick={irAHoy}
            className="ml-1 px-3 h-9 rounded-xl bg-surface-container-lowest border border-outline-variant/40 text-xs font-bold text-on-surface-variant hover:bg-surface-container cursor-pointer"
          >
            Hoy
          </button>
        </div>
        <span className="text-xs text-on-surface-variant">
          {actividades.length} actividades en vista
        </span>
      </div>

      <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 overflow-hidden">
        <div className="grid grid-cols-7 border-b border-outline-variant/30 bg-surface-container/30">
          {DIAS_SEMANA.map(d => (
            <div key={d} className="px-2 py-2 text-[11px] font-bold uppercase tracking-wider text-outline text-center">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {celdas.map(celda => {
            const acts = porDia.get(celda.iso) || []
            const esHoy = celda.iso === hoyIso
            const visibles = acts.slice(0, 3)
            return (
              <div
                key={celda.iso}
                className={`min-h-[104px] border-b border-r border-outline-variant/20 p-1.5 flex flex-col gap-1 ${
                  celda.delMes ? 'bg-surface-container-lowest' : 'bg-surface-container/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-xs font-bold w-6 h-6 flex items-center justify-center rounded-full ${
                      esHoy
                        ? 'bg-primary text-on-primary'
                        : celda.delMes
                          ? 'text-on-surface'
                          : 'text-outline'
                    }`}
                  >
                    {celda.dia}
                  </span>
                  {acts.length > 0 && (
                    <span className="text-[10px] font-semibold text-outline">{acts.length}</span>
                  )}
                </div>
                <div className="flex flex-col gap-1">
                  {visibles.map(act => {
                    const estado = estadoDe(act, estados)
                    const color = estado?.color || '#3777ff'
                    return (
                      <button
                        key={act.id}
                        type="button"
                        onClick={() => onOpen(act)}
                        title={`${act.titulo} · ${estado?.nombre || 'Sin estado'}`}
                        className="w-full text-left text-[11px] font-semibold px-1.5 py-0.5 rounded-md truncate cursor-pointer border-none"
                        style={{ backgroundColor: `${color}1f`, color: 'var(--color-on-surface, #1b1c1c)', borderLeft: `3px solid ${color}` }}
                      >
                        {act.titulo}
                      </button>
                    )
                  })}
                  {acts.length > 3 && (
                    <span className="text-[10px] font-semibold text-on-surface-variant px-1">+{acts.length - 3} más</span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {sinFecha.length > 0 && (
        <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 p-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-2">
            Sin fecha ({sinFecha.length})
          </h4>
          <div className="flex flex-wrap gap-2">
            {sinFecha.map(act => (
              <button
                key={act.id}
                type="button"
                onClick={() => onOpen(act)}
                className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-surface-container border border-outline-variant/40 text-on-surface hover:bg-surface-container-high cursor-pointer"
              >
                {act.titulo}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
