window.SubscriptionThrottle = (() => {
  const names = {codex_academic: "Academic OpenAI", codex: "Personal OpenAI", claude: "Personal Anthropic"};
  const node = (tag, text = "") => Object.assign(document.createElement(tag), {textContent: text});
  const date = (epoch) => new Date(epoch * 1000).toLocaleString(undefined, {month:"short", day:"numeric", hour:"numeric", minute:"2-digit"});
  function describe(record) {
    if (record === null) return "Awaiting Studio confirmation";
    if (record.mode === "syncing") return "Applying your change";
    if (record.mode === "anthropic_unpaced") return "Personal Anthropic only · manual setting, until you switch back";
    if (record.mode === "weekly_focus") return names[record.provider] + " only · ends " + date(record.reset);
    return record.reason ? "Automatic · " + record.reason : "Automatic account selection";
  }
  function mount(root, command) {
    if (!root) return;
    root.classList.add("panel", "flow");
    root.replaceChildren(node("h2", "Weekly subscription throttle"));
    root.append(node("p", "Route new work on both machines to one subscription. Eligible projects can run back to back until its weekly allowance runs out or resets. Existing jobs finish, and account, memory, and compute limits still apply."));
    const status = node("p", "Reading both machines…"), summary = node("dl"), form = node("div");
    summary.className = "connections";
    status.setAttribute("role","status");
    const label = node("label", "Subscription "), select = node("select");
    select.setAttribute("aria-label", "Subscription to use");
    select.append(new Option("Choose a subscription", ""));
    Object.entries(names).forEach(([id,name]) => select.append(new Option(name,id)));
    label.append(select);
    const start = node("button","Start throttle"), stop = node("button","Return to automatic"), refresh = node("button","Refresh readings");
    form.className = "actions";
    form.append(label, start, stop, refresh);
    root.append(summary, form, status);
    let reading, busy = false;
    function update() {
      start.disabled = busy || !reading?.revision || !select.value;
      stop.disabled = busy || !reading?.revision || ![reading.laptop,reading.studio].some(record => ["anthropic_unpaced","weekly_focus"].includes(record?.mode));
      select.disabled = busy;
      refresh.disabled = busy;
    }
    async function send(action) {
      if (busy) return;
      busy = true; update();
      if (action !== "status") status.textContent = "Checking the selected account and coordinating both machines…";
      try {
        reading = await command({action: "throttle." + action, provider: select.value, revision: reading?.revision || ""});
        if (!root.isConnected) return;
        summary.replaceChildren();
        for (const [label, value] of [["Laptop",reading.laptop],["Mac Studio",reading.studio]]) {
          const machine = node("div");
          machine.append(node("dt",label),node("dd",describe(value)));
          summary.append(machine);
        }
        for (const option of select.options) {
          if (!option.value) continue;
          const meter = reading.accounts?.[option.value];
          option.textContent = names[option.value] + (meter ? " · "+meter.used+"% used · resets "+date(meter.reset) : "");
          option.disabled = meter?.used >= 100;
          if (option.disabled && option.selected) select.value = "";
        }
        status.textContent = reading.pending ? "Your change is queued. The companion retries after the Studio reconnects." :
          reading.studio === null ? "Refresh after the Studio reconnects." :
          reading.studioReady === false ? "The Studio is adopting a verified controller update. Subscription changes will open when its active research calls finish." :
          [reading.laptop, reading.studio].some(r => r?.mode === "anthropic_unpaced") ?
            "To end the current manual setting at the next weekly reset, select Personal Anthropic and choose Start throttle." : "";
      } catch (err) {
        status.textContent = err.message || "Could not read the subscription control.";
      } finally { busy = false; update(); }
    }
    select.onchange = update;
    start.onclick = () => send("start");
    stop.onclick = () => send("stop");
    refresh.onclick = () => send("status");
    send("status");
  }
  return {mount};
})();
