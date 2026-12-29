import { supabase } from './supabase'
import { traerTodo } from './indicadores'

export const BUCKET_AGENTES = 'agentes'

export const PRIORIDADES = [
  { value: 'baja', label: 'Baja' },
  { value: 'media', label: 'Media' },
  { value: 'alta', label: 'Alta' },
]

export const TIPOS_ACTIVIDAD = [
  { value: 'relevamiento', label: 'Relevamiento' },
  { value: 'visita', label: 'Visita' },
  { value: 'informe', label: 'Informe' },
  { value: 'reunion', label: 'Reunión' },
  { value: 'capacitacion', label: 'Capacitación' },
  { value: 'otro', label: 'Otro' },
]

export const TIPOS_ENTIDAD = [
  { value: 'municipio', label: 'Municipio' },
  { value: 'autodiagnostico', label: 'Autodiagnóstico' },
  { value: 'indicador', label: 'Indicador' },
  { value: 'intervencion', label: 'Intervención del plan' },
]

export const TIPOS_CAMPO = [
  { value: 'texto', label: 'Texto' },
  { value: 'numero', label: 'Número' },
  { value: 'fecha', label: 'Fecha' },
  { value: 'opcion', label: 'Opción' },
  { value: 'boolean', label: 'Sí / No' },
  { value: 'checklist', label: 'Checklist' },
]

export const COLORES_ESTADO = [
  { value: '#8a8f98', label: 'Gris' },
  { value: '#3777ff', label: 'Azul' },
  { value: '#ff7f11', label: 'Naranja' },
  { value: '#bf1363', label: 'Magenta' },
  { value: '#0b196d', label: 'Navy' },
  { value: '#2f9e44', label: 'Verde' },
  { value: '#b08900', label: 'Ocre' },
  { value: '#ba1a1a', label: 'Rojo' },
]

export const prioridadLabel = (value) => PRIORIDADES.find(p => p.value === value)?.label || value || ''
export const tipoActividadLabel = (value) => TIPOS_ACTIVIDAD.find(t => t.value === value)?.label || value || ''
export const tipoEntidadLabel = (value) => TIPOS_ENTIDAD.find(t => t.value === value)?.label || value || ''

// ------------------------------------------------------------
// Carga
// ------------------------------------------------------------

export async function cargarDatosAgentes() {
  const [estados, campos, actividades, dependencias, valores, adjuntos, eventos, eventoCampos, eventoValores] = await Promise.all([
    traerTodo(() => supabase.from('agente_estados').select('*').order('orden').order('id')),
    traerTodo(() => supabase.from('agente_campos').select('*').order('orden').order('id')),
    traerTodo(() => supabase.from('agente_actividades').select('*').order('id', { ascending: false })),
    traerTodo(() => supabase.from('agente_dependencias').select('*')),
    traerTodo(() => supabase.from('agente_valores').select('*')),
    traerTodo(() => supabase.from('agente_adjuntos').select('*').order('id')),
    traerTodo(() => supabase.from('agente_eventos').select('*').order('fecha', { ascending: false }).order('id', { ascending: false })),
    traerTodo(() => supabase.from('agente_evento_campos').select('*').order('orden').order('id')),
    traerTodo(() => supabase.from('agente_evento_valores').select('*')),
  ])

  const valoresMap = {}
  for (const v of valores) {
    if (!valoresMap[v.id_actividad]) valoresMap[v.id_actividad] = {}
    valoresMap[v.id_actividad][v.id_campo] = v.valor
  }

  const eventoValoresMap = {}
  for (const v of eventoValores) {
    if (!eventoValoresMap[v.id_evento]) eventoValoresMap[v.id_evento] = {}
    eventoValoresMap[v.id_evento][v.id_campo] = v.valor
  }

  return { estados, campos, actividades, dependencias, valoresMap, adjuntos, eventos, eventoCampos, eventoValoresMap }
}

export async function cargarMunicipios() {
  return traerTodo(() => supabase.from('municipios').select('id, nombre').order('nombre'))
}

export async function cargarAgentes() {
  return traerTodo(() =>
    supabase.from('profiles').select('id, full_name, email, role').eq('role', 'tecnico_municipal').order('full_name')
  )
}

// ------------------------------------------------------------
// Actividades
// ------------------------------------------------------------

export async function crearActividad(datos) {
  const { data, error } = await supabase.from('agente_actividades').insert(datos).select().maybeSingle()
  if (error) throw error
  return data
}

export async function actualizarActividad(id, datos) {
  const { data, error } = await supabase
    .from('agente_actividades')
    .update({ ...datos, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .maybeSingle()
  if (error) throw error
  return data
}

export async function eliminarActividad(id) {
  const { error } = await supabase.from('agente_actividades').delete().eq('id', id)
  if (error) throw error
}

// ------------------------------------------------------------
// Valores de campos personalizados (upsert manual: UPDATE si existe, INSERT si no)
// ------------------------------------------------------------

async function guardarValoresTabla(tabla, columnaPadre, idPadre, campos, valoresForm, existentes = {}) {
  for (const campo of campos) {
    if (!Object.prototype.hasOwnProperty.call(valoresForm, campo.id)) continue
    const valor = valoresForm[campo.id]
    const existe = Object.prototype.hasOwnProperty.call(existentes, campo.id)
    if (existe) {
      const { error } = await supabase
        .from(tabla)
        .update({ valor })
        .eq(columnaPadre, idPadre)
        .eq('id_campo', campo.id)
      if (error) throw error
    } else {
      const { error } = await supabase
        .from(tabla)
        .insert({ [columnaPadre]: idPadre, id_campo: campo.id, valor })
      if (error) throw error
    }
  }
}

export async function guardarValores(idActividad, campos, valoresForm, existentes = {}) {
  return guardarValoresTabla('agente_valores', 'id_actividad', idActividad, campos, valoresForm, existentes)
}

export async function guardarEventoValores(idEvento, campos, valoresForm, existentes = {}) {
  return guardarValoresTabla('agente_evento_valores', 'id_evento', idEvento, campos, valoresForm, existentes)
}

// ------------------------------------------------------------
// Eventos (agenda propia: fecha + descripcion y formulario propio)
// ------------------------------------------------------------

export async function crearEvento(datos) {
  const { data, error } = await supabase.from('agente_eventos').insert(datos).select().maybeSingle()
  if (error) throw error
  return data
}

export async function actualizarEvento(id, datos) {
  const { data, error } = await supabase
    .from('agente_eventos')
    .update({ ...datos, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .maybeSingle()
  if (error) throw error
  return data
}

export async function eliminarEvento(id) {
  const { error } = await supabase.from('agente_eventos').delete().eq('id', id)
  if (error) throw error
}

// ------------------------------------------------------------
// Dependencias
// ------------------------------------------------------------

export async function guardarDependencias(idActividad, idsDependeDe, dependenciasActuales = []) {
  const actuales = dependenciasActuales
    .filter(d => Number(d.id_actividad) === Number(idActividad))
    .map(d => Number(d.id_depende_de))
  const deseadas = [...new Set(idsDependeDe.map(Number).filter(id => id !== Number(idActividad)))]

  const aBorrar = actuales.filter(id => !deseadas.includes(id))
  const aInsertar = deseadas.filter(id => !actuales.includes(id))

  if (aBorrar.length) {
    const { error } = await supabase
      .from('agente_dependencias')
      .delete()
      .eq('id_actividad', idActividad)
      .in('id_depende_de', aBorrar)
    if (error) throw error
  }
  if (aInsertar.length) {
    const { error } = await supabase
      .from('agente_dependencias')
      .insert(aInsertar.map(id => ({ id_actividad: idActividad, id_depende_de: id })))
    if (error) throw error
  }
}

// Devuelve true si agregar las dependencias candidatas a idActividad genera un ciclo
export function creaCiclo(idActividad, candidatos, dependencias) {
  const mapa = {}
  for (const d of dependencias) {
    const a = Number(d.id_actividad)
    const b = Number(d.id_depende_de)
    if (!mapa[a]) mapa[a] = []
    mapa[a].push(b)
  }
  const objetivo = Number(idActividad)
  const vistos = new Set()
  const pila = candidatos.map(Number)
  while (pila.length) {
    const actual = pila.pop()
    if (actual === objetivo) return true
    if (vistos.has(actual)) continue
    vistos.add(actual)
    for (const sig of mapa[actual] || []) pila.push(sig)
  }
  return false
}

// ------------------------------------------------------------
// Adjuntos (bucket privado 'agentes')
// ------------------------------------------------------------

export async function subirAdjunto(idActividad, file) {
  const { data: auth } = await supabase.auth.getUser()
  const idUsuario = auth?.user?.id
  if (!idUsuario) throw new Error('Sesión no válida')

  const limpio = file.name.normalize('NFD').replace(/[^\w.-]+/g, '_')
  const aleatorio = crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`
  const path = `${idUsuario}/${idActividad}/${aleatorio}-${limpio}`

  const { error: upErr } = await supabase.storage.from(BUCKET_AGENTES).upload(path, file)
  if (upErr) throw upErr

  const { data, error } = await supabase
    .from('agente_adjuntos')
    .insert({ id_actividad: idActividad, path, nombre: file.name })
    .select()
    .maybeSingle()

  if (error) {
    await supabase.storage.from(BUCKET_AGENTES).remove([path])
    throw error
  }
  return data
}

export async function eliminarAdjunto(adjunto) {
  const { error } = await supabase.from('agente_adjuntos').delete().eq('id', adjunto.id)
  if (error) throw error
  await supabase.storage.from(BUCKET_AGENTES).remove([adjunto.path])
}

export async function urlAdjunto(path, segundos = 3600) {
  const { data, error } = await supabase.storage.from(BUCKET_AGENTES).createSignedUrl(path, segundos)
  if (error) throw error
  return data.signedUrl
}

export async function abrirAdjunto(adjunto) {
  const url = await urlAdjunto(adjunto.path)
  window.open(url, '_blank', 'noopener,noreferrer')
}

// ------------------------------------------------------------
// Helpers de presentación
// ------------------------------------------------------------

export const estadoDe = (act, estados) => estados.find(e => Number(e.id) === Number(act?.id_estado)) || null

export function resumenChecklist(campo, valor) {
  const items = Array.isArray(campo?.config?.items) ? campo.config.items : []
  const hechos = items.filter(item => valor && valor[item] === true).length
  return { hechos, total: items.length }
}

export function campoVacio(campo, valor) {
  if (valor === undefined || valor === null || valor === '') return true
  if (campo.tipo === 'texto') return typeof valor === 'string' && valor.trim() === ''
  if (campo.tipo === 'checklist') {
    const items = campo.config?.items || []
    return items.some(item => !(valor && valor[item] === true))
  }
  return false
}

export function progresoChecklist(campos, valorActividad = {}) {
  let hechos = 0
  let total = 0
  for (const campo of campos) {
    if (campo.tipo !== 'checklist') continue
    const r = resumenChecklist(campo, valorActividad[campo.id])
    hechos += r.hechos
    total += r.total
  }
  return total ? { hechos, total } : null
}

export function rutaEntidad(act) {
  if (!act?.idmunicipio) return null
  if (act.entidad_tipo === 'indicador') return `/municipio/${act.idmunicipio}/indicadores`
  if (act.entidad_tipo === 'intervencion') return `/municipio/${act.idmunicipio}/plan-de-accion`
  if (act.entidad_tipo === 'autodiagnostico') return `/municipio/${act.idmunicipio}`
  if (act.entidad_tipo === 'municipio') return `/municipio/${act.idmunicipio}`
  return null
}

// ------------------------------------------------------------
// Helpers de fechas (días ISO 'YYYY-MM-DD')
// ------------------------------------------------------------

export const isoDia = (d) => d.toLocaleDateString('sv-SE')

export const parseDia = (iso) => {
  if (!iso) return null
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export const sumarDias = (iso, dias) => {
  const d = parseDia(iso)
  if (!d) return iso
  d.setDate(d.getDate() + dias)
  return isoDia(d)
}

export const diasEntre = (isoA, isoB) => {
  const a = parseDia(isoA)
  const b = parseDia(isoB)
  if (!a || !b) return 0
  return Math.round((b - a) / 86400000)
}

// Rango normalizado de una actividad: [inicio, fin] garantizado con fin >= inicio
export function rangoActividad(act) {
  const inicio = act.fecha_inicio || act.fecha_fin
  const fin = act.fecha_fin || act.fecha_inicio
  if (!inicio && !fin) return null
  return diasEntre(inicio, fin) < 0 ? { inicio: fin, fin: inicio } : { inicio, fin }
}
