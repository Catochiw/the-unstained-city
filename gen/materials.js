// Single source of truth for materials: used by the offline preview, the light bake (albedo for bounce),
// and exported to the runtime (texture set, tile size, shading class).
//   hex   – representative sRGB colour (preview + bounce albedo)
//   tile  – metres covered by one texture repeat [u, v]
//   tess  – max edge length before the bake (metres); smaller = finer baked lighting
//   kind  – runtime shading class: 'stone' | 'metal' | 'wood' | 'cloth' | 'glass' | 'cutout' | 'rock' | 'ground' | 'emit'
const srgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); };
const M = (hex, o = {}) => ({ hex, albedo: srgb(hex), tile: [4, 4], tess: 0.9, kind: 'stone', tex: null, ...o });

export const MATS = {
  // masonry
  ashlar:    M('#c9bda6', { tile: [4, 4] }),                       // pale limestone ashlar, coursed — walls
  rubble:    M('#a89c88', { tile: [4, 4] }),                       // rougher, darker coursed rubble — bridge piers, footings, retaining walls
  trim:      M('#d6ccb8', { tile: [2, 2] }),                       // dressed fine limestone — mouldings, tracery, shafts (own UVs: u along the run)
  flag:      M('#9c9484', { tile: [4, 4] }),                       // worn flagstone paving
  cobble:    M('#8f877b', { tile: [3, 3] }),                       // granite setts — bridge deck, lower court
  step:      M('#b3a994', { tile: [2, 2] }),                       // stair treads (own UVs: u along the step)
  marble_w:  M('#e6e0d4', { tile: [3, 3] }),
  statue:    M('#d4cdbf', { tile: [3, 3], tex: 'marble_w' }),          // weathered statuary marble (same stone, rougher, grimed by the shader)                       // white veined marble
  marble_d:  M('#2e3531', { tile: [3, 3] }),                       // dark green-black marble
  marble_chk:M('#8f8a80', { tile: [3, 3] }),                       // chequered marble floor with brass inlay
  plaster:   M('#cfc3ac', { tile: [4, 4] }),                       // interior lime plaster
  // roofs / metal
  slate:     M('#4a5560', { tile: [2, 2] }),                       // roof slates (own UVs: u along eave, v up the slope)
  lead:      M('#70777c', { tile: [2, 2], kind: 'metal' }),        // lead sheet, flashing, spire cladding
  iron:      M('#26262a', { tile: [1, 1], kind: 'metal', wearColor: [0.4, 0.4, 0.42] }),        // wrought iron
  bronze:    M('#7a5a2e', { tile: [1, 1], kind: 'metal', wearColor: [0.82, 0.58, 0.3] }),        // bronze (verdigris comes from baked occlusion)
  gold:      M('#d4a548', { tile: [1, 1], kind: 'metal', wearColor: [1.0, 0.8, 0.42] }),        // gilding
  steel:     M('#8a8d90', { tile: [1, 1], kind: 'metal', wear: [0.8, 0.6, 0.9], wearColor: [0.84, 0.85, 0.87] }),        // polished steel (blades, armour on display)
  // wood / soft
  oak:       M('#4a3320', { tile: [2, 1], kind: 'wood' }),         // dark oak (own UVs: u along the grain)
  oak_pale:  M('#8a6c48', { tile: [2, 1], kind: 'wood' }),         // weathered / unstained timber
  cloth_red: M('#7a1418', { tile: [1, 1], kind: 'cloth', tess: 0.6 }),   // banners (own UVs 0..1 across the cloth)
  cloth_blue:M('#1e2f45', { tile: [1, 1], kind: 'cloth', tess: 0.6 }),
  velvet:    M('#7a1418', { tile: [1, 1], kind: 'cloth', tex: 'cloth_red' }),      // cushions, book covers (no wind)
  velvet_blue: M('#1e2f45', { tile: [1, 1], kind: 'cloth', tex: 'cloth_blue' }),
  hanging_red: M('#7a1418', { tile: [1, 1], kind: 'cloth', tex: 'cloth_red', tess: 0.6 }),  // wall hangings (no wind)
  hanging_blue: M('#1e2f45', { tile: [1, 1], kind: 'cloth', tex: 'cloth_blue', tess: 0.6 }),
  carpet:    M('#6a1216', { tile: [2, 2], kind: 'cloth' }),        // runner carpet (own UVs)
  rope:      M('#8a7650', { tile: [0.3, 0.3], kind: 'cloth' }),
  wax:       M('#e8dcc0', { tile: [0.3, 0.3] }),
  hay:       M('#b89a50', { tile: [1, 1], kind: 'cloth' }),
  // glass
  glass:     M('#9fb4b8', { tile: [1, 1], kind: 'glass' }),        // clear leaded quarries
  stained:   M('#a8503a', { tile: [1, 2], kind: 'glass' }),        // stained glass (own UVs 0..1 over the window)
  stained_rose: M('#7a4a5a', { tile: [1, 1], kind: 'glass' }),  // rose window glass (UVs 0..1 over the bounding square)
  // landscape
  rock:      M('#6f6a60', { tile: [8, 8], kind: 'rock', tess: 2.5 }),
  rock_far:  M('#6f6a60', { tile: [8, 8], kind: 'rock', tess: 0, tex: 'rock' }),          // distant ridges: never subdivided
  grass:     M('#56612f', { tile: [4, 4], kind: 'ground', tess: 1.6 }),
  dirt:      M('#6b5a44', { tile: [3, 3], kind: 'ground', tess: 1.2 }),
  bark:      M('#4a3f34', { tile: [1, 2], kind: 'wood' }),
  leaf:      M('#b8792a', { tile: [1, 1], kind: 'cutout', tess: 0 }),   // autumn foliage cards
  ivy:       M('#3d4a22', { tile: [1, 1], kind: 'cutout', tess: 0 }),
  grasscard: M('#6b7436', { tile: [1, 1], kind: 'cutout', tess: 0 }),
  ivy_hedge: M('#2f3b1c', { tile: [1, 1], kind: 'ground', tess: 0.8 }),      // clipped hedge core
  // special
  ember:     M('#ff7a28', { tile: [0.5, 0.5], kind: 'emit' }),     // glowing coals
  dark:      M('#0a0a0c', { tile: [1, 1] }),                       // void behind slits / deep recesses
  water:     M('#3a4a4c', { tile: [2, 2], kind: 'glass' }),        // still basin water

  // ── actors and items (assets/actors.bin). These never go through the world bake. Extra fields the runtime reads:
  //    color [r,g,b] multiplies the albedo of the texture set · rough multiplies its roughness · emit scales emission ·
  //    flat: no texture set at all — albedo = hex, roughness = rough (absolute), metalness = metal.
  // wear: [grime in recesses, brightness of rubbed edges, loss of ambient light in recesses] · wearColor: the bare metal at worn edges
  wardsteel:  M('#1b1d22', { tile: [1, 1], kind: 'metal', tex: 'steel', color: [0.105, 0.112, 0.14], rough: 1.55, wear: [0.9, 0.82, 0.95], wearColor: [0.46, 0.47, 0.5], tess: 0 }),   // the warden's plates: blackened, blued steel, rubbed bare at the edges
  wardgold:   M('#5e4a24', { tile: [1, 1], kind: 'metal', tex: 'gold', color: [0.46, 0.37, 0.2], rough: 1.5, wear: [1.0, 0.85, 0.95], wearColor: [0.95, 0.74, 0.34], tess: 0 }),     // tarnished gilding: dull in the hollows, bright where hands and weather have rubbed it
  wardiron:   M('#17171a', { tile: [1, 1], kind: 'metal', tex: 'iron', color: [0.7, 0.7, 0.76], rough: 1.2, wear: [0.85, 0.45, 0.9], wearColor: [0.34, 0.34, 0.37], tess: 0 }),        // the ring, its spikes, chains
  wardblade:  M('#4b5566', { tile: [1, 1], kind: 'metal', tex: 'steel', color: [0.2, 0.26, 0.38], rough: 1.1, wear: [0.5, 1.0, 0.8], wearColor: [0.9, 0.95, 1.0], tess: 0 }),   // the great sword: grey steel whose edges are bright
  wardmail:   M('#2c2d31', { tile: [1, 1], kind: 'metal', tex: 'iron', color: [0.82, 0.84, 0.92], rough: 1.15, wear: [1.0, 0.5, 1.0], wearColor: [0.42, 0.43, 0.46], tess: 0 }),    // its mail: dark and oiled, the rows rubbed bright (rows are modelled)
  cloak:      M('#3a0e12', { tile: [1, 1], kind: 'cloth', wear: [0.5, 0, 0.6], tess: 0 }),      // the warden's cloak: heavy oxblood wool, ragged at the hem (alpha) — simulated cloth, own UVs
  tabard:     M('#3e1014', { tile: [1, 1], kind: 'cloth', wear: [0.5, 0, 0.6], tess: 0 }),      // its tabard: the same cloth with the bell and ring in tarnished thread
  blacksteel: M('#1f2125', { tile: [1, 1], kind: 'metal', tex: 'steel', color: [0.13, 0.135, 0.15], rough: 1.7, wearColor: [0.5, 0.52, 0.56], tess: 0 }),  // black harness and blades: takes no shine
  blackmatte: M('#0f1012', { tile: [1, 1], kind: 'metal', tex: 'iron', color: [0.3, 0.3, 0.33], rough: 1.5, wear: [0.6, 0.15, 0.8], wearColor: [0.3, 0.3, 0.32], tess: 0 }),      // the fuller that drinks the light
  silver:     M('#d9d9d4', { tile: [1, 1], kind: 'metal', tex: 'steel', color: [1.12, 1.1, 1.04], rough: 0.7, wear: [0.9, 0.5, 0.9], wearColor: [0.96, 0.96, 0.93], tess: 0 }),
  mail:       M('#55575c', { tile: [1, 1], kind: 'metal', tex: 'iron', color: [1.45, 1.45, 1.5], rough: 1.1, wear: [1.0, 0.45, 1.0], wearColor: [0.5, 0.5, 0.52], tess: 0 }),     // riveted mail (rows are modelled)
  quilt:      M('#a8997a', { tile: [0.3, 0.3], kind: 'cloth', tex: 'rope', color: [1.12, 1.1, 1.02], tess: 0 }),             // padded linen
  surcoat:    M('#5e1216', { tile: [1, 3], kind: 'cloth', tex: 'cloth_red', color: [0.72, 0.62, 0.62], tess: 0 }),           // the warden's tabard: banner cloth, own UVs, no wind, not cut out
  leather:    M('#3b2718', { tile: [1, 1], kind: 'wood', flat: true, rough: 0.78, metal: 0, wear: [0.7, 0, 0.8], tess: 0 }),                       // grips, straps
  leather_blk:M('#17130f', { tile: [1, 1], kind: 'wood', flat: true, rough: 0.7, metal: 0, wear: [0.7, 0, 0.8], tess: 0 }),
  gem_garnet: M('#7a1220', { tile: [1, 1], kind: 'metal', flat: true, rough: 0.09, metal: 0, emit: 0.25, wear: [0, 0, 0], tess: 0 }),          // cabochons: glossy dielectric; emit is a faint inner light in the gem's own colour
  gem_blue:   M('#274e9c', { tile: [1, 1], kind: 'metal', flat: true, rough: 0.07, metal: 0, emit: 0.25, wear: [0, 0, 0], tess: 0 }),
  gem_yellow: M('#d8ae36', { tile: [1, 1], kind: 'metal', flat: true, rough: 0.08, metal: 0, emit: 0.3, wear: [0, 0, 0], tess: 0 }),
  gem_violet: M('#6a3cb4', { tile: [1, 1], kind: 'metal', flat: true, rough: 0.06, metal: 0, emit: 0.45, wear: [0, 0, 0], tess: 0 }),
  // ── what the pilgrim holds and wears on the arms (seen in first person from a hand's breadth): texture sets made at that scale (gen/tex/gear.js)
  gauntsteel:  M('#8b8e93', { tile: [0.14, 0.14], kind: 'metal', tex: 'gearsteel', color: [0.6, 0.61, 0.64], rough: 1.0, wear: [0.95, 0.5, 0.95], wearColor: [0.84, 0.85, 0.88], tess: 0 }),   // field-worn plate
  gauntbrass:  M('#a98540', { tile: [0.12, 0.12], kind: 'metal', tex: 'gearbrass', color: [0.92, 0.88, 0.82], rough: 1.0, wear: [1.0, 0.6, 0.95], wearColor: [1.0, 0.83, 0.46], tess: 0 }),    // latten: gadlings, buckles, the lining of the cuff
  gauntleather:M('#3a2618', { tile: [0.09, 0.09], kind: 'wood', tex: 'gearleather', color: [0.078, 0.058, 0.047], rough: 1.0, wear: [0.6, 0, 0.5], tess: 0 }),                               // the glove, straps
  blade_worn:  M('#9a9da2', { tile: [0.07, 0.28], kind: 'metal', tex: 'bladesteel', color: [0.78, 0.79, 0.82], rough: 1.6, wear: [0.6, 0.9, 0.7], wearColor: [0.96, 0.97, 1.0], tess: 0 }),      // a blade that has seen use: the flats grey, the bevels kept bright
  blade_river: M('#7f858a', { tile: [0.07, 0.28], kind: 'metal', tex: 'bladesteel', color: [0.6, 0.63, 0.66], rough: 1.75, wear: [0.8, 0.85, 0.8], wearColor: [0.9, 0.92, 0.95], tess: 0 }),      // darker, water-stained
  blade_bright:M('#c9cacc', { tile: [0.07, 0.28], kind: 'metal', tex: 'bladesteel', color: [1.06, 1.06, 1.04], rough: 1.15, wear: [0.4, 0.8, 0.6], wearColor: [1.0, 1.0, 1.0], tess: 0 }),       // kept mirror-bright
  blade_rime:  M('#b9c7d6', { tile: [0.07, 0.28], kind: 'metal', tex: 'bladesteel', color: [0.84, 0.93, 1.06], rough: 2.2, wear: [0.3, 1.0, 0.6], wearColor: [1.0, 1.02, 1.06], tess: 0 }),     // frosted pale: only its edges shine
  blade_ember: M('#3a3432', { tile: [0.07, 0.28], kind: 'metal', tex: 'bladesteel', color: [0.3, 0.27, 0.27], rough: 2.5, wear: [0.6, 0.9, 0.8], wearColor: [0.88, 0.72, 0.56], tess: 0 }),     // scorched dark, its edge straw-coloured
  blade_black: M('#15161a', { tile: [0.07, 0.28], kind: 'metal', tex: 'bladesteel', color: [0.03, 0.032, 0.04], rough: 1.5, wear: [0.3, 1.0, 0.6], wearColor: [0.88, 0.9, 0.98], tess: 0 }),  // black steel with a pale edge
  blade_fuller:M('#131416', { tile: [0.07, 0.28], kind: 'metal', tex: 'bladesteel', color: [0.05, 0.052, 0.06], rough: 2.4, wear: [0.9, 0.05, 0.9], wearColor: [0.3, 0.3, 0.32], tess: 0 }),       // forge-black left in the fuller
  ember_vein:  M('#ff5a1c', { tile: [1, 1], kind: 'metal', flat: true, rough: 0.6, metal: 0, emit: 1.5, wear: [0, 0, 0], tess: 0 }),                                // the dull fire in the falchion's groove
  hiltiron:    M('#2b2c30', { tile: [0.14, 0.14], kind: 'metal', tex: 'gearsteel', color: [0.12, 0.12, 0.13], rough: 1.6, wear: [0.9, 0.7, 0.9], wearColor: [0.62, 0.62, 0.65], tess: 0 }),      // blackened iron furniture, rubbed grey
  hiltblack:   M('#141518', { tile: [0.14, 0.14], kind: 'metal', tex: 'gearsteel', color: [0.03, 0.03, 0.036], rough: 1.5, wear: [0.5, 0.35, 0.8], wearColor: [0.42, 0.43, 0.48], tess: 0 }),   // black furniture: its arrises only a little paler
  hiltsilver:  M('#d3d3cf', { tile: [0.14, 0.14], kind: 'metal', tex: 'gearsteel', color: [1.3, 1.29, 1.24], rough: 0.75, wear: [0.9, 0.5, 0.9], wearColor: [0.98, 0.98, 0.95], tess: 0 }),
  hiltgold:    M('#c8993f', { tile: [0.12, 0.12], kind: 'metal', tex: 'gearbrass', color: [1.18, 1.02, 0.72], rough: 0.8, wear: [1.0, 0.6, 0.95], wearColor: [1.0, 0.86, 0.5], tess: 0 }),     // gilding
  gripwire:    M('#77797d', { tile: [0.14, 0.14], kind: 'metal', tex: 'gearsteel', color: [0.55, 0.56, 0.6], rough: 1.2, wear: [1.0, 0.8, 1.0], wearColor: [0.9, 0.9, 0.92], tess: 0 }),       // twisted iron wire
  gripwire_gold: M('#b8903c', { tile: [0.12, 0.12], kind: 'metal', tex: 'gearbrass', color: [1.08, 0.96, 0.7], rough: 0.9, wear: [1.0, 0.7, 1.0], wearColor: [1.0, 0.86, 0.5], tess: 0 }),
  grip_brown:  M('#3b2718', { tile: [0.09, 0.09], kind: 'wood', tex: 'gearleather', color: [0.125, 0.07, 0.045], rough: 1.0, wear: [0.9, 0, 0.9], tess: 0 }),                                      // grips: leather over cord
  grip_black:  M('#17130f', { tile: [0.09, 0.09], kind: 'wood', tex: 'gearleather', color: [0.075, 0.068, 0.066], rough: 0.95, wear: [0.9, 0, 0.9], tess: 0 }),
  grip_pale:   M('#8a8a88', { tile: [0.09, 0.09], kind: 'wood', tex: 'gearleather', color: [1.25, 1.22, 1.14], rough: 1.0, wear: [0.9, 0, 0.9], tess: 0 }),                                      // white hide
  shieldoak:   M('#6a5236', { tile: [0.3, 0.6], kind: 'wood', tex: 'shieldwood', color: [0.5, 0.47, 0.44], rough: 1.0, wear: [0.9, 0, 0.9], tess: 0 }),                                    // shield boards (u across the grain, v along it)
  shieldhide:  M('#b9a888', { tile: [0.09, 0.09], kind: 'wood', tex: 'gearleather', color: [1.15, 0.98, 0.72], rough: 1.05, wear: [0.9, 0, 0.9], tess: 0 }),                                   // rawhide binding, hide linings
  shieldhide_red: M('#4a1512', { tile: [0.09, 0.09], kind: 'wood', tex: 'gearleather', color: [0.35, 0.024, 0.017], rough: 0.95, wear: [0.9, 0, 0.9], tess: 0 }),                               // oxhide dyed dark red
  shieldlining:M('#3a0f0d', { tile: [0.09, 0.09], kind: 'wood', tex: 'gearleather', color: [0.09, 0.011, 0.01], rough: 0.95, wear: [0.9, 0, 0.9], tess: 0 }),                              // the red hide a shield of state is lined with
  shieldpad:   M('#6b4a2c', { tile: [0.09, 0.09], kind: 'wood', tex: 'gearleather', color: [0.4, 0.28, 0.19], rough: 1.0, wear: [1.0, 0, 1.0], tess: 0 }),                                      // the quilted rest for the forearm
  paint_bone:  M('#c9bfa6', { tile: [0.4, 0.4], kind: 'wood', tex: 'gearpaint', color: [1.05, 0.95, 0.72], rough: 1.0, wear: [0.8, 0, 0.8], tess: 0 }),                                    // distemper on boards
  paint_red:   M('#7a1e16', { tile: [0.4, 0.4], kind: 'wood', tex: 'gearpaint', color: [0.6, 0.03, 0.022], rough: 1.0, wear: [0.8, 0, 0.8], tess: 0 }),
  rimeplate:   M('#b6c2cf', { tile: [0.14, 0.14], kind: 'metal', tex: 'gearsteel', color: [0.95, 1.03, 1.14], rough: 1.7, wear: [0.5, 0.9, 0.8], wearColor: [1.0, 1.02, 1.06], tess: 0 }),   // frosted steel
  glow_ember: M('#ff6a22', { tile: [0.5, 0.5], kind: 'emit', tex: 'ember', emit: 2.6, tess: 0 }),                             // the dull fire behind the warden's sight
  // ── foe: king (the unstained king, gen/foes/king.js; textures: gen/tex/king.js) — nothing on it is worn: no grime in any recess, only less light there
  kingenamel: M('#dbe2ec', { tile: [0.5, 0.5], kind: 'metal', tex: 'kingenamel', rough: 1.0, wear: [0, 0.4, 0.8], wearColor: [0.95, 0.96, 1.0], tess: 0 }),                          // pale enamel over steel: a hard cold-white glaze, a third of the steel's mirror showing through it
  kinggilt:   M('#ebc571', { tile: [0.25, 0.25], kind: 'metal', tex: 'kinggilt', rough: 1.0, wear: [0.08, 0.5, 0.8], wearColor: [1.0, 0.9, 0.6], tess: 0 }),                         // fire-gilding kept bright (its own set: the city's 'gold' is flaked to the red bole)
  kingblade:  M('#d3d8de', { tile: [0.07, 0.28], kind: 'metal', tex: 'bladesteel', color: [1.0, 1.03, 1.08], rough: 0.95, wear: [0.05, 0.9, 0.5], wearColor: [1.0, 1.0, 1.0], tess: 0 }),   // the sword: pale steel, mirror-kept
  kingmail:   M('#aeb2b9', { tile: [1, 1], kind: 'metal', tex: 'steel', color: [0.82, 0.85, 0.9], rough: 1.3, wear: [0.55, 0.4, 1.0], wearColor: [0.92, 0.93, 0.97], tess: 0 }),     // silvered mail in the gussets (rows are modelled)
  kinghide:   M('#d6d3cb', { tile: [0.09, 0.09], kind: 'wood', tex: 'gearleather', color: [1.5, 1.46, 1.38], rough: 0.95, wear: [0.2, 0, 0.8], tess: 0 }),                          // white kid: the glove inside the gauntlet, the grip of the sword
  kinglining: M('#0b0f1a', { tile: [0.3, 0.3], kind: 'cloth', tex: 'rope', color: [0.03, 0.05, 0.16], wear: [0, 0, 0.6], tess: 0 }),                                               // what the mantle is lined with: midnight (for the runtime, when it gives the cloth a second face)
  kingmantle: M('#e1ded8', { tile: [1, 1], kind: 'cloth', wear: [0, 0, 0.5], tess: 0 }),         // the great mantle: white, powdered with gold bells, a gilt border — simulated cloth, own UVs, no cut-out
  kingtabard: M('#e0dbd1', { tile: [1, 1], kind: 'cloth', wear: [0, 0, 0.5], tess: 0 }),         // the panel from its belt: the bell in its ring — simulated cloth
  glow_cold:  M('#dce8ff', { tile: [1, 1], kind: 'metal', flat: true, rough: 0.6, metal: 0, emit: 3.0, wear: [0, 0, 0], tess: 0 }),                                               // the cold white light behind its sight
  // ── foe: ringer (the bell-ringer, gen/foes/ringer.js) — a labourer's stuff: the city's oxblood wool gone dark, sacking, hemp, crude iron, old bell metal (no new textures)
  ringerwool:   M('#210b0d', { tile: [1, 1], kind: 'cloth', tex: 'cloak', color: [0.15, 0.2, 0.19], wear: [0.7, 0, 0.75], tess: 0 }),             // the habit: the city's oxblood wool, near black with years of tallow and soot — the body of it has its own UVs within the whole cloth, the skirts are simulated and torn (alpha)
  ringercowl:   M('#210c0e', { tile: [4, 4], kind: 'wood', tex: 'plaster', color: [0.034, 0.0085, 0.01], rough: 1.0, wear: [0.85, 0, 0.85], tess: 0 }),   // the same wool where it is wrung or rolled: the cowl, welts
  ringerpatch:  M('#7a6c52', { tile: [0.3, 0.3], kind: 'wood', tex: 'rope', color: [0.5, 0.45, 0.37], wear: [0.9, 0, 0.8], tess: 0 }),          // patches of undyed sacking
  ringerpatch2: M('#2a2019', { tile: [0.3, 0.3], kind: 'wood', tex: 'rope', color: [0.15, 0.12, 0.11], wear: [0.7, 0, 0.8], tess: 0 }),           // older patches, nearly black
  ringerquilt:  M('#4d463b', { tile: [4, 4], kind: 'wood', tex: 'plaster', color: [0.15, 0.132, 0.108], rough: 1.0, wear: [1.0, 0, 0.9], tess: 0 }),   // the quilted coat: linen gone the grey-brown of old sweat
  ringerrag:    M('#6b6150', { tile: [4, 4], kind: 'wood', tex: 'plaster', color: [0.27, 0.232, 0.182], rough: 1.0, wear: [1.0, 0, 0.9], tess: 0 }),   // rag bound round the limbs
  ringerrope:   M('#9a8a64', { tile: [0.3, 0.3], kind: 'wood', tex: 'rope', color: [0.82, 0.74, 0.6], wear: [1.0, 0, 0.95], tess: 0 }),           // bell-rope: hemp, the lay dark with tallow
  ringeriron:   M('#1c1917', { tile: [1, 1], kind: 'metal', tex: 'iron', color: [0.52, 0.47, 0.43], rough: 1.35, wear: [0.95, 0.42, 0.95], wearColor: [0.36, 0.345, 0.33], tess: 0 }),   // smith's iron, never polished: brown-black, grey where it rubs
  ringerbronze: M('#3d301e', { tile: [0.12, 0.12], kind: 'metal', tex: 'gearbrass', color: [0.115, 0.082, 0.045], rough: 2.2, wear: [1.0, 0.8, 0.95], wearColor: [0.62, 0.42, 0.19], tess: 0 }),   // old bell metal, cast in a pit: dark and dull, bright only where it strikes and is handled
  ringerleather:M('#3d2a1b', { tile: [0.09, 0.09], kind: 'wood', tex: 'gearleather', color: [0.105, 0.066, 0.044], rough: 1.05, wear: [0.85, 0, 0.85], tess: 0 }),                      // work hide: mitts, straps, boots
  ringerwood:   M('#3a2c20', { tile: [0.3, 0.6], kind: 'wood', tex: 'shieldwood', color: [0.2, 0.155, 0.12], rough: 0.95, wear: [0.95, 0, 0.9], tess: 0 }),                             // the clapper's beam: oak black with handling
  ringerapron:  M('#210b0d', { tile: [1, 1], kind: 'cloth', tex: 'tabard', color: [0.3, 0.38, 0.36], wear: [0.7, 0, 0.75], tess: 0 }),            // the fore-skirt with the city's bell — simulated cloth
  // ── foe: pruner (the pruner of the lower court, gen/foes/pruner.js) — oiled hide and forge-black iron over a coat of faded woad; one plain iron face
  prunerhide:  M('#1f1915', { tile: [0.09, 0.09], kind: 'wood', tex: 'gearleather', color: [0.036, 0.026, 0.02], rough: 0.72, wear: [0.8, 0.6, 0.8], tess: 0 }),                       // hood, mantle, gloves, boots: black-brown hide kept oiled, its edges rubbed to a shine
  prunerstrap: M('#3d2f24', { tile: [0.09, 0.09], kind: 'wood', tex: 'gearleather', color: [0.115, 0.078, 0.052], rough: 0.95, wear: [0.85, 0.3, 0.85], tess: 0 }),                     // belts, straps, soles, the hide the plates are riveted to: drier, browner
  prunerquilt: M('#5b6470', { tile: [0.3, 0.3], kind: 'cloth', tex: 'rope', color: [0.36, 0.56, 1.42], wear: [0.95, 0, 0.9], tess: 0 }),                                                 // the quilted coat: gardener's blue, washed grey
  prunerhose:  M('#383532', { tile: [0.3, 0.3], kind: 'cloth', tex: 'rope', color: [0.14, 0.15, 0.26], wear: [0.7, 0, 0.8], tess: 0 }),                                                  // hose: dark wool
  prunermask:  M('#9c9c9f', { tile: [0.14, 0.14], kind: 'metal', tex: 'gearsteel', color: [0.62, 0.62, 0.64], rough: 2.0, wear: [1.0, 0.45, 0.95], wearColor: [0.62, 0.63, 0.66], tess: 0 }),   // the mask: plain iron, dull, paler where hands have set it straight
  pruneriron:  M('#2a2b2f', { tile: [0.14, 0.14], kind: 'metal', tex: 'gearsteel', color: [0.075, 0.078, 0.09], rough: 1.7, wear: [0.9, 0.5, 0.9], wearColor: [0.4, 0.41, 0.44], tess: 0 }),  // jack plates, bracers, greaves, ferrules: black from the forge, grey at the arrises
  prunerblade: M('#3f4044', { tile: [0.07, 0.28], kind: 'metal', tex: 'bladesteel', color: [0.085, 0.087, 0.096], rough: 2.7, wear: [0.8, 0.7, 0.8], wearColor: [0.8, 0.81, 0.85], tess: 0 }),  // the hooks' flats: left black from the forge (their ground bevels are blade_worn)
  prunerhaft:  M('#4d3b29', { tile: [0.3, 0.6], kind: 'wood', tex: 'shieldwood', color: [0.34, 0.27, 0.2], rough: 0.8, wear: [0.9, 0, 0.9], tess: 0 }),                                  // ash hafts, dark with handling
  prunerscarf: M('#3f1411', { tile: [1, 1], kind: 'cloth', tex: 'cloak', color: [0.62, 0.52, 0.48], wear: [0.5, 0, 0.6], tess: 0 }),                                                    // the tail of the hood, the city's oxblood gone dark — simulated cloth, own UVs, torn end (alpha)
  prunerapron: M('#1f1915', { tile: [0.09, 0.09], kind: 'cloth', tex: 'gearleather', color: [0.04, 0.029, 0.022], wear: [0.5, 0, 0.6], tess: 0 }),                                      // the apron's tongues — simulated cloth
  // ── foe: halberdier (the halberdier of the long bridge, gen/foes/halberdier.js) — the warden's blackened steel, mail and tarnished latten, with a coat of plates covered in dark hide
  halb_coat:   M('#21110f', { tile: [0.09, 0.09], kind: 'wood', tex: 'gearleather', color: [0.105, 0.05, 0.043], rough: 0.92, wear: [0.85, 0, 0.9], tess: 0 }),   // the covering of its coat of plates: oxblood hide gone almost black
  halb_shaft:  M('#2b2018', { tile: [0.3, 0.6], kind: 'wood', tex: 'shieldwood', color: [0.2, 0.165, 0.14], rough: 0.9, wear: [0.8, 0, 0.9], tess: 0 }),          // the halberd's shaft: ash, dark with oil and hands (u across the grain, v along it)
  halb_cape:   M('#2f0c10', { tile: [1, 1], kind: 'cloth', tex: 'cloak', color: [0.8, 0.74, 0.78], wear: [0.5, 0, 0.6], tess: 0 }),                               // the long panel down its back: the order's oxblood wool, weathered — simulated cloth, own UVs, ragged hem (alpha)
  halb_tabard: M('#390f13', { tile: [1, 1], kind: 'cloth', tex: 'tabard', color: [0.9, 0.85, 0.87], wear: [0.5, 0, 0.6], tess: 0 }),                              // the panel before its legs, with the bell and ring — simulated cloth
  // ── foe: gatekeeper (the keeper of the gate, gen/foes/gatekeeper.js) — hammered iron gone brown-black, forge-black straps and bars, dull latten studs, a door of oak under old limewash
  gateiron:    M('#241e1a', { tile: [1, 1], kind: 'metal', tex: 'steel', color: [0.135, 0.108, 0.088], rough: 2.1, wear: [0.95, 0.7, 0.95], wearColor: [0.5, 0.45, 0.4], tess: 0 }),             // its plates: never polished, rubbed grey-brown on every arris
  gatestrap:   M('#131211', { tile: [1, 1], kind: 'metal', tex: 'iron', color: [0.48, 0.46, 0.45], rough: 1.3, wear: [0.9, 0.55, 0.9], wearColor: [0.36, 0.35, 0.34], tess: 0 }),                // hoops, hinges, the bars of the portcullis, the mace's shank
  gatebrass:   M('#84652f', { tile: [0.12, 0.12], kind: 'metal', tex: 'gearbrass', color: [0.6, 0.52, 0.38], rough: 1.25, wear: [1.0, 0.7, 0.95], wearColor: [0.95, 0.78, 0.42], tess: 0 }),      // studs, the knocker's bell, a key: latten gone dull, bright only where it is touched
  gateoak:     M('#3a2b1a', { tile: [0.3, 0.6], kind: 'wood', tex: 'shieldwood', color: [0.235, 0.185, 0.14], rough: 1.0, wear: [0.95, 0, 0.9], tess: 0 }),                                          // the boards of the gate's leaf (own UVs: u across the grain, v along it)
  gatewash:    M('#b8ad96', { tile: [0.4, 0.4], kind: 'wood', tex: 'gearpaint', color: [0.88, 0.82, 0.68], rough: 1.0, wear: [0.9, 0, 0.85], tess: 0 }),                                            // the white city's limewash, what is left of it
  // ── foe: admiral (the drowned admiral, gen/foes/admiral.js; textures: gen/tex/admiral.js) — the fleet's blue-black broadcloth gone sodden and
  //    salt-bloomed, its crimson facings darkened, gold lace and buttons tarnished green in every hollow, steel eaten by the sea, red coral and
  //    barnacles grown over all of it — and the green fire of the deep in its lantern and behind its sight
  admplate:  M('#3c3633', { tile: [0.5, 0.5], kind: 'metal', tex: 'admplate', rough: 1.0, wear: [0.85, 0.42, 0.9], wearColor: [0.46, 0.45, 0.43], tess: 0 }),        // sea-eaten steel: rust bloom, pitting, a crust of salt; grey only where it still rubs
  admwool:   M('#192131', { tile: [0.6, 0.6], kind: 'cloth', tex: 'admwool', wear: [0.75, 0, 0.85], tess: 0 }),                                                  // the coat: navy broadcloth, black with water, salt drying out of it in tide-lines
  admfacing: M('#4a1618', { tile: [0.6, 0.6], kind: 'cloth', tex: 'admfacing', wear: [0.75, 0, 0.85], tess: 0 }),                                              // its facings — lapels, collar, cuffs: the admiralty's crimson, darkened and stained
  admsash:   M('#5c1a1a', { tile: [0.6, 0.6], kind: 'cloth', tex: 'admfacing', color: [1.25, 1.05, 1.0], rough: 0.8, wear: [0.7, 0, 0.8], tess: 0 }),                 // the sash: the same crimson in silk, a little brighter where it folds
  admlace:   M('#8a7442', { tile: [0.25, 0.25], kind: 'metal', tex: 'bronze', color: [1.5, 1.22, 0.62], rough: 0.95, wear: [0.9, 0.55, 0.9], wearColor: [0.92, 0.76, 0.42], tess: 0 }),   // gold lace and bullion: dull, verdigris in the hollows (the bronze set brings its patina)
  admbrass:  M('#6e5530', { tile: [0.25, 0.25], kind: 'metal', tex: 'bronze', color: [1.05, 0.9, 0.62], rough: 1.05, wear: [0.95, 0.6, 0.95], wearColor: [0.86, 0.66, 0.36], tess: 0 }),  // buttons, buckles, the lantern's cage, the hanger's hilt: ship's brass gone brown and green
  admhide:   M('#2b1d14', { tile: [0.09, 0.09], kind: 'wood', tex: 'gearleather', color: [0.085, 0.06, 0.045], rough: 0.85, wear: [0.85, 0, 0.85], tess: 0 }),        // belts, straps, the glove inside the gauntlet, the hanger's grip
  admboot:   M('#151210', { tile: [0.09, 0.09], kind: 'wood', tex: 'gearleather', color: [0.05, 0.045, 0.043], rough: 0.62, wear: [0.8, 0, 0.85], tess: 0 }),         // the sea-boots: black leather, wet — the only thing on it that shines
  admrope:   M('#4a3d2a', { tile: [0.3, 0.3], kind: 'wood', tex: 'rope', color: [0.36, 0.3, 0.22], wear: [1.0, 0, 0.95], tess: 0 }),                                  // tarred hemp on the lantern's handle
  admmail:   M('#2e2a27', { tile: [1, 1], kind: 'metal', tex: 'iron', color: [0.9, 0.62, 0.42], rough: 1.3, wear: [1.0, 0.35, 1.0], wearColor: [0.4, 0.36, 0.32], tess: 0 }),   // mail rusted solid
  admblade:  M('#57524d', { tile: [0.07, 0.28], kind: 'metal', tex: 'bladesteel', color: [0.42, 0.37, 0.33], rough: 2.3, wear: [0.95, 0.95, 0.85], wearColor: [0.86, 0.87, 0.88], tess: 0 }),   // the hanger: pitted brown-grey flats, the edge kept bright
  admcoral:  M('#a3352b', { tile: [0.16, 0.16], kind: 'wood', tex: 'admcoral', rough: 1.0, wear: [0.7, 0, 0.7], tess: 0 }),                                         // red coral grown on the helm and the pauldrons: porous, chalky at the tips
  admshell:  M('#c9c7be', { tile: [1, 1], kind: 'wood', flat: true, rough: 0.95, metal: 0, wear: [1.0, 0, 0.95], tess: 0 }),                                          // barnacles: chalk grey-white, dark in every crack
  admweed:   M('#2a2914', { tile: [1, 1], kind: 'wood', flat: true, rough: 0.34, metal: 0, wear: [0.5, 0, 0.6], tess: 0 }),                                          // weed: olive-black and slick
  admskirt:  M('#161c27', { tile: [1, 1], kind: 'cloth', tex: 'cloak', color: [0.15, 2.0, 2.6], wear: [0.5, 0, 0.6], tess: 0 }),                                   // the coat's skirts — simulated cloth: the warden's worn wool (its torn hem and holes) dyed the fleet's blue-black; its band of lozenges comes out sea-green
  glow_seafire:  M('#4dffc4', { tile: [1, 1], kind: 'metal', flat: true, rough: 0.6, metal: 0, emit: 3.0, wear: [0, 0, 0], tess: 0 }),                              // the sea-fire: green, cold, never still (the fight drives its strength)
  glow_seaglass: M('#2c8a6c', { tile: [1, 1], kind: 'metal', flat: true, rough: 0.1, metal: 0, emit: 0.8, wear: [0.6, 0, 0.5], tess: 0 }),                          // the lantern's panes, lit from within
  // ── props: treasure (the coffer that is opened and the purse that is picked up, gen/props/treasure.js) — dark oak, forge-black iron, latten kept bright by hands, oxblood hide, and gold (no new textures)
  chest_oak:    M('#2a1d13', { tile: [0.3, 0.6], kind: 'wood', tex: 'shieldwood', color: [0.118, 0.084, 0.058], rough: 0.85, wear: [0.95, 0, 0.9], tess: 0 }),                                       // its boards and posts: old oak, oiled dark (own UVs: u across the grain, v along it)
  chest_iron:   M('#141312', { tile: [1, 1], kind: 'metal', tex: 'iron', color: [0.5, 0.48, 0.47], rough: 1.3, wear: [0.9, 0.38, 0.9], wearColor: [0.3, 0.29, 0.285], tess: 0 }),                  // straps, hinges, the lock's case, the rings
  chest_latten: M('#a37d38', { tile: [0.12, 0.12], kind: 'metal', tex: 'gearbrass', color: [0.78, 0.64, 0.4], rough: 1.1, wear: [1.0, 0.8, 0.95], wearColor: [1.0, 0.84, 0.46], tess: 0 }),          // studs, the bell within its ring, the scutcheon
  chest_lining: M('#2a0a09', { tile: [0.09, 0.09], kind: 'wood', tex: 'gearleather', color: [0.13, 0.014, 0.012], rough: 0.95, wear: [0.3, 0, 0.5], tess: 0 }),                                     // what it is lined with: oxblood hide
  chest_bed:    M('#8f6e2c', { tile: [0.12, 0.12], kind: 'metal', tex: 'gearbrass', color: [0.6, 0.44, 0.17], rough: 1.35, wear: [1.0, 0.2, 0.9], wearColor: [0.9, 0.75, 0.4], tess: 0 }),         // the mass of coin under the ones that show: gold in its own shadow (it does not light up)
  chest_glow:   M('#f0c468', { tile: [0.12, 0.12], kind: 'metal', tex: 'gearbrass', color: [1.12, 0.9, 0.5], rough: 0.9, emit: 0.45, wear: [0.9, 0.35, 0.6], wearColor: [1.0, 0.9, 0.6], tess: 0 }), // the coin that shows: gold that gives a little light of its own — the game brings `uEmit` up from nothing as the lid lifts
  purse_hide:   M('#4a2c18', { tile: [0.09, 0.09], kind: 'wood', tex: 'gearleather', color: [0.24, 0.125, 0.07], rough: 1.0, wear: [0.9, 0, 0.9], tess: 0 }),                                       // the pouch: calf, handled soft
  purse_cord:   M('#9a8a64', { tile: [0.3, 0.3], kind: 'wood', tex: 'rope', color: [0.74, 0.62, 0.42], wear: [1.0, 0, 0.95], tess: 0 }),                                                              // its drawstring
  purse_gold:   M('#f0c468', { tile: [0.12, 0.12], kind: 'metal', tex: 'gearbrass', color: [1.12, 0.9, 0.5], rough: 0.9, emit: 0.45, wear: [0.6, 0.35, 0.5], wearColor: [1.0, 0.9, 0.6], tess: 0 }),  // the coins beside it, and the cord's tags: a little light of their own, so that they are found in the dark
  // ── gear II (the second set of arms, gen/actors/arms2.js) — a practice sword, a club, a cart wheel pressed into service, a mirror … (no new textures)
  waster_ash:   M('#b99d6c', { tile: [0.3, 0.6], kind: 'wood', tex: 'shieldwood', color: [1.42, 1.16, 0.8], rough: 0.95, wear: [0.9, 0, 0.9], tess: 0 }),                                        // a practice sword's ash: pale, grey where hands and blows have been
  waster_cut:   M('#241a12', { tile: [1, 1], kind: 'wood', flat: true, rough: 0.9, metal: 0, wear: [0.5, 0, 0.6], tess: 0 }),                                                                     // what a knife leaves in it: tally cuts, a split, gone dark
  grip_rope:    M('#8f7a52', { tile: [0.3, 0.3], kind: 'wood', tex: 'rope', color: [0.92, 0.8, 0.58], rough: 1.0, wear: [1.0, 0, 0.95], tess: 0 }),                                               // hemp cord bound round a grip
  cudgel_wood:  M('#3c2a1b', { tile: [0.3, 0.6], kind: 'wood', tex: 'shieldwood', color: [0.27, 0.18, 0.125], rough: 0.78, wear: [0.9, 0, 0.9], tess: 0 }),                                       // a club's turned wood, dark with oil and handling
  wedge_plate:  M('#8f9398', { tile: [0.07, 0.28], kind: 'metal', tex: 'bladesteel', color: [0.7, 0.72, 0.75], rough: 1.5, wear: [0.6, 0.9, 0.7], wearColor: [0.95, 0.96, 1.0], tess: 0 }),       // the pierced blade: stuff of its own, so that it may be coloured apart from every other blade
  slayer_gilt:  M('#d2a548', { tile: [0.07, 0.28], kind: 'metal', tex: 'bladesteel', color: [1.3, 1.02, 0.5], rough: 0.9, wear: [0.5, 0.9, 0.7], wearColor: [1.0, 0.99, 0.94], tess: 0 }),        // a blade gilt all over, its edges ground back to bright steel
  mirror_steel: M('#e3e6ea', { tile: [1, 1], kind: 'metal', flat: true, metal: 1, rough: 0.085, wear: [0.2, 0.3, 0.7], wearColor: [1, 1, 1], tess: 0 }),                                         // steel polished until it is a mirror
  wheel_ash:    M('#7c6548', { tile: [0.3, 0.6], kind: 'wood', tex: 'shieldwood', color: [0.6, 0.5, 0.385], rough: 1.0, wear: [0.95, 0, 0.9], tess: 0 }),                                         // a cart wheel's spokes, felloes and nave: weathered grey-brown
  drake_enamel: M('#e9d27a', { tile: [1, 1], kind: 'metal', flat: true, metal: 0, rough: 0.24, wear: [0.45, 0, 0.85], tess: 0 }),                                                               // enamel over the plates of the drake helm — its colour is its `hex` (butter yellow)
  // ── items: homage arms (gen/actors/arms3.js) — a sabre of light, a katana, a jian, a khopesh, a war hammer, a staff, a round shield (no new textures).
  //    `flat` ones take their colour from `hex` (an item's shapePalette may set hex and emit); textured ones are coloured with `color`, which multiplies the texture.
  beam_core:      M('#ffffff', { tile: [1, 1], kind: 'metal', flat: true, metal: 0, rough: 1, emit: 9, wear: [0, 0, 0], tess: 0 }),                                                       // the white-hot heart of the blade of light
  beam_glow:      M('#8ac6ff', { tile: [1, 1], kind: 'metal', flat: true, metal: 0, rough: 1, emit: 3.4, wear: [0, 0, 0], tess: 0 }),                                                     // the coloured light round it (an inside-out tube: its far wall shows behind the core) — its colour is its hex
  beam_hilt:      M('#a9adb3', { tile: [0.14, 0.14], kind: 'metal', tex: 'gearsteel', color: [0.86, 0.88, 0.92], rough: 0.62, wear: [0.75, 0.55, 0.85], wearColor: [0.96, 0.97, 1.0], tess: 0 }),  // machined steel
  beam_grip:      M('#121214', { tile: [0.09, 0.09], kind: 'wood', tex: 'gearleather', color: [0.04, 0.04, 0.045], rough: 0.8, wear: [0.5, 0, 0.8], tess: 0 }),                          // the black ridged grip, the dark of the windows
  beam_brass:     M('#b48c48', { tile: [0.12, 0.12], kind: 'metal', tex: 'gearbrass', color: [1.02, 0.86, 0.6], rough: 0.7, wear: [0.9, 0.6, 0.9], wearColor: [1.0, 0.9, 0.58], tess: 0 }),       // collars, the emitter's ring, the stud
  katana_steel:   M('#7c8086', { tile: [0.07, 0.28], kind: 'metal', tex: 'bladesteel', color: [0.48, 0.5, 0.54], rough: 0.6, wear: [0.35, 0.6, 0.6], wearColor: [0.92, 0.94, 0.98], tess: 0 }),     // the polished body of the blade, dark and wet-looking
  katana_hamon:   M('#e4e5e6', { tile: [0.07, 0.28], kind: 'metal', tex: 'bladesteel', color: [1.3, 1.3, 1.27], rough: 2.6, wear: [0.15, 0.5, 0.4], wearColor: [1.0, 1.0, 1.0], tess: 0 }),       // the hardened edge: frosted, paler
  tsuba_iron:     M('#2b2522', { tile: [0.14, 0.14], kind: 'metal', tex: 'gearsteel', color: [0.11, 0.085, 0.07], rough: 1.9, wear: [0.9, 0.5, 0.9], wearColor: [0.42, 0.34, 0.27], tess: 0 }),       // the guard, collar and cap: iron with a brown-black patina
  katana_ito:     M('#1e1c2a', { tile: [1, 1], kind: 'wood', flat: true, metal: 0, rough: 0.55, wear: [0.7, 0, 0.8], tess: 0 }),                                                          // the flat silk cord of the grip — its colour is its hex
  katana_same:    M('#e9e5da', { tile: [0.09, 0.09], kind: 'wood', tex: 'gearleather', color: [1.48, 1.44, 1.34], rough: 0.9, wear: [0.55, 0, 0.7], tess: 0 }),                         // white ray-skin under the cord
  habaki_gold:    M('#cfa04a', { tile: [0.12, 0.12], kind: 'metal', tex: 'gearbrass', color: [1.22, 1.0, 0.64], rough: 0.6, wear: [0.8, 0.6, 0.9], wearColor: [1.0, 0.9, 0.58], tess: 0 }),        // the collar, washers, the flowers under the cord, the inlay
  jian_steel:     M('#a2a6ac', { tile: [0.07, 0.28], kind: 'metal', tex: 'bladesteel', color: [0.78, 0.8, 0.84], rough: 1.1, wear: [0.5, 0.85, 0.7], wearColor: [0.97, 0.98, 1.0], tess: 0 }),
  jian_bronze:    M('#8a6233', { tile: [0.12, 0.12], kind: 'metal', tex: 'gearbrass', color: [0.66, 0.47, 0.3], rough: 1.15, wear: [1.0, 0.7, 0.95], wearColor: [0.98, 0.76, 0.46], tess: 0 }),       // guard, ferrules, pommel, the seven stars
  jian_grip:      M('#2a2220', { tile: [0.3, 0.3], kind: 'wood', tex: 'rope', color: [0.22, 0.17, 0.16], rough: 0.9, wear: [0.9, 0, 0.9], tess: 0 }),                                    // cord wound close
  jian_tassel:    M('#9c1a16', { tile: [1, 1], kind: 'wood', flat: true, metal: 0, rough: 0.62, wear: [0.6, 0, 0.7], tess: 0 }),                                                         // red silk — its colour is its hex
  khopesh_bronze: M('#7e5532', { tile: [0.12, 0.12], kind: 'metal', tex: 'gearbrass', color: [0.62, 0.42, 0.3], rough: 1.35, wear: [1.0, 0.75, 0.95], wearColor: [0.95, 0.68, 0.42], tess: 0 }),    // arsenical bronze, dark with handling
  khopesh_edge:   M('#d29a64', { tile: [0.12, 0.12], kind: 'metal', tex: 'gearbrass', color: [0.98, 0.72, 0.52], rough: 0.62, wear: [0.3, 0.5, 0.5], wearColor: [1.0, 0.84, 0.62], tess: 0 }),      // the edge, ground bright
  hammer_head:    M('#3a3b3e', { tile: [0.14, 0.14], kind: 'metal', tex: 'gearsteel', color: [0.21, 0.21, 0.225], rough: 1.5, wear: [0.95, 0.8, 0.95], wearColor: [0.72, 0.72, 0.75], tess: 0 }),    // forged iron, its arrises rubbed bright
  hammer_rune:    M('#c9ced6', { tile: [1, 1], kind: 'metal', flat: true, metal: 1, rough: 0.3, wear: [0.3, 0, 0.5], tess: 0 }),                                                         // silver laid in the iron — its colour is its hex; give it emit to make it glow
  staff_iron:     M('#1c0907', { tile: [0.5, 0.5], kind: 'metal', tex: 'kingenamel', color: [0.072, 0.016, 0.013], rough: 1.0, wear: [0.6, 0.45, 0.85], wearColor: [0.26, 0.2, 0.19], tess: 0 }),   // iron under a red lacquer so dark it is nearly black
  staff_gold:     M('#d8a845', { tile: [0.12, 0.12], kind: 'metal', tex: 'gearbrass', color: [1.25, 1.02, 0.62], rough: 0.55, wear: [0.85, 0.6, 0.9], wearColor: [1.0, 0.9, 0.6], tess: 0 }),
  round_bronze:   M('#5e3f27', { tile: [0.12, 0.12], kind: 'metal', tex: 'gearbrass', color: [0.42, 0.26, 0.18], rough: 1.65, wear: [1.0, 0.8, 0.95], wearColor: [0.86, 0.58, 0.36], tess: 0 }),        // the shield's face: old bronze, dark, bright only where it is rubbed
  round_boss:     M('#74512f', { tile: [0.12, 0.12], kind: 'metal', tex: 'gearbrass', color: [0.54, 0.36, 0.24], rough: 1.3, wear: [1.0, 0.55, 0.95], wearColor: [0.96, 0.7, 0.44], tess: 0 }),       // the gorgon: the same bronze, its high places polished by hands
  round_rim:      M('#573a24', { tile: [0.12, 0.12], kind: 'metal', tex: 'gearbrass', color: [0.4, 0.25, 0.17], rough: 1.6, wear: [1.0, 0.7, 0.95], wearColor: [0.88, 0.6, 0.38], tess: 0 }),       // the rim, its cable, the mounts and band behind
};
export const matList = Object.keys(MATS);
