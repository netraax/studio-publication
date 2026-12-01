const Module = require('node:module');
const path = require('node:path');
const fs = require('node:fs');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const originalResolveFilename = Module._resolveFilename;

function resolveTsFile(candidate) {
  const attempts = [candidate, `${candidate}.ts`, path.join(candidate, 'index.ts')];
  return attempts.find((item) => fs.existsSync(item) && fs.statSync(item).isFile());
}

Module._resolveFilename = function resolveFilename(request, parent, isMain, options) {
  const aliases = {
    '@gitroom/nestjs-libraries/': 'libraries/nestjs-libraries/src/',
    '@gitroom/helpers/': 'libraries/helpers/src/',
  };
  for (const [prefix, target] of Object.entries(aliases)) {
    if (request.startsWith(prefix)) {
      const mapped = path.join(root, target, request.slice(prefix.length));
      const resolved = resolveTsFile(mapped);
      if (resolved) return resolved;
    }
  }
  try {
    return originalResolveFilename.call(this, request, parent, isMain, options);
  } catch (err) {
    if (parent?.filename?.endsWith('.ts')) {
      const local = resolveTsFile(path.resolve(path.dirname(parent.filename), request));
      if (local) return local;
    }
    throw err;
  }
};

require.extensions['.ts'] = function compileTypescript(module, filename) {
  const source = fs.readFileSync(filename, 'utf8');
  const output = ts.transpileModule(source, {
    fileName: filename,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      experimentalDecorators: true,
      emitDecoratorMetadata: true,
      skipLibCheck: true,
    },
  });
  module._compile(output.outputText, filename);
};

require(path.join(root, 'scripts/verify-social-connectors.ts'));
