# Construction Solver V1

Construction Solver V1 is mandatory at plain-stock feasibility and as a final gate for new assets within its supported rigid panel-tree envelope. The [machine-readable handoff](handoffs/CONSTRUCTION_SOLVER.json) has the inputs, expected outcomes and commands for a fresh Sol Low session. The [mechanism catalog](handoffs/MECHANISMS.json) supplies the search rules, stock gauge, validation density and candidate budget.

## CLI

Run from `production/projects/Papercraft` with Node.js supporting `node:module#registerHooks` (verified with v26.13.1).

```powershell
node studio/construction-solver.mjs case hayrick
node studio/construction-solver.mjs case covered_well
node studio/construction-solver.mjs case bake_oven
node studio/construction-solver.mjs solve prototype.plain.json --constraints constraints.json --report new-solver-report.json
node studio/construction-solver.mjs gate final-geometry.fold.json --constraints constraints.json
node --test studio/construction-solver.test.mjs
```

`case` uses the saved plain-stock input and its frozen constraint file entry. `solve` proposes repairs and returns the first passing descriptor in `selected.descriptor`. `gate` checks the supplied descriptor as authored. Reports go to stdout or a new file via `--report`. The process exits with 0 for `passed_sampled`, 2 for a geometry block, or 1 for invalid input, unsupported geometry or I/O errors. An exit of 2 leaves `selected` empty and preserves the baseline conflicts, candidate results and alternatives. The CLI has no catalog writes.

Apply artwork to the selected geometry after feasibility review. Run `gate` with the same constraints on the resulting descriptor before it enters the Studio picker. Keep the existing Studio sequence, placement, visual and release checks. Record any new mechanism or constraint changes in the asset handoff.

## Input and constraints

Use the existing explicit `panels` descriptor with one fixed root, parents before children, simple planar outlines, nonzero crease spans, normalized explicit beats and `fixed_stock: true` at .020. `open` is required. Closed shells retain the engine's opposite-edge topology check. A constraints JSON object accepts these optional keys.

| Key | Meaning |
| --- | --- |
| `locked_joints` | Panel IDs whose axes and parents may never be changed. Preserve authored beats and signed angles for inside-stock repairs. |
| `layout_parents` | Explicitly authorized replacement parents by leaf ID, for example `{"leaf":["wall"]}`. Omission locks the tree. Authorize only arcs consistent with the brief. The new edge must be a complete shared perimeter edge and the new parent's ancestor beats must finish before the leaf moves. |
| `seats` | Assembled mating segments such as `[{"panels":["wall","leaf"],"edge":[[0,0,0],[0,1,0]]}]`. Both finite solids must cover the whole segment. Record mandatory seats from the design, including seats outside the hinge graph. |
| `terrain_half_extents` | Optional `[halfX,halfZ]` for flat terrain centred at the origin. The default models an unbounded Y=0 plane. Use Studio for the actual platform and placement. |

## Checks and selection

- The joint calculation offsets both exterior planes inward by the physical gauge and intersects the resulting mating planes. A candidate retains the authored span, signed arc and beat. Each hinge and declared seat is clipped against the same finite triangulated stock solids used by the folded-panel engine. Full segment coverage is required. A continuous chain of covered hinges transfers geometric support to the fixed base.
- The solver tests every extruded vertex against terrain at each pose and records the lowest point, the packed and assembled contact vertices and the swept bounds. The root must have an actual contact that passes Studio's support checker. An assembled penetration remains fixed under both V1 repair rules, so the solver reports the required vertical relief and rules those repairs out.
- Packed panels must be horizontal. The report lists each stock envelope, projected face overlap area and XZ bounds, and the stock intersections reported by the existing prism validator. Projected overlaps alone may represent separated layers or an allowed local seam. A stock intersection beyond the existing seam allowance blocks the net.
- A flat conflict can trigger inside-stock offsets and explicitly authorized shared-edge reparenting. A sweep collision, unsupported hinge axis or ground dip can trigger inside-stock offsets on affected joints and their moving ancestors. The search tries individual offsets, an all-eligible-offset combination and authorized individual leaf reparentings. It ranks by fewer changed joints, then by preserving the tree, then by catalog and input order. The catalog caps the search at 12 candidates. Each candidate must pass the same endpoint, joint, seat, ground, flat and trajectory checks. An endpoint failure rejects a candidate before sampling its sweep.
- Assembly and disassembly traverse the same deterministic pose curve in opposite order. The solver evaluates both endpoints, every exact beat boundary and 450 intervals per phase in each direction. The issue report identifies observed progress windows, involved panels and ground witnesses. A sampled pass still requires targeted refinement or a separation argument where clearance is narrow. Visual review remains required for exposed seams, contact appearance and the intended movement.

V1 supports up to 32 panels with up to 64 vertices each. Per-component gauges, bonded laminates, indexed rotation, hold-motion validation, flexure, terrain relief, cutout/base generation and arbitrary topology search are outside the solver's envelope. Use their existing mechanism-specific probes where available. The chapel bell descriptor passes only the fold portion in V1 and requires its separate indexed hold probe. Ground and seat checks establish geometric contact. They do not model loads, crease durability or tipping. The search does not shrink stock, move assembled polygons, add spacing or rewrite beats. A blocked search reports the tested envelope and approval-dependent alternatives.

## Verified engineering cases

| Case | Result |
| --- | --- |
| Tied hayrick | In the original trial the assembled `sun1` and `shade1` toes require about .003476 and .005551 units of vertical relief respectively. Both intrusions remain under any V1 crease or layout edit. The approved ridge seat stays in the test. The released geometry uses vertical toes from Y=0 to .035, matching end cuts and a narrowed base. The final gate and targeted sweep are linked from the mechanism catalog. |
| Balance well | `endR` crosses the post over X=.39–.52, Z=−.10–.10 in the packed net. The base also intersects both ends and the post. Six allowed crease edits or combinations failed at the original endpoints. The report includes the original curb/base lift collisions and keeps the required corner and sweep seats. The released version has a cut-back base with a post tongue and an inward-packed right curb, raised first about X=.27, Y=.020. The final gate retains the corner and sweep seats. |
| Communal bake oven | Solving the original trial reproduced the verified `vault6`–`vault7` inside-stock crease within 1e-12. Its candidate passed 7,202 pose checks. The completed descriptor passed the solver gate and existing Studio QA. |
| Shared-edge regression fixture | An explicitly authorized leaf moved to a full shared edge, removing the packed-stock collision with all assembled polygons and beats preserved. The replacement passed the assembly and disassembly sweep. |

The 15-entry legacy gallery reproduced the saved Batch 03 report byte for byte. All 24 folded-stock descriptors and modules in the Batch 02 archive matched their workspace copies byte for byte. Hedge stile, Market awning, Reeve gate and the completed oven reproduced their saved WebGL and five-frame repeat-seek results. The oven's existing MP4 SHA-256 matched the approved handoff.
