import * as esbuild from 'esbuild';
import { cp, mkdir, copyFile } from 'node:fs/promises';

const serve = process.argv.includes('--serve');
await mkdir('dist', { recursive: true });
await cp('assets','dist/assets',{recursive:true});
await copyFile('index.html','dist/index.html');
const options = {
  entryPoints:['src/main.jsx'], bundle:true, outfile:'dist/site.js',
  minify:true, jsx:'automatic', target:'es2020',
  define:{'process.env.NODE_ENV':'"production"'}
};
if (serve) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  await ctx.serve({servedir:'dist',host:'127.0.0.1',port:5173});
  console.log('HireMate is ready at http://localhost:5173. Refresh after editing the source.');
} else {
  await esbuild.build(options);
}
