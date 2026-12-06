import { AreaHeader } from "../_components/area-header";
import { guardArea } from "../_lib/guard";

export default async function CreatorLayout({
  children,
}: LayoutProps<"/creatorzone">) {
  const user = await guardArea("creatorzone", "/creatorzone");
  return (
    <>
      <AreaHeader user={user} area="creatorzone" />
      <main className="area-main">{children}</main>
    </>
  );
}
