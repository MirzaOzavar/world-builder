// Lets the water of a map move: small waves that glitter, and foam along the coast.
import type * as THREE from "three";
import type { Clock } from "./scenery";

/** The ground needs a value `water` at each point: 0 on land, and else the depth. */
export function addWater(material: THREE.MeshLambertMaterial, clock: Clock, shown: { value: number }) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { time: clock, waterShown: shown });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float water;\nvarying float depth;\nvarying vec2 spot;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ndepth = water;\nspot = position.xz;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float time, waterShown;
        varying float depth;
        varying vec2 spot;
        float wet;
        vec2 wave(vec2 direction, float length, float speed, float height) {
          return direction * height * cos(dot(spot, direction) * length + time * speed);
        }`,
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        wet = smoothstep(0.02, 0.12, depth) * waterShown;
        if (wet > 0.0) {
          float swell = sin(spot.x * 1.7 + spot.y * 0.9 + time * 0.35) * sin(spot.y * 2.3 - spot.x * 0.6 - time * 0.27);
          diffuseColor.rgb *= 1.0 + 0.08 * swell * wet;
          // Lines of foam run toward the coast and break up on their way.
          float line = smoothstep(0.75, 1.0, sin(depth * 34.0 + 1.2 * sin(spot.x * 3.1 + spot.y * 2.3) + time * 1.1));
          float broken = smoothstep(-0.3, 0.8, sin(spot.x * 2.9 - time * 0.4) * sin(spot.y * 3.3 + time * 0.31));
          float near = smoothstep(0.46, 0.2, depth) * smoothstep(0.02, 0.08, depth);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.92, 0.9), line * near * wet * (0.08 + 0.2 * broken));
        }`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        if (wet > 0.0) {
          vec2 g = wave(vec2(0.96, 0.29), 9.0, 1.5, 0.055) + wave(vec2(-0.37, 0.93), 13.0, -1.9, 0.05)
            + wave(vec2(0.75, -0.66), 21.0, 2.4, 0.045) + wave(vec2(0.2, 0.98), 37.0, 3.1, 0.035);
          normal = normalize(normal - (viewMatrix * vec4(g.x, 0.0, g.y, 0.0)).xyz * wet);
        }`,
      )
      .replace(
        "#include <opaque_fragment>",
        `#if NUM_DIR_LIGHTS > 0
        if (wet > 0.0) {
          vec3 middle = normalize(directionalLights[0].direction + normalize(vViewPosition));
          outgoingLight += vec3(1.0, 0.96, 0.86) * 0.35 * wet * pow(max(dot(middle, normal), 0.0), 60.0);
        }
        #endif
        #include <opaque_fragment>`,
      );
  };
}
