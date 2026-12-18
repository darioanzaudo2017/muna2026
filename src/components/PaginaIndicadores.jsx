// Marco común de las pantallas de indicadores (menú lateral, encabezado y aviso) y controles.
import { useState } from 'react'
import SlideBar from './SlideBar'

export const CAMPO = 'w-full p-3 bg-surface-container rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm text-on-surface disabled:opacity-60'
export const BOTON = 'px-4 h-10 rounded-full bg-primary text-on-primary font-bold text-label-md border-none cursor-pointer disabled:opacity-50'
export const BOTON_SUAVE = 'px-4 h-10 rounded-full bg-surface-container-high text-on-surface-variant font-bold text-label-md border-none cursor-pointer disabled:opacity-50'

// Para buscar sin que importen tildes ni mayúsculas
export const sinAcentos = (t) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export default function PaginaIndicadores({ titulo, subtitulo, acciones, aviso, imprimirSinEncabezado, children }) {
  const [menu, setMenu] = useState(false)
  return (
    <div className="min-h-screen print:min-h-0 bg-surface print:bg-white text-on-surface [print-color-adjust:exact] [-webkit-print-color-adjust:exact]">
      <div className="print:hidden"><SlideBar isOpen={menu} onClose={() => setMenu(false)} /></div>
      <div className="md:ml-64 print:!ml-0">
        <header className={`flex flex-wrap items-center justify-between gap-3 px-4 sm:px-8 py-4 border-b border-outline-variant/30 bg-surface-container-lowest ${imprimirSinEncabezado ? 'print:hidden' : ''}`}>
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setMenu(true)} aria-label="Abrir menú"
              className="md:hidden p-2 rounded-xl bg-transparent border-none cursor-pointer">
              <span className="material-symbols-outlined">menu</span>
            </button>
            <div>
              <h1 className="text-title-md font-bold m-0">{titulo}</h1>
              {subtitulo && <p className="text-xs text-on-surface-variant m-0">{subtitulo}</p>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">{acciones}</div>
        </header>
        <main className={`p-4 sm:p-8 space-y-4 ${imprimirSinEncabezado ? 'print:!p-0' : ''}`}>{children}</main>
      </div>
      {aviso && (
        <div role="status" className={`print:hidden fixed top-4 right-4 z-[80] px-4 py-3 rounded-xl shadow-lg text-sm font-semibold ${
          aviso.tipo === 'error' ? 'bg-error-container text-on-error-container' : 'bg-primary-container text-on-primary-container'
        }`}>
          {aviso.texto}
        </div>
      )}
    </div>
  )
}

export function Modal({ titulo, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
      <div className="bg-surface-container-lowest rounded-2xl shadow-xl w-full max-w-[640px] max-h-[90vh] overflow-y-auto p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-title-md font-bold text-primary m-0">{titulo}</h2>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="bg-transparent border-none cursor-pointer text-on-surface-variant">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Etiqueta({ texto, children }) {
  return (
    <label className="block space-y-1">
      <span className="text-label-md font-semibold block">{texto}</span>
      {children}
    </label>
  )
}

export function Filtro({ etiqueta, valor, onChange, opciones, todos = 'Todos' }) {
  return (
    <label className="flex items-center gap-2 text-xs font-semibold text-on-surface-variant">
      {etiqueta}
      <select value={valor} onChange={e => onChange(e.target.value)}
        className="bg-surface-container border border-outline-variant/40 rounded-xl px-3 py-2 text-sm max-w-[240px]">
        {todos && <option value="">{todos}</option>}
        {opciones.map(o => <option key={o.id} value={o.id}>{o.nombre}</option>)}
      </select>
    </label>
  )
}

export function FiltrosCategorias({ categorias, filtros, setFiltros }) {
  const lista = [['eje', 'Eje'], ['dimension', 'Dimensión'], ['nivel', 'Nivel'], ['evidencia', 'Evidencia']]
  return (
    <div className="flex flex-wrap gap-3">
      {lista.map(([tipo, etiqueta]) => (
        <Filtro key={tipo} etiqueta={etiqueta} valor={filtros[tipo] ?? ''}
          onChange={v => setFiltros(f => ({ ...f, [tipo]: v }))}
          opciones={categorias.filter(c => c.tipo === tipo)} />
      ))}
    </div>
  )
}
