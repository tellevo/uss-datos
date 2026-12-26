# AGENTS.md - captura-perfiles

> **Descripcion corta:** Guía para agentes sobre `captura-perfiles` (copia en `uss-datos`), herramienta auxiliar de captura offline de perfiles.
>
> **Descripcion larga:** Explica lo que hay que entender antes de tocar el código: independencia del proyecto, nombres de columna físicos de PostgreSQL, convención `captura_`, bloqueo por numeración, espejo de la VUELTA sobre la IDA, coordenadas como TEXT, `Autocomplete` de Google y validaciones de email, celular y RUT. Incluye comandos, regeneración del snapshot de catálogos y lo que queda fuera de alcance.

Herramienta auxiliar, no forma parte de la arquitectura core de Tellevo.
Captura offline de perfiles de conductor y pasajero con sus tramos de IDA y VUELTA.
Instalación y uso: `README.md`. Columnas de destino: `docs/columnas-destino.md`.

## Lo que hay que entender antes de tocar el código

### 1. Este proyecto es independiente a propósito

No importa nada de `autowebapp` ni de `core-empresas`, y no debe hacerlo. Se instala en máquinas que
no tienen el monorepo. Las reglas de negocio están **copiadas**, no compartidas, y cada copia lleva
anotado su origen con archivo y fecha de contraste.

La contrapartida: si una regla cambia en `autowebapp`, aquí no se entera nadie. Al tocar validaciones,
volver a contrastar contra `autowebapp/lib/autowebapp_web/conductor/editar_perfil_live.ex`.

### 2. Los nombres de columna son los FISICOS de PostgreSQL

Las entidades JPA de `core-empresas` declaran `numeroCuenta`, `txtOrigen`, `txtDestino`,
`NOMBRE_CORTO`. Hibernate los convierte y en la base son `numero_cuenta`, `txt_origen`,
`txt_destino`, `nombre_corto`.

**El esquema local usa el nombre físico.** Consultar la base citando el nombre de la anotación falla
con `column "NOMBRE_CORTO" does not exist`. Verificado el 2026-09-13 contra `information_schema`.

### 3. La convención `captura_` es la regla de volcado

Toda columna que NO empieza con `captura_` se vuelca tal cual a su tabla real. Las que sí, no.
Si agregas una columna, el prefijo (o su ausencia) es la decisión de diseño, no un detalle de estilo.
Hay un test que lo verifica sobre las tres tablas: `test/servidor/esquema.test.js`.

### 4. Bloqueo duro por numeración, con doble guarda

Una dirección sin `street_number` no permite guardar, sin excepciones. Es la decisión de `autowebapp`
del 2026-08-16, que no dejó grandfathering ni para direcciones ya guardadas.

El navegador restringe las sugerencias a `street_address` y deriva `tieneNumeracion`; **el servidor lo
vuelve a exigir**. No quites la segunda guarda: el DOM no es fuente de verdad y una solicitud puede
llegar sin pasar por la interfaz.

### 5. La VUELTA refleja a la IDA hasta que alguien la toca

`compartido/tramos.js` invierte **cruzado**: origen ← destino, destino ← origen. Es la corrección de
BUG-016 (ver `SPECS.md` del monorepo). Una herencia campo a campo es el defecto, no la simplificación.

El reflejo ocurre en `usarTramos` a cada cambio de la IDA, no al cambiar de pestaña, y se corta para
siempre en cuanto el operador modifica una dirección de la VUELTA (`vueltaEsPropia`). Si tocas ese
gancho, los dos comportamientos tienen tests: reflejo en vivo, y corte al independizarse.

### 5b. Las coordenadas son TEXT y las direcciones van duplicadas

Las latitudes y longitudes se guardan como texto, con la cadena exacta de Google. El volcado tendrá
que convertirlas con `::double precision`: es la única transformación que este esquema deja
pendiente, y es deliberada.

Cada dirección se guarda dos veces: la columna espejo (que se vuelca, y que al volcar entra en un
`varchar(255)`) y `captura_..._exacta`, con el texto completo sin recortar.

### 5c. No vuelvas a poner el watcher de "escrito pero no seleccionado"

`autowebapp` descarta la coordenada cuando el texto deja de coincidir con la última dirección
confirmada. Aquí se probó y **se quitó**: allá protege contra coordenadas heredadas de un perfil
guardado antes; aquí toda dirección se captura de cero, y el watcher solo producía falsos positivos
que dejaban al operador atascado ante un mensaje pidiéndole confirmar algo ya confirmado.

Lo que valida esta pantalla es que el dato esté completo: texto, coordenada y numeración.

Relacionado: el handler de escritura de `CampoDireccion` lee el valor de una **ref**, no del cierre
del render. El SDK escribe en el input por fuera de React y entre una selección y la tecla siguiente
puede no haber habido re-render; un cierre viejo pierde la coordenada recién elegida. Ya pasó.

### 6. El `Autocomplete` de Google se ata a un NODO del DOM

Si ese nodo se reemplaza (por ejemplo forzando un `key` en el `<input>`), el autocompletado queda
atado a un nodo muerto y **deja de emitir sin ningún error visible**. Por eso el input de
`CampoDireccion` es controlado y su nodo estable, y `BloqueTramos` le pasa un `key` por campo para
que al cambiar de pestaña se remonte entero. Ya se rompió una vez durante el desarrollo.

### 7. Email y celular rechazan; el RUT solo avisa

Los dos primeros identifican a la persona: repetidos son la misma cargada dos veces. Un RUT repetido
puede ser un tipeo que el operador quiere mirar, y bloquearlo lo deja atascado con alguien enfrente.

Las dos comprobaciones corren juntas y devuelven sus errores en la misma respuesta.

Ojo: la unicidad es **local**. Un celular que ya exista en `tellevoappdb` solo lo detectará el volcado,
donde `core-empresas` responde `CELULAR_DUPLICADO`.

### 8. Un cambio de esquema exige una migración, no un aviso

`CREATE TABLE IF NOT EXISTS` no toca una tabla que ya existe con otra forma. Sin migración, una
versión nueva del código arranca sin quejarse y revienta recién al guardar, con la jornada a medias.
Ya pasó al pasar de v1 a v2.

Para cambiar el esquema: sube `VERSION_ESQUEMA` en `esquema.js` y agrega la entrada correspondiente
en `MIGRACIONES` (`server/bd/migraciones.js`). Cada migración corre en una transacción y se respalda
el archivo antes.

`test/servidor/migraciones.test.js` congela el esquema v1 escrito a mano, a propósito: el test
comprueba que el código NUEVO se entiende con un archivo VIEJO, así que la forma vieja no puede
importarse del código actual.

## Comandos

| Qué | Comando |
|---|---|
| Arrancar (lo que usa el operador) | `./iniciar.sh` |
| Desarrollo | `npm run dev` |
| Tests | `npm test` |
| Cobertura | `npm run coverage` |
| Build y arranque | `npm run build && npm start` |

## Regenerar el snapshot de catálogos

`datos/catalogos.json` es una foto con fecha de `bancos`, `tipo_cuenta` y `empresa` de la base de
desarrollo (asus, `192.168.100.14:17432`). Para actualizarla hay que consultar esa base y regenerar
el archivo conservando la forma (`origen`, `fecha_snapshot`, `bancos`, `tipo_cuenta`, `empresas`).

Los identificadores **no se inventan ni se renumeran**: son los de la base real, y es lo único que
hace que lo capturado sirva para volcar.

## Fuera de alcance

- El volcado a las tablas reales.
- Foto de perfil.
- Horario, días de viaje, asientos, tarifa, distancia y polilínea de la ruta.
- Autenticación. El operador de la máquina es de confianza y el servicio escucha en `127.0.0.1`.
