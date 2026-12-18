-- Vincula los ejes de los indicadores con las líneas temáticas que elige el municipio.
-- Solo crea una tabla nueva. Deshacer con: drop table public.indicador_eje_lineas;

create table public.indicador_eje_lineas (
  id_eje bigint not null references public.indicador_categorias(id),
  id_linea bigint not null references public.lista_lineas_tematicas(id) on delete cascade,
  primary key (id_eje, id_linea)
);

alter table public.indicador_eje_lineas enable row level security;
revoke all on public.indicador_eje_lineas from anon;
grant select, insert, delete on public.indicador_eje_lineas to authenticated;

create policy "select eje_lineas" on public.indicador_eje_lineas for select to authenticated using (auth.uid() is not null);
create policy "insert eje_lineas" on public.indicador_eje_lineas for insert to authenticated with check (public.is_admin());
create policy "delete eje_lineas" on public.indicador_eje_lineas for delete to authenticated using (public.is_admin());

insert into public.indicador_eje_lineas (id_eje, id_linea)
select c.id, l.id
from (values
  ('Primera infancia','Primera infancia'),
  ('Participación adolescente','Participacion'),
  ('Presupuesto participativo joven','Participacion'),
  ('Entornos libres de violencia','Entornos libres de violencia'),
  ('Salud adolescente','Salud sexual y reproductiva'),
  ('Gestión menstrual','Salud sexual y reproductiva'),
  ('Inclusión educativa','Inclusion educativa'),
  ('Discapacidad','Discapacidad'),
  ('Entornos alimentarios saludables','Entornos saludables'),
  ('Medio ambiente','Medio ambiente')
) as v(eje, linea)
join public.indicador_categorias c on c.tipo = 'eje' and c.nombre = v.eje
join public.lista_lineas_tematicas l on l.nombre = v.linea;
