"use client";

import { useState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { moveFixture } from "@/app/bays/actions";

export type MoveAisle = { id: string; label: string; spots: { id: string; code: string }[] };

/** Choose an aisle, then a bay or end cap of the department, to move a clip strip or wing stack to. */
export function MoveFixture({ kind, id, aisles, here, side }: { kind: "strip" | "stack"; id: string; aisles: MoveAisle[]; here: string; side: "left" | "right" }) {
  const [aisle, setAisle] = useState(aisles.find((a) => a.spots.some((s) => s.id === here))?.id ?? aisles[0]?.id ?? "");
  const spots = (aisles.find((a) => a.id === aisle)?.spots ?? []).filter((s) => s.id !== here);
  return (
    <form action={moveFixture} className="card">
      <h2>Move to another bay or end cap</h2>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <div className="grid grid-cols-2 gap-2">
        <label className="field">Aisle
          <select className="input" value={aisle} onChange={(e) => setAisle(e.target.value)}>
            {aisles.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
        </label>
        <label className="field">Bay or end cap
          <select className="input" name="spot" key={aisle} required defaultValue="">
            <option value="" disabled>Choose</option>
            {spots.map((s) => <option key={s.id} value={s.id}>{s.code}</option>)}
          </select>
        </label>
      </div>
      <label className="field">{kind === "strip" ? "Post" : "Side"}
        <select className="input" name="side" defaultValue={side}>
          <option value="left">Left (standard)</option><option value="right">Right</option>
        </select>
      </label>
      <p className="muted">It keeps its details and open problems. If there is already one there, both stay and a warning shows.</p>
      <SubmitButton busy="Moving…" className="btn-light">Move</SubmitButton>
    </form>
  );
}
