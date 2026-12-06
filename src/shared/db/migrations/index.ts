import type { MixedList } from "typeorm";
import { CreateIdentity1796586837904 } from "./1796586837904-CreateIdentity";
import { CreateOutbox1796586345152 } from "./1796586345152-CreateOutbox";
import { CreateAuditAndNotifications1796586849991 } from "./1796586849991-CreateAuditAndNotifications";
import { CreateCatalog1796591594479 } from "./1796591594479-CreateCatalog";

// Registre aqui cada migração gerada, em ordem cronológica.
// A lista explícita funciona igual no Next.js, no worker, na CLI e nos testes.
export const migrations: MixedList<string | (new () => unknown)> = [
  CreateOutbox1796586345152,
  CreateIdentity1796586837904,
  CreateAuditAndNotifications1796586849991,
  CreateCatalog1796591594479,
];
