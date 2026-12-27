const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('billur', {
  call: async (name, ...args) => {
    const r = await ipcRenderer.invoke('api', name, args);
    if (r.error) throw new Error(r.error);
    return r.value;
  },
  on: (ch, fn) => { if (['progress', 'log', 'state', 'ms'].includes(ch)) ipcRenderer.on(ch, (_, d) => fn(d)); }
});
