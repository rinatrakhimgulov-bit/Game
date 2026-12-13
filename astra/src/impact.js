import * as T from 'three';
import catalog from '../assets/catalog.json' with { type: 'json' };

// A curved, tapered ribbon in world space. The end follows the rendered edge,
// never a touch coordinate. Keep a single set of buffers for the whole arena.
export function impact(scene) {
  const cfg = catalog.effects.blade;
  const geometry = new T.PlaneGeometry(1, 1, 36, 1);
  const material = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
    side: T.DoubleSide,
    uniforms: {
      core: { value: new T.Color(cfg.core) },
      glow: { value: new T.Color(cfg.glow) },
      strength: { value: 1 },
    },
    vertexShader: `varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 v;uniform vec3 core,glow;uniform float strength;
    void main(){float k=abs(v.y-.51);float edge=exp(-k*72.);
    float halo=exp(-k*7.)+.32*exp(-abs(k-.15)*65.)+.2*exp(-abs(k-.25)*95.);
    gl_FragColor=vec4(core*(1.9*edge)+glow*halo,smoothstep(.0,.68,v.x)*strength);
    #include <colorspace_fragment>
    }`,
  });
  const arc = new T.Mesh(geometry, material);
  arc.renderOrder = 10;
  arc.frustumCulled = false;
  const sparks = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshBasicMaterial({
      color: 0xffc897,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
    30,
  );
  const axis = new T.Object3D();
  const tip = new T.Vector3();
  sparks.frustumCulled = false;
  sparks.renderOrder = 11;
  scene.add(arc, sparks);
  return function update(hero, event, t, c, reduced) {
    arc.visible = sparks.visible = false;
    if (!event || event.kind !== 'attack' || reduced) return;
    const player = event.actor === 'hero';
    const level = event.direction === 'up' ? 1 : event.direction === 'down' ? -1 : 0;
    const delta = t - c;
    if (player && hero.edge(tip) && delta > -0.17 && delta < cfg.duration - 0.17) {
      arc.visible = true;
      const intensity =
        T.MathUtils.smoothstep(delta, -0.17, -0.02) *
        (1 - T.MathUtils.smoothstep(delta, 0.036, cfg.duration - 0.17));
      material.uniforms.strength.value = intensity;
      const attr = geometry.attributes.position;
      for (let i = 0; i < 37; i++) {
        const s = i / 36,
          u = 1 - s;
        const x = tip.x + u * 0.44 - u * u * 1.41;
        const y = tip.y + (level === 1 ? -1 : 1) * (0.68 * u - 0.23 * u * u) + 0.18 * level * u;
        const half = 0.016 + Math.sin(s * Math.PI * 0.96) * 0.16;
        attr.setXYZ(i, x + half, y + half * 0.33, 0.56);
        attr.setXYZ(37 + i, x - half, y - half * 0.33, 0.56);
      }
      attr.needsUpdate = true;
    }
    if (!event.hit || delta < 0 || delta > 0.3) return;
    sparks.visible = true;
    sparks.material.opacity = 1 - delta / 0.3;
    const sign = player ? 1 : -1;
    for (let i = 0; i < sparks.count; i++) {
      const a = i * 2.39,
        r = (0.04 + delta * 1.98) * (0.65 + 0.4 * Math.sin(i * 42.1));
      axis.position.set(
        sign * (0.615 + Math.cos(a) * r + 0.31 * delta),
        1.26 + level * 0.32 + Math.sin(a) * r - 1.6 * delta * delta,
        0.57,
      );
      axis.rotation.z = sign * a;
      axis.scale.set(0.009 + (0.021 * (i % 4)) / 3, 0.004, 0.004);
      axis.updateMatrix();
      sparks.setMatrixAt(i, axis.matrix);
    }
    sparks.instanceMatrix.needsUpdate = true;
  };
}
