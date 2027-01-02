import { redirect } from "next/navigation";
import { DoneList } from "@/components/DoneList";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { Notice } from "@/components/Notice";
import { OpenByAisle } from "@/components/OpenByAisle";
import { serverNow } from "@/lib/dates";
import { getDepartments } from "@/lib/department";
import { loadDoneItems, loadOpenItems } from "@/lib/open-items";
import { pageUser } from "@/lib/supabase/server";

export default async function OpenItems({ searchParams }: PageProps<"/open">) {
  const supabase = await pageUser();
  const { list, current } = await getDepartments(supabase);
  if (!current) redirect("/setup");
  const where = { department: current.id };
  const [items, done] = await Promise.all([loadOpenItems(supabase, where), loadDoneItems(supabase, where)]);
  const carried = items.filter((i) => i.carried).length;
  const { error } = await searchParams;
  return (
    <main className="page">
      <header className="band">
        <div>
          <h1>Open items</h1>
          <p className="muted">{items.length} open{carried ? `, ${carried} from earlier weeks` : ""}</p>
        </div>
        <DepartmentSwitcher list={list} currentId={current.id} back="/open" />
      </header>
      <Notice error={error} />
      {items.length ? <OpenByAisle items={items} loaded={serverNow()} /> : <section className="card"><p className="muted">Nothing open.</p></section>}
      <DoneList done={done} back="/open" />
    </main>
  );
}
