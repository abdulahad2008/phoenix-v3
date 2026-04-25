// Verify Node.js version meets minimum requirement
const [major] = process.versions.node.split('.').map(Number);
const MIN_NODE = 20;

if (major < MIN_NODE) {
  console.error(`\n❌  Node.js >= ${MIN_NODE} required. Current: ${process.versions.node}\n`);
  process.exit(1);
}
