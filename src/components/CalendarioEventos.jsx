import { useMemo, useState } from 'react'
import { isoDia } from '../lib/agentes'

const DIAS_SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

const nombreMes = (d) => d.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })

const formatFecha = (iso) => iso ? iso.slice(0, 10).split('-').reverse().join('/') : ''

export default function CalendarioEventos({ eventos, onNuevoEvento, onEditarEvento }) {
  const hoyIso = isoDia(new Date())
  const [mesActual, setMesActual] = useState(() => {
    const h = new Date()
    return new Date(h.getFullYear(), h.getMonth(), 1)
  })

  const { celdas, porDia } = useMemo(() => {
    const inicioMes = new Date(mesActual.getFullYear(), mesActual.getMonth(), 1)
    const desplazamiento = (inicioMes.getDay() + 6) % 7
    const celdas = Array.from({ length: 42 }, (_, i) => {
      const d = new Date(inicioMes.getFullYear(), inicioMes.getMonth(), 1 - desplazamiento + i)
      return { iso: isoDia(d), dia: d.getDate(), delMes: d.getMonth() === mesActual.getMonth() }
    })
    const porDia = new Map()
    for (const ev of eventos) {
      const dia = (ev.fecha || '').slice(0, 10)
      if (!dia) continue
      if (!porDia.has(dia)) porDia.set(dia, [])
      porDia.get(dia).push(ev)
    }
    return { celdas, porDia }
  }, [eventos, mesActual])

  const claveMes = `${mesActual.getFullYear()}-${String(mesActual.getMonth() + 1).padStart(2, '0')}`
  const eventosDelMes = useMemo(
    () => eventos
      .filter(ev => (ev.fecha || '').slice(0, 7) === claveMes)
      .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || a.id - b.id),
    [eventos, claveMes]
  )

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
        <div className="flex items-center gap-3">
          <span className="text-xs text-on-surface-variant">{eventos.length} eventos en vista</span>
          <button
            type="button"
            onClick={() => onNuevoEvento(null)}
            className="bg-primary hover:bg-primary/90 text-on-primary px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-custom-sm transition-all active:scale-95 cursor-pointer border-none"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            Nuevo evento
          </button>
        </div>
      </div>

      <p className="text-[11px] text-on-surface-variant">
        Clickeá un día para crear un evento en esa fecha, o un evento para editarlo.
      </p>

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
            const evs = porDia.get(celda.iso) || []
            const esHoy = celda.iso === hoyIso
            return (
              <div
                key={celda.iso}
                onClick={() => onNuevoEvento(celda.iso)}
                className={`min-h-[104px] border-b border-r border-outline-variant/20 p-1.5 flex flex-col gap-1 cursor-pointer transition-colors hover:bg-primary/5 ${
                  celda.delMes ? 'bg-surface-container-lowest' : 'bg-surface-container/40'
                }`}
                title="Click para crear un evento en este día"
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
                  {evs.length > 0 && (
                    <span className="text-[10px] font-semibold text-outline">{evs.length}</span>
                  )}
                </div>
                <div className="flex flex-col gap-1">
                  {evs.slice(0, 3).map(ev => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={(e) => { e.stopPropagation(); onEditarEvento(ev) }}
                      title={`${ev.titulo}${ev.descripcion ? ` · ${ev.descripcion}` : ''}`}
                      className="w-full text-left text-[11px] font-semibold px-1.5 py-0.5 rounded-md truncate cursor-pointer border-none bg-secondary-container/60 text-on-secondary-container"
                      style={{ borderLeft: '3px solid #3777ff' }}
                    >
                      {ev.titulo}
                    </button>
                  ))}
                  {evs.length > 3 && (
                    <span className="text-[10px] font-semibold text-on-surface-variant px-1">+{evs.length - 3} más</span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 p-4">
        <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-2">
          Eventos de {nombreMes(mesActual)} ({eventosDelMes.length})
        </h4>
        {eventosDelMes.length === 0 ? (
          <p className="text-xs text-on-surface-variant">
            No hay eventos cargados este mes. Clickeá un día del calendario para agregar uno.
          </p>
        ) : (
          <div className="space-y-2">
            {eventosDelMes.map(ev => (
              <button
                key={ev.id}
                type="button"
                onClick={() => onEditarEvento(ev)}
                className="w-full text-left bg-surface-container/50 hover:bg-surface-container border border-outline-variant/30 rounded-xl px-3.5 py-2.5 cursor-pointer flex items-start gap-3"
              >
                <span className="text-xs font-bold text-primary shrink-0 mt-0.5">{formatFecha(ev.fecha)}</span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-on-surface truncate">{ev.titulo}</span>
                  {ev.descripcion && (
                    <span className="block text-xs text-on-surface-variant line-clamp-2">{ev.descripcion}</span>
                  )}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
