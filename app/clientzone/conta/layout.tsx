import { guardArea } from "../../_lib/guard";

// O cabeçalho vem do layout da loja (/clientzone); aqui só a exigência de sessão.
export default async function AccountLayout({
  children,
}: LayoutProps<"/clientzone/conta">) {
  await guardArea("conta", "/clientzone/conta");
  return children;
}
