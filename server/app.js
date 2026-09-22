/**
 * Rutas HTTP y servido del bundle.
 *
 * Un solo proceso sirve la API bajo /api y los archivos estáticos del build de
 * Vite: sin CORS que configurar y sin dos puertos que explicar a quien instala.
 */
import path from "node:path";
import fs from "node:fs";
import express from "express";

import { obtenerCatalogos } from "./bd/catalogos.js";
import { listarPerfiles, obtenerPerfil } from "./bd/perfiles.js";
import { altaDePerfil } from "./alta-perfil.js";

export function crearAplicacion({ bd, configuracion }) {
  const app = express();
  app.use(express.json({ limit: "256kb" }));

  app.get("/api/salud", (_peticion, respuesta) => {
    respuesta.json({
      ok: true,
      instalacion: configuracion.instalacion,
      claveMapsConfigurada: Boolean(configuracion.claveGoogleMaps),
    });
  });

  app.get("/api/configuracion", (_peticion, respuesta) => {
    respuesta.json({
      instalacion: configuracion.instalacion,
      claveGoogleMaps: configuracion.claveGoogleMaps,
      empresaPorDefecto: configuracion.empresaPorDefecto,
    });
  });

  app.get("/api/catalogos", (_peticion, respuesta) => {
    respuesta.json(obtenerCatalogos(bd));
  });

  app.get("/api/perfiles", (_peticion, respuesta) => {
    respuesta.json({ perfiles: listarPerfiles(bd) });
  });

  app.get("/api/perfiles/:uuid", (peticion, respuesta) => {
    const detalle = obtenerPerfil(bd, peticion.params.uuid);
    if (!detalle) {
      respuesta.status(404).json({ error: "No existe ese perfil." });
      return;
    }
    respuesta.json(detalle);
  });

  app.post("/api/perfiles", (peticion, respuesta) => {
    const resultado = altaDePerfil(bd, peticion.body ?? {}, configuracion.instalacion);

    if (!resultado.ok) {
      respuesta.status(422).json({ errores: resultado.errores });
      return;
    }

    respuesta.status(201).json({
      uuid: resultado.uuid,
      advertencias: resultado.advertencias,
    });
  });

  servirBundle(app, configuracion.raiz);

  return app;
}

/**
 * Sirve el build de Vite si existe. Si no existe (todavía no se corrió
 * `npm run build`), lo dice en vez de responder un 404 sin explicación.
 */
function servirBundle(app, raiz) {
  const directorio = path.join(raiz, "dist");

  if (!fs.existsSync(directorio)) {
    app.use((_peticion, respuesta) => {
      respuesta
        .status(503)
        .type("text/plain; charset=utf-8")
        .send(
          "El bundle no está construido todavía. Corre `npm run build` " +
            "(o `npm run dev` para desarrollo).",
        );
    });
    return;
  }

  app.use(express.static(directorio));
  app.get("*", (_peticion, respuesta) => {
    respuesta.sendFile(path.join(directorio, "index.html"));
  });
}
