import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendRoot = path.resolve(__dirname, '..');
const distDir = path.join(frontendRoot, 'dist');
const templatePath = path.join(distDir, 'index.html');
const ssrOutDir = path.join(frontendRoot, '.prerender-tmp');

const PRERENDER_ROUTES = [
  { route: '/privacy', outputFile: path.join(distDir, 'privacy', 'index.html') },
  { route: '/privacy-policy', outputFile: path.join(distDir, 'privacy-policy', 'index.html') },
];

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function replaceOrFail(source, pattern, replacement, label) {
  if (!pattern.test(source)) {
    throw new Error(`Pre-render template replacement failed for ${label}`);
  }
  return source.replace(pattern, () => replacement);
}

function injectMetadataAndMarkup(template, meta, renderedHtml) {
  let output = template;

  output = replaceOrFail(
    output,
    /<title>[\s\S]*?<\/title>/i,
    `<title>${escapeHtml(meta.title)}</title>`,
    '<title>'
  );

  output = replaceOrFail(
    output,
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${escapeHtml(meta.description)}" />`,
    '<meta name="description">'
  );

  output = replaceOrFail(
    output,
    /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="robots" content="${escapeHtml(meta.robots)}" />`,
    '<meta name="robots">'
  );

  output = replaceOrFail(
    output,
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${escapeHtml(meta.canonical)}" />`,
    '<link rel="canonical">'
  );

  output = replaceOrFail(
    output,
    /<div id="root">[\s\S]*<\/div>(?=\s*<\/body>)/i,
    `<div id="root">${renderedHtml}</div>`,
    '<div id="root">'
  );

  return output;
}

async function run() {
  if (!fs.existsSync(templatePath)) {
    throw new Error(`Built dist/index.html not found at ${templatePath}. Run "vite build" first.`);
  }

  const template = fs.readFileSync(templatePath, 'utf8');

  try {
    await build({
      root: frontendRoot,
      configFile: path.join(frontendRoot, 'vite.config.js'),
      logLevel: 'silent',
      build: {
        ssr: path.join(frontendRoot, 'src', 'entry-prerender.jsx'),
        outDir: ssrOutDir,
        emptyOutDir: true,
        rollupOptions: {
          output: {
            entryFileNames: 'entry-prerender.mjs',
            format: 'es',
          },
        },
      },
    });

    const ssrBundlePath = path.join(ssrOutDir, 'entry-prerender.mjs');
    if (!fs.existsSync(ssrBundlePath)) {
      throw new Error(`SSR bundle missing at ${ssrBundlePath}`);
    }

    const { renderPrivacyRoute } = await import(pathToFileURL(ssrBundlePath).href);

    for (const { route, outputFile } of PRERENDER_ROUTES) {
      const { html, meta } = renderPrivacyRoute(route);
      if (!html || !html.includes('Google API Services User Data Policy')) {
        throw new Error(`Pre-rendered markup for ${route} is missing expected PrivacyPolicy content.`);
      }

      const finalHtml = injectMetadataAndMarkup(template, meta, html);
      fs.mkdirSync(path.dirname(outputFile), { recursive: true });
      fs.writeFileSync(outputFile, finalHtml, 'utf8');
      console.log(`[prerender] Generated ${path.relative(frontendRoot, outputFile)} -> canonical ${meta.canonical}`);
    }
  } finally {
    fs.rmSync(ssrOutDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('[prerender] Failed:', err);
  process.exit(1);
});
