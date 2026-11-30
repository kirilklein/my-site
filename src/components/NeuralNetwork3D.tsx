"use client";

import React, { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

type Vec3 = [number, number, number];

interface NetworkConfig {
  layers: number[];
  layerSpacing: number;
  baseRadius: number;
  radiusGrowth: number;
  jitter: number;
  connectionsPerNode: number;
  nodeBaseScale: number;
  maxPulses: number;
}

const config: NetworkConfig = {
  layers: [4, 6, 8, 6, 4, 2],
  layerSpacing: 1.7,
  baseRadius: 0.65,
  radiusGrowth: 0.14,
  jitter: 0.12,
  connectionsPerNode: 3,
  nodeBaseScale: 0.06,
  maxPulses: 140,
};

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function makeRadialTexture(size = 128) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  const g = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2
  );
  g.addColorStop(0.0, "rgba(255,255,255,1)");
  g.addColorStop(0.2, "rgba(180,255,255,0.9)");
  g.addColorStop(0.5, "rgba(0,255,220,0.35)");
  g.addColorStop(1.0, "rgba(0,0,0,0)");

  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

type Edge = { a: number; b: number };
type Pulse = { edgeIdx: number; t: number; speed: number };

function NetworkScene() {
  const groupRef = useRef<THREE.Group>(null);

  const nodesMeshRef = useRef<THREE.InstancedMesh>(null);
  const halosMeshRef = useRef<THREE.InstancedMesh>(null);
  const linesRef = useRef<THREE.LineSegments>(null);

  const pulsesPointsRef = useRef<THREE.Points>(null);
  const pulseSpawnAcc = useRef(0);

  const tex = useMemo(() => makeRadialTexture(128), []);

  const {
    nodePositions,
    appearAt,
    edges,
    outEdges,
    edgePositions,
    pulsePositions,
    activation,
  } = useMemo(() => {
    // Node positions in true 3D: each layer is a ring in YZ plane
    const nodePositions: THREE.Vector3[] = [];
    const appearAt: number[] = []; // for smooth entrance
    const layerNodeIndices: number[][] = [];

    const totalWidth = (config.layers.length - 1) * config.layerSpacing;
    const startX = -totalWidth / 2;

    let idx = 0;
    for (let li = 0; li < config.layers.length; li++) {
      const count = config.layers[li];
      const x = startX + li * config.layerSpacing;

      const radius = config.baseRadius + li * config.radiusGrowth;
      const indices: number[] = [];

      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;

        // Ring in YZ plane
        const y = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;

        // Jitter for a more organic look
        const jy = (Math.random() * 2 - 1) * config.jitter;
        const jz = (Math.random() * 2 - 1) * config.jitter;

        nodePositions.push(new THREE.Vector3(x, y + jy, z + jz));
        appearAt.push(li * 0.18 + i * 0.04); // stagger
        indices.push(idx++);
      }

      layerNodeIndices.push(indices);
    }

    // Edges: connect to a few random nodes in the next layer
    const edges: Edge[] = [];
    const outEdges: number[][] = Array.from({ length: nodePositions.length }, () => []);

    for (let li = 0; li < layerNodeIndices.length - 1; li++) {
      const from = layerNodeIndices[li];
      const to = layerNodeIndices[li + 1];

      for (const a of from) {
        for (let k = 0; k < config.connectionsPerNode; k++) {
          const b = to[Math.floor(Math.random() * to.length)];
          const edgeIdx = edges.length;
          edges.push({ a, b });
          outEdges[a].push(edgeIdx);
        }
      }
    }

    // LineSegments geometry positions
    const edgePositions = new Float32Array(edges.length * 2 * 3);
    edges.forEach((e, i) => {
      const A = nodePositions[e.a];
      const B = nodePositions[e.b];
      const o = i * 6;
      edgePositions[o + 0] = A.x;
      edgePositions[o + 1] = A.y;
      edgePositions[o + 2] = A.z;
      edgePositions[o + 3] = B.x;
      edgePositions[o + 4] = B.y;
      edgePositions[o + 5] = B.z;
    });

    // Pulse particles
    const pulsePositions = new Float32Array(config.maxPulses * 3);
    for (let i = 0; i < pulsePositions.length; i++) pulsePositions[i] = 9999; // offscreen

    // Activation per node
    const activation = new Float32Array(nodePositions.length);

    return {
      nodePositions,
      appearAt,
      edges,
      outEdges,
      edgePositions,
      pulsePositions,
      activation,
    };
  }, []);

  // Instancing helpers
  const tmpObj = useMemo(() => new THREE.Object3D(), []);
  const baseColor = useMemo(() => new THREE.Color("#00ff88"), []);
  const hotColor = useMemo(() => new THREE.Color("#66ffff"), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);

  // Pulses state
  const pulsesRef = useRef<Pulse[]>([]);

  function spawnPulseFromNode(nodeIdx: number) {
    const outs = outEdges[nodeIdx];
    if (!outs || outs.length === 0) return;

    const edgeIdx = outs[Math.floor(Math.random() * outs.length)];
    pulsesRef.current.push({
      edgeIdx,
      t: 0,
      speed: THREE.MathUtils.randFloat(0.8, 1.6),
    });

    // kick activation
    activation[nodeIdx] = Math.min(1, activation[nodeIdx] + 0.9);
  }

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;

    // Rotate the whole network (more “3D float”)
    if (groupRef.current) {
      groupRef.current.rotation.y = t * 0.22;
      groupRef.current.rotation.x = Math.sin(t * 0.25) * 0.18;
      groupRef.current.rotation.z = Math.sin(t * 0.18) * 0.08;
    }

    // Fade in lines
    if (linesRef.current) {
      const mat = linesRef.current.material as THREE.LineBasicMaterial;
      mat.opacity = THREE.MathUtils.clamp(t * 0.15, 0, 0.25);
    }

    // Spawn pulses continuously after a short delay
    if (t > 0.8) {
      pulseSpawnAcc.current += delta * 4.5; // pulses/sec baseline
      while (pulseSpawnAcc.current >= 1) {
        pulseSpawnAcc.current -= 1;
        // start from layer 0 nodes (indices: 0..layers[0]-1)
        const startIdx = Math.floor(Math.random() * config.layers[0]);
        spawnPulseFromNode(startIdx);
      }
    }

    // Decay activation
    for (let i = 0; i < activation.length; i++) {
      activation[i] *= 0.92;
    }

    // Update node instances (scale + color + smooth appear)
    const nodesMesh = nodesMeshRef.current;
    const halosMesh = halosMeshRef.current;

    if (nodesMesh && halosMesh) {
      for (let i = 0; i < nodePositions.length; i++) {
        const appear = smoothstep(appearAt[i], appearAt[i] + 0.55, t);
        const act = activation[i];

        // Base scale + activation pulse
        const wobble = 1 + Math.sin(t * 4 + i * 0.7) * 0.04;
        const scale = config.nodeBaseScale * appear * wobble * (1 + act * 0.65);

        tmpObj.position.copy(nodePositions[i]);
        tmpObj.scale.setScalar(scale);
        tmpObj.rotation.set(0, 0, 0);
        tmpObj.updateMatrix();
        nodesMesh.setMatrixAt(i, tmpObj.matrix);

        // Node color leans toward cyan when activated
        tmpColor.copy(baseColor).lerp(hotColor, act);
        nodesMesh.setColorAt(i, tmpColor);

        // Halo: bigger when activated (additive)
        const haloScale = scale * (2.6 + act * 7.0);
        tmpObj.scale.setScalar(haloScale);
        tmpObj.updateMatrix();
        halosMesh.setMatrixAt(i, tmpObj.matrix);

        // Halo color also shifts
        tmpColor.copy(hotColor).lerp(baseColor, 0.35);
        halosMesh.setColorAt(i, tmpColor);
      }

      nodesMesh.instanceMatrix.needsUpdate = true;
      halosMesh.instanceMatrix.needsUpdate = true;
      if (nodesMesh.instanceColor) nodesMesh.instanceColor.needsUpdate = true;
      if (halosMesh.instanceColor) halosMesh.instanceColor.needsUpdate = true;
    }

    // Update pulses: move along edges, trigger activation at target, spawn onward pulses sometimes
    const pulses = pulsesRef.current;
    const max = config.maxPulses;

    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i];
      p.t += delta * p.speed;

      const e = edges[p.edgeIdx];
      const A = nodePositions[e.a];
      const B = nodePositions[e.b];

      const x = THREE.MathUtils.lerp(A.x, B.x, p.t);
      const y = THREE.MathUtils.lerp(A.y, B.y, p.t);
      const z = THREE.MathUtils.lerp(A.z, B.z, p.t);

      const o = i * 3;
      if (o + 2 < pulsePositions.length) {
        pulsePositions[o + 0] = x;
        pulsePositions[o + 1] = y;
        pulsePositions[o + 2] = z;
      }

      if (p.t >= 1) {
        // Arrived: activate target
        activation[e.b] = Math.min(1, activation[e.b] + 1.0);

        // Spawn onward pulses with some probability (fan-out)
        const outs = outEdges[e.b];
        if (outs && outs.length > 0) {
          const fan = Math.random() < 0.65 ? 2 : 1;
          for (let k = 0; k < fan; k++) spawnPulseFromNode(e.b);
        }

        pulses.splice(i, 1);
      }
    }

    // Cap pulses to prevent runaway
    if (pulses.length > max) pulses.splice(0, pulses.length - max);

    // Any unused pulse slots go offscreen
    for (let i = pulses.length; i < max; i++) {
      const o = i * 3;
      pulsePositions[o + 0] = 9999;
      pulsePositions[o + 1] = 9999;
      pulsePositions[o + 2] = 9999;
    }

    // Push pulse positions into Points geometry
    if (pulsesPointsRef.current) {
      const geo = pulsesPointsRef.current.geometry as THREE.BufferGeometry;
      const attr = geo.getAttribute("position") as THREE.BufferAttribute;
      attr.needsUpdate = true;
    }
  });

  const lineGeometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(edgePositions, 3));
    return geo;
  }, [edgePositions]);

  const pulsesGeometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pulsePositions, 3));
    return geo;
  }, [pulsePositions]);

  return (
    <group ref={groupRef}>
      {/* Lights */}
      <ambientLight intensity={0.6} />
      <pointLight position={[6, 4, 8]} intensity={1.2} />
      <pointLight position={[-6, -3, -6]} intensity={0.7} />

      {/* Connections */}
      <lineSegments ref={linesRef} geometry={lineGeometry}>
        <lineBasicMaterial
          color="#66ffcc"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </lineSegments>

      {/* Node halos (additive, instanced) */}
      <instancedMesh ref={halosMeshRef} args={[undefined as any, undefined as any, nodePositions.length]}>
        <sphereGeometry args={[1, 16, 16]} />
        <meshBasicMaterial
          color="#66ffff"
          transparent
          opacity={0.08}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </instancedMesh>

      {/* Nodes (instanced) */}
      <instancedMesh ref={nodesMeshRef} args={[undefined as any, undefined as any, nodePositions.length]}>
        <sphereGeometry args={[1, 24, 24]} />
        <meshStandardMaterial
          color="#00ff88"
          emissive="#00ff88"
          emissiveIntensity={1.0}
          roughness={0.25}
          metalness={0.0}
        />
      </instancedMesh>

      {/* Pulses as particles (Points) */}
      <points ref={pulsesPointsRef} geometry={pulsesGeometry}>
        <pointsMaterial
          map={tex}
          transparent
          opacity={0.95}
          size={0.18}
          sizeAttenuation
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          color="#aaffff"
        />
      </points>
    </group>
  );
}

export default function NeuralNetwork3DImproved() {
  return (
    <div className="neural-network-container">
      <Canvas
        camera={{ position: [0, 0, 6.8], fov: 50 }}
        style={{ background: "transparent" }}
        gl={{ alpha: true, antialias: true }}
        dpr={[1, 2]}
      >
        <NetworkScene />
      </Canvas>
    </div>
  );
}

