/* AI TIMES — browser UI. News is fetched by the local Node server, not CORS proxies. */
const paper = document.querySelector('#newspaper');
const statusBox = document.querySelector('#status');
const empty = document.querySelector('#empty-state');
const search = document.querySelector('#search');
const refresh = document.querySelector('#refresh');
let stories = [];
let section = 'All';
let isLoading = false;

function updateEditionDate() {
  document.querySelector('#edition-date').textContent = new Intl.DateTimeFormat('en-IN', {
    weekday: 'long', day: '2-digit', month: 'long', year: 'numeric'
  }).format(new Date()).toUpperCase();
}
function cleanText(value = '') {
  const doc = new DOMParser().parseFromString(value, 'text/html');
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
}
function dateValue(value) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? 0 : parsed.getTime();
}
function displayDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'DATE UNAVAILABLE' : date.toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });
}
function publisherName(value = '') {
  return cleanText(value).replace(/^https?:\/\//, '').slice(0, 80) || 'News publisher';
}
function makeImage(src) {
  const image = document.createElement('img');
  image.className = 'story-image'; image.src = src; image.alt = ''; image.loading = 'lazy';
  image.onerror = () => image.remove();
  return image;
}
function storyNode(story, index, hero = false) {
  const layouts = ['lead-secondary', 'wide', 'standard', 'half', 'compact', 'standard', 'half', 'compact'];
  const article = document.createElement('article');
  article.className = `story ${hero ? 'hero' : layouts[index % layouts.length]} no-image`;
  const content = document.createElement('div');
  const kicker = document.createElement('div'); kicker.className = 'kicker';
  kicker.textContent = `${hero ? 'TOP STORY' : story.category.toUpperCase()} / ${publisherName(story.publisher)}`;
  const heading = document.createElement('h2'); heading.textContent = story.title;
  const summary = document.createElement('p'); summary.className = 'summary';
  summary.textContent = cleanText(story.summary) || 'Open the original report for the full announcement and details.';
  const meta = document.createElement('div'); meta.className = 'byline';
  meta.textContent = `${publisherName(story.publisher)} • ${displayDate(story.date)}`;
  const link = document.createElement('a'); link.className = 'read-link'; link.href = story.link;
  link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = 'READ FULL REPORT ↗';
  content.append(kicker, heading, summary, meta, link);
  article.append(content);
  return article;
}
function render() {
  const query = search.value.trim().toLowerCase();
  const visible = stories.filter(story =>
    (section === 'All' || story.category === section) &&
    (!query || `${story.title} ${story.summary} ${story.publisher}`.toLowerCase().includes(query))
  ).sort((a, b) => dateValue(b.date) - dateValue(a.date));
  paper.replaceChildren();
  empty.hidden = visible.length > 0;
  if (!visible.length) {
    const heading = empty.querySelector('h2'); const message = empty.querySelector('p');
    if (query) { heading.textContent = 'No headlines match your search'; message.textContent = 'Clear the search box or try another keyword.'; }
    else { heading.textContent = 'No reports are available right now'; message.textContent = 'The server will retry automatically. Check the source status above or press Refresh.'; }
    return;
  }
  paper.append(storyNode(visible[0], 0, true));
  visible.slice(1).forEach((story, index) => paper.append(storyNode(story, index + 1)));
}
function updateSectionCounts(categories = []) {
  for (const button of document.querySelectorAll('.category')) {
    const name = button.dataset.category;
    if (name === 'All') continue;
    const found = categories.find(item => item.name === name);
    const base = button.dataset.label || button.textContent.replace(/\s*\(\d+\)$/, '');
    button.dataset.label = base;
    button.textContent = found ? `${base} (${found.count})` : base;
  }
}
async function loadNews(force = false) {
  if (isLoading) return;
  isLoading = true; refresh.disabled = true; refresh.textContent = 'Loading…';
  statusBox.textContent = 'Contacting the local news server and checking current reports…';
  try {
    const response = await fetch(`/api/news${force ? '?refresh=1' : ''}`, { cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || data.error || `Server error ${response.status}`);
    stories = Array.isArray(data.stories) ? data.stories : [];
    updateSectionCounts(data.categories || []);
    render(); updateEditionDate();
    const updated = new Date(data.generatedAt || Date.now());
    document.querySelector('#last-updated').textContent = `Updated ${updated.toLocaleString('en-IN')} · ${stories.length} reports`;
    const failed = (data.categories || []).filter(item => !item.ok).map(item => item.name);
    statusBox.textContent = stories.length
      ? `${stories.length} reports loaded from live RSS feeds. Latest articles appear first.${failed.length ? ` Unavailable categories: ${failed.join(', ')}.` : ''}`
      : 'The news server responded, but publishers returned no matching articles. Try Refresh shortly.';
    if (!stories.length && data.categories?.length) {
      const errors = data.categories.flatMap(c => c.errors || []).slice(0, 2);
      if (errors.length) statusBox.textContent += ` Feed details: ${errors.join('; ')}`;
    }
  } catch (error) {
    render();
    statusBox.textContent = `Cannot reach the AI Times news server: ${error.message}. Start it using START-AI-TIMES.bat.`;
    document.querySelector('#last-updated').textContent = 'News server not connected';
  } finally {
    isLoading = false; refresh.disabled = false; refresh.textContent = '↻ Refresh';
  }
}

document.querySelectorAll('.category').forEach(button => button.addEventListener('click', () => {
  document.querySelector('.category.active')?.classList.remove('active');
  button.classList.add('active'); section = button.dataset.category; render();
}));
search.addEventListener('input', render);
refresh.addEventListener('click', () => loadNews(true));
updateEditionDate();
loadNews();
setInterval(() => loadNews(true), 15 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') loadNews(); });
