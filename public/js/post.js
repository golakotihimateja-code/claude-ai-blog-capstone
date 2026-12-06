import { getPost } from './api.js';
import { clear, el, formatDate } from './dom.js';

const root = document.getElementById('post');
const id = new URLSearchParams(location.search).get('id');

function showMessage(text, kind) {
  clear(root);
  root.append(el('p', { class: `status status-${kind}`, role: kind === 'error' ? 'alert' : undefined, text }));
}

async function load() {
  if (!id) return showMessage('Post not found.', 'error');
  try {
    const post = await getPost(id);
    document.title = `${post.title} · AI Blog`;
    clear(root);
    root.append(
      el('h1', { text: post.title }),
      el('p', { class: 'meta', text: `${post.author} · ${formatDate(post.createdAt)}` }),
      post.summary
        ? el('aside', { class: 'summary' }, el('h2', { text: 'Summary' }), el('p', { text: post.summary }))
        : null,
      el('div', { class: 'content', text: post.content })
    );
  } catch (err) {
    showMessage(err.status === 404 ? 'Post not found.' : err.message, 'error');
  }
}

load();
