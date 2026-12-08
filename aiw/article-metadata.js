"use strict";

function articleMetadata(meta) {
  if (!meta || !Number.isInteger(meta.bodyWords) || !Number.isInteger(meta.abstractWords)) return null;
  const make = (tag, text, cls) => {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  };
  const panel = make("section", undefined, "article-metadata");
  panel.setAttribute("aria-label", "Manuscript metadata");
  const counts = make("dl", undefined, "article-word-counts");
  for (const [label, key] of [["Main text", "bodyWords"], ["Abstract", "abstractWords"]]) {
    const group = make("div");
    group.append(make("dt", label));
    const number = make("dd", meta[key].toLocaleString() + (meta[key] === 1 ? " word" : " words"));
    number.dataset[key] = String(meta[key]);
    group.append(number); counts.append(group);
  }
  panel.append(counts);
  const journals = (meta.journals || []).filter(j => j.name && /^https:\/\//.test(j.url));
  if (journals.length) {
    const venues = make("div", undefined, "proposed-journals");
    const list = make("ul", undefined, "journal-list");
    for (const journal of journals) {
      const item = make("li"), link = make("a", journal.name);
      link.href = journal.url; link.target = "_blank"; link.rel = "noopener noreferrer";
      item.append(link); list.append(item);
    }
    venues.append(make("p", "Proposed journals"), list); panel.append(venues);
  }
  const details = make("details");
  details.append(make("summary", journals.length ? "Journal fit and counting method" : "Counting method"));
  if (journals.length) {
    const fits = make("dl", undefined, "journal-fits");
    for (const journal of journals) fits.append(make("dt", journal.name), make("dd", journal.fit));
    details.append(fits);
  }
  details.append(make("p", "Counts use the saved edition. Main text counts prose in the article body. The abstract is counted separately. Headings, reference lists, supplements, tables, and equations are excluded."));
  panel.append(details);
  return panel;
}
