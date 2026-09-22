/**
 * Estado de los dos sentidos de un perfil.
 *
 * LA VUELTA SE RELLENA MIENTRAS SE ESCRIBE LA IDA
 *
 * Cada vez que se pone una dirección en la IDA, la VUELTA se rehace invertida:
 * el destino de la ida pasa a ser el origen de la vuelta, y el origen de la ida
 * pasa a ser el destino de la vuelta. La vuelta casi siempre es el mismo viaje
 * al revés -la persona vuelve a su casa- así que esto evita escribir cuatro
 * direcciones cuando en realidad son dos.
 *
 * LOS DOS SENTIDOS SIGUEN SIENDO INDEPENDIENTES
 *
 * En cuanto el operador toca una dirección de la VUELTA, deja de seguir a la
 * IDA: a partir de ahí es suya y nada la pisa. Es el caso de quien vuelve por
 * otro lado, o pasa por otro lugar antes de llegar a casa.
 *
 * LA HERENCIA ES CRUZADA, NO CAMPO A CAMPO
 *
 * Copiar origen → origen fue el defecto de BUG-016 en autowebapp, donde la
 * pestaña VUELTA terminaba ofreciendo la ida otra vez.
 */
import { useState, useCallback, useRef } from "react";

import {
  proponerVuelta,
  invertirTramo,
  horarioDeVuelta,
  TRAMO_VACIO,
} from "../../compartido/tramos.js";

const TRAMOS_INICIALES = {
  IDA: { ...TRAMO_VACIO, dias: [] },
  VUELTA: { ...TRAMO_VACIO, dias: [] },
};

export function usarTramos() {
  const [tramos, setTramos] = useState(TRAMOS_INICIALES);
  const [sentidoActivo, setSentidoActivo] = useState("IDA");

  // Deja de ser una ref de conveniencia y pasa a ser la regla: mientras sea
  // falsa, la vuelta es un reflejo de la ida; en cuanto sea verdadera, la
  // vuelta manda sobre sí misma.
  const vueltaEsPropia = useRef(false);

  const cambiarDireccion = useCallback((sentido, extremo, direccion) => {
    if (sentido === "VUELTA") vueltaEsPropia.current = true;

    setTramos((actuales) => {
      const ida =
        sentido === "IDA" ? { ...actuales.IDA, [extremo]: direccion } : actuales.IDA;

      const vuelta =
        sentido === "VUELTA"
          ? { ...actuales.VUELTA, [extremo]: direccion }
          : vueltaEsPropia.current
            ? actuales.VUELTA
            : invertirTramo(ida);

      return { IDA: ida, VUELTA: vuelta };
    });
  }, []);

  /**
   * Días y hora de un sentido.
   *
   * El horario de la VUELTA sigue al de la IDA mientras sea suyo no; en cuanto
   * el operador marca un día o escribe una hora en la VUELTA, deja de copiar.
   * A diferencia de las direcciones, no se invierte: se copia igualito.
   */
  const cambiarHorario = useCallback((sentido, campo, valor) => {
    if (sentido === "VUELTA") vueltaEsPropia.current = true;

    setTramos((actuales) => {
      const ida =
        sentido === "IDA"
          ? { ...actuales.IDA, [campo]: valor }
          : actuales.IDA;

      const vuelta =
        sentido === "VUELTA"
          ? { ...actuales.VUELTA, [campo]: valor }
          : vueltaEsPropia.current
            ? actuales.VUELTA
            : { ...actuales.VUELTA, ...horarioDeVuelta(ida, actuales.VUELTA) };

      return { IDA: ida, VUELTA: vuelta };
    });
  }, []);

  const cambiarSentido = useCallback((sentido) => {
    // Red de seguridad para el caso en que la vuelta quedó vacía: con la
    // propagación de arriba normalmente ya viene rellena.
    if (sentido === "VUELTA") {
      setTramos((actuales) => ({
        ...actuales,
        VUELTA: proponerVuelta(actuales.IDA, actuales.VUELTA),
      }));
    }
    setSentidoActivo(sentido);
  }, []);

  const reiniciar = useCallback(() => {
    vueltaEsPropia.current = false;
    setTramos(TRAMOS_INICIALES);
    setSentidoActivo("IDA");
  }, []);

  return { tramos, sentidoActivo, cambiarSentido, cambiarDireccion, cambiarHorario, reiniciar };
}
