# Conexión de PawID con Supabase

Esta guía describe las responsabilidades del código actual. Sustituye instrucciones de prototipos anteriores; no solicita migrar usuarios ni ejecutar SQL para abrir la página.

## Configuración pública

[js/config.js](js/config.js) centraliza la URL del proyecto, la clave pública, el bucket de fotografías y la exigencia de conexión con el backend. La configuración actual apunta al proyecto ujsokaxksqwqojvctvtx, compartido con la aplicación móvil.

SUPABASE_SERVICE_ROLE_KEY se utiliza exclusivamente en las Edge Functions, nunca en HTML ni en JavaScript público.

En desarrollo se utiliza http://localhost:5500/templates/index.html y el panel está en http://localhost:5500/templates/admin.html. Los orígenes de producción y los retornos de Google deben corresponder a los dominios exactos configurados en cada servicio.

## Componentes actuales

| Componente | Responsabilidad |
|---|---|
| js/store.js y pawid-api | Sesión y operaciones normales de perfiles, mascotas, adopciones, hogares y fotografías. |
| js/store-legacy.js | Compatibilidad todavía conectada a store.js; se conserva. |
| js/google-auth.js | Acceso con Google mediante Supabase Auth y finalización del acceso del sitio. |
| js/account-security-live.js | Verificación y cambios reales de acceso de Mi cuenta. |
| pawid-cuenta | Sincronización del correo confirmado y cierre de sesiones de la propia cuenta. |
| js/admin.js y pawid-admin | Sesión administrativa independiente y operaciones autorizadas del panel. |
| js/articulos-sitio.js | Lectura pública de artículos publicados para el inicio, con la clave pública del proyecto. |

El código conserva las estructuras existentes de usuarios, mascotas y publicaciones. La autorización administrativa utiliza public.pawid_admins y los artículos se gestionan mediante articulos_sitio. js/photos.js gestiona las vistas previas y galerías; la subida al bucket utiliza la autorización que prepara el servidor.

El correo de Información personal es de solo lectura. Nombre, teléfono y fotografía se actualizan desde ese formulario. Correo y contraseña se cambian mediante Seguridad con las verificaciones correspondientes; ya no se carga la simulación antigua.

## Administración independiente

La cuenta autorizada es admin.pawid@gmail.com. Su contraseña se configura en Supabase Auth y no se incluye en el proyecto.

pawid-admin valida el JWT con Supabase Auth y comprueba la pertenencia a pawid_admins antes de ejecutar operaciones. El frontend verifica el acceso mediante dashboard y mantiene una sesión aislada de la sesión normal.

El menú actual muestra Dashboard, Adopciones, Hogares temporales y Artículos. La moderación y las operaciones de artículos pasan por pawid-admin; las confirmaciones de eliminación se mantienen.

El lector del inicio solicita una lista fija de campos de `articulos_sitio`, filtrada por `publicado = true`; no envía la sesión administrativa. La política de lectura pública de artículos publicados ya existe y se conserva. Los borradores no se muestran al público. El contenido se inserta como texto y los enlaces solo admiten HTTP(S) sin credenciales.

La mejora de artículos quedó activada el 2 de diciembre de 2026. [supabase/propuestas/articulos_inicio.sql](supabase/propuestas/articulos_inicio.sql) conserva el SQL exacto aprobado y aplicado para incorporar `clave`, `url_fuente` y las dos tarjetas actuales del inicio. `pawid-admin` quedó en la versión 6. Se verificó que las políticas y permisos existentes siguieran iguales. El archivo SQL conserva su texto original de revisión y no se ejecuta automáticamente ni debe aplicarse otra vez para abrir la página.

## Entorno del servidor

- SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY permanecen en el entorno de las funciones de Supabase.
- PAWID_APP_URL configura los orígenes de las funciones que la utilizan.
- PAWID_ADMIN_ORIGINS contiene la lista exacta de orígenes permitidos por pawid-admin. Los ejemplos locales están en [su .env.example](supabase/functions/pawid-admin/.env.example).

El acceso administrativo no utiliza comodines. Un dominio de producción requiere incluir su origen HTTPS exacto en la configuración correspondiente.

## Mantenimiento

Las fuentes están en supabase/functions/. Las copias de supabase/dashboard/ se generan con los scripts de preparación y no sustituyen a los fuentes originales.

Las migraciones, el diagnóstico y el SQL adicional de mascotas se conservan como historial y herramientas. No se ejecutan automáticamente ni su presencia implica que deban aplicarse otra vez.

La limpieza local no modifica funciones desplegadas, cuentas, tablas, relaciones ni políticas. El estado remoto debe verificarse por separado antes de cambiar configuración o desplegar.

Consultar [README.md](README.md) para Live Server y pruebas locales con servicios simulados. Las pruebas de servicios reales son herramientas separadas y no forman parte de la limpieza.
