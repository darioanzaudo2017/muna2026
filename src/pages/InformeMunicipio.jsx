import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { cargarBase, traerTodo, fechaCorta, periodoVigente, cargarTextos } from '../lib/indicadores'
import { armarInforme } from '../lib/informeMunicipio'
import PaginaIndicadores, { Filtro, BOTON, BOTON_SUAVE } from '../components/PaginaIndicadores'

const TARJETA = 'bg-surface-container-lowest rounded-2xl border border-outline-variant/40 p-4 break-inside-avoid'
// Un solo color para el dato actual y gris para el anterior
const ACTUAL = '#3777ff'
const PREVIO = '#9ca3af'

const SENTIDOS = {
  mejora: { texto: 'Mejoró', icono: 'trending_up', clases: 'bg-[#dcfce7] text-[#15803d]' },
  retroceso: { texto: 'Retrocedió', icono: 'trending_down', clases: 'bg-[#fee2e2] text-[#b91c1c]' },
  igual: { texto: 'Sin cambios', icono: 'trending_flat', clases: 'bg-surface-container text-on-surface-variant' },
  cambio: { texto: 'Cambió', icono: 'sync_alt', clases: 'bg-surface-container text-on-surface-variant' },
  nuevo: { texto: 'Primer dato', icono: 'fiber_new', clases: 'bg-surface-container text-on-surface-variant' },
}

function Sello({ fila }) {
  const s = fila.sinActualizar
    ? { texto: `Sin actualizar desde ${fechaCorta(fila.sinActualizar)}`, icono: 'history', clases: 'bg-[#ffedd5] text-[#c2410c]' }
    : SENTIDOS[fila.sentido]
  return (
    <span className={`${s.clases} inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap`}>
      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">{s.icono}</span>
      {s.texto}
    </span>
  )
}

function Cifra({ titulo, valor, detalle, icono }) {
  return (
    <div className={TARJETA}>
      <p className="flex items-center gap-1 text-xs font-bold uppercase text-on-surface-variant m-0">
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{icono}</span>{titulo}
      </p>
      <p className="text-[40px] leading-tight font-bold m-0">{valor}</p>
      <p className="text-xs text-on-surface-variant m-0">{detalle}</p>
    </div>
  )
}

function Barra({ nombre, hecho, total }) {
  return (
    <div className="grid grid-cols-[minmax(120px,220px)_1fr_64px] items-center gap-3 text-sm py-1" title={`${nombre}: ${hecho} de ${total} con dato`}>
      <span className="truncate">{nombre}</span>
      <div className="h-2 rounded-full bg-surface-container-high overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${total ? (hecho / total) * 100 : 0}%`, background: ACTUAL }} />
      </div>
      <span className="text-xs text-on-surface-variant text-right">{hecho} de {total}</span>
    </div>
  )
}

function Marco({ titulo, texto }) {
  if (!texto) return null
  return (
    <aside className="rounded-2xl border border-secondary/30 bg-secondary/5 p-4 break-inside-avoid">
      <h2 className="text-sm font-bold m-0 mb-1">{titulo}</h2>
      <p className="text-sm m-0 whitespace-pre-line">{texto}</p>
    </aside>
  )
}

// Antes y ahora sobre la escala 0–5
function Escalera({ fila }) {
  const x = (n) => `${(n / 5) * 100}%`
  const antes = fila.antes?.nivel
  const ahora = fila.ahora.nivel
  return (
    <div className="grid grid-cols-1 sm:grid-cols-[1fr_240px_130px] gap-3 items-center py-2 border-b border-outline-variant/20 break-inside-avoid">
      <span className="text-sm">{fila.ind.que_medimos}<span className="block text-xs text-on-surface-variant">{fila.textoAhora}</span></span>
      <div className="relative h-4 mx-2" role="img" aria-label={`Antes: ${antes ?? 'sin dato'}. Ahora: ${ahora}. Escala de 0 a 5`}>
        <div className="absolute inset-x-0 top-[7px] h-[2px] bg-surface-container-high" />
        {[0, 1, 2, 3, 4, 5].map(n => <span key={n} className="absolute top-[5px] w-[2px] h-[6px] bg-outline-variant" style={{ left: x(n) }} />)}
        {antes !== undefined && antes !== ahora && (
          <div className="absolute top-[7px] h-[2px]" style={{ left: x(Math.min(antes, ahora)), width: x(Math.abs(ahora - antes)), background: ACTUAL }} />
        )}
        {antes !== undefined && (
          <span title={`Antes: ${fila.textoAntes}`} className="absolute top-0 w-4 h-4 -ml-2 rounded-full border-2 bg-surface-container-lowest" style={{ left: x(antes), borderColor: PREVIO }} />
        )}
        <span title={`Ahora: ${fila.textoAhora}`} className="absolute top-[3px] w-[10px] h-[10px] -ml-[5px] rounded-full" style={{ left: x(ahora), background: ACTUAL }} />
      </div>
      <Sello fila={fila} />
    </div>
  )
}

// Niveles de la escala en un solo tono, más oscuro cuanto más alto
const TONOS = ['#eef4ff', '#d3e2ff', '#abc7ff', '#7fa9ff', '#2b5fd9', '#0b196d']

function Recorrido({ titulo, columnas, filas, escala }) {
  const celda = 'p-2 border-b border-outline-variant/20 align-top'
  return (
    <section className={`${TARJETA} !break-inside-auto overflow-x-auto print:overflow-visible`}>
      <h2 className="text-title-md font-bold m-0 mb-2">{titulo}</h2>
      <table className="w-full text-xs border-collapse">
        <thead>
          <tr>
            <th className={`${celda} text-left`}>Indicador</th>
            {columnas.map(p => <th key={p.id} className={`${celda} text-left`}>{p.nombre}</th>)}
            <th className={`${celda} text-left`}>Resultado</th>
          </tr>
        </thead>
        <tbody>
          {filas.map(f => (
            <tr key={f.ind.id} className="break-inside-avoid">
              <th scope="row" className={`${celda} text-left font-semibold w-[22%]`}>{f.ind.que_medimos}</th>
              {f.serie.map(s => (
                <td key={s.periodo.id} className={celda} title={s.sinActualizar ? `Sin actualizar desde ${fechaCorta(s.sinActualizar)}` : s.texto ?? 'Sin dato'}>
                  {!s.valor ? <span className="text-outline">—</span>
                    : escala ? (
                      <span className="inline-block w-9 py-1 rounded-md text-center font-bold"
                        style={{ background: TONOS[s.valor.nivel], color: s.valor.nivel >= 4 ? '#fff' : '#0b196d', opacity: s.sinActualizar ? 0.55 : 1 }}>
                        {s.valor.nivel}{s.sinActualizar && '*'}
                      </span>
                    ) : <span className={s.sinActualizar ? 'text-on-surface-variant' : ''}>{s.texto}{s.sinActualizar && ' *'}</span>}
                </td>
              ))}
              <td className={celda}>
                {f.total ? <span><strong>Total:</strong> {f.textoAhora}</span> : f.sentido && <Sello fila={{ ...f, sinActualizar: null }} />}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-[11px] text-on-surface-variant m-0 mt-2">* Sin dato nuevo en ese cuatrimestre: se repite el último. — Sin dato.</p>
    </section>
  )
}

export default function InformeMunicipio() {
  const { id } = useParams()
  const idMunicipio = Number(id)
  const navigate = useNavigate()
  const [datos, setDatos] = useState(null)
  const [idDesde, setIdDesde] = useState('')
  const [idHasta, setIdHasta] = useState('')
  const [aviso, setAviso] = useState(null)
  const [verFaltantes, setVerFaltantes] = useState(false)

  useEffect(() => {
    const cargar = async () => {
      const { data: muni, error } = await supabase.from('municipios').select('nombre, id_cohorte').eq('id', idMunicipio).maybeSingle()
      if (error || !muni) throw new Error(error?.message ?? 'Municipio no encontrado')
      const [base, mediciones, adoptadas, textos] = await Promise.all([
        cargarBase(muni.id_cohorte),
        traerTodo(() => supabase.from('indicador_mediciones').select('*').eq('idmunicipio', idMunicipio).order('id')),
        traerTodo(() => supabase.from('lineas_municipio').select('idlinea, lista_lineas_tematicas(nombre)')
          .eq('idmunicipio', idMunicipio).eq('id_cohorte', muni.id_cohorte).order('id')),
        cargarTextos(),
      ])
      setDatos({ ...base, muni, mediciones, adoptadas, textos })
      // Por defecto el período vigente; si todavía no tiene datos aprobados, el último anterior que tenga
      const conDatos = base.periodos.filter(p => mediciones.some(m => m.id_periodo === p.id && m.estado === 'aprobado'))
      const vigente = periodoVigente(base.periodos)
      const hastaVigente = conDatos.filter(p => !vigente || p.fecha_corte <= vigente.fecha_corte)
      const ultimo = String((hastaVigente.at(-1) ?? vigente ?? conDatos.at(-1) ?? base.periodos[0])?.id ?? '')
      setIdDesde(ultimo)
      setIdHasta(ultimo)
    }
    cargar().catch(err => {
      console.error('Error armando el informe del municipio:', err)
      setAviso({ texto: `Error al cargar: ${err.message}`, tipo: 'error' })
    })
  }, [idMunicipio])

  const uno = datos?.periodos.find(p => p.id === Number(idDesde))
  const otro = datos?.periodos.find(p => p.id === Number(idHasta))
  // Si se eligen al revés se ordenan solos
  const [desde, hasta] = uno && otro ? [uno, otro].sort((x, y) => x.fecha_corte.localeCompare(y.fecha_corte)) : []
  const informe = desde ? armarInforme({ ...datos, desde, hasta }) : null
  const filas = informe?.filas ?? []
  const varios = !!informe?.variosPeriodos

  const elegir = (lista) => {
    setIdDesde(String(lista[0].id))
    setIdHasta(String(lista.at(-1).id))
  }
  const anios = [...new Set((datos?.periodos ?? []).map(p => p.fecha_corte.slice(0, 4)))]
  const nombreRango = desde ? (desde.id === hasta.id ? desde.nombre : `${desde.nombre} a ${hasta.nombre}`) : ''
  const conDato = filas.filter(f => f.ahora)
  const logros = filas.filter(f => f.logro)
  const mejoras = filas.filter(f => f.sentido === 'mejora' && !f.sinActualizar)
  const escalas = conDato.filter(f => f.ind.tipo_respuesta === 'escala')
  const faltantes = filas.filter(f => !f.ahora || f.sinActualizar || f.observada || f.pendiente)

  const ejes = datos ? datos.categorias.filter(c => c.tipo === 'eje' && filas.some(f => f.ind.id_eje === c.id)) : []
  const motivo = (f) => (f.observada ? 'Observada: hay que corregirla'
    : f.pendiente ? 'Pendiente de revisión'
      : f.sinActualizar ? `Sin actualizar desde ${fechaCorta(f.sinActualizar)}` : 'Sin dato')

  return (
    <PaginaIndicadores
      titulo={`Informe${datos ? ` · ${datos.muni.nombre}` : ''}`}
      subtitulo={hasta ? `${nombreRango} (corte ${fechaCorta(hasta.fecha_corte)})${informe.rango.every(p => p.cerrado) ? '' : ' · Datos provisorios'}` : ''}
      aviso={aviso}
      acciones={<div className="flex gap-2 print:hidden">
        <button type="button" className={BOTON_SUAVE} onClick={() => navigate(`/municipio/${idMunicipio}`)}>Volver al municipio</button>
        <button type="button" className={BOTON} disabled={!informe} onClick={() => window.print()}>Imprimir / PDF</button>
      </div>}
    >
      {!datos && !aviso && <p className="text-on-surface-variant">Cargando…</p>}
      {informe && <>
        <div className="flex flex-wrap items-center gap-3 print:hidden">
          <Filtro etiqueta="Desde" todos={null} valor={idDesde} onChange={setIdDesde} opciones={datos.periodos} />
          <Filtro etiqueta="Hasta" todos={null} valor={idHasta} onChange={setIdHasta} opciones={datos.periodos} />
          {anios.map(a => (
            <button key={a} type="button" className={BOTON_SUAVE}
              onClick={() => elegir(datos.periodos.filter(p => p.fecha_corte.startsWith(a)))}>Año {a}</button>
          ))}
          {anios.length > 1 && <button type="button" className={BOTON_SUAVE} onClick={() => elegir(datos.periodos)}>Todo</button>}
        </div>
        {varios && <style>{'@media print { @page { size: A4 landscape } }'}</style>}

        <Marco texto={datos.textos.inicio} titulo="Enfoque de derechos" />

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Cifra titulo="Información cargada" icono="checklist" valor={`${filas.length ? Math.round((conDato.length / filas.length) * 100) : 0} %`} detalle={`${conDato.length} de ${filas.length} indicadores`} />
          <Cifra titulo="Logros" icono="emoji_events" valor={logros.length} detalle={varios ? 'mejoras y actividades del rango' : 'mejoras y actividades del período'} />
          <Cifra titulo="Mejoraron" icono="trending_up" valor={mejoras.length} detalle={varios ? 'entre el primer y el último dato' : informe.anterior ? `respecto del ${informe.anterior.nombre}` : 'sin período anterior'} />
          <Cifra titulo="Falta o revisar" icono="pending_actions" valor={faltantes.length} detalle="sin dato, viejos u observados" />
        </div>

        <section className={TARJETA}>
          <h2 className="text-title-md font-bold m-0 mb-2">Principales logros</h2>
          {!logros.length && <p className="text-sm text-on-surface-variant m-0">No hay logros registrados en lo seleccionado.</p>}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {logros.map(f => (
              <div key={f.ind.id} className="flex gap-2 rounded-xl bg-[#f0fdf4] text-[#14532d] p-3 break-inside-avoid">
                <span className="material-symbols-outlined text-[#15803d]" aria-hidden="true">emoji_events</span>
                <div className="text-sm">
                  <strong>{f.ind.que_medimos}</strong>
                  <span className="block">{f.sentido === 'mejora' ? `${f.textoAntes} → ${f.textoAhora}` : f.total ? `Total: ${f.textoAhora}` : f.textoAhora}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {varios && (
          <section className={TARJETA}>
            <h2 className="text-title-md font-bold m-0 mb-2">Carga de información por cuatrimestre</h2>
            {informe.carga.map(x => <Barra key={x.periodo.id} nombre={x.periodo.nombre} hecho={x.n} total={filas.length} />)}
          </section>
        )}

        {escalas.length > 0 && <Marco texto={datos.textos.escala} titulo="Cómo leer la escala de 0 a 5" />}

        {datos.categorias.filter(d => d.tipo === 'dimension').map(d => {
          const suyas = conDato.filter(f => f.ind.id_dimension === d.id)
          if (!suyas.length) return null
          const niveles = suyas.filter(f => f.ind.tipo_respuesta === 'escala')
          const otras = suyas.filter(f => f.ind.tipo_respuesta !== 'escala')
          return (
            <div key={d.id} className="space-y-3">
              <header className="border-l-4 border-secondary pl-3 break-after-avoid">
                <h2 className="text-title-md font-bold m-0">{d.nombre}</h2>
                {datos.textos[`dim_${d.id}`] && (
                  <p className="text-sm text-on-surface-variant m-0 whitespace-pre-line">{datos.textos[`dim_${d.id}`]}</p>
                )}
              </header>

              {varios && niveles.length > 0 && <Recorrido titulo="Nivel de madurez (0 a 5)" columnas={informe.columnas} filas={niveles} escala />}
              {varios && otras.length > 0 && <Recorrido titulo="Recorrido" columnas={informe.columnas} filas={otras} />}

              {!varios && niveles.length > 0 && (
                <section className={TARJETA}>
                  <h3 className="text-sm font-bold m-0">Nivel de madurez (0 a 5)</h3>
                  <p className="flex gap-4 text-xs text-on-surface-variant m-0 my-1">
                    <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full border-2" style={{ borderColor: PREVIO }} />Período anterior</span>
                    <span className="flex items-center gap-1"><span className="w-[10px] h-[10px] rounded-full" style={{ background: ACTUAL }} />Este período</span>
                  </p>
                  {niveles.map(f => <Escalera key={f.ind.id} fila={f} />)}
                </section>
              )}

              {!varios && otras.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {otras.map(f => (
                    <article key={f.ind.id} className={`${TARJETA} space-y-1`}>
                      <div className="flex justify-between items-start gap-2">
                        <h3 className="text-sm font-bold m-0">{f.ind.que_medimos}</h3>
                        <Sello fila={f} />
                      </div>
                      <p className="text-lg font-bold m-0" style={{ color: ACTUAL }}>{f.textoAhora}</p>
                      <p className="text-xs text-on-surface-variant m-0">{f.textoAntes ? `Antes: ${f.textoAntes}` : 'Sin dato anterior'}</p>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )
        })}

        <section className={TARJETA}>
          <h2 className="text-title-md font-bold m-0 mb-2">Información cargada por eje</h2>
          {ejes.map(e => {
            const delEje = filas.filter(f => f.ind.id_eje === e.id)
            return <Barra key={e.id} nombre={e.nombre} hecho={delEje.filter(f => f.ahora).length} total={delEje.length} />
          })}
        </section>

        {faltantes.length > 0 && (
          <section className={TARJETA}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-title-md font-bold m-0">Información que falta o hay que revisar ({faltantes.length})</h2>
              <button type="button" className={`${BOTON_SUAVE} print:hidden`} onClick={() => navigate(`/municipio/${idMunicipio}/indicadores`)}>Cargar datos</button>
            </div>
            <button type="button" aria-expanded={verFaltantes} onClick={() => setVerFaltantes(v => !v)}
              className="print:hidden mt-2 p-0 bg-transparent border-none cursor-pointer text-primary text-sm font-bold">
              {verFaltantes ? 'Ocultar la lista' : 'Ver la lista'}
            </button>
            <ul className={`list-none p-0 m-0 mt-2 ${verFaltantes ? '' : 'hidden print:block'}`}>
              {faltantes.map(f => (
                <li key={f.ind.id} className="flex justify-between gap-3 py-1.5 border-b border-outline-variant/20 text-sm">
                  <span>{f.ind.que_medimos}</span>
                  <span className="text-xs font-bold text-[#c2410c] text-right">{motivo(f)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <Marco texto={datos.textos.cierre} titulo="Sobre la lectura de este informe" />
      </>}
    </PaginaIndicadores>
  )
}
