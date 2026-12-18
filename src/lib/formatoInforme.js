// Convierte el texto plano del informe en bloques. La pantalla y el Word parten de acá, así salen iguales.
const VINETA = /^\s*[•\-*]\s+/
const NUMERO = /^\s*(\d+)[.)]\s+/
const META = /^(Municipio|Período)\s*:\s*(.+)$/i

export function estructurar(texto) {
  const doc = { titulo: 'Informe ejecutivo de avance', meta: [], secciones: [] }
  let seccion = null
  const agregar = (bloque) => {
    if (!seccion) doc.secciones.push(seccion = { titulo: '', bloques: [] })
    seccion.bloques.push(bloque)
  }
  const lineas = texto.split('\n').map(l => l.trim()).filter(Boolean)
  lineas.forEach((linea, i) => {
    const meta = !seccion && linea.match(META)
    const numero = linea.match(NUMERO)
    if (i === 0 && /^informe/i.test(linea)) doc.titulo = linea
    else if (meta) doc.meta.push({ nombre: meta[1], valor: meta[2] })
    else if (VINETA.test(linea)) agregar({ tipo: 'vineta', texto: linea.replace(VINETA, '') })
    else if (numero) agregar({ tipo: 'numero', numero: numero[1], texto: linea.replace(NUMERO, '') })
    // Un título es una línea corta sin punto final
    else if (linea.length <= 60 && !/[.;,]$/.test(linea)) doc.secciones.push(seccion = { titulo: linea.replace(/:$/, ''), bloques: [] })
    else agregar({ tipo: 'parrafo', texto: linea })
  })
  return doc
}

export const INSTITUCION = 'Defensoría de los Derechos de Niñas, Niños y Adolescentes de Córdoba'
export const PIE = 'Autodiagnóstico Municipal de Protección de NNyA · MUNA Córdoba'

// Color e ícono de cada sección según de qué habla
export function estiloSeccion(titulo) {
  const t = titulo.toLowerCase()
  if (t.includes('síntesis')) return { color: '#0b196d', fondo: '#eef1fb', icono: 'summarize', destacada: true }
  if (t.includes('logr')) return { color: '#0e8a52', fondo: '#e9f8f1', icono: 'emoji_events' }
  if (t.includes('preocupa') || t.includes('alerta')) return { color: '#bf1363', fondo: '#fbeaf2', icono: 'priority_high' }
  if (t.includes('ahora') || t.includes('decisi')) return { color: '#c25e00', fondo: '#fff3e6', icono: 'flag' }
  return { color: '#2257cc', fondo: '#ebf1ff', icono: 'task_alt' }
}
