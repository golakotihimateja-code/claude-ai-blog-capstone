import { listPosts } from './api.js';
import { clear, el, formatDate } from './dom.js';

const root = document.getElementById('posts');

function renderCard(post) {
  return el(
    'article',
    { class: 'card' },
    el('h2', { class: 'card-title' }, el('a', { href: `post.html?id=${encodeURIComponent(post.id)}`, text: post.title })),
    el('p', { class: 'meta', text: `${post.author} · ${formatDate(post.createdAt)}` }),
    el('p', { class: 'card-text', text: post.summary || post.excerpt })
  );
}

async function load() {
  clear(root);
  root.append(el('p', { class: 'status status-info', text: 'Loading posts…' }));
  try {
    const posts = await listPosts();
    clear(root);
    if (!posts.length) {
      root.append(el('p', { class: 'empty', text: 'No posts yet. Create the first one from the New Post page.' }));
      return;
    }
    root.append(...posts.map(renderCard));
  } catch (err) {
    clear(root);
    root.append(
      el(
        'div',
        { class: 'status status-error', role: 'alert' },
        el('p', { text: err.message }),
        el('button', { type: 'button', class: 'btn', text: 'Retry', onClick: load })
      )
    );
  }
}

load();
