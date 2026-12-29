import { useMemo } from 'react'
import { estadoDe, rangoActividad, parseDia, diasEntre, sumarDias, isoDia } from '../lib/agentes'

const ANCHO_BASE = 900
const FILA_ALTO = 40
const BARRA_ALTO = 22
const HEADER_ALTO = 36

export default function GanttActividades({ actividades, dependencias, estados, onOpen }) {
  const conFecha = useMemo(() => {
    return actividades
      .map(a => ({ act: a, rango: rangoActividad(a) }))
      .filter(x => x.rango)
      .sort((a, b) => String(a.rango.inicio).localeCompare(String(b.rango.inicio)) || String(a.rango.fin).localeCompare(String(b.rango.fin)))
  }, [actividades])

  const sinFecha = actividades.length - conFecha.length

  const escala = useMemo(() => {
    if (!conFecha.length) return null
    let min = conFecha[0].rango.inicio
    let max = conFecha[0].rango.fin
    for (const { rango } of conFecha) {
      if (rango.inicio < min) min = rango.inicio
      if (rango.fin > max) max = rango.fin
    }
    min = sumarDias(min, -3)
    max = sumarDias(max, 4)
    const totalDias = diasEntre(min, max) + 1
    const dayW = Math.max(14, Math.min(90, Math.floor(ANCHO_BASE / totalDias)))
    return { minIso: min, maxIso: max, totalDias, dayW, chartW: totalDias * dayW }
  }, [conFecha])

  const filas = useMemo(() => {
    if (!escala) return []
    return conFecha.map((x, i) => {
      const offset = diasEntre(escala.minIso, x.rango.inicio)
      const dur = diasEntre(x.rango.inicio, x.rango.fin) + 1
      const x1 = offset * escala.dayW
      const x2 = x1 + dur * escala.dayW
      return { ...x, y: i * FILA_ALTO, x1, x2 }
    })
  }, [conFecha, escala])

  const porId = useMemo(() => {
    const m = new Map()
    for (const f of filas) m.set(Number(f.act.id), f)
    return m
  }, [filas])

  const meses = useMemo(() => {
    if (!escala) return []
    const out = []
    const fin = parseDia(escala.maxIso)
    let cursor = parseDia(escala.minIso)
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), 1)
    while (cursor <= fin) {
      const inicioMesIso = isoDia(cursor) < escala.minIso ? escala.minIso : isoDia(cursor)
      const next = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1)
      const finMesIso = isoDia(new Date(next.getFullYear(), next.getMonth(), 0))
      const tramoFin = finMesIso > escala.maxIso ? escala.maxIso : finMesIso
      const left = diasEntre(escala.minIso, inicioMesIso) * escala.dayW
      const width = (diasEntre(inicioMesIso, tramoFin) + 1) * escala.dayW
      out.push({
        key: `${cursor.getFullYear()}-${cursor.getMonth()}`,
        label: cursor.toLocaleDateString('es-AR', { month: 'short', year: 'numeric' }),
        left,
        width,
      })
      cursor = next
    }
    return out
  }, [escala])

  const flechas = useMemo(() => {
    if (!escala) return []
    const out = []
    for (const d of dependencias) {
      const desde = porId.get(Number(d.id_depende_de))
      const hacia = porId.get(Number(d.id_actividad))
      if (!desde || !hacia) continue
      const y1 = desde.y + FILA_ALTO / 2
      const y2 = hacia.y + FILA_ALTO / 2
      const xOrigen = desde.x2
      const xDestino = hacia.x1 - 4
      const codo = Math.max(xOrigen + 8, Math.min(xDestino - 10, xOrigen + 16))
      const path = `M ${xOrigen} ${y1} H ${codo} V ${y2} H ${xDestino}`
      out.push({ id: `${d.id_depende_de}-${d.id_actividad}`, path })
    }
    return out
  }, [dependencias, porId, escala])

  if (!escala) {
    return (
      <div className="bg-surface-container-lowest p-12 rounded-2xl border border-outline-variant/30 text-center space-y-2">
        <span className="material-symbols-outlined text-outline text-[48px]">view_timeline</span>
        <h3 className="text-title-sm font-bold text-on-surface">No hay actividades con fechas</h3>
        <p className="text-body-sm text-on-surface-variant">
          Cargá fecha de inicio y fin en tus actividades para verlas en el Gantt.
        </p>
      </div>
    )
  }

  const altoFilas = filas.length * FILA_ALTO
  const hoy = new Date().toLocaleDateString('sv-SE')
  const hoyOffset = diasEntre(escala.minIso, hoy)
  const hoyVisible = hoyOffset >= 0 && hoyOffset < escala.totalDias

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3 text-xs text-on-surface-variant">
        <span>
          {filas.length} actividades con fechas · {escala.totalDias} días
          {sinFecha > 0 && <> · {sinFecha} sin fecha (no se muestran)</>}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
          Las flechas indican dependencia
        </span>
      </div>

      <div className="flex border border-outline-variant/40 rounded-2xl bg-surface-container-lowest overflow-hidden">
        {/* Columna de etiquetas */}
        <div className="w-44 sm:w-56 shrink-0 border-r border-outline-variant/30">
          <div
            className="border-b border-outline-variant/30 px-3 flex items-center text-[11px] font-bold uppercase tracking-wider text-outline"
            style={{ height: HEADER_ALTO }}
          >
            Actividad
          </div>
          {filas.map(f => (
            <button
              key={f.act.id}
              type="button"
              onClick={() => onOpen(f.act)}
              style={{ height: FILA_ALTO }}
              className="w-full px-3 flex items-center text-left text-xs font-semibold text-on-surface hover:bg-surface-container border-b border-outline-variant/20 border-none bg-transparent cursor-pointer"
              title={f.act.titulo}
            >
              <span className="truncate">{f.act.titulo}</span>
            </button>
          ))}
        </div>

        {/* Área de barras */}
        <div className="flex-1 overflow-x-auto">
          <div style={{ width: escala.chartW }}>
            {/* Cabecera de meses */}
            <div className="relative border-b border-outline-variant/30 bg-surface-container/40" style={{ height: HEADER_ALTO }}>
              {meses.map(m => (
                <div
                  key={m.key}
                  className="absolute top-0 h-full flex items-center px-2 border-l border-outline-variant/20 overflow-hidden"
                  style={{ left: m.left, width: m.width }}
                >
                  <span className="text-[11px] font-bold text-on-surface-variant capitalize whitespace-nowrap">
                    {m.label}
                  </span>
                </div>
              ))}
            </div>

            <div className="relative" style={{ height: altoFilas }}>
              {/* Líneas de fila y de mes */}
              {filas.map(f => (
                <div
                  key={`fila-${f.act.id}`}
                  className="absolute left-0 right-0 border-b border-outline-variant/15"
                  style={{ top: f.y, height: FILA_ALTO }}
                />
              ))}
              {meses.map(m => (
                <div
                  key={`mes-${m.key}`}
                  className="absolute top-0 bottom-0 border-l border-outline-variant/20"
                  style={{ left: m.left }}
                />
              ))}
              {hoyVisible && (
                <div
                  className="absolute top-0 bottom-0 border-l-2 border-dashed border-tertiary/70"
                  style={{ left: hoyOffset * escala.dayW }}
                  title="Hoy"
                />
              )}

              {/* Barras */}
              {filas.map(f => {
                const estado = estadoDe(f.act, estados)
                const color = estado?.color || '#3777ff'
                return (
                  <button
                    key={`barra-${f.act.id}`}
                    type="button"
                    onClick={() => onOpen(f.act)}
                    className="absolute rounded-full cursor-pointer border-none p-0 shadow-sm overflow-hidden"
                    style={{
                      left: f.x1,
                      top: f.y + (FILA_ALTO - BARRA_ALTO) / 2,
                      width: Math.max(f.x2 - f.x1, 8),
                      height: BARRA_ALTO,
                      backgroundColor: color,
                    }}
                    title={`${f.act.titulo} · ${f.rango.inicio} → ${f.rango.fin}`}
                  >
                    <span className="sr-only">{f.act.titulo}</span>
                  </button>
                )
              })}

              {/* Flechas de dependencia */}
              <svg
                className="absolute inset-0 pointer-events-none"
                width={escala.chartW}
                height={altoFilas}
              >
                <defs>
                  <marker id="gantt-flecha" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 0 L 10 5 L 0 10 z" fill="#8a8f98" />
                  </marker>
                </defs>
                {flechas.map(f => (
                  <path
                    key={f.id}
                    d={f.path}
                    fill="none"
                    stroke="#8a8f98"
                    strokeWidth="1.5"
                    markerEnd="url(#gantt-flecha)"
                  />
                ))}
              </svg>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
