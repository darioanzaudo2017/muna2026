import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import SlideBar from '../components/SlideBar'
import ActividadModal from '../components/ActividadModal'
import GanttActividades from '../components/GanttActividades'
import CalendarioActividades from '../components/CalendarioActividades'
import CalendarioEventos from '../components/CalendarioEventos'
import EventoModal from '../components/EventoModal'
import {
  cargarDatosAgentes, cargarMunicipios, cargarAgentes, actualizarActividad,
  estadoDe, progresoChecklist, rutaEntidad, prioridadLabel, tipoActividadLabel, tipoEntidadLabel,
} from '../lib/agentes'
import { fechaCorta } from '../lib/indicadores'
import { Link } from 'react-router-dom'

const VACIO = {
  estados: [], campos: [], actividades: [], dependencias: [], valoresMap: {}, adjuntos: [],
  eventos: [], eventoCampos: [], eventoValoresMap: {},
}

const colorPrioridad = (p) => p === 'alta' ? '#ba1a1a' : p === 'media' ? '#ff7f11' : '#8a8f98'

function TarjetaActividad({ act, estados, campos, valores, adjuntosCount, depCount, municipios, onOpen, onDragStart }) {
  const estado = estadoDe(act, estados)
  const municipio = act.idmunicipio ? municipios.find(m => Number(m.id) === Number(act.idmunicipio)) : null
  const progreso = progresoChecklist(campos, valores || {})
  const enlace = rutaEntidad(act)

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onClick={() => onOpen(act)}
      className="bg-surface-container-lowest rounded-xl border border-outline-variant/40 p-3.5 shadow-custom-sm hover:shadow-custom-md cursor-pointer transition-all space-y-2"
      style={{ borderLeft: `4px solid ${estado?.color || '#8a8f98'}` }}
    >
      <div className="flex items-start justify-between gap-2">
        <h4 className="text-sm font-bold text-on-surface leading-snug">{act.titulo}</h4>
        <span
          className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full shrink-0"
          style={{ backgroundColor: `${colorPrioridad(act.prioridad)}1f`, color: colorPrioridad(act.prioridad) }}
        >
          {prioridadLabel(act.prioridad)}
        </span>
      </div>

      {act.descripcion && (
        <p className="text-xs text-on-surface-variant line-clamp-2">{act.descripcion}</p>
      )}

      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-on-surface-variant">
        <span className="px-1.5 py-0.5 rounded-md bg-surface-container font-semibold">
          {tipoActividadLabel(act.tipo)}
        </span>
        {municipio && (
          <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-surface-container font-semibold">
            <span className="material-symbols-outlined text-[13px]">location_city</span>
            {municipio.nombre}
          </span>
        )}
        {enlace ? (
          <Link
            to={enlace}
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-secondary-container text-on-secondary-container font-semibold no-underline"
          >
            <span className="material-symbols-outlined text-[13px]">link</span>
            {act.entidad_label || tipoEntidadLabel(act.entidad_tipo)}
          </Link>
        ) : act.entidad_label ? (
          <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-surface-container font-semibold">
            <span className="material-symbols-outlined text-[13px]">link</span>
            {act.entidad_label}
          </span>
        ) : null}
      </div>

      {(act.fecha_inicio || act.fecha_fin) && (
        <div className="flex items-center gap-1 text-[11px] font-semibold text-on-surface-variant">
          <span className="material-symbols-outlined text-[15px]">calendar_month</span>
          {fechaCorta(act.fecha_inicio || act.fecha_fin)}
          {act.fecha_fin && act.fecha_fin !== act.fecha_inicio ? ` → ${fechaCorta(act.fecha_fin)}` : ''}
        </div>
      )}

      {(progreso || adjuntosCount > 0 || depCount > 0) && (
        <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-outline-variant/20 text-[11px] font-semibold text-on-surface-variant">
          {progreso && (
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-[15px]">checklist</span>
              {progreso.hechos}/{progreso.total}
            </span>
          )}
          {adjuntosCount > 0 && (
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-[15px]">attachment</span>
              {adjuntosCount}
            </span>
          )}
          {depCount > 0 && (
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
              {depCount}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

export default function Actividades() {
  const { loading: authLoading, isAdmin, profile } = useAuth()

  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [toast, setToast] = useState(null)

  const [datos, setDatos] = useState(VACIO)
  const [municipios, setMunicipios] = useState([])
  const [agentes, setAgentes] = useState([])

  const [vista, setVista] = useState('tablero')
  const [filtroAgente, setFiltroAgente] = useState('todos')
  const [busqueda, setBusqueda] = useState('')
  const [modal, setModal] = useState(null) // { actividad } | null
  const [modalEvento, setModalEvento] = useState(null) // { evento, fecha } | null
  const [colArrastre, setColArrastre] = useState(null)

  const showToast = (message, type = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4000)
  }

  const recargar = useCallback(async (silencioso = false) => {
    try {
      const d = await cargarDatosAgentes()
      setDatos(d)
      setError(null)
    } catch (err) {
      console.error('Error cargando actividades:', err)
      setError(err.message)
      if (silencioso) showToast('Error al recargar: ' + err.message, 'error')
    } finally {
      if (!silencioso) setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (authLoading) return
    let activo = true
    cargarDatosAgentes()
      .then(d => {
        if (!activo) return
        setDatos(d)
        setError(null)
        setLoading(false)
      })
      .catch(err => {
        if (!activo) return
        setError(err.message)
        setLoading(false)
      })
    cargarMunicipios()
      .then(m => { if (activo) setMunicipios(m) })
      .catch(() => { if (activo) setMunicipios([]) })
    if (isAdmin) {
      cargarAgentes()
        .then(a => { if (activo) setAgentes(a) })
        .catch(() => { if (activo) setAgentes([]) })
    }
    return () => { activo = false }
  }, [authLoading, isAdmin])

  const opcionesAgente = useMemo(() => {
    const lista = [...agentes]
    if (profile && !lista.some(a => a.id === profile.id)) {
      lista.push({ id: profile.id, full_name: `${profile.full_name || 'Yo'} (admin)` })
    }
    return lista
  }, [agentes, profile])

  const visibles = useMemo(() => {
    const texto = busqueda.trim().toLowerCase()
    return datos.actividades.filter(act => {
      if (filtroAgente !== 'todos' && act.id_usuario !== filtroAgente) return false
      if (!texto) return true
      return [act.titulo, act.descripcion, act.entidad_label]
        .some(v => (v || '').toLowerCase().includes(texto))
    })
  }, [datos.actividades, filtroAgente, busqueda])

  const eventosVisibles = useMemo(() => {
    const texto = busqueda.trim().toLowerCase()
    return (datos.eventos || []).filter(ev => {
      if (filtroAgente !== 'todos' && ev.id_usuario !== filtroAgente) return false
      if (!texto) return true
      return [ev.titulo, ev.descripcion].some(v => (v || '').toLowerCase().includes(texto))
    })
  }, [datos.eventos, filtroAgente, busqueda])

  const estadosKanban = useMemo(() => {
    return [...datos.estados]
      .filter(e => e.activo !== false || datos.actividades.some(a => Number(a.id_estado) === Number(e.id)))
      .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0) || a.id - b.id)
  }, [datos.estados, datos.actividades])

  const sinEstado = useMemo(() => visibles.filter(a => !a.id_estado), [visibles])

  const adjuntosPorActividad = useMemo(() => {
    const m = {}
    for (const adj of datos.adjuntos) {
      m[adj.id_actividad] = (m[adj.id_actividad] || 0) + 1
    }
    return m
  }, [datos.adjuntos])

  const depsPorActividad = useMemo(() => {
    const m = {}
    for (const d of datos.dependencias) {
      m[d.id_actividad] = (m[d.id_actividad] || 0) + 1
    }
    return m
  }, [datos.dependencias])

  const moverEstado = async (idActividad, idEstado) => {
    const act = datos.actividades.find(a => Number(a.id) === Number(idActividad))
    if (!act) return
    const nuevoEstado = idEstado === '' ? null : Number(idEstado)
    if ((act.id_estado ?? null) === nuevoEstado) return

    setDatos(prev => ({
      ...prev,
      actividades: prev.actividades.map(a => Number(a.id) === Number(idActividad) ? { ...a, id_estado: nuevoEstado } : a),
    }))
    try {
      await actualizarActividad(act.id, { id_estado: nuevoEstado })
      showToast('Estado actualizado')
    } catch (err) {
      showToast('No se pudo mover la actividad: ' + err.message, 'error')
      recargar(true)
    }
  }

  const alSoltar = (e, idEstado) => {
    e.preventDefault()
    setColArrastre(null)
    const id = e.dataTransfer.getData('text/plain')
    if (id) moverEstado(Number(id), idEstado)
  }

  const valoresDe = (act) => (act?.id ? datos.valoresMap[act.id] || {} : {})

  const renderColumna = (estado) => {
    const idEstado = estado ? Number(estado.id) : null
    const acts = estado ? visibles.filter(a => Number(a.id_estado) === idEstado) : sinEstado
    const color = estado?.color || '#8a8f98'
    const claveCol = estado ? estado.id : 'sin-estado'
    return (
      <div
        key={claveCol}
        onDragOver={(e) => { e.preventDefault(); setColArrastre(claveCol) }}
        onDragLeave={() => setColArrastre(prev => prev === claveCol ? null : prev)}
        onDrop={(e) => alSoltar(e, idEstado)}
        className={`flex flex-col gap-2.5 min-w-[272px] w-[272px] rounded-2xl p-3 transition-colors ${
          colArrastre === claveCol ? 'bg-primary/10 ring-1 ring-primary/40' : 'bg-surface-container/60'
        }`}
      >
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: color }} />
            <h3 className="text-sm font-bold text-on-surface truncate">{estado ? estado.nombre : 'Sin estado'}</h3>
          </div>
          <span className="text-xs font-bold text-on-surface-variant bg-surface-container-lowest px-2 py-0.5 rounded-full">
            {acts.length}
          </span>
        </div>
        {acts.length === 0 ? (
          <div className="border border-dashed border-outline-variant/40 rounded-xl py-6 text-center text-[11px] text-outline">
            Arrastrá actividades acá
          </div>
        ) : (
          acts.map(act => (
            <TarjetaActividad
              key={act.id}
              act={act}
              estados={datos.estados}
              campos={datos.campos}
              valores={valoresDe(act)}
              adjuntosCount={adjuntosPorActividad[act.id] || 0}
              depCount={depsPorActividad[act.id] || 0}
              municipios={municipios}
              onOpen={(a) => setModal({ actividad: a })}
              onDragStart={(e) => {
                e.dataTransfer.setData('text/plain', String(act.id))
                e.dataTransfer.effectAllowed = 'move'
              }}
            />
          ))
        )}
      </div>
    )
  }

  return (
    <div className="flex h-screen overflow-hidden bg-surface text-on-surface">
      {toast && (
        <div className={`fixed top-4 right-4 z-[80] px-4 py-3 rounded-xl shadow-custom-md flex items-center gap-3 animate-fade-in border ${
          toast.type === 'error'
            ? 'bg-error-container text-on-error-container border-error/20'
            : 'bg-primary-container text-on-primary-container border-primary/20'
        }`}>
          <span className="material-symbols-outlined text-[20px]">
            {toast.type === 'error' ? 'error' : 'check_circle'}
          </span>
          <span className="text-sm font-semibold">{toast.message}</span>
        </div>
      )}

      <SlideBar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden md:ml-64">
        <header className="border-b border-outline-variant/30 bg-surface-container-lowest flex-shrink-0 px-4 sm:px-8 py-3 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                className="lg:hidden p-2 rounded-xl text-on-surface-variant hover:bg-surface-container cursor-pointer border-none bg-transparent"
                title="Alternar menú lateral"
              >
                <span className="material-symbols-outlined text-[24px]">menu</span>
              </button>
              <span className="material-symbols-outlined text-primary text-[26px] hidden sm:block">assignment</span>
              <div className="min-w-0">
                <h1 className="text-title-md font-bold text-on-surface leading-none truncate">
                  {isAdmin ? 'Actividades de agentes' : 'Mis actividades'}
                </h1>
                <p className="text-xs text-on-surface-variant mt-1 hidden sm:block">
                  Backlog personal, Gantt y calendario
                </p>
              </div>
            </div>

            <button
              onClick={() => setModal({ actividad: null })}
              className="bg-primary hover:bg-primary/90 text-on-primary px-4 py-2 rounded-xl font-label-md text-label-md font-bold flex items-center gap-2 shadow-custom-sm transition-all active:scale-95 cursor-pointer border-none shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]">add</span>
              <span className="hidden sm:inline">Nueva actividad</span>
              <span className="sm:hidden">Nueva</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Vistas */}
            <div className="flex gap-1 bg-surface-container/70 p-1 rounded-xl">
              {[
                { id: 'tablero', label: 'Tablero', icon: 'view_kanban' },
                { id: 'gantt', label: 'Gantt', icon: 'view_timeline' },
                { id: 'calendario', label: 'Calendario', icon: 'calendar_month' },
                { id: 'eventos', label: 'Eventos', icon: 'event' },
              ].map(v => (
                <button
                  key={v.id}
                  onClick={() => setVista(v.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-none cursor-pointer text-xs font-bold transition-all ${
                    vista === v.id
                      ? 'bg-primary text-on-primary shadow-custom-sm'
                      : 'bg-transparent text-on-surface-variant hover:bg-surface-container'
                  }`}
                >
                  <span className="material-symbols-outlined text-[17px]">{v.icon}</span>
                  {v.label}
                </button>
              ))}
            </div>

            {/* Filtro por agente (solo admin) */}
            {isAdmin && (
              <select
                value={filtroAgente}
                onChange={(e) => setFiltroAgente(e.target.value)}
                className="bg-surface-container border border-outline-variant/40 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer max-w-[220px]"
                title="Filtrar por agente"
              >
                <option value="todos">Todos los agentes</option>
                {opcionesAgente.map(a => (
                  <option key={a.id} value={a.id}>{a.full_name || a.email || a.id}</option>
                ))}
              </select>
            )}

            {/* Búsqueda */}
            <div className="relative flex-1 min-w-[160px] max-w-[320px]">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-[18px]">search</span>
              <input
                type="text"
                placeholder="Buscar actividad…"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-surface-container rounded-xl border border-outline-variant/40 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center p-16 space-y-4">
              <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
              <p className="text-sm font-semibold text-on-surface-variant">Cargando actividades...</p>
            </div>
          ) : error ? (
            <div className="bg-error-container/30 border border-error/30 p-6 rounded-2xl text-center space-y-2 max-w-md mx-auto">
              <span className="material-symbols-outlined text-error text-[36px]">error</span>
              <p className="text-sm font-bold text-on-error-container">{error}</p>
              <button onClick={() => { setLoading(true); recargar() }} className="mt-2 px-4 py-2 bg-primary text-on-primary rounded-xl text-xs font-bold cursor-pointer">
                Reintentar
              </button>
            </div>
          ) : vista === 'tablero' ? (
            visibles.length === 0 && busqueda.trim() ? (
              <div className="bg-surface-container-lowest p-12 rounded-2xl border border-outline-variant/30 text-center space-y-2">
                <span className="material-symbols-outlined text-outline text-[48px]">search_off</span>
                <h3 className="text-title-sm font-bold text-on-surface">Sin resultados</h3>
                <p className="text-body-sm text-on-surface-variant">No hay actividades que coincidan con la búsqueda.</p>
              </div>
            ) : (
              <div className="flex gap-3 overflow-x-auto pb-2 items-start">
                {estadosKanban.map(estado => renderColumna(estado))}
                {(sinEstado.length > 0 || estadosKanban.length === 0) && renderColumna(null)}
              </div>
            )
          ) : vista === 'gantt' ? (
            <GanttActividades
              actividades={visibles}
              dependencias={datos.dependencias}
              estados={datos.estados}
              onOpen={(a) => setModal({ actividad: a })}
            />
          ) : vista === 'eventos' ? (
            <CalendarioEventos
              eventos={eventosVisibles}
              onNuevoEvento={(fecha) => setModalEvento({ evento: null, fecha })}
              onEditarEvento={(ev) => setModalEvento({ evento: ev, fecha: null })}
            />
          ) : (
            <CalendarioActividades
              actividades={visibles}
              estados={datos.estados}
              onOpen={(a) => setModal({ actividad: a })}
            />
          )}
        </main>
      </div>

      {modal && (
        <ActividadModal
          actividad={modal.actividad}
          estados={datos.estados}
          campos={datos.campos}
          actividades={datos.actividades}
          dependencias={datos.dependencias}
          valores={modal.actividad ? valoresDe(modal.actividad) : {}}
          adjuntos={datos.adjuntos}
          municipios={municipios}
          onClose={() => setModal(null)}
          onGuardado={() => recargar(true)}
        />
      )}

      {modalEvento && (
        <EventoModal
          evento={modalEvento.evento}
          fechaInicial={modalEvento.fecha}
          eventoCampos={datos.eventoCampos || []}
          valores={modalEvento.evento ? ((datos.eventoValoresMap || {})[modalEvento.evento.id] || {}) : {}}
          onClose={() => setModalEvento(null)}
          onGuardado={() => recargar(true)}
        />
      )}
    </div>
  )
}
