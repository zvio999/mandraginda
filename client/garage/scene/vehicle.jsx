import { Html, RoundedBox, useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Box3, Matrix4, MathUtils, Quaternion, Vector3 } from "three";

const BODY = "#46505b";
const TRIM = "#0f1114";
const BRAND = "#ec6c1b";
const DRACO = "https://www.gstatic.com/draco/versioned/decoders/1.5.7/";

if (typeof useGLTF.setDecoderPath === "function") useGLTF.setDecoderPath(DRACO);

function BodyMaterial() {
  return <meshStandardMaterial color={BODY} metalness={0.55} roughness={0.32} />;
}

function TrimMaterial() {
  return <meshStandardMaterial color={TRIM} metalness={0.2} roughness={0.75} />;
}

function GlassMaterial() {
  return <meshPhysicalMaterial color="#0a0e13" metalness={0.1} roughness={0.05} clearcoat={1} transparent opacity={0.88} />;
}

export function Wheel({ position, mirrored, style }) {
  const face = mirrored ? -1 : 1;
  const steel = style === "w2" || style === "steel";
  const beadlock = style === "w1" || style === "beadlock";
  const ring = steel ? "#8b939c" : BRAND;
  return (
    <group position={position}>
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.56, 0.56, 0.42, 40]} />
        <meshStandardMaterial color="#0c0d0f" roughness={0.95} />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 2]} position={[face * 0.012, 0, 0]}>
        <cylinderGeometry args={[0.34, 0.34, 0.43, 24]} />
        <meshStandardMaterial color={steel ? "#6d747c" : "#1c1f24"} metalness={0.8} roughness={steel ? 0.45 : 0.35} />
      </mesh>
      <mesh rotation={[0, Math.PI / 2, 0]} position={[face * 0.225, 0, 0]}>
        <torusGeometry args={[beadlock ? 0.4 : 0.36, beadlock ? 0.045 : 0.028, 10, 40]} />
        <meshStandardMaterial color={ring} metalness={0.6} roughness={0.3} />
      </mesh>
      {beadlock && [0, 1, 2, 3, 4, 5].map((n) => {
        const a = (n / 6) * Math.PI * 2;
        return (
          <mesh key={n} position={[face * 0.24, Math.sin(a) * 0.4, Math.cos(a) * 0.4]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.025, 0.025, 0.04, 8]} />
            <meshStandardMaterial color="#d7dde4" metalness={0.9} roughness={0.25} />
          </mesh>
        );
      })}
      <mesh rotation={[0, 0, Math.PI / 2]} position={[face * 0.23, 0, 0]}>
        <cylinderGeometry args={[0.09, 0.09, 0.04, 16]} />
        <meshStandardMaterial color="#3a4048" metalness={0.9} roughness={0.25} />
      </mesh>
    </group>
  );
}

const MOUNT_CONFIG = {
  wheel: [
    { key: "FL", names: ["Mount_Wheel_FL", "Mount_FL"] },
    { key: "FR", names: ["Mount_Wheel_FR", "Mount_FR"], flip: true },
    { key: "RL", names: ["Mount_Wheel_RL", "Mount_RL"] },
    { key: "RR", names: ["Mount_Wheel_RR", "Mount_RR"], flip: true },
  ],
  bumper_front: [{ key: "front", names: ["Mount_Bumper_Front", "Mount_Bumper"] }],
  bumper_rear: [{ key: "rear", names: ["Mount_Bumper_Rear"] }],
  winch: [{ key: "winch", names: ["Mount_Winch"] }],
  roof_rack: [{ key: "roof", names: ["Mount_Roof_Rack", "Mount_Roof"] }],
  lightbar_roof: [{ key: "roof-lightbar", names: ["Mount_Lightbar_Roof"] }],
  headlights: [
    { key: "L", names: ["Mount_Headlight_L"] },
    { key: "R", names: ["Mount_Headlight_R"] },
  ],
  taillights: [
    { key: "L", names: ["Mount_Taillight_L"] },
    { key: "R", names: ["Mount_Taillight_R"] },
  ],
  doors: [
    { key: "FL", names: ["Mount_Door_FL"] },
    { key: "FR", names: ["Mount_Door_FR"], flip: true },
    { key: "RL", names: ["Mount_Door_RL"] },
    { key: "RR", names: ["Mount_Door_RR"], flip: true },
  ],
  hood: [{ key: "hood", names: ["Mount_Hood"] }],
  snorkel: [{ key: "snorkel", names: ["Mount_Snorkel"] }],
  spare_wheel: [{ key: "spare", names: ["Mount_Spare_Wheel"] }],
};

const MOUNT_NAMES = [];
Object.keys(MOUNT_CONFIG).forEach((category) => {
  MOUNT_CONFIG[category].forEach((entry) => {
    entry.names.forEach((name) => {
      if (MOUNT_NAMES.indexOf(name) < 0) MOUNT_NAMES.push(name);
    });
  });
});

function findMounts(object) {
  const found = {};
  object.updateMatrixWorld(true);
  const inverseRoot = new Matrix4().copy(object.matrixWorld).invert();
  MOUNT_NAMES.forEach((name) => {
    const node = object.getObjectByName(name);
    if (!node) return;
    node.updateMatrixWorld(true);
    const relative = new Matrix4().multiplyMatrices(inverseRoot, node.matrixWorld);
    const position = new Vector3();
    const quaternion = new Quaternion();
    const scale = new Vector3();
    relative.decompose(position, quaternion, scale);
    found[name] = { name, position, quaternion };
  });
  return found;
}

function categoryMounts(category, mounts) {
  return (MOUNT_CONFIG[category] || []).map((entry) => {
    let mount = null;
    for (let i = 0; i < entry.names.length; i += 1) {
      if (mounts[entry.names[i]]) {
        mount = mounts[entry.names[i]];
        break;
      }
    }
    return mount ? { key: entry.key, mount, flip: !!entry.flip } : null;
  }).filter(Boolean);
}

function MountedPart({ part, mount, flip, wheelBounds, boundKey }) {
  const { scene } = useGLTF(part.glb_url, DRACO);
  const clone = useMemo(() => scene.clone(true), [scene]);
  const animated = useRef(null);
  const targetScale = Number(part.scale) || 1;
  const offsetY = Number(part.offset_y) || 0;
  const sourceBox = useMemo(() => new Box3().setFromObject(clone), [clone]);
  const measuredBox = useMemo(() => new Box3(), []);
  const mountMatrix = useMemo(() => new Matrix4(), []);
  const offsetMatrix = useMemo(() => new Matrix4(), []);
  const flipMatrix = useMemo(() => new Matrix4(), []);
  const scaleMatrix = useMemo(() => new Matrix4(), []);
  const unitScale = useMemo(() => new Vector3(1, 1, 1), []);

  useLayoutEffect(() => {
    clone.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
  }, [clone]);

  useFrame((_, dt) => {
    if (!animated.current) return;
    const next = MathUtils.damp(animated.current.scale.x, targetScale, 7, dt);
    animated.current.scale.setScalar(next);
    if (wheelBounds && boundKey) {
      mountMatrix.compose(mount.position, mount.quaternion, unitScale);
      offsetMatrix.makeTranslation(0, offsetY, 0);
      flipMatrix.makeRotationY(flip ? Math.PI : 0);
      scaleMatrix.makeScale(next, next, next);
      mountMatrix.multiply(offsetMatrix).multiply(flipMatrix).multiply(scaleMatrix);
      measuredBox.copy(sourceBox).applyMatrix4(mountMatrix);
      wheelBounds.current[boundKey] = measuredBox.min.y;
    }
  }, -1);

  useEffect(() => {
    return () => {
      if (wheelBounds && boundKey) delete wheelBounds.current[boundKey];
    };
  }, [wheelBounds, boundKey]);

  return (
    <group position={mount.position} quaternion={mount.quaternion}>
      <group position={[0, offsetY, 0]} rotation={[0, flip ? Math.PI : 0, 0]}>
        <group ref={animated} scale={0.001}>
          <primitive object={clone} dispose={null} />
        </group>
      </group>
    </group>
  );
}

class PartBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidUpdate(prev) {
    if (prev.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false });
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function PartAttachmentSystem({ object, parts, equippedParts, onMountCapabilities, wheelBounds }) {
  const mounts = useMemo(() => findMounts(object), [object]);
  const byId = useMemo(() => {
    const result = {};
    (parts || []).forEach((part) => { result[Number(part.id)] = part; });
    return result;
  }, [parts]);
  const attachmentState = useMemo(() => {
    const selected = {};
    const resolved = {};
    const capabilities = {};
    Object.keys(MOUNT_CONFIG).forEach((category) => {
      selected[category] = byId[Number(equippedParts && equippedParts[category])];
      resolved[category] = categoryMounts(category, mounts);
      capabilities[category] = resolved[category].length === MOUNT_CONFIG[category].length;
    });
    return { selected, resolved, capabilities };
  }, [mounts, byId, equippedParts]);
  const selected = attachmentState.selected;
  const resolvedMounts = attachmentState.resolved;
  const capabilities = attachmentState.capabilities;

  useEffect(() => {
    if (onMountCapabilities) onMountCapabilities(capabilities);
  }, [capabilities, onMountCapabilities]);

  useLayoutEffect(() => {
    const hidden = [];
    if (selected.wheel && capabilities.wheel) {
      ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"].forEach((name) => {
        const node = object.getObjectByName(name);
        if (node) {
          node.visible = false;
          hidden.push(node);
        }
      });
    }
    return () => hidden.forEach((obj) => { obj.visible = true; });
  }, [object, selected.wheel, capabilities.wheel]);

  return (
    <group>
      {Object.keys(MOUNT_CONFIG).map((category) => {
        const part = selected[category];
        if (!part || !capabilities[category]) return null;
        return resolvedMounts[category].map((entry) => (
          <PartBoundary key={category + "-" + entry.key + "-" + part.id} resetKey={String(part.id)}>
            <Suspense fallback={null}>
              <MountedPart
                part={part}
                mount={entry.mount}
                flip={entry.flip}
                wheelBounds={category === "wheel" ? wheelBounds : null}
                boundKey={category === "wheel" ? entry.key : ""}
              />
            </Suspense>
          </PartBoundary>
        ));
      })}
    </group>
  );
}

export function ProceduralRig({ style }) {
  const wheelSpots = [
    [0.98, 0.56, 1.32, false],
    [-0.98, 0.56, 1.32, true],
    [0.98, 0.56, -1.36, false],
    [-0.98, 0.56, -1.36, true],
  ];
  const grilleSlots = [-0.42, -0.28, -0.14, 0, 0.14, 0.28, 0.42];

  return (
    <group>
      <Html position={[0, 3.25, 0]} center distanceFactor={8} zIndexRange={[12, 0]}>
        <div className="model-chip">3D მოდელი მუშავდება</div>
      </Html>
      {wheelSpots.map(([x, y, z, mirrored]) => (
        <Wheel key={x + "-" + z} position={[x, y, z]} mirrored={mirrored} style={style} />
      ))}

      <mesh position={[0, 0.78, 0]} castShadow>
        <boxGeometry args={[1.45, 0.22, 3.9]} />
        <TrimMaterial />
      </mesh>
      <RoundedBox args={[1.86, 0.74, 3.62]} radius={0.06} smoothness={3} position={[0, 1.3, -0.05]} castShadow>
        <BodyMaterial />
      </RoundedBox>
      <mesh position={[0, 1.7, 1.02]} rotation={[0.03, 0, 0]} castShadow>
        <boxGeometry args={[1.74, 0.1, 1.42]} />
        <BodyMaterial />
      </mesh>
      <RoundedBox args={[1.8, 0.9, 2.05]} radius={0.05} smoothness={3} position={[0, 2.12, -0.78]} castShadow>
        <BodyMaterial />
      </RoundedBox>
      <mesh position={[0, 2.12, 0.27]} rotation={[-0.16, 0, 0]}>
        <boxGeometry args={[1.62, 0.74, 0.04]} />
        <GlassMaterial />
      </mesh>
      {[-0.3, -1.25].map((z) => (
        <mesh key={z} position={[0, 2.2, z]}>
          <boxGeometry args={[1.82, 0.5, 0.78]} />
          <GlassMaterial />
        </mesh>
      ))}
      <mesh position={[0, 2.2, -1.81]}>
        <boxGeometry args={[1.4, 0.48, 0.02]} />
        <GlassMaterial />
      </mesh>
      {grilleSlots.map((x) => (
        <mesh key={x} position={[x, 1.38, 1.77]}>
          <boxGeometry args={[0.08, 0.4, 0.04]} />
          <meshStandardMaterial color="#07080a" roughness={0.6} />
        </mesh>
      ))}
      {[0.68, -0.68].map((x) => (
        <group key={x} position={[x, 1.42, 1.77]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.17, 0.17, 0.05, 28]} />
            <meshStandardMaterial color="#14171b" metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0, 0.03]}>
            <circleGeometry args={[0.13, 28]} />
            <meshBasicMaterial color={[3.2, 3.1, 2.8]} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {[1, -1].map((side) =>
        [1.32, -1.36].map((z) => (
          <mesh key={side + "-" + z} position={[side * 0.98, 1.08, z]} castShadow>
            <boxGeometry args={[0.3, 0.12, 1.28]} />
            <TrimMaterial />
          </mesh>
        )),
      )}
      {[1, -1].map((side) => (
        <mesh key={side} position={[side * 0.98, 0.86, -0.02]} castShadow>
          <boxGeometry args={[0.12, 0.1, 1.5]} />
          <TrimMaterial />
        </mesh>
      ))}
      <mesh position={[0, 0.94, 1.96]} castShadow>
        <boxGeometry args={[2.06, 0.28, 0.3]} />
        <TrimMaterial />
      </mesh>
      <mesh position={[0, 0.94, 2.1]}>
        <boxGeometry args={[0.5, 0.18, 0.06]} />
        <meshStandardMaterial color="#20242a" metalness={0.8} roughness={0.4} />
      </mesh>
      {[0.62, -0.62].map((x) => (
        <mesh key={x} position={[x, 0.94, 2.14]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.07, 0.02, 8, 20]} />
          <meshStandardMaterial color={BRAND} metalness={0.5} roughness={0.35} />
        </mesh>
      ))}
      <mesh position={[0, 0.94, -1.98]} castShadow>
        <boxGeometry args={[1.96, 0.24, 0.26]} />
        <TrimMaterial />
      </mesh>
      {[0.86, -0.86].map((x) => (
        <mesh key={x} position={[x, 1.45, -1.87]}>
          <boxGeometry args={[0.12, 0.3, 0.03]} />
          <meshBasicMaterial color={[2.4, 0.15, 0.1]} toneMapped={false} />
        </mesh>
      ))}
      <group position={[0, 1.5, -2.1]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.5, 0.5, 0.32, 36]} />
          <meshStandardMaterial color="#0c0d0f" roughness={0.95} />
        </mesh>
        <mesh position={[0, 0, -0.165]}>
          <circleGeometry args={[0.3, 28]} />
          <meshStandardMaterial color="#1c1f24" metalness={0.8} roughness={0.35} />
        </mesh>
      </group>
      <mesh position={[0.97, 1.95, 0.72]} castShadow>
        <cylinderGeometry args={[0.06, 0.06, 1.05, 12]} />
        <TrimMaterial />
      </mesh>
      <mesh position={[0.97, 2.5, 0.78]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.08, 0.08, 0.2, 12]} />
        <TrimMaterial />
      </mesh>
      <group position={[0, 2.62, -0.78]}>
        <mesh castShadow>
          <boxGeometry args={[1.76, 0.05, 1.96]} />
          <meshStandardMaterial color="#121418" metalness={0.6} roughness={0.5} />
        </mesh>
        {[0.6, 0.2, -0.2, -0.6].map((z) => (
          <mesh key={z} position={[0, 0.04, z]}>
            <boxGeometry args={[1.76, 0.03, 0.06]} />
            <meshStandardMaterial color="#1d2127" metalness={0.7} roughness={0.4} />
          </mesh>
        ))}
        {[0.5, -0.5].map((x) => (
          <mesh key={x} position={[x, 0.08, -0.15]} castShadow>
            <boxGeometry args={[0.32, 0.05, 1.45]} />
            <meshStandardMaterial color={BRAND} roughness={0.6} />
          </mesh>
        ))}
        <mesh position={[0, 0.06, 1.02]}>
          <boxGeometry args={[1.42, 0.1, 0.08]} />
          <meshStandardMaterial color="#14171b" metalness={0.8} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.06, 1.065]}>
          <planeGeometry args={[1.34, 0.06]} />
          <meshBasicMaterial color={[3, 2.9, 2.6]} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

function PublishedModel({ url, parts, equippedParts, onMountCapabilities }) {
  const { scene } = useGLTF(url, DRACO);
  const clone = useMemo(() => scene.clone(true), [scene]);
  const lift = useRef(null);
  const wheelBounds = useRef({});
  const fitted = useMemo(() => {
    const box = new Box3().setFromObject(clone);
    const size = box.getSize(new Vector3());
    const center = box.getCenter(new Vector3());
    const longest = Math.max(size.x, size.z) || 1;
    const scale = 4.4 / longest;
    return {
      scale,
      minY: Number.isFinite(box.min.y) ? box.min.y : 0,
      position: [-center.x * scale, -(Number.isFinite(box.min.y) ? box.min.y : 0) * scale, -center.z * scale],
    };
  }, [clone]);

  useLayoutEffect(() => {
    clone.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
  }, [clone]);

  useFrame(() => {
    if (!lift.current) return;
    let wheelMin = Infinity;
    Object.keys(wheelBounds.current).forEach((key) => {
      const value = Number(wheelBounds.current[key]);
      if (Number.isFinite(value)) wheelMin = Math.min(wheelMin, value);
    });
    const rise = Number.isFinite(wheelMin) ? Math.max(0, fitted.minY - wheelMin) * fitted.scale : 0;
    lift.current.position.y = fitted.position[1] + rise;
  });

  return (
    <group ref={lift} position={fitted.position}>
      <group scale={fitted.scale}>
        <primitive object={clone} dispose={null} />
        <PartAttachmentSystem
          object={clone}
          parts={parts}
          equippedParts={equippedParts}
          onMountCapabilities={onMountCapabilities}
          wheelBounds={wheelBounds}
        />
      </group>
    </group>
  );
}

class ModelBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(prev) {
    if (prev.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false });
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function Vehicle({ modelUrl, parts, equippedParts, onMountCapabilities }) {
  useEffect(() => {
    if (!modelUrl && onMountCapabilities) onMountCapabilities(null);
  }, [modelUrl, onMountCapabilities]);
  if (!modelUrl) return <ProceduralRig />;
  return (
    <ModelBoundary fallback={<ProceduralRig />} resetKey={modelUrl}>
      <Suspense fallback={<ProceduralRig />}>
        <PublishedModel
          url={modelUrl}
          parts={parts}
          equippedParts={equippedParts}
          onMountCapabilities={onMountCapabilities}
        />
      </Suspense>
    </ModelBoundary>
  );
}
