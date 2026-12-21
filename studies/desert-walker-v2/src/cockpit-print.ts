import * as THREE from 'three';

export function cockpitPrint(model: THREE.Object3D) {
  const group = new THREE.Group();
  group.name = 'Clipped field photograph';
  // At the console rail above the right-hand instrument edge.
  group.position.set(-3.375, 3.718, -.382);
  group.rotation.y = Math.PI / 2;
  group.rotation.x = -.19;
  group.rotation.z = -.08;
  const cab = model.getObjectByName('Weathered pilot cab') ?? model;
  cab.add(group);

  const paper = document.createElement('canvas');
  paper.width = 320;
  paper.height = 224;
  const pen = paper.getContext('2d')!;
  const map = new THREE.CanvasTexture(paper);
  map.colorSpace = THREE.SRGBColorSpace;
  const picture = new THREE.Mesh(new THREE.PlaneGeometry(.246, .172),
    new THREE.MeshStandardMaterial({ map, roughness: .91, emissive: '#231b12', emissiveIntensity: .28 }));
  picture.name = 'Cockpit print';
  picture.position.y = .054;
  picture.receiveShadow = true;
  group.add(picture);

  const clip = new THREE.Mesh(new THREE.BoxGeometry(.037, .027, .024),
    new THREE.MeshStandardMaterial({ color: '#8d6b47', metalness: .62, roughness: .53 }));
  clip.position.set(0, -.026, .012);
  group.add(clip);
  group.visible = false;
  return {
    clear() {
      group.visible = false;
      pen.clearRect(0, 0, paper.width, paper.height);
      map.dispose();
    },
    show(image: ImageBitmap) {
      const { width, height } = paper;
      pen.fillStyle = '#e3cba6';
      pen.fillRect(0, 0, width, height);
      pen.fillStyle = '#43372c';
      pen.fillRect(13, 12, width - 26, height - 32);
      const scale = Math.min((width - 26) / image.width, (height - 32) / image.height);
      const wide = image.width * scale;
      const tall = image.height * scale;
      pen.drawImage(image, (width - wide) / 2, 12 + (height - 32 - tall) / 2, wide, tall);
      pen.fillStyle = '#9c795628';
      pen.fillRect(13, 12, width - 26, height - 32);
      const stains = pen.createLinearGradient(0, 0, width * .58, height);
      stains.addColorStop(0, '#b16f373b');
      stains.addColorStop(.22, '#b16f3700');
      stains.addColorStop(.84, '#80522200');
      stains.addColorStop(1, '#80522232');
      pen.fillStyle = stains;
      pen.fillRect(0, 0, width, height);
      map.needsUpdate = true;
      group.visible = true;
    },
  };
}
