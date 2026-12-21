// Blends the baked poses of every animated copy, once per frame, before anything is drawn.

/** One moment of a clip: two neighbouring baked frames, and how far between them. */
struct Moment {
  earlier: u32,
  later: u32,
  blend: f32,
  weight: f32,
}

struct Job {
  current: Moment,
  /** The clip being left. Weight 0 when there is none. */
  previous: Moment,
  firstOutput: u32,
  jointCount: u32,
}

@group(0) @binding(0) var<storage, read> frames: array<mat3x4f>;
@group(0) @binding(1) var<storage, read> jobs: array<Job>;
@group(0) @binding(2) var<storage, read_write> poses: array<mat3x4f>;

fn sample(moment: Moment, joint: u32) -> mat3x4f {
  return frames[moment.earlier + joint] * (1.0 - moment.blend) + frames[moment.later + joint] * moment.blend;
}

const WIDTH = 64u;

@compute @workgroup_size(WIDTH)
fn poseMain(@builtin(workgroup_id) group: vec3u, @builtin(local_invocation_index) lane: u32) {
  let job = jobs[group.x];
  for (var joint = lane; joint < job.jointCount; joint += WIDTH) {
    var pose = sample(job.current, joint);
    if (job.previous.weight > 0.0) {
      pose = pose * job.current.weight + sample(job.previous, joint) * job.previous.weight;
    }
    poses[job.firstOutput + joint] = pose;
  }
}
