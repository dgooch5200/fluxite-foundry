import { beforeEach, describe, expect, it } from "vitest";
import { Box3, Group, Object3D, Raycaster, Vector3 } from "three";
import { EntityId, Structure3DControl } from "app/persistentState";
import {
  createEmptyDeviceClassEditor,
  currentEditor,
  resetAllStores,
} from "test/utils";
import { beamDimmers, LightBeam } from "./lightBeam";
import { buildStructureObject } from "./sceneGraph";
import {
  addControlGroups,
  addDimmers,
  addMotionParameters,
  control,
  makeNode,
  PAN,
} from "./testFixtures";

const MASTER = EntityId("master");
const LEFT = EntityId("left");
const RIGHT = EntityId("right");
const HEAD = EntityId("head-group");
const LEFT_CELL = EntityId("left-group");
const RIGHT_CELL = EntityId("right-group");

describe("beamDimmers", () => {
  beforeEach(() => {
    resetAllStores();
    createEmptyDeviceClassEditor();
    addMotionParameters();
    addDimmers(MASTER, LEFT, RIGHT);
    addControlGroups([HEAD], {
      [HEAD]: {
        groups: [LEFT_CELL, RIGHT_CELL],
        parameters: [{ id: PAN }, { id: MASTER }],
      },
      [LEFT_CELL]: { parameters: [{ id: LEFT }] },
      [RIGHT_CELL]: { parameters: [{ id: RIGHT }] },
    });
  });

  const dimmersOf = (target: Structure3DControl["target"]) =>
    beamDimmers(currentEditor(), target).map(({ id }) => id);
  const dimmersOfGroups = (...controlGroups: EntityId[]) =>
    dimmersOf({ type: "controlGroups", controlGroups });

  it("finds those of a group and the groups it is nested in", () => {
    expect(dimmersOfGroups(LEFT_CELL)).toEqual([MASTER, LEFT]);
    expect(dimmersOfGroups(HEAD)).toEqual([MASTER]);
  });

  it("counts a dimmer once however many groups lead to it", () => {
    expect(dimmersOfGroups(LEFT_CELL, RIGHT_CELL)).toEqual([
      MASTER,
      LEFT,
      RIGHT,
    ]);
  });

  it("finds none in a group that doesn't exist", () => {
    expect(dimmersOfGroups(EntityId("deleted"))).toEqual([]);
  });

  it("takes a parameter driving the beam itself, if it is a dimmer", () => {
    expect(dimmersOf({ type: "parameter", parameter: { id: LEFT } })).toEqual([
      LEFT,
    ]);
    expect(dimmersOf({ type: "parameter", parameter: { id: PAN } })).toEqual(
      [],
    );
  });
});

describe("LightBeam", () => {
  const beamsIn = (root: Object3D) => {
    const beams: LightBeam[] = [];
    root.traverse((object) => {
      if (object instanceof LightBeam) beams.push(object);
    });
    return beams;
  };
  const build = (brightness: number, axis: Structure3DControl["axis"] = "z") =>
    buildStructureObject(
      {
        [EntityId("head")]: makeNode({
          controls: [
            {
              ...control("beam", { type: "controlGroups", controlGroups: [] }),
              axis,
            },
          ],
        }),
      },
      [EntityId("head")],
      { beamBrightness: () => brightness },
    );

  it("is as strong as its brightness, and gone at zero", () => {
    const [half] = beamsIn(build(0.5));
    const [full] = beamsIn(build(1));

    expect(half.material.opacity).toBeCloseTo(full.material.opacity / 2);
    expect(beamsIn(build(0))).toEqual([]);
  });

  it.each(["x", "y", "z"] as const)("shines along +%s", (axis) => {
    const [beam] = beamsIn(build(1, axis));

    const direction = new Vector3(0, 0, 1).applyQuaternion(beam.quaternion);

    expect(direction[axis]).toBeCloseTo(1);
  });

  it("doesn't count towards the fixture's size or catch clicks", () => {
    const beam = new LightBeam("z", 1);
    const scene = new Group().add(beam);
    scene.updateMatrixWorld();

    expect(new Box3().setFromObject(scene).isEmpty()).toBe(true);
    const ray = new Raycaster(new Vector3(5, 0, 1), new Vector3(-1, 0, 0));
    expect(ray.intersectObject(scene)).toEqual([]);
  });
});
