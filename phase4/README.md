# TARRRIF Phase 4

A local mock game built in Next.js, React Three Fiber and Three.js. No private keys, RPC or wallet are needed. Use Node 24 and npm ci, then npm run dev. For production, run npm run build followed by npm start. The Windows production preview runs at http://127.0.0.1:3096. For browser checks set PORT=3096 or run the dev preview on port 3094.

## Playing

Drag the map and zoom using the mouse wheel, two fingers, or the controls. Tap a country or shield, then close the panel to restore the previous camera. India is the local player. To see a transfer, open Offer, select the US order, and accept its 10% tariff. To test rejection, set the maximum to 0% first. Reloading resets the mock game.

The subscription and command contract lives in app/game.ts. Page creates a mock client and passes it to Game. Replace that factory in Phase 5, preserve getSnapshot identity between notifications, and route act through the program. The mock uses a fixed US order and deterministic war pairs. The trophy is visual only.

## Geometry

land.mjs generates public/world.json from world-atlas countries-50m. The default India and Antarctica features are excluded before decoding. The committed region.json contains projected coordinates, simplified from [DataMeet india-soi.geojson](https://github.com/datameet/maps/tree/master/Country) (Census 2011 / Survey of India via DataMeet, CC BY-SA 2.5 / ODbL, same terms for adapted data). Neighboring world-atlas polygons were clipped and enclosed border gaps filled. This is a game visualization.

The terrain uses batched surfaces, instanced scenery on playable countries only and two procedural 1952 by 1200 textures. Frame rendering is on demand. npm test runs the game and geometry checks. With the preview running, node check.mjs captures screenshots with an accelerated mock clock. node snap.mjs captures the normal clock. node perf.mjs measures Chrome WebGL frames with pixel readback. Set UNLIMITED=1 to remove Chrome's headless frame cap and pace the test at 60 Hz. Chrome must be installed for browser tests.


