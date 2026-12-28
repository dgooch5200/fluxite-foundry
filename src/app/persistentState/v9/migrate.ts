import * as V8 from "../v8/state";
import * as V9 from "./state";

/**
 * Migrates state from V8 to V9.
 *
 * Changes:
 * - A device class gains the `controlGroupsStructures` and `controlGroups`
 *   tables.
 * - A 3D structure's control refers to a control group by ID, not by path. V8
 *   has no groups to resolve a path to, so any it holds stay as they are and
 *   read as missing groups.
 */
export function migrateV8toV9(
  state: V8.AppPersistentState,
): V9.AppPersistentState {
  const documents: Record<string, V9.Document> = {};
  for (const [id, doc] of Object.entries(state.documents)) {
    documents[id] = {
      ...doc,
      controlGroupsStructures: {},
      controlGroups: {},
    } as V9.Document;
  }

  return { ...state, documents };
}
