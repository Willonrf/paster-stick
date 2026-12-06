import type { MixedList } from "typeorm";
import { CreateOutbox1796586345152 } from "./1796586345152-CreateOutbox";

// Registre aqui cada migração gerada, em ordem cronológica.
// A lista explícita funciona igual no Next.js, no worker, na CLI e nos testes.
export const migrations: MixedList<string | (new () => unknown)> = [
  CreateOutbox1796586345152,
];
