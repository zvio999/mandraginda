import { Html, RoundedBox, TransformControls, useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { Component, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Box3, Matrix4, MathUtils, Quaternion, Vector3 } from "three";
import { useGarage } from "../context.jsx";
import { ACCESSORY_CATEGORIES, placementSignature, slotId } from "../placements.js";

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

const WHEEL_MOUNTS = [
  { key: "FL", names: ["Mount_Wheel_FL", "Mount_FL"] },
  { key: "FR", names: ["Mount_Wheel_FR", "Mount_FR"], flip: true },
  { key: "RL", names: ["Mount_Wheel_RL", "Mount_RL"] },
  { key: "RR", names: ["Mount_Wheel_RR", "Mount_RR"], flip: true },
];

const WHEEL_MOUNT_NAMES = [];
WHEEL_MOUNTS.forEach((entry) => {
  entry.names.forEach((name) => {
    if (WHEEL_MOUNT_NAMES.indexOf(name) < 0) WHEEL_MOUNT_NAMES.push(name);
  });
});

const LEGACY_WHEELS = { Wheel_FL: true, Wheel_FR: true, Wheel_RL: true, Wheel_RR: true };

function isStockWheel(name) {
  return name.indexOf("Stock_Wheel") === 0 || !!LEGACY_WHEELS[name];
}

function findMounts(object) {
  const found = {};
  object.updateMatrixWorld(true);
  const inverseRoot = new Matrix4().copy(object.matrixWorld).invert();
  WHEEL_MOUNT_NAMES.forEach((name) => {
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

function wheelMounts(mounts) {
  return WHEEL_MOUNTS.map((entry) => {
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

function collectVisibleBounds(root, target, meshBox) {
  target.makeEmpty();
  const walk = (obj) => {
    if (!obj.visible) return;
    if (obj.isMesh && obj.geometry) {
      const geom = obj.geometry;
      if (!geom.boundingBox) geom.computeBoundingBox();
      if (geom.boundingBox && !geom.boundingBox.isEmpty()) {
        meshBox.copy(geom.boundingBox).applyMatrix4(obj.matrixWorld);
        target.union(meshBox);
      }
    }
    const children = obj.children;
    for (let i = 0; i < children.length; i += 1) walk(children[i]);
  };
  root.updateWorldMatrix(true, true);
  walk(root);
}

function MountedPart({ part, mount, flip, onGeometryChange }) {
  const { scene } = useGLTF(part.glb_url, DRACO);
  const clone = useMemo(() => scene.clone(true), [scene]);
  const animated = useRef(null);
  const targetScale = Number(part.scale) || 1;
  const offsetY = Number(part.offset_y) || 0;

  useLayoutEffect(() => {
    clone.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    if (onGeometryChange) onGeometryChange();
  }, [clone, onGeometryChange]);

  useFrame((_, dt) => {
    if (!animated.current) return;
    const current = animated.current.scale.x;
    let next = MathUtils.damp(current, targetScale, 7, dt);
    if (Math.abs(next - targetScale) <= 0.0001) next = targetScale;
    animated.current.scale.setScalar(next);
    if (onGeometryChange && next !== current) onGeometryChange();
  }, -1);

  useEffect(() => {
    return () => { if (onGeometryChange) onGeometryChange(); };
  }, [onGeometryChange]);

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

function WheelSystem({ object, parts, equippedParts, onMountCapabilities, onGeometryChange }) {
  const mounts = useMemo(() => findMounts(object), [object]);
  const resolved = useMemo(() => wheelMounts(mounts), [mounts]);
  const ready = resolved.length === WHEEL_MOUNTS.length;
  const part = useMemo(() => {
    const id = slotId(equippedParts && equippedParts.wheel);
    return (parts || []).find((item) => Number(item.id) === id) || null;
  }, [parts, equippedParts]);

  useEffect(() => {
    if (onMountCapabilities) onMountCapabilities({ wheel: ready });
  }, [ready, onMountCapabilities]);

  useLayoutEffect(() => {
    const hide = !!(part && ready);
    object.traverse((node) => {
      if (isStockWheel(node.name || "")) node.visible = !hide;
    });
    if (onGeometryChange) onGeometryChange();
    return () => {
      object.traverse((node) => {
        if (isStockWheel(node.name || "")) node.visible = true;
      });
    };
  }, [object, part, ready, onGeometryChange]);

  if (!part || !ready) return null;
  return (
    <group>
      {resolved.map((entry) => (
        <PartBoundary key={"wheel-" + entry.key + "-" + part.id} resetKey={String(part.id)}>
          <Suspense fallback={null}>
            <MountedPart
              part={part}
              mount={entry.mount}
              flip={entry.flip}
              onGeometryChange={onGeometryChange}
            />
          </Suspense>
        </PartBoundary>
      ))}
    </group>
  );
}

function PlacedAccessory({ category, part, placement, onGeometryChange }) {
  const { scene } = useGLTF(part.glb_url, DRACO);
  const clone = useMemo(() => scene.clone(true), [scene]);
  const group = useRef(null);
  const { activePart, registerGizmo, gizmoLock } = useGarage();
  const active = activePart === category;
  const signature = placementSignature(placement);

  useLayoutEffect(() => {
    clone.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    if (onGeometryChange) onGeometryChange();
  }, [clone, onGeometryChange]);

  useLayoutEffect(() => {
    const node = group.current;
    if (!node || gizmoLock.current) return;
    node.position.set(placement.position[0], placement.position[1], placement.position[2]);
    node.rotation.set(placement.rotation[0], placement.rotation[1], placement.rotation[2]);
    node.scale.set(placement.scale[0], placement.scale[1], placement.scale[2]);
  }, [signature, placement, gizmoLock]);

  useLayoutEffect(() => {
    if (!active) return undefined;
    const node = group.current;
    registerGizmo(node);
    return () => {
      registerGizmo((current) => (current === node ? null : current));
    };
  }, [active, registerGizmo]);

  return (
    <group ref={group}>
      <primitive object={clone} dispose={null} />
    </group>
  );
}

function AccessorySystem({ parts, equippedParts, onGeometryChange }) {
  const byId = useMemo(() => {
    const result = {};
    (parts || []).forEach((part) => { result[Number(part.id)] = part; });
    return result;
  }, [parts]);

  return (
    <group>
      {ACCESSORY_CATEGORIES.map((category) => {
        const slot = equippedParts && equippedParts[category];
        const part = byId[slotId(slot)];
        if (!part || !slot || !slot.position) return null;
        return (
          <PartBoundary key={category + "-" + part.id} resetKey={category + "-" + part.id}>
            <Suspense fallback={null}>
              <PlacedAccessory
                category={category}
                part={part}
                placement={slot}
                onGeometryChange={onGeometryChange}
              />
            </Suspense>
          </PartBoundary>
        );
      })}
    </group>
  );
}

export function AccessoryGizmo() {
  const { gizmoObject, gizmoMode, gizmoLock, activePart, commitPlacement } = useGarage();
  const controls = useRef(null);
  const { gl } = useThree();

  useEffect(() => {
    const el = gl.domElement;
    const onDown = () => {
      if (controls.current && controls.current.axis) gizmoLock.current = true;
    };
    const onUp = () => {
      if (!controls.current || !controls.current.dragging) gizmoLock.current = false;
    };
    el.addEventListener("pointerdown", onDown, true);
    el.addEventListener("pointerup", onUp, true);
    el.addEventListener("pointercancel", onUp, true);
    return () => {
      el.removeEventListener("pointerdown", onDown, true);
      el.removeEventListener("pointerup", onUp, true);
      el.removeEventListener("pointercancel", onUp, true);
    };
  }, [gl, gizmoLock]);

  if (!gizmoObject || !activePart || activePart === "wheel") return null;
  return (
    <TransformControls
      ref={controls}
      object={gizmoObject}
      mode={gizmoMode}
      space="local"
      size={0.75}
      onMouseDown={() => {
        gizmoLock.current = true;
      }}
      onMouseUp={() => {
        gizmoLock.current = false;
        const node = gizmoObject;
        commitPlacement(activePart, {
          position: [node.position.x, node.position.y, node.position.z],
          rotation: [node.rotation.x, node.rotation.y, node.rotation.z],
          scale: [node.scale.x, node.scale.y, node.scale.z],
        });
      }}
    />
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

function layoutKey(equippedParts) {
  const wheel = slotId(equippedParts && equippedParts.wheel) || 0;
  const accessories = ACCESSORY_CATEGORIES.map((category) => slotId(equippedParts && equippedParts[category]) || 0);
  return wheel + ":" + accessories.join(".");
}

function PublishedModel({ url, parts, equippedParts, onMountCapabilities }) {
  const { scene } = useGLTF(url, DRACO);
  const clone = useMemo(() => scene.clone(true), [scene]);
  const vehicleGroup = useRef(null);
  const bodyGroup = useRef(null);
  const groundFrames = useRef(4);
  const groundBox = useMemo(() => new Box3(), []);
  const meshBox = useMemo(() => new Box3(), []);
  const surfacePoint = useMemo(() => new Vector3(), []);
  const parentScale = useMemo(() => new Vector3(), []);
  const fitted = layoutKey(equippedParts);
  const horizontalCenter = useMemo(() => {
    const box = new Box3().setFromObject(clone);
    const center = box.getCenter(new Vector3());
    return [-center.x, 0, -center.z];
  }, [clone]);
  const requestGroundSnap = useCallback(() => {
    groundFrames.current = Math.max(groundFrames.current, 3);
  }, []);

  useLayoutEffect(() => {
    clone.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    requestGroundSnap();
  }, [clone, requestGroundSnap]);

  useEffect(() => {
    requestGroundSnap();
  }, [fitted, parts, requestGroundSnap]);

  useFrame(() => {
    const group = vehicleGroup.current;
    const body = bodyGroup.current;
    if (!group || !body || groundFrames.current <= 0) return;
    groundFrames.current -= 1;
    collectVisibleBounds(body, groundBox, meshBox);
    if (groundBox.isEmpty() || !group.parent) return;
    surfacePoint.set(0, 0, 0);
    group.parent.localToWorld(surfacePoint);
    group.parent.getWorldScale(parentScale);
    const scaleY = Math.abs(parentScale.y) > 0.000001 ? parentScale.y : 1;
    group.position.y += (surfacePoint.y - groundBox.min.y) / scaleY;
    group.updateMatrixWorld(true);
  }, -2);

  return (
    <group ref={vehicleGroup} position={horizontalCenter}>
      <group ref={bodyGroup}>
        <primitive object={clone} dispose={null} />
        <WheelSystem
          object={clone}
          parts={parts}
          equippedParts={equippedParts}
          onMountCapabilities={onMountCapabilities}
          onGeometryChange={requestGroundSnap}
        />
      </group>
      <AccessorySystem
        parts={parts}
        equippedParts={equippedParts}
        onGeometryChange={requestGroundSnap}
      />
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
