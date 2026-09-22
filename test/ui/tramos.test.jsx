import { describe, test, expect, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

import BloqueTramos from "../../src/componentes/BloqueTramos.jsx";
import { usarTramos } from "../../src/ganchos/usarTramos.js";
import { reiniciarCargaGoogleMaps } from "../../src/lib/google-maps.js";
import { instalarGoogleFalso, desinstalarGoogleFalso, lugarFalso } from "./doble-de-google.js";

/** Monta el bloque con el gancho real, que es donde vive la herencia cruzada. */
function Anfitrion() {
  const tramos = usarTramos();
  const [errores] = useState({});

  return (
    <BloqueTramos
      tramos={tramos.tramos}
      sentidoActivo={tramos.sentidoActivo}
      alCambiarSentido={tramos.cambiarSentido}
      alCambiarDireccion={tramos.cambiarDireccion}
      alCambiarHorario={tramos.cambiarHorario}
      claveGoogleMaps="clave"
      errores={errores}
    />
  );
}

describe("Bloque de tramos IDA / VUELTA", () => {
  let google;

  beforeEach(() => {
    reiniciarCargaGoogleMaps();
    google = instalarGoogleFalso();
  });

  afterEach(() => {
    desinstalarGoogleFalso();
    reiniciarCargaGoogleMaps();
  });

  async function completarIda() {
    await waitFor(() => expect(google.instancias.length).toBe(2));
    google.elegirEn("ida-origen", lugarFalso("Casa 100"));
    google.elegirEn("ida-destino", lugarFalso("Oficina 200"));
  }

  test("la VUELTA se rellena mientras se escribe la IDA, sin cambiar de pestaña", async () => {
    const usuario = userEvent.setup();
    render(<Anfitrion />);
    await waitFor(() => expect(google.instancias.length).toBe(2));

    // Solo el destino de la IDA: ya debe reflejarse como origen de la VUELTA.
    google.elegirEn("ida-destino", lugarFalso("Oficina 200"));
    await usuario.click(screen.getByRole("tab", { name: "VUELTA" }));
    expect(screen.getByLabelText("Dirección de origen")).toHaveValue("Oficina 200");

    // Y al completar el origen de la IDA, aparece como destino de la VUELTA.
    await usuario.click(screen.getByRole("tab", { name: "IDA" }));
    google.elegirEn("ida-origen", lugarFalso("Casa 100"));
    await usuario.click(screen.getByRole("tab", { name: "VUELTA" }));
    expect(screen.getByLabelText("Dirección de destino")).toHaveValue("Casa 100");
  });

  test("cambiar la IDA vuelve a reflejarse en la VUELTA si nadie la tocó", async () => {
    const usuario = userEvent.setup();
    render(<Anfitrion />);
    await completarIda();

    // El operador se equivocó y corrige el destino de la ida.
    google.elegirEn("ida-destino", lugarFalso("Sucursal 300"));

    await usuario.click(screen.getByRole("tab", { name: "VUELTA" }));
    expect(screen.getByLabelText("Dirección de origen")).toHaveValue("Sucursal 300");
  });

  test("en cuanto se toca la VUELTA, deja de seguir a la IDA", async () => {
    const usuario = userEvent.setup();
    render(<Anfitrion />);
    await completarIda();

    // El operador hace suya la vuelta: vuelve por otro lado.
    await usuario.click(screen.getByRole("tab", { name: "VUELTA" }));
    google.elegirEn("vuelta-origen", lugarFalso("Gimnasio 400"));

    // Y después corrige la ida: la vuelta ya no debe moverse.
    await usuario.click(screen.getByRole("tab", { name: "IDA" }));
    google.elegirEn("ida-destino", lugarFalso("Sucursal 300"));

    await usuario.click(screen.getByRole("tab", { name: "VUELTA" }));
    expect(screen.getByLabelText("Dirección de origen")).toHaveValue("Gimnasio 400");
  });

  test("la VUELTA se propone invertida: origen es el destino de la ida", async () => {
    const usuario = userEvent.setup();
    render(<Anfitrion />);
    await completarIda();

    await usuario.click(screen.getByRole("tab", { name: "VUELTA" }));

    expect(screen.getByLabelText("Dirección de origen")).toHaveValue("Oficina 200");
    expect(screen.getByLabelText("Dirección de destino")).toHaveValue("Casa 100");
  });

  test("NO hereda campo a campo, que era el defecto de BUG-016", async () => {
    const usuario = userEvent.setup();
    render(<Anfitrion />);
    await completarIda();

    await usuario.click(screen.getByRole("tab", { name: "VUELTA" }));

    expect(screen.getByLabelText("Dirección de origen")).not.toHaveValue("Casa 100");
  });

  test("una VUELTA ya completada no se pisa al volver a entrar", async () => {
    const usuario = userEvent.setup();
    render(<Anfitrion />);
    await completarIda();

    await usuario.click(screen.getByRole("tab", { name: "VUELTA" }));
    await waitFor(() => expect(google.instancias.length).toBeGreaterThan(2));
    google.elegirEn("vuelta-destino", lugarFalso("Gimnasio 300"));

    await usuario.click(screen.getByRole("tab", { name: "IDA" }));
    await usuario.click(screen.getByRole("tab", { name: "VUELTA" }));

    expect(screen.getByLabelText("Dirección de destino")).toHaveValue("Gimnasio 300");
  });

  test("la IDA conserva lo suyo al ir y volver de la VUELTA", async () => {
    const usuario = userEvent.setup();
    render(<Anfitrion />);
    await completarIda();

    await usuario.click(screen.getByRole("tab", { name: "VUELTA" }));
    await usuario.click(screen.getByRole("tab", { name: "IDA" }));

    expect(screen.getByLabelText("Dirección de origen")).toHaveValue("Casa 100");
    expect(screen.getByLabelText("Dirección de destino")).toHaveValue("Oficina 200");
  });

  test("sin IDA, la VUELTA queda vacía", async () => {
    const usuario = userEvent.setup();
    render(<Anfitrion />);
    await waitFor(() => expect(google.instancias.length).toBe(2));

    await usuario.click(screen.getByRole("tab", { name: "VUELTA" }));

    expect(screen.getByLabelText("Dirección de origen")).toHaveValue("");
  });

  test("la pestaña activa se anuncia a la tecnología asistiva", async () => {
    const usuario = userEvent.setup();
    render(<Anfitrion />);

    expect(screen.getByRole("tab", { name: "IDA" })).toHaveAttribute("aria-selected", "true");
    await usuario.click(screen.getByRole("tab", { name: "VUELTA" }));
    expect(screen.getByRole("tab", { name: "VUELTA" })).toHaveAttribute("aria-selected", "true");
  });

  test("la regla de numeración se anuncia en pantalla", () => {
    render(<Anfitrion />);
    expect(screen.getByText(/solo se aceptan direcciones con número/i)).toBeInTheDocument();
  });

  test("los botones de los días muestran sus etiquetas e inician desmarcados", () => {
    render(<Anfitrion />);

    const botonLunes = screen.getByRole("button", { name: "Lunes" });
    expect(botonLunes).toBeInTheDocument();
    expect(botonLunes).toHaveTextContent("L");
    expect(botonLunes).toHaveAttribute("aria-pressed", "false");
    expect(botonLunes).not.toHaveClass("marcado");

    const botonMiercoles = screen.getByRole("button", { name: "Miércoles" });
    expect(botonMiercoles).toHaveTextContent("X");

    const botonDomingo = screen.getByRole("button", { name: "Domingo" });
    expect(botonDomingo).toHaveClass("fin-semana");
  });

  test("hacer clic en un día lo marca y vuelve a desmarcarlo", async () => {
    const usuario = userEvent.setup();
    render(<Anfitrion />);

    const botonLunes = screen.getByRole("button", { name: "Lunes" });
    await usuario.click(botonLunes);

    expect(botonLunes).toHaveAttribute("aria-pressed", "true");
    expect(botonLunes).toHaveClass("marcado");

    await usuario.click(botonLunes);
    expect(botonLunes).toHaveAttribute("aria-pressed", "false");
    expect(botonLunes).not.toHaveClass("marcado");
  });

  test("los accesos rápidos Lun–Vie y Todos marcan los días correspondientes", async () => {
    const usuario = userEvent.setup();
    render(<Anfitrion />);

    const botonLunVie = screen.getByRole("button", { name: "Lun–Vie" });
    await usuario.click(botonLunVie);

    expect(screen.getByRole("button", { name: "Lunes" })).toHaveClass("marcado");
    expect(screen.getByRole("button", { name: "Viernes" })).toHaveClass("marcado");
    expect(screen.getByRole("button", { name: "Sábado" })).not.toHaveClass("marcado");

    const botonTodos = screen.getByRole("button", { name: "Todos" });
    await usuario.click(botonTodos);
    expect(screen.getByRole("button", { name: "Sábado" })).toHaveClass("marcado");
    expect(screen.getByRole("button", { name: "Domingo" })).toHaveClass("marcado");

    const botonLimpiar = screen.getByRole("button", { name: "Limpiar" });
    await usuario.click(botonLimpiar);
    expect(screen.getByRole("button", { name: "Lunes" })).not.toHaveClass("marcado");
  });
});
