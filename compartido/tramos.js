/**
 * Reglas de los sentidos IDA y VUELTA.
 *
 * UNA VUELTA ES LA IDA INVERTIDA
 *
 * Cuando el operador pasa a la VUELTA sin haberla completado, hereda de la IDA
 * CRUZADO: origen ← destino, destino ← origen.
 *
 * Es literalmente la corrección de BUG-016 en autowebapp, donde la herencia
 * campo a campo (origen → origen) hacía que la pestaña VUELTA ofreciera la ida
 * otra vez. El comentario del código original delataba que nunca fue una
 * decisión de negocio: la copia existía para "evitar que el mapa quede en
 * blanco". Un parche visual que no miró la semántica del dominio.
 *
 * La herencia se aplica UNA SOLA VEZ, cuando el sentido de destino está vacío.
 * Una VUELTA que el operador ya tocó no se pisa.
 *
 * EL HORARIO NO SE INVIERTA, SE COPIA
 *
 * Días y hora no tienen la semántica de una dirección: la vuelta no sale a la
 * hora contraria, es el mismo horario de regreso. Por eso el horario de la
 * VUELTA se copia de la IDA, no se invierte, y el corte de independencia es el
 * mismo: en cuanto se toca, la VUELTA manda sobre sí misma.
 */

export const TRAMO_VACIO = Object.freeze({ origen: null, destino: null, dias: [], hora: "" });

/** `true` si el tramo no tiene ninguna dirección puesta. */
export function tramoVacio(tramo) {
  return !tramo || (!tramo.origen && !tramo.destino);
}

/**
 * Un tramo dado vuelta: su origen es el destino del otro, y viceversa.
 *
 * El horario no participa: las direcciones se invierten, los días y la hora se
 * copian aparte con `copiarHorario`. Función pura, no muta el tramo de entrada.
 */
export function invertirTramo(tramo) {
  return {
    origen: tramo?.destino ?? null,
    destino: tramo?.origen ?? null,
    dias: [...(tramo?.dias ?? [])],
    hora: tramo?.hora ?? "",
  };
}

/**
 * El horario de la vuelta es el de la ida, hasta que alguien lo toque.
 *
 * @param {object} ida
 * @param {object} vuelta
 * @returns {{dias: string[], hora: string}} horario que corresponde a la vuelta
 */
export function horarioDeVuelta(ida, vuelta) {
  const vueltaTieneHorarioPropio =
    (Array.isArray(vuelta?.dias) && vuelta.dias.length > 0) ||
    String(vuelta?.hora ?? "").trim() !== "";

  if (vueltaTieneHorarioPropio) return { dias: vuelta.dias, hora: vuelta.hora };

  return { dias: [...(ida?.dias ?? [])], hora: ida?.hora ?? "" };
}

/**
 * Propuesta de VUELTA a partir de la IDA. Función pura: devuelve un tramo nuevo.
 *
 * Solo propone si la vuelta está vacía. Una vuelta que el operador ya tocó es
 * suya: los dos sentidos son independientes.
 *
 * @param {object} ida tramo de ida
 * @param {object} vuelta tramo de vuelta actual
 * @returns {object} el tramo de vuelta que corresponde mostrar
 */
export function proponerVuelta(ida, vuelta) {
  if (!tramoVacio(vuelta)) return vuelta;
  if (tramoVacio(ida)) return vuelta ?? { ...TRAMO_VACIO, dias: [] };

  return invertirTramo(ida);
}
