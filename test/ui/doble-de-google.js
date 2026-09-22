/**
 * Doble del SDK de Google Places.
 *
 * Reproduce solo lo que el proyecto usa: `Autocomplete`, su listener de
 * `place_changed` y `getPlace()`. El doble expone `elegirLugar` para simular
 * que el operador eligió una sugerencia.
 */
import { vi } from "vitest";

export function lugarFalso(direccion, { conNumeracion = true, lat = -33.45, lng = -70.66 } = {}) {
  return {
    formatted_address: direccion,
    geometry: { location: { lat: () => lat, lng: () => lng } },
    address_components: conNumeracion
      ? [{ types: ["street_number"], long_name: "742" }, { types: ["route"] }]
      : [{ types: ["route"], long_name: "Avenida Providencia" }],
  };
}

/** Instala el doble en globalThis y devuelve el control para los tests. */
export function instalarGoogleFalso() {
  const instancias = [];

  class AutocompleteFalso {
    constructor(input, opciones) {
      this.input = input;
      // Guardadas para poder afirmar sobre ellas: la restricción a
      // `street_address` es comportamiento, no detalle.
      this.opciones = opciones;
      this.escuchas = [];
      this.lugar = null;
      instancias.push(this);
    }

    addListener(evento, escucha) {
      if (evento === "place_changed") this.escuchas.push(escucha);
    }

    getPlace() {
      return this.lugar;
    }

    elegir(lugar) {
      this.lugar = lugar;
      this.input.value = lugar.formatted_address;
      for (const escucha of this.escuchas) escucha();
    }
  }

  globalThis.google = {
    maps: { places: { Autocomplete: AutocompleteFalso } },
  };

  return {
    instancias,
    /**
     * Elige una sugerencia en el campo cuyo id se indica.
     *
     * Se toma la instancia VIVA más reciente: al cambiar de pestaña o remontar
     * el formulario quedan instancias atadas a nodos ya desconectados, y elegir
     * sobre una de esas no produce ningún efecto visible ni ningún error, solo
     * un test que falla sin decir por qué.
     */
    elegirEn(identificador, lugar) {
      const vivas = instancias.filter(
        (i) => i.input.id === identificador && i.input.isConnected,
      );
      const instancia = vivas.at(-1);
      if (!instancia) throw new Error(`No hay autocompletado vivo en #${identificador}`);
      instancia.elegir(lugar);
    },
  };
}

export function desinstalarGoogleFalso() {
  delete globalThis.google;
  vi.restoreAllMocks();
}
