import type { MixedList } from "typeorm";

// Registre aqui cada migração gerada, em ordem cronológica.
// A lista explícita funciona igual no Next.js, no worker, na CLI e nos testes.
export const migrations: MixedList<string | (new () => unknown)> = [];
