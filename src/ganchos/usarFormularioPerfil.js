/**
 * Estado y envío de un formulario de perfil.
 *
 * La validación del navegador es para que el operador no pierda el tiempo; la
 * que manda es la del servidor. Por eso los errores que se pintan son los que
 * vuelven del POST, y los locales solo evitan un viaje inútil.
 */
import { useState, useCallback } from "react";

import { validarPerfil, resolverNumeroCuenta } from "../../compartido/validacion-perfil.js";
import { validarTramos } from "../../compartido/validacion-direcciones.js";
import {
  BANCO_ESTADO_ID,
  TIPO_CUENTA_RUT_ID,
  SENTIDOS,
  EXTREMOS,
  campoDireccion,
  campoHorario,
} from "../../compartido/constantes.js";
import { crearPerfil } from "../lib/api.js";
import { usarTramos } from "./usarTramos.js";

const PERFIL_INICIAL = {
  nombre: "",
  apellido: "",
  email: "",
  celular: "",
  empresa_id: "",
  rut: "",
  banco_id: "",
  tipo_cuenta: "",
  numero_cuenta: "",
};

/**
 * Campos que la pantalla sabe pintar. Un error sobre cualquier otro campo no
 * puede desaparecer en silencio: sube como error general.
 */
const CAMPOS_CONOCIDOS = new Set([
  ...Object.keys(PERFIL_INICIAL),
  ...SENTIDOS.flatMap((sentido) => [
    ...EXTREMOS.map((extremo) => campoDireccion(sentido, extremo)),
    campoHorario(sentido, "dias"),
    "hora",
  ]),
]);

/** Convierte la lista de errores del servidor en un mapa campo → mensaje. */
export function indexarErrores(errores = []) {
  const mapa = {};
  for (const { campo, mensaje } of errores) {
    if (!mapa[campo]) mapa[campo] = mensaje;
  }
  return mapa;
}

/**
 * @param {'conductor'|'pasajero'} tipoPerfil
 * @param {number|string|null} empresaPorDefecto empresa que viene ya elegida
 */
export function usarFormularioPerfil(tipoPerfil, empresaPorDefecto = "") {
  const inicial = { ...PERFIL_INICIAL, empresa_id: empresaPorDefecto ?? "" };
  const [perfil, setPerfil] = useState(inicial);
  const [errores, setErrores] = useState({});
  const [erroresGenerales, setErroresGenerales] = useState([]);
  const [resultado, setResultado] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const tramos = usarTramos();

  const cambiarCampo = useCallback((campo, valor) => {
    setPerfil((actual) => {
      const siguiente = { ...actual, [campo]: valor };

      // Regla de Cuenta RUT en vivo: al elegir Banco Estado + Cuenta Rut, el
      // número de cuenta es el RUT sin puntos ni dígito verificador. Se vuelve
      // a aplicar en el servidor, que es donde realmente decide.
      const esCuentaRut =
        Number(siguiente.banco_id) === BANCO_ESTADO_ID &&
        Number(siguiente.tipo_cuenta) === TIPO_CUENTA_RUT_ID;

      if (esCuentaRut && ["banco_id", "tipo_cuenta", "rut"].includes(campo)) {
        return { ...siguiente, numero_cuenta: resolverNumeroCuenta(siguiente) };
      }

      return siguiente;
    });
  }, []);

  const enviar = useCallback(async () => {
    const localesPerfil = validarPerfil(perfil, tipoPerfil);
    const localesTramos = validarTramos(tramos.tramos);
    const locales = [...localesPerfil, ...localesTramos];

    if (locales.length > 0) {
      setErrores(indexarErrores(locales));
      setErroresGenerales([]);
      return;
    }

    setEnviando(true);
    const { ok, cuerpo } = await crearPerfil({
      tipoPerfil,
      perfil,
      tramos: tramos.tramos,
    });
    setEnviando(false);

    if (!ok) {
      const devueltos = cuerpo.errores ?? [];
      setErrores(indexarErrores(devueltos));
      setErroresGenerales(
        devueltos
          .filter(({ campo }) => !CAMPOS_CONOCIDOS.has(campo))
          .map(({ mensaje }) => mensaje),
      );
      return;
    }

    setErrores({});
    setErroresGenerales([]);
    setResultado(cuerpo);
    // Vuelve al estado inicial CON la empresa puesta: la siguiente persona de la
    // jornada casi siempre es de la misma.
    setPerfil({ ...PERFIL_INICIAL, empresa_id: empresaPorDefecto ?? "" });
    tramos.reiniciar();
  }, [perfil, tipoPerfil, tramos, empresaPorDefecto]);

  const limpiarResultado = useCallback(() => setResultado(null), []);

  return {
    perfil,
    errores,
    erroresGenerales,
    resultado,
    enviando,
    tramos,
    cambiarCampo,
    enviar,
    limpiarResultado,
  };
}
