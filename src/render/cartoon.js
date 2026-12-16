import * as THREE from 'three';

// A/B test. Keep the source materials intact, including the damage flash.
export function prepareCartoon(c, id) {
  const original = c.mesh.material;
  const ink = original.clone();
  ink.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 n = normalize(normal);
      float key = dot(n,normalize(vec3(-.25,.7,.68)));
      float tone = .53 + .56*smoothstep(-.14,-.08,key) + .48*smoothstep(.52,.58,key);
      vec3 paint = diffuseColor.rgb;
      paint = max(vec3(.0),mix(vec3(dot(paint,vec3(.3,.59,.11))),paint,1.16));
      float rim = smoothstep(.53,.91,1.-abs(n.z)) * smoothstep(-.65,.35,n.y);
      outgoingLight = paint*tone + vec3(.011,.014,.032)*tone
        + rim*vec3(.22,.34,.58) + totalEmissiveRadiance;
      #include <opaque_fragment>`);
  };
  const outline = c.outline.material;
  const bold = outline.clone();
  bold.color.setHex(0x110c23);
  bold.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n transformed += normalize(objectNormal) * 0.009;');
  };
  // Model-space mounts follow the animated skeleton.
  function mount(bone) {
    const group = new THREE.Group();
    c.model.add(group);
    group.position.copy(c.restPos[bone]);
    c.b[bone].attach(group);
    return group;
  }
  const head = mount('Head'), chest = mount('Spine2');
  function part(parent,geo,color,x,y,z) {
    const obj = new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color}));
    obj.position.set(x,y,z);
    parent.add(obj);
    return obj;
  }
  if (id === 'gustavo') {
    const cap = part(head,new THREE.SphereGeometry(.081,22,10,0,Math.PI*2,0,Math.PI/2),0x07513a,0,.087,.013);
    cap.scale.set(1,.84,1.12);
    const brim = part(head,new THREE.SphereGeometry(1,18,6),0xffcd22,0,.087,.086);
    brim.scale.set(.067,.006,.056);
    part(head,new THREE.OctahedronGeometry(.014),0xffd329,0,.111,.095);
  } else {
    for (const s of [-1,1]) {
      const lens = part(head,new THREE.BoxGeometry(.048,.023,.009),0x171831,s*.026,.061,.075);
      lens.rotation.y=s*.24;
      part(head,new THREE.BoxGeometry(.006,.006,.078),0xffbd46,s*.051,.058,.038);
      part(head,new THREE.BoxGeometry(.017,.004,.003),0x72eaff,s*.024,.065,.081).rotation.z=.32;
    }
    part(head,new THREE.BoxGeometry(.022,.005,.007),0xffbd46,0,.063,.078);
    const curve = new THREE.CatmullRomCurve3([[-.064,.068,.008],[-.055,.029,.065],[0,-.005,.092],[.055,.029,.065],[.064,.068,.008]].map(v=>new THREE.Vector3(...v)));
    part(chest,new THREE.TubeGeometry(curve,24,.004,6),0xffc341,0,0,0);
    part(chest,new THREE.OctahedronGeometry(.014),0xffda58,0,-.012,.093);
  }
  return (enabled, gear) => {
    head.visible = chest.visible = enabled && gear;
    const mat = enabled ? ink : original;
    if (c.mesh.material !== mat) {
      c.mesh.material = mat;
      c.outline.material = enabled ? bold : outline;
      c.flashK = null;
    }
    if (enabled) {
      c.b.Head.scale.multiplyScalar(1.10);
      for (const side of ['Left','Right']) c.b[side+'Hand'].scale.multiplyScalar(1.12);
    }
  };
}
