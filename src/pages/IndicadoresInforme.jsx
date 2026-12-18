import { useEffect, useState } from 'react'
import { useNavigate, Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import {
  cargarBase, traerTodo, fechaCorta, periodoVigente, formatearValor, valorAlCorte, agregarMunicipios,
  descargarCsv, descargarPdf,
  filtrarIndicadores, lineasDe,
} from '../lib/indicadores'
import PaginaIndicadores, { Filtro, FiltrosCategorias, BOTON, BOTON_SUAVE } from '../components/PaginaIndicadores'

const COHORTE = 2
const ENCABEZADO = ['Eje', 'Indicador', 'Valor', 'Municipios con dato', 'Pendientes de revisión', 'Observaciones']

export default function IndicadoresInforme() {
  const { profile, isAdmin } = useAuth()
  const navigate = useNavigate()
  const [datos, setDatos] = useState(null)
  const [idPeriodo, setIdPeriodo] = useState('')
  const [idMunicipio, setIdMunicipio] = useState('')
  const [filtros, setFiltros] = useState({})
  const [aviso, setAviso] = useState(null)

  useEffect(() => {
    if (!isAdmin) return
    Promise.all([
      cargarBase(COHORTE),
      traerTodo(() => supabase.from('municipios').select('id, nombre').eq('id_cohorte', COHORTE).order('nombre')),
      traerTodo(() => supabase.from('indicador_mediciones').select('*').order('id')),
      traerTodo(() => supabase.from('lineas_municipio').select('idmunicipio, idlinea').eq('id_cohorte', COHORTE).order('id')),
    ]).then(([base, municipios, mediciones, adoptadas]) => {
      setDatos({ ...base, municipios, mediciones, adoptadas })
      setIdPeriodo(String((periodoVigente(base.periodos) ?? base.periodos.at(-1))?.id ?? ''))
    }).catch(err => {
      console.error('Error armando el informe:', err)
      setAviso({ texto: `Error al cargar: ${err.message}`, tipo: 'error' })
    })
  }, [isAdmin])

  // El perfil llega después que la sesión: recién con perfil se sabe si es admin
  if (profile && !isAdmin) return <Navigate to="/" replace />

  const periodo = datos?.periodos.find(p => p.id === Number(idPeriodo))
  const municipios = datos ? datos.municipios.filter(m => !idMunicipio || m.id === Number(idMunicipio)) : []

  const filas = !periodo ? [] : filtrarIndicadores(datos.indicadores.filter(i => i.activo), filtros).map(ind => {
    const delIndicador = datos.mediciones.filter(m => m.id_indicador === ind.id)
    const resultados = municipios.map(m => valorAlCorte(ind, delIndicador.filter(x => x.idmunicipio === m.id), periodo, datos.periodos))
    const conDato = resultados.filter(Boolean)
    const pendientes = delIndicador.filter(x => x.estado === 'pendiente' && x.id_periodo === periodo.id
      && municipios.some(m => m.id === x.idmunicipio)).length
    const viejos = conDato.filter(r => r.sinActualizarDesde)
    // Si el eje está vinculado a líneas, se espera el dato solo de quienes las eligieron (o ya lo cargaron)
    const lineas = lineasDe(ind, datos.ejeLineas)
    const esperados = municipios.filter((m, i) => !lineas.length || resultados[i]
      || datos.adoptadas.some(a => a.idmunicipio === m.id && lineas.includes(a.idlinea))).length
    let valor, observaciones = ''
    if (idMunicipio) {
      valor = conDato.length ? formatearValor(ind, conDato[0].valor, datos.escala) : 'Sin datos'
      if (viejos.length) observaciones = `Sin actualizar desde ${fechaCorta(viejos[0].sinActualizarDesde)}`
    } else {
      valor = agregarMunicipios(ind, resultados, datos.escala)
      if (viejos.length) observaciones = `${viejos.length} sin actualizar en el período`
    }
    return {
      id: ind.id,
      celdas: [datos.nombreCategoria.get(ind.id_eje), ind.nombre_indicador, valor,
        `${conDato.length} de ${esperados}`, pendientes, observaciones],
    }
  })

  const porRevisar = datos ? datos.municipios
    .map(m => ({ ...m, n: datos.mediciones.filter(x => x.idmunicipio === m.id && x.estado === 'pendiente').length }))
    .filter(m => m.n) : []

  const nombreArchivo = `informe_indicadores_${periodo?.fecha_corte ?? ''}`
  const alcance = idMunicipio ? municipios[0]?.nombre : 'Todos los municipios'
  const subtitulo = periodo
    ? `${alcance} · ${periodo.nombre} (corte ${fechaCorta(periodo.fecha_corte)})${periodo.cerrado ? '' : ' · Período abierto, datos provisorios'}`
    : ''

  return (
    <PaginaIndicadores
      titulo="Informe de indicadores" subtitulo={subtitulo} aviso={aviso}
      acciones={<>
        <button type="button" className={BOTON_SUAVE} onClick={() => navigate('/admin/indicadores')}>Configuración</button>
        <button type="button" className={BOTON} disabled={!filas.length}
          onClick={() => descargarCsv(nombreArchivo, [['Informe', subtitulo], ENCABEZADO, ...filas.map(f => f.celdas)])}>Excel</button>
        <button type="button" className={BOTON} disabled={!filas.length}
          onClick={() => descargarPdf(nombreArchivo, 'Informe de indicadores MUNA', subtitulo, ENCABEZADO, filas.map(f => f.celdas))}>PDF</button>
      </>}
    >
      {!datos && <p className="text-on-surface-variant">Cargando…</p>}
      {datos && <>
        <div className="flex flex-wrap gap-3">
          <Filtro etiqueta="Período" todos={null} valor={idPeriodo} onChange={setIdPeriodo} opciones={datos.periodos} />
          <Filtro etiqueta="Municipio" valor={idMunicipio} onChange={setIdMunicipio} opciones={datos.municipios} />
        </div>
        <FiltrosCategorias categorias={datos.categorias} filtros={filtros} setFiltros={setFiltros} />

        {porRevisar.length > 0 && (
          <div className="rounded-2xl border border-[#f97316]/50 p-3 text-sm flex flex-wrap items-center gap-2">
            <strong>Cargas por revisar:</strong>
            {porRevisar.map(m => (
              <button key={m.id} type="button" className={BOTON_SUAVE} onClick={() => navigate(`/municipio/${m.id}/indicadores`)}>
                {m.nombre} ({m.n})
              </button>
            ))}
          </div>
        )}

        <div className="overflow-x-auto bg-surface-container-lowest rounded-2xl border border-outline-variant/40">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr>{ENCABEZADO.map(t => <th key={t} className="text-left p-3 border-b border-outline-variant/40 text-xs uppercase text-on-surface-variant">{t}</th>)}</tr>
            </thead>
            <tbody>
              {filas.map(f => (
                <tr key={f.id} className="align-top">
                  {f.celdas.map((c, i) => <td key={i} className="p-3 border-b border-outline-variant/20">{c}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          {!filas.length && <p className="p-4 text-on-surface-variant">No hay indicadores activos para esos filtros.</p>}
        </div>
      </>}
    </PaginaIndicadores>
  )
}
