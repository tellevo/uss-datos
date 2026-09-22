/**
 * Validación de las cuatro direcciones de un perfil.
 *
 * NUMERACION OBLIGATORIA, BLOQUEO DURO
 *
 * Una dirección sin `street_number` no permite guardar. Es la misma decisión
 * que tomó autowebapp el 2026-08-16 para Preferencia de Viaje y Editar
 * Disponibilidad, sin grandfathering ni siquiera para direcciones ya guardadas.
 * Una captura nueva no tiene motivo para ser más laxa que la aplicación real.
 *
 * DOBLE GUARDA
 *
 * El navegador restringe las sugerencias a direcciones exactas y deriva
 * `tieneNumeracion` de los `address_components` del lugar elegido. El servidor
 * VUELVE A EXIGIRLO. El DOM no es fuente de verdad: el operador puede pegar
 * texto, y una solicitud puede llegar sin pasar por la interfaz.
 *
 * LA COORDENADA ES PARTE DE LA VALIDACION
 *
 * Una dirección sin latitud y longitud es una dirección que se escribió pero
 * nunca se eligió de las sugerencias: no está geocodificada y no sirve para
 * nada aguas abajo. Lo que se valida es que el dato esté COMPLETO, no si el
 * texto cambió desde que se eligió: una dirección ya elegida sigue estándolo
 * aunque después se le corrija una coma.
 *
 * PARIDAD DE MENSAJES CON AUTOWEBAPP (contrastado el 2026-09-13)
 *
 * El de numeración es el de `disponibilidad_live.ex`, carácter a carácter.
 * Los otros dos son propios y es deliberado: allá el equivalente habla de "tu
 * dirección guardada" porque existe un perfil previo que puede traer una
 * dirección sin confirmar. Aquí toda dirección se captura de cero, así que ese
 * texto no aplicaría.
 */
import { SENTIDOS, EXTREMOS, campoDireccion, DIAS_SEMANA, campoHorario } from "./constantes.js";

const texto = (valor) => String(valor ?? "").trim();

/** Hora 24 horas: `9:30`, `09:30`, `23:59` — minutos opcionales. */
const HORA_VALIDA = /^([01]?\d|2[0-3]):[0-5]\d$/;

/**
 * Una coordenada es una CADENA con un número dentro.
 *
 * Se guarda como texto para conservar exactamente lo que entregó Google, así
 * que aquí se valida la cadena: no vacía y parseable a un número finito. Un
 * número suelto también se acepta, por si llega de un cliente que no pasó por
 * la interfaz, pero se persiste convertido a texto.
 */
const esCoordenada = (valor) => {
  if (typeof valor === "number") return Number.isFinite(valor);
  if (typeof valor !== "string" || valor.trim() === "") return false;
  return Number.isFinite(Number(valor));
};

/**
 * Valida una dirección suelta.
 *
 * @returns {Array<{campo: string, mensaje: string}>}
 */
export function validarDireccion(direccion, campo) {
  const errores = [];
  const agregar = (mensaje) => errores.push({ campo, mensaje });

  if (!direccion || texto(direccion.direccion) === "") {
    agregar("La dirección es obligatoria.");
    return errores;
  }

  if (!esCoordenada(direccion.latitud) || !esCoordenada(direccion.longitud)) {
    agregar("Elige la dirección de las sugerencias de Google.");
    return errores;
  }

  if (direccion.tieneNumeracion !== true) {
    agregar(
      "Esa calle no tiene numeración. Por favor, selecciona una dirección con número de calle.",
    );
  }

  return errores;
}

/**
 * Valida días y hora de un tramo.
 *
 * El horario es OPCIONAL: se puede guardar un perfil sin él. Si viene lleno, se
 * revisa su forma. Los días son una lista de nombres válidos de `DIAS_SEMANA`;
 * la hora es HH:MM de 24 horas, con o sin cero inicial.
 *
 * @returns {Array<{campo: string, mensaje: string}>}
 */
export function validarHorario(tramo) {
  const errores = [];

  const dias = Array.isArray(tramo?.dias) ? tramo.dias : [];
  const desconocidos = dias.filter((d) => !DIAS_SEMANA.includes(d));
  if (desconocidos.length > 0) {
    errores.push({
      campo: campoHorario("IDA", "dias"),
      mensaje: "Hay un día de la semana desconocido.",
    });
    // No se puede saber de qué sentido venía una lista corrupta; el campo que
    // manda es el de la ida. En la práctica solo llega por la interfaz.
  }

  const hora = texto(tramo?.hora);
  if (hora !== "" && !HORA_VALIDA.test(hora)) {
    errores.push({
      campo: "hora",
      mensaje: "La hora debe tener el formato de 24 horas. Por ejemplo: 8:30 o 17:45.",
    });
  }

  return errores;
}

/**
 * Valida los dos tramos completos.
 *
 * @param {{IDA: {origen: object, destino: object}, VUELTA: {...}}} tramos
 * @returns {Array<{campo: string, mensaje: string}>}
 */
export function validarTramos(tramos) {
  const errores = [];

  for (const sentido of SENTIDOS) {
    const tramo = tramos?.[sentido];
    for (const extremo of EXTREMOS) {
      errores.push(
        ...validarDireccion(tramo?.[extremo], campoDireccion(sentido, extremo)),
      );
    }
    errores.push(...validarHorario(tramo));
  }

  return errores;
}
