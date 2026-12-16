import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * Inventário das Server Actions (sprint 2, S2): toda função exportada de um
 * arquivo "use server" é um endpoint público (POST com o id da action), mesmo
 * que nenhuma tela a use. Cada uma precisa ler a sessão (`getCurrentUser`),
 * direto ou por uma função local que chama, ou estar na lista de públicas
 * abaixo, com o motivo. O papel e a posse do recurso são conferidos depois
 * pelo caso de uso (`authorize`), com teste no módulo.
 */
const PUBLIC_ACTIONS: Record<string, string> = {
  signUpAction: "cadastro: ainda não há sessão",
  signInAction: "login: ainda não há sessão",
  magicLinkAction: "pedido de link mágico: ainda não há sessão",
  verifyCodeAction: "código do 2FA no login: a sessão só nasce depois",
  signOutAction: "sair: sem sessão não faz nada",
  requestPasswordResetAction: "esqueci a senha: quem pede não tem sessão",
  resetPasswordAction: "senha nova: autorizada pelo token do e-mail",
  addToCartAction: "carrinho anônimo (cookie ps_cart)",
  updateCartItemAction: "carrinho anônimo (cookie ps_cart)",
  couponAction: "carrinho anônimo (cookie ps_cart)",
  postalCodeAction: "carrinho anônimo (cookie ps_cart)",
  selectShippingAction: "carrinho anônimo (cookie ps_cart)",
  estimateShippingAction:
    "cotação de frete na página do produto, com rate limit",
  miniCartAction: "carrinho anônimo (cookie ps_cart)",
  updateMiniCartAction: "carrinho anônimo (cookie ps_cart)",
  checkoutPostalCodeAction: "CEP do carrinho no checkout (cookie ps_cart)",
};

/** Chamadas que leem a sessão. */
const SESSION_CALLS = new Set(["getCurrentUser"]);

type Action = { file: string; name: string; readsSession: boolean };

function serverActionFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((file) => !/\.test\.tsx?$/.test(file))
    .filter((file) =>
      /^\s*["']use server["']/.test(readFileSync(file, "utf8")),
    );
}

function calledNames(node: ts.Node): Set<string> {
  const names = new Set<string>();
  const visit = (child: ts.Node) => {
    if (ts.isCallExpression(child) && ts.isIdentifier(child.expression)) {
      names.add(child.expression.text);
    }
    // Passada como argumento (ex.: run(currentAdmin, …))
    if (ts.isIdentifier(child)) names.add(child.text);
    ts.forEachChild(child, visit);
  };
  visit(node);
  return names;
}

function inventory(file: string): Action[] {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const locals = new Map<string, ts.Node>();
  const exported: string[] = [];
  for (const statement of source.statements) {
    const isExported = ts
      .getModifiers(statement as ts.HasModifiers)
      ?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    if (ts.isFunctionDeclaration(statement) && statement.name) {
      locals.set(statement.name.text, statement);
      if (isExported) exported.push(statement.name.text);
    }
    if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (!ts.isIdentifier(declaration.name) || !declaration.initializer) {
          continue;
        }
        locals.set(declaration.name.text, declaration.initializer);
        if (isExported) exported.push(declaration.name.text);
      }
    }
  }

  const reads = (name: string, seen = new Set<string>()): boolean => {
    if (seen.has(name)) return false;
    seen.add(name);
    const node = locals.get(name);
    if (!node) return false;
    for (const called of calledNames(node)) {
      if (SESSION_CALLS.has(called)) return true;
      if (called !== name && reads(called, seen)) return true;
    }
    return false;
  };

  return exported.map((name) => ({ file, name, readsSession: reads(name) }));
}

const actions = ["app", "src"].flatMap(serverActionFiles).flatMap(inventory);

describe("inventário das Server Actions", () => {
  it("encontra as actions do projeto", () => {
    expect(actions.length).toBeGreaterThan(40);
  });

  it("toda action lê a sessão ou é pública com motivo", () => {
    const unguarded = actions
      .filter((action) => !action.readsSession && !PUBLIC_ACTIONS[action.name])
      .map((action) => `${action.file}: ${action.name}`);
    expect(unguarded).toEqual([]);
  });

  it("a lista de públicas não guarda nome que não existe mais", () => {
    const names = new Set(actions.map((action) => action.name));
    const stale = Object.keys(PUBLIC_ACTIONS).filter(
      (name) => !names.has(name),
    );
    expect(stale).toEqual([]);
  });
});
