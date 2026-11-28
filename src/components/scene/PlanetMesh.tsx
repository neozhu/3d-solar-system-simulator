import React, { useRef, useMemo, useState, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import * as THREE from 'three';
import { PlanetData } from '../../data/solarSystemData';
import { useSimulationStore } from '../../store/useSimulationStore';
import { getScaledRadius, calculateRotationAngle } from '../../utils/scaling';
import { calculateKeplerianPosition, generateKeplerianOrbitPoints } from '../../utils/kepler';
import { Aurora, GravitationalWave, MeteorShower } from './EarthPhenomena';
import Atmosphere from './Atmosphere';
import SatelliteMesh from './SatelliteMesh';

interface PlanetMeshProps {
  data: PlanetData;
}

// Day/Night surface shader for Earth & Mars with subtle night lights and smooth terminator
const dayNightVertexShader = `
varying vec2 vUv;
varying vec3 vWorldNormal;
varying vec3 vWorldPosition;

void main() {
  vUv = uv;
  vWorldNormal = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPosition = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const dayNightFragmentShader = `
uniform sampler2D uDayMap;
uniform bool uIsEarth;
uniform vec3 uSunPosition;
uniform vec3 uTint;
uniform vec3 uIoCenter;
uniform float uIoRadius;

varying vec2 vUv;
varying vec3 vWorldNormal;
varying vec3 vWorldPosition;

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 L = normalize(uSunPosition - vWorldPosition);

  float NdotL = dot(N, L);
  vec3 albedo = texture2D(uDayMap, vUv).rgb * uTint;
  float daylight = max(NdotL, 0.0);
  vec3 finalColor = albedo * (0.045 + 0.955 * daylight);

  if (uIsEarth) {
    float land = smoothstep(0.12, 0.35, albedo.r + albedo.g - albedo.b * 0.8);
    float night = 1.0 - smoothstep(-0.25, 0.05, NdotL);
    finalColor += vec3(1.0, 0.68, 0.3) * land * night * 0.035;
  }

  if (uIoRadius > 0.0 && NdotL > 0.0) {
    // The segment from this cloud pixel to the Sun intersects Io during transit.
    vec3 toIo = uIoCenter - vWorldPosition;
    float along = dot(toIo, L);
    float separation = length(toIo - along * L);
    if (along > 0.0 && along < length(uSunPosition - vWorldPosition)) {
      finalColor *= mix(0.08, 1.0, smoothstep(uIoRadius * 0.8, uIoRadius, separation));
    }
  }
  gl_FragColor = vec4(finalColor, 1.0);
}
`;

// Saturn Ring Shader with planet body shadow casting
const ringVertexShader = `

varying vec3 vWorldPosition;
varying vec3 vLocalPosition;

void main() {

  vLocalPosition = position;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPosition = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const ringFragmentShader = `
uniform sampler2D uRingTexture;
uniform vec3 uPlanetCenter;
uniform float uPlanetRadius;
uniform vec3 uSunPosition;


varying vec3 vWorldPosition;
varying vec3 vLocalPosition;

void main() {
  // Sample ring texture along radius
  float radiusInPlanetRadii = length(vLocalPosition.xy) / uPlanetRadius;
  // Map r to UV (texture spans inner to outer radius)
  float ringU = clamp((radiusInPlanetRadii - 1.3) / (2.5 - 1.3), 0.0, 1.0);
  vec4 ringTex = texture2D(uRingTexture, vec2(ringU, 0.5));
  
  // Calculate if this fragment on the ring is in Saturn's cylindrical shadow
  // Sun is at (0,0,0), vector from Sun to Planet:
  vec3 sunToPlanet = normalize(uPlanetCenter - uSunPosition);
  vec3 fragVector = vWorldPosition - uPlanetCenter;
  
  // Projection along shadow cylinder axis
  float distAlongAxis = dot(fragVector, sunToPlanet);
  // Distance perpendicular to shadow axis
  vec3 perpVector = fragVector - sunToPlanet * distAlongAxis;
  float perpDist = length(perpVector);
  
  // In shadow if behind planet (distAlongAxis > 0) and within planet radius
  float shadow = 1.0 - smoothstep(0.96, 1.04, perpDist / uPlanetRadius);
  float shadowFactor = distAlongAxis > 0.0 ? mix(1.0, 0.12, shadow) : 1.0;

  // Alpha cutout based on ring texture
  float alpha = ringTex.a * 0.9;

  vec3 ringColor = ringTex.rgb * shadowFactor;

  gl_FragColor = vec4(ringColor, alpha);
}
`;

const PlanetMesh: React.FC<PlanetMeshProps> = ({ data }) => {
  const meshRef = useRef<THREE.Mesh>(null);
  const planetGroupRef = useRef<THREE.Group>(null);
  const ringMaterialRef = useRef<THREE.ShaderMaterial>(null);
  const dayNightMaterialRef = useRef<THREE.ShaderMaterial>(null);
  
  const showLabels = useSimulationStore(state => state.showLabels);
  const showOrbits = useSimulationStore(state => state.showOrbits);
  const setSelectedPlanetId = useSimulationStore(state => state.setSelectedPlanetId);
  
  const demoKind = useSimulationStore(state => state.demo?.kind);
  const io = data.satellites?.find(moon => moon.id === 'io');
  const scaledRadius = getScaledRadius(data.radiusKm, data.id);
  const isSelected = useSimulationStore(state => state.selectedPlanetId === data.id);

  const [colorMap, setColorMap] = useState<THREE.Texture | null>(null);
  const [ringMap, setRingMap] = useState<THREE.Texture | null>(null);
  const [cloudsMap, setCloudsMap] = useState<THREE.Texture | null>(null);

  const cloudsRef = useRef<THREE.Mesh>(null);

  useEffect(() => {
    const loader = new THREE.TextureLoader();
    if (data.textureUrl) {
      loader.load(data.textureUrl, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        setColorMap(tex);
      });
    }
    if (data.cloudsMapUrl) {
      loader.load(data.cloudsMapUrl, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        setCloudsMap(tex);
      });
    }
    if (data.hasRings && data.ringTextureUrl) {
      loader.load(data.ringTextureUrl, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        setRingMap(tex);
      });
    }
  }, [data.textureUrl, data.ringTextureUrl, data.cloudsMapUrl, data.hasRings]);

  // Pre-calculate 3D elliptical orbit trajectory
  const orbitPoints = useMemo(() => {
    return generateKeplerianOrbitPoints({
      semiMajorAxisAU: data.distanceFromSunAU,
      eccentricity: data.eccentricity ?? 0,
      inclinationDeg: data.inclinationDeg ?? 0,
      longitudeOfAscendingNodeDeg: data.longitudeOfAscendingNodeDeg ?? 0,
      argumentOfPeriapsisDeg: data.argumentOfPeriapsisDeg ?? 0,
      orbitalPeriodDays: data.orbitalPeriodDays,
    }, 200);
  }, [data]);

  // Day/Night surface material for textured planets
  const dayNightMaterial = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: dayNightVertexShader,
    fragmentShader: dayNightFragmentShader,
    uniforms: {
      uDayMap: { value: null },
      uIoCenter: { value: new THREE.Vector3() },
      uIoRadius: { value: 0 },
      uIsEarth: { value: data.id === 'earth' },
      uSunPosition: { value: new THREE.Vector3(0, 0, 0) },
      uTint: { value: new THREE.Color(data.textureColor ?? '#ffffff') },
    },
  }), [data.id, data.textureColor]);

  // Ring material with shadow casting
  const ringMaterial = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: ringVertexShader,
    fragmentShader: ringFragmentShader,
    uniforms: {
      uRingTexture: { value: null },
      uPlanetCenter: { value: new THREE.Vector3() },
      uPlanetRadius: { value: scaledRadius },
      uSunPosition: { value: new THREE.Vector3(0, 0, 0) },
    },
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  }), [scaledRadius]);

  useEffect(() => {
    if (colorMap && dayNightMaterialRef.current) {
      dayNightMaterialRef.current.uniforms.uDayMap.value = colorMap;
    }
  }, [colorMap]);

  useEffect(() => {
    if (ringMap && ringMaterialRef.current) {
      ringMaterialRef.current.uniforms.uRingTexture.value = ringMap;
    }
  }, [ringMap]);

  useFrame(() => {
    const timeElapsedDays = useSimulationStore.getState().globalTimeElapsedDays;
    
    // 1. Calculate 3D Keplerian Position
    const pos = calculateKeplerianPosition({
      semiMajorAxisAU: data.distanceFromSunAU,
      eccentricity: data.eccentricity ?? 0,
      inclinationDeg: data.inclinationDeg ?? 0,
      longitudeOfAscendingNodeDeg: data.longitudeOfAscendingNodeDeg ?? 0,
      argumentOfPeriapsisDeg: data.argumentOfPeriapsisDeg ?? 0,
      orbitalPeriodDays: data.orbitalPeriodDays,
    }, timeElapsedDays);

    if (planetGroupRef.current) {
      planetGroupRef.current.position.copy(pos);
    }
    
    // 2. Planet self-rotation
    if (meshRef.current) {
      meshRef.current.rotation.y = calculateRotationAngle(data.rotationPeriodDays, timeElapsedDays);
    }
    
    // 3. Clouds layer differential rotation
    if (cloudsRef.current) {
      cloudsRef.current.rotation.y = calculateRotationAngle(data.rotationPeriodDays * 0.85, timeElapsedDays);
    }

    // 4. Update Ring shader planet world center for shadow casting
    if (ringMaterialRef.current) {
      ringMaterialRef.current.uniforms.uPlanetCenter.value.copy(pos);
    }
  });

  const handleClick = (e: any) => {
    e.stopPropagation();
    if (e.delta <= 4) setSelectedPlanetId(data.id);
  };

  const useDayNightShader = !!colorMap;

  return (
    <group>
      {/* 3D Elliptical Orbit Line */}
      {showOrbits && (
        <Line points={orbitPoints} color={isSelected ? data.color : '#9aafc4'} transparent opacity={isSelected ? 0.4 : 0.12} lineWidth={isSelected ? 1.2 : 0.7} depthWrite={false} />
      )}
      
      {/* Planet Group at Keplerian 3D Position */}
      <group ref={planetGroupRef}>
        
        {/* Tilted Axis Group (Holds planet, atmosphere, and rings at axial tilt) */}
        <group rotation={[0, 0, THREE.MathUtils.degToRad(data.axialTiltDegrees)]}>
          
          {/* Planet Sphere */}
          <mesh 
            ref={meshRef} 
            onClick={handleClick}
            onPointerOver={() => document.body.style.cursor = 'pointer'}
            onPointerOut={() => document.body.style.cursor = 'default'}
            onBeforeRender={io ? (_renderer, scene) => {
              const uniforms = dayNightMaterial.uniforms;
              const moon = scene.getObjectByName('io');
              if (moon) moon.getWorldPosition(uniforms.uIoCenter.value);
              uniforms.uIoRadius.value = moon ? getScaledRadius(io.radiusKm, io.id) : 0;
            } : undefined}
            name={data.id}
          >
            <sphereGeometry args={[scaledRadius, 64, 64]} />
            {useDayNightShader ? (
              <primitive ref={dayNightMaterialRef} object={dayNightMaterial} attach="material" />
            ) : (
              <meshStandardMaterial 
                color={data.color}
                roughness={0.7} 
                metalness={0.1}
              />
            )}

          </mesh>
          
          {data.id === 'earth' && demoKind === 'aurora' && <Aurora radius={scaledRadius} />}

          {/* Clouds Layer */}
          {cloudsMap && (
            <mesh ref={cloudsRef}>
              <sphereGeometry args={[scaledRadius * 1.015, 64, 64]} />
              <meshBasicMaterial 
                color="#ffffff"
                alphaMap={cloudsMap}
                transparent={true}
                opacity={0.25}
                depthWrite={false}
              />
            </mesh>
          )}
          
          {/* Atmospheric Rayleigh Scattering Glow */}
          {data.hasAtmosphere && (
            <Atmosphere radius={cloudsMap ? scaledRadius * 1.02 : scaledRadius} color={data.color} />
          )}

          {/* Saturn's Rings with Shadow Casting */}
          {data.hasRings && (
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <ringGeometry args={[scaledRadius * 1.3, scaledRadius * 2.5, 128]} />
              {ringMap ? (
                <primitive ref={ringMaterialRef} object={ringMaterial} attach="material" />
              ) : (
                <meshStandardMaterial 
                  color={data.color}
                  transparent 
                  opacity={0.7} 
                  side={THREE.DoubleSide} 
                />
              )}
            </mesh>
          )}
        </group>

        {data.id === 'earth' && demoKind === 'wave' && <GravitationalWave radius={scaledRadius} />}
        {data.id === 'earth' && demoKind === 'meteors' && <MeteorShower radius={scaledRadius} />}

        {/* Natural Satellites / Moons */}
        {data.satellites && data.satellites.map(sat => (
          <SatelliteMesh key={sat.id} data={sat} parent={data} />
        ))}

        {/* 2D Billboard HTML Label */}
        {showLabels && (
          <Html position={[0, -scaledRadius * 2.0, 0]} center zIndexRange={[100, 0]}>
            <div 
              className={`text-sm tracking-wider font-semibold pointer-events-none transition-opacity duration-300 ${isSelected ? 'text-white opacity-100 drop-shadow-md' : 'text-white/60 opacity-100 hover:text-white/90'}`}
              style={{ textShadow: '0px 0px 4px black' }}
            >
              {data.name}
            </div>
          </Html>
        )}
      </group>
    </group>
  );
};

export default PlanetMesh;
