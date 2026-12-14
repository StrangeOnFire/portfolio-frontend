# Asset scripts

These turn raw downloads into the small files in `public/world/`. You only need them to change a model, sky or surface. Sources are listed in [LICENSES.md](../../LICENSES.md).

They need packages the site itself does not, so run them from a scratch folder:

```bash
mkdir /tmp/assets && cd /tmp/assets && npm init -y
npm i sharp meshoptimizer @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions
P=/path/to/portfolio-frontend
node $P/tools/assets/skies.mjs    <folder of Poly Haven .hdr files>  $P/public/world/sky
node $P/tools/assets/textures.mjs <folder of Poly Haven 1K jpg sets> $P/public/world/tex
node $P/tools/assets/models.mjs   <folder of .glb files> <folder of Poly Haven gltf sets> $P/public/world/models
SHARP_FROM=$PWD/x.js node $P/tools/assets/icons.mjs   # browser, iPhone and app icons from public/logo.png
```
