import { accessSync, existsSync, lstatSync, mkdirSync, realpathSync, symlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = realpathSync.native(
  fileURLToPath(new URL('../../frontend-system', import.meta.url)),
);
const skillsDirectory = join(homedir(), '.agents', 'skills');
const destination = join(skillsDirectory, 'frontend-system');

accessSync(join(source, 'SKILL.md'));
mkdirSync(skillsDirectory, { recursive: true });
try {
  symlinkSync(source, destination, process.platform === 'win32' ? 'junction' : 'dir');
  console.log(`Linked ${destination} -> ${source}`);
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  if (
    lstatSync(destination).isSymbolicLink() &&
    existsSync(destination) &&
    realpathSync.native(destination) === source
  ) {
    console.log(`Skill already linked to ${source}`);
  } else {
    console.error(
      `An existing entry at ${destination} requires manual review. Expected: ${source}`,
    );
    process.exitCode = 1;
  }
}
