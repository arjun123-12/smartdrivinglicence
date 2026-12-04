import { spawn } from 'node:child_process';

const children = [];

function startProcess(label, command, args) {
  const child = spawn(command, args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

  child.on('exit', (code, signal) => {
    if (signal) return;
    if (code && code !== 0) {
      console.error(`[${label}] exited with code ${code}`);
    }
  });

  children.push(child);
  return child;
}

function shutdown() {
  for (const child of children) {
    if (!child.killed) {
      child.kill();
    }
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

startProcess('backend', 'php', ['backend/artisan', 'serve', '--host=127.0.0.1', '--port=8000']);
startProcess('frontend', 'npm', ['--prefix', 'frontend', 'run', 'dev']);
