# Folded paper library

Fifteen original version-one patterns for Three.js Papercraft scenes. Launch Papercraft Studio and open **Folded paper library**, or visit [the local preview](http://127.0.0.1:8764/folded-preview.html). **Play all** plays a complete cycle per asset. Select a model to assemble, disassemble or scrub its sequence. In the main Studio, select any **Folded paper /** entry to use the normal timeline, lighting, camera and placement controls.

| Pattern | Use in a scene | Construction |
| --- | --- | --- |
| Shipping crate | Freight, workshop | Six-panel closed box |
| Gable cottage | Village | Four walls, two roof slopes, ground panel |
| Lean-to shed | Farm, work yard | Closed sloped roof prism |
| Ridge tent | Camp | Pitched canopy, short skirts, end panels and floor |
| Market stall | Market shelter | Open-front single-sided counter and canopy |
| Postbox | Street | Closed chamfered prism |
| Straw bale | Farm | Closed eight-sided cross section |
| Sandstone block | Masonry | Closed tapered prism |
| Ice brick | Winter or cold storage | Closed irregular six-sided cross section |
| Timber beam | Construction or freight | Closed long rectangular section |
| Ledger book | Desk, archive | Closed thin rectangular section |
| Trail sign | Footpaths | Open-ended folding A-frame |
| Rain gutter | Architecture or drainage | Open channel with flared sides |
| Paper spruce | Woodland | Two staggered silhouettes on opposing base creases |
| Reed clump | Shoreline planting | Two blade silhouettes on opposing base creases |

Each `*.fold.json` is an editable pattern. Coordinates are in Studio scene units, Y up, with the ground at Y=0. Prism profiles use [Z,Y]; length runs along X. Cutout outlines use [X,Y], with the first two points specifying the mounting edge. The animator derives panel axes and signed hinge angles from the assembled edges. It uses one progress function in both directions. The Studio mount keeps the base fixed during folding. Reserve room for the entire net and its sweep, especially before adding neighboring objects.

The included procedural prints use seeded fibers at 420 texels per scene unit, with matte stock and ochre, sage, terracotta and slate pigments. Ink shares the paper mesh UVs. Thick rims and back faces are part of the same mesh. Default Studio thickness is .018 units, the preview uses .020, and the Studio caps the library at .025. Hinged models keep their ground plane fixed, so the legacy card sway control does not tilt them.

## Validation

- Validated the shipping crate first, then all 15 assets through the Studio inspector. The preview manifest enables geometryQA with two samples per 30 fps frame. Checks cover support, ground and platform bounds, hinge endpoints, and solid panel collisions through assembly, hold and reverse.
- Closed-shell topology is checked on load by pairing each assembled exterior edge with its opposite. At intended seams, collision checking permits an interface strip two stock thicknesses wide on both participating panels. Collision uses triangulated panel solids, and camera framing uses conservative panel boxes.
- Reviewed the [flat nets](review-net.jpg), [intermediate poses](review-fold.jpg) and [assembled models](review-assembled.jpg) rendered with the Studio's WebGL lights and shadows. The preview inherits the personal preset's light and speed with framing and step durations chosen for the nets.
- Browser playback checks exercised the main Studio picker and the gallery Play all, Pause, model selection, Assemble and Disassemble controls.
- No unresolved geometry or framing issues in the preview sequence. Checks apply to the sampled stock thickness and preview placements. New placements and neighboring geometry require a fresh Studio scene check.

Reproduce with `python production/projects/Papercraft/assets/folded_stock/verify.py` from the workspace. The script starts a local Studio server on port 8767 and captures three contact sheets using Playwright and Pillow.

## Released Medieval Settlement V1

All fifteen models have highest-level artistic approval. The original fifteen patterns above are the legacy regression set. The [scene interface](../../studio/SCENE_ASSET_INTERFACE.md) explains discovery, playback and geometry.

| Batch | Released descriptors | Build handoff |
| --- | --- | --- |
| 01 | [orchard_apple](orchard_apple.fold.json), [dyers_house](dyers_house.fold.json), [stream_mill](stream_mill.fold.json) | [Build handoff](../../studio/handoffs/medieval_settlement/BUILD_HANDOFF.json) |
| 02 | [hedge_stile](hedge_stile.fold.json), [market_awning](market_awning.fold.json), [reeve_gate](reeve_gate.fold.json) | [Build handoff](../../studio/handoffs/medieval_settlement_v1_batch_02/BUILD_HANDOFF.json) |
| 03 | [bake_oven](bake_oven.fold.json), [hayrick](hayrick.fold.json), [covered_well](covered_well.fold.json) | [Build handoff](../../studio/handoffs/medieval_settlement_v1_batch_03/BUILD_HANDOFF.json) |
| 04 | [alms_bench](alms_bench.fold.json), [dovecote](dovecote.fold.json), [handcart](handcart.fold.json) | [Build handoff](../../studio/handoffs/medieval_settlement_v1_batch_04/BUILD_HANDOFF.json) |
| 05 | [footbridge](footbridge.fold.json), [herb_bed](herb_bed.fold.json), [chapel_bell](chapel_bell.fold.json) | [Build handoff](../../studio/handoffs/medieval_settlement_v1_batch_05/BUILD_HANDOFF.json) |

## Released extension: Riverside Workshop

| Batch | Released descriptors | Build handoff |
| --- | --- | --- |
| 06 | [river_wash_trough](river_wash_trough.fold.json), [riverside_net_rack](riverside_net_rack.fold.json), [riverside_smokehouse](riverside_smokehouse.fold.json) | [Build handoff](../../studio/handoffs/medieval_settlement_v1_batch_06_riverside/BUILD_HANDOFF.json) |

The original Medieval Settlement V1 baseline and the legacy gallery remain fixed.


## Released extension: Yard and Paths

| Batch | Released descriptors | Build handoff |
| --- | --- | --- |
| 07 | [gravel_path_straight](gravel_path_straight.fold.json), [gravel_path_turn_90](gravel_path_turn_90.fold.json), [open_compost_bin](open_compost_bin.fold.json) | [Build handoff](../../studio/handoffs/medieval_settlement_v1_batch_07_yard/BUILD_HANDOFF.json) |


The [mitered cooper barrel](coopers_barrel.fold.json) is also released in Yard and Paths. See its [build and seam validation](../../studio/handoffs/medieval_settlement_v1_batch_07_barrel_miter/BUILD_HANDOFF.json).


## Released extension: Seasonal Trees

Each row uses one folding construction with three print-only variants.

| Family | Spring | Summer | Autumn |
| --- | --- | --- | --- |
| Берёза | [Spring](birch_twin_leaf_spring.fold.json) | [Summer](birch_twin_leaf_summer.fold.json) | [Autumn](birch_twin_leaf_autumn.fold.json) |
| Дуб | [Spring](oak_cross_crown_spring.fold.json) | [Summer](oak_cross_crown_summer.fold.json) | [Autumn](oak_cross_crown_autumn.fold.json) |
| Лиственница | [Spring](larch_vertical_pleats_spring.fold.json) | [Summer](larch_vertical_pleats_summer.fold.json) | [Autumn](larch_vertical_pleats_autumn.fold.json) |
| Плакучая ива | [Spring](willow_drop_curtains_spring.fold.json) | [Summer](willow_drop_curtains_summer.fold.json) | [Autumn](willow_drop_curtains_autumn.fold.json) |
| Липа | [Spring](linden_faceted_lantern_spring.fold.json) | [Summer](linden_faceted_lantern_summer.fold.json) | [Autumn](linden_faceted_lantern_autumn.fold.json) |

[Build handoff and validation](../../studio/handoffs/medieval_settlement_v1_batch_08_trees/BUILD_HANDOFF.json).
