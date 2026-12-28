import { describe, expect, test } from "vitest";
import { DeviceClass, Structure } from "@cpwg-community/delver";
import { getDefaultDeviceClass } from "codex/codex";
import {
  DeviceClassDocument,
  EntityId,
  LocalizationDbSchema,
  LocalizationKey,
} from "app/persistentState";
import { exportDeviceClass } from "../export";
import { getImportedDeviceClassEditor } from "../import";

function controlGroups(value?: Record<string, unknown>): Structure {
  return {
    type: "Other",
    value: {
      library: "org.esta.lib.core",
      class: "control-groups",
      access: ["read"],
      lifetime: "static",
      ...(value ? { default: value } : {}),
    },
  };
}

function importStructures(
  structures: Record<string, Structure>,
): DeviceClassDocument {
  const base = getDefaultDeviceClass("test-device", "en-US");
  const deviceClass: DeviceClass = {
    ...base,
    structures,
    parameters: {
      ...base.parameters,
      color: {
        library: "org.esta.lib.intensity-color",
        class: "color/rgb/red",
        access: ["write"],
        lifetime: "runtime",
        count: { type: "fixed", value: 3 },
      },
    },
    commands: {
      reset: {
        library: "org.esta.lib.core",
        class: "reset",
        completionNotification: false,
      },
    },
    localizations: {
      "en-US": { strings: { cell_name: "Cell", inner_name: "Inner" } },
    },
  };
  return getImportedDeviceClassEditor(
    { type: "org", id: "test-org" },
    "test-device",
    "1.0.0",
    deviceClass,
  );
}

describe("control groups in Fluxite Codex", () => {
  test("survive an import and export unchanged", () => {
    const structures = {
      "mode-a-groups": controlGroups({
        groups: [
          {
            "@name": "cell_name",
            groups: [
              { "@name": "inner_name", parameters: ["color[2]", "color[0]"] },
              {},
            ],
            parameters: ["main-dimmer"],
            commands: ["reset"],
          },
          { parameters: ["not-a-parameter"], commands: ["not-a-command"] },
        ],
      }),
      "mode-b-groups": controlGroups({
        groups: [{ parameters: ["main-dimmer"] }],
      }),
      "read-from-the-device": controlGroups(),
    };

    expect(exportDeviceClass(importStructures(structures)).structures).toEqual(
      structures,
    );
  });

  test("follow a parameter and a command that are renamed", () => {
    const editor = importStructures({
      "control-groups": controlGroups({
        groups: [{ parameters: ["color[1]"], commands: ["reset"] }],
      }),
    });
    for (const entity of [
      ...Object.values(editor.parameters),
      ...Object.values(editor.commands),
    ]) {
      entity.codexId = `new-${entity.codexId}` as typeof entity.codexId;
    }

    expect(exportDeviceClass(editor).structures).toEqual({
      "control-groups": controlGroups({
        groups: [{ parameters: ["new-color[1]"], commands: ["new-reset"] }],
      }),
    });
  });

  test("skip the parts of a structure that are malformed", () => {
    const editor = importStructures({
      a: controlGroups({ groups: "nope" }),
      b: controlGroups({
        groups: [null, { "@name": 1, parameters: ["main-dimmer", 2] }],
      }),
    });

    expect(exportDeviceClass(editor).structures).toEqual({
      a: controlGroups(),
      b: controlGroups({ groups: [{}, { parameters: ["main-dimmer"] }] }),
    });
  });

  test("name a string created in the app after the group's position", () => {
    const editor = importStructures({
      "control-groups": controlGroups({ groups: [{}, { groups: [{}] }] }),
    });
    const [structure] = Object.values(editor.controlGroupsStructures);
    const nestedId = editor.controlGroups[structure.groups[1]].groups[0];
    const key = LocalizationKey("internal");
    editor.localizations[key] = {
      strings: LocalizationDbSchema.parse({ "en-US": "Ring" }),
    };
    editor.controlGroups[EntityId(nestedId)].localized.name = key;

    const exported = exportDeviceClass(editor);

    const name = "controlGroup_control-groups_1_0_name";
    expect(exported.structures).toEqual({
      "control-groups": controlGroups({
        groups: [{}, { groups: [{ "@name": name }] }],
      }),
    });
    expect(exported.localizations?.["en-US"].strings?.[name]).toBe("Ring");
  });
});
