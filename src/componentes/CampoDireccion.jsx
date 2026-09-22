/**
 * Campo de dirección con autocompletado de Google Places.
 *
 * SUGERENCIAS RESTRINGIDAS A DIRECCIONES EXACTAS (`street_address`). Es lo que
 * autowebapp señaliza con `data-strict-address="true"`. Reduce el problema de la
 * numeración, pero no lo cierra: una sugerencia exacta puede no traer número.
 * Por eso además se valida en el servidor.
 *
 * UNA DIRECCION ELEGIDA SE QUEDA ELEGIDA
 *
 * Hubo aquí un watcher que descartaba la coordenada en cuanto el texto del campo
 * dejaba de coincidir con la última dirección confirmada, copiado de
 * `GoogleAutocomplete` en autowebapp. Se quitó: en esta pantalla producía falsos
 * positivos sobre direcciones que el operador SI había elegido de la lista, y lo
 * dejaba atascado pidiéndole que "confirmara" algo ya confirmado.
 *
 * Lo que queda es la validación de que el dato esté completo -texto, coordenada
 * y numeración-, en el navegador y otra vez en el servidor. Para vaciar un campo
 * está el botón Borrar, que quita texto y coordenada juntos.
 *
 * El precio: si alguien edita a mano el texto después de haber elegido, el texto
 * y la coordenada pueden discrepar. Es un caso que exige escribir encima a
 * propósito, y se prefiere a bloquear una captura legítima.
 *
 * EL INPUT ES CONTROLADO, Y EL COMPONENTE SE REMONTA POR CAMPO
 *
 * El SDK de Google ata su `Autocomplete` a un NODO del DOM concreto. Si ese nodo
 * se reemplaza -por ejemplo forzando un `key` en el input para refrescar un
 * `defaultValue`- el autocompletado queda atado a un nodo muerto y deja de
 * emitir, sin ningún error visible. Por eso el input es controlado y su nodo es
 * estable.
 *
 * Por el mismo motivo `BloqueTramos` le pasa un `key` con el identificador del
 * campo: al cambiar de pestaña, este componente pasa a representar OTRO campo, y
 * sin remontar el autocompletado seguiría escribiendo en el anterior.
 */
import { useEffect, useRef, useState } from "react";

import { cargarGoogleMaps, direccionDesdeLugar } from "../lib/google-maps.js";

export default function CampoDireccion({
  etiqueta,
  identificador,
  claveGoogleMaps,
  valor,
  alCambiar,
  error,
}) {
  const referenciaInput = useRef(null);
  const [autocompletadoListo, setAutocompletadoListo] = useState(false);
  const [falloElSdk, setFalloElSdk] = useState(false);

  // El callback vive en una ref porque el listener del SDK se ata una sola vez y
  // no puede quedarse con la versión del primer render.
  const alCambiarRef = useRef(alCambiar);
  alCambiarRef.current = alCambiar;

  // El valor también: el SDK escribe en el input por fuera de React, así que
  // entre una selección y la tecla siguiente puede no haber habido re-render.
  // Leer el valor de una ref evita conservar una coordenada vieja o, peor,
  // perder la recién elegida por estar mirando un render anterior.
  const valorRef = useRef(valor);
  valorRef.current = valor;

  useEffect(() => {
    let cancelado = false;

    cargarGoogleMaps(claveGoogleMaps)
      .then((maps) => {
        if (cancelado || !referenciaInput.current) return;

        const autocompletado = new maps.places.Autocomplete(referenciaInput.current, {
          componentRestrictions: { country: "cl" },
          fields: ["formatted_address", "geometry", "address_components"],
          types: ["street_address"],
        });

        autocompletado.addListener("place_changed", () => {
          const direccion = direccionDesdeLugar(autocompletado.getPlace());
          if (!direccion) return;

          alCambiarRef.current(direccion);
        });

        setAutocompletadoListo(true);
      })
      .catch(() => {
        if (!cancelado) setFalloElSdk(true);
      });

    return () => {
      cancelado = true;
    };
  }, [claveGoogleMaps]);

  function alEscribir(evento) {
    const texto = evento.target.value;

    // Vaciar el campo a mano equivale a borrarlo: no queda dirección.
    if (texto.trim() === "") {
      alCambiar(null);
      return;
    }

    // Mientras el operador escribe para buscar, el campo tiene texto y todavía
    // ninguna coordenada. La conserva si ya había elegido una dirección: lo que
    // decide si se puede guardar es que el dato esté completo, no si el texto
    // cambió desde la última selección.
    alCambiar({ ...valorRef.current, direccion: texto });
  }

  /**
   * Borrar deja el campo como recién montado: sin texto y sin coordenada.
   *
   * Limpiar solo el texto sería peor que no tener el botón: quedaría una
   * coordenada huérfana de una dirección que ya no se ve en pantalla.
   *
   * El foco vuelve al campo porque quien borra es para escribir de nuevo, y en
   * una jornada de captura ese clic extra se paga una y otra vez.
   */
  function alBorrar() {
    alCambiar(null);
    referenciaInput.current?.focus();
  }

  const sinNumeracion = valor?.tieneNumeracion === false;
  const hayTexto = (valor?.direccion ?? "") !== "";

  return (
    <div className="campo">
      <label htmlFor={identificador}>{etiqueta}</label>

      <div className="campo-con-borrar">
        <input
          id={identificador}
          ref={referenciaInput}
          type="text"
          autoComplete="off"
          value={valor?.direccion ?? ""}
          onChange={alEscribir}
          aria-invalid={Boolean(error) || sinNumeracion}
          aria-describedby={error ? `${identificador}-error` : undefined}
          placeholder="Calle y número"
        />

        {/* Siempre presente, deshabilitado cuando no hay nada que borrar: un
            botón que aparece y desaparece mueve el resto del formulario y se
            falla el clic. */}
        <button
          type="button"
          className="borrar"
          onClick={alBorrar}
          disabled={!hayTexto}
          aria-label={`Borrar ${etiqueta.toLowerCase()}`}
          title={`Borrar ${etiqueta.toLowerCase()}`}
        >
          Borrar
        </button>
      </div>

      {falloElSdk && (
        <p className="aviso" role="status">
          El autocompletado de direcciones no está disponible. Revisa la conexión
          y la clave de Google Maps: sin él no se puede guardar el perfil.
        </p>
      )}

      {!falloElSdk && !autocompletadoListo && (
        <p className="aviso-suave">Cargando autocompletado…</p>
      )}

      {error && (
        <p className="error" id={`${identificador}-error`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
