import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createAtmosphere } from './atmosphere.js';

// Shared by the game and offline concept workspace. No editing tools in the game bundle.
export function lightRig(renderer, scene) {
  const room = new RoomEnvironment();
  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room, 0.05, 0.1, 50, { size: 64 }).texture;
  scene.environmentIntensity = 0.46;
  room.dispose();
  pmrem.dispose();
  const hemi = new T.HemisphereLight(0xd8efff, 0x897468, 1.16);
  scene.add(hemi);
  function light(color, power, x, y, z) {
    const lamp = new T.DirectionalLight(color, power);
    lamp.position.set(x, y, z);
    scene.add(lamp);
    return lamp;
  }
  const key = light(0xffddb5, 1.86, -3, 5, 3);
  const back = light(0xffb35f, 3.8, -2, 3, -4);
  const rim = light(0x91ceff, 2.8, 4, 2, -3);
  const atmosphere = createAtmosphere(renderer, scene, { hemi, key, back, rim });
  return { hemi, key, back, rim, atmosphere };
}
