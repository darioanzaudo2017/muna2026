import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { cargarBase, traerTodo, periodoVigente, fechaCorta } from '../lib/indicadores'
import { armarInforme } from '../lib/informeMunicipio'
import { datosParaInforme, descargarWordInforme } from '../lib/informeEjecutivo'
import DocumentoInforme from '../components/DocumentoInforme'
import PaginaIndicadores, { Filtro, Modal, Etiqueta, CAMPO, BOTON, BOTON_SUAVE } from '../components/PaginaIndicadores'

// Atajos para el pedido de una versión nueva
const SUGERENCIAS = ['Más foco en primera infancia', 'Más foco en violencia', 'Destacar los logros', 'Más concreto en qué hacer ahora', 'Más corto']
const MAX_VERSIONES = 5 // el mismo tope que aplica la función

const TARJETA = 'bg-surface-container-lowest rounded-2xl border border-outline-variant/40 p-4'

const PROXIMAMENTE = [
  { titulo: 'Próximos pasos', color: '#3777ff', texto: 'De 3 a 5 acciones sugeridas según las líneas sin iniciativas y los indicadores más flojos.' },
  { titulo: 'Ideas de campaña', color: '#bf1363', texto: 'Público, mensaje central, canales y piezas sugeridas sobre el tema que elijas.' },
  { titulo: 'Difusión de logros', color: '#16c172', texto: 'Gacetilla de prensa o posteo con lo conseguido en el período.' },
  { titulo: 'Guía para completar datos', color: '#0b196d', texto: 'Qué falta cargar, a qué área pedírselo y un modelo de nota.' },
]

function Chip({ clases = 'bg-surface-container text-on-surface-variant', children }) {
  return <span className={`${clases} px-2.5 py-0.5 rounded-full text-xs font-bold whitespace-nowrap`}>{children}</span>
}

function EstadoInforme({ informe, isAdmin }) {
  if (!informe) return <Chip>Sin generar</Chip>
  if (informe.estado === 'aprobado') return <Chip clases="bg-[#dcfce7] text-[#15803d]">✓ Aprobado</Chip>
  return <Chip clases="bg-[#ffedd5] text-[#8a4200]">{isAdmin ? 'Para revisar' : 'En revisión'}</Chip>
}

function Tarjeta({ titulo, color, texto, children }) {
  return (
    <section className={`${TARJETA} flex flex-col gap-3 border-t-4`} style={{ borderTopColor: color }}>
      <h2 className="text-title-md font-bold m-0">{titulo}</h2>
      <p className="text-sm text-on-surface-variant m-0 flex-1">{texto}</p>
      <div className="flex flex-wrap items-center justify-between gap-2">{children}</div>
    </section>
  )
}

export default function Herramientas() {
  const { id } = useParams()
  const idMunicipio = Number(id)
  const navigate = useNavigate()
  const { isAdmin, user } = useAuth()
  const [datos, setDatos] = useState(null)
  const [idPeriodo, setIdPeriodo] = useState('')
  const [informes, setInformes] = useState([])
  const [sinActivar, setSinActivar] = useState(false)
  const [abierto, setAbierto] = useState(null) // { informe, texto }
  const [ocupado, setOcupado] = useState(false)
  const [pedido, setPedido] = useState(null) // texto del modal de nueva versión; null = cerrado
  const [editando, setEditando] = useState(false)
  const [aviso, setAviso] = useState(null)

  const avisar = (texto, tipo = 'success') => {
    setAviso({ texto, tipo })
    setTimeout(() => setAviso(null), 5000)
  }

  const cargarInformes = useCallback(async () => {
    const { data, error } = await supabase.from('informes_ia')
      .select('id, id_periodo, version, estado, datos, created_at')
      .eq('idmunicipio', idMunicipio).order('version', { ascending: false })
    // Mientras no se cree la tabla, la pantalla se muestra igual con la herramienta apagada
    if (error && ['PGRST205', '42P01'].includes(error.code)) {
      setSinActivar(true)
      return []
    }
    if (error) throw error
    setInformes(data)
    return data
  }, [idMunicipio])

  useEffect(() => {
    const cargar = async () => {
      const { data: muni, error } = await supabase.from('municipios').select('nombre, id_cohorte').eq('id', idMunicipio).maybeSingle()
      if (error || !muni) throw new Error(error?.message ?? 'Municipio no encontrado')
      const delMunicipio = (tabla, columnas) => traerTodo(() => supabase.from(tabla).select(columnas)
        .eq('idmunicipio', idMunicipio).eq('id_cohorte', muni.id_cohorte).order('id'))
      const [base, mediciones, adoptadas, acciones, intervenciones] = await Promise.all([
        cargarBase(muni.id_cohorte),
        traerTodo(() => supabase.from('indicador_mediciones').select('*').eq('idmunicipio', idMunicipio).order('id')),
        delMunicipio('lineas_municipio', 'id, idlinea, objetivo_general, lista_lineas_tematicas(nombre)'),
        delMunicipio('acciones', 'id, idlinea_municipio, nombre_iniciativa, estado, resultado_esperado'),
        delMunicipio('intervenciones', 'id, id_accion, fecha'),
        cargarInformes(),
      ])
      setDatos({ ...base, muni, mediciones, adoptadas, acciones, intervenciones })
      const conDatos = base.periodos.filter(p => mediciones.some(m => m.id_periodo === p.id && m.estado === 'aprobado'))
      const vigente = periodoVigente(base.periodos)
      const hastaVigente = conDatos.filter(p => !vigente || p.fecha_corte <= vigente.fecha_corte)
      setIdPeriodo(String((hastaVigente.at(-1) ?? vigente ?? conDatos.at(-1) ?? base.periodos[0])?.id ?? ''))
    }
    cargar().catch(err => {
      console.error('Error cargando las herramientas:', err)
      setAviso({ texto: `Error al cargar: ${err.message}`, tipo: 'error' })
    })
  }, [idMunicipio, cargarInformes])

  const periodo = datos?.periodos.find(p => p.id === Number(idPeriodo))
  const resumen = periodo ? armarInforme({ ...datos, desde: periodo, hasta: periodo }) : null
  const conDato = resumen?.filas.filter(f => f.ahora).length ?? 0
  const faltan = (resumen?.filas.length ?? 0) - conDato

  // Las versiones vienen de la más nueva a la más vieja. El municipio ve la última aprobada.
  const delPeriodo = informes.filter(i => i.id_periodo === periodo?.id)
  const actual = (!isAdmin && delPeriodo.find(i => i.estado === 'aprobado')) || delPeriodo[0]

  const abrir = async (informe) => {
    const { data, error } = await supabase.from('informes_ia_texto').select('texto').eq('id_informe', informe.id).maybeSingle()
    if (error || !data) return avisar('No se pudo abrir el informe', 'error')
    setEditando(false)
    setAbierto({ informe, texto: data.texto })
  }

  const generar = async (enfoque = '') => {
    setPedido(null)
    setOcupado(true)
    try {
      const { data, error } = await supabase.functions.invoke('generar-informe', {
        body: {
          idMunicipio,
          idPeriodo: periodo.id,
          enfoque,
          datos: datosParaInforme({ ...datos, municipio: datos.muni.nombre, periodo, informe: resumen }),
        },
      })
      if (error) {
        const detalle = await error.context?.json?.().catch(() => null)
        throw new Error(detalle?.error ?? 'No se pudo generar el borrador. Revisá que la función esté publicada.')
      }
      const nuevo = (await cargarInformes()).find(i => i.id === data.id)
      if (isAdmin && nuevo) await abrir(nuevo)
      else avisar('Borrador enviado a revisión')
    } catch (err) {
      console.error('Error generando el informe:', err)
      avisar(err.message, 'error')
    } finally {
      setOcupado(false)
    }
  }

  const guardar = async (aprobar) => {
    setOcupado(true)
    try {
      const { informe, texto } = abierto
      const { error } = await supabase.from('informes_ia_texto').update({ texto }).eq('id_informe', informe.id)
      if (error) throw error
      if (aprobar) {
        const cambios = { estado: 'aprobado', aprobado_por: user.id, aprobado_at: new Date().toISOString() }
        const { error: errorEstado } = await supabase.from('informes_ia').update(cambios).eq('id', informe.id)
        if (errorEstado) throw errorEstado
        setAbierto({ informe: { ...informe, estado: 'aprobado' }, texto })
        await cargarInformes()
      }
      avisar(aprobar ? 'Informe aprobado' : 'Cambios guardados')
    } catch (err) {
      console.error('Error guardando el informe:', err)
      avisar(`No se pudo guardar: ${err.message}`, 'error')
    } finally {
      setOcupado(false)
    }
  }

  const copiar = () => navigator.clipboard.writeText(abierto.texto)
    .then(() => avisar('Texto copiado'), () => avisar('No se pudo copiar', 'error'))

  const editable = isAdmin && abierto?.informe.estado === 'borrador'
  const usados = abierto?.informe.datos

  return (
    <PaginaIndicadores
      titulo={abierto ? 'Informe ejecutivo' : 'Herramientas'}
      subtitulo={datos ? `${datos.muni.nombre}${abierto ? ` · ${periodo?.nombre} · versión ${abierto.informe.version}` : ' · textos a partir de los datos cargados'}` : ''}
      aviso={aviso}
      imprimirSinEncabezado={!!abierto}
      acciones={abierto
        ? <button type="button" className={BOTON_SUAVE} onClick={() => setAbierto(null)}>Volver a herramientas</button>
        : <button type="button" className={BOTON_SUAVE} onClick={() => navigate(`/municipio/${idMunicipio}`)}>Volver al municipio</button>}
    >
      {!datos && !aviso && <p className="text-on-surface-variant">Cargando…</p>}
      {datos && !periodo && <p className="text-on-surface-variant">Este municipio todavía no tiene períodos de indicadores.</p>}

      {resumen && !abierto && <>
        <Filtro etiqueta="Período" todos={null} valor={idPeriodo} onChange={setIdPeriodo} opciones={datos.periodos} />
        <div className={`${TARJETA} flex flex-wrap items-center gap-x-8 gap-y-3`}>
          {[[`${conDato} de ${resumen.filas.length}`, 'indicadores con dato'], [datos.adoptadas.length, 'líneas elegidas'], [datos.acciones.length, 'iniciativas']].map(([n, texto]) => (
            <p key={texto} className="m-0 text-xs"><strong className="block text-2xl text-primary">{n}</strong>{texto}</p>
          ))}
          {faltan > 0 && (
            <p className="m-0 text-sm text-on-surface-variant flex-1 min-w-[220px]">
              {faltan === 1 ? 'Falta 1 dato.' : `Faltan ${faltan} datos.`} Se puede generar igual: el texto va a aclarar lo que no se sabe.
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          <Tarjeta titulo="Informe ejecutivo" color="#ff7f11"
            texto="Una página para la intendencia: qué se hizo, qué se logró y qué hacer ahora.">
            {sinActivar ? <Chip>Falta activarlo en la base</Chip> : <>
              <EstadoInforme informe={actual} isAdmin={isAdmin} />
              {!actual ? (
                <button type="button" className={BOTON} disabled={ocupado || !conDato} onClick={() => generar()}
                  title={conDato ? undefined : 'Todavía no hay datos aprobados en este período'}>
                  {ocupado ? 'Escribiendo…' : 'Generar borrador'}
                </button>
              ) : !isAdmin && actual.estado !== 'aprobado' ? (
                <span className="text-xs text-on-surface-variant">Esperando a la Defensoría</span>
              ) : (
                <button type="button" className={BOTON_SUAVE} onClick={() => abrir(actual)}>
                  {actual.estado === 'aprobado' ? 'Ver' : 'Revisar'}
                </button>
              )}
            </>}
          </Tarjeta>
          {PROXIMAMENTE.map(h => (
            <Tarjeta key={h.titulo} {...h}><Chip>Próximamente disponible</Chip></Tarjeta>
          ))}
        </div>
      </>}

      {abierto && (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_290px] gap-4 items-start print:block">
          <style>{'@media print { @page { size: A4; margin: 10mm } html, body, #root { background: #fff !important } }'}</style>
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
              <EstadoInforme informe={abierto.informe} isAdmin={isAdmin} />
              {editable && (
                <button type="button" className={BOTON_SUAVE} onClick={() => setEditando(v => !v)}>
                  {editando ? 'Ver con formato' : 'Editar texto'}
                </button>
              )}
            </div>
            {editable && editando ? (
              <textarea aria-label="Texto del informe" value={abierto.texto}
                onChange={e => setAbierto({ ...abierto, texto: e.target.value })}
                className="w-full min-h-[560px] p-4 rounded-2xl border border-outline-variant bg-surface-container-lowest text-sm leading-relaxed resize-y print:hidden" />
            ) : <DocumentoInforme texto={abierto.texto} />}
            <div className="flex flex-wrap gap-2 print:hidden">
              {editable && <>
                <button type="button" className={BOTON} disabled={ocupado} onClick={() => guardar(true)}>Aprobar y mostrar al municipio</button>
                <button type="button" className={BOTON_SUAVE} disabled={ocupado} onClick={() => guardar(false)}>Guardar cambios</button>
              </>}
              {abierto.informe.estado === 'aprobado' && <>
                <button type="button" className={BOTON} onClick={() => window.print()}>Descargar PDF</button>
                <button type="button" className={BOTON_SUAVE}
                  onClick={() => descargarWordInforme(`Informe ejecutivo - ${datos.muni.nombre} - ${periodo.nombre}`, abierto.texto)}>
                  Descargar Word
                </button>
                <button type="button" className={BOTON_SUAVE} onClick={copiar}>Copiar</button>
              </>}
              {isAdmin && (
                <button type="button" className={BOTON_SUAVE} disabled={ocupado} onClick={() => setPedido(usados.enfoque ?? '')}>
                  {ocupado ? 'Escribiendo…' : 'Generar otra versión'}
                </button>
              )}
            </div>
          </div>
          <aside className={`${TARJETA} text-sm space-y-2 print:hidden`}>
            <h2 className="text-sm font-bold m-0">Datos usados el {fechaCorta(abierto.informe.created_at)}</h2>
            <ul className="m-0 pl-5 list-disc">
              <li>{usados.indicadoresConDato} de {usados.indicadoresEsperados} indicadores con dato</li>
              <li>{usados.periodoAnterior ? `Comparación con ${usados.periodoAnterior}` : 'Sin período anterior'}</li>
              <li>{usados.lineas.length} líneas temáticas con su objetivo</li>
              <li>Nombre, estado y resultado esperado de las iniciativas, y fechas de seguimiento</li>
            </ul>
            <h2 className="text-sm font-bold m-0">No se envía</h2>
            <p className="m-0">Contactos, responsables, descripciones, observaciones, texto de los seguimientos ni adjuntos.</p>
            {usados.enfoque && <>
              <h2 className="text-sm font-bold m-0">Enfoque pedido</h2>
              <p className="m-0 whitespace-pre-line">{usados.enfoque}</p>
            </>}
            <p className="m-0 text-on-surface-variant">Borrador escrito por inteligencia artificial. Revisar cifras y tono antes de aprobar.</p>
          </aside>
        </div>
      )}

      {pedido !== null && (
        <Modal titulo="Generar otra versión" onClose={() => setPedido(null)}>
          <Etiqueta texto="¿En qué querés que haga foco? (opcional)">
            <textarea value={pedido} onChange={e => setPedido(e.target.value)} maxLength={500} rows={4} autoFocus className={CAMPO}
              placeholder="Por ejemplo: hacer más foco en primera infancia y proponer acciones para el área de salud" />
          </Etiqueta>
          <div className="flex flex-wrap gap-2">
            {SUGERENCIAS.map(s => (
              <button key={s} type="button" onClick={() => setPedido(t => (t ? `${t.replace(/[.\s]+$/, '')}. ${s}` : s).slice(0, 500))}
                className="px-3 py-1 rounded-full border border-outline-variant bg-transparent cursor-pointer text-xs font-semibold text-on-surface-variant">
                + {s}
              </button>
            ))}
          </div>
          <p className="text-xs text-on-surface-variant m-0">
            No escribas nombres de personas: el pedido se envía a la inteligencia artificial. La versión nueva se arma con los datos
            actuales y reemplaza en pantalla a esta, sin los cambios que hayas hecho a mano.
            Quedan {Math.max(0, MAX_VERSIONES - delPeriodo.length)} de {MAX_VERSIONES} versiones.
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" className={BOTON_SUAVE} onClick={() => setPedido(null)}>Cancelar</button>
            <button type="button" className={BOTON} disabled={delPeriodo.length >= MAX_VERSIONES} onClick={() => generar(pedido)}>Generar</button>
          </div>
        </Modal>
      )}
    </PaginaIndicadores>
  )
}
