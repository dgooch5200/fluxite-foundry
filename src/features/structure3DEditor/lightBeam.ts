import {
  Box3,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from "three";
import {
  CodexId,
  DeviceClassDocument,
  EntityId,
  ParameterReference,
  Structure3DControl,
  Structure3DControlTarget,
} from "app/persistentState";

const INTENSITY_LIBRARY = "org.esta.lib.intensity-color";
const DIMMER_CLASS = CodexId("intensity/dimmer");

/**
 * The dimmers of a beam: those in its control groups, and in the groups those
 * are nested in.
 */
export function beamDimmers(
  {
    parameters,
    controlGroups,
  }: Pick<DeviceClassDocument, "parameters" | "controlGroups">,
  target: Structure3DControlTarget,
): ParameterReference[] {
  const parentOf = (id: EntityId) =>
    Object.keys(controlGroups)
      .map(EntityId)
      .find((parent) => controlGroups[parent].groups.includes(id));

  const members = (id: EntityId | undefined): ParameterReference[] =>
    id === undefined
      ? []
      : [...members(parentOf(id)), ...(controlGroups[id]?.parameters ?? [])];

  const references =
    target.type === "parameter"
      ? [target.parameter]
      : target.controlGroups.flatMap(members);

  return references.filter((ref, index) => {
    const classRef = parameters[ref.id]?.class;
    return (
      classRef?.type === "imported" &&
      classRef.library === INTENSITY_LIBRARY &&
      classRef.codexId === DIMMER_CLASS &&
      // Groups can share a parent, or be alternatives that hold the same dimmer.
      references.findIndex(
        (other) => other.id === ref.id && other.index === ref.index,
      ) === index
    );
  });
}

// Meters. TODO: the angle is fixed, whatever the fixture's zoom is.
const LENGTH = 2;
const LENS_RADIUS = 0.05;
const HALF_ANGLE = MathUtils.degToRad(6);

const FORWARD = new Vector3(0, 0, 1);

// Along +Z from the origin, fading out towards the far end.
const GEOMETRY = (() => {
  const geometry = new CylinderGeometry(
    LENS_RADIUS + LENGTH * Math.tan(HALF_ANGLE),
    LENS_RADIUS,
    LENGTH,
    48,
    1,
    true,
  )
    .translate(0, LENGTH / 2, 0)
    .rotateX(Math.PI / 2);
  const positions = geometry.getAttribute("position");
  const colors = Array.from({ length: positions.count }, (_, i) => [
    1,
    1,
    1,
    1 - positions.getZ(i) / LENGTH,
  ]);
  geometry.setAttribute("color", new Float32BufferAttribute(colors.flat(), 4));
  // Empty, so the selection box and centering measure the fixture alone.
  geometry.boundingBox = new Box3();
  return geometry;
})();

/** Shines from its origin along the given axis. Brightness is 0 to 1. */
export class LightBeam extends Mesh<CylinderGeometry, MeshBasicMaterial> {
  // Ambient occlusion leaves out lines, and light shouldn't cast any.
  readonly isLine = true;

  constructor(axis: Structure3DControl["axis"], brightness: number) {
    super(
      GEOMETRY,
      new MeshBasicMaterial({
        color: 0xffd98a,
        opacity: brightness * 0.6,
        transparent: true,
        vertexColors: true,
        side: DoubleSide,
        depthWrite: false,
      }),
    );
    const direction = new Vector3();
    direction[axis] = 1;
    this.quaternion.setFromUnitVectors(FORWARD, direction);
  }

  // Clicks go through to what is behind.
  raycast() {}

  dispose() {
    this.material.dispose();
  }
}
