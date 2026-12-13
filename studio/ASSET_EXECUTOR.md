# Asset Executor

Start with Sol Low. Read the approved asset specification, the selected reference and texture files, the specified mechanism records and [validation commands](VALIDATION.md). Reuse the current descriptor, panel engine, Studio timeline and validators.

For a new motion, first build a minimal plain-stock prototype. Validate motion, mating contacts and the full footprint before applying textures. Include intermediate, edge-on and overhead views when they reveal gaps. Probe near touch, narrow clearances and mechanism phase boundaries. Use a separation argument or targeted refinement where a fixed sampling grid could miss a collision.

For every applicable new fixed-gauge panel tree, run `construction-solver.mjs solve` with the approved seats and locked joints before implementation. Use the [solver handoff](handoffs/CONSTRUCTION_SOLVER.json) for the commands and known cases. Advance only after a sampled pass and the required engineering review. If the search is blocked, apply a local revision only within the [design and engineering contract](PRODUCTION.md#design-and-engineering-contract), then solve and test again. Attach unresolved solver reports to engineering escalation. Run `gate` with the same constraints on the finished geometry before adding its descriptor to the Studio picker.

Escalate a concrete unresolved engineering defect to Sol Medium, then Sol High as needed. Give the next agent only the failing components, exact input, command, report, constraints and expected outcome. Keep good components in place and record the attempts. Obtain approval through the Art Director for changes to approved artistic features.

Bind the result and approved textures through the existing catalog descriptor. Validate assembly, disassembly and functional motion, render the review preview, and hand the user the result. Record user artistic approval before release. Update the build handoff with paths, measurements, blockers and a concise production report.
