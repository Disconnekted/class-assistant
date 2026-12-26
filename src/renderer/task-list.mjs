// The list of homework and other tasks.

import { dueName, readTask } from './tasks.mjs';

const $ = (id) => document.getElementById(id);
const { tasks: store } = window.desktop;

/** @param app {show() opens the panel at the list, remember(change) for Undo} */
export async function createTaskList({ show, remember }) {
  let tasks = await store.read();

  function write(next) { tasks = next; draw(); return store.write(tasks); }
  function keep(next, what) {
    const before = tasks;
    remember({ what, undo: () => write(before), redo: () => write(next) });
    return write(next);
  }

  const daysLeft = ({ due }) => Math.round((new Date(`${due}T12:00`) - new Date().setHours(12, 0, 0, 0)) / 864e5);

  function draw() {
    const waiting = tasks.filter((task) => !task.done);
    const soon = waiting.some((task) => task.due && daysLeft(task) <= 1);
    $('tasks-label').textContent = waiting.length ? `Tasks (${waiting.length})` : 'Tasks';
    $('show-tasks').classList.toggle('due', soon);
    $('show-tasks').title = soon ? 'Something is due by tomorrow' : '';
    $('tasks-clear').hidden = waiting.length === tasks.length;
    const order = [...tasks].sort((a, b) => a.done - b.done || (a.due ?? '9').localeCompare(b.due ?? '9'));
    $('task-list').replaceChildren(...order.map((task) => {
      const item = document.createElement('li');
      item.classList.toggle('finished', task.done);
      item.classList.toggle('late', !task.done && Boolean(task.due) && daysLeft(task) <= 1);
      const box = Object.assign(document.createElement('input'), { type: 'checkbox', checked: task.done, id: `task-${task.id}` });
      box.onchange = () => keep(tasks.map((t) => (t.id === task.id ? { ...t, done: box.checked } : t)), box.checked ? 'finishing a task' : 'reopening a task');
      const label = Object.assign(document.createElement('label'), { htmlFor: box.id, textContent: task.text });
      const detail = [whenDue(task), task.from].filter(Boolean).join(' · ');
      if (detail) label.append(Object.assign(document.createElement('span'), { className: 'detail', textContent: detail }));
      const remove = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Remove' });
      remove.setAttribute('aria-label', `Remove ${task.text}`);
      remove.onclick = () => keep(tasks.filter((t) => t.id !== task.id), 'removing a task');
      item.append(box, label, remove);
      return item;
    }));
  }

  function whenDue({ due, said }) {
    if (!due) return said ? `Due ${said}` : '';
    return daysLeft({ due }) < 0 ? `Was due ${dueName(due)}` : `Due ${dueName(due)}`;
  }

  async function add({ text, due = null, said }, from) {
    const same = tasks.find((task) => !task.done && task.text.toLowerCase() === text.toLowerCase() && task.due === due);
    if (same) return `“${text}” is already in your tasks.`;
    const task = { id: crypto.randomUUID(), text, due, ...(said && { said }), ...(from && { from }), done: false };
    await keep([...tasks, task], 'adding a task');
    const when = whenDue(task);
    return `Added to your tasks: ${text}${when ? `. ${when}` : ''}.`;
  }

  $('task-form').onsubmit = (event) => {
    event.preventDefault();
    const typed = $('task-new').value.trim();
    if (!typed) return;
    const task = readTask(typed) ?? {};
    add(task.text ? task : { text: typed });
    $('task-new').value = '';
  };
  $('tasks-clear').onclick = () => keep(tasks.filter((task) => !task.done), 'removing finished tasks');
  $('show-tasks').onclick = show;
  window.addEventListener('focus', draw); // the day may have changed
  draw();
  return { add };
}
