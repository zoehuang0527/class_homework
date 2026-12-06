export const categories = { homework: '作業', materials: '攜帶與繳交' };
export const statuses = { submitted: '已交', pending: '待補', missing: '未交', late: '遲交' };
export const students = Array.from({ length: 30 }, (_, index) => String(index + 1));
export const allSubmitted = Object.fromEntries(students.map((student) => [student, 'submitted']));

export function archiveKey({ source, id }) {
  return `${source}_${id}`;
}

export function archiveSnapshot({ id, source, title, detail, category, dueDate, statuses }, archivedAt) {
  return { id, source, title, detail, category, dueDate, statuses, archivedAt };
}

export function taipeiDate(date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' }).format(date);
}

export function linkedItems(entries, progress) {
  return entries.filter((entry) => entry.eventDate && Object.hasOwn(categories, entry.category))
    .map((entry) => ({
      id: entry.id,
      source: 'contact',
      title: entry.title,
      detail: entry.detail,
      category: entry.category,
      dueDate: entry.eventDate,
      statuses: progress.get(entry.id) ?? {},
    }));
}

const storageKey = 'class-homework-preview-v1';

export function previewStore(render) {
  const date = (offset) => taipeiDate(new Date(Date.now() + offset * 86400000));
  const entries = [
    { id: 'math', title: '數學習作第 42–43 頁', detail: '完成後請交到教室前方的作業籃。', category: 'homework', eventDate: date(1) },
    { id: 'form', title: '戶外教育同意書', detail: '請家長簽名後交回。', category: 'materials', eventDate: date(3) },
  ];
  let data = {
    manual: [{ id: 'reading', title: '每週閱讀紀錄', detail: '記下本週閱讀的一本書與心得。', category: 'homework', dueDate: date(5), statuses: {} }],
    progress: { math: Object.fromEntries(students.slice(0, 24).map((student, index) =>
      [student, index < 20 ? 'submitted' : index < 23 ? 'pending' : 'late'])) },
    archives: {},
  };
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(saved?.manual) && saved.progress) data = { ...data, ...saved };
  } catch {
    // The preview can still run when browser storage is unavailable.
  }

  function publish() {
    const active = [...linkedItems(entries, new Map(Object.entries(data.progress))),
      ...data.manual.map((item) => ({ ...item, source: 'manual' }))];
    render([...active.filter((item) => !Object.hasOwn(data.archives, archiveKey(item))),
      ...Object.values(data.archives)]);
  }

  function save(next) {
    localStorage.setItem(storageKey, JSON.stringify(next));
    data = next;
    publish();
  }

  publish();
  return {
    async archive(item) {
      const key = archiveKey(item);
      if (Object.hasOwn(data.archives, key)) return;
      save({ ...data, archives: { ...data.archives, [key]: archiveSnapshot(item, Date.now()) } });
    },
    async restore(item) {
      const archives = { ...data.archives };
      delete archives[archiveKey(item)];
      save({ ...data, archives });
      return { source: item.source, id: item.id };
    },
    async create(id, fields) {
      save({ ...data, manual: [...data.manual, { id, ...fields, statuses: {} }] });
    },
    async update(item, changes) {
      const updated = { ...item.statuses, ...changes };
      if (item.source === 'manual') {
        save({ ...data, manual: data.manual.map((entry) => entry.id === item.id ? { ...entry, statuses: updated } : entry) });
      } else {
        save({ ...data, progress: { ...data.progress, [item.id]: updated } });
      }
    },
  };
}
