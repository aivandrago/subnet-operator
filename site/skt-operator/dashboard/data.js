/* Demo data for the SKT Operator dashboard (System Kernel Tuning): a fictional cluster of 24 nodes
   in four node pools, made up but shaped like the objects of skt.hypersurgery.dev/v1alpha1
   (TuningPolicy, TuningExperiment, NodeTuningState). Detector names, sysctl keys, phases and
   verdicts follow the specification, so the demo shows what the operator is meant to write and
   measure, not more. Nothing here is released yet.

   build() returns the picture; tick(data) moves it on by one live step (2 s): kernel counters
   drift with the traffic, the running canary experiment collects samples, and events arrive. */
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

  var DETECTORS = [
    { id: 'listen-queue', short: 'LQ', name: 'Listen queue', counter: 'TcpExtListenOverflows', unit: '/s', scope: 'pod',
      keys: ['net.core.somaxconn', 'net.ipv4.tcp_max_syn_backlog'] },
    { id: 'conntrack', short: 'CT', name: 'Conntrack', counter: 'conntrack drop + insert_failed', unit: '/s', scope: 'node',
      keys: ['net.netfilter.nf_conntrack_max', 'nf_conntrack hashsize'] },
    { id: 'softnet', short: 'SN', name: 'Softnet backlog', counter: 'softnet_stat dropped + time_squeeze', unit: '/s', scope: 'node',
      keys: ['net.core.netdev_max_backlog', 'net.core.netdev_budget'] },
    { id: 'ephemeral-ports', short: 'EP', name: 'Ephemeral ports', counter: 'connect() EADDRNOTAVAIL', unit: '/s', scope: 'pod',
      keys: ['net.ipv4.ip_local_port_range', 'net.ipv4.tcp_tw_reuse'] },
    { id: 'socket-memory', short: 'SM', name: 'Socket memory', counter: 'TCPMemoryPressures + RcvPruned', unit: '/s', scope: 'node',
      keys: ['net.ipv4.tcp_mem', 'net.ipv4.tcp_rmem', 'net.core.rmem_max'] },
    { id: 'retransmits', short: 'RT', name: 'Retransmits', counter: 'TCPRetransSegs / OutSegs', unit: '%', scope: 'pod',
      keys: ['net.ipv4.tcp_congestion_control', 'net.core.default_qdisc'] },
    // v2: memory, files, hugepages, NUMA (spec v0.2, D8–D14). All node scope.
    { id: 'writeback', short: 'WB', name: 'Writeback stalls', counter: 'PSI io full', unit: '%', agg: 'max', scope: 'node', release: 2,
      keys: ['vm.dirty_background_bytes', 'vm.dirty_bytes'] },
    { id: 'atomic-alloc', short: 'AA', name: 'Atomic allocation', counter: 'page allocation failure', unit: '/s', scope: 'node', release: 2,
      keys: ['vm.min_free_kbytes'] },
    { id: 'inotify', short: 'IN', name: 'inotify watches', counter: 'inotify_add_watch ENOSPC', unit: '/s', scope: 'node', release: 2,
      keys: ['fs.inotify.max_user_watches', 'fs.inotify.max_user_instances'] },
    { id: 'map-count', short: 'MC', name: 'Memory maps', counter: 'mmap ENOMEM at max_map_count', unit: '/s', scope: 'node', release: 2,
      keys: ['vm.max_map_count'] },
    { id: 'pids-files', short: 'PF', name: 'PIDs and files', counter: 'fork EAGAIN + EMFILE', unit: '/s', scope: 'node', release: 2,
      keys: ['kernel.pid_max', 'fs.file-max'] },
    { id: 'thp', short: 'TH', name: 'THP compaction', counter: 'compact_stall', unit: '/s', scope: 'node', release: 2,
      keys: ['transparent_hugepage/enabled', 'transparent_hugepage/defrag'] },
    { id: 'numa', short: 'NU', name: 'NUMA balancing', counter: 'numa_pages_migrated', unit: '/s', scope: 'node', release: 2,
      keys: ['kernel.numa_balancing', 'vm.zone_reclaim_mode'] },
    // v3: NIC, interrupts, block devices (spec v0.2, D15–D19). Ring and channel changes reset the link: maintenance window only.
    { id: 'nic-rings', short: 'NR', name: 'NIC ring drops', counter: 'ethtool rx_queue_*_drops', unit: '/s', scope: 'node', release: 3,
      keys: ['ethtool rings rx', 'ethtool channels'] },
    { id: 'irq-balance', short: 'IQ', name: 'IRQ balance', counter: 'NET_RX softirq on one CPU', unit: '/s', scope: 'node', release: 3,
      keys: ['irq smp_affinity', 'rps_cpus', 'rps_sock_flow_entries'] },
    { id: 'coalescing', short: 'CO', name: 'Interrupt coalescing', counter: 'interrupts per packet', unit: '/s', scope: 'node', release: 3,
      keys: ['ethtool coalesce rx-usecs', 'adaptive-rx'] },
    { id: 'block-queue', short: 'BQ', name: 'Block queue', counter: 'requests waiting at nr_requests', unit: '/s', scope: 'node', release: 3,
      keys: ['queue/scheduler', 'queue/nr_requests', 'queue/read_ahead_kb'] },
    { id: 'busy-poll', short: 'BP', name: 'Busy poll', counter: 'wakeup latency on latency pods', unit: '/s', scope: 'pod', release: 3,
      keys: ['net.core.busy_poll', 'net.core.busy_read'] }
  ];
  // Which resource a detector's symptom costs: the gauges at the top group gains by it.
  var AREA = { 'listen-queue': 'net', conntrack: 'net', softnet: 'cpu', 'ephemeral-ports': 'net', 'socket-memory': 'vm',
    retransmits: 'net', writeback: 'io', 'atomic-alloc': 'vm', inotify: 'fs', 'map-count': 'vm', 'pids-files': 'fs',
    thp: 'vm', numa: 'vm', 'nic-rings': 'nic', 'irq-balance': 'cpu', coalescing: 'cpu', 'block-queue': 'io', 'busy-poll': 'net' };
  DETECTORS.forEach(function (d) { d.release = d.release || 1; d.agg = d.agg || 'avg'; d.area = AREA[d.id]; });

  // Base symptom level per pool and detector (rate per second, or % for retransmits).
  // Retransmits below 0.5% count as healthy; everything else is a symptom when above 0.
  var POOLS = [
    { name: 'api', count: 8, instance: 'm7i.2xlarge', mode: 'canary',
      base: { 'listen-queue': 118, conntrack: 0, softnet: 0, 'ephemeral-ports': 0, 'socket-memory': 0, retransmits: 0.21 } },
    { name: 'ingress', count: 4, instance: 'c7i.4xlarge', mode: 'rollout',
      base: { 'listen-queue': 0, conntrack: 0, softnet: 0, 'ephemeral-ports': 0, 'socket-memory': 0, retransmits: 0.12 } },
    { name: 'batch', count: 6, instance: 'm7i.4xlarge', mode: 'canary',
      base: { 'listen-queue': 0, conntrack: 0, softnet: 0, 'ephemeral-ports': 7.5, 'socket-memory': 0, retransmits: 0.18 },
      // v3: block-queue waits on the scratch disks were fixed by batch-blockq-1 (rolled out to the pool).
    },
    { name: 'data', count: 6, instance: 'r7i.2xlarge', mode: 'observe',
      base: { 'listen-queue': 0, conntrack: 0, softnet: 0, 'ephemeral-ports': 0, 'socket-memory': 1.4, retransmits: 1.9,
              writeback: 2.6, thp: 16, 'map-count': 1.1, 'nic-rings': 3.4, 'irq-balance': 24 },
      // Writeback on the two nodes with the log-heavy replicas, THP on the Redis nodes, mmap on the OpenSearch node.
      // v3: ring drops at the OpenSearch node during reshards, all NET_RX on CPU 0 of data-1a-04.
      only: { writeback: [1, 4], thp: [2, 5], 'map-count': [3], 'nic-rings': [3], 'irq-balance': [4] } }
  ];
  var ZONES = ['1a', '1b', '1c'];

  var POLICIES = [
    { name: 'api', pool: 'api', mode: 'canary', approval: 'manual',
      allow: ['net.core.somaxconn', 'net.ipv4.tcp_max_syn_backlog', 'net.core.netdev_budget'],
      slo: 'p99 http_server_duration_seconds{pool="api"}', podSelector: 'tier=frontend' },
    { name: 'ingress', pool: 'ingress', mode: 'rollout', approval: 'auto',
      allow: ['net.netfilter.nf_conntrack_max', 'net.core.netdev_max_backlog', 'net.core.netdev_budget', 'fs.inotify.max_user_watches', 'vm.min_free_kbytes', 'rps_cpus', 'rps_sock_flow_entries'],
      slo: 'p99 nginx_ingress_controller_request_duration_seconds', podSelector: null },
    { name: 'batch', pool: 'batch', mode: 'canary', approval: 'manual', allow: ['queue/nr_requests', 'queue/read_ahead_kb', 'net.ipv4.ip_local_port_range'],
      slo: 'eBPF connect latency (no app metrics mapped)', podSelector: null },
    { name: 'data', pool: 'data', mode: 'observe', approval: 'manual',
      allow: ['net.ipv4.tcp_congestion_control', 'net.core.default_qdisc', 'vm.dirty_background_bytes', 'vm.dirty_bytes', 'transparent_hugepage/enabled', 'vm.max_map_count'],
      slo: 'p99 grpc_server_handling_seconds{pool="data"}', podSelector: 'app=replicator' }
  ];

  function hex(seed, n) {
    var out = '';
    for (var k = 0; out.length < n; k++) {
      var h = 2166136261 ^ k;
      for (var i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
      out += ('0000000' + h.toString(16)).slice(-8);
    }
    return out.slice(0, n);
  }

  function round(v, unit) { return unit === '%' ? Math.round(v * 100) / 100 : Math.round(v * 10) / 10; }

  function build() {
    var now = Date.now();
    var r = rng(20261204);
    var nodes = [];
    POOLS.forEach(function (p, pi) {
      for (var i = 1; i <= p.count; i++) {
        var zone = ZONES[(i - 1) % 3];
        var name = p.name + '-' + zone + '-' + (i < 10 ? '0' : '') + i;
        var oldKernel = p.name === 'batch' && i === 6;
        var sym = {};
        DETECTORS.forEach(function (d) {
          var b = p.base[d.id];
          var share = b ? b * (0.45 + r() * 1.1) : 0;   // some nodes carry more of the pool's load
          if (d.id === 'ephemeral-ports' && i > 3) share = 0;  // only the nodes running the nightly jobs
          if (p.only && p.only[d.id] && p.only[d.id].indexOf(i) < 0) share = 0;
          sym[d.id] = { value: 0, base: share, series: [] };
        });
        nodes.push({
          name: name, pool: p.name, zone: 'eu-central-' + zone, instance: p.instance,
          ip: '10.20.' + (8 + pi * 8 + ((i - 1) % 3)) + '.' + (20 + i * 7),
          kernel: oldKernel ? '5.4.286-200.380.amzn2' : '6.1.119-129.201.amzn2023',
          btf: !oldKernel, mode: p.mode, symptoms: sym, applied: [], role: null,
          snapshot: hex(name, 12), age: (20 + Math.floor(r() * 70)) * DAY
        });
      }
    });

    function node(name) { for (var i = 0; i < nodes.length; i++) if (nodes[i].name === name) return nodes[i]; return null; }

    // Ingress pool: the conntrack fix went out to all four nodes; the drops are gone.
    nodes.filter(function (n) { return n.pool === 'ingress'; }).forEach(function (n) {
      n.applied.push({ key: 'net.netfilter.nf_conntrack_max', scope: 'node', from: '262144', to: '524288', experiment: 'ingress-conntrack-1' });
      n.applied.push({ key: 'nf_conntrack hashsize', scope: 'node', from: '65536', to: '131072', experiment: 'ingress-conntrack-1' });
      n.applied.push({ key: 'fs.inotify.max_user_watches', scope: 'node', from: '8192', to: '65536', experiment: 'ingress-inotify-1' });
      n.applied.push({ key: 'vm.min_free_kbytes', scope: 'node', from: '67584', to: '262144', experiment: 'ingress-minfree-1' });
      n.applied.push({ key: 'rps_cpus', scope: 'node · ens5 rx-0..1', from: '0', to: 'ffff', experiment: 'ingress-rps-1' });
      n.applied.push({ key: 'rps_sock_flow_entries', scope: 'node', from: '0', to: '32768', experiment: 'ingress-rps-1' });
    });
    // Batch pool: the block-queue change went out to the two nodes with scratch disks.
    ['batch-1b-05', 'batch-1c-06'].forEach(function (name) {
      var n = node(name);
      n.applied.push({ key: 'queue/nr_requests', scope: 'node · nvme1n1', from: '64', to: '256', experiment: 'batch-blockq-1' });
      n.applied.push({ key: 'queue/read_ahead_kb', scope: 'node · nvme1n1', from: '128', to: '1024', experiment: 'batch-blockq-1' });
    });
    // API pool: one canary node runs the listen-queue change for the frontend pods.
    var canary = node('api-1c-03');
    canary.role = 'canary';
    canary.applied.push({ key: 'net.core.somaxconn', scope: 'pod · tier=frontend', from: '4096', to: '8192', experiment: 'api-listen-queue-1' });
    canary.applied.push({ key: 'net.ipv4.tcp_max_syn_backlog', scope: 'pod · tier=frontend', from: '4096', to: '8192', experiment: 'api-listen-queue-1' });
    canary.symptoms['listen-queue'].base = 0;
    ['api-1a-01', 'api-1b-02', 'api-1a-04', 'api-1b-05'].forEach(function (n) { node(n).role = 'control'; });

    var experiments = [
      { name: 'api-listen-queue-1', pool: 'api', detector: 'listen-queue', phase: 'Canary',
        hypothesis: 'ListenOverflows ≈ 120/s on frontend pods: the 4096 backlog is full at traffic peaks. Raise somaxconn and tcp_max_syn_backlog 4096 → 8192.',
        changes: [['net.core.somaxconn', '4096', '8192', 'pod'], ['net.ipv4.tcp_max_syn_backlog', '4096', '8192', 'pod']],
        canary: ['api-1c-03'], control: ['api-1a-01', 'api-1b-02', 'api-1a-04', 'api-1b-05'],
        started: now - 38 * MIN, minDuration: 60 * MIN, minRequests: 10000,
        live: { canary: [], control: [], requests: 412380, windows: 76 },
        verdict: 'running' },
      { name: 'ingress-conntrack-1', pool: 'ingress', detector: 'conntrack', phase: 'Done',
        hypothesis: 'Conntrack table 97% full at peaks, 340 drops/s. Raise nf_conntrack_max 262144 → 524288 (≈ 150 MiB, 0.5% of RAM).',
        changes: [['net.netfilter.nf_conntrack_max', '262144', '524288', 'node'], ['nf_conntrack hashsize', '65536', '131072', 'node']],
        canary: ['ingress-1a-01'], control: ['ingress-1b-02', 'ingress-1c-03', 'ingress-1a-04'],
        started: now - 6 * DAY - 4 * HOUR, finished: now - 5 * DAY,
        symptom: { metric: 'conntrack drops/s', before: '340', after: '0' },
        slo: [{ metric: 'p99 latency', area: 'net', control: '61.8 ms', canary: '48.6 ms', delta: -21.4, ci: [-25.1, -17.9] },
              { metric: 'CPU per 1k requests', area: 'cpu', control: '0.91 s', canary: '0.88 s', delta: -3.3, ci: [-5.8, -0.6] },
              { metric: 'error rate', control: '0.41%', canary: '0.06%', delta: -0.35, ci: [-0.44, -0.27], pp: true }],
        verdict: 'improved' },
      { name: 'ingress-inotify-1', pool: 'ingress', detector: 'inotify', phase: 'Done',
        hypothesis: 'inotify_add_watch fails with ENOSPC ≈ 3/s: the ingress controller and the log shipper watch thousands of files and the 8192 limit is full, so config changes are picked up by polling. Raise fs.inotify.max_user_watches 8192 → 65536 (≈ 64 MiB at most).',
        changes: [['fs.inotify.max_user_watches', '8192', '65536', 'node']],
        canary: ['ingress-1b-02'], control: ['ingress-1a-01', 'ingress-1c-03', 'ingress-1a-04'],
        started: now - 3 * DAY - 2 * HOUR, finished: now - 2 * DAY - 22 * HOUR,
        symptom: { metric: 'inotify ENOSPC/s', before: '3.1', after: '0' },
        slo: [{ metric: 'config apply delay p99', area: 'fs', control: '38.0 s', canary: '4.2 s', delta: -88.9, ci: [-91.5, -85.0] },
              { metric: 'p99 latency', control: '48.9 ms', canary: '48.6 ms', delta: -0.6, ci: [-2.4, 1.3] }],
        verdict: 'improved' },
      { name: 'ingress-minfree-1', pool: 'ingress', detector: 'atomic-alloc', phase: 'Done',
        hypothesis: 'page allocation failure ≈ 1.2/s on ingress-1b-02 at traffic bursts: GFP_ATOMIC allocations in the NIC receive path find the free pages under the low watermark. Raise vm.min_free_kbytes 67584 → 262144 (256 MiB of 32 GiB, 0.8%).',
        changes: [['vm.min_free_kbytes', '67584', '262144', 'node']],
        canary: ['ingress-1b-02'], control: ['ingress-1a-01', 'ingress-1c-03', 'ingress-1a-04'],
        started: now - 2 * DAY - 6 * HOUR, finished: now - 2 * DAY - 2 * HOUR,
        symptom: { metric: 'page allocation failures/s', before: '1.2', after: '0' },
        slo: [{ metric: 'memory stall (PSI memory some)', area: 'vm', control: '2.41%', canary: '1.36%', delta: -43.6, ci: [-51.2, -35.8] },
              { metric: 'p99 latency', control: '48.6 ms', canary: '47.9 ms', delta: -1.4, ci: [-3.3, 0.6] }],
        verdict: 'improved' },
      { name: 'ingress-rps-1', pool: 'ingress', detector: 'irq-balance', phase: 'Done',
        hypothesis: 'ENA on c7i.4xlarge gives 2 queues for 16 vCPUs: NET_RX runs on CPUs 0 and 1 only, 78% busy at peaks. Spread receive work with RPS over all CPUs and steer flows to the consuming CPU with RFS.',
        changes: [['rps_cpus', '0', 'ffff', 'node'], ['rps_sock_flow_entries', '0', '32768', 'node']],
        canary: ['ingress-1c-03'], control: ['ingress-1a-01', 'ingress-1b-02', 'ingress-1a-04'],
        started: now - 1 * DAY - 9 * HOUR, finished: now - 1 * DAY - 5 * HOUR,
        symptom: { metric: 'NET_RX share on the busiest CPU', before: '78%', after: '19%' },
        slo: [{ metric: 'softirq time on the busiest CPU', area: 'nic', control: '780 ms/s', canary: '312 ms/s', delta: -60.0, ci: [-64.8, -54.9] },
              { metric: 'p99 latency', control: '48.2 ms', canary: '45.1 ms', delta: -6.4, ci: [-8.9, -3.8] }],
        verdict: 'improved' },
      { name: 'batch-blockq-1', pool: 'batch', detector: 'block-queue', phase: 'Done',
        hypothesis: '9 requests/s wait at nr_requests 64 on the scratch NVMe during the nightly sort, and sequential reads use 128 KiB read-ahead. Raise nr_requests 64 → 256 and read_ahead_kb 128 → 1024 on nvme1n1.',
        changes: [['queue/nr_requests', '64', '256', 'node'], ['queue/read_ahead_kb', '128', '1024', 'node']],
        canary: ['batch-1b-05'], control: ['batch-1c-06'],
        started: now - 1 * DAY - 20 * HOUR, finished: now - 1 * DAY - 14 * HOUR,
        symptom: { metric: 'requests waiting at nr_requests/s', before: '9', after: '0' },
        slo: [{ metric: 'nightly sort duration', area: 'io', control: '41 min', canary: '33 min', delta: -19.5, ci: [-25.6, -13.2] }],
        verdict: 'improved' },
      { name: 'api-softnet-0', pool: 'api', detector: 'softnet', phase: 'RolledBack',
        hypothesis: 'time_squeeze 40/s on api-1b-02. Raise netdev_budget 300 → 600.',
        changes: [['net.core.netdev_budget', '300', '600', 'node']],
        canary: ['api-1b-02'], control: ['api-1a-01', 'api-1c-03'],
        started: now - 2 * DAY - 6 * HOUR, finished: now - 2 * DAY - 5 * HOUR - 41 * MIN,
        symptom: { metric: 'softnet time_squeeze/s', before: '40', after: '2' },
        slo: [{ metric: 'p99 latency', control: '47.2 ms', canary: '47.9 ms', delta: 1.5, ci: [-1.2, 4.1] },
              { metric: 'CPU per 1k requests', control: '0.62 s', canary: '0.67 s', delta: 7.9, ci: [5.2, 10.8] }],
        rollback: 'CPU per 1k requests +7.9% for 3 windows in a row (guard +5%). Snapshot restored in 21 s.',
        verdict: 'regressed' },
      { name: 'data-bbr-1', pool: 'data', detector: 'retransmits', phase: 'AwaitingApproval',
        hypothesis: 'Retransmits 1.9% on replica streams with RTT 84 ms (cross-region). Switch cubic → bbr with the fq qdisc for app=replicator pods.',
        changes: [['net.ipv4.tcp_congestion_control', 'cubic', 'bbr', 'pod'], ['net.core.default_qdisc', 'pfifo_fast', 'fq', 'node']],
        canary: ['data-1a-01'], control: ['data-1b-02', 'data-1c-03'], started: null,
        verdict: 'proposed' },
      { name: 'data-rings-1', pool: 'data', detector: 'nic-rings', phase: 'WaitingForWindow',
        hypothesis: 'rx_queue drops ≈ 3/s on the OpenSearch node during shard moves: the 1024-slot rx rings overflow in bursts. Raise the ENA rx ring 1024 → 4096. A ring change resets the link, so it waits for the maintenance window and drains the node first.',
        changes: [['ethtool rings rx (ens5)', '1024', '4096', 'node']],
        canary: ['data-1c-03'], control: ['data-1a-01', 'data-1b-02'], started: null,
        window: 'Sun 02:00–04:00 UTC · drain first',
        verdict: 'proposed' },
      { name: 'batch-ports-1', pool: 'batch', detector: 'ephemeral-ports', phase: 'Inconclusive',
        hypothesis: 'EADDRNOTAVAIL bursts during nightly jobs. Widen ip_local_port_range 32768–60999 → 10240–65535 and set tcp_tw_reuse=1.',
        changes: [['net.ipv4.ip_local_port_range', '32768 60999', '10240 65535', 'pod'], ['net.ipv4.tcp_tw_reuse', '2', '1', 'pod']],
        canary: ['batch-1a-01'], control: ['batch-1b-02'],
        started: now - 4 * DAY, finished: now - 3 * DAY - 20 * HOUR,
        symptom: { metric: 'EADDRNOTAVAIL/s', before: '7.5', after: '0' },
        slo: [{ metric: 'job connect latency (eBPF)', control: '3.1 ms', canary: '2.9 ms', delta: -6.5, ci: [-14.2, 2.0] }],
        note: '3 140 connections in the window; 10 000 needed. The change was reverted and the recommendation kept.',
        verdict: 'inconclusive' }
    ];

    var events = [
      { t: now - 37 * MIN, level: 'ok', text: 'api-1c-03: snapshot stored; somaxconn 8192 verified in 14 frontend pod netns' },
      { t: now - 38 * MIN, level: 'info', text: 'api-listen-queue-1: canary started on api-1c-03 (approved by platform-team)' },
      { t: now - 2 * HOUR - 12 * MIN, level: 'warn', text: 'data-1a-01: retransmits 2.3% on replica streams, RTT 84 ms' },
      { t: now - 3 * HOUR, level: 'info', text: 'data-bbr-1 proposed: waiting for approval (approval: manual)' },
      { t: now - 2 * DAY - 5 * HOUR - 41 * MIN, level: 'bad', text: 'api-softnet-0 rolled back: CPU per 1k requests +7.9% for 3 windows' },
      { t: now - 5 * DAY, level: 'ok', text: 'ingress-conntrack-1 done: improved, p99 −21.4% [−25.1%, −17.9%]' },
      { t: now - 54 * MIN, level: 'warn', text: 'data-1a-01: PSI io full 3.1%, 9.8 GiB dirty of 64 GiB RAM, writers throttled; recommend vm.dirty_background_bytes 256 MiB' },
      { t: now - 71 * MIN, level: 'warn', text: 'data-1b-02: compact_stall 18/s with THP enabled=always; Redis p99 spikes line up; recommend madvise' },
      { t: now - 4 * HOUR, level: 'warn', text: 'data-1c-03: mmap ENOMEM in opensearch-0, map_count 65530 of 65530; recommend vm.max_map_count 262144' },
      { t: now - 2 * DAY - 22 * HOUR, level: 'ok', text: 'ingress-inotify-1 done: improved, config apply delay p99 −88.9% [−91.5%, −85.0%]' },
      { t: now - 26 * MIN, level: 'warn', text: 'data-1a-04: NET_RX softirq 92% on CPU 0, other CPUs < 10%; irqbalance runs with ens5 banned; recommend RPS over CPUs 0–7' },
      { t: now - 2 * HOUR, level: 'info', text: 'data-rings-1 approved: waits for the window Sun 02:00–04:00 UTC (ring change resets the link, node drained first)' },
      { t: now - 1 * DAY - 5 * HOUR, level: 'ok', text: 'ingress-rps-1 done: improved, softirq on the busiest CPU −60.0% [−64.8%, −54.9%], p99 −6.4%' },
      { t: now - 1 * DAY - 14 * HOUR, level: 'ok', text: 'batch-blockq-1 done: improved, nightly sort −19.5% [−25.6%, −13.2%]; rolled out to batch-1b-05, batch-1c-06' },
      { t: now - 2 * DAY - 2 * HOUR, level: 'ok', text: 'ingress-minfree-1 done: improved, PSI memory some −43.6% [−51.2%, −35.8%]' }
    ].sort(function (a, b) { return b.t - a.t; });

    var data = { now: now, cluster: 'prod-euc1', nodes: nodes, pools: POOLS, policies: POLICIES, detectors: DETECTORS,
      experiments: experiments, events: events, r: rng(7), tickCount: 0, history: 90 };

    // Pre-fill the charts with the last 3 minutes, so the page opens on lines, not on dots.
    for (var k = 0; k < data.history; k++) tick(data, true);
    return data;
  }

  // Traffic shape: a slow wave, so peaks and valleys move through the charts.
  function load(data) { return 1 + 0.35 * Math.sin(data.tickCount / 23) + 0.15 * Math.sin(data.tickCount / 7); }

  function tick(data, quiet) {
    var r = data.r;
    data.tickCount++;
    if (!quiet) data.now += 2000;
    var L = load(data);
    data.nodes.forEach(function (n) {
      data.detectors.forEach(function (d) {
        var s = n.symptoms[d.id], v = 0;
        if (s.base > 0) {
          v = s.base * L * (0.75 + r() * 0.5);
          if (d.unit !== '%') v = Math.max(0, v - s.base * 0.35);   // overflows start only at peaks
        } else if (d.unit === '%') {
          v = 0.04 + r() * 0.05;                                      // healthy retransmit noise
        }
        s.value = round(v, d.unit);
        s.series.push(s.value);
        if (s.series.length > data.history) s.series.shift();
      });
    });

    // The running experiment: p99 of the canary vs the control group, one sample per tick.
    // The control suffers at peaks (overflows → SYN retries); the canary does not.
    var e = data.experiments[0];
    var ctl = 46 + 8 * (L - 1) + (r() - 0.5) * 4 + (L > 1.2 ? 30 * (L - 1.2) : 0);
    var can = 40.5 + 6 * (L - 1) + (r() - 0.5) * 3.4;
    e.live.control.push(Math.round(ctl * 10) / 10);
    e.live.canary.push(Math.round(can * 10) / 10);
    if (e.live.control.length > data.history) { e.live.control.shift(); e.live.canary.shift(); }
    if (!quiet) {
      e.live.requests += Math.round(1900 + r() * 600);
      if (data.tickCount % 15 === 0) e.live.windows++;
      newEvent(data, e);
    }
    return data;
  }

  function newEvent(data, e) {
    var r = data.r, ev = null;
    if (data.tickCount % 15 === 0) {
      ev = { level: 'ok', text: 'api-listen-queue-1: window ' + e.live.windows + ' passed — canary p99 ' + fmtPct(stats(e).delta) + ' vs control (guard +10%)' };
    } else if (r() < 0.14) {
      var hot = data.nodes.filter(function (n) { return n.symptoms['listen-queue'].value > 90; });
      if (hot.length) {
        var n = hot[Math.floor(r() * hot.length)];
        ev = { level: 'warn', text: n.name + ': ListenOverflows ' + Math.round(n.symptoms['listen-queue'].value) + '/s in pod frontend-' + hex(n.name + data.tickCount, 5) + ' (backlog 4096)' };
      }
    } else if (r() < 0.05) {
      var dn = data.nodes.filter(function (x) { return x.name === 'data-1a-01'; })[0];
      ev = { level: 'info', text: 'data-1a-01: retransmits ' + dn.symptoms.retransmits.value.toFixed(2) + '% — data-bbr-1 still waits for approval' };
    }
    if (ev) {
      ev.t = data.now; ev.fresh = true;
      data.events.unshift(ev);
      if (data.events.length > 40) data.events.pop();
    }
  }

  // The canary's median p99 against the control's, with a bootstrap 95% CI of the difference.
  function stats(e) {
    var c = e.live.canary, k = e.live.control;
    function med(a) { var s = a.slice().sort(function (x, y) { return x - y; }); return s.length ? s[Math.floor(s.length / 2)] : 0; }
    var mc = med(c), mk = med(k);
    var delta = mk ? (mc - mk) / mk * 100 : 0;
    var r = rng(c.length * 131 + Math.round(mc * 10)), ds = [];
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

  global.SktDemoData = { build: build, tick: tick, stats: stats, fmtPct: fmtPct };
})(window);
