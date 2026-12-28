import * as V7 from "../v7/state";
import * as V8 from "./state";

/**
 * Migrates state from V7 to V8.
 *
 * Changes:
 * - A device class gains the `controlGroupsStructures` and `controlGroups`
 *   tables.
 */
export function migrateV7toV8(
  state: V7.AppPersistentState,
): V8.AppPersistentState {
  const documents: Record<string, V8.Document> = {};
  for (const [id, doc] of Object.entries(state.documents)) {
    documents[id] = { ...doc, controlGroupsStructures: {}, controlGroups: {} };
  }

  return { ...state, documents };
}
