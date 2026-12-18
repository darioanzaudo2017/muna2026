// Cálculos del informe de un municipio para un rango de cuatrimestres: recorrido, logros y faltantes.
// Todo sale de las mediciones aprobadas; nada se redacta ni se estima.
import { valorAlCorte, formatearValor, lineasDe } from './indicadores'

// Para cifras y porcentajes solo se sabe qué dirección es buena si el indicador lo declara
function cifraComparable(ind, valor) {
  if (ind.config?.ratio) return valor.campos.num / valor.campos.den
  return ind.tipo_respuesta === 'numerico' ? valor.campos?.v : undefined
}

function sentidoDelCambio(ind, antes, ahora) {
  if (JSON.stringify(antes) === JSON.stringify(ahora)) return 'igual'
  const comparar = (a, b) => (b > a ? 'mejora' : b < a ? 'retroceso' : 'igual')
  if (ind.tipo_respuesta === 'escala') return comparar(antes.nivel, ahora.nivel)
  if (ind.tipo_respuesta === 'si_no') return comparar(Number(antes.respuesta), Number(ahora.respuesta))
  if (ind.config?.ordenada) return comparar(ind.config.opciones.indexOf(antes.opcion), ind.config.opciones.indexOf(ahora.opcion))
  if (ind.config?.mejor) {
    const sentido = comparar(cifraComparable(ind, antes), cifraComparable(ind, ahora))
    if (ind.config.mejor === 'sube' || sentido === 'igual') return sentido
    return sentido === 'mejora' ? 'retroceso' : 'mejora'
  }
  return 'cambio'
}

// Suma de un indicador acumulado a lo largo de varios cuatrimestres
function totalizar(ind, valores) {
  if (ind.tipo_respuesta === 'si_no') return { respuesta: valores.some(v => v.respuesta) }
  if (ind.tipo_respuesta === 'multiple') return { opciones: [...new Set(valores.flatMap(v => v.opciones ?? []))] }
  if (!valores[0].campos) return valores.at(-1)
  const campos = {}
  valores.forEach(v => Object.entries(v.campos).forEach(([k, n]) => { campos[k] = (campos[k] ?? 0) + n }))
  return { campos }
}

const huboActividad = (ind, v) => ({
  numerico: () => Object.values(v.campos ?? {}).some(n => n > 0),
  multiple: () => v.opciones?.length > 0,
  si_no: () => v.respuesta,
}[ind.tipo_respuesta]?.() ?? false)

export function armarInforme({ indicadores, mediciones, periodos, desde, hasta, adoptadas, ejeLineas, escala }) {
  const rango = periodos.filter(p => p.fecha_corte >= desde.fecha_corte && p.fecha_corte <= hasta.fecha_corte)
  const variosPeriodos = rango.length > 1
  // Con un solo cuatrimestre se compara contra el anterior
  const anterior = variosPeriodos ? null : periodos.filter(p => p.fecha_corte < desde.fecha_corte).at(-1)
  const columnas = anterior ? [anterior, ...rango] : rango
  const elegidas = adoptadas.map(l => l.idlinea)
  const texto = (ind, valor) => (valor ? formatearValor(ind, valor, escala) : null)

  const filas = indicadores.filter(i => i.activo).flatMap(ind => {
    const propias = mediciones.filter(m => m.id_indicador === ind.id)
    const serie = columnas.map(p => {
      const r = valorAlCorte(ind, propias, p, periodos)
      return { periodo: p, valor: r?.valor ?? null, sinActualizar: r?.sinActualizarDesde ?? null, texto: texto(ind, r?.valor) }
    })
    const delRango = serie.slice(anterior ? 1 : 0)
    const lineas = lineasDe(ind, ejeLineas)
    // Se esperan los generales, los de líneas elegidas y cualquiera que ya tenga datos
    if (lineas.length && !lineas.some(l => elegidas.includes(l)) && !serie.some(s => s.valor)) return []

    const acumulado = ind.lectura === 'acumulado'
    const conValor = serie.filter(s => s.valor)
    const enRango = delRango.filter(s => s.valor)
    const ultimo = delRango.at(-1)
    const ahora = acumulado && variosPeriodos
      ? (enRango.length ? totalizar(ind, enRango.map(s => s.valor)) : null)
      : ultimo.valor ?? (variosPeriodos ? enRango.at(-1)?.valor : null) ?? null
    const antes = acumulado && variosPeriodos ? null
      : variosPeriodos ? (conValor.length > 1 ? conValor[0].valor : null)
        : anterior ? serie[0].valor : null

    const delUltimo = propias.filter(m => m.id_periodo === ultimo.periodo.id)
    const fila = {
      ind, serie, ahora, antes,
      textoAhora: texto(ind, ahora),
      textoAntes: texto(ind, antes),
      sinActualizar: ultimo.sinActualizar,
      observada: delUltimo.some(m => m.estado === 'observado'),
      pendiente: delUltimo.some(m => m.estado === 'pendiente'),
      total: acumulado && variosPeriodos,
    }
    fila.sentido = !ahora || fila.total ? null : !antes ? 'nuevo' : sentidoDelCambio(ind, antes, ahora)
    // Una mejora cuenta si se sostiene al final del rango
    fila.logro = !!ahora && (fila.sentido === 'mejora' || (acumulado && huboActividad(ind, ahora)))
    return [fila]
  })

  // Cuántos indicadores tuvieron un dato nuevo aprobado en cada cuatrimestre
  const carga = columnas.map(p => ({
    periodo: p,
    n: filas.filter(f => mediciones.some(m => m.id_indicador === f.ind.id && m.id_periodo === p.id && m.estado === 'aprobado')).length,
  }))

  return { anterior, rango, columnas, variosPeriodos, filas, carga }
}
