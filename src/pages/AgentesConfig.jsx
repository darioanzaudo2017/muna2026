import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import SlideBar from '../components/SlideBar'
import { COLORES_ESTADO, TIPOS_CAMPO } from '../lib/agentes'

const nuevoEstado = (estados) => ({
  id: null,
  nombre: '',
  color: COLORES_ESTADO[1].value,
  orden: estados.reduce((max, e) => Math.max(max, Number(e.orden) || 0), 0) + 1,
  es_final: false,
  activo: true,
})

const TABLA_CAMPO = { actividad: 'agente_campos', evento: 'agente_evento_campos' }

const nuevoCampo = (campos, destino = 'actividad') => ({
  id: null,
  nombre: '',
  tipo: 'texto',
  itemsTexto: '',
  requerido: false,
  orden: campos.reduce((max, c) => Math.max(max, Number(c.orden) || 0), 0) + 1,
  activo: true,
  destino,
})

const campoAForm = (campo, destino = 'actividad') => ({
  id: campo.id,
  nombre: campo.nombre,
  tipo: campo.tipo,
  itemsTexto: (campo.tipo === 'opcion' ? campo.config?.opciones : campo.tipo === 'checklist' ? campo.config?.items : [])?.join('\n') || '',
  requerido: !!campo.requerido,
  orden: campo.orden ?? 0,
  activo: campo.activo !== false,
  destino,
})

const formACampo = (form) => {
  const lineas = form.itemsTexto.split('\n').map(l => l.trim()).filter(Boolean)
  const config = {}
  if (form.tipo === 'opcion') config.opciones = lineas
  if (form.tipo === 'checklist') config.items = lineas
  return {
    nombre: form.nombre.trim(),
    tipo: form.tipo,
    config,
    requerido: form.requerido,
    orden: Number(form.orden) || 0,
    activo: form.activo,
  }
}

export default function AgentesConfig() {
  const navigate = useNavigate()
  const { loading: authLoading, profile: authProfile, isAdmin } = useAuth()

  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [tab, setTab] = useState('estados')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [notification, setNotification] = useState(null)

  const [estados, setEstados] = useState([])
  const [campos, setCampos] = useState([])
  const [eventoCampos, setEventoCampos] = useState([])

  const [estadoModal, setEstadoModal] = useState(null)
  const [campoModal, setCampoModal] = useState(null)
  const [saving, setSaving] = useState(false)

  const showNotification = (message, type = 'success') => {
    setNotification({ message, type })
    setTimeout(() => setNotification(null), 4000)
  }

  const cargar = async () => {
    try {
      const [estadosRes, camposRes, eventoCamposRes] = await Promise.all([
        supabase.from('agente_estados').select('*').order('orden').order('id'),
        supabase.from('agente_campos').select('*').order('orden').order('id'),
        supabase.from('agente_evento_campos').select('*').order('orden').order('id'),
      ])
      if (estadosRes.error) throw estadosRes.error
      if (camposRes.error) throw camposRes.error
      if (eventoCamposRes.error) throw eventoCamposRes.error
      setEstados(estadosRes.data || [])
      setCampos(camposRes.data || [])
      setEventoCampos(eventoCamposRes.data || [])
      setError(null)
    } catch (err) {
      console.error('Error cargando configuración de actividades:', err)
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (authLoading || !isAdmin) return
    let activo = true
    Promise.all([
      supabase.from('agente_estados').select('*').order('orden').order('id'),
      supabase.from('agente_campos').select('*').order('orden').order('id'),
      supabase.from('agente_evento_campos').select('*').order('orden').order('id'),
    ])
      .then(([estadosRes, camposRes, eventoCamposRes]) => {
        if (!activo) return
        if (estadosRes.error) throw estadosRes.error
        if (camposRes.error) throw camposRes.error
        if (eventoCamposRes.error) throw eventoCamposRes.error
        setEstados(estadosRes.data || [])
        setCampos(camposRes.data || [])
        setEventoCampos(eventoCamposRes.data || [])
        setError(null)
        setLoading(false)
      })
      .catch(err => {
        if (!activo) return
        console.error('Error cargando configuración de actividades:', err)
        setError(err.message)
        setLoading(false)
      })
    return () => { activo = false }
  }, [authLoading, isAdmin])

  // ----- Estados -----
  const guardarEstado = async (e) => {
    e.preventDefault()
    if (!estadoModal.nombre.trim()) return
    setSaving(true)
    try {
      const payload = {
        nombre: estadoModal.nombre.trim(),
        color: estadoModal.color,
        orden: Number(estadoModal.orden) || 0,
        es_final: !!estadoModal.es_final,
        activo: !!estadoModal.activo,
      }
      if (estadoModal.id) {
        const { data, error: err } = await supabase
          .from('agente_estados')
          .update(payload)
          .eq('id', estadoModal.id)
          .select()
          .maybeSingle()
        if (err) throw err
        setEstados(prev => prev.map(x => x.id === estadoModal.id ? data : x))
        showNotification('Estado actualizado')
      } else {
        const { data, error: err } = await supabase.from('agente_estados').insert(payload).select().maybeSingle()
        if (err) throw err
        setEstados(prev => [...prev, data])
        showNotification('Estado creado')
      }
      setEstadoModal(null)
    } catch (err) {
      console.error('Error guardando estado:', err)
      showNotification('Error al guardar: ' + err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const eliminarEstado = async (estado) => {
    const ok = window.confirm(`¿Eliminar el estado "${estado.nombre}"?\nLas actividades que lo tengan quedarán sin estado.`)
    if (!ok) return
    try {
      const { error: err } = await supabase.from('agente_estados').delete().eq('id', estado.id)
      if (err) throw err
      setEstados(prev => prev.filter(x => x.id !== estado.id))
      showNotification('Estado eliminado')
    } catch (err) {
      showNotification('Error al eliminar: ' + err.message, 'error')
    }
  }

  // ----- Campos -----
  const guardarCampo = async (e) => {
    e.preventDefault()
    if (!campoModal.nombre.trim()) return
    if ((campoModal.tipo === 'opcion' || campoModal.tipo === 'checklist') &&
        !campoModal.itemsTexto.split('\n').some(l => l.trim())) {
      showNotification('Cargá al menos una opción o ítem', 'error')
      return
    }
    setSaving(true)
    try {
      const esEvento = campoModal.destino === 'evento'
      const tabla = TABLA_CAMPO[esEvento ? 'evento' : 'actividad']
      const setLista = esEvento ? setEventoCampos : setCampos
      const payload = formACampo(campoModal)
      if (campoModal.id) {
        const { data, error: err } = await supabase
          .from(tabla)
          .update(payload)
          .eq('id', campoModal.id)
          .select()
          .maybeSingle()
        if (err) throw err
        setLista(prev => prev.map(x => x.id === campoModal.id ? data : x))
        showNotification('Campo actualizado')
      } else {
        const { data, error: err } = await supabase.from(tabla).insert(payload).select().maybeSingle()
        if (err) throw err
        setLista(prev => [...prev, data])
        showNotification('Campo creado')
      }
      setCampoModal(null)
    } catch (err) {
      console.error('Error guardando campo:', err)
      showNotification('Error al guardar: ' + err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const eliminarCampo = async (campo, destino = 'actividad') => {
    const ok = window.confirm(`¿Eliminar el campo "${campo.nombre}"?\nSe borran los valores cargados por los agentes para este campo.`)
    if (!ok) return
    try {
      const esEvento = destino === 'evento'
      const tabla = TABLA_CAMPO[esEvento ? 'evento' : 'actividad']
      const setLista = esEvento ? setEventoCampos : setCampos
      const { error: err } = await supabase.from(tabla).delete().eq('id', campo.id)
      if (err) throw err
      setLista(prev => prev.filter(x => x.id !== campo.id))
      showNotification('Campo eliminado')
    } catch (err) {
      showNotification('Error al eliminar: ' + err.message, 'error')
    }
  }

  if (!authLoading && (!authProfile || !isAdmin)) {
    return (
      <div className="flex h-screen bg-surface items-center justify-center p-6">
        <div className="text-center max-w-md bg-surface-container-lowest p-8 rounded-3xl border border-outline-variant shadow-custom-md">
          <span className="material-symbols-outlined text-error text-[48px] mb-4">block</span>
          <h2 className="text-title-lg font-bold text-on-surface mb-2">Acceso Restringido</h2>
          <p className="text-body-md text-on-surface-variant mb-6">
            Esta sección es exclusiva para Administradores de la plataforma MUNA.
          </p>
          <button
            onClick={() => navigate('/')}
            className="w-full bg-primary text-on-primary py-3 rounded-xl font-bold cursor-pointer hover:bg-primary-container transition-all"
          >
            Volver al Inicio
          </button>
        </div>
      </div>
    )
  }

  const destinoCampos = tab === 'campos_evento' ? 'evento' : 'actividad'
  const listaCampos = destinoCampos === 'evento' ? eventoCampos : campos

  return (
    <div className="flex h-screen overflow-hidden bg-surface text-on-surface">
      {notification && (
        <div className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-xl shadow-custom-md flex items-center gap-3 animate-fade-in border ${
          notification.type === 'error'
            ? 'bg-error-container text-on-error-container border-error/20'
            : 'bg-primary-container text-on-primary-container border-primary/20'
        }`}>
          <span className="material-symbols-outlined text-[20px]">
            {notification.type === 'error' ? 'error' : 'check_circle'}
          </span>
          <span className="text-sm font-semibold">{notification.message}</span>
        </div>
      )}

      <SlideBar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden md:ml-64">
        <header className="h-16 border-b border-outline-variant/30 flex items-center justify-between px-4 sm:px-8 bg-surface-container-lowest flex-shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="lg:hidden p-2 rounded-xl text-on-surface-variant hover:bg-surface-container cursor-pointer border-none bg-transparent"
              title="Alternar menú lateral"
            >
              <span className="material-symbols-outlined text-[24px]">menu</span>
            </button>
            <div className="flex items-center gap-2.5">
              <span className="material-symbols-outlined text-primary text-[26px]">checklist</span>
              <div>
                <h1 className="text-title-md font-bold text-on-surface leading-none">Configuración de Actividades</h1>
                <p className="text-xs text-on-surface-variant mt-0.5 hidden sm:block">
                  Estados y campos personalizados del backlog de agentes
                </p>
              </div>
            </div>
          </div>
          <button
            onClick={() => {
              if (tab === 'estados') setEstadoModal(nuevoEstado(estados))
              else if (tab === 'campos_evento') setCampoModal(nuevoCampo(eventoCampos, 'evento'))
              else setCampoModal(nuevoCampo(campos, 'actividad'))
            }}
            className="bg-primary hover:bg-primary/90 text-on-primary px-4 py-2 rounded-xl font-label-md text-label-md font-bold flex items-center gap-2 shadow-custom-sm transition-all active:scale-95 cursor-pointer border-none"
          >
            <span className="material-symbols-outlined text-[20px]">add</span>
            <span className="hidden sm:inline">{tab === 'estados' ? 'Nuevo Estado' : tab === 'campos_evento' ? 'Nuevo Campo de Evento' : 'Nuevo Campo'}</span>
            <span className="sm:hidden">Nuevo</span>
          </button>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-8 space-y-6">
          {/* Tabs */}
          <div className="flex gap-2 bg-surface-container-lowest p-1.5 rounded-2xl border border-outline-variant/30 w-fit">
            {[
              { id: 'estados', label: 'Estados / Etapas', icon: 'view_kanban' },
              { id: 'campos', label: 'Campos de actividades', icon: 'assignment' },
              { id: 'campos_evento', label: 'Campos de eventos', icon: 'event' },
            ].map(t => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl border-none cursor-pointer text-sm font-bold transition-all ${
                  tab === t.id
                    ? 'bg-primary text-on-primary shadow-custom-sm'
                    : 'bg-transparent text-on-surface-variant hover:bg-surface-container'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">{t.icon}</span>
                {t.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center p-16 space-y-4">
              <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
              <p className="text-sm font-semibold text-on-surface-variant">Cargando configuración...</p>
            </div>
          ) : error ? (
            <div className="bg-error-container/30 border border-error/30 p-6 rounded-2xl text-center space-y-2">
              <span className="material-symbols-outlined text-error text-[36px]">error</span>
              <p className="text-sm font-bold text-on-error-container">{error}</p>
              <button onClick={() => { setLoading(true); cargar() }} className="mt-2 px-4 py-2 bg-primary text-on-primary rounded-xl text-xs font-bold cursor-pointer">
                Reintentar
              </button>
            </div>
          ) : tab === 'estados' ? (
            estados.length === 0 ? (
              <div className="bg-surface-container-lowest p-12 rounded-2xl border border-outline-variant/30 text-center space-y-2">
                <span className="material-symbols-outlined text-outline text-[48px]">view_kanban</span>
                <h3 className="text-title-sm font-bold text-on-surface">Todavía no hay estados</h3>
                <p className="text-body-sm text-on-surface-variant">Creá el primero para armar las columnas del tablero.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {estados.map(estado => (
                  <div key={estado.id} className="bg-surface-container-lowest p-5 rounded-2xl border border-outline-variant/40 shadow-custom-sm space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-4 h-4 rounded-full shrink-0" style={{ backgroundColor: estado.color }} />
                        <h3 className="text-body-lg font-bold text-on-surface truncate">{estado.nombre}</h3>
                      </div>
                      <span className={`text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                        estado.activo !== false ? 'bg-green-100 text-green-800' : 'bg-surface-container-high text-outline'
                      }`}>
                        {estado.activo !== false ? 'Activo' : 'Inactivo'}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-on-surface-variant">
                      <span className="font-mono">Orden {estado.orden}</span>
                      {estado.es_final && (
                        <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary font-semibold">Estado final</span>
                      )}
                    </div>
                    <div className="border-t border-outline-variant/20 pt-3 flex items-center justify-between">
                      <button
                        onClick={() => setEstadoModal({ ...estado, orden: estado.orden ?? 0 })}
                        className="text-primary hover:bg-primary/5 px-3 py-1.5 rounded-xl font-semibold text-sm flex items-center gap-1.5 border-none bg-transparent cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]">edit</span>
                        Editar
                      </button>
                      <button
                        onClick={() => eliminarEstado(estado)}
                        className="text-xs font-semibold px-2.5 py-1 rounded-lg border-none bg-transparent cursor-pointer text-error/80 hover:bg-error/10 hover:text-error"
                      >
                        Eliminar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : (
            listaCampos.length === 0 ? (
              <div className="bg-surface-container-lowest p-12 rounded-2xl border border-outline-variant/30 text-center space-y-2">
                <span className="material-symbols-outlined text-outline text-[48px]">assignment</span>
                <h3 className="text-title-sm font-bold text-on-surface">
                  {destinoCampos === 'evento' ? 'Todavía no hay campos para eventos' : 'Todavía no hay campos personalizados'}
                </h3>
                <p className="text-body-sm text-on-surface-variant">
                  {destinoCampos === 'evento'
                    ? 'Definí campos extra (texto, opción, checklist…) que se completan en el formulario de cada evento.'
                    : 'Definí campos extra (texto, opción, checklist…) que los agentes completan en cada actividad.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {listaCampos.map(campo => {
                  const items = campo.tipo === 'opcion' ? campo.config?.opciones : campo.tipo === 'checklist' ? campo.config?.items : null
                  return (
                    <div key={campo.id} className="bg-surface-container-lowest p-5 rounded-2xl border border-outline-variant/40 shadow-custom-sm space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-body-lg font-bold text-on-surface truncate">{campo.nombre}</h3>
                        <span className={`text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                          campo.activo !== false ? 'bg-green-100 text-green-800' : 'bg-surface-container-high text-outline'
                        }`}>
                          {campo.activo !== false ? 'Activo' : 'Inactivo'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
                        <span className="px-2 py-0.5 rounded-full bg-surface-container-high font-semibold">
                          {TIPOS_CAMPO.find(t => t.value === campo.tipo)?.label || campo.tipo}
                        </span>
                        {campo.requerido && (
                          <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary font-semibold">Requerido</span>
                        )}
                        <span className="font-mono">Orden {campo.orden}</span>
                      </div>
                      {items?.length > 0 && (
                        <p className="text-xs text-on-surface-variant line-clamp-2">
                          {items.length} {campo.tipo === 'checklist' ? 'ítems' : 'opciones'}: {items.join(' · ')}
                        </p>
                      )}
                      <div className="border-t border-outline-variant/20 pt-3 flex items-center justify-between">
                        <button
                          onClick={() => setCampoModal(campoAForm(campo, destinoCampos))}
                          className="text-primary hover:bg-primary/5 px-3 py-1.5 rounded-xl font-semibold text-sm flex items-center gap-1.5 border-none bg-transparent cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[18px]">edit</span>
                          Editar
                        </button>
                        <button
                          onClick={() => eliminarCampo(campo, destinoCampos)}
                          className="text-xs font-semibold px-2.5 py-1 rounded-lg border-none bg-transparent cursor-pointer text-error/80 hover:bg-error/10 hover:text-error"
                        >
                          Eliminar
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          )}
        </main>
      </div>

      {/* MODAL: Estado */}
      {estadoModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-surface-container-lowest rounded-2xl shadow-custom-md border border-outline-variant w-[95%] max-w-[500px] p-6 space-y-4">
            <h2 className="text-headline-md font-bold text-primary">
              {estadoModal.id ? 'Editar Estado' : 'Nuevo Estado'}
            </h2>
            <form onSubmit={guardarEstado} className="space-y-4">
              <div className="space-y-2">
                <label className="block text-label-md text-on-surface font-semibold" htmlFor="estadoNombre">Nombre</label>
                <input
                  id="estadoNombre"
                  required
                  placeholder="Ej: En revisión"
                  className="w-full p-3 bg-surface-container rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm"
                  value={estadoModal.nombre}
                  onChange={(e) => setEstadoModal(prev => ({ ...prev, nombre: e.target.value }))}
                  autoFocus
                />
              </div>
              <div className="space-y-2">
                <span className="block text-label-md text-on-surface font-semibold">Color</span>
                <div className="flex flex-wrap gap-2">
                  {COLORES_ESTADO.map(c => (
                    <button
                      key={c.value}
                      type="button"
                      title={c.label}
                      onClick={() => setEstadoModal(prev => ({ ...prev, color: c.value }))}
                      className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-all ${
                        estadoModal.color === c.value ? 'border-on-surface scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c.value }}
                    />
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <label className="block text-label-md text-on-surface font-semibold" htmlFor="estadoOrden">Orden</label>
                  <input
                    id="estadoOrden"
                    type="number"
                    min="0"
                    className="w-full p-3 bg-surface-container rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm"
                    value={estadoModal.orden}
                    onChange={(e) => setEstadoModal(prev => ({ ...prev, orden: e.target.value }))}
                  />
                </div>
                <div className="flex flex-col justify-end gap-1.5 pb-2">
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      className="rounded text-primary border-outline-variant/50 focus:ring-primary"
                      checked={!!estadoModal.activo}
                      onChange={(e) => setEstadoModal(prev => ({ ...prev, activo: e.target.checked }))}
                    />
                    Activo
                  </label>
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      className="rounded text-primary border-outline-variant/50 focus:ring-primary"
                      checked={!!estadoModal.es_final}
                      onChange={(e) => setEstadoModal(prev => ({ ...prev, es_final: e.target.checked }))}
                    />
                    Estado final
                  </label>
                </div>
              </div>
              <div className="flex gap-3 justify-end pt-2 border-t border-outline-variant/20">
                <button
                  type="button"
                  onClick={() => setEstadoModal(null)}
                  disabled={saving}
                  className="px-4 py-2 rounded-xl text-on-surface-variant hover:bg-surface-container-high text-label-md border-none bg-transparent cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving || !estadoModal.nombre.trim()}
                  className="px-4 py-2 rounded-xl bg-primary text-on-primary hover:bg-primary-container text-label-md font-bold transition-all active:scale-95 border-none cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Guardando...' : estadoModal.id ? 'Guardar Cambios' : 'Crear Estado'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Campo personalizado */}
      {campoModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-surface-container-lowest rounded-2xl shadow-custom-md border border-outline-variant w-[95%] max-w-[520px] p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <h2 className="text-headline-md font-bold text-primary">
              {campoModal.id ? 'Editar Campo' : 'Nuevo Campo Personalizado'}
            </h2>
            <form onSubmit={guardarCampo} className="space-y-4">
              <div className="space-y-2">
                <label className="block text-label-md text-on-surface font-semibold" htmlFor="campoNombre">Nombre del campo</label>
                <input
                  id="campoNombre"
                  required
                  placeholder="Ej: Checklist de visita"
                  className="w-full p-3 bg-surface-container rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm"
                  value={campoModal.nombre}
                  onChange={(e) => setCampoModal(prev => ({ ...prev, nombre: e.target.value }))}
                  autoFocus
                />
              </div>
              <div className="space-y-2">
                <label className="block text-label-md text-on-surface font-semibold" htmlFor="campoTipo">Tipo</label>
                <select
                  id="campoTipo"
                  className="w-full p-3 bg-surface-container rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm cursor-pointer"
                  value={campoModal.tipo}
                  onChange={(e) => setCampoModal(prev => ({ ...prev, tipo: e.target.value }))}
                >
                  {TIPOS_CAMPO.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>
              {(campoModal.tipo === 'opcion' || campoModal.tipo === 'checklist') && (
                <div className="space-y-2">
                  <label className="block text-label-md text-on-surface font-semibold" htmlFor="campoItems">
                    {campoModal.tipo === 'opcion' ? 'Opciones (una por línea)' : 'Ítems del checklist (uno por línea)'}
                  </label>
                  <textarea
                    id="campoItems"
                    rows="4"
                    placeholder={campoModal.tipo === 'opcion' ? 'Opción A\nOpción B' : 'Confirmar convocatoria\nRelevar datos\nCargar acta'}
                    className="w-full p-3 bg-surface-container rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm resize-y"
                    value={campoModal.itemsTexto}
                    onChange={(e) => setCampoModal(prev => ({ ...prev, itemsTexto: e.target.value }))}
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <label className="block text-label-md text-on-surface font-semibold" htmlFor="campoOrden">Orden</label>
                  <input
                    id="campoOrden"
                    type="number"
                    min="0"
                    className="w-full p-3 bg-surface-container rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm"
                    value={campoModal.orden}
                    onChange={(e) => setCampoModal(prev => ({ ...prev, orden: e.target.value }))}
                  />
                </div>
                <div className="flex flex-col justify-end gap-1.5 pb-2">
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      className="rounded text-primary border-outline-variant/50 focus:ring-primary"
                      checked={!!campoModal.activo}
                      onChange={(e) => setCampoModal(prev => ({ ...prev, activo: e.target.checked }))}
                    />
                    Activo
                  </label>
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      className="rounded text-primary border-outline-variant/50 focus:ring-primary"
                      checked={!!campoModal.requerido}
                      onChange={(e) => setCampoModal(prev => ({ ...prev, requerido: e.target.checked }))}
                    />
                    Requerido
                  </label>
                </div>
              </div>
              <div className="flex gap-3 justify-end pt-2 border-t border-outline-variant/20">
                <button
                  type="button"
                  onClick={() => setCampoModal(null)}
                  disabled={saving}
                  className="px-4 py-2 rounded-xl text-on-surface-variant hover:bg-surface-container-high text-label-md border-none bg-transparent cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving || !campoModal.nombre.trim()}
                  className="px-4 py-2 rounded-xl bg-primary text-on-primary hover:bg-primary-container text-label-md font-bold transition-all active:scale-95 border-none cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Guardando...' : campoModal.id ? 'Guardar Cambios' : 'Crear Campo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
