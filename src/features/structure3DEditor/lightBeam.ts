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

const DIMMER = {
  library: "org.esta.lib.intensity-color",
  codexId: CodexId("intensity/dimmer"),
};
const BEAM_ANGLE = {
  library: "org.esta.lib.shape",
  codexId: CodexId("shape/zoom/beam-angle"),
};

export interface BeamParameters {
  dimmers: ParameterReference[];
  /** The fixture's zoom. */
  angle?: ParameterReference;
}

/**
 * The parameters that shape a beam: those in its control groups, and in the
 * groups those are nested in.
 */
export function beamParameters(
  {
    parameters,
    controlGroups,
  }: Pick<DeviceClassDocument, "parameters" | "controlGroups">,
  target: Structure3DControlTarget,
): BeamParameters {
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

  const ofClass = ({ library, codexId }: typeof DIMMER) =>
    references.filter((ref, index) => {
      const classRef = parameters[ref.id]?.class;
      return (
        classRef?.type === "imported" &&
        classRef.library === library &&
        classRef.codexId === codexId &&
        // Groups can share a parent, or be alternatives that hold the same one.
        references.findIndex(
          (other) => other.id === ref.id && other.index === ref.index,
        ) === index
      );
    });

  // Every dimmer dims the beam, but only the innermost zoom sets its angle.
  return { dimmers: ofClass(DIMMER), angle: ofClass(BEAM_ANGLE).at(-1) };
}

export interface BeamLight {
  /** From 0 to 1. */
  brightness: number;
  /** Across the whole cone, in degrees. */
  angle?: number;
}

export const DEFAULT_BEAM_ANGLE = 12;
// Short of 180, where the cone would be infinitely wide.
const MAX_BEAM_ANGLE = 170;

// Meters
const LENGTH = 2;
const LENS_RADIUS = 0.05;

const FORWARD = new Vector3(0, 0, 1);

// Along +Z from the origin, fading out towards the far end.
function beamGeometry(angle: number): CylinderGeometry {
  const halfAngle = MathUtils.degToRad(
    MathUtils.clamp(angle, 0, MAX_BEAM_ANGLE) / 2,
  );
  const geometry = new CylinderGeometry(
    LENS_RADIUS + LENGTH * Math.tan(halfAngle),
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
}

/** Shines from its origin along the given axis. */
export class LightBeam extends Mesh<CylinderGeometry, MeshBasicMaterial> {
  // Ambient occlusion leaves out lines, and light shouldn't cast any.
  readonly isLine = true;

  constructor(
    axis: Structure3DControl["axis"],
    { brightness, angle = DEFAULT_BEAM_ANGLE }: BeamLight,
  ) {
    super(
      beamGeometry(angle),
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
    this.geometry.dispose();
    this.material.dispose();
  }
}
