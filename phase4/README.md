# TARRRIF live client

See the [project setup](../README.md) for Devnet configuration. All playable routes use LiveGameClient. Local simulations are for tests only.

## Map

land.mjs generates public/world.json from world-atlas countries-50m. The default India and Antarctica features are excluded before decoding. The committed region.json contains projected coordinates, simplified from [DataMeet india-soi.geojson](https://github.com/datameet/maps/tree/master/Country) (Census 2011 / Survey of India via DataMeet, CC BY-SA 2.5 / ODbL, same terms for adapted data). Neighboring world-atlas polygons were clipped and enclosed border gaps filled. This is a game visualization.

The terrain uses batched surfaces, instanced scenery on playable countries only and two procedural 1952 by 1200 textures. Frame rendering is on demand. npm test runs the game and geometry checks. With the preview running, node check.mjs captures screenshots with an accelerated mock clock. node snap.mjs captures the normal clock. node perf.mjs measures Chrome WebGL frames with pixel readback. Set UNLIMITED=1 to remove Chrome's headless frame cap and pace the test at 60 Hz. Chrome must be installed for browser tests.


