/* Owner-only approval of short explanations requested from unlocked search results. */
const TokenRequests = (() => {
  function element(tag, text, className) {
    const item = document.createElement(tag);
    if (text !== undefined) item.textContent = text;
    if (className) item.className = className;
    return item;
  }
  const labels = {
    pending: 'Needs approval', approved: 'Approved · queued', running: 'Preparing answer',
    ready: 'Answered', declined: 'Declined', failed: 'Attempt failed', stale: 'Edition changed'
  };
  function mount(root, command) {
    const section = element('section', undefined, 'token-requests');
    const heading = element('h1', 'Explanation requests');
    const note = element('p', 'Visitors search for free. Approve a request to send its question and the passages shown here to a small model. Each approval allows one response of up to 256 output tokens.');
    const details = element('div');
    const toolbar = element('div', undefined, 'actions');
    const filter = element('select');
    filter.setAttribute('aria-label', 'Filter explanation requests');
    for (const [key, name] of [['all','All requests'],...Object.entries(labels)]) {
      const option = element('option', name); option.value = key; filter.append(option);
    }
    const refresh = element('button', 'Refresh');
    refresh.type = 'button';
    const message = element('p'); message.setAttribute('role', 'status');
    toolbar.append(filter, refresh);
    section.append(heading, note, toolbar, message, details); root.replaceChildren(section);
    let requests = [], busy = false;
    function render() {
      const visible = requests.filter(r => filter.value === 'all' || filter.value === r.status);
      details.replaceChildren();
      if (!visible.length) details.append(element('p', filter.value === 'all' ?
        'No one has requested a model explanation yet.' : 'No requests match this filter.'));
      for (const r of visible) {
        const card = element('article', undefined, 'card');
        card.append(element('p', r.audience + ' · ' + labels[r.status], 'eyebrow'),
          element('h2', r.question), element('p', 'Requested ' + new Date(r.created * 1000).toLocaleString()));
        const excerpts = element('details');
        excerpts.append(element('summary', 'Review the ' + r.evidence.length + (r.evidence.length === 1 ? ' passage' : ' passages')));
        for (const p of r.evidence) excerpts.append(element('h3', [p[1],p[2]].filter(Boolean).join(' · ')), element('blockquote', p[4]));
        card.append(excerpts);
        if (r.detail) card.append(element('p', r.detail));
        if (r.answer) card.append(element('h3', 'Approved answer'), element('p', r.answer));
        const buttons = element('div', undefined, 'actions');
        const action = (op, text) => {
          const b = element('button', text); b.type = 'button'; buttons.append(b);
          b.onclick = async () => {
            if (busy) return;
            busy = true;
            for (const button of buttons.querySelectorAll('button')) button.disabled = true;
            try {
              await command({action:'token.' + op, id:r.id});
              await load();
            } catch (e) { message.textContent = e.message || 'Request could not be updated.'; }
            finally { busy = false; for (const button of buttons.querySelectorAll('button')) button.disabled = false; }
          };
        };
        if (r.status === 'pending' || r.status === 'failed') action('approve', r.status === 'failed' ? 'Approve another attempt' : 'Approve one response');
        if (['pending','failed','approved'].includes(r.status)) action('decline', r.status === 'approved' ? 'Cancel queued approval' : 'Decline');
        card.append(buttons); details.append(card);
      }
    }
    async function load() {
      refresh.disabled = true;
      try {
        const result = await command({action:'token.list'});
        requests = result.requests; const count = requests.filter(r => r.status === 'pending').length;
        message.textContent = count === 1 ? '1 request needs approval.' : count + ' requests need approval.';
        render();
      } catch (e) { message.textContent = e.message || 'The explanation inbox is unavailable.'; }
      finally { refresh.disabled = false; }
    }
    refresh.onclick = load; filter.onchange = render; load();
  }
  return {mount};
})();
