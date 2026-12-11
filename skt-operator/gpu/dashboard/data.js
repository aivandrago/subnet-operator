/* Demo data for the GPU dashboard of the SKT Operator (System Kernel Tuning, GPU module): a fictional
   cluster with 14 GPU nodes in five node pools (H100, A100 and L40S), made up but shaped like the
   objects of skt.hypersurgery.dev/v1alpha1 (TuningPolicy with a goal, TuningExperiment,
   NodeTuningState.status.gpu). Detectors GD1-GD9, parameter keys, phases and verdicts follow the GPU
   module specification, so the demo shows what the module is meant to write and measure, not more.
   Nothing here is released yet, and no number on this page was measured.

   build() returns the picture; tick(data) moves it on by one live step (2 s): GPU readings drift
   with the load, the running canary experiment collects samples, and events arrive. */
(function (global) {
  'use strict';

  var MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;

  // Small deterministic PRNG (mulberry32), so a reload starts from the same picture.
  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function hex(seed, n) {
    var h = 2166136261, s = String(seed), out = '';
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    var r = rng(h >>> 0);
    for (var j = 0; j < n; j++) out += '0123456789abcdef'[Math.floor(r() * 16)];
    return out;
  }

  // GPU products of the demo. defaultW = the default power limit; floorW = the hard floor of the
  // power_limit key: max(min constraint, 0.6 x default). price = the demo price list, USD per GPU-hour.
  var PRODUCTS = {
    h100: { name: 'NVIDIA H100 80GB HBM3', short: 'H100', arch: 'Hopper', mem: 80, defaultW: 700, floorW: 420, boost: 1980, pcie: 'Gen5 x16', mig: true, price: 4.10 },
    a100: { name: 'NVIDIA A100-SXM4-80GB', short: 'A100 SXM', arch: 'Ampere', mem: 80, defaultW: 400, floorW: 240, boost: 1410, pcie: 'Gen4 x16', mig: true, price: 2.40 },
    a100p: { name: 'NVIDIA A100 80GB PCIe', short: 'A100 PCIe', arch: 'Ampere', mem: 80, defaultW: 300, floorW: 180, boost: 1410, pcie: 'Gen4 x16', mig: true, price: 2.10 },
    l40s: { name: 'NVIDIA L40S', short: 'L40S', arch: 'Ada Lovelace', mem: 48, defaultW: 350, floorW: 210, boost: 2520, pcie: 'Gen4 x16', mig: false, price: 1.30 }
  };

  // The nine GPU detectors of the specification. tier: what the module may do about it.
  var DETECTORS = [
    { id: 'GD1', name: 'Idle allocation', tier: 'B', profiling: true, what: 'GPU allocated to a pod, SM active < 15% and memory used < 50% over 1 h of busy hours', action: 'Report GR1: sharing option and the money' },
    { id: 'GD2', name: 'Power throttle', tier: 'A', what: 'SwPowerCap active > 20% of busy time with the limit below the default', action: 'Raise power_limit towards the default, in steps' },
    { id: 'GD3', name: 'Thermal', tier: 'B', what: 'Thermal or power-brake slowdown events, temperature near the slowdown threshold', action: 'Report cooling or placement; lower power_limit on opt-in pools' },
    { id: 'GD4', name: 'Efficiency', tier: 'A', profiling: true, what: 'Memory-bound steady load: DRAM active high, SM moderate, power near the limit', action: 'Experiment: power_limit -10% of the default per step (goal efficiency)' },
    { id: 'GD5', name: 'Clock jitter', tier: 'A', what: 'SM clock varies > 10% under steady load and the p99/p50 latency spread is wide', action: 'Experiment: lock graphics clocks (goal latency)' },
    { id: 'GD6', name: 'PCIe link', tier: 'B', what: 'Under load the link runs below its maximum generation or width; replays grow', action: 'Report: hardware or slot' },
    { id: 'GD7', name: 'Host starvation', tier: 'B', profiling: true, what: 'GPU busy in bursts with low PCIe RX while the feeding container is CPU-throttled or on the wrong NUMA node', action: 'Report: CPU limits, Topology and CPU Manager, data-loader workers' },
    { id: 'GD8', name: 'Health', tier: 'report', what: 'XID errors (application or hardware), row remapping, retired pages, NVLink CRC errors', action: 'Report and health gate; never tuned' },
    { id: 'GD9', name: 'Memory headroom', tier: 'B', what: 'Framebuffer > 95% used with CUDA out-of-memory restarts of the pod', action: 'Report: a larger MIG profile or GPU, or the app memory settings' }
  ];

  // Node pools. goal decides the verdict of tier A experiments (efficiency | latency | throughput).
  var POOLS = [
    { name: 'llm-serve', product: 'h100', nodes: 4, gpus: 8, goal: 'efficiency', mode: 'canary', approval: 'manual', workload: 'vLLM · 70B model · steady arrival rate',
      slo: { throughput: 'generated tokens/s', latency: 'p99 time to first token', unit: 'J/token' }, base: { sm: 54, mem: 71, power: 600, temp: 61 } },
    { name: 'chat', product: 'l40s', nodes: 3, gpus: 4, goal: 'latency', mode: 'rollout', approval: 'manual', workload: 'TGI · 8B model · small batches',
      slo: { throughput: 'generated tokens/s', latency: 'p99 time to first token', unit: 'J/token' }, base: { sm: 46, mem: 58, power: 255, temp: 58 } },
    { name: 'embed', product: 'l40s', nodes: 2, gpus: 4, goal: 'efficiency', mode: 'canary', approval: 'manual', workload: 'Triton · embeddings · batch',
      slo: { throughput: 'requests/s', latency: 'p99 request latency', unit: 'J/request' }, base: { sm: 61, mem: 44, power: 300, temp: 63 } },
    { name: 'train', product: 'a100', nodes: 3, gpus: 8, goal: 'throughput', mode: 'canary', approval: 'manual', workload: 'PyTorch DDP · 24 ranks',
      slo: { throughput: 'samples/s', latency: 'step time', unit: 'J/sample' }, base: { sm: 78, mem: 83, power: 370, temp: 66 } },
    { name: 'notebooks', product: 'a100p', nodes: 2, gpus: 4, goal: '', mode: 'observe', approval: 'manual', workload: 'Jupyter · interactive',
      slo: null, base: { sm: 9, mem: 22, power: 70, temp: 41 } }
  ];

  var ZONES = ['a', 'b', 'c'];

  function round1(v) { return Math.round(v * 10) / 10; }

  function build() {
    var r = rng(20261204);
    var now = Date.now();
    var nodes = [], gpus = [];
    POOLS.forEach(function (p, pi) {
      var prod = PRODUCTS[p.product];
      for (var i = 1; i <= p.nodes; i++) {
        var name = p.name + '-0' + i;
        var node = {
          name: name, pool: p.name, zone: 'zone-' + ZONES[(i - 1) % 3], product: p.product,
          driver: pi === 4 ? '550.127.08' : '570.133.20', cuda: pi === 4 ? '12.4' : '12.8',
          dcgm: !(name === 'embed-02' || name === 'chat-03'), role: '', gpus: [],
          snapshot: hex(name + 'snap', 12)
        };
        for (var g = 0; g < p.gpus; g++) {
          var gpu = {
            id: name + '/gpu' + g, node: name, pool: p.name, index: g, product: p.product,
            uuid: 'GPU-' + hex(name + g, 8) + '-' + hex(name + g + 'x', 4) + '-' + hex(name + g + 'y', 4),
            limit: prod.defaultW, defaultLimit: prod.defaultW, clocks: null,
            sm: p.base.sm + (r() - 0.5) * 12, memGB: prod.mem * (p.base.mem + (r() - 0.5) * 10) / 100,
            power: p.base.power * (0.92 + r() * 0.12), temp: p.base.temp + (r() - 0.5) * 6,
            clock: prod.boost * (0.86 + r() * 0.08), throttle: r() * 4, jitter: 3 + r() * 3,
            pcie: prod.pcie, pcieMax: prod.pcie, replays: 0,
            pod: p.name === 'notebooks' ? null : p.name + '-' + hex(name + g + 'pod', 5) + '-' + hex(name + g + 'pp', 5),
            ns: p.name === 'train' || p.name === 'notebooks' ? 'ml-research' : 'serving',
            xid: [], remapPending: false, gated: false, oom: 0,
            det: {}, series: { sm: [], power: [] }, applied: []
          };
          node.gpus.push(gpu); gpus.push(gpu);
        }
        nodes.push(node);
      }
    });
    function gpu(id) { for (var i = 0; i < gpus.length; i++) if (gpus[i].id === id) return gpus[i]; return null; }
    function node(n) { for (var i = 0; i < nodes.length; i++) if (nodes[i].name === n) return nodes[i]; return null; }

    // llm-serve: step 1 (700 -> 630 W) is applied on every node, step 2 (630 -> 560 W) runs on llm-serve-03.
    nodes.filter(function (n) { return n.pool === 'llm-serve'; }).forEach(function (n) {
      n.gpus.forEach(function (g) {
        var to = n.name === 'llm-serve-03' ? 560 : 630;
        g.limit = to;
        g.applied.push({ key: 'nvml:{gpu: all}/power_limit', from: '700 W', to: to + ' W', experiment: n.name === 'llm-serve-03' ? 'llm-serve-power-2' : 'llm-serve-power-1' });
        g.power = Math.min(g.power, to * 0.95);
      });
    });
    node('llm-serve-03').role = 'canary';
    ['llm-serve-01', 'llm-serve-02', 'llm-serve-04'].forEach(function (n) { node(n).role = 'control'; });

    // chat: graphics clocks locked at 2040 MHz after chat-clocks-1, on every node.
    nodes.filter(function (n) { return n.pool === 'chat'; }).forEach(function (n) {
      n.gpus.forEach(function (g) {
        g.clocks = 2040; g.clock = 2040; g.jitter = 0.6;
        g.applied.push({ key: 'nvml:{gpu: all}/locked_clocks/graphics', from: 'not locked', to: '2040 MHz', experiment: 'chat-clocks-1' });
      });
    });

    // train: the node image capped power at 300 W; train-powercap-1 put the default 400 W back.
    nodes.filter(function (n) { return n.pool === 'train'; }).forEach(function (n) {
      n.gpus.forEach(function (g) {
        g.applied.push({ key: 'nvml:{gpu: all}/power_limit', from: '300 W (node image)', to: '400 W', experiment: 'train-powercap-1' });
      });
    });

    // Findings planted on purpose.
    // GD1 idle allocations: notebooks and one embed GPU.
    var idle = [
      ['notebooks-01/gpu0', 'jupyter-anna-0', 6, 14], ['notebooks-01/gpu1', 'jupyter-ml-eval-0', 11, 21],
      ['notebooks-02/gpu0', 'jupyter-viz-0', 4, 9], ['notebooks-02/gpu3', 'jupyter-sweep-0', 12, 31],
      ['embed-01/gpu3', 'embed-batch-nightly-7f2c9', 7, 18]
    ];
    idle.forEach(function (x) {
      var g = gpu(x[0]); g.pod = x[1]; g.sm = x[2]; g.memGB = PRODUCTS[g.product].mem * x[3] / 100; g.idle = { sm: x[2], memPeak: x[3] };
      g.power = PRODUCTS[g.product].defaultW * 0.24;
      if (g.ns === 'serving') g.ns = 'batch';
    });
    // Two notebook GPUs are free, not allocated: not an idle allocation.
    ['notebooks-01/gpu2', 'notebooks-02/gpu1'].forEach(function (id) { var g = gpu(id); g.pod = null; g.sm = 0; g.memGB = 0.4; g.power = 52; });
    gpu('notebooks-01/gpu3').pod = 'jupyter-llm-ft-0'; gpu('notebooks-01/gpu3').sm = 64; gpu('notebooks-01/gpu3').memGB = 78.1; gpu('notebooks-01/gpu3').power = 262; gpu('notebooks-01/gpu3').oom = 4;
    gpu('notebooks-02/gpu2').pod = 'jupyter-rl-0'; gpu('notebooks-02/gpu2').sm = 38; gpu('notebooks-02/gpu2').memGB = 30;
    // GD3 thermal on train-03 GPUs 6 and 7 (top of the chassis).
    ['train-03/gpu6', 'train-03/gpu7'].forEach(function (id) { var g = gpu(id); g.temp = 84; g.thermal = 9; });
    // GD5 clock jitter on embed-01: steady load, SM clock swings.
    node('embed-01').gpus.forEach(function (g) { if (g.index < 3) { g.jitter = 13 + g.index; } });
    // GD4 efficiency: memory-bound steady load on embed (its first step is being evaluated).
    node('embed-01').gpus.concat(node('embed-02').gpus).forEach(function (g) { if (!g.idle) g.memBound = true; });
    // GD6 PCIe link trained at x8 on train-02 GPU 5.
    var p6 = gpu('train-02/gpu5'); p6.pcie = 'Gen4 x8'; p6.replays = 1840;
    // GD7 host starvation on train-01: the data loader is CPU-throttled and on the far NUMA node.
    node('train-01').gpus.forEach(function (g) { g.starved = true; g.sm = 52 + (g.index % 3) * 3; });
    // GD8 health: a hardware XID with row remapping pending (gated) and an application XID (not gated).
    var h1 = gpu('notebooks-02/gpu2'); h1.xid.push({ code: 48, kind: 'hardware', text: 'double-bit ECC error', t: now - 6.2 * HOUR }); h1.remapPending = true; h1.gated = true;
    var h2 = gpu('llm-serve-04/gpu5'); h2.xid.push({ code: 31, kind: 'application', text: 'GPU memory page fault (pod restarted)', t: now - 3.1 * HOUR });
    var h3 = gpu('train-02/gpu5'); h3.gated = true; // downtrained link: never canary or control

    var policies = POOLS.map(function (p) {
      var allow = p.goal === 'efficiency' ? ['nvml:{gpu: all}/power_limit'] : p.goal === 'latency' ? ['nvml:{gpu: all}/locked_clocks/graphics'] : p.goal === 'throughput' ? ['nvml:{gpu: all}/power_limit'] : [];
      return { name: p.name, pool: p.name, goal: p.goal, mode: p.mode, approval: p.approval, allow: allow, slo: p.slo, product: p.product, workload: p.workload,
        bound: p.goal === 'efficiency' ? 'throughput loss ≤ 3%' : p.goal === 'latency' ? 'throughput loss ≤ 3%, errors' : p.goal === 'throughput' ? 'p99 step time, errors' : '' };
    });

    // Experiments. slo rows: area energy | throughput | latency; delta in %, ci = 95% bootstrap CI.
    var experiments = [
      { name: 'llm-serve-power-2', pool: 'llm-serve', detector: 'GD4', goal: 'efficiency', phase: 'Canary', verdict: 'running',
        changes: [['nvml:{gpu: all}/power_limit', '630 W', '560 W', 'step 2 of 4 · floor 420 W']],
        hypothesis: 'Memory-bound decode keeps its tokens/s at a lower power limit, so energy per token falls. Step 2: 80% of the default limit.',
        canary: ['llm-serve-03'], control: ['llm-serve-01', 'llm-serve-02', 'llm-serve-04'],
        started: now - 74 * MIN, minDuration: 2 * HOUR, minRequests: 20000,
        live: { canary: [], control: [], tpsC: [], tpsK: [], windows: 0, requests: 41250 } },
      { name: 'llm-serve-power-1', pool: 'llm-serve', detector: 'GD4', goal: 'efficiency', phase: 'Done', verdict: 'improved',
        changes: [['nvml:{gpu: all}/power_limit', '700 W', '630 W', 'step 1 of 4']],
        hypothesis: 'Memory-bound decode keeps its tokens/s at 90% of the default power limit.',
        canary: ['llm-serve-02'], control: ['llm-serve-01', 'llm-serve-03', 'llm-serve-04'],
        started: now - 3.2 * DAY, finished: now - 2.9 * DAY,
        slo: [
          { area: 'energy', metric: 'energy per token', control: '0.412 J', canary: '0.373 J', delta: -9.4, ci: [-11.6, -7.1] },
          { area: 'throughput', metric: 'generated tokens/s per GPU', control: '2 310', canary: '2 289', delta: -0.9, ci: [-2.0, 0.2], bound: 'within the 3% bound' },
          { area: 'latency', metric: 'p99 time to first token', control: '412 ms', canary: '419 ms', delta: 1.7, ci: [-0.8, 4.2], bound: 'guard +10%' }
        ], power: '−58 W average per GPU' },
      { name: 'chat-clocks-0', pool: 'chat', detector: 'GD5', goal: 'latency', phase: 'RolledBack', verdict: 'regressed',
        changes: [['nvml:{gpu: all}/locked_clocks/graphics', 'not locked', '1755 MHz', 'lock too low']],
        hypothesis: 'A fixed graphics clock removes the clock swings behind the wide p99 time to first token.',
        canary: ['chat-02'], control: ['chat-01', 'chat-03'],
        started: now - 5.1 * DAY, finished: now - 5.1 * DAY + 11 * MIN,
        slo: [
          { area: 'throughput', metric: 'generated tokens/s per GPU', control: '1 120', canary: '1 051', delta: -6.2, ci: [-7.9, -4.4], bound: 'guard: loss > 3% for 3 windows' },
          { area: 'latency', metric: 'p99 time to first token', control: '188 ms', canary: '181 ms', delta: -3.7, ci: [-8.1, 0.9] }
        ],
        rollback: 'Throughput loss 6.2% > 3% (maxLossPercent) for 3 consecutive 30 s windows. The agent reset the locked clocks (ResetGpuLockedClocks) on all 4 GPUs of chat-02 in 34 s.' },
      { name: 'chat-clocks-1', pool: 'chat', detector: 'GD5', goal: 'latency', phase: 'Done', verdict: 'improved',
        changes: [['nvml:{gpu: all}/locked_clocks/graphics', 'not locked', '2040 MHz', 'sustained clock under load']],
        hypothesis: 'Locking at the clock the GPUs sustain under load removes the swings without the throughput loss of the lower lock.',
        canary: ['chat-01'], control: ['chat-02', 'chat-03'],
        started: now - 4.6 * DAY, finished: now - 4.4 * DAY,
        slo: [
          { area: 'latency', metric: 'p99 time to first token', control: '191 ms', canary: '167 ms', delta: -12.6, ci: [-16.0, -9.1] },
          { area: 'throughput', metric: 'generated tokens/s per GPU', control: '1 118', canary: '1 106', delta: -1.1, ci: [-2.4, 0.2], bound: 'within the 3% bound' },
          { area: 'energy', metric: 'energy per token', control: '0.231 J', canary: '0.236 J', delta: 2.3, ci: [0.9, 3.8], cost: true }
        ] },
      { name: 'train-powercap-1', pool: 'train', detector: 'GD2', goal: 'throughput', phase: 'Done', verdict: 'improved',
        changes: [['nvml:{gpu: all}/power_limit', '300 W', '400 W', 'back to the default']],
        hypothesis: 'A boot-time unit capped the A100s at 300 W; SwPowerCap was active 61% of busy time. The default limit gives the steps back.',
        canary: ['train-01', 'train-02', 'train-03'], control: ['A/B rounds in time'], abRounds: true,
        started: now - 6.4 * DAY, finished: now - 6.1 * DAY,
        slo: [
          { area: 'throughput', metric: 'samples/s (whole job)', control: '9 870', canary: '11 030', delta: 11.8, ci: [9.0, 14.5] },
          { area: 'latency', metric: 'step time', control: '415 ms', canary: '371 ms', delta: -10.6, ci: [-12.9, -8.2] },
          { area: 'energy', metric: 'energy per sample', control: '0.92 J', canary: '0.97 J', delta: 5.4, ci: [3.1, 7.6], cost: true }
        ],
        note: 'Multi-node all-reduce job: no control group in the same window, so the experiment alternated 400 W and 300 W on all 24 GPUs in 12 A/B rounds of 10 steps, paired by adjacent rounds. The node image still sets 300 W at boot: flagged as lost on the next image change.' },
      { name: 'embed-power-1', pool: 'embed', detector: 'GD4', goal: 'efficiency', phase: 'Evaluating', verdict: 'evaluating',
        changes: [['nvml:{gpu: all}/power_limit', '350 W', '315 W', 'step 1 of 4']],
        hypothesis: 'The embedding batch is memory-bound; 90% of the default limit should keep requests/s.',
        canary: ['embed-01'], control: ['embed-02'],
        started: now - 2.3 * HOUR, finished: null,
        prelim: { area: 'energy', metric: 'energy per request', delta: -4.1, ci: [-7.3, -0.6] },
        note: 'The minimum window has passed; the controller is computing the paired bootstrap. embed-02 reads NVML only (no DCGM profiling), so the energy per request comes from the NVML energy counter.' },
      { name: 'train-thermal-1', pool: 'train', detector: 'GD3', goal: 'throughput', phase: 'AwaitingApproval', verdict: 'pending',
        changes: [['nvml:train-03/gpu6, gpu7/power_limit', '400 W', '360 W', 'opt-in pool: thermal']],
        hypothesis: 'GPUs 6 and 7 of train-03 oscillate in and out of thermal slowdown and set the pace of the job. A slightly lower limit can keep their clocks steady.',
        canary: ['train-03'], control: ['A/B rounds in time'], abRounds: true },
      { name: 'llm-serve-power-3', pool: 'llm-serve', detector: 'GD4', goal: 'efficiency', phase: 'Proposed', verdict: 'pending',
        changes: [['nvml:{gpu: all}/power_limit', '560 W', '490 W', 'step 3 of 4']],
        hypothesis: 'Queued: the next step starts only if llm-serve-power-2 ends improved.',
        canary: ['llm-serve-01'], control: ['llm-serve-02', 'llm-serve-03', 'llm-serve-04'] }
    ];

    // GR1: idle allocations already acted on by their owners, measured before and after.
    var recovered = [
      { what: 'ml-research/jupyter-ml-* moved to MIG 3g.40gb (2 pods on one A100)', gpuHours: 151, product: 'a100p', when: now - 5 * DAY },
      { what: 'batch/embed-backfill time-sliced on embed-02', gpuHours: 64, product: 'l40s', when: now - 2 * DAY }
    ];

    var events = [
      { level: 'warn', text: 'llm-serve-power-2: canary started on llm-serve-03 — power_limit 630 → 560 W on 8 GPUs, read back OK', t: now - 74 * MIN },
      { level: 'ok', text: 'embed-power-1: minimum window passed on embed-01 (2 h, 31 400 requests); computing the verdict', t: now - 9 * MIN },
      { level: 'bad', text: 'notebooks-02/gpu2: XID 48 (hardware, double-bit ECC), row remapping pending — health gate on, excluded from experiments', t: now - 6.2 * HOUR },
      { level: 'warn', text: 'train-03/gpu6: HwThermalSlowdown 9% of busy time, 84 °C — train-thermal-1 waits for approval', t: now - 41 * MIN },
      { level: 'warn', text: 'train-02/gpu5: PCIe link Gen4 x8 of x16 under load, 1 840 replays — recommendation: reseat or replace', t: now - 3.6 * HOUR },
      { level: 'wait', text: 'llm-serve-04/gpu5: XID 31 (application, page fault) — pod restarted, no health gate', t: now - 3.1 * HOUR },
      { level: 'ok', text: 'llm-serve-power-1: improved — energy per token −9.4% [−11.6, −7.1], tokens/s −0.9% within the 3% bound', t: now - 2.9 * DAY }
    ];

    var data = { cluster: 'demo-gpu', products: PRODUCTS, detectors: DETECTORS, pools: POOLS, policies: policies,
      nodes: nodes, gpus: gpus, experiments: experiments, events: events, recovered: recovered,
      r: rng(11), tickCount: 0, history: 90, now: now, start: now };
    for (var k = 0; k < data.history; k++) tick(data, true);
    return data;
  }

  // A slow wave of load, the same for the whole cluster.
  function load(data) { return 1 + 0.12 * Math.sin(data.tickCount / 19) + 0.05 * Math.sin(data.tickCount / 6); }

  function push(arr, v, n) { arr.push(v); if (arr.length > n) arr.shift(); }

  function tick(data, quiet) {
    var r = data.r, L = load(data);
    data.tickCount++;
    data.now += 2000;
    data.gpus.forEach(function (g) {
      var prod = data.products[g.product];
      var busy = g.pod ? 1 : 0;
      if (busy && !g.idle) {
        g.sm = Math.max(3, Math.min(99, g.sm + (r() - 0.5) * 4 + (L - 1) * 3));
        g.power = Math.max(60, Math.min(g.limit, g.power * (0.985 + r() * 0.03) * (0.99 + (L - 1) * 0.08)));
        if (g.power > g.limit * 0.97) g.power = g.limit * (0.93 + r() * 0.04);
      } else if (g.idle) {
        g.sm = Math.max(1, Math.min(14, g.sm + (r() - 0.5) * 2));
        g.power = prod.defaultW * (0.2 + r() * 0.06);
      } else {
        g.power = 50 + r() * 6; g.sm = 0;
      }
      g.temp = Math.max(30, Math.min(g.thermal ? 86 : 79, g.temp + (r() - 0.5) * 0.8));
      var jit = g.clocks ? 0.5 : g.jitter;
      g.clock = (g.clocks || prod.boost * (g.thermal ? 0.8 : 0.9)) * (1 + (r() - 0.5) * jit / 100 * 2);
      // Power-cap throttle share: high only where the limit is low for the work.
      g.throttle = Math.max(0, Math.min(100, (g.power / g.limit > 0.9 && !g.idle ? 9 : 2) + (r() - 0.5) * 3));
      push(g.series.sm, Math.round(g.sm), 40);
      push(g.series.power, Math.round(g.power), 40);
      g.det = detect(g, data);
    });

    // The running canary: energy per token of the canary vs the control nodes, one sample per tick.
    data.experiments.forEach(function (e) {
      if (e.verdict !== 'running') return;
      var base = 0.373 * (1 + (L - 1) * 0.04);
      push(e.live.control, base * (1 + (r() - 0.5) * 0.045), 90);
      push(e.live.canary, base * 0.948 * (1 + (r() - 0.5) * 0.05), 90);
      var tps = 2290;
      push(e.live.tpsK, tps * (1 + (r() - 0.5) * 0.02), 90);
      push(e.live.tpsC, tps * 0.991 * (1 + (r() - 0.5) * 0.02), 90);
      e.live.requests += Math.round(160 + r() * 60);
      if (data.tickCount % 15 === 0) e.live.windows++;
      if (!quiet) newEvent(data, e);
    });
  }

  // Detector levels for one GPU: ok | warn | bad | na (no signal on this node).
  function detect(g, data) {
    var node = null;
    for (var i = 0; i < data.nodes.length; i++) if (data.nodes[i].name === g.node) { node = data.nodes[i]; break; }
    var d = {};
    var prod = data.products[g.product];
    d.GD1 = !node.dcgm ? 'na' : g.idle ? 'warn' : 'ok';
    d.GD2 = g.limit < g.defaultLimit && g.throttle > 20 ? 'warn' : 'ok';
    d.GD3 = g.thermal ? 'warn' : 'ok';
    d.GD4 = !node.dcgm && g.memBound ? 'na' : g.memBound && g.pool === 'embed' ? 'warn' : 'ok';
    d.GD5 = g.jitter > 10 && !g.clocks ? 'warn' : 'ok';
    d.GD6 = g.pcie !== prod.pcie ? 'bad' : 'ok';
    d.GD7 = !node.dcgm ? 'na' : g.starved ? 'warn' : 'ok';
    d.GD8 = g.xid.some(function (x) { return x.kind === 'hardware'; }) || g.remapPending ? 'bad' : g.xid.length ? 'warn' : 'ok';
    d.GD9 = g.oom > 0 && g.memGB / prod.mem > 0.95 ? 'warn' : 'ok';
    return d;
  }

  function newEvent(data, e) {
    var ev = null, r = data.r;
    if (data.tickCount % 15 === 0) {
      var st = stats(e.live.canary, e.live.control), tp = stats(e.live.tpsC, e.live.tpsK);
      ev = { level: 'ok', text: e.name + ': window ' + e.live.windows + ' passed — energy per token ' + fmtPct(st.delta) + ', tokens/s ' + fmtPct(tp.delta) + ' (bound −3%)' };
    } else if (data.tickCount % 7 === 0) {
      var g = data.gpus.filter(function (x) { return x.thermal; })[Math.floor(r() * 2)];
      ev = { level: 'warn', text: g.id + ': thermal slowdown at ' + Math.round(g.temp) + ' °C, SM clock ' + Math.round(g.clock) + ' MHz' };
    } else if (data.tickCount % 11 === 0) {
      var n = data.gpus.filter(function (x) { return x.idle; });
      var x = n[Math.floor(r() * n.length)];
      ev = { level: 'wait', text: x.id + ': ' + x.pod + ' at ' + Math.round(x.sm) + '% SM active for another hour (GD1)' };
    }
    if (ev) { ev.t = data.now; ev.fresh = true; data.events.unshift(ev); if (data.events.length > 40) data.events.pop(); }
  }

  // Median of the canary against the median of the control, with a bootstrap 95% CI of the difference in %.
  function stats(c, k) {
    function med(a) { var s = a.slice().sort(function (x, y) { return x - y; }); return s.length ? s[Math.floor(s.length / 2)] : 0; }
    var mc = med(c), mk = med(k);
    var delta = mk ? (mc - mk) / mk * 100 : 0;
    var r = rng(c.length * 131 + Math.round(mc * 1000)), ds = [];
    for (var b = 0; b < 200; b++) {
      var sc = [], sk = [];
      for (var i = 0; i < c.length; i++) { sc.push(c[Math.floor(r() * c.length)]); sk.push(k[Math.floor(r() * k.length)]); }
      var a = med(sc), z = med(sk);
      ds.push(z ? (a - z) / z * 100 : 0);
    }
    ds.sort(function (x, y) { return x - y; });
    return { canary: mc, control: mk, delta: delta, ci: [ds[5], ds[194]] };
  }

  function fmtPct(v) { return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1) + '%'; }

  // GPU-hours a GD1 allocation wastes in a week: allocated all week, (1 - SM active) of it unused.
  function idleHours(g) { return g.idle ? round1(168 * (1 - g.idle.sm / 100)) : 0; }

  global.SktGpuDemoData = { build: build, tick: tick, stats: stats, fmtPct: fmtPct, idleHours: idleHours, MIN: MIN, HOUR: HOUR, DAY: DAY };
})(window);
