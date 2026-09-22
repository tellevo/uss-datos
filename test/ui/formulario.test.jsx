import { describe, test, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import FormularioPerfil from "../../src/componentes/FormularioPerfil.jsx";
import { reiniciarCargaGoogleMaps } from "../../src/lib/google-maps.js";
import { instalarGoogleFalso, desinstalarGoogleFalso, lugarFalso } from "./doble-de-google.js";

const CATALOGOS = {
  bancos: [
    { id: 1, nombre_corto: "ESTADO", nombre_largo: "Estado" },
    { id: 7, nombre_corto: "SANTANDER", nombre_largo: "Santander - Banefe" },
  ],
  tiposCuenta: [
    { id: 1, nombre: "Corriente", descripcion: "Cuenta Corriente" },
    { id: 3, nombre: "Cuenta Rut", descripcion: "Cuenta Rut" },
  ],
  empresas: [
    { id: 1, nombre: "Te Llevo", dominio: "@tellevoapp.cl" },
    { id: 82, nombre: "Universidad San Sebastian", dominio: "@uss.cl" },
  ],
  snapshot: { origen: "asus", fecha: "2026-09-13" },
};

function montar(tipoPerfil, empresaPorDefecto = 82) {
  render(
    <FormularioPerfil
      tipoPerfil={tipoPerfil}
      catalogos={CATALOGOS}
      claveGoogleMaps="clave"
      empresaPorDefecto={empresaPorDefecto}
      alVolver={vi.fn()}
    />,
  );
}

describe("Formulario de perfil", () => {
  let google;

  beforeEach(() => {
    reiniciarCargaGoogleMaps();
    google = instalarGoogleFalso();
  });

  afterEach(() => {
    desinstalarGoogleFalso();
    reiniciarCargaGoogleMaps();
  });

  test("el conductor muestra el bloque bancario opcional, y NO pide foto", () => {
    montar("conductor");

    expect(screen.getByText("Datos bancarios (opcional)")).toBeInTheDocument();
    expect(screen.getByLabelText("RUT")).toBeInTheDocument();
    expect(screen.getByLabelText("Banco")).toBeInTheDocument();
    expect(screen.getByLabelText("Tipo de cuenta")).toBeInTheDocument();
    expect(screen.getByLabelText("Número de cuenta")).toBeInTheDocument();

    expect(screen.queryByLabelText(/foto/i)).not.toBeInTheDocument();
    expect(document.querySelector('input[type="file"]')).toBeNull();
  });

  test("un conductor sin RUT ni datos bancarios se guarda igual", async () => {
    const usuario = userEvent.setup();
    const peticion = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ uuid: "abc", advertencias: [] }),
    });

    montar("conductor");
    await usuario.type(screen.getByLabelText("Email"), "ana@tellevoapp.cl");
    await usuario.type(screen.getByLabelText("Nombre"), "Ana");
    await usuario.type(screen.getByLabelText("Apellido"), "Pérez");
    await usuario.type(screen.getByLabelText("Celular"), "912345678");

    await waitFor(() => expect(google.instancias.length).toBeGreaterThanOrEqual(2));
    google.elegirEn("ida-origen", lugarFalso("Casa 100"));
    google.elegirEn("ida-destino", lugarFalso("Oficina 200"));
    await usuario.click(screen.getByRole("tab", { name: "VUELTA" }));
    await usuario.click(screen.getByRole("tab", { name: "IDA" }));

    await usuario.click(screen.getByRole("button", { name: "Guardar perfil" }));

    await screen.findByRole("dialog");

    const cuerpo = JSON.parse(peticion.mock.calls[0][1].body);
    expect(cuerpo.perfil.rut).toBe("");
    expect(cuerpo.perfil.banco_id).toBe("");

    vi.restoreAllMocks();
  });

  test("el pasajero no pide RUT ni datos bancarios", () => {
    montar("pasajero");

    expect(screen.queryByLabelText("RUT")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Banco")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Tipo de cuenta")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Número de cuenta")).not.toBeInTheDocument();
    expect(document.querySelector('input[type="file"]')).toBeNull();
  });

  test("Universidad San Sebastián viene elegida de entrada en los dos formularios", () => {
    for (const tipo of ["conductor", "pasajero"]) {
      montar(tipo);
      expect(screen.getByLabelText("Empresa")).toHaveValue("82");
      expect(screen.getByLabelText("Empresa")).toHaveDisplayValue("Universidad San Sebastian");
      document.body.innerHTML = "";
    }
  });

  test("la empresa preelegida se puede cambiar", async () => {
    const usuario = userEvent.setup();
    montar("pasajero");

    await usuario.selectOptions(screen.getByLabelText("Empresa"), "1");

    expect(screen.getByLabelText("Empresa")).toHaveValue("1");
  });

  test("una empresa por defecto que no está en el catálogo deja el selector vacío", () => {
    montar("pasajero", 9999);
    expect(screen.getByLabelText("Empresa")).toHaveValue("");
  });

  test("tras guardar, la empresa vuelve a quedar elegida para la persona siguiente", async () => {
    const usuario = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ uuid: "abc", advertencias: [] }),
    });

    montar("pasajero");
    await completarPasajero(usuario, google);
    await usuario.click(screen.getByRole("button", { name: "Guardar perfil" }));

    await screen.findByRole("dialog");
    await usuario.click(screen.getByRole("button", { name: "Capturar otro" }));

    expect(screen.getByLabelText("Email")).toHaveValue("");
    expect(screen.getByLabelText("Empresa")).toHaveValue("82");
  });

  test("los dos formularios piden email, empresa y celular", () => {
    for (const tipo of ["conductor", "pasajero"]) {
      montar(tipo);
      expect(screen.getByLabelText("Email")).toBeInTheDocument();
      expect(screen.getByLabelText("Empresa")).toBeInTheDocument();
      expect(screen.getByLabelText("Celular")).toBeInTheDocument();
      screen.getByRole("button", { name: "Guardar perfil" });
      document.body.innerHTML = "";
    }
  });

  test("Banco Estado + Cuenta Rut llena el número con el RUT sin dígito verificador", async () => {
    const usuario = userEvent.setup();
    montar("conductor");

    await usuario.type(screen.getByLabelText("RUT"), "12345678-9");
    await usuario.selectOptions(screen.getByLabelText("Banco"), "1");
    await usuario.selectOptions(screen.getByLabelText("Tipo de cuenta"), "3");

    expect(screen.getByLabelText("Número de cuenta")).toHaveValue("12345678");
  });

  test("otro banco no dispara la regla: el número queda a cargo del operador", async () => {
    const usuario = userEvent.setup();
    montar("conductor");

    await usuario.type(screen.getByLabelText("RUT"), "12345678-9");
    await usuario.selectOptions(screen.getByLabelText("Banco"), "7");
    await usuario.selectOptions(screen.getByLabelText("Tipo de cuenta"), "3");
    await usuario.type(screen.getByLabelText("Número de cuenta"), "555");

    expect(screen.getByLabelText("Número de cuenta")).toHaveValue("555");
  });

  test("dos errores del servidor pintan los dos campos", async () => {
    const usuario = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({
        errores: [
          { campo: "email", mensaje: "Ese email ya fue registrado en esta instalación." },
          { campo: "vuelta_destino", mensaje: "Esa calle no tiene numeración." },
        ],
      }),
    });

    montar("pasajero");
    await completarPasajero(usuario, google);
    await usuario.click(screen.getByRole("button", { name: "Guardar perfil" }));

    await waitFor(() => {
      expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    });
    expect(screen.getByText("Ese email ya fue registrado en esta instalación.")).toBeInTheDocument();

    // El error de la vuelta se ve al abrir esa pestaña.
    await usuario.click(screen.getByRole("tab", { name: "VUELTA" }));
    expect(screen.getByText("Esa calle no tiene numeración.")).toBeInTheDocument();
  });

  test("un error sobre un campo que la pantalla no conoce sube como error general", async () => {
    const usuario = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({
        errores: [{ campo: "algo_inesperado", mensaje: "Problema no previsto." }],
      }),
    });

    montar("pasajero");
    await completarPasajero(usuario, google);
    await usuario.click(screen.getByRole("button", { name: "Guardar perfil" }));

    expect(await screen.findByText("Problema no previsto.")).toBeInTheDocument();
  });

  test("no se envía nada al servidor si falta una dirección", async () => {
    const usuario = userEvent.setup();
    const peticion = vi.spyOn(globalThis, "fetch");

    montar("pasajero");
    await usuario.type(screen.getByLabelText("Email"), "luis@tellevoapp.cl");
    await usuario.type(screen.getByLabelText("Nombre"), "Luis");
    await usuario.type(screen.getByLabelText("Apellido"), "Soto");
    await usuario.type(screen.getByLabelText("Celular"), "912345678");

    await usuario.click(screen.getByRole("button", { name: "Guardar perfil" }));

    expect(peticion).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Dirección de origen")).toHaveAttribute("aria-invalid", "true");
  });

  test("un alta exitosa abre el modal de confirmación en los dos formularios", async () => {
    for (const tipo of ["conductor", "pasajero"]) {
      const usuario = userEvent.setup();
      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        status: 201,
        json: async () => ({ uuid: "abc", advertencias: [] }),
      });

      montar(tipo);
      if (tipo === "conductor") await completarConductor(usuario, google);
      else await completarPasajero(usuario, google);
      await usuario.click(screen.getByRole("button", { name: "Guardar perfil" }));

      const modal = await screen.findByRole("dialog");
      expect(modal).toHaveTextContent("Perfil guardado");
      expect(modal).toHaveTextContent(tipo);
      expect(modal).toHaveAttribute("aria-modal", "true");

      document.body.innerHTML = "";
      vi.restoreAllMocks();
    }
  });

  test("el modal muestra las advertencias que vinieron con el guardado", async () => {
    const usuario = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        uuid: "abc",
        advertencias: ["Ese RUT ya fue capturado en esta instalación."],
      }),
    });

    montar("pasajero");
    await completarPasajero(usuario, google);
    await usuario.click(screen.getByRole("button", { name: "Guardar perfil" }));

    const modal = await screen.findByRole("dialog");
    expect(modal).toHaveTextContent("Ese RUT ya fue capturado en esta instalación.");
  });

  test("el foco queda en el botón del modal, para cerrarlo con Enter", async () => {
    const usuario = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ uuid: "abc", advertencias: [] }),
    });

    montar("pasajero");
    await completarPasajero(usuario, google);
    await usuario.click(screen.getByRole("button", { name: "Guardar perfil" }));

    await screen.findByRole("dialog");
    expect(screen.getByRole("button", { name: "Capturar otro" })).toHaveFocus();
  });

  test("al cerrar el modal, el formulario queda limpio y listo para el siguiente", async () => {
    const usuario = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ uuid: "abc", advertencias: [] }),
    });

    montar("pasajero");
    await completarPasajero(usuario, google);
    await usuario.click(screen.getByRole("button", { name: "Guardar perfil" }));

    await screen.findByRole("dialog");
    await usuario.click(screen.getByRole("button", { name: "Capturar otro" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveValue("");
    expect(screen.getByLabelText("Dirección de origen")).toHaveValue("");
    // La empresa sigue puesta: la persona siguiente es de la misma.
    expect(screen.getByLabelText("Empresa")).toHaveValue("82");
  });

  test("Escape cierra el modal", async () => {
    const usuario = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ uuid: "abc", advertencias: [] }),
    });

    montar("pasajero");
    await completarPasajero(usuario, google);
    await usuario.click(screen.getByRole("button", { name: "Guardar perfil" }));

    await screen.findByRole("dialog");
    await usuario.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("un clic dentro del cuadro no cierra el modal", async () => {
    const usuario = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ uuid: "abc", advertencias: [] }),
    });

    montar("pasajero");
    await completarPasajero(usuario, google);
    await usuario.click(screen.getByRole("button", { name: "Guardar perfil" }));

    const modal = await screen.findByRole("dialog");
    await usuario.click(screen.getByText("Perfil guardado"));

    expect(modal).toBeInTheDocument();
  });

  test("mientras no se guarde nada, no hay modal", () => {
    montar("conductor");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

async function completarPasajero(usuario, google) {
  await usuario.type(screen.getByLabelText("Email"), "luis@tellevoapp.cl");
  await usuario.type(screen.getByLabelText("Nombre"), "Luis");
  await usuario.type(screen.getByLabelText("Apellido"), "Soto");
  await usuario.type(screen.getByLabelText("Celular"), "912345678");

  await waitFor(() => expect(google.instancias.length).toBeGreaterThanOrEqual(2));
  google.elegirEn("ida-origen", lugarFalso("Casa 100"));
  google.elegirEn("ida-destino", lugarFalso("Oficina 200"));

  await usuario.click(screen.getByRole("tab", { name: "VUELTA" }));
  await usuario.click(screen.getByRole("tab", { name: "IDA" }));
}

async function completarConductor(usuario, google) {
  await usuario.type(screen.getByLabelText("Email"), "ana@tellevoapp.cl");
  await usuario.type(screen.getByLabelText("Nombre"), "Ana");
  await usuario.type(screen.getByLabelText("Apellido"), "Pérez");
  await usuario.type(screen.getByLabelText("Celular"), "912345678");
  await usuario.type(screen.getByLabelText("RUT"), "12345678-9");
  await usuario.selectOptions(screen.getByLabelText("Banco"), "7");
  await usuario.selectOptions(screen.getByLabelText("Tipo de cuenta"), "1");
  await usuario.type(screen.getByLabelText("Número de cuenta"), "00012345");

  await waitFor(() => expect(google.instancias.length).toBeGreaterThanOrEqual(2));
  google.elegirEn("ida-origen", lugarFalso("Casa 100"));
  google.elegirEn("ida-destino", lugarFalso("Oficina 200"));

  await usuario.click(screen.getByRole("tab", { name: "VUELTA" }));
  await usuario.click(screen.getByRole("tab", { name: "IDA" }));
}
