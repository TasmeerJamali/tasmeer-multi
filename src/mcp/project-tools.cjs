// The tools a chat gets for its part in a project (Dec 24, 2026; src/projhub.js answers them): the lead starts and follows tasks, a worker
// says where its own task stands. Listed by tm-tools.cjs only for such a chat, so every other chat's list stays as short as it was.
const STEPS = { type: 'array', maxItems: 40, description: 'All steps of the task, in order, each one short and in plain words.', items: { type: 'string' } };
const lead = [{
  name: 'project_start_task',
  description: "Start a task of this chat's project: a worker gets it, a full chat of its own that the user sees in the Tasks panel. By default it works in a copy of the project of its own (its own branch). When all places are taken it is queued and starts by itself. A message comes to this chat when the worker stops, so end your turn instead of waiting. Start all the tasks you need now, one call each.",
  inputSchema: { type: 'object', properties: {
    title: { type: 'string', description: 'Short, in plain words, like "Shorten the default site list".' },
    brief: { type: 'string', description: 'The whole task, standing on its own (the worker sees nothing of this chat): what you want, what done looks like, facts, files, links, and how it can check its work.' },
    steps: STEPS,
    where: { type: 'string', enum: ['pc', 'cloud'], description: "pc: this PC, with the user's files, browsers and logins. cloud: Claude's cloud, for code on GitHub; it goes on when this PC is off. Default: the project's usual place." },
    after: { type: 'array', items: { type: 'string' }, description: 'Ids of tasks that must be done before this one starts.' },
    account: { type: 'string', description: 'Only when the user named one: an account email, claude, or codex (Gemini cannot be a worker). Default: the Claude account with the most room left.' },
    model: { type: 'string', description: 'Only when the user asked for one, or for a task that is plainly small. Default: the model of this chat.' },
    effort: { type: 'string', description: 'An effort level the model offers, such as low, high or max. Default: the effort of this chat.' },
    own_copy: { type: 'boolean', description: "false: work in the project's folder itself instead of a copy (nothing to change in the code, or files that are not in git)." },
  }, required: ['title', 'brief'] },
}, {
  name: 'project_tasks',
  description: "All tasks of this chat's project: id, state, where each one is, what the worker said last, its pull requests and files, and why a queued one waits.",
  inputSchema: { type: 'object', properties: {} },
}, {
  name: 'project_message_task',
  description: 'Write to the worker of a task: what to fix, a follow-up in the same area, the answer to its question. It goes on with everything it knows. A message comes to this chat when it stops again.',
  inputSchema: { type: 'object', properties: { task: { type: 'string', description: 'The id of the task, or its exact title.' }, message: { type: 'string', description: 'What it should know or do.' } }, required: ['task', 'message'] },
}, {
  name: 'project_update_task',
  description: "Change what the panel says about a task: its state (done when nothing is left to do on it, review when the user should look at something, waiting when it needs the user), its title or its note.",
  inputSchema: { type: 'object', properties: { task: { type: 'string', description: 'The id of the task, or its exact title.' }, state: { type: 'string', enum: ['done', 'review', 'waiting'] }, title: { type: 'string' }, note: { type: 'string', description: '1 to 4 plain sentences for the user.' } }, required: ['task'] },
}, {
  name: 'project_remember',
  description: 'Save one lasting rule or decision of the user for this project ("Always target main"). Every worker that starts later gets it, and so do you. The user sees the list and can remove a line.',
  inputSchema: { type: 'object', properties: { line: { type: 'string', description: 'One plain sentence.' } }, required: ['line'] },
}];
const worker = [{
  name: 'task_report',
  description: 'Keep your task up to date for the user, who sees it in a panel: call it when you know your steps, after each step (done_steps), when only the user can decide something, and at the end. Send only what changed; steps are always the whole list.',
  inputSchema: { type: 'object', properties: {
    state: { type: 'string', enum: ['working', 'waiting', 'review', 'done'], description: 'waiting: only the user can decide (write the question). review: finished, and there is something to look at. done: finished, nothing to look at.' },
    note: { type: 'string', description: '2 to 4 plain sentences for the user: where it stands, what came out. No file paths unless they matter.' },
    steps: STEPS, done_steps: { type: 'integer', minimum: 0, description: 'How many of the steps, from the top, are done now. Send it each time one is done, and all of them at the end.' }, question: { type: 'string', description: 'With waiting: the one question, with the options and what you would pick.' },
    outputs: { type: 'array', maxItems: 20, description: 'What you made: the link of a pull request or page, or { label, file } with the full path of a file on this PC.', items: { anyOf: [{ type: 'string' }, { type: 'object', properties: { label: { type: 'string' }, url: { type: 'string' }, file: { type: 'string' } } }] } },
  } },
}];
module.exports = { lead, worker };
