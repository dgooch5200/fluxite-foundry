import { beforeEach, describe, expect, it } from "vitest";
import userEvent from "@testing-library/user-event";
import { act, render, screen, within } from "test/render";
import {
  createEmptyDeviceClassEditor,
  resetAllStores,
  testUndoLabel,
} from "test/utils";
import { CodexId, EntityId } from "app/persistentState";
import { useAppPersistentStore } from "app/store";
import { getCurrentEditor, updateCurrentEditor } from "../state";
import { exportDeviceClass } from "../export";
import { deleteParameter } from "../parametersEditor/state";
import { deleteCommand } from "../commandsEditor/state";
import {
  addStructureWithRoot,
  control,
  ROOT,
} from "features/structure3DEditor/testFixtures";
import { ControlGroupsEditor } from "./ControlGroupsEditor";

const DIMMER = EntityId("dimmer-id");
const COLOR = EntityId("color-id");
const RESET = EntityId("reset-id");

function currentEditor() {
  return getCurrentEditor(useAppPersistentStore.getState())!;
}

// The control groups as they would be exported, by structure ID.
function exportedGroups() {
  return Object.fromEntries(
    Object.entries(exportDeviceClass(currentEditor()).structures ?? {}).map(
      ([id, structure]) => [
        id,
        structure.type === "Other" ? structure.value.default?.groups : null,
      ],
    ),
  );
}

function group(number: string) {
  return screen.getByRole("group", { name: `Group ${number}` });
}

// A group's own picker comes before those of the groups nested in it.
async function pick(
  user: ReturnType<typeof userEvent.setup>,
  number: string,
  kind: "Parameter" | "Command",
  option: string,
) {
  const [picker] = within(group(number)).getAllByRole("button", {
    name: `Add ${kind}`,
  });
  await user.click(picker);
  await user.click(screen.getByRole("option", { name: option }));
  await user.keyboard("{Escape}");
}

async function renderWithGroups(count: number) {
  const user = userEvent.setup();
  render(<ControlGroupsEditor />);
  await user.click(screen.getByRole("button", { name: "Add Control Groups" }));
  for (let i = 0; i < count; i++) {
    await user.click(screen.getByRole("button", { name: "Add Group" }));
  }
  return user;
}

beforeEach(() => {
  resetAllStores();
  createEmptyDeviceClassEditor();
  updateCurrentEditor(testUndoLabel("Test Change"), (editor) => {
    const parameter = {
      class: { type: "local" as const, id: EntityId("class") },
      access: ["write" as const],
      lifetime: "runtime" as const,
      localized: {},
    };
    editor.parameters[DIMMER] = { ...parameter, codexId: CodexId("dimmer") };
    editor.parameters[COLOR] = {
      ...parameter,
      codexId: CodexId("color"),
      count: { type: "fixed", value: 2 },
    };
    editor.commands[RESET] = {
      codexId: CodexId("reset"),
      class: { type: "local", id: EntityId("class") },
      completionNotification: false,
      localized: {},
    };
  });
});

describe("ControlGroupsEditor", () => {
  it("builds named, nested groups of parameters and commands", async () => {
    const user = await renderWithGroups(1);

    await user.type(
      within(group("1")).getByRole("textbox", { name: "Name" }),
      "Head{Enter}",
    );
    await pick(user, "1", "Parameter", "dimmer");
    await pick(user, "1", "Command", "reset");
    await user.click(
      within(group("1")).getByRole("button", { name: "Add Nested Group" }),
    );
    await pick(user, "1.1", "Parameter", "color[1]");

    const name = "controlGroup_control-groups_0_name";
    expect(exportedGroups()).toEqual({
      "control-groups": [
        {
          "@name": name,
          parameters: ["dimmer"],
          commands: ["reset"],
          groups: [{ parameters: ["color[1]"] }],
        },
      ],
    });
    expect(
      exportDeviceClass(currentEditor()).localizations?.["en-US"].strings,
    ).toMatchObject({ [name]: "Head" });
  });

  it("moves a parameter out of the group it was in", async () => {
    const user = await renderWithGroups(2);

    await pick(user, "1", "Parameter", "dimmer");
    await pick(user, "1", "Parameter", "color[0]");
    await pick(user, "2", "Parameter", "dimmer");

    expect(exportedGroups()).toEqual({
      "control-groups": [
        { parameters: ["color[0]"] },
        { parameters: ["dimmer"] },
      ],
    });
  });

  it("lets separate structures group the same parameter", async () => {
    const user = await renderWithGroups(1);
    await pick(user, "1", "Parameter", "dimmer");
    await user.click(
      screen.getByRole("button", { name: "Add Control Groups" }),
    );
    await user.click(screen.getByRole("button", { name: "Add Group" }));
    await pick(user, "1", "Parameter", "dimmer");

    expect(exportedGroups()).toEqual({
      "control-groups": [{ parameters: ["dimmer"] }],
      "control-groups-1": [{ parameters: ["dimmer"] }],
    });
  });

  it("deletes a group with the groups nested in it and their names", async () => {
    const user = await renderWithGroups(2);
    const stringsBefore = Object.keys(currentEditor().localizations);
    await pick(user, "2", "Parameter", "dimmer");
    await user.click(
      within(group("1")).getByRole("button", { name: "Add Nested Group" }),
    );
    await user.type(
      within(group("1.1")).getByRole("textbox", { name: "Name" }),
      "Ring{Enter}",
    );

    await user.click(screen.getByRole("button", { name: "Delete Group 1" }));

    expect(exportedGroups()).toEqual({
      "control-groups": [{ parameters: ["dimmer"] }],
    });
    expect(Object.keys(currentEditor().controlGroups)).toHaveLength(1);
    expect(Object.keys(currentEditor().localizations)).toEqual(stringsBefore);
  });

  it("takes a deleted group out of the 3D controls it drove", async () => {
    const user = await renderWithGroups(2);
    const [first, second] = Object.keys(currentEditor().controlGroups).map(
      (id) => EntityId(id),
    );
    addStructureWithRoot({
      controls: [
        control("beam", {
          type: "controlGroups",
          controlGroups: [first, second],
        }),
      ],
    });

    await user.click(screen.getByRole("button", { name: "Delete Group 1" }));

    expect(currentEditor().structure3DNodes[ROOT].controls[0].target).toEqual({
      type: "controlGroups",
      controlGroups: [second],
    });
  });

  it("deletes a structure with everything in it", async () => {
    const user = await renderWithGroups(2);

    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(exportedGroups()).toEqual({});
    expect(currentEditor().controlGroups).toEqual({});
  });

  it("takes a deleted parameter or command out of its group", async () => {
    const user = await renderWithGroups(1);
    await pick(user, "1", "Parameter", "dimmer");
    await pick(user, "1", "Parameter", "color[0]");
    await pick(user, "1", "Command", "reset");

    act(() => {
      deleteParameter(DIMMER);
      deleteCommand(RESET);
    });

    expect(exportedGroups()).toEqual({
      "control-groups": [{ parameters: ["color[0]"] }],
    });
  });

  it("points out a member the device class does not have", async () => {
    const user = await renderWithGroups(1);
    await pick(user, "1", "Parameter", "color[1]");

    act(() =>
      updateCurrentEditor(testUndoLabel("Test Change"), (editor) => {
        editor.parameters[COLOR].count = undefined;
      }),
    );

    expect(
      screen.getByRole("button", {
        name: "color[1]: The device class has no such parameter",
      }),
    ).toBeInTheDocument();
  });

  it("keeps structure IDs distinct from the 3D structure's ID", async () => {
    updateCurrentEditor(testUndoLabel("Test Change"), (editor) => {
      editor.structure3D = {
        codexId: CodexId("control-groups"),
        access: ["read"],
        lifetime: "static",
        rootNodes: [],
      };
    });
    const user = await renderWithGroups(0);
    const id = screen.getByLabelText("ID");
    expect(id).toHaveValue("control-groups-1");

    await user.clear(id);
    await user.type(id, "control-groups{Enter}");
    expect(id).toHaveValue("control-groups-1");
  });

  it("rejects a structure ID that is already in use", async () => {
    const user = await renderWithGroups(0);
    await user.click(
      screen.getByRole("button", { name: "Add Control Groups" }),
    );

    const id = screen.getByRole("textbox", { name: "ID" });
    await user.clear(id);
    await user.type(id, "control-groups");
    expect(await screen.findByText("ID must be unique")).toBeInTheDocument();
    await user.keyboard("{Enter}");

    expect(Object.keys(exportedGroups())).toEqual([
      "control-groups",
      "control-groups-1",
    ]);
  });
});
