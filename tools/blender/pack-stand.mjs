// Shrinks a model exported by grandstand.py or pits.py and stores it as text, so any web host will serve it.
// Needs: npm install @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { weld, prune, dedup, quantize, unpartition } from '@gltf-transform/functions'; import fs from 'fs';
const [from, to] = process.argv.slice(2), io = new NodeIO().registerExtensions(ALL_EXTENSIONS), doc = await io.read(from);
await doc.transform(quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8 }), weld(), dedup(), prune(), unpartition()); const out = Buffer.from(await io.writeBinary(doc));
fs.writeFileSync(to, '// Modelled in Blender, see tools/blender. Shape and baked shading, as base64.\nexport default "' + out.toString('base64') + '";\n'); console.log(out.length, doc.getRoot().listNodes().map(n => n.getName()).join(' '));
