/* Player Module for Zero Hour — movement, camera, stamina, and state */

/* Update player movement and camera for one frame */
export function updatePlayer(dt, world, camera, keys, muzzleFlash, carColliders, blacksiteGate, gateProgress, oldPos) {
  const p = world.player;
  camera.rotation.set(world.pitch - world.viewKick, world.yaw, 0, 'YXZ');

  const fwd = new THREE.Vector3(-Math.sin(world.yaw), 0, -Math.cos(world.yaw));
  const right = new THREE.Vector3(Math.cos(world.yaw), 0, -Math.sin(world.yaw));

  const wish = new THREE.Vector3();
  if (keys.KeyW || keys.ArrowUp) wish.add(fwd);
  if (keys.KeyS || keys.ArrowDown) wish.sub(fwd);
  if (keys.KeyD) wish.add(right);
  if (keys.KeyA) wish.sub(right);

  if (wish.lengthSq() > 0) {
    wish.normalize();
    world.stepTimer -= dt;
    if (world.stepTimer <= 0) {
      // play step sound
      const isCrouch = world.crouch;
      world.stepTimer = isCrouch ? 0.72 : 0.5;
      // sound('step'); // audio handled externally or via world reference
    }
  } else {
    world.stepTimer = 0;
  }

  const sprint = (keys.ShiftLeft || keys.ShiftRight) && p.stamina > 0 && wish.lengthSq() > 0;
  world.crouch = keys.ControlLeft || keys.ControlRight;

  const speed = world.crouch ? 2.3 : sprint ? 8.5 : 5.2;

  if (wish.lengthSq() > 0) {
    world.move.lerp(wish.multiplyScalar(speed), Math.min(1, dt * 9));
  }

  const old = oldPos || camera.position.clone();
  camera.position.addScaledVector(world.move, dt);

  const baseY = world.crouch ? 1.15 : 1.7;

  // Jump
  if (world.jumpQueued && world.jumpOffset <= 0.001) {
    world.jump = 5.2;
    world.jumpQueued = false;
  }
  if (world.jump > 0 || world.jumpOffset > 0) {
    world.jumpOffset += world.jump * dt;
    world.jump -= 14 * dt;
    if (world.jumpOffset < 0) {
      world.jumpOffset = 0;
      world.jump = 0;
    }
  }

  world.bob += wish.lengthSq() > 0 ? dt * (sprint ? 13 : 9) : dt * 2;
  const bobAmp = $('#reduce-motion') ? $('#reduce-motion').checked ? 0 : 0.025 : 0.025;
  camera.position.y = baseY + world.jumpOffset + (wish.lengthSq() > 0 ? Math.sin(world.bob) * bobAmp : 0);

  // Clamp X and Z
  camera.position.x = THREE.MathUtils.clamp(camera.position.x, -4.4, 4.4);
  camera.position.z = THREE.MathUtils.clamp(camera.position.z, -112, 13);

  // X collision with cars
  if (Math.abs(camera.position.x) > 4.35) camera.position.x = old.x;
  for (const c of carColliders) {
    if (Math.hypot(camera.position.x - c.x, camera.position.z - c.z) < c.r) {
      camera.position.x = old.x;
      camera.position.z = old.z;
      break;
    }
  }

  // Gate progression - prevent z-clipping through blacksite gate
  if (blacksiteGate.visible && gateProgress < 0.92) {
    const oldZ = oldPos ? oldPos.z : camera.position.z;
    const newZ = camera.position.z;
    const zCrossed = (oldZ > -62 && newZ <= -62) || (oldZ < -62 && newZ >= -62);
    if (zCrossed && Math.abs(camera.position.x) < 4.25) {
      camera.position.z = old.z;
    }
  }
}

/* Update stamina and view kick recovery */
export function updatePlayerState(dt, world) {
  const p = world.player;

  // Stamina regen when not sprinting
  if (!world.sprint || p.stamina < 100) {
    p.stamina = Math.min(100, p.stamina + dt * 13);
  }

  // View kick decay
  if (world.viewKick > 0) {
    world.viewKick -= dt * 3;
    if (world.viewKick < 0) world.viewKick = 0;
  }

  // Weapon kick decay
  if (world.weaponKick > 0) {
    world.weaponKick -= dt * 5;
    if (world.weaponKick < 0) world.weaponKick = 0;
  }
}