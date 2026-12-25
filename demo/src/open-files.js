// What opening files does to the list of open files. No DOM in here, so that
// extension/test/demo-open-files.test.mjs can test it.

const questionFor = (changed) => (changed.length === 1
  ? `${changed[0].file} has unsaved changes. Replace it anyway?`
  : `These files have unsaved changes:\n${changed.map((entry) => entry.file).join('\n')}\n\nReplace them anyway?`);

/**
 * Takes files into the list of open files. A file whose name is already open is loaded again: its
 * content replaces the open one. Where that would drop unsaved changes, `ask` gets one question for
 * all these files. On "no" they stay as they are, and the other files are opened all the same.
 *
 * @param {{ file: string, xml: string, dirty: boolean }[]} files the open files; changed in place
 * @param {{ file: string, xml: string }[]} read the files to open, with the content that was read
 * @param {(question: string) => boolean} ask
 * @returns {{ added: object[], reloaded: object[], kept: object[], first: object | undefined }} the
 *   entries of `files` by what happened to them, and the first one that was opened
 */
export function takeFiles(files, read, ask) {
  const changed = files.filter((entry) => entry.dirty && read.some(({ file }) => file === entry.file));
  const kept = changed.length && !ask(questionFor(changed)) ? changed : [];
  const added = [];
  const reloaded = [];
  let first;
  for (const { file, xml } of read) {
    let entry = files.find((f) => f.file === file);
    if (kept.includes(entry)) continue;
    if (entry) {
      entry.xml = xml;
      entry.dirty = false;
      reloaded.push(entry);
    } else {
      entry = { file, xml, dirty: false };
      files.push(entry);
      added.push(entry);
    }
    first ??= entry;
  }
  return { added, reloaded, kept, first };
}
