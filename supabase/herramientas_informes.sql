-- Informes ejecutivos generados con IA. Solo crea dos tablas nuevas.
-- Deshacer con: drop table public.informes_ia_texto; drop table public.informes_ia;
--
-- Van en dos tablas para que el municipio pueda ver que hay un borrador en revisión
-- sin poder leer su texto hasta que la Defensoría lo apruebe.
-- Las filas nuevas las crea solo la función `generar-informe` (no hay política de insert).

create table public.informes_ia (
  id bigint generated always as identity primary key,
  idmunicipio bigint not null references public.municipios(id) on delete cascade,
  id_periodo bigint not null references public.indicador_periodos(id),
  version int not null,
  estado text not null default 'borrador' check (estado in ('borrador', 'aprobado')),
  datos jsonb not null,          -- lo que se envió al modelo
  modelo text not null,
  creado_por uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  aprobado_por uuid references auth.users(id) on delete set null,
  aprobado_at timestamptz,
  unique (idmunicipio, id_periodo, version)
);

create table public.informes_ia_texto (
  id_informe bigint primary key references public.informes_ia(id) on delete cascade,
  texto text not null
);

alter table public.informes_ia enable row level security;
alter table public.informes_ia_texto enable row level security;

revoke all on public.informes_ia, public.informes_ia_texto from anon, authenticated;
grant select, delete on public.informes_ia to authenticated;
grant update (estado, aprobado_por, aprobado_at) on public.informes_ia to authenticated;
grant select, update (texto) on public.informes_ia_texto to authenticated;

create policy "select informes" on public.informes_ia for select to authenticated
  using (public.can_access_municipio(idmunicipio));
create policy "update informes" on public.informes_ia for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "delete informes" on public.informes_ia for delete to authenticated
  using (public.is_admin());

create policy "select texto informe" on public.informes_ia_texto for select to authenticated
  using (exists (
    select 1 from public.informes_ia i
    where i.id = id_informe
      and (public.is_admin() or (i.estado = 'aprobado' and public.can_access_municipio(i.idmunicipio)))
  ));
create policy "update texto informe" on public.informes_ia_texto for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
