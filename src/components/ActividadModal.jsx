import { useEffect, useMemo, useRef, useState } from 'react'
import {
  TIPOS_ACTIVIDAD, TIPOS_ENTIDAD, PRIORIDADES,
  crearActividad, actualizarActividad, eliminarActividad,
  guardarValores, guardarDependencias, creaCiclo, subirAdjunto, eliminarAdjunto, abrirAdjunto,
} from '../lib/agentes'
import { fechaCorta } from '../lib/indicadores'

const estaVacio = (campo, valor) => {
  if (valor === undefined || valor === null || valor === '') return true
  if (campo.tipo === 'texto') return typeof valor === 'string' && valor.trim() === ''
  if (campo.tipo === 'checklist') {
    const items = campo.config?.items || []
    return items.some(item => !(valor && valor[item] === true))
  }
  return false
}

export default function ActividadModal({
  actividad, estados, campos, actividades, dependencias, valores,
  adjuntos, municipios, onClose, onGuardado,
}) {
  const esNueva = !actividad
  const inputArchivo = useRef(null)

  const estadosOrdenados = useMemo(
    () => [...estados]
      .filter(e => e.activo !== false || Number(e.id) === Number(actividad?.id_estado))
      .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0) || a.id - b.id),
    [estados, actividad]
  )

  const camposActivos = useMemo(() => {
    return [...campos]
      .filter(c => c.activo !== false || (valores && Object.prototype.hasOwnProperty.call(valores, c.id)))
      .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0) || a.id - b.id)
  }, [campos, valores])

  const [form, setForm] = useState(() => ({
    titulo: actividad?.titulo || '',
    descripcion: actividad?.descripcion || '',
    id_estado: actividad?.id_estado ?? estadosOrdenados[0]?.id ?? '',
    prioridad: actividad?.prioridad || 'media',
    tipo: actividad?.tipo || 'otro',
    fecha_inicio: actividad?.fecha_inicio || '',
    fecha_fin: actividad?.fecha_fin || '',
    idmunicipio: actividad?.idmunicipio ?? '',
    entidad_tipo: actividad?.entidad_tipo || '',
    entidad_label: actividad?.entidad_label || '',
  }))

  const [valoresForm, setValoresForm] = useState(() => ({ ...(valores || {}) }))
  const [depsSel, setDepsSel] = useState(() =>
    dependencias
      .filter(d => Number(d.id_actividad) === Number(actividad?.id))
      .map(d => Number(d.id_depende_de))
  )
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState(null)
  const [subiendo, setSubiendo] = useState(false)
  const [errorAdjunto, setErrorAdjunto] = useState(null)

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !guardando) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, guardando])

  const adjuntosAct = (adjuntos || []).filter(a => Number(a.id_actividad) === Number(actividad?.id))

  const candidatasDep = useMemo(() => {
    return [...actividades]
      .filter(a => Number(a.id) !== Number(actividad?.id))
      .sort((a, b) => String(a.fecha_inicio || '9999').localeCompare(String(b.fecha_inicio || '9999')))
  }, [actividades, actividad])

  const setValorCampo = (idCampo, valor) => {
    setValoresForm(prev => ({ ...prev, [idCampo]: valor }))
  }

  const toggleDependencia = (id) => {
    setDepsSel(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
  }

  const toggleCheck = (campo, item) => {
    const actual = (valoresForm[campo.id] && typeof valoresForm[campo.id] === 'object') ? valoresForm[campo.id] : {}
    setValorCampo(campo.id, { ...actual, [item]: !actual[item] })
  }

  const guardar = async (e) => {
    e.preventDefault()
    if (!form.titulo.trim()) { setError('El título es obligatorio'); return }
    if (form.fecha_inicio && form.fecha_fin && form.fecha_fin < form.fecha_inicio) {
      setError('La fecha de fin no puede ser anterior a la fecha de inicio')
      return
    }
    for (const campo of camposActivos) {
      if (!campo.requerido) continue
      if (estaVacio(campo, valoresForm[campo.id])) {
        setError(`Completá el campo requerido "${campo.nombre}"`)
        return
      }
    }
    if (actividad && creaCiclo(actividad.id, depsSel, dependencias)) {
      setError('Las dependencias seleccionadas generan un ciclo')
      return
    }

    setError(null)
    setGuardando(true)
    try {
      const payload = {
        titulo: form.titulo.trim(),
        descripcion: form.descripcion.trim() || null,
        id_estado: form.id_estado ? Number(form.id_estado) : null,
        prioridad: form.prioridad,
        tipo: form.tipo,
        fecha_inicio: form.fecha_inicio || null,
        fecha_fin: form.fecha_fin || null,
        idmunicipio: form.idmunicipio ? Number(form.idmunicipio) : null,
        entidad_tipo: form.entidad_tipo || null,
        entidad_label: form.entidad_label.trim() || null,
      }

      let idActividad = actividad?.id
      if (idActividad) {
        await actualizarActividad(idActividad, payload)
      } else {
        const nueva = await crearActividad(payload)
        if (!nueva?.id) throw new Error('No se pudo crear la actividad')
        idActividad = nueva.id
      }

      await guardarValores(idActividad, camposActivos, valoresForm, valores || {})
      await guardarDependencias(idActividad, depsSel, dependencias)

      await onGuardado()
      onClose()
    } catch (err) {
      console.error('Error guardando actividad:', err)
      setError(err.message || 'No se pudo guardar la actividad')
    } finally {
      setGuardando(false)
    }
  }

  const borrar = async () => {
    if (!actividad?.id) return
    const ok = window.confirm(`¿Eliminar la actividad "${actividad.titulo}"?\nSe borran sus dependencias, valores y adjuntos.`)
    if (!ok) return
    setGuardando(true)
    try {
      await eliminarActividad(actividad.id)
      await onGuardado()
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setGuardando(false)
    }
  }

  const subir = async (e) => {
    const files = Array.from(e.target.files || [])
    if (!files.length || !actividad?.id) return
    setErrorAdjunto(null)
    setSubiendo(true)
    try {
      for (const file of files) {
        await subirAdjunto(actividad.id, file)
      }
      await onGuardado()
    } catch (err) {
      console.error('Error subiendo adjunto:', err)
      setErrorAdjunto(err.message)
    } finally {
      setSubiendo(false)
      if (inputArchivo.current) inputArchivo.current.value = ''
    }
  }

  const borrarAdjunto = async (adjunto) => {
    if (!window.confirm(`¿Eliminar el adjunto "${adjunto.nombre}"?`)) return
    setErrorAdjunto(null)
    try {
      await eliminarAdjunto(adjunto)
      await onGuardado()
    } catch (err) {
      setErrorAdjunto(err.message)
    }
  }

  const abrir = async (adjunto) => {
    setErrorAdjunto(null)
    try {
      await abrirAdjunto(adjunto)
    } catch (err) {
      setErrorAdjunto(err.message)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={() => { if (!guardando) onClose() }}
    >
      <div
        className="bg-surface-container-lowest rounded-2xl shadow-xl border border-outline-variant w-full max-w-[760px] max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-outline-variant/40">
          <div className="flex items-center gap-2 min-w-0">
            <span className="material-symbols-outlined text-primary text-[22px]">assignment</span>
            <h2 className="font-bold text-on-surface text-lg truncate">
              {esNueva ? 'Nueva actividad' : 'Editar actividad'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-9 h-9 rounded-full bg-surface-container hover:bg-surface-container-high border-none cursor-pointer flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-[20px] text-on-surface-variant">close</span>
          </button>
        </div>

        <form onSubmit={guardar} className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="flex items-start gap-2 bg-error-container text-on-error-container border border-error/30 rounded-xl px-4 py-3 text-sm font-semibold">
              <span className="material-symbols-outlined text-[20px]">error</span>
              <span>{error}</span>
            </div>
          )}

          {/* Datos básicos */}
          <section className="space-y-4">
            <div>
              <label className="block text-label-md text-on-surface font-semibold mb-1.5" htmlFor="actTitulo">Título *</label>
              <input
                id="actTitulo"
                required
                autoFocus
                placeholder="Ej: Relevamiento en municipio X"
                className="w-full p-3 bg-surface-container rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm"
                value={form.titulo}
                onChange={(e) => setForm(prev => ({ ...prev, titulo: e.target.value }))}
              />
            </div>

            <div>
              <label className="block text-label-md text-on-surface font-semibold mb-1.5" htmlFor="actDescripcion">Descripción</label>
              <textarea
                id="actDescripcion"
                rows="3"
                placeholder="Detalle de la actividad"
                className="w-full p-3 bg-surface-container rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm resize-y"
                value={form.descripcion}
                onChange={(e) => setForm(prev => ({ ...prev, descripcion: e.target.value }))}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-label-md text-on-surface font-semibold mb-1.5" htmlFor="actEstado">Estado / etapa</label>
                <select
                  id="actEstado"
                  className="w-full p-3 bg-surface-container rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm cursor-pointer"
                  value={form.id_estado}
                  onChange={(e) => setForm(prev => ({ ...prev, id_estado: e.target.value }))}
                >
                  <option value="">Sin estado</option>
                  {estadosOrdenados.map(e => <option key={e.id} value={e.id}>{e.nombre}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-label-md text-on-surface font-semibold mb-1.5" htmlFor="actPrioridad">Prioridad</label>
                <select
                  id="actPrioridad"
                  className="w-full p-3 bg-surface-container rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm cursor-pointer"
                  value={form.prioridad}
                  onChange={(e) => setForm(prev => ({ ...prev, prioridad: e.target.value }))}
                >
                  {PRIORIDADES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-label-md text-on-surface font-semibold mb-1.5" htmlFor="actTipo">Tipo</label>
                <select
                  id="actTipo"
                  className="w-full p-3 bg-surface-container rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm cursor-pointer"
                  value={form.tipo}
                  onChange={(e) => setForm(prev => ({ ...prev, tipo: e.target.value }))}
                >
                  {TIPOS_ACTIVIDAD.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-label-md text-on-surface font-semibold mb-1.5" htmlFor="actInicio">Fecha de inicio</label>
                <input
                  id="actInicio"
                  type="date"
                  className="w-full p-3 bg-surface-container rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm"
                  value={form.fecha_inicio}
                  onChange={(e) => setForm(prev => ({ ...prev, fecha_inicio: e.target.value }))}
                />
              </div>
              <div>
                <label className="block text-label-md text-on-surface font-semibold mb-1.5" htmlFor="actFin">Fecha de fin</label>
                <input
                  id="actFin"
                  type="date"
                  className="w-full p-3 bg-surface-container rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm"
                  value={form.fecha_fin}
                  onChange={(e) => setForm(prev => ({ ...prev, fecha_fin: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-label-md text-on-surface font-semibold mb-1.5" htmlFor="actMunicipio">Municipio</label>
                <select
                  id="actMunicipio"
                  className="w-full p-3 bg-surface-container rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm cursor-pointer"
                  value={form.idmunicipio}
                  onChange={(e) => setForm(prev => ({ ...prev, idmunicipio: e.target.value }))}
                >
                  <option value="">Sin municipio</option>
                  {municipios.map(m => <option key={m.id} value={m.id}>{m.nombre}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-label-md text-on-surface font-semibold mb-1.5" htmlFor="actEntidadTipo">Entidad vinculada</label>
                <select
                  id="actEntidadTipo"
                  className="w-full p-3 bg-surface-container rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm cursor-pointer"
                  value={form.entidad_tipo}
                  onChange={(e) => setForm(prev => ({ ...prev, entidad_tipo: e.target.value }))}
                >
                  <option value="">Sin vínculo</option>
                  {TIPOS_ENTIDAD.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-label-md text-on-surface font-semibold mb-1.5" htmlFor="actEntidadLabel">Referencia</label>
                <input
                  id="actEntidadLabel"
                  placeholder="Ej: Indicador 12"
                  disabled={!form.entidad_tipo}
                  className="w-full p-3 bg-surface-container rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm disabled:opacity-50"
                  value={form.entidad_label}
                  onChange={(e) => setForm(prev => ({ ...prev, entidad_label: e.target.value }))}
                />
              </div>
            </div>
          </section>

          {/* Campos personalizados */}
          {camposActivos.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">Formulario de la actividad</h3>
              <div className="bg-surface-container/60 rounded-2xl border border-outline-variant/40 p-4 space-y-4">
                {camposActivos.map(campo => {
                  const valor = valoresForm[campo.id]
                  return (
                    <div key={campo.id}>
                      <label className="block text-label-md text-on-surface font-semibold mb-1.5">
                        {campo.nombre}{campo.requerido ? ' *' : ''}
                      </label>
                      {campo.tipo === 'texto' && (
                        <input
                          type="text"
                          className="w-full p-3 bg-surface-container-lowest rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm"
                          value={typeof valor === 'string' ? valor : ''}
                          onChange={(e) => setValorCampo(campo.id, e.target.value)}
                        />
                      )}
                      {campo.tipo === 'numero' && (
                        <input
                          type="number"
                          className="w-full p-3 bg-surface-container-lowest rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm"
                          value={valor ?? ''}
                          onChange={(e) => setValorCampo(campo.id, e.target.value === '' ? '' : Number(e.target.value))}
                        />
                      )}
                      {campo.tipo === 'fecha' && (
                        <input
                          type="date"
                          className="w-full p-3 bg-surface-container-lowest rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm"
                          value={typeof valor === 'string' ? valor : ''}
                          onChange={(e) => setValorCampo(campo.id, e.target.value)}
                        />
                      )}
                      {campo.tipo === 'opcion' && (
                        <select
                          className="w-full p-3 bg-surface-container-lowest rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm cursor-pointer"
                          value={typeof valor === 'string' ? valor : ''}
                          onChange={(e) => setValorCampo(campo.id, e.target.value)}
                        >
                          <option value="">Seleccionar…</option>
                          {(campo.config?.opciones || []).map(op => <option key={op} value={op}>{op}</option>)}
                        </select>
                      )}
                      {campo.tipo === 'boolean' && (
                        <select
                          className="w-full p-3 bg-surface-container-lowest rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm cursor-pointer"
                          value={valor === true ? 'true' : valor === false ? 'false' : ''}
                          onChange={(e) => setValorCampo(campo.id, e.target.value === '' ? undefined : e.target.value === 'true')}
                        >
                          <option value="">Sin definir</option>
                          <option value="true">Sí</option>
                          <option value="false">No</option>
                        </select>
                      )}
                      {campo.tipo === 'checklist' && (() => {
                        const items = campo.config?.items || []
                        const hechos = items.filter(it => valor && valor[it] === true).length
                        return (
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-2 text-[11px] font-semibold text-on-surface-variant">
                              <span>{hechos} de {items.length} completados</span>
                              <div className="flex-1 h-1.5 rounded-full bg-surface-container-high overflow-hidden">
                                <div
                                  className="h-full bg-primary rounded-full transition-all"
                                  style={{ width: items.length ? `${(hechos / items.length) * 100}%` : '0%' }}
                                />
                              </div>
                            </div>
                            {items.map(item => (
                              <label key={item} className="flex items-center gap-2.5 text-sm cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  className="rounded text-primary border-outline-variant/50 focus:ring-primary"
                                  checked={!!(valor && valor[item] === true)}
                                  onChange={() => toggleCheck(campo, item)}
                                />
                                <span className={valor && valor[item] ? 'text-outline line-through' : 'text-on-surface'}>{item}</span>
                              </label>
                            ))}
                          </div>
                        )
                      })()}
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          {/* Dependencias */}
          {candidatasDep.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                Depende de (Gantt)
              </h3>
              <div className="bg-surface-container/60 rounded-2xl border border-outline-variant/40 p-3 max-h-44 overflow-y-auto space-y-1">
                {candidatasDep.map(a => (
                  <label key={a.id} className="flex items-center gap-2.5 text-sm cursor-pointer select-none px-2 py-1.5 rounded-lg hover:bg-surface-container">
                    <input
                      type="checkbox"
                      className="rounded text-primary border-outline-variant/50 focus:ring-primary"
                      checked={depsSel.includes(Number(a.id))}
                      onChange={() => toggleDependencia(Number(a.id))}
                    />
                    <span className="flex-1 truncate text-on-surface">{a.titulo}</span>
                    <span className="text-[11px] text-outline shrink-0">
                      {a.fecha_inicio ? fechaCorta(a.fecha_inicio) : 'sin fecha'}
                    </span>
                  </label>
                ))}
              </div>
            </section>
          )}

          {/* Adjuntos */}
          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">Adjuntos</h3>
            {esNueva ? (
              <p className="text-xs text-on-surface-variant">
                Guardá la actividad para poder subir adjuntos.
              </p>
            ) : (
              <div className="space-y-2">
                {adjuntosAct.length === 0 && (
                  <p className="text-xs text-on-surface-variant">Sin adjuntos.</p>
                )}
                {adjuntosAct.map(adj => (
                  <div key={adj.id} className="flex items-center gap-2 bg-surface-container/60 rounded-xl border border-outline-variant/40 px-3 py-2">
                    <span className="material-symbols-outlined text-[20px] text-primary">attachment</span>
                    <button
                      type="button"
                      onClick={() => abrir(adj)}
                      className="flex-1 text-left text-sm font-semibold text-on-surface hover:text-primary truncate bg-transparent border-none cursor-pointer"
                    >
                      {adj.nombre}
                    </button>
                    <button
                      type="button"
                      onClick={() => borrarAdjunto(adj)}
                      className="text-error/80 hover:text-error text-xs font-bold px-2 py-1 rounded-lg hover:bg-error/10 border-none bg-transparent cursor-pointer"
                    >
                      Eliminar
                    </button>
                  </div>
                ))}
                <div className="flex items-center gap-3">
                  <input
                    ref={inputArchivo}
                    type="file"
                    multiple
                    disabled={subiendo}
                    onChange={subir}
                    className="text-xs text-on-surface-variant file:mr-3 file:px-3 file:py-2 file:rounded-xl file:border-none file:bg-primary file:text-on-primary file:text-xs file:font-bold file:cursor-pointer"
                  />
                  {subiendo && <span className="material-symbols-outlined text-primary animate-spin text-[20px]">sync</span>}
                </div>
                {errorAdjunto && <p className="text-xs font-semibold text-error">{errorAdjunto}</p>}
              </div>
            )}
          </section>
        </form>

        <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-outline-variant/40 bg-surface-container-lowest">
          <div>
            {!esNueva && (
              <button
                type="button"
                onClick={borrar}
                disabled={guardando}
                className="text-error/90 hover:bg-error/10 px-3 py-2 rounded-xl text-sm font-bold border-none bg-transparent cursor-pointer disabled:opacity-50"
              >
                Eliminar
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={guardando}
              className="px-4 py-2 rounded-xl text-on-surface-variant hover:bg-surface-container-high text-sm font-semibold border-none bg-transparent cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={guardar}
              disabled={guardando || !form.titulo.trim()}
              className="px-4 py-2 rounded-xl bg-primary text-on-primary hover:bg-primary-container text-sm font-bold transition-all active:scale-95 border-none cursor-pointer disabled:opacity-50 flex items-center gap-2"
            >
              {guardando && <span className="material-symbols-outlined text-[18px] animate-spin">sync</span>}
              {guardando ? 'Guardando...' : esNueva ? 'Crear actividad' : 'Guardar cambios'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
