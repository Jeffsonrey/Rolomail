import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const windows = process.platform === 'win32';
const child = spawn(windows ? 'mvnw.cmd' : './mvnw', [
  '-B', 'test-compile', 'spring-boot:test-run',
  '-Dspring-boot.test-run.main-class=com.rolomail.CompanyContactE2eApplication',
], { cwd: fileURLToPath(new URL('../../backend/', import.meta.url)), stdio: 'inherit', shell: windows });
child.on('exit', code => process.exit(code ?? 1));
process.on('SIGTERM', () => child.kill('SIGTERM'));
process.on('SIGINT', () => child.kill('SIGINT'));
