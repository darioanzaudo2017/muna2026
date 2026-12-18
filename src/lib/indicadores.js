// Indicadores MUNA: tipos, formato de valores, agregación para el informe y exportación.
//
// Forma de `valor` según el tipo:
//   si_no      { respuesta: true|false }
//   escala     { nivel: 0..5 }
//   categorica { opcion }
//   multiple   { opciones: [] }
//   numerico, porcentaje, tasa  { campos: { <key>: número } }
// Un porcentaje con `config.ratio` guarda siempre los campos `num` y `den`.
import { supabase } from './supabase'

export const TIPOS = {
  si_no: 'Sí / No',
  escala: 'Escala 0–5',
  categorica: 'Categórica',
  multiple: 'Múltiple',
  numerico: 'Numérico',
  porcentaje: 'Porcentaje',
  tasa: 'Tasa',
}

export const ESTADOS_MEDICION = {
  pendiente: { label: 'Pendiente de revisión', clases: 'bg-[#ffedd5] text-[#c2410c]' },
  aprobado: { label: 'Aprobado', clases: 'bg-[#dcfce7] text-[#15803d]' },
  observado: { label: 'Observado', clases: 'bg-[#fee2e2] text-[#b91c1c]' },
}

const CAMPOS_RATIO = [{ key: 'num', label: 'Numerador' }, { key: 'den', label: 'Denominador' }]

export function camposDe(ind) {
  if (ind.config?.ratio) return CAMPOS_RATIO
  return ind.config?.campos?.length ? ind.config.campos : [{ key: 'v', label: ind.config?.unidad || 'Valor' }]
}

// Supabase corta en 1000 filas por consulta
export async function traerTodo(armarConsulta) {
  const filas = []
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await armarConsulta().range(desde, desde + 999)
    if (error) throw error
    filas.push(...data)
    if (data.length < 1000) return filas
  }
}

export async function cargarBase(idCohorte) {
  const [categorias, escala, indicadores, periodos, ejeLineas] = await Promise.all([
    traerTodo(() => supabase.from('indicador_categorias').select('*').order('orden').order('id')),
    traerTodo(() => supabase.from('indicador_escala_niveles').select('*').order('nivel')),
    traerTodo(() => supabase.from('indicadores').select('*').eq('id_cohorte', idCohorte).order('orden').order('id')),
    traerTodo(() => supabase.from('indicador_periodos').select('*').eq('id_cohorte', idCohorte).order('fecha_corte')),
    traerTodo(() => supabase.from('indicador_eje_lineas').select('*').order('id_eje').order('id_linea')),
  ])
  const nombreCategoria = new Map(categorias.map(c => [c.id, c.nombre]))
  return { categorias, escala, indicadores, periodos, ejeLineas, nombreCategoria }
}

export const hoyIso = () => new Date().toLocaleDateString('sv-SE')
export const fechaCorta = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '')

// Período que recibe las cargas nuevas (misma regla que el trigger de la base)
export const periodoVigente = (periodos) => periodos.find(p => !p.cerrado && p.fecha_corte >= hoyIso())

const numero = (n) => n.toLocaleString('es-AR', { maximumFractionDigits: 2 })

export function formatearValor(ind, valor, escala) {
  if (!valor) return '—'
  switch (ind.tipo_respuesta) {
    case 'si_no': return valor.respuesta ? 'Sí' : 'No'
    case 'escala': return `${valor.nivel} · ${escala.find(e => e.nivel === valor.nivel)?.estado ?? ''}`
    case 'categorica': return valor.opcion || '—'
    case 'multiple': return valor.opciones?.join(', ') || '—'
    default: {
      const c = valor.campos ?? {}
      if (ind.config?.ratio) {
        const pct = c.den ? `${numero((c.num / c.den) * 100)} %` : '—'
        return `${pct} (${numero(c.num ?? 0)} de ${numero(c.den ?? 0)})`
      }
      const campos = camposDe(ind)
      return campos
        .filter(f => c[f.key] !== undefined)
        .map(f => (campos.length > 1 ? `${f.label}: ${numero(c[f.key])}` : numero(c[f.key])))
        .join(' · ') || '—'
    }
  }
}

const masReciente = (a, b) => a.fecha_dato.localeCompare(b.fecha_dato) || a.created_at.localeCompare(b.created_at)

// Valor de un indicador para un municipio en un período, solo con mediciones aprobadas.
// Devuelve null si no hay dato.
export function valorAlCorte(ind, mediciones, periodo, periodos) {
  const corteDe = new Map(periodos.map(p => [p.id, p.fecha_corte]))
  const aprobadas = mediciones
    .filter(m => m.id_indicador === ind.id && m.estado === 'aprobado' && corteDe.get(m.id_periodo) <= periodo.fecha_corte)
    .sort(masReciente)

  if (ind.lectura === 'situacion') {
    const ultima = aprobadas.at(-1)
    if (!ultima) return null
    const sinActualizarDesde = ultima.id_periodo === periodo.id ? null : ultima.fecha_dato
    return { valor: ultima.valor, sinActualizarDesde }
  }

  // Acumulado: solo lo cargado en el período
  const delPeriodo = aprobadas.filter(m => m.id_periodo === periodo.id)
  if (!delPeriodo.length) return null
  const valores = delPeriodo.map(m => m.valor)
  switch (ind.tipo_respuesta) {
    case 'si_no': return { valor: { respuesta: valores.some(v => v.respuesta) } }
    case 'multiple': return { valor: { opciones: [...new Set(valores.flatMap(v => v.opciones ?? []))] } }
    case 'numerico':
    case 'porcentaje':
    case 'tasa': {
      const campos = {}
      valores.forEach(v => Object.entries(v.campos ?? {}).forEach(([k, n]) => { campos[k] = (campos[k] ?? 0) + n }))
      return { valor: { campos } }
    }
    default: return { valor: valores.at(-1) }
  }
}

// Total de todos los municipios a partir de los valores individuales (null = sin dato)
export function agregarMunicipios(ind, resultados, escala) {
  const valores = resultados.filter(Boolean).map(r => r.valor)
  const n = valores.length
  if (!n) return 'Sin datos'
  const contar = (lista) => {
    const cuenta = new Map()
    lista.forEach(x => cuenta.set(x, (cuenta.get(x) ?? 0) + 1))
    return [...cuenta].sort((a, b) => b[1] - a[1])
  }
  switch (ind.tipo_respuesta) {
    case 'si_no': return `${valores.filter(v => v.respuesta).length} de ${n} respondieron Sí`
    case 'escala':
      return contar(valores.map(v => v.nivel)).sort((a, b) => a[0] - b[0])
        .map(([nivel, c]) => `${formatearValor(ind, { nivel }, escala)}: ${c}`).join(' · ')
    case 'categorica': return contar(valores.map(v => v.opcion)).map(([o, c]) => `${o}: ${c}`).join(' · ')
    case 'multiple': return contar(valores.flatMap(v => v.opciones ?? [])).map(([o, c]) => `${o}: ${c}`).join(' · ')
    default: {
      // Las tasas y los porcentajes directos no se pueden sumar: se promedian
      const promediar = !ind.config?.ratio && (ind.tipo_respuesta !== 'numerico' || ind.config?.agregar === 'promedio')
      const campos = {}
      camposDe(ind).forEach(f => {
        const nums = valores.map(v => v.campos?.[f.key]).filter(x => x !== undefined)
        if (!nums.length) return
        const suma = nums.reduce((a, b) => a + b, 0)
        campos[f.key] = promediar ? suma / nums.length : suma
      })
      return `${promediar ? 'Promedio: ' : ''}${formatearValor(ind, { campos }, escala)}`
    }
  }
}

export function descargarCsv(nombre, filas) {
  const celda = (v) => {
    const t = String(v ?? '')
    return /[;"\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
  }
  const csv = '\uFEFF' + filas.map(f => f.map(celda).join(';')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${nombre}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

export async function descargarPdf(nombre, titulo, subtitulo, encabezado, filas) {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' })
  doc.setFontSize(15)
  doc.setTextColor(255, 127, 17)
  doc.text(titulo, 36, 36)
  doc.setFontSize(9)
  doc.setTextColor(90, 90, 90)
  doc.text(subtitulo, 36, 52)
  autoTable(doc, {
    startY: 66,
    margin: { left: 36, right: 36 },
    head: [encabezado],
    body: filas,
    styles: { fontSize: 8, cellPadding: 5, valign: 'top' },
    headStyles: { fillColor: [255, 127, 17] },
    columnStyles: { 1: { cellWidth: 260 } },
  })
  doc.save(`${nombre}.pdf`)
}

// Filtros por categoría compartidos entre las pantallas
export function filtrarIndicadores(indicadores, f) {
  return indicadores.filter(i =>
    (!f.eje || i.id_eje === Number(f.eje)) &&
    (!f.dimension || i.id_dimension === Number(f.dimension)) &&
    (!f.nivel || i.id_nivel === Number(f.nivel)) &&
    (!f.evidencia || i.ids_evidencia.includes(Number(f.evidencia))))
}

// Líneas temáticas vinculadas al eje de un indicador (vacío = indicador general)
export const lineasDe = (ind, ejeLineas) => ejeLineas.filter(v => v.id_eje === ind.id_eje).map(v => v.id_linea)

// Textos editables del informe, como { clave: texto }. Si fallan, el informe sale sin ellos.
export async function cargarTextos() {
  const { data, error } = await supabase.from('indicador_textos').select('clave, texto')
  if (error) console.error('Error cargando los textos del informe:', error)
  return Object.fromEntries((data ?? []).map(t => [t.clave, t.texto]))
}
