"use strict";

// These are display relationships between records in the unlocked edition.
// Each index is zero-based. An edition signature covers ordered labels only,
// so corrected measurements, status changes, and prose updates remain live.
const ModelFramework = (() => {
  // The four weather proposals and Ratings all compare a baseline with a
  // candidate on held-out data. Only bind relationships to the reviewed labels.
  const development=(stamps,targets,focus)=>({
    stamps, upstream:[[],[0],[1],[0,2]], inputs:[[0],[0,1],[0,1],[0,2]],
    targets, focus, checkAt:3
  });
  const plans = {
    heat: development([0x25b4c483,0x5f37311d,0x881687ef], [[],[1,2],[1,2],[0]], [1,2]),
    precipitation: development([0x7fdfadae,0xacdc1f44,0x3c42c600], [[1],[1],[1,2],[0]], [1,2]),
    fire_weather: development([0x078afa7e,0x400a8650,0x4e94a3e1], [[],[1],[2,3],[0]], [2,3]),
    drought: development([0x13698184,0x0c1dbaf8,0x79dfcd61], [[],[1,2],[3],[0]], [1,3]),
    ratings_development: development([0x0c1c6b1a,0x6ec1667b,0xa2a3f882], [[0,1,2,3,4,5],[0,1],[0,1],[0,1]], [0,1]),

    wildfire: {
      stamps: [0x95187a80, 0xc33db29a, 0x7ffae857],
      upstream: [[], [], [0, 1], [2], [3], [2]],
      inputs: [[0, 1], [2, 3, 4, 8], [0, 1, 3], [5], [6, 7], [9]],
      targets: [[9], [9, 10, 11], [5, 7, 9, 21], [0, 1, 2, 3, 4, 6, 8, 11, 12, 13, 14, 15, 16], [20], [17, 18, 19]],
      focus: [0, 8], fuelsAt: 0, checkAt: 4
    },
    flood: {
      stamps: [0x3adf2bf7, 0x93f30599, 0x03b19929],
      upstream: [[], [], [0, 1], [2], [3]],
      inputs: [[0, 1, 2, 3, 8], [6, 7, 8], [0, 8], [], [4, 5]],
      targets: [[6, 13], [7, 8, 9, 10], [2, 5, 19], [0, 1, 3, 4, 11, 12, 14, 15, 16, 17], [18]],
      focus: [0, 8], checkAt: 4
    },
    hurricane: {
      stamps: [0x2dabfdbe, 0xa1951ce2, 0xa1897d25],
      upstream: [[], [0], [1], [2], [1, 2]],
      inputs: [[5, 6], [0, 1, 2], [2, 3, 4], [], [0, 7]],
      targets: [[9, 10], [7, 8], [2, 3, 4, 5, 6, 13], [0, 1, 9, 11, 12, 14], [15]],
      focus: [0, 6], checkAt: 4
    },
    wind: {
      stamps: [0x4dff228e, 0xc764657f, 0xadc6686d],
      upstream: [[], [0], [], [1, 2], [3]],
      inputs: [[0, 1, 2], [0, 1, 2], [4], [0, 1, 3], [3, 5]],
      targets: [[1], [0, 6], [3], [2, 4, 7, 8], [5, 6, 7, 8, 9]],
      focus: [0, 4], checkAt: 4
    },
    hail: {
      stamps: [0x65e38c44, 0x3ac498ca, 0xb28595bb],
      upstream: [[], [], [0], [1, 2], [3]],
      inputs: [[0, 1, 4], [2, 5, 7], [0, 5], [], [3, 4, 6]],
      targets: [[0], [3, 10], [0, 4], [1, 2, 3, 4], [4, 5]],
      focus: [0, 2], checkAt: 4
    },
    cvar: {
      stamps: [0x6b7db1a6, 0xc5e2adf1, 0xce4d9db2],
      upstream: [[], [0], [1], [0, 2], [1, 3]],
      inputs: [[0, 1, 2, 3, 6], [0, 1, 2, 4], [3], [3, 6], [4, 5, 7]],
      targets: [[5], [5, 8, 9, 10], [4], [0, 1, 2, 3, 4, 6, 7, 11], [2, 8, 9, 10]],
      focus: [0, 2], checkAt: 4
    }
  };

  function labelStamp(rows) {
    let hash = 2166136261;
    for (const char of rows.map(row => row.name).join("\u001f")) {
      hash = Math.imul(hash ^ char.codePointAt(0), 16777619);
    }
    return hash >>> 0;
  }

  function framework(project) {
    const guide = project.modelGuide || {};
    const steps = guide.steps || [], inputs = guide.inputs || [];
    const targets = project.modelScope?.items || [], plan = plans[project.id];
    const matched = plan && labelStamp(steps) === plan.stamps[0];
    const linkedInputs = matched && labelStamp(inputs) === plan.stamps[1];
    const linkedTargets = matched && labelStamp(targets) === plan.stamps[2];
    const nodes = steps.map((step, index) => ({
      ...step,
      upstream: matched ? plan.upstream[index] : [],
      downstream: matched ? plan.upstream.flatMap((parents, child) => parents.includes(index) ? [child] : []) : [],
      inputs: linkedInputs ? plan.inputs[index].map(i => inputs[i]) : [],
      fuels: matched && index === plan.fuelsAt ? guide.fuelInputs || [] : [],
      targets: linkedTargets ? plan.targets[index].map(i => ({...targets[i], index: i})) : [],
      validation: matched && index === plan.checkAt
    }));
    const related = new Set(nodes.flatMap(node => node.targets.map(item => item.index)));
    const beyond = linkedTargets ? targets.map((item, index) => ({...item, index})).filter(item => !related.has(item.index)) : [];
    return {nodes, matched, beyond, focus: linkedTargets ? plan.focus.map(i => targets[i]) : []};
  }

  function validationLink(project) {
    return '<a class="framework-link" href="' + href("climatecheck", project.id, "validation") + '">Explore validation results <span aria-hidden="true">→</span></a>';
  }

  function technicalSummary(project, graph) {
    const guide = project.modelGuide;
    const outputs = graph.focus.map(item =>
      '<div><dt>' + esc(item.name) + '</dt><dd>' + esc(item.note) +
      ' <span class="scope-status">' + esc(item.status) + '</span></dd></div>').join("");
    return '<section class="panel technical-summary"><h2>Technical summary</h2>' +
      (guide.technicalSummary ? '<h3>Method and scale</h3><p>' + esc(guide.technicalSummary) + '</p>' : '') +
      (outputs ? '<h3>How to interpret the outputs</h3><dl>' + outputs + '</dl>' : '') +
      (guide.synthesis ? '<h3>What the checks establish</h3><p>' + esc(guide.synthesis) + '</p>' : '') +
      (guide.limitations?.length ? '<h3>Limits on use</h3><ul>' + guide.limitations.map(item => '<li>' + esc(item) + '</li>').join("") + '</ul>' : '') +
      validationLink(project) + '</section>';
  }

  function graphLines(nodes, selected) {
    const height = nodes.length * 100;
    // The route rail and equal-height node rows share one coordinate system.
    const edges = [];
    nodes.forEach((node, to) => node.upstream.forEach(from => {
      const start = from * 100 + 58, end = to * 100 + 42;
      const rail = Math.max(4, 38 - 10 * (to - from - 1));
      edges.push('<path class="' + (from === selected || to === selected ? 'connected' : '') +
        '" d="M 60 ' + start + ' H ' + (rail + 3) + ' Q ' + rail + ' ' + start + ' ' + rail + ' ' + (start + 5) +
        ' V ' + (end - 5) + ' Q ' + rail + ' ' + end + ' ' + (rail + 3) + ' ' + end + ' H 57 M 51 ' + (end - 5) +
        ' L 58 ' + end + ' L 51 ' + (end + 5) + '"/>');
    }));
    return '<svg class="framework-rail" viewBox="0 0 60 ' + height + '" preserveAspectRatio="none" aria-hidden="true">' +
      edges.join("") + '</svg>';
  }

  function stepButton(node, index, selected) {
    return '<button type="button" class="framework-step" data-stage="' + index +
      '" aria-controls="framework-inspector" aria-pressed="' + (index === selected) +
      '"><span class="framework-number">' + (index + 1) + '</span><span>' + esc(node.name) + '</span></button>';
  }

  function relationship(title, indexes, nodes) {
    if (!indexes.length) return '';
    return '<div><dt>' + title + '</dt><dd>' + indexes.map(index =>
      '<button type="button" data-stage="' + index + '">' + esc(nodes[index].name) +
      ' <span aria-hidden="true">↗</span></button>').join("") + '</dd></div>';
  }

  function datasets(label, items) {
    if (!items.length) return "";
    return '<details class="framework-inventory" open><summary>' + label + ' <small>' + items.length +
      '</small></summary><ul>' + items.map(item => '<li><strong>' + esc(item.name) +
      '</strong> <span class="framework-status">' + esc(item.status || "Use unreported") +
      '</span><p>' + esc(item.role) + (item.coverage ? ' <span class="framework-coverage">' +
      esc(item.coverage) + '</span>' : '') + '</p></li>').join("") + '</ul></details>';
  }

  function targetLink(project, item) {
    return '<li><a href="' + href("climatecheck", project.id, "guide", "scope-" + item.index) +
      '">' + esc(item.name) + '</a><span class="scope-status">' + esc(item.status) + '</span></li>';
  }

  function inspect(project, graph, index) {
    const node = graph.nodes[index];
    const routes = relationship("Receives work from", node.upstream, graph.nodes) +
      relationship("Passes results to", node.downstream, graph.nodes);
    const listedTargets = node.targets.map(item => targetLink(project, item));
    const checks = (project.validation || []).slice(0, 3);
    return '<p class="eyebrow">Step ' + (index + 1) + ' of ' + graph.nodes.length + '</p>' +
      '<h3 tabindex="-1" data-stage-title>' + esc(node.name) + '</h3><p>' + esc(node.description) + '</p>' +
      (routes ? '<dl class="framework-connections">' + routes + '</dl>' : '') +
      datasets("Input and comparison datasets", node.inputs) + datasets("Surface and canopy fuels", node.fuels) +
      (listedTargets.length ? '<details class="framework-inventory framework-targets" open><summary>Related capabilities and outputs <small>' +
        listedTargets.length + '</small></summary><ul>' + listedTargets.join("") + '</ul></details>' : '') +
      (node.validation && checks.length ? '<section class="framework-evaluation"><h4>Reported checks</h4><dl>' + checks.map(check =>
        '<div><dt>' + esc(check.metric) + '</dt><dd>' + esc(check.value) + '</dd></div>').join("") + '</dl>' +
        validationLink(project) + '</section>' : '');
  }

  function render(project) {
    const graph = framework(project);
    let html = technicalSummary(project, graph);
    if (!graph.nodes.length) return html;
    html += '<section class="panel framework-explorer" data-framework="' + esc(project.id) +
      '"><h2>Modeling framework</h2><p>' +
      (graph.matched ? 'Follow a connection or select a step to inspect its inputs, dependencies, and outputs.' :
        'Select a documented step to read its method. Step connections have yet to be assessed for this edition.') +
      '</p><div class="framework-layout"><div class="framework-map" aria-label="Model steps and their connections" role="group">' +
      '<div data-edges>' + graphLines(graph.nodes, 0) + '</div><div class="framework-nodes">' +
      graph.nodes.map((node, index) => stepButton(node, index, 0)).join("") + '</div></div>' +
      '<div class="framework-inspector" id="framework-inspector">' + inspect(project, graph, 0) + '</div></div>' +
      (graph.beyond.length ? '<details class="framework-inventory framework-targets"><summary>Capabilities beyond the documented steps</summary><ul>' +
        graph.beyond.map(item => targetLink(project, item)).join("") + '</ul></details>' : '') + '</section>';
    return html;
  }

  function bind(el, project) {
    const graph = framework(project);
    const inspector = el.querySelector(".framework-inspector");
    el.onclick = event => {
      const scopeLink = event.target.closest(".framework-targets a");
      if (scopeLink && scopeLink.hash === window.location.hash) {
        const target = document.getElementById(scopeLink.hash.split("/").pop());
        if (target) {
          event.preventDefault();
          target.closest("details").open = true;
          target.focus({preventScroll:true});
          target.scrollIntoView({block:"center"});
        }
        return;
      }
      const button = event.target.closest("button[data-stage]");
      if (!button || !el.contains(button)) return;
      const index = Number(button.dataset.stage);
      if (!graph.nodes[index]) return;
      const followConnection = inspector.contains(button);
      el.querySelectorAll(".framework-step").forEach(node =>
        node.setAttribute("aria-pressed", String(Number(node.dataset.stage) === index)));
      el.querySelector("[data-edges]").innerHTML = graphLines(graph.nodes, index);
      inspector.innerHTML = inspect(project, graph, index);
      if (followConnection || window.matchMedia("(max-width: 680px)").matches) {
        inspector.querySelector("[data-stage-title]").focus();
      }
    };
  }
  return {render, bind, framework};
})();
