import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { zipSync, strToU8 } from 'fflate';

// SKILLS_ROOT is read once at import time, so every test points the env var
// at a fresh temp folder and re-imports the module.
let root: string;
let tmp: string;

async function loadModule() {
  vi.resetModules();
  process.env.FILE_BROWSER_SKILLS_DIR = root;
  return import('../skills');
}

async function writeSkill(folder: string, content: string) {
  await fs.mkdir(path.join(root, folder), { recursive: true });
  await fs.writeFile(path.join(root, folder, 'SKILL.md'), content, 'utf-8');
}

async function writeZip(name: string, files: Record<string, string>) {
  const entries = Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)]));
  const zipPath = path.join(tmp, name);
  await fs.writeFile(zipPath, zipSync(entries));
  return zipPath;
}

const skillMd = (name: string, description = 'A test skill') =>
  `---\nname: "${name}"\ndescription: "${description}"\n---\n\n# ${name}\nInstructions body.`;

beforeEach(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'fba-test-'));
  root = path.join(tmp, 'skills');
});

afterEach(async () => {
  delete process.env.FILE_BROWSER_SKILLS_DIR;
  await fs.rm(tmp, { recursive: true, force: true });
});

describe('SKILLS_STORE', () => {
  it('reports no skills when the folder is empty (and creates it)', async () => {
    const { SKILLS_STORE } = await loadModule();
    await SKILLS_STORE.reload();

    expect(SKILLS_STORE.listAvailable()).toEqual([]);
    expect(SKILLS_STORE.getBulletList()).toBe('(No skills installed)');
    await expect(fs.stat(root)).resolves.toBeTruthy();
  });

  it('loads name, description and body from SKILL.md', async () => {
    await writeSkill('pdf-tools', skillMd('pdf-tools', 'Work with PDF files'));
    const { SKILLS_STORE } = await loadModule();
    await SKILLS_STORE.reload();

    const skill = SKILLS_STORE.getByName('pdf-tools');
    expect(skill?.description).toBe('Work with PDF files');
    expect(skill?.body).toBe('# pdf-tools\nInstructions body.');
    expect(skill?.location).toBe(path.join(root, 'pdf-tools'));
    expect(SKILLS_STORE.getBulletList()).toBe('- **pdf-tools**: Work with PDF files');
  });

  it('handles Windows line endings in the frontmatter', async () => {
    await writeSkill('crlf', skillMd('crlf-skill').replace(/\n/g, '\r\n'));
    const { SKILLS_STORE } = await loadModule();
    await SKILLS_STORE.reload();

    expect(SKILLS_STORE.getByName('crlf-skill')?.body).toContain('Instructions body.');
  });

  it('falls back to the folder name when the frontmatter has no name', async () => {
    await writeSkill('folder-name', '# No frontmatter at all');
    const { SKILLS_STORE } = await loadModule();
    await SKILLS_STORE.reload();

    expect(SKILLS_STORE.getByName('folder-name')?.body).toBe('# No frontmatter at all');
  });

  it('skips folders without SKILL.md and skills with invalid names', async () => {
    await fs.mkdir(path.join(root, 'not-a-skill'), { recursive: true });
    await fs.writeFile(path.join(root, 'not-a-skill', 'README.md'), '# hi');
    await writeSkill('bad', skillMd('bad name!'));
    await writeSkill('good', skillMd('good'));
    const { SKILLS_STORE } = await loadModule();
    await SKILLS_STORE.reload();

    expect(SKILLS_STORE.listAvailable().map((s) => s.name)).toEqual(['good']);
  });
});

describe('installSkillFromZip', () => {
  it('installs a zip whose files are wrapped in a folder', async () => {
    const zip = await writeZip('wrapped.zip', {
      'my-skill/SKILL.md': skillMd('my-skill'),
      'my-skill/scripts/run.py': 'print("hi")'
    });
    const { installSkillFromZip } = await loadModule();

    const result = await installSkillFromZip(zip);

    expect(result).toEqual({ name: 'my-skill', description: 'A test skill', path: path.join(root, 'my-skill') });
    await expect(fs.readFile(path.join(root, 'my-skill', 'scripts', 'run.py'), 'utf-8')).resolves.toBe('print("hi")');
  });

  it('installs a zip with SKILL.md at its root, named by the frontmatter', async () => {
    const zip = await writeZip('flat.zip', { 'SKILL.md': skillMd('flat-skill') });
    const { installSkillFromZip } = await loadModule();

    const result = await installSkillFromZip(zip);

    expect(result.name).toBe('flat-skill');
    await expect(fs.stat(path.join(root, 'flat-skill', 'SKILL.md'))).resolves.toBeTruthy();
  });

  it('refuses a skill that is already installed', async () => {
    const zip = await writeZip('dup.zip', { 'SKILL.md': skillMd('dup') });
    const { installSkillFromZip } = await loadModule();
    await installSkillFromZip(zip);

    await expect(installSkillFromZip(zip)).rejects.toThrow(/already installed/);
  });

  it('rejects a zip without SKILL.md', async () => {
    const zip = await writeZip('empty.zip', { 'readme.txt': 'nothing here' });
    const { installSkillFromZip } = await loadModule();

    await expect(installSkillFromZip(zip)).rejects.toThrow(/does not contain a SKILL.md/);
  });

  it('rejects an invalid skill name', async () => {
    const zip = await writeZip('bad-name.zip', { 'SKILL.md': skillMd('../escape') });
    const { installSkillFromZip } = await loadModule();

    await expect(installSkillFromZip(zip)).rejects.toThrow(/Invalid skill name/);
  });

  it('rejects a file that is not a zip', async () => {
    const notZip = path.join(tmp, 'fake.zip');
    await fs.writeFile(notZip, 'definitely not a zip');
    const { installSkillFromZip } = await loadModule();

    await expect(installSkillFromZip(notZip)).rejects.toThrow(/Not a valid .zip/);
  });

  it('blocks zip-slip entries that would escape the skill folder', async () => {
    const zip = await writeZip('slip.zip', {
      'SKILL.md': skillMd('slip'),
      '../../evil.txt': 'owned'
    });
    const { installSkillFromZip } = await loadModule();

    await expect(installSkillFromZip(zip)).rejects.toThrow(/outside the skill folder/);
    await expect(fs.stat(path.join(tmp, 'evil.txt'))).rejects.toThrow();
    await expect(fs.stat(path.join(root, 'evil.txt'))).rejects.toThrow();
  });
});
