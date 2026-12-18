import { useCallback, useEffect, useState } from 'react'
import { useNavigate, Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { TIPOS, cargarBase, traerTodo, fechaCorta, cargarTextos, filtrarIndicadores } from '../lib/indicadores'
import PaginaIndicadores, { Modal, Etiqueta, FiltrosCategorias, sinAcentos, CAMPO, BOTON, BOTON_SUAVE } from '../components/PaginaIndicadores'

// Por ahora los indicadores son solo de la Cohorte 2026
const COHORTE = 2
const PESTANAS = ['Indicadores', 'Categorías', 'Líneas temáticas', 'Textos del informe', 'Escala 0–5', 'Períodos']
const TIPOS_CATEGORIA = { eje: 'Ejes temáticos', dimension: 'Dimensiones', nivel: 'Niveles', evidencia: 'Tipos de evidencia' }
const lineas = (texto) => texto.split('\n').map(l => l.trim()).filter(Boolean)

const formDesde = (ind) => ({
  codigo: '', orden: 0, id_eje: '', id_dimension: '', id_nivel: '', ids_evidencia: [],
  que_medimos: '', pregunta: '', nombre_indicador: '', tipo_respuesta: 'si_no', lectura: 'situacion',
  municipio_ve: false, municipio_carga: false, activo: true, preguntas_autodiag: '', observacion: '',
  ...ind,
  opciones: (ind?.config?.opciones ?? []).join('\n'),
  campos: (ind?.config?.campos ?? []).map(c => c.label).join('\n'),
  unidad: ind?.config?.unidad ?? '',
  ratio: ind?.config?.ratio ?? false,
})

function FormIndicador({ indicador, categorias, conDatos, onClose, onGuardar }) {
  const [form, setForm] = useState(() => formDesde(indicador))
  const [guardando, setGuardando] = useState(false)
  const set = (campo, valor) => setForm(f => ({ ...f, [campo]: valor }))
  const de = (tipo) => categorias.filter(c => c.tipo === tipo && (c.activa || c.id === form[`id_${tipo}`]))
  const conOpciones = ['categorica', 'multiple'].includes(form.tipo_respuesta)
  const conCampos = ['numerico', 'porcentaje', 'tasa'].includes(form.tipo_respuesta)

  const enviar = async (e) => {
    e.preventDefault()
    setGuardando(true)
    const config = { ...(indicador?.config ?? {}) }
    delete config.opciones
    delete config.campos
    delete config.ratio
    delete config.unidad
    if (conOpciones) config.opciones = lineas(form.opciones)
    if (conCampos) {
      if (form.unidad.trim()) config.unidad = form.unidad.trim()
      if (form.tipo_respuesta === 'porcentaje' && form.ratio) config.ratio = true
      // Las claves se conservan por posición para no perder lo ya cargado al renombrar
      else if (lineas(form.campos).length) {
        config.campos = lineas(form.campos).map((label, i) => ({ key: indicador?.config?.campos?.[i]?.key ?? `c${i + 1}`, label }))
      }
    }
    const texto = (v) => v?.trim() || null
    await onGuardar({
      id_cohorte: COHORTE,
      codigo: form.codigo.trim(),
      orden: Number(form.orden) || 0,
      id_eje: Number(form.id_eje),
      id_dimension: Number(form.id_dimension),
      id_nivel: Number(form.id_nivel),
      ids_evidencia: form.ids_evidencia,
      que_medimos: form.que_medimos.trim(),
      pregunta: form.pregunta.trim(),
      nombre_indicador: form.nombre_indicador.trim(),
      tipo_respuesta: form.tipo_respuesta,
      lectura: form.lectura,
      municipio_ve: form.municipio_ve,
      municipio_carga: form.municipio_carga,
      activo: form.activo,
      preguntas_autodiag: texto(form.preguntas_autodiag),
      observacion: texto(form.observacion),
      config,
    })
    setGuardando(false)
  }

  return (
    <Modal titulo={indicador ? 'Editar indicador' : 'Nuevo indicador'} onClose={onClose}>
      <form onSubmit={enviar} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Etiqueta texto="Código"><input required className={CAMPO} value={form.codigo} onChange={e => set('codigo', e.target.value)} /></Etiqueta>
          <Etiqueta texto="Orden"><input type="number" className={CAMPO} value={form.orden} onChange={e => set('orden', e.target.value)} /></Etiqueta>
        </div>
        <Etiqueta texto="Qué queremos medir"><input required className={CAMPO} value={form.que_medimos} onChange={e => set('que_medimos', e.target.value)} /></Etiqueta>
        <Etiqueta texto="Pregunta"><textarea required rows={2} className={CAMPO} value={form.pregunta} onChange={e => set('pregunta', e.target.value)} /></Etiqueta>
        <Etiqueta texto="Indicador resultante"><textarea required rows={2} className={CAMPO} value={form.nombre_indicador} onChange={e => set('nombre_indicador', e.target.value)} /></Etiqueta>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[['eje', 'Eje'], ['dimension', 'Dimensión'], ['nivel', 'Nivel']].map(([tipo, texto]) => (
            <Etiqueta key={tipo} texto={texto}>
              <select required className={CAMPO} value={form[`id_${tipo}`]} onChange={e => set(`id_${tipo}`, Number(e.target.value))}>
                <option value="">Elegir…</option>
                {de(tipo).map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </Etiqueta>
          ))}
        </div>
        <fieldset className="border-none p-0 m-0">
          <legend className="text-label-md font-semibold mb-1">Evidencia</legend>
          <div className="flex flex-wrap gap-3">
            {categorias.filter(c => c.tipo === 'evidencia').map(c => (
              <label key={c.id} className="flex items-center gap-1 text-sm">
                <input type="checkbox" checked={form.ids_evidencia.includes(c.id)}
                  onChange={e => set('ids_evidencia', e.target.checked ? [...form.ids_evidencia, c.id] : form.ids_evidencia.filter(x => x !== c.id))} />
                {c.nombre}
              </label>
            ))}
          </div>
        </fieldset>
        {conDatos && (
          <p className="text-xs text-on-surface-variant m-0">
            Ya tiene mediciones: no se puede cambiar el tipo ni las opciones. Para eso, desactivalo y creá uno nuevo.
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Etiqueta texto="Tipo de respuesta">
            <select disabled={conDatos} className={CAMPO} value={form.tipo_respuesta} onChange={e => set('tipo_respuesta', e.target.value)}>
              {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Etiqueta>
          <Etiqueta texto="Cómo se lee en el informe">
            <select className={CAMPO} value={form.lectura} onChange={e => set('lectura', e.target.value)}>
              <option value="situacion">Situación al corte (último dato)</option>
              <option value="acumulado">Acumulado del cuatrimestre</option>
            </select>
          </Etiqueta>
        </div>
        {conOpciones && (
          <Etiqueta texto="Opciones (una por línea)">
            <textarea required disabled={conDatos} rows={5} className={CAMPO} value={form.opciones} onChange={e => set('opciones', e.target.value)} />
          </Etiqueta>
        )}
        {form.tipo_respuesta === 'porcentaje' && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" disabled={conDatos} checked={form.ratio} onChange={e => set('ratio', e.target.checked)} />
            Se carga numerador y denominador, y el porcentaje se calcula
          </label>
        )}
        {conCampos && !(form.tipo_respuesta === 'porcentaje' && form.ratio) && (
          <>
            <Etiqueta texto="Cifras a cargar (una por línea; vacío = un solo valor)">
              <textarea disabled={conDatos} rows={3} className={CAMPO} value={form.campos} onChange={e => set('campos', e.target.value)} />
            </Etiqueta>
            <Etiqueta texto="Unidad o aclaración"><input className={CAMPO} value={form.unidad} onChange={e => set('unidad', e.target.value)} /></Etiqueta>
          </>
        )}
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={form.municipio_ve}
              onChange={e => setForm(f => ({ ...f, municipio_ve: e.target.checked, municipio_carga: e.target.checked && f.municipio_carga }))} />
            El municipio lo ve
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={form.municipio_carga}
              onChange={e => setForm(f => ({ ...f, municipio_carga: e.target.checked, municipio_ve: e.target.checked || f.municipio_ve }))} />
            El municipio lo carga
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={form.activo} onChange={e => set('activo', e.target.checked)} />
            Activo
          </label>
        </div>
        <Etiqueta texto="Preguntas del autodiagnóstico relacionadas"><input className={CAMPO} value={form.preguntas_autodiag ?? ''} onChange={e => set('preguntas_autodiag', e.target.value)} /></Etiqueta>
        <Etiqueta texto="Observación"><textarea rows={2} className={CAMPO} value={form.observacion ?? ''} onChange={e => set('observacion', e.target.value)} /></Etiqueta>
        <div className="flex justify-end gap-2">
          <button type="button" className={BOTON_SUAVE} onClick={onClose}>Cancelar</button>
          <button type="submit" className={BOTON} disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </form>
    </Modal>
  )
}

export default function IndicadoresConfig() {
  const { profile, isAdmin } = useAuth()
  const navigate = useNavigate()
  const [base, setBase] = useState(null)
  const [conDatos, setConDatos] = useState(new Set())
  const [lineasTematicas, setLineasTematicas] = useState([])
  const [textos, setTextos] = useState({})
  const [pestana, setPestana] = useState(PESTANAS[0])
  const [filtros, setFiltros] = useState({})
  const [busqueda, setBusqueda] = useState('')
  const [editando, setEditando] = useState(undefined) // undefined: cerrado, null: nuevo
  const [aviso, setAviso] = useState(null)

  const avisar = (texto, tipo = 'success') => {
    setAviso({ texto, tipo })
    setTimeout(() => setAviso(null), 4000)
  }

  const recargar = useCallback(async () => {
    try {
      const [datos, usados, catalogoLineas, textosInforme] = await Promise.all([
        cargarBase(COHORTE),
        traerTodo(() => supabase.from('indicador_mediciones').select('id_indicador').order('id')),
        traerTodo(() => supabase.from('lista_lineas_tematicas').select('id, nombre, activa').order('id')),
        cargarTextos(),
      ])
      setBase(datos)
      setTextos(textosInforme)
      setLineasTematicas(catalogoLineas.filter(l => l.activa !== false))
      setConDatos(new Set(usados.map(m => m.id_indicador)))
    } catch (err) {
      console.error('Error cargando indicadores:', err)
      setAviso({ texto: `Error al cargar: ${err.message}`, tipo: 'error' })
    }
  }, [])

  useEffect(() => { if (isAdmin) recargar() }, [isAdmin, recargar])

  // El perfil llega después que la sesión: recién con perfil se sabe si es admin
  if (profile && !isAdmin) return <Navigate to="/" replace />

  // Inserta o actualiza una fila; `clave` es la columna que la identifica
  const guardar = async (tabla, fila, valorClave, clave = 'id') => {
    const consulta = valorClave === undefined
      ? supabase.from(tabla).insert(fila)
      : supabase.from(tabla).update(fila).eq(clave, valorClave)
    const { data, error } = await consulta.select()
    if (error || !data?.length) {
      avisar(`No se pudo guardar: ${error?.message ?? 'sin permiso'}`, 'error')
      return false
    }
    await recargar()
    avisar('Guardado')
    return true
  }

  const vincular = async (id_eje, id_linea, marcado) => {
    const tabla = supabase.from('indicador_eje_lineas')
    const { error } = marcado ? await tabla.insert({ id_eje, id_linea }) : await tabla.delete().match({ id_eje, id_linea })
    if (error) return avisar(`No se pudo guardar: ${error.message}`, 'error')
    await recargar()
  }

  const renombrar = (cat) => {
    const nombre = window.prompt('Nuevo nombre', cat.nombre)?.trim()
    if (nombre && nombre !== cat.nombre) guardar('indicador_categorias', { nombre }, cat.id)
  }
  const nuevaCategoria = (tipo) => {
    const nombre = window.prompt(`Nombre (${TIPOS_CATEGORIA[tipo]})`)?.trim()
    const orden = base.categorias.filter(c => c.tipo === tipo).length + 1
    if (nombre) guardar('indicador_categorias', { tipo, nombre, orden })
  }
  const nuevoPeriodo = (e) => {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target))
    guardar('indicador_periodos', { ...f, id_cohorte: COHORTE })
  }
  const alternarPeriodo = (p) => {
    const pregunta = p.cerrado
      ? `¿Reabrir "${p.nombre}"? Sus valores aprobados se podrán modificar.`
      : `¿Cerrar "${p.nombre}"? Lo aprobado queda congelado y lo pendiente pasa al período siguiente al editarse.`
    if (window.confirm(pregunta)) guardar('indicador_periodos', { cerrado: !p.cerrado }, p.id)
  }

  const texto = sinAcentos(busqueda.trim())
  const visibles = base ? filtrarIndicadores(base.indicadores, filtros).filter(i =>
    !texto || sinAcentos(`${i.codigo} ${i.pregunta} ${i.que_medimos} ${i.nombre_indicador}`).includes(texto)) : []

  // Cambia la visibilidad municipal de todos los que muestra la búsqueda y los filtros
  const cambiarVarios = async (cambio, accion) => {
    if (!window.confirm(`${accion} ${visibles.length} indicadores (los que ves en la lista). ¿Continuar?`)) return
    const { data, error } = await supabase.from('indicadores').update(cambio).in('id', visibles.map(i => i.id)).select('id')
    if (error || !data?.length) return avisar(`No se pudo guardar: ${error?.message ?? 'sin permiso'}`, 'error')
    await recargar()
    avisar(`${data.length} indicadores actualizados`)
  }

  return (
    <PaginaIndicadores
      titulo="Indicadores" subtitulo="Catálogo, categorías y períodos · Cohorte 2026" aviso={aviso}
      acciones={<>
        <button type="button" className={BOTON_SUAVE} onClick={() => navigate('/admin/indicadores/informe')}>Ver informe</button>
        {pestana === 'Indicadores' && <button type="button" className={BOTON} onClick={() => setEditando(null)}>Nuevo indicador</button>}
      </>}
    >
      <div className="flex flex-wrap gap-2">
        {PESTANAS.map(p => (
          <button key={p} type="button" onClick={() => setPestana(p)} className={p === pestana ? BOTON : BOTON_SUAVE}>{p}</button>
        ))}
      </div>

      {!base && <p className="text-on-surface-variant">Cargando…</p>}

      {base && pestana === 'Indicadores' && <>
        <input type="search" aria-label="Buscar indicador" placeholder="Buscar por código o texto…" className={`${CAMPO} sm:!w-80`}
          value={busqueda} onChange={e => setBusqueda(e.target.value)} />
        <FiltrosCategorias categorias={base.categorias} filtros={filtros} setFiltros={setFiltros} />
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs text-on-surface-variant m-0 mr-2">{visibles.length} de {base.indicadores.length} indicadores</p>
          {visibles.length > 0 && [
            ['El municipio ve', { municipio_ve: true }, 'El municipio va a ver'],
            ['El municipio ve y carga', { municipio_ve: true, municipio_carga: true }, 'El municipio va a ver y cargar'],
            ['Ocultar al municipio', { municipio_ve: false, municipio_carga: false }, 'El municipio va a dejar de ver'],
          ].map(([boton, cambio, accion]) => (
            <button key={boton} type="button" className={BOTON_SUAVE} onClick={() => cambiarVarios(cambio, accion)}>{boton} ({visibles.length})</button>
          ))}
        </div>
        {visibles.map(ind => (
          <div key={ind.id} className={`bg-surface-container-lowest rounded-2xl border border-outline-variant/40 p-4 flex flex-col sm:flex-row gap-3 justify-between ${ind.activo ? '' : 'opacity-60'}`}>
            <div className="min-w-0">
              <p className="text-xs text-on-surface-variant m-0">
                {ind.codigo} · {base.nombreCategoria.get(ind.id_eje)} · {TIPOS[ind.tipo_respuesta]}
                {ind.lectura === 'acumulado' && ' · Acumulado'}
              </p>
              <p className="font-semibold m-0">{ind.nombre_indicador}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs shrink-0">
              {[['municipio_ve', 'Municipio ve'], ['municipio_carga', 'Municipio carga'], ['activo', 'Activo']].map(([campo, texto]) => (
                <label key={campo} className="flex items-center gap-1">
                  <input type="checkbox" checked={ind[campo]}
                    onChange={e => {
                      const cambio = { [campo]: e.target.checked }
                      if (campo === 'municipio_carga' && e.target.checked) cambio.municipio_ve = true
                      if (campo === 'municipio_ve' && !e.target.checked) cambio.municipio_carga = false
                      guardar('indicadores', cambio, ind.id)
                    }} />
                  {texto}
                </label>
              ))}
              <button type="button" className={BOTON_SUAVE} onClick={() => setEditando(ind)}>Editar</button>
            </div>
          </div>
        ))}
      </>}

      {base && pestana === 'Categorías' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {Object.entries(TIPOS_CATEGORIA).map(([tipo, titulo]) => (
            <section key={tipo} className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 p-4">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-title-md font-bold m-0">{titulo}</h2>
                <button type="button" className={BOTON_SUAVE} onClick={() => nuevaCategoria(tipo)}>Agregar</button>
              </div>
              {base.categorias.filter(c => c.tipo === tipo).map(c => (
                <div key={c.id} className="flex items-center justify-between gap-2 py-2 border-b border-outline-variant/20">
                  <span className={c.activa ? '' : 'text-outline line-through'}>{c.nombre}</span>
                  <span className="flex gap-2 shrink-0">
                    <button type="button" className="bg-transparent border-none cursor-pointer text-primary text-xs font-bold" onClick={() => renombrar(c)}>Renombrar</button>
                    <button type="button" className="bg-transparent border-none cursor-pointer text-on-surface-variant text-xs font-bold"
                      onClick={() => guardar('indicador_categorias', { activa: !c.activa }, c.id)}>
                      {c.activa ? 'Desactivar' : 'Activar'}
                    </button>
                  </span>
                </div>
              ))}
            </section>
          ))}
        </div>
      )}

      {base && pestana === 'Líneas temáticas' && <>
        <p className="text-sm text-on-surface-variant m-0">
          Marcá qué ejes se completan dentro de cada línea. Un eje sin ninguna línea es “General” y aparece en todos los municipios.
        </p>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {lineasTematicas.map(l => (
            <fieldset key={l.id} className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 p-4 m-0">
              <legend className="font-bold px-1">{l.nombre}</legend>
              {base.categorias.filter(c => c.tipo === 'eje' && c.activa).map(eje => (
                <label key={eje.id} className="flex items-center gap-2 text-sm py-0.5">
                  <input type="checkbox" checked={base.ejeLineas.some(v => v.id_eje === eje.id && v.id_linea === l.id)}
                    onChange={e => vincular(eje.id, l.id, e.target.checked)} />
                  {eje.nombre}
                </label>
              ))}
            </fieldset>
          ))}
        </div>
      </>}

      {base && pestana === 'Textos del informe' && <>
        <p className="text-sm text-on-surface-variant m-0">Aparecen en el informe de cada municipio. Un texto vacío no se muestra.</p>
        {[
          ['inicio', 'Al inicio del informe'],
          ...base.categorias.filter(x => x.tipo === 'dimension' && x.activa).map(x => [`dim_${x.id}`, `Dimensión: ${x.nombre}`]),
          ['escala', 'Junto a la escala 0–5'],
          ['cierre', 'Al final del informe'],
        ].map(([clave, titulo]) => (
          <form key={clave} className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 p-4 space-y-2"
            onSubmit={e => {
              e.preventDefault()
              const texto = new FormData(e.target).get('texto').trim()
              if (clave in textos) guardar('indicador_textos', { texto }, clave, 'clave')
              else guardar('indicador_textos', { clave, texto })
            }}>
            <Etiqueta texto={titulo}><textarea name="texto" rows={3} className={CAMPO} defaultValue={textos[clave] ?? ''} /></Etiqueta>
            <button type="submit" className={BOTON_SUAVE}>Guardar</button>
          </form>
        ))}
      </>}

      {base && pestana === 'Escala 0–5' && base.escala.map(n => (
        <form key={n.nivel} className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 p-4 space-y-2"
          onSubmit={e => {
            e.preventDefault()
            guardar('indicador_escala_niveles', Object.fromEntries(new FormData(e.target)), n.nivel, 'nivel')
          }}>
          <Etiqueta texto={`Nivel ${n.nivel}`}><input name="estado" required className={CAMPO} defaultValue={n.estado} /></Etiqueta>
          <Etiqueta texto="Criterio verificable"><textarea name="criterio" required rows={2} className={CAMPO} defaultValue={n.criterio} /></Etiqueta>
          <button type="submit" className={BOTON_SUAVE}>Guardar nivel {n.nivel}</button>
        </form>
      ))}

      {base && pestana === 'Períodos' && <>
        {base.periodos.map(p => (
          <div key={p.id} className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 p-4 flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold m-0">{p.nombre} {p.cerrado && <span className="text-xs text-outline">· Cerrado</span>}</p>
              <p className="text-xs text-on-surface-variant m-0">Del {fechaCorta(p.fecha_inicio)} al {fechaCorta(p.fecha_corte)}</p>
            </div>
            <button type="button" className={BOTON_SUAVE} onClick={() => alternarPeriodo(p)}>{p.cerrado ? 'Reabrir' : 'Cerrar período'}</button>
          </div>
        ))}
        <form onSubmit={nuevoPeriodo} className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <Etiqueta texto="Nombre"><input name="nombre" required className={CAMPO} /></Etiqueta>
          <Etiqueta texto="Desde"><input name="fecha_inicio" type="date" required className={CAMPO} /></Etiqueta>
          <Etiqueta texto="Corte"><input name="fecha_corte" type="date" required className={CAMPO} /></Etiqueta>
          <button type="submit" className={BOTON}>Agregar período</button>
        </form>
      </>}

      {editando !== undefined && base && (
        <FormIndicador
          indicador={editando} categorias={base.categorias} conDatos={!!editando && conDatos.has(editando.id)}
          onClose={() => setEditando(undefined)}
          onGuardar={async (fila) => { if (await guardar('indicadores', fila, editando?.id)) setEditando(undefined) }}
        />
      )}
    </PaginaIndicadores>
  )
}
