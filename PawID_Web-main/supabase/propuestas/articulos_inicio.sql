-- PROPUESTA PENDIENTE DE APROBACIÓN. No se ejecuta al abrir el sitio.
-- Solo amplía articulos_sitio y registra las dos tarjetas públicas existentes.
-- Conserva las políticas, permisos y demás tablas.
begin;

alter table public.articulos_sitio
  add column if not exists clave text,
  add column if not exists url_fuente text;

create unique index if not exists articulos_sitio_clave_unique
  on public.articulos_sitio (clave);

insert into public.articulos_sitio
  (clave, titulo, contenido, url_fuente, imagen_url, publicado)
values
  ('ley-cholito', 'Tres ejes de la tenencia responsable', 'Tres acciones para acompañar mejor a tu mascota cada día.

1. Control de la población animal
Infórmate sobre esterilización y evita la reproducción sin planificación.

2. Identificación y registro
Identifica a tu mascota e inscríbela en el registro correspondiente.

3. Educación de la ciudadanía
Promueve el buen trato, los cuidados y la convivencia responsable.

Su bienestar empieza con tus cuidados.

Alimentación, atención veterinaria, buen trato y cuidado del entorno forman parte de una tenencia responsable.', 'https://www.chileatiende.gob.cl/fichas/51436-ley-de-tenencia-responsable-de-mascotas-y-animales-de-compania-ley-cholito', null, true),
  ('registro-nacional', 'Registro Nacional de Mascotas', 'Un paso importante para cuidar a perros y gatos y vincularlos con su responsable.

1. Identifica a tu mascota
Revisa los datos de tu perro o gato y conserva su comprobante de identificación veterinaria.

2. Reúne sus antecedentes
Prepara los documentos de la mascota y el antecedente que acredita que eres su responsable.

3. Solicita su inscripción
Envía tu solicitud en el portal oficial o consulta el registro presencial en tu municipalidad.

Consulta los requisitos en el sitio oficial.

Revisa los documentos necesarios y las opciones de inscripción en línea o a través de tu municipalidad.

Preguntas frecuentes: https://registratumascota.cl/preguntas_frecuentes.xhtml', 'https://registratumascota.cl/', null, true)
on conflict (clave) do nothing;

commit;
