import { beforeEach, describe, expect, it } from "vitest";
import {
  Box3,
  BufferAttribute,
  Group,
  Object3D,
  Raycaster,
  Vector3,
} from "three";
import { EntityId, Structure3DControl } from "app/persistentState";
import {
  createEmptyDeviceClassEditor,
  currentEditor,
  resetAllStores,
} from "test/utils";
import { beamParameters, LightBeam } from "./lightBeam";
import { buildStructureObject } from "./sceneGraph";
import {
  addBeamAngles,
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
const HEAD_ZOOM = EntityId("head-zoom");
const LEFT_ZOOM = EntityId("left-zoom");
const HEAD = EntityId("head-group");
const LEFT_CELL = EntityId("left-group");
const RIGHT_CELL = EntityId("right-group");

describe("beamParameters", () => {
  beforeEach(() => {
    resetAllStores();
    createEmptyDeviceClassEditor();
    addMotionParameters();
    addDimmers(MASTER, LEFT, RIGHT);
    addBeamAngles(HEAD_ZOOM, LEFT_ZOOM);
    addControlGroups([HEAD], {
      [HEAD]: {
        groups: [LEFT_CELL, RIGHT_CELL],
        parameters: [{ id: PAN }, { id: MASTER }, { id: HEAD_ZOOM }],
      },
      [LEFT_CELL]: { parameters: [{ id: LEFT }, { id: LEFT_ZOOM }] },
      [RIGHT_CELL]: { parameters: [{ id: RIGHT }] },
    });
  });

  const dimmersOf = (target: Structure3DControl["target"]) =>
    beamParameters(currentEditor(), target).dimmers.map(({ id }) => id);
  const dimmersOfGroups = (...controlGroups: EntityId[]) =>
    dimmersOf({ type: "controlGroups", controlGroups });

  it("finds the dimmers of a group and the groups it is nested in", () => {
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

  it("takes the zoom closest to the beam", () => {
    const zoomOf = (group: EntityId) =>
      beamParameters(currentEditor(), {
        type: "controlGroups",
        controlGroups: [group],
      }).angle?.id;

    expect(zoomOf(LEFT_CELL)).toBe(LEFT_ZOOM);
    expect(zoomOf(RIGHT_CELL)).toBe(HEAD_ZOOM);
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
      { beamLight: () => ({ brightness }) },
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

  it("opens as wide as its beam angle, less the lens", () => {
    const widthAt = (angle: number) => {
      const positions = new LightBeam("z", {
        brightness: 1,
        angle,
      }).geometry.getAttribute("position");
      const { min, max } = new Box3().setFromBufferAttribute(
        positions as BufferAttribute,
      );
      return { width: max.x - min.x, length: max.z - min.z };
    };
    const lens = widthAt(0).width;

    // Half of a 90 degree beam is 45, so it widens as fast as it goes on.
    const { width, length } = widthAt(90);
    expect((width - lens) / 2).toBeCloseTo(length);
    expect(widthAt(180).width).toBeLessThan(100);
  });

  it("doesn't count towards the fixture's size or catch clicks", () => {
    const beam = new LightBeam("z", { brightness: 1 });
    const scene = new Group().add(beam);
    scene.updateMatrixWorld();

    expect(new Box3().setFromObject(scene).isEmpty()).toBe(true);
    const ray = new Raycaster(new Vector3(5, 0, 1), new Vector3(-1, 0, 0));
    expect(ray.intersectObject(scene)).toEqual([]);
  });
});
