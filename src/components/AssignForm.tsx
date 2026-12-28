"use client";

import { aisleName } from "@/lib/desk";
import { SubmitButton } from "@/components/SubmitButton";
import { useState } from "react";
import { assignAisle } from "@/app/setup/actions";

export function AssignForm({ associateId, aisles }: {
  associateId: string;
  aisles: { id: string; label: string; main: string | null }[];
}) {
  const [aisleId, setAisleId] = useState(aisles[0]?.id ?? "");
  const [role, setRole] = useState("main");
  const current = aisles.find((a) => a.id === aisleId);
  return (
    <form action={assignAisle} className="card"
      onSubmit={(e) => {
        if (role === "main" && current?.main && !window.confirm(`Replace ${current.main} as main for ${aisleName(current.label)}?`)) e.preventDefault();
      }}>
      <h2>Assign an aisle</h2>
      <input type="hidden" name="id" value={associateId} />
      <div className="grid grid-cols-2 gap-2">
        <label className="field">Aisle
          <select className="input" name="aisle" value={aisleId} onChange={(e) => setAisleId(e.target.value)}>
            {aisles.map((a) => <option key={a.id} value={a.id}>{aisleName(a.label).replace("Aisle ", "")}</option>)}
          </select>
        </label>
        <label className="field">As
          <select className="input" name="role" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="main">Main</option>
            <option value="support">Support</option>
          </select>
        </label>
      </div>
      {role === "main" && current?.main && <p className="muted">Current main: {current.main}</p>}
      <SubmitButton className="btn">Assign</SubmitButton>
    </form>
  );
}
