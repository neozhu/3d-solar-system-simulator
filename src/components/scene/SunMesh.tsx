import React, { useRef, useState, useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Html, Billboard } from '@react-three/drei';
import { PlanetData } from '../../data/solarSystemData';
import { useSimulationStore } from '../../store/useSimulationStore';
import { getScaledRadius, calculateRotationAngle } from '../../utils/scaling';

interface SunMeshProps {
  data: PlanetData;
}

// ============================================================
// Dynamic Photosphere Surface Shader
// Adds animated solar granulation, magnetic convective turbulence,
// and glowing limb darkening over the base solar map.
// ============================================================
const sunSurfaceVertexShader = `
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vPosition;

void main() {
  vUv = uv;
  vNormal = normalize(normalMatrix * normal);
  vPosition = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const sunSurfaceFragmentShader = `
uniform sampler2D uTexture;
uniform float uTime;
uniform bool uHasTexture;
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vPosition;

// Simple fast 2D hash & noise
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.1;
    a *= 0.5;
  }
  return v;
}

void main() {
  // Convective granulation flow
  vec2 flowUv1 = vUv * 25.0 + vec2(uTime * 0.02, uTime * 0.015);
  vec2 flowUv2 = vUv * 35.0 - vec2(uTime * 0.015, -uTime * 0.02);
  
  float gran1 = fbm(flowUv1);
  float gran2 = fbm(flowUv2);
  float granulation = mix(gran1, gran2, 0.5);

  vec4 baseTex = uHasTexture ? texture2D(uTexture, vUv) : vec4(1.0, 0.8, 0.2, 1.0);

  // Solar Limb Darkening: Center is hotter/whiter, edge has orange/red rim
  float limb = dot(vNormal, vec3(0.0, 0.0, 1.0));
  limb = clamp(limb, 0.0, 1.0);
  
  vec3 hotColor = vec3(1.0, 0.96, 0.85); // Incandescent core
  vec3 midColor = vec3(1.0, 0.72, 0.15); // Solar orange
  vec3 edgeColor = vec3(0.9, 0.35, 0.05); // Deep chromosphere red
  
  vec3 surfaceColor = mix(midColor, hotColor, granulation * 0.5 + 0.5);
  surfaceColor = mix(edgeColor, surfaceColor, pow(limb, 0.45));
  
  // Modulate with base texture if available
  if (uHasTexture) {
    surfaceColor = mix(baseTex.rgb * 1.2, surfaceColor, 0.4);
  }

  // Boost emissive punch for post-processing bloom
  gl_FragColor = vec4(surfaceColor * 1.35, 1.0);
}
`;

// ============================================================
// Corona + CME Billboard Shader
// ============================================================
const coronaVertexShader = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const coronaFragmentShader = `
uniform float time;
uniform float uStorm;
varying vec2 vUv;

float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash2(i);
  float b = hash2(i + vec2(1.0, 0.0));
  float c = hash2(i + vec2(0.0, 1.0));
  float d = hash2(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p *= 2.0;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = vUv - 0.5;
  float d = length(uv);
  float angle = atan(uv.y, uv.x);
  
  float surfaceD = 0.2;
  
  // Base corona glow
  float wobble = sin(angle * 5.0 - time * 2.0) * 0.005 + sin(angle * 8.0 + time * 1.5) * 0.003;
  float coronaBase = smoothstep(0.35, surfaceD, d + wobble) * smoothstep(surfaceD - 0.02, surfaceD, d);
  
  // CME eruptions
  float cmeAngle1 = 1.2 + sin(time * 0.05) * 0.5;
  float cmePhase1 = fract(time * 0.08);
  float cmeRadius1 = surfaceD + cmePhase1 * 0.3;
  float cmeSize1 = 0.04 + cmePhase1 * 0.06;
  vec2 cmeCenter1 = vec2(cos(cmeAngle1), sin(cmeAngle1)) * cmeRadius1;
  float cmeBlob1 = smoothstep(cmeSize1, cmeSize1 * 0.3, length(uv - cmeCenter1)) * (1.0 - cmePhase1);

  float cmeAngle2 = -0.8 + cos(time * 0.04) * 0.6;
  float cmePhase2 = fract(time * 0.08 + 0.5);
  float cmeRadius2 = surfaceD + cmePhase2 * 0.25;
  float cmeSize2 = 0.03 + cmePhase2 * 0.05;
  vec2 cmeCenter2 = vec2(cos(cmeAngle2), sin(cmeAngle2)) * cmeRadius2;
  float cmeBlob2 = smoothstep(cmeSize2, cmeSize2 * 0.3, length(uv - cmeCenter2)) * (1.0 - cmePhase2);

  // An expanding luminous arc marks the launch in the guided solar storm sequence.
  float arc = exp(-pow(abs(d - 0.22 - 0.035 * uStorm) / 0.012, 2.0))
            * exp(-pow(abs(angle - 0.7) / 0.42, 2.0));
  float cmeTotal = cmeBlob1 + cmeBlob2 + arc * smoothstep(2.0, 3.0, uStorm);
  
  // Wisps
  float wisps = fbm(vec2(angle * 6.0 - time * 0.2, d * 15.0 + time * 0.1)) * 0.25;
  wisps *= smoothstep(0.38, surfaceD, d) * smoothstep(surfaceD - 0.01, surfaceD + 0.02, d);

  float totalAlpha = clamp(coronaBase + cmeTotal + wisps, 0.0, 1.0);
  totalAlpha *= smoothstep(surfaceD - 0.03, surfaceD, d);
  
  float pulse = sin(time * 2.5) * 0.06 + 0.94;
  
  vec3 coreWhite = vec3(1.0, 0.98, 0.9);
  vec3 hotYellow = vec3(1.0, 0.85, 0.3);
  vec3 flameOrange = vec3(1.0, 0.5, 0.1);
  vec3 deepRed = vec3(0.7, 0.1, 0.0);
  
  float normD = smoothstep(surfaceD, 0.48, d);
  vec3 color = mix(coreWhite, hotYellow, smoothstep(0.0, 0.15, normD)) * pulse;
  color = mix(color, flameOrange, smoothstep(0.15, 0.4, normD));
  color = mix(color, deepRed, smoothstep(0.4, 0.8, normD));
  color = mix(color, hotYellow * 1.3, cmeTotal * 0.6);
  
  gl_FragColor = vec4(color, totalAlpha * 0.65);
}
`;

const SunMesh: React.FC<SunMeshProps> = ({ data }) => {
  const meshRef = useRef<THREE.Mesh>(null);
  const surfaceMaterialRef = useRef<THREE.ShaderMaterial>(null);
  
  const scaledRadius = getScaledRadius(data.radiusKm, data.id);
  const showLabels = useSimulationStore(state => state.showLabels && (!state.demo || state.selectedPlanetId === 'sun'));
  const isSelected = useSimulationStore(state => state.selectedPlanetId === data.id);
  const setSelectedPlanetId = useSimulationStore(state => state.setSelectedPlanetId);

  const [colorMap, setColorMap] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    if (data.textureUrl) {
      new THREE.TextureLoader().load(data.textureUrl, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        setColorMap(tex);
      });
    }
  }, [data.textureUrl]);

  // Dynamic surface material
  const surfaceMaterial = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: sunSurfaceVertexShader,
    fragmentShader: sunSurfaceFragmentShader,
    uniforms: {
      uTexture: { value: null },
      uHasTexture: { value: false },
      uTime: { value: 0 },
    },
  }), []);

  useEffect(() => {
    if (colorMap && surfaceMaterialRef.current) {
      surfaceMaterialRef.current.uniforms.uTexture.value = colorMap;
      surfaceMaterialRef.current.uniforms.uHasTexture.value = true;
    }
  }, [colorMap]);

  // Corona + CME shader
  const coronaMaterial = useMemo(() => new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      uStorm: { value: 0 },
    },
    vertexShader: coronaVertexShader,
    fragmentShader: coronaFragmentShader,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }), []);

  useFrame((state) => {
    if (meshRef.current) {
      const timeElapsedDays = useSimulationStore.getState().globalTimeElapsedDays;
      meshRef.current.rotation.y = calculateRotationAngle(data.rotationPeriodDays, timeElapsedDays);
      meshRef.current.rotation.z = THREE.MathUtils.degToRad(data.axialTiltDegrees);
    }
    const demo = useSimulationStore.getState().demo;
    const elapsed = demo ? demo.seconds : state.clock.elapsedTime;
    coronaMaterial.uniforms.uStorm.value = demo?.kind === 'aurora' ? Math.min(7, elapsed) : 0;
    coronaMaterial.uniforms.time.value = elapsed;
    if (surfaceMaterialRef.current) {
      surfaceMaterialRef.current.uniforms.uTime.value = elapsed;
    }
  });

  const handleClick = (e: any) => {
    e.stopPropagation();
    if (e.delta <= 4) setSelectedPlanetId(data.id);
  };

  return (
    <group>
      {/* Sun Surface Mesh with dynamic convective granulation */}
      <mesh 
        ref={meshRef} 
        onClick={handleClick}
        onPointerOver={() => document.body.style.cursor = 'pointer'}
        onPointerOut={() => document.body.style.cursor = 'default'}
        name={data.id}
      >
        <sphereGeometry args={[scaledRadius, 64, 64]} />
        <primitive ref={surfaceMaterialRef} object={surfaceMaterial} attach="material" />
      </mesh>

      {/* Corona + CME Billboard */}
      <Billboard>
        <mesh material={coronaMaterial}>
          <planeGeometry args={[scaledRadius * 5, scaledRadius * 5]} />
        </mesh>
      </Billboard>

      {/* Selection highlighting */}
      {isSelected && (
        <mesh>
          <sphereGeometry args={[scaledRadius * 1.05, 32, 32]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.15} wireframe />
        </mesh>
      )}
      
      {/* Primary Light source for the solar system */}
      <pointLight 
        color="#fff5ec" 
        intensity={4.0} 
        distance={3000} 
        decay={0.15} 
      />
      <ambientLight intensity={0.03} />
      
      {showLabels && (
        <Html position={[0, -scaledRadius * 1.2, 0]} center zIndexRange={[100, 0]}>
          <div 
            className={`text-sm tracking-wider font-semibold pointer-events-none transition-opacity duration-300 ${isSelected ? 'text-white opacity-100 drop-shadow-md' : 'text-white/60 opacity-100'}`}
            style={{ textShadow: '0px 0px 4px black' }}
          >
            {data.name}
          </div>
        </Html>
      )}
    </group>
  );
};

export default SunMesh;
