# Papercraft Studio V1

Start with one stable asset ID in the [released catalog](../assets/folded_stock/README.md). Use the [mechanism catalog](handoffs/MECHANISMS.json) for tested construction and the [Studio guide](README.md) for daily operation. See the [V1 release record](handoffs/v1_release/RELEASE.md) and [Scene Composer handoff](handoffs/v1_release/SCENE_COMPOSER_HANDOFF.json).

| Stage | Owner | Input and exit condition |
| --- | --- | --- |
| Design | [Art Director](ART_DIRECTOR.md), Astra High | Asset brief and selected references. ImageGen supplies concepts and artistic textures. Deliver a structured design handoff and obtain explicit user design approval. |
| Feasibility | [Asset Executor](ASSET_EXECUTOR.md), Sol Low | Approved asset slice and selected mechanisms. Prototype each unverified joint with rigid, plain stock. For every supported new rigid panel tree, run [Construction Solver V1](CONSTRUCTION_SOLVER.md) with the required seats and locked joints. Save its passing geometry or measured conflicts. For geometry outside V1, use mechanism-specific checks and document coverage. |
| Engineering escalation | Sol Medium, then Sol High if needed | Send only the failing geometry, inputs, poses and evidence. Return the cause, tested fix and residual limits in the build handoff. Send changes to approved art or motion back to the Art Director and user. |
| Implementation and technical review | Asset Executor, Sol Low | Use proven code and approved art. Pass the mandatory V1 gate on the exact final descriptor with the same constraints before staging supported geometry. Bind and validate the model in Studio and render the requested preview. |
| Artistic review and release | User, then Asset Executor | User approves the rendered result. Record the approval and publish the catalog entry with its validation, settings, preview and keyframes. |

Keep design, feasibility, implementation and approval distinct in the handoffs. Each agent receives only its asset brief, the relevant role instructions and explicitly selected handoff records, references and mechanism entries. Save paths relative to the project root and include enough data for another session to resume without chat history.

New design specifications rate visual and kinematic complexity independently using the [Art Director guidance](ART_DIRECTOR.md).

## Design and engineering contract

| Class | Owner and rule |
| --- | --- |
| Mandatory artistic invariants | Art Director records the user-approved silhouette, proportions, material, artwork and intended assembly and functional behavior. Preserve these through execution. Route any change through Art Director and obtain explicit user approval. |
| Adjustable construction parameters | Asset Executor may revise winding, hidden packing layers, crease position or span, support stock and fine timing locally when the approved appearance, proportions and intended assembly behavior are preserved. Respect locked joints and required seats. Record the change and prove it on plain stock and final geometry. Escalate unresolved conflicts through the engineering stage. |
| Deterministically calculated technical parameters | Derive stock solids, mating plane intersections, hinge transforms, bounds, contact coverage and timing samples from the exact descriptor and constraints using the existing engine and validators. Recompute after a revision. |

## Catalog package

The runtime descriptor stays at `assets/folded_stock/<id>.fold.json` and uses the existing Studio loader. It binds assembled coordinates, the parent and edge graph that generates the net, stock depth, motifs and face UV artwork, normalized fold beats and optional indexed rotation. Disassembly evaluates the same pose curve in reverse. The matching build handoff record uses the same asset ID and binds dependencies, approved design and visual references, validation, settings, preserved review sheet and MP4. Keep these records and referenced files together as one catalog entity. Asset-specific render and probe scripts are dependencies only when required to reproduce the recorded result.

The Studio picker discovers descriptors on refresh. Local discovery allows review. The handoff and shared human-facing asset index record release after approval. Keep the 15-model legacy gallery as a fixed regression suite.

Record measured effort using the [production report example](handoffs/PRODUCTION_REPORT.example.json). Use null for unavailable telemetry.

See [validation and commands](VALIDATION.md) and the [Batch 02 consolidation and recovery record](handoffs/medieval_settlement_v1_batch_02/BATCH_02_CONSOLIDATION.md). The [pilot consolidation record](handoffs/medieval_settlement/V1_CONSOLIDATION.md) documents the earlier recovery point.
