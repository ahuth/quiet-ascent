// Ada's journal keeps pages she has found. It records what she knows and
// leaves the decisions to her: no tasks, no markers, no completion.
(function (QA) {
  const pages = {
    map: {
      title: 'Beyond Cinder Ridge',
      sketch: true,
      body: 'Someone sketched a route past Cinder Ridge, over the high pass, to an unmarked X in the next valley.',
      signature: 'The corner with the name has been torn away.',
    },
  };

  class Journal {
    constructor(knowledge) { this.knowledge = knowledge; this.page = 0; }

    entries() { return Object.keys(pages).filter(key => this.knowledge()[key]).map(key => ({ ...pages[key], key })); }

    // The note modal shows one page at a time.
    current() {
      const found = this.entries();
      if (!found.length) return { title: 'Journal', body: 'Nothing pressed between these pages yet.', signature: '— Ada' };
      const page = found[this.page % found.length];
      return { ...page, heading: 'From Ada’s journal' };
    }
  }

  Journal.pages = pages;
  QA.Journal = Journal;
})(window.QuietAscent);
