# Combat animation production
All frames are original Beast Royale art generated with the built-in image generation tool, referencing the established 5-direction idle/walk atlases. The live game uses the extracted transparent WebP assets in `client/assets/menagerie/beasts/<beast-id>/<direction>-<pose>.webp`.

## Art contract
Five orientations: 0 south, 1 southeast, 2 east, 3 northeast, 4 north. Other directions reflect the diagonals and east. Six distinct action poses per orientation: windup, strike, signature, guard, hit, KO. In total: 240 new combat sprites, in addition to the existing 120 movement sprites. The source atlas has 5 columns × 3 rows; the first three-row set is windup, strike, guard, the second is signature, hit, KO. Extract each cell with original anti-aliased alpha, preserve group-relative body scale, bottom-align to the existing idle sprite and normalize for mobile decode size. The game does the interpolation and contextual motion, impact particles, trails and hitstop independently from actual combat resolution.

## Prompt set
Use the existing original creature identity and exact idle/walk atlas as camera and material reference. Render a new 5×3 transparent sprite sheet of the same sculpted fantasy diorama miniature, upper-left soft lighting, high three-quarter orthographic game camera. Every row contains south, southeast, east, northeast, north in that order. Maintain the original anatomy, markings, horn and tail shapes. Full individual sprites, consistent scale, generous padding, no labels, backgrounds, cast shadow, or baked effects. Make the pose silhouettes genuinely different. For hit poses, show body recoil; for KO, a limp exhausted collapse with no injuries or gore.

| Beast | Windup / strike / guard | Signature |
|---|---|---|
| Ironback | Raised stone paws, forward slam, tucked stone brace | Curl into a rolling crystal-armoured boulder |
| Stormtalon | Coiled talons, sweeping claw and open beak, wings shielding chest | Wings fully flare for thunderous roar |
| Riftstalker | Coiled feline crouch, front-paw pounce, compact evasive crouch | Extended airborne void lunge |
| Embermaw | Deep squat and open jaws, forward cinder snap, basalt shell | Belly-first aerial magma leap |
| Ruinclaw | Raise crusher claws, extend crushing claws, defensive tuck | Powerful clamp lunge |
| Moonwing | Gather wings, wing strike, folded wings | Wide luminous wing flare |
| Bramblehorn | Rear and coil, horn rush, rooted guard | Low full horn charge |
| Inkfang | Coiled drake, extended fin/claws, low slipping guard | Full liquid-like extension and dash |

## Original generated atlas filenames
| Beast | Windup/strike/guard | Signature/hit/KO |
|---|---|---|
| Ironback | exec-32de5de6-cdcf-480f-b362-c6cd5161afbe.png | exec-8f874e98-4041-42af-a754-7a66b437115b.png |
| Stormtalon | exec-b128c82f-3d25-4303-8289-3e8cc4822241.png | exec-54e71673-b92a-40f0-9c92-d3dca43694fc.png |
| Riftstalker | exec-3fd80914-2186-45b2-9f78-fb3886477afc.png | exec-18c42939-e1c2-4288-a668-9783415592ad.png |
| Embermaw | exec-8c2bd2bd-09ed-486b-9a20-f60f927b3d34.png | exec-48f06ad8-2b68-4def-b6ad-538abd969566.png |
| Ruinclaw | exec-370630ad-d567-4f6f-8cfa-1c4d5b969977.png | exec-5b12d127-b3c9-4355-a22d-0b7e5a9632de.png |
| Moonwing | exec-5e1f606d-68a0-4b07-985a-2b4efd30d011.png | exec-6611d81f-8920-478f-8b0f-c72bf10d0c32.png |
| Bramblehorn | exec-1f91f49d-7c36-458d-8ca2-ce6db60be349.png | exec-a6b6651d-ddb2-4210-a168-b4506f59e60a.png |
| Inkfang | exec-0a3b7225-403b-457a-8399-0dd23c4e1fa8.png | exec-8193264d-13e6-47fe-ac87-d448889f3ec2.png |
