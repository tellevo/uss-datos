/**
 * Comprobaciones previas al arranque.
 *
 * Separadas del `index.js` para poder ejercitarlas en tests sin levantar el
 * servidor ni terminar el proceso.
 */
import { VARIABLE_CLAVE_MAPS } from "./configuracion.js";

/** Versión mínima de Node: `node:sqlite` aparece en la 22.5.0. */
export const NODE_MINIMO = { mayor: 22, menor: 5 };

/**
 * Verifica la versión de Node.
 *
 * @returns {{ok: true} | {ok: false, mensaje: string}}
 */
export function verificarVersionNode(version = process.versions.node) {
  const [mayor, menor] = version.split(".").map(Number);
  const suficiente =
    mayor > NODE_MINIMO.mayor ||
    (mayor === NODE_MINIMO.mayor && menor >= NODE_MINIMO.menor);

  if (suficiente) return { ok: true };

  return {
    ok: false,
    mensaje:
      `Node ${version} es demasiado antiguo. Este proyecto necesita Node ` +
      `${NODE_MINIMO.mayor}.${NODE_MINIMO.menor} o superior, porque usa el ` +
      `módulo nativo node:sqlite, que aparece en esa versión.`,
  };
}

/**
 * Verifica que haya clave de Google Maps. No es un error fatal: sin ella el
 * servidor arranca, pero no se pueden capturar direcciones.
 *
 * @returns {{ok: true} | {ok: false, mensaje: string}}
 */
export function verificarClaveMaps(clave) {
  if (clave) return { ok: true };

  return {
    ok: false,
    mensaje:
      `Falta la variable ${VARIABLE_CLAVE_MAPS}. Sin ella no se puede ` +
      `autocompletar direcciones y no se podrá guardar ningún perfil. ` +
      `Copia .env.example a .env y pon ahí tu clave de Google Maps.`,
  };
}
