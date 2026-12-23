// Tests for tools/lib/diagrams.mjs, the diagram discovery rule every check
// shares, and resolveDiagrams, which turns the paths given to a
// check into its list of diagrams.
//
// Each check used to glob on its own, and the globs disagreed: Node's
// fs.globSync ignores case on macOS and Windows, bpmnlint's glob and `find`
// do not, so examples/valid/sub dir/UPPER.BPMN was round-tripped but neither
// linted nor validated against the XSD. One rule, any letter case, at any
// depth; a missing directory and a path that bpmnlint would read as a glob
// pattern are errors, never an empty or different list. The same holds for
// paths given as arguments: a file that does not exist or a directory without
// a diagram is an error, so a check cannot pass on a file it never read.
//
// Run: npm run test:tools
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DiagramsError, findDiagrams, resolveDiagrams } from '../lib/diagrams.mjs';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const cli = join(repoRoot, 'tools', 'lib', 'diagrams.mjs');

let scratch;
before(() => {
  scratch = mkdtempSync(join(tmpdir(), 'diagrams-'));
});
after(() => {
  if (scratch) rmSync(scratch, { recursive: true, force: true });
});

// A directory under the scratch directory holding the given (empty) files.
function tree(name, files) {
  const dir = join(scratch, name);
  mkdirSync(dir, { recursive: true });
  for (const file of files) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), '');
  }
  return dir;
}

// Symlinks can need extra privileges (e.g. Windows without developer mode).
function trySymlink(t, target, path) {
  try {
    symlinkSync(target, path);
    return true;
  } catch (err) {
    if (err.code !== 'EPERM' && err.code !== 'EACCES') throw err;
    t.skip(`cannot create symlinks here (${err.code})`);
    return false;
  }
}

describe('findDiagrams', () => {
  test('finds .bpmn in any letter case, at any depth, sorted, under the directory as given', () => {
    tree('mixed', ['b.bpmn', 'a.BPMN', 'sub dir/UPPER.BPMN', 'sub dir/deeper/c.Bpmn', 'notes.txt', 'x.bpmn.bak', 'xbpmn']);
    assert.deepEqual(findDiagrams('mixed', { cwd: scratch }), [
      'mixed/a.BPMN',
      'mixed/b.bpmn',
      'mixed/sub dir/UPPER.BPMN',
      'mixed/sub dir/deeper/c.Bpmn'
    ]);
  });

  test('takes an absolute directory and a trailing slash', () => {
    const dir = tree('absolute', ['a.bpmn']);
    assert.deepEqual(findDiagrams(dir), [`${dir.split('\\').join('/')}/a.bpmn`]);
    assert.deepEqual(findDiagrams('absolute/', { cwd: scratch }), ['absolute/a.bpmn']);
  });

  test('skips hidden files and directories, and descends into a directory named *.bpmn', () => {
    tree('hidden', ['.#lock.bpmn', '.hidden/a.bpmn', 'dir.bpmn/b.bpmn']);
    assert.deepEqual(findDiagrams('hidden', { cwd: scratch }), ['hidden/dir.bpmn/b.bpmn']);
  });

  test('an empty directory yields an empty list', () => {
    tree('empty', []);
    assert.deepEqual(findDiagrams('empty', { cwd: scratch }), []);
  });

  test('a missing directory or a file is an error, not an empty list', () => {
    tree('file', ['a.bpmn']);
    assert.throws(() => findDiagrams('does-not-exist', { cwd: scratch }), (err) => {
      assert.ok(err instanceof DiagramsError);
      assert.match(err.message, /does-not-exist\/ does not exist/);
      return true;
    });
    assert.throws(() => findDiagrams('file/a.bpmn', { cwd: scratch }), /is not a directory/);
  });

  test('rejects a path with glob syntax, which bpmnlint would not read as that file', () => {
    for (const name of ['a[1].bpmn', 'a{1}.bpmn', 'a*.bpmn', 'a+(b).bpmn', 'a(b|c).bpmn', '!a.bpmn']) {
      const dir = tree(`glob-${Buffer.from(name).toString('hex')}`, [name]);
      assert.throws(() => findDiagrams(dir), (err) => {
        assert.ok(err instanceof DiagramsError, name);
        assert.ok(err.message.includes(name), `${name}: ${err.message}`);
        return true;
      });
    }
  });

  test('allows parentheses, spaces and question marks that are not glob syntax', () => {
    tree('literal', ['a (1).bpmn', 'what?.bpmn']);
    assert.deepEqual(findDiagrams('literal', { cwd: scratch }), ['literal/a (1).bpmn', 'literal/what?.bpmn']);
  });

  test('follows a symlink to a file, not one to a directory; a dangling one is an error', (t) => {
    const dir = tree('links', ['real/a.bpmn']);
    if (!trySymlink(t, join(dir, 'real', 'a.bpmn'), join(dir, 'file-link.bpmn'))) return;
    trySymlink(t, join(dir, 'real'), join(dir, 'dir-link'));
    assert.deepEqual(findDiagrams(dir), [`${dir.split('\\').join('/')}/file-link.bpmn`, `${dir.split('\\').join('/')}/real/a.bpmn`]);

    trySymlink(t, join(dir, 'missing.bpmn'), join(dir, 'dangling.bpmn'));
    assert.throws(() => findDiagrams(dir), /dangling\.bpmn is a symlink that cannot be followed/);
  });
});

describe('resolveDiagrams', () => {
  const resolveIn = (paths) => resolveDiagrams(paths, { cwd: scratch });
  const rejects = (paths, pattern) =>
    assert.throws(() => resolveIn(paths), (err) => {
      assert.ok(err instanceof DiagramsError, String(err));
      assert.match(err.message, pattern);
      return true;
    });

  test('a file stands for itself, whatever its name; a directory for the diagrams under it', () => {
    tree('targets', ['one.bpmn', 'export.xml', 'dir/b.bpmn', 'dir/A.BPMN', 'dir/notes.txt']);
    assert.deepEqual(resolveIn(['targets/export.xml', 'targets/dir', 'targets/one.bpmn']), [
      'targets/export.xml',
      'targets/dir/A.BPMN',
      'targets/dir/b.bpmn',
      'targets/one.bpmn'
    ]);
  });

  test('keeps the spelling given and lists a file named twice once, where it first appears', () => {
    tree('twice', ['a.bpmn', 'b.bpmn']);
    assert.deepEqual(resolveIn(['./twice/b.bpmn', 'twice/', 'twice/a.bpmn']), ['./twice/b.bpmn', 'twice/a.bpmn']);
  });

  test('takes absolute paths', () => {
    const dir = tree('absolute-target', ['a.bpmn']);
    const file = join(dir, 'a.bpmn');
    assert.deepEqual(resolveDiagrams([file]), [file.split('\\').join('/')]);
  });

  test('a path that does not exist is an error, and every such path is named', () => {
    tree('partly', ['a.bpmn']);
    rejects(['partly/a.bpmn', 'partly/missing.bpmn', 'nowhere/'], /partly\/missing\.bpmn does not exist\.\nnowhere\/ does not exist\./);
  });

  test('a directory without a diagram is an error, not an empty list', () => {
    tree('no-diagrams', ['notes.txt', '.hidden.bpmn']);
    rejects(['no-diagrams/'], /^no diagram \(\*\.bpmn\) under no-diagrams\/\.$/);
  });

  test('no path at all is an error', () => {
    rejects([], /no file or directory given/);
  });

  test('an empty path is an error, not the current directory', () => {
    tree('empty-arg', ['a.bpmn']);
    rejects(['empty-arg/a.bpmn', ''], /^an empty path \(""\) names no file\.$/);
  });

  test('outside Windows, a "\\" in a path is kept and rejected as glob syntax, not read as "/"', { skip: sep === '\\' }, () => {
    // "back\slash.bpmn" is one file here; read as "back/slash.bpmn" it would
    // name another file, or none, and bpmnlint would lint nothing and pass.
    tree('backslash', ['back\\slash.bpmn', 'dir\\name/a.bpmn', 'back/slash.bpmn']);
    rejects(['backslash/back\\slash.bpmn'], /backslash\/back\\slash\.bpmn contains glob syntax/);
    rejects(['backslash/dir\\name'], /backslash\/dir\\name\/a\.bpmn/);
  });

  test('a file whose path has glob syntax is an error, as in a directory', () => {
    tree('glob-target', ['a[1].bpmn', 'sub/b{2}.bpmn']);
    rejects(['glob-target/a[1].bpmn'], /glob-target\/a\[1\]\.bpmn contains glob syntax/);
    rejects(['glob-target/sub'], /glob-target\/sub\/b\{2\}\.bpmn/);
  });
});

describe('CLI', () => {
  const run = (args) => spawnSync(process.execPath, [cli, ...args], { cwd: scratch, encoding: 'utf8' });

  test('--print0 prints every diagram, NUL-terminated', () => {
    tree('cli', ['sub dir/UPPER.BPMN', 'a.bpmn']);
    const r = run(['--print0', 'cli']);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, 'cli/a.bpmn\0cli/sub dir/UPPER.BPMN\0');
  });

  test('exits 0 with no output for an empty directory', () => {
    tree('cli-empty', []);
    const r = run(['--print0', 'cli-empty']);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, '');
  });

  test('exits 1 for a missing directory, 2 without --print0', () => {
    const missing = run(['--print0', 'cli-missing']);
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /cli-missing\/ does not exist/);
    assert.equal(run(['cli']).status, 2);
    assert.equal(run(['--print0', '--paths']).status, 2);
  });

  test('--print0 --paths prints the diagrams of files and directories', () => {
    tree('cli-paths', ['dir/b.bpmn', 'export.xml']);
    const r = run(['--print0', '--paths', 'cli-paths/export.xml', 'cli-paths/dir']);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, 'cli-paths/export.xml\0cli-paths/dir/b.bpmn\0');
  });

  test('--print0 --paths exits 1, printing nothing, for a missing path or a directory without a diagram', () => {
    tree('cli-paths-mixed', ['a.bpmn']);
    tree('cli-paths-empty', ['notes.txt']);
    const r = run(['--print0', '--paths', 'cli-paths-mixed/a.bpmn', 'cli-paths-missing.bpmn', 'cli-paths-empty']);
    assert.equal(r.status, 1);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /cli-paths-missing\.bpmn does not exist/);
    assert.match(r.stderr, /no diagram \(\*\.bpmn\) under cli-paths-empty\//);
  });
});
