import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import {
  TIPOS, ESTADOS_MEDICION, camposDe, cargarBase, traerTodo, hoyIso, fechaCorta, periodoVigente, formatearValor,
  filtrarIndicadores, lineasDe,
} from '../lib/indicadores'
import { Modal, Etiqueta, FiltrosCategorias, sinAcentos, CAMPO, BOTON, BOTON_SUAVE } from './PaginaIndicadores'
import VisorAdjunto from './VisorAdjunto'

const BUCKET = 'intervenciones'

// `medicion`: la que se edita. `anterior`: la última cargada, para precompletar una nueva.
function FormMedicion({ indicador, escala, medicion, anterior, idMunicipio, onClose, onGuardar }) {
  const origen = medicion ?? anterior
  const [valor, setValor] = useState(origen?.valor ?? {})
  const [fecha, setFecha] = useState(medicion?.fecha_dato ?? hoyIso())
  const [detalle, setDetalle] = useState(medicion?.detalle ?? '')
  const [fuente, setFuente] = useState(origen?.fuente ?? '')
  const [archivo, setArchivo] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState(null)
  const tipo = indicador.tipo_respuesta

  const completo = {
    si_no: typeof valor.respuesta === 'boolean',
    escala: valor.nivel !== undefined,
    categorica: !!valor.opcion,
    multiple: !!valor.opciones?.length,
  }[tipo] ?? camposDe(indicador).every(c => Number.isFinite(valor.campos?.[c.key]))

  const enviar = async (e) => {
    e.preventDefault()
    setError(null)
    if (!completo) return setError('Completá la respuesta')
    if (indicador.config?.ratio && !(valor.campos.den > 0)) return setError('El denominador tiene que ser mayor que cero')
    if (tipo === 'escala' && valor.nivel >= 2 && !archivo && !medicion?.adjunto_url) {
      return setError('Desde el nivel 2 hay que adjuntar la evidencia')
    }
    setGuardando(true)
    let adjunto_url = medicion?.adjunto_url ?? null
    if (archivo) {
      const path = `${idMunicipio}/indicador_${Date.now()}.${archivo.name.split('.').pop()}`
      const { data, error: errSubida } = await supabase.storage.from(BUCKET).upload(path, archivo, { upsert: false })
      if (errSubida) {
        setGuardando(false)
        return setError(`No se pudo subir el archivo: ${errSubida.message}`)
      }
      adjunto_url = data.path
    }
    const fallo = await onGuardar({
      valor, fecha_dato: fecha, detalle: detalle.trim() || null, fuente: fuente.trim() || null, adjunto_url,
    })
    setGuardando(false)
    if (fallo) setError(fallo)
  }

  const radio = (marcado, onChange, texto, nota) => (
    <label key={texto} className="flex items-start gap-2 text-sm">
      <input type="radio" name="respuesta" checked={marcado} onChange={onChange} />
      <span>{texto}{nota && <span className="block text-xs text-on-surface-variant">{nota}</span>}</span>
    </label>
  )

  return (
    <Modal titulo={indicador.pregunta} onClose={onClose}>
      <form onSubmit={enviar} className="space-y-3">
        {!medicion && anterior && (
          <p className="text-xs text-on-surface-variant m-0">Precompletado con el último dato. Revisalo antes de guardar.</p>
        )}
        <div className="space-y-2">
          {tipo === 'si_no' && [[true, 'Sí'], [false, 'No']].map(([v, t]) => radio(valor.respuesta === v, () => setValor({ respuesta: v }), t))}
          {tipo === 'escala' && escala.map(n => radio(valor.nivel === n.nivel, () => setValor({ nivel: n.nivel }), `${n.nivel} · ${n.estado}`, n.criterio))}
          {tipo === 'categorica' && indicador.config?.opciones?.map(o => radio(valor.opcion === o, () => setValor({ opcion: o }), o))}
          {tipo === 'multiple' && indicador.config?.opciones?.map(o => (
            <label key={o} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={valor.opciones?.includes(o) ?? false}
                onChange={e => setValor({ opciones: e.target.checked ? [...(valor.opciones ?? []), o] : valor.opciones.filter(x => x !== o) })} />
              {o}
            </label>
          ))}
          {['numerico', 'porcentaje', 'tasa'].includes(tipo) && <>
            {camposDe(indicador).map(c => (
              <Etiqueta key={c.key} texto={c.label}>
                <input type="number" step="any" min="0" className={CAMPO} value={valor.campos?.[c.key] ?? ''}
                  onChange={e => setValor(v => {
                    const campos = { ...v.campos }
                    if (e.target.value === '') delete campos[c.key]
                    else campos[c.key] = Number(e.target.value)
                    return { campos }
                  })} />
              </Etiqueta>
            ))}
            {indicador.config?.unidad && <p className="text-xs text-on-surface-variant m-0">{indicador.config.unidad}</p>}
          </>}
        </div>
        <Etiqueta texto="Fecha a la que corresponde el dato">
          <input type="date" required max={hoyIso()} className={CAMPO} value={fecha} onChange={e => setFecha(e.target.value)} />
        </Etiqueta>
        <Etiqueta texto={indicador.lectura === 'acumulado' ? 'Detalle (sumá solo lo nuevo, no el total histórico)' : 'Detalle'}>
          <textarea rows={2} className={CAMPO} value={detalle} onChange={e => setDetalle(e.target.value)} />
        </Etiqueta>
        <Etiqueta texto="Fuente"><input className={CAMPO} value={fuente} onChange={e => setFuente(e.target.value)} /></Etiqueta>
        <Etiqueta texto={medicion?.adjunto_url ? 'Reemplazar evidencia (opcional)' : 'Evidencia adjunta'}>
          <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx" className="text-sm" onChange={e => setArchivo(e.target.files[0] ?? null)} />
        </Etiqueta>
        {error && <p className="text-error text-label-md m-0">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={BOTON_SUAVE} onClick={onClose}>Cancelar</button>
          <button type="submit" className={BOTON} disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </form>
    </Modal>
  )
}

// Lista de carga de un municipio. Con `idLinea` muestra solo los de esa línea temática;
// sin ella, todos agrupados por línea elegida más los generales.
export default function ListaIndicadores({ idMunicipio, idLinea, onCambio }) {
  const { isAdmin, profile } = useAuth()
  const [datos, setDatos] = useState(null)
  const [filtros, setFiltros] = useState({})
  const [form, setForm] = useState(null) // { indicador, medicion?, anterior? }
  const [adjunto, setAdjunto] = useState(null)
  const [aviso, setAviso] = useState(null)
  const [busqueda, setBusqueda] = useState('')
  const [soloSinDato, setSoloSinDato] = useState(false)
  const [abiertos, setAbiertos] = useState({}) // historial desplegado por indicador

  const avisar = (texto, tipo = 'success') => {
    setAviso({ texto, tipo })
    setTimeout(() => setAviso(null), 4000)
  }

  const recargar = useCallback(async () => {
    try {
      const { data: muni, error } = await supabase.from('municipios').select('nombre, id_cohorte').eq('id', idMunicipio).maybeSingle()
      if (error || !muni) throw new Error(error?.message ?? 'Municipio no encontrado')
      const [base, mediciones, adoptadas] = await Promise.all([
        cargarBase(muni.id_cohorte),
        traerTodo(() => supabase.from('indicador_mediciones').select('*').eq('idmunicipio', idMunicipio)
          .order('fecha_dato', { ascending: false }).order('created_at', { ascending: false })),
        traerTodo(() => supabase.from('lineas_municipio').select('id, idlinea, lista_lineas_tematicas(nombre)')
          .eq('idmunicipio', idMunicipio).eq('id_cohorte', muni.id_cohorte).order('id')),
      ])
      setDatos({ ...base, muni, mediciones, adoptadas })
    } catch (err) {
      console.error('Error cargando indicadores del municipio:', err)
      setAviso({ texto: `Error al cargar: ${err.message}`, tipo: 'error' })
    }
  }, [idMunicipio])

  useEffect(() => { recargar() }, [recargar])

  // Devuelve el mensaje de error, o null si guardó
  const guardar = async (campos) => {
    const { indicador, medicion } = form
    const fila = { ...campos, estado: isAdmin ? 'aprobado' : 'pendiente' }
    const consulta = medicion
      ? supabase.from('indicador_mediciones').update(fila).eq('id', medicion.id)
      : supabase.from('indicador_mediciones').insert({ ...fila, id_indicador: indicador.id, idmunicipio: idMunicipio })
    const { data, error } = await consulta.select('id')
    if (error || !data?.length) return error?.message ?? 'No tenés permiso para guardar'
    setForm(null)
    await recargar()
    onCambio?.()
    avisar(isAdmin ? 'Guardado' : 'Enviado a la Defensoría para su revisión')
    return null
  }

  const revisar = async (medicion, estado) => {
    let observacion_revision = null
    if (estado === 'observado') {
      observacion_revision = window.prompt('¿Qué tiene que corregir el municipio?')?.trim()
      if (!observacion_revision) return
    }
    const { error } = await supabase.from('indicador_mediciones').update({ estado, observacion_revision }).eq('id', medicion.id)
    if (error) return avisar(error.message, 'error')
    await recargar()
  }

  const eliminar = async (medicion) => {
    if (!window.confirm('¿Eliminar esta carga? No se puede deshacer.')) return
    const { error } = await supabase.from('indicador_mediciones').delete().eq('id', medicion.id)
    if (error) return avisar(error.message, 'error')
    await recargar()
    onCambio?.()
  }

  const vigente = datos && periodoVigente(datos.periodos)
  const conCarga = new Set(datos?.mediciones.map(m => m.id_indicador))
  const texto = sinAcentos(busqueda.trim())
  const activos = datos ? filtrarIndicadores(datos.indicadores.filter(i => i.activo), filtros).filter(i =>
    (!soloSinDato || !conCarga.has(i.id)) &&
    (!texto || sinAcentos(`${i.codigo} ${i.pregunta} ${i.que_medimos} ${i.nombre_indicador}`).includes(texto))) : []
  // Avance sobre lo que le corresponde al municipio (líneas elegidas y generales), sin importar los filtros
  const propios = datos ? datos.indicadores.filter(i => {
    const lineas = lineasDe(i, datos.ejeLineas)
    return i.activo && (!lineas.length || datos.adoptadas.some(l => lineas.includes(l.idlinea)))
  }) : []
  const cargados = propios.filter(i => conCarga.has(i.id)).length
  const enlace = 'bg-transparent border-none cursor-pointer text-primary text-xs font-bold p-0'

  // Agrupa por línea elegida; los ejes sin línea son generales
  const grupos = []
  if (datos) {
    const elegidas = datos.adoptadas.map(l => l.idlinea)
    const deLinea = (idl) => activos.filter(i => lineasDe(i, datos.ejeLineas).includes(idl))
    if (idLinea) grupos.push({ clave: idLinea, items: deLinea(idLinea) })
    else {
      datos.adoptadas.forEach(l => grupos.push({ clave: l.id, titulo: l.lista_lineas_tematicas?.nombre, items: deLinea(l.idlinea) }))
      grupos.push({ clave: 'generales', titulo: 'Generales', items: activos.filter(i => !lineasDe(i, datos.ejeLineas).length) })
      if (isAdmin) {
        grupos.push({
          clave: 'otras', titulo: 'De líneas que el municipio no eligió',
          items: activos.filter(i => {
            const lineas = lineasDe(i, datos.ejeLineas)
            return lineas.length && !lineas.some(x => elegidas.includes(x))
          }),
        })
      }
    }
  }
  const conItems = grupos.filter(g => g.items.length)

  const tarjeta = (ind) => {
        const historial = datos.mediciones.filter(m => m.id_indicador === ind.id)
        const puedeCargar = isAdmin || (profile?.role === 'tecnico_municipal' && ind.municipio_carga)
        // Se muestra el último dato y lo que requiere atención; el resto queda plegado
        const visibles = abiertos[ind.id] ? historial : historial.filter((m, i) => i === 0 || m.estado !== 'aprobado')
        const ocultos = historial.length - historial.filter((m, i) => i === 0 || m.estado !== 'aprobado').length
        return (
          <article key={ind.id} className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 p-4 space-y-2">
            <div className="flex flex-col sm:flex-row justify-between gap-2">
              <div>
                <p className="text-xs text-on-surface-variant m-0">{datos.nombreCategoria.get(ind.id_eje)} · {TIPOS[ind.tipo_respuesta]}</p>
                <p className="font-semibold m-0">{ind.pregunta}</p>
              </div>
              {puedeCargar && vigente && (
                <button type="button" className={`${BOTON} shrink-0 self-start`}
                  onClick={() => setForm({ indicador: ind, anterior: ind.lectura === 'situacion' ? historial[0] : null })}>
                  Cargar dato
                </button>
              )}
            </div>
            {!historial.length && <p className="text-xs text-outline m-0">Sin datos todavía</p>}
            {visibles.map(m => {
              const periodo = datos.periodos.find(p => p.id === m.id_periodo)
              const congelado = periodo?.cerrado && m.estado === 'aprobado'
              const editable = !congelado && puedeCargar && (isAdmin || m.estado !== 'aprobado')
              return (
                <div key={m.id} className="border-t border-outline-variant/20 pt-2 text-sm space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong>{formatearValor(ind, m.valor, datos.escala)}</strong>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${ESTADOS_MEDICION[m.estado].clases}`}>{ESTADOS_MEDICION[m.estado].label}</span>
                    <span className="text-xs text-on-surface-variant">{fechaCorta(m.fecha_dato)} · {periodo?.nombre}</span>
                  </div>
                  {m.detalle && <p className="text-xs m-0">{m.detalle}</p>}
                  {m.fuente && <p className="text-xs text-on-surface-variant m-0">Fuente: {m.fuente}</p>}
                  {m.estado === 'observado' && m.observacion_revision && <p className="text-xs text-error m-0">Observación: {m.observacion_revision}</p>}
                  <div className="flex flex-wrap gap-3">
                    {m.adjunto_url && <button type="button" className={enlace} onClick={() => setAdjunto(m.adjunto_url)}>Ver evidencia</button>}
                    {editable && <button type="button" className={enlace} onClick={() => setForm({ indicador: ind, medicion: m })}>Editar</button>}
                    {isAdmin && !congelado && <>
                      {m.estado !== 'aprobado' && <button type="button" className={enlace} onClick={() => revisar(m, 'aprobado')}>Aprobar</button>}
                      {m.estado !== 'observado' && <button type="button" className={enlace} onClick={() => revisar(m, 'observado')}>Observar</button>}
                      <button type="button" className={`${enlace} !text-error`} onClick={() => eliminar(m)}>Eliminar</button>
                    </>}
                  </div>
                </div>
              )
            })}
            {ocultos > 0 && (
              <button type="button" className={enlace} aria-expanded={!!abiertos[ind.id]}
                onClick={() => setAbiertos(a => ({ ...a, [ind.id]: !a[ind.id] }))}>
                {abiertos[ind.id] ? 'Ocultar historial' : `Ver historial (${ocultos} más)`}
              </button>
            )}
          </article>
        )
      }

  return (
    <div className="space-y-4">
      {!datos && !aviso && <p className="text-on-surface-variant m-0">Cargando…</p>}
      {datos && (
        <p className="text-xs text-on-surface-variant m-0">
          {!idLinea && <strong>{datos.muni.nombre} · </strong>}
          {vigente ? `Lo que cargues entra en: ${vigente.nombre} (corte ${fechaCorta(vigente.fecha_corte)})` : 'No hay un período abierto'}
        </p>
      )}
      {datos && !idLinea && <>
        <div>
          <p className="text-sm font-bold m-0 mb-1">{cargados} de {propios.length} indicadores con dato</p>
          <div className="h-2 max-w-[480px] rounded-full bg-surface-container-high overflow-hidden" aria-hidden="true">
            <div className="h-full rounded-full bg-primary" style={{ width: `${propios.length ? (cargados / propios.length) * 100 : 0}%` }} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <input type="search" aria-label="Buscar indicador" placeholder="Buscar indicador…" className={`${CAMPO} sm:!w-80`}
            value={busqueda} onChange={e => setBusqueda(e.target.value)} />
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={soloSinDato} onChange={e => setSoloSinDato(e.target.checked)} />
            Solo sin dato
          </label>
        </div>
        <FiltrosCategorias categorias={datos.categorias} filtros={filtros} setFiltros={setFiltros} />
      </>}
      {datos && !conItems.length && (
        <p className="text-on-surface-variant m-0">
          {idLinea ? 'Todavía no hay indicadores para esta línea.'
            : propios.length ? 'Ningún indicador coincide con la búsqueda o los filtros.' : 'No hay indicadores habilitados para este municipio.'}
        </p>
      )}
      {conItems.map(g => (g.titulo ? (
        <details key={g.clave} open={g.clave !== 'otras' || !!texto}>
          <summary className="cursor-pointer text-title-md font-bold text-primary py-1">{g.titulo} ({g.items.length})</summary>
          <div className="space-y-3 mt-3">{g.items.map(tarjeta)}</div>
        </details>
      ) : (
        <section key={g.clave} className="space-y-3">{g.items.map(tarjeta)}</section>
      )))}
      {form && (
        <FormMedicion {...form} escala={datos.escala} idMunicipio={idMunicipio} onClose={() => setForm(null)} onGuardar={guardar} />
      )}
      {adjunto && <VisorAdjunto adjunto={adjunto} onClose={() => setAdjunto(null)} />}
      {aviso && (
        <div role="status" className={`fixed top-4 right-4 z-[80] px-4 py-3 rounded-xl shadow-lg text-sm font-semibold ${
          aviso.tipo === 'error' ? 'bg-error-container text-on-error-container' : 'bg-primary-container text-on-primary-container'
        }`}>
          {aviso.texto}
        </div>
      )}
    </div>
  )
}
