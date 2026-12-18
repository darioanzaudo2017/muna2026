-- Textos editables del informe (marco de enfoque de derechos).
-- Solo crea una tabla nueva. Deshacer con: drop table public.indicador_textos;

create table public.indicador_textos (
  clave text primary key,   -- 'inicio', 'escala', 'cierre' o 'dim_<id de la dimensión>'
  texto text not null
);

alter table public.indicador_textos enable row level security;
revoke all on public.indicador_textos from anon;
grant select, insert, update on public.indicador_textos to authenticated;

create policy "select textos" on public.indicador_textos for select to authenticated using (auth.uid() is not null);
create policy "insert textos" on public.indicador_textos for insert to authenticated with check (public.is_admin());
create policy "update textos" on public.indicador_textos for update to authenticated using (public.is_admin()) with check (public.is_admin());

insert into public.indicador_textos (clave, texto) values
('inicio', 'Niñas, niños y adolescentes son sujetos de derechos, y el Estado tiene la obligación de garantizarlos (Convención sobre los Derechos del Niño, Ley nacional 26.061 y Ley provincial 9944). Este informe muestra cómo avanzan las capacidades del municipio para cumplir con esa responsabilidad.'),
('escala', 'Avanzar en la escala significa pasar de acciones aisladas a mecanismos formalizados, que funcionan de manera regular y se sostienen con recursos propios.'),
('cierre', 'Los indicadores muestran avances en la capacidad de garantizar derechos, no prueban por sí solos que estén garantizados. La falta de un dato no significa que no haya acciones.');

insert into public.indicador_textos (clave, texto)
select 'dim_' || c.id, v.texto
from (values
  ('Institucionalización', 'Los derechos se sostienen cuando hay normas, áreas, presupuesto y equipos que permanecen más allá de las personas y las gestiones.'),
  ('Articulación', 'Los derechos son integrales: ninguna área puede garantizarlos sola.'),
  ('Participación', 'Niñas, niños y adolescentes tienen derecho a ser oídos y a que su opinión se tenga en cuenta en las decisiones que los afectan.'),
  ('Políticas públicas', 'Un derecho se vuelve efectivo cuando hay servicios y programas que llegan a quienes los necesitan, sin discriminación.'),
  ('Enfoque de derechos', 'Planificar con datos, capacitar a los equipos y evaluar lo hecho permite decidir según el interés superior de niñas, niños y adolescentes.')
) as v(nombre, texto)
join public.indicador_categorias c on c.tipo = 'dimension' and c.nombre = v.nombre;
