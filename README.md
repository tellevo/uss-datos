# captura-perfiles

> **Descripcion corta:** Instalación y uso de `captura-perfiles` (copia en `uss-datos`), página local para capturar perfiles de conductor y pasajero.
>
> **Descripcion larga:** Guarda todo en un SQLite local que espeja las tablas reales de Tellevo, para jornadas de inscripción sin acceso al stack. Cubre instalación, configuración del `.env`, el archivo de la jornada, uso, reglas de validación, catálogos con fecha, el volcado posterior y el desarrollo con tests.

Página local para capturar perfiles de conductor y de pasajero de Tellevo, con sus tramos de IDA y
VUELTA, cuando no se puede levantar el stack del proyecto: una jornada de inscripción en una empresa,
un notebook sin acceso a la red del proyecto, cualquier máquina prestada.

Guarda todo en un archivo SQLite local cuyo esquema **espeja las tablas reales**, para que volcarlo
después sea directo.

## Qué necesitas

- **Node 22.5 o superior** (probado en 24). La versión importa: el proyecto usa el módulo
  `node:sqlite` de la biblioteca estándar, que aparece en la 22.5. Con una versión menor el arranque
  se detiene con un mensaje claro.
- **Una clave de Google Maps** con la librería Places habilitada.
- **Conexión a internet** durante la captura. El autocompletado de direcciones es de Google: sin
  conexión no se pueden capturar direcciones y, por lo tanto, no se puede guardar ningún perfil.

## Instalación y arranque

```bash
git clone <este-repositorio> captura-perfiles
cd captura-perfiles
./iniciar.sh
```

La primera vez el script instala las dependencias, crea el `.env` y se detiene para que pongas la
clave de Google Maps. Editas el `.env`, vuelves a correrlo y queda escuchando en
<http://127.0.0.1:4500>.

En los arranques siguientes basta con `./iniciar.sh`: comprueba la versión de Node, reconstruye la
página solo si el código cambió, levanta el servidor y abre el navegador.

| | |
|---|---|
| `./iniciar.sh` | Arranca, construyendo si hace falta. |
| `./iniciar.sh --recompilar` | Fuerza reconstruir la página. |
| `./iniciar.sh --sin-abrir` | No abre el navegador. |
| `./iniciar.sh --ayuda` | Guía completa: opciones, variables del `.env`, respaldo del archivo, reglas de captura y comandos de desarrollo. También `--help` y `-h`. |

Para detener: `Ctrl+C`.

<details>
<summary>Los mismos pasos a mano, si prefieres</summary>

```bash
npm install
cp .env.example .env      # y edita .env, ver abajo
npm run build
npm start
```

</details>

## Configuración (`.env`)

| Variable | Para qué | Por defecto |
|---|---|---|
| `CAPTURA_GOOGLE_MAPS_API_KEY` | Clave de Google Maps con Places. **Sin ella no se puede capturar.** | - |
| `CAPTURA_INSTALACION` | Etiqueta de esta máquina. Queda en cada registro. | `sin-etiqueta` |
| `CAPTURA_EMPRESA_POR_DEFECTO` | Empresa que el formulario trae ya elegida. | `82` (Universidad San Sebastián) |
| `CAPTURA_DB_PATH` | Dónde vive el archivo SQLite. | `datos/captura.db` |
| `CAPTURA_PORT` | Puerto. | `4500` |
| `CAPTURA_HOST` | Interfaz de escucha. | `127.0.0.1` |

### La clave de Google Maps

Crea una **clave propia de este proyecto**, no reutilices la de `autowebapp`, y ponle un **tope de
cuota** en la consola de Google. La clave viaja al navegador, como en cualquier integración de Places
del lado del cliente; aquí eso no es un riesgo porque la página es local y no se publica, pero si la
clave se filtra desde un notebook conviene que el costo sea la cuota de esta clave y no la
facturación de Maps de la aplicación real.

### Pon la etiqueta de instalación

Si vas a usar varias máquinas, dale a cada una su `CAPTURA_INSTALACION`. Es lo único que después
permite saber de qué notebook vino cada registro cuando se junten los archivos.

## El archivo de la jornada

Todo lo capturado vive en **un solo archivo** (`datos/captura.db` por defecto), que **no se versiona**:
lleva RUT, datos bancarios y direcciones de domicilio de personas reales.

### Actualizar el código con una jornada dentro

El archivo sobrevive a las actualizaciones: al arrancar, el proyecto detecta si el esquema quedó
atrás y lo migra solo, dejando antes un respaldo junto al archivo
(`captura.db.v1-2026-09-13T...`). Lo informa en la consola.

Si algo sale mal, la migración no deja la base a medias -va en una transacción- y el respaldo previo
queda ahí para volver.

**Respáldalo tú igual.** Basta con copiarlo; no hay nada más que guardar:

```bash
cp datos/captura.db ~/respaldos/captura-$(date +%F-%H%M).db
```

Para mirarlo sin la interfaz:

```bash
sqlite3 datos/captura.db "SELECT name, lastname, email, celular FROM usuario_empresa_capturado;"
```

## Cómo se usa

1. Elige **Capturar conductor** o **Capturar pasajero**.
2. Completa los datos de la persona. Los bancarios del conductor son **opcionales**: se llenan
   solo si la persona los entrega, y cada campo vale por sí solo.
3. Completa las direcciones de la **IDA**. La **VUELTA** se va llenando sola, invertida: el destino
   de la ida pasa a ser el origen de la vuelta y viceversa, porque casi siempre es el mismo viaje de
   regreso. Si la vuelta es distinta, se cambia y desde ese momento queda independiente de la ida.
4. Guarda. Un cuadro confirma que quedó registrado; al cerrarlo el formulario queda listo para la
   persona siguiente, con la empresa todavía elegida. **Ver capturados** muestra todo lo que lleva
   esta instalación.

### Reglas que conviene saber de antemano

- **La empresa viene elegida** (Universidad San Sebastián, configurable) y se queda elegida después de
  guardar, porque una jornada suele ser de una sola empresa. Se puede cambiar.
- **Solo direcciones con número de calle**, elegidas de las sugerencias de Google. Una calle sin
  numeración no permite guardar, y un texto escrito a mano que nunca se eligió tampoco.
  Una vez elegida, la dirección queda elegida: se le puede corregir el texto (agregar un número de
  departamento, por ejemplo) sin que el sistema vuelva a pedir que se confirme.
- **Cada campo de dirección tiene su botón "Borrar"**, que lo vacía de una vez y deja el cursor listo
  para escribir de nuevo.
- **Banco Estado + Cuenta Rut** llena el número de cuenta con el RUT sin puntos ni dígito
  verificador, y ese es el valor que se guarda aunque se escriba otro a mano. Si el RUT no viene,
  no hay número que derivar y la cuenta queda vacía.
- **Email y celular no se pueden repetir.** Al guardar se comprueban contra la base y, si alguno ya
  está, el perfil se rechaza. Un RUT repetido solo avisa, sin bloquear.

  Esa comprobación es contra **esta** instalación. Si el celular ya existe en la base real de Tellevo,
  eso recién se detecta al volcar: este proyecto no puede consultarla.

## Los catálogos son una foto con fecha

Bancos, tipos de cuenta y empresas vienen de un snapshot de la base de desarrollo, versionado en
`datos/catalogos.json`, con su fecha y origen anotados. La pantalla de inicio muestra esa fecha.

Esto tiene una consecuencia: **una empresa o un banco creados después del snapshot no se pueden
seleccionar** hasta regenerarlo. Es el precio de que el proyecto no dependa de la base real.

## Para qué sirve después: el volcado

El esquema local espeja las tablas de destino, con **los nombres físicos de PostgreSQL**:

| Tabla local | Tabla real de destino |
|---|---|
| `usuario_empresa_capturado` | `usuario_empresa` |
| `preferencia_persona_capturada` | `preferencia_persona` (tramos del pasajero) |
| `ruta_capturada` | `ruta` (tramos del conductor) |

**La regla es mecánica: se vuelca toda columna que NO empiece con `captura_`.**

Con una sola conversión pendiente: las latitudes y longitudes se guardan como **texto**, con la
cadena exacta que entregó Google (el cero final de `-33.4420` sobrevive; como número sería
`-33.442`). Al volcar hay que convertirlas con `::double precision`.

Cada dirección se guarda además en una columna `captura_..._exacta` con su texto completo sin
recortar: las columnas reales son `varchar(255)` y una dirección más larga se truncaría al volcar.

El volcado en sí **no es parte de este proyecto**. Quien lo implemente debe saber que `ruta` tiene
columnas `NOT NULL` que esta captura no toma (`descriptor`, `fecha`, `distance`, `estado_id`,
`tarifa_por_persona`), porque son datos de la operación del viaje y no del alta de la persona. El
detalle completo, columna por columna, está en [`docs/columnas-destino.md`](docs/columnas-destino.md).

## Desarrollo

```bash
npm run dev        # servidor con recarga + Vite en :4501
npm test           # 94 tests: backend (node:test) + interfaz (Vitest)
npm run coverage   # cobertura de ambas suites
```

### Qué cubren los tests y qué no

Cobertura actual: **97% del backend** y **94% de la interfaz**, sobre el mínimo de 80% del proyecto.

Lo que queda fuera, a propósito:

- **El SDK real de Google.** Los tests usan un doble que reproduce `Autocomplete`, `place_changed` y
  `getPlace()`. Que Google devuelva `street_number` para una dirección concreta no se puede afirmar
  sin llamar a Google, y un test que depende de la red y de una clave con cuota no es una red de
  seguridad. Lo que sí se verifica es que el componente le pide `street_address` al SDK y que deriva
  bien la numeración de los `address_components`.
- **El servido del bundle estático** (`npm run build` + ruta comodín). Se verifica a mano; un test
  que levanta el build completo costaría más de lo que protege.
- **Que los mensajes sigan iguales a los de `autowebapp`.** Se contrastaron a mano el 2026-09-13 (11
  de 11 idénticos carácter a carácter) y quedó anotado en `compartido/validacion-perfil.js`. No hay
  nada automático que lo detecte, porque los dos proyectos son independientes a propósito: si alguien
  cambia un mensaje allá, hay que cambiarlo aquí.
# uss-datos
