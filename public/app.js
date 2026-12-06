import { allSubmitted, categories, previewStore, statuses, students, taipeiDate } from './data.js';

const $ = (selector) => document.querySelector(selector);
const workspace = $('#workspace');
const access = $('#access');
const itemList = $('#item-list');
const dialog = $('#item-dialog');
const archiveDialog = $('#archive-dialog');
const itemForm = $('#item-form');
const signInForm = $('#sign-in');
const markAll = $('#mark-all');
const archiveButton = $('#archive-item');
const restoreButton = $('#restore-item');
const historyStudent = $('#history-student');
const state = { items: [], selected: null, view: 'active', busy: false, loading: true };
const statusEntries = Object.entries(statuses);
let store;
let noticeTimer;
let preferredItem;
let archiveTarget;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const studentControls = students.map((student) => {
  historyStudent.add(new Option(`${student} 號`, student));
  const label = el('label', 'student');
  const number = el('span', 'student-number', `${student} 號`);
  const select = el('select', 'status-select');
  select.dataset.student = student;
  select.setAttribute('aria-label', `${student} 號繳交狀態`);
  statusEntries.forEach(([value, name]) => select.add(new Option(name, value)));
  label.append(number, select);
  $('#roster').append(label);
  return [student, select];
});

function itemKey(item) {
  return `${item.source}/${item.id}`;
}

function currentItem() {
  return state.items.find((item) => itemKey(item) === state.selected);
}

function setItems(items) {
  state.items = items.sort((a, b) =>
    a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title, 'zh-Hant') ||
    itemKey(a).localeCompare(itemKey(b)));
  if (preferredItem && state.items.some((item) => itemKey(item) === preferredItem && item.archivedAt === undefined)) {
    state.selected = preferredItem;
    preferredItem = null;
  }
  state.loading = false;
  $('#load-error').hidden = true;
  render();
}

function formatDate(date) {
  return new Intl.DateTimeFormat('zh-TW', {
    year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Taipei',
  }).format(new Date(`${date}T12:00:00+08:00`));
}

function countsFor(item) {
  const counts = { submitted: 0, pending: 0, missing: 0, late: 0 };
  students.forEach((student) => { counts[item.statuses[student] ?? 'missing'] += 1; });
  return counts;
}

function renderList(items) {
  $('#items-title').textContent = state.view === 'archive' ? '封存事項' : '繳交事項';
  $('#item-count').textContent = state.loading ? '' : `${items.length} 筆`;
  const rows = items.map((item) => {
    const button = el('button', 'item-row');
    button.type = 'button';
    const key = itemKey(item);
    button.dataset.key = key;
    if (key === state.selected) button.setAttribute('aria-current', 'true');
    const top = el('span', 'row-top');
    top.append(el('span', `category ${item.category}`, categories[item.category]),
      el('span', 'row-date', formatDate(item.dueDate)));
    const counts = countsFor(item);
    button.append(top, el('strong', 'row-title', item.title), el('span', 'row-progress',
      `${counts.submitted + counts.late} / ${students.length} 人已繳`));
    return button;
  });
  if (!rows.length && !state.loading) {
    rows.push(el('p', 'list-empty', state.view === 'archive' ? '目前沒有封存紀錄' : '目前沒有繳交事項'));
  }
  itemList.replaceChildren(...rows);
}

function renderHistory() {
  const student = historyStudent.value;
  const incomplete = state.items.filter((item) => {
    const status = item.statuses[student] ?? 'missing';
    return status === 'missing' || status === 'pending';
  });
  const summary = $('#history-summary');
  summary.textContent = state.loading ? '正在載入紀錄…' : incomplete.length
    ? `${student} 號共有 ${incomplete.length} 筆待繳紀錄。` : `${student} 號沒有未交或待補的紀錄。`;
  $('#history-list').replaceChildren(...incomplete.map((item) => {
    const entry = el('li', 'history-row');
    const content = el('div');
    const meta = el('div', 'item-meta');
    const date = el('time', '', `繳交日 ${formatDate(item.dueDate)}`);
    date.dateTime = item.dueDate;
    meta.append(el('span', `category ${item.category}`, categories[item.category]), date,
      el('span', '', item.archivedAt !== undefined ? '已封存' : '進行中'));
    content.append(el('strong', 'row-title', item.title), meta);
    const status = item.statuses[student] ?? 'missing';
    entry.append(content, el('span', `history-status ${status}`, statuses[status]));
    return entry;
  }));
}

function render() {
  const studentView = state.view === 'student';
  $('#item-workspace').hidden = studentView;
  $('#student-history').hidden = !studentView;
  document.querySelectorAll('[data-view]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.view === state.view));
  });
  $('#new-item').disabled = state.loading;
  if (studentView) {
    renderHistory();
    return;
  }
  const isArchive = state.view === 'archive';
  const items = state.items.filter((item) => (item.archivedAt !== undefined) === isArchive);
  if (isArchive) items.sort((a, b) => b.archivedAt - a.archivedAt);
  if (!items.some((item) => itemKey(item) === state.selected)) state.selected = items[0] ? itemKey(items[0]) : null;
  const item = currentItem();
  renderList(items);
  $('#item-detail').hidden = !item;
  $('#empty-detail').hidden = Boolean(item);
  $('#detail').setAttribute('aria-labelledby', item ? 'item-title' : 'empty-title');
  $('#empty-title').textContent = state.loading ? '正在載入事項…' : isArchive
    ? '封存後可在這裡查看繳交紀錄' : '新增事項後即可登記繳交狀態';
  if (!item) return;

  const category = $('#item-category');
  category.textContent = categories[item.category];
  category.className = `category ${item.category}`;
  const source = item.source === 'contact' ? '來自班級聯絡簿' : '手動新增';
  const archivedDate = isArchive ? ` · 封存於 ${formatDate(taipeiDate(new Date(item.archivedAt)))}` : '';
  $('#item-source').textContent = source + archivedDate;
  const date = $('#item-date');
  date.dateTime = item.dueDate;
  date.textContent = `繳交日 ${formatDate(item.dueDate)}`;
  $('#item-title').textContent = item.title;
  const description = $('#item-description');
  description.textContent = item.detail;
  description.hidden = !item.detail;

  const counts = countsFor(item);
  const progress = `${counts.submitted + counts.late} / ${students.length} 人已繳`;
  $('#progress-text').textContent = progress;
  const bar = $('#progress-bar');
  bar.setAttribute('aria-label', progress);
  bar.replaceChildren(...statusEntries.map(([value]) => {
    const segment = el('span', value);
    segment.style.width = `${counts[value] / students.length * 100}%`;
    return segment;
  }));
  $('#legend').replaceChildren(...statusEntries.map(([value, label]) => {
    const entry = el('li');
    entry.append(el('span', `dot ${value}`), el('span', '', label),
      el('strong', '', counts[value]));
    return entry;
  }));

  archiveButton.hidden = isArchive;
  archiveButton.disabled = state.busy;
  restoreButton.hidden = !isArchive;
  restoreButton.disabled = state.busy;
  markAll.hidden = isArchive;
  markAll.disabled = state.busy || counts.submitted === students.length;
  markAll.title = '將 30 位學生的狀態設為已交';
  studentControls.forEach(([student, select]) => {
    select.value = item.statuses[student] ?? 'missing';
    select.dataset.status = select.value;
    select.disabled = state.busy || isArchive;
  });
}

function notify(message) {
  clearTimeout(noticeTimer);
  const notice = $('#notice');
  notice.hidden = false;
  notice.textContent = message;
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 4500);
}

function formError(form, message = '') {
  const feedback = form.querySelector('.error');
  feedback.textContent = message;
  feedback.hidden = !message;
}

function showAccess(message, canSignIn = false) {
  if (dialog.open) dialog.close();
  if (archiveDialog.open) archiveDialog.close('cancel');
  workspace.hidden = true;
  access.hidden = false;
  $('#mode').hidden = true;
  $('#access-message').textContent = message;
  signInForm.hidden = !canSignIn;
}

function showWorkspace(mode) {
  access.hidden = true;
  workspace.hidden = false;
  $('#mode').textContent = mode;
  $('#mode').hidden = false;
  render();
}

itemList.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-key]');
  if (!button || state.selected === button.dataset.key) return;
  preferredItem = null;
  state.selected = button.dataset.key;
  render();
  itemList.querySelector('[aria-current]').focus();
});

document.querySelector('.views').addEventListener('click', ({ target }) => {
  const button = target.closest('[data-view]');
  if (!button) return;
  state.view = button.dataset.view;
  render();
});

historyStudent.addEventListener('change', renderHistory);

archiveButton.addEventListener('click', () => {
  archiveTarget = currentItem();
  if (!archiveTarget) return;
  archiveDialog.returnValue = '';
  $('#archive-message').textContent = `封存「${archiveTarget.title}」並保留目前的繳交狀態？之後可以在封存紀錄查看。`;
  archiveDialog.showModal();
});

archiveDialog.addEventListener('close', async () => {
  const item = archiveTarget;
  archiveTarget = null;
  if (archiveDialog.returnValue !== 'archive' || !item || workspace.hidden) return;
  state.busy = true;
  render();
  try {
    await store.archive(item);
    state.view = 'archive';
    state.selected = itemKey(item);
    notify('事項已移到封存紀錄。');
  } catch {
    notify('無法封存事項，請再試一次。');
  } finally {
    state.busy = false;
    render();
  }
});

restoreButton.addEventListener('click', async () => {
  const item = currentItem();
  if (!item || state.busy || item.archivedAt === undefined) return;
  state.busy = true;
  render();
  try {
    const target = itemKey(await store.restore(item));
    state.view = 'active';
    if (state.items.some((entry) => itemKey(entry) === target && entry.archivedAt === undefined)) {
      state.selected = target;
    } else {
      preferredItem = target;
    }
    notify('事項已還原到進行中。');
  } catch {
    notify('無法還原事項，請重新整理後再試一次。');
  } finally {
    state.busy = false;
    render();
    document.querySelector('[data-view][aria-pressed="true"]')?.focus();
  }
});

async function updateStatus(changes, message, control) {
  const item = currentItem();
  if (!item || state.busy) return;
  state.busy = true;
  render();
  try {
    await store.update(item, changes);
    notify(message);
  } catch {
    notify('無法儲存繳交狀態，請再試一次。');
  } finally {
    state.busy = false;
    render();
    if (state.selected === itemKey(item) && !control.disabled) control.focus();
  }
}

$('#roster').addEventListener('change', ({ target }) => {
  if (!target.matches('select[data-student]')) return;
  const { student } = target.dataset;
  const status = target.value;
  void updateStatus({ [student]: status }, `${student} 號已設為${statuses[status]}。`, target);
});

markAll.addEventListener('click', () => {
  void updateStatus(allSubmitted, '已將 30 位學生標記為已交。', markAll);
});

$('#new-item').addEventListener('click', () => {
  itemForm.reset();
  formError(itemForm);
  itemForm.elements.dueDate.value = taipeiDate();
  dialog.showModal();
});

dialog.querySelectorAll('.close, .cancel').forEach((button) => {
  button.addEventListener('click', () => dialog.close());
});

itemForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (itemForm.getAttribute('aria-busy') === 'true') return;
  const fields = Object.fromEntries(new FormData(itemForm));
  fields.title = fields.title.trim();
  fields.detail = fields.detail.trim();
  if (!fields.title) {
    formError(itemForm, '請輸入事項名稱。');
    itemForm.elements.title.focus();
    return;
  }
  formError(itemForm);
  const id = crypto.randomUUID();
  preferredItem = `manual/${id}`;
  itemForm.setAttribute('aria-busy', 'true');
  const submit = itemForm.querySelector('[type="submit"]');
  submit.disabled = true;
  try {
    state.view = 'active';
    await store.create(id, fields);
    dialog.close();
    notify('已新增繳交事項。');
  } catch {
    if (preferredItem === `manual/${id}`) preferredItem = null;
    formError(itemForm, '無法新增事項，請再試一次。');
  } finally {
    itemForm.removeAttribute('aria-busy');
    submit.disabled = false;
  }
});

signInForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const { email, password } = signInForm.elements;
  const submit = signInForm.querySelector('[type="submit"]');
  submit.disabled = true;
  formError(signInForm);
  try {
    await store.signIn(email.value.trim(), password.value);
    signInForm.reset();
  } catch {
    formError(signInForm, '登入失敗，請確認帳號與密碼後再試。');
  } finally {
    submit.disabled = false;
  }
});

$('#sign-out').addEventListener('click', async () => {
  try {
    await store.signOut();
  } catch {
    notify('登出失敗，請再試一次。');
  }
});

async function start() {
  const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const emulate = isLocal && new URLSearchParams(location.search).get('firebase') === 'emulator';
  if (isLocal && !emulate) {
    store = previewStore(setItems);
    showWorkspace('本機預覽');
    return;
  }

  try {
    let config = { apiKey: 'demo-key', projectId: 'demo-class-homework' };
    if (!emulate) {
      const response = await fetch('/__/firebase/init.json');
      if (!response.ok) throw new Error('Firebase Hosting configuration unavailable');
      config = await response.json();
      if (!config.apiKey || config.projectId !== 'class-contact-zoe-20261206') {
        throw new Error('Unexpected Firebase project');
      }
    }
    const { connect } = await import('./firebase.js');
    store = connect(config, emulate, {
      user(signedIn) {
        state.items = [];
        state.selected = null;
        state.view = 'active';
        preferredItem = null;
        state.loading = true;
        $('#sign-out').hidden = !signedIn;
        showAccess(signedIn ? '正在確認教師權限…' : '請使用班級聯絡簿的教師帳號登入。', !signedIn);
      },
      role(isTeacher) {
        state.items = [];
        state.loading = true;
        $('#load-error').hidden = true;
        if (isTeacher) showWorkspace('教師');
        else showAccess('此帳號沒有教師權限。');
      },
      items: setItems,
      accessError() {
        showAccess('無法確認教師權限，請重新登入後再試。');
      },
      error() {
        state.items = [];
        state.loading = true;
        const message = $('#load-error');
        message.textContent = '無法讀取 Firebase 資料，請檢查連線後重新整理。';
        message.hidden = false;
        render();
        $('#empty-title').textContent = '無法載入事項';
      },
    });
  } catch {
    showAccess('無法載入 Firebase，請確認網站設定及網路連線。');
  }
}

void start();
