import { useNavigate, useParams } from 'react-router-dom'
import PaginaIndicadores, { BOTON_SUAVE } from '../components/PaginaIndicadores'
import ListaIndicadores from '../components/ListaIndicadores'

export default function IndicadoresMunicipio() {
  const { id } = useParams()
  const navigate = useNavigate()
  return (
    <PaginaIndicadores
      titulo="Indicadores"
      acciones={<>
        <button type="button" className={BOTON_SUAVE} onClick={() => navigate(`/municipio/${id}/informe`)}>Ver informe</button>
        <button type="button" className={BOTON_SUAVE} onClick={() => navigate(`/municipio/${id}`)}>Volver al municipio</button>
      </>}
    >
      <ListaIndicadores key={id} idMunicipio={Number(id)} />
    </PaginaIndicadores>
  )
}
