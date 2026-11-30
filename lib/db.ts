/**
 * La conexión a Postgres y sus migraciones.
 *
 * Cada entorno (local, pruebas, producción) tiene su propia base: lo que
 * antes separaba `FIRESTORE_COLECCION` ahora lo separa `DATABASE_URL`.
 *
 * El cliente se crea al primer uso y no al importar: así el build de Next,
 * que importa los módulos sin base de datos, no intenta conectarse.
 */

import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import postgres from 'postgres'

let cliente: postgres.Sql | null = null

export function sql(): postgres.Sql {
  if (cliente) return cliente
  const url = process.env.DATABASE_URL
  if (!url) {
    throw new Error('Falta DATABASE_URL. Los resultados se guardan en Postgres y sin esa variable no hay forma de entrar.')
  }
  cliente = postgres(url, { max: 5, onnotice: () => {} })
  return cliente
}

/** Cierra la conexión; la siguiente llamada a `sql()` abre otra con la `DATABASE_URL` de ese momento. */
export async function cerrarConexion(): Promise<void> {
  const actual = cliente
  cliente = null
  await actual?.end({ timeout: 1 })
}

/** Carpeta de las migraciones: en la imagen se copian junto al servidor standalone. */
const MIGRACIONES = join(process.cwd(), 'lib', 'migraciones')

/**
 * Aplica, en orden de nombre, los `.sql` de `lib/migraciones` que falten.
 * Cada uno en su transacción: o entra entero o no entra.
 */
export async function migrar(): Promise<void> {
  const db = sql()
  await db`create table if not exists migraciones (nombre text primary key, aplicada_en timestamptz not null default now())`
  const aplicadas = new Set((await db<{ nombre: string }[]>`select nombre from migraciones`).map((m) => m.nombre))
  const archivos = (await readdir(MIGRACIONES)).filter((f) => f.endsWith('.sql')).sort()

  for (const archivo of archivos) {
    if (aplicadas.has(archivo)) continue
    const texto = await readFile(join(MIGRACIONES, archivo), 'utf8')
    await db.begin(async (tx) => {
      await tx.unsafe(texto)
      await tx`insert into migraciones (nombre) values (${archivo})`
    })
  }
}
