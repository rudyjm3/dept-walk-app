import { redirect } from "next/navigation";
import { Back } from "@/components/Back";
import { DoneList } from "@/components/DoneList";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { Notice } from "@/components/Notice";
import { OpenList } from "@/components/OpenList";
import { getDepartments } from "@/lib/department";
import { loadDoneItems, loadOpenItems } from "@/lib/open-items";
import { requireUser } from "@/lib/supabase/server";

export default async function OpenItems({ searchParams }: PageProps<"/open">) {
  const supabase = await requireUser();
  const { list, current } = await getDepartments(supabase);
  if (!current) redirect("/setup");
  const items = await loadOpenItems(supabase, { department: current.id });
  const done = await loadDoneItems(supabase, { department: current.id });
  const { error } = await searchParams;
  return (
    <main className="page">
      <Back label="Dashboard" />
      <h1>Open items</h1>
      <DepartmentSwitcher list={list} currentId={current.id} back="/open" />
      <Notice error={error} />
      <section className="card">
        {items.length ? <OpenList items={items} back="/open" /> : <p className="muted">Nothing open.</p>}
      </section>
      <DoneList done={done} back="/open" />
    </main>
  );
}
