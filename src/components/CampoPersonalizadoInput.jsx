// Render de un campo personalizado (actividades y eventos comparten los mismos tipos)
export default function CampoPersonalizadoInput({ campo, valor, onChange }) {
  if (campo.tipo === 'texto') {
    return (
      <input
        type="text"
        className="w-full p-3 bg-surface-container-lowest rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm"
        value={typeof valor === 'string' ? valor : ''}
        onChange={(e) => onChange(e.target.value)}
      />
    )
  }

  if (campo.tipo === 'numero') {
    return (
      <input
        type="number"
        className="w-full p-3 bg-surface-container-lowest rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm"
        value={valor ?? ''}
        onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
      />
    )
  }

  if (campo.tipo === 'fecha') {
    return (
      <input
        type="date"
        className="w-full p-3 bg-surface-container-lowest rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm"
        value={typeof valor === 'string' ? valor : ''}
        onChange={(e) => onChange(e.target.value)}
      />
    )
  }

  if (campo.tipo === 'opcion') {
    return (
      <select
        className="w-full p-3 bg-surface-container-lowest rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm cursor-pointer"
        value={typeof valor === 'string' ? valor : ''}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Seleccionar…</option>
        {(campo.config?.opciones || []).map(op => <option key={op} value={op}>{op}</option>)}
      </select>
    )
  }

  if (campo.tipo === 'boolean') {
    return (
      <select
        className="w-full p-3 bg-surface-container-lowest rounded-xl border border-outline-variant focus:outline-none focus:ring-1 focus:ring-primary text-sm cursor-pointer"
        value={valor === true ? 'true' : valor === false ? 'false' : ''}
        onChange={(e) => onChange(e.target.value === '' ? undefined : e.target.value === 'true')}
      >
        <option value="">Sin definir</option>
        <option value="true">Sí</option>
        <option value="false">No</option>
      </select>
    )
  }

  if (campo.tipo === 'checklist') {
    const items = campo.config?.items || []
    const hechos = items.filter(it => valor && valor[it] === true).length
    const actual = (valor && typeof valor === 'object') ? valor : {}
    return (
      <div className="space-y-1.5">
        <div className="flex items-center gap-2 text-[11px] font-semibold text-on-surface-variant">
          <span>{hechos} de {items.length} completados</span>
          <div className="flex-1 h-1.5 rounded-full bg-surface-container-high overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all"
              style={{ width: items.length ? `${(hechos / items.length) * 100}%` : '0%' }}
            />
          </div>
        </div>
        {items.map(item => (
          <label key={item} className="flex items-center gap-2.5 text-sm cursor-pointer select-none">
            <input
              type="checkbox"
              className="rounded text-primary border-outline-variant/50 focus:ring-primary"
              checked={!!(valor && valor[item] === true)}
              onChange={() => onChange({ ...actual, [item]: !actual[item] })}
            />
            <span className={valor && valor[item] ? 'text-outline line-through' : 'text-on-surface'}>{item}</span>
          </label>
        ))}
      </div>
    )
  }

  return null
}
