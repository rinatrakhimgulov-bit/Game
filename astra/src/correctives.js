// Optional joint-driven morphs. No change to ordinary skinned meshes.
export function correctiveDriver(model) {
  const joints = new Map(), bindings = [];
  model.traverse(n => { if (n.isBone) joints.set(n.name,n); });
  model.traverse(mesh => {
    const specs = mesh.userData.astraCorrectives;
    if (!specs) return;
    if (!mesh.isSkinnedMesh || !Array.isArray(specs) || specs.length > 8)
      throw Error('Invalid Astra corrective mesh');
    const seen = new Set();
    for (const spec of specs) {
      const joint = joints.get(spec.joint), i = spec.target;
      const axis = spec.axis;
      if (!joint || !Number.isInteger(i) || i < 0 ||
          i >= (mesh.morphTargetInfluences?.length || 0) || seen.has(i) ||
          !Array.isArray(axis) || axis.length !== 3 ||
          !axis.every(Number.isFinite) || Math.abs(Math.hypot(...axis)-1)>1e-5 ||
          !Number.isFinite(spec.angle) || spec.angle <= 0 || spec.angle >= Math.PI ||
          !Number.isFinite(spec.coneCos) || spec.coneCos < 0 || spec.coneCos >= 1)
        throw Error('Invalid Astra corrective driver');
      seen.add(i);
      bindings.push({mesh,joint,i,axis,angle:spec.angle,cone:spec.coneCos});
    }
  });
  const clamp = x => Math.max(0,Math.min(1,x));
  return () => {
    for (const {mesh,joint,i,axis,angle,cone} of bindings) {
      const q = joint.quaternion, s = q.w < 0 ? -1 : 1;
      const magnitude = Math.hypot(q.x,q.y,q.z);
      if (magnitude < 1e-8) { mesh.morphTargetInfluences[i]=0; continue; }
      const align = s*(q.x*axis[0]+q.y*axis[1]+q.z*axis[2])/magnitude;
      const direction = clamp((align-cone)/(1-cone));
      const amount = clamp(2*Math.atan2(magnitude,Math.abs(q.w))/angle);
      mesh.morphTargetInfluences[i] = direction*direction*(3-2*direction)*amount*amount;
    }
  };
}
