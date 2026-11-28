import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useSimulationStore } from '../../store/useSimulationStore';

// A shared radiant gives each atmospheric track a similar direction.
// The parent frame faces away from the Sun. Earth's depth buffer hides far-side tracks.
export function MeteorShower({ radius }: { radius: number }) {
  const field = useRef<THREE.Group>(null);
  const direction = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    if (!field.current) return;
    field.current.getWorldPosition(direction);
    field.current.rotation.y = Math.atan2(direction.x, direction.z) + Math.PI / 5;
    const seconds = useSimulationStore.getState().demo?.seconds ?? 0;
    field.current.children.forEach((streak, index) => {
      const cycle = seconds / 0.78 + index * 1.37;
      const progress = cycle % 5;
      streak.visible = progress < 1;
      if (!streak.visible) return;
      const pass = Math.floor(cycle / 5);
      const longitude = Math.sin(index * 12.4 + pass * 3.73) * 1.35 + progress * 0.34;
      const latitude = 0.32 + Math.sin(index * 5.4 + pass * 2.17) * 0.62 - progress * 0.12;
      const height = radius * (1.066 - progress * 0.035);
      streak.position.setFromSphericalCoords(height, Math.PI / 2 - latitude, longitude);
      direction.set(Math.cos(longitude), -0.36, -Math.sin(longitude)).normalize();
      streak.quaternion.setFromUnitVectors(up, direction);
      streak.scale.setScalar(radius * Math.sin(Math.PI * progress));
    });
  });
  return (
    <group ref={field}>
      {Array.from({ length: 12 }, (_, i) => (
        <group key={i}>
          <mesh position-y={-0.10} rotation-z={Math.PI}>
            <coneGeometry args={[0.007, 0.20, 8]} />
            <meshBasicMaterial color={[0.55, 1.4, 2.1]} />
          </mesh>
          <mesh><sphereGeometry args={[0.009, 8, 6]} /><meshBasicMaterial color={[3, 2.8, 2.2]} /></mesh>
        </group>
      ))}
    </group>
  );
}

const up = new THREE.Vector3(0, 1, 0);

const curtainVertex = `
uniform float uTime;
uniform float uRadius;
uniform float uPole;
varying vec2 vCurtain;
void main() {
  vCurtain = uv;
  float angle = uv.x * 6.2831853;
  float storm = smoothstep(8.0, 19.0, uTime);
  float folds = sin(angle * 7.0 + uTime * 0.32) + 0.6 * sin(angle * 12.0 - uTime * 0.26);
  float colat = 0.24 + 0.16 * storm + 0.029 * folds + uv.y * 0.035;
  float r = uRadius * (1.022 + uv.y * (0.032 + 0.028 * storm));
  vec3 p = r * vec3(sin(colat)*cos(angle), uPole*cos(colat), sin(colat)*sin(angle));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const curtainFragment = `
uniform float uTime;
varying vec2 vCurtain;
void main() {
  float angle = vCurtain.x * 6.2831853;
  float folds = sin(angle * 17.0 - uTime * 0.4 + 1.5 * sin(angle * 5.0));
  float rays = 0.62 + 0.20 * folds + 0.13 * sin(angle * 93.0 + 4.0 * folds);
  float fade = sin(vCurtain.y * 3.14159);
  float strength = 0.22 + 0.78 * smoothstep(8.0, 19.0, uTime);
  vec3 color = mix(vec3(0.03, 1.35, 0.38), vec3(0.25, 0.8, 0.95), vCurtain.y);
  gl_FragColor = vec4(color, fade * rays * strength);
}`;

export function Aurora({ radius }: { radius: number }) {
  const time = useMemo(() => ({ value: 0 }), []);
  useFrame(() => { time.value = useSimulationStore.getState().demo?.seconds ?? 0; });
  return (
    <group rotation-z={0.18}>
      {[1, -1].map(pole => (
        <mesh key={pole} frustumCulled={false}>
          <planeGeometry args={[1, 1, 256, 6]} />
          <shaderMaterial vertexShader={curtainVertex} fragmentShader={curtainFragment}
            uniforms={{ uTime: time, uRadius: { value: radius }, uPole: { value: pole } }}
            transparent depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
        </mesh>
      ))}
    </group>
  );
}

export function GravitationalWave({ radius }: { radius: number }) {
  const particles = useRef<THREE.Group>(null);
  const ringRadius = radius * 1.85;
  const points = useMemo(() => Array.from({ length: 40 }, (_, i) => {
    const angle = i * Math.PI / 20;
    return new THREE.Vector3(ringRadius * Math.cos(angle), 0, ringRadius * Math.sin(angle));
  }), [ringRadius]);

  useFrame(() => {
    if (!particles.current) return;
    const seconds = useSimulationStore.getState().demo?.seconds ?? 0;
    // Plus polarization viewed along the direction of propagation.
    const strain = 0.19 * Math.sin(seconds * Math.PI / 1.8);
    particles.current.children.forEach((particle, i) => {
      const rest = points[i];
      particle.position.set(rest.x * (1 + strain), 0, rest.z * (1 - strain));
    });
  });

  return (
    <group>
      <mesh rotation-x={Math.PI / 2}>
        <torusGeometry args={[ringRadius, radius * 0.009, 6, 160]} />
        <meshBasicMaterial color="#7b9baa" transparent opacity={0.65} />
      </mesh>
      <group ref={particles}>
        {points.map((point, i) => (
          <mesh key={i} position={point}>
            <sphereGeometry args={[radius * 0.046, 12, 8]} />
            <meshBasicMaterial color={i % 10 === 0 ? '#ffd48d' : '#66edff'} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
