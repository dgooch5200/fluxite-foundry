import { useMemo } from "react";
import { msg } from "@lingui/core/macro";
import { useAuthoringLocale } from "app/store";
import { newEntityId } from "app/stateUtils";
import {
  CodexId,
  ControlGroupsStructure,
  DeviceClassDocument,
  EntityId,
} from "app/persistentState";
import { localize } from "features/localizations/localize";
import { getUniqueItemId, ItemEditor } from "utils/utils";
import {
  structureCodexIds,
  updateCurrentEditor,
  useCurrentEditorPart,
  useCurrentEditorPartShallow,
  useSourceLocale,
} from "../state";
import {
  removeDeviceClassLocalizations,
  setDeviceClassLocalizedValue,
} from "../localizationRegistry";
import {
  commandCurrentCodexId,
  parameterInstanceReferences,
  parameterReferenceFromString,
  parameterReferenceString,
  resolveCommandId,
} from "../referenceResolution";

const UNDO = {
  addStructure: msg({
    id: "deviceClassEditor.controlGroups.undo.addStructure",
    message: "Add Control Groups",
  }),
  changeStructureId: msg({
    id: "deviceClassEditor.controlGroups.undo.changeStructureId",
    message: "Change Control Groups ID",
  }),
  deleteStructure: msg({
    id: "deviceClassEditor.controlGroups.undo.deleteStructure",
    message: "Delete Control Groups",
  }),
  addGroup: msg({
    id: "deviceClassEditor.controlGroups.undo.addGroup",
    message: "Add Control Group",
  }),
  editGroup: msg({
    id: "deviceClassEditor.controlGroups.undo.editGroup",
    message: "Edit Control Group",
  }),
  deleteGroup: msg({
    id: "deviceClassEditor.controlGroups.undo.deleteGroup",
    message: "Delete Control Group",
  }),
};

/** What a group holds, besides other groups. */
export type MemberKind = "parameters" | "commands";

export interface ControlGroupInfo {
  name: string;
  groups: EntityId[];
}

// The given groups and every group nested in them.
function withNestedGroups(
  editor: DeviceClassDocument,
  ids: EntityId[],
): EntityId[] {
  return ids.flatMap((id) => [
    id,
    ...withNestedGroups(editor, editor.controlGroups[id]?.groups ?? []),
  ]);
}

function groupsInStructure(
  editor: DeviceClassDocument,
  structureId: EntityId,
): EntityId[] {
  return withNestedGroups(
    editor,
    editor.controlGroupsStructures[structureId]?.groups ?? [],
  );
}

// A group's members as Fluxite Codex references.
function memberReferences(
  editor: DeviceClassDocument,
  groupId: EntityId,
  kind: MemberKind,
): string[] {
  const group = editor.controlGroups[groupId];
  if (!group) {
    return [];
  }
  return kind === "parameters"
    ? group.parameters.map((ref) => parameterReferenceString(editor, ref))
    : group.commands.map((id) => commandCurrentCodexId(editor, id));
}

// ---------------------------------------------------------------------------
// Read
// ---------------------------------------------------------------------------

export function useControlGroupsStructures(): ItemEditor[] {
  const structures = useCurrentEditorPart(
    (editor) => editor.controlGroupsStructures,
  );
  return useMemo(
    () =>
      Object.entries(structures ?? {}).map(([id, { codexId }]) => ({
        id: EntityId(id),
        codexId,
      })),
    [structures],
  );
}

export function useControlGroupsStructure(
  id: EntityId,
): ControlGroupsStructure | undefined {
  return useCurrentEditorPart((editor) => editor.controlGroupsStructures[id]);
}

export function useControlGroup(id: EntityId): ControlGroupInfo | undefined {
  const group = useCurrentEditorPart((editor) => editor.controlGroups[id]);
  const localizations = useCurrentEditorPart((editor) => editor.localizations);
  const locale = useAuthoringLocale();
  const sourceLocale = useSourceLocale();

  if (!group || !localizations) {
    return undefined;
  }

  const nameKey = group.localized.name;
  return {
    name: nameKey
      ? localize(localizations, nameKey, locale, sourceLocale).value
      : "",
    groups: group.groups,
  };
}

/** A group's members, as Fluxite Codex references such as "color[2]". */
export function useControlGroupMembers(
  groupId: EntityId,
  kind: MemberKind,
): string[] {
  return (
    useCurrentEditorPartShallow((editor) =>
      memberReferences(editor, groupId, kind),
    ) ?? []
  );
}

/** Every reference that a control group could hold. */
export function useMemberCandidates(kind: MemberKind): string[] {
  return (
    useCurrentEditorPartShallow((editor) =>
      kind === "parameters"
        ? Object.entries(editor.parameters).flatMap(([id, parameter]) =>
            parameterInstanceReferences(EntityId(id), parameter).map((ref) =>
              parameterReferenceString(editor, ref),
            ),
          )
        : Object.values(editor.commands).map(({ codexId }) => codexId),
    ) ?? []
  );
}

/** The references held by the structure's groups other than the given one. */
export function useMembersOfOtherGroups(
  structureId: EntityId,
  groupId: EntityId,
  kind: MemberKind,
): string[] {
  return (
    useCurrentEditorPartShallow((editor) =>
      groupsInStructure(editor, structureId)
        .filter((id) => id !== groupId)
        .flatMap((id) => memberReferences(editor, id, kind)),
    ) ?? []
  );
}

// ---------------------------------------------------------------------------
// Write
// ---------------------------------------------------------------------------

export function addControlGroupsStructure() {
  updateCurrentEditor(UNDO.addStructure, (editor) => {
    editor.controlGroupsStructures[newEntityId()] = {
      codexId: CodexId(
        getUniqueItemId(structureCodexIds(editor), "control-groups"),
      ),
      access: ["read"],
      lifetime: "static",
      groups: [],
    };
  });
}

export function changeControlGroupsStructureCodexId(
  id: EntityId,
  codexId: CodexId,
) {
  updateCurrentEditor(UNDO.changeStructureId, (editor) => {
    const structure = editor.controlGroupsStructures[id];
    if (structure) {
      structure.codexId = codexId;
    }
  });
}

export function deleteControlGroupsStructure(id: EntityId) {
  updateCurrentEditor(UNDO.deleteStructure, (editor) => {
    removeGroups(editor, groupsInStructure(editor, id));
    delete editor.controlGroupsStructures[id];
  });
}

/** Adds an empty group to the end of a structure or of another group. */
export function addControlGroup(parentId: EntityId) {
  updateCurrentEditor(UNDO.addGroup, (editor) => {
    const parent =
      editor.controlGroupsStructures[parentId] ??
      editor.controlGroups[parentId];
    if (!parent) {
      return;
    }

    const id = newEntityId();
    editor.controlGroups[id] = {
      groups: [],
      parameters: [],
      commands: [],
      localized: {},
    };
    parent.groups.push(id);
  });
}

export function setControlGroupName(
  id: EntityId,
  newValue: string,
  locale: string,
) {
  updateCurrentEditor(UNDO.editGroup, (editor) => {
    setDeviceClassLocalizedValue(
      editor,
      { table: "controlGroups", entityId: id, field: "name" },
      newValue,
      locale,
    );
  });
}

/**
 * Replaces a group's members. A parameter or command may only be in one group
 * of a structure, so the new members are taken out of any other.
 */
export function setControlGroupMembers(
  structureId: EntityId,
  groupId: EntityId,
  kind: MemberKind,
  references: string[],
) {
  updateCurrentEditor(UNDO.editGroup, (editor) => {
    for (const id of groupsInStructure(editor, structureId)) {
      const members =
        id === groupId
          ? references
          : memberReferences(editor, id, kind).filter(
              (reference) => !references.includes(reference),
            );

      const group = editor.controlGroups[id];
      if (kind === "parameters") {
        group.parameters = members.map((reference) =>
          parameterReferenceFromString(editor, reference),
        );
      } else {
        group.commands = members.map((codexId) =>
          resolveCommandId(editor, CodexId(codexId)),
        );
      }
    }
  });
}

/** Deletes a group along with the groups nested in it. */
export function deleteControlGroup(id: EntityId) {
  updateCurrentEditor(UNDO.deleteGroup, (editor) => {
    removeGroups(editor, withNestedGroups(editor, [id]));

    for (const parent of [
      ...Object.values(editor.controlGroupsStructures),
      ...Object.values(editor.controlGroups),
    ]) {
      parent.groups = parent.groups.filter((child) => child !== id);
    }
  });
}

function removeGroups(editor: DeviceClassDocument, ids: EntityId[]) {
  removeDeviceClassLocalizations(
    editor,
    ids.map((entityId) => ({ table: "controlGroups", entityId })),
  );
  for (const id of ids) {
    delete editor.controlGroups[id];
  }
  for (const { controls } of Object.values(editor.structure3DNodes)) {
    for (const { target } of controls) {
      if (target.type === "controlGroups") {
        target.controlGroups = target.controlGroups.filter(
          (id) => !ids.includes(id),
        );
      }
    }
  }
}
