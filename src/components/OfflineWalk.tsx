"use client";

import { useEffect, useState } from "react";
import { readPack, type Pack } from "@/lib/offline";
import { WalkForm } from "./WalkForm";

/** The screen shown with no signal: pick an aisle and walk it. */
export function OfflineWalk() {
  const [pack, setPack] = useState<Pack | null>(null);
  const [aisleId, setAisleId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const saved = readPack();
    // If a walk page could not load, open that aisle.
    const from = new URLSearchParams(location.search).get("from")?.match(/^\/walk\/([0-9a-f-]{36})$/)?.[1];
    const start = saved?.aisles.find((a) => a.id === from);
    /* eslint-disable react-hooks/set-state-in-effect -- read once, after the server render */
    setPack(saved);
    setAisleId(start?.id ?? "");
    setDepartmentId(start?.departmentId ?? saved?.departments[0]?.id ?? "");
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  if (!ready) return null;
  const aisle = pack?.aisles.find((a) => a.id === aisleId);

  return (
    <main className="page">
      <header className="band">
        <div>
          <h1>{aisle ? `Aisle ${aisle.label} walk` : "No signal"}</h1>
          <p className="muted">You can walk aisles here. The map, bay view and other screens need signal.</p>
        </div>
      </header>
      {/* A full load, so the app is fetched fresh once there is signal. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/" className="btn-light">Try the app again</a>
      {!pack && <p className="card">Nothing is saved on this tablet yet. Open the app once with signal.</p>}
      {pack && !aisle && (
        <>
          {pack.departments.length > 1 && (
            <div className="grid grid-cols-2 gap-1">
              {pack.departments.map((d) => (
                <button key={d.id} type="button" aria-pressed={d.id === departmentId} onClick={() => setDepartmentId(d.id)}
                  className={`chip ${d.id === departmentId ? "!border-brand !bg-brand text-white" : ""}`}>
                  {d.number} {d.name}
                </button>
              ))}
            </div>
          )}
          <h2>Which aisle?</h2>
          <div className="grid grid-cols-4 gap-2">
            {pack.aisles.filter((a) => a.departmentId === departmentId).map((a) => (
              <button key={a.id} type="button" className="btn !min-h-16 text-xl" onClick={() => setAisleId(a.id)}>{a.label}</button>
            ))}
          </div>
        </>
      )}
      {aisle && (
        <>
          <button type="button" className="btn-light" onClick={() => setAisleId("")}>Pick another aisle</button>
          <WalkForm key={aisle.id} aisle={aisle} checks={aisle.checks} />
        </>
      )}
    </main>
  );
}
