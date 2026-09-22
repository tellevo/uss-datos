import { describe, test, expect, beforeEach, afterEach, vi } from "vitest";
import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import CampoDireccion from "../../src/componentes/CampoDireccion.jsx";
import { reiniciarCargaGoogleMaps } from "../../src/lib/google-maps.js";
import { instalarGoogleFalso, desinstalarGoogleFalso, lugarFalso } from "./doble-de-google.js";

describe("CampoDireccion", () => {
  let google;

  beforeEach(() => {
    reiniciarCargaGoogleMaps();
    google = instalarGoogleFalso();
  });

  afterEach(() => {
    desinstalarGoogleFalso();
    reiniciarCargaGoogleMaps();
  });

  function montar(props = {}) {
    const alCambiar = vi.fn();
    render(
      <CampoDireccion
        etiqueta="Dirección de origen"
        identificador="ida-origen"
        claveGoogleMaps="clave"
        valor={null}
        alCambiar={alCambiar}
        {...props}
      />,
    );
    return alCambiar;
  }

  test("elegir una sugerencia entrega texto, coordenada y numeración", async () => {
    const alCambiar = montar();
    await waitFor(() => expect(google.instancias.length).toBe(1));

    google.elegirEn("ida-origen", lugarFalso("Avenida Siempre Viva 742, Santiago"));

    // Las coordenadas viajan como TEXTO, con la cadena exacta de Google, y la
    // dirección va además en una copia sin recortar.
    expect(alCambiar).toHaveBeenCalledWith({
      direccion: "Avenida Siempre Viva 742, Santiago",
      direccionExacta: "Avenida Siempre Viva 742, Santiago",
      latitud: "-33.45",
      longitud: "-70.66",
      tieneNumeracion: true,
    });
  });

  test("una calle sin número llega marcada como sin numeración", async () => {
    const alCambiar = montar();
    await waitFor(() => expect(google.instancias.length).toBe(1));

    google.elegirEn("ida-origen", lugarFalso("Avenida Providencia, Santiago", {
      conNumeracion: false,
    }));

    expect(alCambiar.mock.calls[0][0].tieneNumeracion).toBe(false);
  });

  test("las sugerencias se restringen a direcciones exactas", async () => {
    montar();
    await waitFor(() => expect(google.instancias.length).toBe(1));

    // Primera mitad de la guarda de numeración: pedirle al SDK solo
    // `street_address`. La segunda mitad la hace el servidor.
    expect(google.instancias[0].opciones.types).toEqual(["street_address"]);
    expect(google.instancias[0].opciones.fields).toContain("address_components");
  });

  test("una dirección elegida conserva su coordenada aunque se corrija el texto", async () => {
    // Se monta con estado real: sin él, el `valor` que ve el componente nunca
    // cambiaría y el test pasaría sin ejercitar nada.
    const usuario = userEvent.setup();
    const visto = [];

    function Anfitrion() {
      const [valor, setValor] = useState(null);
      visto.push(valor);
      return (
        <CampoDireccion
          etiqueta="Dirección de origen"
          identificador="ida-origen"
          claveGoogleMaps="clave"
          valor={valor}
          alCambiar={setValor}
        />
      );
    }

    render(<Anfitrion />);
    await waitFor(() => expect(google.instancias.length).toBe(1));

    google.elegirEn("ida-origen", lugarFalso("Moneda 1025, Santiago"));
    await waitFor(() =>
      expect(screen.getByLabelText("Dirección de origen")).toHaveValue("Moneda 1025, Santiago"),
    );

    // El operador corrige el texto a mano, sin volver a elegir de la lista.
    await usuario.type(screen.getByLabelText("Dirección de origen"), ", depto 4");

    const ultimo = visto.at(-1);
    expect(ultimo.direccion).toContain("depto 4");
    // La coordenada sobrevive: la dirección se eligió y sigue elegida.
    expect(ultimo.latitud).toBe("-33.45");
    expect(ultimo.tieneNumeracion).toBe(true);
  });

  test("vaciar el texto a mano sí deja el campo sin dirección", async () => {
    const usuario = userEvent.setup();
    const alCambiar = montar({
      valor: {
        direccion: "Moneda 1025",
        latitud: "-33.4",
        longitud: "-70.6",
        tieneNumeracion: true,
      },
    });
    await waitFor(() => expect(google.instancias.length).toBe(1));

    await usuario.clear(screen.getByLabelText("Dirección de origen"));

    expect(alCambiar).toHaveBeenLastCalledWith(null);
  });

  test("vaciar el campo lo deja sin dirección", async () => {
    const usuario = userEvent.setup();
    const alCambiar = montar({ valor: { direccion: "Moneda 1025", latitud: -33.4, longitud: -70.6 } });
    await waitFor(() => expect(google.instancias.length).toBe(1));

    await usuario.clear(screen.getByLabelText("Dirección de origen"));

    expect(alCambiar).toHaveBeenLastCalledWith(null);
  });

  test("si el SDK no carga, se avisa en vez de dejar el campo mudo", async () => {
    desinstalarGoogleFalso();
    reiniciarCargaGoogleMaps();

    render(
      <CampoDireccion
        etiqueta="Dirección de origen"
        identificador="ida-origen"
        claveGoogleMaps={null}
        valor={null}
        alCambiar={vi.fn()}
      />,
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      /autocompletado de direcciones no está disponible/i,
    );
  });

  test("hay un botón para borrar todo el texto de una vez", async () => {
    const usuario = userEvent.setup();
    const alCambiar = montar({
      valor: {
        direccion: "Avenida Siempre Viva 742, Santiago",
        latitud: -33.45,
        longitud: -70.66,
        tieneNumeracion: true,
      },
    });
    await waitFor(() => expect(google.instancias.length).toBe(1));

    await usuario.click(screen.getByRole("button", { name: /borrar dirección de origen/i }));

    // Se va el texto Y la coordenada: dejar la coordenada huérfana de una
    // dirección que ya no se ve sería peor que no tener el botón.
    expect(alCambiar).toHaveBeenCalledWith(null);
  });

  test("borrar devuelve el foco al campo, para escribir de inmediato", async () => {
    const usuario = userEvent.setup();
    montar({ valor: { direccion: "Moneda 1025", latitud: -33.4, longitud: -70.6 } });
    await waitFor(() => expect(google.instancias.length).toBe(1));

    await usuario.click(screen.getByRole("button", { name: /borrar/i }));

    expect(screen.getByLabelText("Dirección de origen")).toHaveFocus();
  });

  test("con el campo vacío el botón está deshabilitado, pero sigue en su sitio", async () => {
    montar({ valor: null });
    await waitFor(() => expect(google.instancias.length).toBe(1));

    const boton = screen.getByRole("button", { name: /borrar/i });
    expect(boton).toBeInTheDocument();
    expect(boton).toBeDisabled();
  });

  test("cada campo tiene su propio botón, nombrado por su etiqueta", async () => {
    montar({ etiqueta: "Dirección de destino", identificador: "ida-destino" });
    await waitFor(() => expect(google.instancias.length).toBe(1));

    expect(
      screen.getByRole("button", { name: /borrar dirección de destino/i }),
    ).toBeInTheDocument();
  });

  test("el error del servidor se pinta en el campo", async () => {
    montar({ error: "Esa calle no tiene numeración." });
    await waitFor(() => expect(google.instancias.length).toBe(1));

    expect(screen.getByRole("alert")).toHaveTextContent("Esa calle no tiene numeración.");
    expect(screen.getByLabelText("Dirección de origen")).toHaveAttribute("aria-invalid", "true");
  });
});
