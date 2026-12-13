# PawID — Plataforma web

Sitio de PawID para consultar información de cuidado responsable, administrar mascotas, publicar adopciones y ofrecer hogares temporales. Incluye un panel administrativo independiente.

Proyecto de Título · Ingeniería en Informática · INACAP · Grupo G04 · 2026.

## Estructura vigente

| Carpeta o archivo | Función |
|---|---|
| templates/index.html | Inicio, acceso, Mi cuenta, mascotas, adopciones y hogares. |
| templates/conocer-mas.html | Información de cuidado y tenencia responsable. |
| templates/registrar-mascota.html | Registro de mascotas de la cuenta. |
| templates/admin.html | Acceso administrativo y gestión de publicaciones y artículos. |
| css/, img/, fonts/ | Diseño, imágenes y tipografía local. |
| js/ | Lógica de las páginas y comunicación con el servidor. |
| supabase/functions/ | Fuentes de las Edge Functions. |
| supabase/dashboard/ | Copias generadas para el editor de funciones. |
| supabase/migrations/, supabase/diagnostics/ | Historial SQL y diagnóstico. |
| scripts/ | Preparación, comprobación y respaldo manual. |
| tests/ | Pruebas de servidor e interfaz. |
| vercel.json | Hace que / abra templates/index.html en Vercel. |

Aunque su nombre sea histórico, css/news.css da estilo a las tarjetas informativas del inicio y sigue siendo necesario. js/articulos-sitio.js consulta los artículos publicados en Supabase; las escrituras se realizan exclusivamente desde el panel mediante pawid-admin.

js/store-legacy.js se conserva porque se carga y se utiliza desde la capa de compatibilidad de js/store.js. Las imágenes pluto.png y nelson.png se usan en las pruebas visuales. Los archivos de licencia de fonts/ acompañan a la tipografía.

## Abrir el sitio en el PC

Usar Live Server con PawID_Web-main como raíz y el puerto 5500:

- Página principal: http://localhost:5500/templates/index.html
- Administración: http://localhost:5500/templates/admin.html

La configuración .vscode/settings.json de la carpeta superior establece esa raíz, el host localhost y el puerto. Node se utiliza para las pruebas y herramientas, no para navegar por el sitio. Recargar con Ctrl + F5 si el navegador conserva estilos anteriores.

### Abrir siempre en Inicio desde VS Code

Con la carpeta superior PawID_Web final abierta en VS Code, pulsar F5 y seleccionar **PawID: abrir Inicio**. La tarea inicia o reutiliza el servidor local en el puerto 5500 y abre templates/index.html, independientemente del archivo seleccionado en el editor. Requiere Node.js disponible en PATH y Chrome.

La dirección principal es http://localhost:5500/. El archivo index.html de la raíz dirige a Inicio. El panel administrativo conserva su dirección y sus comprobaciones de sesión.

Si se utiliza el botón Go Live de Live Server, la extensión abre el archivo activo; para esa modalidad, seleccionar primero templates/index.html. La configuración F5 evita depender de esa selección.

## Conexión y acceso

Consultar [CONECTAR_SUPABASE.md](CONECTAR_SUPABASE.md).

- js/config.js contiene la URL y la clave pública del proyecto.
- js/store.js conecta las operaciones normales con pawid-api.
- js/google-auth.js conserva el acceso con Google.
- js/account-security-live.js gestiona el flujo real de Seguridad de Mi cuenta.
- js/admin.js mantiene una sesión administrativa independiente y llama a pawid-admin.
- js/articulos-sitio.js muestra en Inicio únicamente los artículos publicados, con enlaces HTTP(S) seguros y contenido de texto.

La contraseña administrativa se administra en Supabase Auth. Las claves de servidor permanecen exclusivamente en el entorno de las Edge Functions.

## Rendimiento

Los banners de adopciones y hogares usan copias WebP con las mismas dimensiones y transparencia; los PNG originales se conservan. Las imágenes fuera de la vista se cargan cuando se necesitan.

Las fotografías nuevas JPEG o PNG de más de 400 KB se preparan en el navegador: lado mayor de hasta 2048 píxeles, sin recortar ni ampliar la imagen. Solo se utiliza el resultado si ahorra al menos un 10 %. Los formatos animados y las imágenes que el navegador no puede optimizar conservan su archivo original. Se decodifica una imagen a la vez para limitar la memoria y se suben como máximo dos fotos simultáneamente. El orden se conserva y un reintento reutiliza las fotos ya subidas.

Las lecturas simultáneas idénticas comparten únicamente la petición en curso, separada por sesión. No se guardan respuestas privadas en una caché persistente. Los cambios de datos invalidan las lecturas compartidas; las respuestas tardías de otra sesión no vuelven a mostrar mascotas. El inicio agrupa los eventos de actualización de artículos y conserva sus tarjetas si el contenido no cambió.

## Artículos del inicio

El panel permite crear, editar, publicar, guardar como borrador y eliminar artículos con confirmación. Cada artículo admite título, contenido, enlace externo e imagen opcional. Los enlaces se pueden revisar antes de guardar. Las modificaciones se reflejan al volver al inicio; las pestañas abiertas del mismo sitio también reciben un aviso para actualizarse.

Las dos tarjetas originales conservan su diseño mediante una clave interna que el editor no puede modificar. Para mantener sus pasos, separar los párrafos con una línea vacía y escribir cada paso como `1. Título`, seguido de su descripción en la siguiente línea. El contenido se presenta como texto, sin ejecutar HTML.

Mejora activada el 2 de diciembre de 2026. El [SQL aprobado](supabase/propuestas/articulos_inicio.sql) agregó únicamente `clave` y `url_fuente` a `articulos_sitio`, un índice único y las dos tarjetas originales. Se actualizó solo `pawid-admin` a la versión 6 y se activó la interfaz local. Las políticas RLS, los permisos y las demás funciones conservaron su configuración. El SQL se guarda íntegro como referencia del cambio aprobado y no se ejecuta automáticamente.

## Pruebas locales sin datos reales

Pruebas de código, con servicios simulados:

    node --test tests/account-security-edge.cjs tests/account-security-live.cjs tests/admin-entry.cjs tests/admin-ui.cjs tests/admin.cjs tests/adoptions.cjs tests/articulos.cjs tests/checks.cjs tests/import.cjs tests/performance.cjs tests/recovery.cjs tests/store-legacy.cjs tests/store.cjs

Pruebas de interfaz en Chrome para Windows:

    powershell -NoProfile -ExecutionPolicy Bypass -File tests/ui-improvements-browser.ps1 -Width 1280
    powershell -NoProfile -ExecutionPolicy Bypass -File tests/ui-improvements-browser.ps1 -Width 390
    powershell -NoProfile -ExecutionPolicy Bypass -File tests/admin-browser.ps1 -Width 1280 -Preview dashboard
    powershell -NoProfile -ExecutionPolicy Bypass -File tests/admin-browser.ps1 -Width 390 -Preview dashboard
    node tests/articulos-browser.cjs
    node tests/performance-browser.cjs

Los resultados y capturas se guardan en tests/browser-artifacts/, excluido por .gitignore; algunas pruebas usan perfiles temporales de Chrome. tests/referencia-pawid-browser.cjs permite una revisión visual adicional después de generar ui-content-1280.html con la prueba de interfaz. La prueba de artículos recorre el inicio y el administrador en escritorio y móvil con datos simulados, sin escribir en Supabase.

Las pruebas contra servicios reales se ejecutan por separado. En particular, tests/supabase-live.cjs y tests/profile-live.cjs pueden crear o modificar registros de prueba y no forman parte de los comandos anteriores.

## Mantenimiento

- [Preparar-Funciones.ps1](scripts/Preparar-Funciones.ps1) genera las copias locales de las funciones normales.
- [Preparar-Admin.ps1](scripts/Preparar-Admin.ps1) genera la copia local de pawid-admin.
- Estos scripts no despliegan funciones.
- Los archivos SQL se conservan como esquema e historial. Abrir el sitio no requiere ejecutarlos.
- La publicación utiliza vercel.json. La limpieza local no requiere cambiar cuentas, tablas, relaciones ni políticas.

La documentación de prototipos anteriores se consolidó en este archivo y en la guía de conexión. Se retiraron únicamente módulos sustituidos o desconectados de las páginas actuales y las pruebas exclusivas de esos módulos.
