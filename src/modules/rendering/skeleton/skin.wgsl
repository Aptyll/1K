// Joined to every shader that draws skinned models.

/** The posed joints of every animated copy, from pose.wgsl. Each is the first three rows of a matrix. */
@group(2) @binding(0) var<storage, read> poses: array<mat3x4f>;

/** Moves a vertex from the resting mesh to its place in the pose. */
fn skinMatrix(firstJoint: u32, joints: vec4u, weights: vec4f) -> mat4x4f {
  let rows = poses[firstJoint + joints.x] * weights.x
    + poses[firstJoint + joints.y] * weights.y
    + poses[firstJoint + joints.z] * weights.z
    + poses[firstJoint + joints.w] * weights.w;
  return transpose(mat4x4f(rows[0], rows[1], rows[2], vec4f(0.0, 0.0, 0.0, 1.0)));
}

/** Cofactors keep normals perpendicular on parts that squash and stretch. */
fn poseNormal(pose: mat4x4f, normal: vec3f) -> vec3f {
  let x = pose[0].xyz;
  let y = pose[1].xyz;
  let z = pose[2].xyz;
  return cross(y, z) * normal.x + cross(z, x) * normal.y + cross(x, y) * normal.z;
}
