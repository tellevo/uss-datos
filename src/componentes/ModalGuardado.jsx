/**
 * Confirmación de que el perfil quedó guardado.
 *
 * POR QUE UN MODAL Y NO UN AVISO AL COSTADO
 *
 * En una jornada de captura el operador guarda y sigue de inmediato con la
 * persona siguiente. Un aviso que se pinta en un rincón se pierde entre el
 * movimiento del formulario al vaciarse, y quedan dudas de si se guardó: la duda
 * termina en un segundo intento y en un duplicado. El modal obliga a un acuse.
 *
 * NO SE USA <dialog> NATIVO
 *
 * `showModal()` daría foco, Escape y backdrop gratis, pero no existe en jsdom,
 * así que el comportamiento quedaría sin pruebas. Se maneja a mano.
 */
import { useEffect, useRef } from "react";

export default function ModalGuardado({ tipoPerfil, advertencias = [], alCerrar }) {
  const botonPrincipal = useRef(null);
  const focoPrevio = useRef(null);

  useEffect(() => {
    // Se recuerda quién tenía el foco para devolvérselo al cerrar: si no, el
    // foco vuelve al principio del documento y hay que tabular de nuevo.
    focoPrevio.current = document.activeElement;
    botonPrincipal.current?.focus();

    function alTeclear(evento) {
      if (evento.key === "Escape") alCerrar();
    }

    document.addEventListener("keydown", alTeclear);
    return () => {
      document.removeEventListener("keydown", alTeclear);
      focoPrevio.current?.focus?.();
    };
  }, [alCerrar]);

  const quien = tipoPerfil === "conductor" ? "conductor" : "pasajero";

  return (
    <div
      className="fondo-modal"
      onClick={(evento) => {
        // Solo el fondo cierra; un clic dentro del cuadro no.
        if (evento.target === evento.currentTarget) alCerrar();
      }}
    >
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-titulo"
      >
        <div className="modal-icono" aria-hidden="true">
          ✓
        </div>

        <h2 id="modal-titulo">Perfil guardado</h2>
        <p className="modal-detalle">
          El perfil de {quien} quedó registrado en esta instalación, con sus
          direcciones de ida y vuelta.
        </p>

        {advertencias.length > 0 && (
          <div className="modal-advertencias" role="status">
            {advertencias.map((advertencia) => (
              <p key={advertencia}>{advertencia}</p>
            ))}
          </div>
        )}

        <button
          type="button"
          className="principal"
          ref={botonPrincipal}
          onClick={alCerrar}
        >
          Capturar otro
        </button>
      </div>
    </div>
  );
}
