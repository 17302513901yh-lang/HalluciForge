# Testing the npm package

HalluciForge needs Node.js 22 or later. This repository can produce a local
npm tarball. Registry publication is a separate, manually approved release
step after the Node 22/24 checks pass; CI never publishes automatically.

From a trusted checkout:

```sh
npm test
npm run pack:check
npm pack --ignore-scripts
```

Install the resulting tarball into an empty test project, with scripts and
network access disabled:

```sh
npm install --offline --ignore-scripts --no-audit --no-fund /path/to/halluciforge-0.2.0.tgz
npx --no-install halluciforge tools
```

The tarball exposes the CLI binary and the ESM SDK. The stdio entry point is
`halluciforge mcp`; see the README for protocol scope. No model or provider
is installed automatically.
