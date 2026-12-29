// Lets the water of a map move: small waves that glitter, and foam along the coast.
import type * as THREE from "three";
import { COAST, COAST_CODE, type Shore } from "./cartoon";
import type { Clock } from "./scenery";
import type { Styles } from "./styles";
import { layerOf } from "./surface-names";
import { WATERS } from "./water-styles";

/** Comes after `addGround`, whose surfaces it uses, and moves only with its `FINE`. The
 * ground needs a value `water` at each point: 0 on land, and else the depth. Other looks
 * than the realistic one have `COAST` among the `defines`, and are drawn also without `FINE`.
 * `day` is how much light comes from the sky. */
export function addWater(material: THREE.MeshLambertMaterial, clock: Clock, shore: Shore, day: { value: number }, style: () => Styles["water"]) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, { time: clock, day }, shore.uniforms);
    const now = style();
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float water;\nvarying float depth;\nvarying vec2 spot;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ndepth = water;\nspot = position.xz;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float time, day;
        varying float depth;
        varying vec2 spot;
        float wet;
        vec2 wave(vec2 direction, float length, float speed, float height) {
          return direction * height * cos(dot(spot, direction) * length + time * speed);
        }
        #ifdef COAST
        ${COAST_CODE}
        #endif`,
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        #ifdef COAST
        ${COAST}
        ${now === "realistic" ? "" : WATERS[now]}
        #elif defined(FINE)
        wet = smoothstep(0.02, 0.12, depth);
        if (wet > 0.0) {
          float swell = sin(spot.x * 1.7 + spot.y * 0.9 + time * 0.35) * sin(spot.y * 2.3 - spot.x * 0.6 - time * 0.27);
          diffuseColor.rgb *= 1.0 + 0.08 * swell * wet;
          // Lines of foam run toward the coast and break up on their way.
          float line = smoothstep(0.75, 1.0, sin(depth * 34.0 + 1.2 * sin(spot.x * 3.1 + spot.y * 2.3) + time * 1.1));
          float broken = smoothstep(-0.3, 0.8, sin(spot.x * 2.9 - time * 0.4) * sin(spot.y * 3.3 + time * 0.31));
          float near = smoothstep(0.46, 0.2, depth) * smoothstep(0.02, 0.08, depth);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.92, 0.9), line * near * wet * (0.08 + 0.2 * broken));
        }
        #endif`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        #ifdef COAST
        // Flat, so that all of it has one light. Shadows still fall on it.
        normal = normalize(mix(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, wet));
        #elif defined(FINE)
        if (wet > 0.0) {
          vec2 g = wave(vec2(0.96, 0.29), 9.0, 1.5, 0.055) + wave(vec2(-0.37, 0.93), 13.0, -1.9, 0.05)
            + wave(vec2(0.75, -0.66), 21.0, 2.4, 0.045) + wave(vec2(0.2, 0.98), 37.0, 3.1, 0.035);
          // Small ones on top, that go two ways.
          vec2 fine = texture(surfaceRelief, vec3(spot * 1.1 + time * vec2(0.012, 0.017), ${layerOf("ripples")}.0)).rg
            + texture(surfaceRelief, vec3(spot.yx * 2.3 - time * vec2(0.021, 0.011), ${layerOf("ripples")}.0)).rg - 1.0;
          // From far away one would see how they repeat.
          g -= fine * mix(0.16, 0.03, smoothstep(5.0, 13.0, length(vViewPosition)));
          normal = normalize(normal - (viewMatrix * vec4(g.x, 0.0, g.y, 0.0)).xyz * wet);
        }
        #endif`,
      )
      .replace(
        "#include <opaque_fragment>",
        `#if NUM_DIR_LIGHTS > 0 && defined(FINE) && !defined(COAST)
        if (wet > 0.0) {
          vec3 eye = normalize(vViewPosition);
          // The lower one looks over the water, the more of the sky is in it.
          float sky = 0.02 + 0.5 * pow(1.0 - max(dot(eye, normal), 0.0), 4.0);
          outgoingLight = mix(outgoingLight, vec3(0.34, 0.46, 0.58) * day, sky * wet);
          vec3 middle = normalize(directionalLights[0].direction + eye);
          float shine = max(dot(middle, normal), 0.0);
          outgoingLight += vec3(1.0, 0.94, 0.82) * day * wet * (0.22 * pow(shine, 60.0) + 0.7 * pow(shine, 420.0));
        }
        #endif
        #include <opaque_fragment>`,
      );
  };
}
