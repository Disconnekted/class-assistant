const { contextBridge, ipcRenderer } = require('electron');

const call = (channel) => (value) => ipcRenderer.invoke(channel, value);
const tell = (channel) => (value) => ipcRenderer.send(channel, value);

contextBridge.exposeInMainWorld('desktop', {
  choosePdf: call('choose-pdf'),
  readPdf: call('read-pdf'),
  classes: { read: call('classes-read'), write: call('classes-write') },
  files: { choose: call('files-choose'), open: call('files-open') },
  confirm: call('confirm'),
  copy: call('copy'),
  fullScreen: call('full-screen'),
  onLeftFullScreen: (callback) => ipcRenderer.on('left-full-screen', () => callback()),
  words: { look: call('words-look'), lookAll: call('words-look-all'), common: call('words-common'), syllables: call('words-syllables') },
  library: { list: call('library-list'), add: call('library-add'), open: call('library-open'), save: call('library-save'), remove: call('library-remove'), move: call('library-move') },
  scans: { read: call('scans-read'), write: call('scans-write') },
  meanings: { read: call('meanings-read'), write: call('meanings-write') },
  vocabulary: { read: call('vocabulary-read'), write: call('vocabulary-write') },
  boards: { read: call('boards-read'), write: call('boards-write') },
  prep: { read: call('prep-read'), write: call('prep-write') },
  students: { read: call('students-read'), write: call('students-write') },
  mistakes: { read: call('mistakes-read'), write: call('mistakes-write') },
  reviews: { read: call('reviews-read'), write: call('reviews-write') },
  tests: { read: call('tests-read'), write: call('tests-write') },
  version: call('app-version'),
  tasks: { read: call('tasks-read'), write: call('tasks-write') },
  exportPdf: call('export-pdf'),
  lookup: call('lookup'),
  photo: (topic, no, bad, large) => ipcRenderer.invoke('photo', topic, no, bad, large),
  photoTopic: call('photo-topic'),
  ai: {
    status: call('ai-status'), fetch: tell('ai-fetch'), load: tell('ai-load'), ask: tell('ai-ask'), cancel: tell('ai-cancel'), stop: tell('ai-stop'), rest: tell('ai-rest'),
    onMessage: (callback) => ipcRenderer.on('ai', (_event, message) => callback(message)),
  },
  ownVoice: {
    status: call('own-voice-status'), fetch: tell('own-voice-fetch'), say: tell('own-voice-say'), hush: tell('own-voice-hush'), rest: tell('own-voice-rest'), keep: tell('own-voice-keep'), forget: call('own-voice-forget'),
    onMessage: (callback) => ipcRenderer.on('own-voice', (_event, message) => callback(message)),
  },
  updates: { check: call('updates-check'), install: call('updates-install') },
  ready: tell('app-ready'),
  openLink: call('open-link'),
  teachers: { read: call('teachers-read'), write: call('teachers-write') },
  speech: {
    status: call('speech-status'), microphone: call('microphone-access'), fetch: tell('speech-fetch'), start: tell('speech-start'), audio: tell('speech-audio'), stop: tell('speech-stop'), rest: tell('speech-rest'),
    teacher: tell('speech-teacher'), captions: tell('speech-captions'), learn: tell('speech-learn'), correct: tell('speech-correct'), reading: tell('speech-reading'),
    onMessage: (callback) => ipcRenderer.on('speech', (_event, message) => callback(message)),
  },
});
