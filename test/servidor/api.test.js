import test from "node:test";
import assert from "node:assert/strict";

import {
  baseDePrueba, RAIZ, perfilConductor, perfilPasajero, tramosValidos, direccion,
} from "./ayudas.js";
import { crearAplicacion } from "../../server/app.js";
import { obtenerCatalogos } from "../../server/bd/catalogos.js";

/** Levanta la app en un puerto efímero y devuelve un cliente y el cierre. */
async function servidorDePrueba(bd) {
  const aplicacion = crearAplicacion({
    bd,
    configuracion: {
      raiz: RAIZ,
      instalacion: "prueba",
      claveGoogleMaps: "clave-de-prueba",
    },
  });

  const servidor = await new Promise((resolver) => {
    const s = aplicacion.listen(0, "127.0.0.1", () => resolver(s));
  });

  const base = `http://127.0.0.1:${servidor.address().port}`;

  const pedir = async (ruta, opciones) => {
    const respuesta = await fetch(`${base}${ruta}`, opciones);
    return { estado: respuesta.status, cuerpo: await respuesta.json() };
  };

  const post = (ruta, cuerpo) =>
    pedir(ruta, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo),
    });

  return {
    pedir,
    post,
    cerrar: () => new Promise((r) => servidor.close(r)),
  };
}

test("los catálogos vienen con la fecha y el origen del snapshot", async () => {
  const bd = baseDePrueba();
  const s = await servidorDePrueba(bd);

  const { estado, cuerpo } = await s.pedir("/api/catalogos");
  assert.equal(estado, 200);
  assert.equal(cuerpo.bancos.length, 40);
  assert.equal(cuerpo.tiposCuenta.length, 3);
  assert.ok(cuerpo.empresas.length > 0);
  assert.match(cuerpo.snapshot.fecha, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(cuerpo.snapshot.origen, /asus/);

  await s.cerrar();
});

test("alta de conductor: se guarda con los valores que exige la spec", async () => {
  const bd = baseDePrueba();
  const s = await servidorDePrueba(bd);

  const { estado, cuerpo } = await s.post("/api/perfiles", {
    tipoPerfil: "conductor",
    perfil: perfilConductor(),
    tramos: tramosValidos(),
  });

  assert.equal(estado, 201);
  assert.ok(cuerpo.uuid);

  const fila = bd
    .prepare("SELECT * FROM usuario_empresa_capturado WHERE captura_uuid = ?")
    .get(cuerpo.uuid);

  assert.equal(fila.name, "Ana");
  assert.equal(fila.lastname, "Pérez");
  assert.equal(fila.celular, 56912345678, "el prefijo país va pegado al número");
  assert.equal(fila.codigo_pais, "CL");
  assert.equal(fila.es_vigente, 1);
  assert.equal(fila.rut, "12345678-9");
  assert.equal(fila.banco_id, 2);
  assert.equal(fila.numero_cuenta, "00012345");
  assert.equal(fila.captura_tipo_perfil, "conductor");
  assert.equal(fila.captura_instalacion, "prueba");
  assert.ok(fila.fecha_creacion.endsWith("Z"));

  const tramos = bd
    .prepare("SELECT * FROM ruta_capturada WHERE captura_perfil_uuid = ? ORDER BY captura_tipo_viaje")
    .all(cuerpo.uuid);

  assert.equal(tramos.length, 2);
  assert.deepEqual(tramos.map((t) => t.captura_tipo_viaje), ["IDA", "VUELTA"]);
  assert.equal(tramos[0].txt_origen, "Avenida Siempre Viva 742, Santiago");

  // La coordenada queda como TEXTO, con la cadena exacta que entregó Google.
  assert.equal(tramos[0].destino_latitud, "-33.44");
  assert.equal(typeof tramos[0].destino_latitud, "string");
  assert.equal(tramos[0].captura_origen_direccion_exacta, "Avenida Siempre Viva 742, Santiago");

  await s.cerrar();
});

test("alta de pasajero: sin datos bancarios y en la tabla de preferencias", async () => {
  const bd = baseDePrueba();
  const s = await servidorDePrueba(bd);

  const { estado, cuerpo } = await s.post("/api/perfiles", {
    tipoPerfil: "pasajero",
    perfil: perfilPasajero(),
    tramos: tramosValidos(),
  });

  assert.equal(estado, 201);

  const fila = bd
    .prepare("SELECT * FROM usuario_empresa_capturado WHERE captura_uuid = ?")
    .get(cuerpo.uuid);

  assert.equal(fila.rut, null);
  assert.equal(fila.banco_id, null);
  assert.equal(fila.numero_cuenta, null);
  assert.equal(fila.tipo, null);
  assert.equal(fila.captura_tipo_perfil, "pasajero");

  const tramos = bd
    .prepare("SELECT * FROM preferencia_persona_capturada WHERE captura_perfil_uuid = ?")
    .all(cuerpo.uuid);

  assert.equal(tramos.length, 2);
  // El destino del pasajero vive en las columnas de "trabajo".
  assert.equal(tramos[0].latitud_trabajo, "-33.44");
  assert.equal(tramos[0].captura_destino_direccion_exacta, "Moneda 1025, Santiago");
  assert.equal(
    bd.prepare("SELECT COUNT(*) AS n FROM ruta_capturada").get().n,
    0,
    "un pasajero no escribe en la tabla de rutas",
  );

  await s.cerrar();
});

test("un conductor sin datos bancarios se guarda con NULLs, no con ceros ni vacíos", async () => {
  const bd = baseDePrueba();
  const s = await servidorDePrueba(bd);

  const { estado, cuerpo } = await s.post("/api/perfiles", {
    tipoPerfil: "conductor",
    perfil: perfilConductor({ rut: "", banco_id: "", tipo_cuenta: "", numero_cuenta: "" }),
    tramos: tramosValidos(),
  });

  assert.equal(estado, 201, `falló: ${JSON.stringify(cuerpo)}`);

  const fila = bd
    .prepare("SELECT rut, banco_id, numero_cuenta, tipo FROM usuario_empresa_capturado WHERE captura_uuid = ?")
    .get(cuerpo.uuid);

  assert.equal(fila.rut, null);
  assert.equal(fila.banco_id, null);
  assert.equal(fila.numero_cuenta, null);
  assert.equal(fila.tipo, null);

  await s.cerrar();
});

test("un conductor con el bloque bancario a medias guarda lo que vino", async () => {
  const bd = baseDePrueba();
  const s = await servidorDePrueba(bd);

  const { estado, cuerpo } = await s.post("/api/perfiles", {
    tipoPerfil: "conductor",
    perfil: perfilConductor({ rut: "12345678-9", banco_id: "", tipo_cuenta: "", numero_cuenta: "" }),
    tramos: tramosValidos(),
  });

  assert.equal(estado, 201);

  const fila = bd
    .prepare("SELECT rut, banco_id, numero_cuenta, tipo FROM usuario_empresa_capturado WHERE captura_uuid = ?")
    .get(cuerpo.uuid);

  assert.equal(fila.rut, "12345678-9");
  assert.equal(fila.banco_id, null);
  assert.equal(fila.numero_cuenta, null);
  assert.equal(fila.tipo, null);

  await s.cerrar();
});

test("la regla de Cuenta RUT manda sobre lo escrito a mano", async () => {
  const bd = baseDePrueba();
  const s = await servidorDePrueba(bd);

  const { cuerpo } = await s.post("/api/perfiles", {
    tipoPerfil: "conductor",
    // Banco Estado (1) + Cuenta Rut (3), con un número tecleado que contradice.
    perfil: perfilConductor({ banco_id: 1, tipo_cuenta: 3, numero_cuenta: "99999999" }),
    tramos: tramosValidos(),
  });

  const fila = bd
    .prepare("SELECT numero_cuenta FROM usuario_empresa_capturado WHERE captura_uuid = ?")
    .get(cuerpo.uuid);

  assert.equal(fila.numero_cuenta, "12345678");

  await s.cerrar();
});

test("una solicitud sin pasar por la interfaz se rechaza campo por campo", async () => {
  const bd = baseDePrueba();
  const s = await servidorDePrueba(bd);

  const { estado, cuerpo } = await s.post("/api/perfiles", {
    tipoPerfil: "conductor",
    perfil: perfilConductor({ nombre: "", celular: "12345678" }),
    tramos: tramosValidos(),
  });

  assert.equal(estado, 422);
  assert.deepEqual(cuerpo.errores.map((e) => e.campo).sort(), ["celular", "nombre"]);
  assert.equal(bd.prepare("SELECT COUNT(*) AS n FROM usuario_empresa_capturado").get().n, 0);

  await s.cerrar();
});

test("una dirección sin numeración se rechaza aunque el resto esté bien", async () => {
  const bd = baseDePrueba();
  const s = await servidorDePrueba(bd);
  const tramos = tramosValidos();
  tramos.VUELTA.destino = direccion("Avenida Providencia, Santiago", { numeracion: false });

  const { estado, cuerpo } = await s.post("/api/perfiles", {
    tipoPerfil: "conductor",
    perfil: perfilConductor(),
    tramos,
  });

  assert.equal(estado, 422);
  assert.deepEqual(cuerpo.errores.map((e) => e.campo), ["vuelta_destino"]);
  assert.equal(bd.prepare("SELECT COUNT(*) AS n FROM ruta_capturada").get().n, 0);

  await s.cerrar();
});

test("una dirección sin coordenada se rechaza", async () => {
  const bd = baseDePrueba();
  const s = await servidorDePrueba(bd);
  const tramos = tramosValidos();
  tramos.IDA.origen = { direccion: "Texto escrito a mano" };

  const { estado, cuerpo } = await s.post("/api/perfiles", {
    tipoPerfil: "pasajero",
    perfil: perfilPasajero(),
    tramos,
  });

  assert.equal(estado, 422);
  assert.equal(cuerpo.errores[0].campo, "ida_origen");

  await s.cerrar();
});

test("un banco fuera del catálogo se rechaza", async () => {
  const bd = baseDePrueba();
  const s = await servidorDePrueba(bd);

  const { estado, cuerpo } = await s.post("/api/perfiles", {
    tipoPerfil: "conductor",
    perfil: perfilConductor({ banco_id: 9999 }),
    tramos: tramosValidos(),
  });

  assert.equal(estado, 422);
  assert.equal(cuerpo.errores[0].campo, "banco_id");
  assert.match(cuerpo.errores[0].mensaje, /no es válido/);

  await s.cerrar();
});

test("una empresa fuera del catálogo se rechaza", async () => {
  const bd = baseDePrueba();
  const s = await servidorDePrueba(bd);

  const { estado, cuerpo } = await s.post("/api/perfiles", {
    tipoPerfil: "pasajero",
    perfil: perfilPasajero({ empresa_id: 9999 }),
    tramos: tramosValidos(),
  });

  assert.equal(estado, 422);
  assert.equal(cuerpo.errores[0].campo, "empresa_id");

  await s.cerrar();
});

test("email repetido: rechaza y no persiste", async () => {
  const bd = baseDePrueba();
  const s = await servidorDePrueba(bd);

  await s.post("/api/perfiles", {
    tipoPerfil: "pasajero",
    perfil: perfilPasajero(),
    tramos: tramosValidos(),
  });

  const { estado, cuerpo } = await s.post("/api/perfiles", {
    tipoPerfil: "pasajero",
    perfil: perfilPasajero({ celular: "911111111" }),
    tramos: tramosValidos(),
  });

  assert.equal(estado, 422);
  assert.equal(cuerpo.errores[0].campo, "email");
  assert.equal(bd.prepare("SELECT COUNT(*) AS n FROM usuario_empresa_capturado").get().n, 1);

  await s.cerrar();
});

test("RUT repetido: advierte pero no bloquea", async () => {
  const bd = baseDePrueba();
  const s = await servidorDePrueba(bd);

  await s.post("/api/perfiles", {
    tipoPerfil: "conductor",
    perfil: perfilConductor(),
    tramos: tramosValidos(),
  });

  const { estado, cuerpo } = await s.post("/api/perfiles", {
    tipoPerfil: "conductor",
    perfil: perfilConductor({ email: "otra@tellevoapp.cl", celular: "922222222" }),
    tramos: tramosValidos(),
  });

  assert.equal(estado, 201, "el RUT repetido no bloquea");
  assert.equal(cuerpo.advertencias.length, 1);
  assert.match(cuerpo.advertencias[0], /RUT ya fue capturado/);
  assert.equal(bd.prepare("SELECT COUNT(*) AS n FROM usuario_empresa_capturado").get().n, 2);

  await s.cerrar();
});

test("celular repetido: rechaza y no persiste", async () => {
  const bd = baseDePrueba();
  const s = await servidorDePrueba(bd);

  await s.post("/api/perfiles", {
    tipoPerfil: "pasajero",
    perfil: perfilPasajero(),
    tramos: tramosValidos(),
  });

  const { estado, cuerpo } = await s.post("/api/perfiles", {
    tipoPerfil: "pasajero",
    perfil: perfilPasajero({ email: "otro@tellevoapp.cl" }),
    tramos: tramosValidos(),
  });

  assert.equal(estado, 422);
  assert.equal(cuerpo.errores[0].campo, "celular");
  assert.match(cuerpo.errores[0].mensaje, /ya fue registrado/);
  assert.equal(bd.prepare("SELECT COUNT(*) AS n FROM usuario_empresa_capturado").get().n, 1);

  await s.cerrar();
});

test("el celular se compara con el prefijo país incluido, que es como se guarda", async () => {
  const bd = baseDePrueba();
  const s = await servidorDePrueba(bd);

  await s.post("/api/perfiles", {
    tipoPerfil: "pasajero",
    perfil: perfilPasajero({ celular: "987654321" }),
    tramos: tramosValidos(),
  });

  const guardado = bd
    .prepare("SELECT celular FROM usuario_empresa_capturado LIMIT 1")
    .get().celular;
  assert.equal(guardado, 56987654321);

  // El mismo número escrito igual que la primera vez tiene que chocar.
  const { estado } = await s.post("/api/perfiles", {
    tipoPerfil: "conductor",
    perfil: perfilConductor({ email: "distinto@tellevoapp.cl", celular: "987654321" }),
    tramos: tramosValidos(),
  });
  assert.equal(estado, 422);

  await s.cerrar();
});

test("email y celular repetidos a la vez se reportan juntos", async () => {
  const bd = baseDePrueba();
  const s = await servidorDePrueba(bd);

  await s.post("/api/perfiles", {
    tipoPerfil: "pasajero",
    perfil: perfilPasajero(),
    tramos: tramosValidos(),
  });

  const { estado, cuerpo } = await s.post("/api/perfiles", {
    tipoPerfil: "pasajero",
    perfil: perfilPasajero(),
    tramos: tramosValidos(),
  });

  assert.equal(estado, 422);
  assert.deepEqual(cuerpo.errores.map((e) => e.campo).sort(), ["celular", "email"]);

  await s.cerrar();
});

test("un celular libre pasa aunque otros datos se parezcan", async () => {
  const bd = baseDePrueba();
  const s = await servidorDePrueba(bd);

  await s.post("/api/perfiles", {
    tipoPerfil: "pasajero",
    perfil: perfilPasajero(),
    tramos: tramosValidos(),
  });

  const { estado } = await s.post("/api/perfiles", {
    tipoPerfil: "pasajero",
    perfil: perfilPasajero({ email: "otro@tellevoapp.cl", celular: "955555555" }),
    tramos: tramosValidos(),
  });

  assert.equal(estado, 201);

  await s.cerrar();
});

test("listado y detalle: tres altas, y el detalle trae los dos sentidos", async () => {
  const bd = baseDePrueba();
  const s = await servidorDePrueba(bd);

  for (const n of [1, 2, 3]) {
    await s.post("/api/perfiles", {
      tipoPerfil: n === 3 ? "conductor" : "pasajero",
      perfil:
        n === 3
          ? perfilConductor({ email: `c${n}@tellevoapp.cl`, celular: `93333333${n}` })
          : perfilPasajero({ email: `p${n}@tellevoapp.cl`, celular: `94444444${n}` }),
      tramos: tramosValidos(),
    });
  }

  const listado = await s.pedir("/api/perfiles");
  assert.equal(listado.cuerpo.perfiles.length, 3);
  for (const perfil of listado.cuerpo.perfiles) {
    assert.ok(perfil.captura_tipo_perfil);
    assert.ok(perfil.name && perfil.email && perfil.captura_fecha);
  }

  const uuid = listado.cuerpo.perfiles[0].captura_uuid;
  const detalle = await s.pedir(`/api/perfiles/${uuid}`);
  assert.equal(detalle.estado, 200);
  assert.deepEqual(detalle.cuerpo.tramos.map((t) => t.sentido), ["IDA", "VUELTA"]);

  await s.cerrar();
});

test("un perfil que no existe da 404", async () => {
  const bd = baseDePrueba();
  const s = await servidorDePrueba(bd);

  const { estado } = await s.pedir("/api/perfiles/no-existe");
  assert.equal(estado, 404);

  await s.cerrar();
});

test("el endpoint de salud dice si hay clave de Maps configurada", async () => {
  const bd = baseDePrueba();
  const s = await servidorDePrueba(bd);

  const { estado, cuerpo } = await s.pedir("/api/salud");
  assert.equal(estado, 200);
  assert.equal(cuerpo.ok, true);
  assert.equal(cuerpo.instalacion, "prueba");
  assert.equal(cuerpo.claveMapsConfigurada, true);

  await s.cerrar();
});

test("la configuración entrega la clave de Maps a la página", async () => {
  const bd = baseDePrueba();
  const s = await servidorDePrueba(bd);

  const { cuerpo } = await s.pedir("/api/configuracion");
  assert.equal(cuerpo.claveGoogleMaps, "clave-de-prueba");
  assert.equal(cuerpo.instalacion, "prueba");

  await s.cerrar();
});

test("un tipo de perfil desconocido se rechaza", async () => {
  const bd = baseDePrueba();
  const s = await servidorDePrueba(bd);

  const { estado, cuerpo } = await s.post("/api/perfiles", {
    tipoPerfil: "administrador",
    perfil: perfilConductor(),
    tramos: tramosValidos(),
  });

  assert.equal(estado, 422);
  assert.equal(cuerpo.errores[0].campo, "tipo_perfil");

  await s.cerrar();
});

test("el detalle de un conductor trae sus tramos desde ruta_capturada", async () => {
  const bd = baseDePrueba();
  const s = await servidorDePrueba(bd);

  const { cuerpo: alta } = await s.post("/api/perfiles", {
    tipoPerfil: "conductor",
    perfil: perfilConductor(),
    tramos: tramosValidos(),
  });

  const { cuerpo } = await s.pedir(`/api/perfiles/${alta.uuid}`);
  assert.equal(cuerpo.perfil.captura_tipo_perfil, "conductor");
  assert.deepEqual(cuerpo.tramos.map((t) => t.sentido), ["IDA", "VUELTA"]);
  assert.equal(cuerpo.tramos[0].origen, "Avenida Siempre Viva 742, Santiago");

  await s.cerrar();
});

test("un cuerpo vacío no revienta el servidor", async () => {
  const bd = baseDePrueba();
  const s = await servidorDePrueba(bd);

  const { estado } = await s.post("/api/perfiles", {});
  assert.equal(estado, 422);

  await s.cerrar();
});
