import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

const TRANSIENT_CODES = new Set(["EPERM", "EBUSY", "EACCES"]);
const RENAME_RETRIES = 4;

function sleepSync(ms) {
  const shared = new SharedArrayBuffer(4);
  Atomics.wait(new Int32Array(shared), 0, 0, ms);
}

function renameWithRetry(source, target) {
  for (let attempt = 0; attempt <= RENAME_RETRIES; attempt++) {
    try {
      fs.renameSync(source, target);
      return;
    } catch (error) {
      if (!TRANSIENT_CODES.has(error?.code) || attempt === RENAME_RETRIES) {
        throw error;
      }
      sleepSync(15 * (attempt + 1));
    }
  }
}

/**
 * Atomically write UTF-8 text to `filename` via a sibling temporary file + fsync + rename.
 */
export function atomicWrite(filename, content) {
  const dir = path.dirname(filename);
  fs.mkdirSync(dir, { recursive: true });
  const tempFile = path.join(
    dir,
    `.${path.basename(filename)}.${process.pid}.${randomUUID()}.tmp`,
  );
  let fd;
  try {
    fd = fs.openSync(tempFile, "wx", 0o600);
    fs.writeFileSync(fd, content, "utf8");
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    renameWithRetry(tempFile, filename);
  } finally {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch { /* ignore */ }
    }
    fs.rmSync(tempFile, { force: true });
  }
}

/**
 * Emit a CSP-safe static JS snapshot for the Magpie plugin page.
 * Magpie's sandboxed iframe uses `connect-src 'none'`, so data is delivered
 * via local script globals rather than fetch().
 */
export function writePageSnapshot(directory, name, value) {
  const safeJson = JSON.stringify(value)
    .replaceAll("<", "\\u003c")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");
  const globalKey = `__CLAUDE_SUBAGENT_ROUTER_${name.toUpperCase()}__`;
  atomicWrite(
    path.join(directory, `${name}.js`),
    `globalThis.${globalKey} = ${safeJson};\n`,
  );
}
