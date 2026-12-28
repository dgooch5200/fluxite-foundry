import * as V8 from "../v8/state";
import * as V9 from "./state";

/**
 * Migrates state from V8 to V9.
 *
 * Changes:
 * - A device class gains the `controlGroupsStructures` and `controlGroups`
 *   tables.
 */
export function migrateV8toV9(
  state: V8.AppPersistentState,
): V9.AppPersistentState {
  const documents: Record<string, V9.Document> = {};
  for (const [id, doc] of Object.entries(state.documents)) {
    documents[id] = { ...doc, controlGroupsStructures: {}, controlGroups: {} };
  }

  return { ...state, documents };
}
