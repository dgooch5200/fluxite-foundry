import { DriverParamState } from "@cpwg-community/delver";
import { EntityId } from "app/persistentState";
import { DmxControllerLayout } from "app/runtimeState";
import { useAppRuntimeStore } from "app/store";
import { resolveDmxSerializerId } from "../dmxEditor/modes";
import {
  editorRuntimeField,
  updateEditorRuntimeState,
  useEditorRuntimeField,
} from "../runtimeState";
import { useCurrentEditorId, useCurrentEditorPart } from "../state";
import { paramStatesByRef } from "./parameterValues";

export const DEFAULT_DMX_CONTROLLER_LAYOUT: DmxControllerLayout = "horizontal";

export function useDmxControllerLayout(
  documentId: EntityId | undefined,
): DmxControllerLayout {
  return (
    useEditorRuntimeField(documentId, "dmxControllerLayout") ??
    DEFAULT_DMX_CONTROLLER_LAYOUT
  );
}

export function setDmxControllerLayout(
  documentId: EntityId,
  layout: DmxControllerLayout,
) {
  updateEditorRuntimeState(documentId, (state) => {
    state.dmxControllerLayout = layout;
  });
}

export function useDmxParamStates():
  | Record<string, DriverParamState>
  | undefined {
  return useEditorRuntimeField(useCurrentEditorId(), "dmxParamStates");
}

export function setDmxParamStates(
  documentId: EntityId,
  paramStates: DriverParamState[],
) {
  updateEditorRuntimeState(documentId, (state) => {
    state.dmxParamStates = Object.fromEntries(paramStatesByRef(paramStates));
  });
}

export function updateDmxParamStates(
  documentId: EntityId,
  updates: DriverParamState[],
) {
  updateEditorRuntimeState(documentId, (state) => {
    if (state.dmxParamStates) {
      Object.assign(
        state.dmxParamStates,
        Object.fromEntries(paramStatesByRef(updates)),
      );
    }
  });
}

// A document's controller tabs share one entry, so only the last to close clears it.
const controllersOnScreen = new Map<EntityId, number>();

export function showDmxParamStates(
  documentId: EntityId,
  paramStates: DriverParamState[],
) {
  controllersOnScreen.set(
    documentId,
    (controllersOnScreen.get(documentId) ?? 0) + 1,
  );
  setDmxParamStates(documentId, paramStates);
}

export function hideDmxParamStates(documentId: EntityId) {
  const remaining = (controllersOnScreen.get(documentId) ?? 1) - 1;
  if (remaining > 0) {
    controllersOnScreen.set(documentId, remaining);
    return;
  }
  controllersOnScreen.delete(documentId);
  // Closing a document has already dropped its runtime state, and an update would
  // bring it back.
  if (
    editorRuntimeField(
      useAppRuntimeStore.getState(),
      documentId,
      "dmxParamStates",
    )
  ) {
    updateEditorRuntimeState(documentId, (state) => {
      delete state.dmxParamStates;
    });
  }
}

/**
 * The ID of the serializer the test controller is built from. undefined if the
 * document has no serializers.
 */
export function useControllerDmxSerializerId(): EntityId | undefined {
  const documentId = useCurrentEditorId();
  const selectedId = useEditorRuntimeField(
    documentId,
    "dmxControllerSerializer",
  );
  return useCurrentEditorPart((editor) =>
    resolveDmxSerializerId(editor.dmxSerializers, selectedId),
  );
}

/** Selects the serializer that a document's test controller is built from. */
export function selectControllerDmxSerializer(
  documentId: EntityId,
  serializerId: EntityId,
) {
  updateEditorRuntimeState(documentId, (state) => {
    state.dmxControllerSerializer = serializerId;
  });
}
