import { useEffect, useMemo, useState } from 'react'
import {
  campoVacio, crearEvento, actualizarEvento, eliminarEvento, guardarEventoValores, isoDia,
} from '../lib/agentes'
import CampoPersonalizadoInput from './CampoPersonalizadoInput'

export default function EventoModal({ evento, fechaInicial, eventoCampos, valores, onClose, onGuardado }) {
  const esNuevo = !evento?.id

  const camposActivos = useMemo(() => {
    return [...eventoCampos]
      .filter(c => c.activo !== false || (valores && Object.prototype.hasOwnProperty.call(valores, c.id)))
      .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0) || a.id - b.id)
  }, [eventoCampos, valores])

  const [form, setForm] = useState(() => ({
    titulo: evento?.titulo || '',
    fecha: evento?.fecha || fechaInicial || isoDia(new Date()),
    descripcion: evento?.descripcion || '',
  }))
  const [valoresForm, setValoresForm] = useState(() => ({ ...(valores || {}) }))
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !guardando) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, guardando])

  const setValorCampo = (idCampo, valor) => {
    setValoresForm(prev => ({ ...prev, [idCampo]: valor }))
  }

  const guardar = async (e) => {
    if (e?.preventDefault) e.preventDefault()
    if (!form.titulo.trim()) { setError('El título es obligatorio'); return }
    if (!form.fecha) { setError('La fecha es obligatoria'); return }
    for (const campo of camposActivos) {
      if (!campo.requerido) continue
      if (campoVacio(campo, valoresForm[campo.id])) {
        setError(`Completá el campo requerido "${campo.nombre}"`)
        return
      }
    }

    setError(null)
    setGuardando(true)
    try {
      const payload = {
        titulo: form.titulo.trim(),
        fecha: form.fecha,
        descripcion: form.descripcion.trim() || null,
      }
      let idEvento = evento?.id
      if (idEvento) {
        await actualizarEvento(idEvento, payload)
      } else {
        const creado = await crearEvento(payload)
        if (!creado?.id) throw new Error('No se pudo crear el evento')
        idEvento = creado.id
      }
      await guardarEventoValores(idEvento, camposActivos, valoresForm, valores || {})
      await onGuardado()
      onClose()
    } catch (err) {
      console.error('Error guardando evento:', err)
      setError(err.message || 'No se pudo guardar el evento')
    } finally {
      setGuardando(false)
    }
  }

  const borrar = async () => {
    if (!evento?.id) return
    if (!window.confirm(`¿Eliminar el evento "${evento.titulo}"?`)) return
    setGuardando(true)
    try {
      await eliminarEvento(evento.id)
      await onGuardado()
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={() => { if (!guardando) onClose() }}
    >
      <div
        className="bg-surface-container-lowest rounded-2xl shadow-xl border border-outline-variant w-full max-w-[560px] max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-outline-variant/40">
          <div className="flex items-center gap-2 min-w-0">
            <span className="material-symbols-outlined text-primary text-[22px]">event</span>
            <h2 className="font-bold text-on-surface text-lg truncate">{esNuevo ? 'Nuevo evento' : 'Editar evento'}</h2>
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

        <form onSubmit={guardar} className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="flex items-start gap-2 bg-error-container text-on-error-container border border-error/30 rounded-xl px-4 py-3 text-sm font-semibold">
              <span className="material-symbols-outlined text-[20px]">error</span>
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-label-md text-on-surface font-semibold mb-1.5" htmlFor="evTitulo">Título *</label>
            <input
              id="evTitulo"
              required
              autoFocus
              placeholder="Ej: Reunión con el municipio"
              className="w-full p-3 bg-surface-container rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm"
              value={form.titulo}
              onChange={(e) => setForm(prev => ({ ...prev, titulo: e.target.value }))}
            />
          </div>

          <div>
            <label className="block text-label-md text-on-surface font-semibold mb-1.5" htmlFor="evFecha">Fecha *</label>
            <input
              id="evFecha"
              type="date"
              required
              className="w-full p-3 bg-surface-container rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm"
              value={form.fecha}
              onChange={(e) => setForm(prev => ({ ...prev, fecha: e.target.value }))}
            />
          </div>

          <div>
            <label className="block text-label-md text-on-surface font-semibold mb-1.5" htmlFor="evDescripcion">Descripción</label>
            <textarea
              id="evDescripcion"
              rows="3"
              placeholder="Detalle del evento"
              className="w-full p-3 bg-surface-container rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm resize-y"
              value={form.descripcion}
              onChange={(e) => setForm(prev => ({ ...prev, descripcion: e.target.value }))}
            />
          </div>

          {camposActivos.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">Formulario del evento</h3>
              <div className="bg-surface-container/60 rounded-2xl border border-outline-variant/40 p-4 space-y-4">
                {camposActivos.map(campo => (
                  <div key={campo.id}>
                    <label className="block text-label-md text-on-surface font-semibold mb-1.5">
                      {campo.nombre}{campo.requerido ? ' *' : ''}
                    </label>
                    <CampoPersonalizadoInput
                      campo={campo}
                      valor={valoresForm[campo.id]}
                      onChange={(v) => setValorCampo(campo.id, v)}
                    />
                  </div>
                ))}
              </div>
            </section>
          )}
        </form>

        <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-outline-variant/40 bg-surface-container-lowest">
          <div>
            {!esNuevo && (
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
              disabled={guardando || !form.titulo.trim() || !form.fecha}
              className="px-4 py-2 rounded-xl bg-primary text-on-primary hover:bg-primary-container text-sm font-bold transition-all active:scale-95 border-none cursor-pointer disabled:opacity-50 flex items-center gap-2"
            >
              {guardando && <span className="material-symbols-outlined text-[18px] animate-spin">sync</span>}
              {guardando ? 'Guardando...' : esNuevo ? 'Crear evento' : 'Guardar cambios'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
