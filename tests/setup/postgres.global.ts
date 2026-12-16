import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from "@testcontainers/postgresql";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

// Um PostgreSQL real e descartável por execução da suíte de integração.
// POSTGRES_TEST_IMAGE troca o registro (o CI usa o espelho da AWS).
export default async function setup(project: TestProject) {
  const container: StartedPostgreSqlContainer = await new PostgreSqlContainer(
    process.env.POSTGRES_TEST_IMAGE ?? "postgres:18-alpine",
  ).start();
  project.provide("databaseUrl", container.getConnectionUri());
  return async () => {
    await container.stop();
  };
}
