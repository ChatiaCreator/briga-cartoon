// A/B test. Keep the source materials intact, including the damage flash.
export function prepareCartoon(c) {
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
  return enabled => {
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
