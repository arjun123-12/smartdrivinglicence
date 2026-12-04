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

startProcess('backend', 'php', [
  '-d', 'upload_max_filesize=50M', '-d', 'post_max_size=260M',
  '-S', '127.0.0.1:8000', '-t', 'backend/public',
]);
startProcess('frontend', 'npm', ['--prefix', 'frontend', 'run', 'dev']);
