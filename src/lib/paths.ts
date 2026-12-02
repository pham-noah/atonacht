/**
 * The one test for a path that came from a file or a ZIP: it may only be made of plain segments. `..` climbs out of the
 * notes folder and an empty segment means a doubled slash, both of which turn a relative path into something that writes
 * somewhere else. Anything stricter (no hidden folders, no leading slash) belongs to the caller, because the trash is a
 * hidden folder that a backup is supposed to keep.
 */
export const hasBadSegment = (p: string) => p.split("/").some((s) => s === ".." || s === "");
