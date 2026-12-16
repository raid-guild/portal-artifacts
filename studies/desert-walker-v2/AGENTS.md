# Desert Walker V2

Keep the September Walker at `public/desert-walker/` as the reference. Build the study here. Read the README and [art direction](docs/art-direction.md) first.

## One feature at a time

The primary chat maintains the art direction and integrates results. Use the existing global roles in order for substantial code changes. Finish each phase before the next.

1. **planner** defines one visible outcome, file ownership, dependencies, fixture, success criteria and a failure case. Prefer a whole testable mechanism such as one leg over individual fasteners.
2. **implementer** builds it and runs build and verification. Parallelize only independent file sets with agreed interfaces. Assign one writer to a Blender scene and its exported GLB. Use separate files for experiments. Retain object names and pivots used by the solver.
3. **reviewer** reviews the completed change independently. For visible or runtime changes also dispatch **walker_visual** and **walker_performance** in parallel with the same evidence. These project roles live under the repository's .codex/agents. If unavailable in the current session, give their instructions to independent read-only reviewers.
4. The primary chat triages findings. Return failures to the owner with a camera, symptom and retest. Rerun affected checks and the full suite. Revisit the design after two unsuccessful attempts. Report residual gaps, including checks that require hardware.

## Evidence

Record the revision, tested scenario, renderer, viewport, commands, capture paths and result. Keep art targets separate from regression baselines. Inspect intentional image changes side by side before refreshing a baseline. Never adjust tolerance solely to pass a run. For movement, inspect a whole stride with stance and swing frames. For interactions, check both entering and leaving a state.

## Next work item

Study one front leg at rest, mid-lift and full extension. Keep the other three original legs as controls. The piston must stay seated at both pivots and the planted foot must stay fixed in world coordinates. Check side and three-quarter views and record the measured maximum stance drift before replicating the assembly.
