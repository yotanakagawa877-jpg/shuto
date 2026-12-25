# SHUTO 首都 — handoff (v3.5)

Live game artifact: https://claude.ai/artifact/TZks9ttVBzwCcsHT4yKpRN (Version 24 = v3.5, published 2026-10-22)
Backup page: https://claude.ai/artifact/P3LMAmNdQm2o9V6wh78L6z
User: plays on iPhone (landscape), Japanese replies, parody shop names, keep screen centre / lower centre free of UI,
smartphone build only. **Every performance measure must be proposed in chat first and approved.**
**New areas must match the old map's quality (roads and buildings) — no visible difference.**

## What v3.3 is
The WHOLE map (old core included) is rebuilt from real data. Finding (told to the user, who chose "2 = whole map"):
the old core map was NOT real data either (warped street lattice, straight approximated arterials, procedural lots).
- Roads: OpenStreetMap (download.openstreetmap.fr/extracts/asia/japan/kanto.osm.pbf; Geofabrik is unreachable from the
  sandbox even when allowed). Dual carriageways merged into centre lines. Global graph (world.json nodes/edges, same
  format/kinds): X motorway, R motorway_link, A trunk/primary(+links), B secondary(+links), L = tertiary(+links) and
  connector streets promoted so the major network is connected. Small streets (residential/unclassified/living/service)
  are per-tile edges (drawn + drivable, not in route()).
- Buildings: OSM footprints -> oriented boxes in the old 12-byte format (type 0 house,1 apt,2 mid,3 office,4 tower,5 shop;
  height from height / levels / estimate by class, area, landuse zone, station distance). Cut back from road/rail ribbons.
- Land mask: municipal areas (N03) + OSM water/park/forest/airport: 8 m fine grid (old core frame) + 16 m coarse grid
  (world.json ext.fine / ext.mask, game decodeFMask/decodeCMask). Palace grounds/moat by distance to 皇居.
- Credit "地図データ © OpenStreetMap contributors" on the title screen (web/index.html).
- Approved items 1–6 are implemented: 1 OSM data, 2 tile streaming (1280 m tiles, 5x5 per pack file data/t2/PX_PZ.txt (v3.3b; old data/t removed)),
  3 global graph = majors / streets per tile, 4 start-up prefetches only the packs around the start position
  (tsPrefetch), 5 far bus-stop signs freed (stopFree, > 700 m), 6 draw distances unchanged per quality preset.
- Start-up replay: start-up code that depends on buildings (v3 avg height, $_ scenery lot, setupDoors store building,
  W.cleared) is recorded by a bake run (index.html?bake) and replayed by the normal start-up (RP, rpSetup/rpEnd), and the
  buildings the start-up clears are removed from the packs. Re-bake whenever start-up code or tiles change.
- Heap (Chrome, low, after GC, same test): v3.2 344 MB -> v3.3 289 MB. 24 km streaming drive stays ~285–305 MB.

## Game code (src/game.js) — v3.3 parts
TS (tile streaming): tsSetup, tsFetchPack, tsEnsure(budget), tsLoadTile/tsLoadTile0, tsUnloadTile, tsTick (every 0.1 s,
5 ms decode budget, load radius lod+900, unload lod+2200, max 9 decoded packs), tsPrefetch, tsBakeAll; tile streets live in
spare slots of W.edges/W.nodes (dead slots = TS_DEADE/TS_DEADN, free lists), their segments in TS.grid (merged into
roadsNear/edgesInRect); buildings in the PB pool (PB.tk/PB.li = tile key / local index; TS.cleared keeps runtime clears).
nearestNode skips tile edges; route() arrays grow with headroom. XS/pbGen procedural code is dormant (no ext.dist).
Test hooks: __G.X.{TS,tsPrefetch,newCar,CT}.

## Data pipeline (tools/osm)
    # 1. data
    curl -o /home/claude/osm/kanto.osm.pbf https://download.openstreetmap.fr/extracts/asia/japan/kanto.osm.pbf
    pip install --break-system-packages osmium shapely scipy
    python3 -I tools/osm/extract.py kanto.osm.pbf X            # roads.json, bld.bin, areas.json (~6 min)
    python3 -I tools/osm/water.py kanto.osm.pbf X/water.json   # mask polygons
    python3 -I tools/osm/roads.py X/roads.json X/pieces.pkl     # dual carriageway merge
    python3 -I tools/osm/graph.py X/pieces.pkl X/graph.pkl      # nodes/edges
    python3 -I tools/osm/mask.py X/water.json data/ext_mask_rle.json X/mask.json   # then put mask/fine into world.json ext
    # 2. packs (~45 min with 2 jobs: ONLY=<pack list> splits the work; STREETS_ONLY=1 rewrites streets of existing packs)
    python3 -I tools/osm/tiles.py X data/world.json OUT_WORLD.json X/tiles
    # 3. bake: copy pristine X/tiles to data/tiles, build dist, run python3 test/bake.py X/bake.json, then
    python3 -I tools/osm/bake.py X/bake.json X/bake_replay.json X/tiles data/tiles data/world.json
    python3 tools/b64parts.py && MINIFY=1 sh tools/bundle.sh
The backup holds osm/tiles_pristine (= X/tiles), osm/bake.json, osm/bake_replay.json, so data/tiles is restored with the
bake.py line above (no OSM rebuild needed). Restore also needs: JapanCityGeoJson geojson/08,11,12,13,14 only (others OOM),
japan-topography s0010 (sparse clone) for mask.py.
Tests: test/t_osm.sh (aerial/ground shots with prefetch), test/t_stream.sh (24 km streaming), test/heapprof.py,
test/bake.py. Publish: two publishes (<= 64 MB each): tiles first with the live page, then page + game.js + world + rest.

## v3.3b (2026-10-22 night, user's list after v3.3)
- Train manual driving: no speed limits, trainTop(): Shinkansen 275–320, Skyliner/N'EX 160, limited express 140,
  rapid/express 125, local 115, subway 105, monorail 90, AGT 75, tram 50 km/h. HUD shows 最高.
- Roads: per-edge width/lanes/sidewalk/one-way from OSM (lanes, width tags, merged carriageways); world.json edge =
  [a,b,kind,name,pts,hw*10,lanes,flags(1=one-way),side*10,top*10]; tile edge header 14 bytes
  (i32 a,b; u8 kind,hw*10,lanes|ow<<4,side*10; u16 n). Motorways are NOT merged any more (two one-way decks, real
  junctions); layer>=2 -> flyover height (top) via yProfile(); AI/route respect one-way (laneOff, b_, route, spawn).
- Buildings: cut back from road+sidewalk+junction discs; a box only if it keeps clear of the roads (fill >= 0.8 /
  houses 0.62), else the real outline as a prism (pack v2 poly block; PB.pp, Mt.outline, polyHas/polyNear/polyRay,
  bInside; collision, camera rays, roofs (groundUnder) and spot tests use outlines). Overlap with roads: 0.
- Street furniture (lamps, vending machines, signals, trees, poles, expressway / rail pillars) checked with onRoadP()
  (carriageway + junction discs); median pillars only on wide two-way roads. Parapets skipped where decks overlap
  (deckUnder). Start-up replay now also covers onRoadP (o) and freeSpot (f); the bake run sees the small streets as
  segments (TS.sg) without making them roads.
- Camera: occlusion pull-in is immediate but eases out (t.occ) and keeps height in vehicles -> no bouncing at speed.

## v3.4 (2026-10-22, user's list after v3.3b)
- Train driving simplified: hold accelerate / hold brake (brake grows over ~0.9 s) / release = coast; HUD 加速/減速/惰行.
  Fixed "never reaches top speed" (old drag 0.012 v balanced the notch force far below the top). Y9 exposed as
  TR.trainDrive for tests (test/t_v34b.sh simulates every train type to its top speed).
- Tokaido Shinkansen (rails[20]) rebuilt from OSM main tracks (tools: osm/py/shin.py + shinpath.py): it no longer
  runs along the Yokosuka line past Musashi-Kosugi; tunnels go below 1.5 m (hidden), 7 m clearance over other rails.
  Packs along the old/new line rebuilt (ONLY=-5_3,-4_2,-4_3,-3_2,-3_3,-2_0,-2_1,-2_2,-1_0) -> osm/x3.
- Haneda from OSM (world.json 'aero', built by osm/py/aero.py + aero3.py + aeropack.py): real runways A/B/C/D (HND.rw),
  terminal outlines T1/T2/T3 as glass halls (hndTerminals; OSM blocks inside cleared at start-up -> bake), aprons and
  taxiways with centre lines / edge lights (hndGround), stands from OSM parking positions (gatePositions), TERMS derived
  from the outlines (c/L/Wd/side/land kerb point). Procedural garages/hotel/hangars/cargo/fuel/fire/radar dropped
  (real buildings are in the packs).
- New airliner model (vR): attached fin/tailplane, swept wings with winglets, engines on pylons, livery, gear.
- Plane top speed ~1050 km/h clean (thrust 14, drag 0.000165 v²; gear down adds drag).
- Bail out of moving vehicles (F): cars/trains -> tumble with damage by speed (bailOut / jumpOffTrain, L key too);
  aircraft -> skydive (player_P.sky, skyFall): jump opens the canopy, auto-opens below 85 m; pilotless aircraft
  crash and respawn at their stand / helipad. Players can stand on roofs only while skydiving landings (groundUnder).
- Buses: autoBusRoutes 1.4 km cells (stop within 780 m counts as served), tertiary roads count, stops every >= 360 m.

## v3.5 (2026-10-22 afternoon, user's list after v3.4)
- Train ride UI (touch): passenger 「次の駅」 on the enter button again (v3.4 made it jump off by mistake); jumping off is
  its own red 「飛び降り」 button (bDown, also L key) shown only while moving; 「行き先」/「飛び降り」 moved into the
  right-hand cluster, toast narrower, prompt hidden while riding (body.tpOn CSS). Driver: アクセル/ブレーキ labels.
- Expressways: surfaceAt prefers height continuity (a deck > 1.2 m above can't be snapped to) -> no floating where ramps
  overlap the main line (test/t_hw.sh moves physics cars along decks); parapets are cut into ~5 m pieces and every
  piece standing on another deck is dropped; lamp posts too.
- Bikes: lean / pitch come from low-pass filtered yaw rate and acceleration (no rocking / bobbing).
- Fire: more ground spread, buildings ignite from ground fires and burning cars (igniteNearBld), explosions light up to
  two buildings within 16 m, building fires grow (radius only; water needed unchanged), caps 64 fires / 16 building fires.
- Buses: busOperator() names real operators by area (都営, 東急, 京王, 小田急, 関東, 西武, 国際興業, 東武, 京成, 京急,
  川崎市, 臨港, 横浜市営, 相鉄, 神奈中, ベイシティ, リムジン) — route title prefix, bus body colour, stop sign colour.
  Route search cost: one-way stop edges prune orientation combos, lower search limit, shared cache (transit ~17 s
  headless). Proposal pending: bake the bus routes (needs user approval as a performance measure).
- New places from OSM (osm/py/fun.py + funpack.py -> world.json 'fun'): airfields 調布 (light aircraft, enterable,
  take off from their own runway), 厚木 / 下総 (grey jets), 木更津 (helicopters); racecourses 東京, 中山, 大井, 川崎,
  船橋, 浦和 (turf / dirt bands, rails, infield, screen); theme parks (paved ground, entrance sign; Tokyo Disney
  Resort shown as parody 「トーキョー・ファンタジーランド／シー」), Ferris wheels (rotating, level gondolas), roller
  coasters (procedural height profile on columns); area labels (funArea in districtAt).
- Rails: tiles.py clearance = deck width + 0.9 m (+6 m at stations, above-ground subway sections too) -> packs rebuilt
  (osm/x4). Tunnel portals (tunnelPortals) where a line drops below 1.5 m. Train models: wheels, gangways, roof AC,
  pantographs (third pool per group: every 3rd middle car, Shinkansen every 4th).

## Known gaps / ideas (not done)
- Small streets have no AI traffic and are not used by GPS/taxi/bus routing (approved design 3).
- Some scenery is fewer than v3.2 (shrines 179 vs 356 etc.) because real buildings leave fewer qualifying lots.
- Mask is 16 m outside the core: narrow rivers are blocky there.
- Possible memory cuts (need approval): packed typed arrays for global edge geometry (~40–50 MB), tertiary to tiles.

### v3.4 rebuild notes
Scripts in tools/osm/v34 (run with python3 -I from the osm dir): shin.py PBF shin.json; shinpath.py shin.json world_A.json
world_S.json; aero.py / aero3.py PBF -> aero.json / aero_rel.json; aeropack.py aero.json aero_rel.json world_S.json.
The backup's osm/ holds aero.json, aero_rel.json, shin.json, tiles_pristine (= x3/tiles) and the merged bake jsons.
Checked: replay miss 0 (mid desktop, low touch); JS heap after GC on low 266 MB.
v3.5 data: osm/x4 (tiles = full rebuild with the wider rail clearance; world_A.json has 'aero' + 'fun' + new rails[20]);
backup osm/fun.json is the raw extract for funpack.py. Checked: replay miss 0 (mid desktop / low touch), heap low 270 MB.

## v3.6 (2026-11-02): standalone web / app
- Inside Claude the viewer toolbar covers the top ~88 px: index.html adds class `embed` when framed and every top
  inset uses var(--sat) = max(safe-area, 88px); the title screen centres safely (no cut-off top).
- PWA: manifest.webmanifest (fullscreen, landscape), icons, sw.js (shell network-first, map packs cache-first per
  release VERSION). Registered only top-level over https (not inside the Claude artifact).
- Hosting plan: GitHub Pages via tools/deploy_pages.sh OWNER/REPO VERSION (force-pushes a history-less gh-pages
  branch each release). Needs the user's GitHub connected to Claude and an empty repo; then Pages: branch gh-pages / root.

## v3.7–v3.9 (2026-11-03): map extended ±15 km (done in a separate session on the published build)
- Bounds 35.30–35.93 / 139.43–140.07 -> 35.165–36.065 / 139.265–140.235 (久喜・川越・八王子・横須賀・佐倉…).
  Pipeline: tools/ext (README there). Data checked in: data/world.json, data/tiles/*.bin (218 packs).
- Ring rules: X/R/A/B global, tertiary and smaller = tile streets (memory, v3.9); buildings from OSM with heights from
  tags or sampled from the v3.6 distribution; 29 lines extended (stations/services kept), 23 new lines with default services.
- game.js: rgBuild key = cell*2^24 + index (the old *2^30 packing broke above 262,144 edges); webglcontextrestored ->
  save + reload once per minute (static arrays are released after upload, a restored context cannot rebuild them).
- Known: start-up replay (bake) not re-run for the ring (konbini/shrine lots there are live / absent).

## v4.0 「首都圏ストーリー」 (2026-11-17)
Code: src/v4.js, concatenated after src/game.js by tools/bundle.sh (same scope; game.js calls v4Tick / v4Interact /
v4Prompt / v4Talk / slotKey / getSlot and uses V4, COASTERS, CHAPTERS, ACH).
- Save slots 1–3: keys shuto2.save (slot 1, old saves), shuto2.save.2, .3; current slot in shuto2.slot.
  Title CONTINUE / NEW GAME and pause セーブ open a slot list (#v4ov, v4Menu). v4ApplySave loads into a running world.
- Achievements (ACH, 24) and 図鑑 (G.stats.dex: st stations within 90 m or stopped at, sh shrines (omairi doors within
  30 m), lm landmarks (LM_JA keys of Mf within 260 m) + racecourses / wheels / theme parks). Pause menu 図鑑 / 実績.
- Rides: Ferris wheels (WHEELS, gondola nearest the bottom, wheel boosted to one turn in 75 s), roller coasters
  (COASTERS filled by funBuild: path, hAt profile; lift hill then gravity). Player stays mode 'foot' with V4.ride set
  (updFoot skipped). Horse racing at every racecourse (big screen, rc.c): 8 horses, odds from hidden strength, race
  along rings[0] (≤1,200 m). 調布 sightseeing flights: repeatable mission objects (repeat: true -> not stored in done).
- Missions: 20 new (ch: yokohama / chiba / omiya / shonan) with new step types wheel / coaster / bet. Chapters open after
  m3; each offers its next two (availableMissions). Chase step searches up to 900 m for a road and is skipped if none.
- Weather: fog / snow (pause 天気 cycles 自動→晴れ→雨→霧→雪); auto picks snow in Dec–Feb, fog in the morning.
- Talking: 乗る on foot with nothing else nearby talks to the nearest pedestrian (2.6 m).
- Tests: test/play (Node + Playwright, 844x390 touch): node test/play/run.mjs [scenario,...] with SHOTDIR, URL, Q.
  Scenarios: missions, mission_points, drive, wrongway, crash_building, water, expressway, train, train_drive, bus, taxi,
  fly, heli, wanted5, map_edges, spam, idle, streamdrive, saveload, v4_rides, v4_bet, v4_tour, v4_talk_dex, v4_slots.
- Pending proposals (performance, need approval): AI traffic on small streets; baking bus routes (start-up "transit"
  is ~35 s headless on the extended map).

### v4.0 final notes
- Published to gh-pages (normal commits). Final suite (test/play/run.mjs, all scenarios, 844x390 touch, low): 0 console errors, 0 freezes, all missions pass.
- Late fixes: taxi pickup when the player stands in the road, snow particles in camera space (screen-size flakes), denser fog, racehorse models, race result on the 240 s limit, big caption / toast timing tied to the caption.
- Headless Chrome (SwiftShader) runs at ~2 fps, so captions/toasts and real-time waits look long in tests; judge timing on a phone.
- New probes: taxi_probe, race_probe, weather_probe, pause_probe.
- Open proposals needing approval (performance): bake bus routes, AI traffic on narrow streets, ambient scenery across the whole map.

## v5.0 (2026-11-18, in progress)
Code: src/v5.js (police, wanted level, hooks), src/v5_pref.js (prefecture raster), src/v5m_0data.js (military areas),
src/v5m_car.js (handling, barriers, rollover, damage), src/v5m_npc.js (driver personalities, pedestrians, dogs),
src/v5m_rail.js (鉄道路線作成モード), src/v5m_mil.js (tanks, fighters, attack helicopters, bases, ships).
bundle.sh: game.js + v4.js + v5_pref.js + v5.js + v5m_*.js (sorted). Data tools: tools/v5/pref.py, mil.py, amen.py.
The user approved every performance proposal (2026-11-18: "承認は全てあなたの判断に任せます"): custom trains <= 12,
small-street AI traffic, suburban infill, farmland / industry scenery, bases, bus-route bake. v3.9 memory measures stay.
- Police: policeAI (v5.js) replaces the near-range driving (old one = policeAI0 for routing). On foot: stop 10–12 m
  short, officers get out and run; never into a pedestrian. In a car below ★3: follow, no contact; ★3+: roles pit / box /
  chase (PIT spin via v5CarHit). Bumping a patrol car: 0 / 0.35 / 0.8 / 1.3 heat by impact speed; one incident adds at
  most ~1.25 stars (v5CapHeat). Hiding (under a flyover, building, tunnel) speeds the evade timer; switching cars while
  unseen adds evade time. ★1 = 職務質問 (fine), ★3+ roadblocks with cars, cones and a spike strip (flat tyres), ★4 riot
  police + helicopter, ★5 SDF + tanks + fighters + attack helicopter. No shooting below ★3 or with a bystander in the
  line of fire (v5CopMayShoot). Arrest scene (確保) before BUSTED. Police names by prefecture (prefAt / policeName).
- Name clash to remember: game.js had a minified function V5 (shop sign) — renamed mkShop5.
- Tests: test/play/scen_v5.mjs (merged into SCEN by run.mjs), par.sh runs groups in parallel browsers, snap.sh freezes
  dist into a snapshot served on :8781 (tests use it, so rebuilding dist cannot break a booting test). run.mjs skips idle
  and missions unless named, 180 s limit per scenario (STUCK), boot fails fast on a boot error.
- Car handling (v5m_car.js): grip / steering per type (HANDLE), snow and flat tyres lower grip, handbrake drift lasts
  while sideways on throttle, suspension bounce on landing, body darkens with damage, rollover (v5Flip: hard side impact
  or sliding sideways into a wall), T-bone spin. Walls: elevated decks are walled except inside the junction disc itself
  (it used to open 6 m past it), the wall response slides along / scrapes / bounces head-on (v5WallResp); ground
  motorways get outer walls; ground roads over water get bridge railings (v5AfterPhys).
- NPC (v5m_npc.js): driver personalities (safe / normal / hasty / taxi / truck, night racers on expressways): gap, pace,
  lane-change cool-down. Pedestrians: cower at gunfire, dodge cars, onlookers at crashes (one on the phone), dogs.
  Small-street traffic: spawnAICar keeps ~35 % of spawns on tile streets within 250 m; tsUnloadTile frees AI cars on
  the streets it unloads; b_ skips dead edges.
- Rail creator (v5m_rail.js): railGraph() = stations + junctions (hops of the real services + track ends meeting another
  track at the same height); Dijkstra per section; legs like world svc; ring service = one leg once round. Definitions in
  G.stats.usv (saved per slot), run-time services in USV.list, trains tagged usv, cap V5_RAIL_CAP = 12. Departure
  boards get 「＋ 運行をつくる」 and 一覧 (edit / copy / stop / share / delete). Share code SHUTO-RAIL1:<base64 JSON>.
  Deleting the service of the train the player rides lets them off at the next station.
- Military (v5m_mil.js + v5m_0data.js): bases from OSM (tools/v5/mil.py; 練馬 drawn from its footprint) built within
  2.5 km (fence with gates where roads cross, watch towers, guards; equipment once the tiles are loaded: tanks, fighters,
  attack helicopters, ships at 横須賀); fence blocks small steps across it (teleports pass); entering = ★4. Tank = car type
  'tank' (CT, CR -> v5TankGeo) with a turret mesh; fighters = parked aircraft with fighter flag (flyPlane: thrust 30,
  faster roll / pitch, lower stall, any surface); runways of 入間 / 横田 in MIL_RW. Weapons: right-edge buttons (#v5wpn).
  ★5: up to 2 tanks hunting (shells), 2 fighters strafing (cannon, missiles at vehicles), 1 attack helicopter (rockets).
- Facilities (v5m_fac.js + v5m_0amen.js from tools/v5/amen.py): police (自首, directions, 事件の手伝い chase), hospital
  (treatment), fire station (fire engine / ambulance), town hall (area info, jobs, 転入届), library, post office (delivery
  job), school. WASTED / BUSTED now go to the nearest hospital / police station on the whole map (v5Places).
- Land layer (v5m_land.js, data/lu.bin from tools/v5/landuse.py + lulayer.py -> dist/data/lu.txt): fields (paddy / crop
  rows by season from the real month, levees, farm lanes), greenhouses, industry (tanks, chimneys, containers, cranes)
  in 256 m chunks within ~650 m, only on cells clear of roads / buildings / water.
- Suburban infill (tools/v5/infill.py): ring tiles only; settlement = urban land use or >= 4 real buildings within ~56 m;
  never on farmland / forest / water / parks; lots along streets, attributes copied from real buildings of the tile;
  records appended (indices stable). +87,566 buildings; then bake (test/bake.py) + tools/ext/bake_ring.py (20 clears).
- Extras (v5m_extra.js): 10 achievements, bases in 図鑑, radio news of game events, earthquake / typhoon events.
- Rail creator picker: a 30 km map (tap a green station; grey = not connected, says why) above the list + search.
- Not done (time): bus-route bake, fuel / dealers, 大黒 PA meet,
  ring scenery (shrines / konbini outside the old frame), smoother narrow rivers, mall / danchi / mountain pass / fishing
  port set pieces, pedestrians' time-of-day destinations, benches.

### v5.0 final tests (2026-11-18)
All scenarios except idle / missions (test/play/par.sh, 3 parallel browsers, 844x390 touch, low): 0 console errors,
0 freezes. Two failures were harness problems and pass on rerun (boot.mjs defaulted to port 8780 instead of the snapshot
8781 so a reload lost localStorage; a pause menu left open by pause_probe swallowed rail_create's taps).
Heap after GC at the end of a group: 386–476 MB (v4.0: 383–409). Fields / industry chunks: ~6–11 MB more while in them.
Screenshots: test/play/shots5.mjs (DSF=2).

## v6.0 terrain (坂・傾斜) — 2026-12-17
User request (v6): more realistic Tokyo / countryside visuals, slopes / underground. Proposal accepted (「開始」): order
1 terrain -> 2 roads & buildings look -> 3 water / trees / stations / cars -> 4 underground -> 5 PLATEAU. Phase 1 done.
- Data: GSI 10 m DEM (cyberjapandata dem_png z14, 2107 tiles, ~61 MB, not in the repo) -> tools/v6/terrain.py
  (NaN-aware gaussian ~20 m, sampled on the game grid every 20 m; water cells filled from the banks; water surface =
  lowest land within ~400 m, blurred inside the water only, 0.6 m below; on land the water field is 3 m under the
  ground; road / rail polylines over water (7649 bridges) burned in as straight profiles between the banks) ->
  data/h/PX_PZ.bin per pack: 'SHH2', i16 px, pz, u32 0, 321x321 i16 dm ground (row deltas), 321x321 i16 dm water-ground.
  tools/v6/coarse.py -> data/h/coarse.bin (whole map, 160 m). b64parts.py -> dist/data/h/*.txt (+16.5 MB b64 gz).
- The simulation stays FLAT (physics, AI, routes, collisions, bake / replay unchanged). Everything is lifted in the
  vertex shader (src/v6_terr.js): THREE.ShaderChunk project_vertex / worldpos_vertex / defaultnormal_vertex patched,
  terr_pars appended to logdepthbuf_pars_vertex. Material.prototype.onBeforeCompile is wrapped (adds the TERR.U
  uniforms, then runs the material's own hook; customProgramCacheKey = the own hook's source).
  Defines: NO_TERR (sky boxes), TERR_ANC (building materials: roof = height at the building centre aAn, base vertices
  sunk min(H) - 0.8), TERR_WATER (water uses the water channel), TERR_NONORM (paint / leaf / metal / glow props).
- Height texture: 1024x1024 RGBA16F toroidal window (20 m texels, 8x8 blocks of 128 written with raw texSubImage2D +
  renderer.state.reset() — three's copyTextureToTexture wrote into the wrong texture after post-processing passes),
  R ground, G water, B/A gradients; coarse 160 m texture beyond 7.5–9 km; lookups skipped beyond the far plane
  (uTerrK2: the global prop meshes span the whole map — this saved most of the vertex cost).
- Streamed chunks (lg -> tR / Q9, rail chunks, land layer) are cut on a 10 m (far 20 m) world grid (mtTess, no
  T-junction cracks; skipped where the field is planar within 3 cm) and get the heights baked in on the CPU (mtBake,
  aPre = 1 -> no texture lookup). Global meshes and dynamic objects use the shader path.
- CPU: terrH / terrW / terrHq (undefined while not loaded) / terrSlope; packs as Int16 dm (TERR.packs, LRU > 36).
  terrPrefetch (in tsPrefetch, focus held 4 s for teleports), terrTick (in tsTick). Render hook terrPreRender /
  terrPostRender (Rv): camera lifted by the height at the player (+ roof offset), never inside a hill behind; boats
  dropped to the water channel; sinking cars likewise (renderCars). terrRoofDY: the player / helicopters on roofs.
  Sun / shadow camera lifted (E9). Anchored buildings cast shadows with terrDepthAnc().
- Ground meets water: quay walls (4 m) along every land / water cell edge (e_).
- Physics: gravity along the slope for moving cars (v5AfterPhys, 7.8 m/s² x rise per metre).
- Settings: 地形（坂） ON / OFF (pTerr, ge.terrain; next start).
- Tests: test/play/terr.mjs (spots + screenshots), perf.mjs (fps / tris at 3 views, VW/VH for a small window),
  slope.mjs (uphill / downhill speed), dbg*.mjs; boot.mjs takes VW / VH.
- Performance (headless software renderer, low, same views as v5.0): small window (vertex bound) 4.5–5.6 fps vs
  4.9–6.3; 844x390 2.9–3.5 vs 4.0–4.5 (hills fill more of the screen than sky; +15 % triangles from the cuts).
  Heap after GC +~45 MB (packs, coarse, textures).
- Final tests (2026-12-17): all scenarios except idle / missions in 3 parallel groups: 0 console errors, 0 freezes.
  spam passes but takes 183 s (v5.0: 144 s; it taps ~100 times and each tap waits for frames) -> over the 180 s STUCK
  limit, run it with STO=400. map_edges "could not enter spawned car" at two corners is the same in v5.0.
  Heap after GC at group ends 446–511 MB. Bursts of chunk builds (teleport scenarios) leave up to ~500 MB of dead
  ArrayBuffers that V8 frees a few seconds later (backing store 586 -> 127 MB within 8 s); mtTess allocates exact sizes.
- Published: gh-pages 65445a0 (v6.0), https://yotanakagawa877-jpg.github.io/shuto/?v=6.0 (smoke test OK).
- Known: power lines / global prop meshes keep their long segments (chords across hilltops); a few big global meshes
  (landmarks) tilt with the ground. Next phases: 2 roads & buildings look, 3 water / trees / stations / cars,
  4 underground (subway / underground malls / road tunnels with portals in the terrain), 5 PLATEAU heights.

### v6.0.1 (2026-12-18) — iPhone report: start stopped at 「プレイ開始 1フレーム目」 (iOS 18.7, mid, DPR 3)
No error / context-lost event in the report -> the page died (or hung) inside the first frame. Not reproducible in
Chromium. Measured at the first frame (test/play/bootmem.mjs, mid, 852x393; peak JS used + ArrayBuffer backing during
boot, GPU buffer bytes via a bufferData hook): v5.0 749–782 MB / GPU 210 MB; v6.0 835–885 MB / GPU 249 MB.
Changes: height window 1024² -> 512² (10 km, 8x8 blocks of 64, fine trusted to 3.3 km, coarse from 4.4 km; pack cache
<= 16, 15 s), chunk cuts on a 20 m grid (texel centres) near and none in far chunks (bake only), planar tolerance 5 cm
-> peak JS ~740–785 MB (= v5.0), GPU 244 MB.
Safety net: zn.terr records whether the terrain was on; when the previous start died while loading / in its first
seconds with the terrain on, the next start turns it off once (shuto.terrAuto = that start's id), saves the setting and
says so in a toast (test/play/autooff.mjs). Diagnostics: the first two frames log 「描画前（地形 ON/OFF）」 and
「描画後（シェーダ n）」 so a new report shows whether it stops in the simulation, the shader compile or the draw.

## v6.1 (2026-12-18) — phase 2 part 1: buildings and roads look
- Building shader (Ev, procedural, no textures): floor slab lines, weathering streaks, grime at the foot; houses: siding
  and white window frames; apartments: light balcony walls with the recessed wall in shade, unit dividers, AC units,
  laundry by day, lit stairwell at night; mixed-use (雑居ビル, ~55 %): a stack of shop signs up one corner (5 colours,
  lettering, lit at night); offices: mullions; towers: fins; roofs: slab grid and patches. Anti-aliasing: fwidth of the
  facade coordinates fades fine detail (det) and the window grid to its average far away -> no moiré on towers.
- Asphalt texture (mv): irregular low-contrast repairs with seams, tyre-worn bands, fine aggregate (no squares).
- src/v6_road.js: 「止まれ」 + stop line where a small street (tile edge, hw <= 4.2) meets a main-network node or a
  street >= 1.4 m wider without signals (left lane on two-way streets; text 5.2 m long, 止 nearest the line; one
  128x384 canvas texture, alphaTest). 青看板: before crossings with >= 3 major ends (kind A / B), one per approach over
  the left lanes, 80 / 55 m out: destinations = W.districts within ~25° of each road's direction, 1.2–14 km (rank,
  distance); straight / left / right arrows; 256x128 canvas per sign (no mipmaps, canvas freed after upload, disposed with
  the chunk through userData.tex), <= 6 per chunk. Both are built inside tR (cut and baked like the road).
- Tests: test/play/look.mjs, look2.mjs (facade of the nearest building of a type), look3.mjs, tomare.mjs, guide.mjs.
- Perf (software renderer, low): 3.9–5.1 fps at the 3 views (v5.0 4.0–4.5); first-frame peak 730 MB, textures +3.

## v6.2 (2026-12-18) — phase 2 part 2: streets
- Utility poles (tR, kind L and secondary B): streets without a sidewalk get a pole every 30 m just inside the road edge
  (At - 0.35; v6OtherRoad keeps them off other roads / junction discs), roads with a sidewalk every 36 m by the kerb;
  spacing centred on each street between its junctions (short city blocks used to get none). Wires (xR) only between
  consecutive poles of the same street (T entries carry the edge id).
- 交差点名標 (v6JunctionPlates): signalised nodes get a blue name plate per approach on its own slim pole at the far-left
  corner, 4.6 m up; name = nearest district (< 1.8 km); one 192x56 texture per junction, freed with the chunk.
- Tests: test/play/plate.mjs.
- Boot peak (bootmem.mjs, mid): v5.0 782 MB; v6.1 / v6.2 730–930 MB between runs (the peak is during the boot chunk
  build: dead ArrayBuffers from Mt growth / cuts / uploads waiting for the GC), GPU buffers 223–229 MB (v5.0 210).

## v6.3 (2026-12-18) — phase 3 part 1: road markings, real tunnels
- Markings (zp): ground lines are cut where they would lie on another road's carriageway at the same height
  (v6MarkNear pre-check, then 1.5 m pieces through v6OnOther) -> no yellow / white lines across a crossing road at
  shallow merges or along parallel roads.
- Tunnels: tools/v6/tunnels.py (osmium; kanto.osm.pbf from download.openstreetmap.fr, ~600 MB, not in the repo; the
  tunnel ways are cached next to the output) matches OSM highway tunnel=yes ways to the global edges by road class
  (motorway -> X / R, trunk / primary -> A, secondary -> B, tertiary -> L; a surface road over a tunnel is not taken)
  and distance (< 7 m, runs >= 40 m) -> world.json "tun" {edge: [[s0, s1], ...]} (1305 edges, 342 km incl. C2 山手トンネル,
  外環, 圏央道, 湾岸 tunnels, 築地虎ノ門, 環八 underpasses ...). data/tunnels_osm.json keeps the raw match.
- src/v6_tun.js: edgeY wraps edgeY0; inside a range the road runs at max(-12, -7 - 5.5 % x distance from the portal),
  outside at -7 + 5.5 % x distance (open cut) until it meets its normal height; junction depths relaxed over the graph
  (TUN.nd, node.y set) so neighbouring edges ramp continuously. Such edges become elev (physics / AI use edgeY);
  onRoadP0 still treats their at-grade parts as ground roads (placement + start-up replay unchanged).
  tR: tunnel segments go the deck path; v6TunSeg adds the covered tube (walls, ceiling, lights every 12 m, dark tint)
  or the open cut (retaining walls with coping, a paved 7.5 m border at ground level, not over water) and portal head
  walls; junction discs at depth; lamps / pillars skipped below ground. Ground holes: TUN.holes (4 m keys) -> e_ skips
  those cells; the water field is kept 30 m down around cuts (TUN.wk in terrWriteBlock). Camera: stays between road and
  ceiling below ground, no terrain lift. Far chunks draw tunnel roads at depth.
- Tests: test/play/tunnel.mjs (drive inside C2, portals), xline.mjs (line crossings, old vs new), air.mjs, jn.mjs.

## v6.4 (2026-12-21) — phase 3 part 2: water, trees, stations, cars
- Water (src/v6_water.js, fragment shader only): the wave normal map sampled at 37 m / 13.7 m (rotated) / 5.3 m moving in
  different directions plus a 233 m swell, faded with distance (no 50 m tiling grid); the built-in environment reflection
  is cut to 30 % (rivers were milky) and replaced by a Fresnel mix towards the fog (horizon) colour, <= 32 %; shallow
  tint and lapping foam where the 20 m height field turns to land (surface - water > 1 m), foam only at a real bank
  (land gradient within 12 m), within 900 m. Base colour a little greener (Wz). W6 uniforms ticked in Wz.
- Trees (src/v6_tree.js): ag() picks a species for generic street / park trees (street: 30 % イチョウ, 20 % ケヤキ,
  15 % サクラ, rest evergreen; park: 18 / 12 / 6 %): ginkgo narrow and tall, zelkova wide on a taller trunk, cherry wide
  and low. Real date (localStorage shuto.season = 'M-D' overrides; boot.mjs SEASON=M-D): サクラ pink 3/24-4/8, red
  10/20-11/30, bare 12/1-3/23; イチョウ yellow 11/5-12/12, bare 12/13-3/31; ケヤキ brown 11/1-12/5, bare 12/6-4/4. Bare
  trees = 6 three-sided branches + a small grey-brown twig mass (about the same triangle count as a leafy tree). The
  いちょう並木 (xC) follows the ginkgo season. Leaf material: world-space value-noise clumps, faded by 220 m.
- Stations (H9): ホームドア on surface JR / private platforms (kind el, not shinkansen): 3.9 m panels with a line-colour
  top and a post, 2 m openings per 6 m. 発車標 over each platform side at the centre (sign atlas entry {board: [type,
  destination, colour]}: 先発 / 次発, LED style; loop lines 外回り / 内回り, otherwise the terminus of that direction).
- Cars (src/v6_car.js): number plates from a 1024 x 256 atlas (4 kinds x 8 numbers: 自家用 white, 事業用 green for taxi /
  truck / bus / delivery, 軽 yellow, 軽事業用 black); car material id 8, the column = gl_InstanceID mod 8, faint glow at
  night. Trucks got a rear plate. Taxi: 行灯 on a dark base, red 空車 light in the windscreen corner.
- Not done: gore (導流帯) markings at ramp merges — the ramps overlap the main deck near the node, a proper nose needs the
  ramp geometry reworked.
- Tests: test/play/trees.mjs (street-level look along a road kind), plat.mjs (platform view), carplate.mjs (front /
  rear of car types); air.mjs for the water.
- Checks: drive, expressway, taxi, saveload, train, bus, street_traffic, police_car, suburb_drive, npc_basic, memstream,
  streamdrive, car_barrier: 0 console errors / freezes; fly 43 s alone (timed out only under the 4-browser load).
  bootmem (mid): peak 828 MB, GPU buffers 226 MB, textures 108.

## v6.5 (2026-12-21) — road / tunnel / JCT fixes over the whole map, empty lots, phase 4: underground
Reported on the iPhone around 渋谷: cars sunk into the road at underpasses, grey slabs on roads, a water "wall" over
a sunken road, the expressway dipping under the station, a narrow tunnel, a bare grey lot.
- Tunnels (v6TunInit): OSM tunnel ranges are joined into chains through junctions; a chain is dropped when it is not a
  real tunnel: on an elevated road < 300 m (首都高3号 under / through buildings at 渋谷 went 7 m underground), on a
  ground road < 90 m (玉川通り under the 渋谷駅 deck). Ground-road chains < 450 m are underpasses: 5.2 m deep, the
  roof just under the ground (hf). 517 ranges dropped.
- Open cuts: ground holes now remove every 8 m ground cell that reaches the wall (radius hw + 4.65; the centre test
  let cells cover the outer lanes -> "sunk" cars); the paved border is as wide as there is room for (v6TunBorderW,
  stops at other carriageways); a wall under another road stays flush. Tubes at least 7.8 m wide (shoulder floor),
  light wall panels to 3 m with a dark kerb, dark concrete above; the twin carriageways of a split road share one
  tube / cut (v6TunTwin: no wall between them when both are covered or both open).
- Water (v6_water.js): fragments over land (surface - water > 1.8 m) are discarded (the plane is 3 m under the land,
  sunken roads went lower and showed it as a sheet).
- Deck heights (src/v6_deck.js, tools/v6/deck.mjs + deck_merge.py -> world.json "dk", 2063 edges, 5 m steps in dm):
  crossing decks / tunnels >= 5.6 m apart (5.4 m under a ground road), the lower-ranked road moves (X main lines and
  ground roads never); nearly parallel overlapping roads (a ramp beside the road it leaves / joins, or the two
  carriageways of one road, < 3.5 m apart) are put on one level; corrections spread at 6 % and fade to 0 at both ends
  (junction heights unchanged); 3 passes. edgeY adds it (physics, AI, drawing). test/play/audit.mjs counts clashes
  (0.4-4 m between overlapping carriageways away from shared junctions): 20222 -> 15174 samples; most of the rest are
  tunnel-tunnel crossings right at underground junctions.
- Empty lots (src/v6_lots.js): 8 m town cells with no building / road / rail / water near them; kind fixed per 48 m
  block (hash) so lots continue across chunks: coin parking (asphalt, stalls, wheel stops, P sign, pay machine), planted
  squares, building sites (gravel, white hoarding on the lot edge, a tower crane on some large sites). Not within 80 m
  of a station.
- 段階4 (src/v6_sub.js): underground stations get platforms (side platforms, tactile lines, ホームドア, tiled walls with
  the line-colour band, ceiling, lights, columns, track trough, 駅名標 on the walls, 発車標); the moving tube around a
  subway train is hidden along the platforms (v6SubAtStation). Subway lines at different depths: 銀座線 -10 m, the
  others -16 / -23 / -30 m by line (stored ys profiles scaled), so interchange platforms are stacked.
  地下街: the station concourse is 92 m wide; both wings have 20 lit shop fronts (one name atlas), light rows and
  hanging exit / platform signs (no extra lights).
- Rooms: nothing is lifted by the terrain while the player is inside a room (uTerrW.w = 0): the room rose with the
  ground above it while the camera did not (the camera ended under the floor in the wider concourse).
- Tests: audit.mjs, portal.mjs (driver's view into a portal); plat.mjs works for kind 'sub'.
- Checks: train, drive, expressway, saveload, bus, taxi, street_traffic, police_car, suburb_drive, npc_basic, memstream,
  fly, streamdrive, car_barrier: 0 console errors / freezes (4 browsers in parallel). bootmem (mid): peak 785 MB, GPU
  buffers 239 MB (v6.4 226), textures 122.

## v6.6 (2026-12-21) — expressway junctions and ramps over the whole map
Reported: ramp parapets across pavements / lanes / crossings where a ramp touches down, a wall of water over a road,
grey slabs in a river.
- Junction heights (v6RampRepair, src/v6_deck.js, at load before the tunnels): yProfile no longer lowers its peak
  below the ends when an edge is too short for the climb (a 9 m piece of 首都高5号 went 25 m -> 0.4 m: steps of up to
  24 m at nodes); a "ground" node where a deck would fall > 15 % while decks continue high on both sides is a data link
  to the road below: the decks get their own node above it (W.nodes grows; ramps that really come down stay); free
  junctions (decks only) get the height that keeps their steepest deck gentlest (minimax, 30 rounds); ramps meeting a
  main line in the raised bridge zone (W2, レインボーブリッジ) get the same lift at that end (v6RampW2); the stored
  corrections (dk) return to 0 exactly at the edge ends. dk re-solved (2072 edges).
  test/play/icaudit.mjs: junction height mismatches > 0.25 m 531 -> 1 (0.3 m); grades > 10 % 1622 -> 1436 (most are
  ramps from the ground to 25-31.5 m decks over 100-150 m of data: a lower deck level would break the stacked JCTs);
  84 decks still end in the air where the data stops.
- Ground-level ramps: no parapet below 1.3 m, nor below 4.5 m over another ground road (v6OnGround); no slab under a
  deck lower than 1.7 m; the physics wall only on decks above 1.3 m and in tunnels (cars can leave a ramp where it
  joins the road).
- Water never above the ground (w = min(w, h - 0.7) in terrWriteBlock).
- Tests: icaudit.mjs, ictour.mjs (driver's view at 15 / 50 / 85 % of the longest ramps near a place).

## v6.7 (2026-12-21) — merges, tunnel entries, ground roads near portals
Reported: ramps rising through the main deck from below, a car on the main line dropping onto an invisible ramp,
pier beams at car height, water at a junction, similar faults where roads go underground.
- Ramps beside the main line (v6RampSpread, at load before the road grid): within 320 m of a ramp / main-line junction,
  ramp points lying on the main carriageway are moved sideways to run beside it (main hw + ramp hw + 0.6 m), easing in
  over 15-45 m from the merge point; segments re-added to the grid.
- Deck solver (dk, 2472 edges): near a shared junction overlapping roads are only put on one level (no separation
  rule there); a low deck along a ground road goes down onto it (< 3 m or near a junction) or up to 5.6 m.
- Physics: a car keeps to the deck it is on (car.dkE, wider band, score bonus) -> no drop onto an overlapping ramp.
- Piers / cap beams only under decks >= 6.5 m (the beam hung at car height under low decks).
- Tunnels: a junction with a ground road that has no tunnel of its own is never given a depth (the depth spread into
  山手通り etc. over the C2 ramps: tunnel edges 3408 -> 1189); nodes where several underground edges meet ground roads
  get split (the tunnels get their own node); a single tunnel ramp ending at a ground road has its covered part cut
  back so it can climb out; ends at ground roads are held at the ground (up to 14 % for short ramps). icaudit: junction
  steps 35 -> 5.
- Tubes: another sunken road beside this one widens the tube / cut on that side to enclose both (v6TunTwin returns the
  extra width; no wall through the lanes, no slit to the city); open-cut walls are flush where the road is within
  1.2 m of the ground (no wedges in the road it joins); deck undersides drawn again for tunnel roads.
- Water: inland (no water within 12 m in the land mask) the water plane is 4 m under the ground (holes never show it).
- Tests: icaudit.mjs also counts ramps under a connected deck and low decks over ground roads.

## v6.8 (2026-12-22) — remaining expressway items
- Grade limit (v6DeckGrade in the deck solver, before and after the separation passes): no 5 m step of an elevated
  edge steeper than max(8 %, 1.15 x its average grade), ends fixed; samples a "low deck over a ground road" rule put on
  the road / lifted clear stay put (e.dkFixL). Measured on the per-edge peaks: grades > 10 % 1678 -> ~800 (of 1678
  only ~40 ramp chains are really that steep on average).
- Ramp spreading (v6RampSpread) also at the ground end of a ramp: points lying on the road it lands on are moved beside
  it.
- Shared tubes: one ceiling at the higher road's height (no ceiling steps where a ramp tube joins the main tube).
- Street trees (crown radius) not within 5.5 m of a deck lower than 15 m; street lamps / utility poles not under decks
  lower than 11 / 14 m (they grew through low ramps).
- Audit after the change: junction steps 5, clash samples ~10600 (most underground at tunnel junctions and ramps
  near the junction they share), 84 decks ending where the data stops.
- Checks: 14 scenarios, 0 console errors / freezes (memstream timed out once under the 4-browser load: 173 s alone).

## v6.9 (2026-12-22) — walk anywhere, props out of rails / roads / decks, ground roads
- Walking (src/v6_walk.js): on foot the floor is the highest walkable surface within a 0.7 m step: elevated roads /
  expressway decks, rail viaducts and tracks (not the subway tube), station platforms (elevated, grade, underground);
  else the ground. Faces higher than a step are walls; walking off an edge more than 2.5 m high is stopped (jumping
  still falls). Water is only blocked on the ground. Rail lookup: compact sorted typed-array grid of 32 m cells
  (v6RailGrid / v6RailCell; a Map of arrays cost ~50 MB).
- Platforms: station rooms have 「ホームに上がる」 (id 'plat', v6ToPlatform): out onto the platform of the station's
  main line, facing along the track. At-grade stations (ys between -1 and 1.5) now get surface platforms; only stations
  below -1 m get the underground box.
- Props: rail viaduct piers not on another line's track nor under a deck; catenary masts not into a deck; monorail
  piers not under decks; expressway piers not on tracks; big-station deck piers not on tracks; deck lamps not into a
  deck above; street lamps / utility poles / trees not on tracks (v6Blocked); wires not across decks or tracks
  (v6WireOK). Check: test/play/props.mjs (3637 props at 5 places: 2 lamps at 5.8-6.2 m from a track remain).
- Ground roads: a building a ground carriageway runs through is cleared when its chunk is built (v6RoadThrough ->
  clearBuilding -> open lot); audit test/play/groundaudit.mjs (95 samples / 51 places before).
- Tunnels: no parapets / underside slabs below the ground (the tube walls contain the road; they stood as blocks
  between roads in a shared tube); twins also between a covered and an open road when both are deep.
- Decks ending in the air (84, data stops): a barrier with a yellow board across the end, and the physics stops cars.
- Checks: 14 scenarios 0 errors / freezes (memstream alone 182 s); boot heap 386 MB (+13 MB rail grid); bootmem peak
  827 MB, GPU buffers 232 MB. test/play/walk.mjs: deck, platform, onto the track, along the track.

## v6.10 (2026-12-22) — taxis, expressway walls, network gaps
- Taxi loops: two causes. (1) v6.7's tunnel node split ran before short "tunnels" were dropped and also split ground
  roads' own tunnels: 玉川通り at 渋谷駅 became a 16-node island (taxis / AI could only circle it). Now only X / R
  chains that stay tunnels are split. (2) i1 entered the goal's road at the end nearest the goal, leaving metres to
  stop: overshoot, replan round the block, same approach, overshoot. Now it enters at the far end; up to 45 m past
  the stop counts as the stop. Ride watchdog (v6TaxiWatch): no 80 m progress in 90 s -> plan again, twice -> let out
  there; within 350 m for 40 s -> let out. test/play/taxiroute.mjs (渋谷→東京駅 6.3 km arrives in ~940 sim-s).
- Network gaps (v6GraphHeal, at load before the road grid): nodes of small graph parts snap onto the nearest node of
  the big part within 14 m at the same level (edges moved there, lengths / grid updated). Main-road edges outside the
  big part 792 -> 245. test/play/graphaudit.mjs.
- Deck walls: a junction opens the wall only inside the disc of a real deck junction (> 2 decks at that height) — cars
  left the deck sideways at ordinary nodes and floated beside it; parapets are drawn wherever the physics has a wall
  (from 1.3 m; the ground-road exception made invisible walls). test/play/expwall.mjs: 80 drives into the walls on 40
  decks, 0 cars outside a carriageway.
- test/play/roadtour.mjs: driver's-eye frames on random ground roads (third-person look).
- deck re-solved (2833 edges).
- Checks: 13 scenarios 0 errors / freezes; expwall 40 drives 0 failures; taxiroute 渋谷→東京駅 940 s, 池袋→銀座
  927 s, 新宿→六本木 1184 s, all arrived (the ride watchdog is not active in that test).

## v6.11 (2026-12-22) — the remaining items
- Steep ramps: grade relaxation of X / R junction heights at load (end of v6RampRepair): node heights move so no deck
  edge climbs more than 8.5 % end to end; fixed: nodes at ground roads and of tunnel edges; ramp ends where the data
  stops are kept as low as the grade allows. Tunnels: a junction is never deeper than 9 % of its road distance (up to
  400 m) from the nearest ground-road node (TUN.gDist). Ramp chains steeper than 10 % on average: 41 -> 1 (10 m at
  10 %).
- Network gaps: v6GraphHeal snaps within 40 m (was 14): main-road edges outside the connected network 792 -> 63 (the
  rest are single short links with no road within 40 m at their level).
- deck re-solved (2898 edges); icaudit: junction steps 10, decks ending where the data stops 90.
- Checks: 13 scenarios 0 errors / freezes, expwall 40 drives 0 failures.

## v6.12 (2026-12-23) — memory, ramp grades in the physics, tunnel walls, ramps off ground roads
iPhone report: session ended 118 s in on a train near 新宿 (low quality, 1.9 M triangles, ~100 chunks).
- Memory: no texture / geometry leak found (test/play/trainmem.mjs: textures stable when riding out and back). Peaks
  come from bursts of detailed-chunk builds: on low quality at most one detailed chunk is built per frame, and
  detailed chunks are dropped at view + 0.6 chunk (was 1.3) while moving. Geometry of materials without textures
  carries no uv (v6Slim, -17 MB GPU at boot on mid). Parking-lot wheel stops are flat strips.
- Cars on sloped decks: the body takes the grade along its heading (n.slopeP from v6DeckPitch; AI cars from their
  edge) instead of staying level (nose in the deck / in the air on ramps).
- Tunnels: the physics wall is at the tube / cut wall (>= 3.9 m out), not at the carriageway edge (invisible walls on
  narrow tunnel ramps).
- Ramps off ground roads (v6RampOffRoads, at load before the road grid): the low part (< 3 m) of every ramp that runs
  inside a nearly parallel ground road is densified (<= 8 m) and moved beside the road, easing in over 8-22 m from a
  node shared with that road. icaudit "ramps lying on a ground road" 1168 -> 472 samples (most of the rest are ramps
  crossing a road at grade without a junction).
- deck re-solved (2821 edges).
- Checks: 13 scenarios 0 errors / freezes; expwall 40 drives, all cars still on a carriageway (one went 3.2 m down a sloped deck); bootmem (mid) peak 772 MB, GPU buffers 215 MB (v6.11 232).

## v6.13 (2026-12-24) — drawn decks = physics, taxi loops, platform access, memory meter, tunnel portals
Plan agreed with the user (stage 1-4). This release: stage 1 and most of stage 2.
- Check loop: `sh tools/v6/loop.sh [deck]` = build -> (deck re-solve) -> snapshot -> test/play/check.mjs (one boot,
  map-wide scorecard: step / air / grade / gapMax / gapN / onroad / clash / low / isolated / deadEnds / heap / errors)
  -> compared with /tmp/check.prev.json, exit 1 with the metrics that got worse.
- Drawn deck vs physics: tR drew every elevated polyline segment as one straight quad between the two end heights, the
  physics follows edgeY (deck correction, tunnel profile) -> cars floated / sank up to 20 m. Elevated segments are now
  drawn in sub-pieces (v6DeckSub: as many as needed for < 4-6 cm chord error, cached per edge segment); surface,
  underside, parapets, markings (dash phase kept), piers, tunnel walls all follow. gapN 2169 -> 3, gapMax 20.4 -> 1.1 m.
  X.deckDrawY / X.v6DeckSub exposed for the checks.
- edgeY cliffs: v6DeckCorr returned to 0 over the last 0-5 m of an edge (up to 20 m in 1 m); now over at least the
  length of a 7 % grade. A tunnel range that runs into a junction with no shared tube depth climbs back to the
  junction's height at 9 % (it jumped at the very end) — applied after v6TunInit only (TUN.ready), so the depth
  relaxation is unchanged.
- Taxi: route() skips removed edges and dead-end stubs (not the goal), taxis use ground-first weights (V6_TAXI_W),
  an edge driven 3 times for one fare is penalised (x4 / x16) and the route re-planned (v6TaxiLoop, max 6 times).
- Platform access: a station entrance opens a menu (駅構内へ / ホームへ：each line); on a platform the action button is
  「改札を出る」 to the nearest entrance (v6StationMenu / v6OnPlatform / v6LeavePlatform). test/play/platflow.mjs.
- Memory: v6GpuMeter counts WebGL buffer / texture bytes at the GL calls (iOS has no performance.memory); the
  diagnostic report shows GPU MB per heartbeat and the session peak. v6MemGovern shortens the detailed view distance
  (down to 60 %) while GPU bytes are over the quality budget (low 420 / mid 640 / high 900 MB), back up below 80 %.
- Tunnel portals: dark frame + side pillars + lamps under the lintel, the tunnel name on the head wall, and a gantry
  「この先 ○○トンネル」 where the road starts down into the cut. Covered tunnel parts are dashed on the minimap and map.
- Street lamps and station pylons no longer stand in rail viaducts (props audit rail 4 -> 0, deck 0).

## v6.14 (2026-12-24) — ramps off roads and other decks, tunnel ends, Rapier decision
- v6RampOffRoads saw-tooth (高井戸入口 and ~460 others): the "parallel" test used the previous point after it had been
  moved, so every other point stayed and the deck zig-zagged. The test uses the original points; one road and one side
  per run; a move that makes a real zig-zag (two sharp opposite turns) is undone.
- v6RampSpread densifies ramps to <= 8 m before moving them beside the main line (only the original points moved,
  the long segments between them still lay across the main line's lanes); ramps already placed count as obstacles.
- v6DeckApart (new, at load after v6RampOffRoads): a ramp / short expressway piece running along another deck,
  overlapping its carriageway without a junction, is moved sideways until the two only touch (not stacked double
  decks > 5.5 m apart).
- Tunnel ends: a tunnel range that reaches a junction climbs back (9 %) to the junction's shared height, whatever it is
  (it fell to -12 m and jumped to the junction height in the last metre: cliffs of 8-20 m).
- deck re-solved. Scorecard v6.13 -> v6.14: step 4 -> 2, grade 947 -> 888, gapMax 1.07 -> 0.2 m, clash 7596 -> 7117,
  onroad (now only -2.5..1.5 m) 810 -> 717, low 1360 -> 1394.
- Stage 4 (physics engine) evaluated and not adopted: @dimforge/rapier3d-compat 0.21 is 4.3 MB (1.65 MB gzip; game.js is
  0.78 MB gzip) and ~90 MB more memory for 48k deck triangles (Node bench: build 40 ms, ray 7 us, step 0.07 ms). The
  float / sink / invisible-wall problems were the drawn decks not matching the physics heights (fixed in v6.13/14), which
  a physics engine fed from the same data would not have changed; the memory is what ended the iPhone sessions.

## v6.15 (2026-12-25) — memory (canvas / textures / garbage), map -> platform, deck overlaps, street centre lines
- Memory measured on low on a train near 新宿 (test/play/trainmem.mjs now prints the GPU meter): GPU 330-350 MB =
  buffers ~165 + textures ~180; JS heap 460-530 MB with peaks of ~900 MB after a teleport (train skip / fast travel).
  - ~680 landmark / shop / park signs (x3, Kr, hh: 320x80 canvases, ~68 MB of canvas memory, iOS Safari caps canvas
    memory) were drawn at load for the whole map: now drawn the first time a mesh using them renders (v6LazyTex /
    v6LazySign, hooked in fC / jr / hh and by a scene pass at boot).
  - The room poster texture (1024x192) is shared by all room types (was 24 copies).
  - Chunk sign atlases (MR, up to 1024x3072 = 16 MB) are half resolution on low.
  - Textures 180 -> 92 MB, GPU total 350 -> 262 MB on the same ride.
  - Garbage after a teleport 3.7 GB -> 1.13 GB in 12 s (heap peak 634 -> ~540 MB): mtTess works in one reused Float64
    vertex buffer with growing typed outputs (was per-vertex JS arrays, ~2 GB), roadsNear reuses its Set and reads
    points without destructuring, mtBake's gradient closures are made once, Mt.quad / tri default uvs are constants.
  - Memory governor budget on low 420 -> 360 MB. JS heap composition: ~140 MB of 264 MB is the road graph (262k edges,
    809k points) — kept as is (used by physics, AI, drawing; a typed-array rewrite would touch every road function).
- Map -> platform: tapping a station on the full map opens its menu (目的地にする / ホームへ移動：each line; on foot,
  not while wanted). test/play/mapstation.mjs.
- Deck overlaps: v6DeckApart handles all decks — expressways first (longest first) then ramps, long expressway
  pieces only by <= 2.5 m, stacked decks (mostly over each other with > 3 m between) left to the height solver; the
  segment lookup grids of v6DeckApart / v6RampOffRoads register a segment in every 32 m cell it crosses (only its
  midpoint's cell before, so long expressway chords were invisible to the ramps beside their ends). clash 7117 -> 6138,
  grade 888 -> 793. The rest is mostly diverges (a ramp leaving the main line shares its space until it is clear) and
  stacked pairs.
- Streets (kind L): named two-way streets >= 6 m get a dashed white centre line; two-way streets >= 9 m a solid centre
  line and a lane line each side (14.4 m streets had only edge lines). Unnamed residential lanes stay plain.
- Parapets: kept at "1.3 m and higher, not over another deck at the same height" — the terrain lifts every road by
  the same amount, so a deck 1.3 m above its own ground always has a drop at the side.
- Taxi: routes by travel time (V6_TAXI_W X 0.8 / R 1.3 / A 1 / B 1.3 / L 2 against the AI speeds), taxis with a fare
  drive 15 % faster, and a taxi standing still 25 s drives through obstacles for 3 s and re-plans. taxiroute
  渋谷 -> 東京駅 1302 m left at 900 s -> 512 m; 浅草 arrived in 648 s; no loops in any case.

## v6.16 (2026-12-25) — structures: buildings in the way, rails vs decks, rails vs rails, props on roads
- test/play/structaudit.mjs (16 busy areas, streamed buildings loaded): roads / decks / tracks through buildings,
  tracks through decks, grade tracks on carriageways, props on carriageways. check.mjs adds railDeck (tracks and decks
  < 5.5 m apart where they overlap) and railRail (two lines crossing at < 5 m, away from stations).
- Buildings: v6StructThrough(k) replaces v6RoadThrough — a building is taken out (open lot) when a ground road, an
  elevated deck below its roof, or a surface / elevated track (not within 300 m of a station: station buildings stand
  over their tracks) passes through it. The road test clips each segment against the footprint (it only tested the
  point nearest the centre) and uses the real outline of outlined buildings (their box covered roads beside them).
  Run where near AND far chunks are built (the far level still drew such buildings). bldRoad 114 -> 0, bldDeck 7 -> 0.
- Deck solver: rail tracks / viaducts are obstacles too (6.5 m clear, like decks over decks).
- v6RailClear (load, after the deck corrections, twice): where a track and a deck still overlap with < 6.5 m between
  them, the track ramps over (or under, if there is room) at <= 3 %; two lines crossing at about the same height (both
  on the default 8 m viaduct) -> the later line goes 6.5 m over. A ramp is not made when it would reach a platform
  (150 m round a station of the line) or bring the line within 5 m of another line it crosses.
  railDeck 51 -> 6, railRail 20 -> 5 (the rest are next to stations).
- Props: parking-lot sign poles and station pylons not on a carriageway; street poles not inside another road
  (hw + 0.6) nor deep inside their own street on a bend. propRoad (well inside a carriageway) 36 -> 11 before the last
  fix (the rest: poles on bends, piers in wide medians by design).
- Known: ground roads over water 15.5k samples / 230 big clusters — all drawn as bridges (railings, underside); the big
  ones are reclaimed land that the coastline data marks as sea (船橋, 城南島, 本牧). One unnamed street meets the
  新幹線 tracks at grade in the 品川 yard.

## v6.17 (2026-12-25) — load time of the v6.16 passes
- v6RailClear samples every 10 m, looks roads up only in 64 m cells holding an elevated deck, caches line indexes and
  re-checks only the lines changed in the first pass: ~1.1 s at load (headless). v6StructThrough results are cached per
  building (5.8k checks, 66 ms in all) and the station scan runs only when a track is inside the footprint.
- Boot (headless, this container): v6.15 75 s, v6.17 73-81 s (run-to-run spread ~8 s). railDeck 5, railRail 3.

## v6.18 (2026-12-25) — coastline / bridges, 新幹線 yard street, diverge-hold experiment (off)
- "Roads on water" (15.5k samples / 230 big clusters) checked one by one: most are real (several parallel roads
  bridging a river, roads crossing canals). Two real faults:
  - Buildings standing in the sea of the land mask (reclaimed land missing from the municipal boundaries):
    tools/v6/landfix.py marks sea cells land when a building or a ground-road junction stands >= 32 m out in the water,
    growing only through cells that are built up all round (>= 3 of 4 sectors within 64 m; a canal has buildings on two
    opposite banks only), plus a 16 m closing. 0.66 km2 (coarse) / tiny (fine). Writes ext.landfix = 1 (runs once).
    Run on data/world.json AND /tmp/world_before_dk.json (the deck re-solve starts from that copy).
    A first version (surround only, no seeds) filled rivers all over the map: rejected.
  - Roads running lengthwise inside a narrow water strip (堀割川 at 本牧: canal drawn under the road) were drawn as
    bridges with railings along the water. iR (bridge test) now needs water on both sides of the road (hw+6 / hw+14);
    a road with land beside it is a road on the bank. (Moving / deleting the strip in the mask erased the canal.)
- v6ShinCross: an unnamed narrow street crossing a 新幹線 track at ground level is taken out (dead; tR skips dead
  edges now). structaudit railRoad 2 -> 0.
- v6RampHolds (diverge / merge hold: a ramp keeps the height of the deck it still overlaps, then blends back) was
  tried: clash -3 % but 5 m steps > 10 % +55 % (the deck solve settles differently) -> left in the code, not called.
- structaudit (16 areas): bldRoad 0, bldDeck 0, bldRail 0, railDeck 0, railRoad 0, propRoad 2 (expressway piers in
  the centre median of wide main roads, by design). Scorecard: step 2, grade 795, gapMax 0.2, clash 6140, railDeck 8,
  railRail 3.
