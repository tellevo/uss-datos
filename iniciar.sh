#!/usr/bin/env bash
#
# Arranca la captura de perfiles en esta máquina.
#
# Hace lo que el README pide a mano: comprueba Node, instala dependencias si
# faltan, prepara el .env la primera vez, construye el bundle si no está o si el
# código cambió, y levanta el servidor.
#
# Corre './iniciar.sh --ayuda' para la guía completa.

set -euo pipefail

PROYECTO="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROYECTO"

NODE_MINIMO_MAYOR=22
NODE_MINIMO_MENOR=5

RECOMPILAR=0
ABRIR=1

rojo()  { printf '\033[31m%s\033[0m\n' "$*"; }
verde() { printf '\033[32m%s\033[0m\n' "$*"; }
ambar() { printf '\033[33m%s\033[0m\n' "$*"; }
paso()  { printf '\033[1m==>\033[0m %s\n' "$*"; }

ayuda() {
  local N B
  N=$'\033[0m'; B=$'\033[1m'

  cat <<AYUDA
${B}captura-perfiles${N} - captura de perfiles de conductor y pasajero, sin el stack del proyecto

Sirve para inscribir personas en terreno: una jornada en una empresa, un notebook
sin acceso a la red del proyecto, cualquier máquina prestada. Guarda todo en un
archivo SQLite local con la misma forma que las tablas reales de Tellevo, para que
después se pueda volcar sin transformar nada.

${B}ARRANCAR${N}

  ./iniciar.sh                Arranca la aplicación. Es lo único que necesita saber
                              quien va a capturar.

                              Hace por su cuenta todo lo que haga falta: comprueba
                              la versión de Node, instala dependencias si es la
                              primera vez, crea el .env, reconstruye la página si el
                              código cambió, levanta el servidor y abre el navegador.

  ./iniciar.sh --recompilar   Reconstruye la página aunque no haya cambiado nada.
                              Úsalo si la pantalla se ve rara o quedó a medias.

  ./iniciar.sh --sin-abrir    No abre el navegador. Para máquinas sin entorno
                              gráfico o cuando ya tienes la pestaña abierta.

  ./iniciar.sh --ayuda        Esto.

  Para detener la aplicación: Ctrl+C

${B}CONFIGURACION (archivo .env)${N}

  El script crea el .env la primera vez, copiándolo de .env.example, y se detiene
  para que lo completes. Estas son sus variables:

  CAPTURA_GOOGLE_MAPS_API_KEY   ${B}Obligatoria.${N} Clave de Google Maps con la librería
                                Places habilitada. Sin ella no se pueden capturar
                                direcciones y, por lo tanto, no se puede guardar
                                ningún perfil.

                                Usa una clave propia de este proyecto, no la de
                                autowebapp, y ponle un tope de cuota en la consola
                                de Google.

  CAPTURA_INSTALACION           Nombre de esta máquina. Queda guardado en cada
                                registro y es lo único que después permite saber de
                                qué notebook vino cada persona cuando se junten los
                                archivos de varias. Ponle uno de verdad.

  CAPTURA_EMPRESA_POR_DEFECTO   Empresa que el formulario trae ya elegida, y que
                                sigue elegida después de guardar cada persona.
                                Una jornada suele ser de una sola empresa, así que
                                esto ahorra dos interacciones por cada inscrito.
                                Por defecto 82: Universidad San Sebastián.

  CAPTURA_DB_PATH               Dónde vive el archivo de la jornada.
                                Por defecto: datos/captura.db

  CAPTURA_PORT                  Puerto. Por defecto: 4500

  CAPTURA_HOST                  Interfaz de escucha. Por defecto 127.0.0.1, o sea
                                solo esta máquina. Cambiarlo expone en la red datos
                                que incluyen RUT, cuentas bancarias y direcciones de
                                domicilio, y no hay ninguna contraseña delante.

${B}EL ARCHIVO DE LA JORNADA${N}

  Todo lo capturado vive en UN SOLO archivo (datos/captura.db por defecto), que no
  se versiona en Git porque lleva datos personales reales.

  Al actualizar el código, si el esquema quedó atrás el proyecto migra el archivo
  solo al arrancar, dejando antes un respaldo a su lado y avisándolo en consola.

  ${B}Respáldalo tú igual.${N} Basta con copiarlo:

      cp datos/captura.db ~/respaldos/captura-\$(date +%F-%H%M).db

  Para mirarlo sin la interfaz:

      sqlite3 datos/captura.db "SELECT name, lastname, email FROM usuario_empresa_capturado;"

${B}REGLAS QUE CONVIENE SABER ANTES DE EMPEZAR${N}

  La empresa viene elegida y se queda elegida después de guardar. Se puede cambiar.

  Solo direcciones con número de calle, elegidas de las sugerencias de Google. Una
  calle sin numeración no deja guardar, y un texto escrito a mano que nunca se eligió
  tampoco. Una vez elegida queda elegida: se le puede corregir el texto sin que el
  sistema vuelva a pedir que se confirme.

  Cada campo de dirección tiene su botón "Borrar", que lo vacía de una vez y deja el
  cursor listo para escribir de nuevo.

  Banco Estado + Cuenta Rut llena el número de cuenta con el RUT sin puntos ni
  dígito verificador, y ese es el valor que se guarda aunque se escriba otro.

  Email y celular no se pueden repetir: al guardar se comprueban contra la base y, si
  alguno ya está, el perfil se rechaza. Un RUT repetido solo avisa.

  Al guardar aparece un cuadro de confirmación que hay que cerrar. Es a propósito: sin
  ese acuse quedan dudas de si se guardó, y la duda termina en un duplicado.

  Esa comprobación es contra ESTA instalación. Si el celular ya existe en la base real
  de Tellevo, se detectará recién al volcar: este proyecto no puede consultarla.

${B}LOS CATALOGOS SON UNA FOTO CON FECHA${N}

  Bancos, tipos de cuenta y empresas vienen de un snapshot de la base de desarrollo,
  guardado en datos/catalogos.json con su fecha. La pantalla de inicio la muestra.

  Una empresa o un banco creados después de esa fecha no se podrán seleccionar hasta
  regenerar el snapshot.

${B}PARA DESARROLLAR${N}

  npm run dev        Servidor con recarga automática más Vite en el puerto 4501.
                     Es lo que se usa al cambiar el código, no ./iniciar.sh.

  npm test           Toda la suite: backend con node:test e interfaz con Vitest.

  npm run coverage   Lo mismo, midiendo cobertura.

  npm run build      Construye la página. ./iniciar.sh ya lo hace solo.

  npm start          Levanta el servidor sin construir ni comprobar nada.

${B}DONDE MIRAR${N}

  README.md                  Instalación y uso.
  AGENTS.md                  Lo que hay que entender antes de tocar el código.
  docs/columnas-destino.md   A qué columna real va a parar cada dato.

${B}REQUISITOS${N}

  Node ${NODE_MINIMO_MAYOR}.${NODE_MINIMO_MENOR} o superior (probado en 24) y conexión a internet mientras se
  captura, porque el autocompletado de direcciones es de Google.
AYUDA
  exit 0
}

for argumento in "$@"; do
  case "$argumento" in
    --recompilar) RECOMPILAR=1 ;;
    --sin-abrir)  ABRIR=0 ;;
    --ayuda|--help|-h) ayuda ;;
    *)
      rojo "Opción desconocida: $argumento"
      echo "Corre './iniciar.sh --ayuda' para ver las opciones."
      exit 1
      ;;
  esac
done

# --- 1. Node ---------------------------------------------------------------
# La versión no es un capricho: node:sqlite aparece en la 22.5 y es lo que usa
# la persistencia. Se comprueba aquí para no fallar más adelante con un
# ERR_UNKNOWN_BUILTIN_MODULE que no dice nada.

if ! command -v node > /dev/null 2>&1; then
  rojo "No encuentro Node en esta máquina."
  echo "Instala Node ${NODE_MINIMO_MAYOR}.${NODE_MINIMO_MENOR} o superior (recomendado: 24) y vuelve a intentarlo."
  exit 1
fi

VERSION_NODE="$(node --version | sed 's/^v//')"
MAYOR="${VERSION_NODE%%.*}"
RESTO="${VERSION_NODE#*.}"
MENOR="${RESTO%%.*}"

if [ "$MAYOR" -lt "$NODE_MINIMO_MAYOR" ] ||
   { [ "$MAYOR" -eq "$NODE_MINIMO_MAYOR" ] && [ "$MENOR" -lt "$NODE_MINIMO_MENOR" ]; }; then
  rojo "Node $VERSION_NODE es demasiado antiguo."
  echo "Se necesita ${NODE_MINIMO_MAYOR}.${NODE_MINIMO_MENOR} o superior: el proyecto usa el módulo node:sqlite,"
  echo "que aparece en esa versión. Con nvm: nvm install 24 && nvm use 24"
  exit 1
fi

paso "Node $VERSION_NODE"

# --- 2. Dependencias -------------------------------------------------------

if [ ! -d node_modules ]; then
  paso "Instalando dependencias (solo esta vez)…"
  npm install --no-fund --no-audit
fi

# --- 3. Configuración ------------------------------------------------------

if [ ! -f .env ]; then
  paso "Creando .env desde .env.example"
  cp .env.example .env
  echo
  ambar "Falta poner la clave de Google Maps en .env"
  echo "  Sin ella no se pueden capturar direcciones y no se podrá guardar ningún perfil."
  echo "  Edita el archivo:  \$EDITOR $PROYECTO/.env"
  echo "  y llena:           CAPTURA_GOOGLE_MAPS_API_KEY=..."
  echo
  echo "Aprovecha de poner también CAPTURA_INSTALACION con un nombre para esta máquina:"
  echo "es lo único que después permite saber de qué notebook vino cada registro."
  exit 1
fi

# Se leen solo para los mensajes de abajo; el servidor lee el .env por su cuenta
# con --env-file-if-exists.
set -a
# shellcheck disable=SC1091
. ./.env
set +a

if [ -z "${CAPTURA_GOOGLE_MAPS_API_KEY:-}" ]; then
  ambar "AVISO: .env no tiene CAPTURA_GOOGLE_MAPS_API_KEY."
  echo "  La aplicación arranca igual, pero no se podrá capturar ninguna dirección."
  echo
fi

if [ "${CAPTURA_INSTALACION:-}" = "notebook-sin-nombre" ] || [ -z "${CAPTURA_INSTALACION:-}" ]; then
  ambar "AVISO: esta instalación no tiene nombre propio (CAPTURA_INSTALACION)."
  echo "  Si vas a usar varias máquinas, ponle uno: es lo que distingue los registros al juntarlos."
  echo
fi

PUERTO="${CAPTURA_PORT:-4500}"
HOST="${CAPTURA_HOST:-127.0.0.1}"
RUTA_BD="${CAPTURA_DB_PATH:-datos/captura.db}"

# --- 4. Bundle -------------------------------------------------------------
# Se reconstruye si no existe, si se pidió, o si algún fuente es más nuevo que
# el bundle: evita quedarse mirando una versión vieja sin darse cuenta.

BUNDLE=dist/index.html
NECESITA_BUILD=0

if [ ! -f "$BUNDLE" ] || [ "$RECOMPILAR" -eq 1 ]; then
  NECESITA_BUILD=1
elif [ -n "$(find src compartido index.html vite.config.js -newer "$BUNDLE" 2>/dev/null | head -1)" ]; then
  paso "El código cambió desde el último build"
  NECESITA_BUILD=1
fi

if [ "$NECESITA_BUILD" -eq 1 ]; then
  paso "Construyendo la página…"
  npm run build
fi

# --- 5. Arranque -----------------------------------------------------------

DIRECCION="http://${HOST}:${PUERTO}"

echo
verde "Captura de perfiles lista"
echo "  Dirección:    $DIRECCION"
echo "  Instalación:  ${CAPTURA_INSTALACION:-sin-etiqueta}"
echo "  Base de datos: $RUTA_BD"
if [ "$HOST" = "127.0.0.1" ]; then
  echo "  Alcance:      solo esta máquina"
else
  ambar "  Alcance:      $HOST — accesible desde la red. Recuerda que los datos incluyen RUT y cuentas bancarias."
fi
echo
echo "Para detener: Ctrl+C"
echo

if [ "$ABRIR" -eq 1 ] && command -v xdg-open > /dev/null 2>&1; then
  # El navegador se abre en segundo plano tras un respiro, para que el servidor
  # alcance a estar escuchando.
  ( sleep 2 && xdg-open "$DIRECCION" > /dev/null 2>&1 || true ) &
fi

exec npm start
