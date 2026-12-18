// Informe ejecutivo: qué datos se envían a la IA y cómo se descarga el resultado.
import { AlignmentType, BorderStyle, Document, Footer, LevelFormat, Packer, PageNumber, Paragraph, ShadingType, TextRun } from 'docx'
import { estructurar, estiloSeccion, INSTITUCION, PIE } from './formatoInforme'

const ESTADOS_ACCION = { no_iniciada: 'No iniciada', en_ejecucion: 'En ejecución', completada: 'Completada', suspendida: 'Suspendida', cancelada: 'Cancelada' }

// Qué se está haciendo (iniciativas), qué se logró y cómo están los indicadores aprobados.
// Nunca contactos, responsables, descripciones, observaciones, texto de seguimientos ni adjuntos:
// es donde más fácil pueden aparecer nombres de personas.
export function datosParaInforme({ municipio, periodo, informe, adoptadas, acciones, intervenciones, nombreCategoria }) {
  const indicador = (f) => ({
    indicador: f.ind.que_medimos,
    eje: nombreCategoria.get(f.ind.id_eje) ?? null,
    valor: f.textoAhora,
    anterior: f.textoAntes,
  })
  const iniciativa = (a) => {
    const fechas = intervenciones.filter(i => i.id_accion === a.id).map(i => i.fecha).filter(Boolean).sort()
    return {
      nombre: a.nombre_iniciativa,
      estado: ESTADOS_ACCION[a.estado] ?? a.estado ?? 'sin estado',
      resultadoEsperado: a.resultado_esperado || null,
      seguimientosRegistrados: fechas.length,
      ultimoSeguimiento: fechas.at(-1) ?? null,
    }
  }
  const conDato = informe.filas.filter(f => f.ahora)
  const sueltas = acciones.filter(a => !adoptadas.some(l => l.id === a.idlinea_municipio))
  return {
    municipio,
    periodo: periodo.nombre,
    periodoAnterior: informe.anterior?.nombre ?? null,
    lineas: adoptadas.map(l => ({
      linea: l.lista_lineas_tematicas?.nombre,
      objetivo: l.objetivo_general || null,
      iniciativas: acciones.filter(a => a.idlinea_municipio === l.id).map(iniciativa),
    })),
    iniciativasSinLinea: sueltas.map(iniciativa),
    logros: conDato.filter(f => f.logro).map(indicador),
    retrocesos: conDato.filter(f => f.sentido === 'retroceso').map(indicador),
    situacionActual: conDato.filter(f => !f.logro && f.sentido !== 'retroceso').map(indicador),
    indicadoresConDato: conDato.length,
    indicadoresEsperados: informe.filas.length,
  }
}

const hex = (color) => color.replace('#', '')
const relleno = (color) => ({ type: ShadingType.CLEAR, color: 'auto', fill: hex(color) })

export async function descargarWordInforme(nombreArchivo, texto) {
  const doc = estructurar(texto)
  const banda = (hijos, extra) => new Paragraph({ shading: relleno('#0b196d'), indent: { left: 170, right: 170 }, children: hijos, ...extra })
  const blanco = (text, extra) => new TextRun({ text, color: 'FFFFFF', ...extra })
  const hijos = [
    banda([blanco(INSTITUCION.toUpperCase(), { size: 16, bold: true })], { spacing: { after: 0 } }),
    banda([blanco(doc.titulo, { size: 36, bold: true })], { spacing: { before: 0, after: 0 } }),
    banda(doc.meta.flatMap(m => [blanco(`${m.nombre}: `, { size: 20 }), blanco(`${m.valor}     `, { size: 20, bold: true })]), {
      spacing: { before: 0, after: 240 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 24, color: 'FF7F11', space: 6 } },
    }),
  ]
  let lista = 0 // cada sección numerada vuelve a empezar en 1
  doc.secciones.forEach(s => {
    const estilo = estiloSeccion(s.titulo)
    const caja = estilo.destacada ? { shading: relleno(estilo.fondo), indent: { left: 170, right: 170 } } : {}
    lista += 1
    if (s.titulo) {
      hijos.push(new Paragraph({
        keepNext: true,
        spacing: { before: 200, after: 100 },
        ...caja,
        border: estilo.destacada ? undefined : { bottom: { style: BorderStyle.SINGLE, size: 6, color: hex(estilo.color), space: 3 } },
        children: [new TextRun({ text: s.titulo, bold: true, size: 26, color: hex(estilo.color) })],
      }))
    }
    s.bloques.forEach(b => hijos.push(new Paragraph({
      spacing: { after: 100 },
      ...caja,
      numbering: b.tipo === 'parrafo' ? undefined : { reference: `${b.tipo}-${hex(estilo.color)}`, level: 0, instance: lista },
      children: [new TextRun(b.texto)],
    })))
  })

  const colores = [...new Set(doc.secciones.map(s => estiloSeccion(s.titulo).color))]
  const nivel = (color, format, text) => ({
    level: 0, format, text, alignment: AlignmentType.LEFT,
    style: { paragraph: { indent: { left: 567, hanging: 283 } }, run: { color: hex(color), bold: true } },
  })
  const word = new Document({
    styles: { default: { document: { run: { font: 'Calibri', size: 21 }, paragraph: { spacing: { line: 276 } } } } },
    numbering: {
      config: colores.flatMap(c => [
        { reference: `vineta-${hex(c)}`, levels: [nivel(c, LevelFormat.BULLET, '•')] },
        { reference: `numero-${hex(c)}`, levels: [nivel(c, LevelFormat.DECIMAL, '%1.')] },
      ]),
    },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 850, bottom: 850, left: 1000, right: 1000 } } },
      footers: {
        default: new Footer({
          children: [new Paragraph({ children: [new TextRun({ children: [`${PIE} · Página `, PageNumber.CURRENT], size: 16, color: '5F5E6B' })] })],
        }),
      },
      children: hijos,
    }],
  })
  const url = URL.createObjectURL(await Packer.toBlob(word))
  const link = document.createElement('a')
  link.href = url
  link.download = `${nombreArchivo}.docx`
  link.click()
  URL.revokeObjectURL(url)
}
