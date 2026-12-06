import { AreaHeader } from "../_components/area-header";
import { guardArea } from "../_lib/guard";

export default async function AdminLayout({ children }: LayoutProps<"/adm">) {
  const user = await guardArea("adm", "/adm");
  return (
    <>
      <AreaHeader user={user} area="adm" />
      <main className="area-main">{children}</main>
    </>
  );
}
