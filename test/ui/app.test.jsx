import { describe, test, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import App from "../../src/App.jsx";
import ListadoPerfiles from "../../src/componentes/ListadoPerfiles.jsx";
import { reiniciarCargaGoogleMaps } from "../../src/lib/google-maps.js";
import { instalarGoogleFalso, desinstalarGoogleFalso } from "./doble-de-google.js";

const CATALOGOS = {
  bancos: [{ id: 1, nombre_corto: "ESTADO", nombre_largo: "Estado" }],
  tiposCuenta: [{ id: 3, nombre: "Cuenta Rut", descripcion: "Cuenta Rut" }],
  empresas: [
    { id: 1, nombre: "Te Llevo", dominio: "@tellevoapp.cl" },
    { id: 82, nombre: "Universidad San Sebastian", dominio: "@uss.cl" },
  ],
  snapshot: { origen: "asus", fecha: "2026-09-13" },
};

const PERFILES = [
  {
    captura_uuid: "u1",
    captura_tipo_perfil: "conductor",
    captura_fecha: "2026-09-13T10:30:00.000Z",
    name: "Ana",
    lastname: "Pérez",
    email: "ana@tellevoapp.cl",
  },
  {
    captura_uuid: "u2",
    captura_tipo_perfil: "pasajero",
    captura_fecha: "2026-09-13T11:00:00.000Z",
    name: "Luis",
    lastname: "Soto",
    email: "luis@tellevoapp.cl",
  },
];

const DETALLE = {
  perfil: { ...PERFILES[0], celular: 56912345678 },
  tramos: [
    { sentido: "IDA", origen: "Casa 100", destino: "Oficina 200" },
    { sentido: "VUELTA", origen: "Oficina 200", destino: "Casa 100" },
  ],
};

/** Responde según la ruta pedida, como lo haría el backend local. */
function servirApi({ claveGoogleMaps = "clave", perfiles = PERFILES } = {}) {
  vi.spyOn(globalThis, "fetch").mockImplementation((ruta) => {
    const cuerpo = ruta.startsWith("/api/catalogos")
      ? CATALOGOS
      : ruta.startsWith("/api/configuracion")
        ? { instalacion: "notebook-terreno", claveGoogleMaps, empresaPorDefecto: 82 }
        : ruta === "/api/perfiles"
          ? { perfiles }
          : DETALLE;

    return Promise.resolve({ ok: true, status: 200, json: async () => cuerpo });
  });
}

describe("Pantalla de inicio", () => {
  beforeEach(() => {
    reiniciarCargaGoogleMaps();
    instalarGoogleFalso();
  });

  afterEach(() => {
    desinstalarGoogleFalso();
    reiniciarCargaGoogleMaps();
  });

  test("muestra la instalación y la fecha del snapshot de catálogos", async () => {
    servirApi();
    render(<App />);

    expect(await screen.findByText("notebook-terreno")).toBeInTheDocument();
    expect(screen.getByText("2026-09-13")).toBeInTheDocument();
  });

  test("los dos formularios y el listado son alcanzables", async () => {
    const usuario = userEvent.setup();
    servirApi();
    render(<App />);

    await usuario.click(await screen.findByRole("button", { name: "Capturar conductor" }));
    expect(screen.getByRole("heading", { name: "Perfil de conductor" })).toBeInTheDocument();
    // La empresa por defecto llega desde la configuración del servidor.
    expect(screen.getByLabelText("Empresa")).toHaveValue("82");

    await usuario.click(screen.getByRole("button", { name: "← Volver" }));
    await usuario.click(screen.getByRole("button", { name: "Capturar pasajero" }));
    expect(screen.getByRole("heading", { name: "Perfil de pasajero" })).toBeInTheDocument();

    await usuario.click(screen.getByRole("button", { name: "← Volver" }));
    await usuario.click(screen.getByRole("button", { name: "Ver capturados" }));
    expect(await screen.findByRole("heading", { name: "Perfiles capturados" })).toBeInTheDocument();
  });

  test("sin clave de Google Maps lo advierte en pantalla", async () => {
    servirApi({ claveGoogleMaps: null });
    render(<App />);

    expect(await screen.findByRole("alert")).toHaveTextContent(/No hay clave de Google Maps/i);
  });
});

describe("Listado de perfiles capturados", () => {
  test("muestra el tipo de perfil de cada registro", async () => {
    servirApi();
    render(<ListadoPerfiles alVolver={vi.fn()} />);

    expect(await screen.findByText("conductor")).toBeInTheDocument();
    expect(screen.getByText("pasajero")).toBeInTheDocument();
    expect(screen.getByText("ana@tellevoapp.cl")).toBeInTheDocument();
    expect(screen.getByText("Ana Pérez")).toBeInTheDocument();
  });

  test("el detalle muestra los dos sentidos con sus direcciones", async () => {
    const usuario = userEvent.setup();
    servirApi();
    render(<ListadoPerfiles alVolver={vi.fn()} />);

    await usuario.click(await screen.findByText("Ana Pérez"));

    await waitFor(() => expect(screen.getByText("IDA")).toBeInTheDocument());
    expect(screen.getByText("VUELTA")).toBeInTheDocument();

    // Cada dirección aparece dos veces y es lo correcto: la vuelta es la ida
    // invertida, así que el origen de una es el destino de la otra.
    expect(screen.getAllByText(/Casa 100/)).toHaveLength(2);
    expect(screen.getAllByText(/Oficina 200/)).toHaveLength(2);
  });

  test("sin capturas lo dice, en vez de mostrar una lista vacía", async () => {
    servirApi({ perfiles: [] });
    render(<ListadoPerfiles alVolver={vi.fn()} />);

    expect(await screen.findByText(/Todavía no hay perfiles capturados/)).toBeInTheDocument();
  });
});
