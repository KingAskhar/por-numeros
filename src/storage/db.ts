import { type DBSchema, type IDBPDatabase, openDB } from 'idb';
import type { Proyecto } from '../types';

const NOMBRE_DB = 'por-numeros';
const VERSION_DB = 1;

export interface EsquemaPorNumeros extends DBSchema {
  proyectos: {
    key: string;
    value: Proyecto;
    indexes: { actualizado: number };
  };
}

let conexion: Promise<IDBPDatabase<EsquemaPorNumeros>> | null = null;

/** Abre (una sola vez) la base de datos y aplica las migraciones pendientes. */
export function abrirDb(): Promise<IDBPDatabase<EsquemaPorNumeros>> {
  conexion ??= openDB<EsquemaPorNumeros>(NOMBRE_DB, VERSION_DB, {
    upgrade(db, versionAnterior) {
      // v0 → v1: almacén de proyectos con índice por fecha de actualización.
      if (versionAnterior < 1) {
        const almacen = db.createObjectStore('proyectos', { keyPath: 'id' });
        almacen.createIndex('actualizado', 'actualizado');
      }
    },
    blocked() {
      console.warn('La base de datos está abierta en otra pestaña con una versión anterior.');
    },
  });
  return conexion;
}
