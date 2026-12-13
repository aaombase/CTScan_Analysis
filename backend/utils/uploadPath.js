import path from "path";
import { fileURLToPath } from "url";

export const UPLOADS_DIR = fileURLToPath(new URL("../uploads/", import.meta.url));

/** Resolve only a filename generated under the application uploads directory. */
export function resolveUploadPath(publicUrl) {
  if (typeof publicUrl !== "string" || !publicUrl.startsWith("/uploads/")) {
    throw new TypeError("Invalid upload reference");
  }

  const filename = publicUrl.slice("/uploads/".length);
  if (!filename || filename !== path.basename(filename) || filename === "." || filename === "..") {
    throw new TypeError("Invalid upload filename");
  }

  const root = path.resolve(UPLOADS_DIR);
  const resolved = path.resolve(root, filename);
  if (!resolved.startsWith(root + path.sep)) {
    throw new TypeError("Upload path escapes the storage directory");
  }
  return resolved;
}