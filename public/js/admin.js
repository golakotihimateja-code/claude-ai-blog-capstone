import { createPost, generateSummary } from './api.js';
import { el, setStatus } from './dom.js';

const form = document.getElementById('post-form');
const fields = {
  title: document.getElementById('title'),
  author: document.getElementById('author'),
  content: document.getElementById('content'),
  summary: document.getElementById('summary'),
};
const generateBtn = document.getElementById('generate-btn');
const publishBtn = document.getElementById('publish-btn');
const status = document.getElementById('status');

let busy = false;
let summaryEdited = false;

function showFieldErrors(errors = {}) {
  for (const name of Object.keys(fields)) {
    const message = errors[name] ?? '';
    document.getElementById(`${name}-error`).textContent = message;
    fields[name].toggleAttribute('aria-invalid', Boolean(message));
  }
}

function refreshButtons() {
  generateBtn.disabled = busy || !fields.content.value.trim();
  publishBtn.disabled = busy;
}

function setBusy(value) {
  busy = value;
  refreshButtons();
}

function clientErrors() {
  const errors = {};
  for (const name of ['title', 'author', 'content']) {
    if (!fields[name].value.trim()) errors[name] = `${name[0].toUpperCase()}${name.slice(1)} is required`;
  }
  return errors;
}

function handleApiError(err) {
  showFieldErrors(err.fields);
  setStatus(status, err.message, 'error');
}

fields.content.addEventListener('input', refreshButtons);
fields.summary.addEventListener('input', () => {
  summaryEdited = true;
});

generateBtn.addEventListener('click', async () => {
  if (summaryEdited && fields.summary.value.trim() && !confirm('Replace your edited summary with a new generated one?')) {
    return;
  }
  setBusy(true);
  generateBtn.textContent = 'Generating…';
  setStatus(status, 'Generating summary…', 'info');
  try {
    const { summary } = await generateSummary(fields.content.value);
    fields.summary.value = summary;
    summaryEdited = false;
    showFieldErrors();
    setStatus(status, 'Summary generated. You can edit it before publishing.', 'success');
  } catch (err) {
    handleApiError(err);
  } finally {
    generateBtn.textContent = 'Generate Summary';
    setBusy(false);
  }
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (busy) return;
  const errors = clientErrors();
  showFieldErrors(errors);
  if (Object.keys(errors).length) {
    setStatus(status, 'Please fix the highlighted fields.', 'error');
    return;
  }
  setBusy(true);
  setStatus(status, 'Publishing…', 'info');
  try {
    const post = await createPost({
      title: fields.title.value,
      author: fields.author.value,
      content: fields.content.value,
      summary: fields.summary.value,
    });
    form.reset();
    summaryEdited = false;
    showFieldErrors();
    setStatus(
      status,
      [
        'Post published. ',
        el('a', { href: `post.html?id=${encodeURIComponent(post.id)}`, text: 'View the post' }),
        '.',
      ],
      'success'
    );
  } catch (err) {
    handleApiError(err);
  } finally {
    setBusy(false);
  }
});

refreshButtons();
