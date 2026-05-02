// Removes the import.meta.url line that Prisma v7 injects for ESM __dirname
// compatibility. In CJS (NestJS default), __dirname is already available per-module,
// so this shim is not needed and breaks Node.js v24 require(ESM) detection.
const fs = require('fs');
const file = 'dist/generated/prisma/client.js';
let content = fs.readFileSync(file, 'utf8');
content = content.replace(/globalThis\['__dirname'\]\s*=.*?import\.meta\.url[^;]*;\n?/, '');
fs.writeFileSync(file, content);
