/**
 * Constantes compartidas entre el navegador y el servidor.
 */

/** Identificador de Banco Estado en el catálogo `bancos`. */
export const BANCO_ESTADO_ID = 1;

/** Identificador de Cuenta Rut en el catálogo `tipo_cuenta`. */
export const TIPO_CUENTA_RUT_ID = 3;

/** Prefijo país que la base real guarda pegado al celular. */
export const PREFIJO_PAIS = "56";

/** Valor de `codigo_pais` que escribe el adaptador real. */
export const CODIGO_PAIS = "CL";

export const SENTIDOS = ["IDA", "VUELTA"];

export const EXTREMOS = ["origen", "destino"];

export const TIPOS_PERFIL = ["conductor", "pasajero"];

/**
 * Días de la semana, de lunes a domingo.
 *
 * El orden es el que pide la pantalla, no el del enum de la base real: allá
 * `dias` es jsonb y no impone ninguno.
 */
export const DIAS_SEMANA = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"];

/** Etiqueta corta para los botones redondos de la pantalla. */
export const ETIQUETAS_DIAS = {
  lunes: "L",
  martes: "M",
  miercoles: "X",
  jueves: "J",
  viernes: "V",
  sabado: "S",
  domingo: "D",
};

/** Nombres completos para títulos y accesibilidad de los días. */
export const NOMBRES_DIAS = {
  lunes: "Lunes",
  martes: "Martes",
  miercoles: "Miércoles",
  jueves: "Jueves",
  viernes: "Viernes",
  sabado: "Sábado",
  domingo: "Domingo",
};

/** Nombre del campo de una dirección, tal como viaja en los errores. */
export function campoDireccion(sentido, extremo) {
  return `${sentido.toLowerCase()}_${extremo}`;
}

/** Nombre del campo de horario de un sentido, tal como viaja en los errores. */
export function campoHorario(sentido, campo) {
  return `${sentido.toLowerCase()}_${campo}`;
}
